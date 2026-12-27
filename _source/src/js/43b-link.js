/* ============================ Linked devices (v248) ============================
   One COACH on the phone and the computer, through the same Sync (44-muse-sync.js):
     - Settings > Sync > "Copy key for another device" on one, paste it on the other
     - a device with nothing on it takes everything across, then reloads
     - a change goes up about 3 s after you make it, and while COACH is on screen it
       looks for changes every 5 s ("nothing new" is free on GitHub), 20 s if left alone
     - on its own, a device looks once a minute and sends 30 s after things go quiet
   Saved: coachdevices {id: {n: name, at: last time it sent something}} (synced).
   This device's own id is coachmusesync-device (never synced, never backed up).
=============================================================================== */
var LINK_I = {
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/></svg>',
  computer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2.5"/><path d="M9 20h6M12 16v4"/></svg>'
};
var LINK_KEY = 'coachdevices', LINK_ME = 'coachmusesync-device';
var linkBusy = false, linkEtag = '', linkTouched = Date.now(), linkTimer = null, linkPending = false;
function linkName(){
  var u = navigator.userAgent || '';
  return /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android phone' : /Windows/.test(u) ? 'Windows computer' : /Mac/.test(u) ? (navigator.maxTouchPoints > 1 ? 'iPad' : 'Mac') : 'Computer';
}
function linkKind(){ return /iPhone|iPad|Android/.test(linkName()) ? 'phone' : 'computer'; }
// Made the first time this device sends something; until then it has none ('').
function linkMe(make){
  var id = CS.getItem(LINK_ME) || '';
  if(!id && make){ id = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); CS.setItem(LINK_ME, id); }
  return id;
}
function linkAll(){ try{ var d = JSON.parse(CS.getItem(LINK_KEY)); return d && typeof d === 'object' ? d : {}; }catch(e){ return {}; } }
function linkOthers(){
  var d = linkAll(), me = linkMe();
  return Object.keys(d).filter(function(id){ return id !== me && d[id] && d[id].at > Date.now() - 60 * 864e5; }).map(function(id){ return d[id]; }).sort(function(a, b){ return b.at - a.at; });
}
// Called just before something is sent: every device either copy knows, newest time first, and this one now.
function linkStamp(local, remote){
  var out = {}, cut = Date.now() - 120 * 864e5;
  [remote && remote.store && remote.store[LINK_KEY], local.store[LINK_KEY]].forEach(function(m){
    Object.keys(m || {}).forEach(function(id){ var x = m[id]; if(x && x.at > cut && (!out[id] || out[id].at < x.at)) out[id] = {n: String(x.n || 'Device').slice(0, 30), at: x.at}; }); });
  out[linkMe(true)] = {n: linkName(), at: Date.now()};
  local.store[LINK_KEY] = out;
  if(remote && remote.store) remote.store[LINK_KEY] = Object.assign({}, remote.store[LINK_KEY]);
}
function linkKeep(d){ var raw = JSON.stringify(d); if(CS.getItem(LINK_KEY) !== raw) CS.setItem(LINK_KEY, raw); }
function linkReady(){ return museSyncEnabled() && !!museSyncToken(); }
function linkSoonMs(){ return linkOthers().length ? 3000 : 30000; }
function linkAgo(t){ var m = Math.floor((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.floor(m / 60) + ' h ago' : Math.floor(m / 1440) + (m < 2880 ? ' day ago' : ' days ago'); }

/* ---------- live: look for the other device's changes ---------- */
async function linkPoll(){
  if(linkBusy || museSyncBusy || !linkReady() || document.visibilityState !== 'visible' || navigator.onLine === false) return;
  var st = museSyncState(); if(!st.branch || !st.snapshot) return;      // the first full sync comes first
  linkBusy = true;
  try{
    var h = {'Authorization': 'Bearer ' + museSyncToken(), 'Accept': 'application/vnd.github+json'};
    if(linkEtag) h['If-None-Match'] = linkEtag;
    var r = await fetch(MUSE_SYNC_BASE + '/git/ref/heads/' + st.branch, {headers: h, cache: 'no-store'});
    if(r.status === 200){
      var tag = r.headers.get('ETag') || '', j = await r.json();
      if(j.object && j.object.sha !== museSyncState().head){
        var s = await museSyncNow({auto: true, quiet: true});
        if(s && s.ok){ linkEtag = museSyncState().head === j.object.sha ? tag : ''; if(s.changed) linkFlash(); }
      } else linkEtag = tag;
    }
  }catch(e){ /* no signal: the next look will do */ }
  linkBusy = false; linkPaint();
}
// Up to date with the other device, or out of time. Used before the morning page.
async function linkCatchUp(ms){
  var end = Date.now() + ms, wait = function(t){ return new Promise(function(z){ setTimeout(z, t); }); };
  var run = (async function(){ while(Date.now() < end){ var s = null; try{ s = await museSyncNow({auto: true, quiet: true}); }catch(e){} if(!s || s.reason !== 'busy') return; await wait(250); } })();
  await Promise.race([run, wait(ms)]);
}
function linkLoop(){
  clearTimeout(linkTimer);
  linkTimer = setTimeout(function(){ Promise.resolve(linkPoll()).then(linkLoop, linkLoop); }, window.__LINK_MS || (!linkOthers().length ? 60000 : Date.now() - linkTouched > 180000 ? 20000 : 5000));
}
['pointerdown', 'keydown', 'wheel'].forEach(function(n){ window.addEventListener(n, function(){ linkTouched = Date.now(); }, {passive: true, capture: true}); });
document.addEventListener('visibilitychange', function(){ if(!document.hidden){ linkTouched = Date.now(); setTimeout(function(){ linkPoll(); }, 300); } });
window.addEventListener('focus', function(){ linkTouched = Date.now(); linkPoll(); });
window.addEventListener('online', function(){ museSyncSoon(); linkPoll(); });
setTimeout(linkLoop, 4000);

// Whatever screen is open shows what came in (Today and Train are redrawn by the sync itself).
function linkRedraw(){
  if(typeof trMode !== 'undefined' && trMode === 'train') return;
  if(currentView === 'week') renderWeek(); else if(currentView === 'data') renderDataView();
  if(typeof lbRefresh === 'function') lbRefresh();
}

/* ---------- what it says ---------- */
function linkInfo(){
  if(!linkReady()) return {k: 'off', t: 'Not linked', s: 'Link your phone'};
  var st = museSyncState(), o = linkOthers()[0];
  if(navigator.onLine === false) return {k: 'warn', t: 'Offline', s: 'Changes are kept and sent later'};
  if(st.lastError) return {k: 'bad', t: 'Sync needs a look', s: st.lastError};
  if(museSyncBusy) return {k: 'busy', t: o ? 'Linked with ' + o.n : 'Syncing', s: 'Updating'};
  return {k: 'ok', t: o ? 'Linked with ' + o.n : 'Synced', s: st.lastSync ? 'Up to date' : 'Getting your data'};
}
function linkPaint(){
  var el = document.getElementById('pc-link'); if(!el) return;
  var i = linkInfo(), h = '<i></i><span><b>' + esc(i.t) + '</b><small>' + esc(i.s) + '</small></span>';
  el.className = 'pc-link ' + i.k; if(el._h !== h){ el._h = h; el.innerHTML = h; }
}
function linkFlash(){ var el = document.getElementById('pc-link'); if(!el) return; linkPaint(); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
function linkDevicesHTML(){
  var d = linkAll(), me = linkMe(), ids = Object.keys(d).sort(function(a, b){ return a === me ? -1 : b === me ? 1 : d[b].at - d[a].at; }).slice(0, 5);
  return ids.map(function(id){ var x = d[id], pc = /computer|mac/i.test(x.n);
    return '<div class="sy-dv">' + LINK_I[pc ? 'computer' : 'phone'] + '<span><b>' + esc(x.n) + '</b><small>' + (id === me ? 'this device' : 'last change ' + linkAgo(x.at)) + '</small></span></div>'; }).join('');
}
// The key itself. Shown nowhere, only copied, and only when asked.
async function linkCopy(btn){
  var k = museSyncToken(), say = document.getElementById('sy-copy-say'), ok = false; if(!k) return;
  try{ await navigator.clipboard.writeText(k); ok = true; }
  catch(e){
    var t = document.createElement('textarea'); t.value = k; t.readOnly = true; t.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px'; document.body.appendChild(t);
    t.focus(); t.setSelectionRange(0, k.length); ok = document.execCommand('copy'); t.remove();
  }
  var sp = btn.querySelector('span'); btn.classList.toggle('done', ok);
  if(sp) sp.textContent = ok ? 'Key copied' : 'Couldn\u2019t copy it here';
  if(say && ok) say.innerHTML = '<b>Now, on the other device:</b> open COACH, choose <b>Link this ' + (linkKind() === 'phone' ? 'computer' : 'phone') + '</b> (or Settings, Sync) and paste it. Then delete it from wherever you sent it.';
  try{ buzz('tap'); }catch(e){}
  setTimeout(function(){ if(btn.isConnected){ btn.classList.remove('done'); sp.textContent = 'Copy key for another device'; } }, 4000);
}

/* ---------- a device that isn't linked yet ---------- */
async function linkWith(key){
  var r;
  try{ r = await fetch(MUSE_SYNC_BASE, {headers: {'Authorization': 'Bearer ' + key, 'Accept': 'application/vnd.github+json'}, cache: 'no-store'}); }
  catch(e){ return 'offline'; }
  if(r.status === 401) return 'dead';
  if(!r.ok) return 'no';
  museSyncSetToken(key); museSyncSetEnabled(true);
  var s = null;
  for(var i = 0; i < 8; i++){ s = await museSyncNow({quiet: true}); if(!s || s.reason !== 'busy') break; await new Promise(function(z){ setTimeout(z, 700); }); }
  if(s && s.ok){ await CS.whenSaved(); return 'ok'; }
  museSyncSetToken(null); museSyncSetEnabled(false);                    // a key that didn't work is never kept
  return s && s.reason === 'readonly' ? 'readonly' : s && s.reason === 'offline' ? 'offline' : 'failed';
}
var LINK_WHY = {
  offline: 'No connection. Try again when you\u2019re online.',
  dead: 'GitHub says that key has expired or been deleted. Copy it again from your other device.',
  no: 'That key can\u2019t open your COACH space. Copy it from COACH itself: Settings, Sync, Copy key for another device.',
  readonly: 'That key can read your data but not save to it. On GitHub, give it Contents: Read and write, then try again.',
  failed: 'The key works, but your data didn\u2019t come through. Nothing was changed. Try again.'
};
function linkCard(){
  var old = document.getElementById('link-card'); if(old) old.remove();
  var kind = linkKind(), from = kind === 'computer' ? 'phone' : 'other device', el = document.createElement('div');
  el.id = 'link-card'; el.className = 'lk';
  el.innerHTML = '<div class="lk-in"><div class="lk-art" aria-hidden="true">' + LINK_I.phone + '<i></i><i></i><i></i>' + LINK_I.computer + '</div>' +
    '<h1>Link this ' + kind + '</h1><p>Your food, water, weight, workouts and settings come across, and stay the same on both.</p>' +
    '<ol><li><span>On your ' + from + ', open COACH, then <b>Settings</b> and <b>Sync</b></span></li><li><span>Tap <b>Copy key for another device</b></span></li><li><span>Get it to this ' + kind + ' and paste it here</span></li></ol>' +
    '<form id="lk-f"><input id="lk-key" type="password" placeholder="Paste your key" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Sync key"><button type="submit" id="lk-go">Link</button></form>' +
    '<p class="lk-say" id="lk-say" role="status"></p><button type="button" class="lk-back" id="lk-back">Back</button></div>';
  document.body.appendChild(el);
  var say = function(t, bad){ var s = document.getElementById('lk-say'); s.textContent = t; s.classList.toggle('bad', !!bad); };
  document.getElementById('lk-back').onclick = function(){ if(!linkPending) el.remove(); };
  document.getElementById('lk-f').onsubmit = async function(ev){
    ev.preventDefault(); if(linkPending) return;
    var v = document.getElementById('lk-key').value.trim(), go = document.getElementById('lk-go');
    if(!v) return say('Paste the key first.', true);
    linkPending = true; go.disabled = true; el.classList.add('on'); say('Bringing your COACH across\u2026');
    var res = await linkWith(v); linkPending = false; go.disabled = false;
    if(res === 'ok'){ el.classList.add('ok'); say('Linked. Opening your COACH.'); setTimeout(function(){ (window.__csReload || function(){ location.reload(); })(); }, 900); return; }
    el.classList.remove('on'); say(LINK_WHY[res], true);
  };
  if(kind === 'computer') setTimeout(function(){ document.getElementById('lk-key').focus(); }, 60);
}
