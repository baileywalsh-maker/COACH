/* =====================================================================
   v160: the launch page.
   First open of the day: a full-screen morning page (weigh-in on a swipe
   tape, yesterday, today's targets) with "Start the day" at the bottom.
   Then, and on every later open: Eat or Train, as two big cards.
   Also here: the streak medals (1, 3, 6, 12, 18, 24 months) and their
   celebration.

   Storage (new keys only, both sync with Muse like every coach* key):
     coachlaunch:day     the date "Start the day" was last pressed
     coachstreak:months  the biggest streak medal already celebrated
   Tests switch the page off with window.__COACH_NO_LAUNCH (set before load).
   ===================================================================== */
const LAUNCH_DAY = 'coachlaunch:day', STREAK_MONTHS_KEY = 'coachstreak:months';
window.COACH_LAUNCH_ON = !window.__COACH_NO_LAUNCH;

const LN_I = {
  eat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3v8M4 3v5a3 3 0 0 0 6 0V3M7 11v10M17 21V3c-2.2 1.4-3 4.2-3 7v3h3"/></svg>',
  train: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  tick: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5L20 7"/></svg>'
};

/* ---------- streak medals ---------- */
// SK_MEDALS lives in 01-core (the header badge needs it before this file runs).

function skAddMonths(d, n){ const r = new Date(d); const day = r.getDate(); r.setDate(1); r.setMonth(r.getMonth() + n);
  r.setDate(Math.min(day, new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate())); return r; }
// The streak's first and last day. Today counts once it has food in it.
function skSpan(){
  const n = computeStreak(); if(!n) return {n: 0};
  const last = new Date(); last.setHours(0, 0, 0, 0);
  if(dayEntryCount(last) === 0) last.setDate(last.getDate() - 1);
  const start = addDays(last, -(n - 1));
  return {n, start, last};
}
// Medals earned by a streak, and the next one with how far off it is.
function skProgress(){
  const s = skSpan(); if(!s.n) return {n: 0, months: 0, earned: [], next: SK_MEDALS[0], daysLeft: null, frac: 0};
  const end = addDays(s.last, 1);
  const earned = SK_MEDALS.filter(x => skAddMonths(s.start, x.m) <= end);
  const next = SK_MEDALS.find(x => skAddMonths(s.start, x.m) > end) || null;
  let daysLeft = null, frac = 1;
  if(next){
    const due = skAddMonths(s.start, next.m), prev = earned.length ? skAddMonths(s.start, earned[earned.length - 1].m) : s.start;
    daysLeft = Math.round((due - end) / 864e5);
    frac = Math.max(0, Math.min(1, (end - prev) / (due - prev)));
  }
  return {n: s.n, months: earned.length ? earned[earned.length - 1].m : 0, earned, next, daysLeft, frac};
}
function skMedalSVG(x, size, locked){
  const id = 'skg' + x.m + (locked ? 'l' : '') + Math.random().toString(36).slice(2, 6);
  const c1 = locked ? '#3a404b' : x.c1, c2 = locked ? '#1c2028' : x.c2;
  return '<svg class="sk-medal' + (locked ? ' locked' : '') + (x.m === 24 && !locked ? ' holo' : '') + '" width="' + size + '" height="' + size + '" viewBox="0 0 64 64" aria-hidden="true">' +
    '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/></linearGradient></defs>' +
    '<path d="M22 4h8l4 14h-8zM42 4h-8l-4 14h8z" fill="' + c2 + '" opacity=".85"/>' +
    '<circle cx="32" cy="38" r="22" fill="url(#' + id + ')"/>' +
    '<circle cx="32" cy="38" r="17" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="1.2"/>' +
    '<path d="M32 26c3 4 7 6.5 7 12a7 7 0 0 1-14 0c0-3 1.6-5 3-6.4.2 2.4 1.4 3.6 2.6 3.9-.6-3.6.2-6.4 1.4-9.5z" fill="rgba(255,255,255,' + (locked ? '.18' : '.9') + ')"/>' +
    '<text x="32" y="59" text-anchor="middle" font-size="7" font-weight="800" fill="rgba(0,0,0,.45)" font-family="var(--ui)">' + (x.m < 12 ? x.m + 'M' : x.m === 12 ? '1Y' : x.m === 18 ? '18M' : '2Y') + '</text></svg>';
}

/* ---------- small helpers ---------- */
const lnKg = v => (Math.round(v * 10) / 10).toFixed(1);
function lnGreeting(){ const h = new Date().getHours(); return h < 5 ? 'Late night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }
// Same rules as the old morning popup: once you have a profile, 4am to midday,
// not already weighed, not skipped today.
function lnWeighDue(){
  const today = todayYMD();
  if(!loadProfile().weight) return false;
  if(loadWeightLog().some(e => e.date === today)) return false;
  if(CS.getItem(LASTPROMPT_KEY) === today) return false;
  const h = new Date().getHours(); return (h >= 4 && h <= 12) || !!window.__LN_ANYTIME;   // __LN_ANYTIME: demo page only
}
function lnMorningDue(){ return CS.getItem(LAUNCH_DAY) !== todayYMD(); }

/* ---------- the page ---------- */
let lnState = null;
function lnEl(){
  let el = document.getElementById('launch');
  if(el) return el;
  el = document.createElement('div'); el.id = 'launch'; el.className = 'ln';
  el.innerHTML = '<div class="ln-bg"><i class="o1"></i><i class="o2"></i><i class="o3"></i></div><div class="ln-in" id="ln-in"></div>';
  document.body.appendChild(el);
  return el;
}
function lnOpen(){
  // v184: a trainer's phone opens on the trainer view instead.
  try{ if(typeof ptTrainerOn === 'function' && ptTrainerOn()) return; }catch(e){}
  // v183: someone new (no profile, no food) sets up first.
  try{ if(typeof obNeeded === 'function' && obNeeded()){ obOpen(0); return; } }catch(e){}
  const el = lnEl(); el.classList.remove('out'); el.style.display = '';
  document.documentElement.classList.add('ln-lock');
  el.classList.remove('night');
  // v250: you may have checked in on your other device already, so ask it before asking you.
  if(lnMorningDue() && linkReady() && linkOthers().length && navigator.onLine !== false){ lnHold(); return; }
  lnShow();
}
function lnHold(){
  lnState = Object.assign(lnState || {}, {page: 'hold'});
  const o = linkOthers()[0].n, box = document.getElementById('ln-in');
  box.className = 'ln-in';
  box.innerHTML = '<div class="ln-hold"><div class="lk-art" aria-hidden="true">' + LINK_I[/computer|mac/i.test(o) ? 'computer' : 'phone'] + '<i></i><i></i><i></i>' + LINK_I[linkKind()] + '</div><h1>' + lnGreeting() + '</h1><p role="status">Catching up with your ' + esc(o) + '</p></div>';
  linkCatchUp(6000).then(() => { if(lnState && lnState.page === 'hold') lnShow(); });
}
// What the open page was drawn from; when a sync changes that, it's drawn again.
function lnSig(){
  const t = todayYMD(), y = ymd(addDays(new Date(), -1));
  return JSON.stringify([lnMorningDue(), (loadWeightLog().find(e => e.date === t) || {}).kg, ciGet(t), [t, y].map(d => [CS.getItem(dkey(parseYMD(d))), CS.getItem(COMPLETE_PREFIX + d)]), trIdx().length, CS.getItem(TR_RT), CS.getItem('coachplan:weeks'), snapFor(new Date()).kcal]);
}
function lnSynced(){
  const el = document.getElementById('launch'); if(!lnState || !el || el.style.display === 'none' || el.classList.contains('out')) return;
  const box = document.getElementById('ln-in'), pg = lnState.page;
  if((pg !== 'morning' && pg !== 'choose') || box.classList.contains('leaving') || lnState.sig === lnSig()) return;
  if(pg === 'choose') lnChoose(false);
  else if(!lnMorningDue()) lnShow();                                    // checked in on the other device: nothing left to ask
  else { const kg = lnState.weigh && lnState.kg !== lnState.base ? lnState.kg : null; if(kg != null && lnWeighDue()) return; lnMorning(); }   // never under your thumb mid weigh-in
  document.getElementById('ln-in').classList.add('still');
}
function lnShow(){
  document.getElementById('ln-in').classList.remove('still');
  if(lnMorningDue()) lnMorning(); else if(typeof deEndedToday === 'function' && deEndedToday()) deNight(false); else lnChoose(false);
}
function lnClose(mode){
  const el = document.getElementById('launch'); if(!el) return;
  el.classList.add('out'); el.dataset.mode = mode || '';
  document.documentElement.classList.remove('ln-lock');
  try{ setMode(mode, true); }catch(e){}
  setTimeout(() => { el.style.display = 'none'; el.classList.remove('out'); }, 520);
  window.COACH_LAUNCH_ON = false;
  if(!lnState || !lnState.after){ (lnState = lnState || {}).after = true; setTimeout(() => { try{ coachAfterLaunch(); }catch(e){} skCelebrateDue(); }, 560); }
  else setTimeout(skCelebrateDue, 560);
}

function lnMorning(){
  lnState = Object.assign(lnState || {}, {page: 'morning', sig: lnSig()});
  const box = document.getElementById('ln-in');
  const log = loadWeightLog(), today = todayYMD(), p = loadProfile();
  const due = lnWeighDue();
  const done = log.find(e => e.date === today);
  const before = log.filter(e => e.date < today).slice(-1)[0];
  const base = done ? done.kg : before ? before.kg : Number(p.weight) || 75;
  lnState.kg = base; lnState.base = base; lnState.weigh = due;
  const date = new Date().toLocaleDateString('en-GB', {weekday: 'long', day: 'numeric', month: 'long'});
  const sk = skProgress();

  let h = '<div class="ln-scroll"><div class="ln-top ln-rise" style="--d:0">' +
    '<div class="ln-date">' + LN_I.sun + esc(date) + '</div>' +
    '<h1 class="ln-hi">' + lnGreeting() + '</h1>' +
    '<button class="ln-streak" id="ln-streak">' + SK_FLAME + '<b>' + sk.n + '</b><span>day' + (sk.n === 1 ? '' : 's') + '</span>' +
      (!sk.n ? '<small>Log today to start a streak</small>' : sk.next ? '<em><i style="width:' + Math.round(sk.frac * 100) + '%"></i></em><small>' + (sk.daysLeft == null ? '' : sk.daysLeft + ' to ') + sk.next.n + '</small>' : '<small>Every medal won</small>') + '</button></div>';

  // weigh-in
  h += '<div class="ln-card ln-weigh ln-rise" style="--d:1">';
  if(due){
    h += '<div class="ln-lab">Weigh-in<span>after the loo, before food</span></div>' +
      '<div class="ln-kgrow"><button class="ln-step" data-ls="-0.1">−</button>' +
      '<label class="ln-kg"><input id="ln-kg" type="number" inputmode="decimal" step="0.1" value="' + lnKg(base) + '"><span>kg</span></label>' +
      '<button class="ln-step" data-ls="0.1">+</button></div>' +
      '<div class="ln-delta" id="ln-delta"></div>' +
      '<div class="ln-tape" id="ln-tape"><div class="ln-ticks" id="ln-ticks"></div></div><i class="ln-needle"></i>'+
      '<button class="ln-skip" id="ln-skip" role="checkbox" aria-checked="false"><i class="ln-box"></i>No weigh-in today</button>';
  } else if(done){
    h += '<div class="ln-lab">Weighed in<span>today</span></div><div class="ln-kgrow"><div class="ln-kg big"><b>' + lnKg(done.kg) + '</b><span>kg</span></div><i class="ln-done">' + LN_I.tick + '</i></div>' +
      '<div class="ln-delta" id="ln-delta"></div>';
  } else {
    h += '<div class="ln-lab">Weigh-in<span>' + (loadProfile().weight ? 'tomorrow, first thing' : 'set up your profile first') + '</span></div>' +
      (before ? '<div class="ln-kgrow"><div class="ln-kg big dim"><b>' + lnKg(before.kg) + '</b><span>kg</span></div></div><div class="ln-delta">Last reading, ' + esc(prettyDate(before.date)) + '</div>' : '');
  }
  h += lnSpark(log) + lnGoal(done ? done.kg : base) + '</div>';

  // yesterday
  h += '<div class="ln-card ln-rise" style="--d:2" id="ln-yday">' + lnYesterday() + '</div>';

  // today
  const t = snapFor(new Date()), wl = waterGoalMl(new Date());
  h += '<div class="ln-card ln-rise" style="--d:3"><div class="ln-lab">Today<span>same target every day</span></div><div class="ln-today">' +
    '<div><b>' + fmtK(t.kcal) + '</b><small>kcal</small></div><div><b>' + Math.round(t.protein || 0) + '<i>g</i></b><small>protein</small></div>' +
    '<div><b>' + (Math.round(wl / 100) / 10).toFixed(1) + '<i>L</i></b><small>water</small></div></div></div>';
  h += '<div style="height:120px"></div></div>' +
    '<div class="ln-foot"><button class="ln-go" id="ln-go"><span>Start the day</span>' + LN_I.arrow + '</button></div>';
  box.innerHTML = h; box.className = 'ln-in morning';

  if(due) lnTapeWire();
  lnDelta();
  const sb = document.getElementById('ln-streak'); if(sb) sb.onclick = () => skOpenSheet();
  const skip = document.getElementById('ln-skip');
  // v172: a box to tick (and untick). Food logging works the same either way; Start the day just won't save a weight.
  if(skip) skip.onclick = () => {
    const off = !skip.classList.contains('on');
    lnState.weigh = !off; skip.classList.toggle('on', off); skip.setAttribute('aria-checked', String(off));
    skip.closest('.ln-weigh').classList.toggle('skipped', off);
    const go = document.querySelector('#ln-go span'); if(go) go.textContent = off ? 'Start the day, no weigh-in' : 'Start the day';
    try{ buzz('tap'); }catch(e){}
  };
  lnYesterdayWire();
  document.getElementById('ln-go').onclick = lnStart;
}

function lnSpark(log){
  const pts = log.slice(-14); if(pts.length < 3) return '';
  const ys = pts.map(e => e.kg), lo = Math.min(...ys), hi = Math.max(...ys), span = Math.max(.4, hi - lo);
  const W = 280, H = 44, xs = i => 4 + i * (W - 8) / (pts.length - 1), yv = v => H - 6 - (v - lo) / span * (H - 12);
  const d = pts.map((e, i) => (i ? 'L' : 'M') + xs(i).toFixed(1) + ' ' + yv(e.kg).toFixed(1)).join(' ');
  return '<svg class="ln-spark" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none"><defs><linearGradient id="lnsg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".28"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>' +
    '<path d="' + d + ' L' + xs(pts.length - 1).toFixed(1) + ' ' + H + ' L4 ' + H + 'Z" fill="url(#lnsg)"/><path class="ln-spark-l" d="' + d + '" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<circle cx="' + xs(pts.length - 1).toFixed(1) + '" cy="' + yv(ys[ys.length - 1]).toFixed(1) + '" r="3.5" fill="var(--accent)"/></svg><div class="ln-spark-cap">last ' + pts.length + ' weigh-ins</div>';
}
function lnGoal(kg){
  const p = loadProfile(), goal = Number(p.targetWeight); if(!goal || !kg) return '';
  const log = loadWeightLog(); const start = log.length ? log[0].kg : kg;
  const total = Math.abs(goal - start) || 1, done = Math.max(0, Math.min(1, 1 - Math.abs(goal - kg) / total));
  const left = Math.abs(goal - kg);
  return '<div class="ln-goal"><div class="ln-goal-t"><span>' + lnKg(start) + '</span><b>' + (left < .05 ? 'At your goal' : lnKg(left) + ' kg to go') + '</b><span>' + lnKg(goal) + ' kg</span></div>' +
    '<div class="ln-goal-bar"><i style="width:' + Math.round(done * 100) + '%"></i></div></div>';
}
function lnDelta(){
  const el = document.getElementById('ln-delta'); if(!el) return;
  const today = todayYMD(), before = loadWeightLog().filter(e => e.date < today).slice(-1)[0];
  const kg = lnState.weigh ? lnState.kg : (loadWeightLog().find(e => e.date === today) || {}).kg;
  if(!before || kg == null){ el.textContent = ''; return; }
  const d = Math.round((kg - before.kg) * 10) / 10;
  const goal = Number(loadProfile().targetWeight), toward = goal ? Math.sign(goal - before.kg) === Math.sign(d) : null;
  el.className = 'ln-delta' + (d === 0 ? '' : toward === true ? ' good' : toward === false ? ' away' : '');
  el.textContent = (d === 0 ? 'Same as ' : (d > 0 ? '+' : '−') + Math.abs(d).toFixed(1) + ' kg since ') + prettyDate(before.date);
}

/* The tape: swipe it like a scale's dial. 0.1 kg a tick, a label every kg. */
const LN_TICK = 12;
function lnTapeWire(){
  const tape = document.getElementById('ln-tape'), ticks = document.getElementById('ln-ticks'), inp = document.getElementById('ln-kg');
  const lo = Math.max(20, Math.floor(lnState.base) - 15), hi = Math.floor(lnState.base) + 16;
  lnState.lo = lo;
  let t = '';
  for(let i = lo * 10; i <= hi * 10; i++) t += '<i class="' + (i % 10 === 0 ? 'k' : i % 5 === 0 ? 'h' : '') + '">' + (i % 10 === 0 ? '<span>' + (i / 10) + '</span>' : '') + '</i>';
  ticks.innerHTML = t;
  const toPos = v => Math.round((v - lo) * 10) * LN_TICK;
  let syncing = false, raf = 0, lastTenth = null;
  const setFromTape = () => {
    const v = Math.round(lo * 10 + tape.scrollLeft / LN_TICK) / 10;
    if(v === lnState.kg) return;
    lnState.kg = v;
    if(document.activeElement !== inp) inp.value = lnKg(v);
    if(lastTenth !== null && Math.floor(v) !== Math.floor(lastTenth)){ try{ buzz(); }catch(e){} }
    lastTenth = v; lnDelta();
  };
  const goTo = (v, smooth) => { syncing = true; tape.scrollTo({left: toPos(v), behavior: smooth ? 'smooth' : 'auto'}); setTimeout(() => syncing = false, smooth ? 350 : 30); };
  requestAnimationFrame(() => goTo(lnState.kg, false));
  tape.addEventListener('scroll', () => { if(syncing) return; cancelAnimationFrame(raf); raf = requestAnimationFrame(setFromTape); }, {passive: true});
  inp.addEventListener('input', () => { const v = parseFloat(String(inp.value).replace(',', '.')); if(v > 20 && v < 400){ lnState.kg = Math.round(v * 10) / 10; goTo(lnState.kg, true); lnDelta(); } });
  inp.addEventListener('blur', () => { inp.value = lnKg(lnState.kg); });
  document.querySelectorAll('[data-ls]').forEach(b => b.onclick = () => {
    lnState.kg = Math.round((lnState.kg + Number(b.dataset.ls)) * 10) / 10; inp.value = lnKg(lnState.kg); goTo(lnState.kg, true); lnDelta(); try{ tick(); }catch(e){}
  });
}

function lnYesterday(){
  const y = addDays(new Date(), -1), ys = ymd(y);
  const v = dayVerdict(ys);
  if(!v.logged) return '<div class="ln-lab">Yesterday<span>' + esc(prettyDate(ys)) + '</span></div>' +
    (isDaySkipped(ys) ? '<div class="ln-empty">Skipped. Yesterday doesn\u2019t count toward anything.</div>'
      : '<div class="ln-empty">Nothing logged yesterday. Fresh start today.</div><button class="ln-yd-tick ln-yd-skip" id="ln-yd-skip"><i></i>Skip yesterday<small>so it doesn\u2019t count as a missed day</small></button>');
  const sc = dayScoreParts(ys).score, t = v.targets || {};
  const pct = Math.max(0, Math.min(1, (sc || 0) / 100)), C = 2 * Math.PI * 26;
  const complete = isDayComplete(ys), trained = isTrainingDay(y);
  return '<div class="ln-lab">Yesterday<span>' + esc(prettyDate(ys)) + '</span></div><div class="ln-yd">' +
    '<div class="ln-ring"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="26" class="bg"/><circle cx="32" cy="32" r="26" class="fg" style="stroke-dasharray:' + C.toFixed(1) + ';--off:' + (C * (1 - pct)).toFixed(1) + '"/></svg><b>' + (sc == null ? '–' : sc) + '</b><small>score</small></div>' +
    '<div class="ln-yd-rows"><div><span>Calories</span><b class="' + (v.cal ? 'ok' : '') + '">' + fmtK(v.kcal) + ' <i>/ ' + fmtK(t.kcal) + '</i></b></div>' +
    '<div><span>Protein</span><b class="' + (v.protein ? 'ok' : '') + '">' + Math.round(v.pro) + 'g <i>/ ' + Math.round(t.protein || 0) + 'g</i></b></div>' +
    '<div><span>Training</span><b class="' + (trained ? 'ok' : '') + '">' + (trained ? 'Trained' : 'Rest day') + '</b></div></div></div>' +
    (complete ? '<div class="ln-yd-done">' + LN_I.tick + ' Ticked complete</div>'
              : '<button class="ln-yd-tick" id="ln-yd-tick"><i></i>Tick yesterday complete<small>so it counts toward your targets</small></button>');
}
function lnYesterdayWire(){
  const sk = document.getElementById('ln-yd-skip');
  if(sk) sk.onclick = () => {
    setDaySkipped(ymd(addDays(new Date(), -1)), true);
    try{ sfx('dayDone'); }catch(e){}
    sk.classList.add('on');
    setTimeout(() => { const c = document.getElementById('ln-yday'); c.innerHTML = lnYesterday(); lnYesterdayWire(); try{ renderDay(); renderStreak(); }catch(e){} }, 420);
  };
  const b = document.getElementById('ln-yd-tick'); if(!b) return;
  b.onclick = () => {
    setDayComplete(ymd(addDays(new Date(), -1)), true);
    try{ sfx('dayDone'); }catch(e){}
    b.classList.add('on');
    setTimeout(() => { const c = document.getElementById('ln-yday'); c.innerHTML = lnYesterday(); lnYesterdayWire(); try{ renderDay(); }catch(e){} }, 420);
  };
}

function lnStart(){
  // v250: a weigh-in that arrived from the other device stands.
  if(lnState.weigh && !loadWeightLog().some(e => e.date === todayYMD())){
    if(!commitWeighIn(lnState.kg, todayYMD(), false)) return;
  }
  lsSet(LASTPROMPT_KEY, todayYMD());
  lsSet(LAUNCH_DAY, todayYMD());
  try{ runAutoAdapt(); renderDay(); renderStreak(); }catch(e){}
  try{ CS.flushNow(); }catch(e){}     // v172: straight into the store, not a moment later
  try{ sfx('dayDone'); buzz('big'); }catch(e){}
  const go = document.getElementById('ln-go'); if(go) go.classList.add('pressed');
  document.getElementById('ln-in').classList.add('leaving');
  setTimeout(() => lnChoose(true), 380);
}

/* ---------- Eat or Train ---------- */
function lnChoose(fromMorning){
  lnState = Object.assign(lnState || {}, {page: 'choose', sig: lnSig()});
  const box = document.getElementById('ln-in');
  // v189: two clean cards, each with the one thing worth knowing: food so far, and the next session.
  const t = snapFor(new Date()), es = loadEntries(new Date());
  const eaten = es.reduce((a, e) => a + (Number(e.kcal) || 0), 0), prot = es.reduce((a, e) => a + (Number(e.protein) || 0), 0);
  const pct = Math.max(0, Math.min(1, eaten / (t.kcal || 1)));
  const C = 2 * Math.PI * 24;
  const ring = '<span class="lc-ring"><svg viewBox="0 0 56 56"><circle cx="28" cy="28" r="24" class="bg"/><circle cx="28" cy="28" r="24" class="fg" style="stroke-dasharray:' + C.toFixed(1) + ';stroke-dashoffset:' + (C * (1 - pct)).toFixed(1) + '"/></svg><b>' + Math.round(pct * 100) + '<small>%</small></b></span>';
  const eatMain = eaten > 0 ? fmtK(eaten) + ' <span>of ' + fmtK(t.kcal) + ' kcal</span>' : fmtK(t.kcal) + ' <span>kcal to eat</span>';
  const eatSub = eaten > 0 ? 'Protein ' + Math.round(prot) + ' of ' + Math.round(t.protein || 0) + ' g' : 'Nothing logged yet today';
  let trMain = 'Start a session', trSub = 'Nothing logged yet', trHot = false, dots = '';
  try{
    const a = trActive(), idx = trIdx();
    if(a){ trHot = true; trMain = esc(a.name || 'Workout'); trSub = 'In progress · ' + Math.max(1, Math.round((Date.now() - (a.start || Date.now())) / 60000)) + ' min'; }
    else {
      const next = trNextRt(trJSON(TR_RT, []), idx);
      if(next){ const m = trRtMeta(next); trMain = 'Up next: ' + esc(next.name); trSub = next.ex.length + ' exercises · about ' + m.mins + ' min'; }
      const last = idx.slice(-1)[0];
      if(last && !next){ const ago = Math.round((parseYMD(todayYMD()) - parseYMD(last.d)) / 864e5); trSub = 'Last: ' + esc(last.n || 'Workout') + ', ' + (ago <= 0 ? 'today' : ago === 1 ? 'yesterday' : ago + ' days ago'); }
    }
    const today = new Date(), mon = addDays(today, -((today.getDay() + 6) % 7));
    for(let i = 0; i < 7; i++){ const ds = ymd(addDays(mon, i)); const on = idx.some(w => w.d === ds);
      let pl = false; try{ pl = !on && typeof planTimeFor === 'function' && planTimeFor(ds) !== null; }catch(e){}
      dots += '<i class="' + (on ? 'on' : '') + (pl ? ' plan on' : '') + (ds === todayYMD() ? ' now' : '') + (ds > todayYMD() ? ' fut' : '') + '"><b>' + 'MTWTFSS'[i] + '</b></i>'; }
  }catch(e){}
  box.className = 'ln-in choose v2' + (fromMorning ? ' after' : '');
  box.innerHTML = '<div class="ln-choose lc">' +
    '<div class="ln-top ln-rise" style="--d:0"><div class="ln-date">' + (fromMorning ? 'Day started' : lnGreeting()) + '</div><h1 class="ln-hi">What\'s first?</h1></div>' +
    '<button class="ln-pick eat lc-card ln-rise" style="--d:1" data-pick="eat"><span class="lc-glow"></span><span class="lc-head"><span class="lc-k">' + LN_I.eat + 'Eat</span><span class="lc-go">' + LN_I.arrow + '</span></span>' +
      '<span class="lc-body">' + ring + '<span class="lc-t"><b>' + eatMain + '</b><small>' + esc(eatSub) + '</small></span></span></button>' +
    '<button class="ln-pick train lc-card ln-rise' + (trHot ? ' hot' : '') + '" style="--d:2" data-pick="train"><span class="lc-glow"></span><span class="lc-head"><span class="lc-k">' + LN_I.train + 'Train' + (trHot ? '<em class="lc-live">Live</em>' : '') + '</span><span class="lc-go">' + LN_I.arrow + '</span></span>' +
      '<span class="lc-t"><b>' + trMain + '</b><small>' + trSub + '</small></span><span class="lc-week">' + dots + '</span></button>' +
    '<div class="ln-hint ln-rise" style="--d:3">' + (typeof isPC === 'function' && isPC() ? 'Switch any time from the side' : 'Switch any time from the tabs at the bottom') + '</div></div>';
  box.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => {
    b.classList.add('chosen'); try{ tick(); }catch(e){}
    setTimeout(() => lnClose(b.dataset.pick), 160);
  });
}

/* ---------- streak sheet and celebration ---------- */
function skEnsureSheet(){
  if(document.getElementById('streak-backdrop')) return;
  const bd = document.createElement('div'); bd.className = 'sheet-backdrop'; bd.id = 'streak-backdrop';
  bd.innerHTML = '<div class="sheet"><div class="sheet-handle"></div><div id="streak-body"></div></div>';
  document.body.appendChild(bd);
  bd.addEventListener('click', e => { if(e.target === bd) closeSheet('streak-backdrop'); });
}
function skOpenSheet(){
  skEnsureSheet();
  const s = skProgress();
  let h = '<div class="sk-hero">' + SK_FLAME + '<div><b>' + s.n + '</b><span>day streak</span></div></div>' +
    '<p class="sk-sub">' + (s.n ? 'Every day you log keeps it alive.' : 'Log food today to light it.') + '</p><div class="sk-path">';
  SK_MEDALS.forEach(x => {
    const got = s.earned.includes(x), isNext = s.next === x;
    h += '<div class="sk-step' + (got ? ' got' : isNext ? ' next' : '') + '">' + skMedalSVG(x, 46, !got) +
      '<div class="sk-step-t"><b>' + x.n + '</b><small>' + (x.m === 12 ? '1 year' : x.m === 24 ? '2 years' : x.m + ' month' + (x.m > 1 ? 's' : '')) + '</small>' +
      (isNext ? '<div class="sk-bar"><i style="width:' + Math.round(s.frac * 100) + '%"></i></div><small class="sk-left">' + s.daysLeft + ' day' + (s.daysLeft === 1 ? '' : 's') + ' to go</small>' : '') +
      '</div>' + (got ? '<i class="sk-ok">' + LN_I.tick + '</i>' : '') + '</div>';
  });
  h += '</div><button class="save-btn" id="sk-close" style="margin-top:14px;">Done</button>';
  document.getElementById('streak-body').innerHTML = h;
  document.getElementById('sk-close').onclick = () => closeSheet('streak-backdrop');
  openSheet('streak-backdrop');
}
// A medal is celebrated once, the first time the app is open with it earned.
function skCelebrateDue(){
  if(window.COACH_LAUNCH_ON) return;
  const s = skProgress(); if(!s.months) return;
  const seen = Number(CS.getItem(STREAK_MONTHS_KEY)) || 0;
  if(s.months <= seen) return;
  lsSet(STREAK_MONTHS_KEY, String(s.months));
  skCelebrate(SK_MEDALS.find(x => x.m === s.months), s.n);
}
function skCelebrate(x, days){
  const el = document.createElement('div'); el.className = 'sk-cele'; el.style.setProperty('--c1', x.c1); el.style.setProperty('--c2', x.c2);
  let conf = '';
  for(let i = 0; i < 46; i++){
    const a = Math.random() * 360, r = 140 + Math.random() * 220, c = i % 3 === 0 ? x.c1 : i % 3 === 1 ? x.c2 : '#fff';
    conf += '<i style="--a:' + a.toFixed(0) + 'deg;--r:' + r.toFixed(0) + 'px;--c:' + c + ';--t:' + (0.9 + Math.random() * .9).toFixed(2) + 's;--w:' + (4 + Math.random() * 6).toFixed(0) + 'px"></i>';
  }
  const label = x.m === 12 ? '1 YEAR' : x.m === 24 ? '2 YEARS' : x.m + ' MONTH' + (x.m > 1 ? 'S' : '');
  el.innerHTML = '<div class="sk-rays"></div><div class="sk-conf">' + conf + '</div>' +
    '<div class="sk-cele-in"><div class="sk-cele-medal">' + skMedalSVG(x, 150, false) + '</div>' +
    '<div class="sk-cele-k">' + label + ' STREAK</div><div class="sk-cele-n">' + esc(x.n) + '</div>' +
    '<div class="sk-cele-l">' + esc(x.line) + '<br>' + days + ' days in a row.</div><button class="sk-cele-b">Keep it burning</button></div>';
  document.body.appendChild(el);
  try{ sfx('streak'); buzz('big'); }catch(e){}
  requestAnimationFrame(() => el.classList.add('on'));
  const close = () => { el.classList.remove('on'); el.classList.add('off'); setTimeout(() => el.remove(), 450); };
  el.querySelector('.sk-cele-b').onclick = close;
}

/* ---------- start-up ---------- */
(function lnInit(){
  const hb = document.getElementById('streak-badge'); if(hb) hb.onclick = () => skOpenSheet();
  // Tests run without the launch page; they call the celebration themselves.
  if(!window.COACH_LAUNCH_ON){ coachAfterLaunch(); return; }
  window.COACH_LAUNCH_ON = true;
  // v190: after the whole script has run. Called straight away, the welcome (set-up) and trainer
  // checks further down weren't ready yet, so a new phone skipped the welcome page.
  setTimeout(lnOpen, 0);
  // Left open overnight: the next morning it starts the day again when you come back to it.
  document.addEventListener('visibilitychange', () => {
    if(document.hidden || window.__COACH_NO_LAUNCH) return;
    const el = document.getElementById('launch');
    if(lnMorningDue() && new Date().getHours() >= 4 && (!el || el.style.display === 'none')){ window.COACH_LAUNCH_ON = true; lnState = null; lnOpen(); }
  });
})();
