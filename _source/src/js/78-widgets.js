/* v258: iPhone widgets. Two things, neither changes anything saved on the phone:
   1. links (#food #train #weigh) so a widget button lands on the right screen;
   2. widget.json at the root of the sync space: the numbers the widgets show, worked out here so they match the app.
   It sits outside coach/ on purpose: sync never merges it back and never deletes it. */
function wgData(){
  const now = new Date(), ds = todayYMD(), es = (loadEntries(now) || []), t = dayTargets(now);
  const sum = f => Math.round(es.reduce((s, e) => s + (Number(f(e)) || 0), 0));
  const o = {day: ds, kcal: sum(e => e.kcal), target: Math.round(t.kcal),
    protein: [sum(e => e.protein), Math.round(t.protein)], carbs: [sum(e => e.carbs), Math.round(t.carbs)], fat: [sum(e => e.fat), Math.round(t.fat)],
    fibre: [sum(e => e.micros && e.micros.fiber), 35], next: null, fuel: null, week: []};
  try{ const u = wkUp(); if(u && u.s) o.next = {name: wkNm(u.s), day: u.s.day, time: u.s.time || ''}; }catch(e){}
  try{ const m = fuelModel(ds); if(m) o.fuel = {score: Math.round(m.score), word: m.word}; }catch(e){}
  try{ const R = wkRead(planMon(now)); o.week = R.S.filter(s => !s.skip).map(s => ({day: s.day, done: !!s.done})); }catch(e){}
  return o;
}
let wgLast = '';
async function wgPush(){
  try{
    const token = museSyncToken(); if(!token || !museSyncEnabled()) return;
    const o = wgData(), sig = JSON.stringify(o); if(sig === wgLast) return;
    const have = await museSyncGH(token, 'GET', '/contents/widget.json');
    if(have.status !== 200 && have.status !== 404) return;
    let same = false;
    if(have.status === 200) try{ const old = JSON.parse(museSyncUnB64(have.json.content)); delete old.at; same = JSON.stringify(old) === sig; }catch(e){}
    if(!same){
      const body = {message: 'Coach widgets', content: museSyncB64(JSON.stringify(Object.assign({at: now2()}, o)))};
      if(have.status === 200) body.sha = have.json.sha;
      const r = await museSyncGH(token, 'PUT', '/contents/widget.json', body);
      if(r.status !== 200 && r.status !== 201) return;
    }
    wgLast = sig;
  }catch(e){}            // the widgets are a nicety: never in the way of a sync
}
function now2(){ return new Date().toISOString(); }
(function(){
  const run = museSyncNow;
  museSyncNow = async function(opts){ const r = await run.apply(this, arguments); if(r && r.ok) await wgPush(); return r; };
})();
function wgGo(){
  const h = location.hash; if(h !== '#food' && h !== '#train' && h !== '#weigh') return;
  try{ history.replaceState(null, '', location.pathname); }catch(e){}
  const el = document.getElementById('launch');
  if(el && el.style.display !== 'none' && window.COACH_LAUNCH_ON) lnClose(h === '#train' ? 'train' : 'eat'); else setMode(h === '#train' ? 'train' : 'eat', true);
  setTimeout(() => {
    if(h === '#food'){ const b = document.getElementById('open-add'); if(b) b.click(); }
    if(h === '#weigh') openWeighIn(todayYMD());
  }, 650);
}
window.addEventListener('hashchange', wgGo);
setTimeout(wgGo, 900);
