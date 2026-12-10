/* ---------- v184: personal trainer sharing (one client, one trainer) ----------
   The client (Bailey) makes a code in Settings > Your trainer. The trainer opens COACH,
   taps "I'm a personal trainer", types the code and their name; the client is asked
   to allow them. From then on the client's phone sends a read-only snapshot (last 35
   days of food, water, scores, weight and the last 15 workouts) to a small Cloudflare
   Worker (share-worker/), and the trainer's COACH shows it live. Trainers write notes;
   the client sees them on Home (Got it / Reply). Stop sharing deletes the copy.
   Keys:
     coachptkey:me       {code, key}        client secret: never synced or backed up
     coachptkey:trainer  {code, key, name}  trainer secret: never synced or backed up
     coachpt:role        'trainer' on a trainer's phone (else absent)
     coachpt:notes       the notes as last seen, so Muse can read them (synced)
     coachpt:state       {trainer, pending, at} as last seen (synced) */
const PT_URL = (window.__PT_URL || 'https://coach-share.bailey-walsh.workers.dev').replace(/\/$/, '');
const PT_ME = 'coachptkey:me', PT_TR = 'coachptkey:trainer', PT_ROLE = 'coachpt:role', PT_NOTES = 'coachpt:notes', PT_STATE = 'coachpt:state';
const PT = {state: null, snapHash: '', snapT: 0, timer: 0, busy: false, view: null};
function ptJ(k, d){ // hoisted: safe to call before this part runs
  try{ const v = JSON.parse(CS.getItem(k)); return v == null ? d : v; }catch(e){ return d; } }
function ptKey(){ const a = new Uint8Array(32); crypto.getRandomValues(a); return [...a].map(x => x.toString(16).padStart(2, '0')).join(''); }
async function ptPost(path, body){
  const r = await fetch(PT_URL + path, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
  let j = {}; try{ j = await r.json(); }catch(e){}
  if(!r.ok && !j.status) throw new Error(j.error || ('HTTP ' + r.status));
  return j;
}
function ptAgo(t){ if(!t) return ''; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; }

/* ================= the client (the person being coached) ================= */
async function ptRegister(){
  let me = ptJ(PT_ME, null);
  if(!me || !me.key) me = {key: ptKey()};
  const r = await ptPost('/client/register', {key: me.key, code: me.code});
  me.code = r.code; CS.setItem(PT_ME, JSON.stringify(me));
  return me;
}
async function ptRefresh(){
  const me = ptJ(PT_ME, null); if(!me || !me.code || PT.busy) return null;
  PT.busy = true;
  try{
    const st = await ptPost('/client/state', {code: me.code, key: me.key});
    PT.state = st;
    lsSet(PT_STATE, JSON.stringify({trainer: st.trainer, pending: st.pending, at: Date.now()}));
    const notes = st.notes || []; if(JSON.stringify(notes) !== CS.getItem(PT_NOTES)) lsSet(PT_NOTES, JSON.stringify(notes));
    if(st.trainer) await ptSendSnap(false);
  }catch(e){ PT.err = e.message; }
  PT.busy = false;
  ptRenderHome(); ptRenderSettings();
  return PT.state;
}
// What the trainer sees. Read-only figures worked out by the app; no secrets, no settings.
function ptSnapshot(){
  const today = new Date(), p = loadProfile(), days = [];
  for(let i = 34; i >= 0; i--){
    const d = addDays(today, -i), es = loadEntries(d); if(!es.length && i > 0) continue;
    let v = null, sc = null; try{ v = dayVerdict(ymd(d)); }catch(e){} try{ sc = dayScoreParts(d).score; }catch(e){}
    const sum = k => Math.round(es.filter(e => !e.supp).reduce((n, e) => n + (Number(e[k]) || 0), 0));
    let done = false, train = false; try{ done = isDayComplete(ymd(d)); }catch(e){} try{ train = isTrainingDay(d); }catch(e){}
    days.push({d: ymd(d), kcal: sum('kcal'), p: sum('protein'), c: sum('carbs'), f: sum('fat'), score: sc, tone: v ? v.tone : 'none', done, train,
      water: waterMl(d), wgoal: waterGoalMl(d), t: v && v.targets ? {kcal: v.targets.kcal, protein: v.targets.protein} : null,
      foods: es.map(e => ({n: String(e.name || '').slice(0, 60), g: e.grams ? Math.round(e.grams) : null, k: Math.round(e.kcal || 0), m: e.meal || '', s: e.supp ? 1 : 0}))});
  }
  let wos = []; try{ wos = trIdx().slice(-15).map(x => { const w = trLoadW(x.id); if(!w) return null;
    return {d: w.d, name: w.name, mins: Math.round(((w.end || 0) - (w.start || 0)) / 60000), energy: w.energy || null,
      ex: w.ex.map(e => ({n: e.n, sets: e.sets.filter(s => s.done).map(s => [s.kg == null ? null : s.kg, s.reps == null ? null : s.reps])})),
      fuel: w.fuel ? {items: (w.fuel.items || []).map(i => i.name), ago: w.fuel.ago, none: !!w.fuel.none} : null}; }).filter(Boolean); }catch(e){}
  return {v: 1, at: Date.now(), name: p.name || 'Your client', goal: p.goal || null, targets: {kcal: targets.kcal, protein: targets.protein, carbs: targets.carbs, fat: targets.fat},
    days, weight: loadWeightLog().slice(-90).map(x => ({d: x.date, kg: x.kg})), workouts: wos};
}
async function ptSendSnap(force){
  const me = ptJ(PT_ME, null); if(!me || !me.code) return;
  const snap = ptSnapshot(), body = JSON.stringify(Object.assign({}, snap, {at: 0}));
  if(!force && body === PT.snapHash) return;
  await ptPost('/client/snapshot', {code: me.code, key: me.key, data: JSON.stringify(snap)});
  PT.snapHash = body; PT.snapT = Date.now();
}
// After a change: send a fresh copy within 20 s (only while a trainer is connected).
function ptSoon(){
  const st = ptJ(PT_STATE, {}); if(!st.trainer || ptJ(PT_ROLE, '') === 'trainer') return;
  clearTimeout(PT.timer); PT.timer = setTimeout(() => { ptSendSnap(false).catch(() => {}); }, 20000);
}
function ptNotesUnread(){ return ptJ(PT_NOTES, []).filter(n => n.from === 'trainer' && !n.read && !(ptJ('coachpt:seen', []).includes(n.id))); }
// The card at the top of Today: a trainer waiting to be allowed, or their newest note.
function ptRenderHome(){
  const day = document.getElementById('view-day'); if(!day) return;
  let box = document.getElementById('pt-card');
  const st = PT.state || ptJ(PT_STATE, {}), unread = ptNotesUnread();
  if(!st.pending && !unread.length){ if(box) box.remove(); return; }
  if(!box){ box = document.createElement('div'); box.id = 'pt-card'; const wk = document.getElementById('c2-week'); day.insertBefore(box, wk ? wk.nextSibling : day.firstChild); }
  const ini = n => esc(String(n || 'T').trim().charAt(0).toUpperCase());
  if(st.pending){
    box.className = 'pt-note pend';
    box.innerHTML = '<div class="pt-nh"><i>' + ini(st.pending.name) + '</i><b>' + esc(st.pending.name) + ' wants to see your COACH<small>View only. They can send you notes.</small></b></div>' +
      '<div class="pt-nb"><button data-pt="no">Decline</button><button class="p" data-pt="yes">Allow</button></div>';
  } else {
    const n = unread[unread.length - 1], name = (st.trainer && st.trainer.name) || 'Your trainer';
    box.className = 'pt-note';
    box.innerHTML = '<div class="pt-nh"><i>' + ini(name) + '</i><b>Note from ' + esc(name) + '<small>your trainer · ' + ptAgo(n.at) + (unread.length > 1 ? ' · ' + unread.length + ' new' : '') + '</small></b></div>' +
      '<p>' + esc(n.text) + '</p><div class="pt-nb"><button data-pt="reply">Reply</button><button class="p" data-pt="got">Got it</button></div>';
  }
  box.querySelectorAll('[data-pt]').forEach(b => b.onclick = async () => {
    const a = b.dataset.pt, me = ptJ(PT_ME, null); try{ tick(); }catch(e){}
    if(a === 'yes' || a === 'no'){ b.textContent = '…'; try{ await ptPost('/client/answer', {code: me.code, key: me.key, allow: a === 'yes'}); if(a === 'yes'){ try{ sfx('protein'); }catch(e){} } }catch(e){ b.textContent = 'Try again'; return; } return ptRefresh(); }
    if(a === 'got'){ const ids = unread.map(x => x.id); lsSet('coachpt:seen', JSON.stringify(ptJ('coachpt:seen', []).concat(ids).slice(-300)));
      box.style.transition = 'opacity .3s, transform .45s cubic-bezier(.2,.9,.25,1.05)'; box.style.opacity = '0'; box.style.transform = 'scale(.96)';
      setTimeout(ptRenderHome, 320); ptPost('/client/read', {code: me.code, key: me.key, ids}).then(ptRefresh).catch(() => {}); return; }
    if(a === 'reply') ptReply();
  });
}
// Reply opens a box right in the card.
function ptReply(){
  const box = document.getElementById('pt-card'); if(!box || box.querySelector('.pt-rep')) return;
  const nb = box.querySelector('.pt-nb');
  const r = document.createElement('div'); r.className = 'pt-rep';
  r.innerHTML = '<textarea rows="2" placeholder="Write a reply…"></textarea><div class="pt-nb"><button data-r="x">Cancel</button><button class="p" data-r="send">Send</button></div>';
  nb.replaceWith(r); const ta = r.querySelector('textarea'); ta.focus();
  r.querySelector('[data-r=x]').onclick = () => ptRenderHome();
  r.querySelector('[data-r=send]').onclick = async () => {
    const t = ta.value.trim(); if(!t) return; const me = ptJ(PT_ME, null), b = r.querySelector('[data-r=send]'); b.textContent = 'Sending…';
    try{ await ptPost('/client/note', {code: me.code, key: me.key, text: t}); try{ sfx('food'); }catch(e){} b.textContent = 'Sent ✓'; setTimeout(ptRefresh, 600); }
    catch(e){ b.textContent = 'Try again'; }
  };
}
// Settings > Your trainer.
function ptRenderSettings(){
  const box = document.getElementById('pt-box'); if(!box) return;
  const me = ptJ(PT_ME, null), st = PT.state || ptJ(PT_STATE, {});
  let h = '';
  if(!me || !me.code){
    h = '<p class="st-note">Let one personal trainer see your food, water, weight and workouts (view only). They can send you notes.</p>' +
      '<input class="pt-in" id="pt-myname" placeholder="Your first name (what your trainer sees)" value="' + esc(loadProfile().name || '') + '"><button class="pt-btn p" data-pts="start">Share with a trainer</button>';
  } else {
    h = '<div class="pt-code"><small>Your code</small><b>' + esc(me.code.slice(0, 3) + ' ' + me.code.slice(3)) + '</b></div>';
    if(st.trainer) h += '<p class="st-note"><b>' + esc(st.trainer.name) + '</b> can see your COACH (view only)' + (PT.snapT ? ', last sent ' + ptAgo(PT.snapT) : '') + '.</p><div class="pt-row"><button class="pt-btn" data-pts="send">Send now</button><button class="pt-btn warn" data-pts="stop">Stop sharing</button></div>';
    else if(st.pending) h += '<p class="st-note"><b>' + esc(st.pending.name) + '</b> is waiting for you to allow them.</p><div class="pt-row"><button class="pt-btn" data-pts="no">Decline</button><button class="pt-btn p" data-pts="yes">Allow</button></div>';
    else h += '<p class="st-note">Give this code to your trainer. They open COACH, tap <b>I\'m a personal trainer</b> and type it in. You\'ll be asked to allow them.</p><div class="pt-row"><button class="pt-btn" data-pts="check">Check for a request</button><button class="pt-btn warn" data-pts="stop">Turn off</button></div>';
  }
  h += '<button class="pt-link" data-pts="trainer">I\'m a personal trainer</button>';
  if(PT.err) h += '<p class="st-note" style="color:var(--caution)">Couldn\'t reach COACH sharing just now.</p>';
  box.innerHTML = h;
  box.querySelectorAll('[data-pts]').forEach(b => b.onclick = async () => {
    const a = b.dataset.pts; try{ tick(); }catch(e){}
    try{
      if(a === 'start'){ const nm = (document.getElementById('pt-myname') || {}).value; if(nm && nm.trim()){ const pf = loadProfile(); pf.name = nm.trim().slice(0, 30); saveProfile(pf); }
        b.textContent = 'Making your code…'; await ptRegister(); PT.err = ''; }
      if(a === 'check' || a === 'send'){ if(a === 'send') await ptSendSnap(true); }
      if(a === 'yes' || a === 'no'){ const m = ptJ(PT_ME, null); await ptPost('/client/answer', {code: m.code, key: m.key, allow: a === 'yes'}); }
      if(a === 'stop'){ if(!confirm('Stop sharing? Your trainer loses access and the copy and notes are deleted.')) return;
        const m = ptJ(PT_ME, null); await ptPost('/client/stop', {code: m.code, key: m.key}); CS.removeItem(PT_ME); lsSet(PT_STATE, '{}'); PT.state = null; PT.snapHash = ''; }
      if(a === 'trainer'){ try{ closeSheet('target-backdrop'); }catch(e){} document.querySelectorAll('.sheet-backdrop.open').forEach(x => { try{ closeSheet(x.id); }catch(e){} }); return ptTrainerStart(); }
    }catch(e){ PT.err = e.message; }
    ptRefresh(); ptRenderSettings();
  });
}

/* ================= the trainer ================= */
function ptTrainerOn(){ try{ return CS.getItem('coachpt:role') === 'trainer'; }catch(e){ return false; } }
function ptRoot(){
  let el = document.getElementById('pt-root');
  if(!el){ el = document.createElement('div'); el.id = 'pt-root'; document.body.appendChild(el); }
  el.style.display = ''; document.documentElement.classList.add('pt-lock');
  try{ const l = document.getElementById('launch'); if(l){ l.style.display = 'none'; document.documentElement.classList.remove('ln-lock'); window.COACH_LAUNCH_ON = false; } }catch(e){}
  return el;
}
function ptTrainerStart(){
  lsSet(PT_ROLE, 'trainer');
  const t = ptJ(PT_TR, null);
  if(t && t.code) return ptTrainerOpen();
  const el = ptRoot();
  el.innerHTML = '<div class="pt-sc"><div class="pt-amb"></div><div class="pt-w"><button class="pt-x" data-ptx="self">Use COACH for myself</button>' +
    '<div class="pt-q">Coach a client</div><p class="pt-qs">Ask your client for the code in their COACH (Settings → Your trainer).</p>' +
    '<label class="pt-f"><span>Your name</span><input id="pt-tn" autocomplete="name" placeholder="e.g. Sam"></label>' +
    '<label class="pt-f"><span>Client code</span><input id="pt-tc" autocapitalize="characters" autocomplete="off" maxlength="7" placeholder="ABC 123"></label>' +
    '<div class="pt-err" id="pt-terr"></div><button class="pt-cta" id="pt-tgo">Ask to connect</button></div></div>';
  el.querySelector('#pt-tgo').onclick = async () => {
    const name = el.querySelector('#pt-tn').value.trim(), code = el.querySelector('#pt-tc').value.toUpperCase().replace(/[^A-Z0-9]/g, ''), er = el.querySelector('#pt-terr');
    if(!name || code.length !== 6){ er.textContent = 'Add your name and the 6-character code.'; return; }
    const tr = {code, key: ptKey(), name}; er.textContent = '';
    try{ const r = await ptPost('/trainer/request', {code, key: tr.key, name}); if(r.error) throw new Error(r.error);
      CS.setItem(PT_TR, JSON.stringify(tr)); ptTrainerOpen(); }
    catch(e){ er.textContent = /no such/.test(e.message) ? 'No client has that code. Check it with them.' : /already/.test(e.message) ? 'That client already has a trainer.' : 'Couldn\'t connect: ' + e.message; }
  };
  ptWireX(el);
}
function ptWireX(el){ el.querySelectorAll('[data-ptx]').forEach(b => b.onclick = () => { const a = b.dataset.ptx;
  if(a === 'self'){ if(!confirm('Leave the trainer view? You can come back from Settings → Your trainer.')) return; CS.removeItem(PT_ROLE); ptClose(); try{ if(typeof obNeeded === 'function' && obNeeded()) obOpen(0); }catch(e){} }
  if(a === 'refresh') ptTrainerOpen(true);
  if(a === 'forget'){ if(!confirm('Disconnect from this client?')) return; const t = ptJ(PT_TR, null); if(t) ptPost('/trainer/leave', {code: t.code, key: t.key}).catch(() => {}); CS.removeItem(PT_TR); ptTrainerStart(); }
}); }
function ptClose(){ const el = document.getElementById('pt-root'); if(el){ el.style.display = 'none'; el.innerHTML = ''; } document.documentElement.classList.remove('pt-lock'); clearTimeout(PT.poll); }
async function ptTrainerOpen(manual){
  const t = ptJ(PT_TR, null); if(!t) return ptTrainerStart();
  const el = ptRoot();
  if(!el.firstChild || manual === undefined) el.innerHTML = '<div class="pt-sc"><div class="pt-amb"></div><div class="pt-w"><div class="pt-load">Loading…</div></div></div>';
  let r; try{ r = await ptPost('/trainer/view', {code: t.code, key: t.key}); }catch(e){ r = {status: 'error', error: e.message}; }
  clearTimeout(PT.poll);
  if(r.status === 'pending' || r.status === 'denied' || r.status === 'error'){
    el.innerHTML = '<div class="pt-sc"><div class="pt-amb"></div><div class="pt-w pt-wait"><div class="pt-orb"></div><div class="pt-q">' +
      (r.status === 'pending' ? 'Waiting for your client' : r.status === 'denied' ? 'Not connected' : 'Can\'t reach COACH sharing') + '</div><p class="pt-qs">' +
      (r.status === 'pending' ? 'They\'ll see a request to allow you next time they open COACH. This page checks by itself.' : r.status === 'denied' ? 'Your client declined or stopped sharing.' : esc(r.error || '')) + '</p>' +
      '<button class="pt-cta" data-ptx="refresh">Check again</button><button class="pt-x2" data-ptx="forget">Use a different code</button><button class="pt-x2" data-ptx="self">Use COACH for myself</button></div></div>';
    ptWireX(el);
    if(r.status === 'pending') PT.poll = setTimeout(() => { if(document.getElementById('pt-root').style.display !== 'none') ptTrainerOpen(true); }, 15000);
    return;
  }
  let s = null; try{ s = r.data ? JSON.parse(r.data) : null; }catch(e){}
  PT.view = {s, at: r.at, notes: r.notes || []};
  ptDash(el, t);
  PT.poll = setTimeout(() => { if(!document.hidden && document.getElementById('pt-root').style.display !== 'none') ptTrainerOpen(true); }, 120000);
}
function ptDash(el, t){
  const V = PT.view, s = V.s, sc = el.querySelector('.pt-sc'), keep = sc ? sc.scrollTop : 0;
  const fmt = n => n == null ? '–' : fmtK(Math.round(n));
  const tone = x => x === 'good' ? '#7fe0b0' : x === 'part' ? '#e8c25a' : x === 'bad' ? '#ff8a7a' : 'rgba(255,255,255,.08)';
  let h = '<div class="pt-sc"><div class="pt-amb"></div><div class="pt-nav" id="pt-nav">' + esc(s ? s.name : 'Client') + '</div>';
  h += '<div class="pt-top"><div><small>Coach · ' + esc(t.name) + '</small><h1>' + esc(s ? s.name : 'Your client') + '</h1></div><span class="pt-live"><i></i>' + (V.at && Date.now() - V.at < 6 * 3600000 ? 'LIVE' : 'SYNCED') + '</span></div>';
  h += '<div class="pt-ro"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>View only · updated ' + (V.at ? ptAgo(V.at) : 'never') + '</div>';
  if(!s){ h += '<p class="pt-qs" style="padding:20px">Connected. Your client\'s COACH sends its first update next time they open it.</p>'; }
  else {
    const today = s.days.find(d => d.d === ymd(new Date())) || {kcal: 0, p: 0, score: null, foods: [], water: 0, wgoal: 0};
    h += '<div class="pt-sh"><h2>Today</h2><span>' + new Date().toLocaleDateString('en-GB', {weekday: 'short', day: 'numeric', month: 'short'}) + '</span></div>';
    h += '<div class="pt-stat3"><div><b>' + fmt(today.kcal) + '</b><span>of ' + fmt(s.targets.kcal) + ' kcal</span></div><div><b>' + fmt(today.p) + 'g</b><span>of ' + fmt(s.targets.protein) + 'g protein</span></div><div><b>' + (today.score == null ? '–' : today.score) + '</b><span>day score</span></div></div>';
    const wk = []; for(let i = 6; i >= 0; i--){ const d = addDays(new Date(), -i); wk.push({d, x: s.days.find(z => z.d === ymd(d))}); }
    h += '<div class="pt-sh"><h2>Last 7 days</h2><span>' + s.days.filter(d => d.tone === 'good').length + ' on target in 5 weeks</span></div><div class="c2-week pt-wk">' + wk.map((w, i) => '<button class="c2-wd' + (i === 6 ? ' sel' : '') + '" data-ptd="' + ymd(w.d) + '"><span>' + w.d.toLocaleDateString('en-GB', {weekday: 'narrow'}) + '</span><i style="box-shadow:inset 0 0 0 2px ' + tone(w.x && w.x.tone) + '">' + w.d.getDate() + '</i></button>').join('') + '</div>';
    h += '<div class="pt-day" id="pt-day"></div>';
    if(s.weight.length > 2){ const ks = s.weight.map(x => x.kg), mn = Math.min(...ks), mx = Math.max(...ks), W = 350, H2 = 80;
      const pts = ks.map((k, i) => (i / (ks.length - 1) * W).toFixed(1) + ',' + (H2 - 6 - (k - mn) / Math.max(.1, mx - mn) * (H2 - 12)).toFixed(1)).join(' ');
      h += '<div class="pt-sh"><h2>Weight</h2><span>' + ks[ks.length - 1].toFixed(1) + ' kg · ' + ((ks[ks.length - 1] - ks[0]) >= 0 ? '+' : '') + (ks[ks.length - 1] - ks[0]).toFixed(1) + ' over ' + s.weight.length + ' weigh-ins</span></div>' +
        '<div class="pt-spark"><svg viewBox="0 0 350 80" preserveAspectRatio="none"><defs><linearGradient id="ptw" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#c49bff" stop-opacity=".35"/><stop offset="1" stop-color="#c49bff" stop-opacity="0"/></linearGradient></defs>' +
        '<polygon points="0,80 ' + pts + ' 350,80" fill="url(#ptw)"/><polyline points="' + pts + '" fill="none" stroke="#c49bff" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg></div>'; }
    if(s.workouts.length){ h += '<div class="pt-sh"><h2>Training</h2><span>last ' + Math.min(5, s.workouts.length) + '</span></div><div class="pt-grp">' + s.workouts.slice(-5).reverse().map(w =>
      '<details class="pt-wo"><summary><b>' + esc(w.name) + '</b><small>' + asDate(w.d).toLocaleDateString('en-GB', {weekday: 'short', day: 'numeric', month: 'short'}) + ' · ' + w.mins + ' min · ' + w.ex.length + ' exercises' + (w.energy ? ' · energy ' + w.energy + '/5' : '') + '</small></summary>' +
        w.ex.map(e => '<div class="pt-ex"><span>' + esc(e.n) + '</span><em>' + e.sets.map(x => (x[0] == null ? '' : x[0] + '×') + (x[1] == null ? '' : x[1])).join('  ') + '</em></div>').join('') +
        (w.fuel ? '<div class="pt-ex"><span>Pre-workout</span><em>' + (w.fuel.none ? 'empty stomach' : esc(w.fuel.items.join(', ')) + (w.fuel.ago ? ' · ' + w.fuel.ago + ' min before' : '')) + '</em></div>' : '') + '</details>').join('') + '</div>'; }
  }
  h += '<div class="pt-sh"><h2>Notes</h2><span>only your client can read them</span></div><div class="pt-compose"><textarea id="pt-txt" rows="3" placeholder="Write a note… they see it next time they open COACH."></textarea><div class="pt-cr"><span id="pt-cs"></span><button id="pt-send">Send</button></div></div>';
  if(V.notes.length) h += '<div class="pt-grp pt-thread">' + V.notes.slice().reverse().map(n => '<div class="pt-msg ' + n.from + '"><p>' + esc(n.text) + '</p><small>' + (n.from === 'trainer' ? 'You · ' : esc(s ? s.name : 'Client') + ' · ') + ptAgo(n.at) + (n.from === 'trainer' ? (n.read ? ' · Read ✓' : ' · Sent') : '') + '</small></div>').join('') + '</div>';
  h += '<div class="pt-foot"><button data-ptx="refresh">Refresh</button><button data-ptx="forget">Disconnect</button><button data-ptx="self">Use COACH for myself</button></div></div>';
  el.innerHTML = h;
  const sc2 = el.querySelector('.pt-sc'); sc2.scrollTop = keep;
  const nav = el.querySelector('#pt-nav'); sc2.addEventListener('scroll', () => nav.classList.toggle('on', sc2.scrollTop > 60), {passive: true});
  const showDay = ds => { const box = el.querySelector('#pt-day'); if(!box || !s) return; const x = s.days.find(d => d.d === ds);
    el.querySelectorAll('[data-ptd]').forEach(b => b.classList.toggle('sel', b.dataset.ptd === ds));
    if(!x || !x.foods.length){ box.innerHTML = '<div class="pt-grp"><div class="pt-ex"><span>Nothing logged</span><em></em></div></div>'; return; }
    const meals = ['Breakfast', 'Lunch', 'Snack', 'Dinner'], MC = {Breakfast: '#f7c75a', Lunch: '#7fe0b0', Snack: '#ff9fb2', Dinner: '#8fb4ff'};
    box.innerHTML = '<div class="pt-dayh">' + fmt(x.kcal) + ' kcal · ' + x.p + 'g protein · ' + (x.water / 1000).toFixed(1) + ' L water' + (x.done ? ' · finished ✓' : '') + (x.train ? ' · training day' : '') + '</div><div class="pt-grp">' +
      meals.map(m => { const f = x.foods.filter(z => z.m === m && !z.s); if(!f.length) return '';
        return '<div class="pt-meal"><div class="pt-mh"><i style="background:' + MC[m] + '"></i><b>' + m + '</b><span>' + fmt(f.reduce((n, z) => n + z.k, 0)) + ' kcal</span></div>' + f.map(z => '<div class="pt-ex"><span>' + esc(z.n) + (z.g ? ' <em>' + z.g + 'g</em>' : '') + '</span><em>' + z.k + '</em></div>').join('') + '</div>'; }).join('') +
      (x.foods.some(z => z.s) ? '<div class="pt-meal"><div class="pt-mh"><i style="background:#c49bff"></i><b>Supplements</b><span></span></div><div class="pt-ex"><span>' + esc(x.foods.filter(z => z.s).map(z => z.n).join(', ')) + '</span><em></em></div></div>' : '') + '</div>';
  };
  el.querySelectorAll('[data-ptd]').forEach(b => b.onclick = () => showDay(b.dataset.ptd));
  if(s) showDay(ymd(new Date()));
  el.querySelector('#pt-send').onclick = async () => {
    const ta = el.querySelector('#pt-txt'), txt = ta.value.trim(), cs = el.querySelector('#pt-cs'); if(!txt) return;
    cs.textContent = 'Sending…';
    try{ await ptPost('/trainer/note', {code: t.code, key: t.key, text: txt}); ta.value = ''; try{ sfx('food'); }catch(e){} ptTrainerOpen(true); }
    catch(e){ cs.textContent = 'Not sent: ' + e.message; }
  };
  ptWireX(el);
}

/* ================= start-up ================= */
(function ptInit(){
  if(ptTrainerOn()){ setTimeout(() => ptTrainerOpen(), 0); return; }
  try{ ptRenderSettings(); ptRenderHome(); }catch(e){}
  if(ptJ(PT_ME, null)){
    setTimeout(() => ptRefresh(), 2500);
    setInterval(() => { if(!document.hidden) ptRefresh(); }, 180000);
    document.addEventListener('visibilitychange', () => { if(!document.hidden) ptRefresh(); });
  }
  // Sends a fresh copy after changes (renderDay runs after every change to the day).
  const _rd = renderDay; renderDay = function(){ const r = _rd.apply(this, arguments); try{ ptSoon(); ptRenderHome(); }catch(e){} return r; };
})();
