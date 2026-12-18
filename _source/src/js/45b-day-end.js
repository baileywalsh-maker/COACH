/* ---------- v175: the day, wrapped. Then "See you tomorrow". ----------
   Ticking a day complete opens a full-screen review (same canvas as the
   morning page). "End day" at the bottom leads to a calm night page with a
   "Go to today" button for anything still to log or fix. Opening COACH again
   later that day shows the night page first (if the launch page is on).
   Saved: coachday:ended = the date ended (synced with Muse like any coach key). */
const DAY_ENDED_KEY = 'coachday:ended';
const DE_I = {
  moon: '<svg viewBox="0 0 64 64" aria-hidden="true"><defs><radialGradient id="deMoonG" cx="38%" cy="35%" r="70%"><stop offset="0" stop-color="#fffbe8"/><stop offset=".55" stop-color="#f3e3b0"/><stop offset="1" stop-color="#c9b27a"/></radialGradient>' +
    '<mask id="deMoonM"><rect width="64" height="64" fill="#fff"/><circle cx="43" cy="24" r="21" fill="#000"/></mask></defs>' +
    '<circle cx="32" cy="32" r="24" fill="url(#deMoonG)" mask="url(#deMoonM)"/></svg>',
  pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4"/></svg>',
  bolt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12"/></svg>',
  redo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>',
  drop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3s6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 6-11 6-11z"/></svg>'
};
function deEndedToday(){ return CS.getItem(DAY_ENDED_KEY) === todayYMD(); }

/* v176: the same full-screen review for the week and the month, with a Day / Week /
   Month switch at the top whenever more than one is waiting (e.g. ticking Sunday). */
let DE = null;
function deOpen(d, o){
  d = d || currentDate; o = o || {};
  let m = {}; try{ m = JSON.parse(CS.getItem(REVIEW_BTN_KEY)) || {}; }catch(e){}
  const today = todayYMD();
  let tabs = o.tabs;
  if(!tabs){
    tabs = ['day'];
    if(o.week || m.week === today) tabs.push('week');
    if(o.month || m.month === today) tabs.push('month');
  }
  DE = {d: d, tabs: tabs, tab: o.tab && tabs.indexOf(o.tab) >= 0 ? o.tab : tabs[0], week: o.week || null, month: o.month || null,
        fresh: tabs.filter(t => t !== 'day' && (o.fresh || o[t] || m[t] === today))};
  const el = lnEl(); el.classList.remove('out', 'night'); el.style.display = '';
  document.documentElement.classList.add('ln-lock');
  window.COACH_LAUNCH_ON = true;
  lnState = Object.assign(lnState || {}, {page: 'wrap', after: true});
  deShow(DE.tab);
}
// Week / month review in the full-screen look, from anywhere that used to open the review sheet.
function rvOpenFull(tab, rv){
  const o = {tabs: ['day', 'week', 'month'], tab: tab || 'week'};
  if(rv){ if(rv.month) o.month = rv; else o.week = rv; }
  deOpen(new Date(), o);
}
function deShow(tab){
  if(!DE) return;
  DE.tab = tab;
  DE.fresh = DE.fresh.filter(t => t !== tab);
  if(tab === 'day') deWrap(DE.d); else dePeriod(tab === 'month');
  const box = document.getElementById('ln-in'), sc = box.querySelector('.ln-scroll');
  if(sc){ const t = document.createElement('div'); t.innerHTML = deTabsHTML(); if(t.firstChild) sc.insertBefore(t.firstChild, sc.firstChild); }
  box.querySelectorAll('[data-detab]').forEach(b => b.onclick = () => { if(b.dataset.detab === DE.tab) return; try{ tick(); }catch(e){} deShow(b.dataset.detab); });
}
function deTabsHTML(){
  if(!DE || DE.tabs.length < 2) return '';
  const name = t => t === 'day' ? 'Day' : t === 'week' ? 'Week' : 'Month';
  const i = DE.tabs.indexOf(DE.tab);
  return '<div class="de-tabs ln-rise" style="--d:0;--n:' + DE.tabs.length + ';--i:' + i + '"><i class="de-tab-pill"></i>' +
    DE.tabs.map(t => '<button data-detab="' + t + '" class="' + (t === DE.tab ? 'on' : '') + '">' + name(t) + (DE.fresh.indexOf(t) >= 0 ? '<s></s>' : '') + '</button>').join('') + '</div>';
}
function deEndDay(btn, ds){
  lsSet(DAY_ENDED_KEY, ds || todayYMD());
  try{ CS.flushNow(); }catch(e){}
  try{ sfx('dayDone'); buzz('big'); }catch(e){}
  btn.classList.add('pressed');
  document.getElementById('ln-in').classList.add('leaving');
  setTimeout(() => deNight(true), 420);
}

/* v210: carbs and fat in "The numbers", and how the day score was made (Bailey: carbs and fat must show
   where the numbers are, and count in the weighted day score, which they do from v200: 15 of 100). */
function deMacroPair(c, cT, f, fT, bar){
  const cOk = c >= cT * 0.9, fOver = f > fT * 1.1;
  return bar('Carbs', Math.round(c) + ' g', 'of ' + Math.round(cT) + ' g' + (cOk ? '' : ' · ' + Math.round(cT * 0.9 - c) + ' g short'), cT ? c / cT : 0, 'carb' + (cOk ? ' ok' : '')) +
    bar('Fat', Math.round(f) + ' g', 'of ' + Math.round(fT) + ' g' + (fOver ? ' · ' + Math.round(f - fT) + ' g over' : ''), fT ? f / fT : 0, 'fat' + (fOver ? ' over' : ' ok'));
}
function deMacroBars(d, bar){
  try{ const es = loadEntries(d).filter(e => !e.supp), t = snapFor(d); if(!es.length || !t || !t.carbs || !t.fat) return '';
    return deMacroPair(es.reduce((a, e) => a + (Number(e.carbs) || 0), 0), t.carbs, es.reduce((a, e) => a + (Number(e.fat) || 0), 0), t.fat, bar); }catch(e){ return ''; }
}
function deScoreParts(ds){
  let S = null; try{ S = dayScoreParts(ds); }catch(e){}
  if(!S || S.score == null) return '';
  // Points as the score uses them: an unmeasured part's share is spread over the measured ones, so they add up to the score.
  const miss = S.parts.filter(x => x.pct == null);
  return '<div class="de-parts"><div class="de-parts-h">How the ' + S.score + ' was made</div>' + S.parts.map(x => { const w = x.pct == null ? null : Math.round(x.share * 100), got = x.pct == null ? null : x.points;
    return '<div class="de-pt' + (x.pct == null ? ' q' : x.pct >= 85 ? ' ok' : x.pct < 50 ? ' bad' : '') + (x.k === 'macro' ? ' mac' : '') + '" data-k="' + x.k + '"><span>' + esc(x.label) + '</span><i><em style="width:' + (x.pct == null ? 0 : x.pct) + '%"></em></i><b>' + (got == null ? '–' : got + '<s>/' + w + '</s>') + '</b></div>'; }).join('') +
    (miss.length ? '<div class="de-parts-n">' + esc(miss.map(x => x.label).join(' and ')) + ' couldn\'t be measured, so ' + (miss.length === 1 ? 'its' : 'their') + ' points went to the rest.' + (S.raw > S.score ? ' Capped at ' + S.ceiling + ' until more is measured.' : '') + '</div>' : '') + '</div>';
}
function deWrap(d){
  const ds = ymd(d), isToday = ds === todayYMD();
  const box = document.getElementById('ln-in');
  const v = dayVerdict(ds), r = dayReviewData(d), t = r.targets || {};
  let sc = null; try{ sc = dayScoreParts(ds).score; }catch(e){}
  const date = d.toLocaleDateString('en-GB', {weekday: 'long', day: 'numeric', month: 'long'});
  const head = v.all ? 'Every goal hit' : v.met === 2 ? 'Two of three' : v.met === 1 ? 'One of three' : 'A day logged';
  const line = v.all ? 'Calories, protein and food quality all landed.' : v.met ? 'Close. Tomorrow\'s fixes are below.' : 'Every day logged still counts.';
  const C = 2 * Math.PI * 70, pct = Math.max(0, Math.min(1, (sc || 0) / 100));
  const orb = (k, on, lab, val) => '<div class="de-orb ' + k + (on ? ' on' : on === null ? ' q' : '') + '"><i>' + (on ? LN_I.tick : '') + '</i><b>' + lab + '</b><span>' + val + '</span></div>';
  const bar = (lab, val, sub, p, cls) => '<div class="de-stat"><div class="de-stat-t"><span>' + lab + '</span><b>' + val + '</b></div><div class="de-bar ' + (cls || '') + '"><i style="--p:' + Math.round(Math.max(0, Math.min(1, p)) * 100) + '%"></i></div><small>' + sub + '</small></div>';

  let h = '<div class="ln-scroll de-scroll"><div class="ln-top ln-rise" style="--d:0"><div class="ln-date">' + esc(date) + '</div>' +
    '<h1 class="ln-hi">' + (isToday && !isDayComplete(ds) ? 'Today so far' : 'Day wrapped') + '</h1></div>';
  // hero: score ring + the three goals
  h += '<div class="ln-card de-hero ln-rise" style="--d:1"><div class="de-ring' + (v.all ? ' gold' : '') + '"><svg viewBox="0 0 160 160"><defs><linearGradient id="deRingG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7fe0b0"/><stop offset=".6" stop-color="#8fb4ff"/><stop offset="1" stop-color="#b98fe0"/></linearGradient>' +
    '<linearGradient id="deRingGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1c4"/><stop offset=".5" stop-color="#f7c75a"/><stop offset="1" stop-color="#e09a2c"/></linearGradient></defs>' +
    '<circle cx="80" cy="80" r="70" class="bg"/><circle cx="80" cy="80" r="70" class="fg" style="stroke-dasharray:' + C.toFixed(1) + ';--off:' + (C * (1 - pct)).toFixed(1) + '"/></svg>' +
    '<div class="de-ring-in"><b id="de-score" data-to="' + (sc == null ? '' : sc) + '">' + (sc == null ? '–' : '0') + '</b><small>day score</small></div></div>' +
    '<div class="de-verdict"><b>' + head + '</b><span>' + line + '</span></div>' +
    '<div class="de-orbs">' + orb('cal', v.cal, 'Calories', fmtK(v.kcal)) + orb('pro', v.protein, 'Protein', Math.round(v.pro) + 'g') +
      orb('hq', v.healthKnown ? v.quality : null, 'Quality', v.healthKnown ? v.health : '–') + '</div></div>';
  // the numbers
  const hydP = r.hydTL > 0 ? r.hydL / r.hydTL : 0;
  h += '<div class="ln-card ln-rise" style="--d:2"><div class="ln-lab">The numbers</div><div class="de-stats">' +
    bar('Calories', fmtK(r.kcal), 'of ' + fmtK(t.kcal) + ' kcal', t.kcal ? r.kcal / t.kcal : 0, v.cal ? 'ok' : '') +
    bar('Protein', Math.round(r.pro) + ' g', 'of ' + Math.round(t.protein || 0) + ' g', t.protein ? r.pro / t.protein : 0, 'pro' + (v.protein ? ' ok' : '')) +
    bar('Hydration', r.hydL.toFixed(1) + ' L', 'of ' + r.hydTL.toFixed(1) + ' L', hydP, 'h2o' + (hydP >= 1 ? ' ok' : '')) +
    bar('Food quality', r.food.score == null ? '–' : String(r.food.score), r.food.score == null ? 'not enough label data' : r.food.used + ' of ' + r.food.of + ' items scored', (r.food.score || 0) / 100, 'hq') +
    deMacroBars(d, bar) + '</div>' + deScoreParts(ds) + '</div>';
  // training
  try{
    const ws = trIdx().filter(x => x.d === ds).map(x => trLoadW(x.id)).filter(Boolean);
    if(ws.length) h += '<div class="ln-card ln-rise" style="--d:3"><div class="ln-lab">Training<span>' + ws.length + ' session' + (ws.length > 1 ? 's' : '') + '</span></div>' +
      ws.map(w => { const st = trWorkoutStats(w); return '<div class="de-wo"><span class="de-wo-i">' + DE_I.bolt + '</span><div><b>' + esc(w.name || 'Workout') + '</b><small>' + st.sets + ' sets · ' + fmtK(st.vol) + ' kg · ' + st.mins + ' min' +
        (w.energy ? ' · energy ' + TR_ENERGY[w.energy - 1].toLowerCase() : '') + '</small></div></div>'; }).join('') + '</div>';
    else if(isTrainingDay(d)) h += '<div class="ln-card ln-rise" style="--d:3"><div class="ln-lab">Training</div><div class="de-wo"><span class="de-wo-i">' + DE_I.bolt + '</span><div><b>Training day</b><small>ticked on the Day screen</small></div></div></div>';
  }catch(e){}
  // best of the day + tomorrow
  h += '<div class="ln-card ln-rise de-best" style="--d:4" id="de-best"></div>';
  let tips = []; try{ tips = dayReviewTips(r).slice(0, 3); }catch(e){}
  if(tips.length) h += '<div class="ln-card ln-rise de-tom" style="--d:5"><div class="bod-head"><b>For tomorrow</b><span>' + tips.length + ' thing' + (tips.length > 1 ? 's' : '') + ' to try</span></div>' + tips.map((x, i) => '<div class="de-tip"><i>' + (i + 1) + '</i><div>' + x + '</div></div>').join('') + '</div>';
  h += '<details class="ln-card ln-rise de-nut" style="--d:6" id="de-nut"><summary><b class="dn-ic n"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="9"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/></svg></b><span>Every nutrient<small>Your plan and body systems</small></span><i>' + LN_I.arrow + '</i></summary><div id="de-nut-in"></div></details>';
  h += '<div style="height:150px"></div></div>';
  h += '<div class="ln-foot de-foot">' + (isToday && isDayComplete(ds) ? '<button class="ln-go de-end" id="de-end"><span>End day</span>' + DE_I.moon + '</button>' : '<button class="ln-go" id="de-done"><span>Done</span>' + LN_I.arrow + '</button>') +
    '<button class="de-back" id="de-back">' + (isToday ? 'Back to today' : 'Back') + '</button></div>';
  box.className = 'ln-in wrap'; box.innerHTML = h;
  box.scrollTop = 0;

  // count the score up with the ring
  const sEl = document.getElementById('de-score'), to = Number(sEl.dataset.to);
  if(sEl.dataset.to !== ''){ const t0 = performance.now() + 450; const step = now => { const k = Math.max(0, Math.min(1, (now - t0) / 1300)); sEl.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if(k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }
  // the heavier parts a frame later, so the page appears at once
  requestAnimationFrame(() => requestAnimationFrame(() => {
    try{ const bb = document.getElementById('de-best'); const bh = bestOfDayHTML(loadEntries(d)); if(bh && bb) bb.innerHTML = bh; else if(bb) bb.remove(); }catch(e){}
  }));
  const nut = document.getElementById('de-nut');
  nut.addEventListener('toggle', () => {
    if(!nut.open || nut.dataset.done) return; nut.dataset.done = '1';
    try{ const w = nutrientWindow([d]); const inb = document.getElementById('de-nut-in'); const draw = () => { inb.innerHTML = nutrientReviewHTML(w, 'today'); wireNutrientReview(inb, w, 'today', draw); }; draw(); }catch(e){}
  });
  const back = () => { try{ tick(); }catch(e){} lnClose('eat'); };
  document.getElementById('de-back').onclick = back;
  const dn = document.getElementById('de-done'); if(dn) dn.onclick = back;
  const end = document.getElementById('de-end');
  if(end) end.onclick = () => deEndDay(end, ds);
}

function deNight(fresh){
  lnState = Object.assign(lnState || {}, {page: 'night'});
  const el = lnEl(); el.classList.add('night');
  const box = document.getElementById('ln-in');
  const sk = skProgress();
  const tm = addDays(new Date(), 1), t = snapFor(tm);
  let stars = '';
  for(let i = 0; i < 46; i++) stars += '<i style="left:' + (Math.random() * 100).toFixed(1) + '%;top:' + (Math.random() * 62).toFixed(1) + '%;--s:' + (1 + Math.random() * 1.8).toFixed(1) + 'px;--t:' + (2 + Math.random() * 4).toFixed(1) + 's;--dl:-' + (Math.random() * 5).toFixed(1) + 's"></i>';
  const v = dayVerdict(todayYMD());
  const dot = (k, on) => '<i class="' + k + (on ? ' on' : '') + '"></i>';
  box.className = 'ln-in night' + (fresh ? ' fresh' : '');
  box.innerHTML = '<div class="de-sky">' + stars + '<span class="de-shoot"></span></div>' +
    '<div class="de-night">' +
      '<div class="de-moon ln-rise" style="--d:0">' + DE_I.moon + '</div>' +
      '<div class="de-k ln-rise" style="--d:1">Day ended</div>' +
      '<h1 class="de-h ln-rise" style="--d:2">See you<br>tomorrow</h1>' +
      '<div class="de-dots ln-rise" style="--d:3">' + dot('cal', v.cal) + dot('pro', v.protein) + dot('hq', v.quality) + '</div>' +
      '<button class="de-streak ln-rise" style="--d:4" id="de-streak">' + SK_FLAME + '<b>' + sk.n + '</b><span>day streak, locked in</span></button>' +
      '<div class="de-tmr ln-rise" style="--d:5"><span>Tomorrow</span><b>' + fmtK(t.kcal) + '</b><small>kcal</small><b>' + Math.round(t.protein || 0) + '</b><small>g protein</small></div>' +
    '</div>' +
    '<div class="de-night-foot ln-rise" style="--d:6"><button class="de-today" id="de-today">' + DE_I.pen + '<span>Go to today</span></button><small>to log or fix anything, food or training</small></div>';
  document.getElementById('de-today').onclick = () => { try{ tick(); }catch(e){} el.classList.remove('night'); lnClose('eat'); };
  document.getElementById('de-streak').onclick = () => skOpenSheet();
}

/* ---------- v176: Week / Month wrapped, the same look and advice as the day ---------- */
function dePeriod(monthly){
  const box = document.getElementById('ln-in');
  const shown = monthly ? (DE.month || currentMonthReview()) : (DE.week || currentWeekReview());
  const word = monthly ? 'month' : 'week';
  let h = '<div class="ln-scroll de-scroll">';
  if(!shown){
    h += '<div class="ln-top ln-rise" style="--d:0"><div class="ln-date">' + (monthly ? 'Monthly review' : 'Weekly review') + '</div><h1 class="ln-hi">Not yet</h1></div>' +
      '<div class="ln-card ln-rise" style="--d:1"><p class="de-p">' + (monthly ? 'The first monthly review lands on the 1st, once there is a month of logging behind it.'
        : 'The first weekly review lands once you tick off a Sunday, with a week of logging behind it.') + '</p></div>';
  } else {
    const s = reviewStats(shown) || shown.stats || {};
    const start = parseYMD(shown.week), n = s.nDays || (monthly ? daysInMonthOf(start) : 7);
    const end = addDays(start, n - 1);
    const range = monthly ? monthLabel(shown.week) : start.getDate() + (start.getMonth() !== end.getMonth() ? ' ' + start.toLocaleDateString('en-GB', {month: 'short'}) : '') +
      '–' + end.toLocaleDateString('en-GB', {day: 'numeric', month: 'long'});
    const days = s.days || [], logged = days.filter(x => x.logged);
    let scs = []; logged.forEach(x => { try{ const v = dayScoreParts(x.date).score; if(v != null) scs.push(v); }catch(e){} });
    const avg = scs.length ? Math.round(scs.reduce((a, b) => a + b, 0) / scs.length) : null;
    const t = s.avgTarget || 0, zone = (s.daysLogged && t) ? calorieState(s.avgIntake, t, rvGoal(), true).zone : null;
    const L = logged.length, full = s.onTarget || 0;
    const calN = logged.filter(x => x.verdict && x.verdict.cal).length, proN = logged.filter(x => x.verdict && x.verdict.protein).length,
          qN = logged.filter(x => x.verdict && x.verdict.quality).length;
    const C = 2 * Math.PI * 70, pct = Math.max(0, Math.min(1, (avg || 0) / 100)), allIn = L && full === L;
    const head = !L ? 'Nothing logged yet' : allIn ? 'Every day on target' : full + ' of ' + L + ' days on target';
    const worst = [['Calories', calN], ['Protein', proN], ['Food quality', qN]].sort((a, b) => a[1] - b[1])[0];
    const line = !L ? 'Log and tick your days and this fills in.' : allIn ? 'All three goals landed every logged day.' : worst[0] + ' cost you most: it landed on ' + worst[1] + ' of ' + L + ' days.';
    const orb = (k, on, lab, val) => '<div class="de-orb ' + k + (on ? ' on' : on === null ? ' q' : '') + '"><i>' + (on ? LN_I.tick : '') + '</i><b>' + lab + '</b><span>' + val + '</span></div>';
    const bar = (lab, val, sub, p, cls) => '<div class="de-stat"><div class="de-stat-t"><span>' + lab + '</span><b>' + val + '</b></div><div class="de-bar ' + (cls || '') + '"><i style="--p:' + Math.round(Math.max(0, Math.min(1, p)) * 100) + '%"></i></div><small>' + sub + '</small></div>';
    h += '<div class="ln-top ln-rise" style="--d:0"><div class="ln-date">' + esc(range) + '</div><h1 class="ln-hi">' + (monthly ? 'Month' : 'Week') + ' wrapped</h1>' +
      (!shown.live ? '<button class="de-upd" id="de-upd">' + DE_I.redo + 'Update</button>' : '') + '</div>';
    h += '<div class="ln-card de-hero ln-rise" style="--d:1"><div class="de-ring' + (allIn ? ' gold' : '') + '"><svg viewBox="0 0 160 160"><defs><linearGradient id="deRingG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7fe0b0"/><stop offset=".6" stop-color="#8fb4ff"/><stop offset="1" stop-color="#b98fe0"/></linearGradient>' +
      '<linearGradient id="deRingGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1c4"/><stop offset=".5" stop-color="#f7c75a"/><stop offset="1" stop-color="#e09a2c"/></linearGradient></defs>' +
      '<circle cx="80" cy="80" r="70" class="bg"/><circle cx="80" cy="80" r="70" class="fg" style="stroke-dasharray:' + C.toFixed(1) + ';--off:' + (C * (1 - pct)).toFixed(1) + '"/></svg>' +
      '<div class="de-ring-in"><b id="de-score" data-to="' + (avg == null ? '' : avg) + '">' + (avg == null ? '–' : '0') + '</b><small>avg day score</small></div></div>' +
      '<div class="de-verdict"><b>' + head + '</b><span>' + esc(line) + '</span></div>' +
      '<div class="de-orbs">' + orb('cal', L ? zone === 'in' : null, 'Calories', s.daysLogged ? fmtK(s.avgIntake) : '–') +
        orb('pro', L ? proN >= Math.ceil(L * 0.7) : null, 'Protein', proN + '/' + L) +
        orb('hq', s.avgHealth == null ? null : s.avgHealth >= 70, 'Quality', s.avgHealth == null ? '–' : s.avgHealth) + '</div></div>';
    // every day, coloured like the day verdict; unfinished days marked. Tap to open the day.
    const todayS = todayYMD(); let part = 0, none = 0;
    const cells = []; for(let i = 0; i < n; i++){ const d = addDays(start, i), ds = ymd(d), x = days[i] || {};
      let cls = 'fut';
      if(ds <= todayS){ if(isDayComplete(ds)) cls = x.verdict ? x.verdict.tone : 'none'; else if(isDaySkipped(ds)) cls = 'skip'; else if(x.logged){ cls = 'tick'; part++; } else { cls = 'log'; none++; } }
      cells.push({d, ds, cls}); }
    const lead = monthly ? (start.getDay() + 6) % 7 : 0;
    h += '<div class="ln-card ln-rise" style="--d:2"><div class="ln-lab">Every day<span>' + (part || none ? (none ? none + ' not logged' : '') + (part && none ? ' · ' : '') + (part ? part + ' to tick' : '') : 'all confirmed') + '</span></div>' +
      '<div class="de-cal' + (monthly ? ' m' : '') + '">' + ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(w => '<span class="de-cw">' + w + '</span>').join('') +
      Array(lead).fill('<span></span>').join('') +
      cells.map(c => c.cls === 'fut' ? '<span class="de-cd fut">' + c.d.getDate() + '</span>' : '<button class="de-cd ' + c.cls + '" data-deday="' + c.ds + '">' + c.d.getDate() + '</button>').join('') + '</div>' +
      '<div class="de-key"><span class="good">On target</span><span class="part">Partly</span><span class="bad">Missed</span>' + (part || none ? '<span class="tick">To tick</span>' : '') + '</div></div>';
    // the numbers
    const hydT = (typeof rvHydTarget === 'function' ? rvHydTarget(s) : 0) / 1000;
    const wc = s.weightChange;
    h += '<div class="ln-card ln-rise" style="--d:3"><div class="ln-lab">The numbers<span>daily average</span></div><div class="de-stats">' +
      bar('Calories', s.daysLogged ? fmtK(s.avgIntake) : '–', 'of ' + fmtK(t) + ' kcal' + (zone && zone !== 'in' ? (s.avgIntake > t ? ' · ' + fmtK(s.avgIntake - t) + ' over' : ' · ' + fmtK(t - s.avgIntake) + ' under') : ''), t ? s.avgIntake / t : 0, zone === 'in' ? 'ok' : '') +
      bar('Protein', fmt0(s.avgProtein || 0) + ' g', 'of ' + fmt0(s.avgPTarget || 0) + ' g · hit ' + (s.proteinHit || 0) + ' of ' + (s.daysLogged || 0) + ' days', s.avgPTarget ? (s.avgProtein || 0) / s.avgPTarget : 0, 'pro' + (s.daysLogged && s.proteinHit >= s.daysLogged * 0.7 ? ' ok' : '')) +
      bar('Hydration', s.hydDays ? (s.avgHyd / 1000).toFixed(1) + ' L' : '–', hydT ? 'of ' + hydT.toFixed(1) + ' L · hit ' + (s.hydHit || 0) + ' of ' + n + ' days' : 'no drinks logged', hydT ? s.avgHyd / 1000 / hydT : 0, 'h2o' + (s.hydDays && s.hydHit >= n * 0.7 ? ' ok' : '')) +
      bar('Food quality', s.avgHealth == null ? '–' : String(s.avgHealth), 'out of 100', (s.avgHealth || 0) / 100, 'hq') +
      (s.daysLogged && s.avgCTarget && s.avgFTarget ? deMacroPair(s.avgCarbs, s.avgCTarget, s.avgFat, s.avgFTarget, bar) : '') +
      '</div><div class="de-weight"><span>Weight</span><b>' + (s.latestKg ? s.latestKg + ' kg' : '–') + '</b><small>' +
        (wc == null ? (s.weighIns || 0) + ' weigh-in' + (s.weighIns === 1 ? '' : 's') : (Math.abs(wc) < 0.05 ? 'level' : (wc > 0 ? '+' : '−') + Math.abs(wc).toFixed(2) + ' kg') + ' on last ' + word + ' · ' + s.weighIns + ' weigh-ins') + '</small></div></div>';
    // training
    try{
      const tr = trPeriodSummary(shown.week, ymd(end));
      if(tr) h += '<div class="ln-card ln-rise" style="--d:4"><div class="ln-lab">Training</div><div class="de-wo"><span class="de-wo-i">' + DE_I.bolt + '</span><div><b>' + tr.n + ' workout' + (tr.n === 1 ? '' : 's') + '</b><small>' +
        fmtK(tr.vol) + ' kg lifted · ' + fmtMins(tr.mins) + (tr.prs ? ' · ' + tr.prs + ' new best' + (tr.prs === 1 ? '' : 's') : '') + '</small></div></div></div>';
    }catch(e){}
    // the target
    h += '<div class="ln-card ln-rise" style="--d:5"><div class="ln-lab">Your target</div>' + (shown.change
      ? '<div class="de-tgt"><span>' + shown.change.from + '</span>' + LN_I.arrow + '<b>' + shown.change.to + ' kcal</b></div><p class="de-p">' + shown.change.why + '</p>'
      : '<p class="de-p">' + (monthly ? 'Targets are reviewed weekly. This is the month as it happened.' : 'Unchanged. Nothing in the week called for it.') + '</p>') + '</div>';
    // done well + for next week (same advice style as the day)
    const c = rvClosingLists(shown);
    if(c.good.length) h += '<div class="ln-card ln-rise" style="--d:6"><div class="ln-lab">Done well</div>' + c.good.slice(0, 4).map(x => '<div class="de-tip good"><i>' + LN_I.tick + '</i><div>' + x + '</div></div>').join('') + '</div>';
    h += '<div class="ln-card ln-rise" style="--d:7"><div class="ln-lab">For next ' + word + '</div>' + (c.focus.length
      ? c.focus.slice(0, 3).map((x, i) => '<div class="de-tip"><i>' + (i + 1) + '</i><div>' + x + '</div></div>').join('')
      : '<p class="de-p">Keep doing exactly this.</p>') + '</div>';
    try{ const bk = reviewBackupHTML(); if(bk && backupDue()) h += '<div class="ln-card ln-rise" style="--d:8">' + bk + '</div>'; }catch(e){}
    h += '<details class="ln-card ln-rise de-nut" style="--d:8" id="de-tips"><summary><b class="dn-ic t"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.2 1 2V17h6v-.3c0-.8.4-1.5 1-2A7 7 0 0 0 12 2z"/></svg></b><span>What to change<small>Top things to work on</small></span><i>' + LN_I.arrow + '</i></summary><div id="de-tips-in"></div></details>';
    if(s.daysLogged) h += '<details class="ln-card ln-rise de-nut" style="--d:9" id="de-nut"><summary><b class="dn-ic n"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="9"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/></svg></b><span>Every nutrient<small>Your plan and body systems</small></span><i>' + LN_I.arrow + '</i></summary><div id="de-nut-in"></div></details>';
    DE.shown = shown; DE.stats = s;
  }
  if(shown) h += '<button class="de-old de-exp ln-rise" style="--d:10" id="de-export">Export this ' + word + '</button>';
  h += '<button class="de-old ln-rise" style="--d:10" id="de-old">Earlier reviews</button><div style="height:150px"></div></div>';
  const ds = ymd(DE.d), canEnd = DE.tabs.indexOf('day') >= 0 && ds === todayYMD() && isDayComplete(ds);
  h += '<div class="ln-foot de-foot">' + (canEnd ? '<button class="ln-go de-end" id="de-end"><span>End day</span>' + DE_I.moon + '</button>' : '') +
    '<button class="' + (canEnd ? 'de-back' : 'ln-go') + '" id="de-back">' + (canEnd ? 'Back to today' : '<span>Back to today</span>' + LN_I.arrow) + '</button></div>';
  box.className = 'ln-in wrap'; box.innerHTML = h; box.scrollTop = 0;
  const sEl = document.getElementById('de-score');
  if(sEl && sEl.dataset.to !== ''){ const to = Number(sEl.dataset.to), t0 = performance.now() + 450; const step = now => { const k = Math.max(0, Math.min(1, (now - t0) / 1300)); sEl.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if(k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }
  box.querySelectorAll('[data-deday]').forEach(b => b.onclick = () => { try{ tick(); }catch(e){} currentDate = parseYMD(b.dataset.deday); lnClose('eat'); setTimeout(() => { try{ switchView('day'); renderDay(); window.scrollTo(0, 0); }catch(e){} }, 80); });
  const tips = document.getElementById('de-tips');
  if(tips) tips.addEventListener('toggle', () => { if(!tips.open || tips.dataset.done) return; tips.dataset.done = '1'; try{ const n = monthly ? 30 : 7;
    document.getElementById('de-tips-in').innerHTML = '<p class="de-p">From your last ' + n + ' days.</p>' + tipsHTML(patternTips(n), true); }catch(e){} });
  const nut = document.getElementById('de-nut');
  if(nut) nut.addEventListener('toggle', () => { if(!nut.open || nut.dataset.done) return; nut.dataset.done = '1';
    try{ const dates = (DE.stats.days || []).map(x => parseYMD(x.date)).filter(Boolean); const w = nutrientWindow(dates), inb = document.getElementById('de-nut-in');
      const draw = () => { inb.innerHTML = nutrientReviewHTML(w, 'on an average day'); wireNutrientReview(inb, w, 'on an average day', draw); }; draw(); }catch(e){} });
  const dex = document.getElementById('de-export');
  if(dex) dex.onclick = () => { try{ exOpenForReview(DE.shown, monthly); }catch(e){} };
  const upd = document.getElementById('de-upd');
  if(upd) upd.onclick = () => { try{ const r = refreshStoredReview(DE.shown).review; if(monthly) DE.month = r; else DE.week = r; buzz(); }catch(e){} deShow(DE.tab); };
  try{ wireReviewBackup(); }catch(e){}
  document.getElementById('de-old').onclick = () => { reviewPeriod = monthly ? 'month' : 'week'; lnClose('eat');
    setTimeout(() => { openSheet('review-backdrop'); afterPaint(() => renderReviewSheet(null)); }, HANDOFF); };
  document.getElementById('de-back').onclick = () => { try{ tick(); }catch(e){} lnClose('eat'); };
  const endB = document.getElementById('de-end'); if(endB) endB.onclick = () => deEndDay(endB, ds);
}

/* ---------- v177: weigh-in, the morning page's scale on its own ----------
   Used for any weigh-in outside the morning page (Data screen, weight history,
   missed days). Same tape, same save (commitWeighIn). */
function wiOpen(ds, from){
  const el = lnEl(); el.classList.remove('out', 'night'); el.style.display = '';
  document.documentElement.classList.add('ln-lock');
  window.COACH_LAUNCH_ON = true;
  const log = loadWeightLog(), have = log.find(e => e.date === ds), before = log.filter(e => e.date < ds).slice(-1)[0];
  const base = have ? have.kg : before ? before.kg : Number(loadProfile().weight) || 75;
  const prevMode = typeof trMode !== 'undefined' ? trMode : 'eat';
  lnState = Object.assign(lnState || {}, {page: 'weigh', kg: base, base: base, weigh: true, after: true});
  const box = document.getElementById('ln-in');
  const isToday = ds === todayYMD();
  const date = parseYMD(ds).toLocaleDateString('en-GB', {weekday: 'long', day: 'numeric', month: 'long'});
  box.className = 'ln-in morning';
  box.innerHTML = '<div class="ln-scroll"><div class="ln-top ln-rise" style="--d:0"><div class="ln-date">' + LN_I.sun + esc(date) + '</div>' +
    '<h1 class="ln-hi">' + (have ? 'Change weigh-in' : isToday ? 'Weigh in' : 'Missed weigh-in') + '</h1></div>' +
    '<div class="ln-card ln-weigh ln-rise" style="--d:1"><div class="ln-lab">' + (isToday ? 'Today' : esc(prettyDate(ds))) + '<span>' + (have ? 'now ' + lnKg(have.kg) + ' kg' : 'after the loo, before food') + '</span></div>' +
      '<div class="ln-kgrow"><button class="ln-step" data-ls="-0.1">−</button><label class="ln-kg"><input id="ln-kg" type="number" inputmode="decimal" step="0.1" value="' + lnKg(base) + '"><span>kg</span></label>' +
      '<button class="ln-step" data-ls="0.1">+</button></div><div class="ln-delta" id="wi-delta"></div>' +
      '<div class="ln-tape" id="ln-tape"><div class="ln-ticks" id="ln-ticks"></div></div><i class="ln-needle"></i>' + lnSpark(log) + lnGoal(base) + '</div>' +
    '<div style="height:140px"></div></div>' +
    '<div class="ln-foot de-foot"><button class="ln-go" id="wi-save"><span>Save weight</span>' + LN_I.tick + '</button><button class="de-back" id="wi-cancel">Cancel</button></div>';
  const delta = () => { const d = document.getElementById('wi-delta'); if(!d) return; if(!before){ d.textContent = ''; return; }
    const v = Math.round((lnState.kg - before.kg) * 10) / 10; d.textContent = (v === 0 ? 'Same as ' : (v > 0 ? '+' : '−') + Math.abs(v).toFixed(1) + ' kg since ') + prettyDate(before.date); };
  lnTapeWire();
  const inp = document.getElementById('ln-kg'), tape = document.getElementById('ln-tape');
  ['input', 'change'].forEach(ev => inp.addEventListener(ev, delta)); tape.addEventListener('scroll', () => requestAnimationFrame(delta), {passive: true});
  document.querySelectorAll('[data-ls]').forEach(b => b.addEventListener('click', delta));
  delta();
  const back = () => { lnClose(prevMode); if(from === 'history') setTimeout(() => { try{ renderWeightHistory(); openSheet('whist-backdrop'); }catch(e){} }, HANDOFF); };
  document.getElementById('wi-cancel').onclick = () => { try{ tick(); }catch(e){} back(); };
  document.getElementById('wi-save').onclick = () => {
    const v = lnState.kg; if(!(v > 20 && v < 400)) return;
    if(!commitWeighIn(v, ds, true)) return;
    try{ CS.flushNow(); sfx('dayDone'); buzz('big'); }catch(e){}
    document.getElementById('wi-save').classList.add('pressed');
    setTimeout(back, 250);
  };
}
