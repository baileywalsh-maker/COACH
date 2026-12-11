// v188: Export. Any week, month, the last 90 days or everything, as
//   1. a report (two or three clean pages, saved as a PDF from the print sheet),
//   2. a share card (a 1080 x 1350 image, the same one shown as the preview),
//   3. a spreadsheet (one row a day, CSV), plus every food logged in the period.
// Nothing is saved: it only reads what is already on the phone.

const EX = {kind: 'week', off: 0, model: null};
const EX_I = {
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
  doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
  img: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 21"/></svg>',
  tab: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 10h18M3 15h18M9 4v16"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg>',
  pdf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 10l5 5 5-5"/><path d="M5 20h14"/></svg>',
  out: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M7 9l5-5 5 5"/><path d="M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/></svg>'
};
const EX_MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const EX_MONTH = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const EX_DAY = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

function exEsc(x){ return String(x == null ? '' : x).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function exMonday(d){ const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return x; }
function exAdd(d, n){ const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; }
function exShort(d){ return d.getDate() + ' ' + EX_MON[d.getMonth()]; }
function exRangeLabel(a, b){
  if(a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth())
    return (a.getDate() === b.getDate() ? '' : a.getDate() + '–') + b.getDate() + ' ' + EX_MON[b.getMonth()] + ' ' + b.getFullYear();
  return exShort(a) + (a.getFullYear() !== b.getFullYear() ? ' ' + a.getFullYear() : '') + ' – ' + exShort(b) + ' ' + b.getFullYear();
}
// The first day anything was logged: food, a weigh-in or a workout.
function exFirstDay(){
  let first = null;
  const see = ds => { if(ds && /^\d{4}-\d\d-\d\d$/.test(ds) && (!first || ds < first)) first = ds; };
  try{ CS.keys().forEach(k => { if(k.indexOf(STORE_KEY_PREFIX) === 0){ const v = CS.getItem(k); if(v && v !== '[]') see(k.slice(STORE_KEY_PREFIX.length)); } }); }catch(e){}
  try{ loadWeightLog().forEach(w => see(w.date)); }catch(e){}
  try{ trIdx().forEach(w => see(w.d)); }catch(e){}
  return first ? parseYMD(first) : null;
}
function exRange(kind, off){
  const today = parseYMD(todayYMD()); off = Math.max(0, off || 0);
  let from, to, title, when = '';
  if(kind === 'week'){ from = exAdd(exMonday(today), -7 * off); to = exAdd(from, 6); title = 'Weekly report'; when = off === 0 ? 'This week' : off === 1 ? 'Last week' : off + ' weeks ago'; }
  else if(kind === 'month'){ from = new Date(today.getFullYear(), today.getMonth() - off, 1); to = new Date(from.getFullYear(), from.getMonth() + 1, 0); title = 'Monthly report'; when = off === 0 ? 'This month' : off === 1 ? 'Last month' : off + ' months ago'; }
  else if(kind === '90'){ to = today; from = exAdd(today, -89); title = '90-day report'; when = 'The last 90 days'; }
  else { to = today; from = exFirstDay() || today; if(from > today) from = today; title = 'Full report'; when = 'Everything so far'; }
  const label = kind === 'month' ? EX_MONTH[from.getMonth()] + ' ' + from.getFullYear() : exRangeLabel(from, to);
  return {kind, off, from, to, end: to > today ? today : to, title, when, label};
}

// ---- the numbers ----
function exModel(r){
  const prof = (function(){ try{ return loadProfile(); }catch(e){ return {}; } })();
  const days = [];
  const today = todayYMD();
  for(let d = new Date(r.from); d <= r.to; d = exAdd(d, 1)){
    const ds = ymd(d), future = ds > today;
    const x = {ds, d: new Date(d), future, es: [], n: 0, kcal: 0, p: 0, c: 0, f: 0, tk: 0, tp: 0, tc: 0, tf: 0,
               score: null, tone: 'none', met: 0, cal: false, pro: false, q: false, hyd: 0, hydT: 0, trained: false, wk: [], done: false, logged: false};
    if(!future){
      let es = []; try{ es = loadEntriesRO(d) || []; }catch(e){}
      const food = es.filter(e => !e.supp);
      const sum = k => es.reduce((a, e) => a + (Number(e[k]) || 0), 0);
      x.es = es; x.n = food.length; x.kcal = sum('kcal'); x.p = sum('protein'); x.c = sum('carbs'); x.f = sum('fat');
      x.logged = x.kcal > 0;
      let v = null; try{ v = dayVerdict(ds); }catch(e){}
      let t = null; try{ t = (v && v.targets) || dayTargets(d); }catch(e){ t = null; }
      t = t || {};
      x.tk = Number(t.kcal) || 0; x.tp = Number(t.protein) || 0; x.tc = Number(t.carbs) || 0; x.tf = Number(t.fat) || 0;
      if(v){ x.tone = v.tone; x.met = v.met; x.cal = !!v.cal; x.pro = !!v.protein; x.q = !!v.quality; }
      if(x.logged){ try{ const sp = dayScoreParts(ds); x.score = sp && sp.score !== null && sp.score !== undefined ? sp.score : null; }catch(e){} }
      try{ const h = hydDay(d); x.hyd = h.total || 0; x.hydT = h.target || 0; }catch(e){}
      try{ x.wk = trWorkoutsOn(ds) || []; }catch(e){}
      try{ x.trained = isTrainingDay(d) || x.wk.length > 0; }catch(e){ x.trained = x.wk.length > 0; }
      try{ x.done = isDayComplete(ds); }catch(e){}
    }
    days.push(x);
  }
  const L = days.filter(x => x.logged), nL = L.length;
  const avg = (arr, k) => arr.length ? arr.reduce((a, x) => a + (Number(x[k]) || 0), 0) / arr.length : null;
  const scored = L.filter(x => x.score !== null);
  // Weight inside the period (and the last reading before it, for context).
  let wlog = []; try{ wlog = loadWeightLog().slice().sort((a, b) => a.date < b.date ? -1 : 1); }catch(e){}
  const fromS = ymd(r.from), endS = ymd(r.end);
  const weights = wlog.filter(w => w.date >= fromS && w.date <= endS && Number(w.kg) > 0);
  const before = wlog.filter(w => w.date < fromS).pop() || null;
  // Training.
  let idx = []; try{ idx = trIdx().filter(w => w.d >= fromS && w.d <= endS).sort((a, b) => (a.s || 0) - (b.s || 0)); }catch(e){}
  let pbs = 0; idx.forEach(w => { try{ const full = trLoadW(w.id); (full && full.ex || []).forEach(e => (e.sets || []).forEach(s => { if(s.pr && s.done) pbs++; })); }catch(e){} });
  const en = idx.filter(w => w.en);
  // Foods logged most.
  const foods = {};
  L.forEach(x => x.es.forEach(e => { if(e.supp || !e.name) return; const k = String(e.name).trim().toLowerCase();
    const f = foods[k] || (foods[k] = {name: String(e.name).trim(), n: 0, kcal: 0, p: 0}); f.n++; f.kcal += Number(e.kcal) || 0; f.p += Number(e.protein) || 0; }));
  const topFoods = Object.keys(foods).map(k => foods[k]).sort((a, b) => b.n - a.n || b.kcal - a.kcal).slice(0, 8);
  // Body systems, averaged over the (most recent 60) logged days.
  let systems = [];
  try{
    const sample = L.slice(-60);
    systems = SYSTEMS.map(sy => { let s = 0, n = 0;
      sample.forEach(x => { try{ const st = systemState(sy, x.es); const ok = st && st.pct !== null && st.pct !== undefined && (typeof systemTrusted !== 'function' || systemTrusted(st)); if(ok){ s += Math.min(100, st.pct); n++; } }catch(e){} });
      return {k: sy.k, n: sy.n, pct: n ? Math.round(s / n) : null}; });
  }catch(e){ systems = []; }
  // Runs of days on target.
  let run = 0, bestRun = 0; days.forEach(x => { if(x.future) return; if(x.tone === 'good'){ run++; bestRun = Math.max(bestRun, run); } else run = 0; });
  const best = scored.slice().sort((a, b) => b.score - a.score)[0] || null;
  const worst = scored.length > 1 ? scored.slice().sort((a, b) => a.score - b.score)[0] : null;
  const hydDays = days.filter(x => !x.future && x.hyd > 0);
  const m = {r, prof, days, logged: nL, past: days.filter(x => !x.future).length,
    kcal: avg(L, 'kcal'), tk: avg(L, 'tk'), p: avg(L, 'p'), tp: avg(L, 'tp'), c: avg(L, 'c'), tc: avg(L, 'tc'), f: avg(L, 'f'), tf: avg(L, 'tf'),
    score: scored.length ? Math.round(avg(scored, 'score')) : null,
    onTarget: L.filter(x => x.tone === 'good').length, calHit: L.filter(x => x.cal).length, proHit: L.filter(x => x.pro).length, qHit: L.filter(x => x.q).length,
    hyd: hydDays.length ? avg(hydDays, 'hyd') : null, hydT: hydDays.length ? avg(hydDays, 'hydT') : null, hydHit: hydDays.filter(x => x.hydT && x.hyd >= x.hydT).length, hydDays: hydDays.length,
    weights, before, wFirst: weights[0] || null, wLast: weights[weights.length - 1] || null,
    workouts: idx, wkCount: idx.length, wkMins: idx.reduce((a, w) => a + (Number(w.m) || 0), 0), wkVol: idx.reduce((a, w) => a + (Number(w.v) || 0), 0),
    wkSets: idx.reduce((a, w) => a + (Number(w.k) || 0), 0), wkEnergy: en.length ? en.reduce((a, w) => a + Number(w.en), 0) / en.length : null, pbs,
    trainedDays: days.filter(x => x.trained).length, topFoods, systems, bestRun, best, worst};
  m.buckets = exBuckets(m);
  return m;
}
// A week or month is shown day by day; 90 days by week; longer by month.
function exBuckets(m){
  const days = m.days, span = days.length;
  const unit = span <= 45 ? 'day' : span <= 200 ? 'week' : 'month';
  const groups = [];
  days.forEach(x => {
    const key = unit === 'day' ? x.ds : unit === 'week' ? ymd(exMonday(x.d)) : x.ds.slice(0, 7);
    let g = groups[groups.length - 1];
    if(!g || g.key !== key){ g = {key, unit, days: []}; groups.push(g); }
    g.days.push(x);
  });
  return groups.map(g => {
    const L = g.days.filter(x => x.logged), sc = L.filter(x => x.score !== null);
    const a = (arr, k) => arr.length ? arr.reduce((s, x) => s + (Number(x[k]) || 0), 0) / arr.length : 0;
    const d0 = g.days[0].d, dN = g.days[g.days.length - 1].d;
    const share = L.length ? L.filter(x => x.tone === 'good').length / L.length : 0;
    const tone = unit === 'day' ? g.days[0].tone : !L.length ? 'none' : share >= .6 ? 'good' : share >= .3 ? 'part' : 'bad';
    const hd = g.days.filter(x => x.hyd > 0);
    return {key: g.key, unit, from: d0, to: dN, days: g.days, n: L.length, future: g.days.every(x => x.future),
      kcal: a(L, 'kcal'), tk: L.length ? a(L, 'tk') : a(g.days.filter(x => !x.future), 'tk'), p: a(L, 'p'), c: a(L, 'c'), f: a(L, 'f'),
      hyd: hd.length ? a(hd, 'hyd') : 0, score: sc.length ? Math.round(a(sc, 'score')) : null, tone,
      on: L.filter(x => x.tone === 'good').length, trained: g.days.filter(x => x.trained).length,
      label: unit === 'day' ? (span <= 8 ? EX_DAY[d0.getDay()] : String(d0.getDate())) : unit === 'week' ? exShort(d0) : EX_MON[d0.getMonth()] + (d0.getMonth() === 0 || g === groups[0] ? ' ' + String(d0.getFullYear()).slice(2) : ''),
      long: unit === 'day' ? EX_DAY[d0.getDay()] + ' ' + exShort(d0) : unit === 'week' ? 'Week of ' + exShort(d0) : EX_MONTH[d0.getMonth()] + ' ' + d0.getFullYear()};
  });
}
function exK(n){ return n === null || n === undefined || isNaN(n) ? '–' : Math.round(n).toLocaleString('en-GB'); }
function exL(ml){ return ml ? (ml / 1000).toFixed(1) : '–'; }
function exTonne(kg){ return kg >= 1000 ? (kg / 1000).toFixed(kg >= 10000 ? 0 : 1) + ' t' : Math.round(kg) + ' kg'; }
function exMins(m){ m = Math.round(m || 0); return m >= 60 ? Math.floor(m / 60) + 'h ' + (m % 60 ? m % 60 + 'm' : '') : m + ' min'; }
function exUnitWord(m){ return m.buckets.length && m.buckets[0].unit === 'week' ? 'a week' : m.buckets.length && m.buckets[0].unit === 'month' ? 'a month' : 'a day'; }

// Three plain sentences: the period in short.
function exShortLines(m){
  const out = [];
  if(!m.logged) return ['Nothing logged in this period.'];
  out.push('On target ' + m.onTarget + ' of ' + m.logged + ' logged day' + (m.logged === 1 ? '' : 's') + (m.bestRun > 1 ? ', best run ' + m.bestRun + ' in a row' : '') + '.');
  out.push('Protein hit on ' + m.proHit + ' of ' + m.logged + ' days, ' + exK(m.p) + ' g a day on average' + (m.tp ? ' (aim ' + exK(m.tp) + ' g)' : '') + '.');
  const a = m.wFirst, b = m.wLast;
  if(a && b && a !== b){ const ch = Math.round((b.kg - a.kg) * 10) / 10; out.push('Weight ' + (ch > 0 ? '+' : ch < 0 ? '−' : '') + Math.abs(ch).toFixed(1) + ' kg, ' + a.kg + ' → ' + b.kg + ' kg.'); }
  if(m.wkCount) out.push(m.wkCount + ' workout' + (m.wkCount === 1 ? '' : 's') + ', ' + exMins(m.wkMins) + ' in the gym' + (m.wkVol ? ', ' + exTonne(m.wkVol) + ' lifted' : '') + (m.pbs ? ', ' + m.pbs + ' new best' + (m.pbs === 1 ? '' : 's') : '') + '.');
  return out.slice(0, 4);
}

// ---- charts (SVG) ----
let EX_UID = 0;
const EX_TONE = {good: '#22b07d', part: '#e3a92b', bad: '#e2604f', none: '#dfe2e8'};
function exNice(v){ const s = v > 4000 ? 1000 : v > 1500 ? 500 : v > 400 ? 100 : v > 100 ? 50 : 10; return Math.ceil(v / s) * s; }
function exBarSVG(m){
  const B = m.buckets, W = 734, H = 190, pl = 40, pr = 8, pt = 20, pb = 26, u = 'x' + (++EX_UID);
  const top = exNice(Math.max(1, ...B.map(b => Math.max(b.kcal, b.tk))) * 1.1);
  const y = v => pt + (H - pt - pb) * (1 - v / top);
  const slot = (W - pl - pr) / B.length, bw = Math.min(46, Math.max(3, slot * .62));
  let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" class="xr-svg" role="img" aria-label="Calories">' +
    '<defs><linearGradient id="xrg' + u + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4fd19a"/><stop offset="1" stop-color="#1d9e6b"/></linearGradient>' +
    '<linearGradient id="xra' + u + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2c057"/><stop offset="1" stop-color="#d9962a"/></linearGradient>' +
    '<linearGradient id="xrb' + u + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f07b6a"/><stop offset="1" stop-color="#d3503f"/></linearGradient></defs>';
  [0, .5, 1].forEach(k => { const v = top * k, yy = y(v);
    s += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + yy + '" y2="' + yy + '" stroke="#eceef2" stroke-width="1"/>' +
      '<text x="' + (pl - 8) + '" y="' + (yy + 4) + '" text-anchor="end" class="xr-ax">' + (v >= 1000 ? (v / 1000).toFixed(v % 1000 ? 1 : 0) + 'k' : Math.round(v)) + '</text>'; });
  const fill = {good: 'url(#xrg' + u + ')', part: 'url(#xra' + u + ')', bad: 'url(#xrb' + u + ')'};
  const labelEvery = B.length > 16 ? Math.ceil(B.length / 12) : 1;
  B.forEach((b, i) => {
    const cx = pl + slot * i + slot / 2, x = cx - bw / 2;
    if(b.future || !b.n){
      s += '<rect x="' + x + '" y="' + (y(0) - 4) + '" width="' + bw + '" height="4" rx="2" fill="#eceef2"/>';
    } else {
      const yy = y(b.kcal), h = Math.max(4, y(0) - yy);
      s += '<rect x="' + x + '" y="' + (y(0) - h) + '" width="' + bw + '" height="' + h + '" rx="' + Math.min(6, bw / 2) + '" fill="' + (fill[b.tone] || '#c9ced6') + '"/>';
      if(B.length <= 14) s += '<text x="' + cx + '" y="' + (y(0) - h - 6) + '" text-anchor="middle" class="xr-val">' + exK(b.kcal) + '</text>';
    }
    if(b.tk) s += '<line x1="' + (cx - slot / 2 + 1) + '" x2="' + (cx + slot / 2 - 1) + '" y1="' + y(b.tk) + '" y2="' + y(b.tk) + '" stroke="#12151b" stroke-opacity=".55" stroke-width="1.6" stroke-dasharray="4 3"/>';
    if(i % labelEvery === 0) s += '<text x="' + cx + '" y="' + (H - 9) + '" text-anchor="middle" class="xr-ax">' + exEsc(b.label) + '</text>';
  });
  return s + '</svg>';
}
function exWeightSVG(m){
  const pts = m.weights.map(w => ({t: parseYMD(w.date).getTime(), kg: Number(w.kg)}));
  const W = 734, H = 150, pl = 40, pr = 60, pt = 16, pb = 26, u = 'w' + (++EX_UID);
  const t0 = m.r.from.getTime(), t1 = Math.max(m.r.end.getTime(), t0 + 864e5);
  let goal = null; try{ goal = goalWeight(); }catch(e){}
  const ks = pts.map(p => p.kg); if(goal && Math.abs(goal - ks[0]) < 6) ks.push(goal);
  let lo = Math.min(...ks), hi = Math.max(...ks); if(hi - lo < 1){ lo -= .5; hi += .5; } const pad = (hi - lo) * .15; lo -= pad; hi += pad;
  const X = t => pl + (W - pl - pr) * (t - t0) / (t1 - t0), Y = k => pt + (H - pt - pb) * (1 - (k - lo) / (hi - lo));
  const line = pts.map((p, i) => (i ? 'L' : 'M') + X(p.t).toFixed(1) + ' ' + Y(p.kg).toFixed(1)).join(' ');
  const area = line + ' L' + X(pts[pts.length - 1].t).toFixed(1) + ' ' + (H - pb) + ' L' + X(pts[0].t).toFixed(1) + ' ' + (H - pb) + ' Z';
  let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" class="xr-svg" role="img" aria-label="Weight"><defs><linearGradient id="xrw' + u + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b8def" stop-opacity=".22"/><stop offset="1" stop-color="#5b8def" stop-opacity="0"/></linearGradient></defs>';
  [lo + pad, (lo + hi) / 2, hi - pad].forEach(v => { s += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="#eceef2"/><text x="' + (pl - 8) + '" y="' + (Y(v) + 4) + '" text-anchor="end" class="xr-ax">' + v.toFixed(1) + '</text>'; });
  if(goal && goal >= lo && goal <= hi) s += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + Y(goal) + '" y2="' + Y(goal) + '" stroke="#22b07d" stroke-dasharray="5 4" stroke-width="1.5"/><text x="' + (W - pr + 6) + '" y="' + (Y(goal) + 4) + '" class="xr-ax" fill="#22b07d">goal ' + goal + '</text>';
  s += '<path d="' + area + '" fill="url(#xrw' + u + ')"/><path d="' + line + '" fill="none" stroke="#5b8def" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>';
  if(pts.length <= 40) pts.forEach(p => { s += '<circle cx="' + X(p.t) + '" cy="' + Y(p.kg) + '" r="2.6" fill="#fff" stroke="#5b8def" stroke-width="1.6"/>'; });
  const e = pts[pts.length - 1]; s += '<circle cx="' + X(e.t) + '" cy="' + Y(e.kg) + '" r="5" fill="#5b8def" stroke="#fff" stroke-width="2"/><text x="' + (X(e.t) + 9) + '" y="' + (Y(e.kg) - 8) + '" class="xr-val">' + e.kg + ' kg</text>';
  const xl = [m.r.from, m.r.end]; s += '<text x="' + pl + '" y="' + (H - 8) + '" class="xr-ax">' + exShort(xl[0]) + '</text><text x="' + (W - pr) + '" y="' + (H - 8) + '" text-anchor="end" class="xr-ax">' + exShort(xl[1]) + '</text>';
  return s + '</svg>';
}
function exRing(v, size, col){
  const r = size / 2 - 5, c = 2 * Math.PI * r, k = v === null ? 0 : Math.max(0, Math.min(100, v)) / 100;
  return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '"><circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="#eceef2" stroke-width="6"/>' +
    '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="' + (col || '#22b07d') + '" stroke-width="6" stroke-linecap="round" stroke-dasharray="' + (c * k).toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 ' + size / 2 + ' ' + size / 2 + ')"/>' +
    '<text x="50%" y="54%" text-anchor="middle" dominant-baseline="middle" class="xr-ringt">' + (v === null ? '–' : v) + '</text></svg>';
}
function exScoreCol(v){ return v === null ? '#c9ced6' : v >= 80 ? '#22b07d' : v >= 60 ? '#e3a92b' : '#e2604f'; }
// Your days: a calendar for a week or month, a compact grid for longer.
function exDaysHTML(m){
  const D = m.days;
  if(D.length <= 42){
    const lead = (D[0].d.getDay() + 6) % 7;
    let h = '<div class="xr-cal">' + ['M','T','W','T','F','S','S'].map(x => '<div class="xr-cal-h">' + x + '</div>').join('');
    for(let i = 0; i < lead; i++) h += '<div></div>';
    D.forEach(x => { h += '<div class="xr-cell t-' + (x.future ? 'f' : x.tone) + '"><b>' + x.d.getDate() + '</b><span>' + (x.score !== null ? x.score : x.future ? '' : x.logged ? '–' : '') + '</span>' + (x.trained ? '<i></i>' : '') + '</div>'; });
    return h + '</div>';
  }
  const start = exMonday(D[0].d), weeks = []; let col = null;
  for(let d = new Date(start); d <= D[D.length - 1].d; d = exAdd(d, 1)){ if((d.getDay() + 6) % 7 === 0){ col = []; weeks.push(col); } col.push(d); }
  const byDs = {}; D.forEach(x => byDs[x.ds] = x);
  const shown = weeks.slice(-53);
  let h = '<div class="xr-grid" style="grid-template-columns:repeat(' + shown.length + ',1fr);max-width:' + (shown.length * 17) + 'px">';
  shown.forEach(w => { h += '<div class="xr-gc">' + w.map(d => { const x = byDs[ymd(d)]; return '<i class="t-' + (x ? (x.future ? 'f' : x.tone) : 'x') + '"></i>'; }).join('') + '</div>'; });
  return h + '</div>';
}
function exLegend(){ return '<div class="xr-leg"><span><i style="background:#22b07d"></i>All three goals</span><span><i style="background:#e3a92b"></i>Two</span><span><i style="background:#e2604f"></i>One or none</span><span><i style="background:#dfe2e8"></i>Nothing logged</span></div>'; }

// ---- the report ----
function exReportHTML(m){
  const r = m.r, name = (m.prof && m.prof.name) ? String(m.prof.name).trim() : '';
  const made = new Date(), madeS = made.getDate() + ' ' + EX_MON[made.getMonth()] + ' ' + made.getFullYear();
  const pages = [];
  const head = (sub) => '<div class="xr-hd"><div class="xr-hd-glow"></div><div class="xr-brand">COACH</div>' +
    '<div class="xr-h1">' + exEsc(r.title) + '</div><div class="xr-hsub">' + exEsc(r.label) + (sub ? ' · ' + sub : '') + '</div>' +
    '<div class="xr-meta">' + (name ? exEsc(name) + '<br>' : '') + 'Made ' + madeS + '</div></div>';
  const mini = (t) => '<div class="xr-mini"><span class="xr-brand sm">COACH</span><span>' + exEsc(r.title) + ' · ' + exEsc(r.label) + '</span><b>' + t + '</b></div>';
  const kp = (l, v, s, extra) => '<div class="xr-kpi"><div class="xr-kl">' + l + '</div>' + (extra || '') + '<div class="xr-kv">' + v + '</div><div class="xr-ks">' + s + '</div></div>';
  const bar = (v, t, col) => '<div class="xr-tb"><i style="width:' + (t ? Math.min(100, v / t * 100) : 0).toFixed(0) + '%;background:' + col + '"></i></div>';

  // Page 1: the overview.
  let p1 = head(m.logged + ' of ' + m.past + ' day' + (m.past === 1 ? '' : 's') + ' logged') + '<div class="xr-in">';
  p1 += '<div class="xr-kpis">' +
    '<div class="xr-kpi xr-kpi-ring">' + exRing(m.score, 72, exScoreCol(m.score)) + '<div><div class="xr-kl">Day score</div><div class="xr-ks">average of ' + m.logged + ' day' + (m.logged === 1 ? '' : 's') + '</div></div></div>' +
    kp('On target', m.onTarget + '<small> / ' + m.logged + '</small>', 'days with all three goals',
      '') +
    kp('Calories', exK(m.kcal), m.tk ? 'of ' + exK(m.tk) + ' a day' : 'a day', '') +
    kp('Protein', exK(m.p) + '<small> g</small>', m.tp ? 'of ' + exK(m.tp) + ' g a day' : 'a day', '') + '</div>';
  p1 += '<div class="xr-goals">' + [['Calories', m.calHit, '#22b07d'], ['Protein', m.proHit, '#9b6fd6'], ['Health', m.qHit, '#e3a92b']].map(g =>
    '<div><span>' + g[0] + '</span>' + bar(g[1], m.logged, g[2]) + '<b>' + g[1] + '/' + m.logged + '</b></div>').join('') + '</div>';
  p1 += '<div class="xr-sec xr-short"><div class="xr-st">In short</div><ol>' + exShortLines(m).map(x => '<li>' + exEsc(x) + '</li>').join('') + '</ol></div>';
  p1 += '<div class="xr-sec"><div class="xr-st">Calories<small>' + (m.buckets[0] && m.buckets[0].unit !== 'day' ? 'daily average, ' + exUnitWord(m).replace('a ', 'by ') : 'by day') + ' · dashed line = target</small></div>' + exBarSVG(m) + exLegend() + '</div>';
  // Macros + hydration.
  const pk = (m.p || 0) * 4, ck = (m.c || 0) * 4, fk = (m.f || 0) * 9, tot = pk + ck + fk || 1;
  p1 += '<div class="xr-two"><div class="xr-sec"><div class="xr-st">Protein, carbs, fat<small>a day</small></div>' +
    '<div class="xr-stack"><i style="flex:' + pk + ';background:#9b6fd6"></i><i style="flex:' + ck + ';background:#e3a92b"></i><i style="flex:' + fk + ';background:#5f93d9"></i></div>' +
    '<div class="xr-macs">' + [['Protein', m.p, m.tp, pk, '#9b6fd6'], ['Carbs', m.c, m.tc, ck, '#e3a92b'], ['Fat', m.f, m.tf, fk, '#5f93d9']].map(x =>
      '<div><i style="background:' + x[4] + '"></i><span>' + x[0] + '</span><b>' + exK(x[1]) + ' g</b><em>' + (x[2] ? 'of ' + exK(x[2]) : '') + ' · ' + Math.round(x[3] / tot * 100) + '%</em></div>').join('') + '</div></div>' +
    '<div class="xr-sec"><div class="xr-st">Hydration<small>' + (m.hydDays ? m.hydDays + ' day' + (m.hydDays === 1 ? '' : 's') + ' with drinks' : 'nothing logged') + '</small></div>' +
    '<div class="xr-hyd"><div class="xr-big">' + exL(m.hyd) + '<small> L</small></div><div class="xr-ks">a day' + (m.hydT ? ', aim ' + exL(m.hydT) + ' L' : '') + '</div>' +
    bar(m.hyd || 0, m.hydT || 1, 'linear-gradient(90deg,#7cc4f0,#5b8def)') + '<div class="xr-ks">Target reached on ' + m.hydHit + ' of ' + m.hydDays + ' days</div></div></div></div>';
  // Weight.
  p1 += '<div class="xr-sec"><div class="xr-st">Weight<small>' + (m.weights.length ? m.weights.length + ' weigh-in' + (m.weights.length === 1 ? '' : 's') : 'no weigh-ins') + '</small></div>';
  if(m.weights.length >= 2){
    const ch = Math.round((m.wLast.kg - m.wFirst.kg) * 10) / 10;
    p1 += '<div class="xr-wstats"><div><b>' + m.wFirst.kg + '</b><span>start</span></div><div><b>' + m.wLast.kg + '</b><span>latest</span></div><div><b class="' + (ch > 0 ? 'up' : ch < 0 ? 'dn' : '') + '">' + (ch > 0 ? '+' : ch < 0 ? '−' : '') + Math.abs(ch).toFixed(1) + '</b><span>change, kg</span></div>' +
      (function(){ try{ const g = goalWeight(); return g ? '<div><b>' + g + '</b><span>goal</span></div>' : ''; }catch(e){ return ''; } })() + '</div>' + exWeightSVG(m);
  } else if(m.weights.length === 1){
    p1 += '<p class="xr-p">One weigh-in: <b>' + m.wLast.kg + ' kg</b> on ' + exShort(parseYMD(m.wLast.date)) + (m.before ? ' (before this: ' + m.before.kg + ' kg on ' + exShort(parseYMD(m.before.date)) + ')' : '') + '.</p>';
  } else p1 += '<p class="xr-p">No weigh-ins in this period' + (m.before ? '. Last one: ' + m.before.kg + ' kg on ' + exShort(parseYMD(m.before.date)) : '') + '.</p>';
  p1 += '</div></div>';
  pages.push(p1);

  // Page 2: days, training, foods, body systems.
  let p2 = '<div class="xr-in">';
  p2 += '<div class="xr-sec" style="margin-top:0"><div class="xr-st">Your days<small>' + (m.days.length <= 42 ? 'score in each day · dot = trained' : 'each square is a day') + '</small></div>' + exDaysHTML(m) + exLegend() + '</div>';
  p2 += '<div class="xr-sec"><div class="xr-st">Training<small>' + m.trainedDays + ' training day' + (m.trainedDays === 1 ? '' : 's') + '</small></div>';
  if(m.wkCount){
    p2 += '<div class="xr-tstats">' + [[m.wkCount, 'sessions'], [exMins(m.wkMins), 'in the gym'], [exTonne(m.wkVol), 'lifted'], [exK(m.wkSets), 'sets'],
      [m.wkEnergy ? m.wkEnergy.toFixed(1) + '<small>/5</small>' : '–', 'energy'], [m.pbs, 'new bests']].map(x => '<div><b>' + x[0] + '</b><span>' + x[1] + '</span></div>').join('') + '</div>';
    const list = m.workouts.slice(-8).reverse();
    p2 += '<table class="xr-t"><thead><tr><th>Day</th><th>Session</th><th>Time</th><th>Sets</th><th>Volume</th><th>Energy</th></tr></thead><tbody>' +
      list.map(w => '<tr><td>' + exEsc(EX_DAY[parseYMD(w.d).getDay()] + ' ' + exShort(parseYMD(w.d))) + '</td><td class="l">' + exEsc(w.n || 'Workout') + '</td><td>' + exMins(w.m) + '</td><td>' + (w.k || 0) + '</td><td>' + exTonne(w.v || 0) + '</td><td>' + (w.en ? w.en + '/5' : '–') + '</td></tr>').join('') +
      '</tbody></table>' + (m.workouts.length > 8 ? '<p class="xr-note">The last 8 of ' + m.workouts.length + ' sessions.</p>' : '');
  } else p2 += '<p class="xr-p">No workouts logged in this period.</p>';
  p2 += '</div>';
  const fmax = Math.max(1, ...m.topFoods.map(f => f.n));
  p2 += '<div class="xr-two"><div class="xr-sec"><div class="xr-st">Logged most<small>times · kcal</small></div>' + (m.topFoods.length ? '<div class="xr-foods">' +
      m.topFoods.map((f, i) => '<div><em>' + (i + 1) + '</em><span>' + exEsc(f.name) + '</span><div class="xr-tb"><i style="width:' + (f.n / fmax * 100).toFixed(0) + '%;background:#7fe0b0"></i></div><b>×' + f.n + '</b><small>' + exK(f.kcal) + '</small></div>').join('') + '</div>'
      : '<p class="xr-p">No food logged.</p>') + '</div>' +
    '<div class="xr-sec"><div class="xr-st">Body systems<small>average cover</small></div>' + (m.systems.some(s => s.pct !== null) ? '<div class="xr-sys">' +
      m.systems.map(s => '<div><span>' + exEsc(s.n) + '</span><div class="xr-tb"><i style="width:' + (s.pct || 0) + '%;background:' + (s.pct === null ? '#dfe2e8' : s.pct >= 80 ? '#22b07d' : s.pct >= 55 ? '#e3a92b' : '#e2604f') + '"></i></div><b>' + (s.pct === null ? '–' : s.pct + '%') + '</b></div>').join('') + '</div>'
      : '<p class="xr-p">Not enough data yet.</p>') + '</div></div>';
  if(m.best){
    p2 += '<div class="xr-two xr-bw"><div class="xr-pill good"><span>Best day</span><b>' + exEsc(EX_DAY[m.best.d.getDay()] + ' ' + exShort(m.best.d)) + '</b><em>score ' + m.best.score + ' · ' + exK(m.best.kcal) + ' kcal · ' + exK(m.best.p) + ' g protein</em></div>' +
      (m.worst ? '<div class="xr-pill"><span>Toughest day</span><b>' + exEsc(EX_DAY[m.worst.d.getDay()] + ' ' + exShort(m.worst.d)) + '</b><em>score ' + m.worst.score + ' · ' + exK(m.worst.kcal) + ' kcal · ' + exK(m.worst.p) + ' g protein</em></div>' : '<div></div>') + '</div>';
  }
  p2 += '</div>';
  pages.push(p2);

  // Page 3: the table, day by day (or week by week, month by month).
  const unit = m.buckets[0] ? m.buckets[0].unit : 'day';
  let p3 = '<div class="xr-in"><div class="xr-sec xr-flow" style="margin-top:0"><div class="xr-st">' + (unit === 'day' ? 'Day by day' : unit === 'week' ? 'Week by week' : 'Month by month') + '<small>' + (unit === 'day' ? '' : 'daily averages of logged days') + '</small></div>' +
    '<table class="xr-t xr-big-t"><thead><tr><th class="l">' + (unit === 'day' ? 'Day' : unit === 'week' ? 'Week' : 'Month') + '</th><th>kcal</th><th>Target</th><th>Protein</th><th>Carbs</th><th>Fat</th><th>Water</th><th>Score</th>' +
    (unit === 'day' ? '<th>Trained</th>' : '<th>On target</th><th>Trained</th>') + '</tr></thead><tbody>' +
    m.buckets.filter(b => !b.future).map(b => '<tr class="' + (b.future ? 'fut' : '') + '"><td class="l"><i class="xr-dot" style="background:' + (b.future ? '#eceef2' : EX_TONE[b.tone]) + '"></i>' + exEsc(b.long) + '</td>' +
      (b.n ? '<td><b>' + exK(b.kcal) + '</b></td><td>' + exK(b.tk) + '</td><td>' + exK(b.p) + '</td><td>' + exK(b.c) + '</td><td>' + exK(b.f) + '</td>'
        : '<td>–</td><td>' + (b.tk ? exK(b.tk) : '–') + '</td><td>–</td><td>–</td><td>–</td>') +
      '<td>' + (b.hyd ? exL(b.hyd) : '–') + '</td><td>' + (b.score !== null ? '<span class="xr-sc" style="color:' + exScoreCol(b.score) + '">' + b.score + '</span>' : '–') + '</td>' +
      (unit === 'day' ? '<td>' + (b.trained ? '✓' : '') + '</td>' : '<td>' + b.on + '/' + b.n + '</td><td>' + b.trained + '</td>') + '</tr>').join('') +
    '</tbody>' + (m.logged ? '<tfoot><tr><td class="l">Average</td><td><b>' + exK(m.kcal) + '</b></td><td>' + exK(m.tk) + '</td><td>' + exK(m.p) + '</td><td>' + exK(m.c) + '</td><td>' + exK(m.f) + '</td><td>' + exL(m.hyd) + '</td><td>' + (m.score === null ? '–' : m.score) + '</td>' +
      (unit === 'day' ? '<td>' + m.trainedDays + '</td>' : '<td>' + m.onTarget + '/' + m.logged + '</td><td>' + m.trainedDays + '</td>') + '</tr></tfoot>' : '') + '</table>' +
    '<p class="xr-note">Calories and protein judged against the target each day was set to. Score out of 100: calories, protein, food quality, body systems and hydration. Water in litres from every drink.</p></div></div>';
  pages.push(p3);

  const N = pages.length;
  return '<div class="xr">' + pages.map((p, i) => '<section class="xr-pg' + (i === N - 1 ? ' flow' : '') + '">' + (i ? mini('Page ' + (i + 1) + ' of ' + N) : '') + p +
    '<div class="xr-ft"><span>COACH · ' + exEsc(r.title) + ' · ' + exEsc(r.label) + '</span><span>' + (i + 1) + ' / ' + N + '</span></div></section>').join('') + '</div>';
}
function exReportCSS(){
  return '.xr{--ink:#12151b;--mut:#6b7280;--hair:#e8eaef;font-family:"Manrope",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:var(--ink);-webkit-print-color-adjust:exact;print-color-adjust:exact;font-variant-numeric:tabular-nums;text-align:left;line-height:1.4;}' +
  '.xr *{box-sizing:border-box;margin:0;padding:0;min-width:0;letter-spacing:normal;text-transform:none;}' +
  '.xr-pg{position:relative;background:#fff;width:100%;max-width:794px;margin:0 auto 18px;border-radius:16px;overflow:hidden;box-shadow:0 30px 70px -30px rgba(0,0,0,.75);display:flex;flex-direction:column;}' +
  '.xr-in{padding:22px 30px 16px;flex:1;}' +
  '.xr-hd{position:relative;overflow:hidden;background:#0a0c11;color:#fff;padding:26px 30px 24px;}' +
  '.xr-hd-glow{position:absolute;inset:0;background:radial-gradient(60% 140% at 0% 0%,rgba(127,224,176,.28),transparent 60%),radial-gradient(50% 120% at 100% 100%,rgba(143,180,255,.25),transparent 60%);}' +
  '.xr-hd>*{position:relative;}' +
  '.xr-brand{font-weight:800;font-size:12px;letter-spacing:.28em;background:linear-gradient(90deg,#bff3d9,#7fe0b0 45%,#8fb4ff);-webkit-background-clip:text;background-clip:text;color:transparent;display:inline-block;}' +
  '.xr-brand.sm{font-size:9.5px;letter-spacing:.24em;background:linear-gradient(90deg,#1d9e6b,#5b8def);-webkit-background-clip:text;background-clip:text;}' +
  '.xr-h1{font-size:31px;font-weight:800;letter-spacing:-.025em;margin-top:12px;line-height:1.1;}' +
  '.xr-hsub{color:#a6aebb;font-size:13.5px;font-weight:600;margin-top:5px;}' +
  '.xr-meta{position:absolute;right:30px;top:26px;text-align:right;font-size:11px;font-weight:600;color:#a6aebb;line-height:1.6;}' +
  '.xr-mini{display:flex;align-items:center;gap:10px;padding:16px 30px 0;font-size:10.5px;font-weight:600;color:var(--mut);}.xr-mini b{margin-left:auto;font-weight:700;}' +
  '.xr-kpis{display:grid;grid-template-columns:1.25fr 1fr 1fr 1fr;border:1px solid var(--hair);border-radius:14px;}' +
  '.xr-kpi{padding:14px 15px;border-left:1px solid var(--hair);}.xr-kpi:first-child{border-left:0;}' +
  '.xr-kpi-ring{display:flex;align-items:center;gap:12px;}' +
  '.xr-ringt{font-size:22px;font-weight:800;fill:#12151b;font-family:inherit;}' +
  '.xr-kl{font-size:10px;font-weight:800;color:var(--mut);text-transform:uppercase;letter-spacing:.09em;}' +
  '.xr-kv{font-size:25px;font-weight:800;letter-spacing:-.02em;margin-top:6px;line-height:1.1;}.xr-kv small,.xr-big small{font-size:13px;font-weight:700;color:var(--mut);}' +
  '.xr-ks{font-size:11.5px;color:var(--mut);font-weight:600;margin-top:2px;}' +
  '.xr-goals{display:grid;grid-template-columns:repeat(3,1fr);gap:18px;margin-top:14px;}.xr-goals>div{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:8px;font-size:11.5px;font-weight:700;}.xr-goals span{color:var(--mut);}' +
  '.xr-tb{height:6px;border-radius:3px;background:#eef0f3;overflow:hidden;}.xr-tb i{display:block;height:100%;border-radius:3px;}' +
  '.xr-sec{margin-top:18px;break-inside:avoid;}.xr-sec.xr-flow{break-inside:auto;}' +
  '.xr-st{font-size:15px;font-weight:800;display:flex;align-items:baseline;gap:10px;margin-bottom:10px;letter-spacing:-.01em;}.xr-st small{font-size:11px;color:var(--mut);font-weight:600;margin-left:auto;text-align:right;}' +
  '.xr-short ol{list-style:none;counter-reset:x;display:grid;gap:6px;}.xr-short li{counter-increment:x;display:flex;gap:10px;font-size:13px;font-weight:600;line-height:1.45;}' +
  '.xr-short li::before{content:counter(x);flex:0 0 20px;height:20px;border-radius:50%;background:#eafaf2;color:#1d9e6b;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;}' +
  '.xr-svg{display:block;overflow:visible;}.xr-ax{font-size:10.5px;fill:#8a919c;font-weight:600;font-family:inherit;}.xr-val{font-size:10.5px;fill:#12151b;font-weight:800;font-family:inherit;}' +
  '.xr-leg{display:flex;flex-wrap:wrap;gap:14px;margin-top:8px;font-size:10.5px;font-weight:600;color:var(--mut);}.xr-leg i{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:6px;vertical-align:0;}' +
  '.xr-two{display:grid;grid-template-columns:1fr 1fr;gap:26px;}' +
  '.xr-stack{display:flex;height:12px;border-radius:6px;overflow:hidden;gap:2px;}.xr-stack i{display:block;}' +
  '.xr-macs{margin-top:12px;display:grid;gap:8px;}.xr-macs>div{display:grid;grid-template-columns:10px 1fr auto auto;align-items:center;gap:8px;font-size:12px;font-weight:700;}.xr-macs i{width:8px;height:8px;border-radius:50%;}.xr-macs em{font-style:normal;color:var(--mut);font-weight:600;font-size:11px;min-width:84px;text-align:right;}' +
  '.xr-hyd{display:grid;gap:6px;}.xr-big{font-size:30px;font-weight:800;letter-spacing:-.02em;line-height:1;}' +
  '.xr-wstats,.xr-tstats{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;border:1px solid var(--hair);border-radius:12px;margin-bottom:10px;}' +
  '.xr-wstats>div,.xr-tstats>div{padding:10px 12px;border-left:1px solid var(--hair);}.xr-wstats>div:first-child,.xr-tstats>div:first-child{border-left:0;}' +
  '.xr-wstats b,.xr-tstats b{display:block;font-size:18px;font-weight:800;letter-spacing:-.01em;}.xr-wstats b small,.xr-tstats b small{font-size:11px;color:var(--mut);}.xr-wstats span,.xr-tstats span{font-size:10.5px;font-weight:600;color:var(--mut);}' +
  '.xr-wstats b.up{color:#5b8def;}.xr-wstats b.dn{color:#1d9e6b;}' +
  '.xr-p{font-size:12.5px;color:#3b414b;font-weight:600;line-height:1.5;}.xr-note{font-size:10.5px;color:var(--mut);font-weight:600;margin-top:8px;line-height:1.5;}' +
  '.xr-cal{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;}.xr-cal-h{font-size:10px;font-weight:800;color:var(--mut);text-align:center;}' +
  '.xr-cell{position:relative;border-radius:10px;padding:7px 8px;min-height:46px;display:flex;flex-direction:column;justify-content:space-between;background:#f4f5f7;}' +
  '.xr-cell b{font-size:11px;font-weight:700;color:#5d6470;}.xr-cell span{font-size:16px;font-weight:800;align-self:flex-end;}.xr-cell i{position:absolute;top:8px;right:8px;width:6px;height:6px;border-radius:50%;background:#5b8def;}' +
  '.xr-cell.t-good{background:#e3f7ee;}.xr-cell.t-good span{color:#178a5c;}.xr-cell.t-part{background:#fdf2dc;}.xr-cell.t-part span{color:#b37b14;}.xr-cell.t-bad{background:#fde6e2;}.xr-cell.t-bad span{color:#c2483a;}.xr-cell.t-f{background:#fff;border:1px dashed #e3e6eb;}' +
  '.xr-grid{display:grid;gap:3px;}.xr-gc{display:grid;grid-template-rows:repeat(7,1fr);gap:3px;}.xr-gc i{display:block;aspect-ratio:1;border-radius:2px;background:#eef0f3;}' +
  '.xr-gc i.t-good{background:#22b07d;}.xr-gc i.t-part{background:#e3a92b;}.xr-gc i.t-bad{background:#e2604f;}.xr-gc i.t-x,.xr-gc i.t-f{background:transparent;}' +
  '.xr-t{width:100%;border-collapse:collapse;font-size:11.5px;}.xr-t th{text-align:right;font-size:9.5px;color:var(--mut);font-weight:800;text-transform:uppercase;letter-spacing:.07em;padding:7px 6px;border-bottom:1px solid #d9dce2;}' +
  '.xr-t td{text-align:right;padding:7px 6px;border-bottom:1px solid var(--hair);font-weight:600;white-space:nowrap;}.xr-t .l{text-align:left;white-space:normal;}.xr-t tr{break-inside:avoid;}' +
  '.xr-t tfoot td{border-bottom:0;border-top:1.5px solid #12151b;font-weight:800;}.xr-t tr.fut td{color:#b5bac3;}.xr-t b{font-weight:800;}' +
  '.xr-big-t tbody tr:nth-child(even) td{background:#fafbfc;}' +
  '.xr-dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:8px;vertical-align:0;}.xr-sc{font-weight:800;}' +
  '.xr-foods,.xr-sys{display:grid;gap:8px;}.xr-foods>div{display:grid;grid-template-columns:16px minmax(0,1.6fr) 1fr 30px 42px;align-items:center;gap:8px;font-size:11.5px;font-weight:700;}' +
  '.xr-foods em{font-style:normal;color:var(--mut);font-size:10.5px;}.xr-foods span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}.xr-foods b{text-align:right;}.xr-foods small{text-align:right;color:var(--mut);font-size:10.5px;}' +
  '.xr-sys>div{display:grid;grid-template-columns:minmax(0,1fr) 1fr 36px;align-items:center;gap:8px;font-size:11.5px;font-weight:700;}.xr-sys b{text-align:right;}' +
  '.xr-bw{margin-top:22px;}.xr-pill{border-radius:14px;padding:14px 16px;background:#f4f5f7;display:grid;gap:3px;}.xr-pill.good{background:linear-gradient(135deg,#e6f8ef,#eaf1ff);}' +
  '.xr-pill span{font-size:10px;font-weight:800;color:var(--mut);text-transform:uppercase;letter-spacing:.09em;}.xr-pill b{font-size:16px;font-weight:800;}.xr-pill em{font-style:normal;font-size:11.5px;color:#4b525d;font-weight:600;}' +
  '.xr-ft{display:flex;justify-content:space-between;gap:10px;font-size:9.5px;font-weight:600;color:#9aa1ab;padding:12px 30px 16px;border-top:1px solid var(--hair);}' +
  '@media (max-width:600px){.xr-in{padding:20px 18px 14px;}.xr-hd{padding:22px 18px 20px;}.xr-meta{position:static;text-align:left;margin-top:10px;}.xr-mini{padding:14px 18px 0;}.xr-mini span:nth-child(2){display:none;}.xr-ft{padding:12px 18px 14px;}' +
  '.xr-kpis{grid-template-columns:1fr 1fr;}.xr-kpi:nth-child(3){border-left:0;}.xr-kpi:nth-child(n+3){border-top:1px solid var(--hair);}.xr-goals{grid-template-columns:1fr;gap:8px;}.xr-two{grid-template-columns:1fr;gap:0;}' +
  '.xr-t{font-size:10.5px;}.xr-t th,.xr-t td{padding:6px 3px;}.xr-big-t th:nth-child(5),.xr-big-t td:nth-child(5),.xr-big-t th:nth-child(6),.xr-big-t td:nth-child(6){display:none;}' +
  '.xr-tstats{grid-auto-flow:row;grid-template-columns:repeat(3,1fr);}.xr-tstats>div:nth-child(4){border-left:0;}.xr-tstats>div:nth-child(n+4){border-top:1px solid var(--hair);}.xr-cell{min-height:40px;padding:5px 6px;}.xr-cell span{font-size:14px;}}' +
  '@media print{@page{size:A4;margin:0;}.xr-pg{box-shadow:none;border-radius:0;max-width:none;margin:0;height:296mm;overflow:hidden;break-after:page;}.xr-pg.flow{height:auto;min-height:296mm;overflow:visible;}.xr-pg:last-child{break-after:auto;}.xr-in{padding-bottom:48px;}.xr-ft{position:absolute;left:0;right:0;bottom:0;background:#fff;}}';
}
// v192: food or training, a period or one workout.
function exHTMLFor(m){ return m.what === 'train' ? (m.one ? trxOneHTML(m) : trxReportHTML(m)) : exReportHTML(m); }
function exCSSFor(){ return exReportCSS() + (typeof trxCSS === 'function' ? trxCSS() : ''); }
function exBaseFor(m){ return m.what === 'train' ? trxFileBase(m) : exFileBase(m); }
// The same report as a file of its own (fonts included), for sharing.
function exReportFile(m){
  let fonts = '';
  try{ [].forEach.call(document.styleSheets, sh => { let rules = []; try{ rules = sh.cssRules || []; }catch(e){}
    [].forEach.call(rules, ru => { if(ru.type === 5 && /Manrope/.test(ru.cssText)) fonts += ru.cssText; }); }); }catch(e){}
  return '<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>COACH · ' + exEsc(m.r.title) + ' · ' + exEsc(m.r.label) + '</title><style>' + fonts +
    'body{margin:0;background:#1a1d23;padding:18px 12px;}@media print{body{background:#fff;padding:0;}}' + exCSSFor() + '</style></head><body>' + exHTMLFor(m) + '</body></html>';
}

// ---- the share card (canvas) ----
async function exCard(m, cv){
  cv = cv || document.createElement('canvas');
  const W = 1080, H = 1350; cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  try{ if(document.fonts && document.fonts.load) await Promise.race([Promise.all(['800 60px Manrope', '700 30px Manrope', '600 30px Manrope'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 1200))]); }catch(e){}
  const F = (w, s) => w + ' ' + s + 'px Manrope, -apple-system, "Segoe UI", sans-serif';
  const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  // background + glows
  g.fillStyle = '#07080b'; g.fillRect(0, 0, W, H);
  let rg = g.createRadialGradient(120, 80, 0, 120, 80, 760); rg.addColorStop(0, 'rgba(127,224,176,.30)'); rg.addColorStop(1, 'rgba(127,224,176,0)'); g.fillStyle = rg; g.fillRect(0, 0, W, H);
  rg = g.createRadialGradient(W - 60, H - 120, 0, W - 60, H - 120, 820); rg.addColorStop(0, 'rgba(143,180,255,.26)'); rg.addColorStop(1, 'rgba(143,180,255,0)'); g.fillStyle = rg; g.fillRect(0, 0, W, H);
  // brand + title
  let lg = g.createLinearGradient(80, 0, 330, 0); lg.addColorStop(0, '#bff3d9'); lg.addColorStop(.5, '#7fe0b0'); lg.addColorStop(1, '#8fb4ff');
  g.fillStyle = lg; g.font = F(800, 30); g.textBaseline = 'alphabetic';
  'COACH'.split('').reduce((x, ch) => { g.fillText(ch, x, 120); return x + g.measureText(ch).width + 9; }, 80);
  g.fillStyle = '#9aa3af'; g.font = F(700, 30); g.textAlign = 'right'; g.fillText(m.r.when, W - 80, 120); g.textAlign = 'left';
  g.fillStyle = '#f2f4f7'; g.font = F(800, 76); g.fillText(m.r.kind === 'month' ? EX_MONTH[m.r.from.getMonth()] : m.r.title.replace(' report', ''), 80, 222);
  g.fillStyle = '#9aa3af'; g.font = F(600, 34); g.fillText(m.r.label + ' · ' + m.logged + ' of ' + m.past + ' days logged', 80, 276);
  // score ring
  const cx = 250, cy = 500, R = 150, sc = m.score;
  g.lineWidth = 26; g.lineCap = 'round';
  g.strokeStyle = 'rgba(255,255,255,.07)'; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
  if(sc !== null){ lg = g.createLinearGradient(cx - R, cy - R, cx + R, cy + R); lg.addColorStop(0, '#bff3d9'); lg.addColorStop(.55, '#7fe0b0'); lg.addColorStop(1, '#8fb4ff');
    g.strokeStyle = lg; g.shadowColor = 'rgba(127,224,176,.55)'; g.shadowBlur = 30; g.beginPath(); g.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(.005, sc / 100)); g.stroke(); g.shadowBlur = 0; }
  g.textAlign = 'center'; g.fillStyle = '#ffffff'; g.font = F(800, 110); g.fillText(sc === null ? '–' : String(sc), cx, cy + 32);
  g.fillStyle = '#8b939e'; g.font = F(700, 26); g.fillText('DAY SCORE', cx, cy + 78); g.textAlign = 'left';
  // goals
  const goals = [['Calories', m.calHit, '#7fe0b0'], ['Protein', m.proHit, '#b98fe0'], ['Health', m.qHit, '#e0b95f']];
  g.fillStyle = '#f2f4f7'; g.font = F(800, 54); g.fillText(m.onTarget + ' / ' + m.logged, 480, 410);
  g.fillStyle = '#8b939e'; g.font = F(700, 26); g.fillText('DAYS ON TARGET', 480, 450);
  goals.forEach((x, i) => { const y = 520 + i * 70, w = 500;
    g.fillStyle = '#c9ced6'; g.font = F(700, 28); g.fillText(x[0], 480, y);
    g.textAlign = 'right'; g.fillStyle = '#f2f4f7'; g.fillText(x[1] + '/' + m.logged, 480 + w, y); g.textAlign = 'left';
    rr(480, y + 16, w, 12, 6); g.fillStyle = 'rgba(255,255,255,.08)'; g.fill();
    const k = m.logged ? x[1] / m.logged : 0; if(k > 0){ rr(480, y + 16, Math.max(12, w * k), 12, 6); g.fillStyle = x[2]; g.fill(); } });
  // bar chart panel
  const px = 80, py = 760, pw = W - 160, ph = 330;
  rr(px, py, pw, ph, 36); g.fillStyle = 'rgba(255,255,255,.045)'; g.fill();
  g.fillStyle = '#c9ced6'; g.font = F(700, 28); g.fillText('Calories', px + 40, py + 60);
  g.fillStyle = '#8b939e'; g.font = F(600, 24); g.textAlign = 'right'; g.fillText((m.buckets[0] && m.buckets[0].unit !== 'day' ? exUnitWord(m).replace('a ', 'by ') + ' · ' : '') + 'avg ' + exK(m.kcal) + ' kcal', px + pw - 40, py + 60); g.textAlign = 'left';
  const B = m.buckets.slice(-31), top = Math.max(1, ...B.map(b => Math.max(b.kcal, b.tk))) * 1.08, bx = px + 40, bw = pw - 80, by = py + 100, bh = ph - 150;
  const slot = bw / Math.max(1, B.length), w1 = Math.min(64, slot * .62), col = {good: '#7fe0b0', part: '#e0b95f', bad: '#f07b6a'};
  B.forEach((b, i) => { const x = bx + slot * i + (slot - w1) / 2;
    if(b.n){ const h = Math.max(8, bh * b.kcal / top); rr(x, by + bh - h, w1, h, Math.min(12, w1 / 2)); g.fillStyle = col[b.tone] || '#5c636e'; g.fill(); }
    else { rr(x, by + bh - 8, w1, 8, 4); g.fillStyle = 'rgba(255,255,255,.08)'; g.fill(); }
    if(b.tk){ g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 3; g.lineCap = 'butt'; g.setLineDash([8, 6]); g.beginPath(); const ty = by + bh - bh * b.tk / top; g.moveTo(bx + slot * i + 2, ty); g.lineTo(bx + slot * (i + 1) - 2, ty); g.stroke(); g.setLineDash([]); }
    if(B.length <= 8){ g.fillStyle = '#8b939e'; g.font = F(700, 24); g.textAlign = 'center'; g.fillText(b.label, x + w1 / 2, by + bh + 38); g.textAlign = 'left'; } });
  // stats row
  const ch = m.wFirst && m.wLast && m.wFirst !== m.wLast ? Math.round((m.wLast.kg - m.wFirst.kg) * 10) / 10 : null;
  const stats = [[exK(m.kcal), 'kcal a day'], [exK(m.p) + ' g', 'protein a day'], [String(m.wkCount), 'workout' + (m.wkCount === 1 ? '' : 's')],
    [ch === null ? (m.wLast ? m.wLast.kg + '' : '–') : (ch > 0 ? '+' : ch < 0 ? '−' : '') + Math.abs(ch).toFixed(1), ch === null ? (m.wLast ? 'kg' : 'weight') : 'kg change']];
  const sw = (W - 160) / 4;
  stats.forEach((s, i) => { const x = 80 + sw * i;
    if(i){ g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(x, 1140, 2, 90); }
    g.fillStyle = '#f2f4f7'; g.font = F(800, 50); g.fillText(s[0], x + (i ? 30 : 0), 1192);
    g.fillStyle = '#8b939e'; g.font = F(600, 24); g.fillText(s[1], x + (i ? 30 : 0), 1228); });
  g.fillStyle = '#5c636e'; g.font = F(600, 22); g.fillText('Made with COACH', 80, H - 50);
  return cv;
}

// ---- spreadsheets ----
function exCSVCell(v){ if(v === null || v === undefined) return ''; const s = String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
function exCSV(rows){ return '﻿' + rows.map(r => r.map(exCSVCell).join(',')).join('\r\n'); }
function exDaysCSV(m){
  const wByDate = {}; (function(){ try{ loadWeightLog().forEach(w => wByDate[w.date] = w.kg); }catch(e){} })();
  const rows = [['date','weekday','logged','kcal','kcal_target','protein_g','protein_target_g','carbs_g','fat_g','water_l','water_target_l','day_score','all_three_goals','calories_ok','protein_ok','health_ok','trained','workouts','weight_kg','day_ticked']];
  m.days.filter(x => !x.future).forEach(x => rows.push([x.ds, EX_DAY[x.d.getDay()], x.logged ? 1 : 0, Math.round(x.kcal), Math.round(x.tk), Math.round(x.p), Math.round(x.tp), Math.round(x.c), Math.round(x.f),
    x.hyd ? (x.hyd / 1000).toFixed(2) : '', x.hydT ? (x.hydT / 1000).toFixed(2) : '', x.score === null ? '' : x.score, x.logged ? (x.tone === 'good' ? 1 : 0) : '',
    x.logged ? (x.cal ? 1 : 0) : '', x.logged ? (x.pro ? 1 : 0) : '', x.logged ? (x.q ? 1 : 0) : '', x.trained ? 1 : 0, x.wk.map(w => w.n || 'Workout').join(' + '), wByDate[x.ds] || '', x.done ? 1 : 0]));
  return exCSV(rows);
}
function exFoodsCSV(m){
  const rows = [['date','time','meal','food','brand','amount','unit','kcal','protein_g','carbs_g','fat_g','fibre_g','sugar_g','salt_g','supplement']];
  m.days.filter(x => !x.future).forEach(x => x.es.forEach(e => { const t = e.at ? new Date(e.at) : null;
    rows.push([x.ds, t ? String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0') : '', e.meal || '', e.name || '', e.brand || '',
      e.qty || e.grams || '', e.unit || (e.grams ? 'g' : ''), Math.round(Number(e.kcal) || 0), +(Number(e.protein) || 0).toFixed(1), +(Number(e.carbs) || 0).toFixed(1), +(Number(e.fat) || 0).toFixed(1),
      e.fibre !== undefined ? e.fibre : e.fiber !== undefined ? e.fiber : '', e.sugar !== undefined ? e.sugar : '', e.salt !== undefined ? e.salt : '', e.supp ? 1 : 0]); }));
  return exCSV(rows);
}
function exFileBase(m){ const r = m.r; return 'COACH-' + (r.kind === 'week' ? 'week-' + ymd(r.from) : r.kind === 'month' ? 'month-' + ymd(r.from).slice(0, 7) : r.kind === '90' ? '90-days-' + ymd(r.end) : 'all-' + ymd(r.end)); }
// Share sheet where the phone has one (Save to Files, Mail, AirDrop…), a download otherwise.
async function exShare(blob, name, title){
  try{ const f = new File([blob], name, {type: blob.type});
    if(navigator.canShare && navigator.share && navigator.canShare({files: [f]})){ await navigator.share({files: [f], title: title || name}); return 'shared'; } }
  catch(e){ if(e && e.name === 'AbortError') return 'cancel'; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.style.display = 'none'; document.body.appendChild(a); a.click();
  setTimeout(() => { try{ URL.revokeObjectURL(a.href); a.remove(); }catch(e){} }, 5000); return 'saved';
}
function exToast(t){ try{ if(typeof showToast === 'function'){ showToast(t); return; } }catch(e){} }

// ---- the export page ----
function exOpen(opt){
  opt = opt || {};
  EX.kind = opt.kind || EX.kind || 'week'; EX.off = opt.off || 0; EX.what = opt.what || (opt.wid ? 'train' : 'food'); EX.wid = opt.wid || null;
  let root = document.getElementById('ex-root');
  if(!root){ root = document.createElement('div'); root.id = 'ex-root'; root.className = 'ex'; document.body.appendChild(root); }
  root.innerHTML = '<div class="ex-pane ex-pick"><div class="ex-bar"><button class="ex-ib" id="ex-close" aria-label="Close">' + EX_I.x + '</button><b>Export</b><span></span></div><div class="ex-scroll" id="ex-pick-in"></div></div>' +
    '<div class="ex-pane ex-view"><div class="ex-bar"><button class="ex-ib" id="ex-vback" aria-label="Back">' + EX_I.back + '</button><b id="ex-vtitle">Report</b><span></span></div><div class="ex-scroll ex-paper" id="ex-paper"></div>' +
    '<div class="ex-vfoot"><button class="ex-go" id="ex-pdf">' + EX_I.pdf + '<span>Save as PDF</span></button><button class="ex-ghost" id="ex-vshare">' + EX_I.share + '<span>Share</span></button></div></div>';
  document.documentElement.classList.add('ex-on');
  requestAnimationFrame(() => root.classList.add('open'));
  root.querySelector('#ex-close').onclick = exClose;
  root.querySelector('#ex-vback').onclick = () => root.classList.remove('viewing');
  root.querySelector('#ex-pdf').onclick = exPrint;
  root.querySelector('#ex-vshare').onclick = () => { const m = EX.model; exShare(new Blob([exReportFile(m)], {type: 'text/html'}), exBaseFor(m) + '.html', m.r.title); };
  exDraw();
}
function exClose(){ const root = document.getElementById('ex-root'); if(!root) return; root.classList.remove('open'); document.documentElement.classList.remove('ex-on'); setTimeout(() => { if(!root.classList.contains('open')) root.remove(); }, 420); }
function exDraw(){
  const box = document.getElementById('ex-pick-in'); if(!box) return;
  const one = !!EX.wid, train = one || EX.what === 'train';
  const r = one ? null : exRange(EX.kind, EX.off);
  const m = one ? trxOneModel(EX.wid) : train ? trxModel(r) : exModel(r); if(!m) return exClose();
  EX.model = m;
  const steps = !one && (EX.kind === 'week' || EX.kind === 'month');
  const kinds = [['week', 'Week'], ['month', 'Month'], ['90', '90 days'], ['all', 'Everything']];
  const row = (id, ic, t, s) => '<button class="ex-row" id="' + id + '"><i class="ex-ic">' + ic + '</i><span><b>' + t + '</b><small>' + s + '</small></span><em>' + EX_I.next + '</em></button>';
  const count = train ? m.t.n + ' session' + (m.t.n === 1 ? '' : 's') : m.logged + ' day' + (m.logged === 1 ? '' : 's') + ' logged';
  let h = '<h1 class="ex-h">' + (one ? 'Export workout' : 'Export') + '</h1><p class="ex-sub">' + (one ? exEsc(m.r.label) : 'Pick what and when, then how you want it.') + '</p>';
  if(!one) h += '<div class="ex-seg ex-what">' + [['food', 'Food'], ['train', 'Training']].map(k => '<button data-exw="' + k[0] + '" class="' + (k[0] === (train ? 'train' : 'food') ? 'on' : '') + '">' + k[1] + '</button>').join('') + '</div>' +
    '<div class="ex-seg">' + kinds.map(k => '<button data-exk="' + k[0] + '" class="' + (k[0] === EX.kind ? 'on' : '') + '">' + k[1] + '</button>').join('') + '</div>' +
    '<div class="ex-step">' + (steps ? '<button class="ex-ib" id="ex-prev" aria-label="Earlier">' + EX_I.back + '</button>' : '<span></span>') +
      '<div><b>' + exEsc(r.label) + '</b><small>' + exEsc(r.when) + ' · ' + count + '</small></div>' +
      (steps ? '<button class="ex-ib" id="ex-next" aria-label="Later"' + (EX.off === 0 ? ' disabled' : '') + '>' + EX_I.next + '</button>' : '<span></span>') + '</div>';
  h += '<div class="ex-prev"><canvas id="ex-cv" width="1080" height="1350"></canvas></div><div class="ex-list">' +
    (one ? row('ex-rep', EX_I.doc, 'Report', 'Every set, PBs, how it felt and what you ate before. Save as a PDF.')
      : train ? row('ex-rep', EX_I.doc, 'Report', 'Overview, sessions and lifts, then every set. Save as a PDF.')
      : row('ex-rep', EX_I.doc, 'Report', 'Three clean pages: overview, your days, day by day. Save as a PDF.')) +
    row('ex-img', EX_I.img, 'Share card', 'The picture above, for your story, Notes or your trainer.') +
    (train ? row('ex-csv', EX_I.tab, 'Spreadsheet', 'One row a set. Opens in Numbers, Excel or Google Sheets.') : row('ex-csv', EX_I.tab, 'Spreadsheet', 'One row a day. Opens in Numbers, Excel or Google Sheets.')) + '</div>' +
    (one ? '' : '<button class="ex-link" id="ex-food">' + EX_I.out + '<span>' + (train ? 'One row a session (CSV)' : 'Every food logged in this period (CSV)') + '</span></button>') + '<div style="height:40px"></div>';
  box.innerHTML = h;
  box.querySelectorAll('[data-exw]').forEach(b => b.onclick = () => { try{ tick(); }catch(e){} EX.what = b.dataset.exw; exDraw(); });
  box.querySelectorAll('[data-exk]').forEach(b => b.onclick = () => { try{ tick(); }catch(e){} EX.kind = b.dataset.exk; EX.off = 0; exDraw(); });
  const pv = box.querySelector('#ex-prev'), nx = box.querySelector('#ex-next');
  if(pv) pv.onclick = () => { try{ tick(); }catch(e){} EX.off++; exDraw(); };
  if(nx) nx.onclick = () => { if(EX.off > 0){ try{ tick(); }catch(e){} EX.off--; exDraw(); } };
  box.querySelector('#ex-rep').onclick = exViewReport;
  const card = (mm, cv) => mm.what === 'train' ? trxCard(mm, cv) : exCard(mm, cv);
  box.querySelector('#ex-img').onclick = async () => { const cv = await card(EX.model); cv.toBlob(b => { if(b) exShare(b, exBaseFor(EX.model) + '.png', EX.model.r.title); }, 'image/png'); };
  box.querySelector('#ex-csv').onclick = () => exShare(new Blob([train ? trxSetsCSV(EX.model) : exDaysCSV(EX.model)], {type: 'text/csv'}), exBaseFor(EX.model) + (train ? '-sets.csv' : '-days.csv'), EX.model.r.title);
  const fl = box.querySelector('#ex-food');
  if(fl) fl.onclick = () => exShare(new Blob([train ? trxSessionsCSV(EX.model) : exFoodsCSV(EX.model)], {type: 'text/csv'}), exBaseFor(EX.model) + (train ? '-sessions.csv' : '-food.csv'), EX.model.r.title);
  card(m, box.querySelector('#ex-cv'));
}
function exViewReport(){
  const root = document.getElementById('ex-root'), m = EX.model; if(!root || !m) return;
  if(!document.getElementById('ex-css')){ const st = document.createElement('style'); st.id = 'ex-css'; st.textContent = exCSSFor(); document.head.appendChild(st); }
  root.querySelector('#ex-vtitle').textContent = m.what === 'train' ? (m.one ? 'Workout report' : 'Training report') : m.r.title;
  const p = root.querySelector('#ex-paper'); p.innerHTML = exHTMLFor(m); p.scrollTop = 0;
  root.classList.add('viewing');
}
// Print just the report: iPhone's print sheet has "Save to Files" (a real PDF).
function exPrint(){
  const m = EX.model; if(!m) return;
  if(!document.getElementById('ex-css')){ const st = document.createElement('style'); st.id = 'ex-css'; st.textContent = exCSSFor(); document.head.appendChild(st); }
  let pr = document.getElementById('ex-print');
  if(!pr){ pr = document.createElement('div'); pr.id = 'ex-print'; document.body.appendChild(pr); }
  pr.innerHTML = exHTMLFor(m);
  const t0 = document.title; document.title = exBaseFor(m);
  document.documentElement.classList.add('ex-printing');
  const done = () => { document.documentElement.classList.remove('ex-printing'); document.title = t0; window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  try{ window.print(); }catch(e){ done(); exShare(new Blob([exReportFile(m)], {type: 'text/html'}), exBaseFor(m) + '.html', m.r.title); }
  setTimeout(() => { if(!window.matchMedia || !window.matchMedia('print').matches) done(); }, 60000);
}

// ---- ways in: Insights, the week/month review, Settings ----
function exWire(){
  const data = document.getElementById('view-data');
  if(data && !document.getElementById('ex-cta')){
    const b = document.createElement('button'); b.id = 'ex-cta'; b.className = 'ex-cta';
    b.innerHTML = '<i class="ex-ic">' + EX_I.out + '</i><span><b>Export your data</b><small>Report, share card or spreadsheet</small></span><em>' + EX_I.next + '</em>';
    b.onclick = () => exOpen({kind: 'week'});
    data.insertBefore(b, data.firstChild);
  }
  const st = document.getElementById('ex-st');
  if(st) st.onclick = () => exOpen({kind: 'month'});
}
// From a stored week/month review: the same period.
function exOpenForReview(shown, monthly){
  try{
    const start = shown && shown.week ? parseYMD(shown.week) : null, today = parseYMD(todayYMD());
    if(!start) return exOpen({kind: monthly ? 'month' : 'week'});
    const off = monthly ? (today.getFullYear() - start.getFullYear()) * 12 + today.getMonth() - start.getMonth()
      : Math.round((exMonday(today) - exMonday(start)) / (7 * 864e5));
    exOpen({kind: monthly ? 'month' : 'week', off: Math.max(0, off)});
  }catch(e){ exOpen({kind: monthly ? 'month' : 'week'}); }
}
try{ exWire(); }catch(e){}
