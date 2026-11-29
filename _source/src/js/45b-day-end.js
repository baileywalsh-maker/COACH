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
  drop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3s6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 6-11 6-11z"/></svg>'
};
function deEndedToday(){ return CS.getItem(DAY_ENDED_KEY) === todayYMD(); }

function deOpen(d){
  d = d || currentDate;
  const el = lnEl(); el.classList.remove('out', 'night'); el.style.display = '';
  document.documentElement.classList.add('ln-lock');
  window.COACH_LAUNCH_ON = true;
  lnState = Object.assign(lnState || {}, {page: 'wrap', after: true});
  deWrap(d);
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
    '<h1 class="ln-hi">Day wrapped</h1></div>';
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
    '</div></div>';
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
  if(tips.length) h += '<div class="ln-card ln-rise" style="--d:5"><div class="ln-lab">For tomorrow</div>' + tips.map((x, i) => '<div class="de-tip"><i>' + (i + 1) + '</i><div>' + x + '</div></div>').join('') + '</div>';
  h += '<details class="ln-card ln-rise de-nut" style="--d:6" id="de-nut"><summary><span>Every nutrient</span><i>' + LN_I.arrow + '</i></summary><div id="de-nut-in"></div></details>';
  h += '<div style="height:150px"></div></div>';
  h += '<div class="ln-foot de-foot">' + (isToday ? '<button class="ln-go de-end" id="de-end"><span>End day</span>' + DE_I.moon + '</button>' : '<button class="ln-go" id="de-done"><span>Done</span>' + LN_I.arrow + '</button>') +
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
  if(end) end.onclick = () => {
    lsSet(DAY_ENDED_KEY, ds);
    try{ CS.flushNow(); }catch(e){}
    try{ sfx('dayDone'); buzz('big'); }catch(e){}
    end.classList.add('pressed');
    box.classList.add('leaving');
    setTimeout(() => deNight(true), 420);
  };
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
