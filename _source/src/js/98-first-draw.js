/* The last part to run: everything has attached itself, so draw Today, once (see STARTING in 03-day-strip-and-burn-log.js).
   Before v245 it was drawn half-way through starting up, without the Fuel Gauge and with an old score. */
STARTING = false;
try{ if(currentView === 'day') renderDay(); csMemo.t = 0; }catch(e){}   // csMemo: the start-up count isn't reused
