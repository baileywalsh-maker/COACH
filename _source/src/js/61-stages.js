// ===== v228: the body's stages, redrawn =====
// Each goal you hit adds its own light to the glass body, in its own colour, so you can
// read the day at a glance:
//   0  Glass     the clean silhouette, the day's food filling it.
//   1  Lit       calories hit (teal): a light runs up both edges of the body and meets
//                at the crown; a soft pool of light under the feet.
//   2  Charged   + protein (violet): a second light joins; an energy core pulses up the
//                spine; rings ripple out from the feet.
//   3  Radiant   + health score (gold): the liquid turns gold with a slow shimmer, a third
//                light, a ring of light orbits the chest (behind you and in front), a halo.
// The moment a stage lands: a shockwave from the core and the edge flashes once.
// Everything that moves is transform/opacity (or a short dash on the edge): no filters on
// anything that redraws, so it stays smooth. Paused off screen like the rest of the card.
var BC_GOAL_COL = ['#7fe0b0', '#b98fe0', '#ffd36b'];
function bcStageDefs(tier){
  var gold = '<linearGradient id="bc2gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6d2"/><stop offset=".35" stop-color="#ffd36b"/>' +
    '<stop offset=".75" stop-color="#f0a24a"/><stop offset="1" stop-color="#c9772f"/></linearGradient>';
  var aura = tier >= 3 ? '#ffd36b' : tier >= 2 ? '#a58cf0' : '#7fe0b0';
  return '<defs>' + gold +
    '<radialGradient id="bc2aura"><stop offset="0" stop-color="' + aura + '" stop-opacity=".42"/><stop offset=".55" stop-color="' + aura + '" stop-opacity=".12"/><stop offset="1" stop-color="' + aura + '" stop-opacity="0"/></radialGradient>' +
    '<radialGradient id="bc2floor"><stop offset="0" stop-color="' + aura + '" stop-opacity=".7"/><stop offset="1" stop-color="' + aura + '" stop-opacity="0"/></radialGradient>' +
    '<linearGradient id="bc2spine" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9c6ff" stop-opacity="0"/><stop offset=".3" stop-color="#d9c6ff" stop-opacity=".8"/><stop offset=".8" stop-color="#b98fe0" stop-opacity=".55"/><stop offset="1" stop-color="#b98fe0" stop-opacity="0"/></linearGradient>' +
    '<linearGradient id="bc2shim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".42"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>' +
    '<radialGradient id="bc2sun"><stop offset="0" stop-color="#fff1c2" stop-opacity=".55"/><stop offset="1" stop-color="#ffd36b" stop-opacity="0"/></radialGradient>' +
    '<clipPath id="bc2front"><rect x="-40" y="0" width="230" height="40"/></clipPath>' +
    '</defs>';
}
// Behind the glass body.
function bcStageBack(tier){
  if(!tier) return '';
  var h = '<ellipse class="bc2-aura" cx="75" cy="168" rx="' + (62 + tier * 8) + '" ry="' + (158 + tier * 6) + '" fill="url(#bc2aura)"/>' +
    '<ellipse class="bc2-floor" cx="75" cy="331" rx="' + (40 + tier * 6) + '" ry="7" fill="url(#bc2floor)"/>';
  if(tier >= 2) h += [0, 1.1, 2.2].map(function(d){ return '<ellipse class="bc2-rip" cx="75" cy="331" rx="30" ry="5" fill="none" stroke="' + (tier >= 3 ? '#ffd36b' : '#b98fe0') + '" stroke-width="1" style="animation-delay:' + d + 's"/>'; }).join('');
  if(tier >= 3) h += '<circle class="bc2-sun" cx="75" cy="24" r="34" fill="url(#bc2sun)"/>' + bcOrbit(false);
  return h;
}
// Inside the body (drawn under the body mask, above the liquid).
function bcStageInner(tier){
  var h = '';
  if(tier >= 2) h += '<rect x="73.4" y="54" width="3.2" height="140" rx="1.6" fill="url(#bc2spine)" opacity=".55"/>' +
    '<ellipse class="bc2-pulse" cx="75" cy="190" rx="2.6" ry="13" fill="#efe4ff" fill-opacity=".8"/>' +
    '<ellipse class="bc2-pulse" cx="75" cy="190" rx="2.6" ry="13" fill="#efe4ff" fill-opacity=".8" style="animation-delay:1.3s"/>';
  if(tier >= 3) h += '<rect class="bc2-shim" x="-60" y="300" width="270" height="70" fill="url(#bc2shim)" transform="skewY(-14)"/>';
  return h;
}
// In front of the body.
function bcStageFront(tier, burst){
  var o = bcOutline().match(/d="([^"]+)"/)[1], h = '';
  if(tier >= 1){
    // A soft tint on the edge in the newest goal's colour.
    h += '<path d="' + o + '" fill="none" stroke="' + BC_GOAL_COL[tier - 1] + '" stroke-opacity=".28" stroke-width="1.4"/>';
    // The lights: one per goal, each rising up both edges from the feet to the crown.
    for(var i = 0; i < tier; i++){
      var c = BC_GOAL_COL[i], dl = (i * 1.15).toFixed(2) + 's';
      [['bc2-up-r', ''], ['bc2-up-l', '']].forEach(function(k){
        // a coloured tail, a brighter body and a white-hot head, all moving together
        h += '<path class="bc2-com t ' + k[0] + '" d="' + o + '" pathLength="100" fill="none" stroke="' + c + '" stroke-opacity=".22" stroke-width="5" stroke-linecap="round" style="animation-delay:' + dl + '"/>' +
             '<path class="bc2-com m ' + k[0] + '" d="' + o + '" pathLength="100" fill="none" stroke="' + c + '" stroke-width="2" stroke-linecap="round" style="animation-delay:' + dl + '"/>' +
             '<path class="bc2-com h ' + k[0] + '" d="' + o + '" pathLength="100" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" style="animation-delay:' + dl + '"/>';
      });
    }
  }
  if(tier >= 3) h += bcOrbit(true) + '<ellipse class="bc2-halo" cx="75" cy="-3" rx="16" ry="3.4" fill="none" stroke="#ffe08a" stroke-width="1.6"/>' +
    '<ellipse class="bc2-halo" cx="75" cy="-3" rx="16" ry="3.4" fill="none" stroke="#ffe08a" stroke-opacity=".25" stroke-width="4"/>';
  if(burst && tier >= 1){
    var bc = BC_GOAL_COL[tier - 1];
    h += '<circle class="bc2-wave" cx="75" cy="150" r="30" fill="none" stroke="' + bc + '" stroke-width="1.6"/>' +
         '<circle class="bc2-wave w2" cx="75" cy="150" r="30" fill="none" stroke="#fff" stroke-width=".7"/>' +
         '<path class="bc2-flash" d="' + o + '" fill="none" stroke="#fff" stroke-width="2"/>';
  }
  return h;
}
// The ring of light around the chest. Drawn twice: the whole ring behind the body, and
// only its near half in front, so the spark passes behind you and comes back round.
function bcOrbit(front){
  var e = 'M29 0 A46 11 0 1 0 121 0 A46 11 0 1 0 29 0';
  var spark = function(r, op, lag){ return '<circle r="' + r + '" fill="#fff4cf" fill-opacity="' + op + '"><animateMotion dur="5.2s" repeatCount="indefinite" begin="-' + lag + 's" path="' + e + '"/></circle>'; };
  // Inside this group the ring is centred on (75, 0); its near half is y > 0.
  return '<g transform="translate(0 116) rotate(-10 75 0)"' + (front ? ' clip-path="url(#bc2front)"' : '') + '>' +
    '<path d="' + e + '" fill="none" stroke="#ffd36b" stroke-opacity="' + (front ? '.75' : '.3') + '" stroke-width="' + (front ? '1.5' : '1.1') + '"/>' +
    (front ? '<path d="' + e + '" fill="none" stroke="#ffd36b" stroke-opacity=".18" stroke-width="4"/>' : '') +
    spark(1.2, .3, .36) + spark(1.7, .55, .18) + spark(2.6, 1, 0) + '</g>';
}
// The whole figure, stage by stage. bcBuild draws the card with this, and the
// "COACH designs" page draws its four stages with the very same function.
//   o = {tier, burst, layers (gradient stops for the food), height, tides, glow (dots), nodes}
function bcFigSVG(o){
  var tier = o.tier || 0;
  return '<svg class="bc-fig s2 g' + tier + (o.burst ? ' burst' : '') + '" viewBox="0 0 150 346" style="height:' + o.height + 'px" role="img" aria-label="Your body today' +
      (tier ? ': ' + ['calories hit', 'calories and protein hit', 'calories, protein and health score hit'][tier - 1] : '') + '">' +
    '<defs><mask id="bcm"><g fill="#fff" stroke="#fff" stroke-width="0.6">' + bcFigure() + '</g></mask>' +
    '<linearGradient id="bcg" x1="0" y1="0" x2="0" y2="1">' + o.layers + '</linearGradient>' +
    '<linearGradient id="bcglass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#262c37"/><stop offset="1" stop-color="#13161c"/></linearGradient>' +
    '<linearGradient id="bcrim" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="rgba(182,245,255,.6)"/><stop offset=".5" stop-color="rgba(255,255,255,.06)"/><stop offset="1" stop-color="rgba(127,224,176,.5)"/></linearGradient></defs>' +
    bcStageDefs(tier) + bcStageBack(tier) +
    '<g fill="url(#bcglass)" stroke="url(#bcglass)" stroke-width="0.8">' + bcFigure() + '</g>' +
    '<g mask="url(#bcm)"><path class="liq" fill="url(#' + (tier >= 3 ? 'bc2gold' : 'bcg') + ')" fill-opacity="' + (tier >= 3 ? '.92' : '.85') + '"/><path class="liq2" fill="#fff" fill-opacity="' + (tier ? '.16' : '.10') + '"/>' +
      bcStageInner(tier) +
      '<rect class="bc-shine" x="38" y="-20" width="9" height="380" fill="#fff" fill-opacity=".06" transform="skewX(-12)"/></g>' +
    '<g fill="none" stroke="url(#bcrim)" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round">' + bcOutline() + '</g>' +
    (o.tides || '') + bcStageFront(tier, o.burst) + (o.glow || '') + (o.nodes || '') +
  '</svg>';
}
