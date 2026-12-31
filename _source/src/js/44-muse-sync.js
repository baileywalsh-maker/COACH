/* =====================================================================
   Sync with Muse — v144. Opt-in, off by default.
   ---------------------------------------------------------------------
   How it works: your food, water, weight and training days are copied to
   ONE file, coach-sync.json, in a PRIVATE repo
   (baileywalsh-maker/coach-sync) that only you can see. Muse reads and
   writes that same file. Your phone and Muse never talk to each other
   directly — the private repo is the meeting point.

   This mirrors Jot's sync (jot/_source/SYNC.md) exactly: same token
   rules, same three-way merge, same quiet failures. The difference is
   the shape of the data. Jot syncs one flat list of notes; COACH syncs
   one record PER DAY, keyed by date, plus the weight log:

     days:   { "2026-11-19": { entries: [...], waterMl: 1500,
                               complete: true, training: true } }
     weight: [ { date: "2026-11-19", kg: 82.4 } ]
     workouts: {}   // reserved — no workout logging exists yet

   - What syncs: food entries (one day's log, `calorielog:`), plain
     water in ml (`caloriewater:`), the ticked-complete flag
     (`caloriecomplete:`), the training-day tick (`calorietrain:`), and
     the weight log (`calorieweightlog`).
   - v145: everything else COACH saves now syncs too (workouts, profile,
     targets, your foods, reviews, routines, settings...). Only secrets
     and throwaway caches stay out. See "v145: EVERYTHING" further down.
   - Food entries have no id of their own, so sync gives each one a
     stable id the first time it is saved (`museSyncStampDay`, in
     saveEntries) and stamps `upd` — when it last changed — the same
     way Jot does. An id is just a label; it changes nothing the app
     shows. Entries restored from a backup, which never had ids, get
     theirs on the next sync (`museSyncEnsureIds`).
   - The token that lets this phone write to the private repo is typed
     in by you in Settings. It lives ONLY in this phone's store
     ('coachmusesync-token'), is never written into a backup
     (backupPayload and exportJSON both skip every 'coachmusesync*'
     key), never put in the app's code, and is only ever sent to
     api.github.com. Make it a fine-grained token that can only
     read/write the coach-sync repo, and revoke it in GitHub any time
     to stop syncing.
   - Merge: each side remembers what the days looked like at the last
     successful sync (a snapshot). A day changed on one side only is
     taken from that side; a day added on either side is kept; a day
     deleted on one side and unchanged on the other is deleted. A day
     changed on BOTH sides is merged entry by entry, with Jot's rules:
     an entry changed on one side only is taken from that side, an
     entry added on either side is kept, and an entry changed on both
     sides keeps the newer copy (`upd`, then `at`) and Settings says
     so. Water changed on both sides keeps the larger amount (water
     only ever goes up during a day). Training and complete ticks
     changed on both sides are kept if either side ticked them.
     Nothing is ever deleted silently outside that rule.
   - The weight log merges by date. A weigh-in added on either side is
     kept; a date weighed on both sides keeps the phone's reading and
     Settings says so (the phone is where you step on the scales).
   ===================================================================== */
var MUSE_SYNC_OWNER = 'baileywalsh-maker';
var MUSE_SYNC_REPO = 'coach-sync';
var MUSE_SYNC_PATH = 'coach-sync.json';
var MUSE_SYNC_STATE_KEY = 'coachmusesync';        // sync state (snapshot, version) — not a backup
var MUSE_SYNC_TOKEN_KEY = 'coachmusesync-token';  // the token — never in a backup, never in code
var museSyncBusy = false, museSyncSoonTimer = null, museSyncApplying = false;

function museSyncUid(){
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
function museSyncHash(s){
  var h = 5381;
  s = String(s);
  for(var i = 0; i < s.length; i++){ h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; }
  return h.toString(36);
}
// The entry as sync sees it: everything that is the food, without the
// bookkeeping (id, upd) and without the transient fill notes hydration
// leaves on it (_fill and friends), which are re-worked out on every
// read and must never count as a change.
function museSyncEntryCore(e){
  if(!e || typeof e !== 'object') return e;
  var c = Object.assign({}, e);
  delete c.id; delete c.upd; delete c._fill; delete c._fillFrom; delete c._hadMicros;
  if(e.micros && typeof e.micros === 'object') c.micros = Object.assign({}, e.micros);
  return c;
}
// v174: hashes ignore the order of keys, so Muse rewriting a file with the
// same values in a different order is not a "change" (that made deleted food
// come back). A snapshot from before still matches through the old hash.
function museSyncCanon(o){
  if(Array.isArray(o)) return '[' + o.map(museSyncCanon).join(',') + ']';
  if(o && typeof o === 'object') return '{' + Object.keys(o).sort().filter(function(k){ return o[k] !== undefined; })
    .map(function(k){ return JSON.stringify(k) + ':' + museSyncCanon(o[k]); }).join(',') + '}';
  return JSON.stringify(o === undefined ? null : o);
}
/* v248: with a linked device a sync runs often, so nothing is worked out twice. A day's food and a
   saved item are parsed and hashed once and kept until their stored text changes. Kept values are
   never edited in place (the merge always builds new ones). */
var MUSE_KEPT = new WeakMap(), MUSE_DAYS = new Map(), MUSE_VALS = new Map();
function museSyncH(o){
  if(o && typeof o === 'object'){
    var c = MUSE_KEPT.get(o); if(c){ if(!c.h) c.h = museSyncHash(museSyncCanon(o)); return c.h; }
    // A day: its food list may be a kept one.
    var f = o.entries && MUSE_KEPT.get(o.entries);
    if(f){ if(!f.t) f.t = museSyncCanon(o.entries);
      return museSyncHash('{' + Object.keys(o).sort().filter(function(k){ return o[k] !== undefined; }).map(function(k){ return JSON.stringify(k) + ':' + (k === 'entries' ? f.t : museSyncCanon(o[k])); }).join(',') + '}'); }
  }
  return museSyncHash(museSyncCanon(o));
}
function museSyncEntryHashes(es){
  var c = MUSE_KEPT.get(es); if(c && c.e) return Object.assign({}, c.e);
  var m = {}; (es || []).forEach(function(e){ if(e && e.id) m[e.id] = museSyncEntryHash(e); });
  if(c) c.e = Object.assign({}, m); return m;
}
function museSyncSame(o, h){ return !!h && (museSyncH(o) === h || museSyncHash(JSON.stringify(o)) === h); }
function museSyncEntryHash(e){ return museSyncH(museSyncEntryCore(e)); }
function museSyncEntrySame(e, h){ return !!h && (museSyncEntryHash(e) === h || museSyncHash(JSON.stringify(museSyncEntryCore(e))) === h); }
function museSyncState(){
  var s = null;
  try{ s = JSON.parse(CS.getItem(MUSE_SYNC_STATE_KEY)); }catch(e){}
  return s && typeof s === 'object'
    ? s
    : {enabled:false, version:0, sha:null, snapshot:null, lastSync:null, lastError:null, conflicts:[]};
}
// v255: GitHub can answer with the copy from before our own last save for a few seconds. That old copy has none of
// the food just added, so it read as "deleted on the other device": the food vanished and came back on the next look.
// Every copy this device has moved on from is remembered; meeting one again within 3 minutes means "ask again shortly".
var museSyncPast = {};
function museSyncPassed(h, now){ if(!h || h === now) return; museSyncPast[h] = Date.now(); Object.keys(museSyncPast).forEach(function(k){ if(Date.now() - museSyncPast[k] > 18e4) delete museSyncPast[k]; });
  try{ sessionStorage.setItem('coachmusesync-past', JSON.stringify(museSyncPast)); }catch(e){} }
try{ museSyncPast = JSON.parse(sessionStorage.getItem('coachmusesync-past')) || {}; }catch(e){}
function museSyncOld(h){ return h !== museSyncState().head && !!museSyncPast[h] && Date.now() - museSyncPast[h] < 18e4; }
function museSyncSaveState(s){ try{ var was = museSyncState().head; if(s.head && was !== s.head){ delete museSyncPast[s.head]; museSyncPassed(was, s.head); } }catch(e){} try{ lsSet(MUSE_SYNC_STATE_KEY, JSON.stringify(s)); }catch(e){} }
function museSyncToken(){
  try{ return CS.getItem(MUSE_SYNC_TOKEN_KEY) || null; }catch(e){ return null; }
}
function museSyncSetToken(t){
  try{
    if(t) lsSet(MUSE_SYNC_TOKEN_KEY, String(t));
    else CS.removeItem(MUSE_SYNC_TOKEN_KEY);
    return true;
  }catch(e){ return false; }
}
function museSyncEnabled(){ return !!museSyncState().enabled; }
function museSyncSetEnabled(on){
  var st = museSyncState();
  st.enabled = !!on;
  museSyncSaveState(st);
}

// Every entry saved gets a stable id if it has none, and `upd` stamped
// when its food actually changed — the same job Jot's syncStampUpd does
// in lsSet. Called from saveEntries, the one place every day write
// passes through. Skipped while a sync is being applied, so a merged
// day keeps the `upd` values the merge decided on.
function museSyncStampDay(d, entries){
  if(museSyncApplying || !Array.isArray(entries)) return entries;
  var old = [];
  try{ old = JSON.parse(CS.getItem(dkey(d))) || []; }catch(e){ old = []; }
  if(!Array.isArray(old)) old = [];
  var oldById = {};
  old.forEach(function(e){ if(e && e.id) oldById[e.id] = e; });
  var now = Date.now();
  entries.forEach(function(e){
    if(!e || typeof e !== 'object') return;
    if(!e.id){ e.id = museSyncUid(); e.upd = now; return; }
    var o = oldById[e.id];
    if(!o){ e.upd = now; return; }
    if(museSyncEntryHash(e) !== museSyncEntryHash(o)) e.upd = now;
  });
  return entries;
}
// Entries that arrived without ids (a restore from a backup, which never
// carried them) get ids now, before a sync reads them — an id made up
// fresh on every sync would look like a new entry each time. Runs once
// at the start of a sync; a day whose entries already have ids is left
// exactly as it is.
function museSyncEnsureIds(){
  if(museSyncApplying) return;
  var dates = museSyncDayDates();
  dates.forEach(function(ds){
    var raw = null;
    try{ raw = CS.getItem(dkey(parseYMD(ds))); }catch(e){ return; }
    if(raw == null) return;
    var es = null;
    try{ es = JSON.parse(raw); }catch(e){ return; }
    if(!Array.isArray(es) || !es.some(function(e){ return e && typeof e === 'object' && !e.id; })) return;
    var stamped = es.map(function(e){
      if(!e || typeof e !== 'object' || e.id) return e;
      var c = Object.assign({}, e);
      c.id = museSyncUid(); c.upd = Date.now();
      return c;
    });
    try{ saveEntries(parseYMD(ds), stamped); }catch(e){}
  });
}
// Every date with anything sync owns on it.
function museSyncDayDates(){
  var out = {}, i, k;
  try{
    for(i = 0; i < CS.length; i++){
      k = CS.key(i);
      if(!k) continue;
      if(k.indexOf('calorielog:') === 0 || k.indexOf('caloriewater:') === 0 ||
         k.indexOf('caloriecomplete:') === 0 || k.indexOf('calorietrain:') === 0)
        out[k.slice(k.indexOf(':') + 1)] = 1;
    }
  }catch(e){}
  return Object.keys(out).sort();
}
function museSyncDayLocal(ds){
  var d = parseYMD(ds), day = {};
  var es = [], raw = CS.getItem(dkey(d)), kept = MUSE_DAYS.get(ds);
  if(kept && kept.raw === raw) es = kept.es;
  else {
    // Straight from the stored text: loadEntries fills in nutrients (over a second for a year of food) only for them to be taken off again here.
    es = null; try{ es = raw ? JSON.parse(raw) : []; }catch(e){ es = null; }
    if(!Array.isArray(es)){ try{ es = loadEntries(d); }catch(e){ es = []; } }
    es = (es || []).map(dehydrateEntry);
    if(Array.isArray(es) && raw){ MUSE_KEPT.set(es, {}); MUSE_DAYS.set(ds, {raw: raw, es: es}); }
  }
  if(Array.isArray(es) && es.length) day.entries = es;
  var ml = 0;
  try{ ml = waterMl(d); }catch(e){ ml = 0; }
  if(ml > 0) day.waterMl = ml;
  try{ if(isDayComplete(ds)) day.complete = true; }catch(e){}
  try{ if(isTrainingDay(d)) day.training = true; }catch(e){}
  return day;
}
// insights: only the copy that goes up needs them (the ranks and patterns are the slow part).
function museSyncPackLocal(bare){
  var st = museSyncState();
  var days = {};
  museSyncDayDates().forEach(function(ds){
    var day = museSyncDayLocal(ds);
    if(day.entries || day.waterMl || day.complete || day.training) days[ds] = day;
  });
  var weight = [];
  try{ weight = loadWeightLog() || []; }catch(e){ weight = []; }
  return {
    __coachSync: 1, version: (st.version || 0) + 1,
    updatedAt: new Date().toISOString(), updatedBy: linkKind(),
    days: days,
    weight: weight.map(function(w){ return {date: w.date, kg: w.kg}; }),
    workouts: museSyncWorkoutsLocal(),
    store: museSyncStoreLocal(),
    insights: bare ? {} : museSyncInsights()
  };
}

/* ---------------------------------------------------------------------
   v145: EVERYTHING. Muse sees and can change all of COACH, not just the
   food days. Three more parts of the file:

     workouts: { "<id>": a finished workout - name, date, start/end,
                 every exercise and every set }        (coachtrain:w:<id>)
     store:    { "<key>": value } - every other thing COACH saves, under
                its own name: profile, targets, your foods, label fixes,
                supplements, reviews, the adjust log, routines, your own
                exercises, settings, per-day target snapshots... A value
                that is JSON is shown as JSON; anything else is
                {"__raw": "text"}.
     insights: read-only, worked out fresh on every sync for Muse to read:
                ranks, muscle map, bests, today's targets. Muse writing
                here changes nothing.

   Left out on purpose, and only these:
     - secrets: the sync token and state (coachmusesync*), the backup
       token (coachcloudtoken) and the USDA key (coachfdckey);
     - throwaway copies: the Open Food Facts cache, photo thumbnails,
       scan diagnostics, local backups, corrupt-day copies, the rest
       timer and the workout list (rebuilt from the workouts).
   Merging works like the days: each workout and each store item is
   compared with the last good sync. Changed on one side only: that side
   wins. Added on either side: kept. Deleted on one side and untouched on
   the other: deleted. Changed on both: a workout keeps the newer copy, a
   store item keeps this phone's (Settings lists it).
   --------------------------------------------------------------------- */
var MUSE_SYNC_SKIP = /^(coachmusesync|coachpush:|coachptkey|coachcloudtoken$|coachfdckey$|coachoffcache|coachthumbs|coachscandiag|coachbackup|coachautobackup|caloriecorrupt:|coachtrain:rest$|coachtrain:active$|coachtrain:idx$|coachtrain:w:|coach:|calorielog:|caloriewater:|caloriecomplete:|calorietrain:|calorieweightlog$)/;
function museSyncStoreKey(k){ return /^(coach|calorie)/.test(k) && !MUSE_SYNC_SKIP.test(k); }
function museSyncStoreLocal(){
  var out = {}, i, k, raw;
  try{
    for(i = 0; i < CS.length; i++){
      k = CS.key(i);
      if(!k || !museSyncStoreKey(k)) continue;
      raw = CS.getItem(k);
      if(raw == null) continue;
      var kept = MUSE_VALS.get(k);
      if(!kept || kept.raw !== raw){
        var v; try{ v = JSON.parse(raw); }catch(e){ v = {__raw: String(raw)}; }
        kept = {raw: raw, v: v}; MUSE_VALS.set(k, kept); if(v && typeof v === 'object') MUSE_KEPT.set(v, {});
      }
      out[k] = kept.v;
    }
  }catch(e){}
  return out;
}
function museSyncStoreRaw(v){
  if(v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 1 && typeof v.__raw === 'string') return v.__raw;
  return JSON.stringify(v);
}
function museSyncWorkoutsLocal(){
  var out = {};
  try{
    var idx = JSON.parse(CS.getItem('coachtrain:idx') || '[]') || [];
    idx.forEach(function(w){ try{ var x = JSON.parse(CS.getItem('coachtrain:w:' + w.id)); if(x && x.id) out[x.id] = x; }catch(e){} });
  }catch(e){}
  return out;
}
// Read-only summary for Muse. Never merged back.
function museSyncInsights(){
  var o = {note: 'Read-only. Worked out by COACH on each sync; edits here are ignored.', at: new Date().toISOString()};
  try{
    var t = targetsFor(new Date());
    o.todayTargets = {kcal: t.kcal, protein: t.protein, carbs: t.carbs, fat: t.fat};
  }catch(e){}
  try{ o.hydrationTargetMl = hydTarget(new Date()); }catch(e){}
  try{
    if(typeof trUsage === 'function'){
      var ranks = [], bests = {};
      trUsage().forEach(function(_, name){
        var b = trBests(name); bests[name] = b;
        var r = trRankOf(name);
        if(r && r.tier >= 0) ranks.push({exercise: name, rank: TR_RANKS[r.tier].n, meaning: TR_RANKS[r.tier].plain,
          strongerThanPct: r.pct, score: Math.round(r.score * 10) / 10, unit: r.L.u === 'reps' ? 'reps' : 'kg est. max',
          nextRankAt: r.next ? Math.round(r.next * 10) / 10 : null, roughBecauseMachine: !!r.machine});
      });
      o.ranks = ranks.sort(function(a, b){ return b.strongerThanPct - a.strongerThanPct; });
      o.bests = bests;
      var S = trMuscleScores(), mm = {};
      Object.keys(S).forEach(function(k){ mm[k] = {status: TR_MU_LOOK[S[k].k].n, strongerThanPct: S[k].pct, lifts: S[k].lifts.map(function(l){ return l.n; })}; });
      o.muscles = mm;
      o.rankSource = 'Strength Level standards (strengthlevel.com) by sex and bodyweight';
      // v180: energy (1-5, rated at Finish) against the pre-workout fuel log.
      try{ var fs = trFuelStats(); o.fuelAndEnergy = {ratedSessions: fs.n, withFuelLog: fs.fuelled, avgEnergy: fs.base == null ? null : Math.round(fs.base * 100) / 100,
        byWhenEaten: fs.when, byCarbs: fs.carbs, byFood: fs.foods, note: 'avg = mean energy 1-5; n = sessions. Groups under 3 sessions mean little.'}; }catch(e){}
    }
  }catch(e){}
  return o;
}
// Three-way merge of a keyed map (workouts or store), against the hashes
// from the last good sync. bothChanged(l, r) picks when both sides changed.
// v248: no snapshot for an item both sides have = this device is joining, so `joining` decides.
function museSyncMergeMap(l, r, s, name, bothChanged, joining){
  l = l || {}; r = r || {}; s = s || {};
  var out = {}, conflicts = [], keys = {};
  Object.keys(l).forEach(function(k){ keys[k] = 1; });
  Object.keys(r).forEach(function(k){ keys[k] = 1; });
  Object.keys(keys).forEach(function(k){
    var a = l[k], b = r[k], h = s[k];
    var ha = a !== undefined ? museSyncH(a) : null, hb = b !== undefined ? museSyncH(b) : null;
    if(a !== undefined && b === undefined){
      if(!h){ out[k] = a; return; }
      if(!museSyncSame(a, h)){ out[k] = a; conflicts.push('Kept your ' + name(k, a) + ' \u2014 it was deleted in the synced copy.'); }
      return;
    }
    if(b !== undefined && a === undefined){
      if(!h){ out[k] = b; return; }
      if(!museSyncSame(b, h)){ out[k] = b; conflicts.push('Kept the synced ' + name(k, b) + ' \u2014 it was deleted on this device.'); }
      return;
    }
    if(ha === hb){ out[k] = a; return; }
    var ac = h && !museSyncSame(a, h), bc = h && !museSyncSame(b, h);
    if(ac && !bc){ out[k] = a; return; }
    if(bc && !ac){ out[k] = b; return; }
    if(!h){ out[k] = joining ? joining(a, b, k) : a; return; }
    var pick = bothChanged(a, b, k);
    out[k] = pick;
    if(pick !== a && pick !== b) return;                                  // joined: nothing from either side was dropped
    conflicts.push(name(k, pick) + ' was changed in both places \u2014 kept ' + (pick === a ? 'this device\u2019s' : 'the newer') + ' copy.');
  });
  return {map: out, conflicts: conflicts};
}
/* v248: two devices, one COACH. The same saved item changed on both (your check-ins on the
   phone, a routine on the computer) used to keep one whole copy. Now they are joined piece by
   piece against the last synced copy: what only one side changed is taken from that side, what
   either side added is kept, what one side removed goes. Only the very same figure changed on
   both sides needs a choice, and then this device's stands. Lists are matched by id, name, date
   or time. `base` undefined = no last copy known: everything from both sides is kept, `a` first. */
var MUSE_ID_KEYS = ['id', 'name', 'date', 'ds', 'd', 't', 'at', 'n', 'k'];
function museSyncIdOf(list){
  for(var i = 0; i < MUSE_ID_KEYS.length; i++){
    var k = MUSE_ID_KEYS[i], seen = {}, ok = true;
    for(var j = 0; j < list.length && ok; j++){ var v = list[j] && list[j][k]; if(v == null || typeof v === 'object' || seen['_' + v]) ok = false; else seen['_' + v] = 1; }
    if(ok) return k;
  }
  return null;
}
function museSyncJoinVal(a, b, base){
  if(museSyncCanon(a) === museSyncCanon(b)) return a;
  if(base !== undefined){
    var c = museSyncCanon(base);
    if(museSyncCanon(a) === c) return b;
    if(museSyncCanon(b) === c) return a;
  }
  var isO = function(x){ return x && typeof x === 'object' && !Array.isArray(x); };
  if(isO(a) && isO(b)){
    var o = {}, bo = isO(base) ? base : {};
    Object.keys(a).concat(Object.keys(b)).forEach(function(k){
      if(k in o) return;
      var ina = k in a, inb = k in b, inBase = k in bo;
      if(ina && inb) o[k] = museSyncJoinVal(a[k], b[k], inBase ? bo[k] : undefined);
      else { var v = ina ? a[k] : b[k]; if(!inBase || museSyncCanon(v) !== museSyncCanon(bo[k])) o[k] = v; }   // removed there and untouched here: gone
    });
    return o;
  }
  if(Array.isArray(a) && Array.isArray(b)){
    var ba = Array.isArray(base) ? base : [], all = a.concat(b, ba);
    if(!all.every(isO)){
      if(all.some(function(x){ return x && typeof x === 'object'; })) return a;
      // plain values (ids, dates): a set
      if(new Set(a).size !== a.length || new Set(b).size !== b.length) return a;
      return a.filter(function(x){ return b.indexOf(x) >= 0 || ba.indexOf(x) < 0; }).concat(b.filter(function(x){ return a.indexOf(x) < 0 && ba.indexOf(x) < 0; }));
    }
    var key = museSyncIdOf(a); if(!key || museSyncIdOf(b) === null) return a;
    if(!b.every(function(x){ return x[key] != null; })) return a;
    var idx = function(l){ var m = new Map(); l.forEach(function(x){ if(x && x[key] != null) m.set(x[key], x); }); return m; };
    var B = idx(b), S = idx(ba), A = idx(a), out = [];
    if(B.size !== b.length) return a;
    a.forEach(function(x){ var y = B.get(x[key]), z = S.get(x[key]);
      if(y) out.push(museSyncJoinVal(x, y, z)); else if(!z || museSyncCanon(x) !== museSyncCanon(z)) out.push(x); });
    b.forEach(function(y, i){ if(A.has(y[key])) return; var z = S.get(y[key]); if(z && museSyncCanon(y) === museSyncCanon(z)) return;
      // goes in after the neighbour it had over there
      var at = i ? out.findIndex(function(q){ return q[key] === b[i - 1][key]; }) + 1 : 0; if(i && !at) at = out.length; out.splice(at, 0, y); });
    return out;
  }
  return a;
}
// The last synced copy of the saved items, whole (a throwaway cache: without it, this device's copy is kept as before).
var MUSE_SYNC_LAST_KEY = 'coachmusesync-cache-store';
function museSyncLastStore(){ try{ return JSON.parse(CS.getItem(MUSE_SYNC_LAST_KEY)) || {}; }catch(e){ return {}; } }
function museSyncSaveLast(store){ try{ var raw = JSON.stringify(store || {}); if(CS.getItem(MUSE_SYNC_LAST_KEY) !== raw) CS.setItem(MUSE_SYNC_LAST_KEY, raw); }catch(e){} }
function museSyncHashMap(m){ var o = {}; Object.keys(m || {}).sort().forEach(function(k){ o[k] = museSyncH(m[k]); }); return o; }
function museSyncSnapOf(pack){
  var snap = {days:{}, weight:''};
  Object.keys(pack.days || {}).sort().forEach(function(ds){
    var day = pack.days[ds] || {};
    var entries = museSyncEntryHashes(day.entries || []);
    snap.days[ds] = {
      hash: museSyncH(day),
      entries: entries,
      waterMl: day.waterMl || 0,
      complete: !!day.complete,
      training: !!day.training
    };
  });
  snap.weight = museSyncH(pack.weight || []);
  snap.weightByDate = {};
  (pack.weight || []).forEach(function(w){ if(w && w.date) snap.weightByDate[w.date] = Number(w.kg); });
  snap.workouts = museSyncHashMap(pack.workouts);
  snap.store = museSyncHashMap(pack.store);
  return snap;
}
function museSyncSnapEqual(a, b){
  if(!a || !b) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}
// One entry's merge, Jot's rules by entry id.
var museSyncRestored = 0;
function museSyncMergeEntries(localEs, remoteEs, snapEntries){
  snapEntries = snapEntries || {};
  var conflicts = [], byId = {};
  (localEs || []).forEach(function(n){ if(n && n.id) (byId[n.id] = byId[n.id] || {}).local = n; });
  (remoteEs || []).forEach(function(n){ if(n && n.id) (byId[n.id] = byId[n.id] || {}).remote = n; });
  var merged = [];
  Object.keys(byId).forEach(function(id){
    var e = byId[id], inSnap = snapEntries[id];
    var lHash = e.local ? museSyncEntryHash(e.local) : null;
    var rHash = e.remote ? museSyncEntryHash(e.remote) : null;
    var nm = function(x){ return String((x && x.name) || 'an item').slice(0, 40); };
    if(e.local && !e.remote){
      if(!inSnap){ merged.push(e.local); return; }                        // added here
      if(!museSyncEntrySame(e.local, inSnap)){ merged.push(e.local); conflicts.push('Kept your newer copy of \u201c' + nm(e.local) + '\u201d \u2014 it was deleted in the synced copy.'); return; }
      return;                                                             // deleted over there, unchanged here
    }
    if(e.remote && !e.local){
      // v174: deleted on this phone = gone, even if the synced copy was touched
      // since (it's in Recently deleted if that was a mistake). Only something
      // Muse added after the last sync comes in.
      // v177: ...and food that was never deleted on purpose (no record in coachtomb)
      // was lost by the phone, not removed: it comes back.
      if(!inSnap){ merged.push(e.remote); return; }
      var tb = {}; try{ tb = tombLoad(); }catch(x){}
      if(!tb[id]){ merged.push(e.remote); museSyncRestored = (museSyncRestored || 0) + 1; }
      return;
    }
    if(lHash === rHash){ merged.push(e.local); return; }
    var lChanged = inSnap && !museSyncEntrySame(e.local, inSnap), rChanged = inSnap && !museSyncEntrySame(e.remote, inSnap);
    if(lChanged && !rChanged){ merged.push(e.local); return; }
    if(rChanged && !lChanged){ merged.push(e.remote); return; }
    if(!inSnap){ merged.push(e.local); return; }                          // both added it: same id, keep this phone's
    var lUpd = (e.local.upd || e.local.at || 0), rUpd = (e.remote.upd || e.remote.at || 0);
    var pick = rUpd > lUpd ? e.remote : e.local;
    merged.push(pick);
    conflicts.push('\u201c' + nm(pick) + '\u201d was changed in both places \u2014 kept the newer copy.');
  });
  return {entries: merged, conflicts: conflicts};
}
// Three-way merge: local (this phone) vs remote (the private repo),
// against the snapshot from the last good sync. Returns {pack, conflicts}.
function museSyncMerge(local, remote, snap, lastStore){
  snap = snap || {days:{}, weight:''};
  snap.days = snap.days || {};
  var conflicts = [];
  var days = {};
  var dates = {};
  Object.keys(local.days || {}).forEach(function(ds){ dates[ds] = 1; });
  Object.keys(remote.days || {}).forEach(function(ds){ dates[ds] = 1; });
  Object.keys(dates).sort().forEach(function(ds){
    var l = (local.days || {})[ds], r = (remote.days || {})[ds], s = snap.days[ds];
    var lHash = l ? museSyncH(l) : null;
    var rHash = r ? museSyncH(r) : null;
    if(l && !r){
      if(!s){ days[ds] = l; return; }                                     // added here
      if(!museSyncSame(l, s.hash)){ days[ds] = l; conflicts.push('Kept your ' + ds + ' \u2014 it changed here after it was deleted in the synced copy.'); return; }
      return;                                                             // deleted over there, unchanged here
    }
    if(r && !l){
      if(!s){ days[ds] = r; return; }                                     // added over there
      // v174: a day emptied on this phone stays empty; only food Muse added since comes in.
      // v177: ...plus food that was lost rather than deleted (not in coachtomb).
      var tb2 = {}; try{ tb2 = tombLoad(); }catch(x){}
      var add = (r.entries || []).filter(function(e){ return e && e.id && (!(s.entries || {})[e.id] || !tb2[e.id]); });
      var rest = {};
      if(add.length) rest.entries = add;
      if((r.waterMl || 0) !== (s.waterMl || 0) && r.waterMl) rest.waterMl = r.waterMl;
      if(r.complete && !s.complete) rest.complete = true;
      if(r.training && !s.training) rest.training = true;
      if(Object.keys(rest).length){ days[ds] = rest; conflicts.push('Kept what was added elsewhere to ' + ds + ' after it was cleared on this phone.'); }
      return;
    }
    if(lHash === rHash){ days[ds] = l; return; }
    var lChanged = s && !museSyncSame(l, s.hash), rChanged = s && !museSyncSame(r, s.hash);
    if(lChanged && !rChanged){
      // v177: changed only here, but food missing here that was never deleted on
      // purpose (no coachtomb record) was lost by the phone: put it back.
      var em1 = museSyncMergeEntries(l.entries, r.entries, (s && s.entries) || {});
      if(em1.entries.length !== (l.entries || []).length){ var d1 = Object.assign({}, l); d1.entries = em1.entries; days[ds] = d1; }
      else days[ds] = l;
      return;
    }
    if(rChanged && !lChanged){ days[ds] = r; return; }
    // Both added it (v248: a second device joining), or both changed it: merge entry by entry, then the day's numbers.
    var joined = !s; s = s || {};
    var em = museSyncMergeEntries(l.entries, r.entries, s.entries);
    conflicts = conflicts.concat(em.conflicts);
    var day = {entries: em.entries};
    var lw = l.waterMl || 0, rw = r.waterMl || 0, sw = s.waterMl || 0;
    // v248: a glass logged on each device is two glasses, so each side's change counts.
    var w = joined ? Math.max(lw, rw) : Math.max(0, lw + rw - sw);
    if(w) day.waterMl = w;
    // A tick follows whichever side changed it; if neither is known, either tick counts.
    var tickOf = function(k){ var a = !!l[k], b = !!r[k], c = !!s[k]; return a === b ? a : joined ? (a || b) : a !== c ? a : b; };
    if(tickOf('complete')) day.complete = true;
    if(tickOf('training')) day.training = true;
    if(!day.entries.length) delete day.entries;
    days[ds] = day;
  });
  // The weight log merges by date. A date weighed on both sides keeps the
  // phone's reading: the phone is where you step on the scales.
  var weight = [], byDate = {};
  (local.weight || []).forEach(function(w){ if(w && w.date) (byDate[w.date] = byDate[w.date] || {}).local = w; });
  (remote.weight || []).forEach(function(w){ if(w && w.date) (byDate[w.date] = byDate[w.date] || {}).remote = w; });
  var snapW = snap.weightByDate || {};
  Object.keys(byDate).sort().forEach(function(dt){
    var e = byDate[dt];
    var lKg = e.local ? Number(e.local.kg) : null, rKg = e.remote ? Number(e.remote.kg) : null;
    var sKg = snapW[dt];
    if(e.local && !e.remote){
      if(sKg === undefined){ weight.push(e.local); return; }
      if(lKg !== sKg){ weight.push(e.local); conflicts.push('Kept your weigh-in for ' + dt + ' (' + lKg + ' kg) \u2014 it was deleted in the synced copy.'); return; }
      return;
    }
    if(e.remote && !e.local){
      if(sKg === undefined){ weight.push(e.remote); return; }
      if(rKg !== sKg){ weight.push(e.remote); conflicts.push('Kept the synced weigh-in for ' + dt + ' (' + rKg + ' kg) \u2014 it was deleted on this device.'); return; }
      return;
    }
    if(lKg === rKg){ weight.push(e.local); return; }
    var lChanged = sKg !== undefined && lKg !== sKg, rChanged = sKg !== undefined && rKg !== sKg;
    if(lChanged && !rChanged){ weight.push(e.local); return; }
    if(rChanged && !lChanged){ weight.push(e.remote); return; }
    weight.push(e.local);
    conflicts.push('You weighed in twice on ' + dt + ' \u2014 kept this device\u2019s ' + lKg + ' kg.');
  });
  var last = lastStore || museSyncLastStore();
  // v145: workouts (newer copy wins when both changed) and everything else
  // (joined piece by piece when both changed, v248).
  var wm = museSyncMergeMap(local.workouts, remote.workouts, snap.workouts,
    function(k, w){ return 'workout \u201c' + ((w && w.name) || k) + '\u201d'; },
    function(a, b){ return ((b.upd || b.end || 0) > (a.upd || a.end || 0)) ? b : a; },
    function(a, b){ return ((b.upd || b.end || 0) > (a.upd || a.end || 0)) ? b : a; });
  var sm = museSyncMergeMap(local.store, remote.store, snap.store,
    function(k){ return 'setting \u201c' + k + '\u201d'; },
    function(a, b, k){ var lb = last[k]; return lb !== undefined && museSyncSame(lb, (snap.store || {})[k]) ? museSyncJoinVal(a, b, lb) : a; },
    function(a, b, k){ return museSyncJoinVal(b, a, undefined); });
  conflicts = conflicts.concat(wm.conflicts, sm.conflicts);
  return {
    pack: {
      __coachSync: 1, version: Math.max(local.version || 0, remote.version || 0) + 1,
      updatedAt: new Date().toISOString(), updatedBy: linkKind(),
      days: days, weight: weight, workouts: wm.map, store: sm.map, insights: local.insights || {}
    },
    conflicts: conflicts
  };
}
function museSyncApply(pack){
  museSyncApplying = true;
  try{
    var localDates = museSyncDayDates();
    var mergedDates = Object.keys(pack.days || {});
    localDates.forEach(function(ds){
      if(mergedDates.indexOf(ds) < 0){
        // The merge deleted this whole day: take its keys away.
        try{ var gone0 = JSON.parse(CS.getItem(dkey(parseYMD(ds))) || '[]') || []; ledgerNote(ds, [], gone0.map(function(e){ return e && e.id; }).filter(Boolean)); }catch(e){}
        try{ CS.removeItem(dkey(parseYMD(ds))); }catch(e){}
        try{ CS.removeItem(waterKey(parseYMD(ds))); }catch(e){}
        try{ CS.removeItem(COMPLETE_PREFIX + ds); }catch(e){}
        try{ CS.removeItem(trainKey(parseYMD(ds))); }catch(e){}
      }
    });
    // v175: only days that actually differ are written (a sync used to rewrite every day).
    var mine = {}; try{ mine = museSyncPackLocal(true).days || {}; }catch(e){}
    mergedDates.forEach(function(ds){
      var day = pack.days[ds] || {}, d = parseYMD(ds);
      if(mine[ds] && museSyncH(mine[ds]) === museSyncH(day)) return;
      var es = Array.isArray(day.entries) ? day.entries : [];
      try{ saveEntries(d, es); }catch(e){}
      try{
        if(day.waterMl > 0) saveWaterMl(d, day.waterMl);
        else CS.removeItem(waterKey(d));
      }catch(e){}
      try{ setDayComplete(ds, !!day.complete); }catch(e){}
      try{ setTrainingDay(d, !!day.training); }catch(e){}
    });
    try{ lsSet(WEIGHTLOG_KEY, JSON.stringify(pack.weight || [])); }catch(e){}
    // v145: everything else, written back under its own name.
    var store = pack.store || {}, haveStore = museSyncStoreLocal();
    Object.keys(store).forEach(function(k){
      if(!museSyncStoreKey(k)) return;                       // never a secret or a cache
      var raw = museSyncStoreRaw(store[k]);
      if(CS.getItem(k) !== raw){ try{ lsSet(k, raw); }catch(e){} }
    });
    if(pack.store) Object.keys(haveStore).forEach(function(k){ if(!(k in store)){ try{ CS.removeItem(k); }catch(e){} } });
    // Workouts, then the list of them rebuilt from what is there.
    if(pack.workouts){
      var ws = pack.workouts, have = museSyncWorkoutsLocal();
      Object.keys(have).forEach(function(id){ if(!ws[id]){ try{ CS.removeItem('coachtrain:w:' + id); }catch(e){} } });
      var idx = [];
      Object.keys(ws).forEach(function(id){
        var w = ws[id]; if(!w || !w.id || !w.d || !Array.isArray(w.ex)) return;
        var raw = JSON.stringify(w);
        if(CS.getItem('coachtrain:w:' + id) !== raw){ try{ lsSet('coachtrain:w:' + id, raw); }catch(e){} }
        idx.push(trIdxRow(w));
      });
      idx.sort(function(a, b){ return a.s - b.s; });
      var idxRaw = JSON.stringify(idx);
      if(CS.getItem('coachtrain:idx') !== idxRaw){ try{ lsSet('coachtrain:idx', idxRaw); }catch(e){} }
      try{ trUsageCache = null; TR_LIB = null; }catch(e){}
    }
    try{ loadTargets(); }catch(e){}   // v248: the target may have been changed on the other device
  }finally{ museSyncApplying = false; }
}
/* ---------------------------------------------------------------------
   v170: MANY SMALL FILES. One big coach-sync.json grew too big for Muse to
   read in one go. The data now sits in a folder of small JSON files, so
   Muse only ever opens the bit it needs:

     coach/index.json                 what's where (start here)
     coach/days/YYYY-MM/YYYY-MM-DD.json   one day {date: day}
     coach/weight.json                    the weight log
     coach/workouts/YYYY-MM/<id>.json     one workout {id: workout}
     coach/store/<name>.json          every other saved thing {key: value}
     coach/store/<name>/YYYY-MM.json  per-day saved things, by month
     coach/insights.json              read-only summary

   The merge is exactly the same as before: the files are joined back into
   one pack on the phone, merged three ways, then split again. The phone
   reads the repo's file list once (one tree), fetches only files whose
   content changed since the last sync (the rest come from a copy kept on
   the phone, `coachmusesync-cache`, never backed up), and writes every
   changed file in ONE commit. The old coach-sync.json is moved over on
   the first sync and then removed, so Muse can't edit a stale copy.
   --------------------------------------------------------------------- */
var MUSE_SYNC_BASE = 'https://api.github.com/repos/' + MUSE_SYNC_OWNER + '/' + MUSE_SYNC_REPO;
var MUSE_SYNC_DIR = 'coach/';
var MUSE_SYNC_CACHE_KEY = 'coachmusesync-cache';
function museSyncErr(code, msg){ var e = new Error(msg || code); e.code = code; return e; }
async function museSyncGH(token, method, path, body){
  var r;
  try{
    r = await fetch(MUSE_SYNC_BASE + path, {method: method, cache: 'no-store',
      headers: {'Authorization': 'Bearer ' + token, 'Accept': 'application/vnd.github+json', 'Content-Type': 'application/json'},
      body: body ? JSON.stringify(body) : undefined});
  }catch(e){ throw museSyncErr('offline'); }
  if((r.status === 403 || r.status === 429) && r.headers.get('x-ratelimit-remaining') === '0') throw museSyncErr('later', 'GitHub asked for a short break');
  if(r.status === 401 || r.status === 403) throw museSyncErr('auth');
  var j = null; try{ j = await r.json(); }catch(e){ j = null; }
  return {status: r.status, json: j};
}
function museSyncB64(text){ return btoa(unescape(encodeURIComponent(text))); }
function museSyncUnB64(b){ return decodeURIComponent(escape(atob(String(b || '').replace(/\n/g, '')))); }
// v255: food written into the files by Muse is tidied as it comes in: a meal COACH doesn't use ("breakfast", "Evening meal",
// none) goes to the right one, and food with no id gets one (worked out from the food, so every device gives it the same).
function museSyncTidy(pack){
  Object.keys((pack && pack.days) || {}).forEach(function(ds){
    var es = (pack.days[ds] || {}).entries; if(!Array.isArray(es)) return; var n = {};
    es.forEach(function(e){ if(!e || typeof e !== 'object') return;
      if(!e.id){ var h = 'm' + museSyncH([ds, e]); n[h] = (n[h] || 0) + 1; e.id = h + (n[h] > 1 ? '-' + n[h] : ''); }
      if(!e.supp && MEALS.indexOf(e.meal) < 0 && e.meal !== 'Supplement') e.meal = ptMeal(e.meal, e.eat || e.at); });
  });
}
// Git's own id for a file's content, so the phone knows a file's id without asking.
async function museSyncBlobSha(text){
  var bytes = new TextEncoder().encode(text);
  var head = new TextEncoder().encode('blob ' + bytes.length + '\0');
  var all = new Uint8Array(head.length + bytes.length); all.set(head); all.set(bytes, head.length);
  var h = new Uint8Array(await crypto.subtle.digest('SHA-1', all));
  return Array.prototype.map.call(h, function(x){ return ('0' + x.toString(16)).slice(-2); }).join('');
}
function museSyncSafe(k){ return String(k).replace(/[^A-Za-z0-9_-]/g, '_'); }
function museSyncText(o){ return JSON.stringify(o, null, 1) + '\n'; }
// The pack, split into small files: {path: text}.
function museSyncSplit(pack){
  var files = {}, groups = {};
  var put = function(path, k, v){ (groups[path] = groups[path] || {})[k] = v; };
  Object.keys(pack.days || {}).sort().forEach(function(ds){ put(MUSE_SYNC_DIR + 'days/' + ds.slice(0, 7) + '/' + ds + '.json', ds, pack.days[ds]); });
  Object.keys(pack.workouts || {}).forEach(function(id){
    var w = pack.workouts[id] || {}, m = /^\d{4}-\d{2}/.test(String(w.d || '')) ? String(w.d).slice(0, 7) : 'undated';
    put(MUSE_SYNC_DIR + 'workouts/' + m + '/' + museSyncSafe(id) + '.json', id, w);
  });
  Object.keys(pack.store || {}).sort().forEach(function(k){
    var m = /^(.+):(\d{4}-\d{2})-\d{2}$/.exec(k);
    put(MUSE_SYNC_DIR + 'store/' + (m ? museSyncSafe(m[1]) + '/' + m[2] : museSyncSafe(k)) + '.json', k, pack.store[k]);
  });
  Object.keys(groups).forEach(function(p){
    var g = groups[p], o = {};
    Object.keys(g).sort().forEach(function(k){ o[k] = g[k]; });
    files[p] = museSyncText(o);
  });
  files[MUSE_SYNC_DIR + 'weight.json'] = museSyncText(pack.weight || []);
  files[MUSE_SYNC_DIR + 'insights.json'] = museSyncText(pack.insights || {});
  var list = Object.keys(files).concat([MUSE_SYNC_DIR + 'index.json']).sort();
  files[MUSE_SYNC_DIR + 'index.json'] = museSyncText({__coachSync: 1, layout: 2, version: pack.version, updatedAt: pack.updatedAt, updatedBy: pack.updatedBy,
    howTo: 'COACH data, split into small files. A day: coach/days/YYYY-MM/YYYY-MM-DD.json {date: day}. Weight: coach/weight.json. A workout: coach/workouts/YYYY-MM/<id>.json {id: workout}. ' +
      'Everything else: coach/store/<name>.json {key: value} (per-day keys by month in coach/store/<name>/YYYY-MM.json). coach/insights.json is read-only. ' +
      'Edit one file at a time with its sha; never edit this index to change data. Full rules: _source/COACH_SYNC.md in the COACH repo.',
    files: list});
  return files;
}
// Small files back into one pack. A file that isn't valid JSON stops the sync (nothing is applied).
function museSyncJoin(files){
  var pack = {__coachSync: 1, version: 0, updatedAt: null, updatedBy: null, days: {}, weight: [], workouts: {}, store: {}, insights: {}};
  Object.keys(files).forEach(function(p){
    if(p.indexOf(MUSE_SYNC_DIR) !== 0 || !/\.json$/.test(p)) return;
    var o;
    try{ o = JSON.parse(files[p]); }catch(e){ throw museSyncErr('badfile', 'bad file ' + p); }
    var rel = p.slice(MUSE_SYNC_DIR.length);
    if(rel === 'index.json'){ if(o && typeof o === 'object'){ pack.version = o.version || 0; pack.updatedAt = o.updatedAt || null; pack.updatedBy = o.updatedBy || null; } return; }
    if(rel === 'weight.json'){ pack.weight = Array.isArray(o) ? o : []; return; }
    if(rel === 'insights.json'){ pack.insights = o || {}; return; }
    if(!o || typeof o !== 'object' || Array.isArray(o)) throw museSyncErr('badfile', 'bad file ' + p);
    var part = rel.indexOf('days/') === 0 ? 'days' : rel.indexOf('workouts/') === 0 ? 'workouts' : rel.indexOf('store/') === 0 ? 'store' : null;
    if(part) Object.keys(o).forEach(function(k){ pack[part][k] = o[k]; });
  });
  return pack;
}
function museSyncCache(){ try{ return JSON.parse(CS.getItem(MUSE_SYNC_CACHE_KEY)) || {}; }catch(e){ return {}; } }
function museSyncSaveCache(c){ try{ CS.setItem(MUSE_SYNC_CACHE_KEY, JSON.stringify(c)); }catch(e){} }
// Read the repo: its file list, then only the files that changed.
async function museSyncRead(token, st){
  var branch = st.branch;
  if(!branch){
    var rp = await museSyncGH(token, 'GET', '');
    if(rp.status === 404) throw museSyncErr('http', 'the coach-sync repo was not found');
    branch = (rp.json && rp.json.default_branch) || 'main';
  }
  var ref = await museSyncGH(token, 'GET', '/git/ref/heads/' + branch);
  if(ref.status === 404 || ref.status === 409) return {pack: null, empty: true, branch: branch, tree: {}, files: {}};
  if(ref.status !== 200) throw museSyncErr('http', 'http ' + ref.status);
  var head = ref.json.object.sha;
  if(museSyncOld(head)) throw museSyncErr('stale', 'GitHub is catching up');
  var cm = await museSyncGH(token, 'GET', '/git/commits/' + head);
  if(cm.status !== 200) throw museSyncErr('http', 'http ' + cm.status);
  var tr = await museSyncGH(token, 'GET', '/git/trees/' + cm.json.tree.sha + '?recursive=1');
  if(tr.status !== 200) throw museSyncErr('http', 'http ' + tr.status);
  var tree = {};
  (tr.json.tree || []).forEach(function(t){ if(t.type === 'blob') tree[t.path] = t.sha; });
  var cache = museSyncCache(), files = {}, legacy = false;
  var getBlob = async function(path){
    var sha = tree[path];
    if(cache[path] && cache[path].sha === sha) return cache[path].text;
    var bl = await museSyncGH(token, 'GET', '/git/blobs/' + sha);
    if(bl.status !== 200 || !bl.json) throw museSyncErr('http', 'http ' + bl.status);
    var text = museSyncUnB64(bl.json.content);
    cache[path] = {sha: sha, text: text};
    return text;
  };
  var mine = Object.keys(tree).filter(function(p){ return p.indexOf(MUSE_SYNC_DIR) === 0 && /\.json$/.test(p); });
  var pack = null;
  if(mine.length){
    // v259: several files at once (one by one, a new device waited minutes), and what has arrived is kept if it's cut short.
    var next = 0, got = 0, bad = null;
    var fetchSome = async function(){
      while(!bad && next < mine.length){
        var p = mine[next++], fresh = !(cache[p] && cache[p].sha === tree[p]);
        try{ await getBlob(p); }catch(e){ bad = bad || e; return; }
        window.museSyncProg = {done: ++got, total: mine.length};
        if(fresh && got % 100 === 0) museSyncSaveCache(cache);
      }
    };
    await Promise.all([0, 1, 2, 3, 4, 5, 6, 7].map(fetchSome));
    if(bad){ museSyncSaveCache(cache); throw bad; }
    for(var i = 0; i < mine.length; i++) files[mine[i]] = cache[mine[i]].text;
    pack = museSyncJoin(files);
  } else if(tree[MUSE_SYNC_PATH]){
    // The old single file: read it once, then move it over.
    var old = null;
    try{ old = JSON.parse(await getBlob(MUSE_SYNC_PATH)); }catch(e){ old = null; }
    if(!old || old.__coachSync !== 1) throw museSyncErr('badfile', 'bad file');
    pack = old; legacy = true;
  }
  Object.keys(cache).forEach(function(p){ if(!(p in tree)) delete cache[p]; });
  museSyncSaveCache(cache);
  museSyncTidy(pack);
  return {pack: pack, empty: false, branch: branch, head: head, treeSha: cm.json.tree.sha, tree: tree, files: files, legacy: legacy};
}
// Write the pack as small files: every changed file in one commit.
// Returns false when nothing needed writing. Throws 'conflict' when the repo moved underneath.
async function museSyncWrite(token, read, pack){
  // v248: the key opened the space but can't write to it: say exactly that.
  try{ return await museSyncWriteAll(token, read, pack); }
  catch(e){ if(e.code === 'auth') throw museSyncErr('readonly', 'this key can read your space but not write to it. On GitHub, give it Contents: Read and write'); throw e; }
}
async function museSyncWriteAll(token, read, pack){
  if(read.empty){
    // A brand-new repo has no commit yet; make the first one with the contents API.
    var init = await museSyncGH(token, 'PUT', '/contents/' + MUSE_SYNC_DIR + 'index.json',
      {message: 'Coach sync: start', content: museSyncB64(museSyncText({__coachSync: 1, layout: 2, files: []})), branch: read.branch});
    if(init.status !== 200 && init.status !== 201) throw museSyncErr('http', 'http ' + init.status);
    throw museSyncErr('conflict');                          // read again, then write for real
  }
  var files = museSyncSplit(pack), entries = [];
  var shas = {};
  for(var p in files){ shas[p] = await museSyncBlobSha(files[p]); }
  Object.keys(files).forEach(function(p){ if(read.tree[p] !== shas[p]) entries.push({path: p, mode: '100644', type: 'blob', content: files[p]}); });
  Object.keys(read.tree).forEach(function(p){
    if((p.indexOf(MUSE_SYNC_DIR) === 0 && /\.json$/.test(p) && !(p in files)) || (p === MUSE_SYNC_PATH)) entries.push({path: p, mode: '100644', type: 'blob', sha: null});
  });
  var real = entries.filter(function(e){ return !(e.path === MUSE_SYNC_DIR + 'index.json' || e.path === MUSE_SYNC_DIR + 'insights.json'); });
  if(!real.length && !read.legacy && Object.keys(read.files).length) return false;   // only the index/insights would change
  var t = await museSyncGH(token, 'POST', '/git/trees', {base_tree: read.treeSha, tree: entries});
  if(t.status !== 201 && t.status !== 200) throw museSyncErr('http', 'http ' + t.status);
  var c = await museSyncGH(token, 'POST', '/git/commits', {message: 'Coach sync v' + pack.version + ' (' + pack.updatedBy + ')', tree: t.json.sha, parents: [read.head]});
  if(c.status !== 201 && c.status !== 200) throw museSyncErr('http', 'http ' + c.status);
  var u = await museSyncGH(token, 'PATCH', '/git/refs/heads/' + read.branch, {sha: c.json.sha, force: false});
  if(u.status === 422 || u.status === 409) throw museSyncErr('conflict');
  if(u.status !== 200) throw museSyncErr('http', 'http ' + u.status);
  museSyncPassed(read.head, c.json.sha);
  read.head = c.json.sha;
  var fresh = {};
  Object.keys(files).forEach(function(p){ fresh[p] = {sha: shas[p], text: files[p]}; });
  museSyncSaveCache(fresh);
  return true;
}
function museSyncLocalChanged(st){
  if(!st.snapshot) return true;
  var cur = museSyncSnapOf(museSyncPackLocal(true));
  if(cur.weight !== st.snapshot.weight) return true;
  if(JSON.stringify(cur.workouts || {}) !== JSON.stringify(st.snapshot.workouts || {})) return true;
  if(JSON.stringify(cur.store || {}) !== JSON.stringify(st.snapshot.store || {})) return true;
  var dates = {};
  Object.keys(cur.days).forEach(function(ds){ dates[ds] = 1; });
  Object.keys(st.snapshot.days || {}).forEach(function(ds){ dates[ds] = 1; });
  return Object.keys(dates).some(function(ds){
    var a = cur.days[ds], b = (st.snapshot.days || {})[ds];
    return JSON.stringify(a || null) !== JSON.stringify(b || null);
  });
}
function museSyncStatusText(){
  var st = museSyncState();
  if(!st.enabled) return 'Off';
  if(!museSyncToken()) return 'Needs your GitHub key';
  if(st.lastError) return 'Last sync failed: ' + st.lastError;
  if(st.lastSync){
    var m = Math.floor((Date.now() - new Date(st.lastSync).getTime()) / 60000);
    var when = m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.floor(m / 60) + ' h ago' : Math.floor(m / 1440) + ' d ago';
    return 'Synced ' + when + (st.conflicts && st.conflicts.length ? ' · ' + st.conflicts.length + ' change' + (st.conflicts.length > 1 ? 's' : '') + ' made in two places, newer kept' : '');
  }
  return 'On · not synced yet';
}
/* v196: Bailey uses Muse less than planned, so this is just "Sync": everything COACH holds,
   kept in his private GitHub space, safe off the phone and the same on any device he sets
   up. Muse is one of the things that can read it, not the point of it. Same keys and data
   as before (coachmusesync*), only the words and the look changed. */
// v196: a quiet word on the Sync card (and its button) instead of a pop-up alert.
function museSyncSay(msg, tone){
  try{
    var el = document.getElementById('musesync-state');
    if(el){ el.className = 'sy-st ' + (tone || 'ok'); el.innerHTML = '<i></i>' + esc(msg); }
    var b = document.getElementById('musesync-now');
    if(b && tone === 'ok'){ b.classList.add('done'); b.textContent = 'Synced'; setTimeout(function(){ if(b.isConnected){ b.classList.remove('done'); b.textContent = 'Sync now'; } }, 1800); }
  }catch(e){}
}
function museSyncRenderRow(){
  var box = document.getElementById('musesync-box');
  if(!box) return;
  var st = museSyncState();
  var on = !!st.enabled;
  var tok = museSyncToken();
  var tone = !on ? 'off' : !tok ? 'warn' : st.lastError ? 'bad' : st.lastSync ? 'ok' : 'warn';
  var conflicts = (st.conflicts || []).map(function(c){ return '<li>' + esc(c) + '</li>'; }).join('');
  var days = 0, wos = 0;
  try{ days = museSyncDayDates().length; wos = (typeof trIdx === 'function' ? trIdx().length : 0); }catch(e){}
  var head =
    '<div class="sy-head"><div class="sy-ic ' + tone + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 0 0-14.6-4.5L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.6 4.5L20 16"/><path d="M20 20v-4h-4"/></svg></div>' +
      '<div class="sy-tt"><b>Sync</b><span id="musesync-state" class="sy-st ' + tone + '"><i></i>' + esc(museSyncStatusText()) + '</span></div>' +
      '<input type="checkbox" class="st-sw" id="musesync-toggle"' + (on ? ' checked' : '') + ' aria-label="Sync"></div>';
  var body;
  if(!on){
    body = '<p class="sy-p">Keeps everything in COACH (food, water, weight, workouts and settings) in your own private space on GitHub. It’s safe if you lose a device, and the same on every device you link.</p>';
  } else if(!tok){
    body = '<p class="sy-p">Paste a GitHub key that can only read and write your private <b>coach-sync</b> space. On a device that’s already linked: Settings, Sync, <b>Copy key for another device</b>. It stays on this device and is never backed up.</p>' +
      '<input type="password" id="musesync-token" class="sy-in" placeholder="Paste your GitHub key" autocomplete="off" autocapitalize="off" spellcheck="false">';
  } else {
    body = '<div class="sy-stats"><div><b>' + days + '</b><span>days</span></div><div><b>' + wos + '</b><span>workouts</span></div><div><b>All</b><span>settings</span></div></div>' +
      (conflicts ? '<ul class="sy-cf">' + conflicts + '</ul>' : '') +
      '<p class="sy-p sy-small">Changes on one device show on the others within a few seconds while COACH is open.</p>' +
      '<div class="sy-dev" id="sy-dev">' + linkDevicesHTML() + '</div>' +
      '<button class="sy-b sy-copy" id="musesync-copy">' + LINK_I.copy + '<span>Copy key for another device</span></button><p class="sy-p sy-small" id="sy-copy-say">Paste it into COACH on the other device. It opens all your data, so delete it from wherever you sent it.</p>' +
      '<div class="sy-acts"><button class="sy-b main" id="musesync-now">Sync now</button><button class="sy-b" id="musesync-forget">Remove key</button></div>';
  }
  // Don't take the box away while a key is being pasted into it.
  if(document.activeElement && document.activeElement.id === 'musesync-token' && on && !tok) return;
  box.innerHTML = '<div class="sy">' + head + body + '</div>';
  try{ linkPaint(); }catch(e){}
  var tog = document.getElementById('musesync-toggle');
  if(tog) tog.onchange = function(e){
    museSyncSetEnabled(e.target.checked);
    try{ if(typeof buzz === 'function') buzz('tap'); }catch(err){}
    museSyncRenderRow();
    if(e.target.checked && museSyncToken()) museSyncNow({auto:true, quiet:true});
  };
  var inp = document.getElementById('musesync-token');
  if(inp) inp.onchange = function(e){
    var v = e.target.value.trim();
    if(v){ museSyncSetToken(v); } else museSyncSetToken(null);
    museSyncRenderRow();
    if(v) museSyncNow({auto:true, quiet:true});
  };
  var now = document.getElementById('musesync-now');
  if(now) now.onclick = function(){ now.classList.add('busy'); now.textContent = 'Syncing…'; Promise.resolve(museSyncNow({})).then(function(){ if(now.isConnected && now.classList.contains('busy')){ now.classList.remove('busy'); if(!now.classList.contains('done')) now.textContent = 'Sync now'; } }); };
  var cp = document.getElementById('musesync-copy'); if(cp) cp.onclick = function(){ linkCopy(cp); };
  var forget = document.getElementById('musesync-forget');
  if(forget) forget.onclick = function(){
    museSyncSetToken(null);
    museSyncRenderRow();
  };
}
// The main sync. Quiet when automatic (opening the app, leaving it);
// chatty when you tap Sync now. Returns a small result for tests.
// v248: one sync at a time across every COACH window on this device, too.
async function museSyncNow(opts){
  var locks = null; try{ locks = navigator.locks; }catch(e){}
  if(!locks || !locks.request || !museSyncEnabled() || !museSyncToken()) return museSyncRun(opts);
  var ran = false;
  try{ return await locks.request('coach-sync', {ifAvailable: true}, function(l){ if(!l) return {ok:false, reason:'busy'}; ran = true; return museSyncRun(opts); }); }
  catch(e){ if(ran) throw e; return museSyncRun(opts); }
}
async function museSyncRun(opts){
  opts = opts || {};
  if(museSyncBusy) return {ok:false, reason:'busy'};
  if(!museSyncEnabled()) return {ok:false, reason:'off'};
  var token = museSyncToken();
  if(!token){
    if(!opts.quiet) museSyncSay('Add your GitHub key first', 'warn');
    return {ok:false, reason:'notoken'};
  }
  museSyncBusy = true;
  var stateEl = document.getElementById('musesync-state');
  if(stateEl) stateEl.textContent = 'Syncing\u2026';
  try{
    museSyncEnsureIds();
    var st = museSyncState();
    var fetched;
    try{ fetched = await museSyncRead(token, st); }
    catch(e){
      if(e.code === 'stale'){ clearTimeout(museSyncSoonTimer); museSyncSoonTimer = setTimeout(function(){ museSyncNow({auto:true, quiet:true}); }, window.__MUSE_SOON_MS || 3000); if(!opts.quiet) museSyncSay('Up to date', 'ok'); return {ok:false, reason:'stale'}; }
      st.lastError = e.code === 'auth' ? 'GitHub did not accept the token — check it, or make a new one'
        : e.code === 'offline' ? 'No connection — try again when you are back online'
        : e.code === 'later' ? e.message
        : 'GitHub said no (' + e.message + ')';
      museSyncSaveState(st); museSyncRenderRow();
      if(!opts.quiet) museSyncSay(st.lastError, 'bad');
      return {ok:false, reason:e.code};
    }
    st.branch = fetched.branch;
    var local = museSyncPackLocal(!!fetched.pack);
    var tries = 0;
    if(!fetched.pack){
      // First sync ever: this phone's days become the synced copy.
      while(true){
        try{ await museSyncWrite(token, fetched, local); break; }
        catch(e){ if(e.code !== 'conflict' || tries > 1) throw e; tries++; fetched = await museSyncRead(token, st); if(fetched.pack) break; }
      }
      if(!fetched.pack){
        var ns0 = {enabled:true, branch:fetched.branch, version:local.version, sha:null, snapshot:museSyncSnapOf(local), head:fetched.head, lastSync:new Date().toISOString(), lastError:null, conflicts:[]};
        museSyncSaveLast(local.store); museSyncSaveState(ns0); museSyncRenderRow();
        try{ renderDay(); renderStreak(); }catch(e){}
        if(!opts.quiet) museSyncSay('Synced · ' + Object.keys(local.days).length + ' days and ' + Object.keys(local.workouts || {}).length + ' workouts', 'ok');
        return {ok:true, pushed:Object.keys(local.days).length, pulled:0, conflicts:[]};
      }
    }
    var remote = fetched.pack;
    // v248: a device with no food, weight or workouts of its own takes the synced copy whole:
    // its blank settings must never win over the real ones.
    var blank = !st.snapshot && !(local.weight || []).length && !Object.keys(local.workouts || {}).length &&
      !Object.keys(local.days || {}).some(function(ds){ return (local.days[ds].entries || []).length; });
    if(blank) local = {__coachSync: 1, version: 0, days: {}, weight: [], workouts: {}, store: {}, insights: remote.insights || {}};
    var localChanged = blank ? true : museSyncLocalChanged(st);
    // Puts this device on the list (and its time), only when it has something to send.
    if(localChanged) linkStamp(local, remote);
    // The summary is worked out again at most every 20 minutes, and not in the first minute after opening.
    var ri = remote.insights, age = ri && ri.at ? Date.now() - new Date(ri.at).getTime() : Infinity;
    if(!blank) local.insights = !localChanged || age >= 0 && (age < 12e5 || age < 864e5 && performance.now() < 60000) ? ri : museSyncInsights();
    // Changed remotely if the remote copy no longer matches the snapshot —
    // version numbers alone are not trusted, Muse may write any version.
    var remoteChanged = !st.snapshot || !museSyncSnapEqual(museSyncSnapOf(remote), st.snapshot);
    if(!localChanged && !remoteChanged && !fetched.legacy){
      st.lastSync = new Date().toISOString(); st.lastError = null; st.head = fetched.head; museSyncSaveState(st); museSyncRenderRow();
      if(!opts.quiet) museSyncSay('Up to date', 'ok');
      return {ok:true, pushed:0, pulled:0, conflicts:[]};
    }
    museSyncRestored = 0;
    // v177: first sync with deletion records: anything missing here that was in the last
    // sync was deleted before records began, so count it as deleted (never bring it back).
    if(CS.getItem('coachtomb:seeded') === null && st.snapshot && st.snapshot.days){
      var seed = {}; try{ seed = JSON.parse(CS.getItem('coachtomb')) || {}; }catch(x){} var nowT = Date.now();
      Object.keys(st.snapshot.days).forEach(function(ds){ var se = (st.snapshot.days[ds] || {}).entries || {}, ld = local.days[ds] || {}, have = {};
        (ld.entries || []).forEach(function(e){ if(e && e.id) have[e.id] = 1; });
        Object.keys(se).forEach(function(id){ if(!have[id]) seed[id] = nowT; }); });
      lsSet('coachtomb', JSON.stringify(seed)); lsSet('coachtomb:seeded', '1');
    }
    var merged = museSyncMerge(local, remote, st.snapshot);
    while(true){
      try{ await museSyncWrite(token, fetched, merged.pack); break; }
      catch(e){
        if(e.code !== 'conflict' || tries > 1) throw e;
        tries++;
        var again = await museSyncRead(token, st);
        if(!again.pack) throw e;
        fetched = again;
        if(!blank){ var ins = local.insights; local = museSyncPackLocal(true); local.insights = ins; }
        linkStamp(local, again.pack);
        merged = museSyncMerge(local, again.pack, st.snapshot);
      }
    }
    var sha = null;
    var beforeDays = Object.keys(local.days).length;
    // v174: anything changed on the phone WHILE the sync was talking to GitHub
    // (food deleted or added, a weigh-in, a set ticked) must not be overwritten
    // by the older copy the sync started from. Merge those changes in on top;
    // they go up on the next sync.
    var toApply = merged.pack, later = false;
    var nowLocal = museSyncPackLocal(true);
    if(blank) nowLocal = local;
    else if(local.store.coachdevices) nowLocal.store.coachdevices = local.store.coachdevices;
    if(!museSyncSnapEqual(museSyncSnapOf(nowLocal), museSyncSnapOf(local))){
      toApply = museSyncMerge(nowLocal, merged.pack, museSyncSnapOf(local), local.store).pack;
      later = true;
    }
    // Nothing new for the phone (only ours went up)? Leave the phone alone.
    var changedHere = !museSyncSnapEqual(museSyncSnapOf(toApply), museSyncSnapOf(nowLocal));
    if(changedHere) museSyncApply(toApply);
    else if(local.store.coachdevices) linkKeep(local.store.coachdevices);
    museSyncSaveLast(merged.pack.store);
    try{ ledgerCheck('sync'); }catch(e){}
    var ns = {enabled:true, branch:fetched.branch, version:merged.pack.version, sha:sha, snapshot:museSyncSnapOf(merged.pack), head:fetched.head,
      lastSync:new Date().toISOString(), lastError:null, conflicts:merged.conflicts};
    museSyncSaveState(ns); museSyncRenderRow();
    if(museSyncRestored){ try{ coachDiag('sync-restored', {n: museSyncRestored}); }catch(e){} museSyncRestored = 0; }
    try{ renderBackupNag(); }catch(e){}
    if(later) museSyncSoon();
    if(changedHere){ try{ renderDay(); renderStreak(); var ae = document.activeElement; if(typeof trRefresh === 'function' && !(ae && ae.matches && ae.matches('input, textarea'))) trRefresh(); linkRedraw(); }catch(e){} try{ lnSynced(); }catch(e){} }
    var pulled = Object.keys(merged.pack.days).length - beforeDays;
    if(!opts.quiet){
      try{ if(typeof buzz === 'function') buzz('big'); }catch(e){}
      museSyncSay(merged.conflicts.length ? 'Synced \u2014 kept the newer copy of ' + merged.conflicts.length + ' thing' + (merged.conflicts.length > 1 ? 's' : '') + ' changed in both places (see Settings)'
        : pulled > 0 ? 'Synced \u2014 ' + pulled + ' day' + (pulled > 1 ? 's' : '') + ' came in from elsewhere'
        : 'Synced', 'ok');
    }
    return {ok:true, pushed:localChanged ? 1 : 0, pulled:pulled, conflicts:merged.conflicts, changed:changedHere, joined:blank};
  }catch(e){
    if(e.code === 'stale'){ setTimeout(museSyncSoon, 0); if(!opts.quiet) museSyncRenderRow(); return {ok:false, reason:'stale'}; }
    var st2 = museSyncState();
    st2.lastError = e.code === 'auth' ? 'GitHub did not accept the token \u2014 check it, or make a new one'
      : e.code === 'offline' ? 'No connection \u2014 try again when you are back online'
      : e.code === 'later' || e.code === 'readonly' ? e.message.charAt(0).toUpperCase() + e.message.slice(1)
      : 'Sync failed (' + (e.message || 'unknown') + ')';
    museSyncSaveState(st2); museSyncRenderRow();
    if(!opts.quiet) museSyncSay(st2.lastError, 'bad');
    return {ok:false, reason:e.code || 'error'};
  }finally{ museSyncBusy = false; }
}
function museSyncSoon(){
  try{
    if(museSyncApplying) return;
    if(!museSyncEnabled() || !museSyncToken()) return;
    clearTimeout(museSyncSoonTimer);
    // v175: sync is for catching up, not for every tap: once things have been quiet for 30 s.
    museSyncSoonTimer = setTimeout(function(){ museSyncNow({auto:true, quiet:true}); }, window.__MUSE_SOON_MS || linkSoonMs());
  }catch(e){}
}
// Startup: paint the Settings row, sync quietly shortly after opening,
// and once more when the app is put away — the same three moments Jot uses.
try{ museSyncRenderRow(); }catch(e){}
setTimeout(function(){ try{ museSyncNow({auto:true, quiet:true}); }catch(e){} }, linkReady() && linkOthers().length ? 400 : 2000);   // v250: a linked device catches up straight away
document.addEventListener('visibilitychange', function(){
  // v228: the food you just added goes to disk first; the sync waits its turn.
  if(document.visibilityState === 'hidden'){ try{ Promise.race([CS.whenSaved ? CS.whenSaved() : 0, new Promise(function(r){ setTimeout(r, 1500); })]).then(function(){ museSyncNow({auto:true, quiet:true}); }); }catch(e){} }
});
