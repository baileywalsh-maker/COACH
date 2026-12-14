// v192: Training, exported and explained.
//   1. Export: a Food | Training switch on the export page. Training gives a report (overview,
//      sessions and lifts, every session's sets), a share card and spreadsheets (every set,
//      every session) for a week, month, 90 days or everything, and for ONE workout (History).
//   2. Insights: a Food | Training switch. Training shows consistency, volume, getting stronger,
//      balance by area, energy by time of day and fuel, and recent PBs.
// Reads only. Nothing new is saved.

const TRX = {range: 28};

// ---- shared numbers ----
function trxE1(s, x){ const kg = Number(s.kg) || 0, r = Number(s.reps) || 0; if(x.t === 'b' && kg <= 0) return 0; if(kg <= 0 || r <= 0) return 0; return r === 1 ? kg : kg * (1 + r / 30); }
function trxLoad(s){ return (Number(s.kg) || 0) * (Number(s.reps) || 0); }
function trxWorkouts(fromS, endS){
  return trIdx().filter(w => w.d >= fromS && w.d <= endS).sort((a, b) => (a.s || 0) - (b.s || 0))
    .map(ix => { const w = trLoadW(ix.id); if(!w || !Array.isArray(w.ex)) return null; const o = Object.assign({}, w); o._ix = ix; o._st = trWorkoutStats(w);
      o._prs = []; w.ex.forEach(e => (e.sets || []).forEach(s => { if(s.pr) o._prs.push({n: e.n, s}); })); return o; }).filter(Boolean);
}
function trxTotals(ws){
  const en = ws.filter(w => w.energy);
  return {n: ws.length, mins: ws.reduce((a, w) => a + w._st.mins, 0), vol: ws.reduce((a, w) => a + w._st.vol, 0), sets: ws.reduce((a, w) => a + w._st.sets, 0),
    prs: ws.reduce((a, w) => a + w._prs.length, 0), energy: en.length ? en.reduce((a, w) => a + Number(w.energy), 0) / en.length : null};
}
function trxAreas(ws){
  const o = {Chest: 0, Back: 0, Legs: 0, Shoulders: 0, Arms: 0};
  ws.forEach(w => w.ex.forEach(e => { const c = trCatOf(e.n); if(!c || !(c in o)) return; o[c] += (e.sets || []).filter(s => s.t !== 'w').length; }));
  return o;
}
function trxLifts(ws){
  const m = new Map();
  ws.forEach(w => w.ex.forEach(e => { const x = trEx(e.n); if(x.t !== 'w' && x.t !== 'b') return;
    let best = null, bv = -1, be1 = 0;
    (e.sets || []).forEach(s => { if(s.t === 'w') return; const v = trxLoad(s) * 1000 + (Number(s.kg) || 0); if(v > bv){ bv = v; best = s; } be1 = Math.max(be1, x.t === 'b' && !(Number(s.kg) > 0) ? (Number(s.reps) || 0) : trxE1(s, x)); });
    if(!best) return;
    const L = m.get(e.n) || {n: e.n, x, sessions: [], sets: 0, best: null, bestV: -1};
    L.sessions.push({d: w.d, e1: be1, set: best}); L.sets += (e.sets || []).filter(s => s.t !== 'w').length;
    if(bv > L.bestV){ L.bestV = bv; L.best = best; }
    m.set(e.n, L); }));
  return [...m.values()].map(L => { const f = L.sessions[0], l = L.sessions[L.sessions.length - 1];
    const ch = L.sessions.length >= 2 && f.e1 > 0 ? l.e1 - f.e1 : null;
    return Object.assign(L, {first: f.e1, last: l.e1, change: ch, pct: ch != null && f.e1 ? ch / f.e1 * 100 : null, reps: L.x.t === 'b' && !(Number(L.best.kg) > 0)}); })
    .sort((a, b) => b.sessions.length - a.sessions.length || b.bestV - a.bestV);
}
function trxBuckets(r, ws){
  const days = []; for(let d = new Date(r.from); d <= r.to; d = exAdd(d, 1)) days.push(new Date(d));
  const span = days.length, unit = span <= 14 ? 'day' : span <= 200 ? 'week' : 'month', today = todayYMD();
  const out = [];
  days.forEach(d => { const ds = ymd(d), key = unit === 'day' ? ds : unit === 'week' ? ymd(exMonday(d)) : ds.slice(0, 7);
    let b = out[out.length - 1]; if(!b || b.key !== key){ b = {key, unit, from: d, n: 0, vol: 0, mins: 0, future: true}; out.push(b); }
    if(ds <= today) b.future = false; });
  ws.forEach(w => { const d = asDate(w.d), key = unit === 'day' ? w.d : unit === 'week' ? ymd(exMonday(d)) : w.d.slice(0, 7);
    const b = out.find(q => q.key === key); if(b){ b.n++; b.vol += w._st.vol; b.mins += w._st.mins; } });
  out.forEach((b, i) => { const d = b.from; b.label = unit === 'day' ? EX_DAY[d.getDay()] : unit === 'week' ? exShort(d) : EX_MON[d.getMonth()] + (d.getMonth() === 0 || i === 0 ? ' ' + String(d.getFullYear()).slice(2) : '');
    b.long = unit === 'day' ? EX_DAY[d.getDay()] + ' ' + exShort(d) : unit === 'week' ? 'Week of ' + exShort(d) : EX_MONTH[d.getMonth()] + ' ' + d.getFullYear(); });
  return out;
}
function trxModel(r){
  const fromS = ymd(r.from), endS = ymd(r.end);
  const ws = trxWorkouts(fromS, endS), t = trxTotals(ws);
  const days = []; for(let d = new Date(r.from); d <= r.to; d = exAdd(d, 1)) days.push(new Date(d));
  const weeks = Math.max(1, Math.round(days.filter(d => ymd(d) <= todayYMD()).length / 7 * 10) / 10);
  const m = {what: 'train', r, ws, t, weeks, areas: trxAreas(ws), lifts: trxLifts(ws), buckets: trxBuckets(r, ws), days};
  // The same length of time just before, for "vs before".
  if(r.kind === 'week' || r.kind === 'month' || r.kind === '90'){
    const len = Math.round((r.to - r.from) / 864e5) + 1, pTo = exAdd(r.from, -1), pFrom = r.kind === 'month' ? new Date(r.from.getFullYear(), r.from.getMonth() - 1, 1) : exAdd(r.from, -len);
    m.prev = trxTotals(trxWorkouts(ymd(pFrom), ymd(pTo)));
  }
  return m;
}
function trxShort(m){
  const t = m.t, out = [];
  if(!t.n) return ['No workouts logged in this period.'];
  out.push(t.n + ' session' + (t.n === 1 ? '' : 's') + ', ' + exMins(t.mins) + ' in the gym, ' + exTonne(t.vol) + ' lifted.');
  if(m.prev && m.prev.n) out.push('Before this: ' + m.prev.n + ' session' + (m.prev.n === 1 ? '' : 's') + ' and ' + exTonne(m.prev.vol) + ' (' + (t.vol >= m.prev.vol ? '+' : '−') + Math.abs(Math.round((t.vol - m.prev.vol) / Math.max(1, m.prev.vol) * 100)) + '% volume).');
  const up = m.lifts.filter(L => L.pct != null && L.pct > 0.5).sort((a, b) => b.pct - a.pct)[0];
  if(up) out.push('Biggest gain: ' + up.n + ', ' + (up.reps ? '+' + Math.round(up.change) + ' reps' : '+' + up.change.toFixed(1) + ' kg estimated max') + '.');
  if(t.prs) out.push(t.prs + ' new PB' + (t.prs === 1 ? '' : 's') + (t.energy ? ', energy ' + t.energy.toFixed(1) + ' of 5 on average' : '') + '.');
  return out.slice(0, 4);
}

// ---- the training report ----
function trxBarSVG(m){
  const B = m.buckets, W = 734, H = 180, pl = 40, pr = 8, pt = 20, pb = 26, u = 't' + (++EX_UID);
  const top = exNice(Math.max(1, ...B.map(b => b.vol)) * 1.1), y = v => pt + (H - pt - pb) * (1 - v / top);
  const slot = (W - pl - pr) / B.length, bw = Math.min(46, Math.max(3, slot * .6));
  let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" class="xr-svg"><defs><linearGradient id="xrt' + u + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fb4ff"/><stop offset="1" stop-color="#5b7ff0"/></linearGradient></defs>';
  [0, .5, 1].forEach(k => { const v = top * k, yy = y(v); s += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + yy + '" y2="' + yy + '" stroke="#eceef2"/><text x="' + (pl - 8) + '" y="' + (yy + 4) + '" text-anchor="end" class="xr-ax">' + (v >= 1000 ? (v / 1000).toFixed(v % 1000 ? 1 : 0) + 't' : Math.round(v)) + '</text>'; });
  const every = B.length > 16 ? Math.ceil(B.length / 12) : 1;
  B.forEach((b, i) => { const cx = pl + slot * i + slot / 2, x = cx - bw / 2;
    if(b.vol > 0){ const h = Math.max(4, y(0) - y(b.vol)); s += '<rect x="' + x + '" y="' + (y(0) - h) + '" width="' + bw + '" height="' + h + '" rx="' + Math.min(6, bw / 2) + '" fill="url(#xrt' + u + ')"/>';
      if(B.length <= 14) s += '<text x="' + cx + '" y="' + (y(0) - h - 6) + '" text-anchor="middle" class="xr-val">' + (b.unit === 'day' ? exTonne(b.vol) : b.n + '×') + '</text>'; }
    else s += '<rect x="' + x + '" y="' + (y(0) - 4) + '" width="' + bw + '" height="4" rx="2" fill="#eceef2"/>';
    if(i % every === 0) s += '<text x="' + cx + '" y="' + (H - 8) + '" text-anchor="middle" class="xr-ax">' + exEsc(b.label) + '</text>'; });
  return s + '</svg>';
}
function trxCalHTML(m){
  const on = {}; m.ws.forEach(w => { (on[w.d] = on[w.d] || []).push(w); });
  const D = m.days, today = todayYMD();
  if(D.length <= 42){
    const lead = (D[0].getDay() + 6) % 7;
    let h = '<div class="xr-cal">' + ['M','T','W','T','F','S','S'].map(x => '<div class="xr-cal-h">' + x + '</div>').join('');
    for(let i = 0; i < lead; i++) h += '<div></div>';
    D.forEach(d => { const ds = ymd(d), w = on[ds];
      h += '<div class="xr-cell ' + (ds > today ? 't-f' : w ? 't-tr' : '') + '"><b>' + d.getDate() + '</b><span>' + (w ? exEsc(w.map(x => (x.name || 'Workout').split(' ')[0]).join(' + ')) : '') + '</span></div>'; });
    return h + '</div>';
  }
  const start = exMonday(D[0]), cols = []; let c = null;
  for(let d = new Date(start); d <= D[D.length - 1]; d = exAdd(d, 1)){ if((d.getDay() + 6) % 7 === 0){ c = []; cols.push(c); } c.push(d); }
  const shown = cols.slice(-53);
  return '<div class="xr-grid" style="grid-template-columns:repeat(' + shown.length + ',1fr);max-width:' + (shown.length * 17) + 'px">' +
    shown.map(w => '<div class="xr-gc">' + w.map(d => { const ds = ymd(d); return '<i class="' + (ds < ymd(D[0]) || ds > today ? 't-x' : on[ds] ? 't-tr' : '') + '"></i>'; }).join('') + '</div>').join('') + '</div>';
}
function trxSetsTxt(e){ const x = trEx(e.n); return (e.sets || []).map(s => (s.t === 'w' ? 'W ' : '') + trFmtSet(s, x) + (s.pr ? ' ★' : '')).join(' · '); }
function trxReportHTML(m){
  const r = m.r, t = m.t, made = new Date(), madeS = made.getDate() + ' ' + EX_MON[made.getMonth()] + ' ' + made.getFullYear();
  const name = (function(){ try{ return (loadProfile().name || '').trim(); }catch(e){ return ''; } })();
  const title = r.title.replace('report', 'training report').replace('Full training report', 'Training report: everything');
  const head = '<div class="xr-hd xr-hd-t"><div class="xr-hd-glow"></div><div class="xr-brand">COACH</div><div class="xr-h1">' + exEsc(title) + '</div><div class="xr-hsub">' + exEsc(r.label) + ' · ' + t.n + ' session' + (t.n === 1 ? '' : 's') + '</div>' +
    '<div class="xr-meta">' + (name ? exEsc(name) + '<br>' : '') + 'Made ' + madeS + '</div></div>';
  const mini = p => '<div class="xr-mini"><span class="xr-brand sm">COACH</span><span>' + exEsc(title) + ' · ' + exEsc(r.label) + '</span><b>' + p + '</b></div>';
  const delta = (a, b, f) => b == null || !b ? '' : '<em class="xr-d ' + (a >= b ? 'up' : 'dn') + '">' + (a >= b ? '▲ ' : '▼ ') + f(Math.abs(a - b)) + '</em>';
  const kp = (l, v, s) => '<div class="xr-kpi"><div class="xr-kl">' + l + '</div><div class="xr-kv">' + v + '</div><div class="xr-ks">' + s + '</div></div>';
  const aim = Math.round(m.weeks * 3);
  let p1 = head + '<div class="xr-in"><div class="xr-kpis">' +
    '<div class="xr-kpi xr-kpi-ring">' + exRing(aim ? Math.min(100, Math.round(t.n / aim * 100)) : null, 72, '#5b8def').replace(/>\d+<\/text>/, '>' + t.n + '</text>') + '<div><div class="xr-kl">Sessions</div><div class="xr-ks">aim 3–5 a week' + (m.prev ? '<br>' + delta(t.n, m.prev.n, n => n) : '') + '</div></div></div>' +
    kp('In the gym', exMins(t.mins), t.n ? 'about ' + Math.round(t.mins / t.n) + ' min a session' : '—') +
    kp('Lifted', exTonne(t.vol), m.prev ? delta(t.vol, m.prev.vol, exTonne) + ' vs before' : t.sets + ' sets') +
    kp('New PBs', String(t.prs), t.energy ? 'energy ' + t.energy.toFixed(1) + ' / 5' : 'energy not rated') + '</div>';
  p1 += '<div class="xr-sec xr-short"><div class="xr-st">In short</div><ol>' + trxShort(m).map(x => '<li>' + exEsc(x) + '</li>').join('') + '</ol></div>';
  p1 += '<div class="xr-sec"><div class="xr-st">Volume<small>kg × reps, ' + (m.buckets[0].unit === 'day' ? 'by day' : 'by ' + m.buckets[0].unit + ' (number = sessions)') + '</small></div>' + trxBarSVG(m) + '</div>';
  const wk = Math.max(1, m.weeks), amax = Math.max(20, ...Object.keys(m.areas).map(k => m.areas[k] / wk));
  p1 += '<div class="xr-two"><div class="xr-sec"><div class="xr-st">Sets per area<small>a week · line = aim</small></div><div class="xr-sys xr-areas">' +
    Object.keys(m.areas).map(k => { const v = m.areas[k] / wk, a = TR_CAT_AIM[k] || 10; return '<div><span>' + k + '</span><div class="xr-tb xr-tba"><i style="width:' + Math.min(100, v / amax * 100).toFixed(0) + '%;background:' + (TR_AREA_COL[k] || '#8fb4ff') + '"></i><u style="left:' + (a / amax * 100).toFixed(0) + '%"></u></div><b>' + v.toFixed(1) + '</b></div>'; }).join('') + '</div></div>';
  const tod = trxTimeOfDay(m.ws);
  p1 += '<div class="xr-sec"><div class="xr-st">How it felt<small>energy 1–5</small></div>' + (tod.some(q => q.n) ? '<div class="xr-sys">' +
    tod.map(q => '<div><span>' + q.k + '</span><div class="xr-tb"><i style="width:' + (q.avg ? q.avg / 5 * 100 : 0).toFixed(0) + '%;background:#e3a92b"></i></div><b>' + (q.avg ? q.avg.toFixed(1) : '–') + '</b></div>').join('') +
    '</div><p class="xr-note">' + tod.map(q => q.k + ' ' + q.n).join(' · ') + ' sessions</p>' : '<p class="xr-p">No energy ratings yet.</p>') + '</div></div></div>';
  const pages = [p1];
  // Page 2: calendar, lifts, sessions.
  let p2 = '<div class="xr-in"><div class="xr-sec" style="margin-top:0"><div class="xr-st">Your sessions<small>' + (m.days.length <= 42 ? 'trained days in blue' : 'each square is a day') + '</small></div>' + trxCalHTML(m) + '</div>';
  const lifts = m.lifts.slice(0, 12);
  p2 += '<div class="xr-sec"><div class="xr-st">Lifts<small>best set · estimated max · change in this period</small></div>' + (lifts.length ? '<table class="xr-t"><thead><tr><th class="l">Lift</th><th>Sessions</th><th>Sets</th><th>Best set</th><th>Est. max</th><th>Change</th></tr></thead><tbody>' +
    lifts.map(L => '<tr><td class="l">' + exEsc(L.n) + '</td><td>' + L.sessions.length + '</td><td>' + L.sets + '</td><td>' + exEsc(trFmtSet(L.best, L.x)) + '</td><td>' + (L.reps ? L.last + ' reps' : L.last ? L.last.toFixed(1) + ' kg' : '–') + '</td><td>' +
      (L.change == null ? '–' : '<span class="xr-sc" style="color:' + (L.change > 0.05 ? '#1d9e6b' : L.change < -0.05 ? '#d3503f' : '#8a919c') + '">' + (L.change > 0 ? '+' : L.change < 0 ? '−' : '') + (L.reps ? Math.abs(Math.round(L.change)) : Math.abs(L.change).toFixed(1)) + '</span>') + '</td></tr>').join('') + '</tbody></table>' : '<p class="xr-p">No lifts logged.</p>') + '</div>';
  p2 += '<div class="xr-sec"><div class="xr-st">Sessions<small>' + (m.ws.length > 14 ? 'latest 14 of ' + m.ws.length : '') + '</small></div>' + (m.ws.length ? '<table class="xr-t"><thead><tr><th class="l">Day</th><th class="l">Session</th><th>Time</th><th>Sets</th><th>Volume</th><th>Energy</th><th>PBs</th></tr></thead><tbody>' +
    m.ws.slice(-14).reverse().map(w => '<tr><td class="l">' + exEsc(EX_DAY[asDate(w.d).getDay()] + ' ' + exShort(asDate(w.d))) + '</td><td class="l">' + exEsc(w.name || 'Workout') + '</td><td>' + exMins(w._st.mins) + '</td><td>' + w._st.sets + '</td><td>' + exTonne(w._st.vol) + '</td><td>' + (w.energy ? w.energy + '/5' : '–') + '</td><td>' + (w._prs.length || '') + '</td></tr>').join('') +
    '</tbody></table>' : '<p class="xr-p">No workouts logged in this period.</p>') + '</div></div>';
  pages.push(p2);
  // Page 3: every session's sets (latest 24).
  const det = m.ws.slice(-24).reverse();
  let p3 = '<div class="xr-in"><div class="xr-sec xr-flow" style="margin-top:0"><div class="xr-st">Every set<small>★ = PB' + (m.ws.length > 24 ? ' · latest 24 sessions' : '') + '</small></div>' +
    (det.length ? det.map(w => trxSessionBlock(w)).join('') : '<p class="xr-p">Nothing logged.</p>') + '</div></div>';
  pages.push(p3);
  const N = pages.length;
  return '<div class="xr">' + pages.map((p, i) => '<section class="xr-pg' + (i === N - 1 ? ' flow' : '') + '">' + (i ? mini((i + 1) + ' / ' + N) : '') + p + '<div class="xr-ft"><span>COACH · ' + exEsc(title) + ' · ' + exEsc(r.label) + '</span><span>' + (i + 1) + ' / ' + N + '</span></div></section>').join('') + '</div>';
}
function trxSessionBlock(w){
  const t = d => d ? trHM(d) : '';
  return '<div class="xr-ses"><div class="xr-ses-h"><b>' + exEsc(w.name || 'Workout') + '</b><span>' + exEsc(EX_DAY[asDate(w.d).getDay()] + ' ' + exShort(asDate(w.d))) + ' · ' + t(w.start) + '–' + t(w.end) + ' · ' + exMins(w._st.mins) + ' · ' + exTonne(w._st.vol) + (w.energy ? ' · energy ' + w.energy + '/5' : '') + '</span></div>' +
    '<table class="xr-t xr-ses-t"><tbody>' + w.ex.map(e => '<tr><td class="l">' + exEsc(e.n) + '</td><td class="l xr-sets">' + exEsc(trxSetsTxt(e)) + '</td></tr>').join('') + '</tbody></table></div>';
}
function trxTimeOfDay(ws){
  const g = [['Morning', 0, 12], ['Afternoon', 12, 17], ['Evening', 17, 24]].map(q => ({k: q[0], lo: q[1], hi: q[2], n: 0, sum: 0, rated: 0}));
  ws.forEach(w => { const h = new Date(w.start || 0).getHours(), q = g.find(x => h >= x.lo && h < x.hi); if(!q) return; q.n++; if(w.energy){ q.sum += Number(w.energy); q.rated++; } });
  return g.map(q => ({k: q.k, n: q.n, avg: q.rated ? q.sum / q.rated : null}));
}
// ONE workout as a report.
function trxOneModel(id){
  const w0 = trLoadW(id); if(!w0) return null;
  const w = trxWorkouts(w0.d, w0.d).find(x => x.id === id) || Object.assign({}, w0, {_st: trWorkoutStats(w0), _prs: []});
  const d = asDate(w.d);
  const r = {kind: 'one', from: d, to: d, end: d, title: 'Workout report', label: (w.name || 'Workout') + ' · ' + EX_DAY[d.getDay()] + ' ' + exShort(d) + ' ' + d.getFullYear(), when: 'One session'};
  return {what: 'train', one: true, r, w, ws: [w], t: trxTotals([w]), lifts: trxLifts([w]), areas: trxAreas([w])};
}
function trxOneHTML(m){
  const w = m.w, t = m.t, made = new Date();
  let cmp = null; try{ cmp = trCompare(w).cmp; }catch(e){}
  let score = null; try{ score = trSessionScore(w, cmp); }catch(e){}
  let h = '<div class="xr-hd xr-hd-t"><div class="xr-hd-glow"></div><div class="xr-brand">COACH</div><div class="xr-h1">' + exEsc(w.name || 'Workout') + '</div><div class="xr-hsub">' +
    exEsc(EX_DAY[asDate(w.d).getDay()] + ' ' + exShort(asDate(w.d)) + ' ' + asDate(w.d).getFullYear()) + ' · ' + trHM(w.start) + '–' + trHM(w.end) + '</div><div class="xr-meta">Workout report<br>Made ' + made.getDate() + ' ' + EX_MON[made.getMonth()] + ' ' + made.getFullYear() + '</div></div><div class="xr-in">';
  h += '<div class="xr-kpis">' + (score && score.score != null ? '<div class="xr-kpi xr-kpi-ring">' + exRing(Math.round(score.score * 10), 72, '#5b8def').replace(/>\d+<\/text>/, '>' + score.score.toFixed(1) + '</text>') + '<div><div class="xr-kl">Session score</div><div class="xr-ks">out of 10</div></div></div>' : '') +
    '<div class="xr-kpi"><div class="xr-kl">Time</div><div class="xr-kv">' + exMins(t.mins) + '</div><div class="xr-ks">' + t.sets + ' sets</div></div>' +
    '<div class="xr-kpi"><div class="xr-kl">Lifted</div><div class="xr-kv">' + exTonne(t.vol) + '</div><div class="xr-ks">kg × reps</div></div>' +
    '<div class="xr-kpi"><div class="xr-kl">New PBs</div><div class="xr-kv">' + t.prs + '</div><div class="xr-ks">' + (w.energy ? 'felt ' + TR_ENERGY[w.energy - 1].toLowerCase() + ' (' + w.energy + '/5)' : 'energy not rated') + '</div></div></div>';
  h += '<div class="xr-sec xr-flow"><div class="xr-st">Every set<small>★ = PB</small></div><table class="xr-t"><thead><tr><th class="l">Exercise</th><th>Set</th><th>Weight</th><th>Reps</th><th>Load</th><th></th></tr></thead><tbody>' +
    w.ex.map(e => { const x = trEx(e.n); return (e.sets || []).map((s, i) => '<tr><td class="l">' + (i ? '' : '<b>' + exEsc(e.n) + '</b>') + '</td><td>' + (s.t === 'w' ? 'W' : s.t === 'd' ? 'D' : s.t === 'f' ? 'F' : i + 1) + '</td><td>' +
      (s.kg != null ? (x.t === 'b' ? '+' : '') + s.kg + ' kg' : (s.km ? s.km + ' km' : '–')) + '</td><td>' + (s.reps != null ? s.reps : s.sec ? exMins(s.sec / 60) : '–') + '</td><td>' + (trxLoad(s) ? Math.round(trxLoad(s)) + ' kg' : '–') + '</td><td>' + (s.pr ? '<span class="xr-sc" style="color:#d9962a">★</span>' : '') + '</td></tr>').join(''); }).join('') +
    '</tbody></table></div>';
  if(cmp && cmp.length) h += '<div class="xr-sec"><div class="xr-st">Compared with last time</div><div class="xr-sys">' + cmp.slice(0, 8).map(c => { const dir = c.k === 'up' ? 1 : c.k === 'down' ? -1 : 0;
    const txt = (c.k === 'new' ? 'first time' : c.k === 'up' ? 'stronger' : c.k === 'down' ? 'down' : 'same') + (c.k !== 'new' && c.dr ? ', ' + (c.dr > 0 ? '+' : '') + c.dr + ' reps' : '');
    return '<div><span>' + exEsc(c.e.n) + '</span><span class="xr-cmp">' + exEsc(txt) + '</span><b style="color:' + (dir > 0 ? '#1d9e6b' : dir < 0 ? '#d3503f' : '#8a919c') + '">' + (dir > 0 ? '▲' : dir < 0 ? '▼' : c.k === 'new' ? '•' : '=') + '</b></div>'; }).join('') + '</div></div>';
  if(w.fuel){ const f = w.fuel; h += '<div class="xr-sec"><div class="xr-st">Before you lifted</div><p class="xr-p">' + (f.none ? 'Empty stomach.' : exEsc((f.items || []).map(i => i.name || i).join(', ') || 'Nothing logged') + (f.ago != null ? ' · ' + exEsc(trFuelWhenTxt(f.ago)) : '')) + '</p></div>'; }
  if(w.missed && w.missed.length) h += '<div class="xr-sec"><div class="xr-st">Missed</div><p class="xr-p">' + w.missed.map(q => exEsc(q.n) + ' (' + (q.all ? 'skipped' : q.sets + ' set' + (q.sets === 1 ? '' : 's')) + (q.why ? ', ' + exEsc(q.why) : '') + ')').join(' · ') + '</p></div>';
  if(w.note) h += '<div class="xr-sec"><div class="xr-st">Note</div><p class="xr-p">' + exEsc(w.note) + '</p></div>';
  h += '</div>';
  return '<div class="xr"><section class="xr-pg flow">' + h + '<div class="xr-ft"><span>COACH · Workout report · ' + exEsc(w.name || '') + '</span><span>1 / 1</span></div></section></div>';
}
function trxCSS(){
  return '.xr-hd-t .xr-hd-glow{background:radial-gradient(60% 140% at 0% 0%,rgba(143,180,255,.32),transparent 60%),radial-gradient(50% 120% at 100% 100%,rgba(127,224,176,.22),transparent 60%);}' +
    '.xr-cell.t-tr{background:#e6eeff;}.xr-cell.t-tr span{color:#3d64d6;font-size:11px;font-weight:800;line-height:1.15;}.xr-gc i.t-tr{background:#5b8def;}' +
    '.xr-d{font-style:normal;font-weight:800;font-size:11px;}.xr-d.up{color:#1d9e6b;}.xr-d.dn{color:#d3503f;}' +
    '.xr-tba{position:relative;overflow:visible;}.xr-tba u{position:absolute;top:-3px;bottom:-3px;width:2px;background:#12151b;opacity:.45;border-radius:1px;}' +
    '.xr-ses{break-inside:avoid;margin-top:14px;}.xr-ses-h{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 10px;margin-bottom:4px;}.xr-ses-h b{font-size:13.5px;font-weight:800;}.xr-ses-h span{font-size:11px;color:var(--mut);font-weight:600;}' +
    '.xr-ses-t td{padding:5px 6px;}.xr-sets{color:#3b414b;white-space:normal !important;}.xr-cmp{color:var(--mut);font-size:11px;font-weight:600;text-align:right;}' +
    '.xr-sys>div:has(.xr-cmp){grid-template-columns:minmax(0,1fr) auto 20px;}';
}

// ---- the training share card ----
async function trxCard(m, cv){
  cv = cv || document.createElement('canvas'); const W = 1080, H = 1350; cv.width = W; cv.height = H; const g = cv.getContext('2d');
  try{ if(document.fonts && document.fonts.load) await Promise.race([Promise.all(['800 60px Manrope', '700 30px Manrope'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 1200))]); }catch(e){}
  const F = (w, s) => w + ' ' + s + 'px Manrope, -apple-system, "Segoe UI", sans-serif';
  const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  g.fillStyle = '#07080b'; g.fillRect(0, 0, W, H);
  let rg = g.createRadialGradient(W - 100, 80, 0, W - 100, 80, 800); rg.addColorStop(0, 'rgba(120,155,255,.34)'); rg.addColorStop(1, 'rgba(120,155,255,0)'); g.fillStyle = rg; g.fillRect(0, 0, W, H);
  rg = g.createRadialGradient(80, H - 100, 0, 80, H - 100, 800); rg.addColorStop(0, 'rgba(127,224,176,.22)'); rg.addColorStop(1, 'rgba(127,224,176,0)'); g.fillStyle = rg; g.fillRect(0, 0, W, H);
  let lg = g.createLinearGradient(80, 0, 330, 0); lg.addColorStop(0, '#c9dbff'); lg.addColorStop(.5, '#8fb4ff'); lg.addColorStop(1, '#7fe0b0');
  g.fillStyle = lg; g.font = F(800, 30); 'COACH'.split('').reduce((x, ch) => { g.fillText(ch, x, 120); return x + g.measureText(ch).width + 9; }, 80);
  g.fillStyle = '#9aa3af'; g.font = F(700, 30); g.textAlign = 'right'; g.fillText(m.one ? 'Workout' : m.r.when, W - 80, 120); g.textAlign = 'left';
  const t = m.t;
  const title = m.one ? (m.w.name || 'Workout') : m.r.kind === 'month' ? EX_MONTH[m.r.from.getMonth()] : m.r.kind === 'week' ? 'Training week' : 'Training';
  g.fillStyle = '#f2f4f7'; g.font = F(800, 76); g.fillText(title.length > 18 ? title.slice(0, 17) + '…' : title, 80, 222);
  g.fillStyle = '#9aa3af'; g.font = F(600, 34); g.fillText(m.one ? EX_DAY[asDate(m.w.d).getDay()] + ' ' + exShort(asDate(m.w.d)) + ' · ' + trHM(m.w.start) + '–' + trHM(m.w.end) : m.r.label, 80, 276);
  // big numbers
  const big = m.one ? [[exTonne(t.vol), 'lifted'], [exMins(t.mins), 'in the gym'], [String(t.sets), 'sets']] : [[String(t.n), 'session' + (t.n === 1 ? '' : 's')], [exTonne(t.vol), 'lifted'], [exMins(t.mins), 'in the gym']];
  big.forEach((b, i) => { const x = 80 + i * 320; g.fillStyle = '#fff'; g.font = F(800, i ? 64 : 92); g.fillText(b[0], x, 430); g.fillStyle = '#8b939e'; g.font = F(700, 26); g.fillText(b[1].toUpperCase(), x, 474); });
  // panel: lifts (one workout) or volume bars (a period)
  const px = 80, py = 540, pw = W - 160, ph = 560; rr(px, py, pw, ph, 36); g.fillStyle = 'rgba(255,255,255,.045)'; g.fill();
  if(m.one){
    g.fillStyle = '#c9ced6'; g.font = F(700, 28); g.fillText('Best sets', px + 40, py + 64);
    m.lifts.slice(0, 6).forEach((L, i) => { const y = py + 130 + i * 72; g.fillStyle = '#e9ecf0'; g.font = F(700, 30); const n = L.n.length > 26 ? L.n.slice(0, 25) + '…' : L.n; g.fillText(n, px + 40, y);
      g.textAlign = 'right'; g.fillStyle = L.best && L.best.pr ? '#f3c969' : '#8fb4ff'; g.font = F(800, 32); g.fillText(trFmtSet(L.best, L.x) + (L.best && L.best.pr ? ' ★' : ''), px + pw - 40, y); g.textAlign = 'left'; });
  } else {
    g.fillStyle = '#c9ced6'; g.font = F(700, 28); g.fillText('Volume', px + 40, py + 64);
    const B = m.buckets.slice(-31), top = Math.max(1, ...B.map(b => b.vol)) * 1.08, bx = px + 40, bw = pw - 80, by = py + 110, bh = ph - 180, slot = bw / Math.max(1, B.length), w1 = Math.min(64, slot * .6);
    B.forEach((b, i) => { const x = bx + slot * i + (slot - w1) / 2;
      if(b.vol > 0){ const h = Math.max(8, bh * b.vol / top); const gr = g.createLinearGradient(0, by + bh - h, 0, by + bh); gr.addColorStop(0, '#a9c3ff'); gr.addColorStop(1, '#5b7ff0'); rr(x, by + bh - h, w1, h, Math.min(12, w1 / 2)); g.fillStyle = gr; g.fill(); }
      else { rr(x, by + bh - 8, w1, 8, 4); g.fillStyle = 'rgba(255,255,255,.08)'; g.fill(); }
      if(B.length <= 8){ g.fillStyle = '#8b939e'; g.font = F(700, 24); g.textAlign = 'center'; g.fillText(b.label, x + w1 / 2, by + bh + 40); g.textAlign = 'left'; } });
  }
  const foot = [[String(t.prs), 'new PB' + (t.prs === 1 ? '' : 's')], [t.energy ? t.energy.toFixed(1) : '–', 'energy / 5'], [m.one ? String(m.w.ex.length) : String(m.lifts.length), m.one ? 'exercises' : 'lifts']];
  const sw = (W - 160) / 3;
  foot.forEach((s, i) => { const x = 80 + sw * i; if(i){ g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(x, 1150, 2, 90); }
    g.fillStyle = '#f2f4f7'; g.font = F(800, 52); g.fillText(s[0], x + (i ? 30 : 0), 1204); g.fillStyle = '#8b939e'; g.font = F(600, 24); g.fillText(s[1], x + (i ? 30 : 0), 1240); });
  g.fillStyle = '#5c636e'; g.font = F(600, 22); g.fillText('Made with COACH', 80, H - 50);
  return cv;
}
// ---- training spreadsheets ----
function trxSetsCSV(m){
  const rows = [['date','start','workout','exercise','area','set','type','kg','reps','km','minutes','load_kg','pb','pb_kind','energy']];
  m.ws.forEach(w => w.ex.forEach(e => (e.sets || []).forEach((s, i) => rows.push([w.d, trHM(w.start), w.name || '', e.n, trCatOf(e.n) || '', i + 1, s.t === 'w' ? 'warm-up' : s.t === 'd' ? 'drop' : s.t === 'f' ? 'failure' : 'normal',
    s.kg != null ? s.kg : '', s.reps != null ? s.reps : '', s.km != null ? s.km : '', s.sec ? +(s.sec / 60).toFixed(2) : '', trxLoad(s) ? Math.round(trxLoad(s)) : '', s.pr ? 1 : '', s.pk || '', w.energy || '']))));
  return exCSV(rows);
}
function trxSessionsCSV(m){
  const rows = [['date','start','finish','minutes','workout','exercises','sets','volume_kg','pbs','energy','gym']];
  m.ws.forEach(w => rows.push([w.d, trHM(w.start), trHM(w.end), w._st.mins, w.name || '', w.ex.map(e => e.n).join(' | '), w._st.sets, w._st.vol, w._prs.length, w.energy || '', w.gym || '']));
  return exCSV(rows);
}
function trxFileBase(m){ return m.one ? 'COACH-workout-' + m.w.d + '-' + String(m.w.name || 'workout').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : exFileBase(m).replace('COACH-', 'COACH-training-'); }

// ---- Insights: Training ----
function insTrainHTML(){
  const days = TRX.range, to = parseYMD(todayYMD()), from = exAdd(to, -(days - 1));
  const r = {kind: 'ins', from, to, end: to, title: '', label: ''};
  const m = trxModel(Object.assign(r, {kind: 'x'}));
  const prev = trxTotals(trxWorkouts(ymd(exAdd(from, -days)), ymd(exAdd(from, -1))));
  const t = m.t, wks = days / 7;
  const seg = '<div class="tabs ins-tr-rng">' + [[28, '4 weeks'], [91, '3 months'], [365, 'Year']].map(q => '<button class="tab' + (q[0] === days ? ' active' : '') + '" data-trr="' + q[0] + '">' + q[1] + '</button>').join('') + '</div>';
  if(!trIdx().length) return seg + '<div class="it-empty"><b>No workouts yet</b><span>Finish a session in Train and your training insights show here.</span></div>';
  const d = (a, b, f) => !b ? '<small>&nbsp;</small>' : '<small class="' + (a >= b ? 'up' : 'dn') + '">' + (a >= b ? '▲ ' : '▼ ') + f(Math.abs(a - b)) + '</small>';
  let h = seg + '<div class="it-strip">' +
    '<div><b>' + t.n + '</b><span>sessions</span>' + d(t.n, prev.n, n => n) + '</div>' +
    '<div><b>' + exMins(t.mins) + '</b><span>in the gym</span>' + d(t.mins, prev.mins, exMins) + '</div>' +
    '<div><b>' + exTonne(t.vol) + '</b><span>lifted</span>' + d(t.vol, prev.vol, exTonne) + '</div>' +
    '<div><b>' + t.prs + '</b><span>PBs</span>' + d(t.prs, prev.prs, n => n) + '</div></div>';
  // Consistency: sessions a week against the 3–5 aim.
  const wkB = []; for(let i = Math.ceil(wks) - 1; i >= 0; i--){ const s = exAdd(exMonday(to), -7 * i), e = exAdd(s, 6); wkB.push({s, n: m.ws.filter(w => w.d >= ymd(s) && w.d <= ymd(e)).length, vol: m.ws.filter(w => w.d >= ymd(s) && w.d <= ymd(e)).reduce((a, w) => a + w._st.vol, 0)}); }
  // v200: a week you planned is judged against your plan; others against 3.
  wkB.forEach(w => { let p = 0; try{ p = planCount(ymd(w.s)); }catch(e){} w.aim = p || 3; w.pl = !!p; });
  const shownW = wkB.slice(-26), inAim = shownW.filter(w => w.n >= w.aim).length, cmax = Math.max(5, ...shownW.map(w => Math.max(w.n, w.aim)));
  h += '<div class="c2-sh it-sh"><h2>Consistency</h2><span>' + inAim + ' of ' + shownW.length + ' weeks at 3+</span></div><div class="it-card"><div class="it-cons">' +
    '<i class="it-aim" style="bottom:calc(18px + ' + (3 / cmax) + ' * (100% - 18px))"><em>aim 3</em></i>' +
    shownW.map((w, i) => '<div class="it-col' + (i === shownW.length - 1 ? ' now' : '') + '">' + (w.pl ? '<u class="it-plan" style="bottom:calc(18px + ' + (w.aim / cmax) + ' * (100% - 18px))"></u>' : '') + '<i style="height:' + Math.max(4, w.n / cmax * 100) + '%" class="' + (w.n >= w.aim ? 'ok' : w.n ? 'lo' : 'no') + '"></i><b>' + (w.n || '') + '</b></div>').join('') + '</div>' +
    '<div class="it-foot"><span>' + (shownW.length > 9 ? exShort(shownW[0].s) : 'Week of ' + exShort(shownW[0].s)) + '</span><span>this week</span></div></div>';
  // Volume trend.
  const vmax = Math.max(1, ...shownW.map(w => w.vol)), half = Math.floor(shownW.length / 2), a1 = shownW.slice(0, half).reduce((a, w) => a + w.vol, 0) / Math.max(1, half), a2 = shownW.slice(half).reduce((a, w) => a + w.vol, 0) / Math.max(1, shownW.length - half);
  const pts = shownW.map((w, i) => (i / Math.max(1, shownW.length - 1) * 100).toFixed(1) + ',' + (56 - w.vol / vmax * 50).toFixed(1)).join(' ');
  h += '<div class="c2-sh it-sh"><h2>Volume</h2><span>' + (a1 ? (a2 >= a1 ? '▲ ' : '▼ ') + Math.abs(Math.round((a2 - a1) / a1 * 100)) + '% vs the first half' : exTonne(t.vol)) + '</span></div><div class="it-card"><svg class="it-spark" viewBox="0 0 100 60" preserveAspectRatio="none"><defs><linearGradient id="itv" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#8fb4ff" stop-opacity=".45"/><stop offset="1" stop-color="#8fb4ff" stop-opacity="0"/></linearGradient></defs>' +
    '<polygon points="0,60 ' + pts + ' 100,60" fill="url(#itv)"/><polyline points="' + pts + '" fill="none" stroke="#8fb4ff" stroke-width="2.2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg><div class="it-foot"><span>' + exTonne(Math.round(a2 || 0)) + ' a week lately</span><span>best week ' + exTonne(vmax) + '</span></div></div>';
  // Getting stronger / slipping.
  const moved = m.lifts.filter(L => L.pct != null && L.sessions.length >= 2), up = moved.filter(L => L.pct > 0.5).sort((a, b) => b.pct - a.pct).slice(0, 5), dn = moved.filter(L => L.pct < -3).sort((a, b) => a.pct - b.pct).slice(0, 3);
  h += '<div class="c2-sh it-sh"><h2>Getting stronger</h2><span>est. max, first → latest</span></div><div class="it-card it-list">' + (up.length ? up.map(L => '<button class="it-row" data-exo="' + esc(L.n) + '">' + trThumb(L.n) + '<span><b>' + esc(L.n) + '</b><small>' + (L.reps ? L.first + ' → ' + L.last + ' reps' : L.first.toFixed(1) + ' → ' + L.last.toFixed(1) + ' kg') + ' · ' + L.sessions.length + ' sessions</small></span><em class="up">+' + (L.reps ? Math.round(L.change) : L.change.toFixed(1)) + '</em></button>').join('')
    : '<div class="it-none">Do a lift twice in this time and its progress shows here.</div>') + '</div>';
  if(dn.length) h += '<div class="c2-sh it-sh"><h2>Slipping</h2><span>worth a look</span></div><div class="it-card it-list">' + dn.map(L => '<button class="it-row" data-exo="' + esc(L.n) + '">' + trThumb(L.n) + '<span><b>' + esc(L.n) + '</b><small>' + (L.reps ? L.first + ' → ' + L.last + ' reps' : L.first.toFixed(1) + ' → ' + L.last.toFixed(1) + ' kg') + '</small></span><em class="dn">' + (L.reps ? Math.round(L.change) : L.change.toFixed(1)) + '</em></button>').join('') + '</div>';
  // Balance: sets a week per area against the aim.
  const amax = Math.max(20, ...Object.keys(m.areas).map(k => m.areas[k] / wks));
  h += '<div class="c2-sh it-sh"><h2>Balance</h2><span>sets a week · line = aim</span></div><div class="it-card it-areas">' + Object.keys(m.areas).map(k => { const v = m.areas[k] / wks, a = TR_CAT_AIM[k] || 10;
    return '<div class="it-ar"><span>' + k + '</span><div class="it-tr"><i style="width:' + Math.min(100, v / amax * 100).toFixed(1) + '%;background:' + (TR_AREA_COL[k] || '#8fb4ff') + '"></i><u style="left:' + (a / amax * 100).toFixed(1) + '%"></u></div><b class="' + (v >= a ? 'ok' : '') + '">' + v.toFixed(1) + '</b></div>'; }).join('') + '</div>';
  // Energy: by time of day, and fuel.
  const tod = trxTimeOfDay(m.ws);
  h += '<div class="c2-sh it-sh"><h2>Energy</h2><span>' + (t.energy ? t.energy.toFixed(1) + ' of 5 on average' : 'rate sessions when you finish') + '</span></div><div class="it-card"><div class="it-tod">' +
    tod.map(q => '<div><b>' + (q.avg ? q.avg.toFixed(1) : '–') + '</b><span>' + q.k + '</span><small>' + q.n + ' session' + (q.n === 1 ? '' : 's') + '</small></div>').join('') + '</div>' +
    // v202: one answer everywhere: Your formula (same as the Train card), not the older fuel-log grouping.
    (() => { let R = null; try{ R = fuelFormula(); }catch(e){} const b = R ? R.factors.filter(f => f.best && f.lift >= 0.05).sort((x, y) => y.lift - x.lift).slice(0, 2) : [];
      return b.length ? '<div class="it-fuel">Best sessions: ' + b.map(f => '<b>' + esc(f.best.k) + '</b> ' + esc(f.name.toLowerCase())).join(', ') + (R.ready ? '' : ' (early read)') + '.</div>' : ''; })() + '</div>';
  // Recent PBs.
  const prs = []; m.ws.slice().reverse().forEach(w => w._prs.forEach(p => prs.push({w, p})));
  h += '<div class="c2-sh it-sh"><h2>Recent PBs</h2><span>' + prs.length + ' in this time</span></div><div class="it-card it-list">' + (prs.length ? prs.slice(0, 6).map(q => '<div class="it-row"><span class="it-star">★</span><span><b>' + esc(q.p.n) + '</b><small>' + esc(EX_DAY[asDate(q.w.d).getDay()] + ' ' + exShort(asDate(q.w.d))) + ' · ' + (q.p.s.pk === 'kg' ? 'heaviest ever' : q.p.s.pk === 'reps' ? 'most reps' : 'most load in a set') + '</small></span><em class="pb">' + esc(trFmtSet(q.p.s, trEx(q.p.n))) + '</em></div>').join('')
    : '<div class="it-none">No new PBs in this time yet.</div>') + '</div>';
  h += '<button class="ex-cta it-exp" id="it-export"><i class="ex-ic">' + EX_I.out + '</i><span><b>Export training</b><small>Report, share card or spreadsheet</small></span><em>' + EX_I.next + '</em></button>';
  return h;
}
function insWire(){
  const data = document.getElementById('view-data'); if(!data) return;
  if(!document.getElementById('ins-seg')){
    const seg = document.createElement('div'); seg.id = 'ins-seg'; seg.className = 'tabs ins-seg';
    seg.innerHTML = '<button class="tab active" data-ins="food">Food</button><button class="tab" data-ins="train">Training</button>';
    const cta = document.getElementById('ex-cta'); data.insertBefore(seg, cta ? cta.nextSibling : data.firstChild);
    const box = document.createElement('div'); box.id = 'ins-train'; data.insertBefore(box, seg.nextSibling);
    seg.querySelectorAll('[data-ins]').forEach(b => b.onclick = () => { try{ tick(); }catch(e){} insShow(b.dataset.ins); });
  }
}
function insShow(which){
  insWire();
  const data = document.getElementById('view-data'), seg = document.getElementById('ins-seg');
  data.classList.toggle('ins-tr', which === 'train');
  seg.querySelectorAll('[data-ins]').forEach(b => b.classList.toggle('active', b.dataset.ins === which));
  if(which === 'train') insTrainRender();
}
function insTrainRender(){
  const box = document.getElementById('ins-train'); if(!box) return;
  try{ box.innerHTML = insTrainHTML(); }catch(e){ box.innerHTML = '<div class="it-empty"><b>Couldn’t work this out</b><span>' + esc(e.message) + '</span></div>'; return; }
  box.querySelectorAll('[data-trr]').forEach(b => b.onclick = () => { try{ tick(); }catch(e){} TRX.range = Number(b.dataset.trr); insTrainRender(); });
  box.querySelectorAll('[data-exo]').forEach(b => b.onclick = () => { try{ trOpenExercise(b.dataset.exo); }catch(e){} });
  const ex = box.querySelector('#it-export'); if(ex) ex.onclick = () => exOpen({what: 'train', kind: TRX.range > 100 ? 'all' : TRX.range > 30 ? '90' : 'month'});
}
// Redraw Training insights when the Insights tab is drawn.
(function(){ try{ const _rd = renderData; renderData = function(){ const r = _rd.apply(this, arguments); try{ insWire(); if(document.getElementById('view-data').classList.contains('ins-tr')) insTrainRender(); }catch(e){} return r; }; }catch(e){} })();
try{ insWire(); }catch(e){}
