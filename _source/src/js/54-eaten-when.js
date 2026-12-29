/* v214: when you actually had it.
   Logging a shake at breakfast and drinking it after the gym used to count it as
   pre-gym fuel, because COACH took "eaten" to mean "logged". Now:
   1. The food sheet has an Eaten row: When logged / Now / Before gym / After gym / a
      time. It sets the entry's `eat` (ms), which the Fuel Gauge, the day score,
      Tomorrow's tank and Your formula already read - so they all move with it.
   2. Moving food to another meal asks when you had it.
   3. Any change to a day's food re-works the pre-gym food saved with that day's
      finished workouts (and next morning's), so the workout review, the trainer
      and Muse see the same thing as the gauge. Nothing else is stored. */
function fwHM(ms){ const d = new Date(ms); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
function fwSessionOn(ds){
  // The day's workout: one in progress, else the first finished, else the planned time.
  try{ const a = trActive(); if(a && a.d === ds && a.start) return {start: a.start, end: null, live: true}; }catch(e){}
  try{ const x = trIdx().filter(w => w.d === ds && w.s).sort((p, q) => p.s - q.s)[0];
    if(x){ const w = trLoadW(x.id) || {}; return {start: x.s, end: Number(w.end) || (x.m ? x.s + x.m * 60000 : null), done: true, parts: trParts(w)}; } }catch(e){}
  try{ const S = fuelSession(ds); if(S && S.src === 'plan') return {start: S.t, end: null, plan: true}; }catch(e){}
  return null;
}
/* v215: the meal follows the time. A food set to a time its meal doesn't cover
   (a breakfast shake had after an evening session) moves to Snack, and the meal it
   came from is kept in `mealWas`, so "When logged" puts it back. A time that still
   fits its meal (dinner after the gym at 19:00) leaves it where it is. Windows are
   the ones COACH already uses to pick a meal, with half an hour either side. */
function fwMealFits(meal, ms){
  const d = new Date(ms), h = d.getHours() + d.getMinutes() / 60;
  if(meal === 'Breakfast') return h >= 4 && h < 11.5;
  if(meal === 'Lunch') return h >= 10.5 && h < 15.5;
  if(meal === 'Dinner') return h >= 16.5 || h < 1;
  return true;
}
function fwSet(idx, ms){
  const es = loadEntries(currentDate), e = es[idx]; if(!e) return;
  let moved = '';
  if(ms == null){
    delete e.eat;
    if(e.mealWas){ if(e.mealWas !== (e.meal || 'Snack')) moved = e.mealWas; e.meal = e.mealWas; delete e.mealWas; }
  } else {
    e.eat = Math.round(ms);
    const cur = e.meal || 'Snack';
    if(!fwMealFits(cur, ms)){ if(!e.mealWas) e.mealWas = cur; e.meal = 'Snack'; moved = 'Snack'; }
    else if(e.mealWas && fwMealFits(e.mealWas, ms) && e.mealWas !== cur){ moved = e.mealWas; e.meal = e.mealWas; delete e.mealWas; }
  }
  saveEntries(currentDate, es);
  try{ renderDay(); }catch(x){}
  try{ openFoodDetail(idx, true); }catch(x){}
  fwToast((ms == null ? 'Back to when you logged it' : 'Set to ' + fwHM(ms)) + (moved ? ', moved to ' + moved : '') + '. Fuel Gauge updated');
}
function fwHTML(e, ds){
  const at = Number(e.at) || 0, logged = at && ymd(new Date(at)) === ds ? at : null;
  const when = fuelEatAt(e, ds), S = fwSessionOn(ds), today = ds === todayYMD();
  const set = Number(e.eat) || null;
  const chips = [];
  chips.push({k: 'log', l: logged ? 'When logged · ' + fwHM(logged) : 'When logged', on: !set});
  if(today) chips.push({k: 'now', l: 'Just now'});
  if(S && S.start) chips.push({k: 'pre', l: 'Before gym · ' + fwHM(S.start - 30 * 60000), on: set && Math.abs(set - (S.start - 30 * 60000)) < 60000});
  if(S && S.end) chips.push({k: 'post', l: 'After gym · ' + fwHM(S.end + 10 * 60000), on: set && Math.abs(set - (S.end + 10 * 60000)) < 60000});
  let note = '';
  if(S && S.start){
    note = when < S.start
      ? (when >= S.start - 4 * FUEL_H ? 'Counts as fuel for your ' + (S.plan ? 'planned ' : '') + 'workout' : 'Counts towards your stores for the workout')
      : 'After your workout: counts for recovery, not the Fuel Gauge';
    // v251: eaten between two parts, it fuels the next one.
    const nx = (S.parts || []).findIndex((p, i) => i && when <= p.s); if(when >= S.start && nx > 0) note = 'Counts as fuel for part ' + (nx + 1) + ' of your workout';
  }
  if(e.mealWas && e.mealWas !== (e.meal || 'Snack')) note = (note ? note + '. ' : '') + 'Moved from ' + e.mealWas + ' to ' + (e.meal || 'Snack') + ' to match the time';
  return '<div class="fw-card"><div class="fw-top"><span class="fw-l">Eaten</span><b class="fw-t">' + fwHM(when) + '</b></div>' +
    (note ? '<div class="fw-n' + (S && when >= S.start ? ' after' : '') + '">' + note + '</div>' : '') +
    '<div class="fw-chips">' + chips.map(c => '<button class="fw-chip' + (c.on ? ' on' : '') + '" data-fw="' + c.k + '">' + esc(c.l) + '</button>').join('') +
    '<label class="fw-chip fw-pick">Pick time<input type="time" id="fw-time" value="' + fwHM(when) + '"></label></div></div>';
}
(function(){
  const base = openFoodDetail;
  openFoodDetail = function(idx, raw){
    const r = base.apply(this, arguments);
    try{
      const i = detailNow(), es = loadEntries(currentDate), e = es[i]; if(!e) return r;
      const ds = ymd(currentDate);
      let box = document.getElementById('fd-when');
      if(!box){ box = document.createElement('div'); box.id = 'fd-when'; const after = document.getElementById('fd-amt') || document.getElementById('fd-macros'); after.parentNode.insertBefore(box, after.nextSibling); }
      box.innerHTML = fwHTML(e, ds);
      const S = fwSessionOn(ds);
      box.querySelectorAll('[data-fw]').forEach(b => b.onclick = () => {
        const k = b.dataset.fw;
        if(k === 'log') fwSet(i, null);
        else if(k === 'now') fwSet(i, Date.now());
        else if(k === 'pre' && S) fwSet(i, S.start - 30 * 60000);
        else if(k === 'post' && S && S.end) fwSet(i, S.end + 10 * 60000);
      });
      const t = box.querySelector('#fw-time');
      if(t) t.onchange = () => { const hm = String(t.value || '').split(':').map(Number); if(hm.length < 2 || isNaN(hm[0])) return;
        const d = parseYMD(ds); d.setHours(hm[0], hm[1] || 0, 0, 0); fwSet(i, d.getTime()); };
    }catch(x){}
    return r;
  };
})();

/* A toast that can carry one button. */
function fwToast(msg, label, fn){
  let x = document.getElementById('fw-toast');
  if(!x){ x = document.createElement('div'); x.id = 'fw-toast'; document.body.appendChild(x); }
  x.innerHTML = '<span>' + esc(msg) + '</span>' + (label ? '<button>' + esc(label) + '</button>' : '');
  const b = x.querySelector('button'); if(b) b.onclick = () => { x.className = ''; try{ fn(); }catch(e){} };
  x.className = 'on'; clearTimeout(fwToast.t); fwToast.t = setTimeout(() => { x.className = ''; }, label ? 5200 : 2400);
}

/* Re-work the pre-gym food saved with finished workouts on these days. Only the automatic
   kind (worked out from the log) is redone; anything typed in by hand is left alone. */
function fwRecalWorkouts(dsList){
  let changed = 0;
  try{
    const ids = trIdx().filter(x => x.s && trVisits(x).some(v => dsList.indexOf(v.d) >= 0));
    ids.forEach(x => {
      const w = trLoadW(x.id); if(!w) return;
      // v251: later parts have their own pre-gym food, worked out from their own start.
      if(trParts(w)){ let ch = false; w.parts.forEach((p, i) => { if(!i || (p.fuel && !p.fuel.auto)) return; const nf = fuelAutoFor({start: p.s, id: x.id});
        if(nf && (p.fuel || (nf.items || []).length) && JSON.stringify(nf) !== JSON.stringify(p.fuel || null)){ p.fuel = nf; ch = true; } }); if(ch){ trSave(TR_W + x.id, w); changed++; } }
      if(w.fuel && !w.fuel.auto && ((w.fuel.items || []).length || w.fuel.none)) return;
      const nf = fuelAutoFor({start: Number(w.start) || x.s, id: x.id});
      if(!nf) return;
      // A workout that never had food saved and still has none near it: nothing to write.
      if(!w.fuel && !(nf.items || []).length) return;
      if(JSON.stringify(nf) === JSON.stringify(w.fuel || null)) return;
      w.fuel = nf; trSave(TR_W + x.id, w); changed++;
    });
  }catch(e){}
  return changed;
}
(function(){
  const base = saveEntries;
  saveEntries = function(d, entries){
    let prev = []; try{ prev = JSON.parse(CS.getItem(dkey(d)) || '[]') || []; }catch(e){}
    const r = base.apply(this, arguments);
    const ds = ymd(asDate(d));
    // Food on this day feeds this day's workouts, and tomorrow's early ones (stores).
    try{ fwRecalWorkouts([ds, ymd(addDays(asDate(d), 1))]); }catch(e){}
    // Moved to another meal: offer to say when it was actually had.
    try{
      if(typeof museSyncApplying !== 'undefined' && museSyncApplying) return r;
      const was = {}; prev.forEach(e => { if(e && e.id) was[e.id] = e.meal || 'Snack'; });
      const moved = (entries || []).find(e => e && e.id && was[e.id] && was[e.id] !== (e.meal || 'Snack') && (Number(e.eat) || 0) === (Number((prev.find(p => p.id === e.id) || {}).eat) || 0));
      if(moved && document.body){
        const id = moved.id;
        setTimeout(() => fwToast('Moved to ' + (moved.meal || 'Snack') + '. Had it at a different time?', 'Set time', () => {
          const i = loadEntries(currentDate).findIndex(e => e.id === id); if(i < 0) return;
          try{ closeSheet('edit-backdrop'); }catch(e){}
          detailIdx = i; detailId = id; openSheet('fooddet-backdrop'); openFoodDetail(i, true);
          setTimeout(() => { const w = document.getElementById('fd-when'); if(w) w.scrollIntoView({block: 'center', behavior: 'smooth'}); }, 350);
        }), 250);
      }
    }catch(e){}
    return r;
  };
})();


/* ---- v216: the Fuel Gauge on every finished workout ----
   Worked out live (fuelModel at the workout's start), so it is always what the food
   log says now. Each food is tappable: it opens that food so its time can be fixed. */
// Live gauge for a finished workout, or null when that day and the day before have no food logged.
function fwWorkoutGauge(w){ return w && w.start ? fwGaugeAt(Number(w.start), w.id) : null; }
function fwGaugeAt(T, wid){
  const ds = ymd(new Date(T));
  let any = false; try{ any = loadEntries(asDate(ds)).length > 0 || loadEntries(addDays(asDate(ds), -1)).length > 0; }catch(e){}
  if(!any) return null;
  try{ return fuelModel(ds, {T, wid}); }catch(e){ return null; }
}
function fwGaugeCard(w, wrap){
  const G = fwPartGauges(w); if(!G.length) return '';
  if(G.length < 2) return '<div class="fw-g">' + (wrap ? '<div class="ln-lab">Fuel Gauge</div>' : '') + fwGaugeBody(G[0].m, null) + '</div>';
  return '<div class="fw-g">' + (wrap ? '<div class="ln-lab">Fuel Gauge<span>each part on its own</span></div>' : '') + fwPartsHTML(w, G, (x, i) => fwGaugeBody(x.m, i ? G[i - 1].p : null)) + '</div>';
}
// One gauge and its food. `before`: the part before this one, to show what you had since.
function fwGaugeBody(m, before){
  const ds = m.ds, since = before ? m.foods.filter(x => x.at > before.e) : null;
  const win = m.foods.filter(x => x.inWin), early = m.foods.filter(x => !x.inWin);
  const tl = x => (ymd(new Date(x.at)) !== ds ? new Date(x.at).toLocaleDateString('en-GB', {weekday: 'short'}) + ' ' : '') + fwHM(x.at);
  const row = x => '<button class="fw-food" ' + (x.src === 'day' && x.id ? 'data-fwd="' + x.ds + '" data-fwi="' + esc(x.id) + '"' : 'disabled') + '>' +
    '<span class="fw-ft">' + tl(x) + '</span><span class="fw-fn">' + esc(shownName(x.name, x.e)) + '</span>' +
    '<span class="fw-fc">' + Math.round(x.c) + ' g carbs' + (x.near && x.f >= 5 ? ' · ' + Math.round(x.f) + ' g fat' : '') + '</span>' +
    '<span class="fw-fx ' + (x.fx >= 0.5 ? 'up' : x.fx <= -0.5 ? 'dn' : '') + '">' + (Math.abs(x.fx) < 0.5 ? '0' : (x.fx > 0 ? '+' : '') + Math.round(x.fx)) + '</span></button>';
  if(m.v === 2) return '<div class="rd-pair">' + rdDial(m, 'sm') + rdStats(m) + '</div><p class="rd-adv">' + rdAdvice(m) + '</p>' +
    (since ? '<div class="fp-since" style="margin-top:10px">' + (since.length ? 'Since you stopped: <b>' + Math.round(since.reduce((n, x) => n + x.c, 0)) + ' g carbs</b> from ' + since.length + ' food' + (since.length === 1 ? '' : 's') : 'Nothing logged since you stopped') + '</div>' : '') + fwFoodsHTML(win, early, row);
  return '<div class="fw-gtop"><div class="fg-dial">' + fuelGaugeSVG(m.score) + '<div class="fg-n"><b style="color:' + fuelCol(m.score) + '">' + m.score + '</b><small>at the start</small></div></div>' +
    '<div class="fw-gside"><b>' + esc(m.word) + '</b><span>Started ' + fwHM(m.T) + '. ' + (m.score >= 60 ? 'Carbs were in the tank.' : m.cWin < m.need / 2 ? 'Light on carbs in the 4 h before.' : m.f2 > 15 ? 'Fat close to the session slowed it.' : 'Stores were low.') + '</span></div></div>' +
    (since ? '<div class="fp-since">' + (since.length ? 'Since you stopped: <b>' + Math.round(since.reduce((n, x) => n + x.c, 0)) + ' g carbs</b> from ' + since.length + ' food' + (since.length === 1 ? '' : 's') : 'Nothing logged since you stopped') + '</div>' : '') +
    fuelPartBars(m) + fwFoodsHTML(win, early, row);
}
function fwFoodsHTML(win, early, row){
  return '<div class="fw-fh">In the 4 h before</div>' + (win.length ? win.map(row).join('') : '<div class="tr-mini">Nothing logged in the 4 h before.</div>') +
    (early.length ? '<div class="fw-fh">Earlier (your stores)</div>' + early.slice(-6).map(row).join('') + (early.length > 6 ? '<div class="tr-mini">+' + (early.length - 6) + ' earlier</div>' : '') : '') +
    '<div class="tr-mini" style="margin-top:8px;">Had something at a different time? Tap it to set when. This workout updates straight away.</div>';
}
trFuelReviewHTML = function(w){
  const g = fwGaugeCard(w, false);
  if(!g) return '';
  return '<div class="section-title">Fuel Gauge</div><div class="tr-card">' + g + '</div>';
};
// Tapping a food in a workout's gauge opens it on its own day.
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-fwi]'); if(!b) return;
  const ds = b.dataset.fwd, id = b.dataset.fwi;
  try{ ['tr-fin-backdrop', 'tw-wrap-backdrop'].forEach(x => { try{ closeSheet(x); }catch(e){} }); }catch(e){}
  try{ const li = document.getElementById('ln-in'); if(li && li.offsetParent && typeof lnClose === 'function') lnClose('eat'); }catch(e){}
  setTimeout(() => {
    try{ setMode('eat', true); }catch(e){}
    currentDate = asDate(ds); try{ switchView('day'); renderDay(); }catch(e){}
    const i = loadEntries(currentDate).findIndex(e => e.id === id); if(i < 0) return;
    detailIdx = i; detailId = id; openFoodDetail(i, true);
    setTimeout(() => { const w = document.getElementById('fd-when'); if(w) w.scrollIntoView({block: 'center', behavior: 'smooth'}); }, 350);
  }, typeof HANDOFF === 'number' ? HANDOFF : 250);
}, true);

/* ---- v216: nothing missed. Food and workouts change in more ways than the food sheet:
   sync from Muse or another phone, a restore, food recovered by the ledger, Hevy imports,
   editing a workout's times or sets. Any write to a day's food or to a workout queues
   that day (and the next) to be re-worked; and once each time the app opens, every
   workout is checked. Re-work only writes when something actually changed. */
let fwBusy = false, fwQueue = new Set(), fwTimer = null;
function fwQueueDay(ds){
  if(!ds) return; fwQueue.add(ds); fwQueue.add(ymd(addDays(parseYMD(ds), 1)));
  clearTimeout(fwTimer); fwTimer = setTimeout(fwFlush, 400);
}
function fwFlush(){
  // Never mid-sync: what arrives is applied first, then re-worked.
  if(fwBusy || (typeof museSyncApplying !== 'undefined' && museSyncApplying)){ fwTimer = setTimeout(fwFlush, 400); return; }
  const days = [...fwQueue]; fwQueue.clear(); if(!days.length) return;
  fwBusy = true; try{ fwRecalWorkouts(days); }finally{ fwBusy = false; }
}
(function(){
  const base = lsSet;
  lsSet = function(k, v){
    const r = base.apply(this, arguments);
    if(!fwBusy){
      try{
        if(String(k).indexOf(STORE_KEY_PREFIX) === 0) fwQueueDay(String(k).slice(STORE_KEY_PREFIX.length));
        else if(String(k).indexOf(TR_W) === 0){ const w = JSON.parse(v || 'null'); if(w && w.start) fwQueueDay(ymd(new Date(Number(w.start)))); }
      }catch(e){}
    }
    return r;
  };
})();
// fwRecalWorkouts writes through lsSet too; mark it busy so it doesn't queue itself.
(function(){ const base = fwRecalWorkouts; fwRecalWorkouts = function(days){ const was = fwBusy; fwBusy = true; try{ return base(days); }finally{ fwBusy = was; } }; })();
function fwRecalAll(){ try{ const days = [...new Set(trIdx().map(x => x.d))]; return fwRecalWorkouts(days); }catch(e){ return 0; } }
setTimeout(() => { try{ fwRecalAll(); }catch(e){} }, 2500);
