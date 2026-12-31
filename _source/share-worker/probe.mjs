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
  log('client state', await post('/client/state', {code, key: ck, tz: 'Australia/Sydney'}));
  log('client allow', await post('/client/answer', {code, key: ck, allow: true}));
  log('trainer view', await post('/trainer/view', {code, key: tk}));
  log('client edit on', await post('/client/edit', {code, key: ck, allow: true}));
  log('trainer change', await post('/trainer/change', {code, key: tk, change: {op: 'add', d: 'today', entry: {name: 'Probe', category: 'evening meal'}, cid: 'probe1'}}));
  log('client stop', await post('/client/stop', {code, key: ck}));
}
console.log(out.join('\n'));

// Food library photos: every Wikipedia title COACH asks for, 50 at a time, as the phone asks for them.
try{
  const fs = await import('node:fs');
  const titles = JSON.parse(fs.readFileSync(new URL('./photo-titles.json', import.meta.url)));
  const bad = [];
  for(let i = 0; i < titles.length; i += 50){
    const part = titles.slice(i, i + 50);
    const r = await fetch('https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=pageimages&piprop=thumbnail&pithumbsize=100&pilimit=50&titles=' + encodeURIComponent(part.join('|')), {headers: {'User-Agent': 'COACH-check/1 (github.com/baileywalsh-maker)'}});
    const j = await r.json(), q = j.query || {};
    const back = {}; (q.normalized || []).concat(q.redirects || []).forEach(x => { back[x.to] = x.from; });
    const ok = new Set();
    Object.values(q.pages || {}).forEach(p => { if(p.thumbnail && !('missing' in p)){ let t = p.title; ok.add(t); while(back[t]){ t = back[t]; ok.add(t); } } });
    part.forEach(t => { if(!ok.has(t)) bad.push(t); });
  }
  console.log('photos: ' + (titles.length - bad.length) + '/' + titles.length + ' have a picture' + (bad.length ? '; none for: ' + bad.join(', ') : ''));
}catch(e){ console.log('photos: check failed ' + e.message); }
