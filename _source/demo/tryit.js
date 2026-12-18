// "Try v225" buttons (mocks) + v180 for the demo. Edit per version.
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
    ['Library on Today', () => { closeAll(); currentDate = new Date(); renderDay(); libSpotKey = ''; libSpotRender(); setTimeout(() => { const c = document.getElementById('lib-spot'); if(c) scrollTo(0, c.getBoundingClientRect().top + scrollY - 140); }, 300); }],
    ['Skip a day', () => { closeAll(); const y = addDays(new Date(), -1); saveEntries(y, []); setDaySkipped(ymd(y), false); currentDate = y; renderDay(); setTimeout(() => { const a = document.getElementById('sk-ask'); if(a){ a.click(); a.scrollIntoView({block: 'center'}); } }, 300); }],
    ['Skipped day', () => { closeAll(); const y = addDays(new Date(), -1); saveEntries(y, []); setDaySkipped(ymd(y), true); currentDate = y; renderDay(); setTimeout(() => { const a = document.getElementById('sk-card'); if(a) a.scrollIntoView({block: 'center'}); }, 300); }],
    ['Food library', () => { closeAll(); openLibrary(); }],
    ['Insights card', () => { closeAll(); try{ c2Go('data'); }catch(e){ switchView('data'); } window.scrollTo(0, 0); }],
    ['Iron', () => { closeAll(); openLibrary(); setTimeout(() => openLibNutrient('iron'), 450); }],
    ['Vitamin C at 1 kg', () => { closeAll(); libSetAmount({mode: 'g', g: 1000}); openLibrary(); setTimeout(() => openLibNutrient('vitamin-c'), 450); }],
    ['Protein per portion', () => { closeAll(); libSetAmount({mode: 'portion'}); openLibrary(); setTimeout(() => openLibNutrient('protein'), 450); }],
    ['Blood and oxygen', () => { closeAll(); libSetAmount({mode: 'g', g: 100}); openLibrary(); setTimeout(() => openLibSystem('blood'), 450); }],
    ['Bones and teeth', () => { closeAll(); openLibrary(); setTimeout(() => openLibSystem('bones'), 450); }],
    ['A food: salmon', () => { closeAll(); libSetAmount({mode: 'g', g: 100}); openLibrary(); setTimeout(() => { const i = libPool().findIndex(e => /^salmon, cooked/i.test(e.f.name)); openLibFood(i >= 0 ? i : libPool().findIndex(e => /salmon/i.test(e.f.name))); }, 450); }],
    ['Search "B12"', () => { closeAll(); openLibrary(); setTimeout(() => { const q = document.getElementById('lib-q'); q.value = 'b12'; q.dispatchEvent(new Event('input')); }, 450); }],
  ];
})();
