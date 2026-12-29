/* ---------- v200: Week Lock - your gym days for the week, and HQ follows ----------
   Bailey: a dynamic schedule. Each week he plans his sessions around what's on (on Week
   wrapped, or any time in Train), and moves them when things pop up.

   Saved: `coachplan:weeks` = {"<Monday YYYY-MM-DD>": {days: {"YYYY-MM-DD": "HH:MM" | ""},
          skip: ["YYYY-MM-DD"], set: <ms>, by?: "<trainer name>", hush?: 1}}
     days: planned sessions ("" = no time set; the gauge then assumes 17:00)
     skip: planned days you chose to skip after missing them (not counted as missed)
     hush: you dismissed the "plan your week" nudge for that week
   A workout on an unplanned day still counts. Nothing else changes when you plan.

   HQ: COACH writes `coach-plan.json` to the private HQ-sync repo with the same GitHub key
   (Bailey gave it access, 14 Dec 2026): {weeks: {<mon>: {days}}, done: [dates trained, last
   35 days], habit: "Gym", at}. HQ reads it: the Gym habit is due only on planned days in a
   planned week, and ticks itself on days you trained. Written after a plan change and
   v234: a week can also say which routine is on which day: `rt: {"YYYY-MM-DD": "<routine id>"}` (optional; older weeks have none).
   With Bailey's four program routines, a week should hold exactly those four, once each. Anything else shows "Needs fixing" and is
   never fixed for him.
   after a workout; the last copy sent is remembered in `coachmusesync-hq` (never synced).
   ---------------------------------------------------------------------------------------- */
const PLAN_KEY = 'coachplan:weeks';
const PLAN_HQ = {api: 'https://api.github.com/repos/baileywalsh-maker/HQ-sync/contents/coach-plan.json', key: 'coachmusesync-hq', msg: '', busy: false};
function planAll(){ try{ return JSON.parse(CS.getItem(PLAN_KEY)) || {}; }catch(e){ return {}; } }
function planMon(d){ d = asDate(d); return ymd(addDays(d, -((d.getDay() + 6) % 7))); }
function planWeek(mon){ const w = planAll()[mon]; return w && w.days ? w : null; }
function planDays(mon){ const w = planWeek(mon); return w ? Object.keys(w.days).sort() : []; }
function planCount(mon){ return planDays(mon).length; }
function planTimeFor(ds){ const w = planWeek(planMon(ds)); return w && Object.prototype.hasOwnProperty.call(w.days, ds) ? (w.days[ds] || '') : null; }
function planSave(mon, days, extra){
  const all = planAll(), w = Object.assign({skip: []}, all[mon] || {}, extra || {});
  w.days = {}; Object.keys(days || {}).sort().forEach(k => { if(planMon(k) === mon) w.days[k] = /^\d\d:\d\d$/.test(days[k]) ? days[k] : ''; });
  const rtKeep = {}; Object.keys(w.rt || {}).forEach(k => { if(Object.prototype.hasOwnProperty.call(w.days, k) && w.rt[k]) rtKeep[k] = w.rt[k]; });
  if(Object.keys(rtKeep).length) w.rt = rtKeep; else delete w.rt;
  w.set = Date.now(); if(!(extra && extra.by)) delete w.by;
  all[mon] = w;
  // keep a year
  const cut = planMon(addDays(new Date(), -364)); Object.keys(all).forEach(k => { if(k < cut) delete all[k]; });
  lsSet(PLAN_KEY, JSON.stringify(all));
  try{ dataEpoch++; scoreEpoch++; }catch(e){}
  planPushHQ();
}
function planTrained(ds){ try{ return trIdx().some(x => x.d === ds); }catch(e){ return false; } }
const PLAN_DN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const planDayName = ds => PLAN_DN[(asDate(ds).getDay() + 6) % 7];
function planSummary(mon){
  const d = planDays(mon), w = planWeek(mon);
  return d.length ? d.map(x => planDayName(x) + (planRtName(w.rt && w.rt[x]) ? ' ' + planRtName(w.rt[x]) : '') + (w.days[x] ? ' ' + w.days[x] : '')).join(' · ') : 'Nothing planned';
}
/* v234: which routine on which day */
const PLAN_PROG = ['p1-upper1', 'p1-lower1', 'p1-upper2', 'p1-lower2'];
function planRts(){ const all = trJSON(TR_RT, []); return PLAN_PROG.map(id => all.find(r => r && r.id === id)).filter(Boolean); }
function planRtName(id){ if(!id) return ''; const r = trJSON(TR_RT, []).find(x => x && x.id === id); return r ? r.name : ''; }
// What is wrong with a plan (days + routines)? [] = fine. Nothing is ever changed for him.
function planProblems(days, rt){
  const rts = planRts(), ds = Object.keys(days || {}).sort(); rt = rt || {};
  if(!rts.length || !ds.length) return [];
  const out = [], used = {};
  if(ds.length !== rts.length) out.push(ds.length + ' day' + (ds.length === 1 ? '' : 's') + ' planned, but this week has ' + rts.length + ' sessions');
  ds.forEach(d => { const id = rt[d]; if(!id || !rts.some(r => r.id === id)) out.push(planDayName(d) + ' has no session'); else used[id] = (used[id] || 0) + 1; });
  rts.forEach(r => { if(!used[r.id]) out.push(r.name + ' isn\'t planned'); else if(used[r.id] > 1) out.push(r.name + ' is on ' + used[r.id] + ' days'); });
  return out;
}
function planCheck(mon){ const w = planWeek(mon); return w ? planProblems(w.days, w.rt) : []; }

/* ---- HQ ---- */
async function planPushHQ(){
  let token = null; try{ token = museSyncToken(); }catch(e){}
  if(!token || PLAN_HQ.busy) return;
  const all = planAll(), weeks = {}, cut = planMon(addDays(new Date(), -35));
  Object.keys(all).forEach(k => { if(k >= cut && all[k].days) weeks[k] = {days: all[k].days, skip: all[k].skip || []}; if(all[k].rt){ const ss = {}; Object.keys(all[k].rt).forEach(d => { const nm = planRtName(all[k].rt[d]); if(nm) ss[d] = nm; }); if(Object.keys(ss).length) weeks[k].sessions = ss; } });
  try{ const m0 = planMon(new Date()); [m0, ymd(addDays(parseYMD(m0), 7))].forEach(k => { if(weeks[k]) return; const w = planWeek(k); if(w && Object.keys(w.days).length) weeks[k] = {days: w.days, skip: []}; });
    if(weeks[m0]){ const fr = wkRead(m0).freed; if(fr.length){ weeks[m0].days = Object.assign({}, weeks[m0].days); fr.forEach(d => { delete weeks[m0].days[d]; }); } } }catch(e){}
  const from = ymd(addDays(new Date(), -35)), done = [];
  try{ trIdx().forEach(x => { if(x.d >= from && done.indexOf(x.d) < 0) done.push(x.d); }); }catch(e){}
  const body = {note: 'Written by COACH. Gym days Bailey planned, and days he trained. HQ reads this; edits here are replaced.', habit: 'Gym', weeks, done: done.sort()};
  const sig = JSON.stringify(body);
  if(CS.getItem(PLAN_HQ.key) === sig) return;
  PLAN_HQ.busy = true;
  try{
    const H = {'Authorization': 'Bearer ' + token, 'Accept': 'application/vnd.github+json'};
    for(let tries = 0; tries < 3; tries++){
      const g = await fetch(PLAN_HQ.api + '?t=' + Date.now(), {headers: H, cache: 'no-store'});
      if(g.status === 401 || g.status === 403) throw new Error('Your GitHub key can\'t open HQ-sync');
      const sha = g.ok ? (await g.json()).sha : undefined;
      const put = await fetch(PLAN_HQ.api, {method: 'PUT', headers: Object.assign({'Content-Type': 'application/json'}, H),
        body: JSON.stringify({message: 'COACH training plan', content: museSyncB64(JSON.stringify(Object.assign({at: new Date().toISOString()}, body), null, 1) + '\n'), sha})});
      if(put.status === 409 || put.status === 422) continue;
      if(put.status === 404 || put.status === 403) throw new Error('Your GitHub key can\'t open HQ-sync. Add it to the key on GitHub.');
      if(!put.ok) throw new Error('GitHub said ' + put.status);
      lsSet(PLAN_HQ.key, sig); PLAN_HQ.msg = ''; break;
    }
  }catch(e){ PLAN_HQ.msg = e.message || 'offline'; }
  PLAN_HQ.busy = false;
}

/* ---- the planner (Train, Week wrapped, Home nudge) ---- */
let PLAN_ED = null;
function planOpen(mon){
  mon = mon || planMon(new Date());
  const w = planWeek(mon);
  PLAN_ED = {mon, days: Object.assign({}, w ? w.days : {}), rt: Object.assign({}, w && w.rt || {})};
  planDraw();
  if(!document.getElementById('tr-fin-backdrop').classList.contains('open')) openSheet('tr-fin-backdrop');
}
function planDraw(){
  const body = document.getElementById('tr-fin-body'); if(!body || !PLAN_ED) return;
  const E = PLAN_ED, thisMon = planMon(new Date()), nextMon = ymd(addDays(parseYMD(thisMon), 7)), today = todayYMD();
  const n = Object.keys(E.days).length, RTS = planRts(); E.rt = E.rt || {};
  let h = '<div class="pl-page"><div class="fg-ph"><span class="fu-ic pl">' + PLAN_I.cal + '</span><div><div class="tr-fin-t">Plan your week</div><div class="tr-mini">Pick your gym days. Change them any time.</div></div></div>';
  h += '<div class="pl-seg"><button data-plw="' + thisMon + '" class="' + (E.mon === thisMon ? 'on' : '') + '">This week</button><button data-plw="' + nextMon + '" class="' + (E.mon === nextMon ? 'on' : '') + '">Next week</button></div>';
  h += '<div class="pl-days">';
  for(let i = 0; i < 7; i++){
    const ds = ymd(addDays(parseYMD(E.mon), i)), on = Object.prototype.hasOwnProperty.call(E.days, ds), past = ds < today, done = planTrained(ds);
    h += '<div class="pl-d' + (on ? ' on' : '') + (past ? ' past' : '') + (done ? ' done' : '') + '"><button class="pl-tg" data-pld="' + ds + '"' + (past && !on ? ' disabled' : '') + '><b>' + PLAN_DN[i] + '</b><small>' + asDate(ds).getDate() + '</small><i>' + (done ? PLAN_I.tick : on ? PLAN_I.bolt : '') + '</i></button>' +
      (on ? '<label class="pl-tm"><span>Time</span><input type="time" data-plt="' + ds + '" value="' + (E.days[ds] || '') + '"></label>' + (RTS.length ? '<label class="pl-tm pl-rt"><span>Session</span><select data-plr="' + ds + '"><option value="">Pick one</option>' + RTS.map(r => '<option value="' + r.id + '"' + (E.rt[ds] === r.id ? ' selected' : '') + '>' + esc(r.name) + '</option>').join('') + '</select></label>' : '') : '<span class="pl-rest">' + (done ? 'Trained' : past ? '' : 'Rest') + '</span>') + '</div>';
  }
  h += '</div><div class="pl-sum"><b>' + n + '</b> session' + (n === 1 ? '' : 's') + (n ? '. Your Fuel Gauge works to these times.' : '. Tap a day to plan it.') + '</div>';
  const bad = planProblems(E.days, E.rt);
  if(bad.length) h += '<div class="pl-fix"><b>Needs fixing</b><span>' + bad.map(esc).join('. ') + '.</span></div>';
  let tk = null; try{ tk = museSyncToken(); }catch(e){}
  h += '<div class="pl-hq ' + (PLAN_HQ.msg ? 'err' : tk ? 'ok' : '') + '">' + PLAN_I.link + '<span>' + (PLAN_HQ.msg ? 'HQ: ' + esc(PLAN_HQ.msg) : tk ? 'HQ\'s Gym habit follows this plan' : 'Add your GitHub key in Settings → Sync to link HQ') + '</span></div>';
  h += '<button class="save-btn" id="pl-save">Save plan</button></div>';
  body.innerHTML = h;
  body.querySelectorAll('[data-plw]').forEach(b => b.onclick = () => { const w = planWeek(b.dataset.plw); PLAN_ED = {mon: b.dataset.plw, days: Object.assign({}, w ? w.days : {}), rt: Object.assign({}, w && w.rt || {})}; try{ tick(); }catch(e){} planDraw(); });
  body.querySelectorAll('[data-pld]').forEach(b => b.onclick = () => { const ds = b.dataset.pld; try{ tick(); }catch(e){}
    if(Object.prototype.hasOwnProperty.call(E.days, ds)){ delete E.days[ds]; delete E.rt[ds]; } else { const prev = Object.keys(E.days).map(k => E.days[k]).filter(Boolean).pop(); E.days[ds] = prev || ''; const free = RTS.find(r => Object.keys(E.rt).every(k => E.rt[k] !== r.id)); if(free) E.rt[ds] = free.id; }
    planDraw(); });
  body.querySelectorAll('[data-plt]').forEach(i => i.onchange = () => { E.days[i.dataset.plt] = i.value || ''; });
  body.querySelectorAll('[data-plr]').forEach(i => i.onchange = () => { if(i.value) E.rt[i.dataset.plr] = i.value; else delete E.rt[i.dataset.plr]; planDraw(); });
  body.querySelector('#pl-save').onclick = () => {
    planSave(E.mon, E.days, {rt: E.rt}); try{ sfx('food'); buzz(); }catch(e){}
    closeSheet('tr-fin-backdrop'); PLAN_ED = null;
    try{ trRefresh(); }catch(e){} try{ renderDay(); }catch(e){}
  };
}
const PLAN_I = {
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/></svg>',
  tick: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg>',
  bolt: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>'
};

/* ---- Train: the This week card shows the plan ---- */
function planDecorateTrain(box){
  const card = box && box.querySelector('.tx-week'); if(!card) return;
  const mon = planMon(new Date()), w = planWeek(mon), n = planCount(mon);
  card.querySelectorAll('.tr-wk .d').forEach((el, i) => {
    const ds = ymd(addDays(parseYMD(mon), i));
    if(w && Object.prototype.hasOwnProperty.call(w.days, ds)){ el.classList.add('pl-on'); if(w.days[ds]) el.setAttribute('data-time', w.days[ds]); }
  });
  const head = card.previousElementSibling, small = head && head.querySelector('.tr-sh-r');
  if(small && n){ const done = trIdx().filter(x => x.d >= mon && x.d <= ymd(addDays(parseYMD(mon), 6))).length; small.textContent = done + ' of ' + n + ' planned' + (done >= n ? ' · done' : ''); }
  if(!card.querySelector('.pl-row')){
    card.insertAdjacentHTML('beforeend', '<button class="pl-row" id="pl-open"><span class="pl-ic">' + PLAN_I.cal + '</span><span><b>' + (n ? 'Your plan' : 'Plan your week') + '</b><small>' + esc(n ? planSummary(mon) : 'Pick your gym days and times') + '</small></span><em>' + (n ? 'Edit' : 'Plan') + '</em></button>');
    if(n && planCheck(mon).length){ const sm = card.querySelector('#pl-open small'); if(sm){ sm.insertAdjacentHTML('beforeend', ' <i class="pl-badfix">Needs fixing</i>'); } }
    card.querySelector('#pl-open').onclick = () => { try{ tick(); }catch(e){} planOpen(mon); };
  }
}

/* ---- Home: a planned day that went by, or a week with no plan ---- */
function planRenderHome(){
  const day = document.getElementById('view-day'); if(!day) return;
  let box = document.getElementById('pl-card');
  const today = todayYMD(); let html = '';
  if(ymd(currentDate) === today){
    const mon = planMon(new Date()), w = planWeek(mon), dow = (new Date().getDay() + 6) % 7;
    const missed = w ? planDays(mon).filter(ds => ds < today && !planTrained(ds) && (w.skip || []).indexOf(ds) < 0) : [];
    if(missed.length){
      const ds = missed[0], free = []; for(let i = dow; i < 7; i++){ const x = ymd(addDays(parseYMD(mon), i)); if(!Object.prototype.hasOwnProperty.call(w.days, x)) free.push(x); }
      html = '<div class="pl-h"><span class="pl-ic">' + PLAN_I.cal + '</span><b>' + planDayName(ds) + '\'s session didn\'t happen<small>Move it? It won\'t count as missed.</small></b></div><div class="pl-chips">' +
        free.slice(0, 4).map(x => '<button data-plmv="' + ds + '|' + x + '">' + (x === today ? 'Today' : planDayName(x)) + '</button>').join('') + '<button class="sk" data-plsk="' + ds + '">Skip it</button></div>';
    } else {
      const sunday = dow === 6, target = sunday ? ymd(addDays(parseYMD(mon), 7)) : dow <= 1 ? mon : null, tw = target ? planAll()[target] : null;
      if(target && !planCount(target) && !(tw && tw.hush))
        html = '<div class="pl-h"><span class="pl-ic">' + PLAN_I.cal + '</span><b>Plan ' + (sunday ? 'next' : 'this') + ' week\'s training<small>Pick your gym days. HQ and your Fuel Gauge follow.</small></b></div><div class="pl-chips"><button class="go" data-plgo="' + target + '">Plan it</button><button class="sk" data-plhush="' + target + '">Not now</button></div>';
    }
  }
  if(!html){ if(box) box.remove(); return; }
  if(!box){ box = document.createElement('div'); box.id = 'pl-card'; box.className = 'pl-card'; const ref = document.getElementById('fg-card') || document.getElementById('c2-week'); day.insertBefore(box, ref ? ref.nextSibling : day.firstChild); }
  if(box.innerHTML === html) return;
  box.innerHTML = html;
  box.querySelectorAll('[data-plmv]').forEach(b => b.onclick = () => { const [from, to] = b.dataset.plmv.split('|'), mon = planMon(from), w = planWeek(mon), days = Object.assign({}, w.days);
    days[to] = days[from] || ''; delete days[from]; const rt = Object.assign({}, w.rt || {}); if(rt[from]){ rt[to] = rt[from]; delete rt[from]; } try{ tick(); sfx('food'); }catch(e){} planSave(mon, days, {rt}); try{ renderDay(); trRefresh(); }catch(e){} });
  box.querySelectorAll('[data-plsk]').forEach(b => b.onclick = () => { const ds = b.dataset.plsk, mon = planMon(ds), w = planWeek(mon);
    planSave(mon, w.days, {skip: (w.skip || []).concat([ds])}); try{ tick(); renderDay(); }catch(e){} });
  box.querySelectorAll('[data-plgo]').forEach(b => b.onclick = () => { try{ tick(); }catch(e){} planOpen(b.dataset.plgo); });
  box.querySelectorAll('[data-plhush]').forEach(b => b.onclick = () => { const all = planAll(), k = b.dataset.plhush; all[k] = Object.assign({days: {}, skip: []}, all[k] || {}, {hush: 1}); lsSet(PLAN_KEY, JSON.stringify(all)); box.remove(); });
}

/* ---- the trainer: sees the plan, and (when allowed) can change it and the fat/carb split ---- */
function planForTrainer(){
  const mon = planMon(new Date()), out = {};
  [mon, ymd(addDays(parseYMD(mon), 7))].forEach(k => { const w = planWeek(k); out[k] = {days: w ? w.days : {}, skip: w ? (w.skip || []) : [], by: w && w.by || null}; });
  return out;
}
function ptPlanHTML(s, V){
  const P = s && s.plan; if(!P) return '';
  const mons = Object.keys(P).sort(), E = V.edit;
  let h = '<div class="pt-sh"><h2>Training plan</h2><span>' + (E ? 'tap a day to change it' : 'their gym days') + '</span></div><div class="pt-card pt-plan">';
  mons.forEach((mon, wi) => {
    h += '<div class="pt-plw"><small>' + (wi ? 'Next week' : 'This week') + '</small><div class="pt-pld">';
    for(let i = 0; i < 7; i++){ const ds = ymd(addDays(parseYMD(mon), i)), on = Object.prototype.hasOwnProperty.call(P[mon].days, ds), done = (s.workouts || []).some(w => w.d === ds);
      h += '<button class="' + (on ? 'on' : '') + (done ? ' done' : '') + '"' + (E ? ' data-ptpl="' + mon + '|' + ds + '"' : ' disabled') + '><b>' + PLAN_DN[i].charAt(0) + '</b><small>' + (on && P[mon].days[ds] ? P[mon].days[ds] : asDate(ds).getDate()) + '</small></button>'; }
    h += '</div></div>';
  });
  const fg = s.fuelToday;
  if(fg) h += '<div class="pt-fg"><span>Fuel Gauge today</span><b style="color:' + fuelCol(fg.score) + '">' + fg.score + '</b><small>' + esc(fg.word) + '</small></div>';
  if(E && s.targets){ const T = s.targets;
    h += '<div class="pt-mac"><span>Fat target</span><button data-ptfat="-5">−5</button><b id="pt-fatv" data-v="' + Math.round(T.fat) + '">' + Math.round(T.fat) + ' g</b><button data-ptfat="5">+5</button><button class="p" id="pt-fatgo">Send</button></div>' +
      '<p class="pt-sub" id="pt-carbv">Carbs fill the rest: ' + Math.max(0, Math.round((T.kcal - T.protein * 4 - T.fat * 9) / 4)) + ' g. Calories and protein stay the same.</p>'; }
  return h + '</div>';
}
function ptPlanWire(el, t){
  const s = PT.view && PT.view.s; if(!s) return;
  el.querySelectorAll('[data-ptpl]').forEach(b => b.onclick = async () => {
    const [mon, ds] = b.dataset.ptpl.split('|'), days = Object.assign({}, (s.plan[mon] || {days: {}}).days);
    if(Object.prototype.hasOwnProperty.call(days, ds)) delete days[ds]; else days[ds] = '';
    s.plan[mon].days = days; b.classList.toggle('on');
    try{ await ptChange(t, {op: 'plan', d: mon, days}); ptToast('Sent: training plan'); }catch(e){ ptToast('Not sent: ' + e.message); }
  });
  const v = el.querySelector('#pt-fatv');
  el.querySelectorAll('[data-ptfat]').forEach(b => b.onclick = () => { const T = s.targets, f = Math.max(30, Math.min(200, Number(v.dataset.v) + Number(b.dataset.ptfat)));
    v.dataset.v = f; v.textContent = f + ' g'; el.querySelector('#pt-carbv').textContent = 'Carbs fill the rest: ' + Math.max(0, Math.round((T.kcal - T.protein * 4 - f * 9) / 4)) + ' g. Calories and protein stay the same.'; });
  const go = el.querySelector('#pt-fatgo');
  if(go) go.onclick = async () => { try{ await ptChange(t, {op: 'macros', d: todayYMD(), fat: Number(v.dataset.v)}); ptToast('Sent: fat ' + v.dataset.v + ' g'); }catch(e){ ptToast('Not sent: ' + e.message); } };
}

/* ---- hooks ---- */
(function(){
  const rw = trRenderWorkout;
  trRenderWorkout = function(box){ const r = rw.apply(this, arguments); try{ if(!trActive()) planDecorateTrain(box); }catch(e){} return r; };
  const rd = renderDay;
  renderDay = function(){ const r = rd.apply(this, arguments); try{ planRenderHome(); }catch(e){} return r; };
  const fs = trFinishSave;
  trFinishSave = function(){ const r = fs.apply(this, arguments); try{ setTimeout(planPushHQ, 1500); }catch(e){} return r; };
  // Week wrapped: next week's plan, right where the week is looked back on.
  const dp = dePeriod;
  dePeriod = function(monthly){ const r = dp.apply(this, arguments); if(monthly) return r;
    try{ const box = document.getElementById('ln-in'), at = box && box.querySelector('#de-export, #de-old'); if(!at) return r;
      const next = ymd(addDays(parseYMD(planMon(new Date())), 7)), n = planCount(next);
      at.insertAdjacentHTML('beforebegin', '<div class="ln-card ln-rise pl-wrap" style="--d:9"><div class="ln-lab">Next week\'s training<span>' + (n ? n + ' planned' : 'not planned yet') + '</span></div>' +
        '<p class="de-p">' + esc(n ? planSummary(next) : 'Plan your gym days around what\'s on. You can move them any time.') + '</p><button class="pl-btn" id="pl-wrapgo">' + PLAN_I.cal + (n ? 'Change the plan' : 'Plan next week') + '</button></div>');
      document.getElementById('pl-wrapgo').onclick = () => { try{ tick(); lnClose('train'); }catch(e){} setTimeout(() => planOpen(next), 300); };
    }catch(e){}
    return r; };
  // Trainer: the plan and today's gauge go in the copy they see; their changes are applied here.
  const sn = ptSnapshot;
  ptSnapshot = function(){ const s = sn.apply(this, arguments);
    try{ s.plan = planForTrainer(); }catch(e){}
    try{ const m = fuelModel(todayYMD()); if(m) s.fuelToday = {score: m.score, word: m.word}; }catch(e){}
    return s; };
  const ap = ptApply;
  ptApply = function(queue){
    const mine = (queue || []).filter(c => c.op === 'plan' || c.op === 'macros'), rest = (queue || []).filter(c => mine.indexOf(c) < 0);
    const done = ap.call(this, rest), log = ptJ(PT_CH, []);
    mine.forEach(c => { const who = String(c.by || 'Your trainer').slice(0, 40);
      try{
        if(c.op === 'plan' && c.days && /^\d{4}-\d{2}-\d{2}$/.test(c.d)){ const w = planWeek(c.d), days = {};
          Object.keys(c.days).forEach(k => { days[k] = (w && w.days[k]) || (/^\d\d:\d\d$/.test(c.days[k]) ? c.days[k] : ''); });
          planSave(c.d, days, {by: who}); log.push({t: 'plan', txt: planSummary(c.d), d: c.d, by: who, at: c.at}); }
        if(c.op === 'macros'){ const fat = Math.round(Number(c.fat)); if(fat >= 30 && fat <= 200){
          const T = Object.assign({}, targets), carbs = Math.max(0, Math.round((T.kcal - T.protein * 4 - fat * 9) / 4));
          setTargets(Object.assign(T, {fat, carbs}), 'manual', 'Fat and carbs set by ' + who + ' (your trainer)');
          log.push({t: 'macros', fat, carbs, d: c.d, by: who, at: c.at}); } }
      }catch(e){}
      done.push(c.id); });
    if(mine.length){ lsSet(PT_CH, JSON.stringify(log.slice(-30))); try{ renderDay(); }catch(e){} }
    return done;
  };
  const po = ptOver;
  ptOver = function(s, V){ return po.apply(this, arguments) + ptPlanHTML(s, V); };
  const pd = ptDash;
  ptDash = function(el, t){ const r = pd.apply(this, arguments); try{ if(PTV.tab === 'over') ptPlanWire(el, t); }catch(e){} return r; };
  setTimeout(() => { try{ planPushHQ(); }catch(e){} }, 6000);
})();
