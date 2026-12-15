// "Try v205" buttons (mocks) + v180 for the demo. Edit per version.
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
    ['Fuel snapshot (alert)', () => { closeAll(); fuelDemo(); fuelSnapOpen(todayYMD()); }],
    ['Fuel check at Start', go(() => { fuelDemo(); setMode('train'); gymOk(); trSaveActive(null); trStart('r1'); })],
    ["Tomorrow's tank", () => { closeAll(); trSaveActive(null); fuelDemo(); const mon = planMon(new Date()), w = planWeek(mon), days = Object.assign({}, w ? w.days : {}); delete days[todayYMD()]; const tm = ymd(addDays(new Date(), 1)); if(planMon(tm) === mon) days[tm] = '17:30'; else planSave(planMon(tm), {[tm]: '17:30'}); planSave(mon, days); setMode('eat'); currentDate = new Date(); renderDay(); setTimeout(() => { const c = document.getElementById('fg-card'); if(c) window.scrollTo(0, c.getBoundingClientRect().top + window.scrollY - 120); }, 300); }],
    ['Fuel reminder switch', () => { closeAll(); fuelDemo(); lsSet('coachpush:on', '1'); planOpen(planMon(new Date())); setTimeout(() => { const e = document.querySelector('.fr-wrap'); if(e) e.scrollIntoView({block: 'center'}); }, 400); }],
    ['Score breakdown', () => { closeAll(); fuelDemo(); setMode('eat'); currentDate = new Date(); renderDay(); scoreOpen(todayYMD()); }],
    ['Training insights: energy', () => { closeAll(); fuelDemo(); setMode('eat'); try{ c2Go('data'); }catch(e){ switchView('data'); } setTimeout(() => { insShow('train'); TRX.range = 91; insTrainRender(); setTimeout(() => { const e = document.querySelector('.it-fuel'); if(e) e.scrollIntoView({block: 'center'}); }, 300); }, 300); }],
    ['Fuel Gauge', () => { closeAll(); fuelDemo(); setMode('eat'); try{ c2Go('day'); }catch(e){ switchView('day'); } currentDate = new Date(); renderDay(); setTimeout(() => { const c = document.getElementById('fg-card'); if(c) window.scrollTo(0, c.getBoundingClientRect().top + window.scrollY - 120); }, 300); }],
    ['Lifts & drags', () => { closeAll(); fuelDemo(); setMode('eat'); fuelOpen(todayYMD(), 'fuel'); }],
    ['Carbs & fat + swaps', () => { closeAll(); fuelDemo(); setMode('eat'); fuelOpen(todayYMD(), 'macro'); }],
    ['Swap on a food', () => { closeAll(); fuelDemo(); setMode('eat'); const r = LOCAL_FOODS.find(x => /^milk chocolate/i.test(x[0])) || LOCAL_FOODS.find(x => /chocolate/i.test(x[0])); if(r) openPortion(localToFood(r)); setTimeout(() => { const e = document.querySelector('#portion-backdrop [data-mswap], #portion-backdrop .fg-when-tip'); if(e) e.scrollIntoView({block: 'center'}); }, 700); }],
    ['Plan your week', () => { closeAll(); fuelDemo(); planOpen(planMon(new Date())); }],
    ['Train: your plan', go(() => { fuelDemo(); setMode('train'); trSaveActive(null); trShow('workout'); setTimeout(() => { const c = document.querySelector('.tx-week'); if(c) c.scrollIntoView({block: 'center'}); }, 300); })],
    ['Missed day: move it', () => { closeAll(); fuelDemo(); const mon = planMon(new Date()), w = planWeek(mon), days = Object.assign({}, w ? w.days : {}), y = ymd(addDays(new Date(), -1)); if(planMon(y) === mon){ days[y] = '18:00'; planSave(mon, Object.assign(days), {skip: []}); } setMode('eat'); currentDate = new Date(); renderDay(); setTimeout(() => { const c = document.getElementById('pl-card'); if(c) c.scrollIntoView({block: 'center'}); }, 300); }],
    ['Your formula', go(() => { fuelDemo(); setMode('train'); trShow('workout'); setTimeout(() => { const c = document.getElementById('fu-ins'); if(c) c.scrollIntoView({block: 'center'}); }, 300); })],
    ['Formula page', go(() => { fuelDemo(); setMode('train'); trShow('workout'); setTimeout(trFuelOpen, 200); })],
    ['Score: carbs & fat', () => { closeAll(); fuelDemo(); setMode('eat'); currentDate = new Date(); lsSet('coachscorefold', '0'); renderDay(); setTimeout(() => { const c = document.getElementById('ontarget'); if(c) c.scrollIntoView({block: 'center'}); }, 300); }],
    ['Trainer: plan + fat', () => { closeAll(); fuelDemo(); const s0 = ptSnapshot(); PT.view = {s: s0, at: Date.now() - 60000, notes: [], edit: true, queue: []}; PTV.tab = 'over'; const el = ptRoot(); ptDash(el, {name: 'Sam', code: 'ABC123', key: 'x'}); setTimeout(() => { const c = el.querySelector('.pt-plan'); if(c) c.scrollIntoView({block: 'center'}); }, 300); }],
    ['Week wrapped drop-downs', () => { closeAll(); deOpen(addDays(new Date(), -1), {tabs: ['day', 'week'], tab: 'week'}); setTimeout(() => { const d = document.getElementById('de-tips'); if(d){ d.querySelector('summary').click(); d.scrollIntoView({block: 'start'}); } }, 1200); }],
    ['Trainer view', () => { closeAll(); const s0 = ptSnapshot(); PT.view = {s: s0, at: Date.now() - 60000, notes: [{id: '1', from: 'trainer', text: 'Great week. Push protein at lunch.', at: Date.now() - 3600000, read: Date.now()}, {id: '2', from: 'client', text: 'Will do!', at: Date.now() - 1800000, read: null}]}; PTV.tab = 'over'; const el = ptRoot(); ptDash(el, {name: 'Sam', code: 'DEMO12', key: 'x'}); el.querySelectorAll('[data-ptx]').forEach(b => b.onclick = () => ptClose()); }],
    ['Trainer can edit', () => { closeAll(); const s0 = ptSnapshot(); PT.view = {s: s0, at: Date.now() - 60000, notes: [], edit: true, queue: [{id: 'q1', op: 'add', d: ymd(new Date()), entry: {name: 'Greek yoghurt', meal: 'Snack'}, by: 'Sam'}]}; PTV.tab = 'food'; PTV.day = ymd(new Date()); const el = ptRoot(); ptDash(el, {name: 'Sam', code: 'DEMO12', key: 'x'}); el.querySelectorAll('[data-ptx]').forEach(b => b.onclick = () => ptClose()); }],
    ['Changes on Today', () => { closeAll(); lsSet('coachpt:changes', JSON.stringify([{t: 'add', n: 'Greek yoghurt', m: 'Snack', d: ymd(new Date()), by: 'Sam', at: Date.now()}, {t: 'amt', n: 'Basmati rice, cooked', g: 180, d: ymd(new Date()), by: 'Sam', at: Date.now()}, {t: 'water', ml: 250, d: ymd(new Date()), by: 'Sam', at: Date.now()}])); setMode('eat'); try{ c2Go('today'); }catch(e){} ptRenderHome(); window.scrollTo(0, 0); }],
    ['Loading screen', () => { closeAll(); const h = window.__bootSplashHTML; if(!h) return; const old = document.getElementById('boot-splash'); if(old) old.remove(); document.body.insertAdjacentHTML('afterbegin', h); const e = document.getElementById('boot-splash'); e.className = 'spin'; delete e.dataset.gone; let p = 0; setTimeout(() => { bootProgress(0.04, 'Drawing today'); const t = setInterval(() => { p += 0.07; bootProgress(Math.min(1, p), p > 0.6 ? 'Almost there' : 'Getting today ready'); if(p >= 1){ clearInterval(t); setTimeout(hideBootSplash, 350); } }, 260); }, 1800); }],
    ['Body system: bones', go(() => { setMode('eat'); openSystem('bones', loadEntries(new Date())); })],
    ['Body system: liver', go(() => { setMode('eat'); openSystem('liver', loadEntries(new Date())); })],
    ['Day wrapped', go(() => { deOpen(addDays(new Date(), -1), {}); setTimeout(() => { const b = document.getElementById('de-best'); if(b) b.scrollIntoView({block: 'start'}); }, 900); })],
    ['Insights: what to change', go(() => { setMode('eat'); try{ c2Go('data'); }catch(e){ switchView('data'); } setTimeout(() => { insShow('food'); const d = document.querySelector('#view-data details.pfold'); if(d){ d.open = true; d.scrollIntoView({block: 'start'}); } }, 400); })],
    ['Training insights', () => { closeAll(); seed(); setMode('eat'); try{ c2Go('data'); }catch(e){ switchView('data'); } setTimeout(() => { insShow('train'); TRX.range = 91; insTrainRender(); window.scrollTo(0, 0); }, 300); }],
    ['Export training', () => { closeAll(); seed(); setMode('eat'); exOpen({what: 'train', kind: 'month'}); }],
    ['Export a workout', () => { closeAll(); seed(); const w = trIdx().slice(-1)[0]; if(w) exOpen({wid: w.id}); }],
    ['Finish at (left running)', go(() => { setMode('train'); gymOk(); trSaveActive(null); trStart('r1'); setTimeout(() => { closeSheet('tr-rev-backdrop'); const a = trActive(), last = Date.now() - 3 * 3600e3;
      a.start = last - 40 * 60000; a.ex[0].sets.forEach(q => Object.assign(q, {kg: 90, reps: 8, done: true, at: last})); trSaveActive(a); trRefresh(); window.scrollTo(0, 0); }, 800); })],
    ['Edit workout times', go(() => { setMode('train'); trSaveActive(null); trShow('history'); const w = trIdx().slice(-1)[0]; if(w) setTimeout(() => { trOpenWorkout(w.id); setTimeout(() => { const t = document.getElementById('tr-times'); if(t) t.scrollIntoView({block: 'center'}); }, 400); }, 300); })],
    ['Eat or Train', () => { closeAll(); seed(); const l = document.getElementById('launch'); l.style.display = ''; document.documentElement.classList.add('ln-lock'); window.COACH_LAUNCH_ON = true; lnChoose(false); }],
    ['Train', go(() => { setMode('train'); trSaveActive(null); trShow('workout'); window.scrollTo(0, 0); })],
    ['Swipe a set', go(() => { setMode('train'); gymOk(); trSaveActive(null); trStart('r1'); setTimeout(() => { closeSheet('tr-rev-backdrop'); const a = trActive();
      a.ex[0].sets.forEach(q => Object.assign(q, {kg: 90, reps: 8, done: true})); trSaveActive(a); trRefresh();
      setTimeout(() => { const r = document.querySelector('.tr-sw[data-sw="0:1"]'); if(r){ r.classList.add('open'); r.lastElementChild.style.transform = 'translateX(-88px)'; r.scrollIntoView({block: 'center'}); } }, 300); }, 800); })],
    ['Save changes to routine', go(() => { setMode('train'); gymOk(); trSaveActive(null); trStart('r1'); setTimeout(() => { closeSheet('tr-rev-backdrop'); const a = trActive();
      a.ex[0].sets.forEach(q => Object.assign(q, {kg: 90, reps: 8, done: true})); a.ex.splice(3, 1); a.ex[1].sets.push({t: 'n', done: false}); trSaveActive(a); trFinish();
      setTimeout(() => { const q = document.querySelector('#tr-rev-body .tr-rtq'); if(q) q.scrollIntoView({block: 'center'}); }, 700); }, 800); })],
    ['Export', () => { closeAll(); setMode('eat'); exOpen({kind: 'week', off: 1}); }],
    ['Export: week report', () => { closeAll(); setMode('eat'); exOpen({kind: 'week', off: 1}); setTimeout(exViewReport, 300); }],
    ['Export: month report', () => { closeAll(); setMode('eat'); exOpen({kind: 'month'}); setTimeout(exViewReport, 300); }],
    ['Export: everything', () => { closeAll(); setMode('eat'); exOpen({kind: 'all'}); setTimeout(exViewReport, 300); }],
    ['Insights', () => { closeAll(); setMode('eat'); try{ c2Go('data'); }catch(e){ switchView('data'); } window.scrollTo(0, 0); }],
    ['Mock: new Home', () => { closeAll(); setMode('eat'); M181.show('home'); }],
    ['Mock: coach note', () => { closeAll(); setMode('eat'); M181.show('home', true); }],
    ['Mock: welcome', () => { closeAll(); M181.show('welcome', 0); }],
    ['Mock: your goal', () => { closeAll(); M181.show('welcome', 1); }],
    ['Mock: your plan', () => { closeAll(); M181.show('welcome', 2); }],
    ['Mock: coach view', () => { closeAll(); M181.show('coach'); }],
    ['Back to the app', () => closeAll()],
    ['Before you lift', go(() => { setMode('train'); gymOk(); trSaveActive(null); trStart('r1'); setTimeout(() => { const b = document.querySelector('#tr-rev-body [data-fw="90"]'); if(b) b.click(); setTimeout(() => { const c = document.querySelector('#tr-rev-body [data-fr]'); if(c) c.click(); }, 150); }, 700); })],
    ['Live workout', go(() => { setMode('train'); gymOk(); if(!trActive()){ trStart('r1'); }
      setTimeout(() => { closeSheet('tr-rev-backdrop'); const a = trActive(); a.fuel = a.fuel || {items: [{name: 'Banana', kcal: 107, protein: 1.3, carbs: 24, fat: 0.4, grams: 120}], ago: 90};
        a.ex[0].sets.forEach(q => Object.assign(q, {kg: 90, reps: 8, done: true})); Object.assign(a.ex[1].sets[0], {kg: 30, reps: 10, done: true}); trSaveActive(a); trRefresh(); window.scrollTo(0, 0); }, 800); })],
    ['Workout wrapped', go(() => { setMode('train'); gymOk(); trSaveActive(null); trStart('r1');
      setTimeout(() => { closeSheet('tr-rev-backdrop'); const a = trActive(); a.start = Date.now() - 46 * 60000; a.fuel = {items: [{name: 'Banana', kcal: 107, protein: 1.3, carbs: 24, fat: 0.4, grams: 120}, {name: 'Porridge, made with water', kcal: 138, protein: 4.5, carbs: 24.3, fat: 2.4, grams: 300}], ago: 90};
        a.ex.forEach((e, i) => e.sets.forEach((q, j) => { if(i < 4) Object.assign(q, {kg: [92.5, 32, 24, 12][i], reps: 9, done: true}); })); trSaveActive(a); trFinish({quick: true, review: {energy: 5}}); }, 800); })],
    ['Fuel and energy', go(() => { setMode('train'); trShow('workout'); setTimeout(() => { const c = document.getElementById('fu-ins'); if(c) c.scrollIntoView({block: 'center'}); }, 300); })],
    ['Fuel page', go(() => { setMode('train'); trShow('workout'); setTimeout(trFuelOpen, 200); })],
    ['History', go(() => { setMode('train'); trShow('history'); window.scrollTo(0, 0); })],
    ['Sounds', () => { closeAll(); setMode('eat'); document.getElementById('target-btn').click(); setTimeout(() => { const e = document.getElementById('st-soundpack'); if(e) e.scrollIntoView({block: 'center'}); }, 400); }],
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
