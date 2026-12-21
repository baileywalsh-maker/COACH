// "Try v232" buttons (mocks) + v180 for the demo. Edit per version.
(function(){
  const closeAll = () => { try{ if(document.getElementById('pt-root')) ptClose(); }catch(e){} if(window.__dv){ dayVerdict = window.__dv; window.__dv = null; } try{ M181.hide(); }catch(e){} try{ const x = document.getElementById('ex-root'); if(x) x.remove(); document.documentElement.classList.remove('ex-on'); }catch(e){} const l = document.getElementById('launch'); if(l && l.style.display !== 'none'){ l.style.display = 'none'; document.documentElement.classList.remove('ln-lock'); window.COACH_LAUNCH_ON = false; } closeSheets(); };
  const closeSheets = () => ['add-backdrop','review-backdrop','weighin-backdrop','tr-pick-backdrop','tr-ex-backdrop','tr-fin-backdrop','tr-rt-backdrop','tr-menu-backdrop','tr-rev-backdrop','tr-gym-backdrop'].forEach(id => { try{ closeSheet(id); }catch(e){} });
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
    // v180: energy and a fuel log on each (figures from COACH's own food table).
    const row = n => LOCAL_FOODS.find(f => f[0] === n);
    const fi = (n, g) => { const f = row(n); const k = g / 100; return f ? {name: n, kcal: Math.round(f[1] * k), protein: Math.round(f[2] * k * 10) / 10, carbs: Math.round(f[3] * k * 10) / 10, fat: Math.round(f[4] * k * 10) / 10, grams: g} : null; };
    const fuels = [[4, 90, [['Banana', 120], ['Porridge, made with water', 300]]], [3, 15, [['Banana', 120]]], [5, 90, [['White rice, cooked', 250], ['Chicken breast, cooked', 150]]],
                   [2, null, null], [5, 90, [['Porridge, made with water', 300], ['Banana', 120]]], [4, 150, [['White rice, cooked', 250]]], [5, 90, [['Banana', 120], ['Porridge, made with water', 300]]]];
    idx.forEach((ix, i) => { const w = trLoadW(ix.id); const fz = fuels[i % fuels.length]; w.energy = fz[0]; ix.en = fz[0];
      w.fuel = fz[2] ? {items: fz[2].map(x => fi(x[0], x[1])).filter(Boolean), ago: fz[1]} : {items: [], none: true}; trSave(TR_W + w.id, w); });
    trSave(TR_IDX, idx); trUsageCache = null;
  }
  const go = fn => () => { closeAll(); seed(); setTimeout(fn, 120); };
  window.__LN_ANYTIME = true;
  const morning = () => { closeAll(); CS.removeItem('coachlaunch:day'); CS.removeItem('calorielastprompt');
    lsSet('calorieweightlog', JSON.stringify(loadWeightLog().filter(e => e.date !== todayYMD())));
    CS.removeItem('caloriecomplete:' + ymd(addDays(new Date(), -1))); lnState = null; window.COACH_LAUNCH_ON = true; lnOpen(); };
  const gymOk = () => { const g = trGyms(); trJSON(TR_RT, []).forEach(r => r.ex.forEach(e => g.asked[e.n] = 1)); trGymSave(g); };
  { const st = document.createElement('style'); st.id = 'c2demo'; st.textContent = '#c2-tabs{bottom:72px !important} html.c2 .wrap{padding-bottom:190px !important}'; document.head.appendChild(st); }
  // v200 demo: a gym session later today, a plan for the week, food with times, rated sessions.
  function fuelDemo(){
    seed();
    const now = new Date(), T = new Date(now); T.setHours(Math.min(21, now.getHours() + 3), 30, 0, 0);
    const mon = planMon(now), days = {}; days[todayYMD()] = String(T.getHours()).padStart(2, '0') + ':30';
    [1, 3, 5].forEach(i => { const d = ymd(addDays(parseYMD(mon), i)); if(d !== todayYMD()) days[d] = '17:30'; });
    if(!planCount(mon)) planSave(mon, days);
    const es = loadEntries(now);
    if(!es.some(e => e.at && e.at > Date.now() - 6 * 3600e3)){
      const row = n => LOCAL_FOODS.find(f => f[0] === n), mk = (n, g, meal, h) => { const f = row(n); if(!f) return null; const k = g / 100, t = new Date(); t.setHours(h, 0, 0, 0);
        return {name: n, grams: g, kcal: f[1] * k, protein: f[2] * k, carbs: f[3] * k, fat: f[4] * k, unit: f[5], meal, at: Math.min(Date.now() - 60000, t.getTime())}; };
      const h = now.getHours();
      [mk('Porridge, made with water', 300, 'Breakfast', Math.max(7, h - 6)), mk('Cheddar cheese', 60, 'Lunch', Math.max(8, h - 1)), mk('Banana', 120, 'Snack', Math.max(8, h))].filter(Boolean).forEach(e => es.push(e));
      saveEntries(now, es);
    }
    const ix = trIdx(); let changed = false;
    ix.forEach((x, i) => { if(!x.en){ x.en = [4, 3, 5, 2, 4, 5, 3][i % 7]; changed = true; } });
    if(changed) trSave(TR_IDX, ix);
  }
  window.TRYIT = [
    ['Upper 1 routine', () => { closeAll(); try{ trProgramSwitch(); }catch(e){} try{ lsSet(TR_RT, JSON.stringify(trProgramRoutines())); }catch(e){} setMode('train', true); trView = 'workout'; trRefresh(); setTimeout(() => trOpenRoutine('p1-upper1'), 450); }],
    ['Lower 1 routine', () => { closeAll(); try{ lsSet(TR_RT, JSON.stringify(trProgramRoutines())); }catch(e){} setMode('train', true); trView = 'workout'; trRefresh(); setTimeout(() => trOpenRoutine('p1-lower1'), 450); }],
    ['Start Upper 2', () => { closeAll(); try{ lsSet(TR_RT, JSON.stringify(trProgramRoutines())); }catch(e){} setMode('train', true); try{ const a = trActive(); if(a) CS.removeItem(TR_ACTIVE); }catch(e){} trStart('p1-upper2'); setTimeout(() => { const pa = document.getElementById('tr-pre-backdrop'); try{ document.querySelectorAll('.sheet-backdrop.open').forEach(x => closeSheet(x.id)); }catch(e){} scrollTo(0, 0); }, 900); }],
    ['Plan week (needs fixing)', () => { closeAll(); try{ lsSet(TR_RT, JSON.stringify(trProgramRoutines())); const m = planMon(new Date()), d = i => ymd(addDays(parseYMD(m), i)); lsSet(PLAN_KEY, JSON.stringify({[m]: {days: {[d(0)]: '17:00', [d(1)]: '', [d(2)]: '17:00', [d(4)]: '17:00', [d(5)]: ''}, rt: {[d(0)]: 'p1-upper1', [d(2)]: 'p1-lower1', [d(4)]: 'p1-upper2'}, skip: [], set: 1}})); }catch(e){} setMode('train', true); trView = 'workout'; trRefresh(); setTimeout(() => planOpen(), 450); }],
    ['Plan week (all set)', () => { closeAll(); try{ lsSet(TR_RT, JSON.stringify(trProgramRoutines())); const m = planMon(new Date()), d = i => ymd(addDays(parseYMD(m), i)); lsSet(PLAN_KEY, JSON.stringify({[m]: {days: {[d(0)]: '17:00', [d(2)]: '17:00', [d(4)]: '17:00', [d(5)]: ''}, rt: {[d(0)]: 'p1-upper1', [d(2)]: 'p1-lower1', [d(4)]: 'p1-upper2', [d(5)]: 'p1-lower2'}, skip: [], set: 1}})); }catch(e){} setMode('train', true); trView = 'workout'; trRefresh(); setTimeout(() => planOpen(), 450); }],
    ['RIR per set', () => { closeAll(); try{ lsSet(TR_RT, JSON.stringify(trProgramRoutines())); const a0 = trActive(); if(a0) CS.removeItem(TR_ACTIVE); trStart('p1-upper1'); const a = trActive(); const e = a.ex.find(x => !x.wu); e.note = 'Strict, full hang'; Object.assign(e.sets[0], {kg: '', reps: 10, rir: 2, done: true}); Object.assign(e.sets[1], {kg: '', reps: 9, rir: 1, done: true}); a.ex.forEach(x => { x.fold = !!x.wu; }); trSaveActive(a); }catch(e){} setMode('train', true); trRefresh(); setTimeout(() => { try{ closeAll(); }catch(e){} const el = document.querySelector('.tr-rir'); if(el) el.closest('.tr-ex').scrollIntoView({block: 'center'}); }, 500); }],
  ];
})();
