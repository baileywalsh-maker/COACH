/* ---------- v181: COACH 2, the new look and feel ----------
   Bailey said yes to the v181 mocks: no boxes inside boxes, a large title that folds
   into a glass bar, a week strip, the body as the hero on the page, one grouped list
   for the food, a floating tab bar (Today, Week, +, Train, Insights) and motion that
   feels like an App Store app (springs, press, rolling numbers, scroll kept per tab).
   It is all presentation: nothing new is saved and every old id still exists, so the
   code and tests that use them keep working. window.__COACH_OLD_LOOK switches it off. */
var C2 = {on: !window.__COACH_OLD_LOOK, scroll: {}, tab: 'today', rolled: {}};
if(C2.on) document.documentElement.classList.add('c2');
function c2On(){ return !!(C2 && C2.on); }

const C2_I = {
  today: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/></svg>',
  week: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 20V10M12 20V4M18 20v-7"/></svg>',
  add: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  train: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 9v6M6 7v10M18 7v10M21 9v6M6 12h12"/></svg>',
  data: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19 9.5 13l3.5 3.5L20 9"/><path d="M15 9h5v5"/></svg>',
  cog: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>'
};

// Which tab is showing, from the app's own state.
function c2Cur(){
  if(typeof trMode !== 'undefined' && trMode === 'train') return 'train';
  const vis = id => { const el = document.getElementById(id); return el && el.style.display !== 'none'; };
  return vis('view-week') ? 'week' : vis('view-data') ? 'data' : 'today';
}
function c2Build(){
  if(!C2.on || document.getElementById('c2-tabs')) return;
  const wrap = document.querySelector('.wrap'); if(!wrap) return;
  // Large title + the streak, profile and settings buttons (moved, so their handlers come with them).
  const top = document.createElement('div'); top.className = 'c2-top'; top.id = 'c2-top';
  top.innerHTML = '<div class="c2-tl"><small id="c2-kick"></small><h1 id="c2-title">Today</h1></div><div class="c2-me" id="c2-me"></div>';
  wrap.insertBefore(top, wrap.firstChild);
  const me = top.querySelector('#c2-me');
  ['streak-badge', 'profile-btn', 'target-btn'].forEach(id => { const el = document.getElementById(id); if(el) me.appendChild(el); });
  // Glass bar that takes over once the title has scrolled away.
  const nav = document.createElement('div'); nav.id = 'c2-nav'; nav.innerHTML = '<span id="c2-navt">Today</span>';
  document.body.appendChild(nav);
  // The floating tab bar.
  const tabs = document.createElement('nav'); tabs.id = 'c2-tabs'; tabs.setAttribute('aria-label', 'Sections');
  tabs.innerHTML = [['today', 'Today'], ['week', 'Week'], ['add', ''], ['train', 'Train'], ['data', 'Insights']].map(([k, l]) =>
    '<button class="c2-tb' + (k === 'add' ? ' c2-add' : '') + '" data-c2t="' + k + '" aria-label="' + (l || 'Log food') + '">' + C2_I[k] + (l ? '<span>' + l + '</span>' : '') + '</button>').join('');
  document.body.appendChild(tabs);
  tabs.querySelectorAll('[data-c2t]').forEach(b => b.onclick = () => c2Go(b.dataset.c2t));
  // The day's week strip, goals and macros go around the hero.
  const day = document.getElementById('view-day');
  if(day){
    const dn = day.querySelector('.daynav');
    const wk = document.createElement('div'); wk.id = 'c2-week'; wk.className = 'c2-week';
    if(dn) day.insertBefore(wk, dn);
    const rc = day.querySelector('.ring-card');
    if(rc){ const g = document.createElement('div'); g.id = 'c2-under'; rc.parentNode.insertBefore(g, rc.nextSibling); }
    // Section headings, each with one action on the right.
    const head = (before, id, title, act, fn) => { if(!before) return; const h = document.createElement('div'); h.className = 'c2-sh'; h.id = id;
      h.innerHTML = '<h2>' + title + '</h2>' + (act ? '<button class="c2-sha">' + act + '</button>' : ''); before.parentNode.insertBefore(h, before);
      const a = h.querySelector('.c2-sha'); if(a) a.onclick = fn; };
    head(day.querySelector('.water-card'), 'c2-sh-water', 'Water', 'Details', () => { const o = document.getElementById('water-open'); if(o) o.click(); });
    head(document.getElementById('entries'), 'c2-sh-food', 'Food', '+ Add', () => { const o = document.getElementById('open-add'); if(o) o.click(); });
    head(document.getElementById('supp-card'), 'c2-sh-supp', 'Supplements', 'Add', () => { try{ openSuppSheet(); }catch(e){} });
    head(document.getElementById('ntabs'), 'c2-sh-body', 'Your body today', '', null);
    const dc = document.getElementById('day-complete');
    if(dc){ const s = document.createElement('div'); s.id = 'c2-slide'; s.className = 'c2-slide'; dc.parentNode.insertBefore(s, dc); c2SlideWire(s); }
    const wc = day.querySelector('.water-card');
    if(wc && !wc.querySelector('.c2-wl')){ const l = document.createElement('div'); l.className = 'c2-wl'; l.id = 'c2-wl'; wc.insertBefore(l, wc.firstChild); }
  }
  // Keep in step with whatever the app shows.
  const mo = new MutationObserver(() => c2Sync());
  ['view-day', 'view-week', 'view-data', 'view-train'].forEach(id => { const el = document.getElementById(id); if(el) mo.observe(el, {attributes: true, attributeFilter: ['style']}); });
  const tr = document.getElementById('tr-tabs'); if(tr) mo.observe(tr, {attributes: true, subtree: true, attributeFilter: ['class']});
  window.addEventListener('scroll', c2Scroll, {passive: true});
  c2Sync();
}

function c2Go(k){
  try{ tick(); }catch(e){} try{ buzz('light'); }catch(e){}
  if(k === 'add'){ const o = document.getElementById('open-add'); if(o) o.click(); return; }
  const cur = c2Cur();
  if(k === cur){ // tapping the tab you're on goes to the top (and to today)
    if(k === 'today' && typeof currentDate !== 'undefined' && ymd(currentDate) !== ymd(new Date()) && window.scrollY < 40){ currentDate = new Date(); renderDay(); }
    window.scrollTo({top: 0, behavior: 'smooth'}); return;
  }
  C2.scroll[cur] = window.scrollY;
  if(k === 'train') setMode('train');
  else { if(cur === 'train') setMode('eat'); switchView(k === 'today' ? 'day' : k); }
  const el = document.getElementById(k === 'train' ? 'view-train' : k === 'today' ? 'view-day' : 'view-' + k);
  if(el){ el.classList.remove('c2-in'); void el.offsetWidth; el.classList.add('c2-in'); setTimeout(() => el.classList.remove('c2-in'), 700); }
  requestAnimationFrame(() => window.scrollTo(0, C2.scroll[k] || 0));
  c2Sync();
}

function c2Title(){
  const k = c2Cur();
  if(k === 'train'){ let v = 'Workout'; try{ const a = document.querySelector('#tr-tabs .view-tab.active'); if(a) v = a.textContent; }catch(e){}
    let live = false; try{ live = !!trActive(); }catch(e){}
    return {kick: live ? 'Workout in progress' : v, title: 'Train'}; }
  if(k === 'week') return {kick: 'Your week', title: 'Week'};
  if(k === 'data') return {kick: 'Your trends', title: 'Insights'};
  const d = typeof currentDate !== 'undefined' ? currentDate : new Date();
  const diff = Math.round((new Date(ymd(new Date())) - new Date(ymd(d))) / 86400000);
  const full = d.toLocaleDateString('en-GB', {weekday: 'long', day: 'numeric', month: 'short'});
  return {kick: diff === 0 || diff === 1 ? full : d.getFullYear() !== new Date().getFullYear() ? String(d.getFullYear()) : '',
    title: diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : diff === -1 ? 'Tomorrow' : diff > 1 ? full : full};
}
function c2Sync(){
  if(!C2.on) return;
  const k = c2Cur(); C2.tab = k;
  document.querySelectorAll('#c2-tabs [data-c2t]').forEach(b => b.classList.toggle('on', b.dataset.c2t === k));
  const t = c2Title(), tt = document.getElementById('c2-title'), kk = document.getElementById('c2-kick'), nt = document.getElementById('c2-navt');
  if(tt && tt.textContent !== t.title){ tt.textContent = t.title; tt.classList.toggle('long', t.title.length > 12); }
  if(kk) kk.textContent = t.kick; if(nt) nt.textContent = t.title;
  document.documentElement.classList.toggle('c2-train', k === 'train');
  requestAnimationFrame(c2Scroll);
}
function c2Scroll(){
  const y = window.scrollY, nav = document.getElementById('c2-nav'), h1 = document.getElementById('c2-title');
  if(nav) nav.classList.toggle('on', y > 52);
  if(h1){ const k = Math.max(0, Math.min(1, y / 56)); h1.style.transform = k ? 'scale(' + (1 - k * .12).toFixed(3) + ')' : ''; h1.style.opacity = k ? (1 - k).toFixed(2) : ''; }
}

// Numbers count to their new value instead of jumping.
function c2Roll(el, to, fmt){
  if(!el) return; fmt = fmt || (n => fmtK(Math.round(n)));
  const key = el.id || el.dataset.c2r || '', from = C2.rolled[key];
  C2.rolled[key] = to;
  if(from === undefined || from === to || window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches){ el.textContent = fmt(to); return; }
  const t0 = performance.now();
  const f = now => { const k = Math.min(1, (now - t0) / 650), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(from + (to - from) * e); if(k < 1) requestAnimationFrame(f); };
  requestAnimationFrame(f);
}

// After each draw of the day: the week strip, goals and macros, water line, slide.
function c2AfterDay(){
  if(!C2.on) return;
  try{ c2Week(); }catch(e){} try{ c2Under(); }catch(e){}
  try{ document.querySelectorAll('#view-day .bc .bc-num').forEach((el, i) => { const to = Number(el.textContent.replace(/,/g, '')); if(isFinite(to)){ el.dataset.c2r = 'hero' + i; c2Roll(el, to); } }); }catch(e){} try{ c2Water(); }catch(e){} try{ c2Slide(); }catch(e){}
  c2Sync();
}
function c2Week(){
  const box = document.getElementById('c2-week'); if(!box) return;
  const today = new Date(ymd(new Date())), cur = new Date(ymd(currentDate));
  const back = Math.round((today - cur) / 86400000);
  const end = back >= 0 && back < 7 ? today : addDays(cur, 3);
  const days = []; for(let i = 6; i >= 0; i--) days.push(addDays(end, -i));
  box.innerHTML = days.map(d => {
    let tone = 'none'; try{ if(loadEntries(d).length) tone = dayVerdict(ymd(d)).tone; }catch(e){}
    try{ if(isDaySkipped(ymd(d))) tone = 'skip'; }catch(e){}
    const sel = ymd(d) === ymd(cur), isT = ymd(d) === ymd(today), fut = d > today;
    return '<button class="c2-wd t-' + tone + (sel ? ' sel' : '') + (isT ? ' today' : '') + (fut ? ' fut' : '') + '" data-c2d="' + ymd(d) + '"' + (fut ? ' disabled' : '') + '><span>' +
      d.toLocaleDateString('en-GB', {weekday: 'narrow'}) + '</span><i>' + d.getDate() + '</i></button>'; }).join('');
  box.querySelectorAll('[data-c2d]').forEach(b => b.onclick = () => { if(ymd(currentDate) === b.dataset.c2d) return; currentDate = asDate(b.dataset.c2d); try{ tick(); }catch(e){} renderDay(); });
  if(!box.dataset.sw){ box.dataset.sw = '1'; let x0 = null;
    box.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, {passive: true});
    box.addEventListener('touchend', e => { if(x0 === null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null;
      if(Math.abs(dx) < 50) return; let n = addDays(currentDate, dx > 0 ? -7 : 7); if(n > new Date()) n = new Date();
      if(ymd(n) !== ymd(currentDate)){ currentDate = n; renderDay(); } }); }
}
function c2Under(){
  const box = document.getElementById('c2-under'); if(!box) return;
  const es = loadEntries(currentDate).filter(e => !e.supp), v = dayVerdict(ymd(currentDate)), t = v.targets || targets;
  const sum = k => es.reduce((n, e) => n + (Number(e[k]) || 0), 0);
  const goals = [['Calories', v.cal, '#7fe0b0'], ['Protein', v.protein, '#c49bff'], ['Health', v.quality, '#f7c75a']];
  const mac = [['p', 'Protein', sum('protein'), t.protein, '#c49bff'], ['c', 'Carbs', sum('carbs'), t.carbs, '#f3d07a'], ['f', 'Fat', sum('fat'), t.fat, '#a5c6f2']];
  if(!box.dataset.built){
    box.dataset.built = '1';
    box.innerHTML = '<div class="c2-goals">' + goals.map((g, i) => '<span class="c2-goal" data-g="' + i + '" style="--g:' + g[2] + '"><i></i>' + g[0] + '</span>').join('') + '</div>' +
      '<div class="c2-macs">' + mac.map(m => '<button class="c2-mac" data-bdmacro2="' + m[0] + '"><small>' + m[1] + '</small><b><span id="c2m-' + m[0] + '">0</span><em id="c2mt-' + m[0] + '"></em></b><div class="c2-bar"><i id="c2mb-' + m[0] + '" style="background:' + m[4] + '"></i></div></button>').join('') + '</div>';
    box.querySelectorAll('[data-bdmacro2]').forEach(b => b.onclick = () => { const map = {p: 'protein', c: 'carbs', f: 'fat'}; const o = document.querySelector('#view-day .ring-card [data-bdmacro="' + map[b.dataset.bdmacro2] + '"]'); if(o) o.click(); });
  }
  box.querySelectorAll('.c2-goal').forEach((g, i) => g.classList.toggle('on', !!(es.length && goals[i][1])));
  mac.forEach(m => { c2Roll(document.getElementById('c2m-' + m[0]), m[2]); const tt = document.getElementById('c2mt-' + m[0]); if(tt) tt.textContent = ' / ' + fmtK(Math.round(m[3])) + 'g';
    const bar = document.getElementById('c2mb-' + m[0]); if(bar) bar.style.width = Math.min(100, m[3] > 0 ? m[2] / m[3] * 100 : 0) + '%'; });
}
function c2Water(){
  const el = document.getElementById('c2-wl'); if(!el) return;
  const ml = waterMl(currentDate), goal = waterGoalMl(currentDate);
  if(!el.firstChild){ el.innerHTML = '<b id="c2-wv">0</b><span id="c2-wo"></span>'; el.onclick = () => { const o = document.getElementById('water-open'); if(o) o.click(); }; }
  c2Roll(document.getElementById('c2-wv'), ml / 1000, n => n.toFixed(1));
  document.getElementById('c2-wo').textContent = 'of ' + (goal / 1000).toFixed(1) + ' L';
  // v186: every glass shares the row by count (past-target glasses too) and the + sits apart, so the row
  // can never push the + off the right edge, however much you drink.
  const segs = document.getElementById('water-segs'); if(!segs) return;
  segs.querySelectorAll('.wsegrow').forEach(r => { const n = r.querySelectorAll('.wseg:not(.plus)').length; r.style.flex = n ? n + ' 1 0' : '0 0 0'; r.style.display = n ? '' : 'none'; });
  const plus = segs.querySelector('.wseg.plus'); if(plus && plus.parentNode !== segs) segs.appendChild(plus);
}
// Slide to finish the day (the old tick still does the work).
function c2SlideWire(s){
  s.innerHTML = '<div class="c2-sl-track"><span class="c2-sl-t">Slide to finish the day</span><span class="c2-sl-k" role="button" aria-label="Finish the day"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span></div>' +
    '<button class="c2-sl-done"><span>✓</span><b>Day finished</b><small>Tap to reopen</small></button>';
  const k = s.querySelector('.c2-sl-k'), tr = s.querySelector('.c2-sl-track');
  let x0 = null, dx = 0, max = 0;
  const end = ok => { k.style.transition = 'transform .5s cubic-bezier(.2,.9,.25,1.05)'; tr.style.setProperty('--p', ok ? 1 : 0);
    k.style.transform = ok ? 'translateX(' + max + 'px)' : ''; x0 = null;
    if(ok) setTimeout(() => { try{ buzz('big'); }catch(e){} const dc = document.getElementById('day-complete'); if(dc) dc.click(); k.style.transform = ''; tr.style.setProperty('--p', 0); }, 260); };
  const start = x => { x0 = x; dx = 0; max = tr.clientWidth - k.offsetWidth - 10; k.style.transition = 'none'; };
  const move = x => { if(x0 === null) return; dx = Math.max(0, Math.min(max, x - x0)); k.style.transform = 'translateX(' + dx + 'px)'; tr.style.setProperty('--p', (dx / max).toFixed(3)); };
  // v187: the knob owns the finger: the page doesn't scroll, swipe days or pull to refresh under it.
  k.addEventListener('touchstart', e => { e.stopPropagation(); start(e.touches[0].clientX); }, {passive: true});
  k.addEventListener('touchmove', e => { e.stopPropagation(); if(e.cancelable) e.preventDefault(); move(e.touches[0].clientX); }, {passive: false});
  k.addEventListener('touchend', () => end(dx > max * .82));
  k.addEventListener('mousedown', e => { start(e.clientX); const mm = ev => move(ev.clientX), mu = () => { removeEventListener('mousemove', mm); removeEventListener('mouseup', mu); end(dx > max * .82); }; addEventListener('mousemove', mm); addEventListener('mouseup', mu); });
  // A tap on the knob (or Enter) does it too, so it never has to be a drag.
  k.addEventListener('click', () => { if(dx < 4) end(true); });
  s.querySelector('.c2-sl-done').onclick = () => { const dc = document.getElementById('day-complete'); if(dc) dc.click(); };
}
function c2Slide(){
  const s = document.getElementById('c2-slide'); if(!s) return;
  let done = false; try{ done = isDayComplete(ymd(currentDate)); }catch(e){}
  s.classList.toggle('done', !!done);
}

// A ring for each body system.
function c2Ring(p, col){
  const C = 2 * Math.PI * 21;
  return '<span class="c2-ring"><svg viewBox="0 0 50 50"><circle cx="25" cy="25" r="21" class="bg"/><circle cx="25" cy="25" r="21" class="fg" style="stroke:' + col + ';stroke-dasharray:' + C.toFixed(1) + ';stroke-dashoffset:' + (C * (1 - Math.max(0, Math.min(1, p / 100)))).toFixed(1) + '"/></svg></span>';
}

if(C2.on){
  try{ c2Build(); }catch(e){}
  // Redraws of the day bring the new parts with them.
  const _rd = renderDay;
  renderDay = function(){ const r = _rd.apply(this, arguments); try{ c2AfterDay(); }catch(e){} return r; };
  const _rw = renderWater;
  renderWater = function(){ const r = _rw.apply(this, arguments); try{ c2Water(); }catch(e){} return r; };
  // The day was drawn before this part loaded: draw it again in the new look.
  try{ renderDay(); }catch(e){ try{ c2AfterDay(); }catch(_){} }
}
