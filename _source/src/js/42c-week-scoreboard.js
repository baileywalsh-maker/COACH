/* ============================================================
   v137 - the week as a scoreboard.
   A day counts when calories, protein and quality all land. The Week tab only
   drew calorie bars, so which of the three slipped, and on which day, took a
   tap into every day to find out. One box per measure per day, plus water and
   the day score. Today is only judged once it is ticked complete.
   ============================================================ */
function scoreboardModel(now){
  const today = new Date(now || new Date()); today.setHours(0,0,0,0);
  const ws = weekStart(today);
  const days = [];
  let judged = 0, all = 0;
  for(let i = 0; i < 7; i++){
    const d = addDays(ws, i), ds = ymd(d);
    const future = d > today, isToday = d.getTime() === today.getTime();
    const o = {ds: ds, letter: d.toLocaleDateString(undefined, {weekday: 'narrow'}), today: isToday, future: future,
               cal: 'none', protein: 'none', quality: 'none', water: 'none', score: null};
    if(!future){
      const v = dayVerdict(ds), done = isDayComplete(ds);
      o.v = v;
      const live = isToday && !done;
      const h = hydDay(d);
      const waterHit = h.total >= h.target;
      if(v.logged){
        // Today, before it is ticked: a box lights as soon as it is reached, and
        // otherwise waits. Calories and quality can still move, so they wait.
        o.cal = live ? 'live' : v.cal ? 'hit' : 'miss';
        o.protein = v.protein ? 'hit' : live ? 'live' : 'miss';
        o.quality = live ? 'live' : !v.healthKnown ? 'none' : v.quality ? 'hit' : 'miss';
        if(!live){ judged++; if(v.all) all++; try{ o.score = dayScoreParts(ds).score; }catch(e){} }
      } else if(live){ o.cal = o.protein = o.quality = 'live'; }
      o.water = waterHit ? 'hit' : live ? 'live' : (h.any ? 'miss' : 'none');
    }
    days.push(o);
  }
  return {days: days, judged: judged, all: all};
}
// v179: one tube per day, filled by calories against the target (the line), coloured by how many of the
// three goals landed, a dot when protein was hit, the day score under it; then the week's budget as a ring.
function renderScoreboard(){
  const box = document.getElementById('wk-board');
  if(!box) return;
  const m = scoreboardModel();
  let spent = 0, tgt = 0; const today = new Date(); today.setHours(0,0,0,0);
  const cols = m.days.map((d, i) => {
    const dd = parseYMD(d.ds), t = targetForDay(dd), k = d.future ? 0 : getDailyIntake(d.ds);
    tgt += t; if(!d.future) spent += k;
    const v = !d.future && k ? d.v || null : null;
    const live = d.cal === 'live';
    const tone = d.future || !k ? '' : live ? 'live' : !v ? 'none' : v.all ? 'all' : v.met >= 2 ? 'two' : 'one';
    const h = t ? Math.min(100, k / t * 76) : 0;
    return '<button class="wkt' + (d.today ? ' today' : '') + (d.future ? ' fut' : '') + '" data-i="' + i + '" aria-label="' + d.ds + '">' +
      '<span class="wkt-tube"><u></u>' + (k ? '<i class="' + tone + '" style="--h:' + h.toFixed(1) + '%;--d:' + (i * 0.06).toFixed(2) + 's"></i>' : '') +
      (d.future ? '' : '<s class="' + (d.protein === 'hit' ? 'on' : '') + '"></s>') + '</span>' +
      '<b>' + (d.score === null ? '–' : Math.round(d.score)) + '</b><small>' + d.letter + '</small></button>';
  }).join('');
  const left = tgt - spent, C = 2 * Math.PI * 30, p = Math.min(1, tgt ? spent / tgt : 0);
  const per = (document.getElementById('budget-perday') || {}).textContent || '';
  box.innerHTML =
    '<div class="wkb-h"><span class="t">This week</span><span class="s">' +
      (m.judged ? m.all + ' of ' + m.judged + ' day' + (m.judged === 1 ? '' : 's') + ' hit all three' : 'no finished days yet') + '</span></div>' +
    '<div class="wkt-cols">' + cols + '</div>' +
    '<div class="wkt-leg"><span class="all">All three</span><span class="two">Two</span><span class="one">One or none</span><span class="pro">Protein hit</span></div>' +
    '<div class="wkt-bud"><svg width="76" height="76" viewBox="0 0 76 76" aria-hidden="true"><defs><linearGradient id="wktg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7fe0b0"/><stop offset="1" stop-color="#8fb4ff"/></linearGradient></defs>' +
      '<circle cx="38" cy="38" r="30" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="7"/><circle cx="38" cy="38" r="30" fill="none" stroke="' + (left < 0 ? '#ff8a7a' : 'url(#wktg)') + '" stroke-width="7" stroke-linecap="round" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C * (1 - p)).toFixed(1) + '" transform="rotate(-90 38 38)"/>' +
      '<text x="38" y="42" text-anchor="middle" font-size="13" font-weight="800" fill="currentColor">' + Math.round(p * 100) + '%</text></svg>' +
      '<div><b>' + fmtK(Math.abs(left)) + ' kcal</b><small>' + (left >= 0 ? 'left in this week\'s budget' : 'over this week\'s budget') + ' · ' + fmtK(spent) + ' of ' + fmtK(tgt) + ' spent' +
        '<br><span class="wkt-per">' + esc(per) + '</span></small></div></div>';
  // The per-day line comes from the budget, which may draw after this.
  setTimeout(()=>{ const el = box.querySelector('.wkt-per'), src = document.getElementById('budget-perday'); if(el && src) el.textContent = src.textContent; }, 0);
  box.querySelectorAll('.wkt').forEach(b=>{
    b.onclick = ()=>{
      const d = m.days[Number(b.dataset.i)];
      if(d.future) return;
      currentDate = parseYMD(d.ds);
      switchView('day');
    };
  });
}
