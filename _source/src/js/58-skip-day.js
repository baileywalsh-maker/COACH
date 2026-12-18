/* ============================ Skip a day (v222) ============================
   A day with no food on it can be skipped: away, ill, forgot, couldn't log it.
   It then counts toward nothing: not a missed day, not a streak break, not in
   any average, the weekly budget or the reviews, and anything waiting on it
   (the weekly review on a Sunday, the target check after yesterday) goes ahead.
   The day screen offers it under the day; the morning page offers it for
   yesterday. Logging food on a skipped day makes it count again by itself.
   Storage and rules: isDaySkipped / setDaySkipped in 27-burn-engine.
=========================================================================== */
function skDayCard(){
  let box = document.getElementById('sk-card');
  if(!box){
    const anchor = document.getElementById('c2-slide') || document.getElementById('day-complete');
    if(!anchor || !anchor.parentNode) return;
    box = document.createElement('div');
    box.id = 'sk-card'; box.className = 'sk-card';
    anchor.parentNode.insertBefore(box, anchor.nextSibling);
  }
  const ds = ymd(currentDate), today = todayYMD();
  const empty = (()=>{ try{ return dayEntryCount(currentDate) === 0; }catch(e){ return false; } })();
  const skipped = isDaySkipped(ds);
  const slide = document.getElementById('c2-slide');
  if(slide) slide.style.display = skipped ? 'none' : '';
  // Only a day that's here (or gone) and has nothing logged.
  if(ds > today || !empty){ box.innerHTML = ''; box.className = 'sk-card'; return; }
  if(skipped){
    box.className = 'sk-card on';
    box.innerHTML = '<div class="sk-on"><span class="sk-orb" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M9 6v12M15 6v12" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></span>' +
      '<span class="sk-t"><b>Day skipped</b><span>It doesn\u2019t count toward anything. Log food here and it counts again.</span></span>' +
      '<button type="button" class="sk-undo" id="sk-undo">Undo</button></div>';
    document.getElementById('sk-undo').onclick = ()=>{ setDaySkipped(ds, false); try{ sfx('tap'); }catch(e){} skAfter(ds); };
    return;
  }
  box.className = 'sk-card';
  box.innerHTML = '<button type="button" class="sk-ask" id="sk-ask"><span class="sk-orb" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M9 6v12M15 6v12" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></span>' +
    '<span class="sk-t"><b>Not logging this day?</b><span>Skip it so it doesn\u2019t count</span></span><i class="ti ti-chevron-right" aria-hidden="true"></i></button>' +
    '<div class="sk-sure" id="sk-sure" hidden><p>A skipped day won\u2019t count as a missed day, won\u2019t break your streak, and is left out of every average, your weekly budget and your reviews.</p>' +
    '<div class="sk-row"><button type="button" class="sk-no" id="sk-no">Cancel</button><button type="button" class="sk-yes" id="sk-yes">Skip ' + (ds === today ? 'today' : 'this day') + '</button></div></div>';
  const sure = document.getElementById('sk-sure');
  document.getElementById('sk-ask').onclick = ()=>{ sure.hidden = !sure.hidden; box.classList.toggle('open', !sure.hidden); };
  document.getElementById('sk-no').onclick = ()=>{ sure.hidden = true; box.classList.remove('open'); };
  document.getElementById('sk-yes').onclick = ()=>{
    setDaySkipped(ds, true);
    try{ buzz(); sfx('dayDone'); }catch(e){}
    skAfter(ds);
  };
}
// After a skip or an undo: everything that reads days redraws; a skipped Sunday ends the week.
function skAfter(ds){
  try{ renderDay(); }catch(e){}
  try{ renderStreak(); }catch(e){}
  try{ renderBudget(); }catch(e){}
  try{ if(isDaySkipped(ds) && parseYMD(ds).getDay() === 0) showWeekEndReview(ds); }catch(e){}
}
(function skInit(){
  const _rd = renderDay;
  renderDay = function(){ const r = _rd.apply(this, arguments); try{ skDayCard(); }catch(e){} return r; };
  try{ skDayCard(); }catch(e){}
})();
