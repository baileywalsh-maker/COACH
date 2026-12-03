// "Try v179" buttons for the demo. Edit per version.
(function(){
  const closeAll = () => ['add-backdrop','review-backdrop','weighin-backdrop','tr-pick-backdrop','tr-ex-backdrop','tr-fin-backdrop','tr-rt-backdrop','tr-menu-backdrop','tr-rev-backdrop','tr-gym-backdrop'].forEach(id => { try{ closeSheet(id); }catch(e){} });
  // Sample training so the demo has history, ranks and routines to show.
  function seed(){
    if(trIdx().length) return;
    const pr = loadProfile(); if(!pr.sex) pr.sex = 'male'; lsSet('calorieprofile', JSON.stringify(pr));
    trSave(TR_RT, [{id: 'r1', name: 'Push', ex: [{n: 'Bench Press (Barbell)', sets: 3}, {n: 'Incline Bench Press (Dumbbell)', sets: 3}, {n: 'Overhead Press (Dumbbell)', sets: 3}, {n: 'Lateral Raise (Dumbbell)', sets: 3}, {n: 'Triceps Pushdown', sets: 3}]},
                   {id: 'r2', name: 'Pull', ex: [{n: 'Deadlift (Barbell)', sets: 3}, {n: 'Lat Pulldown (Cable)', sets: 3}, {n: 'Seated Cable Row - V Grip (Cable)', sets: 3}, {n: 'Face Pull', sets: 3}, {n: 'Hammer Curl (Dumbbell)', sets: 3}]},
                   {id: 'r3', name: 'Legs', ex: [{n: 'Squat (Barbell)', sets: 3}, {n: 'Romanian Deadlift (Barbell)', sets: 3}, {n: 'Leg Press (Machine)', sets: 3}, {n: 'Lying Leg Curl (Machine)', sets: 3}, {n: 'Standing Calf Raise (Machine)', sets: 3}]}]);
    const plan = [['Push', -16, [['Bench Press (Barbell)', 85, 8], ['Overhead Press (Dumbbell)', 22, 10], ['Lateral Raise (Dumbbell)', 10, 12], ['Triceps Pushdown', 22, 10]]],
                  ['Pull', -14, [['Deadlift (Barbell)', 140, 5], ['Lat Pulldown (Cable)', 65, 10], ['Pull Up', 0, 9]]],
                  ['Legs', -12, [['Squat (Barbell)', 110, 6], ['Romanian Deadlift (Barbell)', 100, 8], ['Leg Press (Machine)', 200, 10]]],
                  ['Push', -9, [['Bench Press (Barbell)', 87.5, 8], ['Overhead Press (Dumbbell)', 24, 9], ['Lateral Raise (Dumbbell)', 10, 14]]],
                  ['Pull', -7, [['Deadlift (Barbell)', 145, 5], ['Lat Pulldown (Cable)', 67.5, 10], ['Pull Up', 0, 10], ['Hammer Curl (Dumbbell)', 14, 10]]],
                  ['Legs', -5, [['Squat (Barbell)', 115, 6], ['Romanian Deadlift (Barbell)', 105, 8], ['Leg Press (Machine)', 210, 10], ['Standing Calf Raise (Machine)', 260, 10]]],
                  ['Push', -2, [['Bench Press (Barbell)', 90, 8], ['Overhead Press (Dumbbell)', 24, 10], ['Lateral Raise (Dumbbell)', 12, 12]]]];
    const idx = [];
    plan.forEach(([n, off, ex], i) => { const d = addDays(new Date(), off); d.setHours(17, 30, 0, 0); const start = d.getTime(), end = start + 58 * 60000;
      const w = {id: 'demo' + i, name: n, d: ymd(d), start, end, ex: ex.map(([en, kg, reps]) => ({n: en, sets: [1, 2, 3].map(k => kg ? {t: 'n', done: true, kg, reps: reps - (k === 3 ? 1 : 0)} : {t: 'n', done: true, reps: reps - k + 1})}))};
      trSave(TR_W + w.id, w); const st = trWorkoutStats(w); idx.push({id: w.id, d: w.d, s: start, n, v: st.vol, k: st.sets, m: st.mins, x: w.ex.map(e => e.n)});
      try{ setTrainingDay(w.d, true); }catch(e){} });
    trSave(TR_IDX, idx); trUsageCache = null;
  }
  const go = fn => () => { closeAll(); seed(); setTimeout(fn, 120); };
  window.__LN_ANYTIME = true;
  const morning = () => { closeAll(); CS.removeItem('coachlaunch:day'); CS.removeItem('calorielastprompt');
    lsSet('calorieweightlog', JSON.stringify(loadWeightLog().filter(e => e.date !== todayYMD())));
    CS.removeItem('caloriecomplete:' + ymd(addDays(new Date(), -1))); lnState = null; window.COACH_LAUNCH_ON = true; lnOpen(); };
  window.TRYIT = [
    ['Food log', () => { setMode('eat'); switchView('day'); currentDate = new Date(); renderDay(); setTimeout(() => { const e = document.getElementById('entries'); window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 110); }, 200); }],
    ['Week', () => { setMode('eat'); switchView('week'); window.scrollTo(0, 0); }],
    ['Water', () => { setMode('eat'); openWaterPage(); }],
    ['Body layers', () => { setMode('eat'); switchView('day'); currentDate = new Date(); renderDay(); window.scrollTo(0, 0); }],
    ...['dawn', 'day', 'dusk', 'night'].map(t => ['Sky: ' + t, () => { setMode('eat'); switchView('day'); window.scrollTo(0, 0); currentDate = new Date(); renderDay(); setTimeout(() => { bodyCard.host.dataset.tod = t; }, 300); }]),
    ['Sunday: Day + Week', () => { closeAll(); setMode('eat'); deOpen(new Date(), {week: currentWeekReview()}); }],
    ['Week wrapped', () => { closeAll(); setMode('eat'); rvOpenFull('week'); }],
    ['Month wrapped', () => { closeAll(); setMode('eat'); rvOpenFull('month'); }],
    ['Day wrapped', () => { closeAll(); setMode('eat'); deOpen(new Date()); }],
    ['See you tomorrow', () => { closeAll(); deOpen(new Date()); deNight(true); }],
    ['Finish: review', go(() => { setMode('train'); if(!trActive()) trStart('r1'); setTimeout(() => { closeSheet('tr-rev-backdrop'); const a = trActive();
      a.ex.forEach((e, i) => e.sets.forEach((s, j) => { if(i < 3 && !(i === 2 && j === 2)){ s.kg = s.kg || 40; s.reps = s.reps || 10; s.done = true; } })); trSaveActive(a); trFinish(); }, 900); })],
    ['Finish: summary', go(() => { setMode('train'); const w = trLoadW(trIdx().slice(-1)[0].id); trOpenWorkout(w.id); })],
    ['PB in a set', go(() => { setMode('train'); const g = trGyms(); trJSON(TR_RT, []).forEach(r => r.ex.forEach(e => g.asked[e.n] = 1)); trGymSave(g); trSaveActive(null); trStart('r1');
      setTimeout(() => { closeSheet('tr-rev-backdrop'); const a = trActive(); Object.assign(a.ex[0].sets[0], {kg: 100, reps: 8}); trSaveActive(a); trToggleSet('0:0'); }, 900); })],
    ['Start: pre-workout', go(() => { setMode('train'); trSaveActive(null); trStart('r1'); })],
    ['Demo: chest press', go(() => { setMode('train'); trOpenExercise('Chest Press (Machine)'); })],
    ['Superset: routine', go(() => { setMode('train'); const rs = trJSON(TR_RT, []); const r = rs.find(x => x.id === 'r2'); r.ex[3].ss = 'A'; r.ex[4].ss = 'A'; trSave(TR_RT, rs); trEditRoutine('r2'); })],
    ['Superset: live', go(() => { setMode('train'); const rs = trJSON(TR_RT, []); const r = rs.find(x => x.id === 'r2'); r.ex[3].ss = 'A'; r.ex[4].ss = 'A'; trSave(TR_RT, rs);
      const g = trGyms(); r.ex.forEach(e => g.asked[e.n] = 1); trGymSave(g); trSaveActive(null); trStart('r2'); setTimeout(() => { try{ closeSheet('tr-gym-backdrop'); }catch(e){} const c = document.querySelector('.ss-h'); if(c) c.scrollIntoView({block: 'start'}); }, 900); })],
    ['Demo: squat', go(() => { setMode('train'); trOpenExercise('Squat (Barbell)'); })],
    ['Demo: deadlift', go(() => { setMode('train'); trOpenExercise('Deadlift (Barbell)'); })],
    ['Demo: hip thrust', go(() => { setMode('train'); trOpenExercise('Hip Thrust (Barbell)'); })],
    ['Demo: leg curl', go(() => { setMode('train'); trOpenExercise('Lying Leg Curl (Machine)'); })],
    ['Demo: lateral', go(() => { setMode('train'); trOpenExercise('Lateral Raise (Dumbbell)'); })],
    ['All demos', go(() => { if(window.EX_ANIM) EX_ANIM(); })],
    ['Body: 1/3', () => { closeAll(); setMode('eat'); switchView('day'); try{ dvGo(1, true); }catch(e){} window.__dv = window.__dv || dayVerdict; dayVerdict = () => ({cal: true, protein: false, quality: false}); bcBuild(); bcBuild(); }],
    ['Body: 2/3', () => { closeAll(); window.__dv = window.__dv || dayVerdict; dayVerdict = () => ({cal: true, protein: true, quality: false}); bcBuild(); }],
    ['Body: 3/3', () => { closeAll(); window.__dv = window.__dv || dayVerdict; dayVerdict = () => ({cal: true, protein: true, quality: true}); bcBuild(); }],
    ['Day body', () => { closeAll(); setMode('eat'); switchView('day'); try{ dvGo(1, true); }catch(e){} scrollTo({top: 200, behavior: 'smooth'}); }],
    ['Weekly review', () => { closeAll(); setMode('eat'); const rs = JSON.parse(CS.getItem('caloriereviews') || '[]'); renderReviewSheet(runWeeklyReview() || rs[rs.length - 1]); openSheet('review-backdrop'); }],
    ['Body ideas', go(() => { setMode('eat'); BODY_IDEAS(); })],
    ['Train: Up next', go(() => { setMode('train'); trShow('workout'); scrollTo(0, 0); })],
    ['Train: history', go(() => { setMode('train'); trShow('history'); })],
    ['Live workout', go(() => { setMode('train'); const g = trGyms(); trJSON(TR_RT, []).forEach(r => r.ex.forEach(e => g.asked[e.n] = 1)); trGymSave(g); if(!trActive()) trStart('r2'); })],
    ['Your lifts', go(() => { setMode('train'); trShow('exercises'); })],
    ['Water page', () => { closeAll(); setMode('eat'); openWaterPage(); }],
    ['Data', () => { closeAll(); setMode('eat'); switchView('data'); }],
    ['Day', () => { closeAll(); setMode('eat'); switchView('day'); }],
    ['Week', () => { closeAll(); setMode('eat'); switchView('week'); }],
    ['Morning page', morning],
    ['Eat or Train', () => { closeAll(); lsSet('coachlaunch:day', todayYMD()); lnState = null; window.COACH_LAUNCH_ON = true; lnOpen(); }],
    ['Streak medals', () => { closeAll(); skOpenSheet(); }],
    ['1 month', () => { closeAll(); skCelebrate(SK_MEDALS[0], 31); }],
    ['6 months', () => { closeAll(); skCelebrate(SK_MEDALS[2], 183); }],
    ['1 year', () => { closeAll(); skCelebrate(SK_MEDALS[3], 366); }],
    ['2 years', () => { closeAll(); skCelebrate(SK_MEDALS[5], 731); }],
    ['PB check', go(() => { setMode('train'); const g = trGyms(); g.best = {}; g.asked = {}; trGymSave(g); trGymAsk(['Bench Press (Barbell)', 'Deadlift (Barbell)', 'Squat (Barbell)']); })],
  ];
})();
