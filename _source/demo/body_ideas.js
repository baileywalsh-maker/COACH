// Mock-ups of five ideas for the Day screen's body figure (shown on the designs page only).
// Built from the app's own figure (bcFigure), muscle shapes (TR_MU_FRONT/BACK) and today's real numbers (bcModel).
(function(){
  const C = {good: '#7fe0b0', mid: '#e0b95f', bad: '#e2665f', none: '#3a404b'};
  const tone = p => p == null ? C.none : p >= 80 ? C.good : p >= 55 ? C.mid : C.bad;
  const mirror = d => '<path d="' + d + '"/><path d="' + d + '" transform="matrix(-1 0 0 1 150 0)"/>';
  const muscles = set => Object.keys(set).map(k => mirror(set[k])).join('');
  const N = () => bcNodes();
  let uid = 0;

  function frame(m, inner, idea){
    const pct = Math.min(100, Math.round(m.kcal / (m.t.kcal || 1) * 100));
    return '<div class="bi-card"><div class="bi-side l"><b>' + fmtK(m.kcal) + '</b><span>of ' + fmtK(m.t.kcal) + ' kcal</span>' +
      '<i>Protein</i><em>' + Math.round(m.p) + ' / ' + Math.round(m.t.protein) + 'g</em></div>' + inner +
      '<div class="bi-side r"><b>' + (m.score == null ? '–' : m.score) + '</b><span>day score</span><i>Fed</i><em>' + pct + '%</em></div></div>' +
      '<div class="bi-cap">' + idea + '</div>';
  }

  // 10. Glass body: fills from the feet up as you eat, with a moving surface.
  function glass(m){
    const id = 'bg' + (uid++), f = Math.max(0.04, Math.min(1, m.kcal / (m.t.kcal || 1)));
    const top = 6 + 330 * (1 - f);
    return '<svg class="bi-fig" viewBox="0 0 150 340"><defs><clipPath id="' + id + 'c">' + bcFigure() + '</clipPath>' +
      '<linearGradient id="' + id + 'g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b6f5ff"/><stop offset=".4" stop-color="#7fe0b0"/><stop offset="1" stop-color="#2f8f6a"/></linearGradient>' +
      '<linearGradient id="' + id + 'r" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="rgba(255,255,255,.55)"/><stop offset=".5" stop-color="rgba(255,255,255,.06)"/><stop offset="1" stop-color="rgba(255,255,255,.35)"/></linearGradient></defs>' +
      '<g clip-path="url(#' + id + 'c)"><rect width="150" height="340" fill="rgba(255,255,255,.04)"/>' +
      '<g><path fill="url(#' + id + 'g)" opacity=".92" d="M-150 ' + top + ' q 18.75 -6 37.5 0 t 37.5 0 t 37.5 0 t 37.5 0 t 37.5 0 t 37.5 0 t 37.5 0 t 37.5 0 V 340 H -150 Z">' +
      '<animateTransform attributeName="transform" type="translate" from="0 0" to="75 0" dur="3s" repeatCount="indefinite"/></path></g>' +
      '<rect x="40" y="0" width="10" height="340" fill="rgba(255,255,255,.07)" transform="skewX(-12)"/></g>' +
      '<g fill="none" stroke="url(#' + id + 'r)" stroke-width="1.6">' + bcFigure() + '</g></svg>';
  }

  // 11. Anatomy: real muscle outlines, and the body systems as glowing organs.
  function anatomy(m){
    const id = 'ba' + (uid++), nodes = N();
    let organs = '';
    m.sys.forEach(s => { const p = nodes[s.k]; if(!p) return; const c = tone(s.pct);
      organs += '<g><circle cx="' + p[0] + '" cy="' + p[1] + '" r="9" fill="' + c + '" opacity=".22" filter="url(#' + id + 'b)"/>' +
        '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3.6" fill="' + c + '"><animate attributeName="r" values="3.4;4.4;3.4" dur="2.4s" repeatCount="indefinite"/></circle></g>'; });
    return '<svg class="bi-fig" viewBox="0 0 150 340"><defs><filter id="' + id + 'b"><feGaussianBlur stdDeviation="3"/></filter>' +
      '<linearGradient id="' + id + 's" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#232833"/><stop offset="1" stop-color="#13161c"/></linearGradient></defs>' +
      '<g fill="url(#' + id + 's)" stroke="rgba(143,180,255,.35)" stroke-width="1.2">' + bcFigure() + '</g>' +
      '<g fill="rgba(255,255,255,.035)" stroke="rgba(255,255,255,.16)" stroke-width=".7">' + muscles(TR_MU_FRONT) + '</g>' + organs + '</svg>';
  }

  // 12. Heat map: each part of you glows by how its system did today.
  function heat(m){
    const id = 'bh' + (uid++), nodes = N();
    let blobs = '';
    m.sys.forEach(s => { const p = nodes[s.k]; if(!p) return; blobs += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="26" fill="' + tone(s.pct) + '"/>'; });
    return '<svg class="bi-fig" viewBox="0 0 150 340"><defs><clipPath id="' + id + 'c">' + bcFigure() + '</clipPath><filter id="' + id + 'b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="11"/></filter></defs>' +
      '<g clip-path="url(#' + id + 'c)"><rect width="150" height="340" fill="#1b2029"/><g filter="url(#' + id + 'b)" opacity=".95">' + blobs + '</g></g>' +
      '<g fill="none" stroke="rgba(255,255,255,.22)" stroke-width="1.2">' + bcFigure() + '</g></svg>';
  }

  // 13. Nerve network: the systems as nodes on a spine, pulses travelling between them.
  function nerve(m){
    const id = 'bn' + (uid++), nodes = N();
    const spine = [[75, 22], [75, 50], [75, 70], [75, 108], [75, 150], [75, 184]];
    let lines = '<path d="M' + spine.map(p => p.join(' ')).join(' L') + '" />';
    m.sys.forEach(s => { const p = nodes[s.k]; if(!p) return; const near = spine.reduce((a, b) => Math.abs(b[1] - p[1]) < Math.abs(a[1] - p[1]) ? b : a);
      lines += '<path d="M' + near[0] + ' ' + near[1] + ' Q ' + ((near[0] + p[0]) / 2) + ' ' + (near[1] + 6) + ' ' + p[0] + ' ' + p[1] + '"/>'; });
    let dots = '';
    m.sys.forEach((s, i) => { const p = nodes[s.k]; if(!p) return; const c = tone(s.pct);
      dots += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="7" fill="' + c + '" opacity="0"><animate attributeName="opacity" values="0;.45;0" dur="2.2s" begin="' + (i * .18).toFixed(2) + 's" repeatCount="indefinite"/>' +
        '<animate attributeName="r" values="3;10;3" dur="2.2s" begin="' + (i * .18).toFixed(2) + 's" repeatCount="indefinite"/></circle><circle cx="' + p[0] + '" cy="' + p[1] + '" r="3.2" fill="' + c + '"/>'; });
    return '<svg class="bi-fig" viewBox="0 0 150 340"><g fill="rgba(255,255,255,.025)" stroke="rgba(255,255,255,.12)" stroke-width="1" stroke-dasharray="2 3">' + bcFigure() + '</g>' +
      '<g fill="none" stroke="rgba(143,200,255,.35)" stroke-width="1.1">' + lines + '</g>' +
      '<g fill="none" stroke="#b6f5ff" stroke-width="1.4" stroke-dasharray="3 40" stroke-linecap="round">' + lines.replace(/<path /g, '<path ').replace(/"\/>/g, '"><animate attributeName="stroke-dashoffset" from="43" to="0" dur="1.6s" repeatCount="indefinite"/></path>') + '</g>' + dots + '</svg>';
  }

  // 14. Flip: front shows today's systems, back shows your training muscles. Tap to turn.
  function flip(m){
    let S = {}; try{ S = trMuscleScores(); }catch(e){}
    const col = k => ({weak: C.bad, avg: C.mid, strong: C.good, champ: '#ffd25e'})[k] || C.none;
    const back = Object.keys(TR_MU_BACK).map(r => '<g fill="' + col((S[r] || {}).k) + '" opacity=".9">' + mirror(TR_MU_BACK[r]) + '</g>').join('');
    const nodes = N(); let dots = '';
    m.sys.forEach(s => { const p = nodes[s.k]; if(p) dots += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="4" fill="' + tone(s.pct) + '"/>'; });
    const fig = inner => '<svg class="bi-fig" viewBox="0 0 150 340"><g fill="#1d222b" stroke="rgba(143,180,255,.35)" stroke-width="1.2">' + bcFigure() + '</g>' + inner + '</svg>';
    return '<div class="bi-flip" onclick="this.classList.toggle(\'b\')"><div class="bi-face">' + fig(dots) + '<small>Front · systems</small></div><div class="bi-face bk">' + fig(back) + '<small>Back · muscles</small></div></div>';
  }

  window.BODY_IDEAS = function(){
    const old = document.getElementById('bi-over'); if(old) old.remove();
    const m = bcModel();
    const ideas = [
      ['10', 'Glass body', 'Fills with light from the feet up as you eat. The surface moves.', glass(m)],
      ['11', 'Anatomy', 'Real muscle outlines. Body systems glow where they sit, breathing gently.', anatomy(m)],
      ['12', 'Heat map', 'Each part of you glows green, amber or red by how its system did today.', heat(m)],
      ['13', 'Nerve network', 'Systems as nodes on a spine, with pulses running between them.', nerve(m)],
      ['14', 'Flip', 'Tap to turn: front shows today’s systems, back shows your training muscles.', flip(m)]];
    const el = document.createElement('div'); el.id = 'bi-over';
    el.innerHTML = '<style>' +
      '#bi-over{position:fixed; inset:0; z-index:99990; overflow-y:auto; background:#07080b; padding:20px 16px 120px; font-family:var(--ui); color:var(--t1);}' +
      '#bi-over h1{font:700 30px var(--display); margin:6px 0 4px; background:linear-gradient(100deg,#fff 30%,#a9f0cf 70%,#8fb4ff); -webkit-background-clip:text; background-clip:text; color:transparent;}' +
      '#bi-over .bi-sub{color:var(--t2); font-size:14px; margin:0 0 16px;}' +
      '.bi-x{position:sticky; top:0; float:right; z-index:2; width:40px; height:40px; border-radius:50%; border:0.5px solid rgba(255,255,255,.12); background:rgba(20,23,29,.9); color:#fff; font-size:18px;}' +
      '.bi-k{display:flex; align-items:baseline; gap:10px; margin:22px 0 8px;} .bi-k b{font:800 13px var(--ui); color:#8fb4ff;} .bi-k span{font:700 20px var(--display);}' +
      '.bi-card{position:relative; display:grid; grid-template-columns:1fr 150px 1fr; align-items:center; gap:4px; padding:18px 14px; border-radius:26px; background:radial-gradient(80% 60% at 50% 45%, rgba(127,224,176,.12), transparent 70%), rgba(20,23,29,.8); border:0.5px solid rgba(255,255,255,.08);}' +
      '.bi-fig{width:150px; height:340px; display:block;}' +
      '.bi-side b{display:block; font:700 26px var(--display);} .bi-side span{font-size:12px; color:var(--t3);} .bi-side i{display:block; font-style:normal; font-size:12px; color:var(--t3); margin-top:18px;} .bi-side em{font-style:normal; font-weight:700;}' +
      '.bi-side.r{text-align:right;} .bi-cap{font-size:13.5px; color:var(--t2); margin:8px 4px 0; line-height:1.45;}' +
      '.bi-flip{position:relative; width:150px; height:360px; perspective:800px; cursor:pointer;} .bi-face{position:absolute; inset:0; transition:transform .8s cubic-bezier(.32,.72,.28,1); backface-visibility:hidden; text-align:center;}' +
      '.bi-face small{display:block; font-size:11px; color:var(--t3); margin-top:2px;} .bi-face.bk{transform:rotateY(180deg);} .bi-flip.b .bi-face{transform:rotateY(-180deg);} .bi-flip.b .bi-face.bk{transform:rotateY(0);}' +
      '</style><button class="bi-x" onclick="document.getElementById(\'bi-over\').remove()">✕</button><h1>Body ideas</h1><p class="bi-sub">Five ways the Day screen figure could look, drawn with today’s numbers. Tell me the number you like.</p>' +
      ideas.map(x => '<div class="bi-k"><b>' + x[0] + '</b><span>' + x[1] + '</span></div>' + frame(m, x[3], x[2])).join('');
    document.body.appendChild(el);
    const f = el.querySelector('.bi-flip'); if(f) setTimeout(() => f.classList.add('b'), 1800);
  };
})();
