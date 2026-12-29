/* ---------- v205: fuel without logging it twice, fuel reminders, the Fuel snapshot ----------
   Bailey: "I shouldn't have to log pre-workout foods any more." COACH already knows what you ate and
   when (your food log) and when you train (Start / your plan), so:
   1. Start opens a Fuel check (read from your food log), not a separate pre-workout log.
      Anything you add there is normal food (it counts in your day). At Finish the workout keeps a copy
      of the food from the 4 h before it (`fuel: {auto: 1, items, ago}`) so history, the trainer and
      Muse still see it. Old workouts keep their hand-logged fuel.
   2. Fuel reminders (Settings: the plan sheet): a phone alert 3 h before each planned session, through
      Jot's reminder helper (same one HQ uses). The helper only ever gets an id + time ("f-2026-12-16");
      the words live on the phone in the `coach-rem` cache, refreshed whenever COACH opens or food changes,
      and sw.js shows them. Tapping the alert opens the Fuel snapshot.
   3. Fuel snapshot: a full-screen card: countdown to the gym, gauge, what to eat (foods you already eat),
      one tap to log one.
   Saved (phone only, never synced): `coachpush:dev` (this phone's random id), `coachpush:on`.
   ---------------------------------------------------------------------------------------------- */
const PUSH_URL = 'https://jot-push.bailey-walsh.workers.dev/';
const PUSH_DEV = 'coachpush:dev', PUSH_ON = 'coachpush:on', REM_CACHE = 'coach-rem';
const PUSH_LEAD = 3 * 3600000, PUSH_READY = 30 * 60000, PUSH_READY_ON = 'coachpush:ready';
// v207: a second alert 30 min before the session (get ready: small snack, water, go). On unless switched off.
const pushReadyOn = () => CS.getItem(PUSH_READY_ON) !== '0';

/* ---- 1. Fuel check at Start (replaces the hand-made pre-workout log) ---- */
trPreAsk = function(id){
  const a = trActive(); if(!a || (id && a.id !== id)) return;
  const box = document.getElementById('tr-rev-body'); if(!box) return;
  let m = null; try{ m = fuelModel(a.d); }catch(e){}
  let h = '<div class="fu-top"><span class="fu-ic">' + TR_FUEL_I.bolt + '</span><div><div class="sheet-title">Fuel check</div>' +
    '<div class="fu-sub">Read from your food log. Nothing to log here.</div></div></div>';
  if(m && m.v === 2){ let up = ''; try{ const n = rdRead(m.at, {to: m.at + 30 * RD_MIN, range: false, L: m.rd.L}).rows, z = n[n.length - 1].all; if(z >= m.score + 8) up = ' Half an hour of warm-up or waiting would take you to about <b>' + Math.round(z) + '</b>.'; }catch(e){}
    h += '<div class="rd-top">' + rdDial(m) + '</div>' + rdStats(m) + '<p class="rd-adv">' + (rdWhy(m.rd, m.rd.x) && m.rd.lim.k !== 'none' ? 'Biggest limit: ' + rdWhy(m.rd, m.rd.x) + '.' : 'Nothing holding you back.') + up + '</p>'; }
  else if(m) h += '<div class="fc-mid"><div class="fg-dial">' + fuelGaugeSVG(m.score) + '<div class="fg-n"><b style="color:' + fuelCol(m.score) + '">' + m.score + '</b><small>' + esc(m.word) + '</small></div></div>' + fuelPartBars(m) + '</div>';
  if(m){
    const top = m.foods.filter(x => Math.abs(x.fx) >= 0.5 && (m.v !== 2 || x.at > m.at - 10 * FUEL_H)).sort((p, q) => Math.abs(q.fx) - Math.abs(p.fx)).slice(0, 4);
    if(top.length) h += '<div class="fc-l">' + top.map(x => '<div class="fc-f ' + (x.fx > 0 ? 'up' : 'dn') + '"><b>' + (x.fx > 0 ? '+' : '') + Math.round(x.fx) + '</b><span>' + esc(x.name) + '</span><small>' + fuelHM(x.at) + '</small></div>').join('') + '</div>';
    else h += '<div class="fg-none">Nothing logged in the last day. Ate something? Add it below.</div>';
  }
  h += '<button class="fu-search" id="fc-add">' + TR_FUEL_I.plus + '<span>Ate something not logged? Add it to today</span></button>';
  let tip = ''; try{ tip = trFuelTip(); }catch(e){}
  if(tip && m){ const t2 = tip.replace(/^Fuel Gauge <b>\d+<\/b> \([^)]*\)\.?\s*/, ''); if(t2) h += '<div class="fu-tip">' + TR_FUEL_I.bolt + '<span>' + t2 + '</span></div>'; }
  h += '<button class="save-btn" id="tr-pre-go">' + (a.cont ? 'Carry on' : 'Start lifting') + '</button>';
  box.innerHTML = h;
  box.querySelector('#fc-add').onclick = () => { closeSheet('tr-rev-backdrop'); setTimeout(() => { try{ selectMeal('Snack'); }catch(e){} openSheet('add-backdrop'); }, HANDOFF); };
  box.querySelector('#tr-pre-go').onclick = () => { closeSheet('tr-rev-backdrop'); trRefresh(); };
  if(!document.getElementById('tr-rev-backdrop').classList.contains('open')) openSheet('tr-rev-backdrop');
};
// The small card on the live workout: the gauge you started on.
trPreCard = function(a){
  let m = null; try{ m = fuelModel(a.d); }catch(e){}
  if(!m) return '';
  return '<button class="tr-card fu-card" id="tr-addpre"><span class="fu-ic sm">' + TR_FUEL_I.bolt + '</span><span class="fu-card-b"><small>Fuel Gauge</small><b>' + m.score + ' · ' + esc(m.word) + '</b>' +
    '<em>' + (m.v === 2 ? 'Fuel ' + m.fuel + ' · comfort ' + m.com : Math.round(m.cWin) + ' g carbs in the 4 h before · ' + Math.round(m.f2) + ' g fat in the 2 h before') + '</em></span><span class="fu-edit">See</span></button>';
};
trFuelWire = function(box, a){ const b = box.querySelector('#tr-addpre'); if(b) b.onclick = () => fuelOpen(a.d, 'fuel'); };
// At Finish: the food from the 4 h before goes with the workout (for history, the trainer and Muse).
function fuelAutoFor(a){
  if(!a || !a.start) return null;
  const foods = fuelFoods(a.start, null).filter(x => x.src === 'day' && x.at >= a.start - 4 * FUEL_H && x.at <= a.start);
  const items = foods.map(x => trFuelItem(x.e));
  const last = foods.length ? Math.max(...foods.map(x => x.at)) : null;
  const o = {auto: 1, items}; if(last) o.ago = trFuelNearest((a.start - last) / 60000);
  return o;
}
(function(){
  const fs = trFinishSave;
  trFinishSave = function(){
    try{ const a = trActive(); const f = a && a.fuel;
      if(a && !(f && ((f.items || []).length || f.none))){ const auto = fuelAutoFor(a); if(auto){ a.fuel = auto; trSaveActive(a); } } }catch(e){}
    return fs.apply(this, arguments);
  };
})();

/* ---- 2. Fuel reminders ---- */
const pushOnNow = () => CS.getItem(PUSH_ON) === '1';
function pushDev(){ let d = CS.getItem(PUSH_DEV); if(!/^[a-f0-9]{32}$/.test(d || '')){ d = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''); lsSet(PUSH_DEV, d); } return d; }
// Every planned session in the next 2 weeks: one alert 3 h before.
function fuelRemList(){
  const out = [], now = Date.now();
  for(let i = 0; i < 15; i++){
    const ds = ymd(addDays(new Date(), i)); let pt = null; try{ pt = planTimeFor(ds); }catch(e){}
    if(pt == null || (ds === todayYMD() && trIdx().some(x => x.d === ds))) continue;
    const d = parseYMD(ds), hm = String(pt || '17:00').split(':').map(Number); d.setHours(hm[0] || 17, hm[1] || 0, 0, 0);
    const at = d.getTime() - PUSH_LEAD; if(at > now) out.push({id: 'f-' + ds, at, T: d.getTime(), ds, kind: 'fuel'});
    if(pushReadyOn() && d.getTime() - PUSH_READY > now) out.push({id: 'g-' + ds, at: d.getTime() - PUSH_READY, T: d.getTime(), ds, kind: 'ready'});
  }
  return out;
}
// The words for one alert (kept on the phone, read by sw.js when the alert arrives).
function fuelRemText(r){
  if(r.kind === 'ready') return fuelReadyText(r);
  const v = rdAlert(r); if(v) return {title: '⚡ Fuel check · gym at ' + fuelHM(r.T), body: v.body + ' Keep fat light from ' + fuelHM(r.T - 2 * FUEL_H) + '.', ds: r.ds};
  const hm = fuelHM(r.T), fatFrom = fuelHM(r.T - 2 * FUEL_H), kg = (typeof trWeightKg === 'function' && trWeightKg()) || 75;
  let need = Math.round(kg), tank = null;
  if(r.ds === todayYMD()){ try{ const m = fuelModel(r.ds); if(m){ need = Math.max(0, m.need - Math.round(m.cWin)); tank = m.score; } }catch(e){} }
  let ideas = []; try{ ideas = need > 10 ? fuelCarbIdeas(need) : []; }catch(e){}
  const title = '⚡ Fuel check · gym at ' + hm;
  const body = (tank != null ? 'Tank at ' + tank + '. ' : '') + (need > 10 ? 'Have about ' + need + ' g carbs in the next 2½ hours' + (ideas.length ? ' (' + ideas.map(x => x.name).join(' + ') + ')' : '') + '. ' : 'Carbs are covered. ') +
    'Keep fat light from ' + fatFrom + '.';
  return {title, body, ds: r.ds};
}
// 30 min out: only a small, quick snack if the top-up is short (a big meal now would sit heavy), then water and go.
function fuelReadyText(r){
  const v2 = rdAlert(r); if(v2) return {title: '🏋️ Gym in 30 min · ' + fuelHM(r.T), body: v2.body + ' Grab some water and get going.', ds: r.ds};
  const hm = fuelHM(r.T); let more = 25, tank = null;
  if(r.ds === todayYMD()){ try{ const m = fuelModel(r.ds); if(m){ more = Math.max(0, m.need - Math.round(m.cWin)); tank = m.score; } }catch(e){} }
  const snack = Math.min(35, more);
  let ideas = []; try{ ideas = snack >= 15 ? fuelCarbIdeas(snack).filter(x => x.c <= 50) : []; }catch(e){}
  const title = '🏋️ Gym in 30 min · ' + hm;
  const body = (snack >= 15 ? 'Quick snack now: about ' + snack + ' g easy carbs' + (ideas.length ? ' (' + ideas[0].name + ')' : ' (a banana is ideal)') + '. ' : (tank != null ? 'Tank at ' + tank + ', you\'re fuelled. ' : '')) +
    'Drink some water, grab your bag and get going.';
  return {title, body, ds: r.ds};
}
let remBusy = false, remSig = '';
async function fuelRemWrite(list){
  if(!('caches' in window)) return;
  const c = await caches.open(REM_CACHE), keep = new Set(list.map(r => './rem/' + r.id));
  for(const r of list) await c.put('./rem/' + r.id, new Response(JSON.stringify(fuelRemText(r)), {headers: {'content-type': 'application/json'}}));
  for(const k of await c.keys()){ const p = './rem/' + new URL(k.url).pathname.split('/').pop(); if(!keep.has(p)) await c.delete(k); }
}
async function fuelRemSync(force){
  if(!pushOnNow() || remBusy) return;
  const list = fuelRemList(), sig = JSON.stringify(list.map(r => [r.id, r.at]));
  remBusy = true;
  try{
    await fuelRemWrite(list);
    if(force || sig !== remSig){
      const r = await fetch(PUSH_URL + 'sync', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({device: pushDev(), reminders: list.map(x => ({id: x.id, at: x.at}))})});
      if(r.status === 404){ remBusy = false; return fuelPushOn(); }
      if(r.ok) remSig = sig;
    }
  }catch(e){}
  remBusy = false;
}
async function fuelPushOn(){
  if(!('serviceWorker' in navigator) || !('PushManager' in window)) throw new Error('On iPhone, open COACH from its Home Screen icon first, then switch this on.');
  if(await Notification.requestPermission() !== 'granted') throw new Error('Notifications aren\'t allowed for COACH. Turn them on in iPhone Settings → Notifications → COACH.');
  const k = await (await fetch(PUSH_URL + 'key')).json(); if(!k.key) throw new Error('The reminder helper isn\'t ready.');
  const u8 = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); s += '='.repeat((4 - s.length % 4) % 4); return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
  const reg = await navigator.serviceWorker.ready; let sub = await reg.pushManager.getSubscription();
  if(!sub) sub = await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: u8(k.key)});
  const list = fuelRemList(); await fuelRemWrite(list);
  const r = await fetch(PUSH_URL + 'subscribe', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({device: pushDev(), subscription: sub.toJSON(), reminders: list.map(x => ({id: x.id, at: x.at}))})});
  if(!r.ok) throw new Error('The reminder helper said ' + r.status);
  lsSet(PUSH_ON, '1'); remSig = JSON.stringify(list.map(x => [x.id, x.at]));
}
async function fuelPushOff(){
  try{ await fetch(PUSH_URL + 'unsubscribe', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({device: pushDev()})}); }catch(e){}
  try{ const reg = await navigator.serviceWorker.ready, s = await reg.pushManager.getSubscription(); if(s) await s.unsubscribe(); }catch(e){}
  try{ CS.removeItem(PUSH_ON); }catch(e){} remSig = '';
}
async function fuelPushTest(){
  try{ const c = await caches.open(REM_CACHE); const list = fuelRemList(); const r = list[0] || {id: 'f-test', T: Date.now() + PUSH_LEAD, ds: todayYMD()};
    await c.put('./rem/test', new Response(JSON.stringify(fuelRemText(r)))); }catch(e){}
  const r = await fetch(PUSH_URL + 'test', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({device: pushDev()})});
  if(!r.ok) throw new Error('The reminder helper said ' + r.status);
}
// The switch, in the plan sheet (where the sessions it's about are set).
function fuelRemRowHTML(){
  const on = pushOnNow(), n = fuelRemList().filter(x => x.kind === 'fuel').length;
  return '<label class="st-row pt-sw fr-row"><span class="st-l">Fuel reminder<small>' + (on ? (n ? n + ' coming up · 3 h before each session' : 'On · plan a session to get one') : 'An alert 3 h before each session with what to eat') + '</small></span><input type="checkbox" class="st-sw" id="fr-on"' + (on ? ' checked' : '') + '></label>' +
    (on ? '<label class="st-row pt-sw fr-row"><span class="st-l">Get-ready alert<small>30 min before: quick snack, water, time to go</small></span><input type="checkbox" class="st-sw" id="fr-ready"' + (pushReadyOn() ? ' checked' : '') + '></label>' : '') +
    (on ? '<button class="fr-test" id="fr-test">Send a test alert</button>' : '') + '<div class="fr-msg" id="fr-msg"></div>';
}
function fuelRemWire(box){
  const sw = box.querySelector('#fr-on'), msg = box.querySelector('#fr-msg'), say = (t, bad) => { if(msg){ msg.textContent = t; msg.className = 'fr-msg' + (bad ? ' bad' : ''); } };
  if(sw) sw.onchange = async () => { try{ tick(); }catch(e){}
    if(sw.checked){ say('Turning on…'); try{ await fuelPushOn(); say('On. You\'ll get one 3 h before each planned session.'); }catch(e){ sw.checked = false; say(e.message, true); } }
    else { await fuelPushOff(); say('Off.'); }
    try{ const row = box.querySelector('.fr-wrap'); if(row){ row.innerHTML = fuelRemRowHTML(); fuelRemWire(box); } }catch(e){} };
  const rd = box.querySelector('#fr-ready');
  if(rd) rd.onchange = async () => { try{ tick(); }catch(e){} lsSet(PUSH_READY_ON, rd.checked ? '1' : '0'); say(rd.checked ? 'Get-ready alerts on.' : 'Get-ready alerts off.'); await fuelRemSync(true); };
  const t = box.querySelector('#fr-test');
  if(t) t.onclick = async () => { t.textContent = 'Sending…'; try{ await fuelPushTest(); t.textContent = 'Sent. Check your phone.'; }catch(e){ t.textContent = e.message; } };
}
(function(){
  // In the plan sheet, under the HQ line.
  const pd = planDraw;
  planDraw = function(){ const r = pd.apply(this, arguments);
    try{ const b = document.getElementById('tr-fin-body'), hq = b && b.querySelector('.pl-hq'); if(hq && !b.querySelector('.fr-wrap')){ hq.insertAdjacentHTML('afterend', '<div class="fr-wrap">' + fuelRemRowHTML() + '</div>'); fuelRemWire(b); } }catch(e){}
    return r; };
  // Keep alerts in step with the plan and the words in step with the food.
  const ps = planSave;
  planSave = function(){ const r = ps.apply(this, arguments); setTimeout(() => fuelRemSync(), 300); return r; };
  let t = null;
  const rd = renderDay;
  renderDay = function(){ const r = rd.apply(this, arguments); clearTimeout(t); t = setTimeout(() => fuelRemSync(), 4000); return r; };
  setTimeout(() => fuelRemSync(true), 5000);
  document.addEventListener('visibilitychange', () => { if(!document.hidden) setTimeout(() => fuelRemSync(), 1500); });
  // Opened from an alert: the Fuel snapshot.
  const fromHash = () => { const m = /^#fuel-(\d{4}-\d{2}-\d{2})$/.exec(location.hash || ''); if(m){ try{ history.replaceState(null, '', location.pathname); }catch(e){} setTimeout(() => fuelSnapOpen(m[1]), 600); } };
  window.addEventListener('hashchange', fromHash); setTimeout(fromHash, 1200);
  if('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', ev => { const d = ev.data || {}; if(d.type === 'fuel-snap' && d.ds) fuelSnapOpen(d.ds); });
})();

/* ---- 3. The Fuel snapshot: a widget-style card over everything ---- */
function fuelSnapOpen(ds){
  ds = ds || todayYMD();
  let m = null; try{ m = fuelModel(ds); }catch(e){}
  if(!m) return fuelOpen(ds, 'fuel');
  let el = document.getElementById('fg-snap'); if(el) el.remove();
  el = document.createElement('div'); el.id = 'fg-snap';
  const mins = Math.max(0, Math.round((m.T - Date.now()) / 60000)), more = m.v === 2 ? (fuelAdvice(m), m.rd.snack ? m.rd.snack.g : 0) : Math.max(0, m.need - Math.round(m.cWin));
  const ideas = more > 10 ? fuelCarbIdeas(more) : [];
  const ring = (() => { const span = 4 * 60, p = Math.max(0, Math.min(1, 1 - mins / span)), C = 2 * Math.PI * 44; return '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" class="bg"/><circle cx="50" cy="50" r="44" class="fg" style="stroke-dasharray:' + C.toFixed(1) + ';stroke-dashoffset:' + (C * (1 - p)).toFixed(1) + '"/></svg>'; })();
  el.innerHTML = '<div class="fs-back"></div><div class="fs-card" style="--c:' + fuelCol(m.score) + '"><div class="fs-glow"></div>' +
    '<div class="fs-top"><span>' + TR_FUEL_I.bolt + 'Fuel check</span><button class="fs-x" aria-label="Close">' + TR_FUEL_I.x + '</button></div>' +
    '<div class="fs-row"><div class="fs-count">' + ring + '<div><b>' + (m.late ? 'Now' : m.upcoming ? (mins >= 60 ? Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm' : mins + 'm') : 'Now') + '</b><small>' + (m.late ? 'planned for ' + fuelHM(m.planT) : m.upcoming ? 'to gym at ' + fuelHM(m.T) : 'gym at ' + fuelHM(m.T)) + '</small></div></div>' +
    '<div class="fs-tank">' + (m.v === 2 ? rdDial(m, 'sm') : '<div class="fg-dial">' + fuelGaugeSVG(m.score) + '<div class="fg-n"><b style="color:' + fuelCol(m.score) + '">' + m.score + '</b><small>' + esc(m.word) + '</small></div></div>') + '</div></div>' +
    '<p class="fs-adv">' + fuelAdvice(m) + '</p>' +
    (ideas.length ? '<div class="fs-lab">Log it in one tap</div><div class="fs-ideas">' + ideas.map((x, i) => '<button data-fsi="' + i + '"><b>' + esc(x.name) + '</b><small>' + Math.round(x.c) + ' g carbs</small></button>').join('') + '</div>' : '') +
    '<div class="fs-btns"><button class="fs-more" id="fs-more">Lifts &amp; drags</button><button class="fs-ok" id="fs-ok">Got it</button></div></div>';
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('on'));
  try{ sfx('protein'); buzz(); }catch(e){}
  const close = () => { el.classList.remove('on'); setTimeout(() => el.remove(), 380); };
  el.querySelector('.fs-back').onclick = close; el.querySelector('.fs-x').onclick = close; el.querySelector('#fs-ok').onclick = close;
  el.querySelector('#fs-more').onclick = () => { close(); setTimeout(() => fuelOpen(ds, 'fuel'), 300); };
  el.querySelectorAll('[data-fsi]').forEach(b => b.onclick = () => { const x = ideas[Number(b.dataset.fsi)]; if(!x) return;
    const e = Object.assign({}, x.e, {meal: 'Snack', at: Date.now()}); delete e.id; delete e.upd; delete e.eat;
    try{ const es = loadEntries(new Date()); es.push(e); saveEntries(new Date(), es); CS.flushNow && CS.flushNow(); sfx('food'); buzz(); }catch(err){}
    b.classList.add('done'); b.querySelector('small').textContent = 'Logged ✓'; b.disabled = true;
    try{ renderDay(); }catch(err){} });
}
