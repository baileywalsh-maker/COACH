/* ---------- v180: pre-workout fuel log + what fuels your best sessions ----------
   Bailey: the pre-workout food should be its own clear log, entered when a workout
   starts, that never adds to the day's calories. And the energy score given at the
   end should be checked against it, so COACH learns which foods (and when) go with
   good sessions.

   Saved on the workout in progress (coachtrain:active) and then on the finished
   workout (coachtrain:w:<id>) as  fuel: {items: [...], ago: minutes before, none: true?}
     items: {name, kcal, protein, carbs, fat, grams?, unit?, code?}  (figures from the
            food picked in COACH's own search; nothing made up)
     ago:   when it was eaten, in minutes before the start (15, 45, 90, 150, 240)
     none:  trained on an empty stomach
   It is never written to a day's food (calorielog). Old workouts keep their `pre`
   (food from the 3 hours before) and still count in the analysis.
   ---------------------------------------------------------------------------------- */
const TR_FUEL_WHEN = [[15, 'Under 30 min'], [45, '30–60 min'], [90, '1–2 h'], [150, '2–3 h'], [240, '3 h+']];
let trFuelFor = null;

function trFuelOf(a){ const f = a && a.fuel; return f && typeof f === 'object' ? {items: Array.isArray(f.items) ? f.items : [], ago: f.ago == null ? null : Number(f.ago), none: !!f.none} : {items: [], ago: null, none: false}; }
function trFuelSet(id, fn){
  const a = trActive(); if(!a || a.id !== id) return null;
  const f = trFuelOf(a); fn(f);
  a.fuel = {items: f.items}; if(f.ago != null) a.fuel.ago = f.ago; if(f.none) a.fuel.none = true;
  trSaveActive(a); return a;
}
function trFuelSum(items){ const s = {kcal: 0, protein: 0, carbs: 0, fat: 0}; (items || []).forEach(i => { Object.keys(s).forEach(k => { s[k] += Number(i[k]) || 0; }); }); return s; }
function trFuelWhenTxt(ago){ const w = TR_FUEL_WHEN.find(x => x[0] === ago); return w ? w[1] : ago != null ? fmtMins(ago) : ''; }
function trFuelItem(e){
  const r1 = v => Math.round((Number(v) || 0) * 10) / 10;
  const o = {name: String(e.name || 'Food').slice(0, 80), kcal: Math.round(Number(e.kcal) || 0), protein: r1(e.protein), carbs: r1(e.carbs), fat: r1(e.fat)};
  if(e.grams) o.grams = Math.round(Number(e.grams)); if(e.unit) o.unit = e.unit; if(e.code) o.code = e.code;
  return o;
}
// From the food search: into the fuel log, never the day.
function trFuelAddEntry(entry){
  const id = trFuelFor; trFuelFor = null; trFuelBanner(false);
  trFuelSet(id, f => { f.items.push(trFuelItem(entry)); f.none = false; });
  try{ buzz(); sfx('food'); }catch(e){}
  try{ closeSheet('add-backdrop'); closeSheet('scan-backdrop'); closeSheet('portion-backdrop'); }catch(e){}
  setTimeout(() => trPreAsk(id), HANDOFF * 2);
}
function trFuelBanner(on){
  const sh = document.querySelector('#add-backdrop .sheet'); if(!sh) return;
  let b = document.getElementById('fuel-banner');
  if(!on){ if(b) b.remove(); return; }
  if(!b){ b = document.createElement('div'); b.id = 'fuel-banner'; b.className = 'fuel-banner'; const hd = sh.querySelector('.sheet-handle'); sh.insertBefore(b, hd ? hd.nextSibling : sh.firstChild); }
  b.innerHTML = TR_FUEL_I.bolt + '<span><b>Adding to your pre-workout log</b>Not your calories</span>';
}

// Foods you've had before a workout, most used first; plus what you logged in the Eat side in the last 4 hours.
function trFuelRecent(){
  const n = new Map();
  trIdx().slice(-60).forEach(x => { const w = trLoadW(x.id); trFuelOf(w).items.forEach(i => { const k = i.name.toLowerCase(); const o = n.get(k) || {i, c: 0}; o.c++; n.set(k, o); }); });
  return [...n.values()].sort((a, b) => b.c - a.c).map(o => o.i);
}
function trFuelFromToday(a){
  const out = []; try{
    const from = (a.start || Date.now()) - 4 * 3600000;
    loadEntries(asDate(a.d)).forEach(e => { if(!e.supp && e.at && e.at >= from && e.at <= (a.start || Date.now()) + 600000) out.push(e); });
  }catch(e){}
  return out;
}

const TR_FUEL_I = {
  bolt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>'
};

// The sheet, right after Start (and from the Fuel card during the workout).
function trPreAsk(id){
  const a = trActive(); if(!a || (id && a.id !== id)) return;
  id = a.id;
  const box = document.getElementById('tr-rev-body'); if(!box) return;
  const f = trFuelOf(a), sum = trFuelSum(f.items);
  const have = new Set(f.items.map(i => i.name.toLowerCase()));
  const today = trFuelFromToday(a).filter(e => !have.has(String(e.name).toLowerCase())).slice(0, 6);
  const recent = trFuelRecent().filter(i => !have.has(i.name.toLowerCase()) && !today.some(e => String(e.name).toLowerCase() === i.name.toLowerCase())).slice(0, 8);
  let h = '<div class="fu-top"><span class="fu-ic">' + TR_FUEL_I.bolt + '</span><div><div class="sheet-title">Before you lift</div>' +
    '<div class="fu-sub">Your pre-workout log. It stays with this workout and doesn\'t count toward your calories.</div></div></div>';
  h += '<div class="fu-lab">When did you eat?</div><div class="fu-when">' +
    TR_FUEL_WHEN.map(w => '<button data-fw="' + w[0] + '" class="' + (!f.none && f.ago === w[0] ? 'on' : '') + '">' + w[1] + '</button>').join('') +
    '<button data-fw="none" class="fu-none' + (f.none ? ' on' : '') + '">Nothing · empty stomach</button></div>';
  if(!f.none){
    h += '<div class="fu-lab">What did you have?' + (f.items.length ? '<span>' + Math.round(sum.carbs) + ' g carbs · ' + Math.round(sum.protein) + ' g protein · ' + fmtK(sum.kcal) + ' kcal</span>' : '') + '</div>';
    h += '<div class="fu-list">' + (f.items.length ? f.items.map((i, k) => '<div class="fu-it"><div><b>' + esc(i.name) + '</b><small>' + (i.grams ? i.grams + ' g · ' : '') +
      Math.round(i.carbs) + ' g carbs · ' + Math.round(i.protein) + ' g protein</small></div><button data-fx="' + k + '" aria-label="Remove ' + esc(i.name) + '">' + TR_FUEL_I.x + '</button></div>').join('')
      : '<div class="fu-empty">Nothing added yet</div>') + '</div>';
    if(today.length) h += '<div class="fu-chiph">From today\'s food</div><div class="fu-chips">' + today.map((e, k) => '<button data-ft="' + k + '">' + TR_FUEL_I.plus + esc(e.name) + '</button>').join('') + '</div>';
    if(recent.length) h += '<div class="fu-chiph">You often have</div><div class="fu-chips">' + recent.map((e, k) => '<button data-fr="' + k + '">' + TR_FUEL_I.plus + esc(e.name) + '</button>').join('') + '</div>';
    h += '<button class="fu-search" id="fu-search">' + TR_FUEL_I.search + '<span>Search foods</span></button>';
  }
  let tip = ''; try{ tip = trFuelTip(); }catch(e){}
  if(tip) h += '<div class="fu-tip">' + TR_FUEL_I.bolt + '<span>' + tip + '</span></div>';
  h += '<button class="save-btn" id="tr-pre-go">Start lifting</button>';
  box.innerHTML = h;
  const redraw = () => trPreAsk(id);
  box.querySelectorAll('[data-fw]').forEach(b => b.onclick = () => { try{ tick(); }catch(e){} trFuelSet(id, x => {
    if(b.dataset.fw === 'none'){ x.none = !x.none; if(x.none){ x.items = []; x.ago = null; } } else { const v = Number(b.dataset.fw); x.ago = x.ago === v ? null : v; x.none = false; } }); redraw(); });
  box.querySelectorAll('[data-fx]').forEach(b => b.onclick = () => { trFuelSet(id, x => { x.items.splice(Number(b.dataset.fx), 1); }); try{ sfx('del'); }catch(e){} redraw(); });
  box.querySelectorAll('[data-ft]').forEach(b => b.onclick = () => { const e = today[Number(b.dataset.ft)];
    trFuelSet(id, x => { x.items.push(trFuelItem(e)); x.none = false; if(x.ago == null && e.at) x.ago = trFuelNearest((a.start - e.at) / 60000); }); try{ sfx('food'); }catch(_){} redraw(); });
  box.querySelectorAll('[data-fr]').forEach(b => b.onclick = () => { const e = recent[Number(b.dataset.fr)]; trFuelSet(id, x => { x.items.push(trFuelItem(e)); x.none = false; }); try{ sfx('food'); }catch(_){} redraw(); });
  const sb = box.querySelector('#fu-search');
  if(sb) sb.onclick = () => { trFuelFor = id; closeSheet('tr-rev-backdrop'); setTimeout(() => { openSheet('add-backdrop'); trFuelBanner(true); }, HANDOFF); };
  box.querySelector('#tr-pre-go').onclick = () => { closeSheet('tr-rev-backdrop'); trRefresh(); };
  if(!document.getElementById('tr-rev-backdrop').classList.contains('open')) openSheet('tr-rev-backdrop');
}
function trFuelNearest(m){ let best = TR_FUEL_WHEN[0][0], d = 1e9; TR_FUEL_WHEN.forEach(w => { const x = Math.abs(w[0] - m); if(x < d){ d = x; best = w[0]; } }); return best; }

// The small card at the top of the live workout.
function trPreCard(a){
  const f = trFuelOf(a), sum = trFuelSum(f.items);
  const txt = f.none ? 'Empty stomach' : f.items.length ? f.items.map(i => i.name).slice(0, 3).join(', ') + (f.items.length > 3 ? ' +' + (f.items.length - 3) : '') : 'Nothing logged yet';
  const sub = f.none ? 'trained fasted' : [f.items.length ? Math.round(sum.carbs) + ' g carbs' : '', f.ago != null ? trFuelWhenTxt(f.ago) + ' before' : ''].filter(Boolean).join(' · ');
  return '<button class="tr-card fu-card" id="tr-addpre"><span class="fu-ic sm">' + TR_FUEL_I.bolt + '</span><span class="fu-card-b"><small>Pre-workout</small><b>' + esc(txt) + '</b>' +
    (sub ? '<em>' + esc(sub) + '</em>' : '') + '</span><span class="fu-edit">' + (f.items.length || f.none ? 'Edit' : 'Add') + '</span></button>';
}
function trFuelWire(box, a){ const b = box.querySelector('#tr-addpre'); if(b) b.onclick = () => trPreAsk(a.id); }

// Finish screen / history.
function trFuelReviewHTML(w){
  const f = trFuelOf(w), sum = trFuelSum(f.items);
  if(!f.items.length && !f.none && f.ago == null) return '';
  return '<div class="section-title">Before you lifted</div><div class="tr-card">' +
    (f.none ? '<div class="tr-row"><span>Empty stomach</span><span class="tr-mini">fasted</span></div>' :
      f.items.map(i => '<div class="tr-pre-f"><span>' + esc(i.name) + '</span><span>' + Math.round(i.carbs) + ' g carbs</span></div>').join('') +
      '<div class="tr-pre-m"><span><b>' + Math.round(sum.carbs) + ' g</b> carbs</span><span><b>' + Math.round(sum.protein) + ' g</b> protein</span><span><b>' + fmtK(sum.kcal) + '</b> kcal</span>' +
      (f.ago != null ? '<span><b>' + trFuelWhenTxt(f.ago) + '</b> before</span>' : '') + '</div>') +
    '<div class="tr-mini" style="margin-top:8px;">Not counted in your calories.</div></div>';
}

/* ---------- the analysis: energy (1-5) against fuel ----------
   Each finished workout with an energy score is one data point. Grouped by when you
   ate, how many carbs, and by food. A group needs 3+ sessions to be shown and 5+
   to be called a pattern; under 10 sessions overall everything is an early read. */
function trFuelSessions(){
  const out = [];
  trIdx().forEach(x => {
    if(!x.en) return;
    const w = trLoadW(x.id); if(!w || !w.energy) return;
    let items = null, ago = null, none = false;
    if(w.fuel){ const f = trFuelOf(w); items = f.items; ago = f.ago; none = f.none; }
    else if(Array.isArray(w.pre)){
      // Before v180: food from the 3 hours before, with the time it was logged.
      items = w.pre; const ats = w.pre.map(i => i.at).filter(Boolean);
      if(ats.length && w.start) ago = trFuelNearest((w.start - Math.max(...ats)) / 60000);
      if(!w.pre.length) none = true;
    }
    if(items === null) { out.push({w, en: w.energy, known: false}); return; }
    const s = trFuelSum(items);
    out.push({w, en: w.energy, known: true, none: none || !items.length, ago, carbs: s.carbs, protein: s.protein, kcal: s.kcal, names: items.map(i => String(i.name))});
  });
  return out;
}
function trFuelStats(){
  const all = trFuelSessions(), known = all.filter(s => s.known);
  const avg = a => a.length ? a.reduce((n, s) => n + s.en, 0) / a.length : null;
  const base = avg(all);
  const grp = (list, keyOf, order) => { const m = new Map(); list.forEach(s => { const k = keyOf(s); if(k == null) return; (m.get(k) || m.set(k, []).get(k)).push(s); });
    return order.filter(k => m.has(k)).map(k => ({k, n: m.get(k).length, avg: avg(m.get(k))})); };
  const when = grp(known, s => s.none ? 'Empty stomach' : s.ago != null ? trFuelWhenTxt(s.ago) : null, ['Empty stomach'].concat(TR_FUEL_WHEN.map(w => w[1])));
  const carbs = grp(known, s => s.none || s.carbs < 1 ? 'None' : s.carbs < 30 ? 'Under 30 g' : s.carbs < 60 ? '30–60 g' : '60 g+', ['None', 'Under 30 g', '30–60 g', '60 g+']);
  const fm = new Map(); known.forEach(s => (s.names || []).forEach(nm => { const k = nm.toLowerCase(); const o = fm.get(k) || {k: nm, list: []}; o.list.push(s); fm.set(k, o); }));
  const foods = [...fm.values()].filter(o => o.list.length >= 3).map(o => ({k: o.k, n: o.list.length, avg: avg(o.list)})).sort((a, b) => b.avg - a.avg);
  const pick = list => list.filter(g => g.n >= 3).sort((a, b) => b.avg - a.avg)[0] || null;
  return {n: all.length, fuelled: known.length, base, when, carbs, foods, bestWhen: pick(when), bestCarbs: pick(carbs)};
}
function trFuelConf(n){ return n >= 10 ? 'solid' : n >= 5 ? 'a pattern' : 'early read'; }
// One line for the Before you lift sheet.
function trFuelTip(){
  const S = trFuelStats(); if(S.fuelled < 3) return '';
  const b = S.bestWhen, c = S.bestCarbs; if(!b && !c) return '';
  const parts = []; if(c) parts.push(c.k === 'None' ? 'no carbs' : c.k + ' carbs'); if(b) parts.push(b.k === 'Empty stomach' ? 'on an empty stomach' : b.k + ' before');
  const n = Math.min(b ? b.n : 99, c ? c.n : 99);
  return 'Your best energy so far: <b>' + esc(parts.join(', ')) + '</b> <span>(' + n + ' sessions, ' + trFuelConf(n) + ')</span>';
}
// The card on the Workout tab, and the full page behind it.
function trFuelCardHTML(){
  const S = trFuelStats();
  if(!S.n) return '<div class="section-title">What fuels your best sessions</div><div class="tr-card fu-ins"><div class="fu-ins-e">Log what you ate when you press Start, and rate your energy when you finish. After a few sessions COACH shows which foods and timings go with your best workouts.</div></div>';
  const b = S.bestWhen, c = S.bestCarbs;
  let h = '<div class="section-title">What fuels your best sessions</div><button class="tr-card fu-ins" id="fu-ins">';
  h += '<div class="fu-ins-h"><div class="fu-ins-orb" style="--p:' + Math.round((S.base || 0) / 5 * 100) + '%"><b>' + (S.base ? S.base.toFixed(1) : '–') + '</b><small>avg energy</small></div><div class="fu-ins-t">';
  if(b || c) h += '<small>Best so far</small><b>' + esc([c ? (c.k === 'None' ? 'No carbs' : c.k + ' carbs') : '', b ? (b.k === 'Empty stomach' ? 'empty stomach' : b.k + ' before') : ''].filter(Boolean).join(' · ')) + '</b>' +
    '<em>' + Math.min(b ? b.n : 99, c ? c.n : 99) + ' sessions · ' + trFuelConf(Math.min(b ? b.n : 99, c ? c.n : 99)) + '</em>';
  else h += '<small>Learning</small><b>' + S.fuelled + ' of ' + S.n + ' rated sessions have a fuel log</b><em>3 in a group to compare</em>';
  h += '</div></div>';
  const bars = (S.when.length ? S.when : S.carbs).slice(0, 6);
  if(bars.length) h += '<div class="fu-bars">' + bars.map(g => '<div class="fu-bar' + (g.n < 3 ? ' thin' : '') + '"><i style="--h:' + Math.round(g.avg / 5 * 100) + '%"></i><b>' + g.avg.toFixed(1) + '</b><small>' + esc(g.k.replace(' before', '')) + '</small><s>n=' + g.n + '</s></div>').join('') + '</div>';
  h += '</button>';
  return h;
}
function trFuelOpen(){
  const S = trFuelStats();
  const body = document.getElementById('tr-fin-body'); if(!body) return;
  const table = (title, list, note) => '<div class="section-title">' + title + '</div><div class="tr-card fu-tab">' + (list.length ? list.map(g => {
    const d = S.base != null ? g.avg - S.base : 0;
    return '<div class="fu-tr' + (g.n < 3 ? ' thin' : '') + '"><span>' + esc(g.k) + '</span><i><em style="width:' + Math.round(g.avg / 5 * 100) + '%"></em></i><b>' + g.avg.toFixed(1) + '</b><small>' + (d >= 0.05 ? '+' : '') + (Math.abs(d) < 0.05 ? '±0.0' : d.toFixed(1)) + '</small><s>n=' + g.n + '</s></div>'; }).join('') : '<div class="tr-mini">Not enough yet.</div>') +
    (note ? '<div class="tr-mini" style="margin-top:8px;">' + note + '</div>' : '') + '</div>';
  let h = '<div class="tr-fin-t">Fuel and energy</div><div class="tr-mini" style="font-size:13px;margin-top:4px;">' + S.n + ' rated sessions · ' + S.fuelled + ' with a fuel log · average energy ' + (S.base ? S.base.toFixed(1) : '–') + ' / 5</div>';
  h += table('WHEN YOU ATE', S.when, '');
  h += table('CARBS BEFORE', S.carbs, '');
  h += table('FOODS (3+ SESSIONS)', S.foods, '');
  h += '<div class="tr-card fu-how"><b>How to read this</b><span>Each number is your average energy (1–5) in sessions with that fuel; the small figure is how far it sits from your overall average. Faded rows have under 3 sessions and mean little. Under 5 sessions is an early read, 10+ is solid. Energy also depends on sleep, stress and the session itself, so treat a gap under 0.5 as noise.</span></div>';
  h += '<button class="save-btn" id="tr-fin-ok">Done</button>';
  body.innerHTML = h;
  body.querySelector('#tr-fin-ok').onclick = () => closeSheet('tr-fin-backdrop');
  openSheet('tr-fin-backdrop');
}

/* ---------- v180: Train in the new look ----------
   Each body area has a colour (like the meals on the Eat side): a stripe on exercise
   cards and workouts, and a ring of sets done. Finishing a workout opens a full-screen
   "Workout wrapped" on the same canvas as the day's wrap. Nothing here is saved. */
const TR_AREA_COL = {Chest: '#ff8f7d', Back: '#8fb4ff', Legs: '#7fe0b0', Shoulders: '#f3c969', Arms: '#c49bff'};
function trAreaCol(name){ let g = null; try{ g = trCatOf(name); }catch(e){} return TR_AREA_COL[g] || '#9aa3b2'; }
function trAreaColOf(names){
  const c = {}; (names || []).forEach(n => { let g = null; try{ g = trCatOf(n); }catch(e){} if(g) c[g] = (c[g] || 0) + 1; });
  const top = Object.keys(c).sort((a, b) => c[b] - c[a])[0];
  return TR_AREA_COL[top] || '#9aa3b2';
}
function trSetRing(done, total){
  const C = 2 * Math.PI * 13, p = total ? done / total : 0;
  return '<span class="tw-ring' + (total && done === total ? ' full' : '') + '"><svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="13" class="bg"/><circle cx="16" cy="16" r="13" class="fg" style="stroke-dasharray:' + C.toFixed(1) + ';stroke-dashoffset:' + (C * (1 - p)).toFixed(1) + '"/></svg><b>' + done + '<small>/' + total + '</small></b></span>';
}

function trWrapOpen(w, st, prs, ups){
  let sc = null; try{ sc = trSessionScore(w, trCompare(w).cmp); }catch(e){}
  const score = sc ? sc.score : null;
  const el = lnEl(); el.classList.remove('out', 'night'); el.style.display = '';
  document.documentElement.classList.add('ln-lock');
  window.COACH_LAUNCH_ON = true;
  lnState = Object.assign(lnState || {}, {page: 'trwrap', after: true});
  const box = document.getElementById('ln-in');
  const date = asDate(w.d).toLocaleDateString('en-GB', {weekday: 'long', day: 'numeric', month: 'long'});
  const head = score == null ? 'Session logged' : score >= 8.5 ? 'Strong session' : score >= 7 ? 'Solid work' : score >= 5 ? 'Work done' : 'Showing up counts';
  const C = 2 * Math.PI * 70, pct = Math.max(0, Math.min(1, (score || 0) / 10)), gold = score != null && score >= 9;
  const tile = (v, l, cls) => '<div class="tw-tile ' + (cls || '') + '"><b>' + v + '</b><span>' + l + '</span></div>';
  let h = '<div class="ln-scroll de-scroll tw-wrap" style="--ac:' + trAreaColOf(w.ex.map(e => e.n)) + '"><div class="ln-top ln-rise" style="--d:0"><div class="ln-date">' + esc(date) + '</div><h1 class="ln-hi">Workout wrapped</h1></div>';
  h += '<div class="ln-card de-hero ln-rise" style="--d:1"><div class="de-ring' + (gold ? ' gold' : '') + '"><svg viewBox="0 0 160 160"><defs><linearGradient id="twRingG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8fb4ff"/><stop offset=".55" stop-color="#7fe0b0"/><stop offset="1" stop-color="#c49bff"/></linearGradient>' +
    '<linearGradient id="deRingGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1c4"/><stop offset=".5" stop-color="#f7c75a"/><stop offset="1" stop-color="#e09a2c"/></linearGradient></defs>' +
    '<circle cx="80" cy="80" r="70" class="bg"/><circle cx="80" cy="80" r="70" class="fg tw-fg" style="stroke-dasharray:' + C.toFixed(1) + ';--off:' + (C * (1 - pct)).toFixed(1) + '"/></svg>' +
    '<div class="de-ring-in"><b id="tw-score" data-to="' + (score == null ? '' : score) + '">' + (score == null ? '–' : '0.0') + '</b><small>session score</small></div></div>' +
    '<div class="de-verdict"><b>' + esc(w.name || 'Workout') + ' · ' + head + '</b><span>' + (prs.length ? prs.length + ' new best' + (prs.length > 1 ? 's' : '') + ' today.' : 'Every set counts toward next time.') + '</span></div>' +
    '<div class="tw-tiles">' + tile(st.mins, 'min') + tile(fmtK(st.vol), 'kg') + tile(st.sets, 'sets') + tile(prs.length, prs.length === 1 ? 'PB' : 'PBs', prs.length ? 'gold' : '') + '</div></div>';
  if(sc) h += '<div class="ln-card ln-rise" style="--d:2"><div class="ln-lab">The score</div><div class="de-stats">' +
    sc.parts.map(p => '<div class="de-stat"><div class="de-stat-t"><span>' + p.n + '</span><b>' + Math.round(p.v * 100) + '%</b></div><div class="de-bar' + (p.v >= .8 ? ' ok' : '') + '"><i style="--p:' + Math.round(p.v * 100) + '%"></i></div><small>' + esc(p.s) + '</small></div>').join('') + '</div></div>';
  // energy + fuel, side by side with what COACH has learned
  const LP = trParts(w), f = trFuelOf(LP ? LP[LP.length - 1] : w), fs = trFuelSum(f.items);   // v251: in parts, the food before the one just done
  const en = w.energy ? '<div class="tw-en-big e' + w.energy + '"><b>' + w.energy + '</b><small>' + TR_ENERGY[w.energy - 1] + '</small></div>' : '<div class="tw-en-big"><b>–</b><small>not rated</small></div>';
  const fuel = f.none ? '<b>Empty stomach</b><small>trained fasted</small>' : f.items.length ? '<b>' + esc(f.items.map(i => i.name).slice(0, 3).join(', ')) + '</b><small>' + Math.round(fs.carbs) + ' g carbs' + (f.ago != null ? ' · ' + trFuelWhenTxt(f.ago) + ' before' : '') + '</small>' : '<b>No pre-workout log</b><small>add one next time at Start</small>';
  let tip = ''; try{ tip = trFuelTip(w); }catch(e){}
  h += '<div class="ln-card ln-rise" style="--d:3"><div class="ln-lab">Energy and fuel</div><div class="tw-ef">' + en + '<div class="tw-fuel"><span class="fu-ic sm">' + TR_FUEL_I.bolt + '</span><div>' + fuel + '</div></div></div>' +
    (tip ? '<div class="fu-tip">' + TR_FUEL_I.bolt + '<span>' + tip + '</span></div>' : '') + '</div>';
  // v216: the gauge for this session, live.
  try{ const g = fwGaugeCard(w, true); if(g) h += '<div class="ln-card ln-rise" style="--d:3">' + g + '</div>'; }catch(e){}
  if(prs.length) h += '<div class="ln-card ln-rise tw-pbs" style="--d:4"><div class="ln-lab">New bests</div>' + prs.map(p => '<div class="tw-pb">' + trPBBadge() + '<span>' + esc(p.n) + '</span><b>' + esc(trFmtSet(p.s, trEx(p.n))) + '</b></div>').join('') + '</div>';
  if(ups.length) h += '<div class="ln-card ln-rise" style="--d:4"><div class="ln-lab">' + (ups.some(u => u.was >= 0) ? 'Rank up' : 'Ranked') + '</div>' + ups.map(u => '<div class="tr-row"><span>' + esc(u.n) + '</span><span>' + trRankTag(u.r) + '</span></div>').join('') + '</div>';
  // the existing detail (next time, vs last time, balance) and the links to the day
  let more = ''; try{ more = trFeedbackHTML(w).replace(/^<div class="rx-sess">[\s\S]*?<\/div><div class="rx-sparts">[\s\S]*?<\/div><\/div>/, ''); }catch(e){}
  try{ const mi = trReviewHTML(Object.assign({}, w, {energy: 0, fuel: null, pre: null})); if(mi) more += mi; }catch(e){}
  if(more) h += '<div class="ln-card ln-rise tw-more" style="--d:5">' + more + '</div>';
  const top = trTopUpMl(w.d), burn = trBurn(w);
  h += '<div class="ln-card ln-rise" style="--d:6"><div class="ln-lab">Added to today</div>' +
    '<div class="de-wo"><span class="de-wo-i">' + DE_I.bolt + '</span><div><b>Training day</b><small>marked on the Day screen</small></div></div>' +
    '<div class="de-wo"><span class="de-wo-i">' + DE_I.drop + '</span><div><b>Water +' + (top / 1000).toFixed(1) + ' L</b><small>for the time you trained</small></div></div>' +
    (burn ? '<div class="de-wo"><span class="de-wo-i">' + TR_FUEL_I.bolt + '</span><div><b>About ' + fmtK(burn) + ' kcal burned</b><small>an estimate, not added to your target</small></div></div>' : '') + '</div>';
  h += '<div style="height:150px"></div></div>';
  h += '<div class="ln-foot de-foot"><button class="ln-go" id="tw-done"><span>Done</span>' + LN_I.arrow + '</button>' +
    (!w.rt ? '<button class="de-back" id="tw-saveas">Save as a routine</button>' : '<button class="de-back" id="tw-view">See every set</button>') + '</div>';
  box.className = 'ln-in wrap'; box.innerHTML = h; box.scrollTop = 0;
  const sEl = document.getElementById('tw-score'), to = Number(sEl.dataset.to);
  if(sEl.dataset.to !== ''){ const t0 = performance.now() + 450; const step = now => { const k = Math.max(0, Math.min(1, (now - t0) / 1300)); sEl.textContent = (to * (1 - Math.pow(1 - k, 3))).toFixed(1); if(k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }
  const close = () => { try{ tick(); }catch(e){} lnClose('train'); };
  document.getElementById('tw-done').onclick = close;
  const sa = document.getElementById('tw-saveas');
  if(sa) sa.onclick = () => { const rts = trJSON(TR_RT, []); rts.push({id: trUid(), name: w.name, ex: w.ex.map(e => ({n: e.n, sets: e.sets.length}))}); trSave(TR_RT, rts);
    sa.textContent = 'Saved as “' + w.name + '”'; sa.disabled = true; try{ sfx('food'); }catch(e){} };
  const vw = document.getElementById('tw-view');
  if(vw) vw.onclick = () => { lnClose('train'); setTimeout(() => trOpenWorkout(w.id), 560); };
}
