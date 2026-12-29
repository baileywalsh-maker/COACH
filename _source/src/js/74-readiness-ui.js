/* ---------- v252: training readiness, on screen ----------
   One look everywhere: two arcs (Fuel outside, Comfort inside) with Readiness in the middle.
   The Fuel page while a session is still to come is live: it redraws itself every minute. */
const RD_CF = '#ffd36b', RD_CC = '#7cc8ff';
function rdDial(m, cls){
  const arc = (r, sw, v, c, k) => { const L = Math.PI * r, d = 'M' + (120 - r) + ' 116 A' + r + ' ' + r + ' 0 0 1 ' + (120 + r) + ' 116'; return '<path d="' + d + '" stroke="rgba(255,255,255,.07)" stroke-width="' + sw + '"/><path class="rd-arc" d="' + d + '" stroke="' + c + '" stroke-width="' + sw + '" style="stroke-dasharray:' + L.toFixed(1) + ';--L:' + L.toFixed(1) + ';--off:' + (L * (1 - rdCl(v, 2, 100) / 100)).toFixed(1) + ';animation-delay:' + k + 's"/>'; };
  return '<div class="rd-dial ' + (cls || '') + '" role="img" aria-label="Readiness ' + m.score + ' of 100, fuel ' + m.fuel + ', comfort ' + m.com + '"><svg viewBox="0 0 240 128" aria-hidden="true"><g fill="none" stroke-linecap="round">' + arc(102, 13, m.fuel, RD_CF, 0) + arc(82, 13, m.com, RD_CC, 0.12) + '</g></svg>' +
    '<div class="rd-n"><b>' + m.score + '</b><small style="color:' + fuelCol(m.score) + '">' + m.word + '</small></div></div>';
}
function rdRing(m){
  const c = (r, v, col) => { const L = 2 * Math.PI * r; return '<circle cx="24" cy="24" r="' + r + '" stroke="rgba(255,255,255,.08)"/><circle cx="24" cy="24" r="' + r + '" stroke="' + col + '" stroke-dasharray="' + (L * rdCl(v, 0, 100) / 100).toFixed(1) + ' ' + L.toFixed(1) + '" transform="rotate(-90 24 24)"/>'; };
  return '<span class="fs2-ring rd-ring"><svg viewBox="0 0 48 48" width="48" height="48"><g fill="none" stroke-width="3.4" stroke-linecap="round">' + c(21.5, m.fuel, RD_CF) + c(16.6, m.com, RD_CC) + '</g></svg><b>' + m.score + '</b></span>';
}
const rdPct = x => Math.round(x * 20) * 5;
function rdMealName(M){ const f = M.foods.slice().sort((a, b) => b.k - a.k)[0]; let n = f.name; try{ n = shownName(f.name, f.e); }catch(e){} n = n.length > 30 ? n.slice(0, 28).trim() + '\u2026' : n; return n + (M.foods.length > 1 ? ' + ' + (M.foods.length - 1) : ''); }
// What you'd call it: "breakfast", or "your 16:20 snack".
function rdMealWord(M, cap){ const by = {}; M.foods.forEach(x => { const k = x.e && x.e.meal; if(k) by[k] = (by[k] || 0) + x.k; }); const k = Object.keys(by).sort((a, b) => by[b] - by[a])[0], today = ymd(new Date(M.at)) === ymd(new Date(Date.now())); const s = !k || k === 'Snack' || !today ? 'your ' + fuelHM(M.at) + ' ' + (k || 'snack').toLowerCase() : k.toLowerCase(); return cap ? (k || 'Snack') : s; }
// Meals still being digested, biggest first in the stomach.
function rdOpenMeals(o){ return o.M.map(M => ({M, left: rdLeftK(M, o.now) / Math.max(1, M.k), k: rdLeftK(M, o.now)})).filter(x => x.M.k >= 25 && x.left > 0.04 && x.M.at <= o.now); }
function rdStoreTxt(st){ return st >= 0.95 ? 'Stores full' : st >= 0.7 ? 'Stores good' : st >= 0.4 ? 'Stores part full' : 'Stores low'; }
function rdStats(m){
  const o = m.rd, r = o.x, x = r.raw, P = x.q >= 1 ? 'recent carbs in' : x.q >= 0.5 ? 'some recent carbs' : x.q >= 0.15 ? 'few recent carbs' : 'no recent carbs';
  const row = (l, v, c, s) => '<div class="rd-st" style="--c:' + c + '"><span>' + l + '</span><b>' + v + '</b><i><em style="width:' + v + '%"></em></i><small>' + s + '</small></div>';
  return '<div class="rd-sts">' + row('Fuel', m.fuel, RD_CF, rdStoreTxt(r.st) + ', ' + P) + row('Comfort', m.com, RD_CC, 'Stomach load: ' + rdBurden(x.load).toLowerCase() + (r.pen > 0.08 ? ', dairy likely to show' : '')) + '</div>';
}
/* ---- the words ---- */
function rdWhy(o, r){ // what's holding it back, in a few words
  const k = (o.lim || {}).k, big = rdOpenMeals(o).sort((a, b) => b.k - a.k)[0];
  if(k === 'load') return big ? 'about ' + rdPct(big.left) + '% of ' + esc(rdMealWord(big.M)) + ' is still in your stomach' : 'your stomach is still busy';
  if(k === 'dairy') return 'the dairy you had tends to show about 1½\u20132 hours after';
  if(k === 'recent') return 'there aren\u2019t many carbs in from the last few hours';
  if(k === 'stores') return 'your carb stores aren\u2019t full from the last day or two';
  return '';
}
function rdAdvice(m){
  const o = m.rd, r = o.x, k = o.lim.k, hm = t => fuelHM(rdRound(t));
  if(!m.upcoming){ const w = rdWhy(o, r).replace('is still in your stomach', 'was still in your stomach').replace('is still busy', 'was still busy').replace('aren\u2019t', 'weren\u2019t'); return 'You started on <b>' + m.score + '</b>' + (k === 'none' ? ', with nothing holding you back.' : '. Biggest limit: ' + w + '.'); }
  const W = o.win; let s = '';
  if(k === 'none') s = 'You\u2019re ready' + (W && !W.open && W.now ? ' until about <b>' + hm(W.to) + '</b>.' : '.') + ' Waiting won\u2019t add much.';
  else { s = rdWhy(o, r); s = s.charAt(0).toUpperCase() + s.slice(1) + '.'; if(W && W.wait >= 10 && W.top >= m.score + 4) s += ' From about <b>' + hm(W.from) + '</b> you\u2019d be at ' + Math.round(o.rows.find(x => x.t >= W.from).all) + ' or better.'; else if(W && W.now) s += ' Waiting won\u2019t fix that' + (W.open ? '.' : ', and it starts to drop after about <b>' + hm(W.to) + '</b>.'); }
  const tt = o.plan ? o.plan.t : W ? Math.max(W.from, o.now + 30 * RD_MIN) : o.now + 45 * RD_MIN;
  if(m.late) s += ' Your ' + fuelHM(m.planT) + ' plan has passed, so this keeps counting until you press Start.';
  else if(o.plan){ s += ' On track for <b>' + Math.round(o.plan.all) + '</b> at ' + fuelHM(m.T) + '.'; if(W && W.top > o.plan.all + 8) s += ' ' + hm(W.best) + ' would suit your food better (' + Math.round(W.top) + ').'; }
  if(o.snack === undefined){ o.snack = null; try{ o.snack = rdSnack(o.now, tt, o.L); }catch(e){} }
  if(o.snack){ let i = []; try{ i = fuelCarbIdeas(o.snack.g); }catch(e){} s += ' About <b>' + o.snack.g + ' g easy carbs</b> now' + (i.length ? ' (' + esc(i.map(x => shownName(x.name, x.e)).join(' + ')) + ')' : '') + ' would add around ' + Math.round(o.snack.up) + ' by ' + hm(tt) + '.'; }
  return s;
}
function rdShort(m){
  const o = m.rd, W = o.win, hm = t => fuelHM(rdRound(t));
  if(!m.upcoming) return m.src === 'live' ? 'Fuel ' + m.fuel + ' \u00b7 comfort ' + m.com : 'You started on ' + m.score;
  if(W && W.wait >= 10 && W.top >= m.score + 4) return 'Best from ' + hm(W.from) + (W.open ? '' : ' to ' + hm(W.to));
  if(o.lim.k === 'recent' || o.lim.k === 'stores') return 'Light on carbs';
  return W && !W.open ? 'Go any time to ' + hm(W.to) : 'Go any time';
}
/* ---- the next couple of hours ---- */
function rdChart(m){
  const o = m.rd, R = o.rows, W = o.win, a = R[0].t, want = Math.max(120, (W ? (W.to - a) / RD_MIN : 0) + 25, o.plan ? (o.plan.t - a) / RD_MIN + 20 : 0), n = Math.min(R.length - 1, Math.ceil(want / 5)), b = R[n].t, w = 340, h = 132;
  const X = t => (t - a) / (b - a) * w, Y = v => 8 + (100 - v) / 100 * (h - 12), L = (f, l) => l.map((r, i) => (i ? 'L' : 'M') + X(r.t).toFixed(1) + ' ' + Y(f(r)).toFixed(1)).join(''), S = R.slice(0, n + 1);
  const band = L(r => r.hi, S) + S.slice().reverse().map(r => 'L' + X(r.t).toFixed(1) + ' ' + Y(r.lo).toFixed(1)).join('') + 'Z';
  const hrs = []; for(let t = Math.ceil(a / 1800000) * 1800000; t < b; t += 1800000) if(X(t) > 14 && X(t) < w - 14) hrs.push(t);
  const step = hrs.length > 6 ? 2 : 1, WX = W ? [X(W.from), X(Math.min(b, W.to))] : null;
  return '<div class="rd-tl" id="rd-tl" data-n="' + n + '"><div class="rd-tlh"><span>' + (W ? (W.now ? 'Good to go' : 'Best window') : 'Coming up') + '</span><b>' + (W ? (W.now ? 'now' : fuelHM(rdRound(W.from))) + (W.open ? ' onwards' : ' \u2013 ' + fuelHM(rdRound(W.to))) : '') + '</b></div>' +
    '<div class="rd-plot"><svg viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="rdg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fe0b0" stop-opacity=".34"/><stop offset="1" stop-color="#7fe0b0" stop-opacity="0"/></linearGradient></defs>' +
    (WX ? '<rect x="' + WX[0].toFixed(1) + '" y="0" width="' + Math.max(3, WX[1] - WX[0]).toFixed(1) + '" height="' + h + '" rx="7" fill="rgba(127,224,176,.09)"/>' : '') +
    '<path d="' + band + '" fill="rgba(255,255,255,.055)"/><path d="' + L(r => r.all, S) + 'L' + w + ' ' + h + 'L0 ' + h + 'Z" fill="url(#rdg)"/>' +
    '<g fill="none" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"><path d="' + L(r => r.fuel, S) + '" stroke="' + RD_CF + '" stroke-width="1.6" stroke-dasharray="1 4.5" opacity=".85"/><path d="' + L(r => r.com, S) + '" stroke="' + RD_CC + '" stroke-width="1.6" stroke-dasharray="1 4.5" opacity=".85"/><path class="rd-line" pathLength="1" d="' + L(r => r.all, S) + '" stroke="#7fe0b0" stroke-width="3"/></g>' +
    (o.plan && o.plan.t <= b ? '<line x1="' + X(o.plan.t).toFixed(1) + '" x2="' + X(o.plan.t).toFixed(1) + '" y1="0" y2="' + h + '" stroke="rgba(255,255,255,.5)" stroke-dasharray="3 4"/>' : '') + '</svg>' +
    '<div class="rd-cur" id="rd-cur"><i></i><span id="rd-tip"></span></div></div><div class="rd-ax">' + hrs.filter((t, i) => i % step === 0).map(t => '<span style="left:' + (X(t) / w * 100).toFixed(1) + '%">' + fuelHM(t) + '</span>').join('') + '</div>' +
    '<div class="rd-key"><span style="--c:#7fe0b0">Readiness</span><span style="--c:' + RD_CF + '">Fuel</span><span style="--c:' + RD_CC + '">Comfort</span></div>' +
    '<div class="rd-chips">' + [0, 30, 60, 90, 120].filter(x => x / 5 <= n).map(x => '<button type="button" data-rdm="' + x + '"><small>' + (x ? '+' + x + ' min' : 'Now') + '</small><b style="color:' + fuelCol(R[x / 5].all) + '">' + Math.round(R[x / 5].all) + '</b></button>').join('') + '</div></div>';
}
function rdChartWire(box, m){
  const tl = box.querySelector('#rd-tl'); if(!tl) return; const R = m.rd.rows, n = Number(tl.dataset.n), plot = tl.querySelector('.rd-plot'), cur = tl.querySelector('#rd-cur'), tip = tl.querySelector('#rd-tip');
  let last = -1; const set = (i, user) => { i = rdCl(Math.round(i), 0, n); if(i === last) return; last = i; const r = R[i], p = i / n * 100; cur.style.left = p + '%'; cur.querySelector('i').style.top = (8 + (100 - r.all) / 100 * 120) / 132 * 100 + '%';
    tip.innerHTML = '<b>' + Math.round(r.all) + '</b> ' + fuelHM(r.t); tip.style.transform = 'translateX(' + -p + '%)';
    tl.querySelectorAll('[data-rdm]').forEach(b => b.classList.toggle('on', Number(b.dataset.rdm) / 5 === i)); if(user){ RD_LIVE.hold = Date.now(); if(i % 3 === 0) try{ tick(); }catch(e){} } };
  const at = e => { const q = plot.getBoundingClientRect(); set((e.clientX - q.left) / q.width * n, true); };
  plot.addEventListener('pointerdown', e => { try{ plot.setPointerCapture(e.pointerId); }catch(x){} at(e); }); plot.addEventListener('pointermove', e => { if(e.pointerType === 'mouse' || e.buttons || e.pressure) at(e); });
  tl.querySelectorAll('[data-rdm]').forEach(b => b.onclick = () => set(Number(b.dataset.rdm) / 5, true)); set(0);
}
/* ---- what's in there now ---- */
function rdMealsHTML(m){
  const o = m.rd, L = rdOpenMeals(o).sort((a, b) => b.M.at - a.M.at).slice(0, 5); if(!L.length) return '<div class="fg-sec"><span>In your stomach</span><small>empty</small></div><div class="fg-none">Nothing much left to digest.</div>';
  return '<div class="fg-sec"><span>In your stomach</span><small>' + rdBurden(o.x.raw.load).toLowerCase() + ' load</small></div><div class="rd-ms">' + L.map(x => { let t = o.now; while(rdLeftK(x.M, t) / x.M.k > 0.15 && t < o.now + 12 * 3600000) t += 5 * RD_MIN;
    const d = rdPct(1 - x.left), wait = (t - o.now) / RD_MIN; return '<div class="rd-m"><div><b>' + rdMealWord(x.M, true) + '<s>' + esc(rdMealName(x.M)) + '</s></b><small>' + fuelHM(x.M.at) + ' \u00b7 ' + Math.round(x.M.k) + ' kcal</small></div><i><em style="width:' + Math.max(3, d) + '%"></em></i><small>' + (d < 5 ? 'Just started' : 'About ' + d + '% through') + (m.upcoming && wait > 5 ? ' \u00b7 mostly clear by ' + fuelHM(Math.round(t / 900000) * 900000) : '') + '</small></div>'; }).join('') + '</div>';
}
function rdCarbsHTML(m){
  const o = m.rd, d0 = parseYMD(ymd(new Date(o.now))).getTime(), F = o.P.foods.filter(x => x.at >= d0); let eat = 0, sto = 0; F.forEach(x => { eat += x.c; sto += x.c * (x.left || 0); }); if(eat < 5) return '';
  const gut = Math.min(o.x.raw.gut, eat - sto), abs = Math.max(0, eat - sto - gut), r5 = v => Math.round(v / 5) * 5, seg = (v, c, l) => ({v, c, l}), S = [seg(abs, '#7fe0b0', 'absorbed'), seg(gut, '#ffd36b', 'being absorbed'), seg(sto, '#7cc8ff', 'in your stomach')];
  return '<div class="fg-sec"><span>Today\u2019s carbs</span><small>' + Math.round(eat) + ' g eaten</small></div><div class="rd-cb"><i>' + S.filter(x => x.v > eat * 0.01).map(x => '<em style="flex-grow:' + x.v.toFixed(1) + ';background:' + x.c + '"></em>').join('') + '</i><div>' + S.map(x => '<span style="--c:' + x.c + '"><b>' + (x.v > 2.5 ? '~' + r5(x.v) : '0') + ' g</b>' + x.l + '</span>').join('') + '</div>' +
    '<p>About <b>' + r5(Math.min(o.x.raw.q * 0.7 * o.P.kg, 999)) + ' g</b> is there to train on from recent meals, on top of your stores.</p></div>';
}
function rdStoresHTML(m){
  const o = m.rd, D = o.P.days, y = D[2], b = D[1], pc = Math.round(o.x.raw.st * 100), lo = Math.max(10, Math.round((pc - 15) / 10) * 10), hi = Math.min(100, Math.round((pc + 12) / 10) * 10);
  const day = (l, d) => { const t = d.t || {}; return '<div><span>' + l + '</span>' + (d.n ? '<b>' + Math.round(d.c) + ' g carbs</b><small>' + (d.c / o.P.kg).toFixed(1) + ' g per kg' + (t.kcal ? ' \u00b7 ' + (Math.abs(d.k / t.kcal - 1) < 0.07 ? 'calories on target' : Math.abs(Math.round(d.k - t.kcal)) + ' kcal ' + (d.k > t.kcal ? 'over' : 'under') + ' target') : '') + '</small>' : '<b>Not logged</b><small>counted as an average day</small>') + '</div>'; };
  return '<div class="fg-sec"><span>Stores</span><small>roughly ' + lo + '\u2013' + hi + '% full</small></div><div class="rd-sr">' + day('Yesterday', y) + day(asDate(b.ds).toLocaleDateString('en-GB', {weekday: 'long'}), b) + '</div>' +
    (o.P.work.length ? '<p class="fg-tip">' + (o.P.work.length === 1 ? 'Your last workout has' : 'Your last ' + o.P.work.length + ' workouts have') + ' been taken off this.</p>' : '');
}
/* ---- learning ---- */
function rdLearnHTML(){
  const L = rdLearn(), d = rdDairy(), stage = L.n >= 30 && L.nGut >= 20 ? 'Knows you well' : L.n >= 10 && L.nGut >= 8 ? 'Getting to know you' : 'Early days';
  const tr = (l, v, a, b, s) => '<div class="rd-tr"><div><span>' + l + '</span><small>' + s + '</small></div><i><u></u><em style="left:' + rdCl(50 + v * 50, 4, 96).toFixed(0) + '%"></em></i><div class="e"><small>' + a + '</small><small>' + b + '</small></div></div>';
  const near = (v, a, b) => Math.abs(v) < 0.08 ? 'average so far' : v > 0 ? b : a, vt = Math.log(L.tol) / 0.7, vl = Math.log(L.lac) / 0.7, vw = (RD_BASE.w - L.w) / 0.2;
  let h = '<div class="fg-sec" id="rd-learn"><span>What it\u2019s learned about you</span><small>' + stage + '</small></div><div class="rd-ln"><div class="rd-lnn"><span><b>' + L.n + '</b>energy ratings</span><span><b>' + L.nGut + '</b>stomach answers</span></div>' +
    tr('Food in your stomach', vt, 'Bothers you', 'You handle it', L.nGut ? near(vt, 'bothers you more than most', 'you handle more than most') : 'needs stomach answers') + tr('What makes your sessions', vw, 'Fuel', 'Comfort', near(vw, 'fuel, more than average', 'comfort, more than average')) +
    (d ? tr('Dairy', vl, 'Bothers you', 'You handle it', Math.abs(vl) < 0.08 ? 'average so far' : 'shows from about ' + Math.round((d === 2 ? 6 : 12) * L.lac) + ' g lactose') : '');
  if(L.fit) h += '<p>' + (L.fit.hi - L.fit.lo >= 0.3 ? 'It lines up so far: your better-scored sessions felt <b>' + L.fit.hi.toFixed(1) + '</b> out of 5, the rest <b>' + L.fit.lo.toFixed(1) + '</b>.' : 'It doesn\u2019t line up with your energy yet: better-scored sessions felt ' + L.fit.hi.toFixed(1) + ' out of 5, the rest ' + L.fit.lo.toFixed(1) + '.') + (L.n < 50 ? ' Only ' + L.n + ' sessions, so don\u2019t lean on it until about 50.' : '') + '</p>';
  if(d == null) return h + '</div>';
  return h + '<div class="rd-dq"><span>Does dairy bother your stomach?</span><div class="rx-seg">' + ['No', 'A bit', 'A lot'].map((t, i) => '<button type="button" data-rdd="' + i + '" class="' + (d === i ? 'on' : '') + '">' + t + '</button>').join('') + '</div></div></div>';
}
function rdHowHTML(){
  return '<details class="fg-how"><summary>How this works</summary><p><b>Readiness</b> combines Fuel and Comfort. A weak side pulls it down, so plenty of carbs can\u2019t hide a full stomach.</p>' +
    '<p><b>Fuel</b> is your stores (carbs, calories and training over the last 3 days) plus carbs from recent meals as they reach your blood. Sugars get there first, then bread and rice, then oats and wholegrains.</p>' +
    '<p><b>Comfort</b> is what\u2019s left in your stomach. Bigger meals empty more slowly, fat and fibre slow them a little more, and drinks go through quickly. A small meal is about half gone in 1\u20131½ hours, a big one in 2½ or more.</p>' +
    '<p><b>It\u2019s an estimate.</b> People digest at speeds about 30% either side of average, and nobody can see glycogen from a food log. The \u201clikely\u201d range is the same food through a faster and a slower stomach.</p>' +
    '<p><b>It learns</b> from your energy rating, your stomach answer and how your lifts went. A few sessions nudge it; dozens move it properly. A workout is only ever scored with what was known before it.</p>' +
    '<p><b>To sharpen it:</b> answer the stomach question each time, and set when you ate if you log late.</p>' +
    '<p class="fg-src">Sources: stomach emptying, Moore 1981, Tougas 2000, Parkman 2025, Vist &amp; Maughan 1995. Carbs and lifting, King 2022, Henselmans 2022, Escobar 2016. Dairy, EFSA 2010.</p></details>';
}
/* ---- the page's top part (called by fuelOpen) ---- */
function rdTopHTML(m){
  const o = m.rd, r = o.x, lo = Math.round(r.lo), hi = Math.round(r.hi);
  return '<div class="rd-top">' + rdDial(m) + '<div class="rd-rg">Likely ' + lo + '\u2013' + hi + (o.conf ? ' \u00b7 <span class="c' + o.conf.k + '">' + o.conf.word.toLowerCase() + ' confidence</span>' : '') + '</div></div>' + rdStats(m) + '<p class="rd-adv">' + rdAdvice(m) + '</p>' + (m.upcoming ? rdChart(m) : '') + rdMealsHTML(m) + rdCarbsHTML(m) + rdStoresHTML(m) +
    (o.conf && o.conf.why.length ? '<p class="fg-tip">Less certain because ' + o.conf.why.slice(0, 2).join(' and ') + '.</p>' : '');
}
const RD_LIVE = {ds: null, hold: 0};
function rdLiveWire(body, m, ds){
  RD_LIVE.ds = m && m.upcoming ? ds : null; if(m) rdChartWire(body, m);
  body.querySelectorAll('[data-rdd]').forEach(b => b.onclick = () => { lsSet(RD_GUT_KEY, JSON.stringify({dairy: Number(b.dataset.rdd), u: Date.now()})); RD_LEARN.clear(); FUEL_MEMO.days.clear(); try{ tick(); dataEpoch++; scoreEpoch++; }catch(e){}
    const y = body.scrollTop, sc = body.closest('.sheet'), t = sc ? sc.scrollTop : 0; fuelOpen(ds, null, RD_LIVE.part); body.scrollTop = y; if(sc) sc.scrollTop = t; try{ renderDay(); }catch(e){} });
}
function rdTick(){
  if(document.hidden) return;
  const c = document.getElementById('fg-card'); if(c && c.offsetParent) try{ fuelRenderHome(); }catch(e){}
  const top = document.getElementById('rd-live'), bd = document.getElementById('tr-fin-backdrop');
  if(!top || !RD_LIVE.ds || !bd.classList.contains('open') || Date.now() - RD_LIVE.hold < 20000) return;
  let m = null; try{ m = fuelModel(RD_LIVE.ds, {free: 1}); }catch(e){} if(!m || m.v !== 2 || !m.upcoming) return;
  top.classList.add('still'); top.innerHTML = rdTopHTML(m); rdChartWire(top, m);
}
setInterval(rdTick, 60000);
document.addEventListener('visibilitychange', () => { if(!document.hidden) setTimeout(rdTick, 300); });

/* ---- the stomach question ---- */
function rdGutChips(sel, attr){ return '<div class="rd-gut">' + RD_GUTS.map(g => '<button type="button" ' + attr + '="' + g[0] + '" class="' + (sel && sel.indexOf(g[0]) >= 0 ? 'on' : '') + (g[0] === 'ok' ? ' ok' : '') + '">' + g[1] + '</button>').join('') + '</div>'; }
function rdGutPick(cur, k){ let g = (cur || []).slice(); if(k === 'ok') return g.indexOf('ok') >= 0 ? [] : ['ok']; g = g.filter(x => x !== 'ok'); return g.indexOf(k) >= 0 ? g.filter(x => x !== k) : g.concat([k]); }
function rdGutTxt(g){ return g.map(k => (RD_GUTS.find(x => x[0] === k) || ['', k])[1]).join(', '); }
// On a finished workout: what you said, or the question if you haven't been asked (tap to change it any time).
function rdGutHTML(w){ const P = trParts(w), g = P ? P[P.length - 1].gut : w.gut; return '<div class="section-title">Your stomach' + (P ? ' (last part)' : '') + '</div><div class="tr-card rd-gc">' + (g && g.length ? '' : '<div class="tr-mini">How was it while you trained? It teaches your Fuel Gauge.</div>') + rdGutChips(g, 'data-rdgw="' + w.id + '" data-rdg') + '</div>'; }
function rdGutSave(id, k){
  const w = trLoadW(id); if(!w) return null; const P = trParts(w), t = P ? w.parts[w.parts.length - 1] : w, g = rdGutPick(t.gut, k); if(g.length) t.gut = g; else delete t.gut;
  trSave(TR_W + id, w); const row = trIdxRow(w); trSave(TR_IDX, trIdx().map(x => x.id === id ? row : x)); RD_LEARN.clear(); FUEL_MEMO.days.clear(); try{ dataEpoch++; scoreEpoch++; }catch(e){} return g;
}
document.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('[data-rdgw]'); if(!b) return; const g = rdGutSave(b.dataset.rdgw, b.dataset.rdg); if(!g) return; try{ tick(); }catch(e){}
  b.parentNode.querySelectorAll('[data-rdg]').forEach(x => x.classList.toggle('on', g.indexOf(x.dataset.rdg) >= 0)); });
/* Read-only figures for Muse. */
function rdMuse(m){
  if(m.v !== 2) return {}; const o = m.rd, W = o.win, iso = t => new Date(t).toISOString();
  return {at: iso(o.now), fuel: m.fuel, comfort: m.com, likely: o.x.lo == null ? null : [Math.round(o.x.lo), Math.round(o.x.hi)], confidence: o.conf ? o.conf.word : null, stomach: rdBurden(o.x.raw.load), limitedBy: o.lim.k,
    ...(m.upcoming && W ? {bestFrom: iso(W.from), bestTo: W.open ? null : iso(W.to), ahead: [30, 60, 90, 120].map(x => o.rows[x / 5] ? Math.round(o.rows[x / 5].all) : null)} : {})};
}
/* Words for a phone alert about today's session: how you'll be at its start, and the one thing worth doing when the alert lands. */
function rdAlert(r){
  if(r.ds !== todayYMD() || !rdOn(r.ds)) return null;
  try{ const L = rdLearn(), at = Math.max(Date.now(), r.at), R = rdRead(at, {to: r.T, range: false, L}), z = R.rows[R.rows.length - 1]; if(!z || !R.P.foods.some(x => x.at > at - 30 * 3600000)) return null;
    const s = rdSnack(at, r.T, L), lim = rdLimit(R, z); let i = []; if(s) try{ i = fuelCarbIdeas(s.g); }catch(e){}
    return {body: 'On track for ' + Math.round(z.all) + '. ' + (s ? 'About ' + s.g + ' g easy carbs now' + (i.length ? ' (' + i.map(x => x.name).join(' + ') + ')' : '') + ' would add around ' + Math.round(s.up) + '.' : lim.k === 'load' ? 'You\u2019ve got plenty in your stomach, so nothing more to eat before you train.' : 'You\u2019re fuelled, so nothing big to eat before you train.')}; }catch(e){ return null; }
}
