/* ============================ Logbook (v248) ============================
   Everything COACH has ever recorded, in one place. Four pages:
     Year      every day as a square, coloured by one measure; months, records
     Days      a table of every day (computer)
     Sessions  a table of every workout (computer; the phone has Train > History)
     Foods     what you eat most: times, usual portion, share of your calories
   On the computer it's a screen of its own (#view-log, 71-computer.js); on the phone it's
   a page opened from Insights > Your record. Nothing new is saved.
========================================================================== */
const LB = {tab: 'year', year: new Date().getFullYear(), m: 'score', pick: null, sort: {days: ['d', 1], sess: ['s', 1], foods: ['n', 1]}, q: '', span: 90, n: 60};
const LB_M = {
  score: {n: 'Day score', c: '127,224,176', u: '', f: x => x.score, lo: 40, hi: 90, say: v => Math.round(v) + ' of 100'},
  kcal: {n: 'Calories', c: '127,224,176', f: x => x.kcal && x.tk ? Math.max(0, 100 - Math.abs(x.kcal - x.tk) / x.tk * 250) : null, lo: 0, hi: 95, raw: x => x.kcal, say: v => fmtK(v) + ' kcal'},
  protein: {n: 'Protein', c: '196,155,255', f: x => x.kcal && x.tp ? Math.min(100, x.p / x.tp * 100) : null, lo: 40, hi: 100, raw: x => x.p, say: v => Math.round(v) + ' g'},
  quality: {n: 'Food quality', c: '243,201,105', f: x => x.q, lo: 45, hi: 90, say: v => Math.round(v) + ' of 100'},
  water: {n: 'Hydration', c: '95,180,234', f: x => x.hy, lo: 30, hi: 100, raw: x => x.ml / 1000, say: v => v.toFixed(1) + ' L'},
  train: {n: 'Training', c: '143,180,255', f: x => x.w.length ? 100 : null, lo: 0, hi: 100, raw: x => x.w.reduce((s, w) => s + (w.v || 0), 0), say: v => fmtK(v) + ' kg'}
};
const lbWork = nxMemo(() => { const m = {}; trIdx().forEach(w => { (m[w.d] = m[w.d] || []).push(w); }); return m; });
const lbKg = nxMemo(() => { const m = {}; loadWeightLog().forEach(w => { m[w.date] = w.kg; }); return m; });
// One day's figures, all from the same rules the rest of COACH uses. Kept until that day changes.
const LB_DAY = new Map();
function lbDay(ds){
  const d = parseYMD(ds), raw = CS.getItem(dkey(d)), w = lbWork()[ds] || [], kg = lbKg()[ds] || null, wml = waterMl(d);
  const k = (raw ? raw.length + raw.slice(-60) : '') + '|' + scoreEpoch + '|' + fillEpoch + '|' + wml + '|' + (CS.getItem(snapKey(d)) || '') + '|' + w.length + '|' + kg, hit = LB_DAY.get(ds);
  if(hit && hit.k === k && hit.raw === raw) return hit.v;
  const es = raw ? loadEntriesRO(d) : [], sum = f => es.reduce((s, e) => s + (Number(e[f]) || 0), 0), v = {d: ds, w, kg, kcal: sum('kcal'), p: sum('protein'), c: sum('carbs'), f: sum('fat'), n: es.length, ml: 0, hy: null, score: null, q: null, tk: 0, tp: 0};
  if(v.kcal){ const s = dayScoreParts(ds); v.score = s.score; v.q = s.verdict.healthKnown ? s.verdict.health : null; v.tk = s.verdict.targets.kcal; v.tp = s.verdict.targets.protein; v.cal = s.verdict.cal; v.pro = s.verdict.protein;
    v.fib = es.reduce((a, e) => a + (Number((e.micros || {}).fiber) || 0), 0); }
  if(v.kcal || wml){ const h = hydDay(d); if(h.any){ v.hy = h.pct; v.ml = h.total; } }
  LB_DAY.set(ds, {k, raw, v}); return v;
}
const lbDates = nxMemo(() => {     // every date with anything on it, oldest first
  const s = new Set(); CS.keys().forEach(k => { const m = /^(?:calorielog|caloriewater):(\d{4}-\d\d-\d\d)$/.exec(k); if(m && (m[0].charCodeAt(7) !== 108 || CS.getItem(k) !== '[]')) s.add(m[1]); });
  Object.keys(lbWork()).forEach(d => s.add(d)); Object.keys(lbKg()).forEach(d => s.add(d)); const T = todayYMD();
  return Array.from(s).filter(d => d <= T).sort();
});
const lbNice = (ds, o) => parseYMD(ds).toLocaleDateString('en-GB', o || {weekday: 'short', day: 'numeric', month: 'short'});

/* ---------- Year ---------- */
function lbCell(x, M){
  const v = x && M.f(x); if(v == null) return '';
  return 'background:rgba(' + M.c + ',' + (.16 + .84 * Math.pow(Math.max(0, Math.min(1, (v - M.lo) / (M.hi - M.lo))), 1.35)).toFixed(2) + ')';
}
function lbPeek(ds){
  if(!ds) return '<span class="lb-pk0">Pick a day to see it</span>';
  const x = lbDay(ds), bits = [];
  if(x.kcal) bits.push('<b>' + fmtK(x.kcal) + '</b> kcal', '<b>' + Math.round(x.p) + '</b> g protein'); if(x.score != null) bits.push('score <b>' + x.score + '</b>');
  if(x.ml) bits.push('<b>' + (x.ml / 1000).toFixed(1) + '</b> L'); x.w.forEach(w => bits.push('<b>' + esc(w.n) + '</b>')); if(x.kg) bits.push('<b>' + x.kg + '</b> kg');
  return '<span class="lb-pkd">' + lbNice(ds, {weekday: 'long', day: 'numeric', month: 'long'}) + '</span><span class="lb-pkb">' + (bits.join('<i></i>') || 'Nothing logged') + '</span><button type="button" data-lbgo="' + ds + '">Open day</button>';
}
function lbYear(){
  const Y = LB.year, all = lbDates(), first = all.length ? Number(all[0].slice(0, 4)) : Y, T = todayYMD(), M = LB_M[LB.m];
  const mine = all.filter(d => d.slice(0, 4) === String(Y)).map(lbDay), food = mine.filter(x => x.kcal), avg = (a, f) => { const b = a.map(f).filter(v => v != null); return b.length ? b.reduce((s, v) => s + v, 0) / b.length : null; };
  const ws = [].concat(...mine.map(x => x.w)), vol = ws.reduce((s, w) => s + (w.v || 0), 0), kgs = mine.filter(x => x.kg), dk = kgs.length > 1 ? kgs[kgs.length - 1].kg - kgs[0].kg : null;
  const st = (n, l) => '<div><b>' + n + '</b><span>' + l + '</span></div>';
  let h = '<div class="lb-yh"><button type="button" data-lby="-1" aria-label="Year before"' + (Y <= first ? ' disabled' : '') + '>\u2039</button><h2>' + Y + '</h2><button type="button" data-lby="1" aria-label="Year after"' + (Y >= new Date().getFullYear() ? ' disabled' : '') + '>\u203a</button></div>' +
    '<div class="lb-st">' + st(food.length, 'days logged') + st(ws.length, 'sessions') + st(vol >= 1e4 ? (vol / 1000).toFixed(vol >= 1e5 ? 0 : 1) + '<small>t</small>' : fmtK(vol) + '<small>kg</small>', 'lifted') + st(avg(food, x => x.score) == null ? '\u2013' : Math.round(avg(food, x => x.score)), 'average score') + (dk == null ? '' : st((dk >= 0 ? '+' : '\u2212') + Math.abs(dk).toFixed(1) + '<small>kg</small>', 'bodyweight')) + '</div>' +
    '<div class="lb-ms" role="group" aria-label="Colour the days by">' + Object.keys(LB_M).map(k => '<button type="button" data-lbm="' + k + '"' + (k === LB.m ? ' class="on" aria-pressed="true"' : '') + ' style="--c:rgb(' + LB_M[k].c + ')">' + LB_M[k].n + '</button>').join('') + '</div>' +
    '<div class="lb-pk" id="lb-pk">' + lbPeek(LB.pick) + '</div><div class="lb-yr">';
  // Starts at the first month this measure has anything in; this year stops at this month (never fewer than four, so a new year isn't one lonely square).
  const f0 = mine.find(x => M.f(x) != null), m0 = f0 ? Number(f0.d.slice(5, 7)) - 1 : 0, m1 = Y < new Date().getFullYear() ? 11 : Math.min(11, Math.max(new Date().getMonth(), m0 + 3));
  for(let m = Math.min(m0, Math.max(0, m1 - 3)); m <= m1; m++){
    const a = new Date(Y, m, 1), n = new Date(Y, m + 1, 0).getDate(), pad = (a.getDay() + 6) % 7, mk = Y + '-' + String(m + 1).padStart(2, '0'), xs = mine.filter(x => x.d.slice(0, 7) === mk);
    const v = LB.m === 'train' ? (xs.reduce((s, x) => s + x.w.length, 0) || null) : avg(xs.filter(x => M.f(x) != null), M.raw || M.f);
    h += '<section class="lb-mo' + (mk + '-01' > T ? ' fut' : '') + '"><h3>' + a.toLocaleDateString('en-GB', {month: 'long'}) + '<span>' + (v == null ? '' : LB.m === 'train' ? v + (v === 1 ? ' session' : ' sessions') : M.say(v)) + '</span></h3><div class="lb-g">' + '<u></u>'.repeat(pad);
    for(let i = 1; i <= n; i++){ const ds = mk + '-' + String(i).padStart(2, '0'); if(ds > T){ h += '<i></i>'; continue; }
      const x = xs.find(q => q.d === ds), css = lbCell(x, M);
      h += '<button type="button" data-lbd="' + ds + '" aria-label="' + lbNice(ds) + (css ? '' : ', nothing') + '" class="' + (css ? 'v' : '') + (ds === LB.pick ? ' on' : '') + (ds === T ? ' t' : '') + '" style="' + css + '"></button>'; }
    h += '</div></section>';
  }
  h += '</div><div class="lb-key"><span>Further off</span>' + [.16, .36, .58, .8, 1].map(o => '<i style="background:rgba(' + M.c + ',' + o + ')"></i>').join('') + '<span>On target</span></div>';
  if(LB.m === 'train') h = h.replace('Further off', '').replace('On target', 'trained').replace(/<i style="background:rgba\([^)]*,0?\.\d+\)"><\/i>/g, '');
  // records
  const best = food.filter(x => x.score != null).sort((a, b) => b.score - a.score || (a.d < b.d ? 1 : -1))[0], big = ws.slice().sort((a, b) => (b.v || 0) - (a.v || 0))[0];
  let run = 0, top = 0, end = '', prev = null; food.forEach(x => { run = prev && ymd(addDays(parseYMD(prev), 1)) === x.d ? run + 1 : 1; prev = x.d; if(run > top){ top = run; end = x.d; } });
  const wk = {}; food.forEach(x => { if(x.score == null) return; const k = planMon(parseYMD(x.d)); (wk[k] = wk[k] || []).push(x.score); });
  const bw = Object.keys(wk).filter(k => wk[k].length >= 5).map(k => [k, wk[k].reduce((a, b) => a + b, 0) / wk[k].length]).sort((a, b) => b[1] - a[1])[0];
  const rec = (l, v, s, go) => '<button type="button" ' + go + '><small>' + l + '</small><b>' + v + '</b><span>' + s + '</span></button>', R = [];
  if(best) R.push(rec('Best day', best.score + ' of 100', lbNice(best.d), 'data-lbgo="' + best.d + '"'));
  if(bw) R.push(rec('Best week', Math.round(bw[1]) + ' average', 'week of ' + lbNice(bw[0], {day: 'numeric', month: 'short'}), 'data-lbgo="' + bw[0] + '"'));
  if(top > 1) R.push(rec('Longest run logged', top + ' days', 'to ' + lbNice(end, {day: 'numeric', month: 'short'}), 'data-lbgo="' + end + '"'));
  if(big && big.v) R.push(rec('Biggest session', fmtK(big.v) + ' kg', esc(big.n) + ', ' + lbNice(big.d, {day: 'numeric', month: 'short'}), 'data-lbw="' + big.id + '"'));
  if(R.length) h += '<h3 class="lb-rh">Your bests in ' + Y + '</h3><div class="lb-rec">' + R.join('') + '</div>';
  return h;
}

/* ---------- tables ---------- */
const lbDot = (ok) => ok == null ? '' : '<i class="lb-dot ' + (ok ? 'y' : 'n') + '"></i>';
const LB_COL = {
  days: [['d', 'Day', x => x.d, x => '<b>' + lbNice(x.d, {weekday: 'short', day: 'numeric', month: 'short', year: x.d.slice(0, 4) === todayYMD().slice(0, 4) ? undefined : '2-digit'}) + '</b>'], ['score', 'Score', x => x.score, x => x.score == null ? '' : '<span class="lb-sc" style="' + lbCell(x, LB_M.score) + '">' + x.score + '</span>'],
    ['kcal', 'Calories', x => x.kcal || null, x => x.kcal ? lbDot(x.cal) + fmtK(x.kcal) : ''], ['p', 'Protein', x => x.kcal ? x.p : null, x => x.kcal ? lbDot(x.pro) + Math.round(x.p) + ' g' : ''], ['c', 'Carbs', x => x.kcal ? x.c : null, x => x.kcal ? Math.round(x.c) + ' g' : ''], ['f', 'Fat', x => x.kcal ? x.f : null, x => x.kcal ? Math.round(x.f) + ' g' : ''],
    ['fib', 'Fibre', x => x.fib || null, x => x.fib ? Math.round(x.fib) + ' g' : ''], ['ml', 'Drinks', x => x.ml || null, x => x.ml ? (x.ml / 1000).toFixed(1) + ' L' : ''], ['kg', 'Weight', x => x.kg, x => x.kg ? x.kg.toFixed(1) + ' kg' : ''], ['w', 'Session', x => x.w.length ? x.w[0].n : null, x => x.w.map(w => '<button type="button" class="lb-chip" data-lbw="' + w.id + '">' + esc(w.n) + '</button>').join('')]],
  sess: [['s', 'Day', x => x.s, x => '<b>' + lbNice(x.d, {weekday: 'short', day: 'numeric', month: 'short', year: x.d.slice(0, 4) === todayYMD().slice(0, 4) ? undefined : '2-digit'}) + '</b>'], ['n', 'Session', x => x.n, x => esc(x.n)], ['m', 'Time', x => x.m, x => trDur(x.m)], ['k', 'Sets', x => x.k, x => x.k], ['v', 'Lifted', x => x.v, x => fmtK(x.v) + ' kg'], ['pr', 'Bests', x => x.pr || null, x => x.pr ? '<span class="lb-pr">' + x.pr + '</span>' : ''], ['en', 'Energy', x => x.en || null, x => x.en ? '<span class="lb-en">' + [1, 2, 3, 4, 5].map(i => '<i' + (i <= x.en ? ' class="on"' : '') + '></i>').join('') + '</span>' : '']],
  foods: [['name', 'Food', x => x.name.toLowerCase(), x => '<span class="lb-fn"><b>' + esc(shownName(x.name, x.e)) + '</b><small>' + esc(brandLine(x.name, x.e)) + '</small></span>'], ['n', 'Times', x => x.n, x => x.n], ['g', 'Usual amount', x => x.g, x => x.g ? Math.round(x.g) + (x.e.basis === 'ml' ? ' ml' : ' g') : ''], ['k', 'Each time', x => x.kcal / x.n, x => fmtK(x.kcal / x.n) + ' kcal'], ['p', 'Protein each', x => x.p / x.n, x => Math.round(x.p / x.n) + ' g'], ['share', 'Share', x => x.kcal, (x, t) => '<span class="lb-bar"><i style="width:' + Math.min(100, x.kcal / t.top * 100).toFixed(1) + '%"></i></span>' + (x.kcal / t.all * 100).toFixed(1) + '%'], ['last', 'Last had', x => x.last, x => lbNice(x.last, {day: 'numeric', month: 'short'})]]
};
const trDur = m => m >= 60 ? Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') : m + ' min';
const lbSess = nxMemo(() => trIdx().map(ix => { const w = trLoadW(ix.id); return Object.assign({}, ix, {pr: w ? w.ex.reduce((s, e) => s + e.sets.filter(q => q.pr).length, 0) : 0}); }));
function lbFoods(){
  const from = LB.span ? ymd(addDays(new Date(), -LB.span)) : '', m = {};
  lbDates().filter(d => d >= from).forEach(d => loadEntriesRO(parseYMD(d)).forEach(e => { if(e.supp || !e.name) return; const x = m[e.name] = m[e.name] || {name: e.name, n: 0, kcal: 0, p: 0, gs: 0, e}; x.n++; x.kcal += Number(e.kcal) || 0; x.p += Number(e.protein) || 0; x.gs += Number(e.grams) || 0; x.last = d; x.e = e; }));
  return Object.values(m).map(x => Object.assign(x, {g: x.gs / x.n}));
}
function lbRows(){
  const q = LB.q.trim().toLowerCase(), t = LB.tab, from = LB.span ? ymd(addDays(new Date(), -LB.span)) : '';
  let r = t === 'days' ? lbDates().filter(d => d >= from).map(lbDay) : t === 'sess' ? lbSess().filter(x => x.d >= from) : lbFoods();
  const T = t === 'foods' ? {all: r.reduce((s, x) => s + x.kcal, 0) || 1, top: Math.max(1, ...r.map(x => x.kcal))} : null;
  if(q) r = r.filter(x => t === 'foods' ? x.name.toLowerCase().includes(q) : t === 'sess' ? (x.n + ' ' + (x.x || []).join(' ')).toLowerCase().includes(q) : x.w.some(w => w.n.toLowerCase().includes(q)) || loadEntriesRO(parseYMD(x.d)).some(e => String(e.name).toLowerCase().includes(q)));
  const [k, desc] = LB.sort[t], f = LB_COL[t].find(c => c[0] === k)[2];
  r.sort((a, b) => { const x = f(a), y = f(b); if(x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1; return (x < y ? -1 : x > y ? 1 : 0) * (desc ? -1 : 1); });
  return {r, T};
}
function lbTableHTML(){
  const t = LB.tab, {r, T} = lbRows(), C = LB_COL[t], S = LB.sort[t], a = f => { const b = r.map(f).filter(x => x != null && x > 0); return b.length ? b.reduce((s, x) => s + x, 0) / b.length : 0; };
  const sum = t === 'days' ? ['<b>' + r.length + '</b> days', a(x => x.kcal) ? '<b>' + fmtK(a(x => x.kcal)) + '</b> kcal average' : '', a(x => x.kcal ? x.p : 0) ? '<b>' + Math.round(a(x => x.kcal ? x.p : 0)) + '</b> g protein average' : ''] :
    t === 'sess' ? ['<b>' + r.length + '</b> sessions', '<b>' + fmtK(r.reduce((s, x) => s + (x.v || 0), 0)) + '</b> kg lifted', r.length ? '<b>' + trDur(Math.round(a(x => x.m))) + '</b> average' : ''] : ['<b>' + r.length + '</b> foods', r.length ? 'your top 5 are <b>' + Math.round(r.slice().sort((x, y) => y.kcal - x.kcal).slice(0, 5).reduce((s, x) => s + x.kcal, 0) / T.all * 100) + '%</b> of your calories' : ''];
  return '<div class="lb-sum">' + sum.filter(Boolean).map(x => '<span>' + x + '</span>').join('') + '</div>' + (r.length ? '<div class="lb-tw"><table class="lb-t ' + t + '"><thead><tr>' + C.map(c => '<th class="c-' + c[0] + '" aria-sort="' + (S[0] === c[0] ? (S[1] ? 'descending' : 'ascending') : 'none') + '"><button type="button" data-lbs="' + c[0] + '">' + c[1] + '</button></th>').join('') + '</tr></thead><tbody>' +
    r.slice(0, LB.n).map(x => '<tr tabindex="0" ' + (t === 'days' ? 'data-lbgo="' + x.d + '"' : t === 'sess' ? 'data-lbw="' + x.id + '"' : 'data-lbf="' + esc(x.name) + '"') + '>' + C.map(c => '<td class="c-' + c[0] + '">' + (c[3](x, T) || '<em>\u2013</em>') + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>' + (r.length > LB.n ? '<button type="button" class="lb-more" data-lbmore>Show more</button>' : '') : '<p class="lb-none">' + (LB.q ? 'Nothing matches \u201c' + esc(LB.q) + '\u201d. Try a shorter word.' : 'Nothing here yet.') + '</p>');
}

/* ---------- the page ---------- */
const lbTabs = () => (typeof isPC === 'function' && isPC()) ? [['year', 'Year'], ['days', 'Days'], ['sess', 'Sessions'], ['foods', 'Foods']] : [['year', 'Year'], ['foods', 'Foods']];
function lbBox(){ return document.getElementById('lb-body'); }
function lbDraw(){
  const b = lbBox(); if(!b) return;
  if(!lbTabs().some(x => x[0] === LB.tab)) LB.tab = 'year';
  const t = LB.tab, ph = {days: 'Find a food or session', sess: 'Find a session or exercise', foods: 'Find a food'}[t];
  b.innerHTML = '<div class="lb-top"><div class="tabs lb-tabs">' + lbTabs().map(x => '<button type="button" class="tab' + (x[0] === t ? ' active' : '') + '" data-lbt="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>' +
    (t === 'year' ? '' : '<input id="lb-q" type="search" placeholder="' + ph + '" value="' + esc(LB.q) + '" autocomplete="off" spellcheck="false" aria-label="' + ph + '"><div class="lb-sp">' + [[30, '30 days'], [90, '90 days'], [365, 'A year'], [0, 'All']].map(s => '<button type="button" data-lbsp="' + s[0] + '"' + (s[0] === LB.span ? ' class="on"' : '') + '>' + s[1] + '</button>').join('') + '</div>') + '</div>' +
    '<div id="lb-in">' + (t === 'year' ? lbYear() : lbTableHTML()) + '</div>';
  const q = document.getElementById('lb-q'); let tm;
  if(q) q.oninput = () => { clearTimeout(tm); tm = setTimeout(() => { LB.q = q.value; LB.n = 60; document.getElementById('lb-in').innerHTML = lbTableHTML(); }, 140); };
  b._k = lbStamp();
}
const lbStamp = () => LB.tab + writeEpoch + todayYMD();
function lbRefresh(){ const b = lbBox(); if(b && b.offsetParent && b._k !== lbStamp() && document.activeElement !== document.getElementById('lb-q')) lbDraw(); }
function lbLeave(){ const p = document.getElementById('lb-backdrop'); if(p && p.classList.contains('open')) closeSheet('lb-backdrop'); }
function lbGoDay(ds){ lbLeave(); currentDate = parseYMD(ds); if(c2Cur() !== 'today' || document.documentElement.classList.contains('pc-log')) c2Go('today'); renderDay(); window.scrollTo(0, 0); }
function lbLogFood(name){
  const c = searchCandidates(name).find(x => x.food && x.name === name) || searchCandidates(name).find(x => x.food);
  lbLeave();
  if(c) openPortion(c.food); else { openSheet('add-backdrop'); const i = document.getElementById('search-input'); i.value = name; i.dispatchEvent(new Event('input', {bubbles: true})); }
}
function lbWire(b){
  b.addEventListener('click', ev => {
    const g = s => ev.target.closest('[data-' + s + ']'); let x;
    if((x = g('lbt'))){ LB.tab = x.dataset.lbt; LB.q = ''; LB.n = 60; lbDraw(); }
    else if((x = g('lby'))){ LB.year += Number(x.dataset.lby); LB.pick = null; lbDraw(); }
    else if((x = g('lbm'))){ LB.m = x.dataset.lbm; lbDraw(); }
    else if((x = g('lbd'))){ LB.pick = x.dataset.lbd; b.querySelectorAll('.lb-g .on').forEach(o => o.classList.remove('on')); x.classList.add('on'); document.getElementById('lb-pk').innerHTML = lbPeek(LB.pick); }
    else if((x = g('lbs'))){ const S = LB.sort[LB.tab]; if(S[0] === x.dataset.lbs) S[1] = S[1] ? 0 : 1; else { S[0] = x.dataset.lbs; S[1] = x.dataset.lbs === 'name' ? 0 : 1; } document.getElementById('lb-in').innerHTML = lbTableHTML(); }
    else if((x = g('lbsp'))){ LB.span = Number(x.dataset.lbsp); LB.n = 60; lbDraw(); }
    else if(g('lbmore')){ LB.n += 120; document.getElementById('lb-in').innerHTML = lbTableHTML(); }
    else if((x = g('lbw'))) trOpenWorkout(x.dataset.lbw);
    else if((x = g('lbf'))) lbLogFood(x.dataset.lbf);
    else if((x = g('lbgo'))) lbGoDay(x.dataset.lbgo);
  });
  b.addEventListener('mouseover', ev => { const x = ev.target.closest('[data-lbd]'), p = document.getElementById('lb-pk'); if(x && p && matchMedia('(hover:hover)').matches) p.innerHTML = lbPeek(x.dataset.lbd); });
  b.addEventListener('mouseout', ev => { const p = document.getElementById('lb-pk'); if(p && ev.target.closest('.lb-g') && !(ev.relatedTarget && ev.relatedTarget.closest && ev.relatedTarget.closest('.lb-g')) && matchMedia('(hover:hover)').matches) p.innerHTML = lbPeek(LB.pick); });
  b.addEventListener('keydown', ev => { if(ev.key === 'Enter' && ev.target.matches('tr')) ev.target.click(); });
}
// The phone's way in: a page over Insights.
function openLogbook(){
  let bd = document.getElementById('lb-backdrop');
  if(!bd){
    bd = document.createElement('div'); bd.id = 'lb-backdrop'; bd.className = 'sheet-backdrop pagemode';
    bd.innerHTML = '<div class="sheet"><div class="pagebar"><button type="button" id="lb-x" aria-label="Back"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg></button><b>Logbook</b></div><div class="lb"></div></div>';
    document.body.insertBefore(bd, document.getElementById('c2-tabs'));
    document.getElementById('lb-x').onclick = () => closeSheet('lb-backdrop');
  }
  const box = bd.querySelector('.lb'), cur = lbBox(); if(cur) cur.removeAttribute('id');
  if(!box._w){ box._w = 1; lbWire(box); } box.id = 'lb-body';
  LB.tab = 'year'; LB.q = ''; lbDraw(); openSheet('lb-backdrop'); bd.querySelector('.sheet').scrollTop = 0;
}
(function(){
  const h = document.getElementById('open-hist'); if(!h) return;
  const b = document.createElement('button'); b.className = h.className; b.id = 'open-lb'; b.type = 'button'; b.innerHTML = h.innerHTML.replace('Every logged day', 'Your year and foods');
  h.parentNode.insertBefore(b, h); b.onclick = () => openLogbook();
})();
