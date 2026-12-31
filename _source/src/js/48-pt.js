/* ---------- v184: personal trainer sharing (one client, one trainer) ----------
   The client (Bailey) makes a code in Settings > Your trainer. The trainer opens COACH,
   taps "I'm a personal trainer", types the code and their name; the client is asked
   to allow them. From then on the client's phone sends a read-only snapshot (last 35
   days of food, water, scores, weight and the last 15 workouts) to a small Cloudflare
   Worker (share-worker/), and the trainer's COACH shows it live. Trainers write notes;
   the client sees them on Home (Got it / Reply). Stop sharing deletes the copy.
   Keys:
     coachptkey:me       {code, key}        client secret: never synced or backed up
     coachptkey:trainer  {code, key, name}  trainer secret: never synced or backed up
     coachpt:role        'trainer' on a trainer's phone (else absent)
     coachpt:notes       the notes as last seen, so Muse can read them (synced)
     coachpt:state       {trainer, pending, at} as last seen (synced) */
const PT_URL = (window.__PT_URL || 'https://coach-share.bailey-walsh.workers.dev').replace(/\/$/, '');
const PT_ME = 'coachptkey:me', PT_TR = 'coachptkey:trainer', PT_ROLE = 'coachpt:role', PT_NOTES = 'coachpt:notes', PT_STATE = 'coachpt:state';
const PT = {state: null, snapHash: '', snapT: 0, timer: 0, busy: false, view: null};
function ptJ(k, d){ // hoisted: safe to call before this part runs
  try{ const v = JSON.parse(CS.getItem(k)); return v == null ? d : v; }catch(e){ return d; } }
function ptKey(){ const a = new Uint8Array(32); crypto.getRandomValues(a); return [...a].map(x => x.toString(16).padStart(2, '0')).join(''); }
// v254: gives up after 25 s. A request the phone froze half-way (screen off) never answered, and COACH then thought it
// was still busy and stopped checking for the trainer's changes until it was fully closed.
async function ptPost(path, body){
  const ac = typeof AbortController === 'function' ? new AbortController() : null, to = setTimeout(() => { if(ac) ac.abort(); }, 25000);
  let r, j = {};
  try{ r = await fetch(PT_URL + path, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body), signal: ac ? ac.signal : undefined}); try{ j = await r.json(); }catch(e){ if(ac && ac.signal.aborted) throw e; } }
  finally{ clearTimeout(to); }
  if(!r.ok && !j.status) throw new Error(j.error || ('HTTP ' + r.status));
  return j;
}
function ptAgo(t){ if(!t) return ''; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; }

/* v254: whose day is it? The phone sends its time zone; the trainer's screen runs on the CLIENT's date and time.
   ptNow() is a Date whose day and hour read as they do for the client right now. */
function ptTz(){ try{ return Intl.DateTimeFormat().resolvedOptions().timeZone || null; }catch(e){ return null; } }
function ptClientTz(){ const V = PT.view; return (V && ((V.client && V.client.timeZone) || (V.s && V.s.tz))) || null; }
function ptNow(){
  const z = ptClientTz(); if(!z) return new Date();
  try{ const p = {}; new Intl.DateTimeFormat('en-GB', {timeZone: z, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23'}).formatToParts(new Date()).forEach(x => { p[x.type] = Number(x.value); }); return new Date(p.year, p.month - 1, p.day, p.hour, p.minute); }catch(e){ return new Date(); }
}
// "Friday 08:15 for Sam", only when their clock differs from yours.
function ptClock(name){ const z = ptClientTz(), n = ptNow(); return z && Math.abs(n - Date.now()) > 5 * 60000 ? n.toLocaleDateString('en-GB', {weekday: 'long'}) + ' ' + String(n.getHours()).padStart(2, '0') + ':' + String(n.getMinutes()).padStart(2, '0') + ' for ' + name : ''; }

/* ================= the client (the person being coached) ================= */
async function ptRegister(){
  let me = ptJ(PT_ME, null);
  if(!me || !me.key) me = {key: ptKey()};
  const r = await ptPost('/client/register', {key: me.key, code: me.code});
  me.code = r.code; CS.setItem(PT_ME, JSON.stringify(me));
  return me;
}
async function ptRefresh(){
  const me = ptJ(PT_ME, null); if(!me || !me.code || (PT.busy && Date.now() - PT.busyT < 90000)) return null;
  const run = PT.run = (PT.run || 0) + 1; PT.busy = true; PT.busyT = PT.lastT = Date.now();
  try{
    const st = await ptPost('/client/state', {code: me.code, key: me.key, tz: ptTz()});
    PT.state = st; PT.err = '';
    lsSet(PT_STATE, JSON.stringify({trainer: st.trainer, pending: st.pending, edit: !!st.edit, held: st.held || 0, ask: st.ask || null, at: Date.now()}));
    // v255: the food and its "made a change" card show the moment they arrive. Telling the server, and the big fresh copy
    // for the trainer, happen afterwards and never hold up the screen.
    if(st.trainer && st.edit && (st.queue || []).length){ const done = ptApply(st.queue); if(done.length){ PT.busyT = Date.now(); await ptPost('/client/applied', {code: me.code, key: me.key, ids: done}); PT.snapHash = ''; ptSoon(400); } }
    if(st.trainer && !st.edit && st.held && st.ask) ptAskPop(st);
    else { const pp = document.getElementById('pt-pop'); if(pp && pp.dataset.k === 'ask') ptPopClose(); }
    const notes = st.notes || []; if(JSON.stringify(notes) !== CS.getItem(PT_NOTES)) lsSet(PT_NOTES, JSON.stringify(notes));
    if(st.trainer && Date.now() - (PT.snapT || 0) > 170000) ptSoon(PT.snapT ? 4000 : 400);
  }catch(e){ if(run === PT.run) PT.err = e.message; }
  if(run === PT.run) PT.busy = false;
  ptRenderHome(); ptRenderSettings();
  return PT.state;
}
/* v197: changes a trainer made (only when the client switched it on). Applied on this phone,
   saved like any other change (so they sync), each food marked with who added it (`by`),
   and listed on Today (coachpt:changes) until the client taps Got it. Returns the ids done;
   one that can't be applied (its food was already deleted) still counts as done. */
const PT_CH = 'coachpt:changes';
function ptScale(e, g){
  const old = Number(e.grams) || 0; if(!(old > 0) || !(g > 0)) return e;
  const f = g / old, out = Object.assign({}, e, {grams: g});
  ['kcal', 'protein', 'carbs', 'fat', 'fiber', 'fibre', 'sugar', 'satfat', 'salt', 'sodium'].forEach(k => { if(typeof e[k] === 'number') out[k] = e[k] * f; });
  if(e.micros && typeof e.micros === 'object'){ out.micros = {}; Object.keys(e.micros).forEach(k => { const v = e.micros[k]; out.micros[k] = typeof v === 'number' ? v * f : v; }); }
  if(e.qty) out.qty = Math.round(e.qty * f * 100) / 100;
  return out;
}
/* v222: COACH's meals are exactly Breakfast, Lunch, Snack, Dinner. A food sent as "breakfast",
   "Drinks" or with no meal was saved but sat in no meal on Today, so it looked like it never
   came. Names are matched loosely; anything else goes by the time it was sent. */
function ptMeal(m, at){
  const s = String(m || '').trim().toLowerCase();
  const hit = (typeof MEALS !== 'undefined' ? MEALS : ['Breakfast', 'Lunch', 'Snack', 'Dinner']).find(x => x.toLowerCase() === s);
  if(hit) return hit;
  if(/break|morning|brekk|brunch/.test(s)) return 'Breakfast';
  if(/lunch|midday|noon/.test(s)) return 'Lunch';
  if(/dinner|\btea\b|supper|evening|\bmain/.test(s)) return 'Dinner';
  if(/snack|drink|coffee|shake|supp|dessert|treat/.test(s)) return 'Snack';
  if(!at) return 'Snack';
  const h = new Date(at).getHours();
  return h < 11 ? 'Breakfast' : h < 15 ? 'Lunch' : h < 17 ? 'Snack' : 'Dinner';
}
// Ids of changes already applied on this phone: a change that comes round again
// (the server hadn't heard it was done) is never applied twice.
const PT_APPLIED = 'coachpt:applied';
function ptApply(queue){
  const done = [], log = ptJ(PT_CH, []), seen = ptJ(PT_APPLIED, []), tries = PT.tries || (PT.tries = {});
  let changed = false;
  queue.forEach(c => {
    if(seen.indexOf(c.id) >= 0 || (c.cid && seen.indexOf(c.cid) >= 0)){ done.push(c.id); return; }
    try{
      const d = asDate(c.d), es = loadEntries(d), who = String(c.by || 'Your trainer').slice(0, 40);
      if(c.op === 'add' && c.entry && c.entry.name){
        const e = Object.assign({}, c.entry, {by: who}); delete e.id; delete e.upd;
        // v254: `time` ("08:30", the client's own clock) is when it was eaten; else when it was sent, if that was the same day.
        const tm = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(e.time || '')); delete e.time;
        const same = v => Number(v) > 0 && ymd(new Date(Number(v))) === ymd(d);
        if(tm){ const x = new Date(d); x.setHours(Number(tm[1]), Number(tm[2]), 0, 0); e.eat = x.getTime(); }
        else if(e.eat != null && !same(e.eat)) delete e.eat;
        if(!same(e.at)){ delete e.at; if(same(c.at)) e.at = Number(c.at); }
        e.meal = ptMeal(e.meal, e.eat || e.at || c.at);
        e.id = 'pt' + String(c.id).replace(/[^\w-]/g, '').slice(0, 30); es.push(e); saveEntries(d, es); log.push({t: 'add', n: e.name, m: e.meal || '', d: c.d, by: who, at: c.at, k: c.id, eid: e.id, kcal: Math.round(Number(e.kcal) || 0), g: Number(e.grams) || null});
      } else if(c.op === 'del'){
        const i = es.findIndex(e => e.id === c.id2); if(i >= 0){ const was = es[i], n = was.name; es.splice(i, 1); saveEntries(d, es); log.push({t: 'del', n, d: c.d, by: who, at: c.at, k: c.id, was}); }
      } else if(c.op === 'amt'){
        const i = es.findIndex(e => e.id === c.id2), g = Number(c.g);
        if(i >= 0 && g > 0 && g < 5000){ const g0 = Number(es[i].grams) || null; es[i] = Object.assign(ptScale(es[i], g), {by: who}); saveEntries(d, es); log.push({t: 'amt', n: es[i].name, g, g0, eid: es[i].id, d: c.d, by: who, at: c.at, k: c.id}); }
      } else if(c.op === 'meal'){      // v255: move a food to another meal
        const i = es.findIndex(e => e.id === c.id2), m = ptMeal(c.meal, c.at);
        if(i >= 0 && es[i].meal !== m){ const m0 = es[i].meal; es[i] = Object.assign({}, es[i], {meal: m}); delete es[i].mealWas; saveEntries(d, es); log.push({t: 'meal', n: es[i].name, m, m0, eid: es[i].id, d: c.d, by: who, at: c.at, k: c.id}); }
      } else if(c.op === 'water'){
        const ml = Math.round(Number(c.ml) || 0); if(ml && Math.abs(ml) <= 3000){ saveWaterMl(d, loadWater(d) + ml); log.push({t: 'water', ml, d: c.d, by: who, at: c.at, k: c.id}); }
      } else if(c.op === 'weight'){
        const kg = Number(c.kg); if(kg >= 25 && kg <= 350){ pushWeight(Math.round(kg * 10) / 10, c.d); log.push({t: 'weight', kg, d: c.d, by: who, at: c.at, k: c.id}); }
      }
    }catch(e){
      // Didn't go in: try again next time (it stays waiting), and only give up after 3 goes.
      tries[c.id] = (tries[c.id] || 0) + 1;
      if(tries[c.id] < 3) return;
    }
    done.push(c.id); seen.push(c.id); if(c.cid) seen.push(c.cid); changed = true;
  });
  if(changed){ lsSet(PT_APPLIED, JSON.stringify(seen.slice(-400))); lsSet(PT_CH, JSON.stringify(log.slice(-30))); try{ histCache = null; renderDay(); renderStreak(); }catch(e){} try{ ptRenderHome(); ptPop(); }catch(e){} }
  return done;
}
/* v222: one-off repair. Foods a trainer sent before this fix with a meal COACH doesn't
   use ("breakfast", "Drinks", none) were saved but shown in no meal. Put them in theirs. */
function ptFixMeals(){
  if(CS.getItem('coachpt:mealfix') === '1') return;
  let n = 0;
  try{
    for(let i = 0; i < 120; i++){
      const d = addDays(new Date(), -i), es = loadEntries(d);
      let ch = false;
      es.forEach(e => { if(e && e.by && MEALS.indexOf(e.meal) < 0){ e.meal = ptMeal(e.meal, e.at); ch = true; n++; } });
      if(ch) saveEntries(d, es);
    }
  }catch(e){ return; }
  lsSet('coachpt:mealfix', '1');
  if(n){ try{ histCache = null; renderDay(); }catch(e){} }
}
function ptChangesHTML(){
  const L = ptJ(PT_CH, []).filter(x => !x.seen); if(!L.length) return '';
  const day = ds => ds === ymd(new Date()) ? '' : ' (' + asDate(ds).toLocaleDateString('en-GB', {weekday: 'short', day: 'numeric'}) + ')';
  const line = x => x.t === 'add' ? '<b>+</b> ' + esc(x.n) + (x.m ? ' · ' + esc(x.m) : '') : x.t === 'del' ? '<b>−</b> ' + esc(x.n) + ' removed' : x.t === 'amt' ? esc(x.n) + ' → ' + x.g + ' g' : x.t === 'meal' ? esc(x.n) + ' → ' + esc(x.m) : x.t === 'water' ? '<b>+</b> ' + (Math.abs(x.ml) >= 1000 ? (x.ml / 1000).toFixed(1) + ' L' : x.ml + ' ml') + ' water' : x.t === 'plan' ? 'Training plan: ' + esc(x.txt || '') : x.t === 'macros' ? 'Targets: fat ' + x.fat + ' g, carbs ' + x.carbs + ' g' : 'Weigh-in ' + x.kg + ' kg';
  return '<div class="pt-chg"><div class="pt-chg-h"><b>' + esc(L[L.length - 1].by) + ' made ' + L.length + ' change' + (L.length > 1 ? 's' : '') + '</b><button data-pt="chok">Got it</button></div>' + L.slice(-6).reverse().map(x => '<div>' + line(x) + day(x.d) + '</div>').join('') + '</div>';
}

// What the trainer sees. Read-only figures worked out by the app; no secrets, no keys, no settings.
// v197: everything a coach needs, not just a glimpse: 90 days of food (every item with its
// macros, score and meal), water, the day score and its parts, finished/training days, the
// profile and targets, 90 days of weigh-ins, every workout of the last 120 days with every
// set (warm-ups, drops, PBs, energy, fuel, missed sets, notes), the routines, and each body
// system's last 14 days. Still read-only on the trainer's side. Fields from v1 are kept, so
// an older trainer screen still shows what it used to.
function ptSnapshot(){
  const today = new Date(), p = loadProfile(), days = [];
  const R = n => n == null || isNaN(n) ? null : Math.round(n);
  for(let i = 89; i >= 0; i--){
    const d = addDays(today, -i), ds = ymd(d), es = loadEntries(d);
    let wml = 0; try{ wml = waterMl(d) || 0; }catch(e){}
    if(!es.length && !wml && i > 0) continue;
    let v = null, sp = null; try{ v = dayVerdict(ds); }catch(e){} try{ sp = dayScoreParts(d); }catch(e){}
    const food = es.filter(e => !e.supp);
    const sum = k => Math.round(food.reduce((n, e) => n + (Number(e[k]) || 0), 0));
    let done = false, train = false, skip = false; try{ done = isDayComplete(ds); }catch(e){} try{ train = isTrainingDay(d); }catch(e){} try{ skip = isDaySkipped(ds); }catch(e){}
    let wg = 0; try{ wg = waterGoalMl(d) || 0; }catch(e){}
    days.push({d: ds, kcal: sum('kcal'), p: sum('protein'), c: sum('carbs'), f: sum('fat'),
      score: sp ? sp.score : null, tone: v ? v.tone : 'none', done, train, skip, water: wml, wgoal: wg,
      t: v && v.targets ? {kcal: R(v.targets.kcal), protein: R(v.targets.protein), carbs: R(v.targets.carbs), fat: R(v.targets.fat)} : null,
      parts: sp && sp.parts ? sp.parts.map(x => ({l: x.label, pct: x.pct == null ? null : R(x.pct)})) : [],
      foods: es.map(e => { let q = null; if(!e.supp){ try{ const m = mealScore([e]); q = m ? m.score : null; }catch(err){} }
        return {n: String(e.name || '').slice(0, 70), b: e.brand ? String(e.brand).slice(0, 30) : '', g: e.grams ? R(e.grams) : null,
          k: R(e.kcal || 0), p: R(e.protein), c: R(e.carbs), f: R(e.fat), m: e.meal || '', s: e.supp ? 1 : 0, q, id: e.id || null, by: e.by || null}; })});
  }
  let wos = [];
  try{
    const from = ymd(addDays(today, -120));
    wos = trIdx().filter(x => !x.d || x.d >= from).map(x => {
      const w = trLoadW(x.id); if(!w) return null;
      let sc = null; try{ sc = trSessionScore(w, trCompare(w).cmp).score; }catch(e){}
      return {id: x.id, d: w.d, name: w.name, start: w.start || null, end: w.end || null, mins: Math.max(0, Math.round(trTrainedMs(w) / 60000)),
        energy: w.energy || null, gut: trParts(w) ? w.parts.map(p => p.gut || null) : w.gut || null, score: sc, note: w.note ? String(w.note).slice(0, 400) : '', gym: w.gym || '',
        missed: w.missed || null,
        ex: (w.ex || []).map(e => ({n: e.n, note: e.note ? String(e.note).slice(0, 200) : '', ss: e.ss || '',
          sets: e.sets.filter(s => s.done).map(s => [s.kg == null ? null : s.kg, s.reps == null ? null : s.reps]),
          all: e.sets.map(s => ({kg: s.kg == null ? null : s.kg, r: s.reps == null ? null : s.reps, t: s.t || 'n', done: !!s.done, pr: s.pr ? (s.pk || 1) : 0, sec: s.sec || null, km: s.km || null}))})),
        fuel: w.fuel ? {items: (w.fuel.items || []).map(i => i.name), ago: w.fuel.ago, none: !!w.fuel.none} : null,
        gauge: (function(){ try{ return fwWorkoutScore(w); }catch(e){ return null; } })()};
    }).filter(Boolean).sort((a, b) => (a.start || 0) - (b.start || 0));
  }catch(e){}
  let routines = []; try{ routines = trJSON(TR_RT, []).map(r => ({name: r.name, ex: (r.ex || []).map(e => ({n: e.n, sets: e.sets || 0, rest: e.rest || null, ss: e.ss || ''}))})); }catch(e){}
  let systems = [];
  try{
    const te = loadEntries(today);
    systems = SYSTEMS.map(sys => {
      let st = null, tr = null; try{ st = systemState(sys, te); }catch(e){} try{ tr = sysTrend(sys.k); }catch(e){}
      return {k: sys.k, n: sys.n, today: st && st.coverage >= SYSTEM_COVERAGE_OK ? st.pct : null,
        days: tr ? tr.days : 0, good: tr ? tr.good.map(x => ({t: x.t, v: x.v})) : [], bad: tr ? tr.bad.map(x => ({t: x.t, v: x.v})) : []};
    });
  }catch(e){}
  return {v: 2, at: Date.now(), tz: ptTz(), today: ymd(today), name: p.name || 'Your client', goal: p.goal || null,
    profile: {sex: p.sex || null, age: p.age || null, height: p.height || null, activity: p.activity || null, bodyFat: p.bodyfat || null, goalWeight: p.targetWeight || null, pace: p.pace || null},
    targets: {kcal: targets.kcal, protein: targets.protein, carbs: targets.carbs, fat: targets.fat},
    days, weight: loadWeightLog().slice(-120).map(x => ({d: x.date, kg: x.kg})), workouts: wos, routines, systems};
}
async function ptSendSnap(force){
  const me = ptJ(PT_ME, null); if(!me || !me.code) return;
  const snap = ptSnapshot(), body = JSON.stringify(Object.assign({}, snap, {at: 0}));
  if(!force && body === PT.snapHash) return;
  await ptPost('/client/snapshot', {code: me.code, key: me.key, tz: ptTz(), data: JSON.stringify(snap)});
  PT.snapHash = body; PT.snapT = Date.now();
}
// After a change: send a fresh copy within 20 s (only while a trainer is connected).
function ptSoon(ms){
  const st = ptJ(PT_STATE, {}); if(!st.trainer || ptJ(PT_ROLE, '') === 'trainer') return;
  clearTimeout(PT.timer); const at = Date.now() + (ms || 20000); if(ms) PT.soonAt = at; else if(PT.soonAt > Date.now()) ms = PT.soonAt - Date.now();
  PT.timer = setTimeout(() => { ptSendSnap(false).catch(() => {}); }, ms || 20000);
}
function ptNotesUnread(){ return ptJ(PT_NOTES, []).filter(n => n.from === 'trainer' && !n.read && !(ptJ('coachpt:seen', []).includes(n.id))); }
// The card at the top of Today: a trainer waiting to be allowed, or their newest note.
function ptRenderHome(){
  const day = document.getElementById('view-day'); if(!day) return;
  { // v197: changes the trainer made
    let cb = document.getElementById('pt-chg-card'); const ch = '';   // v257: changes show in the pop-up instead (ptPop)
    if(!ch){ if(cb) cb.remove(); }
    else { if(!cb){ cb = document.createElement('div'); cb.id = 'pt-chg-card'; const wk = document.getElementById('c2-week'); day.insertBefore(cb, wk ? wk.nextSibling : day.firstChild); }
      cb.innerHTML = ch; const ok = cb.querySelector('[data-pt=chok]');
      if(ok) ok.onclick = () => { try{ tick(); }catch(e){} lsSet(PT_CH, JSON.stringify(ptJ(PT_CH, []).map(x => Object.assign(x, {seen: 1})))); cb.remove(); }; }
  }
  let box = document.getElementById('pt-card');
  const st = PT.state || ptJ(PT_STATE, {}), unread = ptNotesUnread();
  if(!st.pending && !unread.length){ if(box) box.remove(); return; }
  if(!box){ box = document.createElement('div'); box.id = 'pt-card'; const wk = document.getElementById('c2-week'); day.insertBefore(box, wk ? wk.nextSibling : day.firstChild); }
  const ini = n => esc(String(n || 'T').trim().charAt(0).toUpperCase());
  if(st.pending){
    box.className = 'pt-note pend';
    box.innerHTML = '<div class="pt-nh"><i>' + ini(st.pending.name) + '</i><b>' + esc(st.pending.name) + ' wants to see your COACH<small>View only. They can send you notes.</small></b></div>' +
      '<div class="pt-nb"><button data-pt="no">Decline</button><button class="p" data-pt="yes">Allow</button></div>';
  } else {
    const n = unread[unread.length - 1], name = (st.trainer && st.trainer.name) || 'Your trainer';
    box.className = 'pt-note';
    box.innerHTML = '<div class="pt-nh"><i>' + ini(name) + '</i><b>Note from ' + esc(name) + '<small>your trainer · ' + ptAgo(n.at) + (unread.length > 1 ? ' · ' + unread.length + ' new' : '') + '</small></b></div>' +
      '<p>' + esc(n.text) + '</p><div class="pt-nb"><button data-pt="reply">Reply</button><button class="p" data-pt="got">Got it</button></div>';
  }
  box.querySelectorAll('[data-pt]').forEach(b => b.onclick = async () => {
    const a = b.dataset.pt, me = ptJ(PT_ME, null); try{ tick(); }catch(e){}
    if(a === 'yes' || a === 'no'){ b.textContent = '…'; try{ await ptPost('/client/answer', {code: me.code, key: me.key, allow: a === 'yes'}); if(a === 'yes'){ try{ sfx('protein'); }catch(e){} } }catch(e){ b.textContent = 'Try again'; return; } return ptRefresh(); }
    if(a === 'got'){ const ids = unread.map(x => x.id); lsSet('coachpt:seen', JSON.stringify(ptJ('coachpt:seen', []).concat(ids).slice(-300)));
      box.style.transition = 'opacity .3s, transform .45s cubic-bezier(.2,.9,.25,1.05)'; box.style.opacity = '0'; box.style.transform = 'scale(.96)';
      setTimeout(ptRenderHome, 320); ptPost('/client/read', {code: me.code, key: me.key, ids}).then(ptRefresh).catch(() => {}); return; }
    if(a === 'reply') ptReply();
  });
}
// Reply opens a box right in the card.
function ptReply(){
  const box = document.getElementById('pt-card'); if(!box || box.querySelector('.pt-rep')) return;
  const nb = box.querySelector('.pt-nb');
  const r = document.createElement('div'); r.className = 'pt-rep';
  r.innerHTML = '<textarea rows="2" placeholder="Write a reply…"></textarea><div class="pt-nb"><button data-r="x">Cancel</button><button class="p" data-r="send">Send</button></div>';
  nb.replaceWith(r); const ta = r.querySelector('textarea'); ta.focus();
  r.querySelector('[data-r=x]').onclick = () => ptRenderHome();
  r.querySelector('[data-r=send]').onclick = async () => {
    const t = ta.value.trim(); if(!t) return; const me = ptJ(PT_ME, null), b = r.querySelector('[data-r=send]'); b.textContent = 'Sending…';
    try{ await ptPost('/client/note', {code: me.code, key: me.key, text: t}); try{ sfx('food'); }catch(e){} b.textContent = 'Sent ✓'; setTimeout(ptRefresh, 600); }
    catch(e){ b.textContent = 'Try again'; }
  };
}
// Settings > Your trainer.
function ptRenderSettings(){
  const box = document.getElementById('pt-box'); if(!box) return;
  const me = ptJ(PT_ME, null), st = PT.state || ptJ(PT_STATE, {});
  let h = '';
  if(!me || !me.code){
    h = '<p class="st-note">Let one personal trainer see everything in COACH and send you notes. You can also let them log food for you.</p>' +
      '<input class="pt-in" id="pt-myname" placeholder="Your first name (what your trainer sees)" value="' + esc(loadProfile().name || '') + '"><button class="pt-btn p" data-pts="start">Share with a trainer</button>';
  } else {
    h = '<div class="pt-code"><small>Your code</small><b>' + esc(me.code.slice(0, 3) + ' ' + me.code.slice(3)) + '</b></div>';
    if(st.trainer) h += '<p class="st-note"><b>' + esc(st.trainer.name) + '</b> can see your COACH' + (st.edit ? ' and log food for you' : ' (view only)') + (PT.snapT ? ', last sent ' + ptAgo(PT.snapT) : '') + '.</p>' +
      '<label class="st-row pt-sw"><span class="st-l">Let ' + esc(st.trainer.name) + ' log food and make changes<small>Food, amounts, water and weigh-ins. You see every change on Today.</small></span><input type="checkbox" class="st-sw" id="pt-edit"' + (st.edit ? ' checked' : '') + '></label><div class="pt-row"><button class="pt-btn" data-pts="send">Send now</button><button class="pt-btn warn" data-pts="stop">Stop sharing</button></div>';
    else if(st.pending) h += '<div class="pt-req"><b>' + esc(st.pending.name) + ' wants to see your COACH</b><ol><li>Tap <b>Allow</b> below. ' + esc(st.pending.name) + ' can then see your food, training and weight (view only).</li>' +
      '<li>Want them to log food or change your plan too? Switch on <b>Let ' + esc(st.pending.name) + ' log food and make changes</b>, which shows up here once you allow.</li></ol>' +
      '<p>Don\'t know them? Tap Decline.</p></div><div class="pt-row"><button class="pt-btn" data-pts="no">Decline</button><button class="pt-btn p" data-pts="yes">Allow</button></div>';
    else h += '<p class="st-note">Give this code to your trainer. They open COACH, tap <b>I\'m a personal trainer</b> and type it in. You\'ll be asked to allow them.</p><div class="pt-row"><button class="pt-btn" data-pts="check">Check for a request</button><button class="pt-btn warn" data-pts="stop">Turn off</button></div>';
  }
  if(PT.msg) h += '<p class="pt-res ' + PT.msg.kind + '">' + PT.msg.t + '</p>';
  else if(PT.err) h += '<p class="pt-res bad">Couldn\'t reach COACH sharing just now. Check your signal and try again.</p>';
  h += '<button class="pt-link" data-pts="trainer">I\'m a personal trainer</button>';
  box.innerHTML = h;
  const ed = box.querySelector('#pt-edit');
  if(ed) ed.onchange = async () => { const m = ptJ(PT_ME, null); try{ await ptPost('/client/edit', {code: m.code, key: m.key, allow: ed.checked}); PT.err = ''; }catch(e){ PT.err = e.message; ed.checked = !ed.checked; } ptRefresh(); };
  box.querySelectorAll('[data-pts]').forEach(b => b.onclick = async () => {
    const a = b.dataset.pts; try{ tick(); }catch(e){}
    try{
      if(a === 'start' || a === 'stop') PT.msg = null;
      if(a === 'start'){ const nm = (document.getElementById('pt-myname') || {}).value; if(nm && nm.trim()){ const pf = loadProfile(); pf.name = nm.trim().slice(0, 30); saveProfile(pf); }
        b.textContent = 'Making your code…'; await ptRegister(); PT.err = ''; }
      if(a === 'check'){
        // v206: always say what happened (it used to look like nothing happened).
        b.textContent = 'Checking…'; b.disabled = true; PT.msg = null; PT.err = '';
        for(let i = 0; i < 25 && PT.busy; i++) await new Promise(r => setTimeout(r, 200));
        const st2 = await ptRefresh(), at = new Date().toLocaleTimeString('en-GB', {hour: '2-digit', minute: '2-digit'}), m2 = ptJ(PT_ME, {});
        if(PT.err) PT.msg = {kind: 'bad', t: 'Couldn\'t check just now (no connection?). Try again in a moment.'};
        else if(st2 && st2.pending) PT.msg = {kind: 'ok', t: 'Request found from <b>' + esc(st2.pending.name) + '</b>. Follow the steps above.'};
        else if(st2 && st2.trainer) PT.msg = {kind: 'ok', t: esc(st2.trainer.name) + ' is already connected.'};
        else PT.msg = {kind: 'none', t: 'No request yet (checked ' + at + '). Make sure your trainer tapped <b>I\'m a personal trainer</b> and typed <b>' + esc(String(m2.code || '').slice(0, 3) + ' ' + String(m2.code || '').slice(3)) + '</b>. COACH also checks by itself every few minutes.'};
        ptRenderSettings();
        if(st2 && st2.pending){ try{ sfx('protein'); buzz(); }catch(e){} const q = document.querySelector('#pt-box .pt-req'); if(q){ q.classList.add('pt-flash'); q.scrollIntoView({behavior: 'smooth', block: 'center'}); } }
        return;
      }
      if(a === 'send'){ await ptSendSnap(true); }
      if(a === 'yes' || a === 'no') PT.msg = {kind: 'ok', t: a === 'yes' ? 'Allowed. Your trainer can see your COACH now.' : 'Declined. They\'ve been told.'};
      if(a === 'yes' || a === 'no'){ const m = ptJ(PT_ME, null); await ptPost('/client/answer', {code: m.code, key: m.key, allow: a === 'yes'}); }
      if(a === 'stop'){ if(!confirm('Stop sharing? Your trainer loses access and the copy and notes are deleted.')) return;
        const m = ptJ(PT_ME, null); await ptPost('/client/stop', {code: m.code, key: m.key}); CS.removeItem(PT_ME); lsSet(PT_STATE, '{}'); PT.state = null; PT.snapHash = ''; }
      if(a === 'trainer'){ try{ closeSheet('target-backdrop'); }catch(e){} document.querySelectorAll('.sheet-backdrop.open').forEach(x => { try{ closeSheet(x.id); }catch(e){} }); return ptTrainerStart(); }
    }catch(e){ PT.err = e.message; }
    ptRefresh(); ptRenderSettings();
  });
}

/* ================= the trainer ================= */
function ptTrainerOn(){ try{ return CS.getItem('coachpt:role') === 'trainer'; }catch(e){ return false; } }
function ptRoot(){
  let el = document.getElementById('pt-root');
  if(!el){ el = document.createElement('div'); el.id = 'pt-root'; document.body.appendChild(el); }
  el.style.display = ''; document.documentElement.classList.add('pt-lock');
  try{ const l = document.getElementById('launch'); if(l){ l.style.display = 'none'; document.documentElement.classList.remove('ln-lock'); window.COACH_LAUNCH_ON = false; } }catch(e){}
  return el;
}
function ptTrainerStart(){
  lsSet(PT_ROLE, 'trainer');
  const t = ptJ(PT_TR, null);
  if(t && t.code) return ptTrainerOpen();
  const el = ptRoot();
  el.innerHTML = '<div class="pt-sc"><div class="pt-amb"></div><div class="pt-w"><button class="pt-x" data-ptx="self">Use COACH for myself</button>' +
    '<div class="pt-q">Coach a client</div><p class="pt-qs">Ask your client for the code in their COACH (Settings → Your trainer).</p>' +
    '<label class="pt-f"><span>Your name</span><input id="pt-tn" autocomplete="name" placeholder="e.g. Sam"></label>' +
    '<label class="pt-f"><span>Client code</span><input id="pt-tc" autocapitalize="characters" autocomplete="off" maxlength="7" placeholder="ABC 123"></label>' +
    '<div class="pt-err" id="pt-terr"></div><button class="pt-cta" id="pt-tgo">Ask to connect</button></div></div>';
  el.querySelector('#pt-tgo').onclick = async () => {
    const name = el.querySelector('#pt-tn').value.trim(), code = el.querySelector('#pt-tc').value.toUpperCase().replace(/[^A-Z0-9]/g, ''), er = el.querySelector('#pt-terr');
    if(!name || code.length !== 6){ er.textContent = 'Add your name and the 6-character code.'; return; }
    const tr = {code, key: ptKey(), name}; er.textContent = '';
    try{ const r = await ptPost('/trainer/request', {code, key: tr.key, name}); if(r.error) throw new Error(r.error);
      CS.setItem(PT_TR, JSON.stringify(tr)); ptTrainerOpen(); }
    catch(e){ er.textContent = /no such/.test(e.message) ? 'No client has that code. Check it with them.' : /already/.test(e.message) ? 'That client already has a trainer.' : 'Couldn\'t connect: ' + e.message; }
  };
  ptWireX(el);
}
function ptWireX(el){ el.querySelectorAll('[data-ptx]').forEach(b => b.onclick = () => { const a = b.dataset.ptx;
  if(a === 'self'){ if(!confirm('Leave the trainer view? You can come back from Settings → Your trainer.')) return; CS.removeItem(PT_ROLE); ptClose(); try{ if(typeof obNeeded === 'function' && obNeeded()) obOpen(0); }catch(e){} }
  if(a === 'refresh') ptTrainerOpen(true);
  // v223: a lost connection is mended in one tap: the same trainer asks again; the client taps Allow.
  if(a === 'again'){ const t = ptJ(PT_TR, null); if(!t) return ptTrainerStart(); b.textContent = '…';
    ptPost('/trainer/request', {code: t.code, key: t.key, name: t.name || 'Your trainer'})
      .then(r => { if(r && r.error) throw new Error(r.error); ptTrainerOpen(true); })
      .catch(e => { b.textContent = /already/.test(e.message) ? 'Another trainer is connected' : 'Try again'; }); }
  if(a === 'forget'){ if(!confirm('Disconnect from this client?')) return; const t = ptJ(PT_TR, null); if(t) ptPost('/trainer/leave', {code: t.code, key: t.key}).catch(() => {}); CS.removeItem(PT_TR); ptTrainerStart(); }
}); }
function ptClose(){ const el = document.getElementById('pt-root'); if(el){ el.style.display = 'none'; el.innerHTML = ''; } document.documentElement.classList.remove('pt-lock'); clearTimeout(PT.poll); }
async function ptTrainerOpen(manual){
  const t = ptJ(PT_TR, null); if(!t) return ptTrainerStart();
  const el = ptRoot();
  if(!el.firstChild || manual === undefined) el.innerHTML = '<div class="pt-sc"><div class="pt-amb"></div><div class="pt-w"><div class="pt-load">Loading…</div></div></div>';
  let r; try{ r = await ptPost('/trainer/view', {code: t.code, key: t.key}); }catch(e){ r = {status: 'error', error: e.message}; }
  clearTimeout(PT.poll);
  if(r.status === 'pending' || r.status === 'denied' || r.status === 'error'){
    el.innerHTML = '<div class="pt-sc"><div class="pt-amb"></div><div class="pt-w pt-wait"><div class="pt-orb"></div><div class="pt-q">' +
      (r.status === 'pending' ? 'Waiting for your client' : r.status === 'denied' ? 'Not connected' : 'Can\'t reach COACH sharing') + '</div><p class="pt-qs">' +
      (r.status === 'pending' ? 'They\'ll see a request to allow you next time they open COACH. This page checks by itself.' : r.status === 'denied' ? 'This code isn\'t connected to you right now. Tap Ask to connect again, then your client taps Allow in COACH.' : esc(r.error || '')) + '</p>' +
      (r.status === 'denied' ? '<button class="pt-cta" data-ptx="again">Ask to connect again</button><button class="pt-x2" data-ptx="refresh">Check again</button>' : '<button class="pt-cta" data-ptx="refresh">Check again</button>') + '<button class="pt-x2" data-ptx="forget">Use a different code</button><button class="pt-x2" data-ptx="self">Use COACH for myself</button></div></div>';
    ptWireX(el);
    if(r.status === 'pending') PT.poll = setTimeout(() => { if(document.getElementById('pt-root').style.display !== 'none') ptTrainerOpen(true); }, 15000);
    return;
  }
  let s = null; try{ s = r.data ? JSON.parse(r.data) : null; }catch(e){}
  PT.view = {s, at: r.at, notes: r.notes || [], edit: !!r.edit, queue: r.queue || [], seen: r.seen || null, client: r.client || null};
  ptDash(el, t);
  PT.poll = setTimeout(() => { if(!document.hidden && document.getElementById('pt-root').style.display !== 'none') ptTrainerOpen(true); }, 120000);
}
/* v197: the trainer's view, all of COACH, read-only, in five tabs:
   Overview · Food · Training · Body · Notes. Works with an older (v1) snapshot too. */
const PTV = {tab: 'over', day: null};
function ptDash(el, t){
  const V = PT.view, s = V.s, sc0 = el.querySelector('.pt-sc'), keep = sc0 ? sc0.scrollTop : 0;
  const fmt = n => n == null || isNaN(n) ? '–' : fmtK(Math.round(n));
  const tone = x => x === 'good' ? '#7fe0b0' : x === 'part' ? '#e8c25a' : x === 'bad' ? '#ff8a7a' : 'rgba(255,255,255,.08)';
  const dlong = ds => asDate(ds).toLocaleDateString('en-GB', {weekday: 'short', day: 'numeric', month: 'short'});
  const unread = (V.notes || []).filter(n => n.from === 'client' && !n.read).length;
  const TABS = [['over', 'Overview'], ['food', 'Food'], ['train', 'Training'], ['body', 'Body'], ['notes', 'Notes']];
  let h = '<div class="pt-sc"><div class="pt-amb"></div><div class="pt-nav" id="pt-nav">' + esc(s ? s.name : 'Client') + '</div>';
  h += '<div class="pt-top"><div><small>Coach · ' + esc(t.name) + '</small><h1>' + esc(s ? s.name : 'Your client') + '</h1></div><span class="pt-live"><i></i>' + (V.seen && Date.now() - V.seen < 240000 ? 'LIVE' : 'SYNCED') + '</span></div>';
  h += '<div class="pt-ro"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>' + (V.edit ? 'You can log food and make changes' : 'View only') + ' · updated ' + (V.at ? ptAgo(V.at) : 'never') + '</div>';
  { const ck = ptClock(s ? s.name : 'your client'), op = V.seen && Date.now() - V.seen < 240000; if(ck || V.seen) h += '<div class="pt-when">' + (ck ? '<b>' + esc(ck) + '</b>' : '') + '<span>' + (op ? 'COACH is open on their phone' : V.seen ? 'COACH last open ' + ptAgo(V.seen) : '') + '</span></div>'; }
  h += '<div class="pt-tabs" role="tablist">' + TABS.map(x => '<button role="tab" data-ptt="' + x[0] + '" class="' + (PTV.tab === x[0] ? 'on' : '') + '">' + x[1] + (x[0] === 'notes' && unread ? '<i></i>' : '') + '</button>').join('') + '</div>';
  h += '<div class="pt-body">';
  if(!s && PTV.tab !== 'notes'){ h += '<p class="pt-qs" style="padding:20px 4px">Connected. Your client\'s COACH sends its first update next time they open it.</p>'; }
  else if(PTV.tab === 'over') h += ptOver(s, V, fmt, tone, dlong);
  else if(PTV.tab === 'food') h += ptFood(s, fmt, tone, dlong);
  else if(PTV.tab === 'train') h += ptTrain(s, dlong);
  else if(PTV.tab === 'body') h += ptBody(s, fmt);
  else h += ptNotesHTML(s, V);
  h += '</div><div class="pt-foot"><button data-ptx="refresh">Refresh</button><button data-ptx="forget">Disconnect</button><button data-ptx="self">Use COACH for myself</button></div></div>';
  el.innerHTML = h;
  const sc2 = el.querySelector('.pt-sc'); sc2.scrollTop = keep;
  const nav = el.querySelector('#pt-nav'); sc2.addEventListener('scroll', () => nav.classList.toggle('on', sc2.scrollTop > 60), {passive: true});
  el.querySelectorAll('[data-ptt]').forEach(b => b.onclick = () => { PTV.tab = b.dataset.ptt; try{ buzz('tap'); }catch(e){} ptDash(el, t); const tb = el.querySelector('.pt-tabs'); if(tb && sc2.scrollTop > tb.offsetTop) sc2.scrollTop = tb.offsetTop - 50; });
  el.querySelectorAll('[data-ptd]').forEach(b => b.onclick = () => { PTV.day = b.dataset.ptd; PTV.tab = 'food'; ptDash(el, t); });
  el.querySelectorAll('[data-ptgo]').forEach(b => b.onclick = () => { PTV.tab = b.dataset.ptgo; ptDash(el, t); });
  const sel = el.querySelector('.pt-days .on'); if(sel){ const st = sel.parentNode; st.scrollLeft = Math.max(0, sel.offsetLeft - st.clientWidth / 2 + sel.offsetWidth / 2); }
  const send = el.querySelector('#pt-send');
  if(send) send.onclick = async () => {
    const ta = el.querySelector('#pt-txt'), txt = ta.value.trim(), cs = el.querySelector('#pt-cs'); if(!txt) return;
    cs.textContent = 'Sending…';
    try{ await ptPost('/trainer/note', {code: t.code, key: t.key, text: txt}); ta.value = ''; try{ sfx('food'); }catch(e){} ptTrainerOpen(true); }
    catch(e){ cs.textContent = 'Not sent: ' + e.message; }
  };
  if(V.edit) ptWireEdit(el, t);
  ptWireX(el);
}
/* v197: what a trainer can change, when their client allows it. Every change goes to the
   client's phone through the sharing helper and is applied there (shown as "waiting" here
   until it is). */
async function ptChange(t, ch){
  if(!ch.cid) ch = Object.assign({}, ch, {cid: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)});
  const r = await ptPost('/trainer/change', {code: t.code, key: t.key, change: ch});
  if(r && r.change){ PT.view.queue = (PT.view.queue || []).concat([r.change]); }
  return r;
}
function ptToast(msg){ let x = document.getElementById('pt-toast'); if(!x){ x = document.createElement('div'); x.id = 'pt-toast'; document.body.appendChild(x); }
  x.textContent = msg; x.className = 'on'; clearTimeout(ptToast.t); ptToast.t = setTimeout(() => { x.className = ''; }, 2400); }
function ptQueueAdd(entry){
  const f = PT.addFor; PT.addFor = null;
  const t = ptJ(PT_TR, null), e = Object.assign({}, entry, {meal: f.meal}); delete e.id; delete e.upd; delete e.at;
  try{ buzz(); sfx('food'); }catch(err){}
  try{ closeSheet('add-backdrop'); closeSheet('scan-backdrop'); closeSheet('portion-backdrop'); }catch(err){}
  ptAddDone();
  ptChange(t, {op: 'add', d: f.d, entry: e}).then(() => { ptToast('Sent: ' + e.name); ptDash(ptRoot(), t); }).catch(err => ptToast('Not sent: ' + err.message));
}
function ptAddDone(){
  PT.addFor = null;
  const b = document.getElementById('pt-add-banner'); if(b) b.remove();
  const el = document.getElementById('pt-root'); if(el && ptTrainerOn()){ el.style.display = ''; document.documentElement.classList.add('pt-lock'); }
}
function ptTrainerAdd(d, meal){
  const s = PT.view && PT.view.s;
  PT.addFor = {d, meal};
  const el = document.getElementById('pt-root'); el.style.display = 'none'; document.documentElement.classList.remove('pt-lock');
  try{ selectMeal(meal); disarmBarcode(); }catch(e){}
  openSheet('add-backdrop');
  const sh = document.querySelector('#add-backdrop .sheet');
  if(sh && !document.getElementById('pt-add-banner')){ const b = document.createElement('div'); b.id = 'pt-add-banner'; b.className = 'fuel-banner pt-add-banner';
    b.innerHTML = '<span><b>Logging for ' + esc(s ? s.name : 'your client') + '</b>' + esc(meal) + ' · ' + asDate(d).toLocaleDateString('en-GB', {weekday: 'short', day: 'numeric', month: 'short'}) + ' · goes to their phone</span>';
    const hd = sh.querySelector('.sheet-handle'); sh.insertBefore(b, hd ? hd.nextSibling : sh.firstChild); }
}
function ptWireEdit(el, t){
  el.querySelectorAll('[data-pta]').forEach(b => b.onclick = async ev => {
    ev.stopPropagation(); const a = b.dataset.pta, d = PTV.day; try{ tick(); }catch(e){}
    try{
      if(a === 'add') return ptTrainerAdd(d, b.dataset.m || 'Snack');
      if(a === 'water'){ await ptChange(t, {op: 'water', d, ml: 250}); ptToast('Sent: +250 ml water'); }
      if(a === 'weigh'){ const v = prompt('Weigh-in for this day (kg)'); const kg = Number(String(v || '').replace(',', '.')); if(!(kg >= 25 && kg <= 350)) return; await ptChange(t, {op: 'weight', d, kg: Math.round(kg * 10) / 10}); ptToast('Sent: weigh-in ' + kg + ' kg'); }
      if(a === 'save'){ const row = b.closest('.pt-ed'), g = Number(row.querySelector('input').value); if(!(g > 0)) return; await ptChange(t, {op: 'amt', d, id2: b.dataset.id, g: Math.round(g)}); ptToast('Sent: new amount'); }
      if(a === 'del'){ if(!confirm('Remove this food from your client\'s day?')) return; await ptChange(t, {op: 'del', d, id2: b.dataset.id}); ptToast('Sent: removed'); }
      ptDash(el, t);
    }catch(e){ ptToast('Not sent: ' + e.message); }
  });
  el.querySelectorAll('.pt-food[data-pte]').forEach(r => r.onclick = () => {
    const open = r.nextElementSibling && r.nextElementSibling.classList.contains('pt-ed');
    el.querySelectorAll('.pt-ed').forEach(x => x.remove()); if(open) return;
    const g = r.dataset.g, id = r.dataset.pte;
    r.insertAdjacentHTML('afterend', '<div class="pt-ed">' + (g ? '<input type="number" inputmode="decimal" value="' + g + '"><span>g</span><button data-pta="save" data-id="' + esc(id) + '">Save</button>' : '<span class="pt-sub" style="flex:1;margin:0">No weight to change</span>') + '<button class="del" data-pta="del" data-id="' + esc(id) + '">Remove</button></div>');
    ptWireEdit(el, t);
  });
}
function ptAvg(days, n){
  const from = ymd(addDays(ptNow(), -(n - 1))), ds = days.filter(d => d.d >= from && d.kcal > 0 && d.d !== ymd(ptNow()));
  const a = k => ds.length ? ds.reduce((x, d) => x + (Number(d[k]) || 0), 0) / ds.length : null;
  return {n: ds.length, kcal: a('kcal'), p: a('p'), c: a('c'), f: a('f'), water: a('water'), on: ds.filter(d => d.tone === 'good').length,
    score: ds.filter(d => d.score != null).length ? ds.filter(d => d.score != null).reduce((x, d) => x + d.score, 0) / ds.filter(d => d.score != null).length : null};
}
function ptBar(v, of, col){ const p = of ? Math.max(0, Math.min(100, v / of * 100)) : 0; return '<div class="pt-bar"><i style="width:' + p.toFixed(0) + '%;background:' + col + '"></i></div>'; }
function ptOver(s, V, fmt, tone, dlong){
  const td = s.days.find(d => d.d === ymd(ptNow())) || {kcal: 0, p: 0, score: null, water: 0, wgoal: 0};
  const T = td.t || s.targets;
  let h = '<div class="pt-sh"><h2>Today</h2><span>' + dlong(ymd(ptNow())) + '</span></div>';
  h += '<div class="pt-card"><div class="pt-stat3"><div><b>' + fmt(td.kcal) + '</b><span>of ' + fmt(T.kcal) + ' kcal</span>' + ptBar(td.kcal, T.kcal, '#7fe0b0') + '</div><div><b>' + fmt(td.p) + 'g</b><span>of ' + fmt(T.protein) + 'g protein</span>' + ptBar(td.p, T.protein, '#c49bff') + '</div><div><b>' + (td.score == null ? '–' : td.score) + '</b><span>day score</span>' + ptBar(td.score || 0, 100, '#f6c86b') + '</div></div>' +
    (td.wgoal ? '<div class="pt-line"><span>Water</span><b>' + (td.water / 1000).toFixed(1) + ' / ' + (td.wgoal / 1000).toFixed(1) + ' L</b></div>' : '') + '</div>';
  const wk = []; for(let i = 6; i >= 0; i--){ const d = addDays(ptNow(), -i); wk.push({d, x: s.days.find(z => z.d === ymd(d))}); }
  h += '<div class="pt-sh"><h2>This week</h2><span>tap a day to see the food</span></div><div class="c2-week pt-wk">' + wk.map((w, i) => '<button class="c2-wd' + (i === 6 ? ' sel' : '') + '" data-ptd="' + ymd(w.d) + '"><span>' + w.d.toLocaleDateString('en-GB', {weekday: 'narrow'}) + '</span><i style="box-shadow:inset 0 0 0 2px ' + tone(w.x && w.x.tone) + '">' + w.d.getDate() + '</i></button>').join('') + '</div>';
  const a = ptAvg(s.days, 28), wos = (s.workouts || []).filter(w => w.d >= ymd(addDays(ptNow(), -27)));
  const ws = s.weight || [], w28 = ws.filter(x => x.d >= ymd(addDays(ptNow(), -28)));
  const wch = w28.length > 1 ? w28[w28.length - 1].kg - w28[0].kg : null;
  h += '<div class="pt-sh"><h2>Last 4 weeks</h2><span>' + a.n + ' days logged</span></div><div class="pt-tiles">' +
    '<div><b>' + fmt(a.kcal) + '</b><span>kcal a day</span></div><div><b>' + fmt(a.p) + 'g</b><span>protein a day</span></div>' +
    '<div><b>' + a.on + '<s>/' + a.n + '</s></b><span>days on target</span></div><div><b>' + (a.score == null ? '–' : Math.round(a.score)) + '</b><span>avg day score</span></div>' +
    '<div><b>' + (wos.length / 4).toFixed(1) + '</b><span>sessions a week</span></div><div><b>' + (wch == null ? '–' : (wch >= 0 ? '+' : '') + wch.toFixed(1)) + '<s> kg</s></b><span>weight change</span></div></div>';
  const lw = (s.workouts || []).slice(-1)[0];
  if(lw) h += '<div class="pt-sh"><h2>Last session</h2><span>' + dlong(lw.d) + '</span></div><button class="pt-card pt-link" data-ptgo="train"><div class="pt-line big"><span>' + esc(lw.name) + '</span><b>' + (lw.score != null ? lw.score.toFixed(1) + '<s>/10</s>' : '') + '</b></div><div class="pt-sub">' + lw.mins + ' min · ' + lw.ex.length + ' exercises · ' + lw.ex.reduce((n, e) => n + e.sets.length, 0) + ' sets' + (lw.energy ? ' · energy ' + lw.energy + '/5' : '') + '</div></button>';
  const ln = (V.notes || []).slice(-1)[0];
  if(ln) h += '<div class="pt-sh"><h2>Latest note</h2><span>' + ptAgo(ln.at) + '</span></div><button class="pt-card pt-link" data-ptgo="notes"><div class="pt-sub" style="color:#d8dce2">' + (ln.from === 'trainer' ? 'You: ' : esc(s.name) + ': ') + esc(ln.text.slice(0, 160)) + '</div></button>';
  return h;
}
function ptFood(s, fmt, tone, dlong){
  const days = s.days.slice(); const today = ymd(ptNow());
  if(!PTV.day || !days.some(d => d.d === PTV.day)) PTV.day = (days.find(d => d.d === today) || days[days.length - 1] || {}).d;
  let h = '<div class="pt-days">' + days.map(d => { const dt = asDate(d.d); return '<button data-ptd="' + d.d + '" class="' + (d.d === PTV.day ? 'on' : '') + '"><span>' + dt.toLocaleDateString('en-GB', {weekday: 'short'}) + '</span><b>' + dt.getDate() + '</b><i style="background:' + tone(d.tone) + '"></i></button>'; }).join('') + '</div>';
  const x = days.find(d => d.d === PTV.day);
  if(!x){ return h + '<p class="pt-qs">Nothing logged yet.</p>'; }
  const T = x.t || s.targets;
  h += '<div class="pt-sh"><h2>' + dlong(x.d) + '</h2><span>' + (x.done ? 'finished ✓' : x.skip ? 'skipped (counts toward nothing)' : x.d === today ? 'in progress' : 'not finished') + (x.train ? ' · training day' : '') + '</span></div>';
  h += '<div class="pt-card"><div class="pt-stat3"><div><b>' + fmt(x.kcal) + '</b><span>of ' + fmt(T.kcal) + ' kcal</span>' + ptBar(x.kcal, T.kcal, '#7fe0b0') + '</div><div><b>' + fmt(x.p) + 'g</b><span>of ' + fmt(T.protein) + 'g protein</span>' + ptBar(x.p, T.protein, '#c49bff') + '</div><div><b>' + (x.score == null ? '–' : x.score) + '</b><span>day score</span>' + ptBar(x.score || 0, 100, '#f6c86b') + '</div></div>' +
    '<div class="pt-line"><span>Carbs · fat</span><b>' + fmt(x.c) + 'g · ' + fmt(x.f) + 'g</b></div>' +
    '<div class="pt-line"><span>Water</span><b>' + ((x.water || 0) / 1000).toFixed(1) + (x.wgoal ? ' / ' + (x.wgoal / 1000).toFixed(1) : '') + ' L</b></div>' +
    ((x.parts || []).length ? '<div class="pt-parts">' + x.parts.map(p => '<div><span>' + esc(p.l) + '</span>' + ptBar(p.pct == null ? 0 : p.pct, 100, p.pct == null ? 'transparent' : p.pct >= 80 ? '#7fe0b0' : p.pct >= 50 ? '#f6c86b' : '#ff8a7a') + '<em>' + (p.pct == null ? '–' : p.pct) + '</em></div>').join('') + '</div>' : '') + '</div>';
  const meals = ['Breakfast', 'Lunch', 'Snack', 'Dinner'], MC = {Breakfast: '#f7c75a', Lunch: '#7fe0b0', Snack: '#ff9fb2', Dinner: '#8fb4ff'};
  const other = x.foods.filter(z => !z.s && meals.indexOf(z.m) < 0);
  const qcol = q => q == null ? 'rgba(255,255,255,.15)' : q >= 70 ? '#7fe0b0' : q >= 45 ? '#f6c86b' : '#ff8a7a';
  const E = PT.view && PT.view.edit;
  const row = z => '<div class="pt-food' + (E && z.id ? ' ed' : '') + '"' + (E && z.id ? ' data-pte="' + esc(z.id) + '" data-g="' + (z.g || '') + '"' : '') + '><i style="background:' + qcol(z.q) + '"></i><div><b>' + esc(z.n) + '</b><small>' + [z.b, z.g ? z.g + ' g' : '', z.p != null ? z.p + 'g P' : '', z.c != null ? z.c + 'g C' : '', z.f != null ? z.f + 'g F' : '', z.by ? 'added by ' + z.by : ''].filter(Boolean).map(esc).join(' · ') + '</small></div><em>' + fmt(z.k) + '</em></div>';
  if(E){
    const q = (PT.view.queue || []).filter(c => c.d === x.d);
    h += '<div class="pt-acts"><button data-pta="add" data-m="' + (x.d === today ? (h => h < 11 ? 'Breakfast' : h < 15 ? 'Lunch' : h < 18 ? 'Snack' : 'Dinner')(ptNow().getHours()) : 'Snack') + '">+ Log food</button><button data-pta="water">+ 250 ml water</button><button data-pta="weigh">Weigh-in</button></div>';
    if(q.length) h += '<div class="pt-pend"><b>Waiting for ' + esc(s.name) + '\'s phone</b>' + q.map(c => '<div>' + (c.op === 'add' ? '+ ' + esc(c.entry.name) + ' · ' + esc(c.entry.meal || '') : c.op === 'del' ? '− remove a food' : c.op === 'amt' ? 'new amount: ' + c.g + ' g' : c.op === 'water' ? '+ ' + c.ml + ' ml water' : 'weigh-in ' + c.kg + ' kg') + '</div>').join('') + '<small>It goes in next time they open COACH' + (PT.view && PT.view.seen ? ' (last opened ' + ptAgo(PT.view.seen) + ')' : '') + '.</small></div>';
  }
  if(!x.foods.length) h += '<div class="pt-card"><p class="pt-sub">Nothing logged this day.' + (E ? ' Use + Log food above.' : '') + '</p></div>';
  else h += '<div class="pt-grp">' + meals.concat(other.length ? ['Other'] : []).map(m => { const f = m === 'Other' ? other : x.foods.filter(z => z.m === m && !z.s); if(!f.length) return '';
      return '<div class="pt-meal"><div class="pt-mh"><i style="background:' + (MC[m] || '#9aa1ab') + '"></i><b>' + m + '</b><span>' + fmt(f.reduce((n, z) => n + (z.k || 0), 0)) + ' kcal</span>' + (E && m !== 'Other' ? '<button class="pt-plus" data-pta="add" data-m="' + m + '" aria-label="Add to ' + m + '">+</button>' : '') + '</div>' + f.map(row).join('') + '</div>'; }).join('') +
    (x.foods.some(z => z.s) ? '<div class="pt-meal"><div class="pt-mh"><i style="background:#c49bff"></i><b>Supplements</b><span></span></div><div class="pt-sub" style="padding:6px 0 10px 19px">' + esc(x.foods.filter(z => z.s).map(z => z.n).join(', ')) + '</div></div>' : '') + '</div>';
  const a7 = ptAvg(s.days, 7), a28 = ptAvg(s.days, 28);
  const r = (l, k, u) => '<tr><td>' + l + '</td><td>' + (a7[k] == null ? '–' : fmt(k === 'water' ? a7[k] / 1000 * 1000 : a7[k])) + u + '</td><td>' + (a28[k] == null ? '–' : fmt(a28[k])) + u + '</td><td>' + (s.targets[k === 'p' ? 'protein' : k === 'c' ? 'carbs' : k === 'f' ? 'fat' : 'kcal'] != null && k !== 'water' ? fmt(s.targets[k === 'p' ? 'protein' : k === 'c' ? 'carbs' : k === 'f' ? 'fat' : 'kcal']) + u : '') + '</td></tr>';
  h += '<div class="pt-sh"><h2>Averages</h2><span>finished days, today left out</span></div><div class="pt-card"><table class="pt-tbl"><tr><th></th><th>7 days</th><th>28 days</th><th>Target</th></tr>' + r('Calories', 'kcal', '') + r('Protein', 'p', 'g') + r('Carbs', 'c', 'g') + r('Fat', 'f', 'g') +
    '<tr><td>Water</td><td>' + (a7.water == null ? '–' : (a7.water / 1000).toFixed(1) + ' L') + '</td><td>' + (a28.water == null ? '–' : (a28.water / 1000).toFixed(1) + ' L') + '</td><td></td></tr>' +
    '<tr><td>On target</td><td>' + a7.on + '/' + a7.n + '</td><td>' + a28.on + '/' + a28.n + '</td><td></td></tr></table></div>';
  return h;
}
function ptE1(kg, r){ kg = Number(kg) || 0; r = Number(r) || 0; if(kg <= 0 || r <= 0 || r > 12) return 0; return r === 1 ? kg : kg * (1 + r / 30); }
function ptTrain(s, dlong){
  const wos = (s.workouts || []).slice();
  if(!wos.length) return '<div class="pt-card"><p class="pt-sub">No workouts logged yet.</p></div>';
  const from = ymd(addDays(ptNow(), -27)), w28 = wos.filter(w => w.d >= from);
  const prs = w28.reduce((n, w) => n + w.ex.reduce((m, e) => m + (e.all || []).filter(x => x.pr).length, 0), 0);
  let h = '<div class="pt-sh"><h2>Last 4 weeks</h2><span>' + (w28.length / 4).toFixed(1) + ' sessions a week</span></div><div class="pt-tiles three"><div><b>' + w28.length + '</b><span>sessions</span></div><div><b>' + (w28.length ? Math.round(w28.reduce((n, w) => n + w.mins, 0) / w28.length) : '–') + '<s> min</s></b><span>per session</span></div><div><b>' + prs + '</b><span>PBs</span></div></div>';
  // strongest lifts: best estimated max, first vs latest
  const L = {};
  wos.forEach(w => w.ex.forEach(e => { const best = Math.max(0, ...e.sets.map(x => ptE1(x[0], x[1]))); if(!best) return;
    const o = L[e.n] || (L[e.n] = {n: e.n, first: best, last: best, top: 0, times: 0, topSet: null}); o.last = best; o.times++;
    e.sets.forEach(x => { const v = ptE1(x[0], x[1]); if(v > o.top){ o.top = v; o.topSet = x; } }); }));
  const lifts = Object.values(L).filter(o => o.times >= 1).sort((a, b) => b.times - a.times || b.top - a.top).slice(0, 10);
  if(lifts.length) h += '<div class="pt-sh"><h2>Main lifts</h2><span>best set · estimated max · change</span></div><div class="pt-grp">' + lifts.map(o => { const ch = o.first ? (o.last - o.first) / o.first * 100 : 0;
    return '<div class="pt-lift"><div><b>' + esc(o.n) + '</b><small>' + o.times + ' session' + (o.times > 1 ? 's' : '') + ' · best ' + o.topSet[0] + ' kg × ' + o.topSet[1] + '</small></div><em>' + Math.round(o.top) + '<s> kg</s></em><span class="' + (ch > 1 ? 'up' : ch < -1 ? 'dn' : '') + '">' + (o.times < 2 ? '' : (ch >= 0 ? '+' : '') + ch.toFixed(0) + '%') + '</span></div>'; }).join('') + '</div>';
  h += '<div class="pt-sh"><h2>Sessions</h2><span>' + wos.length + ' in the last 4 months</span></div><div class="pt-grp">' + wos.slice().reverse().map(w => {
    const sets = w.ex.reduce((n, e) => n + e.sets.length, 0), vol = Math.round(w.ex.reduce((n, e) => n + e.sets.reduce((m, x) => m + (Number(x[0]) || 0) * (Number(x[1]) || 0), 0), 0));
    return '<details class="pt-wo"><summary><div class="pt-wos"><div><b>' + esc(w.name) + '</b><small>' + dlong(w.d) + ' · ' + w.mins + ' min · ' + sets + ' sets · ' + fmtK(vol) + ' kg' + (w.energy ? ' · energy ' + w.energy + '/5' : '') + '</small></div>' + (w.score != null ? '<em>' + w.score.toFixed(1) + '</em>' : '') + '</div></summary>' +
      w.ex.map(e => { const all = e.all || e.sets.map(x => ({kg: x[0], r: x[1], t: 'n', done: true, pr: 0}));
        return '<div class="pt-exr"><b>' + esc(e.n) + (e.ss ? ' <s>superset ' + esc(e.ss) + '</s>' : '') + '</b><div class="pt-sets">' + all.map((x, i) =>
          '<span class="' + (x.done ? '' : 'miss') + (x.pr ? ' pr' : '') + '">' + (x.t === 'w' ? '<u>W</u>' : x.t === 'd' ? '<u>D</u>' : x.t === 'f' ? '<u>F</u>' : '') + (x.km != null ? x.km + ' km' : x.sec != null ? x.sec + ' s' : (x.kg == null ? 'BW' : x.kg) + ' × ' + (x.r == null ? '–' : x.r)) + (x.pr ? ' ★' : '') + '</span>').join('') + '</div>' + (e.note ? '<div class="pt-sub">' + esc(e.note) + '</div>' : '') + '</div>'; }).join('') +
      (w.missed && Object.keys(w.missed).length ? '<div class="pt-sub"><b>Missed:</b> ' + esc(Object.keys(w.missed).map(k => k + (w.missed[k] ? ' (' + w.missed[k] + ')' : '')).join(', ')) + '</div>' : '') +
      (w.gauge != null ? '<div class="pt-sub"><b>Fuel Gauge:</b> ' + w.gauge + ' / 100</div>' : '') +
      (w.fuel ? '<div class="pt-sub"><b>Before:</b> ' + (w.fuel.none ? 'empty stomach' : esc(w.fuel.items.join(', ')) + (w.fuel.ago ? ' · ' + w.fuel.ago + ' min before' : '')) + '</div>' : '') +
      (w.note ? '<div class="pt-sub"><b>Note:</b> ' + esc(w.note) + '</div>' : '') + '</details>'; }).join('') + '</div>';
  if((s.routines || []).length) h += '<div class="pt-sh"><h2>Routines</h2><span>' + s.routines.length + '</span></div><div class="pt-grp">' + s.routines.map(r =>
    '<details class="pt-wo"><summary><div class="pt-wos"><div><b>' + esc(r.name) + '</b><small>' + r.ex.length + ' exercises · ' + r.ex.reduce((n, e) => n + (e.sets || 0), 0) + ' sets</small></div></div></summary>' +
    r.ex.map(e => '<div class="pt-ex" style="padding-left:0"><span>' + esc(e.n) + '</span><em>' + e.sets + ' sets' + (e.rest ? ' · rest ' + (e.rest >= 60 ? Math.round(e.rest / 60 * 10) / 10 + ' min' : e.rest + ' s') : '') + '</em></div>').join('') + '</details>').join('') + '</div>';
  return h;
}
function ptBody(s, fmt){
  let h = '';
  const ws = s.weight || [];
  if(ws.length){
    const ks = ws.map(x => x.kg), last = ks[ks.length - 1];
    const ago = n => { const c = ws.filter(x => x.d <= ymd(addDays(ptNow(), -n))).slice(-1)[0]; return c ? last - c.kg : null; };
    const pm = v => v == null ? '–' : (v >= 0 ? '+' : '') + v.toFixed(1);
    h += '<div class="pt-sh"><h2>Weight</h2><span>' + ws.length + ' weigh-ins</span></div><div class="pt-card"><div class="pt-tiles three in"><div><b>' + last.toFixed(1) + '<s> kg</s></b><span>latest</span></div><div><b>' + pm(ago(7)) + '</b><span>vs a week ago</span></div><div><b>' + pm(ago(28)) + '</b><span>vs 4 weeks ago</span></div></div>';
    if(ks.length > 2){ const mn = Math.min(...ks), mx = Math.max(...ks), W = 350, H2 = 90;
      const pts = ks.map((k, i) => (i / (ks.length - 1) * W).toFixed(1) + ',' + (H2 - 8 - (k - mn) / Math.max(.1, mx - mn) * (H2 - 16)).toFixed(1)).join(' ');
      h += '<div class="pt-spark"><svg viewBox="0 0 350 90" preserveAspectRatio="none"><defs><linearGradient id="ptw" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#c49bff" stop-opacity=".35"/><stop offset="1" stop-color="#c49bff" stop-opacity="0"/></linearGradient></defs><polygon points="0,90 ' + pts + ' 350,90" fill="url(#ptw)"/><polyline points="' + pts + '" fill="none" stroke="#c49bff" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg><div class="pt-ax"><span>' + asDate(ws[0].d).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'}) + '</span><span>' + mn.toFixed(1) + '–' + mx.toFixed(1) + ' kg</span><span>' + asDate(ws[ws.length - 1].d).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'}) + '</span></div></div>'; }
    h += '</div>';
  }
  const P = s.profile || {}, cap = x => x == null ? x : String(x).charAt(0).toUpperCase() + String(x).slice(1);
  const G = {lose: 'Lose fat', cut: 'Lose fat', gain: 'Build muscle', build: 'Build muscle', bulk: 'Build muscle', maintain: 'Maintain', recomp: 'Recomp'};
  const rows = [['Goal', G[s.goal] || cap(s.goal)], ['Goal weight', P.goalWeight ? P.goalWeight + ' kg' : null], ['Sex', cap(P.sex)], ['Age', P.age], ['Height', P.height ? P.height + ' cm' : null], ['Body fat', P.bodyFat ? P.bodyFat + '%' : null],
    ['Daily target', fmt(s.targets.kcal) + ' kcal'], ['Protein · carbs · fat', fmt(s.targets.protein) + 'g · ' + fmt(s.targets.carbs) + 'g · ' + fmt(s.targets.fat) + 'g']].filter(r => r[1] != null && r[1] !== '');
  h += '<div class="pt-sh"><h2>Profile and targets</h2><span></span></div><div class="pt-card">' + rows.map(r => '<div class="pt-line"><span>' + r[0] + '</span><b>' + esc(String(r[1])) + '</b></div>').join('') + '</div>';
  if((s.systems || []).length){
    h += '<div class="pt-sh"><h2>Body systems</h2><span>today · last 14 days</span></div><div class="pt-grp">' + s.systems.map(y => {
      const col = y.today == null ? 'rgba(255,255,255,.2)' : y.today >= 80 ? '#7fe0b0' : y.today >= 50 ? '#f6c86b' : '#ff8a7a';
      return '<details class="pt-wo"><summary><div class="pt-wos"><div><b>' + esc(y.n) + '</b><small>' + (y.days >= 3 ? y.good.length + ' working · ' + y.bad.length + ' holding back' : 'needs 3 logged days') + '</small></div><em style="color:' + col + '">' + (y.today == null ? '–' : y.today + '%') + '</em></div></summary>' +
        (y.good.length ? '<div class="pt-sys good"><b>Working for them</b>' + y.good.map(g => '<span>' + esc(g.t) + ' <s>' + esc(g.v) + '</s></span>').join('') + '</div>' : '') +
        (y.bad.length ? '<div class="pt-sys bad"><b>Holding it back</b>' + y.bad.map(g => '<span>' + esc(g.t) + ' <s>' + esc(g.v) + '</s></span>').join('') + '</div>' : '') + '</details>'; }).join('') + '</div>';
  }
  return h;
}
function ptNotesHTML(s, V){
  let h = '<div class="pt-sh"><h2>Notes</h2><span>only your client can read them</span></div><div class="pt-compose"><textarea id="pt-txt" rows="3" placeholder="Write a note… they see it next time they open COACH."></textarea><div class="pt-cr"><span id="pt-cs"></span><button id="pt-send">Send</button></div></div>';
  if((V.notes || []).length) h += '<div class="pt-grp pt-thread">' + V.notes.slice().reverse().map(n => '<div class="pt-msg ' + n.from + '"><p>' + esc(n.text) + '</p><small>' + (n.from === 'trainer' ? 'You · ' : esc(s ? s.name : 'Client') + ' · ') + ptAgo(n.at) + (n.from === 'trainer' ? (n.read ? ' · Read ✓' : ' · Sent') : '') + '</small></div>').join('') + '</div>';
  return h;
}

/* ================= v257: the pop-up ================= */
/* Changes a trainer makes pop up the moment they land, on any screen (and when COACH opens, if any are still unseen).
   Each one can be undone; "Looks good" clears them. An undo also tells the trainer, in a note, so they (or Muse) know.
   Changes sent while "Let my trainer make changes" is off are held on the server, and this asks to allow them. */
function ptLine(x){
  const amt = x.t === 'add' ? [x.g ? Math.round(x.g) + ' g' : '', x.kcal ? x.kcal + ' kcal' : ''].filter(Boolean).join(' · ') : '';
  const day = x.d && x.d !== ymd(new Date()) ? asDate(x.d).toLocaleDateString('en-GB', {weekday: 'short', day: 'numeric', month: 'short'}) : '';
  const what = x.t === 'add' ? 'Added to ' + (x.m || 'your day') : x.t === 'del' ? 'Removed' : x.t === 'amt' ? 'Amount ' + (x.g0 ? Math.round(x.g0) + ' g → ' : '') + Math.round(x.g) + ' g' :
    x.t === 'meal' ? 'Moved to ' + x.m : x.t === 'water' ? 'Water' : x.t === 'weight' ? 'Weigh-in' : x.t === 'plan' ? 'Training plan' : x.t === 'macros' ? 'Targets' : 'Change';
  const name = x.t === 'water' ? (Math.abs(x.ml) >= 1000 ? (x.ml / 1000).toFixed(1) + ' L' : x.ml + ' ml') + ' water' : x.t === 'weight' ? x.kg + ' kg' : x.t === 'plan' ? (x.txt || 'Updated') : x.t === 'macros' ? 'Fat ' + x.fat + ' g · carbs ' + x.carbs + ' g' : x.n;
  return {icon: x.t === 'add' ? '+' : x.t === 'del' ? '−' : x.t === 'water' ? '💧' : x.t === 'weight' ? '⚖' : '↻', name, sub: [what, amt, day].filter(Boolean).join(' · ')};
}
function ptCanUndo(x){ return !x.undone && ((x.t === 'add' && x.eid) || (x.t === 'del' && x.was) || (x.t === 'amt' && x.eid && x.g0) || (x.t === 'meal' && x.eid && x.m0) || x.t === 'water'); }
function ptUndo(x){
  const d = asDate(x.d), es = loadEntries(d); let ok = false;
  if(x.t === 'add'){ const i = es.findIndex(e => e.id === x.eid); if(i >= 0){ es.splice(i, 1); saveEntries(d, es); ok = true; } }
  else if(x.t === 'del'){ if(!es.some(e => e.id === x.was.id)){ es.push(x.was); saveEntries(d, es); } ok = true; }
  else if(x.t === 'amt'){ const i = es.findIndex(e => e.id === x.eid); if(i >= 0){ es[i] = ptScale(es[i], x.g0); saveEntries(d, es); ok = true; } }
  else if(x.t === 'meal'){ const i = es.findIndex(e => e.id === x.eid); if(i >= 0){ es[i] = Object.assign({}, es[i], {meal: x.m0}); saveEntries(d, es); ok = true; } }
  else if(x.t === 'water'){ saveWaterMl(d, Math.max(0, loadWater(d) - x.ml)); ok = true; }
  if(!ok) return false;
  try{ histCache = null; renderDay(); renderStreak(); }catch(e){}
  const me = ptJ(PT_ME, null), L = ptLine(x);
  if(me) ptPost('/client/note', {code: me.code, key: me.key, text: 'Undid: ' + L.name + ' (' + L.sub + ')'}).catch(() => {});
  return true;
}
function ptPopClose(){ const el = document.getElementById('pt-pop'); if(!el) return; el.classList.remove('on'); setTimeout(() => el.remove(), 260); }
function ptPopShell(html){
  let el = document.getElementById('pt-pop');
  if(!el){ el = document.createElement('div'); el.id = 'pt-pop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); document.body.appendChild(el); requestAnimationFrame(() => el.classList.add('on')); }
  el.innerHTML = '<div class="pt-pop-card">' + html + '</div>';
  return el;
}
function ptPop(){
  if(ptTrainerOn() || document.hidden) return;
  const all = ptJ(PT_CH, []), L = all.filter(x => !x.seen);
  if(!L.length){ const el = document.getElementById('pt-pop'); if(el && el.dataset.k === 'chg') ptPopClose(); return; }
  const who = L[L.length - 1].by || 'Your trainer', ini = esc(String(who).trim().charAt(0).toUpperCase() || 'T');
  const rows = L.slice().reverse().map(x => { const l = ptLine(x), i = all.indexOf(x);
    return '<div class="pt-pop-row' + (x.undone ? ' undone' : '') + '"><i>' + l.icon + '</i><span><b>' + esc(l.name) + '</b><small>' + esc(x.undone ? 'Undone' : l.sub) + '</small></span>' +
      (ptCanUndo(x) ? '<button data-ptu="' + i + '">Undo</button>' : '') + '</div>'; }).join('');
  const el = ptPopShell('<div class="pt-pop-h"><i>' + ini + '</i><div><b>' + esc(who) + ' updated your log</b><small>' + L.length + ' change' + (L.length > 1 ? 's' : '') + ' · just now</small></div></div>' +
    '<div class="pt-pop-list">' + rows + '</div><button class="pt-pop-ok" data-ptok>Looks good</button>');
  el.dataset.k = 'chg';
  if(!el.dataset.buzzed || el.dataset.buzzed !== String(L.length)){ el.dataset.buzzed = String(L.length); try{ buzz(); sfx('protein'); }catch(e){} }
  el.querySelectorAll('[data-ptu]').forEach(b => b.onclick = () => { try{ tick(); }catch(e){}
    const A = ptJ(PT_CH, []), x = A[Number(b.dataset.ptu)]; if(!x) return;
    if(ptUndo(x)){ x.undone = 1; lsSet(PT_CH, JSON.stringify(A)); ptPop(); } else { b.textContent = 'Gone'; b.disabled = true; } });
  el.querySelector('[data-ptok]').onclick = () => { try{ tick(); }catch(e){} lsSet(PT_CH, JSON.stringify(ptJ(PT_CH, []).map(x => Object.assign(x, {seen: 1})))); ptPopClose(); };
}
function ptAskPop(st){
  if(ptTrainerOn() || document.hidden || document.getElementById('pt-pop')) return;
  const key = (st.ask.at || 0) + ':' + st.held; if(CS.getItem('coachpt:askno') === key) return;
  const who = st.ask.name || (st.trainer && st.trainer.name) || 'Your trainer', ini = esc(String(who).trim().charAt(0).toUpperCase() || 'T');
  const el = ptPopShell('<div class="pt-pop-h"><i>' + ini + '</i><div><b>' + esc(who) + ' wants to update your log</b><small>' + st.held + ' change' + (st.held > 1 ? 's' : '') + ' waiting</small></div></div>' +
    '<p class="pt-pop-p">Let ' + esc(who) + ' add and fix food, water and weigh-ins? Every change pops up here so you can undo it. You can switch this off in Settings.</p>' +
    '<div class="pt-pop-two"><button data-ptno>Not now</button><button class="pt-pop-ok" data-ptyes>Allow</button></div>');
  el.dataset.k = 'ask';
  try{ buzz(); }catch(e){}
  el.querySelector('[data-ptno]').onclick = () => { try{ tick(); }catch(e){} lsSet('coachpt:askno', key); ptPopClose(); };
  el.querySelector('[data-ptyes]').onclick = async () => { const b = el.querySelector('[data-ptyes]'); b.textContent = '…'; const me = ptJ(PT_ME, null);
    try{ const r = await ptPost('/client/edit', {code: me.code, key: me.key, allow: true});
      el.remove(); const done = ptApply(r.queue || []);
      if(done.length) await ptPost('/client/applied', {code: me.code, key: me.key, ids: done});
      ptRefresh(); }catch(e){ b.textContent = 'Try again'; } };
}

/* ================= start-up ================= */
(function ptInit(){
  if(ptTrainerOn()){ setTimeout(() => ptTrainerOpen(), 0); return; }
  try{ ptRenderSettings(); ptRenderHome(); }catch(e){}
  if(ptJ(PT_ME, null)){
    setTimeout(ptRefresh, 600); setTimeout(() => { try{ ptFixMeals(); }catch(e){} }, 2500); setTimeout(() => { try{ ptPop(); }catch(e){} }, 900);
    // v257: every 2.5 s while you're using COACH and have a trainer (a small question, no data), every half minute if it's just left open; v255: was every 12 s,
    // minute if it's just left open, else every 3 minutes.
    setInterval(() => { const st = ptJ(PT_STATE, {}); const gap = !st.trainer ? 170000 : Date.now() - linkTouched < 180000 ? 2400 : 30000; if(!document.hidden && Date.now() - (PT.lastT || 0) > gap) ptRefresh(); }, window.__PT_MS || 2500);
    // Back on screen: ask straight away, even if a question from before the phone slept is still hanging.
    const back = () => { if(document.hidden) return; if(PT.busy && Date.now() - PT.busyT > 6000) PT.busy = false; ptRefresh(); };
    document.addEventListener('visibilitychange', back);
    ['online', 'pageshow'].forEach(k => window.addEventListener(k, back));   // v254: back on signal, or reopened
  }
  // Sends a fresh copy after changes (renderDay runs after every change to the day).
  const _rd = renderDay; renderDay = function(){ const r = _rd.apply(this, arguments); try{ ptSoon(); ptRenderHome(); }catch(e){} return r; };
})();
