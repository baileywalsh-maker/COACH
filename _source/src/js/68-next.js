/* ===================== v246: the nine ideas (22 Dec 2026) =====================
   Bailey picked all nine from the COACH designs page.
     1 clean-up            css/21-next.css and the lines it replaced
     2 the day line        dayLine*      Today, under the macros
     3 fair until done     dayOpen / dayShare / fairCol (score text, breakdown, body rings)
     4 Week, one story     weekStory / weekBalance
     5 Insights first      insightsTop
     6 muscles             muFig / muGlyph
     7 Focus mode          69-focus.js
     8 block map           blockCard
     9 your usual          usualMeal
   Only two things are saved, both inside coachtrain:prefs (synced): focus, blockMon.
============================================================================== */
const NX_MEALS = ['Breakfast', 'Lunch', 'Snack', 'Dinner'];
const NX_COL = {Breakfast: '#f3c969', Lunch: '#7fe0b0', Snack: '#ff8a9a', Dinner: '#8fb4ff'};
function nxEl(cls, html){ const d = document.createElement('div'); d.className = cls; d.innerHTML = html; return d; }
function nxMin(t){ const d = new Date(t); return d.getHours() * 60 + d.getMinutes(); }
function nxHM(hm){ return hm ? Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5)) : null; }
// Work something out once, until anything is saved or the day changes.
function nxMemo(f){ let k = null, v; return function(){ const n = (typeof writeEpoch === 'number' ? writeEpoch : Date.now()) + '|' + todayYMD(); if(k !== n){ v = f(); k = n; } return v; }; }

/* ---------- 3: fair until the day is done ---------- */
function dayOpen(ds){ return ds === todayYMD() && !isDayComplete(ds); }
// How much of today's calories are in, or 0 when the day on screen isn't an open today.
function dayShare(entries){
  try{ if(!dayOpen(ymd(currentDate))) return 0;
    const k = entries.reduce((s, e) => s + (Number(e.kcal) || 0), 0), t = dayTargets(currentDate).kcal;
    return t > 0 && k > 0 ? Math.max(.08, Math.min(1, k / t)) : 0; }catch(e){ return 0; }
}
function fairCol(pct, share){ const r = (pct || 0) / 100 / share; return pct >= 80 || r >= 1.4 ? '#7fe0b0' : r >= 1.1 ? '#8fb4ff' : '#f3c969'; }

/* ---------- 2: the day line ---------- */
// Your own split: the share of a day's calories each meal gets, over the last 14 logged days.
const nxShares = nxMemo(() => {
  const sh = {}; let n = 0;
  for(let i = 1; i <= 21 && n < 14; i++){
    const es = loadEntriesRO(addDays(new Date(), -i)), t = es.reduce((a, e) => a + (Number(e.kcal) || 0), 0); if(t < 600) continue;
    n++; es.forEach(e => { sh[e.meal] = (sh[e.meal] || 0) + (Number(e.kcal) || 0) / t; });
  }
  Object.keys(sh).forEach(k => { sh[k] /= n || 1; }); return sh;
});
function dayLineHTML(){
  const now = nxMin(Date.now()), a = 6 * 60, b = 23 * 60, X = m => Math.max(0, Math.min(100, (m - a) / (b - a) * 100));
  const es = loadEntriesRO(currentDate), t = dayTargets(currentDate), by = {};
  es.forEach(e => { if(NX_MEALS.indexOf(e.meal) < 0) return; const g = by[e.meal] = by[e.meal] || {k: 0, at: null}; g.k += Number(e.kcal) || 0; if(e.at) g.at = nxMin(e.at); });
  const sum = k => es.reduce((s, e) => s + (Number(e[k]) || 0), 0), left = t.kcal - sum('kcal'), pl = t.protein - sum('protein');
  const gymT = planTimeFor(todayYMD()), gm = nxHM(gymT), sh = nxShares(), done = !dayOpen(todayYMD());
  const usual = {Breakfast: 480, Lunch: 750, Snack: gm && gm > 720 ? gm - 90 : 960, Dinner: gm && gm > 900 ? Math.max(gm + 150, 1140) : 1140};
  const todo = done ? [] : NX_MEALS.filter(m => !by[m] && (sh[m] || 0) > .02 && usual[m] + 120 > now), all = todo.reduce((s, m) => s + sh[m], 0) || 1, part = m => Math.max(0, left) * sh[m] / all;
  let h = '<div class="nx-h"><b>' + (done ? 'The day' : 'The day so far') + '</b><span>' + (done ? 'finished' : String(Math.floor(now / 60)).padStart(2, '0') + ':' + String(now % 60).padStart(2, '0')) + '</span></div>' +
    '<div class="nx-dl"><i class="t"></i><i class="p" style="width:' + (done ? 100 : X(now)) + '%"></i>';
  if(gm != null) h += '<span class="g" style="left:' + X(gm) + '%"></span>';
  NX_MEALS.forEach(m => { const g = by[m]; if(!g && todo.indexOf(m) < 0) return;
    const d = Math.max(12, Math.min(34, Math.sqrt(g ? g.k : part(m)) * 1.05)), at = g ? (g.at == null ? usual[m] : g.at) : Math.max(usual[m], now + 15);
    h += '<button type="button" class="m' + (g ? '' : ' todo') + '" data-nxmeal="' + m + '" style="left:' + X(at) + '%;--s:' + d.toFixed(0) + 'px;--c:' + NX_COL[m] + '" aria-label="' + m + (g ? ', ' + fmtK(Math.round(g.k)) + ' kcal' : ', not logged yet') + '"><i></i></button>'; });
  h += (done ? '' : '<span class="n" style="left:' + X(now) + '%"></span>') + '</div><div class="nx-ax"><span>06</span><span>12</span><span>18</span><span>23</span></div>';
  if(done) return h;
  const r10 = x => fmtK(Math.round(x / 10) * 10);
  return h + '<p>' + (left > 50 ? '<b>' + fmtK(Math.round(left)) + ' kcal</b>' + (pl > 5 ? ' and <b>' + Math.round(pl) + ' g protein</b>' : '') + ' to go.' + (todo.length ? ' Split your usual way: ' + todo.map(m => m.toLowerCase() + ' about ' + r10(part(m))).join(', ') + '.' : '')
    : 'Calories are in.' + (pl > 5 ? ' <b>' + Math.round(pl) + ' g protein</b> to go.' : '')) + (gm != null && gm > now ? ' <em>Gym at ' + esc(gymT) + '.</em>' : '') + '</p>';
}

/* ---------- 9: your usual, one tap ---------- */
// The set of foods you've had most for each empty meal (3+ times in 21 days). Logged through addEntry, like any other food.
const nxUsuals = nxMemo(() => {
  const c = {};
  for(let i = 1; i <= 21; i++){ const d = {}; loadEntriesRO(addDays(new Date(), -i)).forEach(e => { if(!e.supp) (d[e.meal] = d[e.meal] || []).push(e); });
    Object.keys(d).forEach(m => { const k = d[m].map(e => e.name).sort().join('|'), M = c[m] = c[m] || {}; (M[k] = M[k] || {n: 0, es: d[m]}).n++; }); }
  const out = {}; Object.keys(c).forEach(m => { const b = Object.values(c[m]).sort((x, y) => y.n - x.n)[0]; if(b && b.n >= 3) out[m] = b.es; }); return out;
});
function usualLog(m){
  const es = nxUsuals()[m]; if(!es) return;
  try{ es.forEach((e, i) => { ADD_BATCH = i < es.length - 1;
    const c = JSON.parse(JSON.stringify(dehydrateEntry(e)));      // the food's own figures only; borrowed ones are worked out again
    ['id', 'at', 'eat', 'mealWas', 'pw', 'cid', 'by'].forEach(k => { delete c[k]; });
    c.meal = m; addEntry(c); }); }
  finally{ ADD_BATCH = false; }
}
function usualRows(){
  if(ymd(currentDate) !== todayYMD() || (typeof PT !== 'undefined' && PT.addFor)) return;
  const U = nxUsuals();
  document.querySelectorAll('#entries .meal-group.is-empty[data-mealgroup]').forEach(g => {
    const m = g.dataset.mealgroup, es = U[m]; if(!es || g.querySelector('.nx-usual')) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'nx-usual'; b.setAttribute('aria-label', 'Log your usual ' + m.toLowerCase());
    b.innerHTML = '<span>Your usual</span><b>' + es.map(e => esc(String(e.name).split(',')[0])).join(' + ') + '</b><em>' + fmtK(Math.round(es.reduce((s, e) => s + (Number(e.kcal) || 0), 0))) + '</em><i>' + TR_I.plus + '</i>';
    b.onclick = () => { b.disabled = true; usualLog(m); }; g.appendChild(b);
  });
}
function nxToday(){
  const under = document.getElementById('c2-under'); if(!under) return;
  let c = document.getElementById('nx-line');
  if(ymd(currentDate) !== todayYMD()){ if(c) c.remove(); }
  else { if(!c){ c = nxEl('nx-card nx-line', ''); c.id = 'nx-line'; under.parentNode.insertBefore(c, under.nextSibling);
      c.onclick = ev => { const b = ev.target.closest('[data-nxmeal]'); if(!b) return; const g = document.querySelector('#entries [data-mealgroup="' + b.dataset.nxmeal + '"]'); if(!g) return;
        if(b.classList.contains('todo')){ const a = g.querySelector('.meal-add'); if(a) a.click(); } else g.scrollIntoView({behavior: 'smooth', block: 'center'}); }; }
    const h = dayLineHTML(); if(c._h !== h){ c.innerHTML = h; c._h = h; } }
  usualRows();
}

/* ---------- 4: Week, one story ---------- */
function weekStory(v){
  const mon = parseYMD(planMon(new Date())), days = Array.from({length: 7}, (_, i) => ymd(addDays(mon, i))), T = todayYMD();
  const vs = days.filter(d => d < T || (d === T && isDayComplete(d))).map(d => dayVerdict(d)).filter(x => x.logged);
  const cal = vs.filter(x => x.cal).length, pro = vs.filter(x => x.protein).length, tr = trIdx().filter(w => days.indexOf(w.d) >= 0).length, plan = planCount(ymd(mon)) || TR_WEEK_AIM[0];
  const t = !vs.length ? 'A fresh week' : cal === vs.length && pro === vs.length ? 'Everything on target' : pro > cal ? (cal ? 'Protein solid, calories close' : 'Protein first, calories next') : cal > pro ? 'Calories good, chase protein' : cal ? 'Halfway there, keep going' : 'Room to climb this week';
  const st = (n, of, l, c) => '<div><span class="nx-seg">' + Array.from({length: Math.max(1, of)}, (_, i) => '<i' + (i < n ? ' style="background:' + c + '"' : '') + '></i>').join('') + '</span><b>' + n + '<small> of ' + of + '</small></b><em>' + l + '</em></div>';
  const el = nxEl('nx-story', '<h2>' + t + '</h2><div class="nx-three">' + st(cal, 7, 'calorie days', '#7fe0b0') + st(pro, 7, 'protein days', '#c49bff') + st(tr, plan, 'sessions', '#8fb4ff') + '</div>');
  el.id = 'nx-story'; v.insertBefore(el, v.firstChild);
  const gym = new Set(trIdx().map(w => w.d)); let any = false;
  document.querySelectorAll('#wk-board .wkt').forEach((b, i) => { if(days[i] <= T && (gym.has(days[i]) || isTrainingDay(days[i]))){ b.classList.add('gym'); any = true; } });
  const lg = document.querySelector('#wk-board .wkt-leg'); if(any && lg && !lg.querySelector('.gy')) lg.insertAdjacentHTML('beforeend', '<span class="gy">Gym</span>');
}
function weekBalance(){
  const ex = document.getElementById('expend-card'), ad = document.getElementById('adaptive-card'); if(!ex) return;
  let now = null, a = null; try{ now = burnNow(); }catch(e){} try{ a = adaptSuggestion(); }catch(e){}
  const root = document.documentElement; root.classList.toggle('nx-bal-on', !!now); if(!now) return;
  const ate = now.avgIntake, burn = now.tdee, diff = Math.round(ate - burn), wt = (document.getElementById('wt-change').textContent.match(/[+\u2212-]?[\d.]+/) || [''])[0], mx = Math.max(ate, burn) * 1.12;
  const row = (l, n, c) => '<div class="nx-eb"><span>' + l + '</span><u><i style="width:' + (n / mx * 100).toFixed(1) + '%;background:' + c + '"></i></u><b>' + fmtK(Math.round(n)) + '</b></div>';
  const c = nxEl('nx-card nx-bal', '<div class="nx-h"><b>Your balance</b><span>average day</span></div>' + row('Eat', ate, '#7fe0b0') + row('Burn', burn, '#ff9d6b') +
    '<div class="nx-eq"><div><b>' + (diff >= 0 ? '+' : '\u2212') + fmtK(Math.abs(diff)) + '</b><em>kcal a day</em></div>' + (wt ? TR_I.arrow + '<div><b>' + esc(wt) + ' kg</b><em>a week</em></div>' : '') + '</div>' +
    (a && a.state === 'suggest' ? '<div class="nx-tgt"><span>Target<b>' + fmtK(a.from) + ' \u2192 ' + fmtK(a.to) + '</b></span><button type="button" id="nx-apply">Apply</button></div>' : '') +
    '<button type="button" class="nx-more" id="nx-more" aria-expanded="' + root.classList.contains('nx-bal-open') + '">How it\u2019s worked out, and goal date</button>');
  c.id = 'nx-bal'; ex.parentNode.insertBefore(c, ex);
  const ap = document.getElementById('nx-apply'); if(ap) ap.onclick = () => document.getElementById('apply-adaptive-btn').click();
  document.getElementById('nx-more').onclick = e => { e.currentTarget.setAttribute('aria-expanded', root.classList.toggle('nx-bal-open')); };
}
function nxWeek(){
  const v = document.getElementById('view-week'); if(!v) return;
  ['nx-story', 'nx-bal'].forEach(id => { const x = document.getElementById(id); if(x) x.remove(); });
  try{ weekStory(v); }catch(e){} try{ weekBalance(); }catch(e){}
}

/* ---------- 5: Insights, the answer first ---------- */
const nxHeat = nxMemo(() => {
  const N = 12, start = addDays(new Date(), -N * 7), W = [];
  for(let w = 0; w < N; w++){ const a = []; for(let d = 0; d < 7; d++){ const ds = ymd(addDays(start, w * 7 + d)), x = dayVerdict(ds); if(!x.logged) continue; let hy = null; try{ const h = hydDay(ds); if(h.any) hy = h.pct; }catch(e){} a.push({k: x.kcal, kt: x.targets.kcal, p: x.pro, pt: x.targets.protein, q: x.healthKnown ? x.health : null, qf: x.healthFloor, hy}); } W.push(a); }
  const avg = (a, f) => { const b = a.map(f).filter(x => x != null && isFinite(x)); return b.length ? b.reduce((s, x) => s + x, 0) / b.length : null; }, cap = x => Math.max(0, Math.min(1, x));
  const all = [].concat(...W), R = [
    {n: 'Calories', to: 'Averages', c: '#7fe0b0', ok: .93, f: x => cap(1 - Math.abs(x.k - x.kt) / x.kt), v: fmtK(Math.round(avg(all, x => x.k) || 0)) + ' kcal'},
    {n: 'Protein', to: 'Averages', c: '#c49bff', ok: .95, f: x => cap(x.p / x.pt), v: Math.round(avg(all, x => x.p) || 0) + ' g'},
    {n: 'Food quality', to: 'Food quality', c: '#f3c969', ok: .98, f: x => x.q == null ? null : cap(x.q / x.qf), v: Math.round(avg(all, x => x.q) || 0) + ' of 100'},
    {n: 'Water', to: 'Hydration', c: '#5fb4ea', ok: .95, f: x => x.hy == null ? null : cap(x.hy / 100), v: Math.round(avg(all, x => x.hy) || 0) + '%'}];
  R.forEach(r => { r.s = avg(all, r.f); r.w = W.map(a => avg(a, r.f)); });
  return {n: all.length, R: R.filter(r => r.s != null)};
});
function insightsTop(){
  const v = document.getElementById('view-data'), old = document.getElementById('nx-heat'); if(old) old.remove(); if(!v) return;
  const seg = document.querySelectorAll('#ins-seg .tab'); if(seg[1] && seg[1].classList.contains('active')) return;
  const H = nxHeat(); if(H.n < 7 || H.R.length < 2) return;
  const o = H.R.slice().sort((a, b) => (b.s - b.ok) - (a.s - a.ok)), best = o[0], low = o[o.length - 1];
  const c = nxEl('nx-card nx-heat', '<h2>' + (low.s >= low.ok ? 'All four on track.' : 'Strongest: ' + best.n.toLowerCase() + '. Work on: ' + low.n.toLowerCase() + '.') + '</h2>' +
    H.R.map(r => '<button type="button" data-nxto="' + r.to + '"><span><b>' + r.n + '</b><em>' + r.v + '</em></span><u>' + r.w.map(x => '<i style="' + (x == null ? '' : 'background:' + r.c + ';opacity:' + Math.max(.14, Math.pow(Math.max(0, (x - .5) / .5), 1.5)).toFixed(2)) + '"></i>').join('') + '</u></button>').join('') +
    '<div class="nx-ax"><span>12 weeks ago</span><span>now</span></div><p>Brighter is closer to your target. Tap a row for the detail.</p>');
  c.id = 'nx-heat'; v.insertBefore(c, v.firstChild);
  c.onclick = ev => { const b = ev.target.closest('[data-nxto]'); if(!b) return; const t = Array.from(document.querySelectorAll('#data-body .dt-h .t')).find(x => x.textContent === b.dataset.nxto); if(t) t.closest('.dt-card').scrollIntoView({behavior: 'smooth', block: 'center'}); };
}

/* ---------- 6: the muscles a lift or a session works ---------- */
const MU_MEMO = new Map();
function muMain(r){ return (r.ex || []).filter(e => !e.wu).map(e => e.n); }
function muRegs(names){
  const w = {}; names.forEach(n => { const x = trEx(n); Object.keys(TR_MU_FROM).forEach(r => { const f = TR_MU_FROM[r];
    if(f.indexOf(x.p) >= 0) w[r] = (w[r] || 0) + 1; else if((x.s || []).some(m => f.indexOf(m) >= 0)) w[r] = (w[r] || 0) + .4; }); });
  return w;
}
function muFig(names, box){
  const key = names.join('|') + '#' + (box || ''); let h = MU_MEMO.get(key); if(h) return h;
  const w = muRegs(names), mx = Math.max(1, ...Object.values(w));
  const side = (P, dx) => '<g transform="translate(' + dx + ' 0)"><g class="b">' + bcFigure() + '</g><g class="o">' + bcOutline() + '</g>' + Object.keys(P).filter(r => w[r]).map(r =>
    '<g class="m" fill-opacity="' + (.35 + .65 * w[r] / mx).toFixed(2) + '"><path d="' + P[r] + '"/><path d="' + P[r] + '" transform="matrix(-1 0 0 1 150 0)"/></g>').join('') + '</g>';
  h = '<svg class="mu" viewBox="' + (box || '20 0 270 346') + '" aria-hidden="true">' + (box && +box.split(' ')[0] > 150 ? '' : side(TR_MU_FRONT, 0)) + (box && +box.split(' ')[0] < 150 ? '' : side(TR_MU_BACK, 150)) + '</svg>';
  if(MU_MEMO.size > 300) MU_MEMO.clear(); MU_MEMO.set(key, h); return h;
}
const MU_Y = {Calves: 225, Quads: 165, Adductors: 165, Hamstrings: 165, Glutes: 120, Abs: 85, Obliques: 85, 'Lower Back': 75, Forearms: 85};
function muGlyph(name){      // one exercise: zoomed in on its main muscle, front or back
  const w = muRegs([name]), k = Object.keys(w).sort((a, b) => w[b] - w[a])[0];
  if(!k) return '<svg class="mu-k" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3 9v6M6 7v10M18 7v10M21 9v6M6 12h12"/></svg>';
  return muFig([name], (TR_MU_FRONT[k] ? 20 : 170) + ' ' + (MU_Y[k] == null ? 35 : MU_Y[k]) + ' 110 110');
}

/* ---------- 8: the block map ---------- */
const BLOCK_WEEKS = 6;
function blockStart(rts){
  const p = trPrefs().blockMon; if(p) return p;
  const names = rts.map(r => r.name), at = (trJSON('coachtrain:' + TR_PROGRAM_ID, null) || {}).at, from = at ? planMon(new Date(at)) : '';
  const ds = trIdx().filter(w => names.indexOf(w.n) >= 0 && w.d >= from).map(w => w.d).sort()[0]; return ds ? planMon(asDate(ds)) : null;
}
function blockCard(){
  const rts = trJSON(TR_RT, []).filter(r => r && /^p1-/.test(r.id)); if(rts.length < 2) return null;
  const mon = blockStart(rts); if(!mon) return null;
  const m0 = parseYMD(mon), cur = Math.round((parseYMD(planMon(new Date())) - m0) / 6048e5), end = ymd(addDays(m0, BLOCK_WEEKS * 7 - 1)), idx = trIdx().filter(w => w.d >= mon && w.d <= end && rts.some(r => r.name === w.n));
  let h = '<div class="nx-h"><b>Block 1</b><button type="button" id="nx-blkwk">' + (cur < BLOCK_WEEKS ? 'week ' + (cur + 1) + ' of ' + BLOCK_WEEKS : 'finished') + '</button></div><div class="nx-blk"><span></span>' + Array.from({length: BLOCK_WEEKS}, (_, i) => '<em' + (i === cur ? ' class="on"' : '') + '>' + (i + 1) + '</em>').join('');
  ['p1-upper1', 'p1-lower1', 'p1-upper2', 'p1-lower2'].map(id => rts.find(r => r.id === id)).filter(Boolean).forEach(r => { h += '<span>' + esc(r.name) + '</span>';
    for(let i = 0; i < BLOCK_WEEKS; i++){ const a = ymd(addDays(m0, i * 7)), b = ymd(addDays(m0, i * 7 + 6)), w = idx.find(x => x.n === r.name && x.d >= a && x.d <= b);
      h += w ? '<button type="button" class="done" data-nxw="' + w.id + '" aria-label="' + esc(r.name) + ', week ' + (i + 1) + ', done">' + TR_I.check + '</button>' : '<i class="' + (i < cur ? 'miss' : i === cur ? 'now' : '') + '"></i>'; } });
  h += '</div>';
  const L = {}; idx.slice().sort((a, b) => a.s - b.s).forEach(ix => { const w = trLoadW(ix.id); ((w && w.ex) || []).forEach(e => { if(e.wu || trEx(e.n).t !== 'w') return; const k = Math.max(0, ...e.sets.filter(s => s.done && s.t !== 'w').map(s => Number(s.kg) || 0)); if(k) (L[e.n] = L[e.n] || []).push(k); }); });
  const up = Object.keys(L).map(n => ({n, a: L[n][0], b: L[n][L[n].length - 1]})).filter(x => x.b > x.a).sort((x, y) => y.b / y.a - x.b / x.a).slice(0, 3);
  h += up.map(x => '<button type="button" class="nx-lift" data-nxl="' + esc(x.n) + '"><span class="mu-th s">' + muGlyph(x.n) + '</span><span>' + esc(x.n) + '</span><b>' + fmtKg(x.a) + ' \u2192 ' + fmtKg(x.b) + ' kg</b></button>').join('');
  const c = nxEl('nx-card nx-block', h);
  c.onclick = ev => { const w = ev.target.closest('[data-nxw]'), l = ev.target.closest('[data-nxl]'); if(w) trOpenWorkout(w.dataset.nxw); else if(l) trOpenExercise(l.dataset.nxl);
    else if(ev.target.closest('#nx-blkwk')) trMenu(Array.from({length: BLOCK_WEEKS}, (_, i) => ['This is week ' + (i + 1), () => { const p = trPrefs(); p.blockMon = ymd(addDays(parseYMD(planMon(new Date())), -7 * i)); trSave(TR_PREFS, p); trRefresh(); }])); };
  return c;
}

/* ---------- where they show ---------- */
(function(){
  const rd = renderDay; renderDay = function(){ const r = rd.apply(this, arguments); try{ nxToday(); }catch(e){} return r; };
  const rw = renderWeek; renderWeek = function(){ const r = rw.apply(this, arguments); try{ nxWeek(); }catch(e){} return r; };
  const ra = renderData; renderData = function(){ const r = ra.apply(this, arguments); try{ insightsTop(); }catch(e){} return r; };
  const rt = trRenderWorkout; trRenderWorkout = function(box){ const r = rt.apply(this, arguments); try{ if(!trActive()){ const c = blockCard(), w = box.querySelector('.tx-week'); if(c && w) w.parentNode.insertBefore(c, w.nextSibling); } }catch(e){} return r; };
})();
