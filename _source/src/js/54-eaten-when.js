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
    if(x){ const w = trLoadW(x.id) || {}; return {start: x.s, end: Number(w.end) || (x.m ? x.s + x.m * 60000 : null), done: true}; } }catch(e){}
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
    const ids = trIdx().filter(x => dsList.indexOf(x.d) >= 0 && x.s);
    ids.forEach(x => {
      const w = trLoadW(x.id); if(!w) return;
      if(w.fuel && !w.fuel.auto && ((w.fuel.items || []).length || w.fuel.none)) return;
      const nf = fuelAutoFor({start: Number(w.start) || x.s});
      if(!nf) return;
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
