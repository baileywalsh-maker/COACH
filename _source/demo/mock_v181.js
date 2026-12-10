/* v181 mocks (demo only, not in the app): "COACH 2".
   1. Home: no boxes in boxes. Large title, week strip, the body as the hero on the page itself,
      one grouped list for the food log, a floating tab bar. Live data from the real app.
   2. Welcome: the profile set-up a new person sees the first time they open the link.
   3. Coach view: a personal trainer's read-only view of a client, with notes.
   4. A coach's note as the client sees it.
   Motion: springs, press-to-shrink, large title that folds into a glass bar, numbers that roll. */
(function(){
  const css = `
  #m181{--tabb:74px; position:fixed; inset:0; z-index:9000; background:#08090c; color:#eef0f3; font-family:'Manrope',-apple-system,system-ui,sans-serif; overflow:hidden; display:none;
    -webkit-font-smoothing:antialiased; --sp:cubic-bezier(.2,.9,.25,1.05); --ease:cubic-bezier(.2,.8,.2,1);}
  #m181.on{display:block;}
  #m181 *{box-sizing:border-box;}
  #m181 .sc{position:absolute; inset:0; overflow-y:auto; overflow-x:hidden; padding:0 0 130px; scrollbar-width:none;}
  #m181 .sc::-webkit-scrollbar{display:none;}
  #m181 .amb{position:absolute; inset:-20% -30% auto; height:520px; pointer-events:none;
    background:radial-gradient(40% 50% at 30% 30%, rgba(127,224,176,.16), transparent 70%), radial-gradient(40% 45% at 80% 20%, rgba(143,180,255,.12), transparent 70%);}
  #m181 .num{font-family:'Sora','Manrope',system-ui,sans-serif; letter-spacing:-.03em; font-variant-numeric:tabular-nums;}
  #m181 button{font:inherit; color:inherit; background:none; border:0; padding:0; cursor:pointer; -webkit-tap-highlight-color:transparent;}
  #m181 .pr{transition:transform .45s var(--sp), opacity .2s;}
  #m181 .pr:active{transform:scale(.96); transition:transform .12s var(--ease); opacity:.85;}
  /* glass nav bar that appears as the large title scrolls away */
  #m181 .nav{position:absolute; top:0; left:0; right:0; height:56px; z-index:5; display:flex; align-items:center; justify-content:center;
    font-weight:700; font-size:16px; opacity:0; transform:translateY(-6px); transition:opacity .25s, transform .35s var(--sp);
    background:rgba(10,11,14,.62); -webkit-backdrop-filter:blur(24px) saturate(1.6); backdrop-filter:blur(24px) saturate(1.6); border-bottom:.5px solid rgba(255,255,255,.08);}
  #m181 .nav.on{opacity:1; transform:none;}
  #m181 .top{position:relative; padding:22px 20px 6px; display:flex; align-items:flex-end; justify-content:space-between;}
  #m181 .top small{display:block; font-size:12px; font-weight:700; letter-spacing:.14em; text-transform:uppercase; color:#7d848f;}
  #m181 .top h1{margin:4px 0 0; font:800 34px/1.05 'Sora',system-ui; letter-spacing:-.035em; transform-origin:left bottom; transition:transform .3s var(--ease), opacity .3s;}
  #m181 .me{display:flex; gap:8px; align-items:center;}
  #m181 .flame{height:32px; padding:0 11px 0 9px; border-radius:16px; display:flex; align-items:center; gap:5px; font:700 14px 'Sora'; background:rgba(255,160,80,.12); color:#ffb86b;}
  #m181 .av{width:34px; height:34px; border-radius:50%; display:flex; align-items:center; justify-content:center; font:800 14px 'Sora'; color:#0a0b0e; background:linear-gradient(135deg,#bff3d9,#7fe0b0 50%,#8fb4ff);}
  /* week strip */
  #m181 .wk{display:flex; justify-content:space-between; padding:16px 16px 4px;}
  #m181 .wd{width:42px; display:flex; flex-direction:column; align-items:center; gap:6px; font-size:11px; font-weight:700; color:#6b727d;}
  #m181 .wd i{width:36px; height:36px; border-radius:50%; display:flex; align-items:center; justify-content:center; font:700 14px 'Sora'; font-style:normal; color:#c4c9d1;
    box-shadow:inset 0 0 0 2px var(--c, rgba(255,255,255,.08));}
  #m181 .wd.today{color:#eef0f3;} #m181 .wd.today i{background:#eef0f3; color:#0a0b0e; box-shadow:none;}
  /* hero */
  #m181 .hero{position:relative; display:grid; grid-template-columns:1fr 170px 1fr; align-items:center; padding:8px 18px 0; min-height:360px;}
  #m181 .fig{height:360px; display:flex; justify-content:center;}
  #m181 .fig.dv-body{background:none !important; border:0 !important; box-shadow:none !important; padding:0 !important; margin:0 !important; min-height:0 !important;}
  #m181 .fig.dv-body::before, #m181 .fig.dv-body::after{display:none !important;}
  #m181 .fig .node, #m181 .fig .bc-gd{display:none;}
  #m181 .fig .bc-tide line{stroke:rgba(255,255,255,.45); stroke-width:.7; stroke-dasharray:2 2;}
  #m181 .fig .bc-tide rect{fill:rgba(255,255,255,.9);}
  #m181 .fig .bc-tide text{fill:#0a0b0e; font:800 6.3px Manrope, system-ui; letter-spacing:.06em; text-anchor:middle;}
  #m181 .fig svg{height:100%; width:auto; filter:drop-shadow(0 20px 40px rgba(127,224,176,.12));}
  #m181 .big b{display:block; font:800 44px/1 'Sora'; letter-spacing:-.04em;}
  #m181 .big span{display:block; font-size:13px; color:#9aa1ab; margin-top:6px; font-weight:600;}
  #m181 .big.r{text-align:right;}
  #m181 .goals{display:flex; gap:6px; justify-content:center; margin:14px 0 6px;}
  #m181 .goal{height:30px; padding:0 12px; border-radius:15px; display:flex; align-items:center; gap:6px; font-size:12.5px; font-weight:700; color:#9aa1ab; background:rgba(255,255,255,.04);}
  #m181 .goal i{width:7px; height:7px; border-radius:50%; background:#3a3f48;}
  #m181 .goal.on{color:#eef0f3;} #m181 .goal.on i{background:var(--g); box-shadow:0 0 10px var(--g);}
  #m181 .macros{display:grid; grid-template-columns:repeat(3,1fr); gap:18px; padding:18px 24px 6px;}
  #m181 .mac small{display:block; font-size:12px; font-weight:700; color:#7d848f;}
  #m181 .mac b{display:block; font:700 17px 'Sora'; margin:3px 0 8px; letter-spacing:-.02em;} #m181 .mac b em{font-style:normal; font-size:12px; color:#6b727d; font-weight:600;}
  #m181 .bar{height:3px; border-radius:2px; background:rgba(255,255,255,.07); overflow:hidden;}
  #m181 .bar i{display:block; height:100%; width:0; border-radius:2px; background:var(--c); transition:width 1.1s var(--ease) .3s;}
  #m181.ready .bar i{width:var(--w);}
  /* sections */
  #m181 .sh{display:flex; justify-content:space-between; align-items:baseline; padding:30px 20px 10px;}
  #m181 .sh h2{margin:0; font:800 21px 'Sora'; letter-spacing:-.03em;}
  #m181 .sh a{font-size:14px; font-weight:700; color:#7fe0b0;}
  #m181 .water{display:flex; align-items:center; gap:14px; padding:0 20px;}
  #m181 .water .wl{min-width:96px;} #m181 .water .wl b{font:700 22px 'Sora'; letter-spacing:-.03em;} #m181 .water .wl span{font-size:12.5px; color:#7d848f; font-weight:600; display:block;}
  #m181 .caps{flex:1; display:flex; gap:4px;} #m181 .caps i{flex:1; height:26px; border-radius:7px; background:rgba(143,180,255,.1);}
  #m181 .caps i.on{background:linear-gradient(180deg,#a9c6ff,#6f97f0); box-shadow:0 4px 14px -6px #6f97f0;}
  #m181 .plus{width:40px; height:40px; border-radius:50%; display:flex; align-items:center; justify-content:center; background:rgba(143,180,255,.16); color:#a9c6ff; font-size:22px; font-weight:400;}
  /* grouped list: one surface, rows split by hairlines */
  #m181 .grp{margin:0 16px; border-radius:22px; background:rgba(255,255,255,.035); overflow:hidden;}
  #m181 .ml{padding:14px 16px 6px;}
  #m181 .ml + .ml{border-top:.5px solid rgba(255,255,255,.07);}
  #m181 .mh{display:flex; align-items:center; gap:10px;}
  #m181 .mh i{width:9px; height:9px; border-radius:50%; background:var(--mc); box-shadow:0 0 12px var(--mc);}
  #m181 .mh b{font-size:16px; font-weight:700; flex:1;} #m181 .mh b small{font-size:12.5px; color:#6b727d; font-weight:600; margin-left:6px;}
  #m181 .mh .k{font:700 16px 'Sora'; letter-spacing:-.02em;} #m181 .mh .k em{font-style:normal; font-size:11px; color:#6b727d; margin-left:2px;}
  #m181 .mh .sc2{font:700 11px 'Sora'; color:var(--s); padding:3px 7px; border-radius:8px; background:color-mix(in srgb, var(--s) 14%, transparent);}
  #m181 .it{display:flex; align-items:baseline; gap:8px; padding:9px 0 9px 19px; font-size:14.5px; color:#c4c9d1;}
  #m181 .it span{flex:1; min-width:0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;} #m181 .it em{font-style:normal; color:#6b727d; font-size:13px;}
  #m181 .it b{font:600 14px 'Sora'; color:#9aa1ab;}
  #m181 .addrow{display:flex; align-items:center; gap:10px; padding:10px 0 10px 19px; font-size:14px; font-weight:700; color:var(--mc);}
  #m181 .chips{display:flex; gap:8px; padding:0 20px; overflow-x:auto; scrollbar-width:none;}
  #m181 .chip{flex-shrink:0; flex-direction:row; white-space:nowrap; height:36px; padding:0 14px; border-radius:18px; display:flex; align-items:center; gap:6px; font-size:13.5px; font-weight:700; background:rgba(255,255,255,.05); color:#c4c9d1;}
  #m181 .chip.on{background:rgba(127,224,176,.14); color:#bff3d9;}
  #m181 .sys{display:grid; grid-template-columns:repeat(4,1fr); gap:18px 6px; padding:4px 16px 0;}
  #m181 .sy{display:flex; flex-direction:column; align-items:center; gap:7px; font-size:11px; font-weight:700; color:#9aa1ab; text-align:center; line-height:1.2;}
  #m181 .sy svg{width:52px; height:52px; transform:rotate(-90deg);}
  #m181 .sy .ri{position:relative;} #m181 .sy .ri b{position:absolute; inset:0; display:flex; align-items:center; justify-content:center; font:700 13px 'Sora'; color:#eef0f3;}
  #m181 .slide{margin:30px 16px 0; height:62px; border-radius:31px; background:rgba(255,255,255,.05); position:relative; display:flex; align-items:center; justify-content:center; font-size:15px; font-weight:700; color:#7d848f; overflow:hidden;}
  #m181 .slide i{position:absolute; left:5px; top:5px; width:52px; height:52px; border-radius:50%; background:linear-gradient(135deg,#bff3d9,#7fe0b0); display:flex; align-items:center; justify-content:center; color:#0a0b0e; font-style:normal; font-size:20px; animation:m181n 2.6s var(--ease) infinite;}
  @keyframes m181n{0%,60%,100%{transform:none} 30%{transform:translateX(14px)}}
  /* floating tab bar */
  #m181 .tabs{position:absolute; left:14px; right:14px; bottom:var(--tabb, 22px); height:68px; border-radius:34px; z-index:6; display:flex; align-items:center; justify-content:space-around; padding:0 8px;
    background:rgba(22,24,30,.7); -webkit-backdrop-filter:blur(30px) saturate(1.8); backdrop-filter:blur(30px) saturate(1.8); box-shadow:0 0 0 .5px rgba(255,255,255,.1), 0 20px 40px -10px rgba(0,0,0,.6);}
  #m181 .tb{width:62px; display:flex; flex-direction:column; align-items:center; gap:4px; font-size:10.5px; font-weight:700; color:#6b727d;}
  #m181 .tb svg{width:23px; height:23px;} #m181 .tb.on{color:#eef0f3;}
  #m181 .tb.add{width:54px; height:54px; border-radius:50%; justify-content:center; background:linear-gradient(135deg,#bff3d9,#7fe0b0 55%,#8fb4ff); color:#0a0b0e; box-shadow:0 10px 24px -8px rgba(127,224,176,.8);}
  #m181 .tb.add svg{width:26px; height:26px;}
  /* entrance: blocks rise one after another on a spring */
  #m181 .rise{opacity:0; transform:translateY(18px) scale(.985);}
  #m181.ready .rise{opacity:1; transform:none; transition:opacity .5s var(--ease) calc(var(--d) * 60ms), transform .8s var(--sp) calc(var(--d) * 60ms);}
  /* coach note card */
  #m181 .note{margin:16px 16px 0; padding:16px; border-radius:22px; background:linear-gradient(140deg,rgba(196,155,255,.16),rgba(143,180,255,.06)); box-shadow:inset 0 0 0 .5px rgba(196,155,255,.3);}
  #m181 .note .nh{display:flex; align-items:center; gap:10px;}
  #m181 .note .nh i{width:34px; height:34px; border-radius:50%; background:linear-gradient(135deg,#e3d2ff,#c49bff); color:#1a1030; font:800 14px 'Sora'; font-style:normal; display:flex; align-items:center; justify-content:center;}
  #m181 .note .nh b{flex:1; font-size:14.5px;} #m181 .note .nh small{display:block; font-size:12px; color:#9aa1ab; font-weight:600;}
  #m181 .note p{margin:12px 0 14px; font-size:15px; line-height:1.5; color:#e4e6ea;}
  #m181 .note .nb{display:flex; gap:8px;} #m181 .note .nb button{flex:1; height:40px; border-radius:14px; font-weight:700; font-size:14px; background:rgba(255,255,255,.07);}
  #m181 .note .nb button.p{background:#e3d2ff; color:#1a1030;}
  /* welcome */
  #m181 .wel{position:absolute; inset:0; display:flex; flex-direction:column; padding:70px 26px 40px;}
  #m181 .wel .orb{width:140px; height:140px; margin:40px auto 30px; border-radius:50%; background:conic-gradient(from 0deg,#7fe0b0,#8fb4ff,#c49bff,#ffb86b,#7fe0b0); filter:blur(.5px); animation:m181s 8s linear infinite; position:relative;}
  #m181 .wel .orb::after{content:''; position:absolute; inset:10px; border-radius:50%; background:#08090c;}
  #m181 .wel .orb b{position:absolute; inset:0; z-index:1; display:flex; align-items:center; justify-content:center; font:800 22px 'Sora'; letter-spacing:.2em; animation:m181s 8s linear infinite reverse;}
  @keyframes m181s{to{transform:rotate(360deg)}}
  #m181 .wel h1{font:800 34px/1.1 'Sora'; letter-spacing:-.035em; margin:0 0 12px; text-align:center;}
  #m181 .wel p{font-size:16px; line-height:1.5; color:#9aa1ab; text-align:center; margin:0;}
  #m181 .dots{display:flex; gap:6px; justify-content:center; margin-bottom:26px;} #m181 .dots i{width:6px; height:6px; border-radius:3px; background:rgba(255,255,255,.15); transition:width .4s var(--sp);}
  #m181 .dots i.on{width:22px; background:#eef0f3;}
  #m181 .cta{margin-top:auto; height:58px; border-radius:29px; width:100%; font-weight:800; font-size:16.5px; color:#0a0b0e; background:linear-gradient(135deg,#bff3d9,#7fe0b0 55%,#8fb4ff); box-shadow:0 14px 30px -12px rgba(127,224,176,.8);}
  #m181 .ghost{margin-top:14px; height:44px; width:100%; font-weight:700; font-size:14.5px; color:#9aa1ab;}
  #m181 .opt{display:flex; align-items:center; gap:14px; padding:18px; border-radius:22px; background:rgba(255,255,255,.04); margin-bottom:10px; box-shadow:inset 0 0 0 1px transparent; transition:box-shadow .3s, background .3s, transform .45s var(--sp);}
  #m181 .opt.on{background:rgba(127,224,176,.1); box-shadow:inset 0 0 0 1.5px #7fe0b0;}
  #m181 .opt .oi{width:46px; height:46px; border-radius:15px; display:flex; align-items:center; justify-content:center; font-size:22px; background:rgba(255,255,255,.06);}
  #m181 .opt b{display:block; font-size:16.5px;} #m181 .opt small{font-size:13px; color:#7d848f; font-weight:600;}
  #m181 .q{font:800 28px/1.15 'Sora'; letter-spacing:-.03em; margin:8px 0 6px;} #m181 .qs{font-size:14.5px; color:#9aa1ab; margin:0 0 24px; line-height:1.45;}
  #m181 .back{position:absolute; top:22px; left:18px; width:38px; height:38px; border-radius:50%; background:rgba(255,255,255,.06); display:flex; align-items:center; justify-content:center;}
  #m181 .plan{display:flex; flex-direction:column; align-items:center; margin:20px 0;}
  #m181 .plan .pr2{position:relative; width:200px; height:200px;} #m181 .plan svg{width:200px; height:200px; transform:rotate(-90deg);}
  #m181 .plan .pc{position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center;} #m181 .plan .pc b{font:800 44px 'Sora'; letter-spacing:-.04em;} #m181 .plan .pc span{font-size:13px; color:#9aa1ab; font-weight:700;}
  #m181 .trio{display:grid; grid-template-columns:repeat(3,1fr); width:100%; margin-top:24px; text-align:center;}
  #m181 .trio b{display:block; font:700 20px 'Sora';} #m181 .trio span{font-size:12px; color:#7d848f; font-weight:700;}
  /* coach (PT) view */
  #m181 .ro{margin:6px 16px 0; height:34px; border-radius:17px; display:flex; align-items:center; justify-content:center; gap:7px; font-size:12.5px; font-weight:700; color:#c9b2f5; background:rgba(196,155,255,.1);}
  #m181 .cl{display:flex; align-items:center; gap:14px; padding:16px;}
  #m181 .cl + .cl{border-top:.5px solid rgba(255,255,255,.07);}
  #m181 .cl .av{width:46px; height:46px; font-size:17px;} #m181 .cl .ct{flex:1; min-width:0;} #m181 .cl .ct b{display:block; font-size:16px;} #m181 .cl .ct small{font-size:12.5px; color:#7d848f; font-weight:600;}
  #m181 .live{display:inline-flex; align-items:center; gap:5px; font-size:11px; font-weight:800; color:#7fe0b0; letter-spacing:.06em;} #m181 .live i{width:6px; height:6px; border-radius:50%; background:#7fe0b0; animation:m181p 1.6s infinite;}
  @keyframes m181p{50%{opacity:.25}}
  #m181 .mini{display:flex; gap:3px;} #m181 .mini i{width:7px; height:22px; border-radius:3px; background:var(--c);}
  #m181 .stat3{display:grid; grid-template-columns:repeat(3,1fr); padding:6px 20px 0;} #m181 .stat3 b{display:block; font:800 26px 'Sora'; letter-spacing:-.03em;} #m181 .stat3 span{font-size:12px; color:#7d848f; font-weight:700;}
  #m181 .compose{margin:0 16px; border-radius:22px; background:rgba(255,255,255,.04); padding:14px 16px;}
  #m181 .compose .ta{min-height:64px; font-size:15px; color:#6b727d; line-height:1.45;}
  #m181 .compose .cr{display:flex; gap:8px; align-items:center; margin-top:8px;} #m181 .compose .cr span{flex:1; font-size:12px; color:#6b727d; font-weight:600;}
  #m181 .compose .cr button{height:38px; padding:0 18px; border-radius:19px; background:#e3d2ff; color:#1a1030; font-weight:800; font-size:14px;}
  #m181 .sent{padding:12px 16px;} #m181 .sent + .sent{border-top:.5px solid rgba(255,255,255,.07);} #m181 .sent p{margin:0 0 4px; font-size:14.5px; line-height:1.45; color:#c4c9d1;} #m181 .sent small{font-size:12px; color:#6b727d; font-weight:600;}
  #m181 .spark{padding:0 20px;} #m181 .spark svg{width:100%; height:90px;}
  `;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const root = document.createElement('div'); root.id = 'm181'; document.body.appendChild(root);

  const I = {
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/></svg>',
    week: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 20V10M12 20V4M18 20v-7"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    train: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 9v6M6 7v10M18 7v10M21 9v6M6 12h12"/></svg>',
    ins: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19 9.5 13l3.5 3.5L20 9"/><path d="M15 9h5v5"/></svg>',
    eye: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    chev: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="m15 6-6 6 6 6"/></svg>'
  };
  const tabs = on => '<div class="tabs">' + [['home', 'Today'], ['week', 'Week'], ['plus', ''], ['train', 'Train'], ['ins', 'Insights']].map(([k, l]) =>
    k === 'plus' ? '<button class="tb add pr">' + I.plus + '</button>' : '<button class="tb pr' + (k === on ? ' on' : '') + '">' + I[k] + l + '</button>').join('') + '</div>';
  const fmt = n => Math.round(n).toLocaleString('en-GB');
  const ringSvg = (p, c, r, w) => { const C = 2 * Math.PI * r; return '<svg viewBox="0 0 ' + (2 * r + w * 2) + ' ' + (2 * r + w * 2) + '"><circle cx="' + (r + w) + '" cy="' + (r + w) + '" r="' + r + '" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="' + w + '"/>' +
    '<circle cx="' + (r + w) + '" cy="' + (r + w) + '" r="' + r + '" fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C * (1 - Math.max(0, Math.min(1, p)))).toFixed(1) + '"/></svg>'; };
  const sum = (es, k) => es.reduce((n, e) => n + (Number(e[k]) || 0), 0);
  const MC = {Breakfast: '#f7c75a', Lunch: '#7fe0b0', Snack: '#ff9fb2', Dinner: '#8fb4ff'};
  const tone = t => t === 'good' ? '#7fe0b0' : t === 'part' ? '#e8c25a' : t === 'bad' ? '#ff8a7a' : 'rgba(255,255,255,.08)';

  function data(){
    const d = new Date(), es = loadEntries(d), v = dayVerdict(ymd(d)), t = v.targets || targets;
    let score = null; try{ score = dayScoreParts(d).score; }catch(e){}
    const wk = []; for(let i = 6; i >= 0; i--){ const x = new Date(d); x.setDate(x.getDate() - i); let tv = 'none'; try{ tv = dayVerdict(ymd(x)).tone; }catch(e){} wk.push({x, t: tv, today: i === 0}); }
    let sys = []; try{ sys = SYSTEMS.map(s => ({n: s.n, ico: s.ico, p: systemState(s, es.filter(e => !e.supp)).pct})); }catch(e){}
    let streak = 0; try{ streak = computeStreak(); }catch(e){}
    return {d, es, v, t, score, wk, sys, streak, water: waterMl(d), wgoal: waterGoalMl(d)};
  }
  function bodySvg(){ const s = document.querySelector('.dv-body svg'); return s ? s.outerHTML : ''; }

  function home(withNote){
    const D = data(), es = D.es.filter(e => !e.supp), kc = sum(es, 'kcal'), left = Math.max(0, D.t.kcal - kc);
    let h = '<div class="sc" id="m181sc"><div class="amb"></div><div class="nav" id="m181nav">Today</div>';
    h += '<div class="top rise" style="--d:0"><div><small>' + D.d.toLocaleDateString('en-GB', {weekday: 'long', day: 'numeric', month: 'short'}) + '</small><h1 id="m181h1">Today</h1></div>' +
      '<div class="me"><span class="flame">🔥 ' + D.streak + '</span><span class="av">B</span></div></div>';
    h += '<div class="wk rise" style="--d:1">' + D.wk.map(w => '<div class="wd' + (w.today ? ' today' : '') + '">' + 'SMTWTFS'[w.x.getDay()] + '<i style="--c:' + tone(w.t) + '">' + w.x.getDate() + '</i></div>').join('') + '</div>';
    if(withNote) h += noteCard();
    h += '<div class="hero rise" style="--d:2"><div class="big"><b class="num" data-roll="' + left + '">0</b><span>kcal left<br>of ' + fmt(D.t.kcal) + '</span></div><div class="fig dv-body">' + bodySvg() + '</div>' +
      '<div class="big r"><b class="num" data-roll="' + (D.score || 0) + '">0</b><span>day score<br>' + (D.score >= 70 ? 'good day' : 'building') + '</span></div></div>';
    h += '<div class="goals rise" style="--d:3">' + [['Calories', D.v.cal, '#7fe0b0'], ['Protein', D.v.protein, '#c49bff'], ['Health', D.v.quality, '#f7c75a']].map(g => '<span class="goal' + (g[1] ? ' on' : '') + '" style="--g:' + g[2] + '"><i></i>' + g[0] + '</span>').join('') + '</div>';
    const mac = [['Protein', sum(es, 'protein'), D.t.protein, '#c49bff'], ['Carbs', sum(es, 'carbs'), D.t.carbs, '#f3d07a'], ['Fat', sum(es, 'fat'), D.t.fat, '#a5c6f2']];
    h += '<div class="macros rise" style="--d:4">' + mac.map(m => '<div class="mac"><small>' + m[0] + '</small><b>' + fmt(m[1]) + '<em> / ' + fmt(m[2]) + 'g</em></b><div class="bar"><i style="--c:' + m[3] + ';--w:' + Math.min(100, m[1] / m[2] * 100) + '%"></i></div></div>').join('') + '</div>';
    const glasses = Math.max(6, Math.round(D.wgoal / 250)), on = Math.round(D.water / 250);
    h += '<div class="sh rise" style="--d:5"><h2>Water</h2><a>Details</a></div><div class="water rise" style="--d:5"><div class="wl"><b class="num">' + (D.water / 1000).toFixed(1) + '</b><span>of ' + (D.wgoal / 1000).toFixed(1) + ' L</span></div><div class="caps">' +
      Array.from({length: Math.min(12, glasses)}, (_, i) => '<i class="' + (i < on ? 'on' : '') + '"></i>').join('') + '</div><button class="plus pr">+</button></div>';
    h += '<div class="sh rise" style="--d:6"><h2>Food</h2><a>+ Add</a></div><div class="grp rise" style="--d:6">';
    ['Breakfast', 'Lunch', 'Snack', 'Dinner'].forEach(m => {
      const list = es.filter(e => e.meal === m); let q = null; try{ q = list.length ? mealScore(list).score : null; }catch(e){}
      const sc = q == null ? '' : '<span class="sc2" style="--s:' + (q >= 75 ? '#7fe0b0' : q >= 55 ? '#e8c25a' : '#ff8a7a') + '">' + q + '</span>';
      h += '<div class="ml pr" style="--mc:' + MC[m] + '"><div class="mh"><i></i><b>' + m + (list.length ? '<small>' + list.length + ' item' + (list.length > 1 ? 's' : '') + '</small>' : '') + '</b>' + sc +
        '<span class="k">' + (list.length ? fmt(sum(list, 'kcal')) + '<em>kcal</em>' : '') + '</span></div>' +
        (list.length ? list.map(e => '<div class="it"><span>' + esc(e.name) + ' <em>' + (e.grams ? Math.round(e.grams) + 'g' : '') + '</em></span><b>' + fmt(e.kcal) + '</b></div>').join('') : '<div class="addrow">+ Add ' + m.toLowerCase() + '</div>') + '</div>';
    });
    h += '</div>';
    h += '<div class="sh rise" style="--d:7"><h2>Supplements</h2><a>Edit</a></div><div class="chips rise" style="--d:7">' +
      ['Vitamin D3', 'Creatine', 'Omega-3', 'Magnesium'].map((n, i) => '<button class="chip pr' + (i === 0 ? ' on' : '') + '">' + (i === 0 ? '✓ ' : '+ ') + n + '</button>').join('') + '</div>';
    h += '<div class="sh rise" style="--d:8"><h2>Your body today</h2><a>All nutrients</a></div><div class="sys rise" style="--d:8">' + D.sys.slice(0, 12).map(s => {
      const c = s.p == null ? '#3a3f48' : s.p >= 80 ? '#7fe0b0' : s.p >= 60 ? '#e8c25a' : '#ff8a7a';
      return '<div class="sy"><span class="ri">' + ringSvg((s.p || 0) / 100, c, 22, 4) + '<b>' + (s.p == null ? '–' : s.p) + '</b></span>' + esc(s.n.replace(' and ', ' & ')) + '</div>'; }).join('') + '</div>';
    h += '<div class="slide rise" style="--d:9"><i>→</i>Slide to finish the day</div>';
    h += '</div><div class="nav-sp"></div>' + tabs('home');
    return h;
  }
  function noteCard(){
    return '<div class="note rise" style="--d:2"><div class="nh"><i>S</i><b>Note from Sam<small>your coach · 2 h ago</small></b></div>' +
      '<p>Great week on protein. Let\'s push carbs up a bit before leg day: add a banana or rice cakes about 90 min before. Keep the rest the same.</p>' +
      '<div class="nb"><button class="pr">Reply</button><button class="p pr">Got it</button></div></div>';
  }
  function welcome(step){
    const dots = n => '<div class="dots">' + [0, 1, 2, 3].map(i => '<i class="' + (i === n ? 'on' : '') + '"></i>').join('') + '</div>';
    if(step === 0) return '<div class="amb"></div><div class="wel"><div class="orb"><b>C</b></div><h1 class="rise" style="--d:1">Welcome to COACH</h1>' +
      '<p class="rise" style="--d:2">Food, water and training in one place. Set up takes about a minute, and everything stays on your phone.</p>' +
      '<div style="margin-top:auto" class="rise" style="--d:3">' + dots(0) + '<button class="cta pr" data-go="1">Create my profile</button><button class="ghost pr">I\'m a personal trainer</button></div></div>';
    if(step === 1) return '<div class="amb"></div><div class="wel"><button class="back pr" data-go="0">' + I.chev + '</button><div style="height:40px"></div>' +
      '<div class="q rise" style="--d:0">What are you working toward?</div><p class="qs rise" style="--d:1">COACH sets your calories and protein from this. You can change it any time.</p>' +
      [['🔥', 'Lose fat', 'About 0.5 kg a week, keep muscle', 0], ['⚖️', 'Stay where I am', 'Hold my weight, eat well', 0], ['💪', 'Build muscle', 'A lean bulk, about 0.25 kg a week', 1]].map((o, i) =>
        '<button class="opt pr rise' + (o[3] ? ' on' : '') + '" style="--d:' + (i + 2) + '; width:100%; text-align:left"><span class="oi">' + o[0] + '</span><span><b>' + o[1] + '</b><small>' + o[2] + '</small></span></button>').join('') +
      '<div style="margin-top:auto">' + dots(1) + '<button class="cta pr" data-go="2">Continue</button></div></div>';
    return '<div class="amb"></div><div class="wel"><button class="back pr" data-go="1">' + I.chev + '</button><div style="height:30px"></div>' +
      '<div class="q rise" style="--d:0" >Your plan is ready</div><p class="qs rise" style="--d:1">Built from your age, height, weight and how active you are.</p>' +
      '<div class="plan rise" style="--d:2"><div class="pr2">' + ringSvg(.82, 'url(#m181g)', 86, 12).replace('<svg ', '<svg ').replace('</svg>', '<defs><linearGradient id="m181g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#bff3d9"/><stop offset=".6" stop-color="#7fe0b0"/><stop offset="1" stop-color="#8fb4ff"/></linearGradient></defs></svg>') +
      '<div class="pc"><b class="num" data-roll="2900">0</b><span>kcal a day</span></div></div><div class="trio"><div><b class="num">170 g</b><span>protein</span></div><div><b class="num">3.3 L</b><span>water</span></div><div><b class="num">+0.25</b><span>kg a week</span></div></div></div>' +
      '<div style="margin-top:auto">' + dots(3) + '<button class="cta pr" data-go="home">Start using COACH</button></div></div>';
  }
  function coach(){
    const D = data(), es = D.es.filter(e => !e.supp), kc = sum(es, 'kcal'), pr = sum(es, 'protein');
    let h = '<div class="sc"><div class="amb" style="background:radial-gradient(40% 50% at 30% 30%, rgba(196,155,255,.16), transparent 70%), radial-gradient(40% 45% at 80% 20%, rgba(143,180,255,.12), transparent 70%)"></div>';
    h += '<div class="top rise" style="--d:0"><div><small>Coach · Sam</small><h1>Bailey</h1></div><div class="me"><span class="live"><i></i>LIVE</span></div></div>';
    h += '<div class="ro rise" style="--d:1">' + I.eye + 'View only · Bailey shared this with you</div>';
    h += '<div class="sh rise" style="--d:2"><h2>Today</h2><a>' + D.d.toLocaleDateString('en-GB', {weekday: 'short', day: 'numeric', month: 'short'}) + '</a></div>';
    h += '<div class="stat3 rise" style="--d:2"><div><b class="num">' + fmt(kc) + '</b><span>of ' + fmt(D.t.kcal) + ' kcal</span></div><div><b class="num">' + fmt(pr) + 'g</b><span>of ' + D.t.protein + 'g protein</span></div><div><b class="num">' + (D.score || '–') + '</b><span>day score</span></div></div>';
    h += '<div class="sh rise" style="--d:3"><h2>Last 7 days</h2><a>Calendar</a></div><div class="wk rise" style="--d:3;padding-top:0">' + D.wk.map(w => '<div class="wd' + (w.today ? ' today' : '') + '">' + 'SMTWTFS'[w.x.getDay()] + '<i style="--c:' + tone(w.t) + '">' + w.x.getDate() + '</i></div>').join('') + '</div>';
    const wl = (loadWeightLog() || []).slice(-30);
    if(wl.length > 2){ const ks = wl.map(x => x.kg), mn = Math.min(...ks), mx = Math.max(...ks), W = 350, H = 80;
      const pts = ks.map((k, i) => (i / (ks.length - 1) * W).toFixed(1) + ',' + (H - 6 - (k - mn) / Math.max(.1, mx - mn) * (H - 12)).toFixed(1)).join(' ');
      h += '<div class="sh rise" style="--d:4"><h2>Weight</h2><a>' + ks[ks.length - 1].toFixed(1) + ' kg</a></div><div class="spark rise" style="--d:4"><svg viewBox="0 0 350 80" preserveAspectRatio="none"><defs><linearGradient id="m181w" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#c49bff" stop-opacity=".35"/><stop offset="1" stop-color="#c49bff" stop-opacity="0"/></linearGradient></defs>' +
        '<polygon points="0,80 ' + pts + ' 350,80" fill="url(#m181w)"/><polyline points="' + pts + '" fill="none" stroke="#c49bff" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg></div>'; }
    let last = null; try{ const ix = trIdx(); last = ix.length ? trLoadW(ix[ix.length - 1].id) : null; }catch(e){}
    if(last) h += '<div class="sh rise" style="--d:5"><h2>Training</h2><a>All workouts</a></div><div class="grp rise" style="--d:5"><div class="cl"><span class="av" style="background:linear-gradient(135deg,#ffc7bd,#ff8f7d)">' + esc((last.name || 'W')[0]) + '</span><div class="ct"><b>' + esc(last.name || 'Workout') + '</b><small>' +
      asDate(last.d).toLocaleDateString('en-GB', {weekday: 'short', day: 'numeric', month: 'short'}) + ' · ' + last.ex.length + ' exercises' + (last.energy ? ' · energy ' + last.energy + '/5' : '') + '</small></div></div></div>';
    h += '<div class="sh rise" style="--d:6"><h2>Notes for Bailey</h2><a></a></div><div class="compose rise" style="--d:6"><div class="ta">Write a note… Bailey sees it next time he opens COACH.</div><div class="cr"><span>Only Bailey can read it</span><button class="pr">Send</button></div></div>';
    h += '<div class="grp rise" style="--d:7;margin-top:12px"><div class="sent"><p>Great week on protein. Let\'s push carbs up a bit before leg day: add a banana or rice cakes about 90 min before.</p><small>Sent 2 h ago · Read ✓</small></div>' +
      '<div class="sent"><p>Deload next week: same lifts, 2 sets each.</p><small>Sent last Monday · Read ✓</small></div></div>';
    h += '</div>' + '<div class="tabs">' + [['home', 'Clients'], ['ins', 'Insights'], ['week', 'Notes']].map(([k, l], i) => '<button class="tb pr' + (i === 0 ? ' on' : '') + '">' + I[k] + l + '</button>').join('') + '</div>';
    return h;
  }

  function roll(){ root.querySelectorAll('[data-roll]').forEach(el => { const to = Number(el.dataset.roll), t0 = performance.now() + 250;
    const f = now => { const k = Math.max(0, Math.min(1, (now - t0) / 1100)), e = 1 - Math.pow(1 - k, 4); el.textContent = fmt(to * e); if(k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); }); }
  function show(which, arg){
    root.className = 'on';
    root.innerHTML = which === 'home' ? home(arg) : which === 'welcome' ? welcome(arg || 0) : coach();
    requestAnimationFrame(() => requestAnimationFrame(() => { root.classList.add('ready'); roll(); }));
    const sc = root.querySelector('#m181sc'), nav = root.querySelector('#m181nav'), h1 = root.querySelector('#m181h1');
    if(sc && nav) sc.addEventListener('scroll', () => { const y = sc.scrollTop; nav.classList.toggle('on', y > 60); if(h1){ const k = Math.max(0, Math.min(1, y / 60)); h1.style.transform = 'scale(' + (1 - k * .15) + ')'; h1.style.opacity = 1 - k; } }, {passive: true});
    root.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { const g = b.dataset.go; if(g === 'home') show('home'); else show('welcome', Number(g)); });
  }
  window.M181 = {show, hide: () => { root.className = ''; root.innerHTML = ''; }};
})();
