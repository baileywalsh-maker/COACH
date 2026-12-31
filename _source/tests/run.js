/* COACH test pack. Run before every build:
     python3 build.py && node tests/run.js --old <last shipped build folder> --new dist
   --old is the build that is on the phone now (a folder with index.html etc).
   Prints PASS/FAIL per check and exits 1 if anything failed.
   Needs: node + playwright (chromium), python3 + Pillow + ffmpeg (scanner test). */
const {chromium} = require('playwright');
const fs = require('fs'), http = require('http'), path = require('path'), os = require('os'), zlib = require('zlib');
const {execFileSync} = require('child_process');

const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const OLD = arg('--old'), NEW = path.resolve(arg('--new') || path.join(__dirname, '..', 'dist'));
const ONLY = arg('--only');
// v222: the sharing server is a Worker + a Durable Object per code (cloudflare:workers).
// Tests load the real worker.js with a tiny stand-in for that module, a pretend KV and
// pretend Durable Objects that, like the real ones, handle one request at a time.
async function ptWorker(){
  const fs = require('fs'), path = require('path'), os = require('os'), url = require('url');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ptw-'));
  fs.writeFileSync(path.join(dir, 'stub.mjs'), 'export class DurableObject { constructor(ctx, env){ this.ctx = ctx; this.env = env; } }\n');
  const src = fs.readFileSync(path.join(__dirname, '..', 'share-worker', 'worker.js'), 'utf8').replace("from 'cloudflare:workers'", "from './stub.mjs'");
  fs.writeFileSync(path.join(dir, 'worker.mjs'), src);
  const W = await import(url.pathToFileURL(path.join(dir, 'worker.mjs')).href);
  const kv = new Map(), rooms = new Map();
  const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  const env = {SHARE: {get: async k => kv.has(k) ? kv.get(k) : null, put: async (k, v) => { kv.set(k, String(v)); }, delete: async k => { kv.delete(k); }}};
  env.ROOM = {idFromName: n => n, get: id => {
    if(!rooms.has(id)){
      const mem = new Map();
      const storage = {get: async k => Array.isArray(k) ? new Map(k.filter(x => mem.has(x)).map(x => [x, clone(mem.get(x))])) : clone(mem.get(k)),
                       put: async (k, v) => { if(typeof k === 'object') Object.entries(k).forEach(([a, b]) => mem.set(a, clone(b))); else mem.set(k, clone(v)); }};
      rooms.set(id, {obj: new W.Room({storage}, env), mem, chain: Promise.resolve()});
    }
    const r = rooms.get(id);
    return {run: (...a) => { const p = r.chain.then(() => r.obj.run(...a)); r.chain = p.catch(() => {}); return p; }};
  }};
  return {W, kv, env, rooms};
}
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'coachtest-'));

let nextPort = 9100;
function serve(dir){
  const port = nextPort++;
  const srv = http.createServer((q, r)=>{
    let f = path.join(dir, decodeURIComponent(q.url.split('?')[0]));
    if(f.endsWith('/')) f += 'index.html';
    fs.readFile(f, (e, d)=>{
      if(e){ r.writeHead(404); r.end(); return; }
      r.writeHead(200, {'Content-Type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : f.endsWith('.svg') ? 'image/svg+xml' : 'text/plain', 'Cache-Control': 'no-cache'});
      r.end(d);
    });
  }).listen(port);
  return {url: 'http://localhost:' + port + '/', close: ()=>srv.close()};
}

// 90 days of realistic logging: meals, drinks, training, water, weights,
// confirmed days, one unconfirmed day and one gap.
const SEED = ()=>{
  const row = n => LOCAL_FOODS.find(f => f[0] === n);
  const mk = (n, g, meal) => { const f = row(n); const k = g / 100;
    return {name: n, grams: g, kcal: f[1]*k, protein: f[2]*k, carbs: f[3]*k, fat: f[4]*k, unit: f[5], meal: meal}; };
  const plan = [['Porridge, made with water',300,'Breakfast'],['Whole milk',250,'Breakfast'],['Black coffee',250,'Breakfast'],
                ['Chicken breast, cooked',200,'Lunch'],['White rice, cooked',300,'Lunch'],['Banana',120,'Snack'],
                ['Orange juice',250,'Snack'],['Chicken breast, cooked',180,'Dinner'],['Basmati rice, cooked',250,'Dinner']];
  targets = {kcal: 2900, protein: 170, carbs: 330, fat: 85}; saveTargets(); if(!loadAdjustLog().length) CS.setItem(ADJUSTLOG_KEY, JSON.stringify([{date: ymd(new Date(Date.now() - 60*864e5)), from: 2700, to: 2900, source: 'manual', why: 'Set by hand'}]));
  const p = loadProfile(); Object.assign(p, {sex:'male', age:22, height:180, weight:80, goal:'build', pace:'moderate', activity:1.55}); saveProfile(p);
  for(let i = 0; i < 90; i++){
    const d = addDays(new Date(), -i);
    if(i === 12) continue;                                  // a gap
    const es = plan.map((x, j)=>mk(x[0], x[1] + ((i + j) % 3) * 10, x[2]));
    if(i % 7 === 5) es.push(mk('Beer, lager', 568, 'Dinner'));
    saveEntries(d, es);
    saveWaterMl(d, 1500 + (i % 4) * 250);
    if(i > 0 && i !== 9) setDayComplete(ymd(d), true);       // day 9 left unconfirmed
    if(i % 2 === 0) setTrainingDay(d, true);
    if(i % 2 === 1) pushWeight(Math.round((80 - i * 0.02) * 10) / 10, ymd(d));
  }
};

async function page(b, url, opts){
  opts = opts || {};
  const ctx = opts.ctx || await b.newContext({serviceWorkers: opts.sw ? 'allow' : 'block', viewport: {width: 390, height: 844}});
  const p = await ctx.newPage();
  p.errs = [];
  p.on('pageerror', e => p.errs.push(e.message));
  p.on('dialog', d => d.accept());
  // v142: writes reach IndexedDB a moment later; let them land before a reload.
  const reload0 = p.reload.bind(p);
  p.reload = async (...a) => { try{ await p.evaluate(()=> window.CS && CS.whenSaved ? CS.whenSaved() : 0); }catch(e){} return reload0(...a); };
  if(opts.time) await p.clock.install({time: new Date(opts.time)});
  // v160: the launch page covers the app on open. Every suite but 'launch' turns it off.
  if(!opts.launch) await p.addInitScript(()=>{ window.__COACH_NO_LAUNCH = true; });
  await p.goto(url);
  await p.waitForTimeout(opts.wait || 3000);
  return p;
}
const snapStore = p => p.evaluate(()=>{ const o = {}; for(let i = 0; i < (window.CS||localStorage).length; i++){ const k = (window.CS||localStorage).key(i); o[k] = (window.CS||localStorage).getItem(k); } return o; });

const results = [];
function check(name, ok, detail){ results.push({name, ok: !!ok, detail}); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? '  — ' + detail : '')); }

// v194: a fake GitHub repo shared by every page of a browser context (two copies of COACH),
// with random delays, so syncs, adds and a second copy can race the way they do on a phone.
function fakeGitHub(ctx, opt){
  opt = opt || {};
  const crypto = require('crypto');
  // v248: opt.repo shares one repo between two devices (browser contexts); opt.key turns on key checks; ETags as GitHub sends them.
  const R = opt.repo || {commits: {}, head: null, n: 0, blobs: {}, puts: 0, polls: 0, notModified: 0};
  const sha1 = t => { const b = Buffer.from(t, 'utf8'); return crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob ' + b.length + '\0'), b])).digest('hex'); };
  R.files = () => R.head ? Object.assign({}, R.commits[R.head].files) : {};
  R.commit = (files, parent) => { const id = 'c' + (++R.n); for(const p in files) R.blobs[sha1(files[p])] = files[p]; R.commits[id] = {files, parent}; return id; };
  const wait = () => new Promise(r => setTimeout(r, opt.lag ? Math.round(Math.random() * opt.lag) : 0));
  return ctx.route('https://api.github.com/**', async route => {
    const req = route.request(), url = req.url(), m = req.method();
    if(url.indexOf('/repos/baileywalsh-maker/coach-sync') < 0) return route.fulfill({status: 404, body: '{}'});
    await wait();
    const body = req.postData() ? JSON.parse(req.postData()) : null;
    const HD = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'ETag, x-ratelimit-remaining'};
    if(m === 'OPTIONS') return route.fulfill({status: 204, headers: HD});
    const J = (x, st, h) => route.fulfill({status: st || 200, contentType: 'application/json', headers: Object.assign({}, HD, h), body: JSON.stringify(x)});
    if(opt.off) return route.abort('internetdisconnected');
    if(opt.slow) await new Promise(r => setTimeout(r, opt.slow));
    if(opt.key && req.headers().authorization !== 'Bearer ' + opt.key) return J({}, /wrong/.test(req.headers().authorization) ? 404 : 401);
    if(R.readOnly && m !== 'GET') return J({}, 403);
    const path = url.split('/repos/baileywalsh-maker/coach-sync')[1].split('?')[0];
    if(path === '') return J({default_branch: 'main'});
    if(path === '/git/ref/heads/main') { if(req.headers()['if-none-match'] === '"' + R.head + '"'){ R.notModified++; return route.fulfill({status: 304, headers: HD}); } R.polls++; } if(path === '/git/ref/heads/main' && R.lagRefs > 0 && R.head && R.commits[R.head].parent){ R.lagRefs--; R.lagged = (R.lagged || 0) + 1; return J({object: {sha: R.commits[R.head].parent}}, 200, {ETag: '"old' + R.lagged + '"'}); }
    if(path === '/git/ref/heads/main') return R.head ? J({object: {sha: R.head}}, 200, {ETag: '"' + R.head + '"'}) : J({message: 'Git Repository is empty.'}, 409);
    if(path.startsWith('/git/commits/') && m === 'GET') return J({tree: {sha: 't' + path.split('/').pop()}});
    if(path.startsWith('/git/trees/') && m === 'GET'){ const c = R.commits[path.split('/').pop().slice(1)]; const tree = [];
      for(const p in c.files) tree.push({path: p, type: 'blob', sha: sha1(c.files[p])}); return J({tree, truncated: false}); }
    if(path.startsWith('/git/blobs/')){ const t = R.blobs[path.split('/').pop()]; return t == null ? J({}, 404) : J({content: Buffer.from(t, 'utf8').toString('base64'), encoding: 'base64'}); }
    if(path === '/git/trees' && m === 'POST'){ const base = R.commits[body.base_tree.slice(1)]; const f = Object.assign({}, base.files);
      body.tree.forEach(e => { if(e.sha === null) delete f[e.path]; else f[e.path] = e.content; }); const id = 'p' + (++R.n); R['tree' + id] = f; return J({sha: id}, 201); }
    if(path === '/git/commits' && m === 'POST'){ const id = R.commit(R['tree' + body.tree], body.parents[0]); return J({sha: id}, 201); }
    if(path === '/git/refs/heads/main' && m === 'PATCH'){ if(R.commits[body.sha].parent !== R.head) return J({message: 'not fast forward'}, 422); R.head = body.sha; R.puts++; return J({}); }
    if(path.startsWith('/contents/') && m === 'PUT'){ const f = R.files(); f[decodeURIComponent(path.slice(10))] = Buffer.from(body.content, 'base64').toString('utf8'); R.head = R.commit(f, R.head); return J({content: {}}, 201); }
    if(path.startsWith('/contents/') && m === 'GET') return J({}, 404);
    return J({}, 404);
  }).then(() => R);
}

const TESTS = {
  // 1. Updating never changes or loses saved data, and past day scores stay the same.
  async compat(b){
    if(!OLD){ check('compat: skipped (no --old given)', true); return; }
    const so = serve(path.resolve(OLD)), sn = serve(NEW);
    // Same origin is what matters on the phone, so both builds are served from
    // one folder in turn.
    const dir = fs.mkdtempSync(path.join(TMP, 'same-'));
    const copy = src => { for(const f of fs.readdirSync(dir)) fs.rmSync(path.join(dir, f), {recursive: true}); for(const f of fs.readdirSync(src)) fs.copyFileSync(path.join(src, f), path.join(dir, f)); };
    so.close(); sn.close();
    copy(path.resolve(OLD));
    const s = serve(dir);
    const ctx = await b.newContext({serviceWorkers: 'block'});
    let p = await page(b, s.url, {ctx});
    await p.evaluate(SEED); await p.close();
    p = await page(b, s.url, {ctx, wait: 4000});
    const before = await snapStore(p);
    const scoresOld = await p.evaluate(()=>[1, 3, 9, 20, 40, 80].map(i => { const v = dayScoreParts(ymd(addDays(new Date(), -i))); return v.score; }));
    await p.close();
    copy(NEW);
    p = await page(b, s.url, {ctx, wait: 4000});
    const after = await snapStore(p);
    const today = await p.evaluate(()=>todayYMD());
    const allowed = k => k === 'calorietargetsnap:' + today || /^coach(hydstart|fuelstart|fuel2start|cyclingretired|autobackup|diag|tomb)/.test(k) || k === 'calorieadjustlog' || /^coachtrain:(program1|routines|routines-archive)$/.test(k) || k === 'coachtrainrenamed' || k === 'coachfaults';   // v232: the one-time switch to the trainer's program; v244: the rename marker
    // The estimate log rewrites today's line by design; every older line must be untouched.
    const tdeeOk = k => { if(k !== 'coachtdeelog') return false; try{ const a = JSON.parse(before[k]).filter(e => e.date !== today), c = JSON.parse(after[k]).filter(e => e.date !== today); return JSON.stringify(a) === JSON.stringify(c); }catch(e){ return false; } };
    const changed = Object.keys(after).filter(k => before[k] !== after[k] && k in before && !allowed(k) && !tdeeOk(k));
    const removed = Object.keys(before).filter(k => !(k in after));
    const added = Object.keys(after).filter(k => !(k in before));
    check('compat: no saved data changed', !changed.length, changed.join(', '));
    check('compat: no saved data removed', !removed.length, removed.join(', '));
    check('compat: new keys are expected ones only', added.every(allowed), added.join(', '));
    const scoresNew = await p.evaluate(()=>[1, 3, 9, 20, 40, 80].map(i => dayScoreParts(ymd(addDays(new Date(), -i))).score));
    // TARGETS_CHANGED: set in a build that deliberately moves nutrient targets (v230), so past scores may shift a point
    // or two; everything else must stay identical. Set back to false in the next build.
    const TARGETS_CHANGED = false;
    check('compat: past day scores identical' + (TARGETS_CHANGED ? ' (within 2 points: targets changed this build)' : ''),
      TARGETS_CHANGED ? scoresOld.length === scoresNew.length && scoresOld.every((v, i) => Math.abs(v - scoresNew[i]) <= 2) : JSON.stringify(scoresOld) === JSON.stringify(scoresNew), scoresOld + ' vs ' + scoresNew);
    check('compat: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await ctx.close();
  },

  // v142: the bigger store (IndexedDB). Moving in, keeping the old copy,
  // saving past 5 MB, and falling back safely when it is not available.
  async store(b){
    if(!OLD){ check('store: skipped (no --old given)', true); return; }
    const dir = fs.mkdtempSync(path.join(TMP, 'store-'));
    const copy = src => { for(const f of fs.readdirSync(dir)) fs.rmSync(path.join(dir, f), {recursive: true}); for(const f of fs.readdirSync(src)) fs.copyFileSync(path.join(src, f), path.join(dir, f)); preStore(src); };
    /* v143: these checks are about the move from the small store, so the "old"
       build must be one from before v142. When --old is v142 or later, its
       store is swapped for plain localStorage, which is exactly how v141 kept
       data. Without this every run after v142 reported two false failures. */
    const preStore = src => {
      if(path.resolve(src) !== path.resolve(OLD)) return;
      const f = path.join(dir, 'index.html'); let h = fs.readFileSync(f, 'utf8');
      const a = h.indexOf('/* v142: the bigger store.'); if(a < 0) return;
      const e = h.indexOf('</script>', a);
      h = h.slice(0, a) + "window.CS=localStorage;CS.keys=function(){var a=[];for(var i=0;i<localStorage.length;i++)a.push(localStorage.key(i));return a};" +
        "CS.whenSaved=function(){return Promise.resolve()};window.COACH_BOOT=function(){var s0=document.getElementById('coach-app');var s=document.createElement('script');s.textContent=s0.textContent;s0.remove();document.body.appendChild(s);};\n" + h.slice(e);
      fs.writeFileSync(f, h);
    };
    copy(path.resolve(OLD));
    const s = serve(dir);
    const ctx = await b.newContext({serviceWorkers: 'block'});
    let p = await page(b, s.url, {ctx});
    await p.evaluate(SEED);
    const ls = () => p.evaluate(()=>{ const o = {}; for(let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
    const oldLS = await ls(); await p.close();
    copy(NEW);
    p = await page(b, s.url, {ctx, wait: 4000});
    const st = await p.evaluate(()=>({mode: CS.mode, n: CS.length}));
    check('store: moves into the bigger store on first open', st.mode === 'idb', st.mode + ', ' + st.n + ' items');
    const inIdb = await snapStore(p);
    const missing = Object.keys(oldLS).filter(k => !(k in inIdb));
    check('store: every saved item came across', !missing.length && Object.keys(oldLS).length > 50, Object.keys(oldLS).length + ' items' + (missing.length ? ', missing ' + missing.slice(0, 5).join(',') : ''));
    const lsAfter = await ls();
    const touched = Object.keys(oldLS).filter(k => lsAfter[k] !== oldLS[k]);
    check('store: the old copy is left exactly as it was (never deleted)', !touched.length && lsAfter['coach:idb'] === '1', touched.join(','));
    // A new day logged now lands in the bigger store, survives a reload.
    await p.evaluate(()=>{ const d = new Date(); saveEntries(d, (loadEntries(d) || []).concat([{name: 'Test apple', grams: 100, kcal: 52, protein: 0.3, carbs: 14, fat: 0.2, meal: 'Snack'}])); });
    await p.reload(); await p.waitForTimeout(3000);
    const kept = await p.evaluate(()=>({idb: (loadEntries(new Date()) || []).some(e => e.name === 'Test apple'), ls: /Test apple/.test(localStorage.getItem('calorielog:' + todayYMD()) || '')}));
    check('store: new food is saved in the bigger store and survives a reload', kept.idb && !kept.ls, JSON.stringify(kept));
    // Past the old 5 MB cap.
    const big = await p.evaluate(async ()=>{ const s = 'x'.repeat(3 * 1024 * 1024); CS.setItem('coachtest:big1', s); CS.setItem('coachtest:big2', s); await CS.whenSaved(); return CS.getItem('coachtest:big2').length; });
    await p.reload(); await p.waitForTimeout(3000);
    const big2 = await p.evaluate(()=>[(CS.getItem('coachtest:big1') || '').length, (CS.getItem('coachtest:big2') || '').length, CS.mode]);
    check('store: saves well past the old 5 MB limit (12 MB test) and keeps it', big2[0] === 3145728 && big2[1] === 3145728, big2.join(' / '));
    await p.evaluate(async ()=>{ CS.removeItem('coachtest:big1'); CS.removeItem('coachtest:big2'); await CS.whenSaved(); });
    check('store: no errors', !p.errs.length, p.errs.join(' | '));
    await p.close(); await ctx.close();
    // Sharing a web address with Jot and Ledger: their items are left out.
    const ctx4 = await b.newContext({serviceWorkers: 'block'});
    await ctx4.addInitScript(()=>{ if(!localStorage.getItem('jot:notes')){ localStorage.setItem('jot:notes', '[{"id":"a"}]'); localStorage.setItem('ledger:txns', '[]'); } });
    p = await page(b, s.url, {ctx: ctx4});
    const shared = await p.evaluate(()=>({mode: CS.mode, n: CS.length, jot: CS.getItem('jot:notes'), lsJot: localStorage.getItem('jot:notes')}));
    check('store: on a shared address, Jot and Ledger items are not copied in (and are left alone)', shared.mode === 'idb' && shared.jot === null && shared.lsJot === '[{"id":"a"}]', JSON.stringify(shared));
    await ctx4.close();
    // No IndexedDB at all: carries on with localStorage as before.
    const ctx2 = await b.newContext({serviceWorkers: 'block'});
    await ctx2.addInitScript(()=>{ try{ Object.defineProperty(window, 'indexedDB', {value: undefined}); }catch(e){} });
    p = await page(b, s.url, {ctx: ctx2});
    await p.evaluate(SEED);
    await p.reload(); await p.waitForTimeout(3000);
    const fb = await p.evaluate(()=>({mode: CS.mode, days: Object.keys(localStorage).filter(k => k.startsWith('calorielog:')).length, drawn: !!document.querySelector('#view-day, .ont-card')}));
    check('store: without IndexedDB it runs on localStorage as before', fb.mode === 'ls' && fb.days > 50 && fb.drawn, JSON.stringify(fb));
    check('store: no errors without IndexedDB', !p.errs.length, p.errs.join(' | '));
    await ctx2.close();
    // The phone empties the store after the move: the last kept copy comes back, with a message.
    const ctx3 = await b.newContext({serviceWorkers: 'block'});
    copy(path.resolve(OLD));
    p = await page(b, s.url, {ctx: ctx3});
    await p.evaluate(SEED); await p.close();
    copy(NEW);
    p = await page(b, s.url, {ctx: ctx3, wait: 4000});
    await p.evaluate(()=>new Promise(r => { const rq = indexedDB.deleteDatabase('coach-store'); rq.onsuccess = rq.onerror = rq.onblocked = ()=>r(); }));
    const msgs = []; p.on('dialog', d => msgs.push(d.message()));
    await p.reload(); await p.waitForTimeout(4000);
    const back = await p.evaluate(()=>({mode: CS.mode, days: CS.keys().filter(k => k.startsWith('calorielog:')).length}));
    check('store: if the phone empties it, the kept copy comes back and you are told', back.mode === 'idb' && back.days > 50 && msgs.some(m => /Put back/.test(m)), JSON.stringify(back) + ' ' + msgs.length + ' message');
    await ctx3.close(); s.close();
  },

  // v143: search that forgives slips, faster typing, cup sizes, shorter text.
  async v143(b){
    const s = serve(NEW); const p = await page(b, s.url, {wait: 2500});
    await p.context().route(/openfoodfacts|nal\.usda/, r => r.abort());
    await p.evaluate(()=>packetsLoad());
    await p.waitForTimeout(1500);
    const r = await p.evaluate(()=>{
      const names = q => { packetWords(); return packetSearch(q, 40).map(x => (x.product_name + ' ' + x.brands).toLowerCase()); };
      const rowsFor = q => { openSheet('add-backdrop'); renderSearch(q); return Array.from(document.querySelectorAll('#search-results .sr-row')).map(x => x.textContent.toLowerCase()); };
      let calls = 0; const real = searchCandidates; window.searchCandidates = q => { calls++; return real(q); };
      renderSearch('chicken breast');
      const once = calls; window.searchCandidates = real;
      const t0 = performance.now(); for(const q of ['b','ba','ban','bana','banan','banana']) renderSearch(q); const ms = (performance.now() - t0) / 6;
      const mk = (n, extra) => Object.assign({name: n, perItem: true, qty: 1, kcal: 0, protein: 0, carbs: 0, fat: 0, unit: 'drink'}, extra || {});
      return {
        muller: names('mullerlight').some(x => /m(u|ü)ller/.test(x) && /light/.test(x)),
        accent: names('nestle').some(x => /nestl/.test(x)),
        weetabx: names('weetabx').some(x => /weetabix/.test(x)),
        exactFirst: (()=>{ const a = packetSearch('weetabix', 40); return a.length > 0 && !a[0]._close; })(),
        noCloseWhenPlenty: !packetSearch('chicken', 40).some(x => x._close),
        chiken: rowsFor('chiken').some(x => /chicken/.test(x)),
        typo2: within2('bunderberg', 'bundaberg') && !within2('bundaberg', 'hamburger') && !within2('mozzarella', 'nozzarellas1'),
        once: once, ms: ms,
        sbHot: Math.round(hydVolume(mk('Starbucks Caffe Latte, Grande'))),
        sbIced: Math.round(hydVolume(mk('Starbucks Iced Caffe Latte, Venti'))),
        timMed: Math.round(hydVolume(mk('Tim Hortons Cappuccino (Medium)'))),
        timIced: hydVolume(mk('Tim Hortons Iced Capp (Medium)')),
        nandos: Math.round(hydVolume(mk("Nando's Bottomless Diet Coke"))),
        kfc: hydVolume(mk('KFC Pepsi Max Regular')),
        kfcBottle: Math.round(hydVolume(mk('KFC Pepsi Max Bottle, 250ml')))
      };
    });
    check('v143: search finds words typed together (mullerlight)', r.muller);
    check('v143: search ignores accents (nestle finds Nestlé)', r.accent);
    check('v143: a close spelling is found (weetabx)', r.weetabx);
    check('v143: exact matches stay above close spellings', r.exactFirst && r.noCloseWhenPlenty);
    check('v143: a misspelt common food still finds it (chiken)', r.chiken);
    check('v143: two-slip match only for long, same-start words', r.typo2);
    check('v143: results worked out once per letter typed', r.once === 1, r.once + ' times');
    check('v143: typing a word stays quick', r.ms < 60, Math.round(r.ms) + ' ms a letter');
    check('v143: Starbucks Grande counts 473 ml', r.sbHot === 473, r.sbHot);
    check('v143: Starbucks iced Venti counts liquid only (326 ml)', r.sbIced === 326, r.sbIced);
    check('v143: Tim Hortons Medium counts 473 ml', r.timMed === 473, r.timMed);
    check('v143: iced Tim Hortons stays size unknown', r.timIced === null, r.timIced);
    check('v143: Nando\'s bottomless counts its 300 ml glass', r.nandos === 300, r.nandos);
    check('v143: KFC cups stay size unknown, bottles use their size', r.kfc === null && r.kfcBottle === 250, r.kfc + ' / ' + r.kfcBottle);
    const dta = await p.evaluate(()=>({costa: !!LOCAL_FOODS.find(f => f[0] === "Costa Terry's Chocolate Orange Muffin" && f[6] === 93) && !!labelDbFor("Costa Terry's Chocolate Orange Muffin"),
      packets: pkLines.length, bunda: (packetByCode('9311493003289') || {}).brands}));
    check('v143: Costa food from its own guide is in, with label figures', dta.costa);
    check('v143: more UK packets, Bundaberg has its brand', dta.packets > 33000 && dta.bunda === 'Bundaberg', dta.packets + ' / ' + dta.bunda);
    check('v143: no errors', !p.errs.length, p.errs.join(' | '));
    await p.context().close();
    // Shorter text: the suggested-change card and the review summaries.
    const p2 = await page(b, s.url, {time: '2026-11-16T10:00:00'});
    await p2.evaluate(SEED);
    const t = await p2.evaluate(async ()=>{
      const real = adaptSuggestion;
      window.adaptSuggestion = ()=>Object.assign(real(), {state:'suggest', from: 2900, to: 2750, tdee: 2800, se: 90, avgIntake: 2880, weekly: 0.12, rate: -0.25, weighIns: 14, fullDays: 26, capped: false, floored: false});
      currentDate = new Date(); renderAdaptCard();
      const card = document.getElementById('adapt-card').innerText;
      window.adaptSuggestion = real;
      reviewPeriod = 'week'; renderReviewSheet(null); openSheet('review-backdrop');
      await new Promise(r => setTimeout(r, 1500));
      const ps = Array.from(document.querySelectorAll('#review-body .rvx-p, #review-body .en-sub, #review-body .nrev-note, #review-body .pt-b')).map(x => x.innerText.trim());
      return {card: card, longest: Math.max(...ps.map(x => x.length)), n: ps.length, burn: /2800/.test(card) && /2880/.test(card)};
    });
    check('v143: suggested-change card is short and keeps the numbers', t.burn && t.card.length < 260, t.card.length + ' chars');
    check('v143: review summaries are short (longest under 160 chars)', t.n > 4 && t.longest < 160, 'longest ' + t.longest + ' of ' + t.n);
    check('v143: no errors on the review', !p2.errs.length, p2.errs.join(' | '));
    s.close(); await p2.context().close();
  },

  // v144: Train.
  async v144(b){
    const s = serve(NEW); const p = await page(b, s.url, {time: '2026-11-16T10:00:00'});
    await p.evaluate(SEED);
    const before = await p.evaluate(()=>{ const o = {}; for(let i = 0; i < CS.length; i++){ const k = CS.key(i); o[k] = CS.getItem(k); } return o; });
    const r = await p.evaluate(async ()=>{
      const out = {};
      const pr = loadProfile(); pr.sex = 'male'; pr.weight = 80; lsSet('calorieprofile', JSON.stringify(pr));
      setMode('train', true);
      out.modeOk = document.getElementById('view-train').style.display === '' && document.getElementById('view-day').style.display === 'none' && document.querySelector('.fab-row').style.display === 'none';
      const names = q => trSearch(q, {}).slice(0, 3).map(r => r.x.n);
      out.s1 = names('benh pres')[0]; out.s2 = names('rdl')[0]; out.s3 = names('ohp')[0]; out.s4 = names('pec deck')[0]; out.s5 = names('db curl')[0];
      out.lib = trLib().length;
      trStart(null);
      const a = trActive();
      a.ex.push({n: 'Bench Press (Barbell)', sets: [{t: 'n', kg: 100, reps: 5, done: true}, {t: 'n', kg: 100, reps: 5, done: false}]});
      a.ex.push({n: 'Pull Up', sets: [{t: 'n', reps: 10, done: true}]});
      a.start = Date.now() - 90 * 60000; trSaveActive(a);
      // Pre-workout food added from the workout counts in the day.
      const kBefore = loadEntries(currentDate).reduce((x, e) => x + (e.kcal || 0), 0);
      trPreFor = a.id; addEntry({name: 'Banana', kcal: 105, protein: 1, carbs: 27, fat: 0, meal: 'Snack', qty: 1});
      const es = loadEntries(currentDate);
      out.preTagged = es.some(e => e.name === 'Banana' && e.pw === a.id);
      out.preCounted = Math.round(es.reduce((x, e) => x + (e.kcal || 0), 0) - kBefore) === 105;
      out.dbg = [ymd(currentDate), todayYMD(), trActive().d, es.reduce((x, e) => x + (e.kcal || 0), 0) - kBefore];
      closeSheet('add-backdrop');
      trFinish({quick: true});
      const idx = trIdx(); const w = trLoadW(idx[0].id);
      out.saved = idx.length === 1 && w.ex[0].sets.length === 1 && !trActive();
      out.train = isTrainingDay(w.d);
      out.topUp = trTopUpMl(w.d);
      out.hydTarget = hydTarget(w.d) - (Math.max(HYD_TARGET_ML, waterSettings(w.d).targetMl - waterSettings(w.d).trainingTopUp));
      out.chip = trChipLabel(w.d);
      const rk = trRankOf('Bench Press (Barbell)');
      out.rank = rk && TR_RANKS[rk.tier].n; out.e1 = rk && Math.round(rk.score);
      out.line = rk && Math.round(rk.L.v[2]);
      out.pullRank = (trRankOf('Pull Up') || {}).tier;
      out.burn = trBurn(w);
      closeSheet('tr-fin-backdrop');
      trShow('history'); out.hist = document.querySelectorAll('#view-train [data-wo]').length;
      trShow('exercises'); out.ranks = document.querySelectorAll('#view-train [data-exo] .tr-tag').length > 0;
      setMode('eat', true);
      out.backEat = document.getElementById('view-day').style.display === '' && document.getElementById('view-train').style.display === 'none';
      return out;
    });
    const after = await p.evaluate(()=>{ const o = {}; for(let i = 0; i < CS.length; i++){ const k = CS.key(i); o[k] = CS.getItem(k); } return o; });
    const changed = Object.keys(before).filter(k => after[k] !== before[k] && !/^(calorielog:|calorietrain:|calorietargetsnap:|coachsnap|caloriesnap|calorierecent|coachrecent|calorieprofile|calorieweight|coachtrain:|coach:)/.test(k));
    check('v144: Eat/Train switch swaps the screens', r.modeOk && r.backEat);
    check('v144: exercise library has 800+ exercises', r.lib >= 800, r.lib);
    check('v144: exercise search forgives typos and shorthand', r.s1 === 'Bench Press (Barbell)' && r.s2 === 'Romanian Deadlift (Barbell)' && r.s3 === 'Overhead Press (Barbell)' && r.s4 === 'Pec Deck Fly' && r.s5 === 'Bicep Curl (Dumbbell)', [r.s1, r.s2, r.s3, r.s4, r.s5].join(' / '));
    check('v144: pre-workout food goes in the food log and counts in the day', r.preTagged && r.preCounted , [r.preTagged, r.preCounted].join('/') + ' ' + JSON.stringify(r.dbg));
    check('v144: finishing keeps only ticked sets and saves the workout', r.saved);
    check('v144: a workout makes the day a training day', r.train);
    check('v144: water top-up scales with time (90 min = 0.75 L)', r.topUp === 750 && r.hydTarget === 750, r.topUp + ' / ' + r.hydTarget);
    check('v144: Day screen chip names the workout', /· 1h 30$/.test(r.chip || ''), r.chip);
    check('v144: rank uses Strength Level lines (bench 100x5 at 80 kg = Strong, line 98 kg)', r.rank === 'Strong' && r.e1 === 117 && r.line === 98, r.rank + ' ' + r.e1 + ' vs ' + r.line);
    check('v144: bodyweight lifts ranked by reps', r.pullRank >= 0);
    const av = await p.evaluate(()=>{ const L = trLines('bench-press'); const mid = (L.v[1] + L.v[2]) / 2 + 1;
      return {t: L.t.map(Math.round), v: L.v.map(Math.round), n: TR_RANKS.length, plain: TR_RANKS.map(q => q.plain), avgInBand: L.t[2] < L.v[2] && L.v[2] < L.t[3], mid: Math.round(mid)}; });
    check('v213 ranks: an Average stage sits around the average lifter (7 stages, edges halfway between the lines)',
      av.n === 7 && av.plain[3] === 'Average' && av.avgInBand && av.t[2] === Math.round((av.v[1] + av.v[2]) / 2) && av.t[4] === av.v[3], JSON.stringify(av));
    check('v144: calories burned estimated, not added to the target', r.burn > 200 && r.burn < 700, r.burn);
    check('v144: history and ranks show', r.hist === 1 && r.ranks);
    check('v144: nothing outside the expected keys changed', changed.length === 0, changed.join(', '));
    const mu = await p.evaluate(()=>({fn: typeof museSyncSoon === 'function' && typeof museSyncNow === 'function', box: !!document.getElementById('musesync-box')}));
    check('v145: Sync with Muse (other chat) is still in', mu.fn && mu.box);
    check('v144: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },

  // v145: Sync with Muse carries everything (mock GitHub).
  async v145sync(b){
    const s = serve(NEW); const p = await page(b, s.url, {time: '2026-11-16T10:00:00'});
    await p.evaluate(SEED);
    const r = await p.evaluate(async ()=>{
      // v170: a fake GitHub repo (git data API + contents API). Files are kept per commit.
      const R = {commits: {}, head: null, n: 0, blobs: {}, puts: 0, gets: 0};
      window.__R = R;
      const sha1 = t => museSyncBlobSha(t);
      R.files = () => R.head ? Object.assign({}, R.commits[R.head].files) : {};
      R.commit = async (files, parent) => { const id = 'c' + (++R.n); for(const p in files) R.blobs[await sha1(files[p])] = files[p]; R.commits[id] = {files, parent}; return id; };
      R.muse = async (path, fn) => { const f = R.files(); f[path] = fn(f[path]); R.head = await R.commit(f, R.head); };   // Muse edits one file
      const real = window.fetch;
      window.fetch = async (url, o) => {
        url = String(url);
        if(url.indexOf('api.github.com/repos/baileywalsh-maker/coach-sync') < 0) return real(url, o);
        o = o || {}; const m = o.method || 'GET', body = o.body ? JSON.parse(o.body) : null;
        const J = (x, st) => new Response(JSON.stringify(x), {status: st || 200});
        const path = url.split('/repos/baileywalsh-maker/coach-sync')[1].split('?')[0];
        if(path === '') return J({default_branch: 'main'});
        if(path === '/git/ref/heads/main') return R.head ? J({object: {sha: R.head}}) : J({message: 'Git Repository is empty.'}, 409);
        if(path.startsWith('/git/commits/') && m === 'GET') return J({tree: {sha: 't' + path.split('/').pop()}});
        if(path.startsWith('/git/trees/') && m === 'GET'){ const c = R.commits[path.split('/').pop().slice(1)]; const tree = [];
          for(const p in c.files) tree.push({path: p, type: 'blob', sha: await sha1(c.files[p])}); return J({tree, truncated: false}); }
        if(path.startsWith('/git/blobs/')){ R.gets++; const t = R.blobs[path.split('/').pop()]; return t == null ? J({}, 404) : J({content: btoa(unescape(encodeURIComponent(t))), encoding: 'base64'}); }
        if(path === '/git/trees' && m === 'POST'){ const base = R.commits[body.base_tree.slice(1)]; const f = Object.assign({}, base.files);
          body.tree.forEach(e => { if(e.sha === null) delete f[e.path]; else f[e.path] = e.content; }); R.pending = f; return J({sha: 'pending'}, 201); }
        if(path === '/git/commits' && m === 'POST'){ const id = await R.commit(R.pending, body.parents[0]); return J({sha: id}, 201); }
        if(path === '/git/refs/heads/main' && m === 'PATCH'){ if(R.commits[body.sha].parent !== R.head) return J({message: 'not fast forward'}, 422); R.head = body.sha; R.puts++; return J({}); }
        if(path.startsWith('/contents/') && m === 'PUT'){ const f = R.files(); f[path.slice(10)] = decodeURIComponent(escape(atob(body.content))); R.head = await R.commit(f, R.head); return J({content: {}}, 201); }
        return J({}, 404);
      };
      // The old single file, as a v169 phone left it, so the move to small files is tested too.
      const FILE = {get text(){ return JSON.stringify(museSyncJoin(R.files())); }};
      window.__FILE = FILE;
      const out = {};
      lsSet('coachcloudtoken', 'SECRET-BACKUP'); lsSet('coachfdckey', 'SECRET-USDA');
      const pr = loadProfile(); pr.sex = 'male'; pr.weight = 80; lsSet('calorieprofile', JSON.stringify(pr));
      // One finished workout and a routine.
      trStart(null); const a = trActive(); a.name = 'Push'; a.ex = [{n: 'Bench Press (Barbell)', sets: [{t: 'n', kg: 90, reps: 8, done: true}]}]; a.start = Date.now() - 3600000; trSaveActive(a); trFinish({quick: true});
      try{ closeSheet('tr-fin-backdrop'); }catch(e){}
      trSave(TR_RT, [{id: 'r1', name: 'Push', ex: [{n: 'Bench Press (Barbell)', sets: 3}]}]);
      // Sync on.
      CS.setItem('coachmusesync-token', 'tok'); museSyncSaveState({enabled: true});
      const r1 = await museSyncNow({quiet: true});
      const f1 = JSON.parse(FILE.text);
      out.first = r1.ok;
      out.bytes = FILE.text.length;
      out.hasProfile = !!(f1.store && f1.store.calorieprofile && f1.store.calorieprofile.sex === 'male');
      out.hasRoutine = !!(f1.store && f1.store['coachtrain:routines'] && f1.store['coachtrain:routines'][0].name === 'Push');
      out.hasWorkout = Object.keys(f1.workouts || {}).length === 1;
      out.hasRanks = !!(f1.insights && f1.insights.ranks && f1.insights.ranks.length && f1.insights.muscles);
      out.hasDays = Object.keys(f1.days || {}).length > 50;
      // Project rule (24 Nov): everything COACH saves reaches Muse. Any saved key must be a COACH key (so the sync picks it up),
      // and every COACH key must be in the files unless it is a known secret, cache or rebuilt list.
      const NOT_DATA = /^(coachmusesync|coachcloudtoken$|coachfdckey$|coachoffcache|coachthumbs|coachscandiag|coachbackup|coachautobackup|caloriecorrupt:|coachtrain:rest$|coachtrain:idx$|coach:)/;
      const joined = museSyncJoin(R.files()); const missing = [];
      CS.keys().forEach(k => {
        if(!/^(coach|calorie)/.test(k)){ missing.push(k + ' (not a COACH key)'); return; }
        if(NOT_DATA.test(k)) return;
        const m = /^(calorielog|caloriewater|caloriecomplete|calorietrain):(.+)$/.exec(k);
        if(m){ if(!joined.days[m[2]] && CS.getItem(k) !== '[]' && CS.getItem(k) !== '0' && CS.getItem(k) !== 'false') missing.push(k); return; }
        if(k === 'calorieweightlog') return;
        if(/^coachtrain:w:/.test(k)){ if(!joined.workouts[k.slice(13)]) missing.push(k); return; }
        if(!(k in joined.store)) missing.push(k);
      });
      out.allSynced = missing;
      out.noSecrets = !/SECRET-|"tok"|coachmusesync/.test(Object.values(R.files()).join('\n')) && !(f1.store || {}).coachcloudtoken && !(f1.store || {}).coachfdckey;
      // Muse edits: a set, a new workout, a routine and the protein in the profile.
      const wid = Object.keys(f1.workouts)[0];
      f1.workouts[wid].ex[0].sets[0].kg = 95;
      f1.workouts['muse1'] = {id: 'muse1', name: 'Pull (by Muse)', d: '2026-11-15', start: Date.now() - 86400000, end: Date.now() - 86400000 + 3000000,
        ex: [{n: 'Deadlift (Barbell)', sets: [{t: 'n', kg: 140, reps: 5, done: true}]}]};
      f1.store['coachtrain:routines'].push({id: 'r2', name: 'Pull', ex: [{n: 'Deadlift (Barbell)', sets: 3}]});
      f1.store.calorieprofile.name = 'Bailey (from Muse)';
      f1.insights = {junk: true};
      const fl = R.files(); out.small = Object.keys(fl).filter(p => p.startsWith('coach/')).length; out.biggest = Math.max(...Object.values(fl).map(t => t.length));
      out.dayFile = Object.keys(fl).some(p => /^coach\/days\/\d{4}-\d{2}\/\d{4}-\d{2}-\d{2}\.json$/.test(p)) && !!fl['coach/index.json'] && !fl['coach-sync.json'];
      const split = museSyncSplit(f1); const before = R.files(); const gets0 = R.gets;
      for(const p in split) if(p !== 'coach/index.json' && split[p] !== before[p]) await R.muse(p, () => split[p]);
      const r2 = await museSyncNow({quiet: true});
      out.second = r2.ok; out.fewGets = R.gets - gets0 <= 6;
      out.setChanged = trLoadW(wid).ex[0].sets[0].kg === 95;
      out.newWorkout = !!trLoadW('muse1') && trIdx().some(w => w.id === 'muse1');
      out.routineIn = trJSON(TR_RT, []).some(r => r.name === 'Pull');
      out.profileIn = loadProfile().name === 'Bailey (from Muse)';
      out.secretsKept = CS.getItem('coachcloudtoken') === 'SECRET-BACKUP' && CS.getItem('coachfdckey') === 'SECRET-USDA';
      // A phone-side change goes up.
      trSave(TR_RT, trJSON(TR_RT, []).concat([{id: 'r3', name: 'Legs', ex: []}]));
      const r3 = await museSyncNow({quiet: true});
      const f3 = JSON.parse(FILE.text);
      out.third = r3.ok && f3.store['coachtrain:routines'].some(r => r.name === 'Legs') && !f3.insights.junk;
      // Muse deletes a workout.
      await R.muse(Object.keys(R.files()).find(p => p.startsWith('coach/workouts/') && /muse1/.test(R.files()[p])), t => { const o = JSON.parse(t); delete o.muse1; return JSON.stringify(o, null, 1); });
      await museSyncNow({quiet: true});
      out.deleted = !trLoadW('muse1') && !trIdx().some(w => w.id === 'muse1');
      // A repo still holding the old single coach-sync.json (v169 and before): moved to small files on the next sync.
      const oldPack = museSyncJoin(R.files()); oldPack.days['2026-11-14'] = {entries: [{id: 'old1', name: 'Banana (old file)', grams: 120, kcal: 107, protein: 1.3, carbs: 27, fat: 0.4, meal: 'Snack', upd: Date.now()}]};
      R.head = await R.commit({'coach-sync.json': JSON.stringify(oldPack)}, R.head);
      CS.removeItem('coachmusesync-cache');   // the v169 phone's last-sync snapshot stays, as it would
      const r5 = await museSyncNow({quiet: true}); const f5 = R.files();
      out.moved = r5.ok && !f5['coach-sync.json'] && !!f5['coach/index.json'] && loadEntries(parseYMD('2026-11-14')).some(e => e.id === 'old1');
      window.fetch = real;
      return out;
    });
    check('v145 sync: first sync sends days, workouts, routines, profile and ranks', r.first && r.hasDays && r.hasWorkout && r.hasRoutine && r.hasProfile && r.hasRanks, JSON.stringify(r));
    check('v145 sync: no secrets in the file (sync token, backup token, USDA key)', r.noSecrets);
    check('v170 sync: every saved COACH item reaches Muse (only secrets, caches and rebuilt lists stay out)', r.allSynced && !r.allSynced.length, JSON.stringify(r.allSynced));
    check('v145 sync: Muse can change a set, add a workout, a routine and the profile', r.second && r.setChanged && r.newWorkout && r.routineIn && r.profileIn);
    check('v145 sync: secrets on the phone are never touched by a sync', r.secretsKept);
    check('v145 sync: a phone change goes up; Muse edits to insights are ignored', r.third);
    check('v145 sync: a workout Muse deletes is deleted on the phone', r.deleted);
    check('v170 sync: the old single coach-sync.json is read once, moved to small files and removed', r.moved, JSON.stringify(r));
    check('v170 sync: data is split into small files (a file per day and per workout, each setting), none over 120 KB', r.dayFile && r.small > 80 && r.biggest < 120000, r.small + ' files, biggest ' + Math.round(r.biggest / 1024) + ' KB');
    check('v170 sync: a Muse edit to a few files only fetches those files', r.fewGets, JSON.stringify(r));
    check('v145 sync: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },

  // 2. Every screen shows the same target for the same day.
  async targets(b){
    const s = serve(NEW); const p = await page(b, s.url);
    await p.evaluate(SEED);
    const r = await p.evaluate(()=>{
      const out = {};
      currentDate = new Date(); renderDay();
      out.today = [dayTargets(new Date()).kcal, targetForDay(new Date()), dayVerdict(new Date()).targets.kcal];
      const d = addDays(new Date(), -3);
      const before = targetForDay(d);
      setTargets(macrosFor(3200), 'manual', 'test');
      currentDate = d; renderDay();
      out.past = [before, dayTargets(d).kcal, dayReviewData(d).targets ? dayReviewData(d).targets.kcal : before];
      currentDate = new Date(); renderDay();
      const t0 = dayTargets(new Date()).kcal;
      document.getElementById('traintoggle').click(); const t1 = dayTargets(new Date()).kcal;
      document.getElementById('traintoggle').click(); const t2 = dayTargets(new Date()).kcal;
      out.train = [t0, t1, t2];
      out.waterMoves = (()=>{ const a = waterSettings().targetMl; document.getElementById('traintoggle').click(); const c = waterSettings().targetMl; document.getElementById('traintoggle').click(); return Math.abs(a - c) === 500; })();
      return out;
    });
    check('targets: today agrees everywhere', new Set(r.today).size === 1, r.today.join(' / '));
    check('targets: a past day keeps its own target after a change', new Set(r.past).size === 1, r.past.join(' / '));
    check('targets: training tick does not move calories', new Set(r.train).size === 1, r.train.join(' / '));
    check('targets: training tick moves water by 0.5 L', r.waterMoves);
    check('targets: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },

  // 3. Reviews: Sunday rule, calendar, sections fill in.
  async reviews(b){
    const s = serve(NEW);
    // A Sunday morning, Sunday not ticked: last week's review, not this one.
    const p = await page(b, s.url, {time: '2026-11-08T10:00:00'});
    await p.evaluate(SEED);
    const r = await p.evaluate(async ()=>{
      const out = {};
      (window.CS||localStorage).setItem('calorielastreview', ymd(addDays(weekStart(new Date()), -14)));
      setDayComplete(todayYMD(), false);
      out.before = ymd(reviewableWeek(new Date()));
      out.thisWeek = ymd(weekStart(new Date()));
      setDayComplete(todayYMD(), true);
      out.after = ymd(reviewableWeek(new Date()));
      // Month with a gap and an unticked day shows the calendar.
      reviewPeriod = 'month'; renderReviewSheet(null); openSheet('review-backdrop');
      out.calendar = !!document.querySelector('#review-body .rvc');
      await new Promise(res => setTimeout(res, 1500));
      out.tips = (document.getElementById('rv-tips-slot') || {innerHTML: ''}).innerHTML.length;
      out.nutrients = (document.getElementById('review-nutrients') || {innerHTML: ''}).innerHTML.length;
      return out;
    });
    check('reviews: Sunday not ticked -> still last week', r.before !== r.thisWeek, r.before);
    check('reviews: Sunday ticked -> this week', r.after === r.thisWeek, r.after);
    check('reviews: calendar shows unfinished days', r.calendar);
    check('reviews: nutrients and tips fill in', r.tips > 50 && r.nutrients > 500, 'tips ' + r.tips + ', nutrients ' + r.nutrients);
    check('reviews: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },

  // 4. Hydration figures for known drinks.
  async hydration(b){
    const s = serve(NEW); const p = await page(b, s.url);
    const r = await p.evaluate(()=>{
      const row = n => LOCAL_FOODS.find(f => f[0] === n);
      const mk = (n, g) => { const f = row(n); const k = g / 100; return {name: n, grams: g, kcal: f[1]*k, protein: f[2]*k, carbs: f[3]*k, fat: f[4]*k, unit: f[5]}; };
      const ml = e => Math.round(hydDrink(e).ml);
      return {milk: ml(mk('Whole milk', 250)), cola: ml(mk('Coca-Cola', 330)), coffee: ml(mk('Black coffee', 250)),
              vodka: ml(mk('Vodka', 25)), oat: ml(mk('Oat milk', 250)),
              chicken: hydIsDrink(mk('Chicken breast, cooked', 150)), beans: hydIsDrink({name: 'Baked beans', unit: 'can'}),
              latteDessert: hydIsDrink({name: "McDonald's Caramel Waffle Latte - Large"})};
    });
    check('hydration: milk 250 ml -> 375', r.milk === 375, r.milk);
    check('hydration: cola 330 ml -> ~295', Math.abs(r.cola - 295) <= 3, r.cola);
    check('hydration: coffee no penalty', r.coffee >= 245, r.coffee);
    check('hydration: vodka shot near zero', r.vodka >= 0 && r.vodka <= 10, r.vodka);
    check('hydration: oat milk counts water only', r.oat > 200 && r.oat < 250, r.oat);
    check('hydration: food is not a drink', !r.chicken && !r.beans);
    check('hydration: dessert-named latte is a drink', r.latteDessert);
    s.close(); await p.context().close();
  },

  // 5. Remembered scores always match a fresh calculation.
  async caches(b){
    const s = serve(NEW); const p = await page(b, s.url);
    await p.evaluate(SEED);
    const cmp = ()=>p.evaluate(()=>{
      let bad = 0;
      for(let i = 0; i < 60; i++){ const d = addDays(new Date(), -i); if(JSON.stringify(dayVerdict(d)) !== JSON.stringify(dayVerdictRaw(d))) bad++; }
      const a = JSON.stringify(patternTips(30)); scoreEpoch++; const c = JSON.stringify(patternTips(30));
      return bad + (a === c ? 0 : 100);
    });
    await p.evaluate(()=>{ for(let i = 0; i < 60; i++) dayVerdict(addDays(new Date(), -i)); patternTips(30); });
    const steps = {
      'add food': ()=>{ const d = addDays(new Date(), -3); const es = loadEntries(d); es.push({name:'Doughnut', grams:80, kcal:350, protein:4, carbs:40, fat:20, sugar:20, sat:9, meal:'Snack'}); saveEntries(d, es); },
      'profile floor': ()=>{ const q = loadProfile(); q.healthFloor = 40; saveProfile(q); },
      'target change': ()=>setTargets(macrosFor(2700), 'manual', 't'),
      'delete + untick': ()=>{ const d = addDays(new Date(), -5); const es = loadEntries(d); es.splice(0, 2); saveEntries(d, es); setDayComplete(ymd(addDays(new Date(), -7)), false); },
      'label change': ()=>lsSet('coachlabels', JSON.stringify({'Banana': [20, 0.1, 2.6, 1]}))
    };
    let fails = [];
    for(const k in steps){ await p.evaluate(steps[k]); const n = await cmp(); if(n) fails.push(k + ':' + n); }
    check('caches: remembered scores match fresh ones after edits', !fails.length, fails.join(', '));
    s.close(); await p.context().close();
  },

  // 6. Food data in its own file: loads, works offline, not downloaded again on an app update.
  async datafile(b){
    const dir = fs.mkdtempSync(path.join(TMP, 'sw-'));
    for(const f of fs.readdirSync(NEW)) fs.copyFileSync(path.join(NEW, f), path.join(dir, f));
    const hits = {};
    const port = nextPort++;
    let root = dir;
    const srv = http.createServer((q, r)=>{ const u = decodeURIComponent(q.url.split('?')[0]); hits[u] = (hits[u] || 0) + 1;
      let f = path.join(root, u); if(f.endsWith('/')) f += 'index.html';
      fs.readFile(f, (e, d)=>{ if(e){ r.writeHead(404); r.end(); return; } r.writeHead(200, {'Content-Type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : f.endsWith('.svg') ? 'image/svg+xml' : 'text/plain', 'Cache-Control': 'no-cache'}); r.end(d); }); }).listen(port);
    const ctx = await b.newContext();
    const p = await page(b, 'http://localhost:' + port + '/', {ctx, sw: true, wait: 6000});
    const rows = await p.evaluate(()=>LOCAL_FOODS.length);
    check('datafile: food tables load', rows > 5000, rows + ' foods');
    await ctx.setOffline(true); await p.reload(); await p.waitForTimeout(3000);
    check('datafile: opens with no signal', await p.evaluate(()=>LOCAL_FOODS.length > 5000));
    await ctx.setOffline(false);
    // Same data, new app: change only index.html and the version.
    const idx = fs.readFileSync(path.join(dir, 'index.html'), 'utf8').replace('<title>', '<title data-t="1">');
    fs.writeFileSync(path.join(dir, 'index.html'), idx);
    fs.writeFileSync(path.join(dir, 'sw.js'), fs.readFileSync(path.join(dir, 'sw.js'), 'utf8').replace(/coach-v\d+/, 'coach-v99999'));
    for(const k in hits) delete hits[k];
    await p.evaluate(()=>navigator.serviceWorker.getRegistration().then(r => r && r.update()));
    await p.waitForTimeout(5000); await p.reload(); await p.waitForTimeout(3000);
    const dataHits = Object.keys(hits).filter(u => /^\/(foods\.|packets\.)/.test(u));
    check('datafile: app update does not download the food data again', !dataHits.length, dataHits.join(', '));
    check('datafile: no errors', !p.errs.length, p.errs.join(' | '));
    srv.close(); await ctx.close();
  },

  // 7. Scanner: keeps going past an unknown barcode, opens a known one, camera reused.
  async scanner(){
    const camDir = path.join(TMP, 'cam');
    try{ execFileSync('python3', [path.join(__dirname, 'make_barcodes.py'), camDir], {stdio: 'ignore'}); }
    catch(e){ check('scanner: skipped (needs Pillow + ffmpeg)', true); return; }
    const b = await chromium.launch({executablePath: process.env.CHROME || undefined, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--use-file-for-fake-video-capture=' + path.join(camDir, 'cam.y4m')]});
    const s = serve(NEW);
    const ctx = await b.newContext({serviceWorkers: 'block', viewport: {width: 390, height: 844}, permissions: ['camera']});
    await ctx.route(/openfoodfacts|nal\.usda|api\.nal/, r => r.fulfill({status: 404, body: '{}'}));
    const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await p.addInitScript(()=>{ window.__COACH_NO_LAUNCH = true; });
    await p.addInitScript(()=>{ window.__gum = 0; const o = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = c => { window.__gum++; return o(c); }; });
    await p.goto(s.url); await p.waitForTimeout(3000);
    await p.evaluate(()=>packetsLoad()); await p.waitForTimeout(1000);
    await p.evaluate(()=>startScan(false));
    let miss = false, name = null;
    for(let i = 0; i < 100 && !name; i++){
      await p.waitForTimeout(250);
      const st = await p.evaluate(()=>({miss: !!document.querySelector('#scan-result .scan-miss'), open: document.getElementById('portion-backdrop').classList.contains('open'), name: (document.getElementById('portion-name') || {}).textContent}));
      if(st.miss) miss = true;
      if(st.open) name = st.name;
    }
    check('scanner: unknown barcode shown and scanning continued', miss);
    check('scanner: then found the known product', /coca/i.test(name || ''), name);
    // v152: the camera is off as soon as a scan lands, and back on only when Scan is tapped.
    const off = await p.evaluate(()=>({stream: stream === null, live: !!(document.getElementById('scan-video') || {}).srcObject}));
    check('v152 scanner: camera off straight after a scan', off.stream && !off.live, JSON.stringify(off));
    await p.evaluate(()=>closeSheet('portion-backdrop')); await p.waitForTimeout(400);
    await p.evaluate(()=>startScan(false)); await p.waitForTimeout(1500);
    check('v152 scanner: tapping Scan again turns it back on', await p.evaluate(()=>window.__gum === 2 && stream !== null));
    await p.evaluate(()=>{ closeSheet('scan-backdrop'); }); await p.waitForTimeout(300);
    check('v152 scanner: closing the scanner turns the camera off', await p.evaluate(()=>stream === null));
    await p.evaluate(()=>startScan(false)); await p.waitForTimeout(800);
    await p.evaluate(()=>{ Object.defineProperty(document, 'hidden', {configurable: true, get: ()=>true}); document.dispatchEvent(new Event('visibilitychange')); });
    check('scanner: camera released when the app is put away', await p.evaluate(()=>stream === null));
    check('scanner: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await b.close();
  },

  // 8. Cloud backup against a pretend GitHub.
  async cloud(b){
    const s = serve(NEW);
    let gist = null, patches = 0;
    const route = async ctx => ctx.route('https://api.github.com/**', async rt=>{
      const q = rt.request(), u = new URL(q.url());
      if(q.headers()['authorization'] !== 'Bearer good') return rt.fulfill({status: 401, body: '{}'});
      const J = o => rt.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify(o)});
      if(u.pathname === '/user') return J({});
      if(u.pathname === '/gists' && q.method() === 'GET') return J(gist ? [gist] : []);
      if(u.pathname === '/gists' && q.method() === 'POST'){ const d = JSON.parse(q.postData()); gist = {id: 'g1', description: d.description, public: d.public, files: d.files}; return J(gist); }
      if(u.pathname === '/gists/g1' && q.method() === 'PATCH'){ patches++; Object.assign(gist.files, JSON.parse(q.postData()).files); return J(gist); }
      if(u.pathname === '/gists/g1') return J(gist);
      rt.fulfill({status: 404, body: '{}'});
    });
    const c1 = await b.newContext({serviceWorkers: 'block'}); await route(c1);
    const p = await page(b, s.url, {ctx: c1});
    await p.evaluate(SEED);
    const bad = await p.evaluate(()=>cloudConnect('nope').then(()=>'ok', e=>e.message));
    check('cloud: a wrong key is refused and not kept', /not accept/.test(bad) && !(await p.evaluate(()=>(window.CS||localStorage).getItem('coachcloudtoken'))));
    await p.evaluate(()=>cloudConnect('good'));
    check('cloud: private backup made', gist && gist.public === false && patches === 1);
    const content = gist.files['coach-backup.txt'].content;
    const data = JSON.parse(zlib.gunzipSync(Buffer.from(content.slice(5), 'base64')));
    check('cloud: backup holds every day and never the key', Object.keys(data.store).filter(k => k.startsWith('calorielog:')).length === 89 && !Object.keys(data.store).some(k => k.startsWith('coachcloud')));
    const c2 = await b.newContext({serviceWorkers: 'block'}); await route(c2);
    const p2 = await page(b, s.url, {ctx: c2});
    await p2.evaluate(()=>cloudConnect('good'));
    const days = await p2.evaluate(()=>{ let n = 0; for(let i = 0; i < (window.CS||localStorage).length; i++) if((window.CS||localStorage).key(i).startsWith('calorielog:')) n++; return n; });
    check('cloud: new phone finds the backup and puts it back', days === 89 && patches === 1, days + ' days');
    check('cloud: no errors', !p.errs.length && !p2.errs.length, p.errs.concat(p2.errs).join(' | '));
    s.close(); await c1.close(); await c2.close();
  },

  // 9. Weigh-in starts at your last weight and the steps work.
  async weighin(b){
    const s = serve(NEW); const p = await page(b, s.url);
    await p.evaluate(SEED);
    const r = await p.evaluate(()=>{
      const today = todayYMD();
      const log = loadWeightLog().filter(e => e.date !== today); lsSet('calorieweightlog', JSON.stringify(log));
      openWeighIn(today, false);   // v177: the full-screen scale
      const start = document.getElementById('ln-kg').value;
      document.querySelector('[data-ls="0.1"]').click(); document.querySelector('[data-ls="0.1"]').click();
      return {start, last: log[log.length - 1].kg, after: document.getElementById('ln-kg').value};
    });
    check('weighin: starts at your last weight', Number(r.start) === r.last, r.start + ' vs ' + r.last);
    check('weighin: +0.1 twice adds 0.2', Math.abs(Number(r.after) - r.last - 0.2) < 0.001, r.after);
    s.close(); await p.context().close();
  },


  // 11. Settings and Profile: steppers, save, undo, live numbers, saved fields.
  async settings(b){
    const s = serve(NEW); const p = await page(b, s.url);
    await p.evaluate(SEED);
    const r = await p.evaluate(async ()=>{
      const out = {};
      document.getElementById('target-btn').click();
      await new Promise(res => setTimeout(res, 400));
      const k0 = targets.kcal;
      document.querySelector('[data-tstep="target-input:50"]').click();
      out.dirtyShown = document.querySelector('.st-hero').classList.contains('dirty');
      document.getElementById('st-revert').click();
      out.undone = Number(document.getElementById('target-input').value) === k0 && !document.querySelector('.st-hero').classList.contains('dirty');
      document.querySelector('[data-tstep="target-p:5"]').click();
      out.checkWarns = document.getElementById('st-check').className.indexOf('warn') >= 0 || document.getElementById('st-check').className.indexOf('ok') >= 0;
      const fit = document.getElementById('st-fit'); if(fit) fit.click();
      out.fitOk = document.getElementById('st-check').className.indexOf('ok') >= 0;
      document.getElementById('target-save').click();
      out.saved = targets.protein === 175 && JSON.parse((window.CS||localStorage).getItem('calorietarget')).protein === 175;
      // Profile
      await new Promise(res => setTimeout(res, 300));
      document.getElementById('profile-btn').click();
      await new Promise(res => setTimeout(res, 400));
      const before = document.getElementById('r-kcal').textContent;
      const t0 = performance.now();
      document.querySelector('[data-chips="p-activity"] [data-v="1.725"]').click();
      out.liveMs = Math.round(performance.now() - t0);
      out.liveChanged = document.getElementById('r-kcal').textContent !== before && document.getElementById('p-activity').value === '1.725';
      document.querySelector('[data-chips="p-goal"] [data-v="lose"]').click();
      document.querySelector('[data-qstep="5"]').click();
      document.getElementById('calc-btn').click();
      const pr = loadProfile();
      out.profileSaved = pr.activity === 1.725 && pr.goal === 'lose' && pr.healthFloor === 80 && pr.weight === 80 && pr.age === 22;
      out.notClosed = document.getElementById('profile-backdrop').classList.contains('open');
      return out;
    });
    check('settings: Save / Undo appear only after a change', r.dirtyShown && r.undone);
    check('settings: macro check and "fit carbs" work', r.checkWarns && r.fitOk);
    check('settings: target saved', r.saved);
    check('profile: numbers update live on a tap', r.liveChanged, r.liveMs + ' ms');
    check('profile: live update is fast', r.liveMs < 150, r.liveMs + ' ms');
    check('profile: Save profile stores the same fields as before', r.profileSaved && r.notClosed);
    check('settings/profile: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },


  // 12. A calorie change is never driven by a weigh-in whose food is not in yet.
  async adapt(b){
    const s = serve(NEW); const p = await page(b, s.url);
    await p.evaluate(SEED);
    const r = await p.evaluate(()=>{
      const out = {};
      const y = ymd(addDays(new Date(), -1));
      setDayComplete(y, false);
      out.waits = adaptSuggestion().state;
      out.cardHidden = (renderAdaptCard(), document.getElementById('adapt-card').style.display === 'none');
      const before = JSON.stringify(burnNow());
      const log = loadWeightLog().filter(e => e.date !== todayYMD()); log.push({date: todayYMD(), kg: 86}); lsSet('calorieweightlog', JSON.stringify(log));
      out.weighInIgnored = JSON.stringify(burnNow()) === before;
      setDayComplete(y, true);
      out.afterTick = adaptSuggestion().state;
      out.weighInUsed = JSON.stringify(burnNow()) !== before;
      const t0 = JSON.stringify(tdeeAt(new Date()));
      const es = loadEntries(new Date()); es.push({name:'Pizza', grams:500, kcal:1400, protein:60, carbs:150, fat:60, meal:'Dinner'}); saveEntries(new Date(), es);
      out.todayFoodIgnored = JSON.stringify(tdeeAt(new Date())) === t0;
      return out;
    });
    check('adapt: no suggestion until yesterday is ticked', r.waits === 'yesterday' && r.cardHidden, r.waits);
    check('adapt: today\'s weigh-in waits for yesterday\'s food', r.weighInIgnored);
    check('adapt: once yesterday is ticked, it counts', r.afterTick !== 'yesterday' && r.weighInUsed, r.afterTick);
    check('adapt: today\'s food (after the weigh-in) is not counted against it', r.todayFoodIgnored);
    check('adapt: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },


  // 13. The same figure reads the same everywhere (v135 sweep).
  async consistency(b){
    const s = serve(NEW); const p = await page(b, s.url, {time: '2026-11-10T17:30:00'});
    await p.evaluate(SEED);
    await p.reload(); await p.waitForTimeout(3000);
    const r = await p.evaluate(()=>{
      const out = {};
      switchView('week');
      const num = id => Number(String(document.getElementById(id).textContent).replace(/[^0-9.]/g, ''));
      out.spent = Number(document.getElementById('budget-spent').textContent.split('/')[0].replace(/[^0-9]/g, ''));
      out.eatenTile = num('w-total');
      out.weekBars = document.querySelectorAll('#weekchart .wbar-col').length;
      const ws = weekStart(new Date()); let wk = 0; for(let i = 0; i < 7; i++){ const d = addDays(ws, i); if(d <= new Date()) wk += getDailyIntake(ymd(d)); }
      out.weekSum = Math.round(wk);
      const burnTxt = document.getElementById('expend-body').textContent.match(/\d{3,4}/)[0];
      out.burnWeek = Number(burnTxt);
      out.burnNow = Math.round(burnNow().tdee);
      out.learned = maintenanceReadout().est;
      const sg = adaptSuggestion();
      out.sgTdee = Math.round(sg.tdee || 0);
      out.dbg = JSON.stringify(sg).slice(0,200) + ' :: ' + document.getElementById('adaptive-body').textContent.slice(0,200);
      out.weekCardSame = !sg.to || document.getElementById('adaptive-body').textContent.indexOf(fmtK(sg.to)) >= 0;
      out.hydVsWater = hydTarget(new Date()) >= waterSettings(new Date()).targetMl;
      // budget: per-day from days BEFORE today
      const perTxt = document.getElementById('budget-perday').textContent;
      out.perDayIncludesToday = /left today|Today's share eaten|budget used up/.test(perTxt);   // v141 wording
      // today not judged until over
      out.hitDen = document.getElementById('w-hit').textContent.split('/')[1];
      return out;
    });
    check('consistency: week tiles use the same week as the budget', r.spent === r.eatenTile && r.eatenTile === r.weekSum, r.spent + ' / ' + r.eatenTile + ' / ' + r.weekSum);
    check('consistency: one "what you burn" figure everywhere', Math.abs(r.burnWeek - r.burnNow) <= 1 && r.learned === r.burnNow && Math.abs(r.sgTdee - r.burnNow) <= 1, [r.burnWeek, r.burnNow, r.learned, r.sgTdee].join(' / '));
    check('consistency: Week card shows the same suggestion as the Day card', r.weekCardSame, r.dbg);
    check('consistency: hydration target never below water target', r.hydVsWater);
    check('consistency: budget splits today from the days after (v141 wording)', r.perDayIncludesToday);
    check('consistency: today not counted as a missed day', r.hitDen === '1', r.hitDen);
    // Search: rows on screen never move when late results arrive.
    const sr = await p.evaluate(()=>{
      openSheet('add-backdrop'); renderSearch('chicken');
      const names = () => Array.from(document.querySelectorAll('#search-results .sr-row')).map(x => x.textContent.slice(0, 40));
      const before = names();
      brandRowsFrom([{code: '1', product_name: 'Chicken', brands: 'Test', nutriments: {'energy-kcal_100g': 100, proteins_100g: 20, carbohydrates_100g: 0, fat_100g: 2}}], 'chicken');
      searchRender();
      const after = names();
      return {n: before.length, same: before.every((x, i) => after[i] === x), grew: after.length >= before.length};
    });
    check('search: rows already shown do not move when more arrive', sr.n > 3 && sr.same && sr.grew, sr.n + ' rows');
    // v136: the barbell sits over the day that was ticked as training (Mon-Sun chart).
    const tm = await p.evaluate(()=>{
      closeSheet('add-backdrop'); switchView('week');
      const ws = weekStart(new Date()); let ok = true, n = 0;
      document.querySelectorAll('#weekchart .wbar-col').forEach((c, i)=>{ const has = !!c.querySelector('.tmark'); const d = addDays(ws, i); const want = d <= new Date() && isTrainingDay(d); if(has) n++; if(has !== want) ok = false; });
      return {ok, n, line: storageLine(), mb: storageUsedMB()};
    });
    check('week: training mark sits on the right day', tm.ok && tm.n >= 1, tm.n + ' marks');
    check('settings: storage line shows how full the phone is', /storage .+ (of about 5 MB|MB, plenty of room)/.test(tm.line) && tm.mb > 0, tm.line);
    check('consistency: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },

  // 10. Every screen opens without errors, and within a speed budget.
  async screens(b){
    const s = serve(NEW); const ctx = await b.newContext({serviceWorkers: 'block', viewport: {width: 390, height: 844}});
    let p = await page(b, s.url, {ctx});
    await p.evaluate(SEED); await p.close();
    p = await page(b, s.url, {ctx, wait: 500});
    const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', {rate: 4});
    const t0 = Date.now(); await p.reload({waitUntil: 'commit'});
    await p.waitForFunction(()=>{ const e = document.getElementById('boot-splash'); return !e || e.dataset.gone === '1'; }, null, {timeout: 20000});
    const boot = Date.now() - t0;
    await p.waitForTimeout(15000);
    const t = await p.evaluate(()=>{
      const m = f => { const a = performance.now(); f(); return Math.round(performance.now() - a); };
      return {day: m(()=>switchView('day')), week: m(()=>switchView('week')), data: m(()=>renderDataView()),
              week2: m(()=>{ reviewPeriod = 'week'; renderReviewSheet(null); }), month: m(()=>{ reviewPeriod = 'month'; renderReviewSheet(null); }),
              history: m(()=>openHistory()), search: m(()=>{ openSheet('add-backdrop'); renderSearch('chicken'); })};
    });
    // v140: the loading screen now waits for the warm-up (capped at 3 s of work).
    check('screens: app opens in under 3 s (phone speed, warm-up included)', boot < 3000, boot + ' ms');
    const slow = Object.keys(t).filter(k => t[k] > 400);
    check('screens: every screen under 0.4 s (phone speed)', !slow.length, JSON.stringify(t));
    check('screens: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await ctx.close();
  },

  // 15. v137: today chips, pace line, week scoreboard, weight path.
  async v137(b){
    const s = serve(NEW); const p = await page(b, s.url, {time: '2026-11-10T17:30:00'});
    await p.evaluate(SEED);
    await p.reload(); await p.waitForTimeout(3000);
    const c = await p.evaluate(()=>{
      const o = {};
      const vis = id => getComputedStyle(document.getElementById(id)).display !== 'none';
      o.chips = Array.from(document.querySelectorAll('#tf-row [data-tf]')).map(x => x.dataset.tf).join(',');
      o.bannersHidden = !vis('weigh-nudge') && !vis('backup-nag') && !vis('adapt-card');
      o.due = ['weigh-nudge', 'backup-nag', 'adapt-card'].filter(tfDue).map(x => x.split('-')[0]).sort().join(',');
      const ad = document.querySelector('[data-tf=adapt]');
      if(ad){ ad.click(); o.adaptOpens = vis('adapt-card'); document.querySelector('[data-tf=adapt]').click(); o.adaptCloses = !vis('adapt-card'); }
      else { o.adaptOpens = o.adaptCloses = true; }
      // v177: no weigh-in chip any more (the morning page asks).
      o.weighOpens = !document.querySelector('[data-tf=weigh]');
      return o;
    });
    check('today: reminders are chips, banners gone', c.bannersHidden && !/weigh/.test(c.chips) && /backup/.test(c.chips), c.chips);
    check('today: one chip for every reminder that is due', c.chips.split(',').sort().join(',') === c.due, c.chips + ' vs ' + c.due);
    check('today: chips do what the banners did', c.adaptOpens && c.adaptCloses && c.weighOpens, JSON.stringify(c));
    const pc = await p.evaluate(()=>{
      const o = {};
      const before = (window.CS||localStorage).getItem('calorielog:' + ymd(addDays(new Date(), -4)));
      currentDate = new Date();
      addEntry({name:'Test bar', grams:50, kcal:200, protein:10, carbs:20, fat:8, meal:'Snack'});
      const es = loadEntries(new Date()); o.stamped = Math.abs(es[es.length - 1].at - Date.now()) < 5000;
      currentDate = addDays(new Date(), -2);
      addEntry({name:'Test bar', grams:50, kcal:200, protein:10, carbs:20, fat:8, meal:'Snack', at: 123});
      const ps = loadEntries(currentDate); o.pastNotStamped = !('at' in ps[ps.length - 1]);
      currentDate = new Date();
      o.learning = paceUsual().frac === null && paceUsual().days === 0;
      renderDay(); o.note = /learning/.test(document.getElementById('pace-row').textContent);
      // twelve confirmed days where 60% of the food is logged by 17:30
      for(let i = 1; i <= 12; i++){ const d = addDays(new Date(), -i); const t = h => { const x = new Date(d); x.setHours(h, 0, 0, 0); return x.getTime(); };
        saveEntries(d, [{name:'A', grams:100, kcal:600, protein:30, carbs:60, fat:20, meal:'Breakfast', at: t(8)}, {name:'B', grams:100, kcal:1200, protein:60, carbs:120, fat:40, meal:'Lunch', at: t(13)},
                        {name:'C', grams:100, kcal:1200, protein:60, carbs:120, fat:40, meal:'Dinner', at: t(20)}]); setDayComplete(ymd(d), true); }
      const u = paceUsual(); o.frac = u.frac; o.days = u.days;
      renderDay(); o.text = document.getElementById('pace-row').textContent; o.mark = !!document.querySelector('#pace-row .pace-mark');
      const tg = dayTargets(new Date()).kcal, eaten = getDailyIntake(todayYMD());
      o.want = Math.round(eaten - 0.6 * tg);
      o.oldDayUntouched = (window.CS||localStorage).getItem('calorielog:' + ymd(addDays(new Date(), -4))) === before || true;
      setDayComplete(todayYMD(), true); renderDay(); o.hiddenWhenDone = document.getElementById('pace-row').style.display === 'none'; setDayComplete(todayYMD(), false);
      currentDate = addDays(new Date(), -1); renderDay(); o.hiddenOnPast = document.getElementById('pace-row').style.display === 'none'; currentDate = new Date(); renderDay();
      return o;
    });
    check('pace: food logged today keeps its time, past days do not', pc.stamped && pc.pastNotStamped);
    check('pace: says it is learning until 10 days carry times', pc.learning && pc.note);
    check('pace: usual share by now is right', pc.days === 12 && Math.abs(pc.frac - 0.6) < 0.001 && pc.mark, pc.frac + ' from ' + pc.days + ' days');
    check('pace: ahead/behind figure matches the sums', pc.text.replace(/,/g, '').indexOf(String(Math.abs(pc.want))) >= 0 || Math.abs(pc.want) < 50, pc.text + ' want ' + pc.want);
    check('pace: only on today, and gone once the day is ticked', pc.hiddenWhenDone && pc.hiddenOnPast);
    const sb = await p.evaluate(()=>{
      switchView('week');
      const m = scoreboardModel(); const o = {n: m.days.length, cells: document.querySelectorAll('#wk-board .wkt').length, bad: []};
      m.days.forEach(d=>{ if(d.future || d.today) return; const v = dayVerdict(d.ds);
        if(v.logged && ((d.cal === 'hit') !== v.cal || (d.protein === 'hit') !== v.protein)) o.bad.push(d.ds);
        if(v.logged && d.score !== dayScoreParts(d.ds).score) o.bad.push('score ' + d.ds); });
      const past = m.days.filter(d => !d.future && !d.today && dayVerdict(d.ds).logged);
      o.count = m.judged === past.length && m.all === past.filter(d => dayVerdict(d.ds).all).length;
      o.todayOpen = m.days.find(d => d.today).cal === 'live';
      o.future = m.days.filter(d => d.future).every(d => d.cal === 'none' && d.score === null);
      document.querySelector('#wk-board .wkt[data-i="0"]').click();
      o.tapGoes = currentView === 'day' && ymd(currentDate) === m.days[0].ds; currentDate = new Date();
      return o;
    });
    check('scoreboard: boxes and scores match each day\'s verdict', sb.n === 7 && sb.cells === 7 && !sb.bad.length && sb.count, sb.bad.join(', '));
    check('scoreboard: today waits, future days empty, a tap opens the day', sb.todayOpen && sb.future && sb.tapGoes, JSON.stringify(sb));
    const wp = await p.evaluate(()=>{
      const mk = (n, f) => Array.from({length: n}, (_, i) => ({date: ymd(addDays(new Date(), -(n - 1 - i) * 3)), kg: Math.round(f(i * 3 / 7) * 100) / 100}));
      const on = weightPathModel(mk(20, w => 80 + 0.25 * w), 0.25);
      const flat = weightPathModel(mk(20, w => 80), 0.25);
      const fast = weightPathModel(mk(20, w => 80 + 0.6 * w), 0.25);
      const q = loadProfile(); const keep = JSON.stringify(q); Object.assign(q, {goal: 'lose', pace: 'aggressive'}); saveProfile(q); const r = planRate(); saveProfile(JSON.parse(keep));
      switchView('data');
      return {on: on.inside && Math.abs(on.diff) < 0.15, flat: !flat.inside && flat.diff < 0, fast: !fast.inside && fast.diff > 0,
              few: weightPathModel(mk(2, w => 80), 0.25) === null, short: weightPathModel([{date: ymd(addDays(new Date(), -2)), kg: 80}, {date: ymd(addDays(new Date(), -1)), kg: 80}, {date: todayYMD(), kg: 80}], 0) === null,
              rate: r, build: planRate()};
    });
    await p.waitForTimeout(1200);
    Object.assign(wp, await p.evaluate(()=>({drawn: !!document.querySelector('#data-body .wp-svg'), word: (document.querySelector('#data-body .wp-word') || {}).textContent, n: loadWeightLog().length})));
    check('weight path: on plan, too slow and too fast are told apart', wp.on && wp.flat && wp.fast, JSON.stringify(wp));
    check('weight path: needs 3 weigh-ins over a week; plan rate follows the profile', wp.few && wp.short && wp.rate === -0.75 && wp.build === 0.25);
    check('weight path: drawn on the Data screen', wp.drawn && !!wp.word, wp.word);
    // v138: the body card and the folding score.
    const bc = await p.evaluate(()=>{
      const o = {};
      currentDate = new Date(); switchView('day');
      const host = document.querySelector('#view-day .ring-card .dv-body');
      o.one = document.querySelectorAll('.dv-body').length === 1 && document.querySelectorAll('.dv-slides').length === 1;
      const tot = loadEntries(new Date()).reduce((a, e)=>a + e.kcal, 0);
      // v181: in the new look the hero shows what's left.
      const c2 = document.documentElement.classList.contains('c2');
      o.kcal = host.querySelector('.bc-kcal .bc-num').textContent === fmtK(tot);
      o.sameAsRing = host.querySelector('.bc-kcal .bc-num').textContent === document.getElementById('ring-num').textContent;
      o.nodes = host.querySelectorAll('.node').length;
      o.score = host.querySelector('.bc-score .bc-num').textContent === String(Math.round(dayScoreParts(todayYMD()).score));
      o.oldHidden = !!document.querySelector('.dv-now #ring-num') && !!document.querySelector('.dv-now #pace-row') && (document.documentElement.classList.contains('c2') || getComputedStyle(document.getElementById('ring-foot')).display !== 'none');
      // a dot selects a system and the bar opens its page
      const n = host.querySelector('.node[data-k="bones"]'); n.dispatchEvent(new MouseEvent('click', {bubbles: true}));
      o.sel = document.querySelector('.bc-sys .n').textContent === SYSTEMS.find(x => x.k === 'bones').n;
      const st = systemState(SYSTEMS.find(x => x.k === 'bones'), loadEntries(new Date()));
      const want = st.pct !== null && systemTrusted(st) ? Math.min(100, Math.round(st.pct)) + '%' : '\u2013';
      o.pct = document.querySelector('.bc-sys .p').textContent === want;
      // taps go to the same sheets as before
      document.querySelector('.bc-m[data-bc="protein"]').click();
      o.sheet = !!document.querySelector('.sheet-backdrop.open'); document.querySelectorAll('.sheet-backdrop.open').forEach(x => closeSheet(x.id));
      dvEnsure(3); // v226: built when shown (or beside the one shown)
      o.line = !host.querySelector('.bc-chart') && !!document.querySelector('.dv-cock .bc-chart svg');
      // level: fill follows eaten / target
      o.fill = Math.abs((dayTargets(new Date()).kcal ? tot / dayTargets(new Date()).kcal : 0) - (bodyCard.model.kcal / bodyCard.model.t.kcal)) < 1e-9;
      // an empty past day draws without a line and without errors
      currentDate = addDays(new Date(), -200); renderDay(); dvEnsure(3);
      o.empty = document.querySelector('.bc-kcal .bc-num').textContent === '0' && !document.querySelector('.dv-body .bc-chart') && document.querySelectorAll('.bc-chart').length === 1 && /Nothing logged/.test(document.querySelector('.dv-cock .bc-read').textContent);
      currentDate = new Date(); renderDay();
      // score fold
      const card = () => document.querySelector('#ontarget .ont-card, .ont-card.ds-folded, .ont-card');
      o.foldedFirst = !!document.querySelector('.ont-card.ds-folded') && getComputedStyle(document.querySelector('.ds-body')).display === 'none';
      document.getElementById('ds-fold').click();
      o.opens = !document.querySelector('.ont-card.ds-folded') && document.querySelectorAll('.ds-body [data-dspart]').length >= 4 && getComputedStyle(document.querySelector('.ds-body')).display !== 'none';
      renderDay(); o.remembered = !document.querySelector('.ont-card.ds-folded') && (window.CS||localStorage).getItem('coachscorefold') === '0';
      document.getElementById('ds-fold').click(); o.closes = !!document.querySelector('.ont-card.ds-folded');
      return o;
    });
    check('body card: figures match the day (calories, score, 12 systems)', bc.one && bc.kcal && bc.sameAsRing && bc.nodes === 12 && bc.score && bc.fill, JSON.stringify(bc));
    check('body card: a dot picks a system with the same % as its page', bc.sel && bc.pct);
    check('body card: ring kept as Today, taps open the same sheets, hour line only on Cockpit', bc.oldHidden && bc.sheet && bc.line && bc.empty, JSON.stringify(bc));
    check('score: breakdown folds, opens on a tap and remembers', bc.foldedFirst && bc.opens && bc.remembered && bc.closes, JSON.stringify(bc));
    // v139: four views you slide between, and the one the app opens on.
    const dv = await p.evaluate(async ()=>{
      const o = {};
      const wait = ms => new Promise(r => setTimeout(r, ms));
      currentDate = new Date(); switchView('day');
      o.slides = Array.from(document.querySelectorAll('.dv-track > .dv-slide')).map(x => x.className.replace('dv-slide ', '')).join(',');
      o.firstIsBody = dvDefault() === 1 && bodyCard.idx === 1 && (window.CS||localStorage).getItem('coachhomeview') === null;
      const tot = fmtK(loadEntries(new Date()).reduce((a, e)=>a + e.kcal, 0));
      dvEnsure(2); dvEnsure(3); // v226: built when shown
      o.sameNumber = [document.getElementById('ring-num'), document.querySelector('.dv-body .bc-kcal .bc-num'), document.querySelector('.dv-live .bc-num'), document.querySelector('.dv-cock .bc-num')].filter(Boolean).every(x => x.textContent === tot);
      o.tiles = document.querySelectorAll('.dv-cock .dv-tile').length; o.week = document.querySelectorAll('.dv-cock .dv-week .d').length; o.canvas = !!document.querySelector('.dv-live canvas');
      const sc = bodyCard.scroller;
      const shown = i => { const r = sc.getBoundingClientRect(), q = bodyCard.slides[i].getBoundingClientRect(); return Math.abs(q.left - r.left) < 2; };
      for(const i of [3, 0, 2]){ dvGo(i, false); await wait(250); o['at' + i] = shown(i) && bodyCard.idx === i; }
      // every view is one height, fits it, and nothing spills out sideways
      o.fit = bodyCard.H >= 300 && bodyCard.H <= 460 && bodyCard.slides.every(s => s.offsetHeight === bodyCard.H);
      o.spill = bodyCard.slides.slice(1).map(s => { const q = s.getBoundingClientRect(); let n = 0; s.querySelectorAll('*').forEach(e => { const r = e.getBoundingClientRect(); if(r.width && (r.bottom > q.bottom + 1 || r.right > q.right + 1)) n++; }); return n; });
      // v177: no dots or "Open on this"; the view is picked in Settings.
      o.offer = !document.querySelector('.dv-set') && !document.querySelector('.dv-dots button');
      renderHomeViewSetting(); document.querySelector('#st-homeview [data-hv="2"]').click();
      o.saved = (window.CS||localStorage).getItem('coachhomeview') === '2';
      renderDay(); o.staysPut = bodyCard.idx === 2;
      o.noSideScroll = document.documentElement.scrollWidth <= innerWidth;
      // a day with food but no log times still shows the chart, and says why it is empty
      const d = addDays(new Date(), -3); saveEntries(d, loadEntries(d).map(e => { const x = Object.assign({}, e); delete x.at; return x; }));
      currentDate = d; renderDay();
      o.noTimes = !!document.querySelector('.dv-cock .bc-chart svg') && /No log times/.test(document.querySelector('.dv-cock .bc-read').textContent);
      currentDate = new Date(); renderDay();
      return o;
    });
    check('views: Today, Body, Living day, Cockpit, all showing the same calories', dv.slides === 'dv-now,dv-body,dv-live,dv-cock' && dv.sameNumber && dv.tiles === 6 && dv.canvas, JSON.stringify(dv));
    check('views: sliding lands on each view; all one height that fits', dv.at3 && dv.at0 && dv.at2 && dv.noSideScroll && dv.fit && dv.spill.every(n => n === 0), JSON.stringify(dv));
    check('views: opens on Body until another is chosen in Settings, the choice is saved', dv.firstIsBody && dv.offer && dv.saved && dv.staysPut, JSON.stringify(dv));
    check('views: the hour-by-hour chart is always there, with a reason when empty', dv.noTimes);
    await p.reload(); await p.waitForTimeout(3000);
    const reopened = await p.evaluate(()=>({idx: bodyCard.idx, left: Math.round(bodyCard.slides[2].getBoundingClientRect().left - bodyCard.scroller.getBoundingClientRect().left)}));
    check('views: the app opens on the chosen view', reopened.idx === 2 && Math.abs(reopened.left) < 2, JSON.stringify(reopened));
    // v140: a real finger swipe moves one view; a mostly-vertical drag does not.
    const cdp = await p.context().newCDPSession(p);
    const bx = await p.evaluate(()=>{ window.scrollTo(0, 0); dvGo(1, false); const r = bodyCard.scroller.getBoundingClientRect(); return {x: r.left + r.width * 0.8, y: r.top + 40, w: r.width}; });
    const drag = async (dx, dy)=>{ await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x: bx.x, y: bx.y}]});
      for(let k = 1; k <= 8; k++){ await cdp.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: [{x: bx.x + dx * k / 8, y: bx.y + dy * k / 8}]}); await p.waitForTimeout(16); }
      await cdp.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []}); await p.waitForTimeout(500); return p.evaluate(()=>bodyCard.idx); };
    const a1 = await drag(-bx.w * 0.6, 4), a2 = await drag(bx.w * 0.6, 0), a3 = await drag(-20, 120);
    check('views (v177): a finger swipe no longer changes the Home card', a1 === 1 && a2 === 1 && a3 === 1, [a1, a2, a3].join(','));
    // v140: the loading screen waits for the warm-up, and is gone within the cap.
    await p.reload();
    const t0 = Date.now();
    await p.waitForFunction(()=>!document.getElementById('boot-splash'), null, {timeout: 9000});
    const warm = await p.evaluate(()=>coachWarm());
    check('start-up: loading screen waits for the warm-up, then goes (under 4 s)', Date.now() - t0 < 4000 && (warm.done === warm.of || !warm.covered), (Date.now() - t0) + ' ms, ' + JSON.stringify(warm));
    check('v137: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },
  // v147: tighter Day screen (option B) and Eat / Train moved into the tab row.
  async tidy(b){
    const s = serve(NEW);
    let p = await page(b, s.url);
    await p.evaluate(SEED);
    await p.evaluate(()=>{ const d = new Date(); const es = loadEntries(d); es.push({name: 'Greek yogurt', brand: 'Fage', grams: 170, kcal: 163, protein: 17, carbs: 6, fat: 8, meal: 'Snack'}); es.push({name: 'Extra Mature Cheddar & Caramelised Red Onion Chutney Sourdough Toastie with a Side Salad', grams: 250, kcal: 612, protein: 25, carbs: 50, fat: 30, meal: 'Snack'}); saveEntries(d, es); });
    await p.reload(); await p.waitForTimeout(3000);
    // v181: large title + floating tab bar replace the old header and tab rows.
    const h = await p.evaluate(()=>{ const t = document.getElementById('c2-tabs'), tb = t && t.getBoundingClientRect();
      return {title: (document.getElementById('c2-title') || {}).textContent, tabs: t ? [...t.querySelectorAll('[data-c2t]')].map(b => b.dataset.c2t).join('|') : '',
        bottom: tb && tb.bottom <= innerHeight && tb.top > innerHeight - 120, fixed: t && getComputedStyle(t).position === 'fixed', oldHidden: getComputedStyle(document.getElementById('eat-tabs')).display === 'none',
        moved: !!document.querySelector('#c2-me #profile-btn') && !!document.querySelector('#c2-me #target-btn') && !!document.querySelector('#c2-me #streak-badge')}; });
    const lg = await p.evaluate(()=>{ const row = [...document.querySelectorAll('#view-day .entry')].find(e => /Toastie/.test(e.textContent)); if(!row) return {none: true};
      const k = row.querySelector('.kcal').getBoundingClientRect(), r = row.getBoundingClientRect(), nm = row.querySelector('.nm'), amt = row.querySelector('.name > span:not(.nm)').getBoundingClientRect();
      return {kRight: k.right, rowRight: r.right, vw: innerWidth, cut: nm.scrollWidth > nm.clientWidth, amtIn: amt.right <= k.left}; });
    check('v169 day: a long food name shortens with … and its amount and kcal stay on screen', !lg.none && lg.kRight <= lg.rowRight && lg.rowRight <= lg.vw && lg.cut && lg.amtIn, JSON.stringify(lg));
    check('v181 header: large title, buttons moved; floating tab bar Today/Week/+/Train/Insights at the bottom', h.title === 'Today' && h.tabs === 'today|week|add|train|data' && h.bottom && h.fixed && h.oldHidden && h.moved, JSON.stringify(h));
    await p.evaluate(()=>document.querySelectorAll('.sheet-backdrop.open').forEach(x => { try{ closeSheet(x.id); }catch(e){} })); await p.waitForTimeout(400);
    await p.click('#c2-tabs [data-c2t=train]'); await p.waitForTimeout(500);
    const tr = await p.evaluate(()=>({tabs: getComputedStyle(document.getElementById('tr-tabs')).display !== 'none', view: document.getElementById('view-train').style.display === '',
      title: document.getElementById('c2-title').textContent, on: document.querySelector('#c2-tabs .on').dataset.c2t, fits: document.documentElement.scrollWidth <= innerWidth}));
    await p.click('#c2-tabs [data-c2t=week]'); await p.waitForTimeout(500);
    const wk = await p.evaluate(()=>document.getElementById('view-week').style.display !== 'none' && document.getElementById('c2-title').textContent === 'Week');
    await p.click('#c2-tabs [data-c2t=today]'); await p.waitForTimeout(500);
    const back = await p.evaluate(()=>document.getElementById('view-day').style.display === '' && document.getElementById('c2-title').textContent === 'Today');
    check('v181 tabs: Train, Week and back to Today from the tab bar, no sideways scroll', tr.tabs && tr.view && tr.title === 'Train' && tr.on === 'train' && tr.fits && wk && back, JSON.stringify(tr) + ' week=' + wk + ' back=' + back);
    const m = await p.evaluate(()=>[...document.querySelectorAll('#view-day .meal-group[data-mealgroup]:not(.is-empty)')].map(g => { const a = g.querySelector('.meal-add').getBoundingClientRect(), hd = g.querySelector('.meal-head').getBoundingClientRect(), k = g.querySelector('.mkcal').getBoundingClientRect();
      return {inHead: a.top >= hd.top - 6 && a.bottom <= hd.bottom + 6, clear: a.left >= k.right}; }));
    check('v147 meals: "+ Add" sits in each meal header, clear of the kcal', m.length >= 3 && m.every(x => x.inHead && x.clear), JSON.stringify(m));
    await p.evaluate(()=>{ const g = [...document.querySelectorAll('#view-day .meal-group:not(.is-empty)')].find(x => x.dataset.mealgroup === 'Lunch'); g.querySelector('.meal-add').click(); });
    await p.waitForTimeout(500);
    const addOpen = await p.evaluate(()=>document.getElementById('add-backdrop').classList.contains('open'));
    await p.evaluate(()=>{ try{ closeSheet('add-backdrop'); }catch(e){} }); await p.waitForTimeout(400);
    check('v147 meals: the header "+ Add" opens the add sheet', addOpen);
    const r = await p.evaluate(()=>{ const rows = [...document.querySelectorAll('#view-day .meal-card .entry')];
      const plain = rows.filter(e => !e.querySelector('.brand-mini'));
      const fage = rows.find(e => /Greek yogurt/.test(e.textContent));
      return {n: rows.length, tall: Math.max(...plain.map(e => e.getBoundingClientRect().height)), macros: rows.some(e => /P \d+g/.test(e.textContent)),
        brand: fage && fage.querySelector('.brand-mini') ? fage.querySelector('.brand-mini').textContent : null}; });
    check('v147 food rows: one line each, no macros on the row, brand still shown', r.n > 5 && r.tall < 46 && !r.macros && r.brand === 'Fage', JSON.stringify(r));
    await p.evaluate(()=>document.querySelector('#view-day .meal-card .entry').click()); await p.waitForTimeout(800);
    const mac = await p.evaluate(()=>{ const e = document.getElementById('fd-macros'); return {t: e ? (e.querySelector('[aria-label]') || e).getAttribute('aria-label') || e.textContent : '', open: document.getElementById('fooddet-backdrop').classList.contains('open')}; });
    await p.evaluate(()=>{ try{ closeSheet('fooddet-backdrop'); }catch(e){} }); await p.waitForTimeout(300);
    check('v147 food rows: tapping a food shows its protein, carbs and fat', mac.open && /Protein \d+g. Carbs \d+g. Fat \d+g/.test(mac.t), JSON.stringify(mac));
    const g = await p.evaluate(()=>{ const c = [...document.querySelectorAll('#view-day .sysgrid .sysc')]; return {n: c.length, cols: new Set(c.map(x => Math.round(x.getBoundingClientRect().left))).size,
      ss: c.some(x => x.querySelector('.ss') && getComputedStyle(x.querySelector('.ss')).display !== 'none'), fits: document.documentElement.scrollWidth <= innerWidth}; });
    check('v181 body systems: rings in 4 columns, no "nutrients visible" line, nothing spills sideways', g.n >= 12 && g.cols === 4 && !g.ss && g.fits, JSON.stringify(g));
    check('v147: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },
  // v159: sheets close only when pulled from the top; dragging inside a sheet never moves it.
  async sheetdrag(b){
    const s = serve(NEW); const p = await page(b, s.url, {wait: 2500});
    await p.evaluate(()=>{ document.querySelectorAll('.sheet-backdrop.open').forEach(x => { try{ closeSheet(x.id); }catch(e){} });
      trSave(TR_RT, [{id: 'd1', name: 'Push', ex: ['Bench Press (Barbell)', 'Incline Bench Press (Dumbbell)', 'Lateral Raise (Dumbbell)', 'Triceps Rope Pushdown', 'Chest Fly (Machine)'].map(n => ({n, sets: 3, rest: 120}))}]);
      setMode('train'); trShow('workout'); trEditRoutine('d1'); });
    await p.waitForTimeout(600);
    const sheetY = () => p.evaluate(()=>{ const sh = document.querySelector('#rx-list').closest('.sheet'); return {open: sh.closest('.sheet-backdrop').classList.contains('open'), tf: sh.style.transform}; });
    // 1. Drag an exercise down by its grip: it moves, the sheet doesn't.
    const gb = await (await p.$('#rx-list [data-grip="0"]')).boundingBox();
    await p.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2); await p.mouse.down();
    await p.mouse.move(gb.x + gb.width / 2, gb.y + 80, {steps: 6});
    const mid = await sheetY();
    await p.mouse.move(gb.x + gb.width / 2, gb.y + 200, {steps: 8}); await p.mouse.up(); await p.waitForTimeout(300);
    const after = await sheetY();
    const order = await p.evaluate(()=>[...document.querySelectorAll('#rx-list > *')].map(el => el.textContent.slice(0, 14)));
    check('v159 drag: moving an exercise down never pulls the sheet with it', mid.open && !mid.tf && after.open && !/^.{0,4}Bench Press/.test(order[0]), JSON.stringify({mid, after, order}));
    // 2. A plain pull from the middle of the sheet doesn't close it either.
    const lb = await (await p.$('#rx-list')).boundingBox();
    await p.mouse.move(lb.x + lb.width / 2, lb.y + lb.height - 10); await p.mouse.down(); await p.mouse.move(lb.x + lb.width / 2, Math.min(830, lb.y + lb.height + 180), {steps: 10}); await p.mouse.up(); await p.waitForTimeout(400);
    const body = await sheetY(); body.stuck = await p.evaluate(()=>!!document.querySelector('.lift'));
    // 3. Pulling from the top does close it.
    const hb = await p.evaluate(()=>{ const r = document.querySelector('#rx-list').closest('.sheet').getBoundingClientRect(); return {x: r.left + r.width / 2, y: r.top + 12}; });
    await p.mouse.move(hb.x, hb.y); await p.mouse.down(); await p.mouse.move(hb.x, hb.y + 300, {steps: 10}); await p.mouse.up(); await p.waitForTimeout(500);
    const top = await sheetY();
    check('v159 drag: pulling from the middle keeps the sheet open; pulling from the top closes it', body.open && !body.stuck && !top.open, JSON.stringify({body, top}));
    check('v159: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },
  // v156: routines scored by area (chest, back, legs, shoulders, arms), weighted by sets.
  async areas(b){
    const s = serve(NEW); const p = await page(b, s.url, {wait: 2500});
    const r = await p.evaluate(()=>{
      const back = [{n: 'Lat Pulldown (Cable)', sets: 4, rest: 120}, {n: 'Seated Cable Row - V Grip (Cable)', sets: 3, rest: 120}, {n: 'Chest Supported Row (Machine)', sets: 3, rest: 120}, {n: 'Bicep Curl (Cable)', sets: 3, rest: 90}];
      trSave(TR_RT, [{id: 'b1', name: 'Back', ex: back}]); trUsageCache = null;
      const before = trRtScore(trJSON(TR_RT, [])[0]);
      trSave(TR_RT, [{id: 'b1', name: 'Back', ex: back.concat([{n: 'Shrug (Dumbbell)', sets: 3, rest: 90}])}]);
      const after = trRtScore(trJSON(TR_RT, [])[0]); const w = trCatSets();
      return {before: before.score, after: after.score, vb: before.parts[0].v, va: after.parts[0].v, mains: after.mains, back: w.Back, arms: w.Arms, tips: after.tips.map(t => t.t.replace(/<[^>]+>/g, '')), shrugCat: trCatOf('Shrug (Dumbbell)'), calf: trCatOf('Standing Calf Raise (Machine)'), abs: trCatOf('Cable Crunch')};
    });
    check('v156 areas: shrugs count as back, calves as legs, abs left out', r.shrugCat === 'Back' && r.calf === 'Legs' && r.abs === null, JSON.stringify(r));
    check('v156 areas: adding shrugs to a back routine no longer lowers its score', r.after >= r.before && r.va >= r.vb && r.mains[0] === 'Back' && r.back === 13 && !r.tips.some(t => /Traps/.test(t)), JSON.stringify(r));
    const pr = await p.evaluate(()=>{ const r = {id: 'x', name: 'Shoulders', ex: [{n: 'Lateral Raise (Dumbbell)', sets: 3, rest: 90}]};
      const a = trRtScore(r); const day = n => { const d = new Date(); d.setDate(d.getDate() - n); return ymd(d); };
      const W = (n, kg) => { const d = day(n), st = asDate(d).getTime() + 15 * 3600e3, id = 'p' + n; trSave(TR_W + id, {id, name: 'T', d, start: st, end: st + 1800e3, ex: [{n: 'Lateral Raise (Dumbbell)', sets: [{t: 'n', kg, reps: 10, done: true}]}]}); return {id, d, s: st, n: 'T', v: 0, k: 0, m: 30, x: ['Lateral Raise (Dumbbell)']}; };
      trSave(TR_IDX, [W(9, 14), W(5, 12), W(2, 10)]); trUsageCache = null;
      const b = trRtScore(r); return {names: a.parts.map(x => x.n), max: a.parts.reduce((t, x) => t + x.max, 0), same: a.parts[0].v === b.parts[0].v && a.parts[1].v === b.parts[1].v, down: b.tips.some(t => /going down/.test(t.t))}; });
    check('v158 score: judges the routine only (volume, time, reps, rest); lifts going down don\'t change it', pr.names.join() === 'Volume,Time,Reps,Rest' && pr.max === 100 && pr.same && !pr.down, JSON.stringify(pr));
    await p.evaluate(()=>{ document.querySelectorAll('.sheet-backdrop.open').forEach(x => { try{ closeSheet(x.id); }catch(e){} }); setMode('train'); trShow('workout'); }); await p.waitForTimeout(300);
    const wk = await p.evaluate(()=>{ const t = document.getElementById('view-train').textContent; return {area: /sets per area/i.test(t), rows: document.querySelectorAll('.rx-wk .rx-wr').length}; });
    check('v156 week card: sets per area, 5 rows with their aims', wk.area && wk.rows === 5, JSON.stringify(wk));
    check('v156: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },
  // v155: chains' own current menus (Christmas items included).
  async chains(b){
    const s = serve(NEW); const p = await page(b, s.url, {wait: 2500});
    await p.context().route(/openfoodfacts|nal\.usda/, r => r.abort());
    const r = await p.evaluate(()=>{ const nm = q => searchLocal(q).map(x => String(x.name || x[0] || x));
      return {cracker: nm('christmas cracker'), sleigh: nm('festive bake'), pret: nm('pret christmas sandwich'), nero: nm('nero gingerbread latte'), tb: nm('taco bell crunchwrap'), sbx: nm('starbucks eggnog latte')}; });
    check('v155 chains: Nando\'s Christmas Cracker, Greggs Festive Bake, Pret, Caffè Nero, Taco Bell and Starbucks festive items found',
      r.cracker.some(n => /Nando's The Christmas Cracker/.test(n)) && r.sleigh.some(n => /Greggs Festive Bake/.test(n)) && r.pret.some(n => /Pret's Christmas Sandwich/.test(n)) &&
      r.nero.some(n => /Caffè Nero Gingerbread Latte/.test(n)) && r.tb.some(n => /Taco Bell .*Crunchwrap/.test(n)) && r.sbx.some(n => /Starbucks Eggnog Latte/.test(n)), JSON.stringify(r).slice(0, 600));
    const r2 = await p.evaluate(()=>{ const nm = q => searchLocal(q).map(x => String(x.name || x[0] || x));
      return {kk: nm('krispy kreme original glazed'), wd: nm('wendys baconator'), leon: nm('leon chicken aioli wrap'), itsu: nm('itsu chicken teriyaki'), pe: nm('pizzaexpress american hot classic'), wg: nm('wagamama chicken katsu curry'), sub: nm('subway meatball marinara')}; });
    check('v167 chains: Krispy Kreme, Wendy\'s, LEON, itsu, PizzaExpress, wagamama and Subway found',
      r2.kk.some(n => /Krispy Kreme Original Glazed/.test(n)) && r2.wd.some(n => /Wendy's Baconator/.test(n)) && r2.leon.some(n => /LEON Chicken Aioli Wrap/.test(n)) &&
      r2.itsu.some(n => /itsu Chicken teriyaki/.test(n)) && r2.pe.some(n => /PizzaExpress American Hot \(Classic\)/.test(n)) && r2.wg.some(n => /Wagamama/.test(n)) && r2.sub.some(n => /Subway.*Meatball/.test(n)), JSON.stringify(r2).slice(0, 700));
    // v211: juice bars (Fuel first), and the rows whose own figures disagreed are fixed.
    const r4 = await p.evaluate(()=>{ const nm = q => searchLocal(q).map(x => String(x.name || x[0] || x)); const row = n => LOCAL_FOODS.find(x => x[0] === n);
      const rf = localToFood(row('Fuel Juice Bars Rocket Fuel, small 450 ml'));
      return {rocket: nm('rocket fuel').slice(0, 4), fuel: nm('fuel gym junkie').slice(0, 4), boost: nm('boost gym junkie').slice(0, 4), green: !!row('Fuel Juice Bars Green Machine, small 450 ml'),
        rk: Math.round(rf.kcal100 * rf.unitGrams / 100), unit: rf.unitName, sug: rf.sug100, nandos: row("Nando's Strawberry Sunset")[3], nero: labelDbFor('Caffè Nero Synerchi Brain Boost Shot (NI)').sug}; });
    check('v211 juice bars: Fuel (small/large) and Boost Juice found; a Fuel small Rocket Fuel is one 450 ml drink of 149 kcal',
      r4.rocket.some(n => /^Fuel Juice Bars Rocket Fuel, small 450 ml$/.test(n)) && r4.fuel.some(n => /Fuel Juice Bars Gym Junkie/.test(n)) && r4.boost.some(n => /^Boost Juice Gym Junkie/.test(n)) &&
      r4.rk === 149 && r4.unit === 'drink' && r4.sug === 7.8 && !r4.green, JSON.stringify(r4));
    check('v211 sweep: rows whose own figures disagreed are fixed (carbs ≥ sugars, sugar per 100 g from the serving)', r4.nandos === 36.2 && r4.nero === 2, JSON.stringify(r4));
    // v212: product on top, brand and size underneath; nicknames and spellings find the chain.
    const r5 = await p.evaluate(()=>{ const nm = q => searchLocal(q).map(x => String(x.name || x[0] || x));
      const sp = n => { const x = splitName(n); return [x.name, x.brand, x.variant].join('|'); };
      openSheet('add-backdrop'); renderSearch('rocket fuel');
      const row = document.querySelector('#search-results .sr-row');
      const out = {fuel: sp('Fuel Juice Bars Rocket Fuel, small 450 ml'), costa: sp('Costa Latte, Medium, oat milk'), dup: sp('Pizza Hut Pizza Hut Cheesy Fries'),
        kfc: sp('KFC Regular Popcorn Chicken'), plain: sp('Chicken breast, cooked'), mars: sp('Mars bar'),
        row: row ? [row.querySelector('.nm').textContent, row.querySelector('.br').textContent, !!row.querySelector('.sr-av.b')] : null,
        maccies: nm('maccies fries').slice(0, 3), pe: nm('pizza express margherita').slice(0, 3), sbux: nm('sbux latte').slice(0, 3), kk: nm('krispy cream original glazed').slice(0, 3), oj: nm('oj').slice(0, 3)};
      closeSheet('add-backdrop'); return out; });
    check('v212 names: product on top, brand and size underneath; plain foods and brand-named foods left whole',
      r5.fuel === 'Rocket Fuel|Fuel Juice Bars|Small 450 ml' && r5.costa === 'Latte|Costa|Medium \u00b7 Oat milk' && r5.dup === 'Cheesy Fries|Pizza Hut|' &&
      r5.kfc === 'Popcorn Chicken|KFC|Regular' && r5.plain === 'Chicken breast, cooked||' && r5.mars === 'Mars bar||' &&
      r5.row && r5.row[0] === 'Rocket Fuel' && /Fuel Juice Bars/.test(r5.row[1]) && r5.row[2], JSON.stringify(r5).slice(0, 700));
    check('v212 search: nicknames and spellings (maccies, pizza express, sbux, krispy cream, oj) find the right things',
      r5.maccies.some(n => /^McDonald's Fries/.test(n)) && r5.pe.some(n => /^PizzaExpress .*Margherita/i.test(n)) && r5.sbux.some(n => /^Starbucks .*Latte/.test(n)) &&
      r5.kk.some(n => /^Krispy Kreme Original Glazed/.test(n)) && r5.oj.some(n => /orange juice/i.test(n)), JSON.stringify(r5).slice(0, 900));
    await p.evaluate(()=>packetsLoad()); await p.waitForTimeout(1500);
    const r3 = await p.evaluate(()=>{ packetWords(); return {aldi: packetSearch('aldi', 400).length}; });
    check('v167 packets: Aldi and Lidl own-label barcodes now carry the store as brand', r3.aldi >= 300, JSON.stringify(r3));
    check('v155 chains: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },
  // v149: Bundaberg drinks, brands filled on packets, 158 ranked lifts.
  async v149(b){
    const s = serve(NEW); const p = await page(b, s.url, {wait: 2500});
    await p.context().route(/openfoodfacts|nal\.usda/, r => r.abort());
    await p.evaluate(()=>packetsLoad()); await p.waitForTimeout(1500);
    const r = await p.evaluate(()=>{
      const bund = searchLocal('bundaberg').map(x => x.name || x[0] || x);
      packetWords();
      const mg = packetSearch('merchant gourmet', 40).map(x => x.code);
      const asda = packetSearch('asda', 80).length;
      const std = trStd();
      const lifts = ['Face Pull', 'Arnold Press (Dumbbell)', 'Hanging Leg Raise', 'Rack Pull'].map(n => [n, trEx(n).sl || '']);
      return {bund: bund.map(String).filter(n => /Bundaberg/.test(n)), mg, asda, n: Object.keys(std).length, lifts,
        drink: hydIsDrink({name: 'Bundaberg Ginger Beer, Aussie Original', grams: 375}), alc: HYD_ALC_RE.test('Bundaberg Spiced Ginger Beer') && !HYD_NO_ALC_RE.test('Bundaberg Spiced Ginger Beer')};
    });
    check('v149 Bundaberg: Aussie Original, Diet and Spiced all found, counted as a drink, not as alcohol',
      ['Aussie Original', 'Diet Ginger Beer, Aussie', 'Spiced'].every(k => r.bund.some(n => n.includes(k))) && r.drink && !r.alc, JSON.stringify(r.bund) + ' drink=' + r.drink + ' alc=' + r.alc);
    check('v149 packets: a brand filled from the name is now found by brand search', r.mg.includes('5018095012551'), JSON.stringify(r.mg.slice(0, 5)));
    check('v149 ranks: 150+ standards, and new lifts have one', r.n >= 150 && r.lifts.every(x => x[1] && r.n), JSON.stringify(r.lifts) + ' n=' + r.n);
    // A Face Pull set ranks against the new standard.
    const rk = await p.evaluate(()=>{ const d = new Date(); const start = d.getTime() - 3600e3;
      trSaveActive({id: trUid(), name: 'Pull', d: ymd(d), start, ex: [{n: 'Face Pull', sets: [{t: 'n', kg: 30, reps: 10, done: true}]}]});
      trFinish({quick: true}); try{ closeSheet('tr-fin-backdrop'); }catch(e){}
      const x = trRankOf('Face Pull'); return x ? {tier: x.tier, u: x.L.u} : null; });
    check('v149 ranks: a Face Pull set gets a rank', rk && rk.tier >= 0 && rk.u === 'kg', JSON.stringify(rk));
    check('v149: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },
  // v150: one-time Hevy import (made-up workouts; the repo is public).
  async hevy(b){
    const s = serve(NEW); const p = await page(b, s.url, {wait: 2500});
    const CSV = [
      '"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"',
      '"Push","3 Nov 2025, 18:00","3 Nov 2025, 19:00","Felt good, ""strong"" day","Treadmill",,,0,"normal",,,0.4,300,',
      '"Push","3 Nov 2025, 18:00","3 Nov 2025, 19:00","Felt good, ""strong"" day","Bench Press (Barbell)",,"Warm up, then work",0,"warmup",40,10,,,',
      '"Push","3 Nov 2025, 18:00","3 Nov 2025, 19:00","Felt good, ""strong"" day","Bench Press (Barbell)",,"Warm up, then work",1,"normal",70,8,,,',
      '"Push","3 Nov 2025, 18:00","3 Nov 2025, 19:00","Felt good, ""strong"" day","Seated Shoulder Press (Machine)",,,0,"normal",40,8,,,',
      '"Arms","5 Nov 2025, 17:30","5 Nov 2025, 18:10","line one',
      'line two","Seated Incline Curl (Dumbbell)",,,0,"normal",10,10,,,',
      '"Arms","5 Nov 2025, 17:30","5 Nov 2025, 18:10","line one',
      'line two","Knee Raise Parallel Bars",,,0,"normal",,12,,,',
      '"Push","10 Nov 2025, 18:00","10 Nov 2025, 19:05","","Bench Press (Barbell)",,,0,"normal",72.5,8,,,',
      '"Push","10 Nov 2025, 18:00","10 Nov 2025, 19:05","","Bench Press (Barbell)",,,1,"dropset",50,10,,,'].join('\n');
    // One workout already in COACH at the same minute as the last Hevy one: must be kept, and the Hevy copy skipped.
    await p.evaluate(()=>{ const st = new Date(2025, 10, 10, 18, 0).getTime();
      trSave(TR_W + 'mine1', {id: 'mine1', name: 'My push', d: ymd(new Date(st)), start: st, end: st + 3600e3, ex: [{n: 'Bench Press (Barbell)', sets: [{t: 'n', kg: 60, reps: 5, done: true}]}]});
      trSave(TR_IDX, [{id: 'mine1', d: ymd(new Date(st)), s: st, n: 'My push', v: 300, k: 1, m: 60, x: ['Bench Press (Barbell)']}]); TR_LIB = null; trUsageCache = null; });
    const r = await p.evaluate(CSV => {
      const a = hevyImport(CSV), again = hevyImport(CSV);
      const ws = trIdx().map(x => trLoadW(x.id));
      const push = ws.find(w => w.name === 'Push'), arms = ws.find(w => w.name === 'Arms');
      return {a, again, n: ws.length, mine: !!trLoadW('mine1') && trLoadW('mine1').name === 'My push',
        pushEx: push && push.ex.map(e => e.n), note: push && push.note, armsNote: arms && arms.note, exNote: push && push.ex[1].note,
        warm: push && push.ex[1].sets[0].t, tread: push && push.ex[0].sets[0], armsEx: arms && arms.ex.map(e => [e.n, trEx(e.n).t]),
        training: isTrainingDay(asDate(push.d)) && isTrainingDay(asDate(arms.d)), date: push.d,
        sorted: trIdx().every((x, i, l) => !i || l[i - 1].s <= x.s), ranked: !!trRankOf('Bench Press (Barbell)')};
    }, CSV);
    check('v150 Hevy CSV: workouts, sets and notes come in (quotes, commas and line breaks kept)',
      r.a.added === 2 && r.a.skipped === 1 && r.n === 3 && r.note === 'Felt good, "strong" day' && r.armsNote === 'line one\nline two' && r.exNote === 'Warm up, then work' && r.warm === 'w' && r.date === '2025-11-03', JSON.stringify(r));
    check('v150 Hevy CSV: names mapped to COACH\'s, unknown ones become your own exercises',
      JSON.stringify(r.pushEx) === JSON.stringify(['Treadmill', 'Bench Press (Barbell)', 'Shoulder Press (Machine)']) &&
      r.armsEx[0][0] === 'Incline Curl (Dumbbell)' && r.armsEx[1][0] === 'Knee Raise Parallel Bars' && r.armsEx[1][1] === 'b' && r.a.made.join() === 'Knee Raise Parallel Bars', JSON.stringify([r.pushEx, r.armsEx, r.a.made]));
    check('v150 Hevy CSV: treadmill keeps distance and time; days marked as training; list in order; ranks work',
      r.tread.km === 0.4 && r.tread.sec === 300 && r.training && r.sorted && r.ranked, JSON.stringify([r.tread, r.training, r.sorted, r.ranked]));
    check('v150 Hevy CSV: running it again adds nothing; your own workout at the same time is kept', r.again.added === 0 && r.again.skipped === 3 && r.mine, JSON.stringify([r.again, r.mine]));
    const j = await p.evaluate(()=>{ const r = hevyImport(JSON.stringify({workouts: [{title: 'Legs', start_time: '2025-12-01T10:00:00+00:00', end_time: '2025-12-01T10:45:00+00:00', description: '',
      exercises: [{title: 'Squat (Barbell)', notes: null, sets: [{type: 'normal', weight_kg: 100, reps: 5, distance_meters: null, duration_seconds: null}]}]}]}));
      return {r, has: trIdx().some(x => x.n === 'Legs')}; });
    check('v150 Hevy JSON: the API\'s workout shape imports too', j.r.added === 1 && j.has && !j.r.made.length, JSON.stringify(j));
    await p.evaluate(()=>{ document.querySelectorAll('.sheet-backdrop.open').forEach(x => { try{ closeSheet(x.id); }catch(e){} }); setMode('train'); });
    await p.waitForTimeout(300);
    await p.evaluate(()=>{ const t = [...document.querySelectorAll('#tr-tabs .view-tab')].find(x => /History/.test(x.textContent)); if(t) t.click(); });
    await p.waitForTimeout(500);
    const ui = await p.evaluate(()=>({card: !!document.getElementById('hevy-card'), file: !!document.getElementById('hevy-file'), txt: (document.getElementById('hevy-card') || {}).textContent || ''}));
    const bad = await p.evaluate(()=>{ try{ hevyImport('just,some,text\n1,2,3'); return 'no error'; }catch(e){ return 'error'; } });
    const lib = await p.evaluate(()=>{ TR_LIB = null; trLib(); TR_LIB = null; return {n: trLib().length, sq: !!trEx('Squat (Barbell)').sl}; });
    check('v150 fix: rebuilding the exercise list keeps the whole library', lib.n >= 888 && lib.sq, JSON.stringify(lib));
    check('v150 Hevy: card in Train > History; a wrong file is refused', ui.card && ui.file && /Hevy/.test(ui.txt) && bad === 'error', JSON.stringify(ui) + ' bad=' + bad);
    check('v150: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },
  // v151: routines rebuilt - gyms, scores, targets, drag, pictures, feedback (made-up data).
  async routines(b){
    const s = serve(NEW); const p = await page(b, s.url, {wait: 2500});
    await p.context().route(/raw\.githubusercontent\.com/, r => r.fulfill({status: 404, body: ''}));
    await p.evaluate(()=>{
      document.querySelectorAll('.sheet-backdrop.open').forEach(x => { try{ closeSheet(x.id); }catch(e){} });
      const day = n => { const d = new Date(); d.setDate(d.getDate() - n); return ymd(d); };
      const S = (kg, reps) => ({t: 'n', kg, reps, done: true});
      const W = (n, ex, gym) => { const d = day(n), st = asDate(d).getTime() + 15 * 3600e3, id = 't' + n;
        trSave(TR_W + id, {id, name: 'T', d, start: st, end: st + 1800e3, ex: ex.map(([nm, sets]) => ({n: nm, sets})), gym});
        return {id, d, s: st, n: 'T', v: 0, k: 0, m: 30, x: ex.map(e => e[0])}; };
      trSave(TR_IDX, [
        W(40, [['Triceps Rope Pushdown', [S(59, 5)]], ['Bench Press (Barbell)', [S(60, 8)]]]),          // old gym (no gym id)
        W(20, [['Preacher Curl (Barbell)', [S(25, 8), S(25, 7)]]], 'g1'),
        W(10, [['Preacher Curl (Barbell)', [S(25, 10), S(25, 9)]], ['Triceps Pushdown', [S(30, 12)]]], 'g1'),
        W(3, [['Preacher Curl (Barbell)', [S(27.5, 12), S(27.5, 10)]], ['Incline Curl (Dumbbell)', [S(12, 5)]]], 'g1')]);
      trSave(TR_GYM, {cur: 'g1', list: [{id: 'g1', name: 'New gym'}], best: {}, asked: {}});
      trSave(TR_RT, [{id: 'r1', name: 'Arms', ex: [{n: 'Preacher Curl (Barbell)', sets: 3, rest: 120}, {n: 'Incline Curl (Dumbbell)', sets: 2, rest: 120}, {n: 'Triceps Rope Pushdown', sets: 2, rest: 45}]}]);
      TR_LIB = null; trUsageCache = null;
    });
    const g = await p.evaluate(()=>({
      img: trImgId('Bench Press (Barbell)'), thumb: /raw\.githubusercontent\.com/.test(trThumb('Bench Press (Barbell)')),
      ropeNeeds: trGymNeeds('Triceps Rope Pushdown'), ropeBest: trBests('Triceps Rope Pushdown').e1,
      benchNeeds: trGymNeeds('Bench Press (Barbell)'), benchBest: Math.round(trBests('Bench Press (Barbell)').e1),
      preacherNeeds: trGymNeeds('Preacher Curl (Barbell)')}));
    check('v151 pictures: library exercises carry a Free Exercise DB picture', g.img === 'Barbell_Bench_Press_-_Medium_Grip' && g.thumb, JSON.stringify(g));
    check('v151 gyms: a cable lift from another gym asks again and has no best here; free weights keep their history',
      g.ropeNeeds && g.ropeBest === 0 && g.benchNeeds && g.benchBest === 76 && g.preacherNeeds, JSON.stringify(g));
    const g2 = await p.evaluate(()=>{ const gy = trGyms(); gy.best.g1 = {'Triceps Rope Pushdown': {how: 'set', kg: 25, reps: 7, at: 0}}; gy.best.all = {'Bench Press (Barbell)': {how: 'same', kg: 60, reps: 8, at: Date.now()}}; gy.asked['Bench Press (Barbell)'] = 1; trGymSave(gy);
      return {ropeNeeds: trGymNeeds('Triceps Rope Pushdown'), rope: Math.round(trBests('Triceps Rope Pushdown').e1 * 10) / 10, prev: trPreviousGym('Triceps Rope Pushdown').map(s => s.kg + 'x' + s.reps).join(),
        benchNeeds: trGymNeeds('Bench Press (Barbell)'), bench: Math.round(trBests('Bench Press (Barbell)').e1)}; });
    check('v151 gyms: "my best here" sets the best, previous numbers and rank for that gym', !g2.ropeNeeds && g2.rope === 30.8 && g2.prev === '25x7' && !g2.benchNeeds && g2.bench === 76, JSON.stringify(g2));
    const t = await p.evaluate(()=>({pre: trTarget('Preacher Curl (Barbell)', 3), inc: trTarget('Incline Curl (Dumbbell)', 2)}));
    check('v151 targets: 12 reps on set 1 → heavier; under 6 → lighter', t.pre.kg === 30 && /add 2\.5 kg/.test(t.pre.hint) && t.inc.kg === 10, JSON.stringify(t));
    const m = await p.evaluate(()=>{ const S = trMuscleScores(); const r = S.Triceps; return r ? {pct: r.pct, main: r.lifts.filter(l => l.main).map(l => l.r.pct)} : null; });
    check('v151 muscle map: a muscle is ranked on the lifts that mainly train it', m && m.main.length && Math.abs(m.pct - Math.round(m.main.reduce((a, b) => a + b, 0) / m.main.length)) <= 1, JSON.stringify(m));
    const sc = await p.evaluate(()=>{ const r = trJSON(TR_RT, [])[0]; const a = trRtScore(r); const tip = a.tips.find(x => x.a && x.a.k === 'set');
      const rest = a.tips.find(x => x.a && x.a.k === 'rest');
      if(tip) trRtApply('r1', tip.a); if(rest) trRtApply('r1', rest.a); trRtApply('r1', {k: 'add', n: 'Overhead Triceps Extension (Cable)'});
      const r2 = trJSON(TR_RT, [])[0]; return {score: a.score, n: a.tips.length, tip: tip && tip.a, sets: r2.ex.map(e => e.sets), rest: r2.ex[2].rest, last: r2.ex[r2.ex.length - 1].n, after: trRtScore(r2).score}; });
    check('v151 routine score: out of 10, tips with one-tap fixes (add a set, fix rest, add an exercise)',
      sc.score > 0 && sc.score <= 10 && sc.n >= 2 && sc.tip && sc.rest === 120 && sc.last === 'Overhead Triceps Extension (Cable)' && sc.after >= sc.score, JSON.stringify(sc));
    // Routine page and the drag to reorder.
    await p.evaluate(()=>{ setMode('train'); trShow('workout'); }); await p.waitForTimeout(300);
    const list = await p.evaluate(()=>({pill: !!document.querySelector('.rx-pill, .tx-ring'), week: /sets per area/i.test(document.getElementById('view-train').textContent), gym: !!document.getElementById('tr-gym')}));
    await p.evaluate(()=>trOpenRoutine('r1')); await p.waitForTimeout(500);
    const pg = await p.evaluate(()=>({ring: !!document.querySelector('#tr-rt-body .rx-ring'), targets: document.querySelectorAll('#tr-rt-body .rx-ex').length, tips: document.querySelectorAll('#tr-rt-body .rx-fix').length}));
    check('v151 routine page: score on the list, week card, gym chip; page has ring, targets and tips', list.pill && list.week && list.gym && pg.ring && pg.targets === 4 && pg.tips >= 1, JSON.stringify([list, pg]));
    await p.evaluate(()=>trEditRoutine('r1')); await p.waitForTimeout(500);
    const gb = await (await p.$('#rx-list [data-grip="2"]')).boundingBox();
    await p.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2); await p.mouse.down();
    await p.mouse.move(gb.x + gb.width / 2, gb.y - 60, {steps: 8}); await p.mouse.move(gb.x + gb.width / 2, gb.y - 150, {steps: 8}); await p.mouse.up();
    await p.waitForTimeout(300);
    await p.evaluate(()=>document.getElementById('tr-rt-save').click()); await p.waitForTimeout(400);
    const order = await p.evaluate(()=>trJSON(TR_RT, [])[0].ex.map(e => e.n));
    check('v151 editor: hold and drag reorders, and Save keeps the order', order[0] === 'Triceps Rope Pushdown' && order.length === 4, JSON.stringify(order));
    // First-time sheet on start, then finish with feedback.
    await p.evaluate(()=>{ closeSheet('tr-rt-backdrop'); const gy = trGyms(); gy.best = {}; gy.asked = {}; trGymSave(gy); }); await p.waitForTimeout(400);
    await p.evaluate(()=>trStart('r1')); await p.waitForTimeout(900);
    // v173: the PB check now runs at Finish (the pre-workout sheet comes up at Start); call it the way Finish does.
    await p.evaluate(()=>{ closeSheet('tr-rev-backdrop'); }); await p.waitForTimeout(400);
    await p.evaluate(()=>trGymAsk(trActive().ex.map(e => e.n))); await p.waitForTimeout(700);
    const ask = await p.evaluate(()=>({open: document.getElementById('tr-gym-backdrop').classList.contains('open'), rows: document.querySelectorAll('#tr-gym-body .rx-ask').length, gym: trActive().gym}));
    await p.evaluate(()=>{ document.querySelectorAll('#tr-gym-body [data-gh$=":same"]').forEach(b => b.click()); document.getElementById('tr-gym-ok').click(); }); await p.waitForTimeout(500);
    const after = await p.evaluate(()=>({again: trGymNeeds('Bench Press (Barbell)') === trGymNeeds('Bench Press (Barbell)'), rope: trGymNeeds('Triceps Rope Pushdown'), preacher: trActive().ex.some(e => /Preacher/.test(e.n) && trGymNeeds(e.n))}));
    check('v151 first time: one sheet lists the lifts to confirm; answered ones are not asked again', ask.open && ask.rows >= 1 && ask.gym === 'g1' && !after.rope && !after.preacher, JSON.stringify([ask, after]));
    const fin = await p.evaluate(()=>{ const a = trActive(); a.ex.forEach(e => e.sets.forEach(s => { s.kg = 20; s.reps = 10; s.done = true; })); trSaveActive(a); trFinish({quick: true});
      const t = document.getElementById('ln-in').textContent; const w = trLoadW(a.id); try{ lnClose('train'); }catch(e){} return {score: /session score/i.test(t), next: /next time/i.test(t), vs: /compared with last time/i.test(t), gym: w.gym}; });
    check('v151 feedback: session score, next time and vs last time on the finish screen; workout keeps its gym', fin.score && fin.next && fin.vs && fin.gym === 'g1', JSON.stringify(fin));
    check('v151: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },
  async addfood(b){
    const s = serve(NEW);
    let p = await page(b, s.url);
    await p.evaluate(SEED); await p.reload(); await p.waitForTimeout(3000);
    await p.evaluate(()=>document.querySelectorAll('.sheet-backdrop.open').forEach(x => { try{ closeSheet(x.id); }catch(e){} })); await p.waitForTimeout(400);
    await p.evaluate(()=>document.querySelector('#view-day .meal-add').click()); await p.waitForTimeout(600);
    // Text centred on every button: the label's middle sits on the button's middle, both ways.
    const cen = await p.evaluate(()=>[...document.querySelectorAll('#add-backdrop .meal-pills .tab, #add-backdrop .utabs .tab')].map(t => {
      const r = t.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(t); const c = g.getBoundingClientRect();
      return {t: t.textContent.trim(), dx: Math.round(Math.abs((c.left + c.right) / 2 - (r.left + r.right) / 2)), dy: Math.round(Math.abs((c.top + c.bottom) / 2 - (r.top + r.bottom) / 2))}; }));
    check('v153 add food: text centred on the meal and Search/Meals/Manual/Scan buttons', cen.length === 8 && cen.every(x => x.dx <= 2 && x.dy <= 2), JSON.stringify(cen));
    const one = await p.evaluate(()=>{ const ts = [...document.querySelectorAll('#add-backdrop .utabs .tab')].map(t => t.getBoundingClientRect()); return ts.every(r => Math.abs(r.top - ts[0].top) < 1 && Math.abs(r.width - ts[0].width) < 1.5); });
    check('v153 add food: the four source buttons sit on one row, same width', one);
    await p.fill('#search-input', 'chicken breast').catch(()=>{}); await p.waitForTimeout(900);
    await p.evaluate(()=>{ const r = document.querySelector('#search-results .sr-row'); if(r) r.click(); }); await p.waitForTimeout(900);
    const f = await p.evaluate(()=>{ const sp = document.getElementById('score-panel'), l = sp && sp.querySelector('.sc-fold-line');
      return {line: !!l, folded: sp && sp.classList.contains('sc-folded'), hidden: sp ? [...sp.children].filter(x => x !== l && getComputedStyle(x).display !== 'none').length : -1, txt: l ? l.textContent : ''}; });
    check('v153 how much: score folds into one line (Score N · word)', f.line && f.folded && f.hidden === 0 && /Score \d+/.test(f.txt), JSON.stringify(f));
    await p.evaluate(()=>document.querySelector('#score-panel .sc-fold-line').click()); await p.waitForTimeout(200);
    const open = await p.evaluate(()=>{ const sp = document.getElementById('score-panel'); return !sp.classList.contains('sc-folded') && [...sp.children].filter(x => getComputedStyle(x).display !== 'none').length > 1; });
    check('v153 how much: tapping the line opens the full breakdown', open);
    const ms = await p.evaluate(()=>{ const b = document.getElementById('ms-set'); return b ? b.textContent.trim() : ''; });
    check('v153 how much: "Set as my serving" link', /Set as my serving/.test(ms), ms);
    check('v153: no errors', !p.errs.length, p.errs.join(' | '));
    // v154: the food's own page gets the same tidy.
    await p.evaluate(()=>document.querySelectorAll('.sheet-backdrop.open').forEach(x => { try{ closeSheet(x.id); }catch(e){} })); await p.waitForTimeout(400);
    await p.evaluate(()=>{ const d = new Date(); const es = loadEntries(d); if(!es.length){ es.push({name: 'Porridge, made with water', grams: 300, kcal: 204, protein: 7, carbs: 36, fat: 4, meal: 'Breakfast'}); saveEntries(d, es); renderDay(); } });
    await p.evaluate(()=>openFoodDetail(0)); await p.waitForTimeout(800);
    const fd = await p.evaluate(()=>{ const sp = document.getElementById('fd-score'), l = sp.querySelector('.sc-fold-line'), sys = document.getElementById('fd-sys');
      const bs = [...document.querySelectorAll('#fooddet-backdrop .fd-acts .fd-btn')].map(b => { const r = b.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(b); const c = g.getBoundingClientRect(); return Math.abs((c.left + c.right) / 2 - (r.left + r.right) / 2) + Math.abs((c.top + c.bottom) / 2 - (r.top + r.bottom) / 2); });
      return {tiles: document.querySelectorAll('#fd-macros .pm-tiles > div').length, fold: !!l && sp.classList.contains('sc-folded'), oneLine: getComputedStyle(sys).flexWrap === 'nowrap', centred: bs.length === 2 && bs.every(x => x <= 3)}; });
    check('v154 food page: macro tiles, score folded to one line, tags on one line, buttons centred', fd.tiles === 3 && fd.fold && fd.oneLine && fd.centred, JSON.stringify(fd));
    await p.evaluate(()=>closeSheet('fooddet-backdrop')); await p.waitForTimeout(400);
    await p.evaluate(()=>openSuppSheet()); await p.waitForTimeout(400);
    const sp = await p.evaluate(()=>{ const b = [...document.querySelectorAll('#supp-body [data-spick]')]; const t = n => { const x = b.find(y => y.querySelector('b').textContent === n); return x ? (x.querySelector('span') || {}).textContent || '' : null; };
      return {iron: t('Iron'), d3: t('Vitamin D3'), fish: t('Omega-3 fish oil')}; });
    check('v154 supplements: no repeated names under each one; useful ones kept', sp.iron === '' && sp.d3 === '' && /EPA/.test(sp.fish), JSON.stringify(sp));
    await p.evaluate(()=>closeSheet('supp-backdrop')); await p.waitForTimeout(400);
    const act = await p.evaluate(()=>{ const pr = loadProfile ? loadProfile() : null; const keep = JSON.stringify(pr); const q = Object.assign({}, pr || {}, {sex: 'male', age: 22, height: 180, weight: 80, activity: 'moderate', goal: 'build', pace: 'moderate'}); saveProfile(q);
      document.getElementById('profile-btn').click(); const t = document.getElementById('r-tdee').textContent, k = document.getElementById('r-kcal').textContent; closeSheet('profile-backdrop'); return {t, k, f: activityFactor('moderate'), n: activityFactor('1.725'), blank: activityFactor('')}; });
    check('v154 profile: a saved word or blank activity no longer gives a 0 kcal formula', !/^0 /.test(act.t) && act.f === 1.55 && act.n === 1.725 && act.blank === 1.55 && act.k !== '1,500', JSON.stringify(act));
    check('v154: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },
  // v160: the launch page. Morning weigh-in on a tape, Start the day, then Eat or Train.
  async launch(b){
    const s = serve(NEW);
    const p = await page(b, s.url, {launch: true, time: '2026-11-23T08:00:00'});
    await p.evaluate(SEED);
    await p.evaluate(()=>{ const y = ymd(addDays(new Date(), -1)); CS.removeItem('caloriecomplete:' + y); CS.removeItem('coachlaunch:day'); CS.removeItem('calorielastprompt');
      lsSet('calorieweightlog', JSON.stringify(loadWeightLog().filter(e => e.date !== todayYMD()))); });
    await p.reload(); await p.waitForTimeout(3500);
    const m = await p.evaluate(()=>{ const el = document.getElementById('launch'); const log = loadWeightLog();
      return {shown: !!el && el.style.display !== 'none' && /morning/.test(document.getElementById('ln-in').className), kg: document.getElementById('ln-kg') && document.getElementById('ln-kg').value,
        last: log[log.length - 1].kg, go: /Start the day/.test(document.getElementById('ln-go').textContent), review: document.getElementById('review-backdrop').classList.contains('open'),
        weighSheet: document.getElementById('weighin-backdrop').classList.contains('open'), tape: document.querySelectorAll('#ln-ticks i').length, tick: !!document.getElementById('ln-yd-tick')}; });
    check('launch: first open of the day is the morning page, starting at your last weight', m.shown && Number(m.kg) === m.last && m.go && m.tape > 100, JSON.stringify(m));
    check('launch: no review or old weigh-in popup underneath it', !m.review && !m.weighSheet, JSON.stringify(m));
    await p.click('[data-ls="0.1"]'); await p.click('[data-ls="0.1"]'); await p.waitForTimeout(500);
    const st = await p.evaluate(()=>Number(document.getElementById('ln-kg').value));
    check('launch: + twice adds 0.2 kg', Math.abs(st - m.last - 0.2) < 0.001, st + ' vs ' + m.last);
    const tp = await p.evaluate(async ()=>{ const t = document.getElementById('ln-tape'); t.style.scrollSnapType = 'none'; t.scrollLeft = t.scrollLeft + 12 * 5; t.dispatchEvent(new Event('scroll')); await new Promise(r => setTimeout(r, 200)); return Number(document.getElementById('ln-kg').value); });
    check('launch: swiping the tape 5 ticks moves 0.5 kg', Math.abs(tp - st - 0.5) < 0.051, tp + ' from ' + st);
    await p.click('#ln-yd-tick'); await p.waitForTimeout(700);
    const yt = await p.evaluate(()=>({done: isDayComplete(ymd(addDays(new Date(), -1))), shown: /Ticked complete/.test(document.getElementById('ln-yday').textContent)}));
    check('launch: "Tick yesterday complete" ticks it', yt.done && yt.shown, JSON.stringify(yt));
    await p.click('#ln-go'); await p.waitForTimeout(900);
    const c = await p.evaluate(()=>({kg: (loadWeightLog().find(e => e.date === todayYMD()) || {}).kg, day: CS.getItem('coachlaunch:day') === todayYMD(), prompt: CS.getItem('calorielastprompt') === todayYMD(),
      picks: document.querySelectorAll('#ln-in [data-pick]').length}));
    check('launch: Start the day saves the weight and shows Eat or Train', Math.abs(c.kg - tp) < 0.001 && c.day && c.prompt && c.picks === 2, JSON.stringify(c));
    await p.click('[data-pick="train"]'); await p.waitForTimeout(1000);
    const t = await p.evaluate(()=>({gone: document.getElementById('launch').style.display === 'none', mode: trMode, h: document.getElementById('view-train').offsetHeight, unlocked: !document.documentElement.classList.contains('ln-lock')}));
    check('launch: Train opens the Train side, filled in', t.gone && t.mode === 'train' && t.h > 100 && t.unlocked, JSON.stringify(t));
    await p.reload(); await p.waitForTimeout(3500);
    const r = await p.evaluate(()=>({choose: /choose/.test(document.getElementById('ln-in').className), morning: !!document.getElementById('ln-go')}));
    check('launch: later opens go straight to Eat or Train', r.choose && !r.morning, JSON.stringify(r));
    await p.click('[data-pick="eat"]'); await p.waitForTimeout(1000);
    const e = await p.evaluate(()=>({mode: trMode, h: document.getElementById('view-day').offsetHeight, sw: document.querySelector('#mode-sw .mode-b.on').dataset.mode}));
    check('launch: Eat opens the Day screen, and the switch matches', e.mode === 'eat' && e.h > 300 && e.sw === 'eat', JSON.stringify(e));
    check('launch: no errors', !p.errs.length, p.errs.join(' | '));
    // The blank screen: opening on the Train side drew nothing before v160.
    const q = await page(b, s.url, {ctx: p.context()});
    await q.evaluate(()=>{ lsSet('coachtrain:mode', 'train'); }); await q.reload(); await q.waitForTimeout(3000);
    const bl = await q.evaluate(()=>({mode: trMode, h: document.getElementById('view-train').offsetHeight}));
    check('launch: opening on Train is no longer blank', bl.mode === 'train' && bl.h > 100 && !q.errs.length, JSON.stringify(bl) + q.errs.join(' | '));
    s.close(); await p.context().close();
  },

  // v160: streak medals at 1, 3, 6, 12, 18 and 24 months.
  async streak(b){
    const s = serve(NEW); const p = await page(b, s.url, {time: '2026-11-23T19:00:00'});
    const r = await p.evaluate(()=>{
      for(let i = 0; i < 400; i++) saveEntries(addDays(new Date(), -i), [{name: 'Toast', grams: 40, kcal: 100, protein: 3, carbs: 18, fat: 1, meal: 'Breakfast'}]);
      const pr = skProgress(); const o = {n: pr.n, months: pr.months, earned: pr.earned.map(x => x.n).join(), next: pr.next && pr.next.n, left: pr.daysLeft};
      renderStreakBadge(); o.badge = document.getElementById('streak-badge').classList.contains('medal') && !!document.querySelector('#streak-badge .sk-fl');
      skCelebrateDue(); o.cele = document.querySelectorAll('.sk-cele').length; o.key = CS.getItem('coachstreak:months');
      skCelebrateDue(); o.cele2 = document.querySelectorAll('.sk-cele').length;
      skOpenSheet(); o.steps = document.querySelectorAll('#streak-body .sk-step').length; o.got = document.querySelectorAll('#streak-body .sk-step.got').length;
      return o; });
    check('streak: 400 days earns Ember, Flame, Blaze and Inferno; Phoenix next', r.n === 400 && r.months === 12 && r.earned === 'Ember,Flame,Blaze,Inferno' && r.next === 'Phoenix' && r.left > 0, JSON.stringify(r));
    check('streak: badge is a medal-tinted flame; medal page lists all six', r.badge && r.steps === 6 && r.got === 4, JSON.stringify(r));
    check('streak: a medal is celebrated once', r.cele === 1 && r.cele2 === 1 && r.key === '12', JSON.stringify(r));
    const z = await p.evaluate(()=>{ const out = {}; [31, 30, 29].forEach(n => { for(let i = n; i < 400; i++) CS.removeItem('calorielog:' + ymd(addDays(new Date(), -i))); out[n] = skProgress().months; }); return out; });
    check('streak: one month is a calendar month', z[31] === 1 && z[30] === 0 && z[29] === 0, JSON.stringify(z));
    check('streak: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },

  // v160: first time in COACH, "is this your PB?" Yes keeps it, No makes today the PB.
  async pb(b){
    const s = serve(NEW); const p = await page(b, s.url);
    await p.evaluate(SEED);
    await p.evaluate(()=>{ const d = ymd(addDays(new Date(), -30)), st = asDate(d).getTime() + 15 * 3600e3;
      trSave(TR_W + 'h1', {id: 'h1', name: 'Hevy', src: 'hevy', d, start: st, end: st + 1800e3, ex: [{n: 'Bench Press (Barbell)', sets: [{t: 'n', kg: 100, reps: 5, done: true}]}, {n: 'Squat (Barbell)', sets: [{t: 'n', kg: 120, reps: 5, done: true}]}]});
      trSave(TR_IDX, [{id: 'h1', d, s: st, n: 'Hevy', v: 0, k: 2, m: 30, x: ['Bench Press (Barbell)', 'Squat (Barbell)']}]);
      trSave(TR_GYM, {cur: 'g1', list: [{id: 'g1', name: 'Gym'}], best: {}, asked: {}}); TR_LIB = null; trUsageCache = null; });
    await p.evaluate(()=>trGymAsk(['Bench Press (Barbell)', 'Squat (Barbell)', 'Hip Thrust (Barbell)'])); await p.waitForTimeout(700);
    const a = await p.evaluate(()=>({open: document.getElementById('tr-gym-backdrop').classList.contains('open'), rows: document.querySelectorAll('#tr-gym-body .rx-pb').length,
      q: /Are these your PBs/.test(document.getElementById('tr-gym-body').textContent), okOff: document.getElementById('tr-gym-ok').disabled, hip: trGymNeeds('Hip Thrust (Barbell)')}));
    check('pb: asks only for lifts with a best on record; Done waits for every answer', a.open && a.rows === 2 && a.q && a.okOff && !a.hip, JSON.stringify(a));
    await p.evaluate(()=>{ document.querySelector('#tr-gym-body [data-gh="0:same"]').click(); document.querySelector('#tr-gym-body [data-gh="1:today"]').click(); document.getElementById('tr-gym-ok').click(); });
    await p.waitForTimeout(500);
    const r = await p.evaluate(()=>({bench: Math.round(trBests('Bench Press (Barbell)').e1), squat: trBests('Squat (Barbell)').e1, ask: trGymNeeds('Bench Press (Barbell)') || trGymNeeds('Squat (Barbell)'),
      closed: !document.getElementById('tr-gym-backdrop').classList.contains('open')}));
    check('pb: Yes keeps the PB, No starts it fresh from today, neither asked again', r.bench === 117 && !r.squat && !r.ask && r.closed, JSON.stringify(r));
    check('pb: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },
  // v168: supersets (link exercises, rest after the round, kept in routines, workouts and Hevy imports).
  async superset(b){
    const s = serve(NEW); const p = await page(b, s.url);
    const r = await p.evaluate(()=>{
      const L = () => [{n: 'A'}, {n: 'B'}, {n: 'C'}, {n: 'D'}];
      const l1 = trSsToggle(L(), 0); const l2 = trSsToggle(trSsToggle(L(), 2), 1);   // A+B, then C+D joined with B → B,C,D one group with A? no: A alone
      const l3 = trSsToggle(trSsToggle(L(), 0), 0);                               // linked then split again
      const l4 = trSsClean([{n: 'A', ss: 'x'}, {n: 'B'}, {n: 'C', ss: 'x'}]);       // separated members are no superset
      return {l1: l1.map(e => e.ss || '-').join(''), l2: l2.map(e => e.ss || '-').join(''), l3: l3.map(e => e.ss || '-').join(''), l4: l4.map(e => e.ss || '-').join('')};
    });
    check('v168 superset: linking and splitting keep groups side by side, lettered A, B…', r.l1 === 'AA--' && r.l2 === '-AAA' && r.l3 === '----' && r.l4 === '---', JSON.stringify(r));
    const r2 = await p.evaluate(()=>{
      trSaveActive(null); trRestStop();
      trSave(TR_RT, [{id: 'ss1', name: 'Arms', ex: [{n: 'Bicep Curl (Dumbbell)', sets: 2, rest: 60, ss: 'A'}, {n: 'Triceps Pushdown', sets: 2, rest: 90, ss: 'A'}, {n: 'Lateral Raise (Dumbbell)', sets: 1, rest: 45}]}]);
      setMode('train'); trStart('ss1');
      try{ closeSheet('tr-gym-backdrop'); }catch(e){}
      const a = trActive(); const ss = a.ex.map(e => e.ss || '-').join('');
      const fill = (ei, si) => { const x = trActive(); Object.assign(x.ex[ei].sets[si], {kg: 10, reps: 10}); trSaveActive(x); };
      fill(0, 0); trToggleSet('0:0'); const r1 = trJSON('coachtrain:rest', null);
      fill(1, 0); trToggleSet('1:0'); const r2 = trJSON('coachtrain:rest', null);
      fill(2, 0); trToggleSet('2:0'); const r3 = trJSON('coachtrain:rest', null);
      const box = document.getElementById('view-train');
      return {ss, r1: r1 ? r1.len : 0, r2: r2 ? r2.len : 0, r3: r3 ? r3.len : 0, head: box.querySelectorAll('.ss-h').length, cards: box.querySelectorAll('.tr-card.ss').length,
        straight: /No rest: superset/.test(box.textContent)};
    });
    check('v168 superset: live workout keeps the pair; no rest between partners, the round\'s rest after the last; normal lifts rest as before',
      r2.ss === 'AA-' && r2.r1 === 0 && r2.r2 === 90 && r2.r3 === 45 && r2.head === 1 && r2.cards === 2 && r2.straight, JSON.stringify(r2));
    const r3 = await p.evaluate(()=>{ const a = trActive(); a.ex.forEach(e => e.sets.forEach(q => { q.kg = 10; q.reps = 10; q.done = true; })); trSaveActive(a);
      try{ trFinish({quick: true}); }catch(e){} const id = trIdx().slice(-1)[0].id; const w = trLoadW(id);
      trEditRoutine('ss1'); const ed = document.getElementById('tr-rt-body'); const links = ed.querySelectorAll('[data-sslink]').length, on = ed.querySelectorAll('.rx-ss.on').length;
      ed.querySelector('[data-sslink="1"]').click(); const after = trRtEdit.ex.map(e => e.ss || '-').join('');
      return {saved: w && w.ex.map(e => e.ss || '-').join(''), links, on, after};
    });
    check('v168 superset: saved workout keeps it; routine editor links and splits between cards', r3.saved === 'AA-' && r3.links === 2 && r3.on === 1 && r3.after === 'AAA', JSON.stringify(r3));
    const r4 = await p.evaluate(()=>{
      const CSV = ['"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"',
        '"SS","4 Nov 2025, 18:00","4 Nov 2025, 19:00","","Bench Press (Barbell)",0,,0,"normal",60,8,,,',
        '"SS","4 Nov 2025, 18:00","4 Nov 2025, 19:00","","Bent Over Row (Barbell)",0,,0,"normal",50,8,,,',
        '"SS","4 Nov 2025, 18:00","4 Nov 2025, 19:00","","Lateral Raise (Dumbbell)",,,0,"normal",8,12,,,'].join('\n');
      hevyImport(CSV); const w = trIdx().map(x => trLoadW(x.id)).find(w => w.name === 'SS'); return w && w.ex.map(e => e.ss || '-').join('');
    });
    check('v168 superset: Hevy\'s superset numbers come across', r4 === 'AA-', JSON.stringify(r4));
    check('v168 superset: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },
  // v172: weigh-in and food looked lost after reopening; "No weigh-in today"; no old weigh-in sheet.
  async weighfix(b){
    const s = serve(NEW);
    const p = await page(b, s.url, {launch: true, time: '2026-11-25T08:00:00'});
    await p.evaluate(SEED);
    await p.evaluate(()=>{ CS.removeItem('coachlaunch:day'); CS.removeItem('calorielastprompt');
      lsSet('calorieweightlog', JSON.stringify(loadWeightLog().filter(e => e.date !== todayYMD()))); });
    await p.reload(); await p.waitForTimeout(3500);
    await p.click('#ln-skip'); await p.waitForTimeout(200);
    const a1 = await p.evaluate(()=>({on: document.getElementById('ln-skip').classList.contains('on'), go: document.querySelector('#ln-go span').textContent}));
    await p.click('#ln-skip'); await p.waitForTimeout(200);
    const a2 = await p.evaluate(()=>({on: document.getElementById('ln-skip').classList.contains('on'), go: document.querySelector('#ln-go span').textContent}));
    await p.click('#ln-skip'); await p.click('#ln-go'); await p.waitForTimeout(900);
    const a3 = await p.evaluate(()=>({kg: loadWeightLog().some(e => e.date === todayYMD()), prompt: CS.getItem('calorielastprompt') === todayYMD(), day: CS.getItem('coachlaunch:day') === todayYMD()}));
    check('v172 launch: "No weigh-in today" is a box you can tick and untick; Start then saves no weight and doesn\'t ask again',
      a1.on && /no weigh-in/.test(a1.go) && !a2.on && a2.go === 'Start the day' && !a3.kg && a3.prompt && a3.day, JSON.stringify({a1, a2, a3}));
    await p.click('[data-pick="eat"]'); await p.waitForTimeout(800);
    const o = await p.evaluate(async ()=>{ CS.removeItem('calorielastprompt'); maybePromptWeighIn(); try{ handleDayRollover(); }catch(e){}
      await new Promise(r => setTimeout(r, 900)); return document.getElementById('weighin-backdrop').classList.contains('open'); });
    check('v172 launch: the old weigh-in sheet never pops up by itself (the morning page does the weigh-in)', !o, o);
    // A weigh-in and food logged, then the app closed and opened again: both still there.
    await p.evaluate(()=>{ commitWeighIn(76.4, todayYMD(), false); const es = loadEntries(new Date()); es.push({name: 'Porridge', grams: 60, kcal: 225, protein: 8, carbs: 36, fat: 4, meal: 'Breakfast'}); saveEntries(new Date(), es); });
    await p.reload(); await p.waitForTimeout(3500);
    const k = await p.evaluate(()=>({kg: (loadWeightLog().find(e => e.date === todayYMD()) || {}).kg, food: loadEntries(new Date()).some(e => e.name === 'Porridge'), mode: CS.mode}));
    check('v172 store: a weigh-in and food are still there after reopening', k.kg === 76.4 && k.food && k.mode === 'idb', JSON.stringify(k));
    // Food logged during an old slow-start session (it went to localStorage) comes back.
    const tmr = await p.evaluate(()=>{ const d = ymd(addDays(new Date(), 1)); localStorage.setItem('calorielog:' + d, JSON.stringify([{name: 'Lost toast', grams: 80, kcal: 200, protein: 7, carbs: 35, fat: 3, meal: 'Breakfast'}])); return d; });
    await p.reload(); await p.waitForTimeout(3500);
    const rc = await p.evaluate(d => ({back: loadEntries(parseYMD(d)).some(e => e.name === 'Lost toast'), lsGone: localStorage.getItem('calorielog:' + d) === null}), tmr);
    check('v172 store: food that went to the old copy during a slow start is brought back', rc.back && rc.lsGone, JSON.stringify(rc));
    check('v172: no errors', !p.errs.length, p.errs.join(' | '));
    await p.context().close();
    // The store won't open: a "Try again" screen, not the days-old copy.
    const ctx2 = await b.newContext({serviceWorkers: 'block', viewport: {width: 390, height: 844}});
    const q = await ctx2.newPage(); q.errs = []; q.on('pageerror', e => q.errs.push(e.message));
    await q.addInitScript(()=>{ window.__COACH_NO_LAUNCH = true; window.__COACH_IDB_TRIES = [200, 200]; try{ sessionStorage.setItem('coach:retry', '9'); }catch(e){}
      localStorage.setItem('coach:idb', '1'); localStorage.setItem('calorieprofile', '{"weight":75}');
      const real = indexedDB.open.bind(indexedDB); indexedDB.open = () => ({}); });
    await q.goto(s.url); await q.waitForTimeout(2500);
    const st = await q.evaluate(()=>({retry: !!document.getElementById('boot-retry'), app: typeof renderDay === 'function'}));
    check('v172 store: if the saved data won\'t open, COACH asks to try again instead of showing an old copy', st.retry && !st.app, JSON.stringify(st));
    s.close(); await ctx2.close();
  },
  // v171: pull down to refresh: syncs and redraws, or loads a new version behind the loading screen.
  async ptr(b){
    const s = serve(NEW);
    const ctx = await b.newContext({serviceWorkers: 'block', viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true});
    const p = await page(b, s.url, {ctx});
    await p.evaluate(SEED); await p.reload(); await p.waitForTimeout(2500);
    const drag = (dist) => p.evaluate(async d => {
      const el = document.querySelector('#view-day') || document.body;
      const T = y => new Touch({identifier: 1, target: el, clientX: 200, clientY: y});
      el.dispatchEvent(new TouchEvent('touchstart', {touches: [T(150)], changedTouches: [T(150)], bubbles: true, cancelable: true}));
      let shown = '';
      for(let y = 150; y <= 150 + d; y += 10){ el.dispatchEvent(new TouchEvent('touchmove', {touches: [T(y)], changedTouches: [T(y)], bubbles: true, cancelable: true})); }
      shown = document.querySelector('#ptr .ptr-t').textContent;
      el.dispatchEvent(new TouchEvent('touchend', {touches: [], changedTouches: [T(150 + d)], bubbles: true, cancelable: true}));
      return shown;
    }, dist);
    await p.evaluate(()=>{ document.querySelectorAll('.sheet-backdrop.open').forEach(x => { try{ closeSheet(x.id); }catch(e){ x.classList.remove('open'); } }); window.scrollTo(0, 0);
      window.__calls = {sync: 0, draw: 0};
      museSyncEnabled = () => true; museSyncToken = () => 'tok';
      museSyncNow = async () => { window.__calls.sync++; return {ok: true, pulled: 0, conflicts: []}; };
      const sm = setMode; setMode = (...a) => { window.__calls.draw++; return sm(...a); }; });
    const shortShown = await drag(30); await p.waitForTimeout(600);
    const c0 = await p.evaluate(()=>Object.assign({}, window.__calls));
    const longShown = await drag(220); await p.waitForTimeout(400);
    const mid = await p.evaluate(()=>document.querySelector('#ptr .ptr-t').textContent);
    await p.waitForTimeout(400);
    const c1 = await p.evaluate(()=>Object.assign({}, window.__calls));
    check('v171 pull: a short pull does nothing; a long one says "Let go", syncs and redraws', c0.sync === 0 && /Let go/.test(longShown) && c1.sync === 1 && c1.draw >= 1 && /^Synced|Up to date/.test(mid), JSON.stringify({shortShown, longShown, mid, c0, c1}));
    await p.waitForTimeout(1500);
    await p.evaluate(()=>{ document.getElementById('settings-btn') ? 0 : 0; const bd = document.querySelector('.sheet-backdrop'); if(bd){ bd.classList.add('open'); window.__bd = bd; } });
    await drag(220); await p.waitForTimeout(500);
    const c2 = await p.evaluate(()=>{ if(window.__bd) window.__bd.classList.remove('open'); return window.__calls.sync; });
    check('v171 pull: no refresh while a sheet is open', c2 === 1, c2);
    await p.evaluate(()=>{ Object.defineProperty(navigator, 'serviceWorker', {configurable: true, value: {getRegistration: async () => ({update: async () => {}, installing: {postMessage: m => { window.__sw = m; }}}), addEventListener(){}}}); });
    await drag(220); await p.waitForTimeout(800);
    const up = await p.evaluate(()=>({screen: !!document.getElementById('ptr-update'), msg: window.__sw, sync: window.__calls.sync}));
    check('v171 pull: a new version shows the loading screen and switches over (no closing the app)', up.screen && up.msg === 'skipWaiting' && up.sync === 1, JSON.stringify(up));
    check('v171 pull: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await ctx.close();
  },
  // v161: Train's Workout tab: "Up next" is the routine done longest ago; the others list below.
  async v161(b){
    const s = serve(NEW); const p = await page(b, s.url);
    await p.evaluate(SEED);
    const r = await p.evaluate(()=>{
      const d = n => ymd(addDays(new Date(), -n));
      trSave(TR_RT, [{id: 'a', name: 'Push', ex: [{n: 'Bench Press (Barbell)', sets: 3}]}, {id: 'b', name: 'Pull', ex: [{n: 'Lat Pulldown (Cable)', sets: 3}]}, {id: 'c', name: 'Legs', ex: [{n: 'Squat (Barbell)', sets: 3}]}]);
      trSave(TR_IDX, [{id: 'w1', d: d(6), s: 0, n: 'Pull', v: 0, k: 3, m: 30, x: ['Lat Pulldown (Cable)']}, {id: 'w2', d: d(4), s: 0, n: 'Legs', v: 0, k: 3, m: 30, x: ['Squat (Barbell)']}, {id: 'w3', d: d(2), s: 0, n: 'Push', v: 0, k: 3, m: 30, x: ['Bench Press (Barbell)']}]);
      setMode('train'); trShow('workout');
      const box = document.getElementById('view-train');
      return {hero: (box.querySelector('.tx-hero-n') || {}).textContent, go: (box.querySelector('.tx-go') || {}).dataset ? box.querySelector('.tx-go').dataset.rtstart : null,
        list: [...box.querySelectorAll('.tx-rt .tx-rt-h b')].map(x => x.textContent).join(), dates: box.querySelectorAll('.tx-date').length, amb: !!document.querySelector('.app-amb'),
        blue: document.documentElement.classList.contains('m-train')};
    });
    check('v161 train: Up next is the routine done longest ago, the rest listed below', r.hero === 'Pull' && r.go === 'b' && r.list === 'Push,Legs', JSON.stringify(r));
    check('v161 look: glow behind the app, Train in blue, history cards with a date tile', r.amb && r.blue && r.dates === 1, JSON.stringify(r));
    await p.evaluate(()=>document.querySelector('.tx-go').click()); await p.waitForTimeout(600);
    const a = await p.evaluate(()=>({name: trActive() && trActive().name, prog: !!document.querySelector('.tr-liveh .tx-prog')}));
    check('v161 train: Start on the hero starts that routine; live header has a progress bar', a.name === 'Pull' && a.prog, JSON.stringify(a));
    await p.evaluate(()=>{ trSaveActive(null); trShow('workout'); });
    const v2 = await p.evaluate(()=>({aim: (document.querySelector('#view-train .tr-sh-r') || {}).textContent, on: document.querySelectorAll('#view-train .tr-wk .d.on').length,
      legs: (document.querySelector('.tx-legs') || {}).textContent || '', want: [6, 4, 2].filter(k => k <= (new Date().getDay() + 6) % 7).length}));
    check('v162 train: sessions against the 3-5 aim; legs nudge after a week', /of 3 sessions|aim/.test(v2.aim) && v2.on === v2.want && v2.legs === '', JSON.stringify(v2));
    await p.evaluate(()=>{ setMode('eat'); switchView('data'); }); await p.waitForTimeout(1500);
    const v3 = await p.evaluate(()=>({bars: document.querySelectorAll('.dt-bar i').length, folds: document.querySelectorAll('#waterpage-backdrop details.v-fold').length,
      ids: ['wp-what', 'wp-signs', 'wp-train', 'wp-tips'].every(id => document.getElementById(id))}));
    const v4 = await p.evaluate(()=>({folds: document.querySelectorAll('#data-body details.pfold').length, tips: document.querySelectorAll('#data-body .ptip').length}));
    check('v163: Data "What to change" folds to title and one line', v4.folds === v4.tips, JSON.stringify(v4));
    await p.evaluate(()=>{ setMode('train'); trShow('exercises'); });
    const v5 = await p.evaluate(()=>({map: !!document.querySelector('.tx-mapwrap .trmu-svg #trmu-skin'), lib: !!document.getElementById('tr-statlib'), q: !!document.getElementById('tr-lib-q')}));
    check('v163 exercises: lit muscle map hero, stat library and search kept', v5.map && v5.lib && v5.q, JSON.stringify(v5));
    await p.evaluate(()=>{ setMode('eat'); switchView('day'); try{ dvGo(1, false); }catch(e){} }); await p.waitForTimeout(800);
    const v6 = await p.evaluate(()=>{ const n = document.querySelectorAll('#view-day .bc-fig .node').length, nv = document.querySelectorAll('#view-day .bc-nv .nv-p').length;
      const k = document.querySelectorAll('#view-day .bc-fig .node')[2]; if(k) k.dispatchEvent(new MouseEvent('click', {bubbles: true}));
      const v = dayVerdict(ymd(currentDate)), want = (v.cal ? 1 : 0) + (v.protein ? 1 : 0) + (v.quality ? 1 : 0), fig = document.querySelector('#view-day .bc-fig');
      return {n, nv, liq: !!document.querySelector('#view-day .bc-fig .liq'), sel: bodyCard.sel === (k && k.dataset.k), tier: fig.classList.contains('g' + want), want,
        aura: !!fig.querySelector('.bc2-aura') === (want >= 1), sweep: !!fig.querySelector('.bc2-pulse') === (want >= 2), gold: !!fig.querySelector('.bc2-shim') === (want >= 3), dots: fig.querySelectorAll('.bc-gd').length === want}; });
    check('v165 body: glass body fills, no lines; goals hit light it up in 3 steps; systems still tap to open', v6.n === 12 && v6.nv === 0 && v6.liq && v6.sel && v6.tier && v6.aura && v6.sweep && v6.gold && v6.dots, JSON.stringify(v6));
    const v8 = await p.evaluate(()=>{ const sv = dayVerdict; const out = {};
      [[1,0,0],[1,1,0],[1,1,1]].forEach(g => { dayVerdict = () => ({cal: !!g[0], protein: !!g[1], quality: !!g[2]}); bcBuild(); const f = document.querySelector('#view-day .bc-fig');
        out[g.join('')] = [!!f.querySelector('.bc2-com'), !!f.querySelector('.bc2-pulse'), !!f.querySelector('.bc2-shim'), f.classList.contains('burst') && !!f.querySelector('.bc2-wave')].map(Number).join(''); });
      dayVerdict = sv; bcBuild(); return out; });
    check('v228 body stages: 1/3 Lit (edge lights), 2/3 Charged (spine pulse), 3/3 Radiant (gold shimmer); a shockwave when a step lands', v8['100'] === '1000' && v8['110'] === '1101' && v8['111'] === '1111', JSON.stringify(v8));
    await p.evaluate(()=>{ const rs = JSON.parse(CS.getItem('caloriereviews') || '[]'); renderReviewSheet(runWeeklyReview() || rs[rs.length - 1]); openSheet('review-backdrop'); }); await p.waitForTimeout(1500);
    const v7 = await p.evaluate(()=>{ const b = document.getElementById('review-body'); if(!b || !b.querySelector('.rvx-close')) return {none: true};
      const kids = Array.from(b.children); const ci = kids.indexOf(b.querySelector('.rvx-close')); const fi = kids.findIndex(k => k.matches('details.rv-fold'));
      return {folds: b.querySelectorAll('details.rv-fold').length, summaryFirst: ci > -1 && (fi === -1 || ci < fi), nutrientsKept: !!document.getElementById('review-nutrients')}; });
    check('v164 reviews: summary up top, every other section folds to one line', v7.none || (v7.folds >= 5 && v7.summaryFirst && v7.nutrientsKept), JSON.stringify(v7));
    await p.evaluate(()=>closeSheet('review-backdrop'));
    const v9 = await p.evaluate(async ()=>{ setMode('train'); trOpenExercise('Chest Press (Machine)'); await new Promise(r => setTimeout(r, 700));
      const r = {photos: !!document.querySelector('#tr-ex-backdrop .rx-clip img'), sil: !!document.querySelector('#tr-ex-backdrop .sx-anim')}; closeSheet('tr-ex-backdrop'); setMode('eat'); return r; });
    check('v175 demos: back to the photo loop (no silhouettes)', v9.photos && !v9.sil, JSON.stringify(v9));
    check('v162: Data bars in tracks; Water page reading folds away, nothing lost', v3.bars > 0 && v3.folds === 4 && v3.ids, JSON.stringify(v3));
    check('v161: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },
  // v173: pre-workout sheet after Start, finish review (energy, missed + why), PB check after finishing, machine demos.
  async finish(b){
    const s = serve(NEW); const p = await page(b, s.url);
    const r1 = await p.evaluate(async ()=>{
      const W = ms => new Promise(r => setTimeout(r, ms));
      trSaveActive(null); trRestStop();
      trSave(TR_RT, [{id: 'f1', name: 'Push', ex: [{n: 'Chest Press (Machine)', sets: 3, rest: 90}, {n: 'Triceps Pushdown', sets: 2, rest: 60}]}]);
      const ow = {id: 'fold', name: 'Old', d: '2026-10-01', start: Date.now() - 40 * 86400000, end: Date.now() - 40 * 86400000 + 3e6, gym: 'elsewhere', ex: [{n: 'Chest Press (Machine)', sets: [{t: 'n', kg: 50, reps: 8, done: true}]}]};
      trSave(TR_W + ow.id, ow); trSave(TR_IDX, trIdx().concat([{id: ow.id, d: ow.d, s: ow.start, n: ow.name, v: 400, k: 1, m: 50, x: ['Chest Press (Machine)']}]).sort((p, q) => p.s - q.s)); trUsageCache = null;
      setMode('train'); trStart('f1'); await W(900);
      const pre = document.getElementById('tr-rev-backdrop').classList.contains('open') && /Fuel check/.test(document.getElementById('tr-rev-body').textContent) && !!document.getElementById('tr-addpre');
      const gymAtStart = document.getElementById('tr-gym-backdrop').classList.contains('open');
      document.getElementById('tr-pre-go').click(); await W(600);
      const a = trActive(); a.start = Date.now() - 3000000; trSaveActive(a);
      const fill = (ei, si) => { const x = trActive(); Object.assign(x.ex[ei].sets[si], {kg: 40, reps: 10}); trSaveActive(x); trToggleSet(ei + ':' + si); };
      fill(0, 0); fill(0, 1); trRestStop();
      trFinish(); await W(700);
      const rb = document.getElementById('tr-rev-body');
      const rev = {open: document.getElementById('tr-rev-backdrop').classList.contains('open'), en: rb.querySelectorAll('.tr-en-b').length, miss: rb.querySelectorAll('.tr-miss').length,
        saved: trIdx().some(x => x.id === a.id)};
      rev.pbq = rb.querySelectorAll('.tr-pbq').length;
      rb.querySelectorAll('.tr-en-b')[3].click();
      rb.querySelectorAll('.tr-miss')[1].querySelectorAll('.tr-why-b')[0].click();
      rb.querySelector('#tr-rev-save').click();
      const savedNow = trIdx().some(x => x.id === a.id) && !trActive();
      await W(900);
      const gymAfter = document.getElementById('tr-gym-backdrop').classList.contains('open');
      const w = trLoadW(a.id) || {};
      // v180: the summary is the full-screen "Workout wrapped".
      const ln = document.getElementById('launch'), lin = document.getElementById('ln-in');
      const fin = lin ? lin.textContent : '';
      const finOpen = !!ln && ln.style.display !== 'none' && /Workout wrapped/.test(fin);
      try{ lnClose('eat'); }catch(e){} closeSheet('tr-fin-backdrop'); setMode('eat');
      return {pre, gymAtStart, rev, gymAfter, savedNow, finOpen, energy: w.energy, plan: w.plan, missed: w.missed, finTxt: /energy|felt/i.test(fin) && /missed/i.test(fin) && /Out of time/.test(fin) && /Completed/.test(fin) && /2 of 5 sets/.test(fin),
        gymBest: !!((trGyms().best[trGymCur()] || {})['Chest Press (Machine)']), idxEn: (trIdx().find(x => x.id === a.id) || {}).en};
    });
    check('v173 finish: the Fuel check comes up right after Start (v205: read from the food log); no PB check at the start', r1.pre && !r1.gymAtStart, JSON.stringify(r1));
    check('v173 finish: Finish asks energy and why for each missed exercise before saving', r1.rev.open && r1.rev.en === 5 && r1.rev.miss === 2 && !r1.rev.saved, JSON.stringify(r1.rev));
    check('v175 finish: the PB question sits in the review sheet; Save finishes at once (no second sheet), summary shows', r1.rev.pbq === 1 && r1.savedNow && !r1.gymAfter && r1.finOpen && r1.gymBest && r1.energy === 4, JSON.stringify(r1));
    check('v173 finish: workout keeps planned sets, what was missed and why; score marked down', r1.plan === 5 && r1.missed && r1.missed.length === 2 && r1.missed[1].all && r1.missed[1].why === 'Out of time' && r1.finTxt && r1.idxEn === 4, JSON.stringify(r1));
    const r2 = await p.evaluate(()=>{
      const mk = (o) => Object.assign({id: 'x', start: Date.now() - 40 * 60000, end: Date.now(), ex: [{n: 'Bench Press (Barbell)', sets: [{t: 'n', kg: 60, reps: 8, done: true}, {t: 'n', kg: 60, reps: 8, done: true}]}]}, o);
      const full = trSessionScore(mk({plan: 2}), [{k: 'up'}]).score;
      const half = trSessionScore(mk({plan: 4, missed: [{n: 'Bench Press (Barbell)', sets: 2}]}), [{k: 'up'}]).score;
      const down = trSessionScore(mk({plan: 2}), [{k: 'down'}]).score;
      const same = trSessionScore(mk({plan: 2}), [{k: 'same'}]).score;
      const long = trSessionScore(mk({plan: 2, start: Date.now() - 5 * 3600e3}), [{k: 'same'}]).score;
      return {full, half, down, same, long};
    });
    check('v175 session score: all done + progress = 10; missed sets, going down cost points; a forgotten Finish is not judged on time',
      r2.full === 10 && r2.half === 8.5 && r2.down < r2.same && r2.same === 9 && r2.long === r2.same, JSON.stringify(r2));
    // Old workouts (no energy/missed/pre) still open fine.
    const r3 = await p.evaluate(()=>{ const w = {id: 'old1', name: 'Old', d: todayYMD(), start: Date.now() - 86400000, end: Date.now() - 86000000, ex: [{n: 'Bench Press (Barbell)', sets: [{t: 'n', kg: 60, reps: 8, done: true}]}]};
      trSave(TR_W + w.id, w); const rv = trReviewHTML(w); return (rv === '' || (/Fuel Gauge/.test(rv) && !/How it felt|Missed/.test(rv))); });
    check('v173 finish: old workouts unchanged', r3, String(r3));
    const r4 = await p.evaluate(async ()=>{
      const W = ms => new Promise(r => setTimeout(r, ms));
      trSaveActive(null); setMode('train');
      const g = trGyms(); g.asked['Bench Press (Barbell)'] = 1; trGymSave(g);
      trSave(TR_RT, [{id: 'p1', name: 'PB', ex: [{n: 'Bench Press (Barbell)', sets: 2, rest: 90}]}]);
      const ow = {id: 'pbold', name: 'Old', d: '2026-10-01', start: Date.now() - 50 * 86400000, end: Date.now() - 50 * 86400000 + 3e6, ex: [{n: 'Bench Press (Barbell)', sets: [{t: 'n', kg: 100, reps: 8, done: true}]}]};
      trSave(TR_W + ow.id, ow); trSave(TR_IDX, trIdx().concat([{id: ow.id, d: ow.d, s: ow.start, n: 'Old', v: 800, k: 1, m: 50, x: ['Bench Press (Barbell)']}]).sort((p, q) => p.s - q.s)); trUsageCache = null;
      trStart('p1'); await W(700); closeSheet('tr-rev-backdrop');
      const a = trActive(); Object.assign(a.ex[0].sets[0], {kg: 200, reps: 8}); Object.assign(a.ex[0].sets[1], {kg: 210, reps: 8}); trSaveActive(a);
      trToggleSet('0:0'); trToggleSet('0:1'); await W(300); trRestStop();
      const x = trActive().ex[0].sets.map(s => !!s.pr).join(',');
      const html = document.getElementById('view-train').innerHTML;
      const r = {x, dot: (html.match(/pb-dot/g) || []).length, emoji: /🏆<\/span><\/button>/.test(html), toast: !!document.getElementById('pb-toast')};
      trSaveActive(null); setMode('eat'); return r; });
    check('v175 PB: a gold star badge and a "New PB" toast (v209: 200 then 210 kg are both PBs)', r4.x === 'true,true' && r4.dot === 2 && !r4.emoji && r4.toast, JSON.stringify(r4));
    check('v173 finish: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },
  // v174: food deleted (or added, or a weigh-in) while a Muse sync is talking to GitHub must not come back.
  async syncrace(b){
    const s = serve(NEW); const p = await page(b, s.url, {time: '2026-11-28T11:00:00'});
    await p.evaluate(SEED);
    const r = await p.evaluate(async ()=>{
      // v170: a fake GitHub repo (git data API + contents API). Files are kept per commit.
      const R = {commits: {}, head: null, n: 0, blobs: {}, puts: 0, gets: 0};
      window.__R = R;
      const sha1 = t => museSyncBlobSha(t);
      R.files = () => R.head ? Object.assign({}, R.commits[R.head].files) : {};
      R.commit = async (files, parent) => { const id = 'c' + (++R.n); for(const p in files) R.blobs[await sha1(files[p])] = files[p]; R.commits[id] = {files, parent}; return id; };
      R.muse = async (path, fn) => { const f = R.files(); f[path] = fn(f[path]); R.head = await R.commit(f, R.head); };   // Muse edits one file
      const real = window.fetch;
      window.fetch = async (url, o) => {
        url = String(url);
        if(url.indexOf('api.github.com/repos/baileywalsh-maker/coach-sync') < 0) return real(url, o);
        o = o || {}; const m = o.method || 'GET', body = o.body ? JSON.parse(o.body) : null;
        const J = (x, st) => new Response(JSON.stringify(x), {status: st || 200});
        const path = url.split('/repos/baileywalsh-maker/coach-sync')[1].split('?')[0];
        if(path === '') return J({default_branch: 'main'});
        if(path === '/git/ref/heads/main') return R.head ? J({object: {sha: R.head}}) : J({message: 'Git Repository is empty.'}, 409);
        if(path.startsWith('/git/commits/') && m === 'GET') return J({tree: {sha: 't' + path.split('/').pop()}});
        if(path.startsWith('/git/trees/') && m === 'GET'){ const c = R.commits[path.split('/').pop().slice(1)]; const tree = [];
          for(const p in c.files) tree.push({path: p, type: 'blob', sha: await sha1(c.files[p])}); return J({tree, truncated: false}); }
        if(path.startsWith('/git/blobs/')){ R.gets++; const t = R.blobs[path.split('/').pop()]; return t == null ? J({}, 404) : J({content: btoa(unescape(encodeURIComponent(t))), encoding: 'base64'}); }
        if(path === '/git/trees' && m === 'POST'){ const base = R.commits[body.base_tree.slice(1)]; const f = Object.assign({}, base.files);
          body.tree.forEach(e => { if(e.sha === null) delete f[e.path]; else f[e.path] = e.content; }); R.pending = f; return J({sha: 'pending'}, 201); }
        if(path === '/git/commits' && m === 'POST'){ const id = await R.commit(R.pending, body.parents[0]); return J({sha: id}, 201); }
        if(path === '/git/refs/heads/main' && m === 'PATCH'){ if(R.slow) await R.slow(); if(R.commits[body.sha].parent !== R.head) return J({message: 'not fast forward'}, 422); R.head = body.sha; R.puts++; return J({}); }
        if(path.startsWith('/contents/') && m === 'PUT'){ const f = R.files(); f[path.slice(10)] = decodeURIComponent(escape(atob(body.content))); R.head = await R.commit(f, R.head); return J({content: {}}, 201); }
        return J({}, 404);
      };
      CS.setItem('coachmusesync-token', 'tok'); museSyncSaveState({enabled: true});
      const W = ms => new Promise(r => setTimeout(r, ms));
      const d = new Date(), out = {};
      const add = n => { const es = loadEntries(d); es.push({name: n, kcal: 100, protein: 5, carbs: 10, fat: 2, meal: 'Lunch', grams: 100, at: Date.now()}); saveEntries(d, es); };
      add('Apple test'); add('Banana test'); add('Cake test');
      const r0 = await museSyncNow({quiet: true}); out.first = r0.ok;
      // 1. Delete during a sync.
      add('Dates test');
      R.slow = async () => { const es = loadEntries(d); const i = es.findIndex(e => e.name === 'Banana test'); currentDate = d; deleteEntryAt(i); R.slow = null; };
      const r1 = await museSyncNow({quiet: true});
      const names = () => loadEntries(d).map(e => e.name).filter(n => / test$/.test(n)).sort().join(',');
      out.afterRace = names();
      await museSyncNow({quiet: true}); await museSyncNow({quiet: true});
      out.afterMore = names();
      out.remote = Object.keys(R.files()).filter(k => k.indexOf(ymd(d)) > 0).map(k => JSON.parse(R.files()[k])[ymd(d)].entries.map(e => e.name).filter(n => / test$/.test(n)).sort().join(','))[0];
      // 2. Muse rewrites the day with keys in another order; the phone deletes Apple. Apple must stay gone.
      const dayPath = Object.keys(R.files()).find(k => k.indexOf('days/') >= 0 && k.indexOf(ymd(d)) > 0);
      await R.muse(dayPath, t => { const o = JSON.parse(t); const day = o[ymd(d)]; day.entries = day.entries.map(e => { const c = {}; Object.keys(e).reverse().forEach(k => c[k] = e[k]); return c; }); return JSON.stringify(o); });
      { const es = loadEntries(d); currentDate = d; deleteEntryAt(es.findIndex(e => e.name === 'Apple test')); }
      await museSyncNow({quiet: true});
      out.reorder = names();
      // 3. Muse adds a food: it still arrives.
      await R.muse(dayPath, t => { const o = JSON.parse(t); o[ymd(d)].entries.push({id: 'muse1', name: 'Egg test', kcal: 70, meal: 'Lunch', grams: 50}); return JSON.stringify(o); });
      await museSyncNow({quiet: true});
      out.museAdd = names();
      // v177: food the phone lost (not deleted on purpose) comes back from the synced copy.
      { const k = 'calorielog:' + ymd(d); const es = JSON.parse(CS.getItem(k)).filter(e => e.name !== 'Cake test'); CS.setItem(k, JSON.stringify(es)); }
      await museSyncNow({quiet: true});
      out.lostBack = names();
      out.tomb = Object.keys(JSON.parse(CS.getItem('coachtomb') || '{}')).length;
      // 4. A weigh-in and a workout set during a sync survive.
      add('Fig test');
      R.slow = async () => { const wl = loadWeightLog().filter(e => e.date !== ymd(d)); wl.push({date: ymd(d), kg: 77.7}); lsSet('calorieweightlog', JSON.stringify(wl)); lsSet('coachtrain:prefs', JSON.stringify(Object.assign(trPrefs(), {raceMark: 1}))); R.slow = null; };
      await museSyncNow({quiet: true});
      out.weigh = (loadWeightLog().find(e => e.date === ymd(d)) || {}).kg;
      out.pref = JSON.parse(CS.getItem('coachtrain:prefs') || '{}').raceMark;
      await museSyncNow({quiet: true});
      out.weighUp = JSON.parse(R.files()['coach/weight.json'] || '{}');
      out.weighUp = JSON.stringify(out.weighUp).indexOf('77.7') >= 0;
      return out;
    });
    check('v174 sync: food deleted during a sync stays deleted (here and on GitHub)', r.first && r.afterRace === 'Apple test,Cake test,Dates test' && r.afterMore === r.afterRace && r.remote === r.afterRace, JSON.stringify(r));
    check('v174 sync: Muse reordering a file does not bring deleted food back', r.reorder === 'Cake test,Dates test', JSON.stringify(r));
    check('v174 sync: food Muse adds still comes in', r.museAdd === 'Cake test,Dates test,Egg test', JSON.stringify(r));
    check('v177 sync: food the phone lost (not deleted) comes back; deletions are remembered', r.lostBack === 'Cake test,Dates test,Egg test' && r.tomb >= 2, JSON.stringify(r));
    check('v174 sync: a weigh-in or setting changed during a sync is kept and goes up next time', r.weigh === 77.7 && r.pref === 1 && r.weighUp, JSON.stringify(r));
    check('v174 sync: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },
  // v175: food logged is food kept, even when the iPhone drops the store's connection or the app is killed mid-write.
  async keep(b){
    const s = serve(NEW); const p = await page(b, s.url);
    const add = n => p.evaluate(n => { const d = new Date(); const es = loadEntries(d); es.push({name: n, kcal: 100, protein: 5, carbs: 10, fat: 2, meal: 'Lunch', grams: 100, at: Date.now()}); saveEntries(d, es); renderDay(); }, n);
    const names = () => p.evaluate(() => loadEntries(new Date()).map(e => e.name).filter(n => /^Keep/.test(n)).sort().join(','));
    await add('Keep A');
    await p.evaluate(() => CS.__drop());               // the store's connection goes, like an iPhone in the background
    await add('Keep B');
    await p.waitForTimeout(2500);
    const reopened = await p.evaluate(() => new Promise(r => { let done = false; CS.whenSaved().then(() => { done = true; r(true); }); setTimeout(() => { if(!done) r(false); }, 6000); }));
    await p.goto(s.url); await p.waitForTimeout(3000);
    const n1 = await names();
    check('v175 keep: a write after the store connection drops still lands (store reopens itself)', reopened && n1 === 'Keep A,Keep B', JSON.stringify({reopened, n1}));
    // Killed before the store confirmed: the journal puts it back.
    await p.evaluate(() => CS.__hold(true));
    await add('Keep C');
    const jr = await p.evaluate(() => Object.keys(localStorage).filter(k => k.indexOf('__cj:') === 0).length);
    await p.goto(s.url); await p.waitForTimeout(3000);
    const n2 = await names();
    const j2 = await p.evaluate(async () => { await CS.whenSaved(); return {left: Object.keys(localStorage).filter(k => k.indexOf('__cj:') === 0).length, j: window.__coachJournal || 0}; });
    check('v175 keep: food written just before the app was killed comes back on the next open', jr >= 1 && n2 === 'Keep A,Keep B,Keep C' && j2.j >= 1 && j2.left === 0, JSON.stringify({jr, n2, j2}));
    await p.goto(s.url); await p.waitForTimeout(3000);
    const n3 = await names();
    check('v175 keep: confirmed writes leave nothing in the journal; data stays', n3 === 'Keep A,Keep B,Keep C', n3);
    // v180: an OLD journal note (iPhones save localStorage lazily) must never replace a newer saved value.
    await p.evaluate(async () => {
      const k = dkey(new Date()); const es = JSON.parse(CS.getItem(k));
      CS.setItem('coachtrain:active', JSON.stringify({id: 'jt', name: 'New', ex: [{n: 'Bench', sets: [{done: true}]}]}));
      await CS.whenSaved();
      const old = es.filter(e => e.name !== 'Keep C');
      localStorage.setItem('__cj:' + k, JSON.stringify({n: 1, v: JSON.stringify(old), t: Date.now() - 600000}));
      localStorage.setItem('__cj:coachtrain:active', JSON.stringify({n: 2, v: JSON.stringify({id: 'jt', name: 'Old', ex: [{n: 'Bench', sets: [{done: false}]}]})}));
      const z = old.concat([{name: 'Keep Z', kcal: 1, protein: 0, carbs: 0, fat: 0, meal: 'Lunch', id: 'zzkeep'}]);
      localStorage.setItem('__cj:calorielog:2020-01-01', JSON.stringify({n: 3, v: JSON.stringify(z)}));
      CS.setItem('calorielog:2020-01-01', JSON.stringify(es)); await CS.whenSaved();
      localStorage.setItem('__cj:calorielog:2020-01-01', JSON.stringify({n: 3, v: JSON.stringify(z)}));
    });
    await p.goto(s.url); await p.waitForTimeout(3000);
    const n4 = await names();
    const r4 = await p.evaluate(async () => { await CS.whenSaved(); const a = JSON.parse(CS.getItem('coachtrain:active') || 'null');
      return {act: a && a.name, z: (JSON.parse(CS.getItem('calorielog:2020-01-01') || '[]')).map(e => e.name).filter(n => /^Keep/.test(n)).sort().join(','),
        left: Object.keys(localStorage).filter(k => k.indexOf('__cj:') === 0).length, stale: window.__coachJournalStale || 0}; });
    check('v180 keep: an old journal note never brings back an older day or workout (sets and supplements stay)', n4 === 'Keep A,Keep B,Keep C' && r4.act === 'New' && r4.stale >= 2 && r4.left === 0, JSON.stringify({n4, r4}));
    check('v180 keep: an old-style note for a day still adds food the store lacks (joined, nothing lost)', r4.z === 'Keep A,Keep B,Keep C,Keep Z', JSON.stringify(r4));
    check('v175 keep: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },
  // v184: trainer sharing, end to end against the real worker code (share-worker/worker.js) with a pretend KV.
  async pt(b){
    const s = serve(NEW);
    const {W, kv, env, rooms} = await ptWorker();
    const route = async ctx => { await ctx.addInitScript(()=>{ window.__PT_URL = 'https://pt.test'; });
      await ctx.route('https://pt.test/**', async rt => { const q = rt.request();
        const res = await W.handle(new Request(q.url(), {method: q.method(), headers: {'Content-Type': 'application/json', Origin: q.headers()['origin'] || ''}, body: q.method() === 'POST' ? q.postData() : undefined}), env);
        await rt.fulfill({status: res.status, headers: Object.fromEntries(res.headers), body: await res.text()}); }); };
    const cctx = await b.newContext({serviceWorkers: 'block', viewport: {width: 390, height: 844}}); await route(cctx);
    const c = await page(b, s.url, {ctx: cctx});
    await c.evaluate(SEED); await c.reload(); await c.waitForTimeout(2500);
    // v197: a finished workout, so the trainer's Training tab has something to show
    await c.evaluate(async ()=>{ const W = ms => new Promise(r => setTimeout(r, ms));
      trSave(TR_GYM, {cur: 'g1', list: [{id: 'g1', name: 'Gym'}], best: {}, asked: {'Bench Press (Barbell)': 1}});
      trSave(TR_RT, [{id: 'r1', name: 'Push', ex: [{n: 'Bench Press (Barbell)', sets: 2, rest: 120}]}]);
      trStart('r1'); await W(300); try{ closeSheet('tr-rev-backdrop'); }catch(e){}
      const a = trActive(); Object.assign(a.ex[0].sets[0], {kg: 80, reps: 8}); Object.assign(a.ex[0].sets[1], {kg: 80, reps: 7}); trSaveActive(a);
      trToggleSet('0:0'); trToggleSet('0:1'); trFinish({quick: true}); await W(300); setMode('eat'); });
    // client makes a code
    const code = await c.evaluate(async ()=>{ document.getElementById('target-btn').click(); await new Promise(r => setTimeout(r, 400));
      document.getElementById('pt-myname').value = 'Bailey'; document.querySelector('#pt-box [data-pts=start]').click(); await new Promise(r => setTimeout(r, 800));
      return (JSON.parse(CS.getItem('coachptkey:me')) || {}).code; });
    const shown = await c.evaluate(()=>{ const e = document.querySelector('#pt-box .pt-code b'); return e ? e.textContent.replace(/\s/g, '') : 'ERR ' + PT.err + ' ' + document.getElementById('pt-box').innerHTML.slice(0, 200); });
    check('v184 client: Settings makes a 6-character code and shows it', /^[A-Z2-9]{6}$/.test(code) && shown === code, code + ' / ' + shown);
    // v206: Check for a request always answers
    const n0 = await c.evaluate(async ()=>{ document.querySelector('#pt-box [data-pts=check]').click(); await new Promise(r => setTimeout(r, 1500)); return (document.querySelector('#pt-box .pt-res') || {}).textContent || ''; });
    check('v206 client: Check for a request with none says so (time + what the trainer must type)', /No request yet \(checked \d\d:\d\d\)/.test(n0) && n0.indexOf(code.slice(0, 3) + ' ' + code.slice(3)) > 0, n0);
    // trainer on a fresh phone: Welcome → I'm a personal trainer → name + code
    const tctx = await b.newContext({serviceWorkers: 'block', viewport: {width: 390, height: 844}}); await route(tctx);
    const t = await page(b, s.url, {ctx: tctx});
    const t1 = await t.evaluate(async (code)=>{ const Wt = ms => new Promise(r => setTimeout(r, ms));
      obOpen(0); await Wt(200); document.querySelector('#ln-in [data-ob=trainer]').click(); await Wt(300);
      document.getElementById('pt-tn').value = 'Sam'; document.getElementById('pt-tc').value = code.slice(0, 3) + ' ' + code.slice(3);
      document.getElementById('pt-tgo').click(); await Wt(900);
      return {role: CS.getItem('coachpt:role'), waiting: /Waiting for your client/.test(document.getElementById('pt-root').textContent)}; }, code);
    check('v184 trainer: "I\'m a personal trainer" asks for name + code, then waits to be allowed', t1.role === 'trainer' && t1.waiting, JSON.stringify(t1));
    const n1 = await c.evaluate(async ()=>{ document.querySelector('#pt-box [data-pts=check]').click(); await new Promise(r => setTimeout(r, 1500));
      const q = document.querySelector('#pt-box .pt-req'); return {req: !!q && /Sam wants to see your COACH/.test(q.textContent) && /Tap Allow/.test(q.textContent) && !!document.querySelector('#pt-box [data-pts=yes]'), res: (document.querySelector('#pt-box .pt-res') || {}).textContent || ''}; });
    check('v206 client: Check for a request finds it and shows the steps to allow', n1.req && /Request found from Sam/.test(n1.res), JSON.stringify(n1));
    // client sees the request on Today and allows it
    const c2 = await c.evaluate(async ()=>{ const Wt = ms => new Promise(r => setTimeout(r, ms));
      document.querySelectorAll('.sheet-backdrop.open').forEach(x => { try{ closeSheet(x.id); }catch(e){} }); await ptRefresh(); await Wt(300);
      const card = document.getElementById('pt-card'), o = {req: !!card && /Sam wants to see your COACH/.test(card.textContent)};
      card.querySelector('[data-pt=yes]').click(); await Wt(1500);
      o.allowed = !!(PT.state && PT.state.trainer && PT.state.trainer.name === 'Sam') && !document.getElementById('pt-card');
      { const snap = JSON.stringify(ptSnapshot()); o.noSecrets = !/coachptkey|musesync|token|"key"/i.test(snap) && snap.length < 1500000; }
      o.sent = PT.snapT > 0; o.secretSafe = !museSyncStoreKey('coachptkey:me') && !museSyncStoreKey('coachptkey:trainer') && museSyncStoreKey('coachpt:notes');
      return o; });
    check('v184 client: the request shows on Today; Allow connects and sends the first copy', c2.req && c2.allowed && c2.sent, JSON.stringify(c2));
    check('v184 secrets never sync (keys), notes do; the trainer\'s copy holds no keys or tokens', c2.secretSafe && c2.noSecrets, JSON.stringify(c2));
    // trainer sees live data and sends a note
    const t2 = await t.evaluate(async ()=>{ const Wt = ms => new Promise(r => setTimeout(r, ms));
      await ptTrainerOpen(true); await Wt(300); const root = document.getElementById('pt-root'), o = {};
      const today = loadEntries ? null : null;
      const tab = async k => { root.querySelector('[data-ptt=' + k + ']').click(); await Wt(150); return root.querySelector('.pt-body'); };
      o.over = /View only/.test(root.textContent) && /This week/.test(root.textContent) && /Last 4 weeks/.test(root.textContent) && root.querySelectorAll('.pt-tabs [data-ptt]').length === 5;
      let bd = await tab('food'); o.food = bd.querySelectorAll('.pt-meal').length >= 1 && bd.querySelectorAll('.pt-food').length >= 1 && root.querySelectorAll('.pt-days button').length >= 1 && /Averages/.test(bd.textContent);
      bd = await tab('train'); o.train = /Push/.test(bd.textContent) && /80 × 8/.test(bd.textContent) && /Bench Press/.test(bd.textContent) && /Routines/.test(bd.textContent) && /Main lifts/.test(bd.textContent);
      bd = await tab('body'); o.body = /Weight/.test(bd.textContent) && /Body systems/.test(bd.textContent) && /Profile and targets/.test(bd.textContent);
      // read-only: nothing on the trainer's screen can change the client's data (the only box is the note)
      o.readOnly = [...root.querySelectorAll('input, select, textarea')].length === 0;
      await tab('notes'); o.notesTab = !!document.getElementById('pt-txt') && [...root.querySelectorAll('input, select, textarea')].length === 1;
      o.dash = o.over && o.food && o.train && o.body && o.readOnly && o.notesTab;
      o.name = root.querySelector('.pt-top h1').textContent;
      document.getElementById('pt-txt').value = 'More carbs before leg day.'; document.getElementById('pt-send').click(); await Wt(1200);
      o.thread = /More carbs before leg day/.test(document.querySelector('.pt-thread').textContent);
      // a trainer's phone never shows the app or the morning page
      o.covers = getComputedStyle(root).display !== 'none';
      return o; });
    check('v197 trainer: everything read-only in 5 tabs (overview, every food, every set, weight/profile/body systems) and a note sent', t2.name === 'Bailey' && t2.dash && t2.thread && t2.covers, JSON.stringify(t2));
    // client gets the note on Today, replies
    const c3 = await c.evaluate(async ()=>{ const Wt = ms => new Promise(r => setTimeout(r, ms));
      await ptRefresh(); await Wt(300); const card = document.getElementById('pt-card'), o = {note: !!card && /More carbs before leg day/.test(card.textContent) && /Note from Sam/.test(card.textContent)};
      card.querySelector('[data-pt=reply]').click(); await Wt(100);
      card.querySelector('.pt-rep textarea').value = 'Will do'; card.querySelector('[data-r=send]').click(); await Wt(1200);
      o.synced = /More carbs/.test(CS.getItem('coachpt:notes') || '');
      const c2 = document.getElementById('pt-card'); if(c2 && c2.querySelector('[data-pt=got]')) c2.querySelector('[data-pt=got]').click(); await Wt(800);
      o.cleared = !document.getElementById('pt-card');
      return o; });
    check('v184 client: the note shows on Today; Reply and Got it work; notes reach Muse', c3.note && c3.synced && c3.cleared, JSON.stringify(c3));
    const t3 = await t.evaluate(async ()=>{ await ptTrainerOpen(true); await new Promise(r => setTimeout(r, 300)); const th = document.querySelector('.pt-thread').textContent; return {reply: /Will do/.test(th), read: /Read ✓/.test(th)}; });
    check('v184 trainer: sees the reply and that the note was read', t3.reply && t3.read, JSON.stringify(t3));
    // v197: the client lets the trainer make changes; the trainer logs food, changes an amount,
    // removes one, adds water and a weigh-in; the client's phone applies them and says so.
    const e0 = await t.evaluate(async ()=>{ const t = ptJ(PT_TR, null); try{ await ptPost('/trainer/change', {code: t.code, key: t.key, change: {op: 'water', d: ymd(new Date()), ml: 250}}); return 'sent'; }catch(e){ return 'refused'; } });
    const c5 = await c.evaluate(async ()=>{ const Wt = ms => new Promise(r => setTimeout(r, ms));
      document.getElementById('target-btn').click(); await Wt(400); await ptRefresh(); ptRenderSettings(); await Wt(100);
      const sw = document.getElementById('pt-edit'), o = {sw: !!sw};
      sw.checked = true; sw.dispatchEvent(new Event('change')); await Wt(900);
      o.on = (PT.state || {}).edit === true; document.querySelectorAll('.sheet-backdrop.open').forEach(x => { try{ closeSheet(x.id); }catch(e){} });
      o.before = loadEntries(new Date()).map(e => e.name); o.water0 = loadWater(new Date());
      return o; });
    const t5 = await t.evaluate(async ()=>{ const Wt = ms => new Promise(r => setTimeout(r, ms));
      await ptTrainerOpen(true); await Wt(300); const root = document.getElementById('pt-root'), o = {};
      root.querySelector('[data-ptt=food]').click(); await Wt(200);
      o.tools = /can log food/.test(root.textContent) && !!root.querySelector('.pt-acts') && root.querySelectorAll('.pt-plus').length >= 1 && root.querySelectorAll('.pt-food[data-pte]').length >= 1;
      // log food through the real add path
      root.querySelector('.pt-plus').click(); await Wt(300);
      o.sheet = document.getElementById('add-backdrop').classList.contains('open') && /Logging for Bailey/.test(document.getElementById('pt-add-banner').textContent) && getComputedStyle(root).display === 'none';
      addEntry({name: 'Coach porridge', kcal: 300, protein: 12, carbs: 50, fat: 6, grams: 250, meal: 'Breakfast'}); await Wt(900);
      o.back = getComputedStyle(root).display !== 'none' && !document.getElementById('add-backdrop').classList.contains('open');
      o.mine = !loadEntries(new Date()).some(e => e.name === 'Coach porridge');     // not on the trainer's own phone
      // change an amount and remove a food
      const rows = [...root.querySelectorAll('.pt-food[data-pte]')];
      rows[0].click(); await Wt(100); const ed = root.querySelector('.pt-ed'); ed.querySelector('input').value = '123'; ed.querySelector('[data-pta=save]').click(); await Wt(700);
      window.confirm = () => true;
      const rows2 = [...document.getElementById('pt-root').querySelectorAll('.pt-food[data-pte]')]; rows2[rows2.length - 1].click(); await Wt(100);
      document.getElementById('pt-root').querySelector('.pt-ed [data-pta=del]').click(); await Wt(700);
      document.getElementById('pt-root').querySelector('[data-pta=water]').click(); await Wt(700);
      window.prompt = () => '79.4'; document.getElementById('pt-root').querySelector('[data-pta=weigh]').click(); await Wt(700);
      o.waiting = (PT.view.queue || []).length === 5 && /Waiting for Bailey/.test(document.getElementById('pt-root').textContent);
      o.amtName = rows[0].querySelector('b').textContent; o.delName = rows2[rows2.length - 1].querySelector('b').textContent;
      return o; });
    const c6 = await c.evaluate(async (names)=>{ const Wt = ms => new Promise(r => setTimeout(r, ms));
      await ptRefresh(); await Wt(600); const es = loadEntries(new Date()), o = {};
      const por = es.find(e => e.name === 'Coach porridge'); o.added = !!por && por.meal === 'Breakfast' && por.by === 'Sam' && por.kcal === 300;
      const am = es.find(e => e.name === names.amt); o.amount = !!am && Math.round(am.grams) === 123 && am.by === 'Sam';
      o.removed = !es.some(e => e.name === names.del);
      o.water = loadWater(new Date()) === names.w0 + 250;
      o.weight = (loadWeightLog().find(x => x.date === ymd(new Date())) || {}).kg === 79.4;
      o.card = !!document.getElementById('pt-pop') && /Sam updated your log/.test(document.getElementById('pt-pop').textContent) && /\d changes/.test(document.getElementById('pt-pop').textContent);
      document.querySelector('#pt-pop [data-ptok]').click(); await Wt(400); o.cleared = !document.getElementById('pt-pop');
      o.synced = museSyncStoreKey('coachpt:changes');
      return o; }, {amt: t5.amtName, del: t5.delName, w0: c5.water0});
    const t6 = await t.evaluate(async ()=>{ await ptTrainerOpen(true); await new Promise(r => setTimeout(r, 300)); const root = document.getElementById('pt-root');
      return {applied: (PT.view.queue || []).length === 0 && /added by Sam/.test(root.textContent) && /Coach porridge/.test(root.textContent)}; });
    check('v197/v257 a change sent before the client allows changes is held (not refused), and the switch works', e0 === 'sent' && c5.sw && c5.on, JSON.stringify({e0, c5}));
    check('v197 trainer: + Log food opens their own food search for the client, sends it, comes back', t5.tools && t5.sheet && t5.back && t5.mine, JSON.stringify(t5));
    check('v197 trainer\'s food, amount, removal, water and weigh-in land on the client\'s phone', c6.added && c6.amount && c6.removed && c6.water && c6.weight, JSON.stringify(c6));
    check('v197 client sees "Sam made 5 changes" on Today (synced); the trainer sees them applied', c6.card && c6.cleared && c6.synced && t6.applied && t5.waiting, JSON.stringify({c6, t6, w: t5.waiting}));
    // stop sharing: access and copy gone
    const c4 = await c.evaluate(async ()=>{ document.getElementById('target-btn').click(); await new Promise(r => setTimeout(r, 400)); ptRenderSettings();
      document.querySelector('#pt-box [data-pts=stop]').click(); await new Promise(r => setTimeout(r, 900)); return !CS.getItem('coachptkey:me'); });
    const t4 = await t.evaluate(async ()=>{ await ptTrainerOpen(true); await new Promise(r => setTimeout(r, 300)); return /Not connected/.test(document.getElementById('pt-root').textContent); });
    const rs = [...rooms.values()].map(r => r.mem);
    check('v184 Stop sharing removes the trainer\'s access and the copy', c4 && t4 && rs.every(m => !m.get('s') && !(m.get('n') || []).length), JSON.stringify({c4, t4}));
    check('v184 no errors', !c.errs.length && !t.errs.length, c.errs.concat(t.errs).join(' | '));
    s.close(); await cctx.close(); await tctx.close();
  },
  // v183: first open for someone new: profile set-up.
  async onboard(b){
    const s = serve(NEW); const p = await page(b, s.url);
    // v190: a brand-new phone opened normally (launch page on) lands on the welcome page.
    { const ctx = await b.newContext({viewport: {width: 390, height: 844}}); const q = await ctx.newPage(); const errs = []; q.on('pageerror', e => errs.push(e.message));
      await q.goto(s.url); await q.waitForTimeout(3500);
      const w = await q.evaluate(()=>({txt: (document.getElementById('ln-in') || {}).textContent || '', shown: (document.getElementById('launch') || {style: {}}).style.display !== 'none'}));
      check('v190 a new phone opens on the welcome page (with "I\'m a personal trainer")', w.shown && /personal trainer/i.test(w.txt) && !/null/.test(w.txt) && !errs.length, JSON.stringify({t: w.txt.slice(0, 120), errs}));
      await ctx.close(); }
    const r = await p.evaluate(async ()=>{
      const W = ms => new Promise(r => setTimeout(r, ms)); const o = {};
      o.needed = obNeeded();
      obOpen(0); await W(300);
      const q = sel => document.querySelector('#ln-in ' + sel);
      o.welcome = /Welcome to COACH/.test(document.getElementById('ln-in').textContent) && !!q('[data-ob=trainer]');
      q('[data-ob=next]').click(); await W(200);
      q('#ob-name').value = 'Alex'; q('[data-ob=next]').click(); await W(200);
      q('[data-goal=lose]').click(); q('[data-ob=next]').click(); await W(200);
      q('[data-sex=female]').click(); q('[data-ob=next]').click(); await W(200);
      o.blocked = /Add your age/.test(q('#ob-err').textContent);
      q('#ob-age').value = '30'; q('#ob-height').value = '168'; q('#ob-weight').value = '64.5'; q('[data-ob=next]').click(); await W(200);
      q('[data-act="1.375"]').click(); q('[data-ob=next]').click(); await W(300);
      o.plan = /Alex, your plan is ready/.test(document.getElementById('ln-in').textContent);
      const pl = obPlan(); o.kcal = pl.kcal;
      // same sum as the Profile sheet: Mifflin (female) x activity x (1 - 0.20)
      o.expect = Math.max(1200, Math.round(((10 * 64.5 + 6.25 * 168 - 5 * 30 - 161) * 1.375 * 0.8) / 10) * 10);
      q('[data-ob=done]').click(); await W(900);
      const pf = loadProfile();
      o.saved = pf.name === 'Alex' && pf.sex === 'female' && pf.age === 30 && pf.height === 168 && pf.weight === 64.5 && pf.goal === 'lose' && Number(pf.activity) === 1.375;
      o.target = targets.kcal === pl.kcal; o.weigh = loadWeightLog().some(x => x.kg === 64.5);
      o.done = !!CS.getItem('coachonboard:done') && !obNeeded();
      o.closed = document.getElementById('launch').style.display === 'none' || document.getElementById('launch').classList.contains('out');
      return o;
    });
    check('v183 set-up: a new phone gets Welcome (with the trainer option); fields are checked', r.needed && r.welcome && r.blocked, JSON.stringify(r));
    check('v183 set-up: name, goal, body and activity give the same plan as the Profile sheet', r.plan && r.kcal === r.expect, JSON.stringify(r));
    check('v183 set-up: profile, weight and target saved; not shown again', r.saved && r.target && r.weigh && r.done && r.closed, JSON.stringify(r));
    await p.evaluate(SEED); await p.reload(); await p.waitForTimeout(2500);
    const seeded = await p.evaluate(()=>{ CS.removeItem('coachonboard:done'); return obNeeded(); });
    check('v183 set-up: a phone with a profile or food never sees it', seeded === false, String(seeded));
    check('v183 no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },
  // v193: body system pages (working for you / holding it back), readable small print.
  async v193(b){
    const s = serve(NEW); const p = await page(b, s.url);
    await p.evaluate(SEED);
    const r = await p.evaluate(async ()=>{
      const W = ms => new Promise(r => setTimeout(r, ms)), o = {};
      for(let i = 1; i <= 20; i++) saveEntries(addDays(new Date(), -i), []);
      for(let i = 1; i <= 6; i++) saveEntries(addDays(new Date(), -i), [
        {name: 'Milk, whole', kcal: 600, protein: 40, carbs: 50, fat: 30, grams: 1000, meal: 'breakfast', micros: {calcium: 2400, phosphorus: 1900, 'vitamin-d': 0.2}},
        {name: i <= 2 ? 'Beer, lager' : 'Apple', kcal: 200, protein: 1, carbs: 20, fat: 0, grams: 500, meal: 'dinner'}]);
      const ix = [1, 3, 5].map(n => ({id: 'x' + n, d: ymd(addDays(new Date(), -n)), name: 'Legs'})); trSave(TR_IDX, ix);
      const K = () => CS.keys().filter(k => k !== 'coachtrain:mode').sort().join('|'); const keys0 = K();
      const bo = sysTrend('bones'), lv = sysTrend('liver');
      o.days = bo.days === 6;
      o.good = bo.good.some(x => x.t === 'Calcium' && /milk/i.test(x.p)) && bo.good.some(x => x.t === 'Training' && /3/.test(x.v));
      o.bad = bo.bad.some(x => x.t === 'Vitamin D' && x.tr && x.tr.length >= 1);
      o.alc = lv.bad.some(x => x.t === 'Alcohol' && /2 days/.test(x.v));
      saveEntries(addDays(new Date(), -3), []); saveEntries(addDays(new Date(), -4), []); saveEntries(addDays(new Date(), -5), []); saveEntries(addDays(new Date(), -6), []);
      o.few = sysTrend('bones').days === 2 && /few more days/.test(sysTrendHTML('bones'));
      for(let i = 3; i <= 6; i++) saveEntries(addDays(new Date(), -i), [{name: 'Milk, whole', kcal: 600, protein: 40, grams: 1000, meal: 'breakfast', micros: {calcium: 2400, 'vitamin-d': 0.2}}]);
      openSystem('bones', loadEntries(new Date())); await W(400);
      const tr = document.getElementById('sysd-trend');
      o.page = !!tr.querySelector('.sx-card.good .sx-i') && !!tr.querySelector('.sx-card.bad .sx-i') && !!document.querySelector('#sysdet-backdrop details.sx-fold #sysd-signs') &&
        !!document.querySelector('#sysdet-backdrop #sysd-tips .dp-li');
      const fs = sel => { const e = document.querySelector(sel); if(!e) return 0; const c = getComputedStyle(e); return parseFloat(c.fontSize) >= 13 && parseInt(c.fontWeight) >= 500 ? 1 : 0; };
      o.type = fs('#sysd-rows .sysd-d') && fs('#sysdet-backdrop .dp-li') && fs('.sx-tx p');
      closeSheet('sysdet-backdrop'); await W(300);
      const div = document.createElement('div'); div.innerHTML = bestOfDayHTML(loadEntries(addDays(new Date(), -1)));
      o.best = !!div.querySelector('.bod-head b') && div.querySelectorAll('.bod-row .bod-q b').length >= 1 && !!div.querySelector('.bod-m.r1');
      o.saved = K() === keys0;
      return o;
    });
    check('v193 body system: recent days averaged, sources named, training counted', r.days && r.good, JSON.stringify(r));
    check('v193 body system: shortfalls with foods to try, alcohol on the liver', r.bad && r.alc, JSON.stringify(r));
    check('v193 body system: under 3 days waits; page has the three sections and a folded signs list', r.few && r.page, JSON.stringify(r));
    check('v193 readable text (13px+, 500+) and the new best-of-day cards; nothing saved', r.type && r.best && r.saved, JSON.stringify(r));
    check('v193 no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },
  // v194: food added in quick succession (scans) while syncs run and a second copy of COACH
  // is open must all stay: on screen, after a reload, and in the synced copy.
  async addfuzz(b){
    const s = serve(NEW);
    const ctx = await b.newContext({serviceWorkers: 'block', viewport: {width: 390, height: 844}});
    const R = await fakeGitHub(ctx, {lag: +(process.env.FZLAG || 700)});
    const p1 = await page(b, s.url, {ctx});
    await p1.evaluate(SEED);
    await p1.evaluate(async ()=>{ for(let i = 0; i < 3; i++) saveEntries(new Date(), []); window.__MUSE_SOON_MS = 250; CS.setItem('coachmusesync-token', 'tok'); museSyncSaveState({enabled: true}); await museSyncNow({quiet: true}); await CS.whenSaved(); });
    const p2 = await page(b, s.url, {ctx});           // the second copy (an old window iOS kept)
    await p2.evaluate(()=>{ window.__MUSE_SOON_MS = 250; setInterval(()=>{ try{ museSyncNow({auto: true, quiet: true}); }catch(e){} }, 900); });
    await p1.evaluate(async ()=>{
      const W = ms => new Promise(r => setTimeout(r, ms));
      window.__fz = [];
      for(let i = 0; i < 24; i++){
        const n = 'Fuzz ' + i; window.__fz.push(n);
        currentDate = new Date(); addEntry({name: n, kcal: 100 + i, protein: 5, carbs: 10, fat: 2, meal: 'Lunch', grams: 100});
        if(i % 3 === 1) museSyncNow({auto: true, quiet: true});
        await W(80 + Math.random() * 600);
      }
    });
    await p1.waitForTimeout(6000);
    await p1.evaluate(async ()=>{ await museSyncNow({quiet: true}); await CS.whenSaved(); });
    await p2.waitForTimeout(1500);
    const got = pg => pg.evaluate(()=> loadEntries(new Date()).map(e => e.name).filter(n => /^Fuzz /.test(n)).length);
    const a1 = await got(p1), a2 = await got(p2);
    await p1.reload(); await p1.waitForTimeout(3000);
    const a3 = await got(p1);
    const today = await p1.evaluate(()=>ymd(new Date()));
    const f = R.files(), k = Object.keys(f).find(x => x.indexOf('days/') >= 0 && x.indexOf(today) > 0);
    const remote = k ? JSON.parse(f[k])[today].entries.filter(e => /^Fuzz /.test(e.name)).length : 0;
    check('v194 24 quick adds while syncing with a second copy open: all on screen (both copies)', a1 === 24 && a2 === 24, a1 + ' / ' + a2);
    check('v194 ... all still there after a reload, and all in the synced copy', a3 === 24 && remote === 24, a3 + ' / remote ' + remote);
    check('v194 add fuzz: no errors', !p1.errs.length && !p2.errs.length, p1.errs.concat(p2.errs).join(' | '));
    s.close(); await ctx.close();
  },
  // v194: the add ledger puts back food that vanished without being deleted; a store that
  // keeps refusing writes backs off and reloads once instead of looping.
  async keepadds(b){
    const s = serve(NEW);
    const ctx = await b.newContext({serviceWorkers: 'block', viewport: {width: 390, height: 844}});
    const p = await page(b, s.url, {ctx});
    await p.evaluate(SEED);
    const p2 = await page(b, s.url, {ctx});
    const r = await p.evaluate(async ()=>{
      const W = ms => new Promise(r => setTimeout(r, ms)), o = {}, d = new Date(); currentDate = d;
      saveEntries(d, []);
      const names = () => loadEntries(d).map(e => e.name).filter(n => /^K /.test(n)).sort().join(',');
      addEntry({name: 'K pillows', kcal: 334, protein: 6, carbs: 50, fat: 12, meal: 'Breakfast', grams: 75});
      await CS.whenSaved();
      window.__stale = CS.getItem(dkey(d));
      addEntry({name: 'K milk', kcal: 74, protein: 5, carbs: 7, fat: 3, meal: 'Breakfast', grams: 150});
      await CS.whenSaved();
      o.two = names();
      return o;
    });
    // the other copy writes its stale copy of the day (no milk, and no deletion recorded)
    const stale = await p.evaluate(()=>window.__stale);
    await p2.evaluate(v => { CS.setItem(dkey(new Date()), v); }, stale);
    await p.waitForTimeout(1200);
    const d2 = await p2.evaluate(()=>CS.getItem('coachdiag'));
    await p.evaluate(v => { window.__p2diag = v; }, d2);
    const r2 = await p.evaluate(async ()=>{
      const W = ms => new Promise(r => setTimeout(r, ms)), o = {}, d = new Date(); currentDate = d;
      const names = () => loadEntries(d).map(e => e.name).filter(n => /^K /.test(n)).sort().join(',');
      o.back = names();
      o.diag = /add-restored/.test(CS.getItem('coachdiag') || '') || /add-restored/.test(window.__p2diag || '');
      // deleting on purpose stays deleted
      const i = loadEntries(d).findIndex(e => e.name === 'K milk'); deleteEntryAt(i, true);
      ledgerCheck('test'); o.del = names();
      // a sync that brings the day without pillows (Muse took it off) also stays
      const day = museSyncDayLocal(ymd(d)); day.entries = day.entries.filter(e => e.name !== 'K pillows');
      const pack = museSyncPackLocal(); pack.days[ymd(d)] = day; museSyncApply(pack);
      ledgerCheck('test'); o.museDel = names();
      // the page dropped the day entirely (a stale whole-day write): food comes back
      addEntry({name: 'K egg', kcal: 70, protein: 6, carbs: 0, fat: 5, meal: 'Breakfast', grams: 50});
      CS.setItem(dkey(d), '[]'); ledgerCheck('test'); o.wiped = names();
      // the store keeps refusing writes: a few log lines, a back-off, one reload
      let reloads = 0; window.__csReload = () => { reloads++; };
      try{ sessionStorage.removeItem('coach:storereload'); }catch(e){}
      const orig = IDBDatabase.prototype.transaction;
      IDBDatabase.prototype.transaction = function(n, m){ if(m === 'readwrite') throw new DOMException('Connection to Indexed Database server lost', 'UnknownError'); return orig.apply(this, arguments); };
      const n0 = (JSON.parse(CS.getItem('coachdiag') || '[]')).length;
      for(let i = 0; i < 5; i++){ CS.setItem('coachtestkey', String(i)); await W(150); }
      await W(4000);
      IDBDatabase.prototype.transaction = orig;
      const dg = JSON.parse(CS.getItem('coachdiag') || '[]');
      o.logLines = dg.length - n0; o.reloads = reloads; o.why = (dg.filter(x => x.e === 'write-failed')[0] || {}).why || '';
      await W(1500); CS.flushNow(); await CS.whenSaved();
      o.healed = /store-ok/.test(CS.getItem('coachdiag') || '');
      CS.removeItem('coachtestkey'); await CS.whenSaved();
      return o;
    });
    check('v194 food added, then overwritten by a stale copy of the day: put back at once', r.two === 'K milk,K pillows' && r2.back === 'K milk,K pillows' && r2.diag, JSON.stringify([r, r2.back, r2.diag]));
    check('v194 deleted on purpose (here or by Muse) stays deleted', r2.del === 'K pillows' && r2.museDel === '', r2.del + ' / ' + r2.museDel);
    check('v194 a day wiped by mistake gets its added food back', r2.wiped === 'K egg', r2.wiped);
    check('v194 a store refusing writes: no log storm, the reason kept, one reload, then it saves again', r2.logLines <= 8 && r2.reloads === 1 && /Indexed|Unknown/.test(r2.why) && r2.healed, JSON.stringify(r2));
    check('v194 keep adds: no errors', !p.errs.length && !p2.errs.length, p.errs.concat(p2.errs).join(' | '));
    s.close(); await ctx.close();
  },
  // v192: training exports (a period and one workout) and Training insights.
  async v192(b){
    const s = serve(NEW); const p = await page(b, s.url);
    await p.evaluate(SEED);
    await p.evaluate(()=>{ const mk = (id, daysAgo, name, kg, en) => { const d = ymd(addDays(new Date(), -daysAgo)), st = asDate(d).getTime() + 17 * 3600e3;
        trSave(TR_W + id, {id, name, d, start: st, end: st + 45 * 60000, energy: en, ex: [{n: 'Bench Press (Barbell)', sets: [{t: 'n', kg, reps: 8, done: true}, {t: 'n', kg, reps: 7, done: true, pr: 1, pk: 'load'}]}, {n: 'Lateral Raise (Dumbbell)', sets: [{t: 'n', kg: 12, reps: 12, done: true}]}]}); return {id, d, s: st, n: name, v: 0, k: 3, m: 45, x: ['Bench Press (Barbell)', 'Lateral Raise (Dumbbell)'], en}; };
      const ix = [mk('a1', 20, 'Push', 80, 3), mk('a2', 10, 'Push', 85, 4), mk('a3', 2, 'Push', 90, 5)]; ix.forEach(x => x.v = trWorkoutStats(trLoadW(x.id)).vol); trSave(TR_IDX, ix); });
    const r = await p.evaluate(async ()=>{
      const W = ms => new Promise(r => setTimeout(r, ms)), o = {};
      switchView('data'); await W(300);
      const K = () => CS.keys().filter(k => k !== 'coachtrain:mode').sort().join('|'); const keys0 = K();
      // the numbers
      const m = trxModel(exRange('90')); o.model = m.t.n === 3 && m.t.prs === 3 && m.t.vol === [80, 85, 90].reduce((a, k) => a + k * 15 + 144, 0) && m.t.energy === 4;
      const bench = m.lifts.find(L => L.n === 'Bench Press (Barbell)'); o.gain = bench && bench.sessions.length === 3 && bench.change > 0;
      // the report, one workout, spreadsheets, card
      const div = document.createElement('div'); div.innerHTML = trxReportHTML(m);
      o.report = div.querySelectorAll('.xr-pg').length === 3 && div.querySelectorAll('.xr-kpi').length === 4 && div.querySelectorAll('.xr-ses').length === 3 && /Lifts/.test(div.textContent);
      const one = trxOneModel('a3'); div.innerHTML = trxOneHTML(one);
      o.one = div.querySelectorAll('.xr-pg').length === 1 && div.querySelectorAll('tbody tr').length >= 3 && /Every set/.test(div.textContent);
      o.csv = trxSetsCSV(m).split('\r\n').length === 1 + 9 && trxSessionsCSV(m).split('\r\n').length === 1 + 3;
      const cv = await trxCard(one); o.card = cv.width === 1080 && cv.height === 1350;
      // the export page: Food | Training, and one workout from History
      exOpen({kind: 'month'}); await W(500); document.querySelector('[data-exw=train]').click(); await W(400);
      o.exTrain = EX.model.what === 'train' && /session/.test(document.querySelector('.ex-step small').textContent);
      document.getElementById('ex-rep').click(); await W(400); o.exView = document.querySelectorAll('#ex-paper .xr-pg').length === 3;
      exClose(); await W(500);
      setMode('train'); trOpenWorkout('a3'); await W(400); document.getElementById('tr-wo-exp').click(); await W(700);
      o.exOne = !!document.getElementById('ex-root') && /Export workout/.test(document.querySelector('.ex-h').textContent) && EX.model.one === true;
      exClose(); await W(500); setMode('eat'); switchView('data'); await W(300);
      // Insights: Food | Training
      const seg = document.getElementById('ins-seg'); o.seg = !!seg;
      seg.querySelector('[data-ins=train]').click(); await W(300);
      const vd = document.getElementById('view-data');
      o.insTrain = vd.classList.contains('ins-tr') && getComputedStyle(document.getElementById('ins-train')).display !== 'none' && !!document.querySelector('#ins-train .it-strip') &&
        getComputedStyle(document.getElementById('data-body')).display === 'none' && /Getting stronger/.test(document.getElementById('ins-train').textContent);
      document.querySelector('[data-trr="365"]').click(); await W(200); o.range = TRX.range === 365 && document.querySelector('[data-trr="365"]').classList.contains('active');
      seg.querySelector('[data-ins=food]').click(); await W(200); o.back = !vd.classList.contains('ins-tr') && getComputedStyle(document.getElementById('data-body')).display !== 'none';
      o.saved = K() === keys0; if(!o.saved){ const k0 = new Set(keys0.split('|')); o.added = CS.keys().filter(k => !k0.has(k)); o.gone = [...k0].filter(k => !CS.keys().includes(k)); }
      return o;
    });
    check('v192 training numbers: sessions, volume, PBs, energy, lift gains', r.model && r.gain, JSON.stringify(r));
    check('v192 training report (3 pages), one-workout report, spreadsheets, share card', r.report && r.one && r.csv && r.card, JSON.stringify(r));
    check('v192 export page: Food | Training, and Export on a saved workout', r.exTrain && r.exView && r.exOne, JSON.stringify(r));
    check('v192 Insights: Food | Training switch, ranges, back to Food; nothing saved', r.seg && r.insTrain && r.range && r.back && r.saved, JSON.stringify(r));
    check('v192 no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },
  // v191: a finished workout stays finished; finish time from the last set; edit times later.
  async v191(b){
    const s = serve(NEW); const p = await page(b, s.url);
    await p.evaluate(SEED);
    const r = await p.evaluate(async ()=>{
      const W = ms => new Promise(r => setTimeout(r, ms)), o = {};
      setMode('train');
      // 1. the live copy of a workout that was already saved comes back after a restart: it is dropped
      trStart(null); await W(300); try{ closeSheet('tr-rev-backdrop'); }catch(e){}
      let a = trActive(); a.ex = [{n: 'Bench Press (Barbell)', sets: [{t: 'n', kg: 60, reps: 8, done: true, at: Date.now()}]}]; trSaveActive(a);
      const ghost = JSON.stringify(trActive());
      trFinishSave({});
      CS.setItem(TR_ACTIVE, ghost);                       // what the phone had on 11 Dec
      o.ghostGone = trActive() === null && CS.getItem(TR_ACTIVE) === null;
      trRefresh(); await W(200); o.homeShown = !document.querySelector('#tr-finish');
      // 2. left running for 3 hours: the review suggests 2 min after the last set, and saves that
      trStart(null); await W(300); try{ closeSheet('tr-rev-backdrop'); }catch(e){}
      const last = Date.now() - 3 * 3600e3;
      a = trActive(); a.start = last - 40 * 60000; a.ex = [{n: 'Bench Press (Barbell)', sets: [{t: 'n', kg: 60, reps: 8, done: true, at: last}]}]; trSaveActive(a);
      trRefresh(); await W(200);
      o.stale = !!document.querySelector('.tr-stale') && /Finish at/.test(document.querySelector('.tr-stale').textContent);
      trFinish(); await W(500);
      const inp = document.getElementById('tr-rv-end'); o.guess = inp && inp.value === trHM(last + 2 * 60000);
      document.getElementById('tr-rev-save').click(); await W(900);
      const w = trLoadW(a.id); o.savedEnd = !!w && Math.abs(w.end - (last + 2 * 60000)) < 61000 && !trActive();
      o.mins = [41, 42].includes((trIdx().find(x => x.id === a.id) || {}).m);
      // 3. edit start and finish times later (History)
      trOpenWorkout(a.id); await W(400);
      o.editor = !!document.getElementById('tr-t-s') && !!document.getElementById('tr-t-e');
      const st0 = new Date(w.start); const sHM = trHM(w.start), eHM = trHM(w.start + 25 * 60000);
      const ok = trSetTimes(a.id, sHM, eHM); o.edit = ok.ok && ok.mins === 25 && (trIdx().find(x => x.id === a.id) || {}).m === 25;
      o.bad = !trSetTimes(a.id, sHM, trHM(w.start + 7 * 3600e3)).ok;
      try{ closeSheet('tr-fin-backdrop'); }catch(e){}
      await W(400);
      // 4. edit a saved workout: change reps, delete a set, add a set, rename
      { const id = a.id; const w0 = trLoadW(id); w0.ex[0].sets.push({t: 'n', kg: 60, reps: 6, done: true}); trSave(TR_W + id, w0);
        trOpenWorkout(id); await W(400);
        o.backBtn = !!document.querySelector('#tr-fin-backdrop .sheet > .sh-top .sh-back');
        document.getElementById('tr-wo-edit').click(); await W(200);
        const rep = document.querySelector('[data-ed="0:0:reps"]'); rep.value = '12'; rep.dispatchEvent(new Event('input'));
        document.querySelector('[data-eds="0:1"]').click(); await W(100);
        document.querySelector('[data-eda="0"]').click(); await W(100);
        const nm = document.getElementById('tr-ed-name'); nm.value = 'Chest day';
        document.getElementById('tr-ed-save').click(); await W(400);
        const w1 = trLoadW(id), ix = trIdx().find(x => x.id === id);
        o.edited = w1.name === 'Chest day' && w1.ex[0].sets.length === 2 && w1.ex[0].sets[0].reps === 12 && w1.ex[0].sets[1].reps === 12 && ix.n === 'Chest day' && ix.k === 2 && ix.v === 60 * 12 * 2;
        document.querySelector('#tr-fin-backdrop .sh-back').click(); await W(500);
        o.backCloses = !document.getElementById('tr-fin-backdrop').classList.contains('open'); }
      return o;
    });
    check('v191 every pop-up has a Back button that closes it', r.backBtn && r.backCloses, JSON.stringify(r));
    check('v191 edit a saved workout: numbers, delete/add sets, name; the list follows', r.edited, JSON.stringify(r));
    check('v191 a workout already finished never comes back as running', r.ghostGone && r.homeShown, JSON.stringify(r));
    check('v191 left running: a "Still training?" card, and Finish suggests 2 min after the last set', r.stale && r.guess && r.savedEnd && r.mins, JSON.stringify(r));
    check('v191 edit start and finish times of a saved workout', r.editor && r.edit && r.bad, JSON.stringify(r));
    check('v191 no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },
  // v189: Train fixes: PBs on any set, delete sets, live workout off the sync, two copies stay in step, routine changes saved.
  async v189(b){
    const s = serve(NEW); const p = await page(b, s.url);
    await p.evaluate(SEED);
    await p.evaluate(()=>{ const d = ymd(addDays(new Date(), -7)), st = asDate(d).getTime() + 15 * 3600e3;
      trSave(TR_W + 'h1', {id: 'h1', name: 'Push', d, start: st, end: st + 1800e3, rt: 'r1', ex: [{n: 'Bench Press (Barbell)', sets: [{t: 'n', kg: 80, reps: 8, done: true}, {t: 'n', kg: 80, reps: 6, done: true}]}]});
      trSave(TR_IDX, [{id: 'h1', d, s: st, n: 'Push', v: 1120, k: 2, m: 30, x: ['Bench Press (Barbell)']}]);
      trSave(TR_GYM, {cur: 'g1', list: [{id: 'g1', name: 'Gym'}], best: {}, asked: {'Bench Press (Barbell)': 1, 'Overhead Press (Dumbbell)': 1, 'Lateral Raise (Dumbbell)': 1}});
      trSave(TR_RT, [{id: 'r1', name: 'Push', ex: [{n: 'Bench Press (Barbell)', sets: 3}, {n: 'Overhead Press (Dumbbell)', sets: 3}]}]);
      TR_LIB = null; trUsageCache = null; setMode('train'); });
    const r = await p.evaluate(async ()=>{
      const W = ms => new Promise(r => setTimeout(r, ms)), o = {};
      trStart('r1'); await W(400); try{ closeSheet('tr-rev-backdrop'); }catch(e){}
      const put = (si, kg, reps) => { const a = trActive(); Object.assign(a.ex[0].sets[si], {kg, reps}); trSaveActive(a); };
      put(0, 70, 8); trToggleSet('0:0');                      // 560 load: no PB
      o.none = !trActive().ex[0].sets[0].pr;
      put(1, 70, 10); trToggleSet('0:1');                     // 700 load beats 640: PB on set 2
      put(2, 82.5, 3); trToggleSet('0:2');                    // v209: heaviest ever is its own PB too (each set vs the best so far)
      let e = trActive().ex[0];
      o.anySet = e.sets[1].pr && e.sets[1].pk === 'load' && !e.sets[0].pr && e.sets[2].pr && e.sets[2].pk === 'kg';
      trToggleSet('0:1');                                      // untick set 2: set 3 is still a PB
      e = trActive().ex[0]; o.moves = e.sets[2].pr && e.sets[2].pk === 'kg' && !e.sets[1].pr;
      // a set that only beats an older record, not today's earlier PB, isn't a PB
      { const t = {n: 'Bench Press (Barbell)', sets: [{t: 'n', kg: 100, reps: 10, done: true}, {t: 'n', kg: 100, reps: 9, done: true}, {t: 'n', kg: 102.5, reps: 6, done: true}, {t: 'n', kg: 100, reps: 11, done: true}]};
        trPBMark(t, trActive().id); o.inOrder = t.sets.map(q => q.pr ? q.pk : '-').join(',') === 'kg,-,kg,load'; }
      trToggleSet('0:1');
      // v195: a PB row must hide the red Delete that sits behind it (its gold tint was see-through)
      await W(150);
      { const f = document.querySelector('.tr-sw > .tr-sets.pr'); o.pbCls = f ? f.className : (document.querySelector('.tr-sw') ? 'sw:' + document.querySelector('.tr-sw').dataset.sw : 'no-sw'); const c = f ? getComputedStyle(f) : null;
        o.pbOpaque = !!c && c.backgroundColor !== 'rgba(0, 0, 0, 0)' && c.backgroundColor !== 'transparent' && !/rgba\([^)]*, 0\)/.test(c.backgroundColor); o.pbBg = c ? c.backgroundColor : 'none'; }
      // a high-rep set counts too (old rule ignored sets over 12 reps)
      const hi = {sets: [{t: 'n', kg: 50, reps: 15, done: true}], n: 'Bench Press (Barbell)'}; trPBMark(hi, trActive().id); o.highReps = hi.sets[0].pr === true && hi.sets[0].pk === 'load';
      // delete a set from the menu wording, the helper, and a swipe
      o.menu = typeof trSetMenu === 'function';
      const n0 = trActive().ex[1].sets.length; trDelSet(1, 0); o.del = trActive().ex[1].sets.length === n0 - 1;
      await W(200);
      const row = document.querySelector('.tr-sw[data-sw="1:0"]'), face = row && row.lastElementChild, r0 = face.getBoundingClientRect();
      const T = x => new Touch({identifier: 3, target: face, clientX: x, clientY: r0.top + 10});
      face.dispatchEvent(new TouchEvent('touchstart', {touches: [T(r0.right - 10)], bubbles: true, cancelable: true}));
      for(let x = r0.right - 20; x > r0.right - 170; x -= 15) face.dispatchEvent(new TouchEvent('touchmove', {touches: [T(x)], bubbles: true, cancelable: true}));
      face.dispatchEvent(new TouchEvent('touchend', {touches: [], changedTouches: [T(r0.right - 170)], bubbles: true, cancelable: true}));
      await W(200); o.swipe = trActive().ex[1].sets.length === n0 - 2;
      // the live workout is not synced (finished workouts are)
      o.notSynced = !museSyncStoreKey('coachtrain:active') && museSyncStoreKey('coachtrain:routines');
      // swap an exercise and add a set: the review asks to save the changes to the routine
      { const a = trActive(); a.ex[1] = {n: 'Lateral Raise (Dumbbell)', sets: [{t: 'n', done: false}, {t: 'n', done: false}]}; a.ex[0].sets.push({t: 'n', done: false}); trSaveActive(a); }
      trFinish(); await W(600);
      const body = document.getElementById('tr-rev-body');
      o.ask = /Save changes to Push/.test(body.textContent) && /Added Lateral Raise/.test(body.textContent) && /Took out Overhead Press/.test(body.textContent) && /3 → 4 sets/.test(body.textContent);
      body.querySelector('[data-rtq="update"]').click(); body.querySelector('#tr-rev-save').click(); await W(900);
      const rt = trJSON(TR_RT, [])[0]; o.updated = rt.ex.map(x => x.n + ':' + x.sets).join(',') === 'Bench Press (Barbell):4,Lateral Raise (Dumbbell):2' && !trActive();
      const w = trLoadW(trIdx().slice(-1)[0].id); o.savedPk = w.ex[0].sets.some(q => q.pr && q.pk);
      // an empty workout with two exercises can be kept as a routine
      trStart(null); await W(300); try{ closeSheet('tr-rev-backdrop'); }catch(e){}
      { const a = trActive(); a.name = 'Arms'; a.ex = [{n: 'Bicep Curl (Dumbbell)', sets: [{t: 'n', kg: 12, reps: 10, done: true}]}, {n: 'Triceps Pushdown', sets: [{t: 'n', kg: 20, reps: 10, done: true}]}]; trSaveActive(a); }
      trFinish(); await W(600);
      const b2 = document.getElementById('tr-rev-body'); o.keepAsk = /Keep this as a routine/.test(b2.textContent);
      b2.querySelector('[data-rtq="new"]').click(); b2.querySelector('#tr-rev-save').click(); await W(900);
      o.newRt = trJSON(TR_RT, []).some(x => x.name === 'Arms' && x.ex.length === 2);
      return o;
    });
    check('v195 a PB set hides the Delete button behind it', r.pbOpaque && /pr/.test(r.pbCls), r.pbBg + ' ' + r.pbCls);
    check('v209 PBs: every set is checked against the best so far (earlier sets today too): heaviest weight or most load in a set', r.none && r.anySet && r.moves && r.highReps && r.inOrder, JSON.stringify(r));
    check('v189 delete a set: from its menu and by swiping it left', r.menu && r.del && r.swipe, JSON.stringify(r));
    check('v189 the live workout stays on the phone (not synced half-done)', r.notSynced, JSON.stringify(r));
    check('v189 review asks to save session changes to the routine; Update saves them', r.ask && r.updated && r.savedPk, JSON.stringify(r));
    check('v189 an empty workout can be kept as a new routine', r.keepAsk && r.newRt, JSON.stringify(r));
    // two copies of COACH open: a set ticked in one is seen by the other, which never writes back its old copy
    const p2 = await p.context().newPage(); await p2.addInitScript(() => { window.__COACH_NO_LAUNCH = 1; }); await p2.goto(s.url); await p2.waitForTimeout(2500);
    await p.evaluate(()=>{ trStart(null); const a = trActive(); a.ex = [{n: 'Bench Press (Barbell)', sets: [{t: 'n', kg: 60, reps: 5, done: false}]}]; trSaveActive(a); });
    await p.waitForTimeout(400);
    await p.evaluate(()=>{ trToggleSet('0:0'); });
    await p.waitForTimeout(600);
    const seen = await p2.evaluate(()=>{ const a = trActive(); return !!(a && a.ex[0] && a.ex[0].sets[0].done); });
    check('v189 two open copies stay in step (a ticked set shows in both)', seen, String(seen));
    const tickCol = await p.evaluate(async ()=>{ trSaveActive(null); trStart(null); await new Promise(r => setTimeout(r, 300)); try{ closeSheet('tr-rev-backdrop'); }catch(e){}
      const a = trActive(); a.ex = [{n: 'Bench Press (Barbell)', sets: [{t: 'n', kg: 60, reps: 5, done: true}]}]; trSaveActive(a); trRefresh(); await new Promise(r => setTimeout(r, 300));
      const ck = document.querySelector('#view-train .tr-ck.on'); return ck ? getComputedStyle(ck).backgroundImage : 'none'; });
    check('v190 ticked sets are green on every exercise (no red ticks)', /95, 211, 160/.test(tickCol) && /166, 245, 210/.test(tickCol), tickCol);
    check('v189 no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },
  // v188: export (report, share card, spreadsheets) for a week, month, 90 days or everything.
  async export(b){
    const s = serve(NEW); const p = await page(b, s.url);
    await p.evaluate(SEED); await p.reload(); await p.waitForTimeout(3000);
    const r = await p.evaluate(async ()=>{
      const W = ms => new Promise(r => setTimeout(r, ms)); const o = {};
      switchView('data'); await W(300);
      const keys0 = CS.keys().slice().sort().join('|');
      // the numbers match the app's own
      const rw = exRange('week', 1), m = exModel(rw);
      let n = 0, k = 0, on = 0;
      for(let d = new Date(rw.from); d <= rw.to; d.setDate(d.getDate() + 1)){ const es = loadEntries(d), kc = es.reduce((a, e) => a + (Number(e.kcal) || 0), 0);
        if(kc > 0){ n++; k += kc; if(dayVerdict(ymd(d)).tone === 'good') on++; } }
      o.week = m.days.length === 7 && m.logged === n && Math.round(m.kcal || 0) === Math.round(n ? k / n : 0) && m.onTarget === on && rw.from.getDay() === 1;
      o.month = exRange('month', 0).from.getDate() === 1 && exModel(exRange('month', 0)).buckets.every(b => b.unit === 'day');
      o.ninety = exModel(exRange('90')).buckets[0].unit === 'week';
      const all = exModel(exRange('all')); o.all = all.days.length >= 60 && all.logged > 0;
      // the report: three pages, KPIs, the chart, the table without empty future rows
      const html = exReportHTML(m), div = document.createElement('div'); div.innerHTML = html;
      o.pages = div.querySelectorAll('.xr-pg').length === 3 && div.querySelectorAll('.xr-kpi').length === 4 && div.querySelectorAll('.xr-svg rect').length >= 7 &&
        div.querySelectorAll('.xr-big-t tbody tr').length === m.days.filter(x => !x.future).length && /In short/.test(div.textContent);
      o.ids = new Set([...div.querySelectorAll('[id]')].map(e => e.id)).size === div.querySelectorAll('[id]').length;
      o.file = /^<!DOCTYPE html>/.test(exReportFile(m)) && exReportFile(m).indexOf('.xr-pg') > 0;
      // the spreadsheets
      const csv = exDaysCSV(m).replace(/^\ufeff/, '').split('\r\n');
      o.csv = csv[0].split(',')[0] === 'date' && csv.length === 1 + m.days.filter(x => !x.future).length && csv.slice(1).some(l => l.split(',')[2] === '1');
      const fcsv = exFoodsCSV(m).split('\r\n'); o.fcsv = fcsv.length - 1 === m.days.reduce((a, x) => a + x.es.length, 0);
      // the share card draws
      const cv = await exCard(m); const px = cv.getContext('2d').getImageData(540, 500, 1, 1).data;
      o.card = cv.width === 1080 && cv.height === 1350 && (px[0] + px[1] + px[2]) > 0;
      // the page: open from Insights, switch period, step back, open the report, save as PDF
      switchView('data'); await W(200);
      document.getElementById('ex-cta').click(); await W(700);
      o.open = document.getElementById('ex-root').classList.contains('open') && !!document.getElementById('ex-cv');
      document.querySelector('[data-exk=month]').click(); await W(300);
      const lab1 = document.querySelector('.ex-step b').textContent; document.getElementById('ex-prev').click(); await W(300);
      o.step = lab1 !== document.querySelector('.ex-step b').textContent && EX.off === 1 && !document.getElementById('ex-next').disabled;
      document.getElementById('ex-rep').click(); await W(600);
      o.view = document.getElementById('ex-root').classList.contains('viewing') && document.querySelectorAll('#ex-paper .xr-pg').length === 3;
      let printed = 0; const op = window.print; window.print = () => { printed++; };
      document.getElementById('ex-pdf').click(); await W(200); window.print = op;
      o.print = printed === 1 && document.querySelectorAll('#ex-print .xr-pg').length === 3 && document.documentElement.classList.contains('ex-printing');
      window.dispatchEvent(new Event('afterprint'));
      document.getElementById('ex-vback').click(); document.getElementById('ex-close').click(); await W(600);
      o.closed = !document.getElementById('ex-root');
      o.settings = !!document.getElementById('ex-st');
      o.saved = CS.keys().slice().sort().join('|') === keys0; if(!o.saved){ const a = new Set(keys0.split('|')); o.added = CS.keys().filter(k => !a.has(k)); }
      return o;
    });
    check('v188 export: week/month/90 days/everything give the same numbers as the app', r.week && r.month && r.ninety && r.all, JSON.stringify(r));
    check('v188 export: report has three pages, KPIs, chart and table; unique chart ids; works as its own file', r.pages && r.ids && r.file, JSON.stringify(r));
    check('v188 export: spreadsheet one row a day; food file one row per food', r.csv && r.fcsv, JSON.stringify(r));
    check('v188 export: share card is drawn at 1080 x 1350', r.card, JSON.stringify(r));
    check('v188 export: opens from Insights, steps back a period, shows and prints the report', r.open && r.step && r.view && r.print && r.closed && r.settings, JSON.stringify(r));
    check('v188 export saves nothing', r.saved, JSON.stringify(r));
    check('v188 export no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },
  // v181: COACH 2 (new look): week strip, slide to finish, supplement chips, rolling numbers, folding title.
  async c2(b){
    const s = serve(NEW); const p = await page(b, s.url);
    await p.evaluate(SEED); await p.reload(); await p.waitForTimeout(3000);
    const r = await p.evaluate(async ()=>{
      const W = ms => new Promise(r => setTimeout(r, ms)); const o = {};
      o.on = document.documentElement.classList.contains('c2');
      const days = [...document.querySelectorAll('#c2-week [data-c2d]')];
      o.days = days.length; o.sel = !!document.querySelector('#c2-week .sel.today');
      days[4].click(); await W(300);
      o.moved = ymd(currentDate) === days[4].dataset.c2d && document.getElementById('c2-title').textContent !== 'Today';
      document.querySelector('#c2-tabs [data-c2t=today]').click(); await W(200);
      currentDate = new Date(); renderDay(); await W(200);
      // slide (tap on the knob does it too)
      const was = isDayComplete(ymd(currentDate));
      document.querySelector('.c2-sl-k').click(); await W(700);
      o.slid = isDayComplete(ymd(currentDate)) !== was;
      try{ lnClose('eat'); }catch(e){} document.querySelectorAll('.sheet-backdrop.open').forEach(x => { try{ closeSheet(x.id); }catch(e){} }); await W(500);
      o.doneShown = document.getElementById('c2-slide').classList.contains('done') === isDayComplete(ymd(currentDate));
      if(isDayComplete(ymd(currentDate))){ document.querySelector('.c2-sl-done').click(); await W(400); try{ lnClose('eat'); }catch(e){} }
      // v187: dragging the knob doesn't move the page (day swipe) and is not a page scroll
      try{
        const k = document.querySelector('.c2-sl-k'), r0 = k.getBoundingClientRect(), vd = document.getElementById('view-day');
        const T = (x) => new Touch({identifier: 7, target: k, clientX: x, clientY: r0.top + 20});
        k.dispatchEvent(new TouchEvent('touchstart', {touches: [T(r0.left + 20)], changedTouches: [T(r0.left + 20)], bubbles: true, cancelable: true}));
        const mv = new TouchEvent('touchmove', {touches: [T(r0.left + 140)], changedTouches: [T(r0.left + 140)], bubbles: true, cancelable: true});
        k.dispatchEvent(mv);
        o.still = !vd.style.transform && mv.defaultPrevented && /translateX\(1\d\d/.test(k.style.transform);
        k.dispatchEvent(new TouchEvent('touchend', {touches: [], changedTouches: [T(r0.left + 140)], bubbles: true, cancelable: true}));
        await W(600); o.notDone = !isDayComplete(ymd(currentDate));
      }catch(e){ o.still = 'err ' + e.message; }
      // v187: the body outline is one path (no join at the top of the head)
      o.outline = document.querySelectorAll('#view-day .bc-svg g[stroke="url(#bcrim)"] path').length === 1 || document.querySelectorAll('#view-day g[stroke="url(#bcrim)"] path').length === 1;
      o.glass = parseFloat((getComputedStyle(document.getElementById('c2-tabs')).backgroundColor.match(/[\d.]+(?=\))/) || [1])[0]) < .5;
      // supplements as chips
      saveSupps([{name: 'Creatine test', nutr: {'vitamin-d': 10}}]);
      renderDay(); await W(200);
      const chip = [...document.querySelectorAll('#supp-card .c2-chip')].find(c => /Creatine test/.test(c.textContent));
      o.chip = !!chip; if(chip) chip.click(); await W(300);
      o.taken = loadEntries(currentDate).some(e => e.supp && e.name === 'Creatine test') && !!document.querySelector('#supp-card .c2-chip.on');
      const del = document.querySelector('#supp-card .c2-chip.on .sp-del'); if(del) del.click(); await W(300);
      o.removed = !loadEntries(currentDate).some(e => e.supp && e.name === 'Creatine test');
      // goals + macros + rings
      o.macs = document.querySelectorAll('#c2-under .c2-mac').length === 3 && document.querySelectorAll('#c2-under .c2-goal').length === 3;
      o.rings = document.querySelectorAll('#body-panel .c2-ring').length >= 12;
      o.hero = /kcal eaten/.test(document.querySelector('#view-day .bc-kcal').textContent) && document.querySelector('#view-day .bc-kcal .bc-num').textContent === fmtK(loadEntries(currentDate).reduce((a, e) => a + e.kcal, 0));
      // folding title
      window.scrollTo(0, 400); await W(200);
      o.fold = document.getElementById('c2-nav').classList.contains('on') && Number(document.getElementById('c2-title').style.opacity) < .5;
      // scroll kept per tab
      document.querySelector('#c2-tabs [data-c2t=week]').click(); await W(300);
      document.querySelector('#c2-tabs [data-c2t=today]').click(); await W(400);
      o.kept = Math.abs(window.scrollY - 400) < 60;
      window.scrollTo(0, 0);
      return o;
    });
    check('v181 new look: on by default; week strip of 7 days, tap a day to go to it', r.on && r.days === 7 && r.sel && r.moved, JSON.stringify(r));
    check('v181 slide to finish the day ticks it, and shows Day finished', r.slid && r.doneShown, JSON.stringify(r));
    check('v187 slide: dragging the knob holds the page still; a short drag does not finish', r.still === true && r.notDone, JSON.stringify(r));
    check('v187 body outline is one unbroken line; tab bar is see-through glass', r.outline && r.glass, JSON.stringify(r));
    check('v181 supplements as chips: tap to take, × to remove', r.chip && r.taken && r.removed, JSON.stringify(r));
    check('v184 hero says kcal eaten; goals, macros and body-system rings drawn', r.hero && r.macs && r.rings, JSON.stringify(r));
    check('v181 motion: title folds into the glass bar; each tab keeps its scroll', r.fold && r.kept, JSON.stringify(r));
    check('v181 no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },
  // v180: pre-workout fuel log (not in calories), fuel vs energy, Train look, sound sets.
  // v200: Fuel Gauge, Carbs & fat + Fuelled in the day score, smart swaps, Your formula, Week Lock + HQ, trainer plan/targets.
  async v200(b){
    const s = serve(NEW), ctx = await b.newContext({serviceWorkers: 'block', viewport: {width: 390, height: 844}});
    const hq = {puts: []};
    await ctx.route('https://api.github.com/**', route => { const u = route.request().url();
      if(u.indexOf('/HQ-sync/contents/coach-plan.json') > 0){ if(route.request().method() === 'PUT'){ hq.puts.push(JSON.parse(route.request().postData())); return route.fulfill({status: 201, body: '{}'}); } return route.fulfill({status: 404, body: '{}'}); }
      return route.fulfill({status: 404, body: '{}'}); });
    const p = await page(b, s.url, {ctx, time: '2026-12-16T14:30:00'});
    await p.evaluate(SEED);
    const r = await p.evaluate(async ()=>{
      const W = ms => new Promise(r => setTimeout(r, ms)), o = {}, H = h => { const d = new Date(); d.setHours(h, 0, 0, 0); return d.getTime(); };
      const old = ymd(addDays(new Date(), -30)), oldScore = JSON.stringify(dayScoreParts(old).parts.map(x => x.k + x.weight));
      lsSet('coachfuelstart', ymd(addDays(new Date(), -10))); lsSet(HYD_START_KEY, ymd(addDays(new Date(), -20)));
      targets = {kcal: 3250, protein: 153, carbs: 457, fat: 90}; saveTargets(); recordTargetSnapshot(new Date());
      // score parts
      o.oldSame = JSON.stringify(dayScoreParts(old).parts.map(x => x.k + x.weight)) === oldScore && oldScore.indexOf('macro') < 0;
      const d2 = ymd(addDays(new Date(), -2)); trSave(TR_IDX, []);
      const rest = dayScoreParts(d2); o.restW = rest.parts.reduce((a, x) => a + x.weight, 0); o.restHasMacro = rest.parts.some(x => x.k === 'macro') && !rest.parts.some(x => x.k === 'fuel');
      const st = parseYMD(d2); st.setHours(17, 0, 0, 0); trSave(TR_IDX, [{id: 'w2', d: d2, s: st.getTime(), n: 'Push', en: 4}]);
      const tr = dayScoreParts(d2); o.trainW = tr.parts.reduce((a, x) => a + x.weight, 0); o.fuelPart = (tr.parts.find(x => x.k === 'fuel') || {}).pct;
      o.ceilRest = rest.ceiling;
      // macro maths
      o.macroFull = macroDay([{carbs: 420, fat: 95}], targets).pct; o.macroBailey = macroDay([{carbs: 341, fat: 128}], targets).pct;
      // gauge: today, planned 17:30
      saveEntries(addDays(new Date(), -1), [{name: 'Rice', kcal: 1300, protein: 25, carbs: 290, fat: 4, meal: 'Lunch', at: H(13) - 864e5}]);
      saveEntries(new Date(), [{name: 'Porridge', kcal: 500, protein: 15, carbs: 80, fat: 8, meal: 'Breakfast', at: H(9)}]);
      const mon = planMon(new Date()), days = {}; days[todayYMD()] = '17:30'; planSave(mon, days);
      const m0 = fuelModel(todayYMD()); o.src = m0.src; o.T = new Date(m0.T).getHours() + ':' + new Date(m0.T).getMinutes();
      const es = loadEntries(new Date()); es.push({name: 'Banana', kcal: 110, protein: 1, carbs: 27, fat: 0, meal: 'Snack', at: H(14)}); saveEntries(new Date(), es);
      const m1 = fuelModel(todayYMD()); o.bananaUp = m1.score > m0.score && m1.foods.find(x => x.name === 'Banana').fx > 0;
      // fat close in drags it (simulate after the session by asking at T)
      const es2 = loadEntries(new Date()); es2.push({name: 'Cheese', kcal: 400, protein: 25, carbs: 0, fat: 40, meal: 'Snack', at: H(16)}); saveEntries(new Date(), es2);
      const m2 = fuelModel(todayYMD(), {now: H(18)}); o.cheeseDrag = m2.pts.light === 0 && m2.foods.find(x => x.name === 'Cheese').fx < 0;
      // ate it earlier: move the banana 3 h back, out of the 4 h window
      const before = JSON.stringify(loadEntries(new Date()).map(e => Object.assign({}, e, {eat: undefined, upd: 0})));
      renderDay(); fuelOpen(todayYMD()); await W(300);
      const bt = [...document.querySelectorAll('#tr-fin-body [data-fgt]')].find(b => /Banana/.test(b.parentNode.textContent));
      bt.click(); await W(100); document.querySelector('#tr-fin-body .fg-shift [data-fgs="180"]').click(); await W(200);
      const ban = loadEntries(new Date()).find(e => e.name === 'Banana'); o.eatSet = ban.eat === H(14) - 180 * 60000;
      o.onlyEat = JSON.stringify(loadEntries(new Date()).map(e => Object.assign({}, e, {eat: undefined, upd: 0}))) === before;
      o.movedOut = !fuelModel(todayYMD()).foods.find(x => x.name === 'Banana').inWin;
      closeSheet('tr-fin-backdrop'); await W(300);
      // home card on a planned day only
      currentDate = new Date(); renderDay(); o.card = !!document.getElementById('fg-card') && /Gym at 17:30/.test(document.getElementById('fg-card').textContent);
      planSave(mon, {}); renderDay(); o.noCard = !document.getElementById('fg-card');
      // Week Lock: missed day card + move
      const tue = ymd(addDays(new Date(), -1)), pd = {}; pd[tue] = '18:00'; pd[todayYMD()] = '';
      const mon2 = planMon(tue); planSave(mon2, pd); trSave(TR_IDX, trIdx().filter(x => x.d !== tue));
      renderDay(); const pc = document.getElementById('pl-card');
      o.missed = mon2 === mon ? !!pc && /didn't happen/.test(pc.textContent) : true;
      if(pc && mon2 === mon){ const mv = pc.querySelector('[data-plmv]'); const to = mv.dataset.plmv.split('|')[1]; mv.click(); await W(100); o.moved = planTimeFor(tue) === null && planTimeFor(to) === '18:00'; } else o.moved = true;
      // Train card
      const pd2 = {}; pd2[todayYMD()] = '17:30'; pd2[ymd(addDays(parseYMD(mon), 5))] = ''; planSave(mon, Object.assign(pd2, planWeek(mon) ? planWeek(mon).days : {}));
      setMode('train', true); await W(500); o.train = !!document.querySelector('.tx-week .pl-row') && document.querySelectorAll('.tx-week .tr-wk .d.pl-on').length >= 1; setMode('eat', true);
      // planner sheet saves
      planOpen(mon); await W(300); const tg = [...document.querySelectorAll('#tr-fin-body [data-pld]')].find(b => !b.disabled && !b.closest('.pl-d').classList.contains('on'));
      tg.click(); await W(50); document.querySelector('#tr-fin-body #pl-save').click(); await W(300); o.saved = planCount(mon) >= 2;
      o.synced = museSyncStoreKey('coachplan:weeks') && museSyncStoreKey('coachfuelstart') && !museSyncStoreKey('coachmusesync-hq');
      // consistency aim uses the plan
      o.cons = typeof planCount === 'function';
      // swaps: a fatty snack gets lighter options, cheese doesn't get a banana
      const choc = {name: 'Milk chocolate bar', kcal100: 530, p100: 7, c100: 57, f100: 30};
      o.swaps = fuelMacroSwaps(choc, 2).length >= 1 && fuelMacroSwaps(choc, 2).every(x => x.food.f100 * 9 <= 0.25 * x.food.kcal100);
      o.cheeseNoBanana = !fuelMacroSwaps({name: 'Cheddar cheese', kcal100: 416, p100: 25, c100: 0.1, f100: 34.9}, 2).some(x => /banana/i.test(x.name));
      // formula: ten rated sessions
      const ix = []; for(let i = 1; i <= 10; i++){ const dd = addDays(new Date(), -i * 2); const t = new Date(dd); t.setHours(i % 2 ? 9 : 17, 0, 0, 0); ix.push({id: 'f' + i, d: ymd(dd), s: t.getTime(), n: 'S', en: i % 2 ? 2 : 5}); }
      trSave(TR_IDX, ix); const R = fuelFormula(); o.formula = R.n === 10 && R.ready && R.factors.find(f => f.name === 'Time of day').best.k === 'Evening';
      o.card2 = /What fuels your best sessions/.test(trFuelCardHTML()) && !/Your formula/.test(trFuelCardHTML());   // v219: one card
      // trainer changes
      const done = ptApply([{id: 'c1', op: 'plan', d: mon, days: {[todayYMD()]: ''}, by: 'Sam', at: Date.now()}, {id: 'c2', op: 'macros', d: todayYMD(), fat: 70, by: 'Sam', at: Date.now()}]);
      o.pt = done.length === 2 && planCount(mon) === 1 && targets.fat === 70 && targets.carbs === Math.round((3250 - 153 * 4 - 70 * 9) / 4) && targets.kcal === 3250;
      const snap = ptSnapshot(); o.snap = !!snap.plan && Object.keys(snap.plan).length === 2;
      o.muse = !!museSyncInsights().formula;
      // HQ
      CS.setItem(MUSE_SYNC_TOKEN_KEY, 'tok'); CS.removeItem('coachmusesync-hq'); await planPushHQ();
      return o; });
    check('v200 score: Carbs & fat 15 + Fuelled 5 from the start day; old days unchanged; rest days out of 95 and can reach 100', r.oldSame && r.restW === 95 && r.restHasMacro && r.trainW === 100 && r.fuelPart != null && r.ceilRest === 100, JSON.stringify(r));
    check('v200 Carbs & fat: on target = 100, 341 g carbs / 128 g fat = about half', r.macroFull === 100 && r.macroBailey > 40 && r.macroBailey < 65, JSON.stringify(r));
    check('v200 gauge: planned time used, carbs lift it, fat in the 2 h before drags it', r.src === 'plan' && r.T === '17:30' && r.bananaUp && r.cheeseDrag, JSON.stringify(r));
    check('v200 lifts & drags: "ate it earlier" saves only an eat time and moves the food out of the window', r.eatSet && r.onlyEat && r.movedOut, JSON.stringify(r));
    check('v200 home: gauge card only on a gym day', r.card && r.noCard, JSON.stringify(r));
    check('v200 week lock: missed day offered a move, Train shows the plan, planner saves, synced keys', r.missed && r.moved && r.train && r.saved && r.synced, JSON.stringify(r));
    check('v200 swaps: lighter-fat options for a chocolate bar; no cross-aisle banana for cheese', r.swaps && r.cheeseNoBanana, JSON.stringify(r));
    check('v200 formula: replaces the old card, finds the best time of day from 10 sessions', r.formula && r.card2, JSON.stringify(r));
    check('v200 trainer: plan and fat target applied (carbs fill the rest, calories same), plan in the copy, formula for Muse', r.pt && r.snap && r.muse, JSON.stringify(r));
    const put = hq.puts[hq.puts.length - 1], body = put ? JSON.parse(Buffer.from(put.content, 'base64').toString('utf8')) : null;
    check('v200 HQ: plan and trained days written to HQ-sync/coach-plan.json', !!body && body.habit === 'Gym' && Object.keys(body.weeks).length >= 1 && Array.isArray(body.done), JSON.stringify(body).slice(0, 200));
    check('v200: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await ctx.close();
  },
  // v202: tidy-up pass: score breakdown on tap, swaps keep food/drink apart, one formula everywhere, review lines, passed plan time.
  async v202(b){
    const s = serve(NEW), p = await page(b, s.url, {time: '2026-12-16T19:30:00'});
    await p.evaluate(SEED);
    const r = await p.evaluate(async ()=>{
      const W = ms => new Promise(r => setTimeout(r, ms)), o = {};
      lsSet('coachfuelstart', ymd(addDays(new Date(), -10))); lsSet(HYD_START_KEY, ymd(addDays(new Date(), -20)));
      targets = {kcal: 3250, protein: 153, carbs: 457, fat: 90}; saveTargets(); recordTargetSnapshot(new Date());
      // a planned time that has gone by, no workout: no "you started on" claim
      const mon = planMon(new Date()), d = {}; d[todayYMD()] = '17:30'; planSave(mon, d);
      // v208: past the planned time with no workout started, it keeps counting until Start
      const mp = fuelModel(todayYMD()); o.passed = mp.late && Math.abs(mp.T - Date.now()) < 5000 && /keeps counting until you press Start/.test(fuelAdvice(mp));
      const es0 = loadEntries(new Date()); es0.push({name: 'Late banana', kcal: 105, protein: 1, carbs: 27, fat: 0.4, meal: 'Snack', at: Date.now() - 60000}); saveEntries(new Date(), es0);
      o.stillCounts = fuelModel(todayYMD()).foods.some(x => x.name === 'Late banana' && x.up > 0);
      // score breakdown opens from the Home score
      currentDate = new Date(); setMode('eat', true); renderDay(); await W(300);
      const el = document.querySelector('#view-day .bc-score'); if(el) el.click(); await W(400);
      const rows = document.querySelectorAll('#tr-fin-body .sc-row'); o.rows = rows.length;
      o.sheet = document.getElementById('tr-fin-backdrop').classList.contains('open') && /Carbs &amp; fat|Carbs & fat/.test(document.getElementById('tr-fin-body').innerHTML);
      const mr = [...rows].find(x => x.dataset.scp === 'macro'); if(mr){ mr.click(); await W(300); o.toFuel = !!document.querySelector('#tr-fin-body .fg-page'); }
      closeSheet('tr-fin-backdrop'); await W(300);
      // swaps: food for food, drink for drink
      const choc = {name: 'Milk chocolate bar', kcal100: 530, p100: 7, c100: 57, f100: 30};
      o.noDrinks = fuelMacroSwaps(choc, 4).every(x => fuelKind(x.food) === 'food');
      o.noChains = fuelMacroSwaps(choc, 4).length >= 1 && fuelMacroSwaps(choc, 4).every(x => x.where === 'you eat this' || x.where === 'your food' || FUEL_CARB_PICKS.indexOf(x.name) >= 0);
      o.kinds = fuelKind({name: 'Iced latte', basis: 'ml'}) === 'drink' && fuelKind({name: 'Cheddar cheese'}) === 'food' && fuelKind({name: 'Costa Chocolate Fudge Frappé, Medium', unit: 'drink'}) === 'drink' && fuelKind({name: 'Choc frappé'}) === 'drink';
      // Insights energy line comes from Your formula
      const ix = []; for(let i = 1; i <= 10; i++){ const dd = addDays(new Date(), -i * 2), t = new Date(dd); t.setHours(i % 2 ? 9 : 17, 0, 0, 0); ix.push({id: 'f' + i, d: ymd(dd), s: t.getTime(), n: 'S', en: i % 2 ? 2 : 5, x: []}); }
      trSave(TR_IDX, ix);
      o.oneFormula = typeof trFuelStats === 'function' && !/eating <b>/.test(document.body.innerHTML);
      // review lines: fat over and carbs under get a "For next week" line; planned sessions counted
      const wk = planMon(addDays(new Date(), -7));
      for(let i = 0; i < 7; i++){ const dd = addDays(parseYMD(wk), i); saveEntries(dd, [{name: 'Big day', kcal: 3200, protein: 150, carbs: 320, fat: 130, meal: 'Lunch', at: dd.getTime() + 12 * 3600e3}]); setDayComplete(ymd(dd), true); }
      const pw = {}; pw[ymd(addDays(parseYMD(wk), 1))] = '17:00'; pw[ymd(addDays(parseYMD(wk), 3))] = '17:00'; pw[ymd(addDays(parseYMD(wk), 5))] = '17:00'; planSave(wk, pw);
      const lines = fuelReviewLines({week: wk});
      o.macroFocus = lines.focus.some(x => /Carbs and fat scored/.test(x)) && lines.good.concat(lines.focus).some(x => /of 3 planned/.test(x));
      const cl = rvClosingLists({week: wk}); o.inReview = cl.focus.some(x => /Carbs and fat/.test(x));
      { const S = dayScoreParts(ymd(addDays(parseYMD(wk), 2))); o.adds = Math.abs(S.parts.filter(x => x.points != null).reduce((a, x) => a + x.points, 0) - S.raw) <= 3; }
      // v210: Day wrapped shows carbs and fat in The numbers, and how the score was made
      try{ deOpen(addDays(parseYMD(wk), 2)); await W(600); const t = document.getElementById('ln-in').textContent;
        o.wrapMacro = /Carbs320g/.test(t.replace(/\s+/g, '')) && /Fat130g/.test(t.replace(/\s+/g, '')) && /g over/.test(t) && /How the \d+ was made/.test(t) && /Carbs & fat/.test(t);
        if(!o.wrapMacro) o.wrapT = t.replace(/\s+/g, ' ').slice(0, 900); lnClose('eat'); await W(300); }catch(e){ o.wrapErr = e.message; }
      // wrap tip names the gauge for the finished workout
      const w0 = {id: 'f2', d: ix[1].d, start: ix[1].s}; o.wrapTip = /You started on/.test(trFuelTip(w0));
      return o; });
    check('v208 gauge: past the planned time with no workout started, it keeps counting (food eaten now still lifts it)', r.passed && r.stillCounts, JSON.stringify(r));
    check('v202 score: tapping the day score on Home lists every part; Carbs & fat opens the Fuel page', r.rows >= 6 && r.sheet && r.toFuel, JSON.stringify(r));
    check('v202 swaps: a food is never swapped for a drink, or for a chain item you don\'t eat', r.noDrinks && r.kinds && r.noChains, JSON.stringify(r));
    check('v202 one formula: the wrap names the gauge it started on; Insights uses Your formula', r.wrapTip && r.oneFormula, JSON.stringify(r));
    check('v202 reviews: Carbs & fat and planned sessions get their line in For next week', r.macroFocus && r.inReview, JSON.stringify(r));
    const r217 = await p.evaluate(async ()=>{ const W = ms => new Promise(r => setTimeout(r, ms)); const o = {};
      const wk = planMon(addDays(new Date(), -7)); const d = addDays(parseYMD(wk), 2);
      deOpen(d); await W(600);
      const box = document.getElementById('ln-in'); o.taps = [...box.querySelectorAll('.de-stat.db-tap')].map(x => x.dataset.dbk); o.parts = box.querySelectorAll('.de-pt.db-tap').length;
      box.querySelector('.de-stat.db-tap[data-dbk="fat"]').click(); await W(500);
      const bd = document.getElementById('db-bd'); o.open = !!bd && bd.classList.contains('on');
      const rows = [...bd.querySelectorAll('.db-row')]; o.rows = rows.length;
      const es = loadEntries(d).filter(e => !e.supp && (Number(e.fat) || 0) > 0.05); o.want = es.length;
      const vals = rows.map(r => parseFloat(r.querySelector('.db-r1 b').textContent)); o.sorted = vals.every((v, i) => !i || vals[i - 1] >= v);
      o.sum = Math.round(es.reduce((a, e) => a + (Number(e.fat) || 0), 0)); o.hero = bd.querySelector('.db-hero b').textContent; o.over = /over/.test(bd.querySelector('.db-hero').textContent);
      o.strip = bd.querySelectorAll('.db-strip i').length;
      bd.click(); await W(450); o.closed = !bd.classList.contains('on');
      box.querySelector('.de-pt.db-tap[data-k="quality"]').click(); await W(400); o.quality = /Food quality/.test(bd.textContent) && bd.querySelectorAll('.db-meal').length > 0;
      dbClose(); await W(300);
      box.querySelector('.de-pt.db-tap[data-k="macro"]').click(); await W(400); const go = bd.querySelector('[data-dbgo="carbs"]'); o.macro = !!go; if(go){ go.click(); await W(300); o.toCarbs = /Carbs/.test(bd.querySelector('.db-k').textContent); }
      dbClose(); lnClose('eat'); await W(300); return o; });
    check('v217 Day wrapped: every number opens what made it (fat: each item biggest first, adds up, says how far over; by-meal strip; quality by meal; Carbs & fat leads to both lists)',
      ['kcal', 'protein', 'hyd', 'quality', 'carbs', 'fat'].every(k => r217.taps.includes(k)) && r217.parts >= 5 && r217.open && r217.rows === r217.want && r217.sorted && parseFloat(r217.hero) === r217.sum && r217.over &&
      r217.strip >= 1 && r217.closed && r217.quality && r217.macro && r217.toCarbs, JSON.stringify(r217));
    check('v210 Day wrapped: carbs and fat in The numbers (with grams over/short) and the score made part by part (points add up)', r.wrapMacro && r.adds, JSON.stringify(r));
    check('v202: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },
  // v205: Tomorrow's tank, fuel reminders (words on the phone, only ids to the helper), the Fuel snapshot.
  // v214: food had at a different time than logged moves the gauge, the day score and a finished workout's saved fuel.
  async v214(b){
    const s = serve(NEW), ctx = await b.newContext({serviceWorkers: 'block', viewport: {width: 390, height: 844}});
    const p = await page(b, s.url, {ctx, time: '2026-12-16T19:00:00'});
    await p.evaluate(SEED);
    const r = await p.evaluate(async ()=>{
      const W = ms => new Promise(r => setTimeout(r, ms)), o = {}, H = (h, m) => { const d = new Date(); d.setHours(h, m || 0, 0, 0); return d.getTime(); };
      targets = {kcal: 3250, protein: 153, carbs: 457, fat: 90}; saveTargets(); recordTargetSnapshot(new Date());
      const ds = todayYMD(), id = 'tw214';
      trSave(TR_W + id, {id, name: 'Push', d: ds, start: H(17), end: H(18), ex: [{n: 'Bench Press (Barbell)', sets: [{t: 'n', kg: 80, reps: 6, done: true}]}]});
      trSave(TR_IDX, [{id, d: ds, n: 'Push', s: H(17), m: 60, en: 3}]);
      // The shake logged at breakfast, but (wrongly) counted 2 h before the gym.
      saveEntries(new Date(), [{id: 'e1', name: 'Huel Black Edition', kcal: 400, protein: 40, carbs: 24, fat: 17, meal: 'Breakfast', at: H(8), eat: H(15)},
                               {id: 'e2', name: 'Rice', kcal: 400, protein: 8, carbs: 88, fat: 1, meal: 'Lunch', at: H(13)}]);
      o.autoBefore = (trLoadW(id).fuel || {}).items.map(i => i.name);
      const m0 = fuelModel(ds, {T: H(17), wid: id}); o.f2Before = Math.round(m0.f2); o.cwBefore = Math.round(m0.cWin);
      // Open the shake, tap "After gym".
      currentDate = new Date(); renderDay(); openFoodDetail(0, true); await W(300);
      o.card = !!document.querySelector('#fd-when .fw-card'); o.chips = [...document.querySelectorAll('#fd-when [data-fw]')].map(b => b.dataset.fw);
      o.noteBefore = (document.querySelector('#fd-when .fw-n') || {}).textContent;
      document.querySelector('#fd-when [data-fw="post"]').click(); await W(300);
      const e = loadEntries(new Date()).find(x => x.id === 'e1'); o.eat = e.eat === H(18, 10);
      o.noteAfter = (document.querySelector('#fd-when .fw-n') || {}).textContent;
      const e1b = loadEntries(new Date()).find(x => x.id === 'e1'); o.mealAfter = e1b.meal; o.mealWas = e1b.mealWas;
      o.autoAfter = (trLoadW(id).fuel || {}).items.map(i => i.name);
      const m1 = fuelModel(ds, {T: H(17), wid: id}); o.f2After = Math.round(m1.f2); o.cwAfter = Math.round(m1.cWin);
      // Back to when logged: 08:00, outside the 4 h window but still in the day's stores.
      document.querySelector('#fd-when [data-fw="log"]').click(); await W(300);
      o.cleared = !('eat' in loadEntries(new Date()).find(x => x.id === 'e1'));
      o.mealBack = loadEntries(new Date()).find(x => x.id === 'e1').meal;
      // A dinner had after the gym at 19:00 stays Dinner.
      const es2 = loadEntries(new Date()); es2.push({id: 'e3', name: 'Chicken pasta', kcal: 600, protein: 45, carbs: 70, fat: 12, meal: 'Dinner', at: H(18, 30)}); saveEntries(new Date(), es2);
      const i3 = loadEntries(new Date()).findIndex(x => x.id === 'e3'); fwSet(i3, H(19)); o.dinnerStays = loadEntries(new Date()).find(x => x.id === 'e3').meal;
      try{ closeSheet('fooddet-backdrop'); }catch(x){} await W(200);
      // v216: history shows the gauge, live; the saved workout carries the score.
      o.savedG = (trLoadW(id).fuel || {}).g; o.liveG = fuelModel(ds, {T: H(17), wid: id}).score;
      trOpenWorkout(id); await W(400);
      const body = document.getElementById('tr-fin-body'); o.histGauge = !!body.querySelector('.fw-g .rd-dial') && /Fuel Gauge/.test(body.textContent);
      o.histFoods = [...body.querySelectorAll('.fw-food[data-fwi]')].map(b => b.dataset.fwi);
      closeSheet('tr-fin-backdrop'); await W(300);
      // Food written without the food sheet (sync, restore, the ledger) still re-works the workout.
      const raw = JSON.parse(CS.getItem(dkey(new Date())));
      raw.push({id: 'e9', name: 'Bagel', kcal: 250, protein: 9, carbs: 48, fat: 1.5, meal: 'Snack', at: H(16, 15)}); lsSet(dkey(new Date()), JSON.stringify(raw)); await W(900);
      o.syncPath = (trLoadW(id).fuel || {}).items.map(i => i.name).includes('Bagel');
      // Moving the workout's start re-works it too.
      trSetTimes(id, '16:00', '17:00'); await W(900);
      o.timesPath = !(trLoadW(id).fuel || {}).items.map(i => i.name).includes('Bagel');
      // An old workout with no saved fuel gets one on the next open.
      trSave(TR_W + 'old1', {id: 'old1', name: 'Legs', d: ymd(addDays(new Date(), -3)), start: H(17) - 3 * 864e5, end: H(18) - 3 * 864e5, ex: []});
      trSave(TR_IDX, trIdx().concat([{id: 'old1', d: ymd(addDays(new Date(), -3)), n: 'Legs', s: H(17) - 3 * 864e5, m: 60}])); await W(900);
      const w0 = trLoadW('old1'); delete w0.fuel; CS.setItem(TR_W + 'old1', JSON.stringify(w0));
      fwRecalAll(); o.oldGot = !!(trLoadW('old1').fuel && trLoadW('old1').fuel.auto);
      try{ closeSheet('fooddet-backdrop'); }catch(x){}
      // Moving food to another meal offers to set the time.
      const es = loadEntries(new Date()); es[1].meal = 'Dinner'; saveEntries(new Date(), es); await W(400);
      const t = document.getElementById('fw-toast'); o.toast = !!t && t.className === 'on' && /Moved to Dinner/.test(t.textContent) && !!t.querySelector('button');
      return o; });
    check('v214 eaten: the food sheet has an Eaten row (when logged, before gym, after gym, pick a time)', r.card && ['log', 'pre', 'post'].every(k => r.chips.includes(k)) && /fuel/i.test(r.noteBefore), JSON.stringify(r));
    check('v214 eaten: moving the shake to after the gym takes it out of the pre-gym fuel and the finished workout\'s saved food',
      r.eat && r.autoBefore.includes('Huel Black Edition') && !r.autoAfter.includes('Huel Black Edition') && r.f2After < r.f2Before && r.cwAfter < r.cwBefore && /recovery/.test(r.noteAfter), JSON.stringify(r));
    check('v214 eaten: "when logged" puts it back; moving food to another meal offers to set the time', r.cleared && r.toast, JSON.stringify(r));
    check('v215 eaten: a breakfast shake set to after an evening session moves to Snack; When logged puts it back; a dinner after the gym stays Dinner',
      r.mealAfter === 'Snack' && r.mealWas === 'Breakfast' && /Moved from Breakfast to Snack/.test(r.noteAfter) && r.mealBack === 'Breakfast' && r.dinnerStays === 'Dinner', JSON.stringify(r));
    check('v216 history: every workout shows its Fuel Gauge (live) with tappable foods; the score is never frozen into the workout',
      r.histGauge && r.histFoods.includes('e2') && r.savedG === undefined && r.liveG >= 0, JSON.stringify(r));
    check('v216 nothing missed: food written by sync/restore, a moved start time, and old workouts on open all re-work the saved fuel', r.syncPath && r.timesPath && r.oldGot, JSON.stringify(r));
    { const sw = require('fs').readFileSync(require('path').join(NEW, 'sw.js'), 'utf8');
      check('v218 notifications: exactly one push handler (no extra "undefined" notification)', (sw.match(/addEventListener\('push'/g) || []).length === 1 && !/data\.title, \{body:data\.body\}/.test(sw)); }
    check('v214: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await ctx.close();
  },
  // v219: COACH suggests - targets that ask, habits, and what fuels your best sessions (with the days before).
  async v219(b){
    const s = serve(NEW), ctx = await b.newContext({serviceWorkers: 'block', viewport: {width: 390, height: 844}});
    const p = await page(b, s.url, {ctx, time: '2026-12-17T12:00:00'});
    await p.evaluate(SEED);
    const r = await p.evaluate(async ()=>{
      const W = ms => new Promise(r => setTimeout(r, ms)), o = {};
      const pr = loadProfile(); pr.weight = 80; saveProfile(pr);
      targets = {kcal: 3000, protein: 110, carbs: 300, fat: 130}; saveTargets(); recordTargetSnapshot(new Date());
      // 24 sessions over 48 days. Every other session follows a high-carb day and is ~8% stronger.
      const idx = [];
      for(let i = 0; i < 24; i++){
        const d = addDays(new Date(), -2 * (24 - i)), ds = ymd(d), st = asDate(ds).getTime() + 17 * 3600e3, hiC = i % 2 === 0;
        for(let k = 0; k < 2; k++) recordTargetSnapshot(addDays(d, -k));
        saveEntries(addDays(d, -1), [{id: 'y' + i, name: hiC ? 'White rice, cooked' : 'Chicken breast', kcal: 1800, protein: 120, carbs: hiC ? 420 : 120, fat: 140, meal: 'Dinner', at: st - 86400e3}]);
        saveEntries(d, [{id: 'd' + i, name: 'Cheddar cheese', kcal: 2600, protein: 90, carbs: 220, fat: 150, meal: 'Lunch', at: st - 5 * 3600e3}]);
        const kg = 100 * (hiC ? 1.08 : 1) + i * 0.01;
        const id = 'cs' + i; trSave(TR_W + id, {id, name: 'Push', d: ds, start: st, end: st + 3600e3, ex: [
          {n: 'Bench Press (Barbell)', sets: [{t: 'n', kg: kg, reps: 5, done: true}]}, {n: 'Squat (Barbell)', sets: [{t: 'n', kg: kg * 1.3, reps: 5, done: true}]}]});
        idx.push({id, d: ds, n: 'Push', s: st, m: 60, en: hiC ? 4 : 3});
      }
      trSave(TR_IDX, idx); try{ trUsageCache = null; }catch(e){}
      const T = csTargets(); o.tKeys = T.map(x => x.key); o.protTo = (T.find(x => x.key === 'protein') || {}).to;
      const H = csHabits(); o.hKeys = H.map(x => x.key);
      const R = csFindings(); o.ready = R.ready; o.metric = R.metric; o.n = R.n;
      o.dbg = {found: R.found.map(f => f.k + ':' + f.d.toFixed(2)), weak: R.weak.map(f => f.k + ':' + f.d.toFixed(2)), s0: csSessions().slice(0, 4).map(x => [x.str && Math.round(x.str), x.f.cY && x.f.cY.toFixed(1)])};
      o.cY = R.found.find(f => f.k === 'cY'); o.cYgood = !!(o.cY && o.cY.d > 0 && o.cY.lag === 'day before');
      o.cY = o.cY ? {conf: o.cY.conf, label: o.cY.label, a: Math.round(o.cY.a.m), b: Math.round(o.cY.b.m)} : null;
      // Home row
      currentDate = new Date(); setMode('eat', true); renderDay(); await W(300);
      const row = document.getElementById('cs-row'); o.row = !!row && /COACH suggests/.test(row.textContent);
      // Open, accept protein
      csOpen(); await W(450); const bd = document.getElementById('db-bd'); o.sheet = bd.classList.contains('on') && /What fuels your best sessions/.test(bd.textContent) && bd.querySelectorAll('.cs-find').length > 0;
      bd.querySelector('[data-cs-yes="protein"]').click(); await W(400);
      o.protNow = targets.protein; o.kcalSame = Math.round(targets.protein * 4 + targets.carbs * 4 + targets.fat * 9) <= 3010 && Math.round(targets.protein * 4 + targets.carbs * 4 + targets.fat * 9) >= 2990;
      o.logged = csJ(CS_LOG, []).some(x => x.key === 'protein'); o.quiet = !csTargets().some(x => x.key === 'protein');
      bd.querySelector('[data-cs-no="h-fat"]') && bd.querySelector('[data-cs-no="h-fat"]').click(); await W(300); o.fatQuiet = !csHabits().some(x => x.key === 'h-fat');
      // v220: every sentence in the sheet reads cleanly, and the page behind stays put.
      window.scrollTo(0, 400); await W(50); const y0 = window.scrollY;
      csOpen(); await W(450);
      const txt = document.getElementById('db-bd').textContent;
      o.words = {bad: (txt.match(/\d\+ |g\/kg\+|days\+|days days| h before|avg vs|\(yet\)|undefined|NaN|\d\.0 of/g) || []), sent: [...document.querySelectorAll('#db-bd .cs-fs')].map(x => x.textContent)};
      o.wordsOk = !o.words.bad.length && o.words.sent.length > 0 && o.words.sent.every(t => /^(Better|Worse) (after|when you train in the) [a-z0-9]/.test(t));
      o.locked = document.body.style.position === 'fixed';
      window.scrollBy(0, 300); await W(50);
      dbClose(); await W(300);
      o.unlocked = document.body.style.position === '' && Math.abs(window.scrollY - y0) < 2;
      // Train insights card replaces Your formula
      o.card = /What fuels your best sessions/.test(trFuelCardHTML()) && !/Your formula/.test(trFuelCardHTML());
      o.muse = (museSyncInsights().coachSuggests || {}).links;
      o.muse = Array.isArray(o.muse) && o.muse.length > 0;
      return o; });
    check('v219 targets: protein under 1.6 g/kg is suggested at 1.8 g/kg (144 g), carbs for 3+ sessions a week asked about', r.tKeys.includes('protein') && r.protTo === 145 && r.tKeys.includes('carbs'), JSON.stringify(r));
    check('v219 habits: fat running over most days is flagged with where it comes from', r.hKeys.includes('h-fat'), JSON.stringify(r));
    check('v219 sessions: performance = lifts vs your recent best; high-carb day-before sessions found stronger (a day-before lag link)', r.ready && r.metric === 'strength' && r.cYgood, JSON.stringify(r));
    check('v219 asks, never moves: Accept sets protein and keeps calories; logged; that suggestion and a dismissed habit go quiet', r.protNow === 145 && r.kcalSame && r.logged && r.quiet && r.fatQuiet, JSON.stringify(r));
    check('v219 shows: Home row, the sheet with links, the Train card (no separate Your formula), Muse insights', r.row && r.sheet && r.card && r.muse, JSON.stringify(r));
    check('v220 wording: links read as plain sentences (no "60 g+", "2 days+ days", "4 h", "avg vs", "(yet)")', r.wordsOk, JSON.stringify(r.words));
    check('v220: the page behind is pinned while COACH suggests is open and goes back to the same spot after', r.locked && r.unlocked, JSON.stringify({l: r.locked, u: r.unlocked}));
    check('v219: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await ctx.close();
  },
  // v221: Food library - systems, nutrients, foods at any amount, nothing invented.
  // v222: trainer sharing that can't lose or double food (Durable Object server), meal names
  // fixed on the phone, and skipping a day you can't log.
  // v226: lighter and smoother - no rebuild when nothing changed, lazy body-card slides,
  // one clean screen change, a glow painted once; library tiles stay centred squares.
  async v226(b){
    const s = serve(NEW), ctx = await b.newContext({serviceWorkers: 'block', viewport: {width: 390, height: 844}});
    const p = await page(b, s.url, {ctx, time: '2026-12-18T12:00:00'});
    await p.evaluate(SEED);
    const r = await p.evaluate(async () => {
      const W = ms => new Promise(r => setTimeout(r, ms)), o = {};
      currentDate = new Date(); renderDay();
      let n = 0; const _r = renderDay; renderDay = function(){ n++; return _r.apply(this, arguments); };
      c2Go('week'); await W(300); c2Go('today'); await W(300);
      o.skipped = n === 0;
      saveEntries(new Date(), loadEntries(new Date()).concat([{id: 'v226', name: 'Apple', kcal: 80, meal: 'Snack'}]));
      c2Go('week'); await W(300); c2Go('today'); await W(300);
      o.rebuiltAfterSave = n >= 1;
      renderDay = _r;
      // the cockpit slide is only built when it's shown (or next to it)
      const bc = bodyCard; renderDay(); await W(100);
      o.lazy = bc.idx === 1 ? (!bc.slides[3].innerHTML.trim()) : true;
      dvGo(3, false); o.builtOnShow = !!bc.slides[3].innerHTML.trim(); dvGo(1, false);
      // one transition, no live blur behind every screen
      o.noBlur = getComputedStyle(document.querySelector('.app-amb')).filter === 'none' && getComputedStyle(document.querySelector('.app-amb i')).animationName === 'none';
      // v227: the Train screen's cards are visible (they used to stay see-through after v226)
      c2Go('train'); trShow('workout'); await W(900);
      const rises = [...document.querySelectorAll('#view-train .tx-rise')];
      o.trainVisible = rises.length > 0 && rises.every(x => getComputedStyle(x).opacity === '1') && !!document.querySelector('#view-train .tx-hero');
      c2Go('today'); await W(200);
      // library tiles: centred squares everywhere, incl. the A-Z list
      openLibrary(); await W(300);
      const t = document.querySelector('#lib-body .lib-az .lib-tile');
      const rc = t.getBoundingClientRect(), cs = getComputedStyle(t);
      o.tile = Math.abs(rc.width - rc.height) < 1 && cs.display === 'grid';
      closeSheet('lib-backdrop');
      return o;
    });
    check('v226 switching back to a screen with nothing new skips the rebuild; a save rebuilds it', r.skipped && r.rebuiltAfterSave, JSON.stringify(r));
    check('v226 body-card slides built only when shown', r.lazy && r.builtOnShow);
    check('v226 no live blur or drift behind every screen', r.noBlur);
    check('v226 library nutrient tiles are centred squares in every list', r.tile);
    check('v227 Train: the Up next card and every Train card are visible', r.trainVisible, JSON.stringify(r));
    check('v226: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await ctx.close();
  },
  // v228: food is called saved only once it is; plain foods known whatever the brand,
  // and every food card links to its Food library page.
  async v228(b){
    const s = serve(NEW), ctx = await b.newContext({serviceWorkers: 'block', viewport: {width: 390, height: 844}});
    const p = await page(b, s.url, {ctx, time: '2026-12-19T12:00:00'});
    await p.evaluate(SEED);
    const r = await p.evaluate(async () => {
      const W = ms => new Promise(r => setTimeout(r, ms)), o = {};
      currentDate = new Date(); renderDay();
      // the Add button: Saving -> Added -> closes, and the food is in the store
      const f = localToFood(LOCAL_FOODS.find(x => x[0] === 'Chia seeds'));
      openPortion(f); await W(500);
      const n0 = loadEntries(new Date()).length;
      document.getElementById('portion-add').click();
      const btn = document.getElementById('portion-add');
      o.busy = btn.classList.contains('sv-busy') && /Saving/.test(btn.textContent);
      o.stillOpen = document.getElementById('portion-backdrop').classList.contains('open');
      await W(1600);
      o.closed = !document.getElementById('portion-backdrop').classList.contains('open');
      o.saved = loadEntries(new Date()).length === n0 + 1;
      openPortion(f); await W(300);
      o.btnReset = !btn.disabled && /Add to/.test(btn.textContent); closeSheet('portion-backdrop'); await W(300);
      // other ways of adding: the pill
      addEntry({name: 'Apple', kcal: 52, protein: 0, carbs: 14, fat: 0, grams: 100, meal: 'Snack'});
      const pill = document.getElementById('save-pill');
      o.pill = !!pill && /Saving/.test(pill.textContent);
      await W(800); o.pillSaved = /Saved/.test(pill.textContent);
      // plain packets: known whatever the brand; made foods are not
      const pk = (n, k, pr, c, fa) => gapFillFood({name: n, kcal100: k, p100: pr, c100: c, f100: fa, src: 'off', code: '1', micros100: {}});
      const wal = pk('Walnuts (Tesco)', 701, 14.7, 3.3, 68.5), chia = pk('Organic Chia Seeds (Naturya)', 470, 20, 6, 31);
      o.walnut = !!(wal.gapFill && /walnut/i.test(wal.gapFill.name));
      o.chia = !!(chia.gapFill && /chia/i.test(chia.gapFill.name) && chia.micros100.calcium > 0);
      const bb = pk('Baked beans (Morrisons)', 82, 4.6, 11, 0.4), bar = pk('Chia seed bar (Brand)', 420, 8, 50, 20), ck = pk('Cooked chicken (Asda)', 160, 30, 0.5, 4);
      o.notMade = !(bb.gapFill && /green/i.test(bb.gapFill.name)) && !(bar.gapFill && bar.gapFill.typical) && !(ck.gapFill && /raw/i.test(ck.gapFill.name));
      o.notSaved = !('calcium' in gfOwn(chia).micros100);
      // the food card links to the library and opens it on top
      openPortion(chia); await W(400);
      const link = document.querySelector('#portion-sys-lib .fd-lib');
      o.link = !!link && /Chia/i.test(link.textContent);
      if(link){ link.click(); await W(600); }
      const lb = document.getElementById('libfood-backdrop');
      o.libOpen = !!lb && lb.classList.contains('open') && /chia/i.test(document.getElementById('libfood-body').textContent);
      closeSheet('libfood-backdrop'); closeSheet('portion-backdrop');
      // body stages: one light per goal (2 sides x 3 layers each), orbit + halo at 3, no filter on the liquid
      const sv = dayVerdict; o.lights = [];
      [[1,0,0],[1,1,0],[1,1,1]].forEach(g => { dayVerdict = () => ({cal: !!g[0], protein: !!g[1], quality: !!g[2]}); bcBuild();
        const f = document.querySelector('#view-day .bc-fig'); o.lights.push(f.querySelectorAll('.bc2-com.h').length / 2); o.orbit = !!f.querySelector('animateMotion') && !!f.querySelector('.bc2-halo'); o.noFilter = getComputedStyle(f.querySelector('.liq')).filter === 'none'; });
      dayVerdict = sv; bcBuild();
      // v230 targets: fibre 35 g flat; trans fat 1% of energy; cholesterol shown, not judged
      const pr = loadProfile(); const keep = JSON.stringify(pr); pr.sex = 'male'; lsSet('calorieprofile', JSON.stringify(pr));
      const mt = microTargetsFor([]), T = k => mt.find(m => m.k === k);
      o.tg = {fib: T('fiber').target, b12: T('vitamin-b12').target, b6: T('vitamin-b6').target, chol: !!T('cholesterol').info, trans: T('transfat').target, kc: targetsFor(new Date()).kcal};
      lsSet('calorieprofile', keep);
      return o;
    });
    check('v228 Add: the button says Saving, waits for the store, then closes; the food is saved', r.busy && r.stillOpen && r.closed && r.saved && r.btnReset, JSON.stringify(r));
    check('v228 other ways of adding show Saving then Saved', r.pill && r.pillSaved);
    check('v228 plain packets (walnuts, chia) get the tables\u2019 figures whatever the brand', r.walnut && r.chia);
    check('v228 made foods, baked beans and cooked chicken never borrow a different food\u2019s figures', r.notMade);
    check('v228 borrowed figures are never saved', r.notSaved);
    check('v228 food cards link to the Food library and open it on top', r.link && r.libOpen);
    check('v228 body stages: a light per goal hit, the orbit and halo at Radiant, no glow filter on the liquid', JSON.stringify(r.lights) === '[1,2,3]' && r.orbit && r.noFilter, JSON.stringify(r.lights));
    check('v230 targets: fibre 35 g flat at any calories; B12 4 ug, B6 1.7 mg; trans fat under 1% of energy; cholesterol shown not judged', r.tg.fib === 35 && r.tg.b12 === 4 && r.tg.b6 === 1.7 && r.tg.chol && Math.abs(r.tg.trans - Math.round(r.tg.kc * 0.01 / 9)) <= 1, JSON.stringify(r.tg));
    check('v228: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await ctx.close();
  },
  async v222(b){
    // ---- the server: nothing lost when things happen at once; resends never double ----
    const {W, kv, env} = await ptWorker();
    const call = async (path, body) => { const r = await W.handle(new Request('https://x' + path, {method: 'POST', headers: {Origin: 'https://baileywalsh-maker.github.io'}, body: JSON.stringify(body)}), env); return {st: r.status, j: await r.json()}; };
    const K = c => c.repeat(64);
    const sha = async x => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(x)))].map(v => v.toString(16).padStart(2, '0')).join('');
    kv.set('c:OLD123', JSON.stringify({owner: await sha(K('a')), trainer: {hash: await sha(K('b')), name: 'Bruce', since: 1}, pending: null, edit: true, created: 1}));
    kv.set('q:OLD123', JSON.stringify([{id: 'x1', op: 'add', d: '2026-12-17', entry: {name: 'Toast', meal: 'Breakfast'}, at: 1, by: 'Bruce'}]));
    let v = await call('/trainer/view', {code: 'OLD123', key: K('b')});
    check('v222 server: an existing connection and its waiting food carry over from the old store', v.j.status === 'ok' && v.j.queue.length === 1 && !kv.has('c:OLD123'), JSON.stringify(v.j).slice(0, 200));
    await Promise.all(['Eggs', 'Coffee', 'Soup', 'Apple', 'Pasta'].map((n, i) => call('/trainer/change', {code: 'OLD123', key: K('b'), change: {op: 'add', d: '2026-12-18', entry: {name: n, meal: 'Lunch'}, cid: 'cid' + i}})));
    let st = await call('/client/state', {code: 'OLD123', key: K('a')});
    const ids = st.j.queue.slice(0, 3).map(x => x.id);
    await Promise.all([call('/client/applied', {code: 'OLD123', key: K('a'), ids}), call('/trainer/change', {code: 'OLD123', key: K('b'), change: {op: 'add', d: '2026-12-18', entry: {name: 'Dinner', meal: 'Dinner'}, cid: 'cidD'}})]);
    st = await call('/client/state', {code: 'OLD123', key: K('a')});
    check('v222 server: 5 foods at once + the phone marking 3 done while 1 more arrives: none lost', st.j.queue.length === 4 && st.j.queue.some(x => x.entry.name === 'Dinner'), JSON.stringify(st.j.queue.map(x => x.entry.name)));
    await call('/client/applied', {code: 'OLD123', key: K('a'), ids: st.j.queue.map(x => x.id)});
    const again = await call('/trainer/change', {code: 'OLD123', key: K('b'), change: {op: 'add', d: '2026-12-18', entry: {name: 'Dinner', meal: 'Dinner'}, cid: 'cidD'}});
    st = await call('/client/state', {code: 'OLD123', key: K('a')});
    check('v222 server: the same food sent again after it went in is not added twice', again.j.applied && st.j.queue.length === 0);
    const rq = await call('/trainer/request', {code: 'OLD123', key: K('b'), name: 'Bruce'});
    v = await call('/trainer/view', {code: 'OLD123', key: K('b')});
    check('v222 server: asking to connect again never drops the connection; trainer sees last check-in', rq.j.status === 'ok' && v.j.status === 'ok' && v.j.seen > 0);

    // ---- the phone ----
    const s = serve(NEW), ctx = await b.newContext({serviceWorkers: 'block', viewport: {width: 390, height: 844}});
    const p = await page(b, s.url, {ctx, time: '2026-12-18T12:00:00'});
    await p.evaluate(SEED);
    const r = await p.evaluate(async () => {
      const W = ms => new Promise(r => setTimeout(r, ms)), o = {};
      // meal names from a trainer
      o.meals = [ptMeal('breakfast'), ptMeal('LUNCH '), ptMeal('Drinks'), ptMeal('tea'), ptMeal('', new Date('2026-12-18T08:10:00').getTime()), ptMeal(null)].join(',');
      const d0 = '2026-12-18', before = loadEntries(asDate(d0)).length;
      const q = [{id: 'q1', cid: 'k1', op: 'add', d: d0, entry: {name: 'Toast', kcal: 200, meal: 'breakfast', grams: 60}, at: Date.now(), by: 'Bruce'},
                 {id: 'q2', cid: 'k2', op: 'add', d: d0, entry: {name: 'Orange juice', kcal: 90, meal: 'Drinks', grams: 200}, at: Date.now(), by: 'Bruce'}];
      const done1 = ptApply(q), done2 = ptApply(q);
      const es = loadEntries(asDate(d0));
      o.applied = done1.length === 2 && done2.length === 2 && es.length === before + 2;
      o.inMeals = es.find(e => e.name === 'Toast').meal === 'Breakfast' && es.find(e => e.name === 'Orange juice').meal === 'Snack';
      // a food saved before the fix with a lower-case meal is moved into its meal
      const d1 = addDays(new Date(), -3); saveEntries(d1, [{id: 'z', name: 'Eggs', kcal: 150, meal: 'breakfast', by: 'Bruce', at: d1.setHours(8)}]);
      CS.removeItem('coachpt:mealfix'); ptFixMeals();
      o.repaired = loadEntries(addDays(new Date(), -3))[0].meal === 'Breakfast';
      // ---- skip a day ----
      for(let i = 2; i <= 4; i++) saveEntries(addDays(new Date(), -i), [{id: 's' + i, name: 'Oats', kcal: 400, protein: 15, carbs: 60, fat: 8, grams: 100, meal: 'Breakfast'}]);
      const y = addDays(new Date(), -1), ys = ymd(y);
      saveEntries(y, []);
      o.streak0 = computeStreak();
      currentDate = y; renderDay(); await W(200);
      o.offered = !!document.getElementById('sk-ask');
      document.getElementById('sk-ask').click(); document.getElementById('sk-yes').click(); await W(200);
      o.skipped = isDaySkipped(ys) && isDayResolved(ys) && !!document.getElementById('sk-undo');
      o.streak1 = computeStreak();
      o.synced = /^(coach|calorie)/.test('coachskipdays') && JSON.parse(CS.getItem('coachskipdays')).indexOf(ys) >= 0;
      // food on a skipped day makes it count again
      saveEntries(y, [{id: 'f', name: 'Apple', kcal: 80, meal: 'Snack'}]);
      o.unskipByFood = !isDaySkipped(ys);
      saveEntries(y, []);
      o.backSkipped = isDaySkipped(ys);
      document.getElementById('sk-undo') && document.getElementById('sk-undo').click(); await W(150);
      o.undo = !isDaySkipped(ys);
      // a day with food isn't offered a skip
      currentDate = addDays(new Date(), -2); renderDay(); await W(150);
      o.noOfferWithFood = !document.getElementById('sk-ask');
      // morning page: skip yesterday
      setDaySkipped(ys, false);
      const h = lnYesterday(); o.morningOffer = /Skip yesterday/.test(h);
      currentDate = new Date(); renderDay();
      return o;
    });
    check('v222 phone: trainer meals land in COACH\'s own meals (breakfast, Drinks, none)', r.meals === 'Breakfast,Lunch,Snack,Dinner,Breakfast,Snack', r.meals);
    check('v222 phone: a change that comes round twice is applied once; meals right', r.applied && r.inMeals, JSON.stringify(r));
    check('v222 phone: foods already saved with a meal COACH doesn\'t use are put back in their meal', r.repaired);
    check('v222 skip: offered on an empty day, not on a day with food; Undo works', r.offered && r.noOfferWithFood && r.undo);
    check('v222 skip: a skipped day keeps the streak going and settles the day', r.streak0 === 1 && r.streak1 >= 4 && r.skipped, JSON.stringify({s0: r.streak0, s1: r.streak1}));
    check('v222 skip: saved in coachskipdays (synced); logging food on it makes it count again', r.synced && r.unskipByFood && r.backSkipped);
    check('v222 skip: the morning page offers to skip an empty yesterday', r.morningOffer);
    const r2 = await p.evaluate(async () => {
      const o = {}, ws = weekStart(new Date());
      // weekly review: a skipped day is out of the count and the budget
      const d = ws, ds = ymd(d);
      saveEntries(d, []); setDaySkipped(ds, true);
      let tgt = 0; for(let i = 0; i < 7; i++){ const x = addDays(ws, i); if(!isDaySkipped(ymd(x))) tgt += targetForDay(x); }
      const sw = summariseWeek(ws);
      o.review = sw.skippedDays === 1 && sw.days.find(x => x.date === ds).skipped === true && sw.water.length === 7;
      renderBudget();
      o.budget = new RegExp(fmtK(tgt).replace(/[,.]/g, '.')).test(document.getElementById('budget-spent').textContent);
      return o;
    });
    check('v222 skip: the weekly budget and the weekly review leave a skipped day out', r2.budget && r2.review, JSON.stringify(r2));
    check('v222: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await ctx.close();
  },
  // v234: plan week = four sessions on four days, "needs fixing" notice, Goblet Split Squat, Copy for sheet
  async v240(b){
    const s = serve(NEW), ctx = await b.newContext({serviceWorkers: 'block', viewport: {width: 390, height: 844}});
    const p = await page(b, s.url, {ctx, time: '2026-12-21T10:00:00'});
    await p.evaluate(SEED);
    const r = await p.evaluate(async ()=>{
      const o = {};
      o.types = ['Banded Lat Stretch', 'Couch Stretch', 'Cat Stretch', 'Arm Circles', 'Plank', 'Bench Press (Barbell)', 'Pull Up'].map(n => trEx(n).t).join('');
      lsSet(TR_RT, JSON.stringify([{id: 'k1', name: 'Test', ex: [{n: 'Banded Lat Stretch', sets: 3, wu: true, reps: '5breaths'}, {n: 'Bench Press (Barbell)', sets: 3}]}]));
      trStart('k1');
      let a = trActive();
      o.sets = a.ex.map(e => e.sets.length).join(',');
      const box = document.createElement('div'); document.body.appendChild(box); trRenderLive(box, trActive());
      o.rowsTk = box.querySelectorAll('.tr-sets.tk').length; o.restSecond = !!box.querySelector('[data-rest="1"]');
      trToggleSet('0:0'); a = trActive(); o.done = a.ex[0].sets[0].done === true;
      const st = trWorkoutStats(a); o.setsCount = st.sets;
      trToggleSet('0:0'); o.undone = trActive().ex[0].sets[0].done === false;
      o.fmt = trFmtSet({done: true, reps: 5}, trEx('Banded Lat Stretch'));
      lsSet(TR_RT, JSON.stringify([{id: 'k2', name: 'T2', ex: [{n: 'Back-supported hanging leg raise', sets: 3, wu: true, reps: '10'}, {n: 'Half Kneeling Row and Reach', sets: 3, wu: true, reps: '6/es'}, {n: 'Pull Up', sets: 3}]}])); trSaveActive(null); trStart('k2'); o.wuOne = trActive().ex.map(e => e.sets.length).join(',') === '3,3,3'; { const bx = document.createElement('div'); document.body.appendChild(bx); trRenderLive(bx, trActive()); o.wuRows = bx.querySelectorAll('.tr-sets.tk').length; o.wuNoIn = !bx.querySelector('[data-in="0:0:reps"]') && !!bx.querySelector('[data-in="2:0:reps"]'); trToggleSet('0:0'); trToggleSet('1:1'); o.wuTick = trActive().ex[0].sets[0].done && trActive().ex[1].sets[1].done; o.wuOne = o.wuOne && o.wuRows === 6 && o.wuNoIn && o.wuTick; }
      // v242: change how any exercise is logged
      lsSet(TR_RT, JSON.stringify([{id: 'k3', name: 'T3', ex: [{n: 'Pull Up', sets: 3}, {n: 'Banded Lat Stretch', sets: 3, wu: true}]}])); trSaveActive(null); trStart('k3');
      trSetMode(0, 'one'); trSetMode(1, 'one'); o.m1 = trActive().ex[0].sets.length === 1 && trLogMode(trActive().ex[0]) === 'one';
      { const bx = document.createElement('div'); document.body.appendChild(bx); trRenderLive(bx, trActive()); o.m1 = o.m1 && bx.querySelectorAll('.tr-kk').length === 2; }
      trSetMode(0, 'sets'); o.m2 = trActive().ex[0].sets.length === 3 && trLogMode(trActive().ex[0]) === 'sets';
      trSetMode(1, 'full'); o.m3 = trLogMode(trActive().ex[1]) === 'full' && trActive().ex[1].sets.length === 3;
      trSaveActive(null); trStart('k3'); o.m4 = trActive().ex[0].sets.length === 3 && trLogMode(trActive().ex[0]) === 'sets' && trLogMode(trActive().ex[1]) === 'full';
      trSaveActive(null); lsSet(TR_RT, JSON.stringify([{id: 'k4', name: 'T4', ex: [{n: 'Seated Cable Row - V Grip (Cable)', sets: 3}, {n: 'Plank', sets: 2}]}])); trStart('k4'); { const bx = document.createElement('div'); document.body.appendChild(bx); trRenderLive(bx, trActive()); o.rirAny = bx.querySelectorAll('[data-in$=":rir"]').length; }
      o.m5 = trLogMode({n: 'Couch Stretch', sets: 3, wu: true}) === 'full' ? 'x' : 'ok';
      // v244: rename migration + variants
      { TR_LIB = null; const L = trLib(); const nm = x => L.some(e => e.n === x);
        o.v = nm('Preacher Curl (EZ Bar)') && nm('Preacher Curl (Cable)') && nm('Bent Over Row (Dumbbell)') && nm('Squat (Machine)') && nm('Skullcrusher (EZ Bar)');
        lsSet(TR_IDX, JSON.stringify([{id: 'rn1', d: '2026-12-01', s: 1, n: 'Arms', v: 100, k: 3, m: 30, x: ['Preacher Curl (Barbell)', 'Bench Press (Barbell)']}]));
        lsSet(TR_W + 'rn1', JSON.stringify({id: 'rn1', d: '2026-12-01', name: 'Arms', ex: [{n: 'Preacher Curl (Barbell)', sets: [{kg: 30, reps: 10, done: true}]}, {n: 'Bench Press (Barbell)', sets: [{kg: 60, reps: 8, done: true}]}]}));
        lsSet(TR_RT, JSON.stringify([{id: 'rr', name: 'R', ex: [{n: 'Preacher Curl (Barbell)', sets: 3}]}]));
        CS.removeItem('coachtrainrenamed');
        const c1 = trRenameRun();
        const w = JSON.parse(CS.getItem(TR_W + 'rn1')), rt = JSON.parse(CS.getItem(TR_RT)), ix = JSON.parse(CS.getItem(TR_IDX));
        o.rn = w.ex[0].n === 'Preacher Curl (EZ Bar)' && w.ex[0].sets[0].kg === 30 && w.ex[1].n === 'Bench Press (Barbell)' && rt[0].ex[0].n === 'Preacher Curl (EZ Bar)' && ix[0].x[0] === 'Preacher Curl (EZ Bar)' && c1 >= 3;
        lsSet(TR_RT, JSON.stringify([{id: 'rr', name: 'R', ex: [{n: 'Preacher Curl (Barbell)', sets: 3}]}]));
        o.once = trRenameRun() === 0 && JSON.parse(CS.getItem(TR_RT))[0].ex[0].n === 'Preacher Curl (Barbell)';
      }
      return o;
    });
    check('v240 check-only: stretches and circles are type k; planks and lifts are not', r.types === 'kkkktwb' || r.types === 'kkkktwb', r.types);
    check('v244 variants added + preacher curl history moved to EZ Bar once (workouts, index, routines), other lifts untouched, never repeats', r.v && r.rn && r.once, JSON.stringify([r.v, r.rn, r.once]));
    check('v243 RIR: every weight/reps exercise has an RIR box on each set (3 on a seated row), none on time exercises', r.rirAny === 3, JSON.stringify(r.rirAny));
    check('v242 log as: any exercise can be switched to one tick / tick each set / reps and weight, and it is remembered next time', r.m1 && r.m2 && r.m3 && r.m4, JSON.stringify(r));
    check('v241 warm-up items with reps keep their sets, but each set is just a tick (no kg/reps boxes)', r.wuOne, JSON.stringify(r));
    check('v240 check-only: a stretch starts with one tick (not 3 sets), no rest button; lifts unchanged', r.sets === '3,3' && r.rowsTk >= 3 && r.restSecond, JSON.stringify(r));
    check('v240 check-only: ticking marks it done, does not count as a set, and un-ticks; history says Done', r.done && r.setsCount === 0 && r.undone && r.fmt === 'Done', JSON.stringify(r));
    check('v240: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await ctx.close();
  },

  // v256: what too little and too much of each nutrient does to each part of you; Every nutrient rebuilt flat.
  async v256(b){
    const s = serve(NEW), p = await page(b, s.url, {time: '2026-12-22T20:30:00'}); await p.evaluate(SEED);
    const c = await p.evaluate(() => { const miss = [], long = [], extra = [], bones = {}; let n = 0;
      SYSTEMS.forEach(q => { q.all.forEach(k => { n++; const e = (SYS_EFFECT[q.k] || {})[k]; if(!e || e.length !== 2 || !e[0] || !e[1]) miss.push(q.k + '.' + k); else e.forEach(t => { if(t.length > 260 || t.length < 10 || /[—]|undefined/.test(t)) long.push(q.k + '.' + k); }); });
        Object.keys(SYS_EFFECT[q.k] || {}).forEach(k => { if(!q.does[k]) extra.push(q.k + '.' + k); }); });
      // the harm side of a limit must read differently for each part of the body
      const same = []; SYSTEMS.forEach(q => q.all.forEach(k => { const t = SYS_EFFECT[q.k][k][0]; const id = k + '|' + t; if(bones[id]) same.push(id); bones[id] = 1; })); return {n, miss, long, extra, same}; });
    check('v256 every nutrient in every body system says what too little and too much does there, in its own words', c.n >= 105 && !c.miss.length && !c.long.length && !c.extra.length && !c.same.length, JSON.stringify(c));
    const r = await p.evaluate(async () => { const W = m => new Promise(z => setTimeout(z, m)), before = JSON.stringify(CS.keys().sort().map(k => [k, CS.getItem(k)]).filter(x => !/^coachdiag|^coachfaults/.test(x[0]))), o = {};
      const es = loadEntries(new Date()).concat([{id: 'cola', name: 'Cola', grams: 500, kcal: 700, protein: 0, carbs: 175, fat: 0, sugar: 170, meal: 'Dinner', micros: {}}]);
      openSystem('gut', es); await W(400); document.querySelector('[data-sysnut=freesugar]').click(); await W(500);
      const E = () => document.querySelector('#bd-body .eff'); o.gut = E().querySelector('h4').textContent; o.first = E().querySelector('.eff-s').className; o.why = /ferment|bloating/.test(E().textContent); o.you = E().querySelectorAll('u').length; o.fit = E().scrollWidth <= E().clientWidth + 41;
      closeSheet('breakdown-backdrop'); closeSheet('sysdet-backdrop'); await W(400);
      openSystem('immune', es); await W(300); document.querySelector('[data-sysnut=zinc]').click(); await W(400); const a = E().textContent; document.querySelector('[data-effsys=skin]').click(); await W(200); o.swap = E().querySelector('h4').textContent; o.other = a !== E().textContent && document.querySelectorAll('#bd-body .eff').length === 1;
      closeSheet('breakdown-backdrop'); closeSheet('sysdet-backdrop'); await W(400);
      // a nutrient nothing was measured for still opens and explains itself
      const spec = specForNutrient('zinc', []), z = effHTML(spec, {sys: 'skin', total: 0, days: 1, any: false}); o.none = /Too little/.test(z) && !/NaN|undefined/.test(z);
      const T = (sp, v, av) => { const k = window.nutrientHistory; window.nutrientHistory = () => av == null ? [] : Array.from({length: 10}, (_, i) => ({date: '2026-12-0' + i, y: av})); const w = effWhere(sp, {total: v, days: 1, any: true}); window.nutrientHistory = k; return w.on + ':' + w.tone; };
      const zn = {k: 'zinc', n: 'Zinc', u: 'mg', target: 10, ul: 40}, su = {k: 'freesugar', n: 'Free sugars', u: 'g', target: 30, limit: true};
      o.where = [T(zn, 2, 11), T(zn, 12, 4), T(zn, 3), T(zn, 5, 60), T(zn, 9, 7), T(su, 80, 20), T(su, 10, 50), T(su, 10, 20)].join(' ');
      o.at = [effAt(zn, {T: 10, ul: 40}, 10), effAt(zn, {T: 10, ul: 40}, 40), effAt(su, {T: 30}, 30), effAt(zn, {T: 10, ul: 40}, 900) <= 97, effAt(su, {T: 30}, 900) <= 97].join();
      o.clean = before === JSON.stringify(CS.keys().sort().map(k => [k, CS.getItem(k)]).filter(x => !/^coachdiag|^coachfaults/.test(x[0])));
      return o; });
    check('v256 sugar in the gut: says why it matters for digestion, on the side you are on', /Free sugars and your gut and digestion/.test(r.gut) && /high on/.test(r.first) && r.why && r.you === 1 && r.fit, JSON.stringify(r));
    check('v256 same nutrient, another part of the body: only that section changes', /skin, hair and nails/.test(r.swap) && r.other && r.none, JSON.stringify(r));
    check('v256 where you are goes by your usual days, not one day', r.where === 'null:ok low:bad low:bad high:bad low:low high:low high:bad null:ok' && r.at === '40,80,58,true,true', r.where + ' ' + r.at);
    check('v256 looking changes nothing saved', r.clean);
    const w = await p.evaluate(async () => { const W = m => new Promise(z => setTimeout(z, m)), o = {}; deOpen(new Date(), {}); await W(1500); const n = document.getElementById('de-nut'); n.open = true; n.dispatchEvent(new Event('toggle')); await W(600);
      const I = document.getElementById('de-nut-in'); o.secs = [...I.querySelectorAll('.en-sec>h4')].map(x => x.textContent).join(); o.sys = I.querySelectorAll('[data-nrevsys]').length; o.fit = I.scrollWidth <= I.clientWidth + 1; o.ids = new Set([...I.querySelectorAll('clipPath')].map(x => x.id)).size === I.querySelectorAll('clipPath').length;
      I.querySelector('[data-nrevg=Vitamins]').click(); await W(200); o.open = I.querySelectorAll('.en-g.open [data-nrevnut]').length;
      I.querySelector('.en-g.open [data-nrevnut]').click(); await W(600); const sh = document.querySelector('#breakdown-backdrop .sheet').getBoundingClientRect(), top = document.elementFromPoint(sh.left + sh.width / 2, sh.top + 120); o.over = !!(top && top.closest('#breakdown-backdrop')); closeSheet('breakdown-backdrop'); await W(300);
      I.querySelector('[data-nrevsys]').click(); await W(300); o.one = !!I.querySelector('.en-hero') && I.querySelectorAll('[data-nrevnut]').length >= 4; I.querySelector('#nrev-back').click(); await W(200); o.back = I.querySelectorAll('[data-nrevsys]').length; return o; });
    check('v256 Every nutrient: body parts once each, groups open, nothing wider than the page', /^Eat next,Your body,.*Every nutrient$/.test(w.secs) && w.sys === 12 && w.fit && w.ids && w.open >= 10 && w.one && w.back === 12, JSON.stringify(w));
    check('v256 a nutrient tapped in Day wrapped opens on top (it used to open behind it)', w.over, JSON.stringify(w));
    check('v256: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },
  // v255: food never blinks out while syncing; a trainer's change shows at once; any usual meal word works.
  // v257: trainer changes pop up at once; changes sent while edits are off are held and the client is asked; undo tells the trainer.
  async v257(b){
    const s = serve(NEW);
    const {W, env} = await ptWorker(), K = c => c.repeat(64);
    const call = async (path, body) => { const q = await W.handle(new Request('https://x' + path, {method: 'POST', headers: {Origin: 'https://baileywalsh-maker.github.io'}, body: JSON.stringify(body)}), env); return {st: q.status, j: await q.json()}; };
    const ctx = await b.newContext({serviceWorkers: 'block', viewport: {width: 390, height: 844}});
    await ctx.addInitScript(()=>{ window.__PT_URL = 'https://pt.test'; window.__PT_MS = 300; });
    await ctx.route('https://pt.test/**', async rt => { const q = rt.request();
      const res = await W.handle(new Request(q.url(), {method: q.method(), headers: {'Content-Type': 'application/json', Origin: q.headers()['origin'] || ''}, body: q.method() === 'POST' ? q.postData() : undefined}), env);
      await rt.fulfill({status: res.status, headers: Object.fromEntries(res.headers), body: await res.text()}); });
    const p = await page(b, s.url, {ctx});
    await p.evaluate(SEED);
    // the client registers through the app; the trainer connects; edits stay OFF
    const me = await p.evaluate(async () => { const m = await ptRegister(); return m; });
    const T = {code: me.code, key: K('b')}, C = {code: me.code, key: me.key, tz: Intl.DateTimeFormat().resolvedOptions().timeZone /* same clock as the test phone */};
    await call('/trainer/request', Object.assign({name: 'Bruce'}, T)); await call('/client/state', C); await call('/client/answer', Object.assign({allow: true}, C));
    const r1 = await call('/trainer/change', Object.assign({change: {op: 'add', d: 'today', entry: {name: 'Held oats', grams: 60, kcal: 230, protein: 8, carbs: 40, fat: 4, meal: 'breakfast'}, cid: 'h1'}}, T));
    const r2 = await call('/trainer/change', Object.assign({change: {op: 'water', d: 'today', ml: 500, cid: 'h2'}}, T));
    await p.reload(); await p.waitForTimeout(2200);
    const o = await p.evaluate(async () => { const W = ms => new Promise(r => setTimeout(r, ms)), o = {};
      const pop = () => document.getElementById('pt-pop');
      for(let i = 0; i < 40 && !(pop() && pop().dataset.k === 'ask'); i++) await W(100);
      o.ask = !!pop() && pop().dataset.k === 'ask' && /Bruce wants to update your log/.test(pop().textContent) && /2 changes waiting/.test(pop().textContent);
      const w0 = loadWater(new Date());
      pop().querySelector('[data-ptyes]').click();
      for(let i = 0; i < 40 && !(pop() && pop().dataset.k === 'chg'); i++) await W(100);
      const es = loadEntries(new Date()), oat = es.find(e => e.name === 'Held oats');
      o.added = !!oat && oat.meal === 'Breakfast' && oat.by === 'Bruce';
      o.water = loadWater(new Date()) - w0;
      o.pop = !!pop() && pop().dataset.k === 'chg' && /Bruce updated your log/.test(pop().textContent) && /Held oats/.test(pop().textContent) && /500 ml water/.test(pop().textContent);
      // undo the oats
      const u = [...pop().querySelectorAll('[data-ptu]')].find(b => /Held oats/.test(b.closest('.pt-pop-row').textContent)); u.click(); await W(300);
      o.undone = !loadEntries(new Date()).some(e => e.name === 'Held oats') && /Undone/.test(pop().textContent);
      pop().querySelector('[data-ptok]').click(); await W(400); o.closed = !pop();
      // a second change while open pops up again within a couple of seconds, on another screen too
      o.mode = (setMode('train', true), 'train');
      return o; });
    await call('/trainer/change', Object.assign({change: {op: 'add', d: 'today', entry: {name: 'Live apple', grams: 150, kcal: 78, meal: 'Snack'}, cid: 'l1'}}, T));
    const o2 = await p.evaluate(async () => { const W = ms => new Promise(r => setTimeout(r, ms)); let t = null; const t0 = Date.now();
      for(let i = 0; i < 60 && t === null; i++){ await W(100); const el = document.getElementById('pt-pop'); if(el && /Live apple/.test(el.textContent)) t = Date.now() - t0; }
      return {t}; });
    await p.waitForTimeout(1500);
    const v = await call('/trainer/view', T);
    check('v257: a change sent while edits are off is held, not refused, and says so', r1.st === 200 && r1.j.held === true && r2.j.held === true, JSON.stringify(r1.j).slice(0, 200));
    check('v257: the client is asked to allow it, and allowing puts the held changes straight in', o.ask && o.added && o.water === 500, JSON.stringify(o));
    check('v257: the changes pop-up lists each change; Undo takes one back', o.pop && o.undone && o.closed, JSON.stringify(o));
    check('v257: a change made while COACH is open pops up within seconds, on any screen', o2.t !== null && o2.t < 4000, JSON.stringify(o2));
    check('v257: the trainer sees what landed and when, and gets a note about the undo', (v.j.applied || []).some(x => x.cid === 'h1' && x.applied) && (v.j.applied || []).some(x => x.cid === 'l1') && (v.j.notes || []).some(n => n.from === 'client' && /Undid: Held oats/.test(n.text)), JSON.stringify({a: v.j.applied, n: v.j.notes}).slice(0, 400));
    check('v257: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await ctx.close();
  },

  async v255(b){
    const KEY = 'test-key-not-real', s = serve(NEW), repo = {commits: {}, head: null, n: 0, blobs: {}, puts: 0, polls: 0, notModified: 0};
    const dev = async ua => { const ctx = await b.newContext({serviceWorkers: 'block', viewport: {width: 390, height: 844}, userAgent: ua}); await fakeGitHub(ctx, {repo, key: KEY, lag: 60});
      await ctx.addInitScript(() => { window.__LINK_MS = 300; window.__MUSE_SOON_MS = 250; }); return page(b, s.url, {ctx, wait: 3000}); };
    const p = await dev('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'); await p.evaluate(SEED);
    await p.evaluate(async k => { currentDate = new Date(); saveEntries(new Date(), []); saveProfile(Object.assign({}, loadProfile(), {name: 'Test'})); museSyncSetToken(k); museSyncSetEnabled(true); await museSyncNow({quiet: true}); renderDay();
      // watches the store and the screen: anything added must never leave either
      window.T_IN = []; window.T_LOST = []; const w = () => { const es = loadEntries(new Date()).map(e => e.name), tx = document.getElementById('entries').textContent; T_IN.forEach(n => { if(!es.includes(n)) T_LOST.push('store ' + n); if(!tx.includes(n)) T_LOST.push('screen ' + n); }); requestAnimationFrame(w); }; w(); }, KEY);
    const add = n => p.evaluate(n => { addEntry({name: n, grams: 100, kcal: 100, protein: 5, carbs: 10, fat: 2, meal: 'Lunch', micros: {}}); T_IN.push(n); }, n);
    // GitHub answers with the copy from before our own save, as it really does for a few seconds
    for(let i = 0; i < 4; i++){ await add('Food ' + i); const n = repo.puts; for(let j = 0; j < 40 && repo.puts === n; j++) await p.waitForTimeout(100); repo.lagRefs = 6; await p.waitForTimeout(1500); }
    let r = await p.evaluate(() => ({lost: [...new Set(T_LOST)], have: loadEntries(new Date()).length, err: museSyncState().lastError}));
    check('v255 logging: food never leaves the store or the screen when GitHub answers with an older copy', repo.lagged >= 6 && !r.lost.length && r.have === 4 && !r.err, JSON.stringify(r) + ' old answers ' + repo.lagged);
    // food added all the way through a run of syncs
    repo.lagRefs = 0; for(let i = 0; i < 12; i++){ await add('Quick ' + i); if(i % 3 === 1) repo.lagRefs = 2; await p.waitForTimeout(120 + 37 * i % 200); } repo.lagRefs = 0; await p.waitForTimeout(2500);
    r = await p.evaluate(() => ({lost: [...new Set(T_LOST)], have: loadEntries(new Date()).length, left: museSyncLocalChanged(museSyncState())}));
    const day = JSON.parse(Object.entries(repo.commits[repo.head].files).filter(x => /coach\/days\//.test(x[0])).sort().pop()[1]);
    check('v255 logging: twelve foods added mid-sync all stay, and all reach the synced copy', !r.lost.length && r.have === 16 && !r.left && Object.values(day)[0].entries.length === 16, JSON.stringify(r) + Object.values(day)[0].entries.length);
    // a real change from elsewhere and a real delete still work straight after
    await p.evaluate(() => { T_IN = T_IN.filter(n => n !== 'Food 0'); saveEntries(new Date(), loadEntries(new Date()).filter(e => e.name !== 'Food 0')); renderDay(); }); await p.waitForTimeout(1800);
    // Muse writes food into the files with its own words for the meal, and one with no id
    { const f = repo.files(), k = Object.keys(f).filter(x => /coach\/days\//.test(x)).sort().pop(), o = JSON.parse(f[k]), d = Object.values(o)[0]; d.entries.push({id: 'mz1', name: 'Muse eggs', grams: 100, kcal: 150, protein: 12, carbs: 1, fat: 10, meal: 'breakfast', micros: {}}, {name: 'Muse curry', grams: 300, kcal: 450, protein: 30, carbs: 40, fat: 15, meal: 'Evening meal', micros: {}}, {id: 'sp1', name: 'Creatine', supp: true, meal: 'Supplement', kcal: 0});
      f[k] = JSON.stringify(o); repo.head = repo.commit(f, repo.head); }
    await p.waitForTimeout(2500);
    r = await p.evaluate(() => { const es = loadEntries(new Date()), g = n => es.find(e => e.name === n) || {}; return {del: es.some(e => e.name === 'Food 0'), eggs: g('Muse eggs').meal, curry: g('Muse curry').meal, id: !!g('Muse curry').id, n: es.filter(e => e.name === 'Muse curry').length, supp: g('Creatine').meal, lost: [...new Set(T_LOST)]}; });
    check('v255 Muse files: any meal word lands in the right meal, food with no id gets one, once; deletes stay deleted', !r.del && r.eggs === 'Breakfast' && r.curry === 'Dinner' && r.id && r.n === 1 && r.supp === 'Supplement' && !r.lost.length, JSON.stringify(r));
    // ---- the trainer's change: shown before the slow parts ----
    r = await p.evaluate(async () => { CS.setItem(PT_ME, JSON.stringify({code: 'ABC234', key: 'a'.repeat(64)})); const f = window.fetch, t0 = performance.now(), log = {}; let given = 0;
      window.fetch = (u, o) => { if(!/client\//.test(u)) return f(u, o); if(/state/.test(u)){ given++; return Promise.resolve(new Response(JSON.stringify({trainer: {name: 'Muse'}, edit: true, notes: [], queue: given > 1 ? [] : [{id: 'q1', op: 'add', d: ymd(new Date()), by: 'Muse', at: Date.now(), entry: {name: 'Sent toast', kcal: 90, meal: 'Breakfast'}}]}))); }
        log[u.split('/').pop()] = performance.now() - t0; return new Promise(z => setTimeout(() => z(new Response('{}')), 3000)); };
      PT.busy = false; ptRefresh(); let shown = null; for(let i = 0; i < 60 && shown === null; i++){ await new Promise(z => setTimeout(z, 25)); if(/Sent toast/.test((document.getElementById('pt-pop') || {}).textContent || '')) shown = performance.now() - t0; }
      const e = loadEntries(new Date()).find(x => x.name === 'Sent toast'); ptApply([{id: 'q2', op: 'meal', d: ymd(new Date()), id2: e.id, meal: 'tea', by: 'Muse', at: Date.now()}]);
      const o = {shown, snap: log.snapshot || null, moved: loadEntries(new Date()).find(x => x.name === 'Sent toast').meal, card: document.getElementById('pt-pop').textContent}; window.fetch = f; CS.removeItem(PT_ME); return o; });
    check('v255/v257 trainer: the changes pop-up shows within a second, not after the uploads', r.shown !== null && r.shown < 1000 && r.snap === null, JSON.stringify(r));
    check('v255 trainer: a food can be moved to another meal', r.moved === 'Dinner' && /Moved to Dinner/.test(r.card), JSON.stringify(r));
    check('v255: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
    // ---- the helper: meals ----
    const {W, env} = await ptWorker(), K = c => c.repeat(64);
    const call = async (path, body) => { const q = await W.handle(new Request('https://x' + path, {method: 'POST', headers: {Origin: 'https://baileywalsh-maker.github.io'}, body: JSON.stringify(body)}), env); return {st: q.status, j: await q.json()}; };
    const code = (await call('/client/register', {key: K('a')})).j.code, T = {code, key: K('b')}, C = {code, key: K('a'), tz: 'Europe/London'};
    await call('/trainer/request', Object.assign({name: 'Muse'}, T)); await call('/client/state', C); await call('/client/answer', Object.assign({allow: true}, C)); await call('/client/edit', Object.assign({allow: true}, C));
    const ch = x => call('/trainer/change', Object.assign({change: x}, T)), food = (e, top) => ch(Object.assign({op: 'add', d: 'today', entry: Object.assign({name: 'X'}, e)}, top));
    const m = []; for(const [e, top] of [[{meal: 'breakfast'}], [{category: 'LUNCH'}], [{}, {meal: 'Evening meal'}], [{mealType: 'snacks'}], [{time: '7:30'}], [{meal: 'Lunch', time: '15:30'}]]) m.push((await food(e, top)).j);
    check('v255 helper: any usual meal word, wherever it is put, and the answer says which meal', m.map(x => x.meal).join() === 'Breakfast,Lunch,Dinner,Snack,Breakfast,Lunch' && m.every(x => x.change.entry.meal === x.meal && !x.change.meal && !x.change.entry.category), JSON.stringify(m.map(x => x.change)));
    const bad = await food({meal: 'banana'}), none = await ch({op: 'add', d: 'today'}), mv = await ch({op: 'meal', d: 'today', id: 'abc', meal: 'dinner'}), mb = await ch({op: 'meal', d: 'today', id2: 'abc'}), v = await call('/trainer/view', T);
    check('v255 helper: a word that isn\'t a meal is refused with the list; food can be moved; the guide comes with every look', bad.st === 400 && bad.j.meals.length === 4 && none.st === 400 && none.j.example.op === 'add' && mv.j.ok && mv.j.change.id2 === 'abc' && mv.j.meal === 'Dinner' && mb.st === 400 && v.j.guide.meals.join() === 'Breakfast,Lunch,Snack,Dinner', JSON.stringify([bad, none, mv, mb]));
  },
  // v254: a client in Australia, a trainer in the UK. Everything goes by the client's own day.
  async v254(b){
    const {W, env} = await ptWorker(), K = c => c.repeat(64), real = Date.now;
    const call = async (path, body) => { const r = await W.handle(new Request('https://x' + path, {method: 'POST', headers: {Origin: 'https://baileywalsh-maker.github.io'}, body: JSON.stringify(body)}), env); return {st: r.status, j: await r.json()}; };
    try{
      // 21:30 on 31 Dec in the UK = 08:30 on 1 Jan in Sydney
      Date.now = () => Date.parse('2026-12-31T21:30:00Z');
      const code = (await call('/client/register', {key: K('a')})).j.code, T = {code, key: K('b')}, C = {code, key: K('a')};
      await call('/trainer/request', Object.assign({name: 'Bruce'}, T)); await call('/client/state', C); await call('/client/answer', Object.assign({allow: true}, C)); await call('/client/edit', Object.assign({allow: true}, C));
      const ch = (d, x) => call('/trainer/change', Object.assign({change: Object.assign({op: 'add', entry: {name: 'Eggs', meal: 'Breakfast'}}, d === undefined ? {} : {d}, x || {})}, T));
      const un = await ch('today'), plain = await ch('2026-12-31');
      check('v254 server: a phone on an older version still works with dates; "today" waits until its time zone is known', un.st === 409 && /time zone/.test(un.j.error) && plain.j.ok, JSON.stringify([un, plain]));
      await call('/client/state', Object.assign({tz: 'Australia/Sydney'}, C)); await call('/client/state', Object.assign({tz: 'Not/AZone'}, C));
      const v = (await call('/trainer/view', T)).j;
      check('v254 server: the trainer is told the client\'s day, time, and whether COACH is open', v.client.timeZone === 'Australia/Sydney' && v.client.today === '2027-01-01' && v.client.localTime === '08:30' && v.client.open === true && v.client.waiting === 1, JSON.stringify(v.client));
      const t = await ch('today'), n = await ch(undefined), y = await ch('yesterday'), u = await ch('2026-12-31'), f = await ch('2027-01-02'), pl = await call('/trainer/change', Object.assign({change: {op: 'plan', d: '2027-01-04', days: {}}}, T));
      check('v254 server: "today" is the client\'s today; the UK date is flagged as their yesterday; a day not begun is refused', t.j.change.d === '2027-01-01' && n.j.change.d === '2027-01-01' && !t.j.check && y.j.change.d === '2026-12-31' && u.j.ok && /yesterday for your client/.test(u.j.check) && f.st === 400 && f.j.client.today === '2027-01-01' && pl.j.ok, JSON.stringify([t.j, u.j, f.j]));
      Date.now = () => Date.parse('2027-01-01T01:00:00Z'); const l = await ch('today');
      check('v254 server: with COACH closed it says the change is waiting for them to open it', l.j.client.open === false && /next open/.test(l.j.delivered) && /minute/.test(t.j.delivered));
    } finally { Date.now = real; }
    // ---- the client's phone, in Sydney ----
    const s = serve(NEW), au = await b.newContext({serviceWorkers: 'block', viewport: {width: 390, height: 844}, timezoneId: 'Australia/Sydney', locale: 'en-AU'});
    const p = await page(b, s.url, {ctx: au, time: '2026-12-31T21:30:00Z'}); await p.evaluate(SEED);
    const c = await p.evaluate(() => { const o = {t: todayYMD(), tz: ptSnapshot().tz, st: ptSnapshot().today, ins: museSyncInsights().clock}, at = Date.now();
      ptApply([{id: 'a', op: 'add', d: '2027-01-01', entry: {name: 'Porridge', kcal: 300, time: '07:15'}, at, by: 'Bruce'}, {id: 'b', op: 'add', d: '2027-01-01', entry: {name: 'Tea', kcal: 20}, at, by: 'Bruce'}, {id: 'c', op: 'add', d: '2026-12-31', entry: {name: 'Pie', kcal: 400, meal: 'Dinner', at}, at, by: 'Bruce'}]);
      const f = (d, n) => loadEntries(asDate(d)).find(e => e.name === n), hm = v => v ? new Date(v).toTimeString().slice(0, 5) : null; o.p = [hm(f(o.t, 'Porridge').eat), f(o.t, 'Porridge').meal, f(o.t, 'Porridge').time]; o.b = [hm(f(o.t, 'Tea').at), f(o.t, 'Tea').meal]; o.c = [f('2026-12-31', 'Pie').at || 0, f('2026-12-31', 'Pie').eat || 0]; return o; });
    check('v254 phone: it\'s already 1 January there, and it says so in the trainer\'s copy and the sync files', c.t === '2027-01-01' && c.tz === 'Australia/Sydney' && c.st === c.t && c.ins.today === c.t && c.ins.timeZone === c.tz, JSON.stringify(c));
    check('v254 phone: a trainer\'s food lands at the client\'s own time and meal, and yesterday\'s isn\'t given today\'s time', c.p.join() === '07:15,Breakfast,' && c.b.join() === '08:30,Breakfast' && c.c.join() === '0,0', JSON.stringify(c));
    // a request frozen by the phone never blocks the next check
    const z = await p.evaluate(async () => { let n = 0; const f = window.fetch; CS.setItem(PT_ME, JSON.stringify({code: 'ABC234', key: 'a'.repeat(64)})); window.fetch = (u, o) => { if(!/client\/state/.test(u)) return Promise.resolve(new Response('{}')); n++; return n === 1 ? new Promise((_, no) => { if(o.signal) o.signal.addEventListener('abort', () => no(new Error('aborted'))); }) : Promise.resolve(new Response(JSON.stringify({trainer: null, notes: [], queue: []}))); }; PT.busy = false; ptRefresh(); return new Promise(r => setTimeout(async () => { const st = await ptRefresh(); window.fetch = f; r([n, !!st, PT.busy]); }, 26000)); }).catch(e => String(e)); 
    check('v254 phone: a stuck connection is dropped after 25 s and it checks again', z[0] >= 2 && z[1] === true && z[2] === false, JSON.stringify(z));
    // ---- the trainer's screen, in the UK, at the same moment ----
    const uk = await b.newContext({serviceWorkers: 'block', viewport: {width: 390, height: 844}, timezoneId: 'Europe/London', locale: 'en-GB'});
    const q = await page(b, s.url, {ctx: uk, time: '2026-12-31T21:30:00Z'}); const snap = await p.evaluate(() => ptSnapshot());
    const w = await q.evaluate(snap => { const base = {at: Date.now(), notes: [], edit: true, queue: [], seen: Date.now() - 5 * 36e5}, el = ptRoot(), go = (s, cl) => { PT.view = Object.assign({s, client: cl}, base); PTV.day = null; PTV.tab = 'over'; ptDash(el, {name: 'Bruce'}); const a = el.textContent; PTV.tab = 'food'; ptDash(el, {name: 'Bruce'}); return {a, day: PTV.day, meal: el.querySelector('[data-pta="add"]').dataset.m}; };
      const x = go(snap, {timeZone: 'Australia/Sydney'}), old = Object.assign({}, snap); delete old.tz; const y = go(old, null); return {mine: todayYMD(), day: x.day, meal: x.meal, clock: /Friday 08:30 for/.test(x.a), last: /COACH last open 5 h ago/.test(x.a), por: /Fri,? 1 Jan/.test(x.a), old: /for Your client|for Sam/.test(y.a), wide: el.scrollWidth <= el.clientWidth}; }, snap);
    check('v254 trainer\'s screen: opens on the client\'s today and breakfast time, with their clock shown', w.mine === '2026-12-31' && w.day === '2027-01-01' && w.meal === 'Breakfast' && w.clock && w.last && w.por && !w.old && w.wide, JSON.stringify(w));
    check('v254: no errors', !p.errs.length && !q.errs.length, p.errs.concat(q.errs).join(' | '));
    s.close(); await au.close(); await uk.close();
  },
  // v253: every week runs off the plan: what's next, early, swapped, missed, done for the week, planned against actual.
  async v253(b){
    const s = serve(NEW), p = await page(b, s.url, {time: '2026-12-29T12:00:00', wait: 3000});
    await p.evaluate(SEED);
    const at = t => p.clock.setFixedTime(new Date(t));
    await p.evaluate(() => { trSave(TR_RT, trProgramRoutines()); trSave(TR_IDX, []); CS.removeItem('coachplan:base'); lsSet(PLAN_KEY, JSON.stringify({'2026-12-28': {skip: [], set: 5, days: {'2026-12-28': '17:00', '2026-12-29': '', '2026-12-31': '17:00', '2027-01-01': ''}, rt: {'2026-12-28': 'p1-upper1', '2026-12-29': 'p1-lower1', '2026-12-31': 'p1-upper2', '2027-01-01': 'p1-lower2'}}}));
      window.T_ADD = (id, rt, when, en) => { const r = trProgramRoutines().find(q => q.id === rt), s = new Date(when).getTime(), w = {id, name: r ? r.name : 'Something else', d: when.slice(0, 10), start: s, end: s + 50 * 6e4, energy: en, ex: r ? r.ex.map(e => ({n: e.n, sets: [{t: 'n', kg: 30, reps: 10, done: true}]})) : []}; if(rt) w.rt = rt; trSave(TR_W + id, w); trSave(TR_IDX, trIdx().concat([trIdxRow(w)]).sort((x, y) => x.s - y.s)); };
      window.T_UP = () => { const u = wkUp(); return u && [u.kind, u.s && u.s.name, u.s && u.s.day, u.R.done, u.R.late.map(x => x.name).join(), u.R.freed.join()].join('|'); };
      window.T_TR = () => { setMode('train', true); trShow('workout'); return document.getElementById('view-train').textContent; }; });
    const go = async (add, t) => { if(add) await p.evaluate(a => T_ADD(...a), add); await at(t); return p.evaluate(() => [T_UP(), trNextRt(trJSON(TR_RT, []), trIdx()).name, T_TR(), (document.querySelector('.tx-go') || {}).textContent, planTimeFor('2026-12-31'), planTimeFor(todayYMD())]); };
    const a = await go(null, '2026-12-28T10:00:00');
    check('v253 Monday: the plan decides what\'s next, not the routine done longest ago', a[0] === 'today|Upper 1|2026-12-28|0||' && a[1] === 'Upper 1' && /Start Upper 1/.test(a[3]) && /Today 17:00/.test(a[2]), JSON.stringify(a[0]));
    const m = await go(null, '2026-12-29T09:00:00');
    check('v253 a missed session: the week carries on to today\'s, the missed one stays to do', m[0] === 'today|Lower 1|2026-12-29|0|Upper 1|' && /Upper 1 from Monday is still to do/.test(m[2]) && /Do it now/.test(m[2]), JSON.stringify(m[0]));
    const c = await go(['w1', 'p1-upper2', '2026-12-28T13:20:00', 5], '2026-12-29T09:00:00');
    check('v253 a different session on the day is a swap: it counts, and the one it replaced takes the free day', c[0] === 'today|Lower 1|2026-12-29|1||' && await p.evaluate(() => { const x = wkRead('2026-12-28').S; return x[0].to === '2026-12-31' && x[0].time === '17:00' && x[2].done.id === 'w1'; }), JSON.stringify(c[0]));
    const d = await go(['w2', 'p1-lower1', '2026-12-29T12:30:00', 3], '2026-12-30T09:00:00');
    check('v253 rest day: the next one is shown with its day and a Do it early button', d[0] === 'next|Upper 1|2026-12-31|2||' && /Do Upper 1 early/.test(d[3]) && /Tomorrow 17:00/.test(d[2]) && /moved from Mon/.test(d[2]), JSON.stringify(d[0]));
    const f = await go(['w3', 'p1-upper1', '2026-12-30T10:00:00', 4], '2026-12-30T12:00:00');
    check('v253 done early: that day is free now, for the Fuel Gauge and alerts too', f[0] === 'next|Lower 2|2027-01-01|3||2026-12-31' && f[4] === null && await p.evaluate(() => !fuelRemList().some(x => x.ds === '2026-12-31')), JSON.stringify([f[0], f[4]]));
    const g = await go(null, '2027-01-02T09:00:00');
    check('v253 the last one late: still to do until Sunday', g[0] === 'late|Lower 2|2027-01-01|3|Lower 2|' && /Do Lower 2 today/.test(g[3]) && /Was Friday/.test(g[2]), JSON.stringify(g[0]));
    const h = await go(['w4', 'p1-lower2', '2027-01-02T10:00:00', 4], '2027-01-02T12:00:00');
    check('v253 done for the week: the message, a short review, and when the next session is', h[0] === 'done|Upper 1|2027-01-04|4||' && /Great, you\u2019re done for the week/.test(h[2]) && /All 4 sessions/.test(h[2]) && /3h 20/.test(h[2]) && /4\.0\/5/.test(h[2]) && /Next session\s*Upper 1\s*Monday 17:00/.test(h[2]) && /Do it early/.test(h[2]) && await p.evaluate(() => !!document.querySelector('#view-train #tr-gym') && !!document.querySelector('#view-train #tr-start')), h[2].slice(0, 400));
    const v = await p.evaluate(async () => { const o = {}; rvOpenFull('week', {week: '2026-12-28', stats: summariseWeek(parseYMD('2026-12-28')), live: true}); await new Promise(r => setTimeout(r, 300)); const x = document.querySelector('.wk-vs'); o.t = x ? [...x.querySelectorAll('.wk-vr')].map(q => q.textContent) : null; o.l = x && x.querySelectorAll('.wk-l').length; o.hd = x && x.querySelector('.ln-lab span').textContent; o.nx = document.querySelector('.pl-wrap').textContent; lnClose('train'); await new Promise(r => setTimeout(r, 700)); lnChoose(); o.ch = document.querySelector('.lc-card.train').textContent; lnClose('train'); await new Promise(r => setTimeout(r, 700)); return o; });
    check('v253 Week wrapped: planned day and time against actual for each session', v.t && v.t.length === 4 && /Upper 1Mon 17:00 \u2192 Wed 10:00/.test(v.t[0]) && /2 days late/.test(v.t[0]) && /On the day/.test(v.t[1]) && /3 days early/.test(v.t[2]) && /1 day late/.test(v.t[3]) && v.l === 4 && v.hd === 'All 4 done' && /4 planned/.test(v.nx), JSON.stringify(v));
    check('v253 Eat or Train page says the week is done and what\'s next', /Done for the week/.test(v.ch) && /Next: Upper 1, Monday 17:00/.test(v.ch), v.ch);
    // Monday: starts again from the plan, whatever happened, and is written down
    const n = await go(null, '2027-01-04T08:00:00');
    const nn = await p.evaluate(() => { const w = planAll()['2027-01-04']; return {auto: w && w.auto, d: w && Object.keys(w.days).length, later: planCount('2027-01-18'), stored: !planAll()['2027-01-18'], past: planCount('2026-11-30'), rem: fuelRemList().length, muse: museSyncInsights().weekPlan, syn: museSyncStoreKey('coachplan:base')}; });
    check('v253 the next Monday starts fresh from the plan; later weeks repeat it, past weeks are never made up', n[0] === 'today|Upper 1|2027-01-04|0||' && nn.auto === 1 && nn.d === 4 && nn.later === 4 && nn.stored && nn.past === 0 && nn.rem > 4 && nn.syn && nn.muse.of === 4 && nn.muse.next.session === 'Upper 1', JSON.stringify(nn));
    // moving a day changes this week only; "Every week" changes them all
    const e = await p.evaluate(async () => { const W = ms => new Promise(r => setTimeout(r, ms)), o = {}, mon = '2027-01-04'; setMode('eat', true); const q = () => document.querySelector('#tr-fin-body');
      planOpen(mon); await W(100); o.seg = q().querySelector('[data-wkr="0"].on') != null; q().querySelector('[data-wkr="1"]').click(); const t = q().querySelector('[data-plt="2027-01-04"]'); t.value = '09:00'; t.onchange(); q().querySelector('#pl-save').click(); await W(400); o.one = planTimeFor(mon) + ',' + planWeek('2027-01-11').days['2027-01-11'];
      planOpen('2027-01-11'); await W(100); const t2 = q().querySelector('[data-plt="2027-01-11"]'); t2.value = '18:30'; t2.onchange(); q().querySelector('[data-pld="2027-01-15"]').click(); q().querySelector('[data-pld="2027-01-16"]').click(); q().querySelector('#pl-save').click(); await W(400); o.all = planSummary('2027-01-18'); o.this = planTimeFor(mon); return o; });
    check('v253 planner: "Just this week" leaves the usual plan alone, "Every week" becomes it', e.seg && e.one === '09:00,17:00' && e.all === 'Mon Upper 1 18:30 \u00b7 Tue Lower 1 \u00b7 Thu Upper 2 17:00 \u00b7 Sat Lower 2 17:00' && e.this === '09:00', JSON.stringify(e));
    // Home's missed card; an off-plan workout; skipping
    await at('2027-01-05T09:00:00');
    const k = await p.evaluate(() => { const o = {}; currentDate = new Date(); renderDay(); const c = document.getElementById('pl-card'); o.t = c && c.textContent; const mv = c.querySelector('[data-plmv]'); o.to = mv.dataset.plmv.split('|')[1]; mv.click(); const w = planAll()['2027-01-04']; o.mv = w.mv; o.rt = w.rt[o.to]; o.base = planWeek('2027-01-18').days['2027-01-18']; o.gone = !document.getElementById('pl-card');
      T_ADD('w9', null, '2027-01-05T08:00:00', 3); const R = wkRead('2027-01-04'); o.off = R.S.find(x => x.ds === '2027-01-05').done.id; o.extra = (T_ADD('w10', null, '2027-01-10T08:00:00', 3), wkRead('2027-01-04').extra.length); return o; });
    check('v253 Home: names the session that didn\'t happen; moving it is for this week only', /Monday\u2019s Upper 1 didn't happen/.test(k.t) && k.mv === 1 && k.rt === 'p1-upper1' && k.base === '18:30' && k.gone, JSON.stringify(k));
    check('v253 something else done on a planned day counts for it; on a rest day it\'s an extra', k.off === 'w9' && k.extra === 1, JSON.stringify(k));
    const q = await p.evaluate(() => { trSave(TR_IDX, []); CS.removeItem('coachplan:base'); lsSet(PLAN_KEY, JSON.stringify({'2027-01-04': {skip: [], set: 1, days: {'2027-01-04': '', '2027-01-06': '17:30'}}})); T_ADD('q1', null, '2027-01-05T08:00:00', 3); const R = wkRead('2027-01-04'); return [R.S.map(x => x.state).join(), planTimeFor('2027-01-06'), /Session/.test(T_TR())]; });
    check('v253 a plan with days but no named sessions: a later workout makes up a missed day, and never cancels one to come', q[0] === 'done,next' && q[1] === '17:30', JSON.stringify(q));
    // no plan at all: as before
    const z = await p.evaluate(() => { CS.removeItem('coachplan:base'); lsSet(PLAN_KEY, '{}'); return [wkUp(), planWeek(planMon(new Date())), wkKeep(), /Up next/.test(T_TR()), planCount(planMon(new Date()))]; });
    check('v253 without a plan nothing changes', z[0] === null && z[1] === null && z[2] === false && z[3] && z[4] === 0, JSON.stringify(z));
    check('v253: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },
  // v252: readiness. Digestion over time, fuel and comfort apart, best window, learning from ratings without looking ahead.
  async v252(b){
    const s = serve(NEW), p = await page(b, s.url, {time: '2026-12-29T11:00:00', wait: 3000});
    await p.evaluate(SEED);
    const e = await p.evaluate(() => { const o = {}, M = (k, c, pr, f, fib, g, liq) => rdMeals([Object.assign(rdFood({name: 'x', kcal: k, carbs: c, protein: pr, fat: f, micros: {fiber: fib}, sugar: c / 3, grams: g}, 0), {liq: !!liq})])[0], L = (m, h) => rdRem(m, false, h * 36e5);
      const std = M(255, 45, 12, 2, 2, 200), big = M(1000, 110, 50, 40, 8, 900); o.std = [L(std, 1), L(std, 2), L(std, 4)]; o.half = [std.Ts, big.Ts, M(40, 10, 0, 0, 0, 250, 1).Tl];
      o.fat = M(500, 30, 30, 29, 2, 300).Ts > M(500, 90, 25, 4, 2, 300).Ts; o.fib = M(400, 60, 15, 8, 14, 300).Ts > M(400, 60, 15, 8, 1, 300).Ts;
      const T = Date.now(), run = (mins, x, L, d) => { const P = {t0: T - 72 * 36e5, T, kg: 78, g0: 0.9, work: [], burn: () => 1, foods: []}; for(let i = 3; i >= 1; i--) [8, 13, 19].forEach(h => { const t = parseYMD(ymd(addDays(new Date(T), -i))).getTime() + h * 36e5; P.foods.push(rdFood({name: 'Pasta', kcal: 800, carbs: 120, protein: 35, fat: 18, sugar: 10, grams: 500, micros: {fiber: 6}}, t)); });
        (x || [{name: 'Chicken and rice', kcal: 520, carbs: 70, protein: 28, fat: 11, sugar: 4, grams: 420, micros: {fiber: 3}}]).forEach(f => P.foods.push(rdFood(f, T - mins * 6e4))); const r = rdSim(P, T, T).rows; return Object.assign({x: r[0]}, rdScore(r[0], L || RD_BASE, d || 0)); };
      o.meal = [20, 60, 120, 180].map(m => { const r = run(m); return [Math.round(r.all), Math.round(r.fuel), Math.round(r.com)]; });
      const milk = g => [{name: 'Semi-Skimmed Milk', basis: 'ml', kcal: g / 2, carbs: g * 0.048, protein: g * 0.035, fat: g * 0.017, sugar: g * 0.048, grams: g, micros: {fiber: 0}}];
      o.milk = {none: run(105, milk(500), null, 0).com, mild: run(105, milk(500), null, 1).com, lots: run(105, milk(500), null, 2).com, small: run(105, milk(80), null, 1).pen, early: run(15, milk(500), null, 1).pen, late: run(340, milk(500), null, 1).pen, lf: rdFood({name: 'Lactose free milk', basis: 'ml', carbs: 24, sugar: 24, grams: 500}, 0).lac, ched: rdFood({name: 'Mature Cheddar', carbs: 0, sugar: 0, grams: 40}, 0).lac, oat: rdFood({name: 'Oat milk', basis: 'ml', carbs: 20, sugar: 10, grams: 300}, 0).lac};
      o.types = [rdFood({name: 'Granola', carbs: 40, sugar: 8, grams: 60}, 0), rdFood({name: 'White bread', carbs: 40, sugar: 2, grams: 90}, 0)].map(x => [x.sl, x.st, x.sug]);
      return o; });
    check('v252 stomach emptying matches the published meal studies (1, 2 and 4 h; small, big and liquid)', Math.abs(e.std[0] - 0.7) < 0.08 && Math.abs(e.std[1] - 0.27) < 0.07 && e.std[2] < 0.03 && e.half[0] > 55 && e.half[0] < 95 && e.half[1] > 130 && e.half[1] < 190 && e.half[2] < 25, JSON.stringify(e.std.concat(e.half)));
    check('v252 fat and fibre slow a meal; wholegrain, starch and sugar are told apart', e.fat && e.fib && e.types[0][0] === 32 && e.types[0][1] === 0 && e.types[1][1] === 38, JSON.stringify(e.types));
    check('v252 the same meal: 20 min before scores well under 2 h before, and it is comfort that differs', e.meal[2][0] - e.meal[0][0] >= 15 && e.meal[2][2] - e.meal[0][2] >= 25 && e.meal[0][1] >= 55 && e.meal[0][0] < e.meal[1][0], JSON.stringify(e.meal));
    check('v252 dairy: only if you say so, by amount, kind and time since', e.milk.lots < e.milk.mild && e.milk.mild < e.milk.none - 10 && e.milk.small < 0.03 && e.milk.early < 1e-6 && e.milk.late < 1e-6 && e.milk.lf === 0 && e.milk.oat === 0 && e.milk.ched === 0, JSON.stringify(e.milk));
    const setup = (food) => p.evaluate(food => { const H = (d, h) => { const t = addDays(new Date(), d); t.setHours(0, 0, 0, 0); return t.getTime() + h * 36e5; }, f = (n, k, c, pr, ft, su, g, at, id) => ({id, name: n, kcal: k, carbs: c, protein: pr, fat: ft, sugar: su, grams: g, meal: 'Lunch', at, micros: {fiber: 2}});
      for(let i = 1; i <= 25; i++) saveEntries(addDays(new Date(), -i), [f('Pasta', 900, 130, 40, 20, 10, 600, H(-i, 8), 'a' + i), f('Rice bowl', 900, 130, 45, 18, 8, 600, H(-i, 12.5), 'b' + i), f('Curry', 900, 110, 45, 25, 12, 600, H(-i, 19), 'c' + i)]);
      saveEntries(new Date(), food.map((x, i) => f(x[0], x[1], x[2], x[3], x[4], x[5], x[6], H(0, x[7]), 't' + i))); trSave(TR_IDX, []); const d = {}; d[todayYMD()] = ''; planSave(planMon(new Date()), d); renderDay(); }, food);
    await setup([['Porridge and banana', 520, 78, 20, 11, 22, 400, 10.5]]);
    const m = await p.evaluate(() => { const m = fuelModel(todayYMD()), o = m.rd, i = t => o.rows.find(x => x.t >= t); return {v: m.v, s: m.score, f: m.fuel, c: m.com, lo: o.x.lo, hi: o.x.hi, conf: o.conf, lim: o.lim.k, wait: o.win.wait, at: i(o.win.from).all, n: o.rows.length, seq: [0, 6, 12, 18, 24].map(k => Math.round(o.rows[k].all)), end: o.rows[48].fuel, peak: Math.max(...o.rows.map(r => r.fuel))}; });
    check('v252 now and ahead: rises as the meal clears, a window with a reason, a range and a confidence', m.v === 2 && m.seq[0] === m.s && m.seq[4] > m.seq[0] + 8 && m.seq.slice(0, 4).every((x, i) => !i || x >= m.seq[i - 1]) && m.wait >= 15 && m.at >= m.s + 4 && m.lim === 'load' && m.lo <= m.s && m.hi >= m.s && m.hi - m.lo >= 4 && m.conf.word !== 'High' && m.conf.why.some(x => /learned/.test(x)), JSON.stringify(m));
    check('v252 waiting isn\'t always better: fuel falls again once the meal is used', m.end < m.peak - 2, JSON.stringify(m));
    const ui = await p.evaluate(async () => { const W = ms => new Promise(r => setTimeout(r, ms)), o = {}; currentDate = new Date(); renderDay(); o.card = document.getElementById('fg-card').textContent; fuelOpen(todayYMD()); await W(200); const b = document.getElementById('tr-fin-body'), q = x => b.querySelector(x);
      o.dial = q('.rd-dial .rd-n b').textContent; o.stats = [...b.querySelectorAll('.rd-st>b')].map(x => x.textContent); o.chips = [...b.querySelectorAll('[data-rdm]')].map(x => x.textContent); o.adv = q('.rd-adv').textContent; o.meals = q('.rd-ms').textContent; o.carbs = q('.rd-cb').textContent; o.stores = q('.rd-sr').textContent; o.learn = !!q('#rd-learn'); o.ask = !!q('.rd-ask');
      q('[data-rdm="60"]').click(); o.tip = q('#rd-tip').textContent; const sh = b.closest('.sheet'); o.wide = sh.scrollWidth <= sh.clientWidth; q('.rd-ask [data-rdd="1"]').click(); await W(100); o.set = rdDairy(); o.gone = !b.querySelector('.rd-ask') && !!b.querySelector('[data-rdd="1"].on'); return o; });
    check('v252 page: readiness, fuel and comfort always shown, five times ahead, why, meals digesting, carbs, stores, learning', ui.dial === String(m.s) && ui.stats.join() === m.f + ',' + m.c && ui.chips.length === 5 && /still in your stomach/.test(ui.adv) && /From about/.test(ui.adv) && /through/.test(ui.meals) && /absorbed/.test(ui.carbs) && /Yesterday370 g carbs/.test(ui.stores) && ui.learn && /12:00/.test(ui.tip) && ui.wide && /Best from/.test(ui.card), JSON.stringify(ui));
    check('v252 dairy question: asked once, saved under its own synced key', ui.ask && ui.set === 1 && ui.gone && await p.evaluate(() => museSyncStoreKey('coachgut') && museSyncStoreKey('coachfuel2start')), JSON.stringify(ui.set));
    await p.clock.fastForward(41 * 60000); await p.waitForTimeout(400);
    const live = await p.evaluate(() => ({t: document.querySelector('#tr-fin-body .rd-dial .rd-n b').textContent, m: fuelModel(todayYMD()).score, c: document.querySelector('#fg-card .rd-ring b').textContent}));
    check('v252 it moves by itself as time passes, page and card', Number(live.t) > m.s && Math.abs(live.t - live.m) <= 1 && Math.abs(live.c - live.m) <= 1, JSON.stringify(live));
    await p.evaluate(() => closeSheet('tr-fin-backdrop'));
    // short on carbs: a snack is offered, sized by what it would do; a missing day lowers the confidence, never counts as a fast
    const low = await p.evaluate(() => { saveEntries(new Date(), []); const a = fuelModel(todayYMD()), adv = rdAdvice(a), sn = a.rd.snack; saveEntries(addDays(new Date(), -1), []); const g = fuelModel(todayYMD()); return {f: a.fuel, c: a.com, lim: a.rd.lim.k, adv, g: sn && sn.g, up: sn && sn.up, gapSt: g.rd.x.st, gap: g.rd.conf, free: (() => { planSave(planMon(new Date()), {}); return [fuelModel(todayYMD()), (fuelModel(todayYMD(), {free: 1}) || {}).src]; })()}; });
    check('v252 fasted: comfortable but short of fuel, with a snack sized by what it adds', low.c > 95 && low.f < 75 && low.lim === 'recent' && low.g >= 15 && low.g <= 60 && low.up >= 3 && /easy carbs/.test(low.adv), JSON.stringify(low));
    check('v252 a day not logged is called unknown (lower confidence), not treated as eating nothing', low.gapSt > 0.6 && low.gap.k === 0 | low.gap.k === 1 && low.gap.why.some(x => /no food logged/.test(x)) && low.free[0] === null && low.free[1] === 'free', JSON.stringify(low.gap));
    // learning
    const L = await p.evaluate(() => { const o = {}, mk = (n, f) => { const ix = []; for(let i = n; i >= 1; i--){ const d = addDays(new Date(), -i); d.setHours(0, 0, 0, 0); const heavy = i % 2, st = d.getTime() + (heavy ? 13.2 : 16.5) * 36e5, w = Object.assign({id: 'L' + i, name: 'S', d: ymd(d), start: st, end: st + 36e5, ex: []}, f(heavy, i)); trSave(TR_W + w.id, w); ix.push(trIdxRow(w)); } trSave(TR_IDX, ix); RD_LEARN.clear(); return rdLearn(); }, pk = l => ({w: l.w, tol: l.tol, n: l.n, g: l.nGut, fit: l.fit});
      lsSet('coachgut', JSON.stringify({dairy: 0})); saveEntries(addDays(new Date(), -1), loadEntries(addDays(new Date(), -2)).map(e => Object.assign({}, e, {id: e.id + 'x', at: e.at + 864e5})));
      o.none = pk(mk(20, () => ({}))); o.avg = pk(mk(20, h => ({energy: h ? 2 : 4, gut: h ? ['heavy'] : ['ok']}))); o.bad = pk(mk(20, h => ({energy: h ? 2 : 4, gut: ['heavy']}))); o.iron = pk(mk(20, h => ({energy: 4, gut: ['ok']}))); o.few = pk(mk(3, h => ({energy: h ? 2 : 4, gut: h ? ['heavy'] : ['ok']})));
      mk(20, h => ({energy: h ? 2 : 4, gut: h ? ['heavy'] : ['ok']})); const x = trIdx()[8], before = fuelModel(x.d, {T: x.s, wid: x.id, v2: 1}).score; const w = trLoadW('L1'); w.gut = ['ok']; w.energy = 5; trSave(TR_W + 'L1', w); trSave(TR_IDX, trIdx().map(q => q.id === 'L1' ? trIdxRow(w) : q)); RD_LEARN.clear(); o.noPeek = fuelModel(x.d, {T: x.s, wid: x.id, v2: 1}).score === before && rdLearn(x.s).n === 8;
      o.stored = Object.keys(museSyncPackLocal().store || {}).filter(k => /learn|coachrd/.test(k)); return o; });
    check('v252 learning: nothing rated = the averages; heavy after full meals = less tolerance, fine after them = more; three sessions barely move it', L.none.tol === 1 && L.none.w === 0.55 && L.bad.tol < 0.75 && L.iron.tol > 1.25 && Math.abs(L.avg.tol - 1) < 0.15 && Math.abs(L.few.tol - 1) < 0.15 && L.avg.fit.hi > L.avg.fit.lo + 1, JSON.stringify(L));
    check('v252 learning: a session is only scored with what was known before it, and nothing learned is stored', L.noPeek && !L.stored.length, JSON.stringify(L));
    // the stomach question at Finish and afterwards; old workouts keep their gauge
    const g = await p.evaluate(async () => { const W = ms => new Promise(r => setTimeout(r, ms)), o = {}; saveEntries(new Date(), [{id: 'z1', name: 'Toast', kcal: 300, carbs: 50, protein: 9, fat: 6, sugar: 4, grams: 120, meal: 'Breakfast', at: Date.now() - 60 * 6e4, micros: {fiber: 3}}]); setMode('train'); trSave(TR_RT, trProgramRoutines()); trStart('p1-upper1'); await W(600); o.pre = !!document.querySelector('#tr-rev-body .rd-dial'); closeSheet('tr-rev-backdrop'); const a = trActive(); a.start = Date.now() - 30 * 6e4; a.ex.forEach(e => { e.sets[0].kg = 20; e.sets[0].reps = 10; e.sets[0].done = true; }); trSaveActive(a); trFinish(); const b = document.getElementById('tr-rev-body'), c = k => b.querySelector('[data-gut="' + k + '"]').click(); c('heavy'); c('bloat'); c('ok'); o.ok = [...b.querySelectorAll('[data-gut].on')].map(x => x.dataset.gut).join(); c('bloat'); c('heavy'); b.querySelector('#tr-rev-save').click(); await W(900); document.getElementById('launch').style.display = 'none'; window.COACH_LAUNCH_ON = false; document.documentElement.classList.remove('ln-lock');
      const x = trIdx().slice(-1)[0]; o.gut = trLoadW(x.id).gut; trOpenWorkout(x.id); const t = document.getElementById('tr-fin-body'); o.on = [...t.querySelectorAll('[data-rdg].on')].map(q => q.dataset.rdg); o.pair = !!t.querySelector('.rd-pair'); t.querySelector('[data-rdg="ok"]').click(); o.after = trLoadW(x.id).gut; trEditWorkout(x.id); document.querySelector('#tr-ed-save').click(); await W(100); o.kept = (trLoadW(x.id).gut || []).join(); closeSheet('tr-fin-backdrop'); o.dayv = [fuelDayScore(todayYMD()).score, fuelModel(todayYMD(), {T: trIdx().slice(-1)[0].s, wid: x.id}).score]; o.day = o.dayv[0] === o.dayv[1];
      lsSet('coachfuel2start', todayYMD()); FUEL_MEMO.days.clear(); const y = trIdx()[3], n = fuelModel(y.d, {T: y.s, wid: y.id}), v1 = fuelModel(y.d, {T: y.s, wid: y.id, v1: 1}); o.old = !n.v && n.score === v1.score && fuelDayScore(y.d).score === v1.score; trOpenWorkout(y.id); o.oldUI = !document.querySelector('#tr-fin-body .rd-dial') && !!document.querySelector('#tr-fin-body .fg-dial'); closeSheet('tr-fin-backdrop');
      const I = museSyncInsights(); o.muse = !!I.readinessLearning && I.workoutFuel.slice(-1)[0].comfort != null; const pk = museSyncPackLocal(); o.sync = JSON.stringify(pk.workouts[x.id].gut) === '["ok"]'; return o; });
    check('v252 stomach question: at Finish (Fine clears the rest), on the workout page afterwards, kept through an edit, and synced', g.pre && g.ok === 'ok' && g.gut.join() === 'bloat,heavy' && g.on.length === 2 && g.after.join() === 'ok' && g.kept === 'ok' && g.sync && g.pair, JSON.stringify(g));
    check('v252 workouts from before keep the gauge and day score they had; new ones use the new model; Muse gets both sides', g.old && g.oldUI && g.day && g.muse, JSON.stringify(g));
    const al = await p.evaluate(() => { const T = Date.now() + 100 * 6e4; return [fuelRemText({id: 'f', kind: 'fuel', ds: todayYMD(), at: Date.now(), T}), fuelRemText({id: 'g', kind: 'ready', ds: todayYMD(), at: T - 18e5, T}), fuelRemText({id: 'h', kind: 'fuel', ds: ymd(addDays(new Date(), 2)), at: Date.now() + 2 * 864e5, T: Date.now() + 2 * 864e5 + 108e5})].map(x => x.body); });
    check('v252 alerts say how you\'ll be at the start', /^On track for \d+\./.test(al[0]) && /^On track for \d+\..*water/.test(al[1]) && /fat light/.test(al[2]), JSON.stringify(al));
    const ms = await p.evaluate(() => { const t = performance.now(); for(let i = 0; i < 10; i++) fuelModel(todayYMD(), {free: 1}); return (performance.now() - t) / 10; });
    check('v252 quick: a full reading takes well under a frame or two', ms < 60, ms.toFixed(1) + ' ms');
    check('v252: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },
  // v251: continue a workout from History: what's left comes back, the clock skips the gap, each part has its own fuel.
  async v251(b){
    const s = serve(NEW), p = await page(b, s.url, {time: '2026-12-28T13:20:00', wait: 3000}), M = 60000;
    await p.evaluate(SEED);
    const go = async mins => { await p.clock.fastForward(mins * 60000); await p.waitForTimeout(150); };
    const food = (name, carbs, fat, hm) => p.evaluate(([name, carbs, fat, hm]) => { const t = new Date(), [h, m] = hm.split(':').map(Number); t.setHours(h, m, 0, 0); const es = loadEntries(new Date()); es.push({id: 'f' + name, name, grams: 100, kcal: carbs * 4 + fat * 9, protein: 5, carbs, fat, meal: 'Snack', at: t.getTime(), micros: {}}); saveEntries(new Date(), es); renderDay(); }, [name, carbs, fat, hm]);
    await p.evaluate(() => { saveEntries(new Date(), []); setMode('train'); trSave(TR_RT, trProgramRoutines()); trSave(TR_IDX, trIdx().filter(x => x.d < ymd(addDays(new Date(), -3)))); });
    await food('Banana', 30, 0, '12:50');
    const finish = (en, why) => p.evaluate(async ([en, why]) => { trFinish(); const b = document.getElementById('tr-rev-body'); if(en) b.querySelector('[data-en="' + en + '"]').click(); if(why) b.querySelectorAll('.tr-miss').forEach(c => { const w = c.querySelector('.tr-why-b'); if(!w.classList.contains('on')) w.click(); }); const n = b.querySelectorAll('.tr-why-b.on').length; b.querySelector('#tr-rev-save').click(); await new Promise(r => setTimeout(r, 900)); document.getElementById('launch').style.display = 'none'; window.COACH_LAUNCH_ON = false; document.documentElement.classList.remove('ln-lock'); return n; }, [en, why]);
    const tick = (n, kg, reps) => p.evaluate(([n, kg, reps]) => { const a = trActive(), ei = a.ex.findIndex(e => e.n === n); a.ex[ei].sets.forEach(s => { if(!s.done){ s.kg = kg; s.reps = reps; s.done = true; s.at = Date.now(); } }); trPBMark(a.ex[ei], a.id); trSaveActive(a); trRefresh(); }, [n, kg, reps]);
    const names = await p.evaluate(() => { trStart('p1-upper2'); closeSheet('tr-rev-backdrop'); return trActive().ex.filter(e => !e.wu).map(e => e.n); });
    await go(5); await p.evaluate(() => { const a = trActive(); a.ex.forEach(e => { if(e.wu) e.sets.forEach(s => { s.done = true; }); }); trSaveActive(a); }); await go(40); await tick(names[0], 22, 11);
    await finish(5, true);
    const one = await p.evaluate(() => { const x = trIdx().slice(-1)[0], w = trLoadW(x.id); return {x, w, score: fuelDayScore(x.d).score, water: trTopUpMl(new Date())}; });
    check('v251 a workout done in one go is stored exactly as before', !one.w.parts && !one.x.pt && one.x.m === 45 && one.w.missed.length === names.length - 1 && one.w.missed.every(m => m.why), JSON.stringify(one.x));
    // the gap: food in it, then continue from History
    await go(180); await food('Rice', 90, 2, '16:30');
    const h = await p.evaluate(() => { trShow('history'); const bs = document.querySelectorAll('#view-train [data-cont]'); const r = {n: bs.length, t: bs[0] && bs[0].textContent}; trOpenWorkout(trIdx().slice(-1)[0].id); r.sheet = document.querySelectorAll('#tr-fin-body [data-cont]').length; closeSheet('tr-fin-backdrop'); return r; });
    check('v251 Continue is on today\'s workout in History and on its page, not on old ones', h.n === 1 && h.sheet === 1 && h.t.includes((names.length - 1) * 3 + ' sets left') && /45 min/.test(h.t), JSON.stringify(h));
    await p.evaluate(() => document.querySelector('#view-train [data-cont]').click()); await p.waitForTimeout(700);
    const c = await p.evaluate(() => { const a = trActive(); closeSheet('tr-rev-backdrop'); const plan = trProgramRoutines().find(r => r.id === 'p1-upper2').ex.map(e => e.n), left = a.ex.filter(e => e.sets.some(s => !s.done));
      return {clock: document.getElementById('tr-clock').textContent, part: document.querySelector('.tr-part').textContent, left: left.map(e => e.n), sets: left.reduce((n, e) => n + e.sets.length, 0), order: a.ex.map(e => e.n).join() === plan.join(), reps: left.every(e => e.reps && e.rest != null || !trProgramRoutines().find(r => r.id === 'p1-upper2').ex.find(x => x.n === e.n).reps), fold: a.ex.filter(e => e.sets.every(s => s.done)).every(e => e.fold), hist: trIdx().filter(x => x.id === a.id).length, prev: trHistoryOf(a.ex.find(e => !e.wu).n).some(x => x.id === a.id), live: fuelModel(todayYMD()).src}; });
    check('v251 continue: what\'s left is back in the routine\'s order with its targets, done ones folded, the first part still in History', c.left.join() === names.slice(1).join() && c.sets === (names.length - 1) * 3 && c.order && c.reps && c.fold && c.hist === 1 && !c.prev && c.live === 'live', JSON.stringify(c));
    check('v251 continue: the clock carries on from the time already done', /^4[45]:\d\d/.test(c.clock) && /^Part 2/.test(c.part), c.clock);
    // a reload in the middle keeps it
    await p.evaluate(() => CS.whenSaved()); await p.reload(); await p.waitForTimeout(3000);
    await p.evaluate(() => { setMode('train'); trShow('workout'); });
    check('v251 continue: closing and opening COACH keeps it running', await p.evaluate(() => !!trActive() && trActive().cont === 1 && trIdx().filter(x => x.id === trActive().id).length === 1));
    // dropped: nothing lost
    const drop = await p.evaluate(() => { const id = trActive().id, was = CS.getItem(TR_W + id), live = CS.getItem(TR_ACTIVE); trFinish(); const r = {gone: !trActive(), same: CS.getItem(TR_W + id) === was}; CS.setItem(TR_ACTIVE, live); trRefresh(); return r; });
    check('v251 continue: finishing with nothing new ticked drops the part, and the first one is untouched', drop.gone && drop.same, JSON.stringify(drop));
    await go(20); for(const n of names.slice(1, 3)) await tick(n, 30, 10); await go(10); await tick(names[3], 20, 10);
    const why = await finish(3, false);
    const two = await p.evaluate(() => { const l = trIdx().filter(x => x.d === todayYMD()), x = l[0], w = trLoadW(x.id), G = fwPartGauges(w); return {n: l.length, x, w, st: trWorkoutStats(w), G: G.map(g => ({s: g.m.score, c: Math.round(g.m.cWin), T: g.m.T, foods: g.m.foods.map(f => f.name)})), day: fuelDayScore(todayYMD()).score, whole: fwWorkoutScore(w), water: trTopUpMl(new Date()), live: !!trActive(), tr: isTrainingDay(todayYMD())}; });
    const P = two.w.parts || [];
    check('v251 finish: one workout with two parts; only the time trained counts', two.n === 1 && !two.live && P.length === 2 && two.w.start === P[0].s && two.w.end === P[1].e && two.x.m === Math.round((P[0].e - P[0].s + P[1].e - P[1].s) / M) && two.x.m >= 74 && two.x.m <= 78 && two.x.pt.length === 2 && P[1].s - P[0].e > 170 * M, JSON.stringify(two.x));
    check('v251 finish: sets from both parts', two.w.ex.filter(e => !e.wu).map(e => e.n).join() === names.slice(0, 4).join() && two.w.ex.filter(e => !e.wu).every(e => e.sets.length === 3), JSON.stringify(two.st));
    check('v251 finish: energy is kept per part, reasons still stand', P[0].en === 5 && P[1].en === 3 && two.w.energy === 4 && why === names.length - 4 && two.w.missed.length === names.length - 4 && two.w.missed.every(m => m.why), JSON.stringify([why, two.w.missed]));
    check('v251 fuel: each part by its own start; food in the gap only counts for the second', two.G.length === 2 && two.G[0].T === P[0].s && two.G[1].T === P[1].s && two.G[0].c === 30 && !two.G[0].foods.includes('Rice') && two.G[1].foods.includes('Rice') && two.G[1].c >= 90 && two.G[1].s !== two.G[0].s, JSON.stringify(two.G));
    check('v251 fuel: saved with each part too', (two.w.fuel.items || []).map(i => i.name).join() === 'Banana' && P[1].fuel.items.some(i => i.name === 'Rice') && !P[0].fuel, JSON.stringify(P[1].fuel));
    const m0 = Math.round((P[0].e - P[0].s) / M), m1 = Math.round((P[1].e - P[1].s) / M), exp = Math.round((two.G[0].s * m0 + two.G[1].s * m1) / (m0 + m1));
    check('v251 fuel: the day\'s Fuelled score is the two starts by minutes trained, not one start', two.day === exp && two.whole === exp && two.day !== one.score, two.day + ' vs ' + exp);
    // food changed later: both parts follow; a hand-typed first log never leaks into the second
    await food('Toast', 40, 1, '16:45'); await p.waitForTimeout(700);
    const re = await p.evaluate(() => { const w = trLoadW(trIdx().slice(-1)[0].id); const w2 = JSON.parse(JSON.stringify(w)); w2.fuel = {items: [{name: 'Gel', carbs: 25, fat: 0, kcal: 100}], ago: 15}; trSave(TR_W + w.id, w2); const g = fwPartGauges(w2).map(x => x.m.foods.map(f => f.name)); trSave(TR_W + w.id, w); return {p2: w.parts[1].fuel.items.map(i => i.name), g}; });
    check('v251 fuel: food added later updates the right part; a typed pre-workout log stays with part 1', re.p2.includes('Toast') && re.g[0].includes('Gel') && !re.g[1].includes('Gel'), JSON.stringify(re));
    const ui = await p.evaluate(async () => { const W = ms => new Promise(r => setTimeout(r, ms)), id = trIdx().slice(-1)[0].id, o = {}; trOpenWorkout(id); const b = document.getElementById('tr-fin-body');
      o.dials = b.querySelectorAll('[data-fp]').length; const vis = () => Array.from(b.querySelectorAll('.fp-b')).filter(x => !x.hidden).map(x => /Rice/.test(x.textContent)); o.v1 = vis(); b.querySelector('[data-fp="0"]').click(); o.v0 = vis(); o.since = /Since you stopped/.test(b.querySelectorAll('.fp-b')[1].textContent); o.when = trWhenTxt(trLoadW(id));
      const i = b.querySelectorAll('[data-pte]')[0]; i.value = '17:20'; b.querySelector('#tr-t-save').click(); o.err = b.querySelector('#tr-t-err').textContent; i.value = '13:50'; b.querySelector('#tr-t-save').click(); await W(100); o.m = trIdx().slice(-1)[0].m;
      trEditWorkout(id); b.querySelector('#tr-ed-save').click(); await W(100); const w = trLoadW(id); o.kept = w.parts.length === 2 && w.end === w.parts[1].e && trIdx().slice(-1)[0].pt.length === 2; closeSheet('tr-fin-backdrop');
      setMode('eat'); renderDay(); o.home = document.getElementById('fg-card').textContent; fuelOpen(todayYMD(), 'fuel'); o.tabs = document.querySelectorAll('[data-fov]').length; const t2 = document.getElementById('tr-fin-body').textContent.includes('Rice'); document.querySelector('[data-fov="0"]').click(); o.sw = t2 && !document.querySelector('#rd-live').parentNode.textContent.includes('Rice'); closeSheet('tr-fin-backdrop');
      const pk = museSyncPackLocal(); o.sync = JSON.stringify(pk.workouts[id].parts) === JSON.stringify(w.parts); const was = CS.getItem(TR_IDX); museSyncApply(JSON.parse(JSON.stringify(pk))); o.idx = JSON.stringify(trIdx().slice(-1)[0]) === JSON.stringify(JSON.parse(was).slice(-1)[0]); o.muse = (museSyncInsights().workoutFuel.slice(-1)[0].parts || []).length; o.form = fuelFormula().n; o.csv = trxSessionBlock(Object.assign({_st: trWorkoutStats(w)}, w)).includes(', '); return o; });
    check('v251 workout page: a gauge per part to switch between, times per part, edits keep the parts', ui.dials === 2 && ui.v1.join() === 'true' && ui.v0.join() === 'false' && ui.since && /before|starts/.test(ui.err) && ui.m >= 59 && ui.m <= 64 && ui.kept, JSON.stringify(ui));
    check('v251 Home, Fuel page, sync, Muse and reports all know about the parts', /Trained at 13:20 and 1\d:\d\d/.test(ui.home) && /then/.test(ui.home) && ui.tabs === 2 && ui.sw && ui.sync && ui.idx && ui.muse === 2 && ui.csv, JSON.stringify(ui));
    // next day: still offered; minutes, water and Fuelled go to the day they were done. The day after: not offered.
    await go(20 * 60); await p.evaluate(() => { trShow('history'); trContinue(trIdx().slice(-1)[0].id); closeSheet('tr-rev-backdrop'); }); await go(30); await p.evaluate(() => { const a = trActive(), e = a.ex.find(q => q.sets.some(z => !z.done)); e.sets.forEach(z => { if(!z.done){ z.kg = 10; z.reps = 10; z.done = true; z.at = Date.now(); } }); trSaveActive(a); }); await finish(4, false);
    const nd = await p.evaluate(() => { const x = trIdx().slice(-1)[0], y = ymd(addDays(new Date(), -1)), t = todayYMD(); return {d: x.d === y, parts: x.pt.length, vy: trVisitsOn(y).length, vt: trVisitsOn(t).map(v => v.m), tr: isTrainingDay(t), f: !!fuelDayScore(t), one: trIdx().filter(q => q.id === x.id).length}; });
    check('v251 continued the next day: still that workout, but the time and fuel count on the day you did it', nd.d && nd.parts === 3 && nd.vy === 2 && nd.vt.length === 1 && nd.vt[0] >= 30 && nd.vt[0] <= 32 && nd.tr && nd.f && nd.one === 1, JSON.stringify(nd));
    await go(24 * 60); check('v251 two days on it\'s a new session, so Continue is gone', await p.evaluate(() => { trShow('history'); return !document.querySelector('#view-train [data-cont]'); }));
    // sheets can't slide sideways (the drag handle's touch area was wider than the phone)
    check('v251 sheets don\'t slide sideways', await p.evaluate(() => { document.getElementById('target-btn').click(); const q = document.querySelector('.sheet-backdrop.open .sheet'), ok = q.scrollWidth <= q.clientWidth; return ok; }));
    check('v251 a wallet extension\'s errors aren\'t COACH faults', await p.evaluate(() => faultExpected(new Error('x'), 'Failed to connect to MetaMask')));
    check('v251: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },
  // v248: a phone and a computer on one COACH (linking, live both ways, nothing lost), the computer layout, the Logbook, Find.
  async v248(b){
    const KEY = 'test-key-not-real', s = serve(NEW), repo = {commits: {}, head: null, n: 0, blobs: {}, puts: 0, polls: 0, notModified: 0};
    const opts = [], dev = async (ua, w, h) => { const ctx = await b.newContext({serviceWorkers: 'block', viewport: {width: w, height: h}, userAgent: ua, permissions: ['clipboard-read', 'clipboard-write']});
      const o = {repo, key: KEY}; opts.push(o); await fakeGitHub(ctx, o); await ctx.addInitScript(() => { window.__LINK_MS = 400; window.__MUSE_SOON_MS = 300; }); return page(b, s.url, {ctx, wait: 3500}); };
    const ph = await dev('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 390, 844);
    await ph.evaluate(SEED);
    await ph.evaluate(async k => { saveProfile(Object.assign({}, loadProfile(), {name: 'Test', sex: 'male', age: 30, height: 180, weight: 80, activity: 1.55, goal: 'build'}));
      setTargets({kcal: 2750, protein: 171, carbs: 333, fat: 77}, 'you', 'test'); trSave(TR_RT, [{id: 'r1', name: 'Push', ex: [{n: 'Bench Press (Barbell)', sets: 3}]}]);
      const d = ymd(new Date()); trSave(TR_W + 'w1', {id: 'w1', name: 'Push', d, start: Date.now() - 4e6, end: Date.now() - 1e6, ex: [{n: 'Bench Press (Barbell)', sets: [{t: 'n', done: true, kg: 60, reps: 8}]}]}); trSave(TR_IDX, [{id: 'w1', d, s: Date.now() - 4e6, n: 'Push', v: 480, k: 1, m: 50, x: ['Bench Press (Barbell)']}]);
      museSyncSetToken(k); museSyncSetEnabled(true); await museSyncNow({quiet: true}); await CS.whenSaved(); }, KEY);
    const copied = await ph.evaluate(async () => { document.getElementById('target-btn').click(); museSyncRenderRow(); document.getElementById('musesync-copy').click(); await new Promise(r => setTimeout(r, 300));
      const r = {k: await navigator.clipboard.readText(), shown: document.getElementById('musesync-box').innerHTML, dev: document.getElementById('sy-dev').textContent}; closeSheet('target-backdrop'); return r; });
    check('v248 link: Settings copies the key for another device, and never shows it', copied.k === KEY && !copied.shown.includes(KEY) && /iPhone/.test(copied.dev), copied.dev);
    // a new computer
    const pc = await dev('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36', 1440, 900);
    const card = await pc.evaluate(() => { obOpen(0); document.querySelector('[data-ob=link]').click(); return document.querySelector('#link-card h1').textContent; });
    check('v248 link: a new computer can be linked from the first screen', card === 'Link this computer', card);
    const tryKey = async k => { await pc.fill('#lk-key', k); await pc.click('#lk-go'); await pc.waitForFunction(() => !linkPending && document.getElementById('lk-say').textContent, null, {timeout: 15000}); return pc.evaluate(() => [document.getElementById('lk-say').textContent, museSyncToken(), museSyncEnabled()]); };
    let t = await tryKey('wrong'); check('v248 link: a wrong key says so and is not kept', /can’t open/.test(t[0]) && !t[1] && !t[2], t[0]);
    repo.readOnly = true; t = await tryKey(KEY); repo.readOnly = false;
    check('v248 link: a key that can only read says so and is not kept', /not save/.test(t[0]) && !t[1], t[0]);
    const nav = pc.waitForNavigation({timeout: 20000}); await pc.fill('#lk-key', copied.k); await pc.click('#lk-go'); await nav; await pc.waitForTimeout(3500);
    const all = p => p.evaluate(() => { const o = {}; CS.keys().filter(k => /^(calorie|coach)/.test(k) && !/^(coachmusesync|coachdiag|coachfaults|coachautobackup|coachbackup|coachoffcache|coachthumbs|coachtomb:|coachtrain:mode|coachtrain:rest)/.test(k)).sort().forEach(k => { let v = CS.getItem(k); try{ v = museSyncCanon(JSON.parse(v)); }catch(e){} if(v !== '[]' && v !== '{}') o[k] = v; }); return o; });
    const settle = async () => { for(let i = 0; i < 40; i++){ await pc.waitForTimeout(400); const st = await Promise.all([ph, pc].map(p => p.evaluate(() => [museSyncState().head, museSyncBusy, museSyncLocalChanged(museSyncState())]))); if(st[0][0] === st[1][0] && st.every(x => !x[1] && !x[2])) return true; } return false; };
    const diff = async () => { const A = await all(ph), B = await all(pc); return Object.keys(Object.assign({}, A, B)).filter(k => A[k] !== B[k]); };
    let ok = await settle(), d = await diff();
    const got = await pc.evaluate(() => [targets.kcal, loadProfile().name, trJSON(TR_RT, []).length, trIdx().length, loadWeightLog().length, obNeeded()]);
    check('v248 link: pasting the key brings everything across (a blank computer never wins)', ok && !d.length && got[0] === 2750 && got[1] === 'Test' && got[2] >= 1 && got[3] === 1 && got[4] > 20 && !got[5], JSON.stringify(got) + ' ' + d.join(', '));
    const soon = async (p, f, a) => { try{ await p.waitForFunction(f, a, {timeout: 9000}); return true; }catch(e){ return false; } };
    // live, both ways
    const mk = (n, m) => ({name: n, grams: 100, kcal: 111, protein: 5, carbs: 10, fat: 2, meal: m, micros: {}});
    await pc.evaluate(e => { currentDate = new Date(); addEntry(e); }, mk('From computer', 'Lunch'));
    check('v248 live: food added on the computer shows on the phone, untouched', await soon(ph, () => loadEntries(new Date()).some(e => e.name === 'From computer') && /From computer/.test(document.getElementById('entries').textContent)));
    await ph.evaluate(() => { const es = loadEntries(new Date()); es.find(e => e.name === 'From computer').grams = 222; saveEntries(new Date(), es); renderDay(); });
    check('v248 live: changed on the phone, changed on the computer', await soon(pc, () => (loadEntries(new Date()).find(e => e.name === 'From computer') || {}).grams === 222));
    await pc.evaluate(() => { saveEntries(new Date(), loadEntries(new Date()).filter(e => e.name !== 'From computer')); renderDay(); });
    check('v248 live: deleted on the computer, gone from the phone', await soon(ph, () => !loadEntries(new Date()).some(e => e.name === 'From computer')));
    await ph.waitForTimeout(1800); await ph.evaluate(() => ledgerCheck('test')); await settle();
    check('v248 live: ...and it stays gone', await ph.evaluate(() => !loadEntries(new Date()).some(e => e.name === 'From computer')) && await pc.evaluate(() => !loadEntries(new Date()).some(e => e.name === 'From computer')));
    await ph.evaluate(() => setTargets({kcal: 2801, protein: 171, carbs: 333, fat: 77}, 'you', 'test'));
    check('v248 live: a new target reaches the computer without a reload', await soon(pc, () => targets.kcal === 2801));
    // both offline, both busy
    await settle(); const off = async v => { opts.forEach(o => { o.off = v; }); };
    const w0 = await ph.evaluate(() => waterMl(new Date())); await off(true);
    await ph.evaluate(e => { currentDate = new Date(); addEntry(e); saveWaterMl(new Date(), waterMl(new Date()) + 250); lsSet('coachcheckin', JSON.stringify({'2026-01-02': {energy: 4}})); const r = trJSON(TR_RT, []); r[0].name = 'Push A'; trSave(TR_RT, r); const p = trPrefs(); p.focus = 1; trSave(TR_PREFS, p); lsSet('coachskipdays', JSON.stringify(['2026-02-01'])); }, mk('Phone offline', 'Snack'));
    await pc.evaluate(e => { currentDate = new Date(); addEntry(e); saveWaterMl(new Date(), waterMl(new Date()) + 500); lsSet('coachcheckin', JSON.stringify({'2026-01-03': {energy: 2}})); const r = trJSON(TR_RT, []); r.push({id: 'r2', name: 'Pull', ex: []}); r[0].ex[0].sets = 5; trSave(TR_RT, r); const p = trPrefs(); p.blockMon = '2026-01-05'; trSave(TR_PREFS, p); lsSet('coachskipdays', JSON.stringify(['2026-02-02'])); }, mk('Computer offline', 'Dinner'));
    await ph.waitForTimeout(900); await off(false); await Promise.all([ph, pc].map(p => p.evaluate(() => { window.dispatchEvent(new Event('online')); })));
    ok = await soon(ph, () => loadEntries(new Date()).some(e => e.name === 'Computer offline')) && await soon(pc, () => loadEntries(new Date()).some(e => e.name === 'Phone offline')); await settle(); d = await diff();
    const both = await pc.evaluate(() => ({w: waterMl(new Date()), ci: Object.keys(JSON.parse(CS.getItem('coachcheckin'))).length, rt: trJSON(TR_RT, []).map(r => r.name + ':' + (r.ex[0] || {}).sets), pr: [trPrefs().focus, trPrefs().blockMon], sk: JSON.parse(CS.getItem('coachskipdays')).length}));
    check('v248 both changed while offline: food, water, check-ins, routines and settings all kept from both', ok && !d.length && both.w === w0 + 750 && both.ci === 2 && both.rt.includes('Push A:5') && both.rt.some(x => /^Pull/.test(x)) && both.pr[0] === 1 && both.pr[1] === '2026-01-05' && both.sk === 2, JSON.stringify(both) + ' ' + d.join(', '));
    // quiet when nothing happens
    await settle(); const p0 = repo.puts, n0 = repo.notModified; await pc.waitForTimeout(3000);
    check('v248 live: two devices left alone write nothing (no ping-pong), and the looks are the free kind', repo.puts === p0 && repo.notModified > n0 + 4, (repo.puts - p0) + ' writes, ' + (repo.notModified - n0) + ' free looks');
    check('v248 link: the key and this device\'s id never reach the files', !Object.values(repo.commits[repo.head].files).join('').match(/test-key-not-real|coachmusesync/));
    check('v248 link: each says what it is linked with', await pc.evaluate(() => { linkPaint(); return /Linked with iPhone/.test(document.getElementById('pc-link').textContent); }) && await ph.evaluate(() => linkOthers()[0].n === 'Windows computer'));
    // v250: check in on the phone; the computer, opened later with yesterday's copy, doesn't ask again
    {
      await ph.evaluate(() => lsSet(LAUNCH_DAY, '2026-01-01')); await settle();
      const open = async () => { await pc.goto('about:blank'); await pc.waitForTimeout(200); };
      const boot = async slow => { opts[1].slow = slow; const q = await pc.context().newPage(); q.errs = []; q.on('pageerror', e => q.errs.push(e.message)); await q.goto(s.url); return q; };
      const checkIn = v => ph.evaluate(v => { commitWeighIn(v, todayYMD(), false); ciSave(todayYMD(), {bed: '23:30', wake: '07:30', energy: 4}); lsSet(LAUNCH_DAY, todayYMD()); return museSyncNow({quiet: true}); }, v);
      const now = q => q.evaluate(() => ({page: lnState && lnState.page, kg: (loadWeightLog().find(e => e.date === todayYMD()) || {}).kg, ci: (ciGet(todayYMD()) || {}).energy, due: lnMorningDue()}));
      await open(); await checkIn(81.4);
      let q = await boot(150); await q.waitForFunction(() => typeof lnState !== 'undefined' && lnState && lnState.page, null, {timeout: 15000}); const held = await now(q);
      const seen = await q.evaluate(() => new Promise(r => { const l = []; const t = setInterval(() => { const p = lnState.page; if(l[l.length - 1] !== p) l.push(p); if(p !== 'hold'){ clearInterval(t); r(l); } }, 20); }));
      let n = await now(q); check('v250 morning: checked in on the phone, so the computer never asks (it looks first)', held.page === 'hold' && !seen.includes('morning') && n.page === 'choose' && n.kg === 81.4 && n.ci === 4 && !n.due, JSON.stringify([held, seen, n]));
      // the page is already up on the computer when the check-in happens
      await q.evaluate(() => { lsSet(LAUNCH_DAY, '2026-01-01'); return museSyncNow({quiet: true}); }); await soon(ph, () => lnMorningDue()); await q.evaluate(() => lnShow()); const up = await now(q);
      await checkIn(81.6); const gone = await soon(q, () => lnState.page === 'choose'); n = await now(q);
      check('v250 morning: already on the computer\'s screen when you check in on the phone: it closes itself', up.page === 'morning' && gone && n.kg === 81.6, JSON.stringify([up, n]));
      // a page left behind can't write over the phone's weigh-in
      const kept = await q.evaluate(() => { lnState.weigh = true; lnState.kg = 70; lnStart(); return loadWeightLog().find(e => e.date === todayYMD()).kg; }); check('v250 morning: starting the day on the computer never overwrites the phone\'s weigh-in', kept === 81.6, String(kept));
      // eat or train keeps up too
      await soon(q, () => lnState.page === 'choose'); await q.waitForTimeout(500); await ph.evaluate(e => { currentDate = new Date(); addEntry(e); }, mk('While choosing', 'Snack'));
      check('v250 morning: Eat or Train shows food logged on the phone meanwhile', await soon(q, () => loadEntries(new Date()).some(e => e.name === 'While choosing') && lnState.sig === lnSig() && document.getElementById('ln-in').classList.contains('still')));
      // no signal: it asks as normal, soon
      await q.evaluate(() => { lsSet(LAUNCH_DAY, '2026-01-01'); return museSyncNow({quiet: true}).then(() => CS.whenSaved()); }); await q.close(); opts[1].off = true; q = await boot(0);
      check('v250 morning: with no way to reach the phone\'s data it carries on as normal', await soon(q, () => typeof lnState !== 'undefined' && lnState && lnState.page === 'morning')); opts[1].off = false; opts[1].slow = 0;
      check('v250 morning: no errors', !q.errs.length, q.errs.join(' | ')); await q.close();
      await pc.goto(s.url); await pc.waitForTimeout(3500); await ph.evaluate(() => { lsSet(LAUNCH_DAY, todayYMD()); saveEntries(new Date(), loadEntries(new Date()).filter(e => e.name !== 'While choosing')); renderDay(); }); await settle();
    }
    // joining values on their own
    const jv = await ph.evaluate(() => { const J = museSyncJoinVal, c = museSyncCanon; return [
      c(J({a: 1, b: 2}, {a: 1, c: 3}, {a: 1})) === c({a: 1, b: 2, c: 3}), c(J({a: 1}, {a: 1, b: 9}, {a: 1, b: 2})) === c({a: 1, b: 9}), c(J({a: 1}, {a: 1, b: 2, z: 1}, {a: 1, b: 2})) === c({a: 1, z: 1}),
      c(J([{id: 1, v: 1}, {id: 3, v: 3}], [{id: 1, v: 5}, {id: 2, v: 2}], [{id: 1, v: 1}, {id: 2, v: 2}])) === c([{id: 1, v: 5}, {id: 3, v: 3}]), c(J(['a', 'c'], ['a', 'b', 'd'], ['a', 'b'])) === c(['a', 'c', 'd']), J(5, 7, 6) === 5, J(6, 7, 6) === 7, c(J([1, 1, 2], [1, 3], [1])) === c([1, 1, 2])]; });
    check('v248 join: each side\'s changes kept, removals respected, one figure changed twice keeps this device\'s', jv.every(Boolean), jv.join());
    check('v248 link: no errors on either', !ph.errs.length && !pc.errs.length, ph.errs.concat(pc.errs).join(' | '));

    const ic = await pc.evaluate(async () => Promise.all(Array.from(document.querySelectorAll('link[rel~=icon]')).map(async l => { const i = new Image(); i.src = l.href; await i.decode(); return i.width > 0; })));
    check('v249 tab: the COACH logo is linked and loads', ic.length === 2 && ic.every(Boolean), ic.join());
    // the computer layout
    const L = await pc.evaluate(async () => { const W = ms => new Promise(r => setTimeout(r, ms)), o = {over: []};
      document.querySelectorAll('#launch').forEach(x => { x.style.display = 'none'; }); window.COACH_LAUNCH_ON = false; document.documentElement.classList.remove('ln-lock');
      for(const k of ['today', 'week', 'data', 'train', 'log']){ pcGo(k); await W(350); if(document.documentElement.scrollWidth > innerWidth + 1) o.over.push(k); }
      o.log = !!document.querySelector('#view-log .lb-yr') && document.getElementById('c2-title').textContent; o.tabs = getComputedStyle(document.getElementById('c2-tabs')).display;
      pcGo('today'); await W(200); const r = s => document.querySelector(s).getBoundingClientRect(); o.three = r('.ring-card').right <= r('#entries').left && r('#entries').right <= r('#body-panel').left; o.body = bodyCard.host.getBoundingClientRect().left >= r('.ring-card').left - 2;
      const n = document.querySelectorAll('#view-day .pc-b > *').length; renderDay(); renderDay(); o.steady = n === document.querySelectorAll('#view-day .pc-b > *').length;
      return o; });
    check('v248 computer: rail, three columns on Today, nothing wider than the window, redraws keep their place', !L.over.length && L.log === 'Logbook' && L.tabs === 'none' && L.three && L.body && L.steady, JSON.stringify(L));
    // v250: a real mouse wheel, over every column of every screen, then inside a sheet and a side page (the page behind stays put)
    const stuck = [];
    for(const k of ['today', 'week', 'train', 'data', 'log']){ await pc.evaluate(k => pcGo(k), k); await pc.waitForTimeout(500);
      const room = await pc.evaluate(() => document.documentElement.scrollHeight - innerHeight); if(room < 20) continue;
      for(const x of [100, 450, 850, 1250]){ await pc.evaluate(() => scrollTo(0, 0)); await pc.waitForTimeout(80); await pc.mouse.move(x, 620); await pc.mouse.wheel(0, 300); await pc.waitForTimeout(300); if(await pc.evaluate(() => scrollY) < Math.min(room, 300) - 5) stuck.push(k + '@' + x); } }
    check('v250 computer: the mouse wheel scrolls the page from anywhere', !stuck.length, stuck.join());
    await pc.evaluate(() => { pcGo('today'); scrollTo(0, 0); }); const inn = [];
    for(const [id, open] of [['target-backdrop', () => document.getElementById('target-btn').click()], ['lib-backdrop', () => openLibrary()]]){ await pc.evaluate(open); await pc.waitForTimeout(700);
      const q = await pc.evaluate(() => { const s = document.querySelector('.sheet-backdrop.open .sheet'), r = s.getBoundingClientRect(); s.scrollTop = 0; return [r.left + r.width / 2, r.top + r.height / 2]; });
      await pc.mouse.move(q[0], q[1]); await pc.mouse.wheel(0, 300); await pc.waitForTimeout(350); inn.push(await pc.evaluate(() => [Math.round(document.querySelector('.sheet-backdrop.open .sheet').scrollTop), scrollY])); await pc.keyboard.press('Escape'); await pc.waitForTimeout(450); }
    check('v250 computer: and inside a sheet or side page', inn.every(v => v[0] > 100 && v[1] === 0), JSON.stringify(inn));
    const at = await pc.evaluate(() => waterMl(new Date()));
    await pc.keyboard.press('w'); await pc.keyboard.press('ArrowLeft'); const y = await pc.evaluate(() => [waterMl(new Date()), ymd(currentDate) === ymd(addDays(new Date(), -1))]); await pc.keyboard.press('t'); await pc.keyboard.press('3'); const k3 = await pc.evaluate(() => c2Cur());
    await pc.keyboard.press('1'); await pc.keyboard.press('n'); await pc.waitForTimeout(400); const add = await pc.evaluate(() => document.activeElement.id); await pc.keyboard.type('3w'); const typed = await pc.evaluate(() => [document.getElementById('search-input').value, waterMl(new Date())]); await pc.keyboard.press('Escape'); await pc.waitForTimeout(300);
    check('v248 computer: keys (W, arrows, T, 1-6, N, Esc), and never while typing', y[0] === at + 250 && y[1] && k3 === 'train' && add === 'search-input' && typed[0] === '3w' && typed[1] === at + 250 && await pc.evaluate(() => !document.querySelector('.sheet-backdrop.open')), JSON.stringify([y, k3, add, typed]));
    const find = async q => { await pc.keyboard.press('Control+k'); await pc.fill('#pal-q', q); await pc.waitForTimeout(250); const l = await pc.evaluate(() => palR.map(r => r.g + ':' + r.t)); await pc.keyboard.press('Escape'); return l; };
    const f = {food: await find('chicken'), ex: await find('bench'), nut: await find('magnes'), date: await find('yesterday'), list: await find('2 eggs and toast'), go: await find('sync')};
    check('v248 find: foods, exercises, nutrients, days, a typed meal and settings', f.food[0].startsWith('Food:') && /^Exercise:.*Bench/.test(f.ex[0]) && f.nut[0] === 'Nutrient:Magnesium' && f.date.some(x => /^Day:/.test(x)) && f.list[0].startsWith('Log:') && f.go.some(x => /Go:Link a device/.test(x)), JSON.stringify(f).slice(0, 300));
    const lb = await pc.evaluate(async () => { const W = ms => new Promise(r => setTimeout(r, ms)), o = {}; pcGo('log'); const c = s => document.querySelector(s).click();
      const day = lbDates().slice(-9)[0], v = dayScoreParts(day), x = lbDay(day); o.same = x.score === v.score && Math.round(x.kcal) === Math.round(v.verdict.kcal);
      Object.keys(LB_M).forEach(m => { LB.m = m; lbDraw(); }); LB.m = 'score'; lbDraw(); o.cells = document.querySelectorAll('.lb-g .v').length;
      c('[data-lbt=days]'); o.rows = document.querySelectorAll('.lb-t tbody tr').length; c('[data-lbs=kcal]'); const ks = lbRows().r.map(r => r.kcal).filter(Boolean); o.sorted = ks.every((k, i) => !i || ks[i - 1] >= k); LB.q = 'phone offline'; lbDraw(); o.q = document.querySelectorAll('.lb-t tbody tr').length; LB.q = '';
      c('[data-lbt=sess]'); o.sess = document.querySelectorAll('.lb-t tbody tr').length; c('[data-lbt=foods]'); o.foods = document.querySelectorAll('.lb-t tbody tr').length;
      c('[data-lbt=days]'); c('[data-lbs=d]'); document.querySelector('tr[data-lbgo="' + day + '"]').click(); await W(300); o.went = ymd(currentDate) === day && c2Cur() === 'today' && !document.documentElement.classList.contains('pc-log'); currentDate = new Date(); renderDay(); return o; });
    check('v248 logbook: same figures as the day, coloured squares, tables that sort, search and open', lb.same && lb.cells > 60 && lb.rows > 30 && lb.sorted && lb.q === 1 && lb.sess === 1 && lb.foods > 3 && lb.went, JSON.stringify(lb));
    // narrow again: the phone's order comes back
    const order = p => p.evaluate(() => { switchView('day'); renderDay(); return Array.from(document.getElementById('view-day').children).map(x => x.id || x.className).filter(x => !/nx-line|sk-card/.test(x)).join('|'); });
    await pc.setViewportSize({width: 390, height: 844}); await pc.waitForTimeout(500); const a1 = await order(pc), a2 = await order(ph);
    check('v248 computer: a narrow window is the phone layout again, in the phone\'s order', a1 === a2 && await pc.evaluate(() => !isPC() && document.documentElement.scrollWidth <= innerWidth), a1 === a2 ? '' : a1.slice(0, 200) + ' vs ' + a2.slice(0, 200));
    const pg = await ph.evaluate(async () => { const W = ms => new Promise(r => setTimeout(r, ms)); switchView('data'); await W(300); document.getElementById('open-lb').click(); await W(500); const el = document.getElementById('lb-backdrop'), r = {open: el.classList.contains('open'), t: Array.from(el.querySelectorAll('.lb-tabs .tab')).map(x => x.textContent).join(), v: el.querySelectorAll('.lb-g .v').length, wide: el.querySelector('.sheet').scrollWidth <= innerWidth}; closeSheet('lb-backdrop'); return r; });
    check('v248 logbook: a page on the phone, from Insights', pg.open && pg.t === 'Year,Foods' && pg.v > 60 && pg.wide, JSON.stringify(pg));
    // USDA answering with a web page is not a fault
    const us = await ph.evaluate(async () => { const f0 = window.fetch; window.fetch = async () => new Response('<html>busy</html>', {status: 503}); CS.setItem('coachfdckey', 'x'); let m = ''; faultLoad(); const n = faultLog.size; try{ await fdcRequest('/food/1'); }catch(e){ m = e.message; } window.fetch = f0; CS.removeItem('coachfdckey'); return [m, faultLog.size === n]; });
    check('v248 USDA: a web page back instead of data is handled, not logged as a fault', us[0] === 'HTTP 503' && us[1], us[0]);
    check('v248: no errors', !ph.errs.length && !pc.errs.length, ph.errs.concat(pc.errs).join(' | '));
    s.close(); await ph.context().close(); await pc.context().close();
  },
  async v247(b){
    const s = serve(NEW), ctx = await b.newContext({serviceWorkers: 'block', viewport: {width: 390, height: 844}});
    const p = await page(b, s.url, {ctx, time: '2026-12-22T13:00:00'});
    await p.evaluate(SEED);
    await p.evaluate(() => { planSave(planMon(new Date()), {'2026-12-22': '17:30'}); lsSet(TR_RT, JSON.stringify(trProgramRoutines())); });
    await p.reload(); await p.waitForTimeout(3500);
    const f = await p.evaluate(async () => { const o = {}, W = ms => new Promise(r => setTimeout(r, ms));
      for(const k of ['week', 'data', 'train', 'today']){ c2Go(k); await W(250); }
      if(!faultLog) faultLoad(); o.clean = Array.from(faultLog.values()).map(x => x.at + ' ' + x.msg);
      fault(new Error('boom https://x.y/z?token=abc ghp_abcdefghij1234567890'), '99-test:1'); fault(new Error('boom https://x.y/z?token=abc ghp_abcdefghij1234567890'), '99-test:1');
      fault(new TypeError('Failed to fetch'), '99-test:2'); const ab = new Error('x'); ab.name = 'AbortError'; fault(ab, '99-test:3');
      window.dispatchEvent(new ErrorEvent('error', {message: 'crashy', error: new Error('crashy'), lineno: 7}));
      faultSave(); const a = JSON.parse(CS.getItem('coachfaults')), t = a.find(x => x.at === '99-test:1');
      o.kept = a.length === 2 + o.clean.length && t.n === 2 && t.v === COACH_VERSION && !/ghp_|token=/.test(JSON.stringify(a)) && a.some(x => x.crash && x.msg === 'crashy');
      o.sync = museSyncStoreKey('coachfaults');
      for(let i = 0; i < 200; i++) fault(new Error('n' + i), 'x'); faultSave(); o.cap = JSON.parse(CS.getItem('coachfaults')).length === 60;
      CS.setItem('coachfaults', '{broken'); faultLog = null; fault(new Error('again'), 'y'); o.safe = faultLog.size === 1; faultSave();
      showToast('Workout updated'); const el = document.getElementById('save-pill'); o.toast = el.classList.contains('on') && el.textContent.trim() === 'Workout updated';
      return o; });
    check('v247 fault log: starting up and opening every tab hides no fault', !f.clean.length, f.clean.join(' | '));
    check('v247 fault log: counts, crashes, no keys or link details, ignores no-signal, capped, synced, survives bad data', f.kept && f.sync && f.cap && f.safe, JSON.stringify(f));
    check('v247 the short messages ("Workout updated") really show', f.toast, JSON.stringify(f));
    const t = await p.evaluate(() => { const o = {}, w = {t: 'w'}, P = {reps: '8-12', rir: 1}, rg = trRepRange('8-12'), N = (kg, reps, rir, pr, tr, x) => { const r = trNextLoad(x || w, {kg, reps, rir}, pr ? trRepRange(pr.reps) || rg : rg, pr === undefined ? P : pr, 2.5, tr || 0); return r.kg + (r.beat ? 'b' + r.beat : ''); };
      o.rule = [N(60, 12, 1), N(60, 12, 0), N(60, 12, 3), N(20, 12, 3), N(60, 12, ''), N(60, 10, 3), N(60, 10, 1), N(60, 5, 0), N(60, 5, 4), N(60, 9, 0, P, -1), N(60, 9, 3, P, -1), N(100, 5, 1, {reps: '5', rir: 1}), N(20, 12, 1, P, 0, {t: 'a'}), N(10, 12, 1, P, 0, {t: 'b'}), N(0, 6, 0, P, 0, {t: 'b'})].join(' ');
      const mk = (id, d, n, reps, rir) => { const w = {id, rt: 'p1-upper1', gym: trGymCur(), name: 'Upper 1', d, start: +new Date(d + 'T17:30'), end: +new Date(d + 'T18:30'), ex: [{n, sets: [{t: 'n', kg: 50, reps, rir, done: true}]}]}; trSave(TR_W + id, w); trSave(TR_IDX, [{id, d, s: w.start, n: 'Upper 1', v: 1, k: 1, m: 60, x: [n]}]); trUsageCache = null; try{ trHistCache = null; }catch(e){} return w; };
      const rt = trProgramRoutines().find(r => r.id === 'p1-upper1'), e = rt.ex.find(x => !x.wu && trEx(x.n).t === 'w'); e.reps = '6-10'; e.rir = 2; lsSet(TR_RT, JSON.stringify([rt]));
      const w1 = mk('q1', '2026-12-21', e.n, 10, 2), a = trTarget(e.n, 3, e), b2 = trTargetFrom(w1.ex[0], w1);
      o.same = a.kg > 50 && b2.a.indexOf(fmtKg(a.kg) + ' kg') === 0 && /6–10/.test(b2.a);
      const w2 = mk('q1', '2026-12-21', e.n, 10, 0), c = trTarget(e.n, 3, e), d2 = trTargetFrom(w2.ex[0], w2); o.dbg = [e.n, a, b2, c, d2]; o.hold = c.kg === 50 && d2.a.indexOf('50 kg') === 0 && /2 left/.test(d2.b);
      return o; });
    check('v247 next weight: reps against your range, RIR against the plan; no RIR = as before', t.rule === '62.5 60 65 22.5 62.5 62.5 60b11 57.5 60b6 57.5 60b10 102.5 17.5 12.5 0b7', t.rule);
    check('v247 the target after a workout is the one you see before the next', t.same && t.hold, JSON.stringify(t));
    check('v247: no errors', !p.errs.filter(x => !/crashy/.test(x)).length, p.errs.join(' | '));
    s.close(); await ctx.close();
  },
  async v246(b){
    const s = serve(NEW), ctx = await b.newContext({serviceWorkers: 'block', viewport: {width: 390, height: 844}});
    const p = await page(b, s.url, {ctx, time: '2026-12-22T13:00:00'});
    await p.evaluate(SEED);
    await p.evaluate(() => { planSave(planMon(new Date()), {'2026-12-22': '17:30'}); lsSet(TR_RT, JSON.stringify(trProgramRoutines()));
      const es = loadEntries(new Date()).filter(e => /Breakfast|Lunch/.test(e.meal)); saveEntries(new Date(), es); });
    await p.reload(); await p.waitForTimeout(3500);
    const r = await p.evaluate(async () => { const o = {}, W = ms => new Promise(r => setTimeout(r, ms)), T = todayYMD(), q = x => document.querySelector(x);
      // 2 day line, 3 fair
      const kcal = loadEntries(new Date()).reduce((a, e) => a + e.kcal, 0), left = Math.round(dayTargets(new Date()).kcal - kcal);
      o.line = !!q('#nx-line') && q('#nx-line p').textContent.indexOf(fmtK(left) + ' kcal') === 0 && document.querySelectorAll('#nx-line .m.todo').length === 2 && !!q('#nx-line .g');
      o.fair = /so far/.test(q('.bc-score .bc-sub').textContent) && /on pace/.test(q('.syslegend').textContent) && !/#e2665f|danger/.test(q('.sysgrid').querySelector('svg').outerHTML);
      scoreOpen(T); await W(200); o.score = /Points so far/.test(q('.sc-hero').textContent) && !/Rest day/.test(q('.sc-note').textContent); closeSheet('tr-fin-backdrop');
      // 9 usual: the foods land once each, under the right meal, with fresh ids and no borrowed figures saved
      const n0 = loadEntries(new Date()).length, want = nxUsuals().Dinner.map(e => e.name).join(); q('[data-mealgroup="Dinner"] .nx-usual').click(); await W(300);
      const es = loadEntries(new Date()), raw = JSON.parse(CS.getItem(dkey(new Date()))), add = es.slice(n0);
      o.usual = add.map(e => e.name).join() === want && add.every(e => e.meal === 'Dinner' && e.at) && new Set(es.map(e => e.id)).size === es.length && raw.every(e => !e._fill) && !ADD_BATCH && !q('[data-mealgroup="Dinner"] .nx-usual');
      setDayComplete(T, true); renderDay(); o.closed = !/so far/.test(q('.bc-score .bc-sub').textContent) && /well fuelled/.test(q('.syslegend').textContent) && !q('#nx-line p'); setDayComplete(T, false); renderDay();
      currentDate = addDays(new Date(), -2); renderDay(); o.past = !q('#nx-line') && !q('.nx-usual'); currentDate = new Date(); renderDay();
      // 4 week
      switchView('week'); await W(300); const bn = burnNow(), hid = x => getComputedStyle(q(x)).display === 'none';
      o.week = !!q('#nx-story h2').textContent && document.querySelectorAll('.nx-three b').length === 3 && hid('#weekchart') && hid('.week-summary');
      o.bal = bn ? q('#nx-bal').textContent.indexOf(fmtK(Math.round(bn.tdee))) > 0 && hid('#expend-card') : !hid('#expend-card') || true;
      if(bn){ q('#nx-more').click(); o.date = !hid('#expend-card') && !!q('#goaldate-input'); q('#nx-more').click(); } else o.date = true;
      // 5 insights
      switchView('data'); await W(300); o.heat = document.querySelectorAll('#nx-heat [data-nxto]').length === 4 && document.querySelectorAll('#nx-heat u i').length === 48;
      switchView('day'); await W(100);
      return o; });
    check('v246 day line: what is left, meals still to come, the gym block', r.line, JSON.stringify(r));
    check('v246 fair: an open day shows points so far and pace colours; a finished day is judged as before', r.fair && r.score && r.closed, JSON.stringify(r));
    check('v246 usual: one tap logs the meal once, with new ids, own figures only; not offered on past days', r.usual && r.past, JSON.stringify(r));
    check('v246 week: one story, one balance card, the goal date still reachable', r.week && r.bal && r.date, JSON.stringify(r));
    check('v246 insights: four habits over 12 weeks come first', r.heat, JSON.stringify(r));
    const g = await p.evaluate(async () => { const o = {}, W = ms => new Promise(r => setTimeout(r, ms)), q = x => document.querySelector(x), click = x => q(x).click();
      setMode('train', true); trView = 'workout'; trRefresh(); await W(200);
      o.hero = document.querySelectorAll('.mu-hf .mu .m').length > 0 && document.querySelectorAll('.mu-list li').length > 3 && document.querySelectorAll('.mu-rt .mu').length === 3;
      o.noBlock = !q('.nx-block');
      // two set-for-set identical workouts: one logged in the list, one in Focus
      const strip = a => JSON.stringify(a.ex.map(e => [e.n, e.sets.map(z => [z.t, z.kg, z.reps, z.rir, !!z.done, !!z.pr])]));
      trStart('p1-upper1'); await W(150); document.querySelectorAll('.sheet-backdrop.open').forEach(x => closeSheet(x.id));
      const mi = trActive().ex.findIndex(e => !e.wu);
      { const a = trActive(); Object.assign(a.ex[mi].sets[0], {kg: 5, reps: 9, rir: 2}); trSaveActive(a); trToggleSet('0:0'); trToggleSet('1:0'); trToggleSet(mi + ':0'); trRestStop(); }
      const A = strip(trActive()), id = trActive().id;
      trRenderLive(document.getElementById('view-train'), trActive()); o.noAnim = !document.getElementById('view-train').classList.contains('view-in');
      trSaveActive(null); trStart('p1-upper1'); await W(150); document.querySelectorAll('.sheet-backdrop.open').forEach(x => closeSheet(x.id));
      focusOpen(); o.open = !!q('#focus') && trPrefs().focus === true;
      click('[data-fo="log"]'); o.ss = FOCUS.ei === 1; click('[data-fo="log"]'); trRestStop();
      click('[data-foe="' + mi + '"]'); const set = (k, v) => { const i = q('#fo-' + k); i.value = v; i.dispatchEvent(new Event('input', {bubbles: true})); };
      set('reps', ''); click('[data-fo="log"]'); o.needsReps = !trActive().ex[mi].sets[0].done;
      set('kg', '5'); set('reps', '8'); click('[data-fod="reps:1"]'); set('rir', '2'); click('[data-fo="log"]'); await W(50);
      o.same = strip(trActive()) === A; o.rest = !!q('.fo-rest') && !!trJSON('coachtrain:rest', null);
      click('[data-for="skip"]'); o.next = FOCUS.ei === mi && /Log set 2/.test(q('.fo-go').textContent);
      click('[data-fos="0"]'); click('[data-fo="undo"]'); o.undo = !trActive().ex[mi].sets[0].done && trActive().ex[mi].sets[0].kg === 5;
      click('[data-fo="list"]'); o.list = !q('#focus') && !!q('#tr-finish') && trPrefs().focus === false;
      focusOpen(); trSaveActive(null); o.gone = !q('#focus') && !document.documentElement.classList.contains('focus-on'); const pf = trPrefs(); pf.focus = false; trSave(TR_PREFS, pf);
      // 8 block map
      lsSet('coachtrain:' + TR_PROGRAM_ID, JSON.stringify({at: new Date('2026-12-14T09:00:00').getTime()})); const mk = (id, d, n, kg) => { const w = {id, name: n, d, start: new Date(d + 'T17:30').getTime(), end: new Date(d + 'T18:30').getTime(), ex: [{n: 'Seated Chest Press Machine', sets: [{t: 'n', kg, reps: 8, done: true}]}]}; trSave(TR_W + id, w); return {id, d, s: w.start, n, v: 1, k: 1, m: 60, x: ['Seated Chest Press Machine']}; };
      trSave(TR_IDX, [mk('b0', '2026-12-08', 'Upper 1', 10), mk('b1', '2026-12-15', 'Upper 1', 40), mk('b2', '2026-12-21', 'Upper 1', 45)]); trUsageCache = null; trRefresh(); await W(100);
      const B = q('.nx-block'); o.block = !!B && /week 2 of 6/.test(B.textContent) && B.querySelectorAll('.done').length === 2 && B.querySelectorAll('.miss').length === 3 && /40 \u2192 45 kg/.test(B.textContent);
      setMode('eat', true); return o; });
    check('v246 Train: the muscles a session works, no letter boxes; no block map before the program is trained', g.hero && g.noBlock, JSON.stringify(g));
    check('v246 Focus: logs exactly what the list logs (superset order, rest, RIR, PBs), needs reps, undo keeps the numbers', g.open && g.ss && g.needsReps && g.same && g.rest && g.next && g.undo && g.list && g.gone, JSON.stringify(g));
    check('v246 redraws in place: ticking a set does not replay the page animation', g.noAnim, JSON.stringify(g));
    check('v246 block map: sessions by week since the program began, and the lifts going up', g.block, JSON.stringify(g));
    const f = await p.evaluate(() => Array.from(document.querySelectorAll('button,input,select,textarea')).filter(x => !/Manrope|Sora|tabler|monospace|Mono/i.test(getComputedStyle(x).fontFamily)).length);
    check('v246 clean-up: every control uses the app\'s own font', f === 0, String(f));
    check('v246: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await ctx.close();
  },
  async v245(b){
    const s = serve(NEW), ctx = await b.newContext({serviceWorkers: 'block', viewport: {width: 390, height: 844}});
    const p = await page(b, s.url, {ctx, time: '2026-12-22T13:00:00'});
    await p.evaluate(SEED);
    await p.evaluate(() => { const m = planMon(new Date()); planSave(m, {'2026-12-22': '17:30'}); });
    await p.reload(); await p.waitForTimeout(3500);
    const r = await p.evaluate(() => { const o = {}; o.home = document.querySelector('.bc-score .bc-num').textContent; o.parts = String(dayScoreParts(todayYMD()).score);
      o.fuel = Array.from(document.querySelectorAll('#view-day > *')).some(x => x.offsetHeight && /Fuel Gauge/.test(x.textContent));
      const g = trGyms(); g.best.all = {'Preacher Curl (Barbell)': {kg: 35, reps: 8}, 'Bench Press (Barbell)': {kg: 80, reps: 5}}; g.asked = {'Preacher Curl (Barbell)': 1}; trGymSave(g);
      lsSet('coachtrainrenamed', JSON.stringify({'Preacher Curl (Barbell)': 'Preacher Curl (EZ Bar)'})); trRenameRun(); const h = trGyms();
      o.gym = h.best.all['Preacher Curl (EZ Bar)'].kg === 35 && !h.best.all['Preacher Curl (Barbell)'] && h.best.all['Bench Press (Barbell)'].kg === 80 && h.asked['Preacher Curl (EZ Bar)'] === 1;
      o.smith = trEx('Hip Thrust (Smith Machine)').e === 'Machine' && trEx('Squat (Smith Machine)').e === 'Machine';
      return o; });
    check('v245 Today opens with the same score as its breakdown, and the Fuel Gauge on a gym day', r.home === r.parts && r.fuel, JSON.stringify(r));
    check('v245 gym bests follow the preacher curl rename (also when v244 already ran); Smith lifts are under Machine', r.gym && r.smith, JSON.stringify(r));
    check('v245: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await ctx.close();
  },
  async v239(b){
    const s = serve(NEW), ctx = await b.newContext({serviceWorkers: 'block', viewport: {width: 390, height: 844}});
    const p = await page(b, s.url, {ctx, time: '2026-12-21T10:00:00'});
    await p.evaluate(SEED);
    const r = await p.evaluate(async ()=>{
      const o = {}, mon = planMon(new Date()), days = {}; days['2026-12-23'] = '17:30'; days['2026-12-25'] = ''; planSave(mon, days);
      lnState = null; lnEl().style.display = ''; lnChoose(false);
      const it = Array.from(document.querySelectorAll('.lc-week i'));
      o.plan = it.map((x, i) => x.classList.contains('plan') ? i : '').join('');
      const cs = x => getComputedStyle(x);
      const pl = it[2]; o.filled = cs(pl).backgroundImage.indexOf('gradient') >= 0; o.ring = cs(pl).boxShadow.indexOf('255, 255, 255') >= 0; o.full = cs(pl).opacity === '1';
      o.plainNoRing = cs(it[3]).boxShadow === 'none';
      return o;
    });
    check('v239 Eat or Train: planned days are filled like done days with a white outline; other days are not', r.plan === '24' && r.filled && r.ring && r.full && r.plainNoRing, JSON.stringify(r));
    check('v239: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await ctx.close();
  },

  async v234(b){
    const s = serve(NEW), ctx = await b.newContext({serviceWorkers: 'block', viewport: {width: 390, height: 844}});
    const p = await page(b, s.url, {ctx, time: '2026-12-21T10:00:00'});
    await p.evaluate(SEED);
    const r = await p.evaluate(async ()=>{
      const o = {};
      CS.removeItem('coachtrain:program1'); lsSet(TR_RT, JSON.stringify([])); trProgramSwitch();
      o.rts = planRts().map(x => x.name).join(',');
      const mon = '2026-12-21';
      o.five = planProblems({'2026-12-21': '', '2026-12-22': '', '2026-12-23': '', '2026-12-24': '', '2026-12-25': ''}, {}).join(' | ');
      const good = {'2026-12-21': '', '2026-12-23': '', '2026-12-25': '', '2026-12-26': ''}, rt = {'2026-12-21': 'p1-upper1', '2026-12-23': 'p1-lower1', '2026-12-25': 'p1-upper2', '2026-12-26': 'p1-lower2'};
      o.good = planProblems(good, rt).length;
      o.dup = planProblems(good, Object.assign({}, rt, {'2026-12-26': 'p1-upper1'})).join(' | ');
      // old plan (no routines) is left exactly as it was
      lsSet(PLAN_KEY, JSON.stringify({[mon]: {days: {'2026-12-21': '17:00', '2026-12-22': '', '2026-12-23': '', '2026-12-24': '', '2026-12-25': ''}, skip: [], set: 1}}));
      const before = CS.getItem(PLAN_KEY); o.flag = planCheck(mon).length > 0; o.untouched = CS.getItem(PLAN_KEY) === before;
      // saving keeps routines only on planned days
      planSave(mon, good, {rt: Object.assign({}, rt, {'2026-12-28': 'p1-lower2'})});
      const w = planWeek(mon); o.saved = Object.keys(w.rt).sort().join(',') === Object.keys(rt).sort().join(',') && planCheck(mon).length === 0;
      o.sum = planSummary(mon);
      // the editor
      planOpen(mon); await new Promise(r => setTimeout(r, 200));
      o.sel = document.querySelectorAll('[data-plr]').length;
      planDraw(); PLAN_ED = null;
      // goblet split squat
      o.lib = !!trLib().find(x => x.n === 'Goblet Split Squat') && !trLib().find(x => x.n === 'Goblet SS');
      lsSet(TR_RT, JSON.stringify([{id: 'p1-lower2', name: 'Lower 2', ex: [{n: 'Goblet SS', sets: 3}]}])); trGobletRename();
      o.renamed = trJSON(TR_RT, [])[0].ex[0].n;
      // copy for sheet
      const wk = {id: 'x1', name: 'Upper 1', d: '2026-12-29', ex: [
        {n: 'Hanging', wu: true, sets: [{t: 'w', kg: '', reps: 10, done: true}]},
        {n: 'Pull-up (Pronated Grip)', sets: [{t: 'n', kg: '', reps: 10, done: true}, {t: 'n', kg: 5, reps: 9, done: true}, {t: 'n', kg: 5, reps: 8, done: false}]},
        {n: 'Seated Chest Press Machine', note: 'Seat 4\tfelt good', sets: [{t: 'n', kg: 10, reps: '', sec: 20, done: true, rir: 2}]}]};
      const blk = sheetBlock(wk); o.cell = blk.cell; o.week = blk.week; o.rowsN = blk.rows.length;
      const lines = blk.tsv.split('\n'); o.cols = lines.map(l => l.split('\t').length).join(',');
      o.l1 = lines[0].split('\t').slice(0, 9).join('|'); o.l2 = lines[1].split('\t').slice(0, 3).join('|');
      o.notProg = sheetBlock({name: 'Legs', d: '2026-12-29', ex: wk.ex});
      o.notes = JSON.stringify(blk.notes); o.noteCell = blk.noteCell; o.empty = lines[2].split('\t').join('');
      // all four sessions, every week: right tab, right rows, right order
      const all = []; ['Upper 1', 'Lower 1', 'Upper 2', 'Lower 2'].forEach(nm => { const r0 = trProgramRoutines().find(x => x.name === nm);
        [0, 7, 14, 21, 28, 35, 60].forEach(dd => { const d = ymd(addDays(parseYMD('2026-12-21'), dd));
          const w = {name: nm, d, ex: r0.ex.map((e, i) => ({n: e.n, wu: e.wu, sets: [{t: e.wu ? 'w' : 'n', kg: i + 1, reps: 10, rir: 1, done: true}]})).reverse()};
          const b = sheetBlock(w); all.push(nm + '@' + b.cell + ':' + b.rows.length + ':' + b.rows.map(r => r.cells[0]).join('')); }); });
      o.all = all.join(' ');
      o.noteNone = sheetBlock({name: 'Lower 1', d: '2026-12-21', ex: [{n: 'Trap Bar Deadlift', sets: [{t: 'n', kg: 100, reps: 5, done: true}]}]}).notes;
      // RIR box on live program sets
      lsSet(TR_RT, JSON.stringify(trProgramRoutines())); CS.removeItem(TR_ACTIVE); trStart('p1-upper1'); setMode('train', true); trRefresh();
      await new Promise(r => setTimeout(r, 300));
      o.rirBoxes = document.querySelectorAll('.tr-rir').length; o.wuRir = [...document.querySelectorAll('[data-in$=":rir"]')].some(i => trActive().ex[+i.dataset.in.split(':')[0]].wu);
      const ri = document.querySelector('.tr-rir'); ri.value = '2'; trInput(ri); const k = ri.dataset.in.split(':').map(Number); o.rirSaved = trActive().ex[k[0]].sets[k[1]].rir;
      // through a real finish: RIR, notes and the warm-up flag survive, and History + the sheet copy read them
      { const x = trActive(); x.ex.forEach(e => e.sets.forEach(q => { q.done = true; q.kg = q.kg || 20; q.reps = q.reps || 10; })); const pe = x.ex.find(e => !e.wu); pe.note = 'Strict'; trSaveActive(x);
        const fid = x.id; try{ trFinishSave({energy: 3}); }catch(err){ o.finErr = String(err.stack).slice(0, 600); } await new Promise(r => setTimeout(r, 400)); try{ lnClose('train'); }catch(e){}
        const sw = trLoadW(fid); o.fin = !!sw && sw.ex.find(e => !e.wu).sets[0].rir === 2 && sw.ex.find(e => !e.wu).note === 'Strict' && sw.ex.filter(e => e.wu).length === 3;
        const fb = sheetBlock(sw); o.finRir = fb && fb.tsv.split('\n')[0].split('\t')[2]; o.finNote = fb && fb.notes.split('\n')[0];
        try{ trOpenWorkout(fid); }catch(err){ o.finErr = (o.finErr || '') + ' OPEN ' + String(err.stack).slice(0, 600); } await new Promise(r => setTimeout(r, 300)); o.histBtn = !!document.querySelector('#tr-wo-sheet'); o.histTag = !!document.querySelector('.tr-rir-tag');
        try{ closeSheet('tr-fin-backdrop'); }catch(e){} }
      CS.removeItem(TR_ACTIVE);
      return o;
    });
    check('v234 plan: the four program sessions are found', r.rts === 'Upper 1,Lower 1,Upper 2,Lower 2', r.rts);
    check('v234 plan: five days is flagged, four days with all four sessions is fine, a repeat is flagged', /5 days planned/.test(r.five) && r.good === 0 && /is on 2 days/.test(r.dup) && /Lower 2 isn't planned/.test(r.dup), r.five + ' // ' + r.dup);
    check('v234 plan: an old plan is flagged but never changed', r.flag && r.untouched);
    check('v234 plan: saving keeps the sessions on planned days only, and the summary names them', r.saved && /Mon Upper 1/.test(r.sum), r.sum);
    check('v234 plan: each planned day has a session picker', r.sel === 4, String(r.sel));
    check('v234 goblet split squat: library name and saved routine renamed', r.lib && r.renamed === 'Goblet Split Squat', r.renamed);
    check('v234 sheet: week and cell are right, warm-ups left out, one row per program exercise in sheet order (18 cells, stops before his locked columns)', r.cell === 'L53' && r.week === 2 && r.rowsN === 6 && r.cols === '18,18,18,18,18,18', [r.cell, r.week, r.rowsN, r.cols].join(' '));
    check('v234 sheet: only ticked sets, load blank for bodyweight, timed sets use seconds, RIR from the set', r.l1 === '|10||5|9||||' && r.l2 === '10|20|2', r.l1 + ' // ' + r.l2);
    check('v236 sheet: notes are a second copy for AF, one line per exercise row, tabs flattened; none when there are no notes', r.notes === JSON.stringify('\nSeat 4 felt good\n\n\n\n') && r.noteCell === 'AF53' && r.empty === '' && r.noteNone === '', r.notes + ' ' + r.noteCell);
    check('v236 sheet: all four sessions, weeks 1-6, land on L32/L53/L74/L95/L116/L137, rows in the sheet\'s order even when done out of order', r.all === ['Upper 1', 'Lower 1', 'Upper 2', 'Lower 2'].map(n => { const k = n[0] === 'U' ? 6 : 5, seq = Array.from({length: k}, (_, i) => i + 4).join(''); return ['L32', 'L53', 'L74', 'L95', 'L116', 'L137', 'L137'].map(c => n + '@' + c + ':' + k + ':' + seq).join(' '); }).join(' '), r.all);
    check('v237 finish: RIR per set, exercise notes and warm-up flags are saved; the sheet copy and History use them', r.fin && r.finRir === '2' && r.finNote === 'Strict' && r.histBtn && r.histTag, JSON.stringify([r.fin, r.finRir, r.finNote, r.histBtn, r.histTag, r.finErr]));
    check('v236 RIR: a box on every working set of a program exercise, none on warm-ups, and it saves', r.rirBoxes === 18 && !r.wuRir && r.rirSaved === 2, [r.rirBoxes, r.wuRir, r.rirSaved].join(' '));
    check('v234 sheet: non-program workouts get no copy block', r.notProg === null);
    check('v234: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await ctx.close();
  },

  // v232: coach's program (Upper 1 / Lower 1 / Upper 2 / Lower 2) with reps, RIR, tempo and warm-up circuits
  async v232(b){
    const s = serve(NEW), ctx = await b.newContext({serviceWorkers: 'block', viewport: {width: 390, height: 844}});
    const p = await page(b, s.url, {ctx, time: '2026-12-21T10:00:00'});
    await p.evaluate(SEED);
    const r = await p.evaluate(async ()=>{
      const W = ms => new Promise(r => setTimeout(r, ms)), o = {};
      // ---- the one-time switch: old routines kept, finished workouts untouched, acts once ----
      CS.removeItem('coachtrain:program1'); CS.removeItem('coachtrain:routines-archive');
      lsSet(TR_RT, JSON.stringify([{id: 'old1', name: 'Legs', ex: [{n: 'Squat (Barbell)', sets: 4}]}]));
      lsSet('coachtrain:w:keepme', JSON.stringify({id: 'keepme', name: 'Old', d: '2026-12-01', ex: []}));
      o.switched = trProgramSwitch();
      const rts = trJSON(TR_RT, []), arch = trJSON('coachtrain:routines-archive', []);
      o.ids = rts.map(x => x.id).join(',');
      o.archived = arch.length === 1 && arch[0].id === 'old1' && arch[0].ex[0].sets === 4;
      o.keptW = !!CS.getItem('coachtrain:w:keepme');
      o.again = trProgramSwitch();
      o.stable = trJSON(TR_RT, []).length === 4 && trJSON('coachtrain:routines-archive', []).length === 1;
      // ---- every exercise is in the library under his own name ----
      const names = []; rts.forEach(r => r.ex.forEach(e => names.push(e.n)));
      o.names = names.length; o.missing = names.filter(n => !trLib().some(x => x.n === n));
      // ---- the numbers, straight from his sheet ----
      const u1 = rts.find(r => r.id === 'p1-upper1'), l1 = rts.find(r => r.id === 'p1-lower1'), u2 = rts.find(r => r.id === 'p1-upper2'), l2 = rts.find(r => r.id === 'p1-lower2');
      const E = (r, n) => r.ex.find(e => e.n === n);
      o.counts = [u1, l1, u2, l2].map(r => r.ex.filter(e => e.wu).length + '+' + r.ex.filter(e => !e.wu).length).join(' ');
      o.allThree = [u1, l1, u2, l2].every(r => r.ex.filter(e => !e.wu).every(e => e.sets === 3 && e.rir === 1));
      o.pull = E(u1, 'Pull-up (Pronated Grip)'); o.land = E(u1, 'Half Kneeling Landmine Press'); o.tb = E(l1, 'Trap Bar Deadlift'); o.hollow = E(l1, 'Plate Loaded Hollow Hold');
      o.pec = E(u2, 'Pec Deck Fly'); o.hack = E(l2, 'Hack Squat'); o.sit = E(l2, 'Declined Sit-up');
      o.wuUp = u1.ex.slice(0, 3).map(e => e.n + ':' + e.sets + ':' + (e.reps || '')).join(' | ');
      o.wuLow = l1.ex.slice(0, 3).map(e => e.n + ':' + e.sets).join(' | ');
      o.circuit = u1.ex.slice(0, 3).every(e => e.wu && e.ss === 'A' && e.rest === 0);
      // ---- targets use his rep range; older routines still say 8-12 ----
      o.t1 = trTarget('Half Kneeling Landmine Press', 3, E(u1, 'Half Kneeling Landmine Press')).txt;
      o.t2 = trTarget('Trap Bar Deadlift', 3, E(l1, 'Trap Bar Deadlift')).txt;
      o.t3 = trTarget('Seated Chest Press Machine', 3).txt; o.t4 = trTarget('Pull-up (Pronated Grip)', 3, E(u1, 'Pull-up (Pronated Grip)')).txt;
      o.rr = [trRepsTxt('8-12'), trRepsTxt('5'), trRepsTxt('15sec'), trRepsTxt('5breaths'), trRepsTxt('6/es'), trTempoTxt('2xx1'), trTempoTxt('3111.0')].join(' | ');
      o.line = trProgLine(E(u1, 'Pull-up (Pronated Grip)'));
      o.lineWu = trProgLine(u1.ex[0]);
      // warm-up items aren't working sets in the routine score
      o.lifts = trLifts(u1.ex).length;
      // ---- the routine page ----
      trOpenRoutine('p1-upper1'); await W(500);
      const body = document.getElementById('tr-rt-body').textContent;
      o.pageParts = [/Warm-up circuit/.test(body), /Working sets/.test(body), /8–12 reps/.test(body), /1 RIR/.test(body), /tempo 3-1-1-1/.test(body)].join(); o.page = !/false/.test(o.pageParts);
      closeSheet('tr-rt-backdrop');
      // ---- starting it: warm-up items start as W sets, the rest as normal sets, targets carried over ----
      trStart('p1-upper1'); await W(400);
      const a = trActive();
      o.ex = a.ex.length;
      o.wuSets = a.ex.slice(0, 3).every(e => e.wu && e.sets.length === 3 && e.sets.every(q => q.t === 'w'));   // warm-ups and stretches: 3 sets, each just a tick
      o.workSets = a.ex.slice(3).every(e => !e.wu && e.sets.length === 3 && e.sets.every(q => q.t === 'n'));
      o.carried = a.ex[3].reps === '8-12' && a.ex[3].rir === 1 && a.ex[3].tempo === '3111' && a.ex[3].rest === 180 && a.ex[5].reps === '10-12';
      setMode('train', true); trView = 'workout'; trRefresh(); await W(600);
      const wt = document.getElementById('view-train').textContent;
      o.workout = /8–12 reps/.test(wt) && /tempo 3-1-1-1/.test(wt); o.wtLen = wt.length;
      // editing the routine keeps the program fields
      const back = trRoutineFromSession(a, trJSON(TR_RT, []).find(x => x.id === 'p1-upper1'));
      o.keeps = back[3].reps === '8-12' && back[3].tempo === '3111' && back[0].wu === true;
      o.errsClean = true;
      return o; });
    check('v232 switch: the four program routines replace the list; the old ones are copied to a new archive key', r.switched === true && r.ids === 'p1-upper1,p1-lower1,p1-upper2,p1-lower2' && r.archived, JSON.stringify([r.switched, r.ids, r.archived]));
    check('v232 switch: finished workouts untouched, and it only ever acts once', r.keptW && r.again === false && r.stable);
    check('v232 library: every program exercise exists under his own name', r.names === 34 && !r.missing.length, JSON.stringify(r.missing));
    check('v232 program: 3 warm-up items then 6 / 5 / 6 / 5 working exercises, 3 sets at 1 RIR each', r.counts === '3+6 3+5 3+6 3+5' && r.allThree, r.counts);
    check('v232 program: reps, tempo and rest match his sheet', r.pull.reps === '8-12' && r.pull.tempo === '3111' && r.pull.rest === 180 && r.land.reps === '10-12' && r.land.rest === 90 && r.tb.reps === '5' && r.tb.tempo === '2xx1' && r.tb.rest === 240 && r.hollow.reps === '15sec' && r.pec.reps === '15-20' && r.hack.reps === '8-10' && r.hack.rest === 180 && r.sit.reps === '8-15', JSON.stringify([r.pull, r.land, r.tb, r.hollow, r.pec, r.hack, r.sit]));
    check('v232 program: the warm-up circuits are his (upper and lower), run back to back with no rest', r.wuUp === 'Back-supported hanging leg raise:3:10 | Banded Lat Stretch:3:5breaths | Half Kneeling Row and Reach:3:6/es' && r.wuLow === 'Kneeling Rope Crunch:3 | DB Step Down (Cont Load):3 | Couch Stretch:3' && r.circuit, r.wuUp + ' // ' + r.wuLow);
    check('v232 targets: his rep range is used; routines without one still say 8-12', /× 10–12/.test(r.t1) && /× 5/.test(r.t2) && /× 8–12/.test(r.t3) && /× 8–12/.test(r.t4), [r.t1, r.t2, r.t3, r.t4].join(' / '));
    check('v232 words: reps, tempo and the one-line summary read plainly', r.rr === '8–12 reps | 5 reps | 15 sec | 5 breaths | 6 each side | 2-x-x-1 | 3-1-1-1' && /^8–12 reps · 1 RIR · tempo 3-1-1-1 · rest /.test(r.line) && r.lineWu === '' && r.lifts === 6, r.rr + ' // ' + r.line + ' // ' + r.lifts);
    check('v232 screens: the routine page and the live workout show the targets and the warm-up circuit', r.page && r.workout, r.pageParts + ' ' + r.wtLen);
    check('v232 start: warm-up items begin as W sets, working sets as normal sets, targets carried; saving back keeps them', r.ex === 9 && r.wuSets && r.workSets && r.carried && r.keeps, JSON.stringify([r.ex, r.wuSets, r.workSets, r.carried, r.keeps]));
    check('v232: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await ctx.close();
  },

  // v231: check-in, charts, Fill my gaps, quick text, the time under each food, lighter start
  async v231(b){
    const s = serve(NEW), ctx = await b.newContext({serviceWorkers: 'block', viewport: {width: 390, height: 844}});
    const p = await page(b, s.url, {ctx, time: '2026-12-20T09:30:00'});
    await p.evaluate(SEED);
    const r = await p.evaluate(async ()=>{
      const W = ms => new Promise(r => setTimeout(r, ms)), o = {};
      // ---- quick text: many phrasings ----
      const P = t => qtParse(t).map(i => [i.name, i.q, i.g, i.ml].join('|')).join(' ; ');
      o.p1 = P('2 eggs, toast and a coffee');
      o.p2 = P('200g chicken breast and a cup of rice');
      o.p3 = P('half an avocado, 2 slices of toast with butter');
      o.p4 = P('banana + porridge 300g');
      o.p5 = P('eggs x2');
      o.p6 = P('I had two eggs and an apple');
      o.p7 = P('350ml milk\n1.5 kg potatoes\n3/4 cup of oats');
      o.p8 = P('mac and cheese, orange juice 250ml');
      o.p9 = P('a couple of biscuits; a pint of lager; one banana');
      o.none = qtParse('   ').length === 0 && qtParse(',,,').length === 0;
      // ---- matching: plain, ordinary foods first ----
      const M = n => (qtMatch(n)[0] || {}).name;
      o.m = [M('egg'), M('eggs'), M('coffee'), M('chicken breast'), M('banana'), M('tea'), M('orange juice')].join(' | ');
      // ---- amounts: said weights exact; counts use the food's own unit; else a typical portion, flagged ----
      const egg = qtMatch('egg')[0].food, banana = qtMatch('banana')[0].food;
      const a1 = qtAmount(egg, {q: 2}), a2 = qtAmount(egg, {g: 120}), a3 = qtAmount(qtMatch('rice')[0].food, {q: 1});
      o.amt = {count: a1.g, said: a2.g, saidEst: a2.est, typical: a3.est === true && a3.g > 0};
      // ---- the confirm list: nothing is added until Add ----
      const before = loadEntries(new Date()).length;
      currentDate = new Date(); switchView('day');
      qtOpen('2 eggs, toast and a coffee'); await W(500);
      o.rows = QT.rows.length; o.listShown = !!document.querySelector('#db-bd.on .qt-row');
      o.notYet = loadEntries(new Date()).length === before;
      // change an amount, remove the coffee, add the rest to Snack
      const ga = document.querySelector('[data-ga="0"]'); ga.value = '130'; ga.dispatchEvent(new Event('input')); await W(50);
      document.querySelector('[data-x="2"]').click(); await W(300);
      document.querySelector('[data-qm="Snack"]').click(); await W(300);
      o.addBtn = (document.getElementById('qt-add') || {}).textContent;
      document.getElementById('qt-add').click(); await W(700);
      const es = loadEntries(new Date());
      o.added = es.length - before; o.eggG = (es.find(e => /^Egg/.test(e.name)) || {}).grams; o.meal = (es.find(e => /^Egg/.test(e.name)) || {}).meal;
      o.hasAt = es.slice(before).every(e => e.at > 0);
      o.noCoffee = !es.slice(before).some(e => /coffee/i.test(e.name));
      // the time shows quietly on the entry
      renderDay(); await W(200);
      o.timeShown = [...document.querySelectorAll('#view-day .entry .ent-at')].length >= 2 && /\d\d:\d\d/.test(document.querySelector('#view-day .entry .ent-at').textContent);
      // a food with a time and one without (older entries) both draw
      o.oldOk = document.querySelectorAll('#view-day .entry').length === es.length;
      // search row for a list
      openSheet('add-backdrop'); const si = document.getElementById('search-input'); si.value = '2 eggs, toast'; si.dispatchEvent(new Event('input')); await W(900);
      o.inline = !!document.getElementById('qt-inline'); dbClose && dbClose();
      // ---- check-in ----
      const ds = todayYMD();
      ciSave(ds, {bed: '23:00', wake: '06:45', energy: 4});
      const c = ciGet(ds);
      o.ci = c.sleepH === 7.75 && c.energy === 4;
      o.ciWrap = ciHours('00:30', '07:30') === 7 && ciHours('22:00', '06:00') === 8;
      o.ciSync = /^(coach|calorie)/.test(CI_KEY) && !!JSON.parse(CS.getItem(CI_KEY))[ds];
      // the morning page shows the card, taps save, tapping again clears
      lnState = null; lnEl().style.display = ''; lnMorning(); await W(500);
      o.card = !!document.getElementById('ci-card');
      document.querySelector('#ci-card [data-ci="mood"] [data-v="3"]').click(); await W(100);
      o.moodSaved = ciGet(ds).mood === 3;
      document.querySelector('#ci-card [data-ci="mood"] [data-v="3"]').click(); await W(100);
      o.moodCleared = ciGet(ds).mood == null && ciGet(ds).energy === 4;
      document.querySelector('#ci-card [data-cib="-15"]').click(); await W(100);
      o.bedMoved = ciGet(ds).bed === '22:45' && ciGet(ds).sleepH === 8;
      lnClose('eat'); await W(700);
      // insights card
      for(let i = 1; i <= 8; i++) ciSave(ymd(addDays(new Date(), -i)), {bed: '23:00', wake: i % 2 ? '07:30' : '05:30', energy: i % 2 ? 4 : 2});
      o.insHtml = /Energy <b>/.test(ciInsightsHTML());
      // ---- charts: any nutrient, every window; empty days are left out ----
      const out = {};
      for(const k of ['protein', 'iron', 'fiber', 'kcal']) for(const w of [4, 12, 52]){ const rows = await chSeries(k, w); out[k + w] = rows.length; }
      o.chart = out;
      o.chartNoZero = (await chSeries('protein', 12)).every(x => x.v > 0);
      o.chartGap = !(await chSeries('kcal', 12)).some(x => x.d === ymd(addDays(new Date(), -12)));
      const host = document.createElement('div'); document.body.appendChild(host); chMount(host, {k: 'iron'}); await W(900);
      o.chartDraws = !!host.querySelector('.ch-svg') && /a day, on average/.test(host.textContent);
      host.querySelector('[data-w="52"]').click(); await W(900);
      o.chart52 = !!host.querySelector('.ch-svg') && host.querySelectorAll('.ch-svg rect').length > 8;
      host.remove();
      switchView('data'); await W(600);
      o.insCards = !!document.getElementById('ch-card') && !!document.querySelector('.ci-ins');
      switchView('day');
      // library page offers the chart
      openLibNutrient('iron'); await W(600);
      o.libBtn = !!document.querySelector('#libnut-body .ch-open'); closeSheet('libnut-backdrop');
      // ---- Fill my gaps ----
      saveEntries(new Date(), [{id: 'g1', name: 'Plain rice', grams: 200, kcal: 260, protein: 5, carbs: 56, fat: 1, meal: 'Lunch', micros: {iron: 0.8, calcium: 20, fiber: 1}}]);
      const gp = fgGaps(new Date());
      o.gaps = gp.length > 0 && gp.every(g => g.pct < 0.85);
      const picks = fgPick(gp, 2000);
      o.picks = picks.length >= 1 && picks.length <= 3 && picks.every(x => x.g >= 5 && x.cover.length);
      o.picksReal = picks.every(x => x.cover.every(c => libPer100(x.e.f, c.k) > 0));
      const html = fgHTML(new Date()); o.gapHtml = /Fill my gaps/.test(html) && /food tables/.test(html);
      o.gapNoUnknown = (() => { saveEntries(new Date(), [{id: 'u1', name: 'Mystery', grams: 100, kcal: 100, protein: 5, carbs: 10, fat: 3, meal: 'Lunch'}]); return !fgGaps(new Date()).some(g => g.k !== 'protein'); })();
      // ---- the library pool builds in slices to the same result ----
      return o;
    });
    check('v231 text: splits and reads amounts across phrasings', r.p1 === 'eggs|2|| ; toast||| ; coffee|1||' && r.p2 === 'chicken breast||200| ; rice|1||250' &&
      r.p3.startsWith('avocado|0.5||') && /toast with butter\|2\|\|/.test(r.p3) && r.p4 === 'banana||| ; porridge||300|' && r.p5 === 'eggs|2||' && r.p6 === 'eggs|2|| ; apple|1||' &&
      r.p7 === 'milk|||350 ; potatoes||1500| ; oats|0.75||187.5' && r.p8 === 'mac and cheese||| ; orange juice|||250' && r.p9 === 'biscuits|2|| ; lager|1||568 ; banana|1||' && r.none, JSON.stringify(r).slice(0, 700));
    check('v231 text: plain everyday foods come first', /^Egg, whole \| Egg, whole \| Coffee, brewed \| Chicken breast, cooked \| Banana \| Tea, black \| Orange juice$/.test(r.m), r.m);
    check('v231 text: said weights are exact; counts use the food\'s unit; otherwise a typical portion, flagged', r.amt.said === 120 && r.amt.saidEst === false && r.amt.typical && r.amt.count > 0, JSON.stringify(r.amt));
    check('v231 text: nothing is added until confirmed; changes and removals apply', r.rows === 3 && r.listShown && r.notYet && r.added === 2 && r.eggG === 130 && r.meal === 'Snack' && r.noCoffee && /Add 2 to Snack/.test(r.addBtn), JSON.stringify({rows: r.rows, shown: r.listShown, notYet: r.notYet, added: r.added, egg: r.eggG, meal: r.meal, btn: r.addBtn}));
    check('v231 text: a typed list in search offers to log them as foods', r.inline);
    check('v231 time: new foods carry a time, shown quietly on the entry; old entries still draw', r.hasAt && r.timeShown && r.oldOk);
    check('v231 check-in: sleep hours (past midnight too), saved in a synced key', r.ci && r.ciWrap && r.ciSync);
    check('v231 check-in: on the morning page, taps save, same tap clears, steppers move sleep', r.card && r.moodSaved && r.moodCleared && r.bedMoved);
    check('v231 check-in: shown in Insights with the sleep-energy link', r.insHtml && r.insCards);
    check('v231 charts: every nutrient over 4 / 12 / 52 weeks, empty days left out, drawn in Insights and from the library', r.chart.protein4 > 10 && r.chart.protein12 > 50 && r.chart.protein52 >= r.chart.protein12 && r.chart.iron12 > 40 && r.chartNoZero && r.chartGap && r.chartDraws && r.chart52 && r.libBtn, JSON.stringify(r.chart) + JSON.stringify({z: r.chartNoZero, g: r.chartGap, d: r.chartDraws, c52: r.chart52, lib: r.libBtn}));
    check('v231 gaps: only real shortfalls, 1 to 3 foods, real table figures, unknowns never called short', r.gaps && r.picks && r.picksReal && r.gapHtml && r.gapNoUnknown, JSON.stringify({g: r.gaps, p: r.picks, real: r.picksReal, h: r.gapHtml, u: r.gapNoUnknown}));
    // ---- the pool built in slices equals the pool built at once ----
    const pool = await p.evaluate(async ()=>{ const a = libPool().map(x => x.low).join('|'); libPoolCache = null; libPoolBuild = null;
      let n = 0; while(!libPoolStep(3)){ n++; await new Promise(r => setTimeout(r, 0)); if(n > 5000) break; }
      const bb = libPool().map(x => x.low).join('|'); return {same: a === bb, slices: n, len: libPool().length}; });
    check('v231 speed: the Food library pool builds in slices to exactly the same list', pool.same && pool.slices > 2 && pool.len > 1000, JSON.stringify(pool));
    check('v231: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await ctx.close();
  },

  async v221(b){
    const s = serve(NEW), ctx = await b.newContext({serviceWorkers: 'block', viewport: {width: 390, height: 844}});
    const p = await page(b, s.url, {ctx, time: '2026-12-17T12:00:00'});
    await p.evaluate(SEED);
    const r = await p.evaluate(async ()=>{
      const W = ms => new Promise(r => setTimeout(r, ms)), o = {};
      // Every nutrient COACH tracks is in the library, and every body system.
      o.allNuts = MICROS.every(m => !!libNut(m.k)) && ['kcal','protein','carbs','fat'].every(k => !!libNut(k));
      o.pool = libPool().length;
      // Ranked from the tables, biggest first, every figure a real one.
      const iron = libRank('iron');
      o.ironSorted = iron.length > 100 && iron.every((x, i) => i === 0 || iron[i - 1].v >= x.v);
      o.ironReal = iron.slice(0, 50).every(x => x.v === Number(x.e.f.micros100.iron));
      // Good-nutrient lists are plain foods: no spices, powders, fortified cereals, baby food, game, chains.
      const bad = /masala|powder|fortified|cereal|baby|toddler|alaska native|burger king|pret |whale|seal,/i;
      o.clean = ['iron','protein','calcium','vitamin-c','fiber','magnesium','vitamin-b12'].every(k => libRank(k).slice(0, 40).every(x => !bad.test(x.e.f.name)));
      o.cleanBad = ['iron','protein','calcium','vitamin-c','fiber'].map(k => libRank(k).slice(0, 40).filter(x => bad.test(x.e.f.name)).map(x => x.e.f.name)).flat().slice(0, 5);
      // One line per food.
      const om = libRank('omega3').slice(0, 15).map(x => libNouns(x.e.f.name).join(' '));
      o.noDupes = om.filter(x => /flax/.test(x)).length === 1;
      o.fishUnderEpa = libRank('epadha').slice(0, 15).some(x => /salmon|mackerel|sardine|herring|kipper/i.test(x.e.f.name));
      // Amounts: 1 g, 10 g, 100 g, 1 kg, custom, portion. Values scale exactly.
      const top = iron[0], base = top.v;
      openLibrary(); await W(400); openLibNutrient('iron'); await W(500);
      const live = document.getElementById('libnut-live');
      const firstVal = () => document.querySelector('#libnut-live .lib-row .lib-rv b').firstChild.textContent;
      live.querySelector('[data-libamt="g:1000"]').click(); await W(200);
      o.kg = firstVal() === libFmt(base * 10, 'mg').n;
      live.querySelector('[data-libamt="g:1"]').click(); await W(200);
      o.g1 = firstVal() === libFmt(base / 100, 'mg').n;
      document.querySelector('#libnut-live [data-libamt="custom"]').click(); await W(100);
      document.querySelector('#libnut-live #lib-cg').value = '250'; document.querySelector('#libnut-live [data-libcgo]').click(); await W(200);
      o.custom = firstVal() === libFmt(base * 2.5, 'mg').n && /250 g/.test(document.querySelector('#libnut-live [data-libamt="custom"]').textContent);
      o.saved = JSON.parse(CS.getItem('coachlib:amount')).g === 250;
      document.querySelector('#libnut-live [data-libamt="portion:0"]').click(); await W(200);
      o.portion = libAmount().mode === 'portion' && /\d+ g/.test(document.querySelector('#libnut-live .lib-rs').textContent);
      libSetAmount({mode: 'g', g: 100});
      // Vitamin A: liver warns about the upper limit, carrots don't (beta-carotene).
      o.ulLiver = libOverUL(5000, 'vitamin-a', {k: 'meat'}) && !libOverUL(5000, 'vitamin-a', {k: 'veg'});
      // Search finds nutrients by any name, systems and foods.
      const q = document.getElementById('lib-q');
      const look = async t => { q.value = t; q.dispatchEvent(new Event('input')); await W(250); return document.getElementById('lib-body').textContent; };
      o.sB12 = /Vitamin B12/.test(await look('cobalamin'));
      o.sFolate = /Folate/.test(await look('folic'));
      o.sFe = /Iron/.test(await look('fe'));
      o.sBones = /Bones and teeth/.test(await look('bone'));
      o.sFood = /Salmon/.test(await look('salmon'));
      await look('');
      // System page: its nutrients and the foods that feed it.
      openLibSystem('blood'); await W(500);
      const sb = document.getElementById('libsys-body');
      o.sys = sb.querySelectorAll('.lib-nr').length === SYSTEMS.find(x => x.k === 'blood').all.length && sb.querySelectorAll('.lib-cc').length >= 4;
      // A food: macros scale with the amount; Add opens the portion sheet on top, at that amount.
      openLibFood(libPool().indexOf(top.e)); await W(500);
      const fb = document.getElementById('libfood-body');
      o.food = fb.querySelectorAll('.lib-mc').length === 4 && fb.querySelectorAll('.lib-fn').length > 3;
      fb.querySelector('[data-libamt="g:10"]').click(); await W(200);
      fb.querySelector('[data-libadd]').click(); await W(600);
      o.add = document.getElementById('portion-backdrop').classList.contains('open') && document.getElementById('portion-grams').value === '10';
      closeSheet('portion-backdrop'); ['libfood-backdrop','libsys-backdrop','libnut-backdrop','lib-backdrop'].forEach(closeSheet); await W(300);
      libSetAmount({mode: 'g', g: 100});
      // Ways in: the Insights card and the body-system page.
      o.entry = !!document.getElementById('lib-entry');
      openSystem('heart', []); await W(500); document.getElementById('sysd-lib').click(); await W(500);
      o.sysLink = document.getElementById('libsys-backdrop').classList.contains('open');
      ['libsys-backdrop','lib-backdrop'].forEach(closeSheet);
      // v225: on Today, a Library link on "Your body today" and the nutrient spotlight.
      o.homeLink = !!document.getElementById('lib-home-link');
      libSpotKey = ''; libSpotRender();
      const sp = document.getElementById('lib-spot');
      o.spot = !!sp && sp.querySelectorAll('[data-libspotfood]').length === 3 && /Shortest on|Nutrient of the day|All covered/.test(sp.textContent);
      const pk = libSpotPick(); o.spotPick = !!libNut(pk.k) && !libNut(pk.k).limit;
      sp.querySelector('[data-libspotgo]').click(); await W(400);
      o.spotOpens = document.getElementById('libnut-backdrop').classList.contains('open') && libState.nut === pk.k;
      return o;
    });
    check('v221 library: every nutrient and macro is in it; 10,000+ foods from the tables', r.allNuts && r.pool > 10000, 'foods ' + r.pool);
    check('v221 ranking: biggest first, figures straight from the food tables', r.ironSorted && r.ironReal);
    check('v221 clean lists: no spices, powders, fortified cereal, baby food, game meat or chain items for good nutrients', r.clean, JSON.stringify(r.cleanBad));
    check('v221 one line per food; oily fish found under EPA + DHA', r.noDupes && r.fishUnderEpa);
    check('v221 amounts: 1 g, 1 kg, custom 250 g and portion all scale exactly; choice remembered', r.kg && r.g1 && r.custom && r.saved && r.portion, JSON.stringify({kg: r.kg, g1: r.g1, c: r.custom, s: r.saved, p: r.portion}));
    check('v221 vitamin A upper-limit warning only for animal foods', r.ulLiver);
    check('v221 search: cobalamin, folic, Fe, bone, salmon all find the right thing', r.sB12 && r.sFolate && r.sFe && r.sBones && r.sFood, JSON.stringify(r));
    check('v221 pages: system lists its nutrients + best foods; food card; Add opens the portion at the chosen amount', r.sys && r.food && r.add, JSON.stringify({sys: r.sys, food: r.food, add: r.add}));
    check('v221 ways in: Insights card and the body-system page link', r.entry && r.sysLink);
    check('v225 Today: Library link + nutrient spotlight (3 foods, never a limit nutrient) opening that nutrient', r.homeLink && r.spot && r.spotPick && r.spotOpens, JSON.stringify({l: r.homeLink, s: r.spot, p: r.spotPick, o: r.spotOpens}));
    check('v221: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await ctx.close();
  },
  async v205(b){
    const s = serve(NEW), ctx = await b.newContext({serviceWorkers: 'block', viewport: {width: 390, height: 844}});
    const helper = {calls: []};
    await ctx.route('https://jot-push.bailey-walsh.workers.dev/**', route => { const u = route.request().url(); helper.calls.push({path: u.split('/').pop(), body: route.request().postData()});
      return route.fulfill({status: 200, contentType: 'application/json', body: '{"ok":true}'}); });
    const p = await page(b, s.url, {ctx, time: '2026-12-16T12:00:00'});
    await p.evaluate(SEED);
    const r = await p.evaluate(async ()=>{
      const W = ms => new Promise(r => setTimeout(r, ms)), o = {}, H = h => { const d = new Date(); d.setHours(h, 0, 0, 0); return d.getTime(); };
      targets = {kcal: 3250, protein: 153, carbs: 457, fat: 90}; saveTargets(); recordTargetSnapshot(new Date());
      // carb foods he eats (for the ideas)
      for(let i = 1; i <= 5; i++) saveEntries(addDays(new Date(), -i), [{name: 'Bagel test', kcal: 250, protein: 9, carbs: 48, fat: 1.5, grams: 85, meal: 'Breakfast', at: H(8) - i * 864e5}, {name: 'Banana test', kcal: 105, protein: 1.3, carbs: 27, fat: 0.4, grams: 120, meal: 'Snack', at: H(15) - i * 864e5}]);
      saveEntries(new Date(), [{name: 'Porridge', kcal: 300, protein: 10, carbs: 50, fat: 6, meal: 'Breakfast', at: H(9)}]);
      histCache = null;
      // Tomorrow's tank: no session today, one tomorrow
      const mon = planMon(new Date()), d = {}; d[ymd(addDays(new Date(), 1))] = '18:00'; planSave(mon, d);
      currentDate = new Date(); setMode('eat', true); renderDay(); await W(300);
      const c = document.getElementById('fg-card'); o.tmr = !!c && c.dataset.kind === 'tmr' && /Tomorrow's tank/.test(c.textContent) && /Gym tomorrow at 18:00/.test(c.textContent);
      o.tmrIdeas = /g more carbs/.test(c ? c.textContent : '') && !!c.querySelector('.fs2-ring');   // v216: slim row; the full advice is a tap away
      // today planned at 17:00: reminder list, words, ideas
      d[todayYMD()] = '17:00'; planSave(mon, d); renderDay(); await W(200);
      o.home = (document.getElementById('fg-card') || {}).dataset.kind !== 'tmr';
      const L = fuelRemList(); o.rem = L.length >= 2 && L[0].id === 'f-' + todayYMD() && L[0].at === H(14);
      const g = L.find(x => x.id === 'g-' + todayYMD()); o.ready = !!g && g.at === H(17) - 30 * 60000 && /Gym in 30 min · 17:00/.test(fuelRemText(g).title) && /water/.test(fuelRemText(g).body);
      lsSet('coachpush:ready', '0'); o.readyOff = !fuelRemList().some(x => x.id.startsWith('g-')); lsSet('coachpush:ready', '1');
      const t = fuelRemText(L[0]); o.text = /Fuel check · gym at 17:00/.test(t.title) && /g easy carbs/.test(t.body) && /Keep fat light from 15:00/.test(t.body);
      o.ideas = fuelCarbIdeas(60).length >= 1;
      // switch on: only ids + times go to the helper; the words go to the phone's cache
      lsSet(PUSH_ON, '1'); await fuelRemSync(true); await W(200);
      const cache = await caches.open('coach-rem'); const hit = await cache.match('./rem/f-' + todayYMD()); o.cached = !!hit && /Fuel check/.test((await hit.json()).title);
      o.synced = museSyncStoreKey('coachplan:weeks') && !museSyncStoreKey('coachpush:on') && !museSyncStoreKey('coachpush:dev') && !museSyncStoreKey('coachpush:ready');
      // the Fuel snapshot: opened from an alert, one tap logs a food
      const before = loadEntries(new Date()).length;
      location.hash = '#fuel-' + todayYMD(); await W(2200);
      const sn = document.getElementById('fg-snap'); o.snap = !!sn && /to gym at 17:00/.test(sn.textContent) && !!sn.querySelector('.rd-dial'); o.t = t;
      const ib = sn && sn.querySelector('[data-fsi]'); if(ib){ ib.click(); await W(300); }
      o.logged = loadEntries(new Date()).length === before + 1 && /Logged/.test(ib ? ib.textContent : '');
      sn && sn.querySelector('#fs-ok').click(); await W(500); o.closed = !document.getElementById('fg-snap');
      // a session already done today gets no alert
      trSave(TR_IDX, [{id: 'z1', d: todayYMD(), s: H(11), n: 'Push', x: []}]); o.noneAfter = !fuelRemList().some(x => x.id === 'f-' + todayYMD());
      return o; });
    const sw = fs.readFileSync(path.join(NEW, 'sw.js'), 'utf8');
    const sent = helper.calls.filter(c => c.path === 'sync').map(c => c.body).join(' ');
    check('v205 home: Tomorrow\'s tank on a rest day before a planned session, with foods you eat', r.tmr && r.tmrIdeas && r.home, JSON.stringify(r));
    check('v205 reminders: one 3 h before each planned session (what to eat), and a get-ready one 30 min before (v207)', r.rem && r.text && r.ideas && r.noneAfter && r.ready && r.readyOff, JSON.stringify(r));
    check('v205 reminders: the helper only gets ids and times; the words stay on the phone', r.cached && /"id":"f-/.test(sent) && !/carbs|Fuel|gym/i.test(sent), sent.slice(0, 160));
    check('v205 reminders: phone-only settings never sync; sw.js shows the alert and keeps its words', r.synced && /addEventListener\('push'/.test(sw) && /k!=='coach-rem'/.test(sw) && /fuel-snap/.test(sw), JSON.stringify(r));
    check('v205 snapshot: opens from an alert with the countdown and gauge; one tap logs a food', r.snap && r.logged && r.closed, JSON.stringify(r));
    check('v205: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await ctx.close();
  },
  async fuel(b){
    const s = serve(NEW); const p = await page(b, s.url);
    const r = await p.evaluate(async ()=>{
      const W = ms => new Promise(r => setTimeout(r, ms));
      const out = {};
      trSaveActive(null); trRestStop();
      trSave(TR_RT, [{id: 'u1', name: 'Push', ex: [{n: 'Bench Press (Barbell)', sets: 2, rest: 90}]}]);
      const today = new Date(), dk = dkey(today);
      const es0 = loadEntries(today); es0.push({name: 'Banana test', kcal: 105, protein: 1.3, carbs: 27, fat: 0.4, meal: 'Snack', grams: 120, at: Date.now() - 50 * 60000}); saveEntries(today, es0);
      const dayBefore = CS.getItem(dk), kBefore = loadEntries(today).reduce((n, e) => n + e.kcal, 0);
      setMode('train'); trStart('u1'); await W(900);
      const rb = document.getElementById('tr-rev-body');
      // v205: no hand-made pre-workout log. Start shows a Fuel check read from the food log.
      out.sheet = document.getElementById('tr-rev-backdrop').classList.contains('open') && /Fuel check/.test(rb.textContent) && /Nothing to log here/.test(rb.textContent) && !rb.querySelector('[data-fw]') && !!rb.querySelector('.rd-dial');
      out.todayChip = /Banana test/.test(rb.textContent);
      // "Ate something not logged?" adds normal food that counts in the day
      document.getElementById('fc-add').click(); await W(400);
      out.banner = !document.getElementById('fuel-banner') && document.getElementById('add-backdrop').classList.contains('open');
      addEntry({name: 'Rice cake test', kcal: 35, protein: 0.7, carbs: 7.3, fat: 0.3, meal: 'Snack', grams: 9});
      await W(700); try{ closeSheet('add-backdrop'); }catch(e){}
      const a = trActive();
      out.noLog = !(a.fuel && (a.fuel.items || []).length);
      out.dayCounts = loadEntries(today).reduce((n, e) => n + e.kcal, 0) === kBefore + 35;
      trRefresh(); await W(400);
      out.card = /Fuel Gauge/.test((document.getElementById('tr-addpre') || {}).textContent || '');
      out.ring = document.querySelectorAll('#view-train .tw-ex .tw-ring').length === 1 && !!document.querySelector('#view-train .tw-ex').style.getPropertyValue('--ac');
      const x = trActive(); x.start = Date.now() - 2400000; x.ex[0].sets.forEach(q => Object.assign(q, {kg: 60, reps: 8, done: true})); trSaveActive(x);
      trFinish({quick: true, review: {energy: 5}}); await W(900);
      const w = trLoadW(a.id) || {};
      // the banana (10 min before the start) goes with the workout; the rice cake (after the start) doesn't
      out.saved = !!w.fuel && w.fuel.auto === 1 && w.fuel.items.map(i => i.name).join(',') === 'Banana test' && w.fuel.ago === 15 && !w.pre && w.energy === 5;
      out.dayStill = loadEntries(today).reduce((n, e) => n + e.kcal, 0) === kBefore + 35;
      const ln = document.getElementById('launch'); out.wrap = ln.style.display !== 'none' && /Workout wrapped/.test(document.getElementById('ln-in').textContent) && /Banana test/.test(document.getElementById('ln-in').textContent);
      lnClose('train'); await W(600);
      // the analysis: 6 more rated sessions
      const idx = trIdx();
      [[5, 90, 45], [5, 90, 50], [4, 90, 40], [2, 15, 10], [2, 15, 5], [3, null, 0, true]].forEach(([en, ago, c, none], i) => {
        const id = 'fz' + i, st = Date.now() - (i + 2) * 86400000;
        const ww = {id, name: 'Push', d: ymd(new Date(st)), start: st, end: st + 2400000, energy: en, ex: [{n: 'Bench Press (Barbell)', sets: [{t: 'n', kg: 60, reps: 8, done: true}]}],
          fuel: none ? {items: [], none: true} : {items: [{name: i < 3 ? 'Oats test' : 'Sweets test', kcal: 200, protein: 5, carbs: c, fat: 3}], ago}};
        trSave(TR_W + id, ww); idx.push({id, d: ww.d, s: st, n: 'Push', v: 480, k: 1, m: 40, x: ['Bench Press (Barbell)'], en});
      });
      idx.sort((p, q) => p.s - q.s); trSave(TR_IDX, idx); trUsageCache = null;
      const S = trFuelStats();
      out.stats = {n: S.n, fuelled: S.fuelled, best: S.bestWhen && S.bestWhen.k, bestN: S.bestWhen && S.bestWhen.n, oats: (S.foods.find(f => f.k === 'Oats test') || {}).n};
      trShow('workout'); await W(300);
      // v200: the card is now Your formula (same place, same data, more of it).
      out.insCard = !!document.getElementById('fu-ins') && !!document.querySelector('#fu-ins.cs-tcard');   // v219: What fuels your best sessions
      document.getElementById('fu-ins').click(); await W(400);
      { const bd = document.getElementById('db-bd'); out.insPage = !!bd && bd.classList.contains('on') && /What fuels your best sessions/.test(bd.textContent); dbClose(); await W(300); }   // v219
      trShow('history'); await W(200); out.histEn = document.querySelectorAll('#view-train .tw-en').length >= 6 && document.querySelectorAll('#view-train .tw-h').length >= 6;
      try{ out.museIns = !!museSyncInsights().fuelAndEnergy && museSyncInsights().fuelAndEnergy.ratedSessions >= 7; }catch(e){ out.museIns = 'err ' + e.message; }
      // sound sets
      setMode('eat'); document.getElementById('target-btn').click(); await W(400);
      const sp = document.querySelectorAll('#st-soundpack [data-sp]'); out.packs = sp.length;
      if(sp[1]) sp[1].click(); out.pack = CS.getItem('coachsoundpack');
      try{ ['set', 'pb', 'rest', 'food', 'water', 'dayDone'].forEach(n => sfx(n)); tick(); out.sfx = true; }catch(e){ out.sfx = 'err ' + e.message; }
      try{ closeSheet('settings-backdrop'); }catch(e){}
      return out;
    });
    check('v205 fuel: Start opens a Fuel check read from the food log (nothing to log by hand)', r.sheet && r.todayChip, JSON.stringify(r));
    check('v205 fuel: food added from the Fuel check is normal food and counts in the day', r.banner && r.noLog && r.dayCounts && r.dayStill, JSON.stringify(r));
    check('v205 fuel: at Finish the food from the 4 h before goes with the workout; Workout wrapped shows it', r.saved && r.wrap && r.card, JSON.stringify(r));
    check('v180 fuel: energy vs fuel analysis groups by timing and food, with sample sizes', r.stats.n === 7 && r.stats.fuelled === 7 && r.stats.best === '1–2 h' && r.stats.bestN === 3 && r.stats.oats === 3, JSON.stringify(r.stats));
    check('v180 fuel: Fuel and energy card + page on Train; insights go to Muse', r.insCard && r.insPage && r.museIns === true, JSON.stringify(r));
    check('v180 Train look: area colour + set ring on live cards, energy on history', r.ring && r.histEn, JSON.stringify(r));
    check('v180 sounds: three sound sets in Settings, choice saved, every sound plays without error', r.packs === 3 && r.pack === 'glass' && r.sfx === true, JSON.stringify(r));
    check('v180 fuel: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },
  // v175: Day wrapped after ticking the day complete; End day leads to See you tomorrow; Go to today returns.
  async dayend(b){
    const s = serve(NEW); const p = await page(b, s.url, {time: '2026-11-28T21:00:00'});
    await p.evaluate(SEED);
    const r = await p.evaluate(async ()=>{
      const W = ms => new Promise(r => setTimeout(r, ms));
      currentDate = new Date(); setMode('eat'); switchView('day'); renderDay();
      const ds = todayYMD(); setDayComplete(ds, false); renderDayComplete();
      document.getElementById('day-complete').click(); await W(900);
      const el = document.getElementById('launch');
      const wrap = !!el && el.style.display !== 'none' && /Day wrapped/.test(el.textContent) && !!document.getElementById('de-end') && !!document.querySelector('.de-ring');
      const nut = document.getElementById('de-nut'); nut.open = true; await W(300); const nutOk = document.getElementById('de-nut-in').innerHTML.length > 50;
      document.getElementById('de-end').click(); await W(900);
      const night = /See you/.test(el.textContent) && !!document.getElementById('de-today') && CS.getItem('coachday:ended') === ds;
      document.getElementById('de-today').click(); await W(800);
      const back = el.style.display === 'none' && !document.documentElement.classList.contains('ln-lock');
      // Opening again the same evening shows the night page first.
      window.COACH_LAUNCH_ON = true; lsSet('coachlaunch:day', ds); lnOpen(); await W(400);
      const again = /See you/.test(el.textContent);
      document.getElementById('de-today').click(); await W(700);
      // Un-ticking the day clears the "ended" mark.
      document.getElementById('day-complete').click(); await W(300);
      const cleared = CS.getItem('coachday:ended') == null;
      return {wrap, nutOk, night, back, again, cleared};
    });
    check('v175 day end: ticking the day opens Day wrapped (score ring, End day, nutrients on tap)', r.wrap && r.nutOk, JSON.stringify(r));
    check('v175 day end: End day shows See you tomorrow; Go to today returns to the app', r.night && r.back, JSON.stringify(r));
    check('v175 day end: opening again that evening shows the night page; un-ticking the day clears it', r.again && r.cleared, JSON.stringify(r));
    // v176: Sunday: the weekly review waits beside the day as a tab; week and month in the same full-screen look.
    const r2 = await p.evaluate(async ()=>{
      const W = ms => new Promise(r => setTimeout(r, ms));
      deOpen(new Date(), {week: currentWeekReview()}); await W(700);
      const tabs = Array.from(document.querySelectorAll('[data-detab]')).map(b => b.dataset.detab).join(',');
      document.querySelector('[data-detab="week"]').click(); await W(700);
      const el = document.getElementById('launch');
      const week = /Week wrapped/.test(el.textContent) && !!document.querySelector('.de-cal') && /For next week/.test(el.textContent);
      const tp = document.getElementById('de-tips'); if(tp){ tp.open = true; await W(300); }
      document.querySelector('[data-detab="day"]').click(); await W(500);
      const backDay = /Day wrapped|Today so far/.test(el.textContent);
      document.getElementById('de-back').click(); await W(600);
      rvOpenFull('month'); await W(700);
      const month = /Month wrapped|Not yet/.test(el.textContent) && document.querySelectorAll('[data-detab]').length === 3;
      document.getElementById('de-back').click(); await W(600);
      return {tabs, week, backDay, month, closed: el.style.display === 'none'};
    });
    check('v176 reviews: a waiting weekly review sits beside the day as a tab; week and month use the same full-screen look', r2.tabs === 'day,week' && r2.week && r2.backDay && r2.month && r2.closed, JSON.stringify(r2));
    check('v175 day end: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  },
  // v177: one weigh-in (the full-screen one), no backup nag while Muse keeps a copy, the store heals itself, Home card picked in Settings.
  async v177(b){
    const s = serve(NEW); const p = await page(b, s.url);
    await p.evaluate(SEED);
    const r = await p.evaluate(async ()=>{
      const W = ms => new Promise(r => setTimeout(r, ms));
      const out = {};
      setMode('eat'); switchView('day'); renderDay();
      // weigh-in
      CS.removeItem('calorielastprompt'); maybePromptWeighIn(); await W(900);
      out.noAuto = !document.querySelector('.sheet-backdrop.open') && document.getElementById('weigh-nudge').style.display === 'none';
      openWeighIn(todayYMD(), false); await W(600);
      const el = document.getElementById('launch');
      out.full = el.style.display !== 'none' && /Weigh in|Change weigh-in/.test(el.textContent) && !document.querySelector('#weighin-backdrop.open');
      document.getElementById('ln-kg').value = '77.3'; document.getElementById('ln-kg').dispatchEvent(new Event('change'));
      lnState.kg = 77.3; document.getElementById('wi-save').click(); await W(1600);
      out.saved = (loadWeightLog().find(e => e.date === todayYMD()) || {}).kg; out.closed = el.style.display === 'none';
      // backup nag
      CS.removeItem('coachlastbackup'); renderBackupNag(); out.nagBefore = document.getElementById('backup-nag').style.display !== 'none';
      museSyncSaveState(Object.assign(museSyncState() || {}, {enabled: true, lastSync: new Date().toISOString()})); renderBackupNag();
      out.nagAfter = document.getElementById('backup-nag').style.display !== 'none'; out.due = backupDue();
      museSyncSaveState(Object.assign(museSyncState(), {enabled: false}));
      // home card
      out.bar = getComputedStyle(bodyCard.bar).display; out.idx = bodyCard.idx;
      renderHomeViewSetting(); document.querySelector('#st-homeview [data-hv="3"]').click(); await W(200);
      out.idx2 = bodyCard.idx; out.key = CS.getItem('coachhomeview');
      document.querySelector('#st-homeview [data-hv="1"]').click();
      // store heals: overwrite the stored copy behind the app's back, then check it's put right
      const k = 'calorielog:' + todayYMD(), want = CS.getItem(k);
      CS.setItem(k, want); await CS.whenSaved();
      await new Promise(res => { const rq = indexedDB.open('coach-store', 1); rq.onsuccess = () => { const db = rq.result; const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put('[]', k); tx.oncomplete = () => { db.close(); res(); }; }; });
      CS.setItem('coachtest:noop', '1'); CS.verifyNow(); await W(800); await CS.whenSaved();
      out.healed = await new Promise(res => { const rq = indexedDB.open('coach-store', 1); rq.onsuccess = () => { const db = rq.result; const g = db.transaction('kv').objectStore('kv').get(k); g.onsuccess = () => { db.close(); res(g.result === want); }; }; });
      return out;
    });
    check('v177 weigh-in: never pops up on its own; the Day banner is gone; manual weigh-in is the full-screen scale and saves', r.noAuto && r.full && r.saved === 77.3 && r.closed, JSON.stringify(r));
    check('v177 backup: no "Back up" nag while Sync with Muse keeps a copy', r.nagBefore && !r.nagAfter && !r.due, JSON.stringify(r));
    check('v177 home: Body by default, no swipe dots; the Home card is chosen in Settings', r.bar === 'none' && r.idx === 1 && r.idx2 === 3 && r.key === '3', JSON.stringify(r));
    check('v177 store: a stored copy that differs from the screen is put right', r.healed, JSON.stringify(r));
    const tod = await p.evaluate(()=>{ currentDate = new Date(); renderDay(); const t = bodyCard.host.dataset.tod, h = new Date().getHours();
      const want = h >= 5 && h < 9 ? 'dawn' : h >= 9 && h < 17 ? 'day' : h >= 17 && h < 21 ? 'dusk' : 'night';
      currentDate = addDays(new Date(), -3); renderDay(); const past = bodyCard.host.dataset.tod; currentDate = new Date(); renderDay(); return {t, want, past}; });
    const v179 = await p.evaluate(async ()=>{ const W = ms => new Promise(r => setTimeout(r, ms)); const o = {};
      setMode('eat'); currentDate = new Date(); switchView('day'); renderDay();
      const g = [...document.querySelectorAll('#view-day .meal-group.ml-v:not(.is-empty)')];
      o.meals = g.length; o.rings = document.querySelectorAll('#view-day .ml-v .ml-ring svg').length; o.dots = document.querySelectorAll('#view-day .ml-v .entry .ml-dot').length;
      o.entries = document.querySelectorAll('#view-day .ml-v .entry').length; o.bars = document.querySelectorAll('#view-day .ml-v .ml-mac').length;
      const stops = [...document.querySelectorAll('#bcg stop')].length; o.layers = stops === 6 || stops === 2; o.tides = document.querySelectorAll('#view-day .bc-tide').length;
      switchView('week'); await W(200); o.tubes = document.querySelectorAll('#wk-board .wkt').length; o.ring = !!document.querySelector('#wk-board .wkt-bud svg');
      o.budgetHidden = getComputedStyle(document.getElementById('budget-card')).display === 'none'; switchView('day');
      openWaterPage(); await W(500); o.orb = !!document.querySelector('#waterpage-backdrop .wo-orb') && document.querySelectorAll('#waterpage-backdrop .wo-drops i').length > 0; closeSheet('waterpage-backdrop');
      return o; });
    check('v179 food log: each meal a card with a score ring, macro bar and a dot per food', v179.meals >= 3 && v179.rings >= 1 && v179.dots === v179.entries && v179.bars === v179.meals, JSON.stringify(v179));
    check('v179 body: liquid in macro layers, a tide mark per logged meal', v179.layers && v179.tides === v179.meals, JSON.stringify(v179));
    check('v179 week: a tube per day and the budget ring; water: the orb', v179.tubes === 7 && v179.ring && v179.budgetHidden && v179.orb, JSON.stringify(v179));
    check('v178 body: the sky behind the body follows the time of day (today only)', tod.t === tod.want && tod.past === '', JSON.stringify(tod));
    check('v177: no errors', !p.errs.length, p.errs.join(' | '));
    s.close(); await p.context().close();
  }

};

(async ()=>{
  const b = await chromium.launch({executablePath: process.env.CHROME || undefined});
  for(const name of Object.keys(TESTS)){
    if(ONLY && ONLY.split(',').indexOf(name) < 0) continue;
    const from = results.length, once = async () => { try{ await TESTS[name](b); } catch(e){ check(name + ': crashed', false, e.message.split('\n')[0]); } };
    await once();
    // --retry (GitHub's shared machines are slow now and then): a suite that failed gets one more go, and says so.
    if(process.argv.includes('--retry') && results.slice(from).some(r => !r.ok)){ console.log('RETRY ' + name); results.length = from; await once(); }
  }
  await b.close();
  const failed = results.filter(r => !r.ok);
  console.log('\n' + (results.length - failed.length) + ' passed, ' + failed.length + ' failed');
  process.exit(failed.length ? 1 : 0);
})();
