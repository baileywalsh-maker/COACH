/* ============================ Smoother (v226) ============================
   Small things that make COACH feel lighter:
   1. Every save (any key, any way: food, sync, settings) moves `writeEpoch`. A screen
      remembers the epoch, the day and the time it was drawn; switching back to it
      skips the rebuild when nothing was saved since, it's the same day and it's under
      a minute old (so clocks and "x hours ago" never go stale).
   2. The body card's animation pauses while the card is scrolled off screen.
=========================================================================== */
var writeEpoch = 0;
(function(){
  try{
    const s = CS.setItem.bind(CS), r = CS.removeItem.bind(CS);
    CS.setItem = function(k, v){ writeEpoch++; return s(k, v); };
    CS.removeItem = function(k){ writeEpoch++; return r(k); };
  }catch(e){}
})();
const VIEW_DRAWN = {};
function viewStamp(){
  let d = ''; try{ d = ymd(currentDate); }catch(e){}
  return writeEpoch + '|' + dataEpoch + '|' + d + '|' + todayYMD();
}
function viewFresh(v){
  const x = VIEW_DRAWN[v];
  return !!x && x.k === viewStamp() && Date.now() - x.t < 60000;
}
function viewMark(v){ VIEW_DRAWN[v] = {k: viewStamp(), t: Date.now()}; }
(function(){
  const wrap = (name, v) => {
    try{
      const f = window[name]; if(typeof f !== 'function') return;
      window[name] = function(){ const r = f.apply(this, arguments); try{ viewMark(v); }catch(e){} return r; };
    }catch(e){}
  };
  wrap('renderDay', 'day'); wrap('renderWeek', 'week'); wrap('renderDataView', 'data');
  // Pause the body card's animation while it's off screen; pick it up again on the way back.
  try{
    const card = document.querySelector('#view-day .ring-card');
    if(card && 'IntersectionObserver' in window){
      new IntersectionObserver(xs => {
        const on = xs.some(x => x.isIntersecting);
        card.classList.toggle('c2-off', !on);
        if(typeof bodyCard === 'undefined' || !bodyCard) return;
        bodyCard.onScreen = on;
        if(on && !bodyCard.raf) bodyCard.raf = requestAnimationFrame(bcTick);
      }).observe(card);
    }
  }catch(e){}
})();
// The tap sound's first use built its noise buffer there and then (~30 ms on a fast
// computer, more on a phone), right on your first tap. Build it while the app is idle.
(function(){
  const warm = () => { try{ if(typeof sfxCtx === 'function' && soundOn && soundOn()) sfxCtx(); }catch(e){} };
  setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(warm, {timeout: 3000}) : warm()), 5000);
})();
