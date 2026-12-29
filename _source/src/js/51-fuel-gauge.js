/* ---------- v200: the Fuel Gauge, Lifts & Drags, Carbs & fat, smarter swaps, Your formula ----------
   Bailey (Dec 2026, with his new trainer): fat runs over, carbs run under, energy in the gym is
   low. Fuelling isn't only the snack before the gym, it's everything eaten before it.

   The gauge (0-100) at the start of a session, from the food you'd eaten by then:
     Stores  30  carbs yesterday + today before the session vs 90% of target for that stretch
                 (glycogen is built over the day before; ACSM/AND/DC 2016: 5-7 g/kg/day
                 for about an hour's training a day)
     Top-up  50  carbs in the 4 h before vs 1 g per kg of body weight
                 (ACSM/AND/DC 2016: 1-4 g/kg eaten 1-4 h before; 1 g/kg is the floor.
                 King et al. 2022 meta-analysis: carbs before lifting add volume, mostly in
                 sessions over 45 min and after a long fast)
     Light   20  fat in the 2 h before: full marks up to 15 g, none at 40 g+
                 (the same paper: low-fat, low-fibre food before training sits easier)
   Food time = when you said you ate it (`eat`, set in Lifts & Drags), else when you logged it.
   Food logged for a past day with no time counts as midday that day.
   The pre-workout log (workout.fuel) counts too; it's still never in your calories.

   Saved: `coachfuelstart` (the day the new score parts began, so no old score moves) and an
   optional `eat` time on a food entry. Everything else is worked out, never stored.
   ---------------------------------------------------------------------------------------- */
function fuelScoreStart(){
  let s = CS.getItem(FUEL_START_KEY);
  if(!s){ s = todayYMD(); lsSet(FUEL_START_KEY, s); }
  return s;
}
function fuelInScore(ds){ return String(ds) >= fuelScoreStart(); }
try{ fuelScoreStart(); }catch(e){}   // set on the first open of v200, not later by a screen that only reads

const FUEL_H = 3600000;
const fuelHM = t => new Date(t).toLocaleTimeString('en-GB', {hour: '2-digit', minute: '2-digit'});
function fuelWord(n){ return n >= 80 ? 'Full tank' : n >= 60 ? 'Fuelled' : n >= 40 ? 'Half tank' : 'Running low'; }
function fuelCol(n){ return n >= 80 ? '#7fe0b0' : n >= 60 ? '#b6e07f' : n >= 40 ? '#f3c969' : '#ff8a7a'; }

/* ---- Carbs & fat (the day score part) ----
   Carbs: full marks from 90% of target, none at 50%. Fat: full marks up to 110% of target,
   none at 170%; very low fat (under 60%) loses marks too (ACSM: don't sit below ~20% of energy). */
function macroDay(es, t){
  const c = es.reduce((a, e) => a + (e.supp ? 0 : Number(e.carbs) || 0), 0);
  const f = es.reduce((a, e) => a + (e.supp ? 0 : Number(e.fat) || 0), 0);
  if(!(t && t.carbs > 0 && t.fat > 0)) return null;
  const cr = c / t.carbs, fr = f / t.fat, cl = x => Math.max(0, Math.min(1, x));
  const cs = cl((cr - 0.5) / 0.4);
  const fs = fr > 1.1 ? cl((1.7 - fr) / 0.6) : fr < 0.6 ? cl((fr - 0.4) / 0.2) : 1;
  return {c, f, cs: Math.round(cs * 100), fs: Math.round(fs * 100), pct: Math.round((cs + fs) * 50)};
}

/* ---- when is the session ---- */
function fuelSession(ds){
  try{ const a = trActive(); if(a && a.d === ds && a.start) return {t: a.start, src: 'live', id: a.id}; }catch(e){}
  try{ const w = trIdx().filter(x => x.d === ds && x.s).sort((p, q) => p.s - q.s)[0]; if(w) return {t: w.s, src: 'done', id: w.id}; }catch(e){}
  let pt = null; try{ pt = planTimeFor(ds); }catch(e){}
  if(pt != null){ const d = parseYMD(ds), hm = String(pt || '17:00').split(':').map(Number); d.setHours(hm[0] || 17, hm[1] || 0, 0, 0); return {t: d.getTime(), src: 'plan', timed: !!pt}; }
  return null;
}

/* ---- everything eaten yesterday and today before T ---- */
function fuelEatAt(e, ds){
  if(Number(e.eat)) return Number(e.eat);
  const at = Number(e.at) || 0;
  if(at && ymd(new Date(at)) === ds) return at;
  const d = parseYMD(ds); d.setHours(13, 0, 0, 0); return d.getTime();
}
function fuelFoods(T, wid){
  const out = [], ds0 = ymd(new Date(T));
  [ymd(addDays(parseYMD(ds0), -1)), ds0].forEach(ds => {
    let es = []; try{ es = loadEntries(asDate(ds)); }catch(e){}
    es.forEach(e => { if(e.supp) return; const at = fuelEatAt(e, ds);
      if(at > T) return;
      out.push({name: String(e.name || 'Food'), ds, id: e.id, at, c: Number(e.carbs) || 0, f: Number(e.fat) || 0, kcal: Number(e.kcal) || 0, e, src: 'day'}); });
  });
  // The pre-workout log, when it isn't already one of the day's foods.
  let w = null; try{ w = wid ? (trLoadW(wid) || ((trActive() || {}).id === wid ? trActive() : null)) : null; }catch(e){}
  // (v251: it belongs to the first part of a workout, not to a later one.)
  if(w && w.fuel && !w.fuel.auto && Math.abs((Number(w.start) || T) - T) < 60000 && Array.isArray(w.fuel.items)){
    const have = new Set(out.filter(x => x.at >= T - 4 * FUEL_H).map(x => x.name.toLowerCase()));
    const ago = w.fuel.ago != null ? Number(w.fuel.ago) : 45;
    w.fuel.items.forEach(i => { if(have.has(String(i.name).toLowerCase())) return;
      out.push({name: String(i.name), at: T - ago * 60000, c: Number(i.carbs) || 0, f: Number(i.fat) || 0, kcal: Number(i.kcal) || 0, src: 'fuel'}); });
  }
  return out.sort((a, b) => a.at - b.at);
}

/* ---- the gauge ----
   opts.T: score a given start (old sessions, for Your formula). opts.now: a session still to
   come is read on what's been eaten so far. */
function fuelModel(ds, opts){
  opts = opts || {};
  const S = opts.T ? {t: opts.T, src: 'done', id: opts.wid} : fuelSession(ds) || (opts.free && ds === todayYMD() ? {t: opts.now || Date.now(), src: 'free', timed: false} : null); if(!S) return null;   // v252: free = no session today, how ready are you anyway
  // v208: a planned time that has gone by with no workout started keeps counting until you press Start
  // (today only): the session hasn't happened yet, so "now" is the start.
  const nowT = opts.now || Date.now();
  const late = S.src === 'plan' && !opts.T && ds === todayYMD() && nowT > S.t;
  const T = late ? nowT : S.t, kg = (typeof trWeightKg === 'function' && trWeightKg()) || 75;
  let tg = null; try{ tg = snapFor(asDate(ds)); }catch(e){}
  const cT = (tg && tg.carbs) || (targets && targets.carbs) || 300;
  const now = nowT, upto = S.src === 'plan' && now < T ? now : T;
  const foods = fuelFoods(T, S.id).filter(x => x.at <= upto);
  const win = foods.filter(x => x.at >= T - 4 * FUEL_H), near = foods.filter(x => x.at >= T - 2 * FUEL_H);
  const sum = (a, k) => a.reduce((n, x) => n + x[k], 0);
  const c24 = sum(foods, 'c'), cWin = sum(win, 'c'), f2 = sum(near, 'f');
  // Stores: yesterday's carbs plus today's so far, against 90% of target for the same stretch
  // (all of yesterday, plus the share of today's waking hours, 7:00-23:00, gone by the session).
  const hT = new Date(T).getHours() + new Date(T).getMinutes() / 60, frac = Math.max(0, Math.min(1, (hT - 7) / 16));
  const need = Math.round(kg), stoNeed = Math.round(cT * 0.9 * (1 + frac));
  const sto = Math.min(1, c24 / stoNeed), top = Math.min(1, cWin / need), light = f2 <= 15 ? 1 : f2 >= 40 ? 0 : 1 - (f2 - 15) / 25;
  const pts = {stores: 30 * sto, topup: 50 * top, light: 20 * light};
  const score = Math.round(pts.stores + pts.topup + pts.light);
  // What each food did to it: carbs earn their share of Stores and Top-up, fat close in takes its share of what Light lost.
  foods.forEach(x => {
    let v = 0;
    if(c24 > 0) v += pts.stores * x.c / c24;
    if(x.at >= T - 4 * FUEL_H && cWin > 0) v += pts.topup * x.c / cWin;
    if(x.at >= T - 2 * FUEL_H && f2 > 0) v -= (20 - pts.light) * x.f / f2;
    x.fx = v; x.inWin = x.at >= T - 4 * FUEL_H; x.near = x.at >= T - 2 * FUEL_H;
  });
  // v252: the score itself now comes from the digestion model (73-readiness.js); workouts from before it keep the old one.
  return rdUpgrade({ds, T, src: S.src, timed: S.timed !== false, kg, cT, need, stoNeed, c24, cWin, f2, pts, score, word: fuelWord(score), foods, upcoming: S.src === 'free' || (S.src === 'plan' && (now < T || late)), late, planT: S.t}, opts);
}
// The Fuelled part of the day score: only on a day you trained.
// Remembered per day until that day's food, the day before's, or the workout list changes
// (the Insights screen scores 90 days three times over).
const FUEL_MEMO = {idxRaw: null, byDay: null, days: new Map()};
function fuelIdxByDay(){
  let raw = ''; try{ raw = CS.getItem(TR_IDX) || ''; }catch(e){}
  if(raw !== FUEL_MEMO.idxRaw){ FUEL_MEMO.idxRaw = raw; FUEL_MEMO.byDay = new Map(); FUEL_MEMO.days.clear();
    let list = []; try{ list = JSON.parse(raw || '[]') || []; }catch(e){}
    list.forEach(x => { if(!x.s) return; trVisits(x).forEach(v => { const o = FUEL_MEMO.byDay.get(v.d); if(!o || v.s < o.s) FUEL_MEMO.byDay.set(v.d, v); }); }); }
  return FUEL_MEMO.byDay;
}
function fuelDayScore(ds){
  const w = fuelIdxByDay().get(ds); if(!w) return null;
  let a = '', b = '', t = ''; const D = asDate(ds), K = i => CS.getItem(dkey(addDays(D, -i))) || ''; try{ a = K(0); b = K(1); t = (CS.getItem(snapKey(D)) || '') + (rdOn(ds) ? rdHash(K(2)) + '|' + rdHash(K(3)) + '|' + rdDairy() : ''); }catch(e){}
  const hit = FUEL_MEMO.days.get(ds);
  if(hit && hit.a === a && hit.b === b && hit.t === t && hit.w === w.s) return hit.v;
  // v251: a workout done in parts counts each part, by the minutes trained in it.
  const P = w.n > 1 ? trVisitsOn(ds).filter(x => x.id === w.id) : [w];
  const M = P.map(p => ({m: fuelModel(ds, {T: p.s, wid: w.id, lite: 1}), min: p.m || 1})).filter(x => x.m), sc = M.length > 1 ? fuelAvg(M.map(x => ({score: x.m.score, min: x.min}))) : M.length ? M[0].m.score : null;
  const v = sc == null ? null : {score: sc, word: fuelWord(sc)};
  FUEL_MEMO.days.set(ds, {a, b, t, w: w.s, v}); return v;
}
// The one thing to do next, in plain words.
function fuelAdvice(m){
  if(!m) return '';
  if(m.v === 2) return rdAdvice(m);
  if(m.late){ const more = Math.max(0, m.need - Math.round(m.cWin)), snack = Math.min(35, more);
    return 'Planned for ' + fuelHM(m.planT) + ', not started yet, so this keeps counting until you press Start. ' +
      (snack >= 15 ? 'Short on top-up: about <b>' + snack + ' g easy carbs</b> before you go.' : 'You\'re fuelled. Go when you\'re ready.'); }
  if(m.src === 'plan' && !m.upcoming) return 'Your planned time (' + fuelHM(m.T) + ') has passed. Start your workout in Train and the gauge locks in, or move the session in your plan.';
  if(!m.upcoming) return m.src === 'live' ? 'You started on ' + m.score + ' (' + m.word.toLowerCase() + ').' : 'You started this session on ' + m.score + ' (' + m.word.toLowerCase() + ').';
  const more = Math.max(0, m.need - Math.round(m.cWin)), from = m.T - 4 * FUEL_H, to = m.T - 30 * 60000;
  const a = [];
  if(more > 5){ let ideas = []; try{ ideas = fuelCarbIdeas(more); }catch(e){}
    a.push('Have about <b>' + more + ' g carbs</b> ' + (Date.now() >= from ? 'before ' + fuelHM(to) : 'between ' + fuelHM(from) + ' and ' + fuelHM(to)) + (ideas.length ? ' (' + esc(ideas.map(x => x.name).join(' + ')) + ' would do it)' : '')); }
  if(m.c24 < m.stoNeed * 0.7 && Date.now() < m.T - 4 * FUEL_H) a.push('a proper carb meal first');
  if(m.f2 > 15 || Date.now() > m.T - 2 * FUEL_H) a.push('keep fat light from ' + fuelHM(m.T - 2 * FUEL_H));
  return a.length ? a.join(', ').replace(/^./, c => c.toUpperCase()) + '.' : 'You\'re set. Keep it light until you go.';
}

/* v216: the small ring for the slim Home card, and its one line. */
function fuelRingHTML(p, col, label){
  const r = 19, L = 2 * Math.PI * r, v = Math.max(0, Math.min(1, p));
  return '<span class="fs2-ring"><svg viewBox="0 0 46 46" width="46" height="46"><circle cx="23" cy="23" r="' + r + '" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="4"/>' +
    '<circle cx="23" cy="23" r="' + r + '" fill="none" stroke="' + col + '" stroke-width="4" stroke-linecap="round" stroke-dasharray="' + (L * v).toFixed(1) + ' ' + L.toFixed(1) + '" transform="rotate(-90 23 23)"/></svg><b>' + label + '</b></span>';
}
function fuelShort(m){
  if(m.v === 2) return rdShort(m);
  if(m.late) return 'Not started yet · still counting';
  if(!m.upcoming) return m.src === 'live' ? 'Training now' : 'You started on ' + m.score;
  const more = Math.max(0, m.need - Math.round(m.cWin));
  if(more > 5) return '~' + more + ' g carbs before ' + fuelHM(m.T - 30 * 60000);
  if(m.f2 > 15) return 'Keep fat light till you go';
  return 'You\'re set';
}

/* ---- drawing ---- */
function fuelGaugeSVG(score, big){
  const w = big ? 220 : 150, r = big ? 92 : 62, cx = w / 2, cy = r + 14, sw = big ? 14 : 11;
  const p = Math.max(0, Math.min(100, score || 0)) / 100, a = Math.PI * (1 - p);
  const ex = cx + r * Math.cos(a), ey = cy - r * Math.sin(a), L = Math.PI * r;
  const id = 'fg' + (big ? 'b' : 's');
  return '<svg class="fg-svg" viewBox="0 0 ' + w + ' ' + (cy + 10) + '" width="' + w + '" aria-hidden="true"><defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="0">' +
    '<stop offset="0" stop-color="#ff8a7a"/><stop offset=".45" stop-color="#f3c969"/><stop offset="1" stop-color="#7fe0b0"/></linearGradient></defs>' +
    '<path d="M' + (cx - r) + ' ' + cy + ' A' + r + ' ' + r + ' 0 0 1 ' + (cx + r) + ' ' + cy + '" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="' + sw + '" stroke-linecap="round"/>' +
    '<path class="fg-arc" d="M' + (cx - r) + ' ' + cy + ' A' + r + ' ' + r + ' 0 0 1 ' + (cx + r) + ' ' + cy + '" fill="none" stroke="url(#' + id + ')" stroke-width="' + sw + '" stroke-linecap="round" style="stroke-dasharray:' + L.toFixed(1) + ';--off:' + (L * (1 - p)).toFixed(1) + ';--L:' + L.toFixed(1) + '"/>' +
    '<g class="fg-ndl" style="--rot:' + (-(1 - p) * 180).toFixed(1) + 'deg;transform-origin:' + cx + 'px ' + cy + 'px"><circle cx="' + ex.toFixed(1) + '" cy="' + ey.toFixed(1) + '" r="' + (sw / 2 + 3) + '" fill="' + fuelCol(score || 0) + '" opacity=".28"/>' +
    '<circle cx="' + ex.toFixed(1) + '" cy="' + ey.toFixed(1) + '" r="' + (sw / 2 - 1) + '" fill="#fff"/></g></svg>';
}
function fuelPartBars(m){
  const row = (lab, got, of, val, sub) => '<div class="fg-pt"><div class="fg-pt-t"><span>' + lab + '</span><b>' + Math.round(got) + '<s>/' + of + '</s></b></div><i><em style="width:' + Math.round(got / of * 100) + '%"></em></i><small>' + sub + '</small></div>';
  return '<div class="fg-pts">' +
    row('Stores', m.pts.stores, 30, '', Math.round(m.c24) + ' of ' + m.stoNeed + ' g carbs · yesterday + today') +
    row('Top-up', m.pts.topup, 50, '', Math.round(m.cWin) + ' of ' + m.need + ' g carbs · 4 h before') +
    row('Light', m.pts.light, 20, '', Math.round(m.f2) + ' g fat · 2 h before') + '</div>';
}

/* ---- Home: the gauge card, only on a training day (planned or done) ---- */
function fuelRenderHome(){
  const day = document.getElementById('view-day'); if(!day) return;
  let box = document.getElementById('fg-card');
  const ds = ymd(currentDate), isToday = ds === todayYMD();
  let m = null; try{ m = isToday ? fuelModel(ds) : null; }catch(e){}
  if(!m && isToday){ try{ if(fuelRenderTomorrow(day, box)) return; }catch(e){} }
  if(!m){ if(box) box.remove(); return; }
  if(box && box.dataset.kind === 'tmr'){ box.remove(); box = null; }
  if(!box){ box = document.createElement('button'); box.id = 'fg-card'; box.className = 'fg-card';
    const wk = document.getElementById('c2-week'); day.insertBefore(box, wk ? wk.nextSibling : day.firstChild); }
  // v251: trained in parts: the day's figure, and both starts.
  const V = m.src === 'done' ? trVisitsOn(ds).filter(v => v.id === (trVisitsOn(ds)[0] || {}).id) : [], D = V.length > 1 ? fuelDayScore(ds) : null;
  const vs = D ? V.map(v => fuelModel(ds, {T: v.s, wid: v.id}).score) : null;
  if(D) m = Object.assign({}, m, {score: D.score, word: D.word}, m.v === 2 ? (() => { const G = V.map(v => ({m: fuelModel(ds, {T: v.s, wid: v.id, lite: 1}), min: v.m || 1})), av = k => fuelAvg(G.map(g => ({score: g.m[k], min: g.min}))); return {fuel: av('fuel'), com: av('com')}; })() : {});
  const when = D ? 'Trained at ' + V.map(v => fuelHM(v.s)).join(' and ') : m.late ? 'Planned ' + fuelHM(m.planT) + ' · not started' : m.src === 'plan' ? (m.timed ? 'Gym at ' + fuelHM(m.T) : 'Gym today') : m.src === 'live' ? 'Training now' : 'Trained at ' + fuelHM(m.T);
  const sig = m.score + (vs || '') + '|' + when + '|' + Math.round(m.cWin) + '|' + Math.round(m.f2) + (m.v === 2 ? '|' + m.fuel + '|' + m.com + '|' + rdShort(m) : '');
  if(box.dataset.sig === sig) return;
  const first = !box.dataset.sig; box.dataset.sig = sig;
  /* v216: a slim row, not a hero. Score ring, when, the one thing to know; tap for the full page. */
  box.classList.add('fg-slim');
  box.innerHTML = (m.v === 2 ? rdRing(m) : fuelRingHTML(m.score / 100, fuelCol(m.score), m.score)) +
    '<div class="fs2-t"><div class="fs2-k">' + TR_FUEL_I.bolt + 'Fuel Gauge<em>' + esc(when) + '</em></div>' +
    '<div class="fs2-w"><b style="color:' + fuelCol(m.score) + '">' + esc(m.word) + '</b><span>' + (vs ? 'You started on ' + vs.join(', then ') : fuelShort(m)) + '</span></div></div>' +
    '<span class="fs2-go">›</span>';
  if(first) box.classList.add('fg-in');
  box.onclick = () => { try{ tick(); }catch(e){} fuelOpen(ds, 'fuel'); };
}

/* ---- v205: Tomorrow's tank. A rest day before a planned session: today's carbs are tomorrow's stores. ---- */
function fuelRenderTomorrow(day, box){
  const tds = ymd(addDays(new Date(), 1)); let pt = null; try{ pt = planTimeFor(tds); }catch(e){}
  if(pt == null) return false;
  const t = snapFor(new Date()), cT = (t && t.carbs) || (targets && targets.carbs) || 300, need = Math.round(cT * 0.9);
  const c = loadEntriesRO(new Date()).reduce((a, e) => a + (e.supp ? 0 : Number(e.carbs) || 0), 0), p = Math.min(1, c / need), left = Math.max(0, need - Math.round(c));
  const sig = 'tmr|' + Math.round(c) + '|' + pt;
  if(box && box.dataset.sig === sig) return true;
  if(!box){ box = document.createElement('button'); box.id = 'fg-card'; box.className = 'fg-card fg-in'; const wk = document.getElementById('c2-week'); day.insertBefore(box, wk ? wk.nextSibling : day.firstChild); }
  box.dataset.sig = sig; box.dataset.kind = 'tmr';
  box.classList.add('fg-slim');
  box.innerHTML = fuelRingHTML(p, '#8fb4ff', Math.round(p * 100) + '<s>%</s>') +
    '<div class="fs2-t"><div class="fs2-k tm">' + TR_FUEL_I.bolt + 'Tomorrow\'s tank<em>Gym tomorrow' + (pt ? ' at ' + pt : '') + '</em></div>' +
    '<div class="fs2-w"><b>' + (left > 20 ? 'Fill up today' : 'Stores on track') + '</b><span>' + (left > 20 ? 'About ' + left + ' g more carbs today' : Math.round(c) + ' of ' + need + ' g carbs in') + '</span></div></div>' +
    '<span class="fs2-go">›</span>';
  box.onclick = () => { try{ tick(); }catch(e){} fuelOpen(tds, 'fuel'); };
  return true;
}
// Carb foods you already eat, picked to cover about `need` grams (one or two of them).
function fuelCarbIdeas(need){
  let hist = []; try{ hist = eatenHistory(); }catch(e){}
  const pool = hist.slice().sort((a, b) => b.rank - a.rank).slice(0, 120).map(r => { const e = r.last || {}, k = Number(e.kcal) || 0, c = Number(e.carbs) || 0, f = Number(e.fat) || 0;
    return {name: r.name, c, f, k, e}; }).filter(x => x.k > 0 && x.c >= 15 && x.c * 4 >= 0.6 * x.k && x.f * 9 <= 0.2 * x.k && fuelKind(x.e) === 'food').slice(0, 12);
  if(!pool.length) return [];
  const one = pool.filter(x => x.c >= need * 0.8 && x.c <= need * 1.4)[0];
  if(one) return [one];
  for(let i = 0; i < pool.length; i++) for(let j = i + 1; j < pool.length; j++){ const t = pool[i].c + pool[j].c; if(t >= need * 0.8 && t <= need * 1.4) return [pool[i], pool[j]]; }
  return [pool[0]];
}

/* ---- the page: Lifts & Drags, Carbs & fat, swaps ---- */
const FUEL_SHIFT = [[0, 'As logged'], [30, '30 min earlier'], [60, '1 h earlier'], [120, '2 h earlier'], [180, '3 h earlier']];
function fuelOpen(ds, focus, part){
  ds = ds || todayYMD();
  const body = document.getElementById('tr-fin-body'); if(!body) return;
  // v251: trained in parts: one gauge each, and a switch between them.
  const V = trActive() && trActive().d === ds ? [] : trVisitsOn(ds).filter((v, i, l) => v.id === l[0].id), vi = V.length > 1 ? Math.min(part == null ? V.length - 1 : part, V.length - 1) : null;
  let m = null; try{ m = vi == null ? fuelModel(ds, {free: 1}) : fuelModel(ds, {T: V[vi].s, wid: V[vi].id}); }catch(e){}
  const es = loadEntries(asDate(ds)), t = snapFor(asDate(ds)), md = macroDay(es, t);
  let h = '<div class="fg-page"><div class="fg-ph"><span class="fu-ic">' + TR_FUEL_I.bolt + '</span><div><div class="tr-fin-t">Fuel</div><div class="tr-mini">' +
    esc(asDate(ds).toLocaleDateString('en-GB', {weekday: 'long', day: 'numeric', month: 'long'})) + '</div></div></div>';
  if(vi != null) h += '<div class="tabs fp-tabs">' + V.map((v, i) => '<button type="button" class="tab' + (i === vi ? ' active' : '') + '" data-fov="' + i + '">Part ' + (v.i + 1) + ' · ' + fuelHM(v.s) + '</button>').join('') + '</div>';
  RD_LIVE.part = part;
  if(m){
    // v252: the live readiness page. A question once, about dairy, because only you know.
    if(m.v === 2){ if(m.src === 'free') h += '<p class="fg-tip">No session planned today. This is how ready you\u2019d be if you trained anyway.</p>';
      h += '<div id="rd-live">' + rdTopHTML(m) + '</div>' + (rdDairy() == null ? '<div class="rd-ask"><b>Does dairy bother your stomach?<small>Your Fuel Gauge will allow for how much you had and what kind.</small></b><div class="rx-seg">' + ['No', 'A bit', 'A lot'].map((t, i) => '<button type="button" data-rdd="' + i + '">' + t + '</button>').join('') + '</div></div>' : ''); }
    else h += '<div class="fg-big"><div class="fg-dial big">' + fuelGaugeSVG(m.score, true) + '<div class="fg-n"><b style="color:' + fuelCol(m.score) + '">' + m.score + '</b><small>' + esc(m.word) + '</small></div></div>' +
      '<p class="fg-adv">' + fuelAdvice(m) + '</p></div>' + fuelPartBars(m);
    const old = m.v === 2 ? x => x.at < m.at - 10 * FUEL_H : () => false;
    const lifts = m.foods.filter(x => x.fx >= 0.5 && !old(x)).sort((a, b) => b.fx - a.fx), drags = m.foods.filter(x => x.fx <= -0.5).sort((a, b) => a.fx - b.fx);
    const rest = m.foods.filter(x => x.fx > -0.5 && x.fx < 0.5 && !old(x)), older = m.foods.filter(old).sort((a, b) => b.c - a.c);
    const tlab = x => (ymd(new Date(x.at)) !== ds ? new Date(x.at).toLocaleDateString('en-GB', {weekday: 'short'}) + ' ' : '') + fuelHM(x.at);
    const row = (x, k) => {
      let good = null; try{ if(x.e) good = mealScore([x.e]); }catch(e){}
      const why = m.v === 2 ? [x.up >= 0.5 ? '+' + Math.round(x.up) + ' fuel' : '', x.dn >= 0.5 ? '\u2212' + Math.round(x.dn) + ' comfort' : ''].filter(Boolean).join(' \u00b7 ') || Math.round(x.c) + ' g carbs, used by now' : x.fx < 0 ? (good != null && good >= 70 ? 'Good food, wrong time: ' : '') + Math.round(x.f) + ' g fat within 2 h' :
        (x.inWin ? Math.round(x.c) + ' g carbs · topped you up' : Math.round(x.c) + ' g carbs · filled your stores');
      const canMove = x.src === 'day' && x.id;
      return '<div class="fg-f ' + k + '"><span class="fg-fx">' + (x.fx > 0 ? '+' : '') + (Math.abs(x.fx) < 0.5 ? '0' : Math.round(x.fx)) + '</span><div class="fg-fb"><b>' + esc(x.name) + '</b><small>' + esc(why) + (x.src === 'fuel' ? ' · pre-workout log' : '') + '</small></div>' +
        (canMove ? '<button class="fg-t" data-fgt="' + esc(x.ds + '|' + x.id) + '">' + tlab(x) + '</button>' : '<span class="fg-t ro">' + tlab(x) + '</span>') + '</div>';
    };
    h += '<div class="fg-sec"><span class="up">Lifting it</span><small>' + lifts.length + '</small></div>' + (lifts.length ? lifts.map(x => row(x, 'up')).join('') : '<div class="fg-none">' + (m.v === 2 ? 'Nothing is adding more than it costs right now.' : 'No carbs in yet. Every carb you eat before the gym lifts this.') + '</div>');
    if(drags.length) h += '<div class="fg-sec"><span class="dn">Dragging it</span><small>' + drags.length + '</small></div>' + drags.map(x => row(x, 'dn')).join('');
    if(rest.length) h += '<details class="fg-rest"><summary>No effect · ' + rest.length + '</summary>' + rest.map(x => row(x, 'no')).join('') + '</details>';
    if(older.length) h += '<details class="fg-rest"><summary>Earlier food, now in your stores · ' + older.length + '</summary>' + older.map(x => row(x, x.fx >= 0.5 ? 'up' : 'no')).join('') + '</details>';
    h += '<p class="fg-tip">Times are when you logged it. Ate it earlier? Tap the time.</p>';
  } else {
    h += ds === todayYMD() ? '<div class="fg-empty"><b>No session today</b><span>Plan one and the gauge shows what your food is doing for it.</span><button class="fg-btn" id="fg-plan">Plan this week</button></div>'
      : '<div class="fg-empty"><b>No session this day</b><span>The gauge only scores days you trained or planned to.</span></div>';
  }
  // Carbs & fat (the day score part), and the swaps that move it.
  if(md){
    const bar = (lab, got, of, cls, s) => '<div class="fg-mb ' + cls + '"><div><span>' + lab + '</span><b>' + Math.round(got) + ' g<s> of ' + Math.round(of) + '</s></b></div><i><em style="width:' + Math.min(100, got / of * 100).toFixed(1) + '%"></em><u></u></i><small>' + s + '</small></div>';
    h += '<div class="fg-sec" id="fg-macro"><span>Carbs &amp; fat</span><small>' + md.pct + '/100 in your day score</small></div><div class="fg-macro">' +
      bar('Carbs', md.c, t.carbs, 'c', md.cs >= 100 ? 'On target' : Math.round(t.carbs * 0.9 - md.c) + ' g to full marks') +
      bar('Fat', md.f, t.fat, 'f' + (md.f > t.fat * 1.1 ? ' over' : ''), md.f > t.fat * 1.1 ? Math.round(md.f - t.fat * 1.1) + ' g over full marks' : 'On target') + '</div>';
  }
  h += fuelSourcesHTML();
  if(!m || m.v === 2) h += rdLearnHTML() + rdHowHTML();
  else h += '<details class="fg-how"><summary>How this works</summary><p><b>Stores</b>: carbs yesterday and today before the session, against 90% of your carb target for that time. Muscles store carbs as fuel over the day before, not just the hour before.</p>' +
    '<p><b>Top-up</b>: carbs in the 4 hours before, against 1 g per kg of you (' + Math.round((typeof trWeightKg === 'function' && trWeightKg()) || 75) + ' g). Guidelines say 1–4 g per kg in the 1–4 hours before training.</p>' +
    '<p><b>Light</b>: fat in the 2 hours before. Up to 15 g is fine. Fat digests slowly and can sit heavy while you lift.</p>' +
    '<p class="fg-src">Sources: ACSM, Academy of Nutrition and Dietetics and Dietitians of Canada joint position, Nutrition and Athletic Performance (2016). King et al., Sports Medicine (2022): carbs before lifting add volume, mostly in sessions over 45 min.</p></details>';
  h += '<button class="save-btn" id="tr-fin-ok">Done</button></div>';
  body.innerHTML = h; rdLiveWire(body, m && m.v === 2 ? m : null, ds);
  body.querySelectorAll('[data-fov]').forEach(b => b.onclick = () => { try{ tick(); }catch(e){} fuelOpen(ds, null, Number(b.dataset.fov)); });
  body.querySelector('#tr-fin-ok').onclick = () => closeSheet('tr-fin-backdrop');
  const pb = body.querySelector('#fg-plan'); if(pb) pb.onclick = () => { closeSheet('tr-fin-backdrop'); setTimeout(() => planOpen(planMon(new Date())), HANDOFF); };
  body.querySelectorAll('[data-fgt]').forEach(b => b.onclick = () => {
    const open = b.parentNode.nextElementSibling && b.parentNode.nextElementSibling.classList.contains('fg-shift');
    body.querySelectorAll('.fg-shift').forEach(x => x.remove()); if(open) return;
    const [d0, id] = b.dataset.fgt.split('|');
    b.parentNode.insertAdjacentHTML('afterend', '<div class="fg-shift">' + FUEL_SHIFT.map(s => '<button data-fgs="' + s[0] + '">' + s[1] + '</button>').join('') + '</div>');
    b.parentNode.nextElementSibling.querySelectorAll('[data-fgs]').forEach(c => c.onclick = () => {
      const list = loadEntries(asDate(d0)), e = list.find(x => x.id === id); if(!e) return;
      const mins = Number(c.dataset.fgs);
      if(!mins) delete e.eat; else { const base = Object.assign({}, e); delete base.eat; e.eat = fuelEatAt(base, d0) - mins * 60000; }
      saveEntries(asDate(d0), list); try{ tick(); dataEpoch++; scoreEpoch++; }catch(err){}
      fuelOpen(ds, focus, vi); try{ renderDay(); }catch(err){}
    });
  });
  body.querySelectorAll('[data-fsw]').forEach(b => b.onclick = () => {
    const f = FUEL_SW_LIST[Number(b.dataset.fsw)]; if(!f) return;
    closeSheet('tr-fin-backdrop'); setTimeout(() => openPortion(Object.assign({}, f)), HANDOFF);
  });
  if(!document.getElementById('tr-fin-backdrop').classList.contains('open')) openSheet('tr-fin-backdrop');
  if(focus === 'macro') setTimeout(() => { const el = body.querySelector('#fg-macro'); if(el && el.scrollIntoView) el.scrollIntoView({behavior: 'smooth', block: 'start'}); }, 350);
}

/* ---- Smart swaps ----
   1. Lighter on fat, more fuel: a fat-heavy food (40%+ of its calories from fat) gets foods you
      already eat from the same aisle that are mostly carbs and score no worse; snacks and sweets also
      get plain carb snacks (FUEL_CARB_PICKS). Food for food, drink for drink, never a chain-menu guess.
   2. Good food, wrong time: a well-scored but fatty food with a session under 2.5 h away is
      fine, just better after training.
   3. Your biggest fat sources (last 14 days), each with a swap where one exists.
   Only ever suggestions: nothing changes until you pick something. */
const FUEL_FAT_SHARE = 0.4;
const FUEL_CARB_PICKS = ['Jaffa Cakes', 'Banana', 'Rice cake', 'Pretzels', 'Crumpet', 'Bagel, plain', 'Raisins', 'Dates, medjool', 'Grapes', 'Apple', 'Jelly', 'Cereal bar', 'Honey', 'Jam'];
const FUEL_SNACKY = /chocolate|choc\b|biscuit|cookie|cake|brownie|bar\b|bueno|kitkat|twix|snickers|crisps|ice cream|magnum|pastry|croissant|donut|doughnut|muffin|granola|flapjack|shake|huel|milkshake|pillows|sweets/i;
// A drink is swapped for a drink and a food for a food (a chocolate bar never gets an iced latte).
const FUEL_DRINKY = /\b(drink|latte|cappuccino|mocha|frappuccino|macchiato|americano|coffee|tea|hot chocolate|shake|milkshake|smoothie|juice|cola|soda|lemonade|squash|frappe|chai)\b/i;
const FUEL_DRINK_UNITS = /^(drink|cup|mug|glass|bottle|can|carton|shot|pint|shake|smoothie)s?$/i;
function fuelKind(f){
  if(!f) return 'food';
  const name = String(f.name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  let d = false; try{ d = nsIsDrink(f); }catch(e){}
  return d || f.basis === 'ml' || FUEL_DRINK_UNITS.test(String(f.unit || '').trim()) || FUEL_DRINKY.test(name) ? 'drink' : 'food';
}
function fuelFatty(f){ return f && f.kcal100 > 0 && (Number(f.f100) || 0) * 9 >= FUEL_FAT_SHARE * f.kcal100 && (Number(f.f100) || 0) >= 8; }
function fuelHealth(f){ try{ const s = foodScores(f); return s && s.health != null ? s.health : null; }catch(e){ return null; } }
let fuelSwapCache = {};
function fuelMacroSwaps(food, limit){
  if(!fuelFatty(food)) return [];
  const key = String(food.name).toLowerCase(); if(fuelSwapCache[key]) return fuelSwapCache[key].slice(0, limit || 2);
  const h0 = fuelHealth(food), fam = typeof swapFamily === 'function' ? swapFamily(food.name) : null;
  const out = [], seen = new Set([key]);
  const kind = fuelKind(food);
  const ok = f => f && fuelKind(f) === kind && f.kcal100 > 20 && (Number(f.f100) || 0) * 9 <= 0.25 * f.kcal100 && (Number(f.c100) || 0) * 4 >= 0.5 * f.kcal100;
  const consider = (name, mk, where, anyAisle) => {
    const low = String(name || '').toLowerCase(), head = low.split(',')[0].trim(); if(!low || seen.has(low) || seen.has(head)) return;
    if(!anyAisle){ const cf = swapFamily(name); if(!fam || !cf || cf.k !== fam.k) return; }
    let f = null; try{ f = mk(); }catch(e){ return; } if(!ok(f)) return;
    const h = fuelHealth(f); if(h0 != null && h != null && h < h0 - 5) return;
    seen.add(low); seen.add(head); out.push({food: f, name: f.name, where, h});
  };
  // Only foods you already eat (same aisle), then a short hand-picked list of plain carb snacks.
  // No guessing from chain menus: "Wendy's Frosty" is not a fair swap for a bar of chocolate.
  if(fam){
    try{ eatenHistory().forEach(r => consider(r.name, () => per100From(r.last), 'you eat this')); }catch(e){}
    try{ loadMyFoods().forEach(x => consider(x.name, () => myFoodToFood(x), 'your food')); }catch(e){}
  }
  // Other aisles only for snacks and sweets: a banana for a chocolate bar is a fair swap, for cheese it isn't.
  if(out.length < 2 && FUEL_SNACKY.test(String(food.name))) FUEL_CARB_PICKS.forEach(n => { const row = LOCAL_FOODS.find(r => r[0] === n); if(row) consider(row[0], () => localToFood(row), 'more fuel', true); });
  out.sort((a, b) => (b.where === 'you eat this' ? 1 : 0) - (a.where === 'you eat this' ? 1 : 0) || (b.h || 0) - (a.h || 0));
  fuelSwapCache[key] = out.slice(0, 4);
  return fuelSwapCache[key].slice(0, limit || 2);
}
function fuelPer100k(f){ const k = f.kcal100 || 1; return {f: (Number(f.f100) || 0) / k * 100, c: (Number(f.c100) || 0) / k * 100}; }
function fuelSwapHTML(food){
  if(!food || !food.name) return '';
  let h = '';
  // Good food, wrong time.
  try{
    const m = fuelModel(todayYMD()), hs = fuelHealth(food);
    if(m && m.upcoming && fuelFatty(food) && hs != null && hs >= 60 && Date.now() > m.T - 2.5 * FUEL_H)
      h += '<div class="fg-when-tip">' + TR_FUEL_I.bolt + '<span><b>Good food, better after training.</b> It\'s ' + Math.round(fuelPer100k(food).f) + ' g fat per 100 kcal and you lift at ' + fuelHM(m.T) + '. Fat digests slowly, so have it after and something carby now.</span></div>';
  }catch(e){}
  const list = fuelMacroSwaps(food, 2); FUEL_SW_FOR = list;
  if(list.length){
    const a = fuelPer100k(food);
    h += '<div class="sc-sec">Lighter on fat, more fuel</div><p class="sw-note">Same calories, more carbs. Only a suggestion.</p>' +
      list.map((x, i) => { const b = fuelPer100k(x.food);
        return '<div class="sw-item"><span class="sw-th fg-swi">' + TR_FUEL_I.bolt + '</span><button class="sw-row" data-mswap="' + i + '"><span class="sw-n">' + esc(x.name) +
          (x.where ? '<span class="sr-tag">' + x.where + '</span>' : '') + '<s>per 100 kcal: fat ' + Math.round(a.f) + ' → ' + Math.round(b.f) + ' g · carbs ' + Math.round(a.c) + ' → ' + Math.round(b.c) + ' g</s></span></button></div>'; }).join('');
  }
  return h;
}
let FUEL_SW_FOR = [], FUEL_SW_LIST = [];
function fuelSwapWire(food, boxId){
  const box = document.getElementById(boxId); if(!box) return;
  const list = FUEL_SW_FOR.slice();
  box.querySelectorAll('[data-mswap]').forEach(b => b.onclick = () => { const x = list[Number(b.dataset.mswap)]; if(!x) return;
    try{ closeSheet('fooddet-backdrop'); }catch(e){} setTimeout(() => openPortion(Object.assign({}, x.food)), HANDOFF); });
}
(function(){
  const sp = swapPanelHTML, ws = wireSwaps;
  swapPanelHTML = function(food){ let a = ''; try{ a = sp(food) || ''; }catch(e){} let b = ''; try{ b = fuelSwapHTML(food); }catch(e){} return a + b; };
  wireSwaps = function(food, boxId){ try{ ws(food, boxId); }catch(e){} try{ fuelSwapWire(food, boxId); }catch(e){} };
})();
// Biggest fat sources, last 14 days, each with its best swap.
function fuelSources(){
  const by = new Map(); let days = 0;
  for(let i = 0; i < 14; i++){ const d = addDays(new Date(), -i), es = loadEntriesRO(d).filter(e => !e.supp); if(es.length) days++;
    es.forEach(e => { const k = String(e.name || '').toLowerCase(); if(!k) return; const o = by.get(k) || {name: e.name, f: 0, c: 0, n: 0, e}; o.f += Number(e.fat) || 0; o.c += Number(e.carbs) || 0; o.n++; by.set(k, o); }); }
  return {days, list: [...by.values()].filter(o => o.f >= 15).sort((a, b) => b.f - a.f).slice(0, 5)};
}
function fuelSourcesHTML(){
  const S = fuelSources(); FUEL_SW_LIST = []; if(!S.list.length) return '';
  let h = '<div class="fg-sec"><span>Your biggest fat sources</span><small>last 14 days</small></div><div class="fg-src-l">';
  S.list.forEach(o => {
    let f = null; try{ f = per100From(o.e); }catch(e){}
    const sw = f ? fuelMacroSwaps(f, 1)[0] : null;
    h += '<div class="fg-sr"><div><b>' + esc(o.name) + '</b><small>' + Math.round(o.f) + ' g fat over ' + o.n + ' time' + (o.n === 1 ? '' : 's') + ' · ' + Math.round(o.f / Math.max(1, S.days)) + ' g a day</small></div>';
    if(sw){ FUEL_SW_LIST.push(sw.food); h += '<button class="fg-sw" data-fsw="' + (FUEL_SW_LIST.length - 1) + '"><span>Try</span>' + esc(sw.name) + '</button>'; }
    h += '</div>';
  });
  return h + '</div>';
}

/* ---- Your formula (replaces "What fuels your best sessions"; same place, same data, more of it) ----
   Every rated session (energy 1-5) is scored on the gauge at its start, then grouped by
   gauge, carbs in the 4 h before, fat in the 2 h before, time of day and rest days.
   A group needs 3 sessions to count; under 10 sessions overall it's an early read. */
function fuelFormula(){
  const ss = []; let prevD = null;
  const idx = trIdx().slice().sort((a, b) => (a.s || 0) - (b.s || 0));
  idx.forEach(x => {
    const rest = prevD ? Math.round((parseYMD(x.d) - parseYMD(prevD)) / 864e5) : null; prevD = x.d;
    // v251: each part of a continued workout is its own session here: its own start, food and energy.
    if(x.s) trVisits(x).forEach(p => {
    if(!p.en) return;
    let m = null; try{ m = fuelModel(p.d, {T: p.s, wid: x.id, v2: 1, lite: 1, L: RD_BASE}); }catch(e){}
    if(!m || !m.rd) return;   // v252: every session on the same scale, new model, before any personal settings
    const hr = new Date(p.s).getHours();
    ss.push({en: p.en, g: m.score, cw: m.cWin, ld: m.rd.x.raw.load, last: m.foods.length ? (p.s - Math.max(...m.foods.filter(f => f.kcal >= 80).map(f => f.at))) / 3600000 : null, tod: hr < 12 ? 'Morning' : hr < 17 ? 'Afternoon' : 'Evening', rest: p.i ? null : rest});
    });
  });
  const avg = a => a.length ? a.reduce((n, s) => n + s.en, 0) / a.length : null, base = avg(ss);
  const F = [
    ['Fuel Gauge', s => s.g >= 75 ? 'Full (75+)' : s.g >= 50 ? 'Good (50–74)' : 'Low (under 50)', ['Full (75+)', 'Good (50–74)', 'Low (under 50)']],
    ['Carbs 4 h before', s => s.cw >= 80 ? '80 g+' : s.cw >= 40 ? '40–80 g' : 'Under 40 g', ['80 g+', '40–80 g', 'Under 40 g']],
    ['Stomach at the start', s => s.ld < 170 ? 'Light' : s.ld < 350 ? 'Moderate' : s.ld < 600 ? 'Full' : 'Heavy', ['Light', 'Moderate', 'Full', 'Heavy']],
    ['Time since eating', s => s.last == null || !isFinite(s.last) ? null : s.last < 1 ? 'Under 1 h' : s.last < 2 ? '1–2 h' : '2 h+', ['Under 1 h', '1–2 h', '2 h+']],
    ['Time of day', s => s.tod, ['Morning', 'Afternoon', 'Evening']],
    ['Rest before', s => s.rest == null ? null : s.rest <= 1 ? '1 day' : s.rest === 2 ? '2 days' : '3+ days', ['1 day', '2 days', '3+ days']]
  ].map(([name, key, order]) => {
    const g = new Map(); ss.forEach(s => { const k = key(s); if(k == null) return; (g.get(k) || g.set(k, []).get(k)).push(s); });
    const groups = order.filter(k => g.has(k)).map(k => ({k, n: g.get(k).length, avg: avg(g.get(k))}));
    const best = groups.filter(x => x.n >= 3).sort((a, b) => b.avg - a.avg)[0] || null;
    return {name, groups, best, lift: best && base != null ? best.avg - base : 0};
  });
  return {n: ss.length, base, factors: F, ready: ss.length >= 10};
}
trFuelCardHTML = function(){
  const R = fuelFormula();
  let h = '<div class="section-title">Your formula<small class="tr-sh-r">' + (R.ready ? R.n + ' sessions' : R.n + ' of 10 rated') + '</small></div>';
  if(!R.n) return h + '<div class="tr-card fu-ins"><div class="fu-ins-e">Rate your energy when you finish a workout. COACH lines each one up with your Fuel Gauge, carbs, fat, time of day and rest, and shows what your best sessions have in common.</div></div>';
  const good = R.factors.filter(f => f.best && f.lift >= 0.05).sort((a, b) => b.lift - a.lift);
  h += '<button class="tr-card fu-ins fm-card" id="fu-ins"><div class="fm-h"><div class="fu-ins-orb" style="--p:' + Math.round((R.base || 0) / 5 * 100) + '%"><b>' + (R.base ? R.base.toFixed(1) : '–') + '</b><small>avg energy</small></div>' +
    '<div class="fm-t"><small>' + (R.ready ? 'Your best sessions had' : 'Early read · best sessions had') + '</small>' +
    (good.length ? good.slice(0, 3).map(f => '<span><b>' + esc(f.best.k) + '</b> ' + esc(f.name.toLowerCase()) + '<em>+' + f.lift.toFixed(1) + '</em></span>').join('') : '<span>Not enough in any group yet (3 needed)</span>') + '</div></div>' +
    (R.ready ? '' : '<div class="fm-prog"><i style="width:' + Math.min(100, R.n * 10) + '%"></i></div>') + '</button>';
  return h;
};
trFuelOpen = function(){
  const R = fuelFormula(), body = document.getElementById('tr-fin-body'); if(!body) return;
  let h = '<div class="tr-fin-t">Your formula</div><div class="tr-mini" style="font-size:13px;margin-top:4px;">' + R.n + ' rated sessions · average energy ' + (R.base ? R.base.toFixed(1) : '–') + ' / 5' + (R.ready ? '' : ' · early read until 10') + '</div>';
  R.factors.forEach(f => {
    h += '<div class="section-title">' + esc(f.name.toUpperCase()) + '</div><div class="tr-card fu-tab">' + (f.groups.length ? f.groups.map(g => { const d = R.base != null ? g.avg - R.base : 0;
      return '<div class="fu-tr' + (g.n < 3 ? ' thin' : '') + (f.best && f.best.k === g.k ? ' best' : '') + '"><span>' + esc(g.k) + '</span><i><em style="width:' + Math.round(g.avg / 5 * 100) + '%"></em></i><b>' + g.avg.toFixed(1) + '</b><small>' + (d >= 0.05 ? '+' : '') + (Math.abs(d) < 0.05 ? '±0.0' : d.toFixed(1)) + '</small><s>n=' + g.n + '</s></div>'; }).join('')
      : '<div class="tr-mini">Nothing yet.</div>') + '</div>';
  });
  try{ const S = trFuelStats(); if(S.foods.length) h += '<div class="section-title">FOODS BEFORE (3+ SESSIONS)</div><div class="tr-card fu-tab">' + S.foods.map(g => '<div class="fu-tr"><span>' + esc(g.k) + '</span><i><em style="width:' + Math.round(g.avg / 5 * 100) + '%"></em></i><b>' + g.avg.toFixed(1) + '</b><small></small><s>n=' + g.n + '</s></div>').join('') + '</div>'; }catch(e){}
  h += '<div class="tr-card fu-how"><b>How to read this</b><span>Each number is your average energy (1–5) in sessions like that. The small figure is how far it is from your overall average. Faded rows have under 3 sessions and mean little. Energy also depends on sleep and stress, which COACH can\'t see.</span></div>';
  h += '<button class="save-btn" id="tr-fin-ok">Done</button>';
  body.innerHTML = h;
  body.querySelector('#tr-fin-ok').onclick = () => closeSheet('tr-fin-backdrop');
  openSheet('tr-fin-backdrop');
};
// One line in the Before you lift sheet: the gauge now and what your best sessions had.
trFuelTip = function(w){
  let s = '';
  try{ const a = w && w.start ? null : trActive(), m = w && w.start ? fuelModel(w.d, {T: w.start, wid: w.id}) : a ? fuelModel(a.d) : null;
    const G = w && trParts(w) ? fwPartGauges(w) : [];
    if(G.length > 1) s += 'You started on ' + G.map(x => '<b>' + x.m.score + '</b> at ' + trHM(x.p.s)).join(', then ');
    else if(m) s += (w ? 'You started on <b>' : 'Fuel Gauge <b>') + m.score + '</b> (' + esc(m.word.toLowerCase()) + ')'; }catch(e){}
  try{ const R = fuelFormula(), b = R.factors.filter(f => f.best && f.lift >= 0.05).sort((x, y) => y.lift - x.lift)[0];
    if(b) s += (s ? '. ' : '') + 'Your best sessions: <b>' + esc(b.best.k) + '</b> ' + esc(b.name.toLowerCase()) + ' <span>(' + b.best.n + ' sessions, ' + trFuelConf(b.best.n) + ')</span>'; }catch(e){}
  return s;
};

/* ---- the day score, taken apart (Home hides the old breakdown, so the score opens it) ---- */
const SCORE_COL = {cal: '#7fe0b0', protein: '#c49bff', macro: '#f3a65a', quality: '#f3c969', systems: '#8fb4ff', hyd: '#5aa8e0', fuel: '#ffd36b'};
function scoreOpen(ds){
  ds = ds || ymd(currentDate);
  const body = document.getElementById('tr-fin-body'); if(!body) return;
  const S = dayScoreParts(ds), open = dayOpen(ds), band = open ? {cls: 'open', word: 'Points so far'} : dsBand(S.score), total = S.parts.reduce((a, x) => a + x.weight, 0);
  let h = '<div class="sc-page"><div class="sc-hero"><b style="color:' + (S.score == null ? 'var(--t3)' : open ? 'var(--t1)' : scoreColour(band.cls)) + '">' + (S.score == null ? '–' : S.score) + '</b><div><span>' + esc(band.word) + '</span><small>' +
    esc(asDate(ds).toLocaleDateString('en-GB', {weekday: 'long', day: 'numeric', month: 'long'})) + (S.provisional ? ' · most it can reach: ' + S.ceiling : '') + '</small></div></div>';
  h += '<div class="sc-bar">' + S.parts.filter(x => x.points > 0).map(x => '<i style="width:' + x.points + '%;background:' + SCORE_COL[x.k] + '"></i>').join('') + '</div>';
  h += '<div class="sc-rows">' + S.parts.map(x => '<button class="sc-row" data-scp="' + x.k + '"><i style="background:' + (x.pct == null ? 'var(--border)' : SCORE_COL[x.k]) + '"></i><span><b>' + esc(x.label) + '</b><small>' + esc(x.value) + ' · ' + esc(x.sub) + '</small></span>' +
    '<em><b style="color:' + (x.pct == null ? 'var(--t3)' : open ? 'var(--t1)' : scoreColour(dsBand(x.pct).cls)) + '">' + (x.pct == null ? '–' : x.points) + '</b><small>' + (x.pct == null ? 'not yet' : 'of ' + Math.round(x.share * 100)) + '</small></em></button>').join('') + '</div>';
  const miss = S.parts.filter(x => x.pct == null);
  h += '<p class="sc-note">' + (open ? 'Today is still open, so nothing is marked down. Calories and macros land once you\'ve eaten the rest. ' : '') + (total < 100 ? (open && planTimeFor(ds) !== null ? 'Fuelled joins in once you start today\'s session. ' : 'Rest day: Fuelled only counts on days you train, so today is out of the other parts. ') : '') +
    (miss.length ? esc(miss.map(x => x.label.toLowerCase()).join(' and ')) + ' couldn\'t be measured yet, so ' + (miss.length === 1 ? 'its' : 'their') + ' points went to the rest.' + (S.raw > S.score ? ' Capped at ' + S.ceiling + ' until more is measured.' : '') : '') + '</p>';
  h += '<button class="save-btn" id="tr-fin-ok">Done</button></div>';
  body.innerHTML = h;
  body.querySelector('#tr-fin-ok').onclick = () => closeSheet('tr-fin-backdrop');
  body.querySelectorAll('[data-scp]').forEach(b => b.onclick = () => { const k = b.dataset.scp; try{ tick(); }catch(e){}
    if(k === 'macro' || k === 'fuel') return fuelOpen(ds, k);
    closeSheet('tr-fin-backdrop');
    setTimeout(() => { try{
      if(k === 'hyd'){ renderHydSheet(); openSheet('hyd-backdrop'); }
      else if(k === 'quality') renderDayReview(asDate(ds));
      else if(k === 'protein' || k === 'cal'){ const c = document.querySelector('[data-bdmacro="' + (k === 'cal' ? 'kcal' : 'protein') + '"]'); if(c) c.click(); }
      else if(k === 'systems'){ setNutrientView('body'); const el = document.getElementById('body-panel'); if(el && el.scrollIntoView) el.scrollIntoView({behavior: 'smooth', block: 'start'}); }
    }catch(e){} }, HANDOFF); });
  if(!document.getElementById('tr-fin-backdrop').classList.contains('open')) openSheet('tr-fin-backdrop');
}
function scoreWire(){
  const el = document.querySelector('#view-day .bc-score'); if(!el || el.dataset.scw) return;
  el.dataset.scw = '1'; el.setAttribute('role', 'button'); el.setAttribute('aria-label', 'Day score breakdown'); el.style.cursor = 'pointer';
  el.addEventListener('click', ev => { ev.stopPropagation(); try{ tick(); }catch(e){} scoreOpen(ymd(currentDate)); });
}

/* ---- Week/Month wrapped: Carbs & fat and the training plan get their line in Done well / For next week ---- */
function fuelReviewLines(shown){
  const s = reviewStats(shown) || shown.stats || {}, good = [], focus = [];
  const days = (s.days || []).filter(x => x.logged && fuelInScore(x.date));
  if(days.length >= 3){
    const ms = days.map(x => { try{ return macroDay(loadEntriesRO(asDate(x.date)), snapFor(asDate(x.date))); }catch(e){ return null; } }).filter(Boolean);
    if(ms.length >= 3){
      const avg = k => ms.reduce((a, m) => a + m[k], 0) / ms.length, sc = avg('pct'), c = avg('c'), f = avg('f'), t = snapFor(asDate(days[days.length - 1].date));
      if(sc >= 85) good.push('Carbs and fat on point: ' + fmt0(c) + ' g carbs and ' + fmt0(f) + ' g fat a day.');
      else if(sc < 70){ const tc = Math.round(t.carbs * 0.9), tf = Math.round(t.fat * 1.1);
        focus.push('Carbs and fat scored ' + Math.round(sc) + '/100: ' + (c < tc ? fmt0(c) + ' g carbs a day (aim ' + tc + '+)' : '') + (c < tc && f > tf ? ', ' : '') + (f > tf ? fmt0(f) + ' g fat (aim under ' + tf + ')' : '') + '. Swap a fatty snack for a carby one. Fuel page has ideas.'); }
    }
  }
  try{
    const mon = shown.week; if(mon && (s.nDays || 7) === 7){ const n = planCount(planMon(parseYMD(mon))), end = ymd(addDays(parseYMD(mon), 6));
      if(n){ const done = wkRead(planMon(parseYMD(mon))).done;   // v253: planned sessions done, whichever day
        if(done >= n) good.push('Trained ' + done + ' of ' + n + ' planned sessions.');
        else focus.push('Trained ' + done + ' of ' + n + ' planned sessions. Plan days you can keep, and move one as soon as plans change.'); } }
  }catch(e){}
  return {good, focus};
}

/* ---- hooks ---- */
(function(){
  const rd = renderDay;
  renderDay = function(){ const r = rd.apply(this, arguments); try{ fuelRenderHome(); }catch(e){} try{ scoreWire(); }catch(e){} return r; };
  const cl = rvClosingLists;
  rvClosingLists = function(shown){ const r = cl.apply(this, arguments); try{ const x = fuelReviewLines(shown); r.good = r.good.concat(x.good); r.focus = x.focus.concat(r.focus); }catch(e){} return r; };
  // Read-only figures for Muse.
  const mi = museSyncInsights;
  museSyncInsights = function(){ const o = mi.apply(this, arguments);
    try{ const m = fuelModel(todayYMD()); if(m) o.fuelGaugeToday = {score: m.score, word: m.word, ...rdMuse(m), sessionAt: new Date(m.T).toISOString(), carbs24h: Math.round(m.c24), carbs4hBefore: Math.round(m.cWin), fat2hBefore: Math.round(m.f2), parts: {stores: Math.round(m.pts.stores), topup: Math.round(m.pts.topup), light: Math.round(m.pts.light)}}; }catch(e){}
    // v216: the gauge for each recent workout, worked out live from the food log.
    try{ o.workoutFuel = trIdx().slice(-20).map(x => { const w = trLoadW(x.id); const m = w ? fwWorkoutGauge(w) : null; return m ? {date: x.d, workout: x.n || w.name, startedAt: new Date(m.T).toISOString(), gauge: m.score, word: m.word, ...(m.v === 2 ? {fuel: m.fuel, comfort: m.com, stomach: rdBurden(m.rd.x.raw.load)} : {}), ...(w.gut ? {stomachAnswer: w.gut} : {}), carbs4hBefore: Math.round(m.cWin), fat2hBefore: Math.round(m.f2), ...(trParts(w) ? {gaugeWhole: fwWorkoutScore(w), parts: fwPartGauges(w).map(g => ({startedAt: new Date(g.p.s).toISOString(), finishedAt: new Date(g.p.e).toISOString(), gauge: g.m.score, energy: g.p.en || null, carbs4hBefore: Math.round(g.m.cWin), fat2hBefore: Math.round(g.m.f2)}))} : {})} : null; }).filter(Boolean); }catch(e){}
    try{ const L = rdLearn(); o.readinessLearning = {energyRatings: L.n, stomachAnswers: L.nGut, fuelShare: Math.round(L.w * 100) / 100, storesShare: Math.round(L.ws * 100) / 100, stomachTolerance: Math.round(L.tol * 100) / 100, dairy: rdDairy(), dairyTolerance: Math.round(L.lac * 100) / 100, energyWhenScoredHigher: L.fit ? Math.round(L.fit.hi * 10) / 10 : null, energyWhenScoredLower: L.fit ? Math.round(L.fit.lo * 10) / 10 : null}; }catch(e){}
    try{ const R = fuelFormula(); o.formula = {ratedSessions: R.n, avgEnergy: R.base == null ? null : Math.round(R.base * 100) / 100, factors: R.factors.map(f => ({factor: f.name, best: f.best ? f.best.k : null, groups: f.groups.map(g => ({k: g.k, n: g.n, avg: Math.round(g.avg * 100) / 100}))}))}; }catch(e){}
    return o; };
})();
