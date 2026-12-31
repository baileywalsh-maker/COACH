// COACH trainer sharing (v222). A Cloudflare Worker + one Durable Object per client code.
// One client (the COACH owner) and one trainer per code. Keys are random secrets kept on
// each phone; only their SHA-256 hashes are stored here. Nothing personal is in this file.
//
// Why a Durable Object (v222): up to v221 everything lived in Workers KV. KV is "eventually
// consistent": a read can return a copy up to a minute old, and different places can hold
// different copies. Every change here reads a record, edits it and writes it back, so with KV
//   - two foods sent close together could overwrite each other (one lost),
//   - the phone marking foods as done could wipe a food the trainer had just added,
//   - the trainer could read an old copy saying "no trainer" ("Not connected"), and a connect
//     request on that old copy really did wipe the connection.
// A Durable Object is one place per code that handles one request at a time and always reads
// its own latest write. Free on Cloudflare's free plan (SQLite-backed).
//
// Records (one Durable Object per CODE, keys in its storage):
//   c   {owner, trainer: {hash, name, since} | null, pending: {hash, name, at} | null, edit, created, seen, tz}
//   s   the client's latest read-only snapshot {at, data}
//   n   notes [{id, from: 'trainer'|'client', text, at, read}]
//   q   changes the trainer made, waiting for the client's phone [{id, op, d, ..., at, by, cid?}]
//   done ids (and trainer cids) of changes already applied, newest last: a resend is never applied twice
// On first use a code's old KV records are copied in once, then deleted from KV.
import { DurableObject } from 'cloudflare:workers';

const ORIGINS = ['https://baileywalsh-maker.github.io', 'https://coach.bailey-walsh.workers.dev'];
const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_SNAP = 1500000, MAX_NOTE = 2000, MAX_NOTES = 300, MAX_Q = 200, MAX_OP = 20000, MAX_DONE = 600;
const OPS = ['add', 'del', 'amt', 'water', 'weight', 'plan', 'macros', 'meal'];
const VERSION = 'do-4';
// v255: which meal a food goes in. Any usual word works, anywhere a trainer (or Muse) might put it; the answer says which was used.
const MEALS = ['Breakfast', 'Lunch', 'Snack', 'Dinner'];
function mealOf(v){
  const s = String(v == null ? '' : v).trim().toLowerCase(); if(!s) return null;
  if(/break|morning|brekk|brunch/.test(s)) return 'Breakfast';
  if(/lunch|midday|noon/.test(s)) return 'Lunch';
  if(/dinner|\btea\b|supper|evening|\bmain/.test(s)) return 'Dinner';
  if(/snack|drink|coffee|shake|supp|dessert|treat/.test(s)) return 'Snack';
  return null;
}
const MEAL_KEYS = ['meal', 'category', 'mealType', 'meal_type', 'mealName', 'section', 'slot'];
function mealIn(o){ for(const k of MEAL_KEYS) if(o && o[k] != null && o[k] !== '') return {k, v: o[k], m: mealOf(o[k])}; return null; }
function byTime(hm){ const h = Number(String(hm).slice(0, 2)); return h < 11 ? 'Breakfast' : h < 15 ? 'Lunch' : h < 17 ? 'Snack' : 'Dinner'; }
const GUIDE = {
  meals: MEALS,
  add: {op: 'add', d: 'today', entry: {name: 'Porridge', grams: 250, kcal: 230, protein: 8, carbs: 38, fat: 5, meal: 'Breakfast', time: '08:15'}, cid: 'any-unique-id'},
  move: {op: 'meal', d: 'today', id2: '<the food\'s id>', meal: 'Dinner'},
  remove: {op: 'del', d: 'today', id2: '<the food\'s id>'},
  amount: {op: 'amt', d: 'today', id2: '<the food\'s id>', g: 180},
  water: {op: 'water', d: 'today', ml: 250}
};

// v254: the client's own day. A client in Australia and a trainer in the UK are on different dates for half of
// every day, so the phone sends its time zone and every answer to a trainer says what day and time it is there.
function okTz(z){ if(typeof z !== 'string' || !z || z.length > 60) return null; try{ new Intl.DateTimeFormat('en-GB', {timeZone: z}); return z; }catch(e){ return null; } }
function clock(z, t){
  if(!z) return null; const p = {};
  new Intl.DateTimeFormat('en-GB', {timeZone: z, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}).formatToParts(new Date(t || Date.now())).forEach(x => { p[x.type] = x.value; });
  return {today: p.year + '-' + p.month + '-' + p.day, time: p.hour + ':' + p.minute};
}
function dayBefore(ds){ return new Date(Date.parse(ds + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10); }
// What a trainer needs to know about the client's phone. `open` = COACH checked in within the last 3 minutes.
function about(c, waiting){
  const k = clock(c.tz);
  return {timeZone: c.tz || null, today: k ? k.today : null, localTime: k ? k.time : null, seen: c.seen || null, open: !!(c.seen && Date.now() - c.seen < 180000), waiting: waiting || 0};
}

async function sha(s){ const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s || ''))); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
function code(){ const a = new Uint8Array(6); crypto.getRandomValues(a); return [...a].map(x => ALPH[x % ALPH.length]).join(''); }
function okKey(k){ return typeof k === 'string' && /^[a-f0-9]{48,128}$/.test(k); }
function nid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
async function kvJ(env, k){ if(!env.SHARE) return null; const v = await env.SHARE.get(k); if(v == null) return null; try{ return JSON.parse(v); }catch(e){ return null; } }

// ---------------------------------------------------------------------------------------
export class Room extends DurableObject {
  // Everything for one code. Runs one request at a time, so read-edit-write is safe.
  async load(C){
    const st = this.ctx.storage;
    if(!(await st.get('mig'))){
      // First visit since v222: bring this code's old KV records across, once.
      const [c, s, n, q] = await Promise.all(['c:', 's:', 'n:', 'q:'].map(p => kvJ(this.env, p + C)));
      await st.put({c: c || null, s: s || null, n: n || [], q: q || [], done: [], mig: Date.now()});
      if(c && this.env.SHARE){ try{ await Promise.all(['c:', 's:', 'n:', 'q:'].map(p => this.env.SHARE.delete(p + C))); }catch(e){} }
    }
    const m = await st.get(['c', 's', 'n', 'q', 'done', 'rec']);
    return {c: m.get('c') || null, s: m.get('s') || null, n: m.get('n') || [], q: m.get('q') || [], done: m.get('done') || [], rec: m.get('rec') || []};
  }

  async run(path, b, C){
    const st = this.ctx.storage;
    const R = await this.load(C);
    const c = R.c;

    if(path === 'exists') return {exists: !!c};
    if(path === 'init'){
      if(c) return {error: 'taken', status: 409};
      await st.put('c', {owner: b.ownerHash, trainer: null, pending: null, edit: false, created: Date.now()});
      return {code: C};
    }

    // ---- the client (the person being coached) ----
    if(path === '/client/register'){
      if(c && c.owner === await sha(b.key)) return {code: C};
      return {error: 'not yours', status: 403};
    }
    if(path.startsWith('/client/')){
      if(!c || !okKey(b.key) || c.owner !== await sha(b.key)) return {error: 'not yours', status: 403};
      if(path === '/client/state'){
        c.seen = Date.now(); c.tz = okTz(b.tz) || c.tz || null; await st.put('c', c);
        const q = c.trainer && c.edit ? R.q : [];
        // v257: changes sent while edits were off are held, and the phone asks the client to allow them.
        const held = c.trainer && !c.edit ? R.q.length : 0;
        return {trainer: c.trainer ? {name: c.trainer.name, since: c.trainer.since} : null, pending: c.pending ? {name: c.pending.name, at: c.pending.at} : null, notes: R.n.slice(-60), edit: !!c.edit, queue: q, held, ask: held && c.ask ? c.ask : null, v: VERSION};
      }
      if(path === '/client/edit'){
        c.edit = !!b.allow; c.ask = null; await st.put('c', c);
        if(!c.edit) await st.put('q', []);
        return {ok: true, edit: c.edit, queue: c.edit && c.trainer ? R.q : []};
      }
      if(path === '/client/applied'){
        const ids = new Set((b.ids || []).map(String));
        const gone = R.q.filter(x => ids.has(String(x.id)));
        const done = R.done.concat([...ids], gone.map(x => x.cid).filter(Boolean)).slice(-MAX_DONE);
        // v257: what landed on the phone and when, so the trainer (or Muse) can see it went in.
        const t = Date.now(), rec = R.rec.concat(gone.map(x => ({id: x.id, cid: x.cid || null, op: x.op, d: x.d, name: (x.entry && x.entry.name) || null, applied: t}))).slice(-60);
        await st.put({q: R.q.filter(x => !ids.has(String(x.id))), done, rec});
        return {ok: true};
      }
      if(path === '/client/snapshot'){
        const t = typeof b.data === 'string' ? b.data : JSON.stringify(b.data || {});
        if(t.length > MAX_SNAP) return {error: 'too big', status: 413};
        c.seen = Date.now(); c.tz = okTz(b.tz) || c.tz || null;
        await st.put({s: {at: Date.now(), data: t}, c});
        return {ok: true};
      }
      if(path === '/client/answer'){
        if(!c.pending) return {error: 'nothing waiting', status: 409};
        if(b.allow) c.trainer = {hash: c.pending.hash, name: c.pending.name, since: Date.now()};
        c.pending = null; await st.put('c', c);
        return {ok: true, trainer: c.trainer ? {name: c.trainer.name} : null};
      }
      if(path === '/client/stop'){
        c.trainer = null; c.pending = null; c.edit = false; c.ask = null;
        await st.put({c, s: null, n: [], q: [], done: [], rec: []});
        return {ok: true};
      }
      if(path === '/client/read'){
        const ids = new Set((b.ids || []).map(String));
        R.n.forEach(n => { if(ids.has(n.id) && n.from === 'trainer') n.read = Date.now(); });
        await st.put('n', R.n);
        return {ok: true};
      }
      if(path === '/client/note'){
        if(!c.trainer) return {error: 'no trainer', status: 409};
        return this.note(R, 'client', b.text);
      }
      return {error: 'path', status: 404};
    }

    // ---- the trainer ----
    if(path.startsWith('/trainer/')){
      if(!okKey(b.key)) return {error: 'key', status: 400};
      if(!c) return {error: 'no such code', status: 404};
      const hash = await sha(b.key);
      const mine = !!(c.trainer && c.trainer.hash === hash);
      if(path === '/trainer/request'){
        if(mine) return {status: 'ok'};
        if(c.trainer) return {error: 'this client already has a trainer', status: 409};
        // Asking again doesn't move an existing request's time (the client's prompt stays put).
        if(!(c.pending && c.pending.hash === hash)) c.pending = {hash, name: String(b.name || 'Your trainer').slice(0, 40), at: Date.now()};
        await st.put('c', c);
        return {status: 'pending'};
      }
      if(!mine) return {status: c.pending && c.pending.hash === hash ? 'pending' : 'denied', seen: c.seen || null};
      if(path === '/trainer/view'){
        let ch = false;
        R.n.forEach(n => { if(n.from === 'client' && !n.read){ n.read = Date.now(); ch = true; } });
        if(ch) await st.put('n', R.n);
        return {status: 'ok', at: R.s ? R.s.at : null, data: R.s ? R.s.data : null, notes: R.n.slice(-60), edit: !!c.edit, queue: R.q, held: !c.edit, applied: R.rec.slice(-30), seen: c.seen || null, client: about(c, R.q.length), guide: GUIDE, v: VERSION};
      }
      if(path === '/trainer/change'){
        const ch = Object.assign({}, b.change || {}), k = clock(c.tz);
        // "today" / "yesterday" (or no day at all) means the client's own day, worked out here.
        const word = ch.d == null || ch.d === '' ? 'today' : String(ch.d).trim().toLowerCase();
        if(word === 'today' || word === 'yesterday'){
          if(!k) return {error: 'your client\'s time zone isn\'t known until they next open COACH: send the date (YYYY-MM-DD) instead', status: 409};
          ch.d = word === 'today' ? k.today : dayBefore(k.today);
        }
        if(OPS.indexOf(ch.op) < 0 || !/^\d{4}-\d{2}-\d{2}$/.test(String(ch.d || ''))) return {error: 'bad change', status: 400};
        if(k && ch.op !== 'plan' && ch.op !== 'macros' && ch.d > k.today) return {error: 'it\'s still ' + k.today + ' for your client', status: 400, client: about(c, R.q.length)};
        if(['del', 'amt', 'meal'].indexOf(ch.op) >= 0 && !ch.id2) ch.id2 = ch.foodId || ch.id;
        if(ch.op === 'add'){
          if(!ch.entry || typeof ch.entry !== 'object' || !ch.entry.name) return {error: 'a food needs an entry with a name', status: 400, example: GUIDE.add};
          const e = ch.entry = Object.assign({}, ch.entry), got = mealIn(e) || mealIn(ch);
          if(got && !got.m) return {error: '"' + String(got.v).slice(0, 40) + '" isn\'t a meal in COACH: use Breakfast, Lunch, Snack or Dinner', status: 400, meals: MEALS};
          const tm = /^([01]?\d|2[0-3]):[0-5]\d$/.test(String(e.time || '')) ? String(e.time).padStart(5, '0') : null;
          MEAL_KEYS.forEach(x => { delete e[x]; delete ch[x]; });
          const m = got ? got.m : tm ? byTime(tm) : k ? byTime(k.time) : null; if(m) e.meal = m;
        }
        if(ch.op === 'meal'){
          const got = mealIn(ch); if(!ch.id2 || !got || !got.m) return {error: 'to move a food send its id as id2 and a meal: Breakfast, Lunch, Snack or Dinner', status: 400, meals: MEALS, example: GUIDE.move};
          MEAL_KEYS.forEach(x => { delete ch[x]; }); ch.meal = got.m;
        }
        const txt = JSON.stringify(ch); if(txt.length > MAX_OP) return {error: 'too big', status: 413};
        // A resend of the same change (same cid) is the same change: never a second copy.
        const cid = typeof ch.cid === 'string' && /^[\w-]{1,64}$/.test(ch.cid) ? ch.cid : null;
        if(cid){
          const had = R.q.find(x => x.cid === cid);
          if(had) return {ok: true, change: had, again: true};
          if(R.done.indexOf(cid) >= 0) return {ok: true, applied: true, again: true};
        }
        if(R.q.length >= MAX_Q) return {error: 'too many waiting', status: 429};
        const item = Object.assign(JSON.parse(txt), {id: nid(), at: Date.now(), by: c.trainer.name});
        R.q.push(item); await st.put('q', R.q);
        const cl = about(c, R.q.length);
        // v257: edits off = held, not refused. The client's phone asks them to allow changes; once they do, these go in.
        if(!c.edit){ c.ask = {name: c.trainer.name, at: (c.ask && c.ask.at) || Date.now()}; await st.put('c', c);
          return {ok: true, held: true, change: item, client: cl, delivered: 'held: your client is being asked to allow changes, then it goes straight in'}; }
        return Object.assign({ok: true, change: item, meal: item.meal || (item.entry && item.entry.meal) || undefined, client: cl, delivered: cl.open ? 'within a minute' : 'when they next open COACH'}, k && ch.d === dayBefore(k.today) ? {check: 'filed under ' + ch.d + ', which is yesterday for your client (today is ' + k.today + ')'} : {});
      }
      if(path === '/trainer/note') return this.note(R, 'trainer', b.text);
      if(path === '/trainer/leave'){ c.trainer = null; c.edit = false; await st.put({c, q: []}); return {ok: true}; }
      return {error: 'path', status: 404};
    }
    return {error: 'path', status: 404};
  }

  async note(R, from, text){
    text = String(text || '').trim().slice(0, MAX_NOTE); if(!text) return {error: 'empty', status: 400};
    const n = {id: nid(), from, text, at: Date.now(), read: null};
    R.n.push(n); await this.ctx.storage.put('n', R.n.slice(-MAX_NOTES));
    return {ok: true, note: n};
  }
}

// ---------------------------------------------------------------------------------------
const room = (env, C) => env.ROOM.get(env.ROOM.idFromName(C));

export async function handle(req, env){
  const origin = req.headers.get('Origin') || '';
  const allow = ORIGINS.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) ? origin : ORIGINS[0];
  const H = {'Access-Control-Allow-Origin': allow, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Vary': 'Origin', 'Content-Type': 'application/json', 'Cache-Control': 'no-store'};
  const out = (o, st) => new Response(JSON.stringify(o), {status: st || 200, headers: H});
  const send = r => { const s = r && r.status && typeof r.status === 'number' ? r.status : 200; if(r && typeof r.status === 'number') delete r.status; return out(r, s); };
  if(req.method === 'OPTIONS') return new Response(null, {headers: H});
  const path = new URL(req.url).pathname;
  if(req.method === 'GET' && path === '/') return out({ok: true, app: 'coach-share', v: VERSION, guide: GUIDE});
  if(req.method !== 'POST') return out({error: 'method'}, 405);
  let b = {}; try{ b = await req.json(); }catch(e){ return out({error: 'bad json'}, 400); }
  const C = String(b.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

  if(path === '/client/register'){
    if(!okKey(b.key)) return out({error: 'key'}, 400);
    if(C){ const r = await room(env, C).run('/client/register', {key: b.key}, C); if(r.code) return out({code: C}); }
    const ownerHash = await sha(b.key);
    for(let i = 0; i < 8; i++){
      const k = code();
      const r = await room(env, k).run('init', {ownerHash}, k);
      if(r.code) return out({code: k});
    }
    return out({error: 'busy'}, 503);
  }
  if(!/^[A-Z0-9]{6}$/.test(C)) return out(path.startsWith('/trainer/') ? {error: 'no such code'} : {error: 'not yours'}, path.startsWith('/trainer/') ? 404 : 403);
  if(path.startsWith('/client/') || path.startsWith('/trainer/')) return send(await room(env, C).run(path, b, C));
  return out({error: 'path'}, 404);
}
export default { fetch: (req, env) => handle(req, env) };
