/* ============================ Every nutrient, in Day, Week and Month wrapped (v256) ============================
   One flat page instead of boxes in boxes: what to eat next, your body (one list: it used to be shown twice),
   anything over its limit, then every nutrient. Everything opens: a part of the body to its own page, a nutrient
   to what too little and too much do (76-too-little-too-much.js) and where yours came from.
   w = nutrientWindow(dates); label = 'today' or 'on an average day'.
============================================================================================================== */
const EN_TONE = {red: 'bad', yellow: 'low', green: 'ok', grey: 'none'};
function enSpec(k, w){ return specForNutrient(k, w.entries || []); }
function enNames(a, max){ const x = a.slice(0, max).map(m => nutShort(m)); return a.length > max ? x.join(', ') + ' and ' + (a.length - max) + ' more' : andList(x); }
function nutShort(m){ return String(m.n).replace(/^(Thiamin|Riboflavin|Niacin|Biotin|Folate) \(.*\)$/, '$1').replace(/^Vitamin /, 'vitamin ').replace(/^(?!EPA)[A-Z](?=[a-z])/, c => c.toLowerCase()); }

// What to eat next, best first.
function enPlan(w, label){
  const r = reviewPlan(w, 4);
  if(!r.gaps.length) return '<div class="en-sec"><h4>Eat next</h4><p class="en-sub">Nothing measured came up short ' + esc(label) + '. Keep going as you are.</p></div>';
  if(!r.foods.length) return '';
  return '<div class="en-sec"><h4>Eat next</h4><p class="en-sub">' + r.gaps.length + ' nutrient' + (r.gaps.length === 1 ? ' is' : 's are') + ' short. These cover the most, best first.</p><ol class="en-plan">' +
    r.foods.map((f, i) => { const full = f.helps.filter(x => x.closes >= 1), part = f.helps.filter(x => x.closes < 1);
      return '<li style="--i:' + i + '"><i>' + (i + 1) + '</i><div><b>' + esc(f.name) + '</b><span class="en-am">' + f.portion + ' g · ' + f.kcal + ' kcal</span>' +
        '<p>' + (full.length ? 'Covers <em>' + esc(enNames(full, 4)) + '</em>' : '') + (part.length ? (full.length ? '. Helps with ' : 'Helps with ') + esc(enNames(part, full.length ? 3 : 4)) : '') + '.</p></div></li>'; }).join('') + '</ol></div>';
}

// Your body: worst first, drawn, each one a way in.
function enBody(w){
  const st = systemStandings(w), sev = {red: 0, yellow: 1, green: 2, grey: 3};
  st.sort((a, b) => sev[a.tone] - sev[b.tone] || (a.pct || 0) - (b.pct || 0));
  const work = st.filter(x => x.tone === 'red' || x.tone === 'yellow'), good = st.filter(x => x.tone === 'green'), dark = st.filter(x => x.tone === 'grey');
  const row = (x, i, fix) => {
    const over = x.s.all.map(k => w.specMap[k]).filter(m => m && m.limit && !m.info && nutrientState(m, w.vals[m.k]).s === 'bad');
    const why = x.tone === 'grey' ? 'Too little of it was measured to say' : [x.short.length ? 'Short on ' + enNames(x.short.map(s => s.m), 3) : '', over.length ? (x.short.length ? 'over on ' : 'Over on ') + enNames(over, 2) : ''].filter(Boolean).join(', ') || 'Has what it needs';
    let own = []; if(fix && x.short.length) try{ own = reviewPlan(w, 2, {only: x.short.map(s => s.k)}).foods; }catch(e){}
    return '<button class="en-sys t-' + EN_TONE[x.tone] + '" data-nrevsys="' + esc(x.s.k) + '" style="--i:' + i + '"><span class="en-art">' + libArt(x.s.k, x.tone === 'grey' ? 0 : x.pct) + '</span>' +
      '<span class="en-tx"><b>' + esc(x.s.n) + '</b><small>' + esc(why) + '</small>' + (own.length ? '<small class="en-fx">Start with <em>' + own.map(f => esc(f.name)).join('</em> or <em>') + '</em></small>' : '') + '</span>' +
      '<span class="en-pc">' + (x.tone === 'grey' ? '–' : x.pct + '<s>%</s>') + '</span></button>'; };
  const grp = (t, a, fix) => a.length ? '<h5>' + t + '<span>' + a.length + '</span></h5>' + a.map((x, i) => row(x, i, fix && i < 3)).join('') : '';
  return '<div class="en-sec"><h4>Your body</h4><p class="en-sub">Each part fills with how well you fed it. Tap one for what it needs and why.</p>' +
    grp('Needs work', work, true) + grp('Well fed', good) + grp('Can’t tell yet', dark) + '</div>';
}

// One nutrient, one line. The bar has its target at a fixed mark, so a full page of them can be read down.
function enNut(m, w, opt){
  opt = opt || {}; const v = w.vals[m.k], x = nutrientState(m, v), none = x.s === 'none', t = nrevTarget(m), best = opt.food && !m.limit && x.s !== 'ok' ? foodsRichIn(m.k, 1)[0] : null;
  return '<button class="en-nut t-' + x.s + '" data-nrevnut="' + esc(m.k) + '"><span class="en-nn">' + esc(m.n) + '</span>' +
    '<span class="en-nv">' + (none ? ((typeof isSourceless === 'function') && isSourceless(m.k) ? 'no source yet' : 'not measured') : '<b>' + nrevNum(v) + '</b> / ' + (m.limit ? 'max ' : '') + nrevNum(t) + ' ' + esc(nrevUnit(m.u))) + '</span>' +
    '<span class="en-br"><i style="width:' + (none ? 0 : Math.min(100, x.pct).toFixed(0)) + '%"></i></span>' + (opt.note ? '<small>' + opt.note + '</small>' : '') +
    (best ? '<small>Best source: <em>' + esc(best.name) + '</em>, ' + best.portion + ' g</small>' : '') + '</button>';
}
function enOver(w, label){
  const L = Object.keys(w.specMap).map(k => w.specMap[k]).filter(m => m.limit && !m.info && !m.unranged && nutrientState(m, w.vals[m.k]).s === 'bad'); if(!L.length) return '';
  const why = {freesugar: 'gut', sodium: 'heart', satfat: 'heart', transfat: 'heart'};
  return '<div class="en-sec"><h4>Over the limit</h4><p class="en-sub">Worth bringing down. Tap for why, and which foods it came from.</p>' +
    L.map(m => { const S = effSystems(m.k), k = why[m.k] || (S[0] && S[0].k), e = k && SYS_EFFECT[k][m.k]; return enNut(m, w, {note: e ? esc(e[1].split('. ')[0].replace(/\.$/, '') + '.') : ''}); }).join('') + '</div>';
}
function enGroups(w, label){
  const all = Object.keys(w.specMap).map(k => w.specMap[k]).filter(m => !m.unranged), ORD = {bad: 0, low: 1, ok: 2, none: 3}, SEG = {ok: 0, low: 1, bad: 2, none: 3};
  let h = '<div class="en-sec"><h4>Every nutrient</h4><p class="en-sub">' + (label === 'today' ? 'Today' : 'Your daily average') + ', against your targets. Tap a group to open it.</p>';
  NREV_GROUPS.forEach(g => { const st = all.filter(m => nutrientGroupOf(m.k) === g).map(m => { const s = nutrientState(m, w.vals[m.k]); return {m, s: s.s, pct: s.pct}; }); if(!st.length) return;
    const n = q => st.filter(y => y.s === q).length, open = !!nrevOpen[g], bits = [n('ok') && n('ok') + ' in range', n('low') + n('bad') && (n('low') + n('bad')) + ' to work on', n('none') && n('none') + ' not measured'].filter(Boolean);
    h += '<div class="en-g' + (open ? ' open' : '') + '"><button class="en-gh" data-nrevg="' + esc(g) + '" aria-expanded="' + open + '"><b>' + esc(g) + '</b><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>' +
      '<span class="en-seg">' + st.slice().sort((a, b) => SEG[a.s] - SEG[b.s]).map(x => '<i class="t-' + x.s + '"></i>').join('') + '</span><small>' + bits.join(' · ') + '</small></button>' +
      (open ? '<div class="en-gb">' + st.sort((a, b) => ORD[a.s] - ORD[b.s] || a.pct - b.pct).map(x => enNut(x.m, w, {food: true})).join('') + '</div>' : '') + '</div>'; });
  return h + '<div class="en-leg"><span class="t-ok"><i></i>In range</span><span class="t-low"><i></i>A bit off</span><span class="t-bad"><i></i>Well off</span><span class="t-none"><i></i>Not measured</span></div></div>';
}
function nutrientReviewHTML(w, label){ return '<div class="en">' + enPlan(w, label) + enBody(w) + enOver(w, label) + enGroups(w, label) + '</div>'; }

// One part of the body, for the day, week or month being reviewed.
function nutrientSystemHTML(key, w, label){
  const x = systemStandings(w).filter(q => q.s.k === key)[0]; if(!x) return '';
  const ORD = {bad: 0, low: 1, none: 3, ok: 2}, s = x.s, st = s.all.map(k => w.specMap[k]).filter(Boolean).map(m => Object.assign({m}, nutrientState(m, w.vals[m.k]))).sort((a, b) => ORD[a.s] - ORD[b.s] || a.pct - b.pct), gone = st.filter(q => q.s === 'none').length;
  return '<div class="en en-one t-' + EN_TONE[x.tone] + '"><button class="en-back" id="nrev-back"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>Every nutrient</button>' +
    '<div class="en-hero"><span class="en-art">' + libArt(key, x.tone === 'grey' ? 0 : x.pct) + '</span><div><h4>' + esc(s.n) + '</h4><strong>' + (x.tone === 'grey' ? '–' : x.pct + '%') + '</strong><small>' + (x.tone === 'grey' ? 'too little measured to say' : 'fed ' + esc(label)) + '</small></div></div>' +
    '<p class="en-why">' + esc((SYS_PAGE[key] || {}).why || s.blurb) + '</p>' +
    '<div class="en-sec"><h4>What it runs on</h4><p class="en-sub">Tap one to see what too little or too much does here.</p>' + st.map(q => enNut(q.m, w, {food: true, note: esc(s.does[q.m.k] || '')})).join('') +
    (gone ? '<p class="en-sub en-end">' + gone + ' had no figure in anything you logged. That’s missing data, not a shortfall.</p>' : '') + '</div>' + superFoodsHTML(key) + '</div>';
}
function wireNutrientReview(root, w, label, redraw){
  if(!root) return;
  const nuts = sys => root.querySelectorAll('[data-nrevnut]').forEach(r => r.onclick = () => { const spec = enSpec(r.dataset.nrevnut, w); if(!spec) return;
    // A review is of days already gone: a food in it must not open for editing on whatever day is on screen.
    openBreakdown(spec, w.entries || [], {sys: sys, days: Math.max(1, w.days || 1), label: label === 'today' ? 'Today' : 'Last ' + (w.days || 1) + ' days', noEdit: label !== 'today' || !!window.COACH_LAUNCH_ON}); });
  nuts();
  root.querySelectorAll('[data-nrevg]').forEach(el => el.onclick = () => { const g = el.dataset.nrevg, y = el.getBoundingClientRect().top; try{ tick(); }catch(e){} nrevOpen[g] = !nrevOpen[g]; redraw();
    const n = root.querySelector('[data-nrevg="' + g + '"]'), sc = n && n.closest('.ln-scroll, .sheet'); if(sc) sc.scrollTop += n.getBoundingClientRect().top - y; });
  root.querySelectorAll('[data-nrevsys]').forEach(el => el.onclick = () => { const k = el.dataset.nrevsys, sc = el.closest('.ln-scroll, .sheet'), at = sc ? sc.scrollTop : 0; try{ tick(); }catch(e){}
    root.innerHTML = nutrientSystemHTML(k, w, label); root.scrollIntoView({block: 'start'});
    const wire = () => { nuts(k); const b = root.querySelector('[data-shufsys]'); if(b) b.onclick = () => { const id = 'sys:' + k; shuffleAt[id] = (shuffleAt[id] || 0) + 4; root.innerHTML = nutrientSystemHTML(k, w, label); wire(); };
      root.querySelector('#nrev-back').onclick = () => { redraw(); if(sc) sc.scrollTop = at; }; };
    wire(); });
}
