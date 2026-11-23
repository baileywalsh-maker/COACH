/* =====================================================================
   v168: supersets. Two (or more) exercises next to each other done back to
   back: a set of one, a set of the next, then the rest. Stored as `ss` on each
   exercise (the same letter = the same superset) in routines, the live
   workout and saved workouts. Old data has no `ss`, so nothing changes for it.
   ===================================================================== */
const TR_SS_ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
// Keep supersets tidy: members must sit next to each other, a lone member is
// no superset, and groups are lettered A, B, C from the top.
function trSsClean(list){
  if(!Array.isArray(list)) return list;
  // Split groups that got separated, and drop lone members.
  let run = 0;
  for(let i = 0; i < list.length; i++){
    const e = list[i]; if(!e || !e.ss) continue;
    const prevSame = i > 0 && list[i - 1] && list[i - 1].ss && list[i - 1]._r === run && list[i - 1]._s === e.ss;
    if(!prevSame) run++;
    e._r = run; e._s = e.ss;
  }
  const size = {}; list.forEach(e => { if(e && e._r) size[e._r] = (size[e._r] || 0) + 1; });
  let n = 0; const letter = {};
  list.forEach(e => {
    if(!e) return;
    if(e._r && size[e._r] > 1){ if(!letter[e._r]) letter[e._r] = TR_SS_ABC[n++ % 26]; e.ss = letter[e._r]; }
    else delete e.ss;
    delete e._r; delete e._s;
  });
  return list;
}
// Is exercise i followed by a partner in the same superset?
function trSsMid(list, i){ return !!(list && list[i] && list[i].ss && list[i + 1] && list[i + 1].ss === list[i].ss); }
function trSsFirst(list, i){ return !!(list[i] && list[i].ss && !(i > 0 && list[i - 1] && list[i - 1].ss === list[i].ss)); }
// Link exercise i with the next one, or unlink them if they already are.
function trSsToggle(list, i){
  const a = list[i], b = list[i + 1]; if(!a || !b) return list;
  if(a.ss && a.ss === b.ss){
    const fresh = '~' + Date.now().toString(36);
    for(let j = i + 1; j < list.length && list[j].ss === a.ss; j++) list[j].ss = fresh;   // cut the group between i and i+1
  } else {
    const id = a.ss || b.ss || ('~' + Date.now().toString(36));
    const old = [a.ss, b.ss].filter(Boolean);
    list.forEach(e => { if(e === a || e === b || (e.ss && old.includes(e.ss))) e.ss = id; });
  }
  return trSsClean(list);
}
// How long to rest after ticking a set of exercise ei in the live workout:
// -1 = go straight to the next exercise of the superset.
function trSsRest(a, ei){
  const e = a.ex[ei]; const pref = trPrefs().rest;
  if(e && e.ss){
    // Straight on while a partner further down still has a set to do this round.
    for(let j = ei + 1; j < a.ex.length && a.ex[j].ss === e.ss; j++) if(a.ex[j].sets.some(s => !s.done)) return -1;
    // The rest after the round is the last partner's rest.
    let k = ei; while(a.ex[k + 1] && a.ex[k + 1].ss === e.ss) k++;
    const last = a.ex[k]; return last.rest != null ? last.rest : pref;
  }
  return e && e.rest != null ? e.rest : pref;
}
// After a set in a superset, bring the next exercise's open set into view.
function trSsNudge(a, ei){
  const e = a.ex[ei];
  for(let j = ei + 1; j < a.ex.length && a.ex[j].ss === e.ss; j++){
    const si = a.ex[j].sets.findIndex(s => !s.done);
    if(si >= 0){ setTimeout(() => { const b = document.querySelector('[data-ck="' + j + ':' + si + '"]'); if(b) try{ b.scrollIntoView({block: 'center', behavior: 'smooth'}); }catch(_){} }, 120); return; }
  }
}
function trSsCls(list, i){
  const e = list[i]; if(!e || !e.ss) return '';
  return ' ss' + (trSsFirst(list, i) ? ' ss-first' : '') + (trSsMid(list, i) ? '' : ' ss-last');
}
function trSsHead(list, i){
  if(!trSsFirst(list, i)) return '';
  let n = 0; for(let j = i; j < list.length && list[j].ss === list[i].ss; j++) n++;
  return '<div class="ss-h"><span class="ss-tag">' + TR_I.link + 'Superset ' + esc(list[i].ss) + '</span><span>' + n + ' exercises back to back · rest after each round</span></div>';
}
// Routine editor: the link between two cards.
function trSsLink(list, i){
  const on = trSsMid(list, i);
  return '<button class="rx-ss' + (on ? ' on' : '') + '" data-sslink="' + i + '">' + TR_I.link + (on ? 'Superset · tap to split' : 'Superset with next') + '</button>';
}
// Live workout menu items.
function trSsMenu(list, ei, save){
  const items = [];
  const copy = () => list.map(e => Object.assign({}, e));
  if(ei < list.length - 1 && !trSsMid(list, ei)) items.push(['Superset with next exercise', () => save(trSsToggle(copy(), ei))]);
  if(list[ei] && list[ei].ss) items.push(['Take out of the superset', () => { const c = copy(); delete c[ei].ss; save(trSsClean(c)); }]);
  return items;
}
// Hevy's export numbers its supersets; same number next to each other = one superset.
function trSsFromIds(ex){
  ex.forEach(e => { if(e.ssid) e.ss = '~h' + e.ssid; delete e.ssid; });
  return trSsClean(ex);
}
