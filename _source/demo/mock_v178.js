/* v178 mock-ups (demo page only): 11 trained muscles glow, 12 hold to replay the day,
   13 a body system at 100% glows. Drawn on the real Body view with the demo's data. */
(function(){
  const css = `
  .mk-mus{position:absolute; pointer-events:none; overflow:visible;}
  .mk-mus ellipse{fill:url(#mkMusG); animation:mkMus 2.6s ease-in-out infinite alternate; transform-box:fill-box; transform-origin:center;}
  .mk-mus ellipse.h{opacity:.45;}
  @keyframes mkMus{from{opacity:.55; transform:scale(.96)}to{opacity:1; transform:scale(1.04)}}
  .mk-tag{position:absolute; left:50%; transform:translateX(-50%); top:-4px; display:inline-flex; align-items:center; gap:7px; padding:6px 12px 6px 8px; border-radius:999px; white-space:nowrap;
    background:rgba(20,30,60,.75); border:.5px solid rgba(143,180,255,.45); color:#cfe0ff; font:700 11.5px var(--body,system-ui); -webkit-backdrop-filter:blur(10px); backdrop-filter:blur(10px); z-index:3;}
  .mk-tag i{width:8px; height:8px; border-radius:50%; background:#8fb4ff; box-shadow:0 0 10px #8fb4ff;}
  .mk-replay{position:absolute; left:50%; top:-4px; transform:translateX(-50%); z-index:3; display:flex; flex-direction:column; align-items:center; gap:2px; padding:7px 14px; border-radius:16px;
    background:rgba(10,12,18,.78); border:.5px solid rgba(255,255,255,.14); -webkit-backdrop-filter:blur(12px); backdrop-filter:blur(12px); min-width:120px; max-width:190px; text-align:center; padding:5px 12px;}
  .mk-replay b{font-family:var(--display); font-size:18px; letter-spacing:.02em;} .mk-replay span{font-size:11.5px; color:var(--text2); max-width:170px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;}
  .mk-replay em{font-style:normal; font-size:10.5px; color:var(--accent); font-weight:800; letter-spacing:.1em; text-transform:uppercase;}
  .mk-hold{position:absolute; left:50%; bottom:8px; transform:translateX(-50%); z-index:3; font:700 11px var(--body,system-ui); color:var(--text3); letter-spacing:.06em;}
  .mk-prog{position:absolute; left:16px; right:16px; bottom:2px; height:3px; border-radius:2px; background:rgba(255,255,255,.08); z-index:3; overflow:hidden;} .mk-prog i{display:block; height:100%; width:0; background:linear-gradient(90deg,#7fe0b0,#8fb4ff);}
  .node.mk-full .ring{fill:#ffd36b !important; fill-opacity:.35 !important;}
  .mk-pulse{fill:none; stroke:#ffd36b; stroke-width:1.6; transform-box:fill-box; transform-origin:center; animation:mkPulse 1.8s ease-out infinite;}
  .mk-pulse.b{animation-delay:.9s;}
  @keyframes mkPulse{from{opacity:.95; transform:scale(.6)}to{opacity:0; transform:scale(2.6)}}
  .mk-star{fill:#fff6d6; animation:mkSpark 1.4s ease-in-out infinite alternate;} @keyframes mkSpark{from{opacity:.2}to{opacity:1}}
  `;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  // Where each muscle sits on the front of the figure (150 x 346).
  const MUS = {Chest: [[64, 80, 10, 8], [86, 80, 10, 8]], Shoulders: [[50, 66, 8, 7], [100, 66, 8, 7]], Biceps: [[42, 96, 5.5, 13], [108, 96, 5.5, 13]],
    Triceps: [[45, 100, 5, 12], [105, 100, 5, 12]], Forearms: [[37, 145, 5, 14], [113, 145, 5, 14]], Abdominals: [[75, 122, 9, 20]],
    Lats: [[56, 106, 5, 15], [94, 106, 5, 15]], 'Upper Back': [[63, 66, 8, 5], [87, 66, 8, 5]], Traps: [[64, 57, 7, 4], [86, 57, 7, 4]], 'Lower Back': [[75, 160, 12, 7]],
    Quads: [[61, 218, 9, 28], [89, 218, 9, 28]], Hamstrings: [[63, 228, 7, 22], [87, 228, 7, 22]], Glutes: [[63, 180, 10, 9], [87, 180, 10, 9]],
    Calves: [[60, 284, 6, 18], [90, 284, 6, 18]], Adductors: [[69, 204, 4, 14], [81, 204, 4, 14]], Abductors: [[55, 192, 4, 12], [95, 192, 4, 12]]};
  const host = () => bodyCard.host, fig = () => host().querySelector('svg.bc-fig');
  const place = (svgEl) => { const h = host(), r = fig().getBoundingClientRect(), hr = h.getBoundingClientRect();
    svgEl.style.left = (r.left - hr.left) + 'px'; svgEl.style.top = (r.top - hr.top) + 'px'; svgEl.style.width = r.width + 'px'; svgEl.style.height = r.height + 'px'; };
  const clean = () => { try{ host().querySelectorAll('.mk-mus,.mk-tag,.mk-replay,.mk-hold,.mk-prog').forEach(x => x.remove()); }catch(e){} };
  const goBody = () => { setMode('eat'); switchView('day'); window.scrollTo(0, 0); currentDate = new Date(); renderDay(); try{ dvGo(1, false); }catch(e){} };

  // 11: muscles worked today glow blue (main muscle full, helpers soft).
  window.mockMuscles = function(){
    goBody();
    setTimeout(() => {
      clean(); const h = host(); h.style.position = 'relative';
      let ws = trIdx().filter(x => x.d === todayYMD()); if(!ws.length) ws = trIdx().slice(-1);
      let w = ws.length ? trLoadW(ws[ws.length - 1].id) : null;
      if(!w){ const rt = trJSON(TR_RT, [])[0]; w = rt ? {name: rt.name, ex: rt.ex.map(e => ({n: e.n}))} : {name: 'Push day', ex: ['Bench Press (Barbell)', 'Shoulder Press (Dumbbell)', 'Lateral Raise (Dumbbell)', 'Triceps Pushdown'].map(n => ({n}))}; }
      const main = {}, help = {};
      w.ex.forEach(e => { const x = trEx(e.n); if(x.p && MUS[x.p]) main[x.p] = 1; (x.s || []).forEach(m => { if(!main[m] && MUS[m]) help[m] = 1; }); });
      const ell = (m, cls) => (MUS[m] || []).map(a => '<ellipse class="' + cls + '" cx="' + a[0] + '" cy="' + a[1] + '" rx="' + (a[2] * 1.35).toFixed(1) + '" ry="' + (a[3] * 1.25).toFixed(1) + '"/>').join('');
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 150 346'); svg.setAttribute('class', 'mk-mus');
      svg.innerHTML = '<defs><radialGradient id="mkMusG"><stop offset="0" stop-color="#cfe0ff" stop-opacity=".95"/><stop offset=".55" stop-color="#6f9dff" stop-opacity=".7"/><stop offset="1" stop-color="#4f7cff" stop-opacity="0"/></radialGradient></defs>' +
        Object.keys(help).map(m => ell(m, 'h')).join('') + Object.keys(main).map(m => ell(m, '')).join('');
      h.appendChild(svg); place(svg);
      const tag = document.createElement('div'); tag.className = 'mk-tag'; tag.innerHTML = '<i></i>' + esc(w.name || 'Workout') + ' · ' + Object.keys(main).slice(0, 3).join(', ');
      h.appendChild(tag);
    }, 700);
  };

  // 12: hold the body to replay the day, food by food.
  window.mockReplay = function(){
    goBody();
    setTimeout(() => {
      clean(); const h = host(); h.style.position = 'relative';
      const es = loadEntries(new Date()).filter(e => !e.supp).map((e, i) => Object.assign({}, e, {at: e.at || (Date.now() - (20 - i) * 1800e3)})).sort((a, b) => a.at - b.at);
      const m = bodyCard.model, real = m.kcal;
      const box = document.createElement('div'); box.className = 'mk-replay'; box.innerHTML = '<em>Replaying today</em><b>00:00</b><span>Hold the body</span>'; h.appendChild(box);
      const prog = document.createElement('div'); prog.className = 'mk-prog'; prog.innerHTML = '<i></i>'; h.appendChild(prog);
      let i = 0, run = 0;
      const step = () => {
        if(i >= es.length){ box.querySelector('em').textContent = 'Now'; box.querySelector('b').textContent = new Date().toTimeString().slice(0, 5); box.querySelector('span').textContent = fmtK(real) + ' kcal today';
          m.kcal = real; if(!bodyCard.raf) bodyCard.raf = requestAnimationFrame(bcTick); return; }
        const e = es[i++]; run += e.kcal; m.kcal = run;
        box.querySelector('b').textContent = new Date(e.at).toTimeString().slice(0, 5);
        box.querySelector('span').textContent = '+' + fmtK(e.kcal) + ' · ' + shownName(e.name, e);
        prog.firstChild.style.width = (i / es.length * 100) + '%';
        if(!bodyCard.raf) bodyCard.raf = requestAnimationFrame(bcTick);
        setTimeout(step, 900);
      };
      m.kcal = 0; bodyCard.level = 0; if(!bodyCard.raf) bodyCard.raf = requestAnimationFrame(bcTick);
      setTimeout(step, 600);
    }, 700);
  };

  // 13: a body system at 100% glows gold, with pulses and sparkles.
  window.mockFullSystem = function(){
    goBody();
    setTimeout(() => {
      clean();
      const sys = bodyCard.model.sys.filter(s => s.pct !== null).sort((a, b) => b.pct - a.pct);
      const full = sys.filter(s => s.pct >= 100); const pick = (full.length ? full : sys.slice(0, 2)).map(s => s.k);
      const N = bcNodes(), svg = fig();
      pick.forEach(k => { const g = svg.querySelector('.node[data-k="' + k + '"]'); if(!g) return; const p = N[k]; g.classList.add('mk-full');
        const ns = 'http://www.w3.org/2000/svg';
        ['', ' b'].forEach(c => { const r = document.createElementNS(ns, 'circle'); r.setAttribute('cx', p[0]); r.setAttribute('cy', p[1]); r.setAttribute('r', 7); r.setAttribute('class', 'mk-pulse' + c); g.insertBefore(r, g.firstChild); });
        [[-11, -8], [12, -6], [9, 11], [-10, 10]].forEach((o, j) => { const sp = document.createElementNS(ns, 'circle'); sp.setAttribute('cx', p[0] + o[0]); sp.setAttribute('cy', p[1] + o[1]); sp.setAttribute('r', 1.2);
          sp.setAttribute('class', 'mk-star'); sp.style.animationDelay = (j * .3) + 's'; g.appendChild(sp); });
        const dot = g.querySelector('circle:not(.halo):not(.ring):not(.mk-pulse):not(.mk-star)'); if(dot) dot.setAttribute('fill', '#ffd36b'); });
      bodyCard.sel = pick[0];
      const bar = host().querySelector('.bc-sys'); if(bar){ const s = sys.find(x => x.k === pick[0]); bar.querySelector('.n').textContent = s.n; bar.querySelector('.w').textContent = 'fully covered today · tap to open';
        bar.querySelector('.p').textContent = '100%'; bar.querySelector('.p').style.color = '#ffd36b'; bar.style.boxShadow = '0 0 0 1px rgba(255,211,107,.45), 0 0 24px rgba(255,211,107,.18)'; }
    }, 700);
  };

  window.TRYIT = (window.TRYIT || []).concat([
    ['Mock 11: Trained muscles', () => mockMuscles()],
    ['Mock 12: Replay the day', () => mockReplay()],
    ['Mock 13: System at 100%', () => mockFullSystem()]
  ]);
})();
