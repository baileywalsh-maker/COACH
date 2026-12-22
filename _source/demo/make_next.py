#!/usr/bin/env python3
"""COACH designs page: the real app + sample data + the numbered ideas (next.js / next.css).
Run after build.py. Demo only: it wipes and re-seeds ITS OWN sample storage, so never open it on the live address."""
import os
H = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(H)
rd = lambda *p: open(os.path.join(*p), encoding='utf-8').read()
app = rd(R, 'index.preview.html')
meta = '<meta name="claude:search" content="A working phone mock-up of a calorie and training app with sample data. A numbered list of nine design ideas opens over the app; each has a switch to compare it with the current version, and tapping one jumps to that screen. Dark app, light ideas sheet.">'
app = app.replace('<title>COACH</title>', '<title>COACH designs</title>' + meta + '<style>' + rd(H, 'next.css') + '</style><script>window.__COACH_NO_LAUNCH=true;</script>', 1)
inject = '<script>' + rd(H, 'seed_body.js') + '\n' + r'''
(function(){ if(/github\.io$/.test(location.hostname)) return; const MARK = 'demo-next-1:' + new Date().toDateString();
function more(){ lsSet(TR_RT, JSON.stringify(trProgramRoutines())); const idx = [], P = ['p1-upper1', 'p1-lower1', 'p1-upper2', 'p1-lower2'], R = trProgramRoutines(), mon = parseYMD(planMon(new Date())), dow = (new Date().getDay() + 6) % 7;
  // two full weeks of sessions, then this week up to yesterday
  const S = [[-14, 0], [-12, 1], [-10, 2], [-9, 3], [-7, 0], [-5, 1], [-3, 2], [-2, 3]], thisWk = [0, 2, 4, 5].filter(d => d < dow); thisWk.forEach((d, i) => S.push([d, i]));
  S.forEach(([off, k], n) => { const rt = R.find(r => r.id === P[k]), d = addDays(mon, off); d.setHours(17, 30, 0, 0); const wk = off < -7 ? 0 : off < 0 ? 1 : 2;
    const w = {id: 'd' + n, name: rt.name, d: ymd(d), start: d.getTime(), end: d.getTime() + 66 * 6e4, energy: [3, 4, 2, 4, 5, 3, 4, 4, 5, 4, 3, 4][n], ex: rt.ex.map((e, i) => ({n: e.n, wu: e.wu, sets: Array.from({length: Number(e.sets) || 3}, (_, j) => e.wu ? {t: 'w', done: true} : Object.assign({t: 'n', done: true, reps: 10 - j, rir: 2}, trEx(e.n).t === 'b' ? {} : {kg: 20 + (i * 15) % 50 + wk * 2.5}))}))};
    trSave(TR_W + w.id, w); const st = trWorkoutStats(w); idx.push({id: w.id, d: w.d, s: w.start, n: w.name, v: st.vol, k: st.sets, m: st.mins, x: w.ex.map(e => e.n), en: w.energy}); });
  trSave(TR_IDX, idx); const now = new Date(), h = now.getHours(), days = {}, rt = {}, days4 = thisWk.concat([dow]).concat([1, 2, 3, 4, 5, 6].filter(d => d > dow)).slice(0, 4);
  days4.forEach((d, i) => { const s = ymd(addDays(mon, d)); days[s] = d === dow ? String(h < 15 ? 17 : Math.min(21, h + 2)).padStart(2, '0') + ':30' : '17:30'; rt[s] = P[i]; }); lsSet(PLAN_KEY, JSON.stringify({[ymd(mon)]: {days, rt, skip: [], set: 1}}));
  const es = loadEntries(now).filter(e => /Breakfast|Lunch/.test(e.meal)); es.forEach(e => { const t = new Date(); t.setHours(e.meal === 'Lunch' ? 12 : 8, 15, 0, 0); e.at = Math.min(t.getTime(), Date.now() - (e.meal === 'Lunch' ? 6e5 : 36e5)); }); saveEntries(now, es); saveWaterMl(now, 1250); pushWeight(80.3, todayYMD()); }
const t = setInterval(() => { if(typeof saveEntries !== 'function' || typeof renderDay !== 'function' || typeof trProgramRoutines !== 'function' || !window.CS) return; clearInterval(t);
  if(CS.getItem('coachdemomark') !== MARK){ CS.keys().slice().forEach(k => { try{ CS.removeItem(k); }catch(e){} }); try{ SEED(); more(); }catch(e){ console.warn(e); } lsSet('coachdemomark', MARK); const go = () => location.reload(); (CS.whenSaved ? CS.whenSaved() : Promise.resolve()).then(go, go); return; }
''' + rd(H, 'next.js') + r'''
  // the demo never lets a wrapped page pop up over the ideas; they open as normal once you use the app
  { const hide = () => { const l = document.getElementById('launch'); if(l && l.style.display !== 'none'){ l.style.display = 'none'; document.documentElement.classList.remove('ln-lock'); window.COACH_LAUNCH_ON = false; } }, k = setInterval(hide, 150); setTimeout(() => clearInterval(k), 15000);
    document.addEventListener('click', e => { if(!e.target.closest('#nx-panel,#nx-open')) clearInterval(k); else hide(); }, true); }
  NX.start(); }, 120); })();
</script>
'''
i = app.rindex('</body>')
out = os.path.join(H, 'coach_next.html'); open(out, 'w', encoding='utf-8').write(app[:i] + inject + app[i:]); print(out)
