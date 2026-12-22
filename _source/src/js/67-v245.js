/* v245: Today is first drawn while the later parts of the app are still attaching themselves (Fuel Gauge,
   COACH suggests, the carbs & fat part of the score). It then stayed that way until something changed, so
   Home could show an old score and no Fuel Gauge. Draw it once more as soon as everything is in place. */
setTimeout(() => { try{ if(currentView === 'day') renderDay(); csMemo.t = 0; }catch(e){} }, 0);   // csMemo: the start-up count isn't reused
