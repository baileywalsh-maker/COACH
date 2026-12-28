/* ===== v247: the fault log. Bailey never sees it or touches it. =====
   COACH is full of "if this fails, carry on" blocks, which keep the app running but used to hide every fault.
   build.py now puts a fault() call into each empty catch (with the source file and line), and uncaught errors land
   here too. What is kept: which place, what the error said, which version, how often, first and last time.
   Saved under `coachfaults` (synced like everything else, so Claude can read it), at most 60 places, 30 days.
   It must never cause a fault itself: it only counts in memory, and saves at most once every 10 minutes
   (or shortly after a place that hasn't been seen before). This file is left out of the build step. */
var FAULT_KEY = 'coachfaults';
var faultLog = null, faultTimer = null, faultSavedAt = 0, faultBusy = false;
// Ordinary life, not faults: no signal, a cancelled request, a permission said no to, sound before the first tap.
function faultExpected(e, msg){
  return /^(AbortError|NotAllowedError|NetworkError|TimeoutError)$/.test((e && e.name) || '') || /failed to fetch|load failed|network ?error|networkerror|the internet connection|timed? ?out|ResizeObserver loop|^Script error|metamask|ethereum|wallet/i.test(msg);
}
function faultLoad(){
  let a = []; try{ a = JSON.parse(CS.getItem(FAULT_KEY)) || []; }catch(e){ a = []; }
  const old = Date.now() - 30 * 864e5; faultLog = new Map();
  (Array.isArray(a) ? a : []).forEach(f => { if(f && f.at && f.last > old) faultLog.set(f.v + '|' + f.at + '|' + f.msg, f); });
}
function faultSave(){
  faultTimer = null; faultSavedAt = Date.now();
  try{ const a = Array.from(faultLog.values()).sort((x, y) => y.last - x.last).slice(0, 60); CS.setItem(FAULT_KEY, JSON.stringify(a)); }catch(e){ /* the store itself is down: nothing to do */ }
}
function fault(e, at, crash){
  if(faultBusy) return; faultBusy = true;
  try{
    // Never a key, a link's details or a long text: this is about the code, not about you.
    const msg = String((e && e.message) || e || 'unknown').replace(/\b(gh[pousr]_|github_pat_|sk-)\w+/g, '[key]').replace(/(https?:\/\/[^\s?'"]+)\?\S*/g, '$1').slice(0, 160);
    if(faultExpected(e, msg)) return;
    if(!faultLog) faultLoad();
    const v = window.COACH_VERSION || '', k = v + '|' + at + '|' + msg, f = faultLog.get(k), now = Date.now();
    if(f){ f.n++; f.last = now; } else faultLog.set(k, Object.assign({at: at, msg: msg, v: v, n: 1, first: now, last: now}, crash ? {crash: 1} : {}));
    if(!faultTimer) faultTimer = setTimeout(faultSave, f ? Math.max(5000, 6e5 - (now - faultSavedAt)) : 5000);
  }catch(x){ /* never make it worse */ }
  finally{ faultBusy = false; }
}
window.addEventListener('error', ev => { if(ev.message) fault(ev.error || ev.message, 'crash' + (ev.lineno ? ' line ' + ev.lineno : ''), true); });
window.addEventListener('unhandledrejection', ev => fault(ev.reason, 'promise', true));
