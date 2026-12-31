# COACH: handover (short)

Current state and rules only. **Full version history (v12–now) is in `_source/HISTORY.md`.**
Don't read it by default: open it only when you need the detail of an old change
(grep it for the version, function or key name).

Current version: **v257**.

## What COACH is
My own calorie, nutrition, hydration and training tracker. Personal use only. On my iPhone
(home screen) and my computer (v248), linked, hosted on GitHub Pages: https://baileywalsh-maker.github.io/COACH/
(case-sensitive). Setup and how to ship: see `CLAUDE.md`.

## Rules (non-negotiable)
1. Never wipe or break saved data. Same keys and entry shapes; new features use new keys.
2. Never invent nutrition figures. Only USDA, CoFID, AFCD, Open Food Facts or a chain's own data.
3. Plain, short answers. Number every list so I can reply "do 1, 3".
4. Push builds straight to the repo. No files I don't need. Update this handover only when the
   current state changes; add the full change notes to the top of `HISTORY.md` (newest first).
5. Demo every big change on the "COACH designs" page (link in CLAUDE.md), built from the real code.
6. Run the tests before shipping; add tests for anything new.
7. Never paste API keys in chat.
8. Personal tool: fix what I actually hit; no big new features unless I ask.
9. Everything must sync: new saved data reaches the sync files, and `_source/COACH_SYNC.md` is
   updated in the same build. Secrets never sync.

## Source (`_source/`)
- `src/parts.txt` lists the parts in order; the build joins them into one page.
  `src/js/` (~55 files, one script when joined, order matters), `src/css/` (last layers:
  `06-coach2.css` … `19-one-look.css`, `21-next.css`, `22-devices.css`).
- `data/`: food data, `EXERCISES.json` (976), `STRENGTH.json` (158 lifts). Edit JSON as JSON.
- `VERSION` (bump every build), `build.py`, `ship.sh` (build + test + copy into root),
  `tests/run.js` (~360 checks; `--only <suite>`), `demo/` (make_demo.py, seed_body.js; add ideas.js / ideas.css to mock something new).
- `share-worker/`: trainer-sharing Cloudflare worker. Deployed by the **jot** repo's
  "COACH trainer helper" workflow: bump `coach-share-retry.txt` in jot to redeploy.

## How it works now (the parts that bite)
- **Storage:** IndexedDB via `window.CS` (same calls as localStorage). Writes journalled in
  localStorage until confirmed; failed writes back off, then one safe reload. Add ledger
  (`__coachadds`) puts back food that vanished without being deleted.
- **Sync** (called "Sync" in the app, Muse reads it): small files under `coach/` in private
  repo `coach-sync`. Three-way merge, joined piece by piece (v248); deletions kept in `coachtomb`. Live workout not synced.
  **Two devices** (`43b-link.js`): copy key → paste; changes cross in seconds. Any change to sync must pass suites `v248`, `v145sync`, `v174`.
- **Computer** (`71-computer.js`, `css/22-devices.css`, v248): from 1000 px wide, `html.pc`. The phone's own cards are placed in columns after each draw (`PC_COLS`);
  a new card goes in the middle column unless listed there. Check visible changes at 390, 1040 and 1440 wide. Logbook = `70-year-log.js`.
- **Home:** COACH 2 look (`47-coach2.js`): large title, floating tab bar (Today, Week, +, Train,
  Insights), body card with time-of-day sky, glass body that fills with the day's food.
- **Day score** (v200): calories 22, protein 20, carbs & fat 15, quality 18, body systems 12,
  hydration 8, fuelled 5 (gym days). Tap the score for the breakdown (`scoreOpen`).
- **COACH suggests** (`56-coach-suggests.js`, v219): targets to review (ask only), habits to tighten, what fuels your best sessions (lags + food kinds).
- **Food library** (`57-food-library.js`, v221): Insights → every nutrient by body system, foods ranked from the tables at 1 g / 10 g / 100 g / 1 kg / portion / custom, Wikipedia photos. On Today: Library link + nutrient spotlight under "Your body today" (v225).
- **Readiness** (`73-readiness.js` engine, `74-readiness-ui.js` screens, v252): the Fuel Gauge follows digestion over time: Fuel, Comfort, best window, learning from energy + stomach answers. Learned settings are never stored; past sessions only use what was known before them. Change constants only with a source and keep suite `v252`'s calibration tests.
- **Fuel Gauge** (`51-fuel-gauge.js`): 0–100 on gym days; swaps food for food,
  drink for drink. **Week Lock** (`52-week-plan.js`) plans training days, pushed to HQ.
- **Fuel, automatic** (`53-fuel-auto-remind.js`, v205): no pre-workout log; Start shows a Fuel check read from the food
  log; Finish stores `fuel.auto`. Tomorrow's tank card on rest days before a session. Fuel reminders 3 h (and a get-ready alert 30 min) before each
  planned session through Jot's helper (words in the `coach-rem` cache, shown by sw.js); tap → Fuel snapshot card.
- **Train:** routines with score (Volume 45, Time 20, Reps 20, Rest 15), targets judged on set 1,
  gyms, supersets, PBs on any set (each set vs the best so far, v209), Workout wrapped, Hevy import, training exports + insights.
- **Day / Week / Month wrapped** full-screen reviews; night page after End day.
- **Too little, too much** (`76-too-little-too-much.js`, v256): `SYS_EFFECT` needs a pair for every nutrient in every system. `77-every-nutrient.js` = Every nutrient in Day/Week/Month wrapped. Styles in `css/25-effects.css`: flat rows, no boxes in boxes.
- **Old answers from GitHub** (v255): for a few seconds after a save it can return the previous copy. `museSyncOld` ignores it; never merge a head found in `museSyncPast`.
- **Trainer sharing** (`48-pt.js` + `share-worker/`, v222: Durable Object per code, not KV): one trainer per code, read-only unless I switch on edits (v257: changes sent while off are held and the client is asked; every change pops up with Undo; worker `do-4` lists `applied`). Everything goes by the client's own day (v254: phone sends `tz`, trainer screen uses `ptNow()`, never `new Date()`). Changes carry a `cid`; meals must be Breakfast/Lunch/Snack/Dinner.
- **Skip a day** (`58-skip-day.js`, v222): empty days can be skipped (`coachskipdays`); counts toward nothing, settles the day.
- **Smoother** (`59-smooth.js`, `css/14-smooth.css`, v226): screens skip rebuilds when nothing was saved (`writeEpoch`, `viewFresh`); body-card slides lazy; static background glow; one .32 s screen fade.
- **Saving food** (`60-add-confirm.js`, v228): Add waits for the store (Saving → Added); strict writes; other adds show a pill.
- **Plain foods** (`62-typical-foods.js`, v228): single-ingredient packets borrow table figures as "typical"; every food card links to its Food library page.
- **Body stages** (`61-stages.js`, `css/16-stages.css`, v229): Glass / Lit / Charged / Radiant, one light per goal; `bcFigSVG` draws the figure (also used by the COACH designs page).
- **v231** (`63-v231.js`, `css/18-v231.css`, `19-one-look.css`): morning check-in (`coachcheckin`: sleep, energy, mood, soreness; synced; Insights chart),
  custom nutrient charts (4/12/52 wk, `chMount`), Fill my gaps in Day wrapped (`fgPick`), quick text logging with confirm list (`qtParse`/`qtMatch`),
  time on each food (`entTime`), one set of radii, food tables load after Today shows (boot test < 3 s), `libPool` built in slices.
- **Program** (`64-program-v232.js`, v232): Bailey's routines are his trainer's Block 1 (Upper 1, Lower 1, Upper 2, Lower 2) with warm-up circuits; routine exercises can carry `reps`, `rir`, `tempo`, `wu`. Old routines are in `coachtrain:routines-archive`. Weeks 2–6 of the sheet repeat week 1, so one set of routines covers the block.
- **v246** (`68-next.js`, `69-focus.js`, `css/21-next.css`): day line, "points so far" while today is open (`dayOpen`), Week story + balance card, Insights 12-week strip, muscle figures (`muFig`), Focus mode (`FOCUS`), block map, usual meals. `98-first-draw.js` must stay the last script: it draws Today once everything is attached (`STARTING`).
- **Fault log** (`00-faults.js`, v247): every silent catch reports itself to `coachfaults`. New code can keep using `catch(e){}`.
- **Next weight:** `trNextLoad` is the only rule (v247); `trTarget` and `trTargetFrom` both use it.
- **Build:** the built page has comments and unused fonts stripped (`lean` in build.py). Read the source, not `index.html`.
- **Continue a workout** (`72-continue.js`, v251): from History, today's or yesterday's. One workout, `parts: [{s, e, en, fuel}]`; use `trTrainedMs`/`trParts`, never `end - start`; fuel is per part (`fwPartGauges`).
- **Morning page** (once a day across linked devices, v250: `lnHold`, `lnSynced`): weigh-in tape, yesterday, Eat or Train. Streak medals by month.

- **Week plan** (`75-week-plan.js`, v253): the plan repeats every week from `coachplan:base`; `wkRead` = planned against done, `wkUp` = what's next (use it, not the oldest routine). Monday starts clean, past weeks are never filled in.
- **Plan week** (v234): each planned day picks one of the four program sessions (`rt` in `coachplan:weeks`); a week without the four once each shows "Needs fixing". **Copy for sheet** on Workout wrapped (`65-sheet-v234.js`) copies load/reps/RIR (paste at L32, L53... on the session tab) then notes (paste at AF); also in History. v236: per-set `rir` box on program exercises. His AD/AE columns are locked: never paste across them.

## Next build
Nothing agreed yet. (Ideas still on the table from 22 Dec 2026: restore practice run, easier-week signal, weekly waist, screen-use count, daily row for the trainer's sheet.)
Not now: recipe builder, fasting timer. Apple Health isn't reachable from a web app (Shortcut bridge only if asked).

## Open items
1. ~1,445 packets have no brand anywhere.
2. KFC cup sizes not published: "size unknown".
3. Chain menus still to refresh: Domino's, Papa John's, Pizza Hut; Burger King sheet is a picture.
4. Streak counts logged days, not confirmed days.

## Getting data the cloud can't reach
Laptop online with the Claude app: open the chain's site in the built-in browser, download its
nutrition file to Downloads, stage it, read it. Check every row (kcal ≈ kcal/100 g × weight).
