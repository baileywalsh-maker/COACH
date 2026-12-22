/* COACH "Next" mocks (22 Dec 2026): nine numbered ideas drawn on top of the real app, each with a switch.
   Demo only. Nothing here is in src/parts.txt, so none of it is in the live app until Bailey picks it. */
(function(){
const ON = {}; for(let i = 1; i <= 9; i++) ON[i] = true;
const H = document.documentElement, $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const el = (cls, html, id) => { const d = document.createElement('div'); d.className = cls; if(id) d.id = id; d.innerHTML = html; return d; };
const hm = t => String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(Math.round(t % 60)).padStart(2, '0');
const mins = d => d.getHours() * 60 + d.getMinutes();
const n0 = x => Math.round(x).toLocaleString('en-GB');
const MCOL = {Breakfast: '#f3c969', Lunch: '#7fe0b0', Snack: '#ff8a9a', Dinner: '#8fb4ff'};
const MEALS = ['Breakfast', 'Lunch', 'Snack', 'Dinner'];
const isToday = () => ymd(currentDate) === todayYMD();
const S = {focus: false, ei: null};

/* ---------- muscle figure (7), from the app's own body and muscle paths ---------- */
const FR = TR_MU_FRONT, BK = TR_MU_BACK;
function regsOf(names){ const w = {}; names.forEach(n => { const x = trEx(n); Object.keys(TR_MU_FROM).forEach(r => { const f = TR_MU_FROM[r];
  if(f.indexOf(x.p) >= 0) w[r] = (w[r] || 0) + 1; else if((x.s || []).some(m => f.indexOf(m) >= 0)) w[r] = (w[r] || 0) + .4; }); }); return w; }
function fig(names, o){ o = o || {}; const w = regsOf(names), mx = Math.max(1, ...Object.values(w)), col = o.col || '#8fb4ff';
  const side = (P, dx) => '<g transform="translate(' + dx + ' 0)"><g fill="#1d222c" stroke="#1d222c" stroke-width=".8">' + bcFigure() + '</g><g fill="none" stroke="rgba(180,200,240,.28)" stroke-width="1.3">' + bcOutline() + '</g>' +
    Object.keys(P).map(r => { const v = w[r] || 0, op = v ? .35 + .65 * v / mx : 0; return v ? '<g fill="' + col + '" fill-opacity="' + op.toFixed(2) + '"><path d="' + P[r] + '"/><path d="' + P[r] + '" transform="matrix(-1 0 0 1 150 0)"/></g>' : ''; }).join('') + '</g>';
  return '<svg class="nx-fig" viewBox="' + (o.box || '20 0 270 346') + '" aria-hidden="true">' + side(FR, 0) + side(BK, 150) + '</svg>'; }
// One exercise: zoom to the side and area that shows its main muscle.
function glyph(name){ const w = regsOf([name]), keys = Object.keys(w).sort((a, b) => w[b] - w[a]), k = keys[0];
  if(!k) return '<svg viewBox="0 0 24 24" fill="none" stroke="#99a1ac" stroke-width="2" stroke-linecap="round"><path d="M3 9v6M6 7v10M18 7v10M21 9v6M6 12h12"/></svg>';
  const back = !FR[k], y = {Calves: 225, Quads: 165, Adductors: 165, Hamstrings: 165, Glutes: 120, Abs: 85, Obliques: 85, 'Lower Back': 75, Forearms: 85}[k]; const yy = y == null ? 35 : y;
  return fig([name], {box: (back ? 170 : 20) + ' ' + yy + ' 110 110'}); }
const thumb0 = trThumb;
trThumb = function(name){ const h = thumb0(name); if(!ON[6]) return h; const im = (h.match(/<img[^>]*>/) || [''])[0].replace(/onerror="[^"]*"/, 'onerror="this.remove()"'); return '<div class="rx-th nx-gl">' + glyph(name) + im + '</div>'; };

/* ---------- 2: the day line ---------- */
function usualShare(){ const sh = {}, tot = {n: 0}; for(let i = 1; i <= 14; i++){ const es = loadEntries(addDays(new Date(), -i)); if(!es.length) continue; const t = es.reduce((a, e) => a + e.kcal, 0); if(t < 600) continue; tot.n++; es.forEach(e => { sh[e.meal] = (sh[e.meal] || 0) + e.kcal / t; }); }
  Object.keys(sh).forEach(k => sh[k] /= tot.n || 1); return sh; }
function dayLine(){ const now = mins(new Date()), es = loadEntries(currentDate), a = 6 * 60, b = 23 * 60, X = m => Math.max(0, Math.min(100, (m - a) / (b - a) * 100));
  const by = {}; es.forEach(e => { const t = entTime(e); const at = e.at ? mins(new Date(e.at)) : null; const g = by[e.meal] = by[e.meal] || {k: 0, at: at, p: 0}; g.k += e.kcal; if(at != null) g.at = at; });
  const eaten = es.reduce((s, e) => s + e.kcal, 0), pro = es.reduce((s, e) => s + e.protein, 0), left = targets.kcal - eaten, pl = targets.protein - pro;
  const gym = planTimeFor(todayYMD()), gm = gym ? Number(gym.slice(0, 2)) * 60 + Number(gym.slice(3)) : null;
  const sh = usualShare(), todo = MEALS.filter(m => !by[m]), T = {Breakfast: 480, Lunch: 750, Snack: gm ? gm - 90 : 960, Dinner: gm ? Math.max(gm + 150, 1140) : 1140}, st = todo.reduce((s, m) => s + (sh[m] || .2), 0) || 1;
  let h = '<div class="nx-dl-h"><b>The day so far</b><span>' + hm(now) + '</span></div><div class="nx-dl"><i class="nx-dl-t"></i><i class="nx-dl-p" style="width:' + X(now) + '%"></i>';
  if(gm) h += '<span class="nx-dl-g" style="left:' + X(gm) + '%;width:' + (65 / (b - a) * 100) + '%"></span>';
  MEALS.forEach(m => { const g = by[m], k = g ? g.k : left > 0 ? left * (sh[m] || .2) / st : 0, d = Math.max(12, Math.min(34, Math.sqrt(k) * 1.05)), at = g ? (g.at == null ? T[m] : g.at) : Math.max(T[m], now + 15);
    h += '<button class="nx-dl-m' + (g ? '' : ' todo') + '" data-nxm="' + m + '" style="left:' + X(at) + '%;--s:' + d + 'px;--c:' + MCOL[m] + '" aria-label="' + m + '"><i></i></button>'; });
  h += '<span class="nx-dl-n" style="left:' + X(now) + '%"></span></div><div class="nx-dl-ax"><span>06</span><span>12</span><span>18</span><span>23</span></div>';
  const mealsTxt = todo.map(m => m.toLowerCase() + ' about ' + n0(Math.round(left * (sh[m] || .2) / st / 10) * 10)).join(', ');
  h += '<p>' + (left > 50 ? '<b>' + n0(left) + ' kcal</b>' + (pl > 5 ? ' and <b>' + n0(pl) + ' g protein</b>' : '') + ' to go. ' + (todo.length ? 'Split your usual way: ' + mealsTxt + '.' : '') : 'Calories are in. ') + (gm && gm > now ? ' <em>Gym at ' + gym + '.</em>' : '') + '</p>';
  return h; }
/* ---------- 9: usual meal in one tap ---------- */
function usualMeal(m){ const c = {}; for(let i = 1; i <= 21; i++){ const es = loadEntries(addDays(new Date(), -i)).filter(e => e.meal === m); if(!es.length) continue; const k = es.map(e => e.name).sort().join('|'); (c[k] = c[k] || {n: 0, es: es}).n++; }
  const best = Object.values(c).sort((a, b) => b.n - a.n)[0]; return best && best.n >= 3 ? best : null; }
/* ---------- today ---------- */
function today(){ const day = $('#view-day'); if(!day) return; $$('.nx-day', day).forEach(x => x.remove()); if(!isToday()) { H.classList.remove('nx-live'); return; }
  const under = $('#c2-under'), done = isDayComplete0();
  if(ON[2] && under){ const c = el('nx-card nx-day nx-line', dayLine()); under.parentNode.insertBefore(c, under.nextSibling); $$('[data-nxm]', c).forEach(b => b.onclick = () => { const o = $('#open-add'); if(b.classList.contains('todo') && o) o.click(); }); }
  H.classList.toggle('nx-live', !!ON[3] && !done);
  if(ON[3] && !done){ const es = loadEntries(currentDate), f = Math.max(.08, Math.min(1, es.reduce((s, e) => s + e.kcal, 0) / targets.kcal));
    const sub = $('.bc-score .bc-sub', day), num = $('.bc-score .bc-num', day), sc = dayScoreParts(todayYMD()).score; if(sub) sub.innerHTML = 'points so far<br>' + (100 - (sc || 0)) + ' to play for'; if(num && sc != null){ delete num.dataset.c2r; num.textContent = sc; }
    $$('#body-panel .sysc').forEach(b => { const t = $('svg + *, b', b) || b, v = parseInt(b.textContent, 10); if(!isFinite(v)) return; const r = v / 100 / f, cl = r >= 1.4 ? 'a' : r >= 1.2 ? 'b' : 'c'; b.classList.remove('nxa', 'nxb', 'nxc'); b.classList.add('nx' + cl); });
    const lg = $('#body-panel .syslegend'); if(lg) lg.innerHTML = '<span><i style="background:#7fe0b0"></i>ahead of your food</span><span><i style="background:#8fb4ff"></i>on pace</span><span><i style="background:#f3c969"></i>worth a lift at dinner</span>'; }
  if(ON[9]) $$('#entries .meal-group.is-empty').forEach(g => { const m = MEALS.find(x => g.textContent.toLowerCase().indexOf(x.toLowerCase()) >= 0); const u = m && usualMeal(m); if(!u) return;
    const b = document.createElement('button'); b.className = 'nx-usual nx-day'; b.innerHTML = '<span>Your usual</span><b>' + u.es.map(e => esc(e.name.split(',')[0])).join(' + ') + '</b><em>' + n0(u.es.reduce((s, e) => s + e.kcal, 0)) + '</em><i>' + TR_I.plus + '</i>';
    b.onclick = () => { const cur = loadEntries(currentDate); u.es.forEach(e => { const c = JSON.parse(JSON.stringify(e)); c.at = Date.now(); delete c.id; cur.push(c); }); saveEntries(currentDate, cur); try{ sfx('set'); }catch(e){} renderDay(); }; g.appendChild(b); }); }
function isDayComplete0(){ try{ return isDayComplete(todayYMD()); }catch(e){ return false; } }
const rd = renderDay; renderDay = function(){ const r = rd.apply(this, arguments); try{ today(); }catch(e){ console.warn(e); } setTimeout(() => { try{ if(ON[3]) today(); }catch(e){} }, 900); return r; };
const so = scoreOpen; scoreOpen = function(ds){ so.apply(this, arguments); if(!ON[3] || (ds && ds !== todayYMD()) || isDayComplete0()) return; const b = $('#tr-fin-body .sc-page'); if(!b) return; b.classList.add('nx-sc'); const w = $('.sc-hero span', b); if(w) w.textContent = 'Points so far'; const n = $('.sc-note', b); if(n) n.innerHTML = 'The day is still open, so nothing is marked down yet. Calories and macros land when you finish the day.' + (planTimeFor(todayYMD()) ? ' Fuelled joins in once you start today\'s session.' : ''); };

/* ---------- 4: week, one story ---------- */
function week(){ const v = $('#view-week'); if(!v) return; $$('.nx-wk', v).forEach(x => x.remove()); if(!ON[4]) return;
  const mon = addDays(new Date(), -((new Date().getDay() + 6) % 7)), days = []; for(let i = 0; i < 7; i++) days.push(ymd(addDays(mon, i)));
  const done = days.filter(d => d < todayYMD()).map(d => dayVerdict(d)).filter(x => x.logged), pro = done.filter(x => x.protein).length, cal = done.filter(x => x.cal).length;
  const trained = trIdx().filter(w => days.indexOf(w.d) >= 0).length, plan = planCount(ymd(mon));
  const t = !done.length ? 'A fresh week' : cal === done.length && pro === done.length ? 'Everything on target' : pro >= cal ? (cal ? 'Protein solid, calories close' : 'Protein first, calories next') : 'Calories good, chase protein';
  const st = (n, of, l, c) => '<div><span class="nx-seg">' + Array.from({length: Math.max(of, 1)}, (_, i) => '<i style="' + (i < n ? 'background:' + c : '') + '"></i>').join('') + '</span><b>' + n + '<small> of ' + of + '</small></b><em>' + l + '</em></div>';
  v.insertBefore(el('nx-wk nx-story', '<h2>' + t + '</h2><div class="nx-three">' + st(cal, 7, 'calorie days', '#7fe0b0') + st(pro, 7, 'protein days', '#c49bff') + st(trained, plan || 4, 'sessions', '#8fb4ff') + '</div>'), v.firstChild);
  let a = null; try{ a = adaptSuggestion(); }catch(e){} const ex = $('#expend-card'), ad = $('#adaptive-card'); if(!ad) return;
  const vals = $$('#adaptive-body div div', ad).map(x => x.textContent), g = k => (vals.find(x => x.indexOf(k) === 0) || '');
  const num = s => { const m = s.replace(/,/g, '').match(/\d{3,5}/); return m ? +m[0] : null; }, xt = ex ? ex.textContent.replace(/,/g, '') : '', ate = num(g('You ate')) || num((xt.match(/against \d+ eaten/) || [''])[0]), burn = num(g('You burn')) || num((xt.match(/\d+ ?kcal a day/) || [''])[0]), wt = (g('Weight').match(/[+−-][\d.]+/) || ($('#wt-change') || {textContent: ''}).textContent.match(/[+−-][\d.]+/) || [''])[0], goal = (g('Weight').match(/goal ([+−-][\d.]+)/) || [])[1];
  H.classList.toggle('nx-bal-on', !!(ate && burn)); if(!ate || !burn) return; const mx = Math.max(ate, burn, targets.kcal), diff = ate - burn;
  const row = (l, n, c) => '<div class="nx-eb"><span>' + l + '</span><u><i style="width:' + (n / mx * 100) + '%;background:' + c + '"></i></u><b>' + n0(n) + '</b></div>';
  const c = el('nx-wk nx-card nx-bal', '<div class="nx-dl-h"><b>Your balance</b><span>last 4 weeks, a day</span></div>' + row('Eat', ate, '#7fe0b0') + row('Burn', burn, '#ff9d6b') +
    '<div class="nx-eq"><div><b>' + (diff >= 0 ? '+' : '−') + n0(Math.abs(diff)) + '</b><em>kcal a day</em></div><svg viewBox="0 0 24 24" fill="none" stroke="#6b727d" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15M13 6l6 6-6 6"/></svg><div><b>' + wt + ' kg</b><em>a week' + (goal ? ', aim ' + goal : '') + '</em></div></div>' +
    (a && a.state === 'suggest' ? '<div class="nx-tgt"><span>Target<b>' + n0(a.from) + ' → ' + n0(a.to) + '</b></span><button id="nx-apply">Apply</button></div>' : ''));
  (ex || ad).parentNode.insertBefore(c, ex || ad); const ap = $('#nx-apply', c); if(ap) ap.onclick = () => $('#apply-adaptive-btn').click(); }
const rw = renderWeek; renderWeek = function(){ const r = rw.apply(this, arguments); try{ week(); }catch(e){ console.warn(e); } return r; };

/* ---------- 5: insights, the answer first ---------- */
function insights(){ const v = $('#view-data'), body = $('#data-body'); if(!v || !body) return; const nt = $('#open-reviews-row .ti-notes'); if(nt && ON[1]) nt.className = 'ti ti-book'; $$('.nx-ins', v).forEach(x => x.remove()); if(!ON[5]){ return; }
  const seg = $('#ins-seg'), train = seg && $$('.tab', seg)[1] && $$('.tab', seg)[1].classList.contains('active'); if(train) return;
  const wks = 12, start = addDays(new Date(), -wks * 7 + 1), W = []; for(let w = 0; w < wks; w++){ const a = []; for(let d = 0; d < 7; d++){ const ds = ymd(addDays(start, w * 7 + d)); if(ds < todayYMD()){ const x = dayVerdict(ds); if(x.logged) a.push(x); } } W.push(a); }
  const avg = (a, f) => a.length ? a.reduce((s, x) => s + f(x), 0) / a.length : null;
  const rows = [['Calories', a => avg(a, x => Math.min(1, 1 - Math.abs(x.kcal - x.targets.kcal) / x.targets.kcal)), a => n0(avg(a, x => x.kcal)) + ' kcal', '#7fe0b0', .93, 'Averages'], ['Protein', a => avg(a, x => Math.min(1, x.pro / x.targets.protein)), a => n0(avg(a, x => x.pro)) + ' g', '#c49bff', .93, 'Averages'],
    ['Food quality', a => avg(a.filter(x => x.healthKnown), x => Math.min(1, x.health / x.healthFloor)), a => n0(avg(a.filter(x => x.healthKnown), x => x.health)) + ' /100', '#f3c969', .98, 'Food quality'],
    ['Water', a => avg(a, x => { try{ return Math.min(1, hydDay(asDate(x.ds)).pct / 100); }catch(e){ return 0; } }), a => n0(avg(a, x => { try{ return hydDay(asDate(x.ds)).pct; }catch(e){ return 0; } })) + '%', '#5fb4ea', .95, 'Hydration']];
  const all = [].concat(...W), sc = rows.map(r => ({r, v: r[1](all) || 0})), best = sc.slice().sort((a, b) => b.v - b.r[4] - a.v + a.r[4])[0], worst = sc.slice().sort((a, b) => a.v - a.r[4] - b.v + b.r[4])[0];
  const c = el('nx-ins nx-card nx-heat', '<h2>Strongest: ' + best.r[0].toLowerCase() + '. Work on: ' + worst.r[0].toLowerCase() + '.</h2>' + sc.map(({r}) => '<button data-go="' + r[5] + '"><span><b>' + r[0] + '</b><em>' + r[2](all) + '</em></span><u>' + W.map(a => { const x = r[1](a); return '<i style="background:' + (x == null ? 'rgba(255,255,255,.05)' : r[3]) + ';opacity:' + (x == null ? 1 : Math.max(.14, Math.pow(Math.max(0, (x - .5) / .5), 1.5)).toFixed(2)) + '"></i>'; }).join('') + '</u></button>').join('') + '<div class="nx-dl-ax"><span>12 weeks ago</span><span>this week</span></div><p>Brighter means closer to your target. Tap a row for the detail.</p>');
  v.insertBefore(c, v.firstChild); $$('[data-go]', c).forEach(b => b.onclick = () => { const t = $$('.dt-card .dt-h .t').find(x => x.textContent === b.dataset.go); if(t) t.closest('.dt-card').scrollIntoView({behavior: 'smooth', block: 'center'}); }); }
const rda = renderData; renderData = function(){ const r = rda.apply(this, arguments); try{ insights(); }catch(e){ console.warn(e); } return r; };

/* ---------- 6: up next with muscles, 8: block map ---------- */
function blockCard(){ const rts = trJSON(TR_RT, []).filter(r => /^p1-/.test(r.id)); if(!rts.length) return null; const idx = trIdx().filter(w => rts.some(r => r.name === w.n)); if(!idx.length) return null;
  const m0 = parseYMD(planMon(asDate(idx.map(w => w.d).sort()[0]))), cur = Math.floor((new Date() - m0) / 6048e5), N = 6;
  let h = '<div class="nx-dl-h"><b>Block 1</b><span>week ' + (cur + 1) + ' of ' + N + '</span></div><div class="nx-blk"><span></span>' + Array.from({length: N}, (_, i) => '<em class="' + (i === cur ? 'on' : '') + '">' + (i + 1) + '</em>').join('');
  ['Upper 1', 'Lower 1', 'Upper 2', 'Lower 2'].forEach(n => { h += '<span>' + n + '</span>'; for(let i = 0; i < N; i++){ const a = ymd(addDays(m0, i * 7)), b = ymd(addDays(m0, i * 7 + 6)), w = idx.find(x => x.n === n && x.d >= a && x.d <= b); h += '<i class="' + (w ? 'done' : i < cur ? 'miss' : i === cur ? 'now' : '') + '"' + (w ? ' data-w="' + w.id + '"' : '') + '>' + (w ? TR_I.check : '') + '</i>'; } });
  h += '</div>'; const lifts = {}; idx.slice().sort((a, b) => a.s - b.s).forEach(ix => { const w = trLoadW(ix.id); (w ? w.ex : []).forEach(e => { if(e.wu || trEx(e.n).t !== 'w') return; const k = Math.max(0, ...e.sets.filter(s => s.done).map(s => Number(s.kg) || 0)); if(k) (lifts[e.n] = lifts[e.n] || []).push(k); }); });
  const L = Object.keys(lifts).filter(n => lifts[n].length > 1).map(n => [n, lifts[n]]).sort((a, b) => (b[1][b[1].length - 1] / b[1][0]) - (a[1][a[1].length - 1] / a[1][0])).slice(0, 3);
  h += L.map(([n, a]) => '<div class="nx-lift"><div class="nx-gl s">' + glyph(n) + '</div><span>' + esc(n) + '</span><b>' + fmtKg(a[0]) + ' → ' + fmtKg(a[a.length - 1]) + ' kg</b></div>').join('');
  const c = el('nx-card nx-block nx-tr', h); $$('[data-w]', c).forEach(b => b.onclick = () => trOpenWorkout(b.dataset.w)); return c; }
const rtw = trRenderWorkout; trRenderWorkout = function(box){ const r = rtw.apply(this, arguments); try{ if(trActive()){ live(box); return r; }
  if(ON[6]){ const hero = $('.tx-hero', box), nm = hero && $('.tx-hero-n', hero), rt = nm && trJSON(TR_RT, []).find(x => x.name === nm.textContent.trim());
    if(rt){ const names = rt.ex.filter(e => !e.wu).map(e => e.n), th = $('.tx-thumbs', hero); hero.classList.add('nx-hero'); const f = el('nx-hf', fig(names)); hero.insertBefore(f, hero.children[1]); if(th) th.outerHTML = '<ol class="nx-exl">' + rt.ex.filter(e => !e.wu).slice(0, 5).map(e => '<li><span>' + esc(e.n) + '</span><em>' + (e.sets || 3) + ' × ' + (e.reps || '8–12') + '</em></li>').join('') + '</ol>'; }
    $$('.tx-rt', box).forEach(q => { const m = $('.tx-rt-main', q), r2 = trJSON(TR_RT, []).find(x => x.id === m.dataset.rtedit), t = $('.tx-thumbs', q); if(r2 && t){ t.remove(); q.classList.add('nx-rt'); q.insertBefore(el('nx-rf', fig(r2.ex.filter(e => !e.wu).map(e => e.n))), q.firstChild); } }); }
  if(ON[8]){ const b = blockCard(), w = $('.tx-week', box); if(b && w) w.parentNode.insertBefore(b, w.nextSibling); } }catch(e){ console.warn(e); } return r; };

/* ---------- 7b: focus mode ---------- */
function nextOpen(a, from){ const E = a.ex, n = E.length; for(let q = 0; q < n; q++){ let i = (from + q) % n; const e = E[i]; if(e.ss){ let s = i; while(s > 0 && E[s - 1].ss === e.ss) s--; let best = null; for(let j = s; j < n && E[j].ss === e.ss; j++){ const k = E[j].sets.findIndex(x => !x.done); if(k >= 0 && (!best || k < best[1])) best = [j, k]; } if(best) return best; } else { const k = e.sets.findIndex(x => !x.done); if(k >= 0) return [i, k]; } } return null; }
function live(box){ if(!ON[7]){ closeFocus(); return; } const h = $('.tr-liveh', box); if(h && !$('#nx-fo', h)){ const b = document.createElement('button'); b.id = 'nx-fo'; b.className = 'tr-pill'; b.textContent = 'Focus'; b.onclick = () => { S.focus = true; S.ei = null; focus(); }; $('#tr-finish', h).parentNode.insertBefore(b, $('#tr-finish', h)); } if(S.focus) focus(); }
let ft = null; function closeFocus(){ S.focus = false; clearInterval(ft); const f = $('#nx-focus'); if(f) f.remove(); }
function focus(){ const a = trActive(); if(!a) return closeFocus(); let f = $('#nx-focus'); if(!f){ f = el('', '', 'nx-focus'); document.body.appendChild(f); }
  const nx = nextOpen(a, S.ei == null ? 0 : S.ei); if(S.ei == null) S.ei = nx ? nx[0] : 0; const ei = S.ei, e = a.ex[ei], x = trEx(e.n); let si = e.sets.findIndex(s => !s.done); const allDone = si < 0; if(allDone) si = e.sets.length - 1;
  const s = e.sets[si], prev = trPreviousGym(e.n, a.id)[si] || {}, tick = trTickOnly(e) || trIsCheck(e), num = !tick && (x.t === 'w' || x.t === 'b' || x.t === 'a'), tg = num ? trTarget(e.n, e.sets.length, e) : null, id = trImgId(e.n);
  const rest = trJSON('coachtrain:rest', null), resting = rest && rest.end > Date.now(); const P = k => prev[k] != null && prev[k] !== '' ? prev[k] : null;
  if(num){ if((s.kg === '' || s.kg == null) && (tg && tg.kg || P('kg'))) s._kg = tg && tg.kg || P('kg'); if(s.reps === '' || s.reps == null) s._r = P('reps'); }
  const step = (k, l, v, d) => '<div class="nx-st"><em>' + l + '</em><div><button data-s="' + k + ':-' + d + '" aria-label="Less">−</button><b class="' + (s[k] === '' || s[k] == null ? 'ghost' : '') + '">' + (v == null || v === '' ? '–' : fmtKg(v)) + '</b><button data-s="' + k + ':' + d + '" aria-label="More">+</button></div></div>';
  const tot = a.ex.reduce((q, z) => q + z.sets.length, 0), dn = a.ex.reduce((q, z) => q + z.sets.filter(w => w.done).length, 0);
  let h = '<div class="nx-f-top"><button id="nx-x">List</button><div class="nx-f-seg">' + a.ex.map((z, i) => '<button data-e="' + i + '" class="' + (i === ei ? 'on' : '') + '" aria-label="' + esc(z.n) + '"><i style="width:' + (z.sets.filter(w => w.done).length / Math.max(1, z.sets.length) * 100) + '%"></i></button>').join('') + '</div><span>' + dn + '/' + tot + '</span></div>';
  h += '<div class="nx-f-pic">' + fig([e.n], {box: '20 0 270 346'}) + '</div><div class="nx-f-n"><small>' + (e.wu ? 'Warm-up' : 'Exercise ' + (a.ex.slice(0, ei + 1).filter(z => !z.wu).length) + ' of ' + a.ex.filter(z => !z.wu).length) + (e.ss ? ' · superset ' + esc(e.ss) : '') + '</small><h1>' + esc(e.n) + '</h1><p>' + esc(trProgLine(e) || '') + '</p></div>';
  if(resting){ const nn = nextOpen(a, ei), ne = nn && a.ex[nn[0]]; h += '<div class="nx-f-rest"><svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="88" class="bg"/><circle cx="100" cy="100" r="88" class="fg" id="nx-rr"/></svg><div><b id="nx-rt"></b><em>rest</em></div></div>' + (ne ? '<div class="nx-f-next">Next: <b>' + esc(ne.n) + '</b>, set ' + (nn[1] + 1) + '</div>' : '') + '<div class="nx-f-two"><button data-rs="-15">−15 s</button><button data-rs="15">+15 s</button><button class="go" data-rs="skip">Skip rest</button></div>'; }
  else { h += '<div class="nx-f-sets">' + e.sets.map((q, i) => '<span class="' + (q.done ? 'done' : i === si ? 'on' : '') + '">' + (q.done ? (num && q.reps ? (q.kg ? fmtKg(q.kg) + '×' : '') + q.reps : TR_I.check) : i + 1) + '</span>').join('') + '</div>';
    if(num) h += (tg && tg.aim ? '<div class="nx-f-aim">Aim <b>' + esc(tg.aim) + '</b>' + (P('reps') ? '<span>last time ' + esc(trFmtSet(prev, x)) + '</span>' : '') + '</div>' : '') + '<div class="nx-f-steps">' + step('kg', x.t === 'b' ? '+kg' : 'kg', s.kg === '' || s.kg == null ? s._kg : s.kg, trStep(e.n) || 2.5) + step('reps', 'reps', s.reps === '' || s.reps == null ? s._r : s.reps, 1) + (trHasRir(e, x) ? step('rir', 'RIR', s.rir, 1) : '') + '</div>';
    h += allDone ? '<button class="nx-f-go" id="nx-nextx">' + (nx ? 'Next exercise' : 'Finish workout') + '</button>' : '<button class="nx-f-go" id="nx-do">' + (tick ? 'Set ' + (si + 1) + ' done' : 'Log set ' + (si + 1)) + '</button>'; }
  f.innerHTML = h;
  $('#nx-x', f).onclick = closeFocus; $$('[data-e]', f).forEach(b => b.onclick = () => { S.ei = +b.dataset.e; trRestStop(); focus(); });
  const save = fn => { const b = trActive(); fn(b.ex[ei].sets[si]); trSaveActive(b); };
  $$('[data-s]', f).forEach(b => b.onclick = () => { const [k, d] = b.dataset.s.split(':'); save(q => { let v = q[k] === '' || q[k] == null ? (k === 'kg' ? s._kg : k === 'reps' ? s._r : e.rir) : q[k]; v = Number(v) || 0; q[k] = Math.max(0, Math.round((v + Number(d)) * 100) / 100); if(k === 'rir') q[k] = Math.min(10, q[k]); }); try{ buzz(); }catch(_){} focus(); });
  const go = $('#nx-do', f); if(go) go.onclick = () => { if(num){ if((s.reps === '' || s.reps == null) && !s._r){ $('.nx-f-steps', f).classList.add('nudge'); return; } save(q => { if(q.kg === '' || q.kg == null) q.kg = s._kg || ''; if(q.reps === '' || q.reps == null) q.reps = s._r; }); } trToggleSet(ei + ':' + si); const b = trActive(), z = nextOpen(b, ei); const rs = trJSON('coachtrain:rest', null); if(z && !(rs && rs.end > Date.now())) S.ei = z[0]; focus(); };
  const nn = $('#nx-nextx', f); if(nn) nn.onclick = () => { if(!nx){ closeFocus(); return trFinish(); } S.ei = nx[0]; focus(); };
  $$('[data-rs]', f).forEach(b => b.onclick = () => { if(b.dataset.rs === 'skip'){ trRestStop(); const z = nextOpen(trActive(), ei); if(z) S.ei = z[0]; return focus(); } const r = trJSON('coachtrain:rest', null); if(!r) return; r.end += +b.dataset.rs * 1000; r.len = Math.max(r.len, (r.end - Date.now()) / 1000); trSave('coachtrain:rest', r); draw(); });
  clearInterval(ft); function draw(){ const r = trJSON('coachtrain:rest', null), t = $('#nx-rt'), c = $('#nx-rr'); if(!t) return; const l = r ? Math.max(0, r.end - Date.now()) : 0; if(l <= 0){ clearInterval(ft); const z = nextOpen(trActive(), ei); if(z) S.ei = z[0]; return focus(); } t.textContent = fmtDur(Math.round(l / 1000)); c.style.strokeDashoffset = 553 * (1 - l / 1000 / r.len); } if(resting){ draw(); ft = setInterval(draw, 250); } }

/* ---------- the switches ---------- */
const shut = () => { closeFocus(); $$('.sheet-backdrop.open').forEach(x => { try{ closeSheet(x.id); }catch(e){} }); };
const go = (k, sel) => { shut(); c2Go(k); setTimeout(() => { const t = sel && $(sel); if(t) scrollTo({top: Math.max(0, t.getBoundingClientRect().top + scrollY - 90), behavior: 'smooth'}); else scrollTo(0, 0); }, 900); };
const start = f => { shut(); if(!trActive()) trStart('p1-upper1'); setTimeout(() => { $$('.sheet-backdrop.open').forEach(x => closeSheet(x.id)); const a = trActive(); a.ex.forEach(e => { if(e.wu) e.sets.forEach(s => { s.done = true; }); }); trSaveActive(a); trRefresh(); scrollTo(0, 0); if(f){ S.focus = true; S.ei = null; focus(); } }, 900); };
const IDEAS = [
 [1, 'Clean-up pass', 'One font on every button, no blank gaps, no boxes inside boxes', () => go('today', '#c2-sh-food')],
 [2, 'The day line', 'Your day on one line: meals, gym, what is left', () => go('today', '.nx-line')],
 [3, 'Fair until the day is done', 'No red marks at lunchtime. Points build instead', () => go('today', '#c2-sh-body')],
 [4, 'Week, one story', 'A headline and one balance card, repeats gone', () => go('week')],
 [5, 'Insights, answer first', '12 weeks at a glance, then the detail', () => go('data')],
 [6, 'Up next shows your body', 'The muscles today\'s session works', () => { shut(); if(trActive()) trSaveActive(null); go('train'); }],
 [7, 'Focus mode', 'One set at a time, big buttons, full-screen rest', () => start(true)],
 [8, 'Block map', 'Six weeks, four sessions, and the lifts going up', () => { shut(); if(trActive()) trSaveActive(null); go('train', '.nx-block'); }],
 [9, 'Your usual, one tap', 'Log the meal you normally have from Today', () => go('today', '.nx-usual')]];
function apply(){ for(let i = 1; i <= 9; i++) H.classList.toggle('x' + i, !!ON[i]); }
function redraw(){ apply(); if(!ON[7]) closeFocus(); try{ renderDay(); }catch(e){} try{ renderWeek(); }catch(e){} try{ renderData(); }catch(e){} try{ trRefresh(); }catch(e){} }
function panel(){ const p = el('', '', 'nx-panel'), t = document.createElement('button'); t.id = 'nx-open';
  const all = () => Object.values(ON).every(Boolean);
  const draw = () => { t.textContent = 'Ideas'; p.innerHTML = '<div class="nx-p-h"><b>COACH, improved</b><button id="nx-all">' + (all() ? 'See it as it is now' : 'Turn all on') + '</button><button id="nx-cl" aria-label="Close">' + '✕' + '</button></div>' + IDEAS.map(i => '<div class="nx-i"><button class="nx-i-m" data-go="' + i[0] + '"><i>' + i[0] + '</i><span><b>' + i[1] + '</b><em>' + i[2] + '</em></span></button><button role="switch" aria-checked="' + ON[i[0]] + '" aria-label="' + i[1] + '" class="nx-sw" data-t="' + i[0] + '"></button></div>').join('') + '<p>Sample data. Tap an idea to see it, or flick its switch to compare with today\'s COACH.</p>';
    $('#nx-all', p).onclick = () => { const v = !all(); for(const k in ON) ON[k] = v; redraw(); draw(); }; $('#nx-cl', p).onclick = () => p.classList.remove('open');
    $$('[data-t]', p).forEach(b => b.onclick = () => { ON[b.dataset.t] = !ON[b.dataset.t]; redraw(); draw(); });
    $$('[data-go]', p).forEach(b => b.onclick = () => { const i = IDEAS[b.dataset.go - 1]; if(!ON[i[0]]){ ON[i[0]] = true; redraw(); draw(); } if(innerWidth < 900) p.classList.remove('open'); i[3](); }); };
  t.onclick = () => p.classList.toggle('open'); draw(); document.body.appendChild(p); document.body.appendChild(t); if(!/noideas/.test(location.hash)) p.classList.add('open'); }
window.NX = {ON, IDEAS, redraw, start: () => { apply(); panel(); redraw(); }};
})();
