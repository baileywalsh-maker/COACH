/* ---------- v253: every week runs off the plan ----------
   Bailey: "make each week go off the workout plan... each week it resets to the plan even if a session is missed...
   once I've finished, a 'great, you're done for the week' with a brief review and when the next session is."

   Before: Up next was whichever routine was done longest ago, whatever the plan said, and a week had to be planned by hand.
   Now:
   1. The plan repeats. A week with no plan of its own uses the usual one (`coachplan:base`), and is written down as that
      week's plan the first time COACH opens in it, so planned against actual can be looked back on. "Just this week"
      changes one week only. Monday always starts clean.
   2. wkRead(mon) lines the week's plan up with what was trained, live from the workouts. Nothing about it is stored.
        - A session counts whichever day it's done (matched by routine, then by day).
        - Done on another planned day = a swap: the session whose day was used takes the day that came free.
        - A missed one stays "still to do" until Sunday night, then the new week starts from the top.
   3. Up next, the launch page, the Fuel Gauge, alerts and HQ all follow that.
   Saved: `coachplan:base` {days: {"0".."6" (Mon..Sun): {t: "HH:MM" | "", rt?: "<routine id>"}}, set}. On a week in
   `coachplan:weeks`: `auto: 1` (copied from the usual plan) and `mv: 1` (a day was moved, so it's not the usual). */
const WK_BASE = 'coachplan:base', WK_DAY = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const wkDow = ds => (asDate(ds).getDay() + 6) % 7, wkIs = w => !!(w && w.days && (Object.keys(w.days).length || (w.set && !w.hush)));
const WK_M = {raw: null, base: null, read: new Map()};
// The usual week: the one you saved, or the last week you planned yourself (without moved days).
function wkBase(){
  const raw = (CS.getItem(PLAN_KEY) || '') + '\n' + (CS.getItem(WK_BASE) || ''); if(WK_M.raw === raw) return WK_M.base;
  let b = null; try{ b = JSON.parse(CS.getItem(WK_BASE) || 'null'); }catch(e){}
  if(!b || !b.days){ b = null; const all = planAll(), k = Object.keys(all).filter(m => wkIs(all[m]) && !all[m].auto && !all[m].mv && !all[m].one).sort().pop(); if(k && Object.keys(all[k].days).length) b = wkToBase(all[k].days, all[k].rt); }
  WK_M.raw = raw; WK_M.base = b; WK_M.read.clear(); return b;
}
function wkToBase(days, rt){ const o = {days: {}, set: Date.now()}; Object.keys(days).sort().forEach(ds => { o.days[wkDow(ds)] = Object.assign({t: days[ds] || ''}, rt && rt[ds] ? {rt: rt[ds]} : {}); }); return o; }
function wkFromBase(mon){ const b = wkBase(); if(!b || !Object.keys(b.days).length) return null; const w = {days: {}, rt: {}, skip: [], auto: 1}; Object.keys(b.days).sort().forEach(i => { const ds = ymd(addDays(parseYMD(mon), Number(i))); w.days[ds] = b.days[i].t || ''; if(b.days[i].rt) w.rt[ds] = b.days[i].rt; }); if(!Object.keys(w.rt).length) delete w.rt; return w; }
// This week and later weeks fall back to the usual plan. Weeks gone by never do: no making up history.
(function(){
  planWeek = function(mon){ const w = planAll()[mon]; if(wkIs(w)) return w; return mon >= planMon(new Date()) ? wkFromBase(mon) || (w && w.days ? w : null) : (w && w.days ? w : null); };
})();
// Written down once the week begins, so it can be looked back on.
function wkKeep(){ const mon = planMon(new Date()), w = planAll()[mon]; if(wkIs(w)) return false; const f = wkFromBase(mon); if(!f) return false; planSave(mon, f.days, {rt: f.rt || {}, auto: 1}); return true; }

/* ---- the week, planned against done ---- */
function wkRead(mon, now){
  now = now || Date.now(); const today = ymd(new Date(now)), raw = CS.getItem(TR_IDX) || ''; wkBase();
  const key = mon + today + (trActive() ? trActive().id : ''), hit = WK_M.read.get(key); if(hit && hit.raw === raw) return hit.v;
  const w = planWeek(mon), end = ymd(addDays(parseYMD(mon), 6)), rts = trJSON(TR_RT, []), nm = id => (rts.find(r => r && r.id === id) || {}).name || '';
  const S = w ? Object.keys(w.days).sort().map(ds => ({ds, t: w.days[ds] || '', rt: (w.rt || {})[ds] || null, name: nm((w.rt || {})[ds]), skip: (w.skip || []).indexOf(ds) >= 0})) : [];
  const D = trIdx().filter(x => x.s && x.d >= mon && x.d <= end).sort((a, b) => a.s - b.s).map(x => { const f = trLoadW(x.id) || {}; return {x, id: x.id, d: x.d, s: x.s, m: x.m, name: x.n, rt: f.rt || (rts.find(r => r.name === x.n) || {}).id || null, left: x.d >= ymd(addDays(new Date(now), -1)) ? trLeft(f) : 0}; });
  const free = D.slice(), take = (s, f) => { const i = free.findIndex(f); if(i < 0) return; s.done = free.splice(i, 1)[0]; };
  S.forEach(s => { if(s.rt) take(s, d => d.rt === s.rt && d.d === s.ds); }); S.forEach(s => { if(s.rt && !s.done) take(s, d => d.rt === s.rt); });          // the same routine, on its day first
  const known = new Set(S.map(s => s.rt).filter(Boolean)); S.forEach(s => { if(!s.done) take(s, d => d.d === s.ds && (!s.rt || !known.has(d.rt))); });       // something else on the planned day
  S.forEach(s => { if(!s.done && !s.rt) take(s, d => !known.has(d.rt) && d.d > s.ds); });   // plans with days but no routines: a later workout makes up a missed day, an earlier one never cancels a day to come
  const used = new Set(D.map(d => d.d));
  // Days still open whose own session is already done can take one whose day was used for something else.
  const open = S.filter(s => s.done && s.ds >= today && !used.has(s.ds)), lost = S.filter(s => !s.done && !s.skip && used.has(s.ds) && s.rt);
  lost.forEach(s => { const o = open.shift(); if(o){ s.to = o.ds; s.t2 = o.t; o.given = 1; } });
  S.forEach(s => { s.day = s.to || s.ds; s.time = s.to ? s.t2 : s.t; s.state = s.done ? 'done' : s.skip ? 'skip' : s.day < today || (used.has(s.day) && s.day === today) ? 'late' : s.day === today ? 'today' : 'next'; });
  const todo = S.filter(s => s.state === 'today' || s.state === 'next').sort((a, b) => a.day < b.day ? -1 : 1), late = S.filter(s => s.state === 'late');
  const v = {mon, end, w, S, D, extra: free, todo, late, n: S.length, done: S.filter(s => s.done).length, next: todo[0] || null, freed: open.map(o => o.ds), complete: S.length > 0 && !todo.length && !late.length && S.some(s => s.done)};
  WK_M.read.set(key, {raw, v}); return v;
}
// The first session of next week (or the one after, if that week's off).
function wkAfter(mon){ for(let i = 1; i <= 3; i++){ const m = ymd(addDays(parseYMD(mon), 7 * i)), r = wkRead(m); if(r.next) return r.next; } return null; }
function wkUp(){ // what's next, for everyone who asks
  const R = wkRead(planMon(new Date())); if(!R.n) return null;
  if(R.next) return {R, s: R.next, kind: R.next.state}; if(R.late.length) return {R, s: R.late[0], kind: 'late'};
  const a = wkAfter(R.mon); return {R, s: a, kind: R.done ? 'done' : 'over'};
}
function wkRt(s){ return s && s.rt ? trJSON(TR_RT, []).find(r => r && r.id === s.rt && r.ex.length) || null : null; }
function wkWhen(ds, t){ const n = Math.round((parseYMD(ds) - parseYMD(todayYMD())) / 864e5); return (n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : WK_DAY[wkDow(ds)] + (n > 6 ? ' ' + asDate(ds).getDate() + ' ' + asDate(ds).toLocaleDateString('en-GB', {month: 'short'}) : '')) + (t ? ' ' + t : ''); }
const wkNm = s => s.name || (s.done && s.done.name) || 'Session';

/* ---- everyone who asks "what's next" or "is today a gym day" gets the live answer ---- */
(function(){
  const nr = trNextRt; trNextRt = function(rts, idx){ try{ const u = wkUp(), r = u && wkRt(u.s); if(r) return rts.find(x => x.id === r.id) || r; }catch(e){} return nr.apply(this, arguments); };
  // A planned day whose session you did early is a rest day now; the Fuel Gauge and alerts leave it alone.
  const pt = planTimeFor; planTimeFor = function(ds){ const t = pt.apply(this, arguments); if(t === null || ds < todayYMD()) return t; try{ if(wkRead(planMon(ds)).freed.indexOf(ds) >= 0) return null; }catch(e){} return t; };
})();

/* ---- Train: the top card ---- */
// In the order it happened, then the order it's coming.
const wkAt = s => s.done ? s.done.s : parseYMD(s.day).getTime() + 864e5 - 1;
function wkStrip(R){
  return '<div class="wk-st" style="--n:' + R.n + '">' + R.S.slice().sort((a, b) => wkAt(a) - wkAt(b)).map(s => '<div class="wk-s ' + s.state + (R.next === s ? ' cur' : '') + '"><i>' + (s.done ? TR_I.check : s.state === 'late' ? '!' : s.skip ? '\u2013' : '') + '</i><b>' + esc(wkNm(s)) + '</b><small>' +
    (s.done ? PLAN_DN[wkDow(s.done.d)] + (s.done.left ? ' \u00b7 part' : '') : s.skip ? 'skipped' : s.state === 'late' ? 'was ' + PLAN_DN[wkDow(s.ds)] : s.state === 'today' ? 'today' : PLAN_DN[wkDow(s.day)]) + '</small></div>').join('') + '</div>';
}
function wkReview(R){ // the week in a few numbers
  const T = trPeriodSummary(R.mon, R.end) || {n: 0, vol: 0, mins: 0, prs: 0}, en = R.D.map(d => d.x.en).filter(Boolean), on = R.S.filter(s => s.done && s.done.d === s.ds).length; let fg = null;
  try{ const g = R.D.map(d => fwWorkoutScore(trLoadW(d.id))).filter(x => x != null); if(g.length) fg = Math.round(g.reduce((a, b) => a + b, 0) / g.length); }catch(e){}
  return {T, en: en.length ? en.reduce((a, b) => a + b, 0) / en.length : null, on, fg};
}
function wkDoneHTML(u){
  const R = u.R, V = wkReview(R), s = u.s, all = R.done === R.n, r = wkRt(s), tile = (v, l) => '<div><b>' + v + '</b><span>' + l + '</span></div>';
  const best = R.S.filter(x => x.done && x.done.x.en).sort((a, b) => b.done.x.en - a.done.x.en)[0];
  return '<div class="tx-hero wk-done tx-rise" style="--d:0"><div class="wk-glow"></div><div class="wk-dt"><span class="wk-orb">' + TR_I.check + '</span><div><div class="tx-hero-n">' + (all ? 'Great, you\u2019re done for the week' : 'Week closed') + '</div><div class="tx-hero-m">' + (all ? 'All ' + R.n + ' sessions in.' : R.done + ' of ' + R.n + ' sessions, the rest skipped.') + '</div></div></div>' + wkStrip(R) +
    '<div class="wk-tiles">' + tile(fmtK(V.T.vol), 'kg lifted') + tile(fmtMins(V.T.mins), 'trained') + (V.T.prs ? tile(V.T.prs, V.T.prs === 1 ? 'new best' : 'new bests') : tile(V.on + ' of ' + R.n, 'on the day')) + tile(V.en ? V.en.toFixed(1) + '<s>/5</s>' : '\u2013', 'energy') + '</div>' +
    (best && best.done.x.en >= 4 ? '<p class="wk-p">' + esc(wkNm(best)) + ' felt best' + (V.fg != null ? '. You started your sessions on ' + V.fg + ' readiness on average.' : '.') + '</p>' : '') +
    (s ? '<div class="wk-nx"><span><small>Next session</small><b>' + esc(wkNm(s)) + '</b><em>' + esc(wkWhen(s.day, s.time)) + '</em></span>' + (r ? '<button type="button" data-rtstart="' + r.id + '">Do it early</button>' : '') + '</div>' : '') + '</div>';
}
function wkHero(box){
  const u = wkUp(), hero = box.querySelector('.tx-hero'); if(!u || !hero) return;
  if(u.kind === 'done' || u.kind === 'over'){
    if(u.kind === 'done'){ const t = hero.querySelector('#tr-gym'), k = document.createElement('div'); k.innerHTML = wkDoneHTML(u); const n = k.firstChild; hero.replaceWith(n); if(t){ const g = document.createElement('div'); g.className = 'wk-gym'; g.appendChild(t); n.appendChild(g); }
      n.querySelectorAll('[data-rtstart]').forEach(b => b.onclick = () => trStart(b.dataset.rtstart)); }
    return; }
  const s = u.s, k = hero.querySelector('.tx-k'), go = hero.querySelector('.tx-go span'), nm = wkNm(s), early = u.kind === 'next', r = wkRt(s);
  k.innerHTML = u.kind === 'late' ? 'Still to do' : 'Next'; const l = hero.querySelector('.tx-hero-l');
  const pos = '<div class="wk-when"><b>' + (u.kind === 'late' ? 'Was ' + WK_DAY[wkDow(s.ds)] : esc(wkWhen(s.day, s.time))) + '</b><span>' + (s.to ? 'moved from ' + PLAN_DN[wkDow(s.ds)] : 'session ' + Math.min(u.R.n, u.R.done + 1) + ' of ' + u.R.n) + '</span></div>';
  const top = hero.querySelector('.tx-hero-top'); if(top) top.insertAdjacentHTML('afterend', pos);
  if(go && r) go.textContent = early ? 'Do ' + nm + ' early' : u.kind === 'late' ? 'Do ' + nm + ' today' : 'Start ' + nm;
  if(l && early) l.textContent = 'Not due until ' + (wkWhen(s.day, s.time) || '').toLowerCase().replace(/^(mon|tue|wednes|thurs|fri|satur|sun)day/, m => m.charAt(0).toUpperCase() + m.slice(1)) + '. Ready now? Go for it.';
  const late = u.kind !== 'late' ? u.R.late : u.R.late.slice(1); let h = '<div class="tr-card wk-card tx-rise" style="--d:1"><div class="wk-h"><b>This week</b><span>' + u.R.done + ' of ' + u.R.n + ' done</span></div>' + wkStrip(u.R);
  late.forEach(x => { const q = wkRt(x); h += '<div class="wk-late"><span><b>' + esc(wkNm(x)) + '</b> from ' + WK_DAY[wkDow(x.ds)] + ' is still to do</span>' + (q ? '<button type="button" data-rtstart="' + q.id + '">Do it now</button>' : '') + '</div>'; });
  hero.insertAdjacentHTML('afterend', h + '</div>'); hero.nextElementSibling.querySelectorAll('[data-rtstart]').forEach(b => b.onclick = () => trStart(b.dataset.rtstart));
}
(function(){
  const rw = trRenderWorkout;
  trRenderWorkout = function(box){ if(!trActive()) try{ wkKeep(); }catch(e){} const r = rw.apply(this, arguments); if(trActive()) return r;
    try{ wkHero(box); const u = wkUp(), sm = box.querySelector('#pl-open small'), b = box.querySelector('#pl-open b'); if(u && sm){ const bad = sm.querySelector('.pl-badfix'), w = u.R.w; sm.textContent = w.one || w.mv ? 'Changed for this week. Your usual plan is back on Monday' : 'The same every week'; if(b) b.textContent = 'Your plan'; if(bad) sm.insertAdjacentElement('afterend', bad); } }catch(e){}
    return r; };
})();

/* ---- the planner: every week, or just this one ---- */
(function(){
  const op = planOpen; planOpen = function(mon){ mon = mon || planMon(new Date()); const w = planAll()[mon]; op.call(this, mon); PLAN_ED.one = !!(w && (w.one || w.mv)); planDraw(); };
  const pd = planDraw;
  planDraw = function(){ const r = pd.apply(this, arguments), E = PLAN_ED, b = document.getElementById('tr-fin-body'), sum = b && b.querySelector('.pl-sum'); if(!E || !sum) return r;
    const sub = b.querySelector('.fg-ph .tr-mini'); if(sub) sub.textContent = 'Set it once. Every week starts from it.';
    sum.insertAdjacentHTML('afterend', '<div class="wk-rep"><div class="pl-seg"><button type="button" data-wkr="0" class="' + (E.one ? '' : 'on') + '">Every week</button><button type="button" data-wkr="1" class="' + (E.one ? 'on' : '') + '">Just this week</button></div><p>' + (E.one ? 'Only this week changes. The next one goes back to your usual plan.' : 'This becomes your usual plan. Each Monday starts fresh from it, whatever happened the week before.') + '</p></div>');
    b.querySelectorAll('[data-wkr]').forEach(x => x.onclick = () => { E.one = x.dataset.wkr === '1'; try{ tick(); }catch(e){} planDraw(); });
    const sv = b.querySelector('#pl-save'), go = sv.onclick;
    sv.onclick = () => { const e = {mon: E.mon, days: Object.assign({}, E.days), rt: Object.assign({}, E.rt), one: E.one}; go(); wkSet(e); try{ trRefresh(); renderDay(); }catch(x){} };
    return r; };
})();
function wkSet(e){ const all = planAll(), w = all[e.mon]; if(!w) return; ['auto', 'mv', 'one', 'hush'].forEach(k => { delete w[k]; }); if(e.one) w.one = 1; lsSet(PLAN_KEY, JSON.stringify(all)); if(!e.one) lsSet(WK_BASE, JSON.stringify(wkToBase(e.days, e.rt))); WK_M.raw = null; try{ planPushHQ(); }catch(x){} }

/* ---- Home: a session that didn't happen ---- */
(function(){
  const ph = planRenderHome;
  planRenderHome = function(){ try{ wkKeep(); }catch(e){} ph.apply(this, arguments); const box = document.getElementById('pl-card'); if(!box) return;
    // The plan's own card asks about a day; what matters is whether the session got done, on any day.
    const b = box.querySelector('[data-plsk]'); if(!b) return; const R = wkRead(planMon(new Date())), s = R.S.find(x => x.ds === b.dataset.plsk);
    if(!s) return; if(s.done || s.to){ const l = R.late[0]; if(!l) return box.remove(); }
    const x = s.done || s.to ? R.late[0] : s; if(x.name && !box.dataset.wk){ const t = box.querySelector('.pl-h b'); if(t && x === s) t.innerHTML = WK_DAY[wkDow(x.ds)] + '\u2019s ' + esc(x.name) + ' didn\'t happen<small>Move it, or it stays open until Sunday.</small>'; }
    box.querySelectorAll('[data-plmv]').forEach(q => { const f = q.onclick; q.onclick = () => { const mon = planMon(q.dataset.plmv.split('|')[0]); f(); const all = planAll(); if(all[mon]){ all[mon].mv = 1; delete all[mon].auto; lsSet(PLAN_KEY, JSON.stringify(all)); try{ trRefresh(); renderDay(); }catch(e){} } }; }); };
})();

/* ---- planned against actual (Week wrapped) ---- */
function wkLate(s){ // how it went against the plan, in words
  if(!s.done) return s.skip ? ['skip', 'Skipped'] : ['miss', 'Missed']; const n = Math.round((parseYMD(s.done.d) - parseYMD(s.ds)) / 864e5);
  if(n) return ['mv', Math.abs(n) + ' day' + (Math.abs(n) === 1 ? '' : 's') + (n < 0 ? ' early' : ' late')]; if(!s.t) return ['on', 'On the day'];
  const p = s.t.split(':').map(Number), d = new Date(s.done.s), m = d.getHours() * 60 + d.getMinutes() - p[0] * 60 - p[1]; return Math.abs(m) <= 15 ? ['on', 'On time'] : [Math.abs(m) <= 60 ? 'on' : 'mv', fmtMins(Math.abs(m)) + (m < 0 ? ' early' : ' late')];
}
function wkVsHTML(mon){
  const R = wkRead(mon), now = todayYMD(), over = R.end < now; if(!R.n) return ''; const W = 336, X = i => 24 + i * 48, y1 = 36, y2 = 98, ac = s => { const r = wkRt(s); return r ? trAreaColOf(r.ex.map(e => e.n)) : '#8fb4ff'; };
  let g = ''; R.S.forEach(s => { const a = X(wkDow(s.ds)), c = ac(s); if(s.done){ const b = X(wkDow(s.done.d)); g += '<path class="wk-l" pathLength="1" d="M' + a + ' ' + (y1 + 12) + 'C' + a + ' ' + (y1 + 38) + ' ' + b + ' ' + (y2 - 38) + ' ' + b + ' ' + (y2 - 12) + '" stroke="' + c + '"/><circle cx="' + b + '" cy="' + y2 + '" r="11" fill="' + c + '"/><path d="m' + (b - 4.5) + ' ' + (y2 + .5) + ' 3 3 6-6.5" stroke="#0b0d11" stroke-width="2.2"/>'; }
    g += '<circle cx="' + a + '" cy="' + y1 + '" r="10.5" stroke="' + (s.done || (!over && s.state !== 'late') ? c : s.skip ? 'rgba(255,255,255,.3)' : '#ff8a7a') + '" stroke-width="2"' + (s.done ? '' : ' stroke-dasharray="3 3.4"') + '/>'; });
  R.extra.forEach(d => { g += '<circle cx="' + X(wkDow(d.d)) + '" cy="' + y2 + '" r="7" fill="rgba(255,255,255,.35)"/>'; });
  const on = R.S.filter(s => s.done && wkLate(s)[0] === 'on').length, hd = R.done === R.n ? (on === R.n ? 'All ' + R.n + ', right on plan' : 'All ' + R.n + ' done') : R.done + ' of ' + R.n + ' done';
  return '<div class="ln-card ln-rise wk-vs" style="--d:4"><div class="ln-lab">Planned and actual<span>' + hd + '</span></div><svg viewBox="0 0 ' + W + ' 116" role="img" aria-label="' + hd + '"><g fill="none" stroke-linecap="round" stroke-linejoin="round">' + ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => '<text x="' + X(i) + '" y="12" text-anchor="middle">' + d + '</text>').join('') +
    '<line x1="8" x2="' + (W - 8) + '" y1="' + y1 + '" y2="' + y1 + '" class="r"/><line x1="8" x2="' + (W - 8) + '" y1="' + y2 + '" y2="' + y2 + '" class="r"/>' + g + '</g></svg><div class="wk-vk"><span>Top: planned</span><span>Bottom: trained</span></div>' +
    R.S.map(s => { const L = !s.done && !over && s.state !== 'late' && !s.skip ? ['', 'To come'] : wkLate(s); return '<div class="wk-vr"><i style="background:' + ac(s) + '"></i><div><b>' + esc(wkNm(s)) + '</b><small>' + PLAN_DN[wkDow(s.ds)] + (s.t ? ' ' + s.t : ', any time') + (s.done ? ' \u2192 ' + PLAN_DN[wkDow(s.done.d)] + ' ' + trHM(s.done.s) + ' \u00b7 ' + fmtMins(s.done.m).replace(/ /g, '\u00a0') : '') + '</small></div><em class="' + L[0] + '">' + L[1] + '</em></div>'; }).join('') +
    (R.extra.length ? '<div class="wk-vr"><i></i><div><b>' + esc(R.extra.map(d => d.name).join(', ')) + '</b><small>' + R.extra.map(d => PLAN_DN[wkDow(d.d)] + ' ' + trHM(d.s)).join(', ') + '</small></div><em>Extra</em></div>' : '') + '</div>';
}
(function(){
  const dp = dePeriod;
  dePeriod = function(monthly){ const r = dp.apply(this, arguments); if(monthly) return r;
    try{ const box = document.getElementById('ln-in'), shown = DE.week || currentWeekReview(), h = shown ? wkVsHTML(planMon(parseYMD(shown.week))) : ''; if(!h) return r;
      const wo = box.querySelector('.de-wo'), at = wo && wo.closest('.ln-card'); if(at) at.insertAdjacentHTML('afterend', h); else { const e = box.querySelector('.pl-wrap'); if(e) e.insertAdjacentHTML('beforebegin', h); } }catch(e){}
    return r; };
  // At the end of a workout: where that leaves the week.
  const tw = trWrapOpen;
  trWrapOpen = function(w){ const r = tw.apply(this, arguments);
    try{ const u = wkUp(), at = document.querySelector('#ln-in .de-hero'); if(!u || !at || planMon(w.d) !== u.R.mon) return r; const s = u.s, dn = u.kind === 'done';
      at.insertAdjacentHTML('afterend', '<div class="ln-card ln-rise wk-wr' + (dn ? ' all' : '') + '" style="--d:2"><div class="ln-lab">' + (dn ? 'That\u2019s your week done' : 'Your week') + '<span>' + u.R.done + ' of ' + u.R.n + '</span></div>' + wkStrip(u.R) + (s ? '<p>' + (u.kind === 'late' ? '<b>' + esc(wkNm(s)) + '</b> is still to do this week.' : 'Next: <b>' + esc(wkNm(s)) + '</b>, ' + esc(wkWhen(s.day, s.time).replace(/^(Today|Tomorrow)/, m => m.toLowerCase())) + '.') + '</p>' : '') + '</div>'); }catch(e){}
    return r; };
  // The Eat or Train page says when it's due, and when the week is done.
  const lc = lnChoose;
  lnChoose = function(){ const r = lc.apply(this, arguments);
    try{ const u = !trActive() && wkUp(), t = u && document.querySelector('#ln-in .lc-card.train .lc-t'); if(!t) return r; const s = u.s, b = t.querySelector('b'), m = t.querySelector('small');
      if(u.kind === 'done'){ b.textContent = 'Done for the week'; m.textContent = s ? 'Next: ' + wkNm(s) + ', ' + wkWhen(s.day, s.time) : 'Every session on the plan'; }
      else if(s && u.kind !== 'over'){ b.textContent = wkNm(s); m.textContent = (u.kind === 'late' ? 'Still to do this week' : wkWhen(s.day, s.time)) + ' \u00b7 ' + u.R.done + ' of ' + u.R.n + ' done'; } }catch(e){}
    return r; };
  const mi = museSyncInsights;
  museSyncInsights = function(){ const o = mi.apply(this, arguments);
    // v254: whose day it is. Dates in the sync files are always this phone's own.
    try{ o.clock = {timeZone: ptTz(), today: todayYMD()}; }catch(e){}
    try{ const R = wkRead(planMon(new Date())), u = wkUp(); if(R.n) o.weekPlan = {week: R.mon, done: R.done, of: R.n, sessions: R.S.map(s => ({session: wkNm(s), planned: s.ds, time: s.t || null, status: s.state === 'late' ? 'still to do' : s.state === 'skip' ? 'skipped' : s.state === 'done' ? 'done' : 'to come', movedTo: s.to || null, trainedAt: s.done ? new Date(s.done.s).toISOString() : null})), next: u && u.s ? {session: wkNm(u.s), date: u.kind === 'late' ? null : u.s.day, time: u.s.time || null} : null, weekDone: !!u && u.kind === 'done'}; }catch(e){}
    return o; };
  setTimeout(() => { try{ if(wkKeep()) renderDay(); }catch(e){} }, 1500);
})();
