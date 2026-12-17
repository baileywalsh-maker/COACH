/* v217: every number in Day wrapped opens what made it.
   Tap Calories, Protein, Carbs, Fat, Hydration or Food quality in "The numbers" (or
   any line of "How the score was made") and a sheet lists what you logged, biggest
   first, with how much each one gave and its share - plus a by-meal strip, so a
   day like 158 g of fat against 90 says where those grams came from. Read-only:
   worked out from the day's log, nothing is stored. */
const DB_MEAL_COL = {Breakfast: '#8fb4ff', Lunch: '#f3c969', Snack: '#b7a6ff', Dinner: '#7fe0b0'};
const DB_MEASURES = {
  kcal:    {t: 'Calories', unit: 'kcal', get: e => Number(e.kcal) || 0, tgt: t => t.kcal, col: '#ffd36b'},
  protein: {t: 'Protein', unit: 'g', get: e => Number(e.protein) || 0, tgt: t => t.protein, col: '#c49bff'},
  carbs:   {t: 'Carbs', unit: 'g', get: e => Number(e.carbs) || 0, tgt: t => t.carbs, col: '#f3a65a'},
  fat:     {t: 'Fat', unit: 'g', get: e => Number(e.fat) || 0, tgt: t => t.fat, col: '#8fb4ff', over: true}
};
function dbFmt(v, unit){ return (unit === 'kcal' ? fmt0(v) : (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10)) + (unit === 'kcal' ? '' : ' g'); }
function dbWhen(e, ds){ try{ return fwHM(fuelEatAt(e, ds)); }catch(x){ return ''; } }
function dbMealOf(e){ return MEALS.indexOf(e.meal) >= 0 ? e.meal : 'Snack'; }

function dbSheet(html){
  let bd = document.getElementById('db-bd');
  if(!bd){
    bd = document.createElement('div'); bd.id = 'db-bd';
    bd.innerHTML = '<div class="db-sh" role="dialog"><div class="db-grab"></div><div class="db-in"></div></div>';
    document.body.appendChild(bd);
    bd.addEventListener('click', ev => { if(ev.target === bd || ev.target.closest('[data-db-close]')) dbClose(); });
    // Swipe down on the handle area to close.
    bd.addEventListener('touchmove', ev => { if(!ev.target.closest('.db-sh')) ev.preventDefault(); }, {passive: false});
    let y0 = null; const sh = bd.querySelector('.db-sh');
    sh.addEventListener('touchstart', ev => { y0 = sh.scrollTop <= 0 ? ev.touches[0].clientY : null; }, {passive: true});
    sh.addEventListener('touchend', ev => { if(y0 != null && ev.changedTouches[0].clientY - y0 > 90) dbClose(); y0 = null; }, {passive: true});
  }
  bd.querySelector('.db-in').innerHTML = html;
  bd.querySelector('.db-sh').scrollTop = 0;
  void bd.offsetHeight; bd.classList.add('on'); try{ syncScrollLock(); }catch(e){}  // v220: pin the page behind (reflow keeps the slide-in)
  try{ tick(); }catch(e){}
}
function dbClose(){ const bd = document.getElementById('db-bd'); if(bd) bd.classList.remove('on'); try{ syncScrollLock(); }catch(e){} }

// The by-meal strip and legend for one measure.
function dbMealStrip(es, get, total){
  if(!(total > 0)) return '';
  const by = {}; es.forEach(e => { const m = dbMealOf(e); by[m] = (by[m] || 0) + get(e); });
  const ms = MEALS.filter(m => by[m] > 0);
  return '<div class="db-strip">' + ms.map(m => '<i style="flex:' + by[m].toFixed(2) + ';background:' + DB_MEAL_COL[m] + '"></i>').join('') + '</div>' +
    '<div class="db-leg">' + ms.map(m => '<span><i style="background:' + DB_MEAL_COL[m] + '"></i>' + m + ' <b>' + Math.round(by[m] / total * 100) + '%</b></span>').join('') + '</div>';
}
function dbRow(e, ds, val, total, unit, col, tag){
  const share = total > 0 ? val / total : 0, bl = brandLine(e.name, e);
  return '<div class="db-row"><div class="db-r1"><span class="db-nm">' + esc(shownName(e.name, e)) + '</span><b>' + dbFmt(val, unit) + '</b></div>' +
    '<div class="db-r2"><span>' + (bl ? esc(bl) + ' · ' : '') + dbMealOf(e) + ' · ' + dbWhen(e, ds) + (tag ? ' · <em>' + tag + '</em>' : '') + '</span><small>' + Math.round(share * 100) + '%</small></div>' +
    '<div class="db-bar"><i style="width:' + Math.max(1.5, share * 100).toFixed(1) + '%;background:' + col + '"></i></div></div>';
}
function dbHead(title, sub, big, of, unit, p, col, verdict){
  return '<div class="db-h"><div><div class="db-k">' + esc(title) + '</div><div class="db-sub">' + esc(sub) + '</div></div><button class="db-x" data-db-close aria-label="Close">✕</button></div>' +
    '<div class="db-hero"><b style="color:' + col + '">' + big + '</b><span>' + (of ? 'of ' + of : '') + '</span>' + (verdict ? '<em class="' + verdict.c + '">' + verdict.t + '</em>' : '') + '</div>' +
    (p != null ? '<div class="db-tbar"><i style="width:' + Math.min(100, p * 100).toFixed(1) + '%;background:' + col + '"></i>' + (p > 1 ? '<u style="left:' + (100 / p).toFixed(1) + '%"></u>' : '') + '</div>' : '');
}

function dbOpenMacro(ds, key){
  const M = DB_MEASURES[key]; if(!M) return;
  const d = asDate(ds), es = loadEntries(d).filter(e => !e.supp), t = dayTargets(d) || {};
  const total = es.reduce((a, e) => a + M.get(e), 0), tg = Number(M.tgt(t)) || 0;
  const rows = es.map(e => ({e, v: M.get(e)})).filter(x => x.v > 0.05).sort((a, b) => b.v - a.v);
  let verdict = null;
  if(tg){
    const diff = total - tg;
    if(M.over && total > tg * 1.1) verdict = {c: 'bad', t: dbFmt(total - tg, M.unit) + ' over'};
    else if(!M.over && key !== 'kcal' && total < tg * 0.9) verdict = {c: 'warn', t: dbFmt(-diff, M.unit) + ' short'};
    else if(key === 'kcal') verdict = Math.abs(diff) <= tg * 0.05 ? {c: 'ok', t: 'on target'} : {c: diff > 0 ? 'warn' : 'q', t: fmt0(Math.abs(diff)) + (diff > 0 ? ' over' : ' under')};
    else verdict = {c: 'ok', t: 'on track'};
  }
  let h = dbHead(M.t, asDate(ds).toLocaleDateString('en-GB', {weekday: 'long', day: 'numeric', month: 'long'}), dbFmt(total, M.unit) + (M.unit === 'kcal' ? '<s> kcal</s>' : ''), tg ? dbFmt(tg, M.unit) : '', M.unit, tg ? total / tg : null, M.col, verdict);
  // The story in one line: how much the top three carried.
  if(rows.length >= 3 && total > 0){
    const top = rows.slice(0, 3).reduce((a, x) => a + x.v, 0);
    h += '<p class="db-story">Your top 3 gave <b>' + Math.round(top / total * 100) + '%</b> of it' + (M.over && tg && total > tg * 1.1 ? '. Swapping one of them is the quickest fix.' : '.') + '</p>';
  }
  h += '<div class="db-sec">By meal</div>' + dbMealStrip(es, M.get, total);
  h += '<div class="db-sec">What you logged · ' + rows.length + '</div><div class="db-list">' +
    (rows.length ? rows.map(x => {
      let tag = '';
      if(key === 'fat'){ const k = Number(x.e.kcal) || 0; if(k > 0 && x.v * 9 / k >= 0.5) tag = 'mostly fat'; }
      if(key === 'protein'){ const k = Number(x.e.kcal) || 0; if(k > 0 && x.v * 4 / k >= 0.3) tag = 'protein-rich'; }
      return dbRow(x.e, ds, x.v, total, M.unit, M.col, tag);
    }).join('') : '<div class="db-empty">Nothing logged with ' + M.t.toLowerCase() + '.</div>') + '</div>';
  dbSheet(h);
}

function dbOpenHyd(ds){
  const d = asDate(ds); let H = null; try{ H = hydDay(d); }catch(e){}
  if(!H) return;
  const es = loadEntries(d), total = H.total, col = '#6fd3ff';
  let h = dbHead('Hydration', 'Water plus everything you drank', (total / 1000).toFixed(1) + '<s> L</s>', (H.target / 1000).toFixed(1) + ' L', 'L', H.target ? total / H.target : null, col,
    H.target ? (total >= H.target * 0.9 ? {c: 'ok', t: 'on track'} : {c: 'warn', t: ((H.target - total) / 1000).toFixed(1) + ' L short'}) : null);
  const rows = [];
  if(H.waterLog > 0) rows.push({n: 'Water', sub: 'logged on the Water card', ml: H.waterLog});
  H.drinks.forEach(x => { const e = es[x.idx] || {}; rows.push({n: shownName(e.name || x.name || 'Drink', e), sub: dbMealOf(e) + ' · ' + dbWhen(e, ds) + (x.unknown ? ' · amount unknown, not counted' : ''), ml: x.unknown ? 0 : x.ml}); });
  rows.sort((a, b) => b.ml - a.ml);
  h += '<div class="db-sec">Where it came from · ' + rows.length + '</div><div class="db-list">' + (rows.length ? rows.map(r =>
    '<div class="db-row"><div class="db-r1"><span class="db-nm">' + esc(r.n) + '</span><b>' + fmt0(r.ml) + ' ml</b></div><div class="db-r2"><span>' + esc(r.sub) + '</span><small>' + (total > 0 ? Math.round(r.ml / total * 100) : 0) + '%</small></div>' +
    '<div class="db-bar"><i style="width:' + Math.max(1.5, total > 0 ? r.ml / total * 100 : 0).toFixed(1) + '%;background:' + col + '"></i></div></div>').join('') : '<div class="db-empty">Nothing to drink logged.</div>') + '</div>';
  dbSheet(h);
}

function dbOpenQuality(ds){
  const d = asDate(ds), es = loadEntries(d).filter(e => !e.supp), fs = dayFoodScore(es);
  const col = fs.score == null ? '#9aa3ae' : scoreColour(scoreBand(fs.score).cls);
  let h = dbHead('Food quality', 'Each meal scored as a plate, weighted by its calories', fs.score == null ? '–' : String(fs.score), '100', '', fs.score == null ? null : fs.score / 100, col, null);
  const usable = e => (Number(e.grams) || 0) > 0 && e.sugar != null && e.sat != null && e.micros && e.micros.fiber != null && e.micros.sodium != null;
  const meals = MEALS.map(m => {
    const items = es.filter(e => dbMealOf(e) === m); if(!items.length) return null;
    const sc = mealScore(items.filter(usable)), kcal = items.filter(usable).reduce((a, e) => a + (Number(e.kcal) || 0), 0);
    return {m, items, sc: sc.score, kcal};
  }).filter(Boolean);
  const den = meals.reduce((a, x) => a + (x.sc != null ? x.kcal : 0), 0);
  if(fs.score != null){
    const low = meals.filter(x => x.sc != null && den > 0).map(x => ({m: x.m, cost: (100 - x.sc) * x.kcal / den})).sort((a, b) => b.cost - a.cost)[0];
    if(low && low.cost >= 3) h += '<p class="db-story"><b>' + esc(low.m) + '</b> cost the most: about <b>' + Math.round(low.cost) + ' points</b> off a perfect day.</p>';
  }
  h += '<div class="db-sec">By meal</div><div class="db-list">';
  meals.forEach(x => {
    const w = den > 0 && x.sc != null ? x.kcal / den : 0, c = x.sc == null ? '#5e6672' : scoreColour(scoreBand(x.sc).cls);
    h += '<div class="db-meal"><div class="db-r1"><span class="db-nm"><i class="db-dot" style="background:' + DB_MEAL_COL[x.m] + '"></i>' + x.m + '</span><b style="color:' + c + '">' + (x.sc == null ? '–' : x.sc) + '</b></div>' +
      '<div class="db-r2"><span>' + fmt0(x.kcal) + ' kcal scored · counts for ' + Math.round(w * 100) + '% of the day</span></div>' +
      '<div class="db-items">' + x.items.map(e => { let s = null; try{ if(usable(e)) s = mealScore([e]).score; }catch(z){}
        const sc = s == null ? '' : '<b style="color:' + scoreColour(scoreBand(s).cls) + '">' + s + '</b>';
        return '<div class="db-it"><span>' + esc(shownName(e.name, e)) + '</span><small>' + fmt0(Number(e.kcal) || 0) + ' kcal</small>' + (sc || '<small class="q">no label</small>') + '</div>'; }).join('') + '</div></div>';
  });
  h += '</div><p class="db-note">Items without a full label (sugar, sat fat, fibre, salt) can\'t be scored and don\'t move this number.</p>';
  dbSheet(h);
}

function dbOpenMacroPart(ds){
  // "Carbs & fat" in the score: both sides, then the two full lists one tap away.
  const d = asDate(ds), es = loadEntries(d).filter(e => !e.supp), t = dayTargets(d) || {};
  let md = null; try{ md = macroDay(es, t); }catch(e){}
  const c = es.reduce((a, e) => a + (Number(e.carbs) || 0), 0), f = es.reduce((a, e) => a + (Number(e.fat) || 0), 0);
  let h = dbHead('Carbs & fat', 'Part of your day score', md ? String(md.pct) : '–', '100', '', md ? md.pct / 100 : null, '#f3a65a', null);
  h += '<div class="db-two"><button data-dbgo="carbs"><span>Carbs</span><b>' + Math.round(c) + ' g</b><small>of ' + Math.round(t.carbs || 0) + ' g · ' + (md ? md.cs : '–') + '/100 · full at 90%+</small><em>See what gave it ›</em></button>' +
    '<button data-dbgo="fat"><span>Fat</span><b>' + Math.round(f) + ' g</b><small>of ' + Math.round(t.fat || 0) + ' g · ' + (md ? md.fs : '–') + '/100 · full up to 110%</small><em>See what gave it ›</em></button></div>';
  dbSheet(h);
  document.querySelectorAll('#db-bd [data-dbgo]').forEach(b => b.onclick = () => dbOpenMacro(ds, b.dataset.dbgo));
}

function dbOpen(ds, k){
  if(k === 'kcal' || k === 'cal') return dbOpenMacro(ds, 'kcal');
  if(k === 'protein' || k === 'carbs' || k === 'fat') return dbOpenMacro(ds, k);
  if(k === 'hyd') return dbOpenHyd(ds);
  if(k === 'quality') return dbOpenQuality(ds);
  if(k === 'macro') return dbOpenMacroPart(ds);
  if(k === 'fuel'){ try{ fuelOpen(ds, 'fuel'); }catch(e){} return; }
  if(k === 'systems'){ try{ scoreOpen(ds); }catch(e){} return; }
}

// Wire Day wrapped: the bars in The numbers, and each line of How the score was made.
(function(){
  const base = deWrap;
  deWrap = function(d){
    const r = base.apply(this, arguments);
    try{
      const ds = ymd(asDate(d)), box = document.getElementById('ln-in'); if(!box) return r;
      const MAP = {'Calories': 'kcal', 'Protein': 'protein', 'Carbs': 'carbs', 'Fat': 'fat', 'Hydration': 'hyd', 'Food quality': 'quality'};
      box.querySelectorAll('.de-stat').forEach(el => {
        const lab = (el.querySelector('.de-stat-t span') || {}).textContent; const k = MAP[(lab || '').trim()];
        if(!k || !el.closest('.ln-card')) return;
        el.classList.add('db-tap'); el.setAttribute('role', 'button'); el.dataset.dbk = k;
      });
      box.querySelectorAll('.de-pt[data-k]').forEach(el => el.classList.add('db-tap'));
      if(!box.dataset.dbWired){
        box.dataset.dbWired = '1';
        box.addEventListener('click', ev => {
          const el = ev.target.closest && ev.target.closest('.db-tap'); if(!el || !box.contains(el)) return;
          const k = el.dataset.dbk || el.dataset.k; const day = box.dataset.dbDs; if(k && day) dbOpen(day, k);
        });
      }
      box.dataset.dbDs = ds;
      const hint = box.querySelector('.de-parts-h');
      if(hint && !hint.querySelector('small')) hint.insertAdjacentHTML('beforeend', '<small> · tap any line</small>');
    }catch(e){}
    return r;
  };
})();
