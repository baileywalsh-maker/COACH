// COACH trainer sharing (v184). A tiny Cloudflare Worker with one KV store (binding SHARE).
// One client (the COACH owner) and one trainer per code. Keys are random secrets kept on
// each phone; only their SHA-256 hashes are stored here. Nothing personal is in this file.
//
// Records:
//   c:<CODE>  {owner, trainer: {hash, name, since} | null, pending: {hash, name, at} | null, created}
//   s:<CODE>  the client's latest read-only snapshot (JSON text) + its time
//   n:<CODE>  notes: [{id, from: 'trainer'|'client', text, at, read}]
//   q:<CODE>  v197: changes the trainer made, waiting for the client's phone to apply them
//             [{id, op, d, ..., at, by}] — only accepted while the client has switched on c.edit
const ORIGINS = ['https://baileywalsh-maker.github.io'];
const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_SNAP = 1500000, MAX_NOTE = 2000, MAX_NOTES = 300, MAX_Q = 200, MAX_OP = 20000;
const OPS = ['add', 'del', 'amt', 'water', 'weight', 'plan', 'macros'];

async function sha(s){ const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s || ''))); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
function code(){ const a = new Uint8Array(6); crypto.getRandomValues(a); return [...a].map(x => ALPH[x % ALPH.length]).join(''); }
function okKey(k){ return typeof k === 'string' && /^[a-f0-9]{48,128}$/.test(k); }
async function getJ(env, k, d){ const v = await env.SHARE.get(k); if(v == null) return d; try{ return JSON.parse(v); }catch(e){ return d; } }
const putJ = (env, k, v) => env.SHARE.put(k, JSON.stringify(v));

export async function handle(req, env){
  const origin = req.headers.get('Origin') || '';
  const allow = ORIGINS.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) ? origin : ORIGINS[0];
  const H = {'Access-Control-Allow-Origin': allow, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Vary': 'Origin', 'Content-Type': 'application/json'};
  const out = (o, st) => new Response(JSON.stringify(o), {status: st || 200, headers: H});
  if(req.method === 'OPTIONS') return new Response(null, {headers: H});
  const path = new URL(req.url).pathname;
  if(req.method === 'GET' && path === '/') return out({ok: true, app: 'coach-share'});
  if(req.method !== 'POST') return out({error: 'method'}, 405);
  let b = {}; try{ b = await req.json(); }catch(e){ return out({error: 'bad json'}, 400); }
  const C = String(b.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

  // ---- the client (the person being coached) ----
  if(path === '/client/register'){
    if(!okKey(b.key)) return out({error: 'key'}, 400);
    const hash = await sha(b.key);
    if(C){ const c = await getJ(env, 'c:' + C, null); if(c && c.owner === hash) return out({code: C}); }
    let k = ''; for(let i = 0; i < 8; i++){ const t = code(); if(!(await env.SHARE.get('c:' + t))){ k = t; break; } }
    if(!k) return out({error: 'busy'}, 503);
    await putJ(env, 'c:' + k, {owner: hash, trainer: null, pending: null, created: Date.now()});
    return out({code: k});
  }
  if(path.startsWith('/client/')){
    const c = await getJ(env, 'c:' + C, null);
    if(!c || !okKey(b.key) || c.owner !== await sha(b.key)) return out({error: 'not yours'}, 403);
    if(path === '/client/state'){
      const notes = await getJ(env, 'n:' + C, []);
      const q = c.trainer && c.edit ? await getJ(env, 'q:' + C, []) : [];
      return out({trainer: c.trainer ? {name: c.trainer.name, since: c.trainer.since} : null, pending: c.pending ? {name: c.pending.name, at: c.pending.at} : null, notes: notes.slice(-60), edit: !!c.edit, queue: q});
    }
    if(path === '/client/edit'){
      c.edit = !!b.allow; await putJ(env, 'c:' + C, c);
      if(!c.edit) await env.SHARE.delete('q:' + C);
      return out({ok: true, edit: c.edit});
    }
    if(path === '/client/applied'){
      const ids = new Set((b.ids || []).map(String)); const q = await getJ(env, 'q:' + C, []);
      await putJ(env, 'q:' + C, q.filter(x => !ids.has(x.id)));
      return out({ok: true});
    }
    if(path === '/client/snapshot'){
      const t = typeof b.data === 'string' ? b.data : JSON.stringify(b.data || {});
      if(t.length > MAX_SNAP) return out({error: 'too big'}, 413);
      await env.SHARE.put('s:' + C, JSON.stringify({at: Date.now(), data: t}));
      return out({ok: true});
    }
    if(path === '/client/answer'){
      if(!c.pending) return out({error: 'nothing waiting'}, 409);
      if(b.allow) c.trainer = {hash: c.pending.hash, name: c.pending.name, since: Date.now()};
      c.pending = null; await putJ(env, 'c:' + C, c);
      return out({ok: true, trainer: c.trainer ? {name: c.trainer.name} : null});
    }
    if(path === '/client/stop'){
      c.trainer = null; c.pending = null; c.edit = false; await putJ(env, 'c:' + C, c);
      await env.SHARE.delete('s:' + C); await env.SHARE.delete('n:' + C); await env.SHARE.delete('q:' + C);
      return out({ok: true});
    }
    if(path === '/client/read'){
      const ids = new Set((b.ids || []).map(String)); const notes = await getJ(env, 'n:' + C, []);
      notes.forEach(n => { if(ids.has(n.id) && n.from === 'trainer') n.read = Date.now(); }); await putJ(env, 'n:' + C, notes);
      return out({ok: true});
    }
    if(path === '/client/note'){
      if(!c.trainer) return out({error: 'no trainer'}, 409);
      return addNote(env, C, 'client', b.text, out);
    }
    return out({error: 'path'}, 404);
  }

  // ---- the trainer ----
  if(path.startsWith('/trainer/')){
    if(!okKey(b.key)) return out({error: 'key'}, 400);
    const c = await getJ(env, 'c:' + C, null);
    if(!c) return out({error: 'no such code'}, 404);
    const hash = await sha(b.key);
    if(path === '/trainer/request'){
      if(c.trainer && c.trainer.hash === hash) return out({status: 'ok'});
      if(c.trainer) return out({error: 'this client already has a trainer'}, 409);
      c.pending = {hash, name: String(b.name || 'Your trainer').slice(0, 40), at: Date.now()}; await putJ(env, 'c:' + C, c);
      return out({status: 'pending'});
    }
    const mine = c.trainer && c.trainer.hash === hash;
    if(!mine) return out({status: c.pending && c.pending.hash === hash ? 'pending' : 'denied'});
    if(path === '/trainer/view'){
      const s = await getJ(env, 's:' + C, null), notes = await getJ(env, 'n:' + C, []);
      notes.forEach(n => { if(n.from === 'client' && !n.read) n.read = Date.now(); }); await putJ(env, 'n:' + C, notes);
      const q = c.edit ? await getJ(env, 'q:' + C, []) : [];
      return out({status: 'ok', at: s ? s.at : null, data: s ? s.data : null, notes: notes.slice(-60), edit: !!c.edit, queue: q});
    }
    if(path === '/trainer/change'){
      if(!c.edit) return out({error: 'your client hasn\'t switched on changes'}, 403);
      const ch = b.change || {}; if(OPS.indexOf(ch.op) < 0 || !/^\d{4}-\d{2}-\d{2}$/.test(String(ch.d || ''))) return out({error: 'bad change'}, 400);
      const txt = JSON.stringify(ch); if(txt.length > MAX_OP) return out({error: 'too big'}, 413);
      const q = await getJ(env, 'q:' + C, []); if(q.length >= MAX_Q) return out({error: 'too many waiting'}, 429);
      const item = Object.assign(JSON.parse(txt), {id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: Date.now(), by: c.trainer.name});
      q.push(item); await putJ(env, 'q:' + C, q);
      return out({ok: true, change: item});
    }
    if(path === '/trainer/note') return addNote(env, C, 'trainer', b.text, out);
    if(path === '/trainer/leave'){ c.trainer = null; c.edit = false; await putJ(env, 'c:' + C, c); await env.SHARE.delete('q:' + C); return out({ok: true}); }
    return out({error: 'path'}, 404);
  }
  return out({error: 'path'}, 404);
}
async function addNote(env, C, from, text, out){
  text = String(text || '').trim().slice(0, MAX_NOTE); if(!text) return out({error: 'empty'}, 400);
  const notes = await getJ(env, 'n:' + C, []);
  const n = {id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), from, text, at: Date.now(), read: null};
  notes.push(n); await putJ(env, 'n:' + C, notes.slice(-MAX_NOTES));
  return out({ok: true, note: n});
}
export default { fetch: (req, env) => handle(req, env) };
