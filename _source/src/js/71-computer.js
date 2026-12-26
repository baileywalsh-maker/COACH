/* ============================ On the computer (v248) ============================
   From 1000 px wide COACH uses the room: a side rail, screens in columns, a Logbook
   (70-year-log.js), Ctrl K to find or log anything, and keys for the everyday things.
   Nothing is built twice: the phone's own cards are placed into columns after each draw
   (pcArrange) and put back in their order if the window gets narrow. Nothing new is saved.
     Keys: N log food · T today · 1-6 screens · left/right day · W water · / or Ctrl K find
           Esc close · ? the list
=============================================================================== */
const PC_MQ = window.matchMedia('(min-width: 1000px)');
function isPC(){ return document.documentElement.classList.contains('pc'); }
const PC_CMD = /Mac/.test(navigator.platform || '') ? '\u2318' : 'Ctrl ';
const pcSvg = d => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
const PC_IC = {
  find: pcSvg('<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>'), log: pcSvg('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M4 9.5h16M9.5 9.5V20"/>'),
  lib: pcSvg('<path d="M12 21c5-2 8-5.5 8-10.5C20 6 17 3 12 3S4 6 4 10.5C4 15.5 7 19 12 21z"/><path d="M12 21V10M12 14l3.5-3M12 12 9 9.5"/>'), drop: pcSvg('<path d="M12 3.5s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>'),
  scale: pcSvg('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.5 10a5 5 0 0 1 7 0M12 9.5V12"/>'), day: pcSvg('<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8.5 3v4M15.5 3v4"/>'), food: pcSvg('<path d="M7 3v7a2.5 2.5 0 0 1-5 0V3M4.5 12.5V21M17 21v-7M17 14c-2 0-3-2-3-5.5S15.5 3 17 3z"/>')
};
const PC_NAV = [['today', 'Today', C2_I.today], ['week', 'Week', C2_I.week], ['train', 'Train', C2_I.train], ['data', 'Insights', C2_I.data], ['log', 'Logbook', PC_IC.log], ['lib', 'Food library', PC_IC.lib]];

/* ---------- the rail and the frame ---------- */
function pcBuild(){
  if(document.getElementById('pc-side')) return;
  const s = document.createElement('aside'); s.id = 'pc-side'; s.setAttribute('aria-label', 'COACH');
  s.innerHTML = '<div class="pc-brand"><svg viewBox="0 0 34 34" width="34" height="34" fill="none" stroke-width="3.6" stroke-linecap="round" aria-hidden="true"><rect width="34" height="34" rx="10" fill="#14171d"/><circle cx="17" cy="17" r="8" stroke="rgba(127,224,176,.22)"/><path d="M17 9a8 8 0 1 1-7.6 5.5" stroke="#7fe0b0"/></svg><b>COACH</b></div>' +
    '<button type="button" class="pc-new" id="pc-add">' + C2_I.add + '<span>Log food</span><kbd>N</kbd></button><button type="button" class="pc-find" id="pc-find">' + PC_IC.find + '<span>Find anything</span><kbd>' + PC_CMD + 'K</kbd></button>' +
    '<nav>' + PC_NAV.map((n, i) => '<button type="button" data-pcn="' + n[0] + '">' + n[2] + '<span>' + n[1] + '</span><kbd>' + (i + 1) + '</kbd></button>').join('') + '</nav>' +
    '<div class="pc-foot"><button type="button" id="pc-set">' + C2_I.cog + '<span>Settings</span></button><button type="button" id="pc-link" class="pc-link"></button></div>';
  document.body.insertBefore(s, document.body.firstChild);
  s.querySelectorAll('[data-pcn]').forEach(b => b.onclick = () => pcGo(b.dataset.pcn));
  document.getElementById('pc-add').onclick = () => c2Go('add');
  document.getElementById('pc-find').onclick = () => palOpen();
  document.getElementById('pc-set').onclick = () => document.getElementById('target-btn').click();
  document.getElementById('pc-link').onclick = () => { if(linkReady() && !museSyncState().lastError) museSyncNow({}); else pcSync(); };
  // The day's arrows and a calendar, beside the title.
  const nav = document.createElement('div'); nav.id = 'pc-days'; nav.innerHTML = '<button type="button" data-pcd="-1" aria-label="Day before">\u2039</button><label aria-label="Pick a day">' + PC_IC.day + '<input type="date" id="pc-date"></label><button type="button" data-pcd="1" aria-label="Day after">\u203a</button>';
  document.querySelector('#c2-top .c2-tl').after(nav);
  nav.querySelectorAll('[data-pcd]').forEach(b => b.onclick = () => pcDay(Number(b.dataset.pcd)));
  const di = nav.querySelector('input'); di.onchange = () => { if(di.value && di.value <= todayYMD()){ currentDate = parseYMD(di.value); renderDay(); } };
  di.onclick = () => { try{ di.showPicker(); }catch(e){ /* older browser: the field itself works */ } };
  const lg = document.createElement('div'); lg.id = 'view-log'; lg.innerHTML = '<div class="lb"></div>'; document.querySelector('.wrap').appendChild(lg); lbWire(lg.firstChild);
}
// Settings, opened at Sync.
function pcSync(){ document.getElementById('target-btn').click(); setTimeout(() => { const b = document.getElementById('musesync-box'); if(b) b.scrollIntoView({block: 'center'}); }, 80); }
function pcDay(n){ if(c2Cur() !== 'today') return; const d = addDays(currentDate, n); if(ymd(d) > todayYMD()) return; currentDate = d; renderDay(); }
function pcLogOn(on){ document.documentElement.classList.toggle('pc-log', on);
  if(on){ const cur = lbBox(); if(cur) cur.removeAttribute('id'); document.querySelector('#view-log .lb').id = 'lb-body'; } }
function pcGo(k){
  if(k === 'lib') return openLibrary();
  if(k === 'log'){ if(!document.documentElement.classList.contains('pc-log')){ C2.scroll[c2Cur()] = window.scrollY; pcLogOn(true); } if(!lbBox()._k || lbBox()._k !== lbStamp()) lbDraw(); window.scrollTo(0, 0); c2Sync(); return; }
  c2Go(k);
}
(function(){
  const go = c2Go; c2Go = function(k){ const was = document.documentElement.classList.contains('pc-log'); if(was && k !== 'add'){ pcLogOn(false); if(k === c2Cur()){ window.scrollTo(0, C2.scroll[k] || 0); c2Sync(); return; } } return go.apply(this, arguments); };
  const ti = c2Title; c2Title = function(){ return document.documentElement.classList.contains('pc-log') ? {kick: 'Everything you\u2019ve recorded', title: 'Logbook'} : ti(); };
  const sy = c2Sync; c2Sync = function(){ const r = sy.apply(this, arguments); if(!isPC()) return r;
    const log = document.documentElement.classList.contains('pc-log'), k = log ? 'log' : c2Cur();
    document.querySelectorAll('[data-pcn]').forEach(b => { const on = b.dataset.pcn === k; b.classList.toggle('on', on); if(on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    document.documentElement.dataset.pcv = k;
    const di = document.getElementById('pc-date'); if(di){ di.max = todayYMD(); di.value = ymd(currentDate); document.querySelector('[data-pcd="1"]').disabled = ymd(currentDate) >= todayYMD(); }
    return r; };
})();

/* ---------- screens in columns ---------- */
// a, b, c: what goes in each column, in order. Anything not named goes in b, in the phone's order.
const PC_COLS = {
  day: {a: ['.ring-card', '#c2-under', '#c2-sh-water', '.water-card', '#hyd-card', '#c2-sh-supp', '#supp-card'],
        c: ['#fg-card', '#cs-row', '#tf-row', '#backup-nag', '#adapt-card', '#c2-sh-body', '#ntabs', '#body-panel', '#lib-spot', '#micro-panel', '#micro-coverage', '#c2-slide', '#sk-card', '#day-complete']},
  week: {c: ['#nx-bal', '#expend-card', '#adaptive-card', '#weight-trend-card', '.section-title:has(+ .macros), .pc-c > .section-title', '.macros'], b: ['#nx-story', '#wk-board']},
  data: {top: ['#ins-seg'], b: ['#data-range', '#data-body', '#ins-train'], c: ['#nx-heat', '#learned-card', '#lib-entry', '#ex-cta', '.section-title', '#open-lb', '#open-hist', '#open-reviews-row', '#data-prov']}
};
function pcCols(box, top, a, b, c){
  let w = box.querySelector(':scope > .pc-cols');
  if(!w){ w = document.createElement('div'); w.className = 'pc-cols'; w.innerHTML = '<div class="pc-a"></div><div class="pc-b"></div><div class="pc-c"></div>'; box.appendChild(w); }
  const [A, B, C] = w.children;
  const put = (col, list) => list.forEach((el, i) => { if(col.children[i] !== el) col.insertBefore(el, col.children[i] || null); });
  top.forEach((el, i) => { if(box.children[i] !== el) box.insertBefore(el, box.children[i]); });
  put(A, a); put(B, b); put(C, c); w.classList.toggle('two', !a.length);
}
function pcArrange(v){
  const box = document.getElementById('view-' + v), S = PC_COLS[v]; if(!box || !S) return;
  const w = box.querySelector(':scope > .pc-cols');
  if(!isPC()){ if(!w) return;
    const all = Array.from(box.children).filter(x => x !== w).concat(...Array.from(w.children).map(c => Array.from(c.children)));
    all.sort((x, y) => (x.__o == null ? 1e6 : x.__o) - (y.__o == null ? 1e6 : y.__o)).forEach(x => box.appendChild(x)); w.remove(); return; }
  const inner = w ? Array.from(w.children).map(c => Array.from(c.children)) : [[], [], []], loose = Array.from(box.children).filter(x => x !== w);
  // Remember the phone's order once; something drawn later sits just after the card before it.
  if(!w) loose.forEach((x, i) => { x.__o = i; });
  const all = loose.concat(...inner); let last = -1; all.forEach(x => { if(x.__o == null) x.__o = last + .5; last = x.__o; });
  const pick = l => [].concat(...(l || []).map(s => all.filter(x => x.matches(s)))), a = pick(S.a), c = pick(S.c), top = pick(S.top), lead = pick(S.b), used = new Set(a.concat(c, top, lead));
  pcCols(box, top, a, lead.concat(all.filter(x => !used.has(x)).sort((x, y) => x.__o - y.__o)), c);
  // The body figure was placed for the width it had before.
  if(v === 'day' && typeof bodyCard !== 'undefined' && bodyCard && bodyCard.scroller){ const w2 = bodyCard.scroller.clientWidth; if(w2 && bodyCard.pcW !== w2){ bodyCard.pcW = w2; dvFit(); renderDayViews(); dvGo(bodyCard.idx, false); } }
}
// Train is rebuilt on every draw: a heading and what follows it stay together.
function pcTrain(){
  const box = document.getElementById('view-train'); if(!isPC() || !box || box.querySelector('.pc-cols')) return;
  box.classList.toggle('pc-idle', trView === 'workout' && !trActive());
  if(!box.classList.contains('pc-idle')) return;
  const b = [], c = []; let g = null;
  Array.from(box.children).forEach(x => { if(x.classList.contains('section-title')){ g = /This week|Last session|What fuels/i.test(x.textContent) ? c : b; } else if(x.matches('.nx-block')) g = c; else if(!g) g = b; g.push(x); });
  pcCols(box, [], [], b, c);
}
function pcAll(){ ['day', 'week', 'data'].forEach(pcArrange); pcTrain(); }
(function(){
  const after = (name, f) => { const o = window[name]; window[name] = function(){ const r = o.apply(this, arguments); if(isPC()) f(); return r; }; };
  after('renderDay', () => pcArrange('day')); after('renderWeek', () => pcArrange('week')); after('renderDataView', () => pcArrange('data')); after('renderData', () => pcArrange('data')); after('trShow', pcTrain);
  document.addEventListener('click', ev => { if(isPC() && ev.target.closest('#ins-seg')) setTimeout(() => pcArrange('data'), 0); });
})();
function pcSet(){
  const on = PC_MQ.matches && c2On(), was = isPC(); if(on === was) return;
  document.documentElement.classList.toggle('pc', on);
  if(on){ pcBuild(); linkPaint(); } else pcLogOn(false);
  if(!STARTING){ pcAll(); if(!on && trMode === 'train') trRefresh(); c2Sync(); }
}
PC_MQ.addEventListener('change', pcSet); pcSet();

/* ---------- find or log anything ---------- */
let palI = 0, palR = [];
function palOpen(){
  let p = document.getElementById('pc-pal');
  if(!p){
    p = document.createElement('div'); p.id = 'pc-pal';
    p.innerHTML = '<div class="pal" role="dialog" aria-label="Find anything"><label>' + PC_IC.find + '<input id="pal-q" type="text" placeholder="A food, exercise, nutrient, date, or \u201c2 eggs and toast\u201d" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-controls="pal-l"></label><div id="pal-l" role="listbox"></div></div>';
    document.body.appendChild(p);
    p.addEventListener('mousedown', ev => { if(ev.target === p) palClose(); });
    const q = document.getElementById('pal-q'); let tm;
    q.oninput = () => { clearTimeout(tm); tm = setTimeout(palFind, 60); };
    q.onkeydown = ev => {
      if(ev.key === 'ArrowDown' || ev.key === 'ArrowUp'){ ev.preventDefault(); palI = (palI + (ev.key === 'ArrowDown' ? 1 : -1) + palR.length) % (palR.length || 1); palPaint(); }
      else if(ev.key === 'Enter'){ ev.preventDefault(); clearTimeout(tm); if(palLast !== q.value) palFind(); palRun(palI); } };
    document.getElementById('pal-l').addEventListener('click', ev => { const b = ev.target.closest('[data-pal]'); if(b) palRun(Number(b.dataset.pal)); });
    document.getElementById('pal-l').addEventListener('mousemove', ev => { const b = ev.target.closest('[data-pal]'); if(b && Number(b.dataset.pal) !== palI){ palI = Number(b.dataset.pal); palPaint(true); } });
  }
  p.classList.add('on'); const q = document.getElementById('pal-q'); q.value = ''; palFind(); q.focus();
}
function palClose(){ const p = document.getElementById('pc-pal'); if(p) p.classList.remove('on'); }
function palRun(i){ const r = palR[i]; if(!r) return; palClose(); r.go(); }
let palLast = null;
// "14 dec", "14/12", "yesterday", "last friday" -> a day that's already happened.
function palDate(q){
  const now = new Date(), M = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], D = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  if(q === 'today') return now; if(q === 'yesterday') return addDays(now, -1);
  let m = /^(?:last )?(sun|mon|tue|wed|thu|fri|sat)[a-z]*$/.exec(q); if(m) return addDays(now, -(((now.getDay() - D.indexOf(m[1]) + 6) % 7) + 1));
  let d = 0, mo = -1, y = 0;
  if((m = /^(\d{1,2})(?:st|nd|rd|th)? ?([a-z]{3,})(?: (\d{4}))?$/.exec(q))){ d = +m[1]; mo = M.indexOf(m[2].slice(0, 3)); y = +m[3] || 0; }
  else if((m = /^([a-z]{3,}) (\d{1,2})$/.exec(q))){ d = +m[2]; mo = M.indexOf(m[1].slice(0, 3)); }
  else if((m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/.exec(q))){ d = +m[1]; mo = +m[2] - 1; y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : 0; }
  if(mo < 0 || mo > 11 || !d) return null;
  let r = new Date(y || now.getFullYear(), mo, d); if(r.getMonth() !== mo) return null; if(!y && r > now) r = new Date(now.getFullYear() - 1, mo, d); return r > now ? null : r;
}
const PAL_DO = [
  ['Log food', 'N', C2_I.add, () => c2Go('add'), 'add eat meal'], ['Add a glass of water', 'W', PC_IC.drop, () => pcWater(), 'drink hydration'], ['Weigh in', '', PC_IC.scale, () => openWeighIn(), 'weight scales kg'],
  ['Today', 'T', C2_I.today, () => pcToday(), 'home day'], ['Week', '2', C2_I.week, () => pcGo('week'), ''], ['Train', '3', C2_I.train, () => pcGo('train'), 'gym workout session'], ['Insights', '4', C2_I.data, () => pcGo('data'), 'trends charts'],
  ['Logbook', '5', PC_IC.log, () => pcGo('log'), 'year days sessions history'], ['Food library', '6', PC_IC.lib, () => openLibrary(), 'nutrients'], ['Plan your gym week', '', PC_IC.day, () => { pcGo('train'); planOpen(); }, 'schedule training days'],
  ['Export', '', PC_IC.log, () => exOpen({}), 'report spreadsheet share'], ['Settings', '', C2_I.cog, () => document.getElementById('target-btn').click(), 'target sync backup'], ['Link a device', '', LINK_I.phone, () => pcSync(), 'sync key phone copy'], ['Keyboard shortcuts', '?', PC_IC.find, () => pcKeys(), 'help keys']
];
function palFind(){
  const raw = document.getElementById('pal-q').value, q = raw.trim().toLowerCase(), R = []; palLast = raw; palI = 0;
  const add = (g, t, s, ic, go) => R.push({g, t, s, ic, go});
  if(!q) PAL_DO.slice(0, 9).forEach(x => add('', x[0], x[1], x[2], x[3]));
  else {
    if(qtLooksLikeList(raw) || /^\d+(\.\d+)?\s*(g|kg|ml|l|oz|x)?\s*[a-z]{3,}/i.test(raw) && !palDate(q)) add('Log', 'Log \u201c' + raw.trim() + '\u201d', 'you check it first', C2_I.add, () => { qtOpen(raw.trim()); if(!qtLooksLikeList(raw)) qtRead(raw.trim()); });
    const d = palDate(q); if(d) add('Day', d.toLocaleDateString('en-GB', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'}), '', PC_IC.day, () => lbGoDay(ymd(d)));
    PAL_DO.filter(x => (x[0] + ' ' + x[4]).toLowerCase().split(' ').some(w => w.startsWith(q)) || x[0].toLowerCase().includes(q)).slice(0, 4).forEach(x => add('Go', x[0], x[1], x[2], x[3]));
    if(q.length > 1){
      const w = trWords(q); let ex = trLib().filter(x => w.every(z => x._name.some(n => n.startsWith(z)))); const used = trUsage(); ex.sort((a, b) => (used.has(b.n) - used.has(a.n)) || (b.core - a.core) || a.n.length - b.n.length);
      const f = searchCandidates(q).filter(c => c.food).slice(0, 5), nu = libNuts().filter(n => (' ' + n.words).includes(' ' + q)).slice(0, 3), first = t => trWords(t).some(z => z.startsWith(w[0]));
      // What you typed by name goes first; a near miss ("Savanna Beach" for bench) goes last.
      [[f.some(c => first(c.name)) ? 0 : 3, () => f.forEach(c => add('Food', shownName(c.name, c.food), [brandLine(c.name, c.food), c.food.kcal100 != null ? Math.round(c.food.kcal100) + ' kcal per 100 ' + (c.food.basis === 'ml' || c.food.unit === 'ml' ? 'ml' : 'g') : ''].filter(Boolean).join(' \u00b7 '), PC_IC.food, () => openPortion(c.food)))],
       [ex.length ? 1 : 4, () => ex.slice(0, 4).forEach(x => add('Exercise', x.n, x.p + (used.has(x.n) ? ' \u00b7 in your history' : ''), C2_I.train, () => trOpenExercise(x.n)))],
       [nu.some(n => n.n.toLowerCase().startsWith(q)) ? -1 : 2, () => nu.forEach(n => add('Nutrient', n.n, 'best foods for it', PC_IC.lib, () => openLibNutrient(n.k)))]].sort((x, y) => x[0] - y[0]).forEach(x => x[1]());
    }
    if(!R.length) add('', 'Search the full food list for \u201c' + raw.trim() + '\u201d', '', PC_IC.find, () => { c2Go('add'); const i = document.getElementById('search-input'); i.value = raw.trim(); i.dispatchEvent(new Event('input', {bubbles: true})); });
  }
  palR = R; palPaint();
}
function palPaint(quiet){
  const l = document.getElementById('pal-l'); let g = null;
  if(quiet){ l.querySelectorAll('[data-pal]').forEach(b => b.classList.toggle('on', Number(b.dataset.pal) === palI)); return; }
  l.innerHTML = palR.map((r, i) => { const h = r.g && r.g !== g ? '<small class="pal-g">' + r.g + '</small>' : ''; g = r.g; return h + '<button type="button" role="option" data-pal="' + i + '"' + (i === palI ? ' class="on" aria-selected="true"' : '') + '>' + r.ic + '<b>' + esc(r.t) + '</b>' + (r.s ? /^.$/.test(r.s) ? '<kbd>' + r.s + '</kbd>' : '<span>' + esc(r.s) + '</span>' : '') + '</button>'; }).join('');
  const on = l.querySelector('.on'); if(on) on.scrollIntoView({block: 'nearest'});
}

/* ---------- keys ---------- */
function pcToday(){ currentDate = new Date(); if(c2Cur() !== 'today' || document.documentElement.classList.contains('pc-log')) c2Go('today'); renderDay(); window.scrollTo(0, 0); }
function pcWater(){ const ml = 250; saveWaterMl(currentDate, waterMl(currentDate) + ml); renderDay(); showToast('+' + ml + ' ml water'); }
function pcKeys(){
  const K = [['N', 'Log food'], [PC_CMD + 'K', 'Find or log anything'], ['W', 'Add 250 ml of water'], ['T', 'Today'], ['\u2190 \u2192', 'Day before, day after'], ['1 \u2013 6', 'Today, Week, Train, Insights, Logbook, Food library'], ['Esc', 'Close what\u2019s open']];
  dbSheet('<div class="db-h"><div><div class="db-k">Keyboard shortcuts</div></div><button class="db-x" data-db-close aria-label="Close">\u2715</button></div><div class="pc-keys">' + K.map(k => '<div><kbd>' + k[0] + '</kbd><span>' + k[1] + '</span></div>').join('') + '</div>');
}
// The one on top closes first.
function pcEsc(){
  const pal = document.getElementById('pc-pal'); if(pal && pal.classList.contains('on')) return palClose(), true;
  const db = document.getElementById('db-bd'); if(db && db.classList.contains('on')) return dbClose(), true;
  const o = Array.from(document.querySelectorAll('.sheet-backdrop.open')); if(!o.length) return false;
  const top = o.sort((a, b) => ((+getComputedStyle(a).zIndex || 0) - (+getComputedStyle(b).zIndex || 0)) || (a.compareDocumentPosition(b) & 4 ? -1 : 1)).pop();
  closeSheet(top.id); return true;
}
document.addEventListener('keydown', ev => {
  if(!isPC() || ev.defaultPrevented) return;
  if((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k'){ ev.preventDefault(); if(!window.COACH_LAUNCH_ON) palOpen(); return; }
  if(ev.key === 'Escape'){ if(pcEsc()) ev.preventDefault(); return; }
  if(ev.ctrlKey || ev.metaKey || ev.altKey || ev.target.closest('input, textarea, select, [contenteditable]')) return;
  // Not while something is open on top (a sheet, the morning page, Focus, a wrapped).
  if(window.COACH_LAUNCH_ON || document.querySelector('.sheet-backdrop.open, #db-bd.on, #pc-pal.on, #link-card') || document.documentElement.classList.contains('focus-on') || document.documentElement.classList.contains('ln-lock') || document.documentElement.classList.contains('ex-on')) return;
  const k = ev.key.toLowerCase(), n = '123456'.indexOf(k);
  const f = n >= 0 && k ? () => pcGo(PC_NAV[n][0]) : {n: () => c2Go('add'), t: pcToday, w: pcWater, '/': palOpen, '?': pcKeys, arrowleft: () => pcDay(-1), arrowright: () => pcDay(1)}[k];
  if(f){ ev.preventDefault(); f(); }
});
// Typing starts straight away when Log food opens.
(function(){ const o = openSheet; openSheet = function(id){ const r = o.apply(this, arguments); if(isPC() && id === 'add-backdrop') setTimeout(() => { const i = document.getElementById('search-input'); if(i && i.offsetParent) i.focus(); }, 60); return r; }; })();
