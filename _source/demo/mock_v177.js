/* v177 design mock-ups (demo page only, never in the app). Each one is drawn with the
   app's real data and styles; tap its "Mock" button on the designs page to see it. */
(function(){
  const css = `
  .mk-meal{position:relative; margin:0 0 12px; padding:14px 14px 10px; border-radius:22px; background:linear-gradient(160deg,rgba(255,255,255,.055),rgba(255,255,255,.02)); border:.5px solid rgba(255,255,255,.09); overflow:hidden;}
  .mk-meal::before{content:''; position:absolute; inset:0 auto 0 0; width:3px; background:var(--mc); opacity:.9;}
  .mk-mh{display:flex; align-items:center; gap:11px;}
  .mk-ic{width:40px; height:40px; border-radius:14px; display:flex; align-items:center; justify-content:center; font-size:19px; color:var(--mc); background:color-mix(in srgb, var(--mc) 16%, transparent); border:.5px solid color-mix(in srgb, var(--mc) 40%, transparent);}
  .mk-mt{flex:1; min-width:0;} .mk-mt b{display:block; font-size:16px;} .mk-mt small{font-size:11.5px; color:var(--text3);}
  .mk-k{text-align:right;} .mk-k b{display:block; font-family:var(--display); font-size:20px;} .mk-k small{font-size:11px; color:var(--text3);}
  .mk-sc{width:34px; height:34px; position:relative; flex-shrink:0;} .mk-sc svg{transform:rotate(-90deg);} .mk-sc span{position:absolute; inset:0; display:flex; align-items:center; justify-content:center; font:800 11.5px var(--body,system-ui);}
  .mk-mac{display:flex; height:5px; border-radius:3px; overflow:hidden; margin:12px 0 4px; background:rgba(255,255,255,.06);} .mk-mac i{display:block; height:100%;}
  .mk-ml{display:flex; gap:12px; font-size:11px; color:var(--text3); margin-bottom:6px;} .mk-ml b{color:var(--text2); font-weight:700;}
  .mk-e{display:flex; align-items:center; gap:10px; padding:10px 2px; border-top:.5px solid rgba(255,255,255,.06);}
  .mk-e i{width:8px; height:8px; border-radius:50%; flex-shrink:0;} .mk-e span{flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:14.5px;} .mk-e em{font-style:normal; color:var(--text3); font-size:12.5px; margin-left:4px;}
  .mk-e b{font-family:var(--mono); font-size:14px;}
  .mk-add{position:absolute; top:14px; right:14px;}
  .mk-addb{width:100%; margin-top:6px; height:38px; border-radius:12px; border:.5px dashed rgba(255,255,255,.16); background:none; color:var(--text2); font:600 13px var(--body,system-ui);}
  .mk-empty{display:flex; align-items:center; gap:11px; padding:12px 14px; margin-bottom:10px; border-radius:18px; border:.5px dashed rgba(255,255,255,.14); color:var(--text3); font-size:14px;}
  .mk-empty .mk-ic{width:32px; height:32px; border-radius:11px; font-size:15px;}
  .mk-wk{padding:18px 16px 16px; border-radius:24px; margin-bottom:16px; background:linear-gradient(160deg,rgba(255,255,255,.06),rgba(255,255,255,.02)); border:.5px solid rgba(255,255,255,.09);}
  .mk-wh{display:flex; justify-content:space-between; align-items:baseline;} .mk-wh b{font-family:var(--display); font-size:22px;} .mk-wh span{font-size:12px; color:var(--text3);}
  .mk-cols{display:grid; grid-template-columns:repeat(7,1fr); gap:7px; margin-top:16px; align-items:end;}
  .mk-col{display:flex; flex-direction:column; align-items:center; gap:6px;}
  .mk-tube{position:relative; width:100%; height:120px; border-radius:14px; background:rgba(255,255,255,.04); border:.5px solid rgba(255,255,255,.07); overflow:hidden;}
  .mk-tube i{position:absolute; left:0; right:0; bottom:0; border-radius:12px 12px 0 0; background:var(--c); height:var(--h); animation:mkUp 1s var(--d) cubic-bezier(.2,.8,.2,1) both;}
  .mk-tube u{position:absolute; left:3px; right:3px; bottom:76%; height:1.5px; background:rgba(255,255,255,.35); border-radius:1px;}
  .mk-tube s{position:absolute; left:50%; top:6px; width:7px; height:7px; margin-left:-3.5px; border-radius:50%; background:rgba(255,255,255,.12);} .mk-tube s.on{background:#b98fe0; box-shadow:0 0 8px #b98fe0;}
  .mk-tube.today{border-color:rgba(127,224,176,.6); box-shadow:0 0 0 1px rgba(127,224,176,.25);}
  .mk-col b{font-size:12.5px;} .mk-col small{font-size:11px; color:var(--text3); font-weight:700;}
  @keyframes mkUp{from{height:0}}
  .mk-wl{display:flex; gap:12px; margin-top:12px; font-size:11px; color:var(--text3); flex-wrap:wrap;} .mk-wl span::before{content:''; display:inline-block; width:8px; height:8px; border-radius:3px; margin-right:5px; background:var(--c);}
  .mk-bud{display:flex; align-items:center; gap:16px; margin-top:16px; padding-top:16px; border-top:.5px solid rgba(255,255,255,.07);}
  .mk-bud svg{flex-shrink:0;} .mk-bud b{display:block; font-family:var(--display); font-size:24px;} .mk-bud small{display:block; font-size:12px; color:var(--text3); line-height:1.45;}
  .mk-orb{position:relative; width:210px; height:210px; margin:6px auto 12px; border-radius:50%; overflow:hidden; background:radial-gradient(circle at 35% 30%,rgba(143,180,255,.12),rgba(10,14,24,.9) 70%); box-shadow:inset 0 0 0 1px rgba(143,180,255,.25), 0 0 50px rgba(79,140,255,.18);}
  .mk-orb .w{position:absolute; left:-50%; width:200%; height:200%; border-radius:42%; background:linear-gradient(180deg,#5aa0ff,#2f63d6); top:var(--t); animation:mkSpin 9s linear infinite; opacity:.9;}
  .mk-orb .w2{border-radius:40%; background:rgba(150,200,255,.35); animation-duration:13s; top:calc(var(--t) - 8px);}
  @keyframes mkSpin{to{transform:rotate(360deg)}}
  .mk-orb .n{position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; z-index:2; text-shadow:0 2px 12px rgba(0,0,0,.5);}
  .mk-orb .n b{font-family:var(--display); font-size:44px;} .mk-orb .n small{font-size:12.5px; color:rgba(255,255,255,.8);}
  .mk-drops{display:flex; justify-content:center; gap:6px; margin:4px 0 12px; flex-wrap:wrap;} .mk-drops i{width:14px; height:18px; border-radius:50% 50% 50% 50% / 60% 60% 40% 40%; transform:rotate(180deg); background:rgba(143,180,255,.18);} .mk-drops i.on{background:linear-gradient(#8fb4ff,#4f8cff); box-shadow:0 0 8px rgba(79,140,255,.6);}
  .mk-bodyh{position:absolute; transform:translate(-50%,-50%); font:800 8.5px var(--body,system-ui); letter-spacing:.06em; text-transform:uppercase; color:#0a0b0e; background:rgba(255,255,255,.82); padding:2px 6px; border-radius:999px; pointer-events:none; box-shadow:0 2px 8px rgba(0,0,0,.4);}
  .mk-bodyh::before,.mk-bodyh::after{content:''; position:absolute; top:50%; width:16px; height:1px; background:rgba(255,255,255,.6);} .mk-bodyh::before{right:100%;} .mk-bodyh::after{left:100%;}
  `;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const ring = (v, c) => { const C = 2 * Math.PI * 14; return '<div class="mk-sc"><svg width="34" height="34"><circle cx="17" cy="17" r="14" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="3.5"/><circle cx="17" cy="17" r="14" fill="none" stroke="' + c + '" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C * (1 - v / 100)).toFixed(1) + '"/></svg><span style="color:' + c + '">' + v + '</span></div>'; };
  const band = v => v >= 75 ? '#7fe0b0' : v >= 55 ? '#e8c25a' : '#ff8a7a';
  const MC = {Breakfast: '#f7c75a', Lunch: '#7fe0b0', Snack: '#ff9fb2', Dinner: '#8fb4ff'};
  const TIME = {Breakfast: 'Morning', Lunch: 'Midday', Snack: 'Any time', Dinner: 'Evening'};

  window.mockDayLog = function(){
    setMode('eat'); switchView('day');
    const es = loadEntries(currentDate), list = document.getElementById('entries');
    list.innerHTML = MEALS.map(meal => {
      const items = es.map((e, i) => ({e, i})).filter(x => !x.e.supp && (x.e.meal || 'Snack') === meal);
      if(!items.length) return '<div class="mk-empty" style="--mc:' + MC[meal] + '"><span class="mk-ic"><i class="ti ' + MEAL_ICONS[meal] + '"></i></span>Add ' + meal.toLowerCase() + '<i class="ti ti-plus" style="margin-left:auto"></i></div>';
      const k = items.reduce((s, x) => s + x.e.kcal, 0), p = items.reduce((s, x) => s + (x.e.protein || 0), 0), c = items.reduce((s, x) => s + (x.e.carbs || 0), 0), f = items.reduce((s, x) => s + (x.e.fat || 0), 0);
      const tot = p * 4 + c * 4 + f * 9 || 1; let ms = null; try{ ms = mealScore(items.map(x => x.e)); }catch(e){}
      return '<div class="mk-meal" style="--mc:' + MC[meal] + '"><div class="mk-mh"><span class="mk-ic"><i class="ti ' + MEAL_ICONS[meal] + '"></i></span><div class="mk-mt"><b>' + meal + '</b><small>' + TIME[meal] + ' · ' + items.length + ' item' + (items.length > 1 ? 's' : '') + '</small></div>' +
        (ms && ms.score != null ? ring(ms.score, band(ms.score)) : '') + '<div class="mk-k"><b>' + fmtK(k) + '</b><small>kcal</small></div></div>' +
        '<div class="mk-mac"><i style="width:' + (p * 4 / tot * 100) + '%;background:#b98fe0"></i><i style="width:' + (c * 4 / tot * 100) + '%;background:#e0b95f"></i><i style="width:' + (f * 9 / tot * 100) + '%;background:#7fa8e0"></i></div>' +
        '<div class="mk-ml"><span><b>' + fmt0(p) + 'g</b> protein</span><span><b>' + fmt0(c) + 'g</b> carbs</span><span><b>' + fmt0(f) + 'g</b> fat</span></div>' +
        items.map(x => { let sc = null; try{ const q = mealScore([x.e]); sc = q && q.score; }catch(e){}
          return '<div class="mk-e"><i style="background:' + (sc == null ? 'rgba(255,255,255,.2)' : band(sc)) + '"></i><span>' + esc(shownName(x.e.name, x.e)) + '<em>' + (x.e.grams ? Math.round(x.e.grams) + 'g' : '') + '</em></span><b>' + fmtK(x.e.kcal) + '</b></div>'; }).join('') +
        '<button class="mk-addb">+ Add to ' + meal.toLowerCase() + '</button></div>';
    }).join('');
    const sec = document.getElementById('entries'); if(sec) window.scrollTo(0, sec.getBoundingClientRect().top + window.scrollY - 120);
  };

  window.mockWeek = function(){
    setMode('eat'); switchView('week'); window.scrollTo(0, 0);
    const today = new Date(); today.setHours(0, 0, 0, 0); const start = weekStart(today);
    let spent = 0, tgt = 0, hit = 0, done = 0;
    const cols = [0, 1, 2, 3, 4, 5, 6].map(i => { const d = addDays(start, i), ds = ymd(d), t = targetForDay(d), k = getDailyIntake(ds); tgt += t; if(d <= today) spent += k;
      let v = null; try{ v = dayVerdict(ds); }catch(e){} const fut = d > today, isT = ds === todayYMD();
      if(v && v.all && !fut) hit++; if(!fut && k) done++;
      let sc = null; try{ if(!fut && k) sc = dayScoreParts(ds).score; }catch(e){}
      const c = fut || !k ? 'transparent' : !v ? '#555' : v.all ? 'linear-gradient(#a9f0cf,#4fc2a0)' : v.met >= 2 ? 'linear-gradient(#ffe3a3,#e0a640)' : 'linear-gradient(#ffb0a6,#d9574b)';
      return '<div class="mk-col"><div class="mk-tube' + (isT ? ' today' : '') + '"><u></u>' + (fut ? '' : '<i style="--h:' + Math.min(100, k / (t || 1) * 76) + '%;--c:' + c + ';--d:' + (i * 0.06) + 's"></i><s class="' + (v && v.protein ? 'on' : '') + '"></s>') + '</div><b>' + (sc == null ? '–' : sc) + '</b><small>' + 'MTWTFSS'[i] + '</small></div>'; }).join('');
    const left = tgt - spent, C = 2 * Math.PI * 30, p = Math.min(1, spent / (tgt || 1));
    let box = document.getElementById('mk-week'); if(!box){ box = document.createElement('div'); box.id = 'mk-week'; document.getElementById('wk-board').before(box); }
    document.getElementById('wk-board').style.display = 'none'; document.getElementById('budget-card').style.display = 'none';
    box.innerHTML = '<div class="mk-wk"><div class="mk-wh"><b>This week</b><span>' + hit + ' of ' + done + ' days hit all three</span></div><div class="mk-cols">' + cols + '</div>' +
      '<div class="mk-wl"><span style="--c:#7fe0b0">All three</span><span style="--c:#e0a640">Two</span><span style="--c:#d9574b">One or none</span><span style="--c:#b98fe0">Protein hit (dot)</span></div>' +
      '<div class="mk-bud"><svg width="72" height="72" viewBox="0 0 72 72"><circle cx="36" cy="36" r="30" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="7"/><circle cx="36" cy="36" r="30" fill="none" stroke="url(#mkg)" stroke-width="7" stroke-linecap="round" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C * (1 - p)).toFixed(1) + '" transform="rotate(-90 36 36)"/><defs><linearGradient id="mkg"><stop offset="0" stop-color="#7fe0b0"/><stop offset="1" stop-color="#8fb4ff"/></linearGradient></defs></svg>' +
      '<div><b>' + fmtK(Math.abs(left)) + ' kcal</b><small>' + (left >= 0 ? 'left in this week\'s budget' : 'over this week\'s budget') + '<br>' + fmtK(spent) + ' of ' + fmtK(tgt) + ' spent</small></div></div></div>';
  };

  window.mockWater = function(){
    openWaterPage();
    setTimeout(() => {
      const ml = waterMl(currentDate), goal = waterGoalMl ? waterGoalMl(currentDate) : 2500, p = Math.min(1.05, ml / (goal || 1));
      const hero = document.getElementById('wp-hero'); const big = document.getElementById('wp-big'); const of = document.getElementById('wp-of');
      hero.innerHTML = '<div class="mk-orb" style="--t:' + (100 - p * 100 + 2) + '%"><i class="w"></i><i class="w w2"></i><div class="n"><b>' + (ml / 1000).toFixed(1) + ' L</b><small>of ' + (goal / 1000).toFixed(1) + ' L</small></div></div>' +
        '<div class="mk-drops">' + Array.from({length: Math.ceil(goal / 250)}, (_, i) => '<i class="' + (i < Math.round(ml / 250) ? 'on' : '') + '"></i>').join('') + '</div>';
      big.style.display = 'none'; of.style.display = 'none';
    }, 700);
  };

  // Silhouette idea: the liquid in layers by where the calories came from, with meal tide-marks.
  window.mockBodyLayers = function(){
    setMode('eat'); switchView('day'); window.scrollTo(0, 0);
    try{ dvGo(1, false); }catch(e){}
    setTimeout(() => {
      const m = bodyCard.model, g = document.getElementById('bcg'); if(!g || !m) return;
      const fk = m.f * 9, ck = m.c * 4, pk = m.p * 4, tot = fk + ck + pk || 1;
      const a = pk / tot, b = (pk + ck) / tot;   // top → bottom: protein, carbs, fat
      g.innerHTML = '<stop offset="0" stop-color="#cdb0f5"/><stop offset="' + a + '" stop-color="#9a72d6"/><stop offset="' + a + '" stop-color="#f3d07a"/><stop offset="' + b + '" stop-color="#c99a3a"/><stop offset="' + b + '" stop-color="#9cc0f0"/><stop offset="1" stop-color="#4f7cc0"/>';
      const host = bodyCard.host, svg = host.querySelector('svg'); if(!svg) return;
      host.style.position = 'relative';
      host.querySelectorAll('.mk-bodyh').forEach(x => x.remove());
      const es = loadEntries(currentDate); let run = 0; const T = m.t.kcal || 1, r = svg.getBoundingClientRect(), hr = host.getBoundingClientRect();
      ['Breakfast', 'Lunch', 'Snack', 'Dinner'].forEach(meal => { const k = es.filter(e => !e.supp && (e.meal || 'Snack') === meal).reduce((s, e) => s + e.kcal, 0); if(!k) return; run += k;
        const y = 328 - Math.min(1.2, run / T) * (328 - 62); const py = r.top - hr.top + y / 346 * r.height;
        const el = document.createElement('div'); el.className = 'mk-bodyh'; el.style.top = py + 'px'; el.style.left = (r.left - hr.left + r.width / 2) + 'px'; el.textContent = meal; host.appendChild(el); });
    }, 600);
  };

  window.TRYIT = (window.TRYIT || []).concat([
    ['Mock 1: Food log', () => mockDayLog()],
    ['Mock 2: Week', () => mockWeek()],
    ['Mock 3: Water', () => mockWater()],
    ['Mock 4: Body layers', () => mockBodyLayers()]
  ]);
})();
