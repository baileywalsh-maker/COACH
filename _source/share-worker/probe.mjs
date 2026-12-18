// Live check of the deployed sharing server, run by the jot repo's "COACH trainer helper" workflow
// after each deploy. Uses fresh throwaway keys and a brand-new code, so no real client is touched.
// Prints one line per step; no keys or personal data.
const U = process.argv[2] || 'https://coach-share.bailey-walsh.workers.dev';
const key = () => [...crypto.getRandomValues(new Uint8Array(32))].map(x => x.toString(16).padStart(2, '0')).join('');
const post = async (p, b) => { try{ const r = await fetch(U + p, {method: 'POST', headers: {'Content-Type': 'application/json', Origin: 'https://baileywalsh-maker.github.io'}, body: JSON.stringify(b)}); const t = await r.text(); return {st: r.status, t: t.slice(0, 160)}; }catch(e){ return {st: 0, t: String(e.message || e)}; } };
const out = []; const log = (n, r) => out.push(n + ': ' + r.st + ' ' + r.t);
const ck = key(), tk = key();
const reg = await post('/client/register', {key: ck}); log('register', reg);
let code = ''; try{ code = JSON.parse(reg.t).code || ''; }catch(e){}
log('view unknown code', await post('/trainer/view', {code: 'ZZZZZ2', key: tk}));
if(code){
  log('trainer request', await post('/trainer/request', {code, key: tk, name: 'Probe'}));
  log('client state', await post('/client/state', {code, key: ck}));
  log('client allow', await post('/client/answer', {code, key: ck, allow: true}));
  log('trainer view', await post('/trainer/view', {code, key: tk}));
  log('client edit on', await post('/client/edit', {code, key: ck, allow: true}));
  log('trainer change', await post('/trainer/change', {code, key: tk, change: {op: 'add', d: '2026-12-18', entry: {name: 'Probe', meal: 'Lunch'}, cid: 'probe1'}}));
  log('client stop', await post('/client/stop', {code, key: ck}));
}
console.log(out.join('\n'));
