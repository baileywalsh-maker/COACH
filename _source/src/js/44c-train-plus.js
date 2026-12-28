/* =====================================================================
   v151: routines rebuilt.

   1. Routine page: a score out of 10, today's target for each exercise,
      ranks, and tips with one-tap fixes when the score is under 8.
   2. Routine editor: hold and drag to reorder, sets and rest per exercise.
   3. Gyms: machines and cables weigh differently at every gym. Bests,
      "previous" numbers and ranks for those use the gym you're at. The
      first time you do an exercise (per gym for machines, once ever for
      free weights) COACH asks you to confirm your best.
   4. Pictures: start and end positions from Free Exercise DB (public
      domain, github.com/yuhonas/free-exercise-db), looped like a clip,
      plus how-to steps, loaded when you open an exercise.
   5. Your week: sets per muscle across all routines.
   6. Workout feedback on the finish screen: session score, next time,
      vs last time, your balance.

   Research behind the scores (kept short in the app):
   - 10-20 hard sets per muscle a week (Schoenfeld 2017; Pelland 2024).
   - Rest over 90 s gives no extra growth (Singer 2024): 2 min default.
   - Reps 5-30 build muscle when sets go close to or to failure.
   - Bailey's own rules: trains to failure, short sessions (25-50 min),
     3-5 sessions a week.

   New keys only: coachtrain:gyms. Workouts get a `gym` field. Routine
   exercises may get `rest`. Everything syncs with Muse (coach* keys).
   ===================================================================== */

const TR_GYM = 'coachtrain:gyms';
const TR_IMG = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/';
const TR_IMG_EXTRA = {'Knee Raise Parallel Bars': 'Knee_Hip_Raise_On_Parallel_Bars'};

/* ---------- pictures ---------- */
function trImgId(name){ const x = trEx(name); return x.img || TR_IMG_EXTRA[name] || ''; }
function trThumb(name){
  // v246: no photo (or no signal) shows the muscle it works, not two letters.
  const id = trImgId(name);
  if(!id) return '<div class="rx-th mu-th">' + muGlyph(name) + '</div>';
  return '<div class="rx-th mu-th">' + muGlyph(name) + '<img loading="lazy" alt="" src="' + TR_IMG + id + '/0.jpg" onerror="const p=this.parentNode.querySelector(\'.rx-play\');if(p)p.remove();this.remove();">' +
    '<span class="rx-play"><svg width="7" height="7" viewBox="0 0 10 10"><path d="M2 1l7 4-7 4z" fill="#fff"/></svg></span></div>';
}
const trHowCache = {};
function trHowTo(name, box){
  const id = trImgId(name); if(!id || !box) return;
  const show = steps => { box.innerHTML = steps && steps.length ? '<div class="section-title">How to do it</div><ol class="rx-steps">' + steps.map(s => '<li>' + esc(s) + '</li>').join('') + '</ol>' : ''; };
  if(trHowCache[id]) return show(trHowCache[id]);
  fetch(TR_IMG + id + '.json').then(r => r.ok ? r.json() : null).then(j => { if(j && Array.isArray(j.instructions)){ trHowCache[id] = j.instructions; show(j.instructions); } }).catch(() => {});
}
function trClipHTML(name){
  const id = trImgId(name); if(!id) return '';
  return '<div class="rx-clip"><img src="' + TR_IMG + id + '/0.jpg" alt=""><img class="b" src="' + TR_IMG + id + '/1.jpg" alt="" onerror="this.remove()"></div>';
}

/* ---------- gyms ---------- */
function trGyms(){
  const g = trJSON(TR_GYM, null) || {};
  if(!Array.isArray(g.list) || !g.list.length) g.list = [{id: 'g1', name: 'My gym'}];
  if(!g.cur || !g.list.some(x => x.id === g.cur)) g.cur = g.list[0].id;
  g.best = g.best || {}; g.asked = g.asked || {};
  return g;
}
function trGymSave(g){ trSave(TR_GYM, g); }
function trGymCur(){ return trGyms().cur; }
function trGymName(){ const g = trGyms(); return (g.list.find(x => x.id === g.cur) || {}).name || 'My gym'; }
// Machines, cables and smith machines weigh differently gym to gym.
function trMachineLike(name){ const x = trEx(name); return x.e === 'Machine' || x.e === 'Cable' || /Smith Machine/.test(name); }
function trGymKey(name){ return trMachineLike(name) ? trGymCur() : 'all'; }
function trGymBase(name){ return (trGyms().best[trGymKey(name)] || {})[name] || null; }
// The history that counts for this exercise right now.
function trGymHistory(name, excludeId){
  let hist = trHistoryOf(name).filter(h => h.id !== excludeId);
  if(trMachineLike(name)){ const cur = trGymCur(); hist = hist.filter(h => h.gym === cur); }
  const base = trGymBase(name);
  if(base && base.how !== 'same') hist = hist.filter(h => (h.start || 0) >= (base.at || 0));
  if(base && base.kg != null && base.how !== 'today') hist = hist.concat([{id: 'base', d: base.d || '', start: base.at || 0, base: true, sets: [{t: 'n', kg: base.kg, reps: base.reps, done: true}]}]);
  return hist;
}
// Does this exercise need its best confirmed before you lift?
function trGymNeeds(name){
  const x = trEx(name); if(x.t !== 'w' && x.t !== 'b') return false;
  const g = trGyms(), key = trGymKey(name);
  if((g.best[key] || {})[name]) return false;
  if(trMachineLike(name)) return !trHistoryOf(name).some(h => h.gym === g.cur);
  return !g.asked[name];
}
function trBestSetEver(name){
  let best = null, e1 = 0;
  // v189: the set with the most load (kg x reps), then the heaviest; bodyweight on reps.
  trHistoryOf(name).forEach(h => h.sets.forEach(s => { if(s.t === 'w') return; const kg = Number(s.kg) || 0, r = Number(s.reps) || 0;
    const v = kg * r * 1000 + kg + r / 1000; if(v > e1){ e1 = v; best = {kg: s.kg, reps: s.reps, d: h.d}; } }));
  return best;
}
// One sheet for every exercise that needs it.
// v160: a plain yes/no per exercise, the first time it's done in COACH (machines: first
// time at each gym). "Yes" keeps the best on record as your PB. "No" makes today's
// session the PB. With nothing on record there's nothing to ask: today sets it.
let trGymQ = null;
function trGymAsk(names, done){
  const list = [...new Set(names)].filter(trGymNeeds);
  if(!list.length){ if(done) done(); return; }
  const rows = list.map(n => { const rec = trBestSetEver(n), mach = trMachineLike(n); return {n, rec, mach, how: rec ? null : 'today'}; });
  const quiet = rows.filter(r => !r.rec);
  if(quiet.length) trGymCommit(quiet);
  const ask = rows.filter(r => r.rec);
  if(!ask.length){ trRefresh(); if(done) done(); return; }
  trGymQ = {rows: ask, done};
  trGymRender(); openSheet('tr-gym-backdrop');
}
function trGymCommit(rows){
  const g = trGyms(), now = Date.now();
  rows.forEach(r => {
    const key = r.mach ? g.cur : 'all';
    const o = {how: r.how === 'same' ? 'same' : 'today', at: now, d: todayYMD()};
    if(o.how === 'same' && r.rec){ o.kg = Number(r.rec.kg) || 0; o.reps = Number(r.rec.reps) || 0; }
    (g.best[key] = g.best[key] || {})[r.n] = o;
    if(!r.mach) g.asked[r.n] = 1;
  });
  trGymSave(g); trUsageCache = null;
}
function trGymRender(){
  const q = trGymQ; if(!q) return;
  const dd = d => d ? asDate(d).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'}) : '';
  const one = q.rows.length === 1;
  let h = '<div class="rx-gym" id="tr-gym-name">📍 ' + esc(trGymName()) + '</div><h3 style="margin:0 0 4px;">' + (one ? 'Is this your PB?' : 'Are these your PBs?') + '</h3>' +
    '<p class="tr-mini" style="font-size:13.5px; margin:0 0 12px;">First time in COACH' + (q.rows.some(r => r.mach) ? ' (machines: first time at this gym)' : '') + '. No = today sets it.</p>';
  q.rows.forEach((r, i) => {
    h += '<div class="rx-ask rx-pb' + (r.how ? ' answered' : '') + '"><div class="rx-ask-h">' + trThumb(r.n) + '<div><b>' + esc(r.n) + '</b><div class="rx-pb-v">' +
      fmtKg(r.rec.kg || 0) + ' kg × ' + r.rec.reps + '<small>' + dd(r.rec.d) + (r.mach ? ' · maybe another gym' : '') + '</small></div></div></div>' +
      '<div class="rx-seg rx-yn"><button data-gh="' + i + ':same" class="yes' + (r.how === 'same' ? ' on' : '') + '">Yes, keep it</button>' +
      '<button data-gh="' + i + ':today" class="no' + (r.how === 'today' ? ' on' : '') + '">No, set it today</button></div></div>';
  });
  const left = q.rows.filter(r => !r.how).length;
  h += '<button class="save-btn" id="tr-gym-ok"' + (left ? ' disabled style="opacity:.45"' : '') + '>' + (left ? left + ' to answer' : 'Done') + '</button>';
  const body = document.getElementById('tr-gym-body'); body.innerHTML = h;
  body.querySelectorAll('[data-gh]').forEach(b => b.onclick = () => { const [i, how] = b.dataset.gh.split(':'); q.rows[+i].how = how; try{ tick(); }catch(e){} trGymRender(); });
  body.querySelector('#tr-gym-ok').onclick = () => {
    if(q.rows.some(r => !r.how)) return;
    trGymCommit(q.rows);
    const d = q.done; trGymQ = null; closeSheet('tr-gym-backdrop'); trRefresh(); if(d) setTimeout(d, HANDOFF);
  };
}
// The gym chip on the Workout tab.
function trGymMenu(){
  const g = trGyms();
  const items = g.list.filter(x => x.id !== g.cur).map(x => ['Switch to ' + x.name, () => { const h = trGyms(); h.cur = x.id; trGymSave(h); trRefresh(); }]);
  items.push(['Rename “' + trGymName() + '”', () => { const n = prompt('Gym name', trGymName()); if(n && n.trim()){ const h = trGyms(); h.list.find(x => x.id === h.cur).name = n.trim().slice(0, 30); trGymSave(h); trRefresh(); } }]);
  items.push(['Add a gym', () => { const n = prompt('New gym name'); if(n && n.trim()){ const h = trGyms(); const id = 'g' + trUid(); h.list.push({id, name: n.trim().slice(0, 30)}); h.cur = id; trGymSave(h); trRefresh(); } }]);
  trMenu(items);
}

/* ---------- muscles and targets ---------- */
// One good extra per muscle (first one not already in the routine wins).
const TR_SUGGEST = {Chest: ['Chest Fly (Machine)', 'Incline Bench Press (Dumbbell)', 'Cable Fly Crossovers'], Back: ['Seated Cable Row - V Grip (Cable)', 'Lat Pulldown (Cable)', 'Chest Supported Row (Machine)'],
  Shoulders: ['Lateral Raise (Cable)', 'Lateral Raise (Dumbbell)', 'Rear Delt Reverse Fly (Cable)'], Biceps: ['Hammer Curl (Dumbbell)', 'Bicep Curl (Cable)', 'Incline Curl (Dumbbell)'],
  Triceps: ['Overhead Triceps Extension (Cable)', 'Triceps Rope Pushdown', 'Skullcrusher (Barbell)'], Quads: ['Leg Extension (Machine)', 'Leg Press (Machine)', 'Hack Squat (Machine)'],
  Hamstrings: ['Seated Leg Curl (Machine)', 'Lying Leg Curl (Machine)', 'Romanian Deadlift (Barbell)'], Glutes: ['Hip Thrust (Barbell)', 'Hip Abduction (Machine)', 'Bulgarian Split Squat'],
  Calves: ['Standing Calf Raise (Machine)', 'Calf Press (Machine)'], Traps: ['Shrug (Dumbbell)', 'Shrug (Barbell)'], Abs: ['Cable Crunch', 'Hanging Leg Raise', 'Crunch (Machine)']};
function trLifts(ex){ return ex.filter(e => { if(e.wu) return false; const t = trEx(e.n).t; return t === 'w' || t === 'b' || t === 'a'; }); }  // v232: warm-up items aren't working sets
// Sets per muscle group a week, from every routine (each done once a week).
// v156: routines are judged by body area, the way they're built: chest, back, legs, shoulders, arms.
// Traps and lower back count as back, calves and glutes as legs, forearms as arms. Abs don't count for or against.
const TR_CAT = {Chest: 'Chest', Lats: 'Back', 'Upper Back': 'Back', 'Lower Back': 'Back', Traps: 'Back', Neck: 'Back',
  Quads: 'Legs', Hamstrings: 'Legs', Glutes: 'Legs', Abductors: 'Legs', Adductors: 'Legs', Calves: 'Legs',
  Shoulders: 'Shoulders', Biceps: 'Arms', Triceps: 'Arms', Forearms: 'Arms'};
const TR_CATS = ['Chest', 'Back', 'Legs', 'Shoulders', 'Arms'];
// Weekly sets per area: 10 per muscle (Schoenfeld 2017). Legs and arms hold two or more muscles each.
const TR_CAT_AIM = {Chest: 10, Back: 10, Legs: 15, Shoulders: 10, Arms: 15};
const TR_SUGGEST_CAT = {Chest: TR_SUGGEST.Chest, Back: TR_SUGGEST.Back, Shoulders: TR_SUGGEST.Shoulders,
  Legs: [...TR_SUGGEST.Quads, ...TR_SUGGEST.Hamstrings], Arms: [...TR_SUGGEST.Biceps, ...TR_SUGGEST.Triceps]};
function trCatOf(name){ return TR_CAT[trEx(name).p] || null; }
// Sets per area per week across all routines: the lift's own area in full, a helper area at half (once).
function trCatSets(rts){
  const out = {}; TR_CATS.forEach(c => out[c] = 0);
  (rts || trJSON(TR_RT, [])).forEach(r => trLifts(r.ex).forEach(e => { const x = trEx(e.n), n = e.sets || 3;
    const c = TR_CAT[x.p]; if(c) out[c] += n;
    const seen = new Set([c]); x.s.forEach(m => { const h = TR_CAT[m]; if(h && !seen.has(h)){ seen.add(h); out[h] += n / 2; } }); }));
  Object.keys(out).forEach(k => out[k] = Math.round(out[k] * 2) / 2);
  return out;
}
function trStep(name){ const x = trEx(name); return x.e === 'Dumbbell' ? 2 : x.e === 'Kettlebell' ? 4 : 2.5; }
const trR25 = v => Math.round(v / 2.5) * 2.5;
// What to lift today. Built for sets taken to failure: judge on set 1.
// v232: a program can give each exercise its own rep range ("10-12", "5", "15sec"): {lo, hi, txt}.
function trRepRange(reps){
  const t = String(reps == null ? '' : reps).replace(/[–—]/g, '-').trim();
  let m = t.match(/^(\d+)\s*-\s*(\d+)$/); if(m && +m[1] <= +m[2]) return {lo: +m[1], hi: +m[2], txt: m[1] + '–' + m[2]};
  m = t.match(/^(\d+)$/); if(m) return {lo: +m[1], hi: +m[1], txt: m[1]};
  return null;
}
function trTarget(name, sets, prog){
  const x = trEx(name); const n = sets || 3;
  const rg = (prog && trRepRange(prog.reps)) || {lo: 8, hi: 12, txt: '8–12'};
  const prev = trPreviousGym(name).filter(s => s.t !== 'w');
  if(x.t === 'c' || x.t === 't'){ const p = prev[0]; return {txt: p ? (p.km ? fmtKg(p.km) + ' km · ' : '') + (p.sec ? fmtMins(p.sec / 60) : '') : 'Warm-up', hint: p ? 'Last: ' + trFmtSet(p, x) : '', aim: p ? trFmtSet(p, x) : '', why: p ? 'last time' : ''}; }
  const reps = prev.map(s => Number(s.reps) || 0).filter(Boolean);
  const s0 = prev[0];
  if(x.t === 'b' || x.t === 'a'){
    const top = reps[0] || 0, own = prog && trRepRange(prog.reps), nx = top && own ? trNextLoad(x, s0, rg, prog, trStep(name), 0) : null;
    const txt = own ? n + ' × ' + rg.txt : n + ' sets · to failure';
    if(nx && (nx.move || !nx.beat)) return {kg: nx.kg, txt, hint: 'Last: ' + reps.join(', ') + ' · ' + nx.why, aim: trLoadTxt(x, nx.kg) + ' × ' + rg.txt, why: nx.short};
    return {txt, hint: top ? 'Last: ' + reps.join(', ') + ' · beat ' + top + ' on set 1' : 'First time: find your max', aim: top ? (top + 1) + '+ reps' : 'As many as you can', why: top ? 'beat last time' : 'first time'};
  }
  if(!s0 || !(Number(s0.kg) >= 0) || !reps.length){
    const b = trGymBase(name);
    if(b && b.kg){ const kk = fmtKg(trR25((b.kg * (1 + (b.reps || 1) / 30)) / (1 + 10 / 30))); return {kg: b.kg, txt: n + ' × ' + rg.txt + ' · ' + kk + ' kg', hint: 'From your best here: ' + fmtKg(b.kg) + ' × ' + b.reps, aim: kk + ' kg × ' + rg.txt, why: 'from your best'}; }
    return {txt: n + ' × ' + rg.txt, hint: 'First time: find a weight you can do ' + rg.txt + ' with', aim: rg.txt + ' reps', why: 'find the weight'};
  }
  const nx = trNextLoad(x, s0, rg, prog, trStep(name), trSessionTrend(name));
  return {kg: nx.kg, txt: n + ' × ' + rg.txt + ' · ' + fmtKg(nx.kg) + ' kg', hint: 'Last: ' + reps.join(', ') + ' · ' + nx.why, aim: fmtKg(nx.kg) + ' kg × ' + (nx.beat ? nx.beat + '+' : rg.txt), why: nx.short};
}
function trLoadTxt(x, kg){ return !kg ? 'Bodyweight' : (x.t === 'b' ? '+' : x.t === 'a' ? '−' : '') + fmtKg(kg) + ' kg'; }
// The exercise as your program sets it (rep range, RIR): from the routine the workout came from, else any routine with it.
function trPlanOf(name, rt){
  const R = trJSON(TR_RT, []), find = r => ((r && r.ex) || []).find(e => e.n === name && !e.wu);
  return find(R.find(r => r.id === rt)) || R.map(find).find(Boolean) || null;
}
/* v247: ONE rule for the next weight, used before a session (trTarget) and after it (trTargetFrom), judged on set 1.
   It reads your reps against your trainer's range, and your RIR against the RIR he set (1 if he set none):
     top of the range, RIR as planned or easier   → heavier (two steps if 2+ easier than planned and the jump is under 10%)
     top of the range, but harder than planned    → same weight until it's done with the planned reps left
     short of the top, but 2+ easier than planned and would have got there → heavier
     well under the range                         → lighter, unless you stopped with reps to spare
   No RIR logged = judged on reps alone, exactly as before. */
function trNextLoad(x, s0, rg, prog, step, trend){
  const kg = Number(s0.kg) || 0, r0 = Number(s0.reps) || 0, has = s0.rir !== '' && s0.rir != null && isFinite(Number(s0.rir));
  const plan = prog && prog.rir !== '' && prog.rir != null && isFinite(Number(prog.rir)) ? Number(prog.rir) : 1, rir = Number(s0.rir), spare = has ? rir - plan : 0;
  const up = x.t === 'a' ? -1 : 1, left = has ? ' with ' + rir + ' left' : '';
  const go = (d, why) => { const to = Math.max(0, kg + up * d * step), by = fmtKg(Math.abs(to - kg)); return {kg: to, move: to !== kg, why, short: to === kg ? 'beat last time' : d > 0 ? (up > 0 ? 'up ' + by + ' kg' : by + ' kg less help') : (up > 0 ? 'a step lighter' : by + ' kg more help')}; };
  const say = by => up > 0 ? 'add ' + fmtKg(by * step) + ' kg' : 'take ' + fmtKg(Math.min(kg, by * step)) + ' kg of help off';
  if(x.t === 'a' && !kg && r0 >= rg.hi) return {kg, move: false, beat: r0 + 1, why: 'beat ' + r0 + ' on set 1', short: 'beat last time'};
  if(r0 >= rg.hi){
    if(has && spare < 0) return {kg, move: false, why: 'hit ' + r0 + left + ' → same weight, aim to finish with ' + plan + ' left', short: 'leave ' + plan + ' in the tank'};
    const two = spare >= 2 && kg > 0 && 2 * step <= kg * .1 ? 2 : 1; return go(two, 'hit ' + r0 + left + ' → ' + say(two));
  }
  if(spare >= 2 && r0 + spare >= rg.hi) return go(1, r0 + left + ' → ' + say(1));
  const drop = x.t !== 'b' && kg > step;
  if(r0 < Math.max(1, rg.lo - 2) && drop) return spare >= 2 ? {kg, move: false, beat: r0 + 1, why: 'only ' + r0 + left + ' → same weight, keep going longer', short: 'closer to failure'} : go(-1, 'only ' + r0 + ' on set 1 → go lighter');
  if(trend < 0 && drop && spare < 1) return go(-1, 'going down → lighter, build back up');
  return {kg, move: false, beat: r0 + 1, why: 'beat ' + r0 + ' on set 1', short: 'beat last time'};
}

function trPreviousGym(name, excludeId){
  if(!trMachineLike(name)) return trPrevious(name, excludeId);
  const cur = trGymCur();
  const h = trHistoryOf(name).find(x => x.id !== excludeId && x.gym === cur);
  if(h) return h.sets;
  const b = trGymBase(name);
  return b && b.kg != null && b.how !== 'today' ? [{t: 'n', kg: b.kg, reps: b.reps, done: true}] : [];
}

/* ---------- routine score ---------- */
function trRtMins(r){
  const pref = trPrefs().rest || 120;
  return Math.round(r.ex.reduce((m, e) => { const x = trEx(e.n);
    if(x.t === 'c' || x.t === 't'){ const p = trPrevious(e.n)[0]; return m + (p && p.sec ? p.sec / 60 : 5); }
    const rest = trSsMid(r.ex, r.ex.indexOf(e)) ? 0 : e.rest != null ? e.rest : pref; return m + (e.sets || 3) * (0.75 + rest / 60); }, 0));
}
function trIsCompound(name){ const x = trEx(name); return x.s.length >= 2 || x.e === 'Barbell' || ['Quads', 'Hamstrings', 'Glutes', 'Lats', 'Upper Back'].indexOf(x.p) >= 0 && x.s.length >= 1; }
function trSessionTrend(name){
  const hist = trGymHistory(name).filter(h => !h.base).slice(0, 3);
  if(hist.length < 2) return null;
  const v = h => Math.max(...h.sets.map(s => trE1rm(s.kg, s.reps) || (Number(s.reps) || 0)));
  const now = v(hist[0]), then = v(hist[hist.length - 1]);
  return now > then * 1.01 ? 1 : now < then * 0.99 ? -1 : 0;
}
function trRtScore(r){
  const lifts = trLifts(r.ex);
  if(!lifts.length) return null;
  const parts = [], tips = [];
  const names = new Set(r.ex.map(e => e.n));
  // 1. Volume: each area this routine trains (chest, back, legs, shoulders, arms) gets its weekly aim.
  // Weighted by sets, so an area with 3 sets here counts a little and the routine's main area counts most.
  const week = trCatSets(); const own = {};
  lifts.forEach(e => { const c = trCatOf(e.n); if(c) own[c] = (own[c] || 0) + (e.sets || 3); });
  const mains = Object.keys(own).sort((a, b) => own[b] - own[a]);
  const ownTot = mains.reduce((t, c) => t + own[c], 0);
  const vol = ownTot ? mains.reduce((t, c) => t + own[c] * Math.min(1, week[c] / TR_CAT_AIM[c]), 0) / ownTot : 1;
  parts.push({n: 'Volume', v: Math.round(vol * 45), max: 45});
  mains.filter(c => week[c] < TR_CAT_AIM[c]).sort((a, b) => own[b] - own[a]).forEach(c => {
    const pick = lifts.map(e => ({e, i: r.ex.indexOf(e)})).filter(o => trCatOf(o.e.n) === c && (o.e.sets || 3) < 4).sort((a, b) => (a.e.sets || 3) - (b.e.sets || 3))[0];
    const head = '<b>' + c + ' gets ' + fmtKg(week[c]) + ' sets a week</b> (aim ' + TR_CAT_AIM[c] + '+). ';
    if(pick) tips.push({t: head + 'Add a set to ' + esc(pick.e.n) + '.', b: '+1 set', a: {k: 'set', i: pick.i}});
    else { const add = (TR_SUGGEST_CAT[c] || []).find(n => !names.has(n) && TR_BY.has(n)); if(add) tips.push({t: head + 'Add ' + esc(add) + '.', b: 'Add', a: {k: 'add', n: add}}); }
  });
  // v158: no Progress part. The score judges the routine, not how the lifts are going (that's on the finish screen).
  // 3. Time: short sessions, 25-50 minutes.
  const mins = trRtMins(r);
  const time = mins < 20 ? 0.5 : mins < 25 ? 0.8 : mins <= 50 ? 1 : Math.max(0.3, 1 - (mins - 50) / 30);
  parts.push({n: 'Time', v: Math.round(time * 20), max: 20});
  if(mins > 55){ const big = lifts.slice().sort((a, b) => (b.sets || 3) - (a.sets || 3))[0]; if(big && (big.sets || 3) > 2) tips.push({t: '<b>About ' + mins + ' min.</b> Take a set off ' + esc(big.n) + ' to keep it short.', b: '−1 set', a: {k: 'unset', i: r.ex.indexOf(big)}}); }
  // 4. Reps: 5-30 reps to failure all build muscle.
  const reps = []; lifts.forEach(e => trPreviousGym(e.n).forEach(s => { if(s.t !== 'w' && Number(s.reps) > 0) reps.push(Number(s.reps)); }));
  const okReps = reps.length ? reps.filter(v => v >= 5 && v <= 30).length / reps.length : 1;
  parts.push({n: 'Reps', v: Math.round(okReps * 20), max: 20});
  lifts.forEach(e => { const p = trPreviousGym(e.n).filter(s => s.t !== 'w'); if(p.length && p.every(s => Number(s.reps) > 30)) tips.push({t: '<b>' + esc(e.n) + ' is over 30 reps.</b> Add weight.'}); });
  // 5. Rest: 90 s+ for big lifts, 60 s+ for small ones.
  const pref = trPrefs().rest || 120;
  const restOk = lifts.filter(e => { if(trSsMid(r.ex, r.ex.indexOf(e))) return true; const rs = e.rest != null ? e.rest : pref; return rs >= (trIsCompound(e.n) ? 90 : 60); }).length / lifts.length;
  parts.push({n: 'Rest', v: Math.round(restOk * 15), max: 15});
  lifts.forEach(e => { if(trSsMid(r.ex, r.ex.indexOf(e))) return; const rs = e.rest != null ? e.rest : pref; if(rs < (trIsCompound(e.n) ? 90 : 60)) tips.push({t: '<b>' + esc(e.n) + ' rests ' + fmtDur(rs) + '.</b> 2 min lets you lift more next set.', b: '2 min', a: {k: 'rest', i: r.ex.indexOf(e)}}); });
  const total = parts.reduce((s, p) => s + p.v, 0);
  return {score: Math.round(total) / 10, parts, tips, mins, sets: lifts.reduce((s, e) => s + (e.sets || 3), 0), mains};
}
function trScoreWord(s){ return s >= 8 ? 'GREAT' : s >= 6.5 ? 'GOOD' : s >= 5 ? 'OK' : 'WEAK'; }
function trScoreCol(s){ return s >= 8 ? '#7fe0b0' : s >= 6.5 ? '#c7e07f' : s >= 5 ? '#e0b95f' : '#e2665f'; }
function trRing(s){
  const c = 2 * Math.PI * 36, col = trScoreCol(s);
  return '<div class="rx-ring"><svg viewBox="0 0 86 86"><circle cx="43" cy="43" r="36" fill="none" stroke="#23272f" stroke-width="8"/>' +
    '<circle cx="43" cy="43" r="36" fill="none" stroke="' + col + '" stroke-width="8" stroke-linecap="round" stroke-dasharray="' + (c * s / 10).toFixed(1) + ' ' + c.toFixed(1) + '"/></svg>' +
    '<b>' + s.toFixed(1) + '<small style="color:' + col + '">' + trScoreWord(s) + '</small></b></div>';
}
// Apply a quick fix to a saved routine.
function trRtApply(id, a){
  const rts = trJSON(TR_RT, []); const r = rts.find(x => x.id === id); if(!r) return;
  if(a.k === 'set' && r.ex[a.i]) r.ex[a.i].sets = Math.min(8, (r.ex[a.i].sets || 3) + 1);
  if(a.k === 'unset' && r.ex[a.i]) r.ex[a.i].sets = Math.max(1, (r.ex[a.i].sets || 3) - 1);
  if(a.k === 'rest' && r.ex[a.i]) r.ex[a.i].rest = 120;
  if(a.k === 'add' && !r.ex.some(e => e.n === a.n)) r.ex.push({n: a.n, sets: 3, rest: 120});
  trSave(TR_RT, rts);
  try{ buzz(); sfx('scan'); }catch(e){}
}

/* ---------- routine page ---------- */
function trOpenRoutine(id){
  const r = trJSON(TR_RT, []).find(x => x.id === id); if(!r) return;
  const sc = trRtScore(r);
  let h = '<div class="rx-hero">' + (sc ? trRing(sc.score) : '') + '<div style="min-width:0;"><div class="rx-h1">' + esc(r.name) + '</div><div class="rx-chips">' +
    '<span class="rx-chip">≈ ' + trRtMins(r) + ' min</span><span class="rx-chip">' + (sc ? sc.sets : r.ex.length) + ' sets</span>' +
    (sc && sc.mains.length ? '<span class="rx-chip">' + esc(sc.mains.slice(0, 3).join(' · ')) + '</span>' : '') + '</div></div></div>';
  if(sc){
    h += '<div class="rx-bars">' + sc.parts.map(p => { const f = p.v / p.max; return '<div class="rx-bar"><span>' + p.n + '<b>' + p.v + '/' + p.max + '</b></span><i><em class="' + (f >= 0.85 ? '' : f >= 0.5 ? 'mid' : 'low') + '" style="width:' + Math.round(f * 100) + '%"></em></i></div>'; }).join('') + '</div>';
    const tips = sc.score < 8 ? sc.tips : sc.tips.filter(t => t.a).slice(0, 1);
    if(sc.score >= 8 && !tips.length) h += '<div class="rx-fix ok">✓<span><b>Great routine.</b> Keep beating set 1 every session.</span></div>';
    tips.slice(0, 4).forEach((t, i) => { h += '<div class="rx-fix">⚡<span>' + t.t + '</span>' + (t.a ? '<button class="rx-q" data-tip="' + i + '">' + t.b + '</button>' : '') + '</div>'; });
    trOpenRoutine.tips = tips;
  }
  h += '<button class="rx-start" id="rx-go">Start routine</button>';
  if(r.ex.length && !r.ex[0].wu) h += '<div class="section-title">Aim for today</div>';
  r.ex.forEach((e, i) => {
    const t = trEx(e.n).t === 'k' ? {txt: 'Check off' + (e.reps ? ' · ' + e.reps.toString().replace(/breaths/, ' breaths') : ''), hint: ''} : e.wu ? {txt: e.reps ? (e.sets || 3) + ' × ' + trRepsTxt(e.reps, true) : (e.sets || 3) + ' rounds', hint: ''} : trTarget(e.n, e.sets, e), rk = e.wu ? null : trRankOf(e.n);
    if(e.wu && (i === 0 || !r.ex[i - 1].wu)) h += '<div class="section-title tr-wuh">Warm-up circuit</div>' + (r.circ ? '<div class="tr-mini tr-wun">' + esc(r.circ) + '</div>' : '');
    if(!e.wu && i > 0 && r.ex[i - 1].wu) h += '<div class="section-title tr-wuh">Working sets</div>';
    h += trSsHead(r.ex, i) + '<button class="rx-ex' + trSsCls(r.ex, i) + '" data-rxo="' + i + '">' + trThumb(e.n) + '<div class="mid"><div class="n">' + esc(e.n) + '</div><div class="t">' + esc(t.txt) + '</div>' +
      (trProgLine(e) ? '<div class="l tr-prog">' + esc(trProgLine(e)) + '</div>' : '') +
      (t.hint ? '<div class="l">' + esc(t.hint) + '</div>' : '') + '</div>' + (rk && rk.tier >= 0 ? '<span class="rk rk' + rk.tier + '">' + TR_RANKS[rk.tier].n.toUpperCase() + '</span>' : '') + '</button>';
  });
  if(!r.ex.length) h += '<div class="tr-empty">No exercises yet. Tap Edit to add some.</div>';
  h += '<div class="rx-two"><button class="tr-ghost" id="rx-edit">Edit routine</button></div>';
  if(sc) h += '<div class="tr-mini" style="margin:10px 2px 0;">Score: sets per muscle each week (aim 10–20), each lift going up, 25–50 min, 5–30 reps to failure, and enough rest. Under 8 gets tips.</div>';
  const body = document.getElementById('tr-rt-body'); body.innerHTML = h;
  body.querySelector('#rx-go').onclick = () => { closeSheet('tr-rt-backdrop'); setTimeout(() => trStart(id), HANDOFF); };
  body.querySelector('#rx-edit').onclick = () => trEditRoutine(id);
  body.querySelectorAll('[data-rxo]').forEach(b => b.onclick = () => { const n = r.ex[+b.dataset.rxo].n; closeSheet('tr-rt-backdrop'); setTimeout(() => trOpenExercise(n), HANDOFF); });
  body.querySelectorAll('[data-tip]').forEach(b => b.onclick = () => { const t = trOpenRoutine.tips[+b.dataset.tip]; if(t && t.a){ trRtApply(id, t.a); trOpenRoutine(id); trRefresh(); } });
  if(!document.getElementById('tr-rt-backdrop').classList.contains('open')) openSheet('tr-rt-backdrop');
}

/* ---------- routine editor with drag to reorder ---------- */
function trRtRender2(){
  const r = trRtEdit;
  const pref = trPrefs().rest || 120;
  let h = '<h3>' + (r.fresh ? 'New routine' : 'Edit routine') + '</h3><input class="tr-fld" id="tr-rt-name" placeholder="Name, e.g. Legs" value="' + esc(r.name) + '">';
  if(r.ex.length > 1) h += '<div class="tr-mini" style="margin:-4px 0 10px;">Hold ⋮⋮ (or the card) and drag to change the order.</div>';
  h += '<div id="rx-list">' + r.ex.map((e, i) => { const x = trEx(e.n), timed = x.t === 'c' || x.t === 't', rest = e.rest != null ? e.rest : pref;
    return '<div class="rx-ex rx-ed' + trSsCls(r.ex, i) + (i < r.ex.length - 1 ? ' has-ss' : '') + '" data-i="' + i + '"><span class="rx-grip" data-grip="' + i + '">⋮⋮</span>' + trThumb(e.n) +
      '<div class="mid"><div class="n">' + esc(e.n) + '</div>' + (timed ? '<div class="l">Timed</div>' :
      '<div class="rx-ctl"><span class="rx-set"><button data-rs="' + i + ':-1">−</button><b>' + (e.sets || 3) + '</b><button data-rs="' + i + ':1">+</button></span><button class="rx-rest" data-rr="' + i + '">Rest ' + fmtDur(rest) + '</button></div>') +
      '</div><button class="rx-x" data-rx="' + i + '">✕</button>' + (i < r.ex.length - 1 ? trSsLink(r.ex, i) : '') + '</div>'; }).join('') + '</div>';
  h += '<button class="tr-ghost" id="tr-rt-add" style="margin-top:4px;">' + TR_I.plus + ' Add exercises</button>';
  h += '<button class="save-btn" id="tr-rt-save">Save routine</button>';
  if(!r.fresh) h += '<button class="tr-ghost" id="tr-rt-del" style="border-style:solid; color:var(--danger); margin-top:12px;">Delete routine</button>';
  const body = document.getElementById('tr-rt-body'); body.innerHTML = h;
  body.querySelector('#tr-rt-name').oninput = ev => { r.name = ev.target.value; };
  body.querySelectorAll('[data-rs]').forEach(b => b.onclick = () => { const [i, d] = b.dataset.rs.split(':').map(Number); r.ex[i].sets = Math.max(1, Math.min(12, (r.ex[i].sets || 3) + d)); trRtRender2(); });
  body.querySelectorAll('[data-rr]').forEach(b => b.onclick = () => { const i = +b.dataset.rr; const opts = [60, 90, 120, 150, 180, 240]; const cur = r.ex[i].rest != null ? r.ex[i].rest : pref;
    r.ex[i].rest = opts[(opts.indexOf(cur) + 1) % opts.length] || 120; trRtRender2(); });
  body.querySelectorAll('[data-rx]').forEach(b => b.onclick = () => { r.ex.splice(+b.dataset.rx, 1); trSsClean(r.ex); trRtRender2(); });
  body.querySelectorAll('[data-sslink]').forEach(b => b.onclick = () => { trSsToggle(r.ex, +b.dataset.sslink); trRtRender2(); });
  body.querySelector('#tr-rt-add').onclick = () => { closeSheet('tr-rt-backdrop'); setTimeout(() => trOpenPicker('add', null, 'routine'), HANDOFF); };
  body.querySelector('#tr-rt-save').onclick = () => {
    r.name = (r.name || '').trim() || 'Routine';
    const all = trJSON(TR_RT, []); const o = {id: r.id, name: r.name.slice(0, 40), ex: r.ex};
    const at = all.findIndex(x => x.id === r.id);
    if(at >= 0) all[at] = o; else all.push(o);
    trSave(TR_RT, all); trRefresh(); trOpenRoutine(r.id);
  };
  const del = body.querySelector('#tr-rt-del');
  if(del) del.onclick = () => { if(!confirm('Delete this routine?')) return; trSave(TR_RT, trJSON(TR_RT, []).filter(x => x.id !== r.id)); closeSheet('tr-rt-backdrop'); trRefresh(); };
  trDragWire(body.querySelector('#rx-list'), order => { r.ex = order.map(i => r.ex[i]); trSsClean(r.ex); trRtRender2(); });
}
// Hold and drag. Works with the grip straight away, or a long press on the card.
function trDragWire(list, done){
  if(!list) return;
  const GAP = 8;
  const begin = (row, ev) => {
    let y0 = ev.clientY;
    const sh = list.closest('.sheet'); if(sh) sh.classList.add('nodrag');   // the sheet holds still while you drag
    row.classList.add('lift'); try{ buzz(); }catch(e){}
    const move = e => {
      e.preventDefault();
      let dy = e.clientY - y0;
      const next = row.nextElementSibling, prev = row.previousElementSibling;
      if(next && dy > next.offsetHeight / 2){ list.insertBefore(next, row); y0 += next.offsetHeight + GAP; dy = e.clientY - y0; }
      else if(prev && dy < -prev.offsetHeight / 2){ list.insertBefore(row, prev); y0 -= prev.offsetHeight + GAP; dy = e.clientY - y0; }
      row.style.transform = 'translateY(' + dy + 'px)';
    };
    const end = () => {
      document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', end); document.removeEventListener('pointercancel', end);
      row.classList.remove('lift'); row.style.transform = ''; if(sh) sh.classList.remove('nodrag');
      const order = [...list.children].map(el => +el.dataset.i);
      if(order.some((v, i) => v !== i)) done(order);
    };
    document.addEventListener('pointermove', move, {passive: false}); document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  };
  [...list.children].forEach(row => {
    const grip = row.querySelector('[data-grip]');
    if(grip) grip.addEventListener('pointerdown', ev => { ev.preventDefault(); ev.stopPropagation(); begin(row, ev); });
    // Hold still on a card for a moment to pick it up. Any move first (a scroll or a pull) cancels the hold.
    row.addEventListener('pointerdown', ev => { if(ev.target.closest('button,[data-grip]')) return;
      const sx = ev.clientX, sy = ev.clientY;
      const stop = () => { clearTimeout(t); document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', stop); document.removeEventListener('pointercancel', stop); };
      const mv = e => { if(Math.abs(e.clientX - sx) > 8 || Math.abs(e.clientY - sy) > 8) stop(); };
      const t = setTimeout(() => { stop(); begin(row, ev); }, 350);
      document.addEventListener('pointermove', mv); document.addEventListener('pointerup', stop); document.addEventListener('pointercancel', stop); });
  });
}

/* ---------- your week ---------- */
function trWeekCardHTML(){
  const rts = trJSON(TR_RT, []); if(!rts.length) return '';
  const w = trCatSets(rts);
  const col = (v, aim) => v >= aim ? '#7fe0b0' : v >= aim / 2 ? '#e0b95f' : '#e2665f';
  const low = TR_CATS.filter(c => w[c] < TR_CAT_AIM[c]);
  return '<div class="section-title">Sets per area, each week</div><div class="rx-wk"><div class="tr-mini" style="margin-bottom:6px;">Your ' + rts.length + ' routine' + (rts.length === 1 ? '' : 's') +
    ' done once each. Sets that only help count half.</div>' +
    TR_CATS.map(c => { const v = w[c], aim = TR_CAT_AIM[c]; return '<div class="rx-wr"><span>' + c + '</span><i><em style="width:' + Math.min(100, v / (aim * 1.5) * 100) + '%;background:' + col(v, aim) + '"></em></i><b style="color:' + col(v, aim) + '">' + fmtKg(v) + '<small style="color:#6c7380;font-weight:600;"> / ' + aim + '</small></b></div>'; }).join('') +
    (low.length ? '<div class="tr-mini" style="margin-top:8px;">' + low.join(', ') + ' below the aim. Open a routine to fix it in one tap.</div>' : '') + '</div>';
}

/* ---------- workout feedback (finish screen) ---------- */
function trCompare(w){
  const lifts = w.ex.filter(e => { const t = trEx(e.n).t; return t === 'w' || t === 'b' || t === 'a'; });
  const val = (sets, x) => Math.max(0, ...sets.filter(s => s.t !== 'w').map(s => x.t === 'w' ? (trE1rm(s.kg, s.reps) || 0) : (Number(s.reps) || 0)));
  const cmp = lifts.map(e => {
    const x = trEx(e.n);
    let before = trHistoryOf(e.n).filter(h => h.id !== w.id && (h.start || 0) < (w.start || 0));
    if(trMachineLike(e.n)) before = before.filter(h => h.gym === w.gym);
    const now = val(e.sets, x), was = before.length ? val(before[0].sets, x) : null;
    const reps = (sets) => sets.filter(s => s.t !== 'w').map(s => Number(s.reps) || 0);
    const dr = was != null ? reps(e.sets).reduce((a, b) => a + b, 0) - reps(before[0].sets).reduce((a, b) => a + b, 0) : 0;
    const k = was == null ? 'new' : now > was * 1.01 ? 'up' : now < was * 0.99 ? 'down' : 'same';
    return {e, x, k, dr, was};
  });
  return {lifts, cmp};
}
function trFeedbackHTML(w){
  const {lifts, cmp} = trCompare(w);
  if(!lifts.length) return '';
  // v175: the session score, made of four plain parts so it can be checked.
  const sc = trSessionScore(w, cmp);
  let h = '<div class="rx-sess"><span>Session score</span><b style="color:' + trScoreCol(sc.score) + '">' + sc.score.toFixed(1) + '<small>/10</small></b></div>' +
    '<div class="rx-sparts">' + sc.parts.map(p => '<div class="rx-sp"><i style="--w:' + Math.round(p.v * 100) + '%;--c:' + trScoreCol(p.v * 10) + '"></i><b>' + p.n + '</b><span>' + esc(p.s) + '</span></div>').join('') + '</div>';
  h += '<div class="section-title">Next time</div><div class="tr-card">' + lifts.map(e => { const t = trTargetFrom(e, w); return !t.a ? '' : '<div class="tr-row nx"><span>' + esc(e.n) + '</span><span><b>' + esc(t.a) + '</b> <span class="tr-mini">' + esc(t.b) + '</span></span></div>'; }).join('') + '</div>';
  const up = cmp.filter(c => c.k === 'up').length, dn = cmp.filter(c => c.k === 'down').length, same = cmp.filter(c => c.k === 'same').length;
  h += '<div class="section-title">Compared with last time</div><div class="tr-card">' + cmp.map(c => {
    const lab = c.k === 'new' ? '<span class="tr-mini">first time</span>' : c.k === 'same' ? '<span class="tr-mini"><b>= same</b></span>' :
      '<span style="color:' + (c.k === 'up' ? '#7fe0b0' : '#ff8a7a') + '"><b>' + (c.k === 'up' ? '▲ ' + (c.dr > 0 ? '+' + c.dr + ' rep' + (c.dr === 1 ? '' : 's') : 'heavier') :
        '▼ ' + (c.dr < 0 ? c.dr + ' rep' + (c.dr === -1 ? '' : 's') : 'lighter')) + '</b></span>';
    return '<div class="tr-row"><span>' + esc(c.e.n) + '</span>' + lab + '</div>'; }).join('') +
    '<div class="tr-lk"><span class="tr-dot"></span><span>' + up + ' up, ' + same + ' same, ' + dn + ' down.</span></div></div>';
  // Balance: weakest group, and groups not trained for 7+ days.
  let bal = '';
  try{
    const S = trMuscleScores(); const ranked = Object.keys(S).filter(k => S[k].pct != null).sort((a, b) => S[a].pct - S[b].pct);
    if(ranked.length) bal += '<div class="tr-lk"><span class="tr-dot"></span><span><b>' + esc(ranked[0]) + '</b> is your weakest group (' + TR_MU_LOOK[S[ranked[0]].k].n.toLowerCase() + ', ~' + S[ranked[0]].pct + '%).</span></div>';
    const last = {}; const idx = trIdx();
    idx.forEach(x => (x.x || []).forEach(n => { const g = trCatOf(n); if(g) last[g] = x.d > (last[g] || '') ? x.d : last[g]; }));
    const want = new Set(); trJSON(TR_RT, []).forEach(r => trLifts(r.ex).forEach(e => { const g = trCatOf(e.n); if(g) want.add(g); }));
    const today = todayYMD();
    const stale = [...want].filter(g => !last[g] || Math.round((asDate(today) - asDate(last[g])) / 864e5) >= 7);
    stale.slice(0, 3).forEach(g => { const days = last[g] ? Math.round((asDate(today) - asDate(last[g])) / 864e5) : null;
      bal += '<div class="tr-lk"><span class="tr-dot"></span><span><b>' + g + '</b>: ' + (days ? 'not trained in ' + days + ' days' : 'not trained yet') + '.</span></div>'; });
    if(!stale.length) bal += '<div class="tr-lk"><span class="tr-ok">✓</span><span>Every area in your routines trained this week.</span></div>';
  }catch(e){}
  if(bal) h += '<div class="section-title">Balance</div><div class="tr-card">' + bal + '</div>';
  return h;
}
// Session score (v175): Progress 40 (each lift vs last time: up 1, same .75, first time .75, down .4),
// Completed 30 (work sets done of those planned), Reps 15 (work sets in 5–30), Time 15 (25–50 min;
// over 2 h is treated as a forgotten Finish and not judged). New bests add up to 0.5.
function trSessionScore(w, cmp){
  const pv = cmp.length ? cmp.reduce((a, c) => a + (c.k === 'up' ? 1 : c.k === 'down' ? 0.4 : 0.75), 0) / cmp.length : 0.75;
  const work = []; (w.ex || []).forEach(e => { const t = trEx(e.n).t; e.sets.forEach(s => { if(s.t !== 'w') work.push({s, t}); }); });
  const done = work.length;
  const missed = (w.missed || []).reduce((n, m) => n + (m.sets || 0), 0);
  const plan = Math.max(done, w.plan || 0, done + missed);
  const cv = plan ? done / plan : 1;
  const rr = work.filter(o => o.t === 'w' || o.t === 'b' || o.t === 'a');
  const rv = rr.length ? rr.filter(o => { const r = Number(o.s.reps) || 0; return r >= 5 && r <= 30; }).length / rr.length : 1;
  const mins = (w.end && w.start) ? trTrainedMs(w) / 60000 : 0;
  const tv = !mins || mins > 120 ? 1 : mins < 25 ? Math.max(0.3, mins / 25) : mins <= 50 ? 1 : Math.max(0.4, 1 - (mins - 50) / 50);
  const prs = (w.ex || []).reduce((n, e) => n + e.sets.filter(s => s.pr).length, 0);
  const raw = pv * 4 + cv * 3 + rv * 1.5 + tv * 1.5 + Math.min(0.5, prs * 0.25);
  const up = cmp.filter(c => c.k === 'up').length, dn = cmp.filter(c => c.k === 'down').length;
  return {score: Math.max(0, Math.min(10, Math.round(raw * 10) / 10)), prs,
    parts: [{n: 'Progress', v: pv, s: cmp.some(c => c.k !== 'new') ? up + ' up · ' + dn + ' down' : 'first time'},
            {n: 'Completed', v: cv, s: done + ' of ' + plan + ' sets'},
            {n: 'Reps', v: rv, s: rr.length ? Math.round(rv * 100) + '% in 5–30' : '—'},
            {n: 'Time', v: tv, s: mins && mins <= 120 ? Math.round(mins) + ' min' : '—'}]};
}
// "Next time" on a finished workout: the same rule you'll see when you start it (v247; it used to ignore your program's rep range).
function trTargetFrom(e, w){
  const x = trEx(e.n), s0 = e.sets.filter(s => s.t !== 'w')[0]; if(!s0) return {a: '', b: ''};
  const p = trPlanOf(e.n, w && w.rt), own = p && trRepRange(p.reps), rg = own || {lo: 8, hi: 12, txt: '8–12'}, last = trHistoryOf(e.n)[0];
  const nx = x.t === 'w' || own ? trNextLoad(x, s0, rg, p, trStep(e.n), x.t === 'w' && last && w && last.id === w.id ? trSessionTrend(e.n) : 0) : null;
  if(x.t !== 'w' && !(nx && (nx.move || !nx.beat))) return {a: 'beat ' + (Number(s0.reps) || 0), b: 'reps on set 1'};
  return {a: trLoadTxt(x, nx.kg).replace('Bodyweight', x.t === 'w' ? '0 kg' : 'Bodyweight') + (nx.beat ? '' : ' × ' + rg.txt), b: nx.why};
}
