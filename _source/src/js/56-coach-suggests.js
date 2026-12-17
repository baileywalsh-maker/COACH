/* v219: COACH suggests.
   One place where COACH acts like a coach across everything it measures. Three kinds:
   1. Targets to review - calories (the weight-trend engine that already existed), protein,
      carbs for training, hydration. Each one ASKS: Accept or Not now. Nothing moves on its own.
      A "Not now" (or an accept) quiets that one for 7 days.
   2. Habits to tighten - where the log keeps missing a target (fat over, protein short,
      water short, planned sessions missed), with where it comes from.
   3. What fuels your best sessions - every finished session gets a performance score
      (your lifts against your own recent best, plus your energy rating), lined up with what
      you ate that day AND the days before (the body lags), and with kinds of food. Only
      links big enough, with enough sessions on both sides, are shown, labelled strong or
      likely. It replaces "Your formula" so there is one answer, not two.
   Worked out from the log each time. Stored: only snoozes (coachcs:snooze) and the list
   of changes accepted (coachcs:log). */
const CS_SNOOZE = 'coachcs:snooze', CS_LOG = 'coachcs:log', CS_QUIET_DAYS = 7, CS_MIN_SESS = 12, CS_MIN_SIDE = 5;
const CS_I = {
  coach: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z"/></svg>',
  kcal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-6 1 1 2 2 3 2 0-2 0-4 0-6z"/></svg>',
  protein: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l9-9a3 3 0 1 1 3 3l-9 9a3 3 0 1 1-3-3z"/><path d="M8 13l3 3"/></svg>',
  carbs: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
  water: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/></svg>',
  fat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="7"/><path d="M12 6V3"/></svg>',
  gym: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12"/></svg>',
  lab: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6M10 3v6L5 19a1.5 1.5 0 0 0 1.3 2h11.4a1.5 1.5 0 0 0 1.3-2L14 9V3"/><path d="M7.5 15h9"/></svg>'
};
function csJ(k, d){ try{ const v = JSON.parse(CS.getItem(k)); return v == null ? d : v; }catch(e){ return d; } }
function csQuiet(key){ const s = csJ(CS_SNOOZE, {}); return !!(s[key] && s[key] > todayYMD()); }
function csSnooze(key){ const s = csJ(CS_SNOOZE, {}); s[key] = ymd(addDays(new Date(), CS_QUIET_DAYS)); lsSet(CS_SNOOZE, JSON.stringify(s)); }
function csLogPush(x){ const l = csJ(CS_LOG, []); l.unshift(Object.assign({date: todayYMD()}, x)); lsSet(CS_LOG, JSON.stringify(l.slice(0, 40))); }
function csKg(){ const k = Number(loadProfile().weight); return k > 30 && k < 300 ? k : null; }
const csR5 = v => Math.round(v / 5) * 5;

/* ---------- 1 + 2: targets and habits ---------- */
function csDays(n){ // the last n confirmed or eaten days before today
  const out = []; for(let i = 1; i <= 28 && out.length < n; i++){ const d = addDays(new Date(), -i), ds = ymd(d);
    const es = loadEntries(d).filter(e => !e.supp); if(!es.length) continue;
    out.push({ds, es, t: dayTargets(d) || {}}); }
  return out;
}
function csTrainPerWeek(){ // finished sessions a week, last 4 weeks
  const from = ymd(addDays(new Date(), -28)); return trIdx().filter(x => x.d >= from && x.s).length / 4;
}
function csTargets(){
  const out = [], kg = csKg(), T = targets || {};
  // Calories: the existing weight-trend engine.
  try{ const a = adaptSuggestion(); if(a && a.state === 'suggest' && !csQuiet('kcal'))
    out.push({key: 'kcal', icon: 'kcal', col: '#ffd36b', t: 'Calorie target', from: fmt0(a.from), to: fmt0(a.to), unit: 'kcal',
      why: (a.weekly > 0.05 ? 'Weight up ' : a.weekly < -0.05 ? 'Weight down ' : 'Weight steady at ') + Math.abs(a.weekly).toFixed(2) + ' kg a week while you averaged ' + fmt0(a.avgIntake) + ' kcal, so you burn about ' + fmt0(a.tdee) + '.',
      ev: 'From ' + a.weighIns + ' weigh-ins and ' + a.fullDays + ' confirmed days', apply: () => setTargets(macrosFor(a.to), 'adaptive', adaptWhy(a))}); }catch(e){}
  if(kg && T.protein && T.kcal){
    // Protein: 1.6-2.2 g per kg (Morton 2018 meta-analysis; ISSN position stand 2017).
    const gk = T.protein / kg;
    let to = null, why = '';
    if(gk < 1.55){ to = csR5(1.8 * kg); why = 'You\'re set at ' + gk.toFixed(1) + ' g per kg. Muscle gain from training levels off around 1.6 g/kg, so ' + gk.toFixed(1) + ' leaves some on the table.'; }
    else if(gk > 2.45){ to = csR5(2.2 * kg); why = 'You\'re set at ' + gk.toFixed(1) + ' g per kg. Past about 2.2 there\'s no extra muscle to gain, and those calories work harder as carbs for training.'; }
    if(to && Math.abs(to - T.protein) >= 10 && !csQuiet('protein')){
      const carbs = Math.max(0, Math.round((T.kcal - to * 4 - T.fat * 9) / 4));
      out.push({key: 'protein', icon: 'protein', col: '#c49bff', t: 'Protein target', from: Math.round(T.protein), to, unit: 'g', why,
        ev: 'Evidence: 1.6–2.2 g/kg for people who lift · carbs move to ' + carbs + ' g to keep calories the same',
        apply: () => setTargets(Object.assign({}, T, {protein: to, carbs}), 'manual', 'Protein to ' + to + ' g (COACH suggests, ' + (to / kg).toFixed(1) + ' g/kg)')});
    }
    // Carbs for training: 3+ sessions a week wants roughly 4-7 g/kg (ACSM/AND/DC 2016).
    const per = csTrainPerWeek(), ck = (T.carbs || 0) / kg;
    if(per >= 2.75 && ck < 4 && !csQuiet('carbs')){
      const fatTo = Math.max(Math.round(0.8 * kg), Math.round(T.kcal * 0.25 / 9));
      if(fatTo < T.fat - 5){
        const cTo = Math.max(0, Math.round((T.kcal - T.protein * 4 - fatTo * 9) / 4));
        if(cTo / kg >= ck + 0.4) out.push({key: 'carbs', icon: 'carbs', col: '#f3a65a', t: 'Carbs for your training', from: Math.round(T.carbs) + ' g carbs · ' + Math.round(T.fat) + ' g fat', to: cTo + ' g carbs · ' + fatTo + ' g fat', unit: '',
          why: 'You\'re training ' + per.toFixed(1) + ' times a week on ' + ck.toFixed(1) + ' g of carbs per kg. Sports nutrition guidance for that is 4–7 g/kg. Same calories, more of them as carbs.',
          ev: 'ACSM / Dietitians of Canada 2016 · fat stays at least 25% of calories',
          apply: () => setTargets(Object.assign({}, T, {fat: fatTo, carbs: cTo}), 'manual', 'Carbs ' + cTo + ' g / fat ' + fatTo + ' g for training (COACH suggests)')});
      }
    }
    // Hydration: a target set by hand that sits well under the 35 ml/kg rule.
    const p = loadProfile(), set = Number(p.waterTargetMl), rule = Math.round(kg * 35 / 250) * 250;
    if(set > 0 && set <= rule - 500 && !csQuiet('water'))
      out.push({key: 'water', icon: 'water', col: '#6fd3ff', t: 'Water target', from: (set / 1000).toFixed(2).replace(/0$/, '') + ' L', to: (rule / 1000).toFixed(2).replace(/0$/, '') + ' L', unit: '',
        why: 'You set it by hand below the usual 35 ml per kg for your weight. Training days still add on top.',
        ev: 'Back to following your weight; you can still change it on the Water card',
        apply: () => { setWaterSetting('waterTargetMl', 0); }});
  }
  return out;
}
function csHabits(){
  const out = [], days = csDays(14); if(days.length < 7) return out;
  const n = days.length, sum = (k) => days.map(d => d.es.reduce((a, e) => a + (Number(e[k]) || 0), 0));
  const top = (k, m) => { const by = {}; days.forEach(d => d.es.forEach(e => { const nm = shownName(e.name, e); by[nm] = (by[nm] || 0) + (Number(e[k]) || 0); }));
    return Object.keys(by).sort((a, b) => by[b] - by[a]).slice(0, m || 3).map(x => ({n: x, v: Math.round(by[x])})); };
  // Fat over.
  const fat = sum('fat'), fOver = days.filter((d, i) => d.t.fat && fat[i] > d.t.fat * 1.1).length;
  if(fOver >= Math.ceil(n * 0.5) && !csQuiet('h-fat')){
    const avg = fat.reduce((a, b) => a + b, 0) / n, tg = days[0].t.fat || targets.fat;
    out.push({key: 'h-fat', icon: 'fat', col: '#ff8a7a', t: 'Fat keeps running over', stat: fOver + ' of ' + n + ' days', big: Math.round(avg) + ' g', of: 'avg vs ' + Math.round(tg) + ' g',
      why: 'Most of it came from: ' + top('fat').map(x => x.n + ' (' + x.v + ' g)').join(', ') + '. Trimming one of those does most of the work.', open: 'fat'});
  }
  // Protein short.
  const pro = sum('protein'), pShort = days.filter((d, i) => d.t.protein && pro[i] < d.t.protein * 0.85).length;
  if(pShort >= Math.ceil(n * 0.5) && !csQuiet('h-protein')){
    const avg = pro.reduce((a, b) => a + b, 0) / n;
    const dense = (function(){ const seen = {}; days.forEach(d => d.es.forEach(e => { const k = Number(e.kcal) || 0, pr = Number(e.protein) || 0; if(k > 40 && pr * 4 / k >= 0.35) seen[shownName(e.name, e)] = 1; })); return Object.keys(seen).slice(0, 3); })();
    out.push({key: 'h-protein', icon: 'protein', col: '#c49bff', t: 'Protein keeps coming up short', stat: pShort + ' of ' + n + ' days', big: Math.round(avg) + ' g', of: 'avg vs ' + Math.round(days[0].t.protein || targets.protein) + ' g',
      why: dense.length ? 'Your easiest wins are things you already eat: ' + dense.join(', ') + '. One more serving most days closes the gap.' : 'An extra protein-rich serving most days closes the gap.', open: 'protein'});
  }
  // Carbs short on training days.
  const carbs = sum('carbs'), trainDays = new Set(trIdx().map(x => x.d));
  const tdays = days.map((d, i) => ({d, c: carbs[i]})).filter(x => trainDays.has(x.d.ds));
  const cShort = tdays.filter(x => x.d.t.carbs && x.c < x.d.t.carbs * 0.8).length;
  if(tdays.length >= 3 && cShort >= Math.ceil(tdays.length * 0.6) && !csQuiet('h-carbs'))
    out.push({key: 'h-carbs', icon: 'carbs', col: '#f3a65a', t: 'Low carbs on gym days', stat: cShort + ' of ' + tdays.length + ' gym days', big: Math.round(tdays.reduce((a, x) => a + x.c, 0) / tdays.length) + ' g', of: 'avg on gym days',
      why: 'Carbs are what your muscles run on in a session. A carb-based meal 2–4 hours before, plus a snack 30–60 minutes before, is the simple fix.', open: 'carbs'});
  // Water short.
  let hs = 0, hn = 0; days.forEach(d => { try{ const h = hydDay(asDate(d.ds)); if(h.any){ hn++; if(h.total < h.target * 0.75) hs++; } }catch(e){} });
  if(hn >= 7 && hs >= Math.ceil(hn * 0.5) && !csQuiet('h-water'))
    out.push({key: 'h-water', icon: 'water', col: '#6fd3ff', t: 'Water under target', stat: hs + ' of ' + hn + ' days', big: '<75%', of: 'of target',
      why: 'Even 2% dehydration takes the edge off strength and focus. A big glass with each meal gets most of the way.', open: 'hyd'});
  // Planned sessions missed.
  try{
    const weeks = [1, 2, 3, 4].map(k => planMon(addDays(new Date(), -7 * k))).map(m => ({m, p: planCount(m), d: trIdx().filter(x => x.d >= m && x.d < ymd(addDays(parseYMD(m), 7)) && x.s).length})).filter(w => w.p > 0);
    if(weeks.length >= 3 && !csQuiet('h-plan')){
      const p = weeks.reduce((a, w) => a + w.p, 0) / weeks.length, d = weeks.reduce((a, w) => a + w.d, 0) / weeks.length;
      if(d <= p - 0.75) out.push({key: 'h-plan', icon: 'gym', col: '#7fe0b0', t: 'Plan what you\'ll hit', stat: d.toFixed(1) + ' of ' + p.toFixed(1) + ' a week', big: Math.round(d) + ' days', of: 'you actually train',
        why: 'You\'ve planned about ' + Math.round(p) + ' and done about ' + d.toFixed(1) + ' over ' + weeks.length + ' weeks. Planning ' + Math.max(1, Math.round(d)) + ' and nailing them builds more than planning ' + Math.round(p) + ' and missing one.', plan: true});
      else if(weeks.every(w => w.d >= w.p) && p < 5) out.push({key: 'h-plan', icon: 'gym', col: '#7fe0b0', t: 'Ready for one more?', stat: weeks.length + ' weeks, every session done', big: Math.round(p) + ' days', of: 'planned and hit',
        why: 'You\'ve done every planned session for ' + weeks.length + ' weeks straight. If recovery feels good, one more day is the next step.', plan: true});
    }
  }catch(e){}
  return out;
}

/* ---------- 3: what fuels your best sessions ---------- */
// Kinds of food, from the name and what's in it.
const CS_GROUPS = [
  {k: 'starch', n: 'Starchy carbs', test: (nm, e) => /\b(rice|pasta|bread|bagel|toast|potato|oats?|porridge|noodle|wrap|tortilla|cereal|granola|crumpet|couscous|quinoa|muesli|pitta|roll\b|baguette|chips)\b/.test(nm)},
  {k: 'sugar', n: 'Quick sugars', test: (nm, e) => /\b(sweets?|haribo|jelly|jaffa|candy|gummy|chocolate|biscuit|cookie|cake|donut|doughnut|honey|jam|syrup|fizzy|cola|lucozade|gatorade|powerade|juice|smoothie|sorbet)\b/.test(nm) || ((Number(e.sugar) || 0) >= 15 && (Number(e.sugar) || 0) >= (Number(e.carbs) || 0) * 0.6)},
  {k: 'fruit', n: 'Fruit', test: nm => /\b(banana|apple|grapes?|berries|berry|orange|mango|pineapple|dates?|raisins|melon|kiwi|pear|peach|plum|strawberr)/.test(nm)},
  {k: 'fatty', n: 'A fatty meal', test: (nm, e) => { const k = Number(e.kcal) || 0, f = Number(e.fat) || 0; return f >= 25 || (k >= 300 && f * 9 / k >= 0.5); }},
  {k: 'dairy', n: 'Dairy', test: nm => /\b(milk|cheese|cheddar|yogh?urt|skyr|quark|cream|butter|latte|cappuccino|flat white|milkshake)\b/.test(nm)},
  {k: 'shake', n: 'A protein shake', test: nm => /\b(whey|protein shake|protein powder|huel|myprotein|isolate|casein|mass gainer|grenade shake|shake)\b/.test(nm)},
  {k: 'fast', n: 'Fast food', test: (nm, e) => { try{ const b = splitName(e.name, e).brand; return !!b && /mcdonald|kfc|burger king|five guys|wendy|taco bell|domino|pizza hut|papa john|greggs|subway|nando|popeyes/i.test(b); }catch(x){ return false; } }},
  {k: 'caffeine', n: 'Caffeine', test: nm => /\b(coffee|espresso|americano|latte|cappuccino|flat white|mocha|cold brew|red bull|monster|celsius|pre.?workout|energy drink|caffeine|prime energy)\b/.test(nm)}
];
function csGroupsOf(es){ const g = new Set(); es.forEach(e => { const nm = String(e.name || '').toLowerCase(); CS_GROUPS.forEach(G => { try{ if(G.test(nm, e)) g.add(G.k); }catch(x){} }); }); return g; }
function csValOf(x, s){ // one set's strength value: est. max for loaded lifts, reps for bodyweight/assisted
  if(!s || !s.done) return 0;
  if(x.t === 'c' || x.t === 't') return 0;
  if(x.t === 'a') return Number(s.reps) || 0;
  const e1 = trE1rm(s.kg, s.reps); if(e1 > 0) return e1;
  return x.t === 'b' ? (Number(s.reps) || 0) : 0;
}
// Every finished session: performance, plus what came before it.
function csSessions(){
  const idx = trIdx().filter(x => x.s).slice().sort((a, b) => a.s - b.s);
  const hist = {}, out = []; let prev = null;
  const kg = csKg() || 75;
  idx.forEach(x => {
    const w = trLoadW(x.id); if(!w) return;
    // Strength: each lift's best set against its own best in the 60 days before.
    const ratios = [];
    (w.ex || []).forEach(e => { const X = trEx(e.n); let v = 0; (e.sets || []).forEach(s => { v = Math.max(v, csValOf(X, s)); }); if(!(v > 0)) return;
      const h = (hist[e.n] = hist[e.n] || []), norm = h.filter(p => p.t >= x.s - 60 * 864e5).reduce((a, p) => Math.max(a, p.v), 0);
      if(norm > 0) ratios.push(v / norm); h.push({t: x.s, v}); });
    ratios.sort((a, b) => a - b);
    const str = ratios.length >= 2 ? ratios[Math.floor(ratios.length / 2)] * 100 : null;
    const rest = prev ? Math.round((parseYMD(x.d) - parseYMD(prev)) / 864e5) : null; prev = x.d;
    if(str == null && !x.en) return;
    const d = asDate(x.d), y1 = loadEntries(addDays(d, -1)).filter(e => !e.supp), y2 = loadEntries(addDays(d, -2)).filter(e => !e.supp);
    if(!y1.length && !loadEntries(d).length) return;  // no food logged around it: nothing to learn from
    let m = null; try{ m = fuelModel(x.d, {T: x.s, wid: x.id}); }catch(e){}
    const sum = (es, k) => es.reduce((a, e) => a + (Number(e[k]) || 0), 0);
    let k3 = 0, t3 = 0; for(let i = 1; i <= 3; i++){ const dd = addDays(d, -i), es = loadEntries(dd).filter(e => !e.supp), t = dayTargets(dd) || {}; if(es.length && t.kcal){ k3 += sum(es, 'kcal'); t3 += t.kcal; } }
    const ty = dayTargets(addDays(d, -1)) || {};
    let hy = null; try{ const h = hydDay(addDays(d, -1)); if(h.any) hy = h.total / h.target * 100; }catch(e){}
    const before = m ? m.foods.filter(f => f.inWin && f.e).map(f => f.e) : [];
    const hr = new Date(x.s).getHours();
    out.push({id: x.id, d: x.d, str, en: Number(x.en) || null,
      f: {gauge: m ? m.score : null, c4: m ? m.cWin : null, f2: m ? m.f2 : null,
          cY: y1.length ? sum(y1, 'carbs') / kg : null, cY2: y2.length ? sum(y2, 'carbs') / kg : null,
          k3: t3 ? k3 / t3 * 100 : null, pY: y1.length && ty.protein ? sum(y1, 'protein') / ty.protein * 100 : null, hY: hy, rest,
          tod: hr < 12 ? 'Morning' : hr < 17 ? 'Afternoon' : 'Evening'},
      gB: csGroupsOf(before), gY: csGroupsOf(y1.filter(e => { try{ return new Date(fuelEatAt(e, ymd(addDays(d, -1)))).getHours() >= 15; }catch(z){ return true; } }))});
  });
  return out;
}
const CS_NUM = [
  {k: 'gauge', n: 'Fuel Gauge at the start', lag: 'same day', fmt: v => Math.round(v), unit: ''},
  {k: 'c4', n: 'carbs in the 4 h before', lag: 'same day', fmt: v => Math.round(v) + ' g', unit: 'g'},
  {k: 'f2', n: 'fat in the 2 h before', lag: 'same day', fmt: v => Math.round(v) + ' g', unit: 'g', low: true},
  {k: 'cY', n: 'carbs the day before', lag: 'day before', fmt: v => v.toFixed(1) + ' g/kg'},
  {k: 'cY2', n: 'carbs two days before', lag: '2 days before', fmt: v => v.toFixed(1) + ' g/kg'},
  {k: 'k3', n: 'of target calories over the 3 days before', lag: 'last 3 days', fmt: v => Math.round(v) + '%'},
  {k: 'pY', n: 'of target protein the day before', lag: 'day before', fmt: v => Math.round(v) + '%'},
  {k: 'hY', n: 'of target water the day before', lag: 'day before', fmt: v => Math.round(v) + '%'},
  {k: 'rest', n: 'days of rest before', lag: 'recovery', fmt: v => Math.round(v) + (Math.round(v) === 1 ? ' day' : ' days')}
];
function csStats(a){ const n = a.length, m = a.reduce((x, y) => x + y, 0) / n, v = n > 1 ? a.reduce((x, y) => x + (y - m) * (y - m), 0) / (n - 1) : 0; return {n, m, sd: Math.sqrt(v)}; }
function csCompare(hi, lo, floor){ // effect size (Cohen's d) with both sides big enough
  if(hi.length < CS_MIN_SIDE || lo.length < CS_MIN_SIDE) return null;
  // A floor on the spread: session-to-session noise is never really zero (about 2% of strength, or 0.4 on the energy scale),
  // so a handful of very even sessions can't look more certain than they are.
  const A = csStats(hi), B = csStats(lo), sp = Math.max(floor || 0, Math.sqrt(((A.n - 1) * A.sd * A.sd + (B.n - 1) * B.sd * B.sd) / (A.n + B.n - 2)) || 1e-9);
  const d = (A.m - B.m) / sp;
  const conf = Math.abs(d) >= 0.8 && Math.min(A.n, B.n) >= 8 ? 'strong' : Math.abs(d) >= 0.5 ? 'likely' : null;
  return {A, B, d, conf};
}
function csFindings(){
  const S = csSessions();
  const withStr = S.filter(s => s.str != null), withEn = S.filter(s => s.en);
  const useStr = withStr.length >= CS_MIN_SESS, base = useStr ? withStr : withEn, M = useStr ? (s => s.str) : (s => s.en);
  const res = {n: base.length, nAll: S.length, metric: useStr ? 'strength' : 'energy', ready: base.length >= CS_MIN_SESS, found: [], weak: []};
  if(!res.ready) return res;
  const R0 = () => useStr ? 2 : 0.4;
  const nice = v => v >= 20 ? Math.round(v / 5) * 5 : v >= 2 ? Math.round(v * 2) / 2 : Math.round(v * 10) / 10;
  CS_NUM.forEach(F => {
    const pts = base.filter(s => s.f[F.k] != null && isFinite(s.f[F.k])); if(pts.length < CS_MIN_SIDE * 2) return;
    const vals = pts.map(s => s.f[F.k]).sort((a, b) => a - b), med = vals[Math.floor(vals.length / 2)];
    // Split at the middle value; with ties, put the tied sessions on whichever side keeps both halves fairer.
    const geq = pts.filter(s => s.f[F.k] >= med).length, gt = pts.filter(s => s.f[F.k] > med).length;
    const useGt = Math.abs(gt - (pts.length - gt)) < Math.abs(geq - (pts.length - geq));
    const inHi = s => useGt ? s.f[F.k] > med : s.f[F.k] >= med;
    const hi = pts.filter(inHi).map(M), lo = pts.filter(s => !inHi(s)).map(M);
    const c = csCompare(hi, lo, R0()); if(!c) return;
    const better = c.d >= 0 ? 'hi' : 'lo', cut = nice(med);
    // Always told from the better side ("better after less fat"), so the size is what matters, not the sign.
    const item = {k: F.k, lag: F.lag, conf: c.conf, d: Math.abs(c.d),
      side: (better === 'hi' ? 'more than ' : 'less than ') + F.fmt(cut) + ' ' + F.n.replace(/^Fuel Gauge.*/, '').trim(),
      label: F.k === 'gauge' ? (better === 'hi' ? 'a Fuel Gauge of ' + cut + '+' : 'a Fuel Gauge under ' + cut) : (better === 'hi' ? F.fmt(cut) + '+ ' : 'under ' + F.fmt(cut) + ' ') + F.n,
      a: better === 'hi' ? c.A : c.B, b: better === 'hi' ? c.B : c.A};
    (c.conf ? res.found : res.weak).push(item);
  });
  // Time of day: best bucket vs the rest.
  ['Morning', 'Afternoon', 'Evening'].forEach(t => {
    const a = base.filter(s => s.f.tod === t).map(M), b = base.filter(s => s.f.tod !== t).map(M), c = csCompare(a, b, R0());
    if(c && c.d > 0) (c.conf ? res.found : res.weak).push({k: 'tod-' + t, lag: 'timing', conf: c.conf, d: c.d, label: 'training in the ' + t.toLowerCase(), a: c.A, b: c.B});
  });
  // Kinds of food, in the 4 h before and the evening before.
  CS_GROUPS.forEach(G => [['gB', 'in the 4 h before', 'same day'], ['gY', 'the evening before', 'day before']].forEach(([w, when, lag]) => {
    const a = base.filter(s => s[w].has(G.k)).map(M), b = base.filter(s => !s[w].has(G.k)).map(M), c = csCompare(a, b, R0()); if(!c) return;
    (c.conf ? res.found : res.weak).push({k: G.k + w, lag, conf: c.conf, d: c.d, food: true, label: G.n.toLowerCase() + ' ' + when, a: c.A, b: c.B, neg: c.d < 0});
  }));
  res.found.sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
  return res;
}
function csDiffText(R, f){ // "6% stronger" / "+0.7 energy"
  const diff = f.a.m - f.b.m;
  if(R.metric === 'strength') return (Math.abs(diff) < 0.5 ? 'about the same' : Math.abs(diff).toFixed(Math.abs(diff) < 3 ? 1 : 0) + '% ' + (diff > 0 ? 'stronger' : 'weaker'));
  return (diff > 0 ? '+' : '−') + Math.abs(diff).toFixed(1) + ' energy';
}

/* ---------- the sheet ---------- */
let csMemo = {t: 0, n: 0};
function csCount(fresh){ if(!fresh && Date.now() - csMemo.t < 4000) return csMemo.n; let n = 0; try{ n = csTargets().length + csHabits().length; }catch(e){} csMemo = {t: Date.now(), n}; return n; }
function csOpen(focus){
  const tg = csTargets(), hb = csHabits(), R = csFindings();
  const done = csJ(CS_LOG, []);
  let h = '<div class="db-h"><div><div class="cs-brand">' + CS_I.coach + '<span>COACH suggests</span></div><div class="db-sub">From ' + R.nAll + ' sessions and your last 2 weeks of food</div></div><button class="db-x" data-db-close aria-label="Close">✕</button></div>';
  h += '<div class="cs-sum"><div><b>' + tg.length + '</b><span>target' + (tg.length === 1 ? '' : 's') + ' to review</span></div><div><b>' + hb.length + '</b><span>habit' + (hb.length === 1 ? '' : 's') + ' to tighten</span></div><div><b>' + R.found.length + '</b><span>link' + (R.found.length === 1 ? '' : 's') + ' found</span></div></div>';
  // Targets
  h += '<div class="db-sec">Targets to review</div>';
  h += tg.length ? tg.map(x => '<div class="cs-card" data-cs="' + x.key + '"><div class="cs-top"><span class="cs-ic" style="--c:' + x.col + '">' + CS_I[x.icon] + '</span><b>' + esc(x.t) + '</b></div>' +
      '<div class="cs-move"><span class="cs-from">' + esc(String(x.from)) + (x.unit ? ' ' + x.unit : '') + '</span><i>→</i><span class="cs-to" style="color:' + x.col + '">' + esc(String(x.to)) + (x.unit ? ' ' + x.unit : '') + '</span></div>' +
      '<p class="cs-why">' + esc(x.why) + '</p><div class="cs-ev">' + esc(x.ev) + '</div>' +
      '<div class="cs-btns"><button class="cs-yes" data-cs-yes="' + x.key + '">Accept</button><button class="cs-no" data-cs-no="' + x.key + '">Not now</button></div></div>').join('')
    : '<div class="cs-ok">' + CS_I.coach + '<span>Your targets fit what the log shows. Nothing to change.</span></div>';
  // Habits
  if(hb.length){
    h += '<div class="db-sec">Habits to tighten</div>' + hb.map(x => '<div class="cs-card hb" data-cs="' + x.key + '"><div class="cs-top"><span class="cs-ic" style="--c:' + x.col + '">' + CS_I[x.icon] + '</span><b>' + esc(x.t) + '</b><em>' + esc(x.stat) + '</em></div>' +
      '<div class="cs-big"><b style="color:' + x.col + '">' + esc(x.big) + '</b><span>' + esc(x.of) + '</span></div><p class="cs-why">' + esc(x.why) + '</p>' +
      '<div class="cs-btns">' + (x.open ? '<button class="cs-yes ghost" data-cs-see="' + x.open + '">See yesterday\'s breakdown</button>' : '') + (x.plan ? '<button class="cs-yes ghost" data-cs-plan="1">Plan next week</button>' : '') +
      '<button class="cs-no" data-cs-no="' + x.key + '">Got it</button></div></div>').join('');
  }
  // Performance
  h += '<div class="db-sec" id="cs-perf">What fuels your best sessions</div>';
  if(!R.ready){
    h += '<div class="cs-learn"><div class="cs-top"><span class="cs-ic" style="--c:#8fb4ff">' + CS_I.lab + '</span><b>Still learning</b><em>' + R.n + ' of ' + CS_MIN_SESS + '</em></div>' +
      '<div class="db-tbar"><i style="width:' + Math.min(100, R.n / CS_MIN_SESS * 100) + '%;background:#8fb4ff"></i></div>' +
      '<p class="cs-why">Every finished session with food logged around it counts. At ' + CS_MIN_SESS + ', COACH lines each one up with what you ate that day and the days before, and shows what your best sessions have in common.</p></div>';
  } else {
    h += '<p class="cs-perf-how">Performance = ' + (R.metric === 'strength' ? 'your lifts against your own best of the last 60 days' : 'your energy rating after each session') + '. ' + R.n + ' sessions. Each link compares sessions with and without it.</p>';
    if(!R.found.length) h += '<div class="cs-ok">' + CS_I.lab + '<span>No clear links yet. Nothing you eat stands out either way so far.</span></div>';
    R.found.slice(0, 8).forEach(f => {
      const good = f.d > 0, mx = Math.max(f.a.m, f.b.m) || 1, lo = R.metric === 'strength' ? Math.min(f.a.m, f.b.m) - 6 : 0;
      const w = v => Math.max(6, Math.min(100, (v - lo) / (mx - lo) * 100)).toFixed(0);
      h += '<div class="cs-find ' + (good ? 'up' : 'dn') + '"><div class="cs-ft"><span class="cs-lag">' + esc(f.lag) + '</span><span class="cs-conf ' + f.conf + '">' + f.conf + '</span></div>' +
        '<div class="cs-fs">' + (good ? 'Better after ' : 'Worse after ') + '<b>' + esc(f.label) + '</b></div>' +
        '<div class="cs-cmp"><div><span>With</span><i><em style="width:' + w(f.a.m) + '%"></em></i><b>' + (R.metric === 'strength' ? f.a.m.toFixed(0) + '%' : f.a.m.toFixed(1)) + '</b><small>' + f.a.n + '</small></div>' +
        '<div><span>Without</span><i><em class="b" style="width:' + w(f.b.m) + '%"></em></i><b>' + (R.metric === 'strength' ? f.b.m.toFixed(0) + '%' : f.b.m.toFixed(1)) + '</b><small>' + f.b.n + '</small></div></div>' +
        '<div class="cs-fd">' + csDiffText(R, f) + (good ? '' : ' with it') + '</div></div>';
    });
    if(R.weak.length) h += '<p class="db-note">Checked and too small to call (yet): ' + esc(R.weak.slice(0, 6).map(f => f.label).join(', ')) + '.</p>';
  }
  if(done.length) h += '<div class="db-sec">Changes you accepted</div><div class="cs-hist">' + done.slice(0, 5).map(x => '<div><span>' + esc(x.t) + '</span><small>' + esc(x.from) + ' → ' + esc(x.to) + ' · ' + parseYMD(x.date).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'}) + '</small></div>').join('') + '</div>';
  h += '<details class="cs-how"><summary>How COACH decides</summary><p>Targets only change when you tap Accept. Each suggestion waits for enough data (calories: 6 weigh-ins and 10 confirmed days; habits: 7+ days; session links: ' + CS_MIN_SESS + ' sessions with 5+ on each side) and goes quiet for a week after Accept or Not now.</p>' +
    '<p>Session links look at the same day (Fuel Gauge, carbs in the 4 h before, fat in the 2 h before), the day before and two days before (carbs per kg, protein, water), the 3 days before (calories), rest days and time of day, plus kinds of food in the 4 h before and the evening before. Your body lags, so the days before often matter more than the meal before.</p>' +
    '<p><b>Strong</b> = a big difference with 8+ sessions each side. <b>Likely</b> = a clear difference, fewer sessions. These are your patterns, not proof of cause.</p></details>';
  dbSheet(h);
  const bd = document.getElementById('db-bd');
  bd.querySelectorAll('[data-cs-yes]').forEach(b => b.onclick = () => {
    const x = csTargets().find(t => t.key === b.dataset.csYes); if(!x) return csOpen();
    try{ x.apply(); }catch(e){}
    csLogPush({key: x.key, t: x.t, from: String(x.from) + (x.unit ? ' ' + x.unit : ''), to: String(x.to) + (x.unit ? ' ' + x.unit : '')}); csSnooze(x.key);
    try{ buzz('big'); }catch(e){} try{ renderDay(); }catch(e){} csCount(true); const rr = document.getElementById('cs-row'); if(rr) rr.dataset.n = ''; csRenderHome(); csOpen(); fwToast(x.t + ' updated');
  });
  bd.querySelectorAll('[data-cs-no]').forEach(b => b.onclick = () => { csSnooze(b.dataset.csNo); csCount(true); const rr = document.getElementById('cs-row'); if(rr) rr.dataset.n = ''; csRenderHome(); csOpen(); });
  bd.querySelectorAll('[data-cs-see]').forEach(b => b.onclick = () => dbOpen(ymd(addDays(new Date(), -1)), b.dataset.csSee));
  bd.querySelectorAll('[data-cs-plan]').forEach(b => b.onclick = () => { dbClose(); try{ planOpen(ymd(addDays(parseYMD(planMon(new Date())), 7))); }catch(e){} });
  if(focus === 'perf') setTimeout(() => { const p = bd.querySelector('#cs-perf'); if(p) p.scrollIntoView({block: 'start', behavior: 'smooth'}); }, 420);
}

/* ---------- where it shows ---------- */
// Home (Eat): a slim row, only when there is something to decide.
function csRenderHome(){
  try{
    const day = document.getElementById('view-day'); if(!day) return;
    let row = document.getElementById('cs-row'); const n = csCount(); if(row && row.dataset.n === String(n) && row.dataset.day === todayYMD() && ymd(currentDate) === todayYMD()) return;
    if(!n || ymd(currentDate) !== todayYMD()){ if(row) row.remove(); return; }
    if(!row){ row = document.createElement('button'); row.id = 'cs-row'; row.className = 'cs-row';
      const after = document.getElementById('fg-card') || document.getElementById('c2-week');
      if(after && after.parentNode === day) day.insertBefore(row, after.nextSibling); else day.insertBefore(row, day.firstChild);
      row.onclick = () => csOpen(); }
    const first = (csTargets()[0] || csHabits()[0] || {}).t || '';
    row.dataset.n = String(n); row.dataset.day = todayYMD();
    row.innerHTML = '<span class="cs-rmark">' + CS_I.coach + '<i>' + n + '</i></span><span class="cs-rt"><small>COACH suggests</small><b>' + esc(first) + (n > 1 ? ' <em>+' + (n - 1) + ' more</em>' : '') + '</b></span><span class="fs2-go">›</span>';
  }catch(e){}
}
(function(){ const base = renderDay; renderDay = function(){ const r = base.apply(this, arguments); try{ csRenderHome(); }catch(e){} return r; }; })();

// Train insights: one card instead of "Your formula".
trFuelCardHTML = function(){
  let R = null; try{ R = csFindings(); }catch(e){}
  if(!R) return '';
  const top = R.found.slice(0, 3);
  return '<div class="section-title">What fuels your best sessions<small class="tr-sh-r">' + (R.ready ? R.n + ' sessions' : R.n + ' of ' + CS_MIN_SESS) + '</small></div>' +
    '<button class="tr-card cs-tcard" id="fu-ins">' + (R.ready
      ? (top.length ? top.map(f => '<span class="cs-tl ' + (f.d > 0 ? 'up' : 'dn') + '"><i>' + (f.d > 0 ? '▲' : '▼') + '</i><span>' + (f.d > 0 ? 'Better after ' : 'Worse after ') + '<b>' + esc(f.label) + '</b></span><em>' + csDiffText(R, f) + '</em></span>').join('') : '<span class="cs-tl"><span>No clear links yet. Keep logging.</span></span>')
      : '<span class="cs-tl"><span>Learning: ' + R.n + ' of ' + CS_MIN_SESS + ' sessions with food logged around them.</span></span><span class="db-tbar" style="display:block;margin-top:8px"><i style="display:block;width:' + Math.min(100, R.n / CS_MIN_SESS * 100) + '%;background:#8fb4ff"></i></span>') +
    '<span class="cs-tgo">Open COACH suggests ›</span></button>';
};
trFuelOpen = function(){ csOpen('perf'); };
// The tip before a lift names the strongest link.
(function(){ const base = trFuelTip; trFuelTip = function(w){
  let s = ''; try{ const a = w && w.start ? null : trActive(), m = w && w.start ? fuelModel(w.d, {T: w.start, wid: w.id}) : a ? fuelModel(a.d) : null;
    if(m) s += (w ? 'You started on <b>' : 'Fuel Gauge <b>') + m.score + '</b> (' + esc(m.word.toLowerCase()) + ')'; }catch(e){}
  try{ const R = csFindings(), f = R.found.find(x => x.d > 0); if(f) s += (s ? '. ' : '') + 'Your best sessions follow <b>' + esc(f.label) + '</b> <span>(' + f.conf + ')</span>'; }catch(e){}
  return s || base.apply(this, arguments);
}; })();

// Week wrapped: what COACH suggests for next week.
(function(){ const dp = dePeriod; dePeriod = function(monthly){ const r = dp.apply(this, arguments);
  try{ const box = document.getElementById('ln-in'), at = box && box.querySelector('#de-export, #de-old'); if(!at) return r;
    const items = csTargets().concat(csHabits()); let R = null; try{ R = csFindings(); }catch(e){}
    const f = R && R.found[0];
    if(!items.length && !f) return r;
    at.insertAdjacentHTML('beforebegin', '<div class="ln-card ln-rise cs-wrap" style="--d:10"><div class="ln-lab">COACH suggests<span>' + (items.length ? items.length + ' to review' : 'one pattern') + '</span></div>' +
      items.slice(0, 3).map(x => '<div class="cs-wl"><span class="cs-ic" style="--c:' + x.col + '">' + CS_I[x.icon] + '</span><span>' + esc(x.t) + (x.to ? ' <em>→ ' + esc(String(x.to)) + (x.unit ? ' ' + x.unit : '') + '</em>' : '') + '</span></div>').join('') +
      (f ? '<div class="cs-wl"><span class="cs-ic" style="--c:#8fb4ff">' + CS_I.lab + '</span><span>' + (f.d > 0 ? 'Best sessions follow ' : 'Weaker sessions follow ') + esc(f.label) + '</span></div>' : '') +
      '<button class="pl-btn" id="cs-wrapgo">' + CS_I.coach + 'Open COACH suggests</button></div>');
    document.getElementById('cs-wrapgo').onclick = () => { try{ tick(); }catch(e){} csOpen(); };
  }catch(e){}
  return r; }; })();

// Trainer and Muse see the same list.
(function(){
  const sn = ptSnapshot; ptSnapshot = function(){ const s = sn.apply(this, arguments);
    try{ s.coachSuggests = {targets: csTargets().map(x => ({t: x.t, from: String(x.from), to: String(x.to), unit: x.unit})), habits: csHabits().map(x => ({t: x.t, stat: x.stat})),
      links: (function(){ const R = csFindings(); return R.found.slice(0, 6).map(f => ({better: f.d > 0, after: f.label, conf: f.conf, diff: csDiffText(R, f)})); })()}; }catch(e){}
    return s; };
  const mi = museSyncInsights; museSyncInsights = function(){ const o = mi.apply(this, arguments);
    try{ const R = csFindings(); o.coachSuggests = {targets: csTargets().map(x => ({key: x.key, title: x.t, from: String(x.from), to: String(x.to), unit: x.unit, why: x.why})),
      habits: csHabits().map(x => ({key: x.key, title: x.t, stat: x.stat, why: x.why})),
      sessions: R.n, metric: R.metric, ready: R.ready, links: R.found.map(f => ({better: f.d > 0, after: f.label, lag: f.lag, confidence: f.conf, effect: Math.round(f.d * 100) / 100, with: Math.round(f.a.m * 10) / 10, without: Math.round(f.b.m * 10) / 10, sessionsWith: f.a.n, sessionsWithout: f.b.n}))}; }catch(e){}
    return o; };
})();
