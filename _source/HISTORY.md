# COACH: full history (read only when needed)

Current state and rules live in `COACH_handover.md`. Newest changes first below the old intro.

This chat is for COACH updates only. **The setup and rules are in `CLAUDE.md`** (repo root): the repo is the app, Claude pulls, builds, tests and pushes itself.

**Before building anything, `git pull` and read `git log`.** Muse and other chats can change COACH too. Build on what's live.

## v259 (31 Dec 2026): linking a device is much faster
- Sync downloads 8 files at a time instead of one by one, and keeps what it has if it's interrupted (the widget window looked like a new COACH while it waited).
- Nothing saved changes.

## v258 (31 Dec 2026): iPhone widgets
- Links `#food` `#train` `#weigh` open that screen (new `js/78-widgets.js`).
- After a sync the app writes `widget.json` at the root of `coach-sync` (read-only summary for the widgets; outside `coach/`, never merged back).
- Known: the v257 "client is asked to allow it" test fails on v257 as well as here (trainer held changes); not touched, needs a look.

## v257 (31 Dec 2026): trainer link — changes pop up at once, held changes, undo
- Changes from a trainer (e.g. Muse as "Bruce" for Bailey's mum) open a pop-up the moment they land, on any screen and at open; each can be undone (Undo also sends the trainer an `Undid:` note); "Looks good" clears them. Replaces the card on Today.
- Changes sent while edits are off are held on the server (not refused) and the client is asked "wants to update your log" with Allow / Not now; Allow applies them at once.
- Phone checks every 2.5 s while COACH is in use with a trainer (30 s idle).
- Worker do-4: `held`, `ask`, `applied` list (what landed and when) for the trainer.

## v256 (31 Dec 2026): too little, too much
- He asked: tapping a nutrient inside a body system should say what too little or too much does **to that system**, and why it's bad ("too much sugar, but why is that bad for my digestion?"). And bring outdated sections up to date.
- `76-too-little-too-much.js`: `SYS_EFFECT[system][nutrient] = [too little, too much]`, 112 pairs, each written for its system (sources in the header; a test fails if a pair is missing). `effHTML` is the section on every nutrient's
  page: a scale with your usual (last 14 days) and today on it, one line saying where you are, both sides with yours lit, and chips to see the same nutrient from another part of the body. It replaces "What it does".
- `77-every-nutrient.js` replaces nine builders in `40-reviews.js`. Day, Week and Month wrapped: Eat next, Your body (was two lists of the same twelve systems), Over the limit (with why), Every nutrient (best source shown on what's short). Flat, no boxes in boxes.
- Also flattened: What helps it, Best all-rounders, Signs of running short, What to change.
- Fixed on the way: a nutrient tapped inside Day wrapped opened behind it; `libArt` drawings could lose their shape (shared id); iodine's upper level is now EFSA's 600 µg (was the US 1,100), like the others since v230. Scores don't use it.
- v255 and v256 went out together. Suite `v256`.

## v255 (31 Dec 2026): food stays put, quick trainer changes, meals for Muse
- Reported: food just logged sometimes vanished and came back a few seconds later. Reproduced: for a few seconds after a save GitHub can still answer with the copy from **before** it. That copy lacks the new food,
  so the merge read it as "deleted on the other device". Now every copy this device has moved on from is remembered (`museSyncPast`, sessionStorage, 3 min) and meeting one again is `stale`: wait 3 s and ask again,
  nothing written, no error. The test repo can now lag (`R.lagRefs`); the old version loses food in it.
- Reported: the trainer's "made a change" card came late. It waited for the "applied" call and the 90-day copy, and the phone only asked once a minute. Now: drawn as soon as the food is saved, uploads after,
  asks every 12 s while COACH is in use (60 s left alone), straight away on coming back even if an old question hangs. On other screens a short line says what came in (`ptTell`).
- Meals: server `do-3` takes any usual meal word anywhere (`meal`, `category`, `mealType`...), answers with the meal used, refuses words that aren't meals, new op `meal` moves a food, and `/trainer/view` and `GET /` carry a `guide`.
  `museSyncTidy` does the same for food written into the sync files, and gives food without an id one (same on every device). Suite `v255`.

## v254 (31 Dec 2026): the client's own time zone
- Reported: Muse, as trainer for a client in Australia, was fine in the evening but struggled through the day. Six days of server figures: no errors, no limits near; the traffic is in the client's
  evenings. Two causes: changes only go in while the client's COACH is open (it looked like a failed connection), and nothing told a trainer the client's date (UTC is still yesterday through an Australian morning).
- The phone sends its time zone with every check-in and copy (`tz`). Server `do-2`: `client` in the trainer's answers, `d: "today" | "yesterday"`, `delivered`, `check`, days not begun refused.
- `ptApply`: `entry.time` (their clock) → `eat`; `at` only kept if it falls on that day. Trainer's screen runs on `ptNow()` (the client's day and hour) and shows their clock and when COACH was last open; LIVE = open now.
- `ptPost` gives up after 25 s and `PT.busy` expires: a request frozen by the phone used to stop all later checks until COACH was fully closed. Also checks on `online` and `pageshow`.
- COACH's own days always used the phone's clock; re-checked, nothing to change. Suite `v254`.

## v253 (29 Dec 2026): every week runs off the plan
- He asked for each week to follow the plan, reset on Monday even after a missed session, a "do early" button, a done-for-the-week message with a short review and the next
  session, and planned against actual days and times in Week wrapped. Before, Up next was the routine done longest ago and each week was planned by hand.
- `75-week-plan.js`. `wkRead(mon)` matches the week's plan to the workouts, live: by routine on its day, by routine on any day, then by day. Trained something else on a planned day = a swap (the session whose
  day was used takes the freed day). Missed = still to do until Sunday. `wkUp()` is the one answer to "what's next" (`trNextRt`, launch page, Train, workout wrapped, Muse).
- The usual week: `coachplan:base`, or until he saves one, the last week he planned himself without moved days. `planWeek` falls back to it for this week and later, never for the past. `wkKeep` writes the week down when it begins.
- `planTimeFor` returns null for a day whose session was done early, so the Fuel Gauge, alerts and HQ leave it alone.
- Train: when it's due, Do it early, this week's sessions, the done card. Week wrapped: planned above, trained below, joined by lines. Planner: Every week / Just this week. Suite `v253`.

## v252 (29 Dec 2026): training readiness
- His brief: a gauge that follows digestion over time, keeps fuel and stomach comfort apart, says when to train, and learns from his training reviews.
  On his rated sessions the old gauge sat at 74-91 whatever the energy rating was.
- **Engine** (`73-readiness.js`, sources in its header): meals (food within 25 min) empty by an Elashoff curve whose half time grows with calories, fat and fibre; drinks are separate; sugar, starch
  and wholegrain absorb at different speeds with a cap; stores run over 3 days with training and calories. 5-minute steps, a reading takes a few ms.
  `rdRead` gives the reading and the hours ahead, `rdWindow` the best stretch, `rdSnack` the smallest useful snack, `rdLimit` the biggest limit. The range reruns the food through faster/slower
  stomachs, other starting stores and other tolerances; it narrows with stomach answers.
- **Learning** (`rdLearn`): stomach tolerance and dairy (posterior mean on a grid), fuel vs comfort and stores vs recent carbs (Bayesian line on energy + lifts, allowing for the
  morning check-in). Never stored. A session is scored only with what came before it (`past`), so old scores don't move.
- `fuelModel` keeps its shape and ends in `rdUpgrade`; `opts.v1` = old score, `v2` = new score on any date, `lite` = no range or look-ahead, `free` = today with no session planned.
  Old workouts (before `coachfuel2start`) keep the old gauge. Your formula and COACH suggests score every session with the new model at average settings.
- **Screens** (`74-readiness-ui.js`, `23-readiness.css`): two-arc dial, live Fuel page (redrawn each minute), timeline you can drag, meals digesting, today's carbs, stores, what it's learned,
  stomach question at Finish and on the workout page, alerts say how he'll be at the start. Your formula: "Fat 2 h before" became "Stomach at the start" and "Time since eating".
- Lactose per food comes from published tables by kind of dairy, capped at the label's sugar. Suite `v252`.

## v251 (28 Dec 2026): continue a workout
- He left a packed gym part-way through and wanted to pick the session up later. **Continue** sits on the workout in History (today's, and yesterday's if sets were
  missed) and on its page, until the end of the next day (`trCanContinue`). `72-continue.js`.
- Same id throughout. The running copy has `cont: 1`, `parts` (done ones), `d0`, `why`; sets from before are marked `p: 1`; missed sets are rebuilt from `missed` in the
  routine's order. The saved copy is untouched until Finish, so dropping the part loses nothing (`trDropCont`, or Finish with nothing new ticked).
- Saved as `parts: [{s, e, en?, fuel?}]`; list row `pt`. Time is `trTrainedMs`, never `end - start`.
- **Fuel Gauge per part** (`fwPartGauges`): each start reads its own 4 hours, food eaten in the gap counts for the later part only, a typed pre-workout log stays with part 1.
  The day's Fuelled score and the workout's one figure are the parts' average by minutes (`fuelAvg`). Your formula counts each part; COACH suggests uses the average.
- A part done the next day counts toward that day (training day, water, Fuelled) (`trVisitsOn`).
- Tidied: workout page buttons under the title on a phone; "Next time" lines no longer collide and skip exercises with no target; set rings line up; sheets can't
  slide sideways; browser wallet errors kept out of the fault log. Suite `v251`.

## v250 (27 Dec 2026): mouse wheel, and one morning check-in for both devices
- The computer asked for the check-in again: `lnOpen` drew the morning page from its own copy before any sync, and a sync never redrew it. Now `lnHold` asks the other
  device first (`linkCatchUp`, up to 6 s; only when linked, due and online), `lnSynced` redraws or closes the morning and Eat or Train pages when news lands (`lnSig`), a
  weigh-in that arrived is never overwritten by `lnStart`, and a linked device syncs 0.4 s after opening (was 2 s).
- The wheel only scrolled over the rail: `html` and `body` both had `overflow-x:hidden`, which made `body` a second scroller with no room, and `overscroll-behavior:none` kept the wheel there. `html.pc body{overflow:visible}`. Wheel test in suite `v248` (every screen, a sheet, a page).

## v249 (26 Dec 2026): logo in the browser tab
- `favicon.svg` + `favicon-32.png` (static/), linked in the head; the same mark in the computer rail. Test in suite `v248`.

## v248 (26 Dec 2026): on the computer, linked devices, Logbook
- **Linked devices** (`43b-link.js`, `44-muse-sync.js`): Settings → Sync → Copy key for another device; link card on a new device (`linkCard`, from the welcome
  screen). A blank device takes everything (`blank` in `museSyncRun`) and reloads. Live: `linkPoll` (ref + ETag, 304s are free), `linkSoonMs`. One sync at a time
  across windows (`navigator.locks`). New key `coachdevices`; phone-only `coachmusesync-device`, `coachmusesync-cache-store` (last synced store, for joining).
- **Joining** (`museSyncJoinVal`): three-way, piece by piece, for store items; water adds both changes; ticks follow the side that changed; no-snapshot days are merged.
- **Lighter sync:** days are read from stored text (first pack 1.2 s → 4 ms on real data, same result on 183/183 days), values and hashes kept until they change
  (`MUSE_KEPT`), insights at most every 20 min and never in the first minute.
- **Computer layout** (`71-computer.js`, `css/22-devices.css`, from 1000 px): rail, columns (`PC_COLS`, `pcArrange`; cards are moved, not rebuilt, and put back when
  narrow), sheets centred, pages as a side panel, Find (`palOpen`, Ctrl K), keys (`pcKeys`).
- **Logbook** (`70-year-log.js`): Year, Days, Sessions, Foods. Phone: Insights → Your record → Your year and foods (Year and Foods only; the rest already exists there).
- **Fixed:** USDA replying with a web page (14 faults in the log) is handled and searched again without the filter; brackets in that filter are encoded. A target changed
  elsewhere is used straight away (`loadTargets` after a sync). Glow behind every screen has no hard edges (`closest-side`).
- Tests: suite `v248` (24: two devices against one pretend GitHub, layout, keys, Find, Logbook).

## v247 — Fault log, tests on GitHub, RIR in the next weight, a tidy backend (22 Dec 2026)
Bailey picked ideas 1, 2, 4, 5 of the "professional opinions" list, plus another clean-up.
**Fault log** (`00-faults.js`): `build.py` (`report`) turns each empty `catch(e){}` into `catch(e){fault(e,'file:line')}`, uncaught errors are caught too. Saved in `coachfaults` (synced), at most 60 places, 30 days, no keys or link details, saved at most every 10 minutes. Nothing for Bailey to do or see.
**Found with it, fixed:** `showToast` was called in four places but never written, so "Workout updated", "Times saved", "Routine updated" and "Copied. Paste into…" never appeared; water's workout top-up and the fuel part of the score were asked for before the training keys existed at start-up (keys moved to `01-core`; the early `renderDayViews()` removed).
**Next weight** (`trNextLoad`): one rule for before (`trTarget`) and after (`trTargetFrom`, which used fixed 6 and 12 reps). Uses the program's rep range and RIR (`trPlanOf`): top of the range with the planned reps left = heavier, two steps if 2+ easier (jump ≤ 10%); harder than planned = same weight; short but 2+ easier = heavier. No RIR logged = as before. Weighted bodyweight lifts and assisted ones follow it when the program gives a range.
**GitHub tests** (`.github/workflows/tests.yml`): every push to main builds, checks that index.html is what the source builds, that every name exists (`tests/names.sh`), and runs the test pack (`--retry` gives a failed suite one more go). A failure opens an issue "COACH tests failed"; the next pass closes it.
**Tidy:** unused functions, unreachable code, unused variables and 32 dead style rules removed.
Test: suite v247.

## v246 — All nine ideas, and a lighter app (22 Dec 2026)
Bailey: "add all of these and continue to make things better and faster and cleaner in the backend and front end".
**Screens** (`68-next.js`, `69-focus.js`, `css/21-next.css`): (1) clean-up: `--body` was used in many rules but never defined, now it is; every control uses Manrope/Sora; card gaps, dashed legends, food-log borders, Update button on wrapped pages, "3 ×" with no reps; (2) day line under the macros (`dayLineHTML`, split from the last 14 logged days `nxShares`); (3) an open today shows "points so far", neutral breakdown, body rings judged against the share of calories eaten (`dayOpen`, `dayShare`, `fairCol`); finished and past days are scored exactly as before; (4) Week: `weekStory` + `weekBalance`; the old second chart, stats strip, weight trend and target cards stay in the page but hidden, the burn card opens from "How it's worked out, and goal date"; (5) Insights: `insightsTop` 12-week strip, Food library and Export at the bottom; (6) `muFig`/`muGlyph` draw the muscles a session or lift works, also the fallback when a lift has no photo; (7) Focus mode: `FOCUS`, uses the list's own functions (`trToggleSet`, `trRest*`, `trSaveActive`), keeps the screen awake, remembered in `coachtrain:prefs.focus`; (8) block map: six weeks from the program's first session, tap the week to correct it (`coachtrain:prefs.blockMon`); (9) usual meals (`nxUsuals`: same foods 3+ times in 21 days), logged through `addEntry`.
**Faster:** Today is drawn once at start-up instead of twice (`STARTING`, `98-first-draw.js`, was 67); Insights after a save about 45% quicker (`systemSpecs` and `normalise` remember their last answers, verdicts and hydration read days without copying them, `loadEntriesRO`); several foods added together draw once (`ADD_BATCH`); a ticked set no longer rebuilds with the page animation, and in Focus the list isn't rebuilt at all.
**Lighter:** `build.py` leaves whole-line comments and two unused fonts out of the built page (2.83 → 2.40 MB; the code itself was checked token for token). `ship.sh` keeps only the food files the current and previous version use. Old demo mock files removed; `demo/make_demo.py` is the one builder.
Test: suite v246.

## v245 — Today is right from the first second (22 Dec 2026)
`67-v245.js`: Today is redrawn once after every part has attached (the first draw missed the Fuel Gauge, COACH suggests and the carbs & fat part of the score, so Home could say 44 while the breakdown said 37). `trRenameGyms`: the v244 preacher curl rename now also moves the per-gym bests in `coachtrain:gyms` (marker `gyms` inside `coachtrainrenamed`). The v244 Smith machine lifts are equipment "Machine", so the Machine filter finds them. Test: suite v245. `demo/next.js` + `next.css`: nine numbered design ideas for the COACH designs page (demo only, not in the app).

## v244 — More variants + Preacher Curl (EZ Bar) (21 Dec 2026)
62 equipment variants added to EXERCISES.json (EZ bar, cable, dumbbell, Smith machine, machine versions of common lifts, weighted pull/chin/dip). `66-v244.js`: one-time rename map `TR_RENAMES` (Preacher Curl (Barbell) → (EZ Bar)) over workouts, index, routines, archive, active workout, log-as choices; marker `coachtrainrenamed`. Names only; sets untouched. Test: suite v240.

## v243 — RIR on every exercise (21 Dec 2026)
`trHasRir`: every weight/reps exercise (not just program ones) has an RIR box per working set. Not on warm-ups, ticks, timed or cardio. Test: suite v240.

## v242 — Log any exercise your way (21 Dec 2026)
Exercise ⋯ menu → "Log as": One tick / Tick each set / Reps and weight (`trSetMode`, `trMode`). Remembered per exercise in `coachtrainlogas`. Defaults: stretches and warm-ups = 3 sets, each just a tick. Test: suite v240.

## v241 — Warm-up sets are tick-only (21 Dec 2026)
`trTickOnly(e)`: warm-up items that are not stretches keep their sets, but each set row is just a tick (no kg or reps boxes). Stretches stay one tick (v240). Test: suite v240.

## v240 — Check-only exercises (21 Dec 2026)
Stretches, mobility and circles (`trLib` rule: name has stretch / circles / child's pose) get type `k`: one tick, no sets, kg, reps, time or rest timer. They don't count as sets in the session total. Routine/program warm-ups start with one tick. Old workouts with reps still display ('Done'). Test: suite v240.

## v239 — Planned days on Eat or Train (21 Dec 2026)
The week squares on the Train card: a day with a session planned in Week Lock is filled like a done day and has a white outline (`.lc-week i.plan`). Test: suite v239.

## v238 (21 Dec 2026): finishing a workout now keeps each set's RIR and the warm-up flag (v236-237 dropped them on save)

## v237 (21 Dec 2026): RIR box shows "–" until typed (it never fills itself in)

## v236 (21 Dec 2026): RIR per set, Copy for sheet fixed for all four sessions + notes + History
- Live workout: program exercises (they carry `rir`) get an RIR box on every working set (none on warm-ups). Saved as `rir` (0-10) on the set inside the workout entry. Shown in History ("2 RIR") and editable in Edit workout.
- Copy for the sheet: now fills load, reps AND RIR (L to AC). Rows follow the sheet's exercise order, not the order done. Exercise notes are a second tap (paste at AF), because his AD/AE avg-RIR and volume columns are locked and a single paste across them is refused.
- History: "Copy for sheet" button at the top of any finished Upper 1 / Lower 1 / Upper 2 / Lower 2 workout (two taps if it has notes).
- Checked by pasting into Bailey's sandbox copy on all four tabs: every cell matched, his formulas untouched, nothing else changed.

## v235 (21 Dec 2026): tidier session picker on Plan your week (spacing only)

## v234 (21 Dec 2026): plan week = his four sessions, Copy for sheet
- Plan your week: each planned day has a Session picker (Upper 1, Lower 1, Upper 2, Lower 2). Turning a day on picks the next unused session. A week that doesn't have exactly the four sessions once each shows "Needs fixing" (in the editor and on the Train week card). Nothing is ever changed for him. Old plans without sessions are left as saved.
- New optional `rt` per week in `coachplan:weeks`: {"YYYY-MM-DD": routine id}. The HQ file `coach-plan.json` gets an extra `sessions` map (date: name) per week; existing fields unchanged.
- "Goblet SS" renamed to "Goblet Split Squat" (library, his saved routine; old name kept as a search alias; finished workouts keep the old name).
- Workout wrapped: "Copy for the sheet" card for the four program workouts. Copies load and reps for sets 1-6 per exercise as tab-separated text to paste at L32 (week 1) / L53 (week 2) ... on the matching session tab. RIR is left empty. Warm-ups left out. Nothing saved.

## v233 — Tidy (21 Dec 2026)
The warm-up circuit's note sits on its own line under the heading (it ran into the title). Nothing else changed.

## v232 — Coach's program (21 Dec 2026)
1. Bailey's trainer's Block 1 (Google Sheet) is now the routine list: Upper 1, Lower 1, Upper 2, Lower 2 (`64-program-v232.js`), each with its warm-up circuit (3 items, no rest) and 3 working sets at 1 RIR with his reps, tempo and rest.
2. Routine exercises can carry `reps`, `rir`, `tempo`, `wu` (all optional). Shown on the routine page ("Warm-up circuit" / "Working sets") and under each exercise in the live workout; warm-up items start as W sets and don't count as working sets in the routine score.
3. `trTarget(name, sets, prog)` uses the program's rep range (8–12, 10–12, 5, 15–20, 8–10, 8–15) for the weight suggestion and "add weight at the top" rule; routines without one still use 8–12.
4. One-time switch: the old routines are copied to `coachtrain:routines-archive`; `coachtrain:program1` marks it done. Finished workouts untouched.
5. 26 library rows added under his own names (images and strength standards copied from the nearest existing exercise). Rest choices in the routine editor now 1:00, 1:30, 2:00, 2:30, 3:00, 4:00.
6. New test suite `v232`.

## v231 — The big build (20 Dec 2026)
1. Clean code: removed bcBackFX/bcGlowFX, the old `.bc-*` stage CSS, and dead `exToast`, `sfxBell`, `sfxDrop`, `wpBottle`, `trWeekSets`. `TARGETS_CHANGED = false` in tests.
2. One look (`css/19-one-look.css`): same radii for cards (22), sheets (28), buttons (18); same grab handle and sheet titles.
3. Faster first visits: `libPool` builds in slices (`libPoolStep`); Insights/Library prebuilt after Today shows.
4. Faster to Today: only 14 days of verdicts run behind the splash; food tables, search names, rest of the history run after Today is on screen. Boot test limit 3 s.
5. Times on food: shown on each entry (`entTime`, `eat` then `at`). No new field was needed (they existed since v137/v214).
6. Custom charts (`63-v231.js`, `chSeries`/`chMount`): any nutrient, 4/12/52 weeks, target line; in Insights and from a nutrient page. Days with nothing logged are left out, not drawn as zero.
7. Fill my gaps (`fgGaps`/`fgPick`) in Day wrapped: 2–3 everyday foods from the tables; skips amino acids, never suggests a mega-dose or salted/pickled/dried foods.
8. Morning check-in (`coachcheckin`): sleep, energy, mood, soreness; sleep chart + energy link in Insights.
9. Quick text logging (`qtParse`, `qtMatch`): "2 eggs, toast and a coffee" → confirm list → Add. Nothing is added before the confirm.
Tests: suite `v231`.

## v230 — Nutrient targets reviewed (19 Dec 2026)
Bailey: male, 22, 186 cm, 78.5 kg, building, 3,250 kcal. Each target in MICROS checked against the newest major
review (EFSA 2013-2023, SACN, WHO 2023); changed where a newer or better-fitting figure exists:
- Fibre 35 g flat (Bailey's call; was 14 g/1000 kcal = 46 g). Female 30 g (UK).
- Trans fat: under 1% of energy (WHO), was flat 5 g. MUFA 12% / PUFA 6% of energy (UK DRVs), were flat 60/20 g.
- Cholesterol: still shown, no longer judged (`info`): no UK cap; US dropped 300 mg in 2015.
- Potassium 3,500 mg (UK/EFSA). Selenium 70 ug (EFSA), UL 255. Copper 1.6 mg (EFSA), UL 5. Vitamin E 13 mg (EFSA)
  + the PUFA rule, UL 300. B6 1.7 mg (EFSA), UL 12.5 (EFSA 2023). B12 4 ug (EFSA). Choline 400 mg (EFSA). Iron UL 40.
- Kept: protein/carbs/fat targets (protein ~1.95 g/kg is in the 1.6-2.2 range), sodium 2,300 mg (+20% on training
  days), calcium 1,000 mg (EFSA for 18-24), magnesium 400, zinc 11, iodine 150, vitamin D 15 ug, C 90, A 900, K 120,
  folate 400, B1/B3 per 1000 kcal, omega-3 1.6 g, EPA+DHA 450 mg, amino acids per kg.
- Test in suite v228. Past day scores move by up to 1 point (compat test: `TARGETS_CHANGED = true` in this build;
  set it back to false next build).

## v229 — New body stages live (19 Dec 2026)
- Bailey approved the mocks. `61-stages.js` + `css/16-stages.css` moved in from `_source/pending/`. bcBuild draws the
  figure with `bcFigSVG` (same function as the COACH designs page); the goal dots are `bcGoalDots`. The old
  bcBackFX/bcGlowFX (aura, sweep, bubbles, rays, orbit sparks) are no longer used. Glass / Lit / Charged / Radiant
  as described under v228. v165 tests updated to the new elements; new check in suite v228.
- `61-stages.js` sits BEFORE `42e-body-card.js` in parts.txt: 42e draws the card as soon as it loads, and the
  stage colours (`BC_GOAL_COL`) must exist by then (caught by the v137 "opens on the chosen view" test).

## v228 — Food that stays logged, a calmer opening, plain foods known by what they are (19 Dec 2026)
- **Food lost when the phone locked straight after adding.** The Add button closed the sheet the moment it was tapped,
  while the write was still on its way into the store; iOS freezes the app at once on lock.
  - Store writes ask for `durability: 'strict'` (disk before "done"); older phones ignore it (`51-store-loader`).
  - Add button (`60-add-confirm.js`, `addButtonSettle`): "Saving" with a ring until `CS.whenSaved()` resolves (min
    .38 s), then "Added" with a tick, then the sheet closes. Over 4 s: closes and the pill carries on.
  - Every other way of adding (`addEntry` → `addSaveWatch`) shows a top pill: Saving → Saved. Slow saves logged as
    `add-slow` in coachdiag.
  - The sync that runs when the app is put away now waits (≤1.5 s) for the store to finish first.
  - Diag on his phone showed occasional write-failed/store-ok pairs and journal entries recovered at open; no
    add-restored. Watch `add-slow` from here.
- **Loading screen** (`50-page.html`): the ring around the C no longer spins then jumps. `bootProgress` only sets
  the real progress (0.1 open → 0.22 drawing → 0.3–0.96 warm-up); an rAF loop eases the ring towards it, never
  backwards, with a slow creep. When ready it runs to full, glows once (.3 s), then lifts away (.62 s). A small
  bright head rides the end of the ring. No CSS transition on `--p` (it was being retargeted while the main thread
  worked, so it stuttered).
- **Screen changes a touch slower and softer:** .40 s screen fade, sheets .46 s, pages .44 s.
- **Plain foods whatever the brand** (`62-typical-foods.js`): second pass after the strict gfMatch for single-
  ingredient packets: name minus brand/describing words is 1–3 words and names nothing made (`TY_MADE`); a table
  food with the same words (synonyms: flaxseed=linseed…), same cooking (`TY_COOK`; baked beans ≠ green beans,
  cooked ≠ raw chicken), no fortified/flavoured/with rows (`TY_TABLE_NO`); kcal, protein, fat agree (carbs only
  under 15 g fat). Colours count except on nuts/seeds. Audit over the 33,656 packets: strict 8,666 → 9,117 filled;
  450 typical matches checked by eye in samples.
- **Food cards → Food library:** the portion sheet and a logged food's page get a "Food library" card under the
  good-for chips (`renderFoodSystems` wrapped, `libEntryFor`). Opens the food's library page on top (the library
  sheets are moved to the end of the page on first use).
- **Body stages redesign** drafted in `_source/pending/` (61-stages.js, 16-stages.css) and shown on COACH designs;
  not in the app until Bailey approves. Glass / Lit / Charged / Radiant: a light per goal rising up both edges,
  spine pulse, floor ripples, gold liquid with shimmer, orbit ring behind and in front, halo, shockwave on landing.
  Drops the drop-shadow filters on the liquid (redrawn every frame).
- Tests: suite v228 (7 checks).

## v227 — Train cards invisible after v226 (19 Dec 2026)
- Bailey at the gym: no "Up next" on Train. The Train cards (`.tx-rise`) start at opacity 0 and fade in with their own
  animation; v226's `html.c2 .view-in > *{animation:none}` (trShow adds `view-in`) switched it off, so they stayed
  see-through. Fix: under COACH 2, `.tx-rise` shows as it is (the screen fade covers it). Test in suite v226.
  Workaround given meanwhile: iOS Reduce Motion (the reduced-motion rule forces them visible).

## v226 — Lighter and smoother (18 Dec 2026)
Measured at phone speed (4x CPU slow-down, 3 months of data) before and after.
- **No rebuild when nothing changed** (`59-smooth.js`): every `CS.setItem/removeItem` moves `writeEpoch`; renderDay /
  renderWeek / renderDataView are wrapped to remember when they drew (`VIEW_DRAWN`); `switchView` skips the rebuild
  when nothing was saved since, same day, under 60 s (`viewFresh`). Tab-switch script time ~58 ms -> ~12 ms.
- **Body card:** Live and Cockpit slides built only when shown or next to the shown one (`bc.stale`, `dvEnsure`
  in dvGo); the animation loop and the figure's CSS animations pause while the card is off screen (`bc.onScreen`,
  `.ring-card.c2-off`).
- **Motion** (`css/14-smooth.css`): one screen change (fade + 8 px rise, .32 s) instead of a scaled .55 s fade plus a
  staggered rise of every card (~0.8 s); the classic `view-in` forced reflow skipped under COACH 2; sheets .42 s,
  pages .40 s (were .50/.48).
- **Background glow** (`.app-amb`, morning page `.ln-bg`): no 70 px live blur, no drift: the phone was re-blurring
  the whole background every frame, and the frosted bars over it too. Same gradients, painted once.
- Tap sound's noise buffer built while idle 5 s after opening (was on the first tap, ~30 ms+).
- **Library tiles:** the A-Z/search row style stretched the nutrient tile into a bar with its letter at the left;
  tiles are now always centred squares (`span.lib-tile.lib-tile`).
- Tests: suite `v226` (5).

## v225 — Food library on Today (18 Dec 2026)
- "Your body today" heading gets a **Library** link (`#lib-home-link`).
- Under the body rings, a **nutrient spotlight** card (`#lib-spot`, `libSpotPick` / `libSpotFoods` / `libSpotRender` in
  57-food-library.js): the nutrient you're shortest on so far that day (% of your target, a small ring), or a nutrient of
  the day when nothing is measured yet / all covered. Never a limit nutrient. Three foods that give the most in a normal
  portion (from the 60 richest per 100 g, one per food), with photos; UV-grown mushrooms labelled. Tap a food → its
  card; "Every food for …" → that nutrient's page, amount set to Portion. Built when the app is idle, then follows the day.
- Tests: v221 suite + 1 check.

## v224 — Food library photo titles (18 Dec 2026)
- Live check found 3 of 172 photo titles with no Wikipedia picture (Clam, Sardines as food, Asparagus). Now Clams casino,
  Sardine (sardines + pilchards), Asparagus as food. No data changes.

## v223 — Trainer: "Ask to connect again" (18 Dec 2026)
- After v222 the live server passed a full check, but Bruce (mum's trainer) still couldn't connect: the old KV bug had
  already dropped his connection, and the move carried that state over. The trainer's "Not connected" screen now has
  **Ask to connect again** (same trainer key, re-sends `/trainer/request`); the client taps Allow on Today/Settings.
  Clearer wording on that screen.
- `share-worker/probe.mjs` + `photo-titles.json`: run by the jot workflow after every deploy. Full connect/allow/view/
  change/stop with throwaway keys, plus a check that every Food library photo title has a Wikipedia picture.
  Results in jot `coach-share-status.txt`.

## v222 — Trainer sharing fixed; skip a day (18 Dec 2026)
- **Why sharing misbehaved** (reported from Bailey's mum's COACH with Muse as trainer "Bruce"): the share worker kept
  everything in Workers KV, which can serve a copy up to ~60 s old and different copies in different places, and every
  write was read-edit-write of a whole record. So: trainer changes sent close together overwrote each other (lost food),
  `/client/applied` could wipe a just-added change, the trainer could read an old `c:` record with no trainer ("Not
  connected — your client declined…"), and a `/trainer/request` on that old copy really did wipe the connection.
- **Server:** `share-worker/worker.js` is now a Worker + Durable Object `Room` (one per code, SQLite-backed, free plan),
  `wrangler.toml` adds the `ROOM` binding + migration `v1`. Same paths and answers. One-time copy of each code's KV
  records into its Room, then those KV keys are deleted. New: `cid` de-duplication (`done` list), `/trainer/request`
  never moves an existing request, `seen` (client's last check-in) on `/client/state`+`/client/snapshot`, returned to the
  trainer. Tests: `ptWorker()` in tests/run.js loads the real worker with a stub `cloudflare:workers` and pretend Rooms.
- **Phone (48-pt.js):** `ptMeal` maps meal names into MEALS (unknown → by time sent); `ptApply` remembers applied ids/cids
  (`coachpt:applied`) and no longer marks a change done when it failed to save (3 tries); `ptFixMeals` one-off repair
  (`coachpt:mealfix`) of trainer foods saved with a non-COACH meal (they showed in no meal on Today); checks in every
  minute while changes are on; trainer: every change gets a `cid`, sees "last opened …", sees skipped days.
- **Skip a day** (`58-skip-day.js`, `css/13-skip.css`, rules in 27-burn-engine): `coachskipdays` list; `isDaySkipped`
  (true only if the day has no food), `setDaySkipped`, `isDayResolved` (= complete or skipped). Day screen: "Not logging
  this day?" under an empty day → confirm → "Day skipped · Undo" (slide-to-finish hidden). Morning page: "Skip yesterday".
  Effects: streak passes over it; weekly review trigger / target check (`reviewableWeek`, `weekEndReview`, adaptive
  `state:'yesterday'`, `burnAnchor`) treat it as settled; weekly budget leaves it out (and from days left);
  `summariseRange` counts `skippedDays` and marks the day `skipped` in `days` ("confirmed 5 of 6 days (1 skipped)");
  week screen hit count, Insights hydration averages leave it out; calendars (day-end, review) and the Today date row
  show it striped. Skipping a Sunday today opens the weekly review.
- Tests: suite `v222` (14) + the `pt` suite now runs against the Durable Object server.

## v221 — Food library (17 Dec 2026)
- New `js/57-food-library.js` + `css/12-library.css`; four stacked pages in `50-page.html` (`lib-backdrop`, `libsys-backdrop`,
  `libnut-backdrop`, `libfood-backdrop`), placed before `portion-backdrop` so Add to today opens on top.
- **Home:** photo mosaic hero, sticky search, Fuel (8 macros), the 12 body systems as cards (their own drawings, `libArt`),
  every nutrient A to Z. Way in: Insights card (`#lib-entry`) and "Every food for this system" on each body-system page (`#sysd-lib`).
- **Nutrient tiles:** minerals as periodic-table squares (symbol + element number), vitamins as capsules, colour by kind.
- **A system:** foods that feed it most in a normal portion (`libSysBest`: each nutrient counts up to a full day, 2+ hits needed),
  each nutrient with what it does there and its top 3 foods, the system's tips.
- **A nutrient:** your target / upper limit, what it does in each system, a top-3 podium, then every food ranked (`libRank`),
  30 at a time. Amount bar: 1 g, 10 g, 100 g, 1 kg, Portion (`realisticPortion`, re-ranks by portion), Custom (g or kg).
  Filters by food group plus "Foods I eat" (from `eatenHistory`). Bars are relative to the top food; % of your day;
  "Over the safe upper limit" past the UL (vitamin A only for animal foods: the UL is for retinol, not beta-carotene).
  Omega-3 and EPA + DHA link to each other (the tables file oily fish's omega-3 under EPA + DHA).
- **A food:** photo hero, the same amount bar, kcal/protein/carbs/fat, normal portion, Good for (systemStrength), every
  nutrient by % of your day, limits separately, Add to today (opens the portion sheet at the chosen amount).
- **Data rules:** only table figures; blanks stay blanks. Pool ~20,000 foods (`libPool`): COACH list first, then UK, AU, USDA.
  Always out: chain items (`BRANDS`), US capitals brands, baby food, nutrition bars, supplements, game/Alaska Native foods, raw meat.
  Good nutrients also leave out herbs/spices, condiments, powders, dried/fortified/flour products (dried fruit stays), mixed
  dishes (`LIB_NOTFOOD`, `LIB_MIXED`, `LIB_CONC`). Limits (salt, sugar, sat fat…) list everything. Near-duplicates collapse
  (`libDedupe`: a name whose words sit inside one already listed).
- **Photos:** a hand-picked Wikipedia article per food word (`LIB_PHOTO`, longest match first, so liver = the dish, salmon = the
  fillet); exact title first, then Wikipedia search. Cached in `coachthumbs` as `wk:<title>`. No match = drawn tile with the
  food's emoji (`LIB_EMO`) on its group colour.
- Saved: `coachlib:amount` (synced; in SCORE_NEUTRAL_RE). Tests: suite `v221` (10).

## v220 — COACH suggests: clearer wording, page stays put (17 Dec 2026)
- Every line in COACH suggests rewritten in plain sentences. Session links now each say their own phrase
  (`CS_NUM[].say`, `csSay`, `csSayHTML`): "Better after at least 60 g of carbs in the 4 hours before",
  "Better when you train in the morning". Fixed "2 days+ days of rest", "1.5 g/kg+", "4 h", "avg vs", "(yet)", "4.0 of 4.0".
- Habit cards: stat says what it counts ("Short on 7 of 14 days"), sub-line "a day on average · target 170 g".
- Targets: calorie, protein, carbs and water reasons reworded; sources named plainly.
- The page behind no longer scrolls while COACH suggests (or any Day wrapped breakdown) is open: `#db-bd.on` joins
  `syncScrollLock`, drags on the dimmed area are stopped, pull-to-refresh is blocked while it's open.
- Muse insights links also carry `says` (the full sentence). No new saved data.
- Tests: v220 wording + scroll pin (in the v219 suite).

## v219 — COACH suggests
- New `js/56-coach-suggests.js`. One place where COACH coaches across every measure. Asks, never moves anything itself; Accept or Not now quiets that item for 7 days.
- **Targets to review:** calories (the existing weight-trend engine, `adaptSuggestion`), protein (outside 1.6–2.2 g/kg → 1.8 or 2.2 g/kg; carbs move to keep calories; Morton 2018, ISSN 2017), carbs for training (2.75+ sessions/week on under 4 g/kg → fat down to max(0.8 g/kg, 25% of kcal), the rest to carbs; ACSM/AND/DC 2016), water (a hand-set target 500 ml+ under 35 ml/kg → back to following weight).
- **Habits to tighten** (last 14 eaten days, 7+ needed): fat over 110% on half the days (with the top 3 sources), protein under 85% on half (with protein-rich foods you already eat), carbs under 80% on most gym days, water under 75% on half, planned sessions missed (or every one hit 3+ weeks → one more?). "See yesterday's breakdown" opens the v217 sheet; "Plan next week" opens Week Lock.
- **What fuels your best sessions** (replaces Your formula's card, page and pre-lift tip; `fuelFormula` stays for older exports): each finished session with food logged around it gets a performance score = median of each lift's best set vs that lift's best in the 60 days before (est. max for loaded lifts, reps for bodyweight/assisted); falls back to the energy rating until 12 sessions have strength. Compared on: Fuel Gauge, carbs 4 h before, fat 2 h before (same day); carbs per kg the day before and 2 days before, protein and water the day before, calories over the 3 days before (the body lags); rest days; time of day; and kinds of food (starchy carbs, quick sugars, fruit, a fatty meal, dairy, a protein shake, fast food, caffeine) in the 4 h before and the evening before. Middle-value split (ties handled), 5+ sessions each side, Cohen's d with a noise floor (2% strength / 0.4 energy): strong = d ≥ 0.8 with 8+ each side, likely = d ≥ 0.5. Shown with a with/without bar pair and the difference; smaller ones listed as "too small to call".
- **Where:** slim Home row (only when something needs a decision), the sheet (summary tiles, targets, habits, sessions, accepted changes, How COACH decides), Train insights card, Week wrapped card, trainer view (`coachSuggests`), Muse insights (`coachSuggests`).
- New saved keys (sync automatically): `coachcs:snooze` {key: until date}, `coachcs:log` (accepted changes, newest first, 40 max).
- Tests: suite `v219` (6); v180 and v200 checks moved to the new card.

## v218 — No more "undefined" notification
- sw.js had two push handlers: an old weigh-in one and the v205 fuel one. Every push ran both, and the old one showed `undefined` (the reminder helper's message carries only an id, no title) just before the real one.
- Now one handler: a push with its own title (and no id) shows that; everything else is a fuel/get-ready reminder read from the coach-rem cache, as before.
- Test: v218 check in suite `v214`.

## v217 — Day wrapped: tap any number for what made it
- In Day wrapped, every bar in The numbers (Calories, Protein, Hydration, Food quality, Carbs, Fat) and every line of "How the N was made" is tappable (› on each; "tap any line" hint).
- Calories / Protein / Carbs / Fat open a sheet: total vs target with a target marker and verdict (on target / N over / N short), "your top 3 gave N%" line, a By meal strip with % per meal, then every item logged, biggest first, with brand · meal · time eaten, amount, share % and a bar. Fat tags items that are mostly fat; protein tags protein-rich ones.
- Hydration: water logged plus each drink, in ml and share. Food quality: each meal's plate score, how much of the day it counted for, which meal cost the most points, and each item's own score ("no label" when it can't be scored).
- Score lines: Carbs & fat shows its score with both sides and opens either list; Fuelled opens the Fuel page; Body systems opens the score sheet.
- Fat over now reads against the target itself on the card too (e.g. 49 g over 85 g), same as the sheet.
- Read-only, nothing stored. New `js/55-day-breakdown.js`; styles in `css/11-search-v212.css`. Test: v217 check in suite `v202`.

## v216 — Fuel Gauge on every workout, nothing missed, slim Home card
- **History:** every finished workout's review (history and Workout wrapped) has a live Fuel Gauge card: dial + word + one line, Stores / Top-up / Light bars, the food in the 4 h before and earlier (your stores) with times and what each added. Tap a food to open it on its day at the Eaten card and fix the time; the workout updates straight away. Hidden when that day and the day before have no food logged (so old Hevy imports don't show a misleading "Running low").
- **Recalibration, every path:** a write to any day's food or any workout (food sheet, drag between meals, sync from Muse or another phone, backup restore, food recovered by the ledger, Hevy import, editing a workout's times or sets) queues that day and the next; the saved automatic pre-gym food (`w.fuel`, `auto: 1`) is re-worked 0.4 s later, never mid-sync, and only written when it actually changed. Plus one full check every time the app opens. Hand-entered pre-gym food is never touched; a workout with no food near it gets nothing written.
- **The gauge score is never saved on a workout** (it depends on bodyweight, which changes) — it is worked out live wherever it shows: history, Workout wrapped, the trainer's view (now shows "Fuel Gauge: N / 100" per workout) and Muse insights (`workoutFuel`: last 20 workouts with gauge, word, carbs 4 h before, fat 2 h before).
- **Home:** the Fuel Gauge card is now a slim row: small score ring, "Fuel Gauge · Gym at 17:00", the word and one short line, chevron. Tomorrow's tank the same. Tap for the full Fuel page.
- Tests: 2 new in suite `v214`; v173 and v205 checks updated for the new card and the history gauge.

## v215 — The meal follows the time
- Setting when a food was had (Eaten card) to a time its meal doesn't cover moves it to Snack: e.g. a breakfast shake set to "After gym · 18:15" becomes a Snack. Windows are COACH's own meal-guess hours with 30 min slack: Breakfast 04:00–11:30, Lunch 10:30–15:30, Dinner 16:30–01:00, Snack any time.
- A time that still fits keeps the meal (dinner after the gym at 19:00 stays Dinner).
- The original meal is kept in `mealWas`; "When logged" (or a time that fits it again) puts it back. The card says "Moved from Breakfast to Snack to match the time"; the toast says it too.
- Test: v215 check in suite `v214`.

## v214 — When you actually had it (everything recalibrates)
- Food sheet: new **Eaten** card. Time it counts as eaten (big), what that means for the day's workout ("Counts as fuel for your workout" / "towards your stores" / "After your workout: counts for recovery, not the Fuel Gauge"), and chips: When logged · HH:MM, Just now (today), Before gym (start − 30 min), After gym (end + 10 min), Pick time. Sets the entry's `eat` (ms); When logged clears it.
- Moving food to another meal (drag or the edit sheet) shows a toast: "Moved to Dinner. Had it at a different time?" with Set time, which opens the food on its Eaten card.
- Any change to a day's food re-works the automatic pre-gym food saved on that day's finished workouts and the next day's (`w.fuel` with `auto: 1`), so the workout review, history, the trainer and Muse match the gauge. Pre-gym food typed in by hand is never touched.
- Already live before and now fed by the right time: Fuel Gauge, the day score's fuel part, Carbs & fat timing, Tomorrow's tank, Your formula.
- New file `js/54-eaten-when.js`; styles in `css/11-search-v212.css`. Tests: suite `v214` (4).

## v213 — Average stage in the lift ranks
- Ranks now have 7 stages: Rookie (weak), Apprentice (well below average), Contender (below average), **Solid (average, new)**, Strong (above average), Beast (well above), Champion.
- Before, Strength Level's middle line (the average lifter, stronger than 50%) was the step straight into "Above average", so no lift could be average.
- Average = the band around that line: from halfway between the 20% and 50% lines to halfway between the 50% and 80% lines (~35th–65th percentile). Those two edges are worked out between Strength Level's lines (straight line, same way the "stronger than ~X%" figure is), so they show with ≈. "The lines for you" also shows the average lifter's own figure inside the Average band, and highlights your stage.
- Strong now starts at the ~65% edge (was 50%). Beast and Champion lines unchanged. Muscle map bands match: Below average <35%, Average 35–65%, Strong 65–95%, Champion 95%+.
- `trLines()` returns `t` (where each rank starts) alongside `v` (Strength Level's five lines). Nothing saved changes; ranks are worked out live.
- Test: v213 check in v144 suite.

## v212 — Clean food names, brand underneath, smarter search
- **Names:** every chain item shows as the product, with the brand and the size/milk/crust on the line under it ("Rocket Fuel" / "Fuel Juice Bars · Small 450 ml", "Latte" / "Costa · Medium · Oat milk"). Done in `splitName()` (now returns `variant`) + new `brandLine()`, so search, the food log, recents, history, the portion sheet and the food sheet all match. Plain foods ("Chicken breast, cooked") and brand-is-the-product names ("Mars bar") stay whole. "Pizza Hut Pizza Hut …" no longer says the brand twice.
- **Stored names are not changed** — display only, so saved entries, labels, overrides and Muse sync are untouched.
- **Search rows redesigned:** monogram tile in the chain's own colour (or a kind icon for plain foods), product / brand · size / serving, calories with their unit, score ring. Tick badge = you eat this, gold = saved by you. Duplicate rows (same brand, name and calories) show once; one product in several sizes is grouped smallest → largest.
- **Smarter search:** nicknames (maccies/maccas/mcds, sbux/starbs, spoons, timmies, cafe nero, krispy cream, dominoes), "pizza express" now finds PizzaExpress (stored as one word), typed shorthand (oj, hot choc, cuppa, coca cola, brekky), and same-thing spellings (donut/doughnut, frappe/frappuccino, coke/cola, nuggets/McNuggets, burger/cheeseburger, shake/milkshake, tea/chai). Typed side only; `normalise()` untouched.
- Chains added to the brand lists: PizzaExpress, Caffè Nero, Krispy Kreme, Fuel Juice Bars, Boost Juice, Joe & The Juice, Bundaberg.
- Tests: 2 new v212 checks in `chains`.

## v211 — Juice bars (Fuel first) + food data sweep
- **Fuel Juice Bars:** 62 drinks (31 drinks × small 450 ml / large 700 ml) from fueljuicebars.com's own drink pages, with sugar, sat fat, fibre and salt. Sizes from their nutrition booklet. Their site labels kcal and kJ the wrong way round; the per-100 g kcal was checked against the macros. Green Machine left out: its own figures don't add up.
- **Boost Juice UK:** 42 drinks (regular 18 oz / small 12 oz) from boostjuicebars.co.uk drink pages. Salt left blank (their sodium units are wrong). Watermelon Crush and Wild Berry Juice left out: figures don't add up.
- **Joe & The Juice:** skipped, UK only publishes calories.
- Both brands added to the chain lists (no barcode lookups, not used as food ideas).
- **Sweep of all ~8,000 foods** (run through the real app): no duplicates, no negatives. Fixed 5 rows whose own figures contradicted each other: Nando's Strawberry Sunset and Savanna Beach carbs were 0 under 36–38 g sugar (carbs set to the published sugars, a floor); PizzaExpress Snowball Sharer GF and Caffè Nero Synerchi Brain Boost shot sugar per 100 g recalculated from their own per-serving figure; Subway Halal Rotisserie chicken's 19.7 g sugar with 0.2 g carbs blanked.
- Gaps left on purpose (the chain doesn't publish it): fibre for Pizza Hut, Greggs, KFC, Costa drinks; sat fat for Caffè Nero. 230 basic foods log by weight (no portion size) — no reliable source to add one.
- Pizza Hut's Nov 2026 sheet was read but its product names can't be tied to rows safely across page breaks; not refreshed.
- Sources and dates in `import/chains/README.md`, rows in `import/chains/fuel.json` and `boost.json`.

## v210 — Carbs and fat in The numbers; how the day score is made
- Day wrapped "The numbers" now has Carbs (of target, shows grams short under 90%) and Fat (of target, shows grams over above 110%).
- Week/Month wrapped "The numbers · daily average" gets the same two bars.
- Day wrapped has a new "How the N was made" list: every score part with its points, e.g. Carbs & fat 10/16. Points use the real shares, so they add up to the score (an unmeasured part's points are spread over the rest; the note says so, and says when the score is capped).
- Day score sheet (tap the score) now shows the same real shares ("of 16", not the base 15) and says "not yet" for unmeasured parts.
- No data change. Test: v210 Day wrapped check in the v202 suite.

## What COACH is
My own calorie, nutrition, hydration **and training** tracker, for personal use only (not a product). It's a PWA that runs from my iPhone home screen. All data lives on the phone, with a daily automatic backup to a private gist on my GitHub. **Everything syncs with Muse** through a private repo (see v146).

Current version: **v209**.

## Where it's hosted (changed in v142)
- **GitHub Pages**, not Netlify. Repo **`COACH`** (capitals) on my account `baileywalsh-maker`. Live at **https://baileywalsh-maker.github.io/COACH/** (the link is case-sensitive).
- **The source lives in the repo as plain files** under `_source/` (not published, since GitHub Pages skips `_` folders). No zip any more (from Nov 2026).
- **How to ship:** see `CLAUDE.md`. In short: `git pull`, edit `_source/`, bump `_source/VERSION`, `bash _source/ship.sh` (build + tests + copy into the root), commit `vN`, pull again, push. Claude pushes; Bailey does nothing on the laptop.
  - Old `foods.<hash>.js` / `packets.<hash>.txt` files can stay in the root. They do no harm.
- Jot and Ledger share the same web address (`/jot/`, `/LEDGER/`). Their saved data is kept apart (`jot:*`, `ledger:*`), and COACH never copies or touches it. This chat is for COACH only.
- Deploys are free now. Still run the tests before every build.
- **Netlify is cancelled** (21 Nov 2026). Shared facts for all apps: project doc `claude/APPS-shared-notes.md`.

## Rules for every change (non-negotiable)
1. **Never wipe or break saved data.** Every update must read whatever is already on my phone. Stored names, keys and entry shapes stay compatible, and new features use new keys.
2. **Never invent nutrition figures.** Only real sources: USDA, CoFID (UK), AFCD (AU), Open Food Facts, or a chain's own published data. Missing = missing.
3. Plain, simple language. Short answers. Number every list in one running sequence so I can reply "do 1, 3".
4. Every build: push it to the repo (see `CLAUDE.md`). Don't send me files I don't need. Update this handover only when I ask, or when the chat is getting full.
5. Show a **demo** with every big change: edit the buttons in `_source/demo/tryit.js`, run `python3 _source/demo/make_demo.py`, and publish `_source/demo/coach_demo.html` to the **"COACH designs"** artifact: https://claude.ai/artifact/JPNdyYgguyEKx27A8FbQ1F. It's one page for all COACH mockups and demos, so republish to the same link and never make a new one. When showing how a design will look, show exactly how it will look (built with COACH's real styles).
9. **Everything in COACH must sync with Muse.** Any new saved data must reach the sync file, and `_source/COACH_SYNC.md` (Muse's instructions) must be updated to match. Secrets never sync.
6. **Run the test pack before shipping.** Add tests for anything new.
7. Never paste API keys in chat. My GitHub key is pasted into COACH's settings only.
8. Personal tool: don't add big new features. Fix what I actually hit.

## Source layout (`_source/`)
- `src/`: the app, in parts. `src/parts.txt` lists them in order and the build joins them, top to bottom.
  - `00-head.html`, `50-page.html` (all the screens' HTML), `51-store-loader.html` (v142 storage, see below), `99-tail.html`
  - `css/`: 5 files (icons and fonts, design system, deep pages, `03b-train.css`, then the v120 redesign layer, then `05-polish-v161.css`, which is now last)
  - `js/`: 50 files named by what they hold. They are one script when joined, so order matters. New: `44-muse-sync.js`, then `44-train.js`.
  - The food data is inserted at `<!--COACH_DATA-->` in `50-page.html`.
- `data/`: `LOCAL_FOODS.json`, `LABEL_DB.json`, `UK_BLOB.txt`, `AU_BLOB.txt`, `USDA_BLOB.txt`, `EXERCISES.json` (888 exercises), `STRENGTH.json` (Strength Level standards for 158 lifts). Edit the JSON as JSON, never by hand.
- `static/`: `manifest.json`, `zxing.js`, icons (the live v143 ones), `uk_packets.txt`.
- `sw.template.js`: the service worker. The food data and packets sit in a `coach-data` cache that is kept between versions.
- `VERSION`: bump this for every build.
- `build.py`: builds `dist/` and `index.preview.html` (both ignored by git). `ship.sh` runs it, tests, and copies `dist/` into the root.
- `demo/`: `seed_body.js` (90 days of example data), `tryit.js` (the "Try v…" buttons, edit per version), `make_demo.py` (builds `demo/coach_demo.html` from `index.preview.html`).
- `tests/run.js`: the test pack, **339 checks**. Run it through `ship.sh`, or as `node tests/run.js --old <folder of the live files only> --new dist` (set `CHROME=` to a Chrome path if Playwright's own browser isn't installed). `--only <suite>` runs one suite. It covers data surviving updates, targets lining up, reviews, hydration maths, remembered scores, the offline data file, the scanner (fake camera), cloud backup (mock GitHub), the weigh-in, every screen's speed and errors, the v142 store, search (v143), Train (v144) and Muse sync with a mock GitHub (v146).
  - The storage checks swap a v142+ `--old` build's store for plain localStorage, so they always test the move from a v141-style phone (v143).
  - Note: the v141 source was rebuilt in this chat from the v140 source plus the v141 app (it builds byte-for-byte the same). The ~14 extra checks written in v141 were lost with it. One v140 check was updated to the v141 budget wording.
- `proto/`: concept prototypes, not part of the app.

## v209: every set can be a PB
- Bailey: after a PB on set 1, later sets stopped counting. `trPBMark` now walks the sets in order against a running best (history best,
  raised by each PB set): any set that beats the heaviest weight (`pk: 'kg'`) or the most load in one set (`'load'`), or bodyweight reps,
  so far is a PB. Was one PB per lift per session (the set with most load), which dropped a heavier set after a high-load set.
  Toast on every new PB set. Saved workouts keep their old marks (re-marked only if edited). Tests `v189`, `finish` updated.

## v208: the gauge keeps counting past a planned time until you press Start
- Bailey: the gauge "stopped counting" once his planned time passed, though he hadn't started. `fuelModel`: today, a planned session whose time
  has gone by with no workout started is `late`: the session time is "now", so food eaten since still counts and the 4 h / 2 h windows move
  with the clock. Card: "Planned 17:30 · not started", "right now"; advice says it keeps counting until Start, with a small quick-snack nudge
  if the top-up is short. Fuel snapshot shows "Now · planned for 17:30". Pressing Start locks the gauge at the real start. Test in `v202`.

## v207: get-ready alert 30 min before each planned session
- Bailey: a notification 30 min before his set gym times to have a pre-workout snack and get ready to leave. `fuelRemList` adds `g-YYYY-MM-DD`
  at T−30 min next to the 3-hour `f-` alert; `fuelReadyText`: a small quick snack (up to 35 g easy carbs, only if the 4-hour top-up is short,
  named from foods he eats or "a banana"), else "you're fuelled", then water, bag, go. Own switch under Fuel reminder (`coachpush:ready`,
  on by default, phone only). sw.js opens the Fuel snapshot for either. Tests in `v205`.

## v206: Check for a request always answers
- Bailey: tapping "Check for a request" (Settings → Your trainer) looked like nothing happened. Now it says "Checking…", waits for any
  check already running, then shows a line under the buttons: "No request yet (checked 19:51)" with the code the trainer must type, or
  "Request found from Sam" with a steps box (Tap Allow; then the "log food and make changes" switch if wanted; Decline if unknown), which
  flashes and scrolls into view. Allow/Decline confirm in the same line. A connection error says so. `PT.msg`; `ptRefresh` now clears an
  old error after a good check (it used to stick). Tests: 2 in `pt`.

## v205: fuel without logging it, fuel reminders, Tomorrow's tank, Fuel snapshot
- Bailey: pre-workout food should be worked out from when food was logged and when the workout happened, not logged separately.
  `trPreAsk` is now a **Fuel check** at Start (gauge, top lifts/drags, "Ate something not logged? Add it to today" = normal food that counts).
  `trPreCard` shows the gauge on the live workout (tap → Fuel page). `trFinishSave` wrapper stores `fuel: {auto: 1, items, ago}` from the day's
  food in the 4 h before the start (`fuelAutoFor`); `fuelFoods` skips `auto` fuel so nothing counts twice. Old hand-logged fuel still read.
- **Tomorrow's tank** (`fuelRenderTomorrow`): Home card on a day with no session when tomorrow is planned: today's carbs vs 90% of target,
  what's left, foods you eat that would cover it (`fuelCarbIdeas`, from history: mostly carbs, low fat, food not drink), or "carbs the base of
  every meal" when the gap is big. Tap → tomorrow's Fuel page.
- **Fuel reminders** (switch in the plan sheet, `fuelPushOn/Off/Test`): Jot's reminder helper (`jot-push`, same as HQ), device id `coachpush:dev`.
  One alert 3 h before each planned session in the next 2 weeks (`fuelRemList`, id `f-YYYY-MM-DD`), none if you already trained that day.
  Words (`fuelRemText`: tank if today, carbs to have with foods you eat, when to go light on fat) are written to the `coach-rem` cache and
  refreshed on open, after food changes and plan saves; sw.js `push` reads them; `notificationclick` opens `#fuel-<date>` or posts `fuel-snap`.
  sw.js keeps `coach-rem` on update. The helper gets ids and times only (test).
- **Fuel snapshot** (`fuelSnapOpen`, `#fg-snap`): drops in from the top over a blurred app: countdown ring to the session, gauge, advice,
  one-tap "Log it" food ideas, Lifts & drags / Got it.
- Advice lines now name foods you eat ("Bagel + Banana would do it").
- Tests: `v205` (6); `fuel` and `finish` rewritten for the automatic flow.

## v204: "Lighter on fat" swaps only suggest foods you already eat (same aisle) plus a hand-picked list of plain carb snacks for snacks/sweets (`FUEL_CARB_PICKS`); no chain-menu guesses. Swap rows get the bolt icon.

## v203: swaps also treat anything served as a drink (unit drink/cup/glass…) or with an accented drink name (frappé) as a drink. Test in `v202`.

## v202: tidy-up pass (Bailey: "run over everything, no overlaps, bulletproof")
- **Day score taken apart:** tap the score on Home (`.bc-score` → `scoreOpen`, CSS `.sc-*`): every part with points and share, a bar, why any part is unmeasured; tapping a part opens the thing that moves it (Carbs & fat / Fuelled → Fuel page). Home hides the old `#ontarget` breakdown, so this is where the parts live now.
- **One formula everywhere:** Insights → Training → Energy now reads `fuelFormula()` (was the older `trFuelStats` grouping); Workout wrapped's tip names the gauge that workout started on (`trFuelTip(w)`). `trFuelStats` stays for Muse's `fuelAndEnergy` only.
- **Swaps:** food for food, drink for drink (`fuelKind`: `nsIsDrink`, ml basis, drink words).
- **Gauge:** a planned time that has passed with no workout started says so (no "you started on"); "ate it earlier" counts back from the same time the gauge uses (`fuelEatAt`); a past day with no session says "No session this day".
- **Week/Month wrapped:** "Done well / For next week" now include Carbs & fat (avg part score: 85+ good, under 70 a focus line with the numbers) and planned sessions done (`fuelReviewLines`, wraps `rvClosingLists`).
- HQ hq-v23: plan weeks and trained days are merged, never replaced, so old habit scores can't flip back.
- Tests: `v202` suite (6).

## v201: advice says "before 18:00" once the 4 h window has opened.

## v200: Fuel Gauge, Carbs & fat in the score, smarter swaps, Your formula, Week Lock + HQ, trainer plan/targets
- Bailey's trainer: fat over, carbs under, energy low and training inconsistent. Research: ACSM/AND/DC 2016 joint position (5–7 g/kg/day carbs for ~1 h a day; 1–4 g/kg in the 1–4 h before; low-fat, low-fibre before training; fat not under ~20% of energy); King et al. 2022 Sports Medicine meta-analysis (carbs before lifting add volume, mostly in sessions over 45 min and after an 8 h+ fast).
- `js/51-fuel-gauge.js` + `css/10-fuel-plan.css`: **Fuel Gauge** (0–100: Stores 30, Top-up 50, Light 20; see COACH_SYNC.md). Home card on gym days only (`fuelRenderHome`, `#fg-card`), with one line of advice ("Have about 51 g carbs between 14:30 and 16:30"). Page (`fuelOpen`, reuses `tr-fin-backdrop`): big gauge, three part bars, **Lifting it / Dragging it** per food with points, tap a time → "ate it earlier" (saves `eat` on the entry), Carbs & fat bars, **biggest fat sources** (14 days) with a swap each, How this works + sources.
- **Day score** (`28-day-verdict-and-score.js`): `DS_WEIGHTS_FUEL` from `coachfuelstart`; `macroDay()`; `fuelDayScore()`; ceiling now uses the parts' total weight (95 on rest days). Old days unchanged. Tapping Carbs & fat / Fuelled opens the page.
- **Swaps:** `swapPanelHTML`/`wireSwaps` wrapped: "Lighter on fat, more fuel" for foods with 40%+ of calories from fat (same aisle; other aisles only for snacks/sweets, `FUEL_SNACKY`), and "Good food, better after training" when a fatty, well-scored food is added within 2.5 h of a session. Suggestions only.
- **Your formula** replaces "What fuels your best sessions" (`trFuelCardHTML`/`trFuelOpen`/`trFuelTip` overridden; `trFuelStats` kept for Muse/Insights): rated sessions grouped by gauge, carbs 4 h before, fat 2 h before, time of day, rest days. Early read under 10.
- `js/52-week-plan.js`: **Week Lock** (`coachplan:weeks`): planner sheet (`planOpen`, This/Next week, day toggles + times), Train This week card shows planned days/times and "N of M planned", Week wrapped gets "Next week's training", Home card offers to move a missed planned day (or skip; not counted as missed) and nudges Sun/Mon–Tue when unplanned. Insights Consistency judges planned weeks against the plan.
- **HQ:** `planPushHQ` writes `coach-plan.json` to HQ-sync with the sync GitHub key (Bailey added HQ-sync to it, 14 Dec 2026) after plan changes and workouts. HQ hq-v22 reads it (Gym habit due only on planned days in planned weeks, ticked on days trained).
- **Trainer:** snapshot has `plan` + `fuelToday`; Overview shows the plan, today's gauge, and (when allowed) tap days to change the plan and a fat target stepper (carbs fill the rest, kcal/protein same). New worker ops `plan`, `macros` (redeploy: bump jot `coach-share-retry.txt`).
- Tests: `v200` suite (11). `compat` allows `coachfuelstart`.

## v199: the wrapped drop-downs
- Week/Month (and Day) wrapped: "What to change" and "Every nutrient" summaries are rows with an icon tile, title and a line under it, and a round arrow (`.dn-ic`, CSS end of `09-type-v193.css`). The old `.de-nut summary` rule (small capitals, flex) also hit the tips' own summaries and squashed them into columns; it is now `.de-nut > summary`. Tips show as numbered cards (CSS counter), with a "Show what to eat" pill and a tidy ideas list. Every nutrient: bigger section headings and small print. Trainer queue box renamed `.pt-pend` (clashed with the trainer's waiting screen `.pt-wait`).

## v198: the trainer can log food and make changes (when allowed)
- Bailey's mum uses COACH with Muse as her trainer (Muse already writes through Sync). For a human trainer: Settings → Your trainer → switch **Let <name> log food and make changes** (off by default; `/client/edit`, worker flag `c.edit`). Trainer's Food tab then shows + Log food / + 250 ml water / Weigh-in, a + on each meal, and tap a food to change its grams or Remove. + Log food hides the trainer screen and opens the trainer's own add sheet with a "Logging for …" banner (`PT.addFor`, intercepted at the top of `addEntry` → `ptQueueAdd`; closing the sheet → `ptAddDone`).
- Changes go to the worker queue `q:<CODE>` (`/trainer/change`: ops add/del/amt/water/weight, refused while `c.edit` is off, max 200 waiting) and show as "Waiting for <client>'s phone". The client's phone applies them on its next refresh (`ptApply` in `ptRefresh`: saveEntries / ptScale / saveWaterMl / pushWeight; foods get `by: <trainer>`), acks with `/client/applied`, sends a fresh copy, and shows a Today card "Sam made N changes" (`coachpt:changes`, synced) until Got it. Stop sharing / trainer leaving clears the queue and the flag.
- Worker changed: redeploy by bumping `coach-share-retry.txt` in the jot repo. Tests: 4 more in `pt` (13).

## v197: the trainer sees everything (read-only)
- Bailey is starting with a personal trainer who needs all of COACH, read-only. `ptSnapshot()` v2 (`48-pt.js`): 90 days of food (every item: name, brand, grams, kcal, P/C/F, meal, food score `mealScore([e])`, supplements), water + goal, day score and its parts, finished/training flags, the day's targets; profile (sex, age, height, body fat, goal, goal weight, pace) + targets; 120 days of weigh-ins; every workout of the last 120 days with every set (`all`: kg, reps, type W/D/F, done, PB, time/distance), session score, energy, fuel, missed, notes, supersets; routines; each body system today + 14-day working/holding back (`sysTrend`). v1 fields kept. ~110 KB for 90 demo days (worker limit 1.5 MB). No keys or tokens (test).
- Trainer screen (`ptDash` + `ptOver`/`ptFood`/`ptTrain`/`ptBody`/`ptNotesHTML`, `PTV.tab`/`PTV.day`, CSS `.pt-tabs` etc. at the end of `09-type-v193.css`): sticky tabs Overview · Food · Training · Body · Notes (dot for an unread reply). Overview: today with bars, this week, last-4-weeks tiles, last session, latest note. Food: every logged day as a scrolling strip, day totals, score parts, meals with each food's macros and score dot, 7/28-day averages vs target. Training: last 4 weeks, main lifts (best set, estimated max, change), every session with set chips (W/D/F, ★ PB, missed struck out), missed/fuel/notes, routines. Body: weight chart + week/4-week change, profile and targets, body systems. Notes: the only box on the screen. Nothing on the trainer's screen can change the client's data (test).
- Worker unchanged. Tests: `pt` suite extended (client finishes a workout; trainer checks all five tabs, read-only, no secrets).

## v196: "Sync", not "Sync with Muse"
- Bailey uses Muse less than planned: the feature is general sync (everything COACH holds, kept in his private GitHub space `coach-sync`, safe off the phone, same on any device he sets up); Muse is just one reader. Words only plus a new card; same keys (`coachmusesync*`), same files, same behaviour.
- Settings group "Your data" → Sync card (`museSyncRenderRow`, CSS `.sy-*` at the end of `09-type-v193.css`): icon tile, status dot (Off / Needs your GitHub key / Synced N min ago / failed), switch; on = days · workouts · settings strip, Sync now / Remove key pills. "token" is called "GitHub key". Pop-up `alert`s replaced by `museSyncSay` (status line + button says Synced). Pull to refresh says "Syncing…" / "Synced". Code names (`museSync*`) unchanged.

## v195: PB set hid its Delete badly
- Bailey: ticking a set that's a new PB showed the red Delete under the tick. The PB row's gold tint was `background: linear-gradient(...) !important` (see-through, and it wiped the row's solid colour), so the swipe-to-delete button behind showed through. Now the gradient sits on a solid base (`08-train2.css`). Test: 1 check in `v189` (fails on v194).

## v194: food that stays added, a calmer store, the new loading screen
- **Found (12 Dec):** the synced history showed today's list going from [pillows] to [milk] a minute later with no deletion recorded (pillows re-added at 10:54), and on 11 Dec a run of hundreds of `write-failed`/`reopened` a second (the store refusing writes and COACH retrying in a tight loop).
- **Add ledger** (`ADD_LEDGER = '__coachadds'` in localStorage, outside the store; `ledgerNote`/`ledgerCheck` in `01-core`, triggers in `js/50-keep-safe.js`): every food added on this phone is noted for 3 days; saveEntries marks ids that leave a day (deleted on purpose, by Muse via sync, or a whole day removed by sync). A noted food missing from its day without that mark (or a tomb) is put back at once (`coachdiag` `add-restored`). Checked after a sync, when another copy of COACH writes a day (`coach-store-change`), on return to the app, 1.5 s after open and every 15 s. Not synced (local safety net).
- `addEntry` flushes the store straight away (`CS.flushNow`). Another copy's write to the day on screen now redraws it.
- **Store** (`51-store-loader.html`): a failed write logs once per run with the reason (`why`), backs off 0.5 s → 30 s, and after 4 failures in a row reloads COACH once at a safe moment (not while typing; once per 10 min; `window.__csReload` in tests) — the fix for the iPhone "connection to the store lost" state; the journal puts everything back on reload. `store-ok` logged when writes work again; `open` logs `reload` when it was one. `CS.key(i)` reuses one key list (was a full copy per call, slow for every sync).
- **Loading screen** (`#boot-splash` in `50-page.html`, `window.bootProgress(p, msg)`): COACH's brand ring (the welcome orb's colours) fills with the warm-up, "C" in the middle, ambient glow, gradient wordmark, a status line (Opening your data → Drawing today → Getting today ready → Almost there → Ready), ring grows and blurs out. Slow store: "Still opening. Your data is safe."; stuck: same screen with Try again. The pull-to-refresh "Updating" screen matches (`#ptr-update`).
- Demo fix: the "Body: 1/3–3/3" buttons stubbed `dayVerdict` and broke later screens; `closeAll` puts it back.
- Tests: `addfuzz` (3: 24 quick adds while syncs race and a second copy is open, fake GitHub shared by both pages via `fakeGitHub(ctx)`), `keepadds` (5).

## v193: readable small print + body system pages that read your data
- **Body system pages** (`js/38b-system-trend.js`, `sysTrend`/`sysTrendHTML`; page HTML in `50-page.html`): What it does → **Your recent days** (last 14 logged days, today once ticked; needs 3+): **Working for you** (nutrients averaging 90%+, limits kept under 70%, mostly whole food, 3+ training sessions for muscle/bones/heart; top sources named) and **Holding it back** (under 60% with "Try" foods from `foodsRichIn`, limits over 100%, alcohol days for liver/brain/heart/gut/cells/immune, 35%+ calories ultra-processed for gut/heart/energy) → Today → **What helps it** (tips card) → best all-rounders → Signs of running short (folded). Reads only.
- **Type layer** `css/09-type-v193.css` (last): greys lifted (`--t2 #b1b8c1`, `--t3 #8e959f`), small print 12.5px+ and weight 500+, sentence-case headings (`.ln-lab`, `.dp-h`, `.section-title`, `.dt-h .t`), What to change (`.pt-*`) as readable cards, nutrient rows, settings notes, Today/Week/Train captions. Hard-coded greys in `06`/`08` now use the variables.
- **Best things you ate** (`bestOfDayHTML`): numbered gold/silver/bronze, name, amount line, score coloured by level, nutrient chips full width. **For tomorrow** on Day wrapped gets a proper heading and 15px tips.
- Tests: `v193` suite (5).

## v192: training exports + Training insights
- `js/49b-train-reports.js` (+ CSS at the end of `08-train2.css`). Reads only; nothing new saved.
- **Export page** (`exDraw` in `49-export.js` now has Food | Training, `EX.what`; `exHTMLFor`/`exCSSFor`/`exBaseFor` pick food or training): Training for a week/month/90 days/everything = report (3 pages: KPIs with "vs before", In short, volume chart, sets per area vs aim, energy by time of day; sessions calendar, lifts table with change, sessions table; every set of the latest 24 sessions), share card (`trxCard`), sets CSV (`trxSetsCSV`, one row a set) and sessions CSV (`trxSessionsCSV`).
- **One workout:** History → workout → **Export** (`exOpen({wid})`, `trxOneModel`/`trxOneHTML`): one-page report (session score, every set with load and ★ PBs, compared with last time, fuel, missed, note), card, sets CSV.
- **Insights → Food | Training** (`#ins-seg`, `#ins-train`, `insShow`; `renderData` wrapped): 4 weeks / 3 months / Year (`TRX.range`, memory only); strip (sessions, time, lifted, PBs, ▲▼ vs the period before), Consistency (sessions a week, aim line at 3), Volume (weekly line), Getting stronger / Slipping (estimated max first → latest, tap opens the lift), Balance (sets a week per area vs `TR_CAT_AIM`), Energy (by time of day + best fuel from `trFuelStats`), Recent PBs, Export training.
- Tests: `v192` suite (5, 339 total).

## v191: a finished workout stays finished; finish times
- **Found (11 Dec):** Shoulders was finished at 17:03 (saved, synced, energy 5) but at 19:58 COACH opened with it still running. The sync at 20:06 showed the phone's own store had lost the whole finish batch (workout, list, live session cleared): iOS froze COACH right after Finish, before IndexedDB committed, and the localStorage journal was lost with it. The finished workout came back from the synced copy (the sync state was lost too, so it counted as new).
- `trActive()` now drops a live session whose id already has a saved workout (`coachtrain:w:<id>`), so a session that was finished can never come back as running (after a restart, or once the sync brings the workout back).
- **Finished at** on the review sheet (`#tr-rv-end`): now, or 2 min after the last ticked set when that was over 20 min ago (`trEndGuess`, `trLastSetAt` from `s.at`). `trFinishSave` uses `review.end`.
- **Still training?** card on a live session with no set for 90 min: Finish at <time> / Keep going (`a.wake`).
- **Edit times** of a saved workout: History → the workout → Times (`trSetTimes`: start/finish on its day, past midnight allowed, max 6 h, not in the future; list minutes updated). Synced as the workout's own `start`/`end`.
- **Bailey then finished the ghost session** (same id) at ~20:10, which replaced the 17:03 finish, so the day showed ~300 min, nearly 2 L extra water and ~1,000 kcal burned. He fixes it with the new editor (real times 16:19–17:03).
- **Edit workout** (History → workout → Edit, top right or bottom; `trEditWorkout`): name, start/finish, each set's numbers, delete a set (×) or an exercise (bin), add a set; PBs re-checked for changed exercises; list (name, sets, volume, minutes) follows.
- **Back button on every pop-up** (`openSheet` adds `.sh-top .sh-back` to any non-page sheet except the ⋯ menu) and sheets stop 18 px below the safe area (`08-train2.css`), so nothing hides under the iPhone island.
- Tests: `v191` suite (6, 334 total).

## v190: green ticks, trainer check
- Ticked sets are the same green on every exercise (were the area colour, so chest showed red), and the sets ring too (`08-train2.css` end). Area colour stays as the thin stripe on the card.
- Pull to refresh also checks for a trainer's request or note (`ptRefresh` in `46-pull-refresh.js`).
- **New phones skipped the welcome page** (found while checking sharing): `lnInit` called `lnOpen()` while the script was still running, so `obNeeded`/`obOpen` (45c, later in the file) hit their consts before they were set; the error was swallowed and the morning page showed. Now `setTimeout(lnOpen, 0)`. Test: fresh phone opened with the launch page on lands on the welcome (in `onboard`).
- Morning page streak pill with 0 days said "null to Ember"; now "Log today to start a streak".
- Trainer sharing tested live from https://baileywalsh-maker.github.io (11 Dec 2026): register, request, pending, allow, snapshot, trainer note, client state, wrong key denied, stop → denied. All OK; the test client was stopped.
- Tests: 1 check in `v189` (328 total).

## v189: Train fixed and brought into the new look; a new Eat or Train page
- **Sets undone mid-workout** (found in the synced history: at 16:35 on 11 Dec a ticked 42.5 × 6 went back to unticked as an exercise was swapped; no restart, no Muse edit). Fixes: the workout in progress (`coachtrain:active`) is no longer synced (it goes up once finished as `coachtrain:w:<id>`); the store tells other open copies of COACH about every write (`BroadcastChannel('coach-store')` in `51-store-loader.html`, they update memory and fire `coach-store-change`), so an older copy can't write its stale workout back; a sync doesn't redraw while you're typing.
- **Delete a set:** swipe it left (Delete button, long swipe deletes) or tap its number → Delete set (`trDelSet`, `trSwipeWire`, `.tr-sw` wrapper).
- **PBs on any set** (`trPBMark`, `trPBKind` in `44-train.js`): a ticked work set is a PB when it beats your best ever for heaviest weight (`pk: 'kg'`) or most load in one set, kg × reps (`'load'`); bodyweight with no added weight on reps. One per lift per session, held by the set with the most load; re-checked on untick, delete, warm-up and edits. Sets over 12 reps now count. `trBestSetEver` uses load too. Workouts save `pk` with `pr`.
- **Save changes to the routine** (`44f-train-finish.js`): the review lists what changed against the routine (`trRoutineDiff`: added / took out / sets / rest / order / supersets) with "Update <routine>" or "Just this once"; an empty workout with 2+ exercises can be kept as a new routine (`trRoutineApply`).
- **Look** (`css/08-train2.css`, html.c2): sentence-case headings like Eat (the lowercase trick in 06 removed), Up next hero, Start empty | New routine strip, routines as one grouped list, This week as day circles with a stats strip, the live workout with a glass sticky header, quiet input fields, an "Aim 90 kg × 9+ · beat last time" line (`trTarget().aim/.why`), round set numbers, Add set/Add exercise/Discard restyled. Hevy import moved to the bottom of History.
- **Wording:** Last time, Start empty, Your routines, Last session, How did it feel?, Anything missed? Why?, Save changes to Push?, New PBs, What fuels your best sessions, etc.
- **Eat or Train page** (`lnChoose`, CSS at the end of `08-train2.css`): Eat card with a ring of today's calories and protein; Train card with Up next (or the workout in progress, "Live") and this week's days.
- Tests: `v189` suite (7, 326 total); three old checks match the new words.

## v188: Export (report, share card, spreadsheets)
- `js/49-export.js` + `css/07-export.css`. Ways in: Insights (`#ex-cta` at the top of `#view-data`), the Week/Month review ("Export this week/month", `exOpenForReview`), Settings → Export (`#ex-st`).
- Export page (`exOpen`, full screen `#ex-root`): Week / Month / 90 days / Everything, ‹ › to step back weeks or months (`exRange`), a live preview of the share card, then Report, Share card, Spreadsheet, and "Every food logged (CSV)".
- `exModel(range)` reads only (dayVerdict, dayScoreParts, hydDay, weight log, `trIdx`, systemState); `exBuckets` shows a week/month by day, 90 days by week, longer by month.
- **Report** (`exReportHTML` + `exReportCSS`, all under `.xr`): three A4 pages. 1 overview: header band, KPIs (score ring, on target, calories, protein), goal bars, "In short" (numbered), calories chart with target, macros, hydration, weight chart. 2 your days (calendar or day grid), training, logged most, body systems, best/toughest day. 3 day/week/month table with averages. "Save as PDF" prints only `#ex-print` (`html.ex-printing`); "Share" sends the report as its own HTML file (fonts included, `exReportFile`). Chart gradient ids are unique per draw (the hidden on-screen copy broke them in print).
- **Share card** (`exCard`): 1080 × 1350 canvas, shared as PNG. **Spreadsheets**: `exDaysCSV` (one row a day), `exFoodsCSV` (one row per food), with a BOM for Excel. `exShare` uses the share sheet, else a download.
- Nothing saved. Tests: `export` suite (7, 319 total).

## v187: head outline, slide holds still, see-through tab bar
- Body outline drawn as ONE path (`bcOutline()` in `42e-body-card.js`: right half, then the mirrored half run backwards), so no break at the top of the head; fills still use `bcFigure()` (with a thin same-colour stroke to hide the seam). Train's muscle map uses it too.
- Slide to finish: the knob's touchmove is non-passive (preventDefault + stopPropagation); `.c2-slide` and `#c2-week` are skipped by the day swipe and pull-to-refresh; `touch-action:none` on the track.
- Tab bar: clear glass (34% fill, blur 14px), so the page shows through underneath.
- Tests: 2 checks in `c2` (312 total). Nothing new saved.

## v186: layout that holds on every iPhone + the new look in every pop-up
- Bailey: the water + button was cut off on the right. Cause: glasses past the target were added in a row that couldn't shrink, pushing the + out. `c2Water` now gives each glass row `flex: <count> 1 0` and moves the + out of the rows; CSS lets every shared row shrink (`min-width:0`), sets `appearance:none` on buttons (Safari's own button padding), sizes week circles with `min(36px, 10vw)` and the tab bar to the screen. Checked at 375 / 390 / 430 px with no overflow.
- Sheets and pages (third block of `06-coach2.css`): sentence-case headings (`.section-title`, `.st-group-t`, `.dp-h`), one plain surface per block with no borders, 28 px sheet corners; Settings protein/carbs/fat and Profile age/height/weight/body fat as one strip with hairlines; Profile activity as a ticked list; Water page reading as a hairline list; segmented controls match the tab look; Hevy card plain.

## v185: Bailey's fixes to the new Home + set-up + trainer sharing (v183, v184 shipped together)
- **Fixes:** hero shows kcal **eaten** again ("kcal eaten / of 2,900"); food log back to v179's separate meal cards; the time-of-day sky is masked on its own `::before/::after` (closest-side radial) so no line shows between the week strip and the body, and the numbers are no longer faded; head and neck are one outline with the body (`bcFigure`, seam mask runs the full height); double notch padding removed from `.c2-top` (`.wrap` already pads); hero numbers `clamp()` so they fit small iPhones; food rows no longer shrink on press (swipe-delete).
- **v183 set-up** (`js/45c-onboard.js`, CSS in `06-coach2.css`): `obNeeded()` = no `coachonboard:done`, no profile age/weight, no food logged. `lnOpen` shows `obOpen()` first: Welcome (Create my profile / I'm a personal trainer) → name → goal → sex, age, height, weight (checked) → activity → "Your plan is ready" (same sums as the Profile sheet: `bmrFor`, `activityFactor`, ±20/15%, `macrosFor`). Saves the profile (merged), the weight, the target (`setTargets` manual), `coachonboard:done` and today's morning-page flag.
- **v184 trainer sharing** (`js/48-pt.js`, worker `share-worker/worker.js`): one client + one trainer per code. Settings → Your trainer: first name + "Share with a trainer" → 6-character code (`/client/register`). Trainer: Welcome or Settings → "I'm a personal trainer" → name + code (`/trainer/request`) → waits (checks every 15 s). Client sees "Sam wants to see your COACH" on Today (Allow / Decline). Allowed: the client's phone sends `ptSnapshot()` (35 days of food/water/score, weight, 15 workouts with fuel) 20 s after changes and on open (`/client/snapshot`, only when changed). Trainer view `#pt-root` (full screen, read-only): today, 7 days (tap a day for its food), weight line, last workouts, notes thread + compose; refreshes every 2 min. Notes show on the client's Today (Reply in the card, Got it). Stop sharing deletes the copy and notes. Keys in COACH_SYNC.md; secrets `coachptkey:*` skipped by sync and both backups.
- **Worker deploy (live 10 Dec 2026):** the **jot** repo's workflow `.github/workflows/coach-share.yml` ("COACH trainer helper", Bailey OK'd using Jot's Cloudflare key) checks out this repo's `_source/share-worker/` and deploys it (KV `coach-share-SHARE`), writing `coach-share-status.txt` in the jot repo. After changing the worker here, bump `coach-share-retry.txt` in the jot repo to redeploy. URL `https://coach-share.bailey-walsh.workers.dev` (`PT_URL`; `window.__PT_URL` in tests). Claude's sandbox can't reach workers.dev; the workflow checks it answers.
- Tests: `onboard` (5), `pt` (9, real worker code with a pretend KV, two phones), `c2` hero check expects kcal eaten.

## v182: the new look on Week, Insights and Train
- CSS only (second block of `06-coach2.css`): one plain surface per block (no borders), the three week figures as one strip with hairlines, Insights tips no longer boxed inside their card, big section headings (Train's capitals turned into sentence case), Train cards plain, the Up next hero keeps its glow.

## v181: COACH 2, the new Home and feel (Bailey: yes to all of the v181 mocks)
- `js/47-coach2.js` + `css/06-coach2.css` (last layer). `html.c2` is set unless `window.__COACH_OLD_LOOK`. Nothing new is saved; every old id still exists.
- **Large title** (`#c2-top`: kicker + `#c2-title`, streak/profile/settings moved into `#c2-me`) folds into a glass bar (`#c2-nav`) on scroll. Old header, Eat/Train switch, Day/Week/Data tabs and the Add/Scan buttons are hidden.
- **Floating tab bar** `#c2-tabs`: Today, Week, + (Add food), Train, Insights (`c2Go`); tapping the tab you're on scrolls to the top (and back to today); each tab keeps its scroll (`C2.scroll`).
- **Day:** week strip (`#c2-week`, 7 day circles coloured by verdict, tap a day, swipe a week); the body hero on the page (no frame, sky fades out with a mask; shows kcal left and the day score, nodes and inner boxes hidden; moved down 26 px); goals + protein/carbs/fat row (`#c2-under`); section headings (`.c2-sh`); water on one line (`#c2-wl` + glasses + "+"); food as one grouped list; supplements as chips (`renderSupps` c2 branch); body systems as rings (`c2Ring` in `renderBody`); Slide to finish the day (`#c2-slide`, clicks the old `#day-complete`).
- **Motion:** buttons shrink on press with a spring, sheets/pages on the iOS curve, tab changes rise in (`.c2-in`), numbers roll (`c2Roll`), reduced-motion respected. `renderDay`/`renderWater` are wrapped to redraw the new parts.
- Tests: `c2` suite (6); `tidy` header/tab checks rewritten for the tab bar; body card checks expect kcal left.

## v180: sets and supplements kept, pre-workout fuel log, fuel vs energy, Train look, new sounds
- **Disappearing sets/supplements:** found in the synced history (a ticked set reverted to its 14:24 copy; a supplement vanished and came back by sync). Cause: the v175 journal could replay an OLD localStorage note over newer IndexedDB data after iOS killed the app (localStorage is saved lazily). Fix in `51-store-loader.html`: journal notes carry a time (`t`), the store keeps the last confirmed write time per key in IDB key `__cjt` (same transaction, never in `mem`, never synced); a note is put back only if newer. Old-style notes never replace stored data (day logs are joined by entry id instead). Diag `open` logs `stale`.
- **Pre-workout fuel log** (`js/44g-train-fuel.js`): "Before you lift" sheet at Start (when: under 30 min / 30–60 / 1–2 h / 2–3 h / 3 h+ / empty stomach; what: chips from today's food in the last 4 h and foods you often have, plus Search foods). Picked foods go to `active.fuel` then `w.fuel`, never the day (`addEntry` diverts while `trFuelFor` is set; amber banner on the add sheet). Live workout shows a Pre-workout card (tap to edit). The old auto `pre` snapshot is no longer made; old workouts keep and show `pre`.
- **Fuel and energy:** `trFuelStats()` groups rated sessions (energy 1–5) by timing, carbs and food (3+ sessions shown, 5+ "a pattern", 10+ "solid"; old `pre` workouts count). Card with bars on the Workout tab, full page (`trFuelOpen`), a tip in the Before you lift sheet and the wrap, and `insights.fuelAndEnergy` for Muse.
- **Train look:** area colours (`TR_AREA_COL`: chest coral, back blue, legs mint, shoulders amber, arms violet) as a stripe on live exercise cards and history cards, a sets-done ring (`trSetRing`), gradient live header, energy chip on history. Finishing opens **Workout wrapped** (`trWrapOpen`, launch canvas): score ring counting up, time/kg/sets/PBs, score parts, energy + fuel, new bests, next time / vs last time / balance / missed, added to today. History still opens the sheet. `trCompare(w)` split out of `trFeedbackHTML`. Old sheet with `window.__COACH_OLD_FINISH`.
- **Sounds:** three new softer sets (Soft default, Glass, Deep) in `39-swipe-sound-haptics.js` (`SFX_PACKS`, `SFX` is a proxy to the chosen set), picker under Sounds in Settings (`coachsoundpack`, preview on tap). New events `set`, `pb`, `rest` used by Train.
- Tests: `fuel` suite (8), 2 in `keep`; `finish` checks the wrap.

## v179: food log, Week, water and body redesigns (Bailey said yes to all four mocks)
- **Food log** (`03-day-strip-and-burn-log.js`, CSS end of `05-polish-v161.css`, `.ml-v`): each meal its own card with a colour stripe, icon tile, "Morning · 3 items", score ring (still `.mscore[data-msq]`), kcal, a round + (`.meal-add.ml-plus[data-meal]`), a protein/carbs/fat bar and legend, and a dot per food for its score. Same ids/data attributes, swipe-delete and edit. Empty meals are one dashed "Add …" row.
- **Week** (`renderScoreboard` in `42c-week-scoreboard.js`): one tube per day (`.wkt[data-i]`), filled by calories against the target line, coloured all three / two / one or none, live outline today, purple dot when protein hit, score and letter below; the weekly budget as a ring with left/spent and the per-day line. The old `#budget-card` is hidden (still rendered, `renderBudget`).
- **Water page** (`renderWaterPage`): glowing orb with a moving wave and the litres inside; a drop per glass (green past the target). `#wp-big`/`#wp-of` hidden.
- **Body** (`bcLayers`, `bcTides` in `42e-body-card.js`): the liquid is in layers by where today's calories came from (protein top, carbs, fat at the feet; gold still takes over at 3/3); a dashed mark and label at the level each meal reached.
- Mocks 11–13 dropped (Bailey: training stays in Train). Mock files removed from the demo.
- Tests: 3 checks in `v177`; scoreboard test now counts tubes.

## v178: time-of-day sky behind the body + mocks 11–13
- Bailey picked idea 10 (no to 9). `bcTod(m)` in `42e-body-card.js` sets `data-tod` on the Body view (`.dv-body`) for today only: dawn 5–9, day 9–17, dusk 17–21, night (with twinkling stars); checked every 5 min. CSS at the end of `05-polish-v161.css` (`::before` glow, `::after` stars). Nothing saved.
- Mocks 11–13 (trained muscles, replay the day, system at 100%): Bailey said no (training belongs in Train; the Eat side stays about food). Removed from the designs page. "Sky:" buttons show each time of day. v177 mocks 1–4 still waiting for his pick.
- Test: 1 check in `v177`.

## v177: one weigh-in, no backup nag, food sticks, Home card in Settings, mocks
- **Weigh-in:** `maybePromptWeighIn` never fires; the Day "Weigh in" banner/chip is gone (`renderWeighNudge` hides it). Every manual weigh-in (`openWeighIn`) opens `wiOpen` (45b): the morning page's tape scale full screen, saved with `commitWeighIn`. Old sheet only if `window.__COACH_OLD_WEIGH`.
- **Backup:** automatic. The gist backup runs daily on first open (when the key is in Settings) and Sync with Muse keeps a full copy; `museKeepsCopy()` hides the "Back up" nag/chip and the review's backup ask while Muse synced within the backup interval.
- **Food sticks:** store commits each batch at once (`tx.commit()`); `verify()` reads back recently written keys on return to the app and every 20 s and rewrites any the store doesn't hold as the screen does; `coachdiag` log (open, write-failed, reopened, healed, journal-full, sync-restored). Sync: deletions recorded by id in `coachtomb` (`tombNote` in `saveEntries`); food missing locally with no record is put back from the synced copy (`museSyncMergeEntries`, day merge both ways; first sync seeds records from the snapshot, `coachtomb:seeded`).
- **Home card:** no swiping and no dots; one view, Body by default, picked in Settings → Display and sound → Home card (`coachhomeview`, `renderHomeViewSetting`, `dvSetView`). The old `coachdayview` is ignored.
- **Mocks** on the designs page (`demo/mock_v177.js`, demo only): 1 food log meal cards, 2 Week tubes + budget ring, 3 water orb, 4 body liquid in macro layers with meal tide marks. Waiting for Bailey's pick.
- Tests: `v177` suite (5), 1 more in `syncrace`.

## v176: week and month reviews in the day-review look, with tabs
- Bailey: weekly/monthly reviews should follow the daily review's theme and advice; when confirming the day with a weekly/monthly review queued, toggle between them.
- `45b-day-end.js`: `deOpen(d, {tabs, tab, week, month, fresh})` with a sticky Day / Week / Month switch (`deTabsHTML`, gold dot on a new one); `dePeriod(monthly)` = Week/Month wrapped: avg day score ring, days on target + the measure that cost most, three goal orbs, every-day calendar coloured by verdict (unticked/unlogged outlined; tap → that day), the numbers (daily averages + weight), training, target change, Done well, For next week (numbered, like For tomorrow), backup ask when due, What to change and Every nutrient on tap, Update for stored reviews, Earlier reviews (old sheet).
- Entry points now open it: ticking the day (Sunday adds the Week tab), review pills, the Data/target review buttons, the auto review on open/rollover (`rvOpenFull`). `rvClosingLists()` split out of `reviewClosingHTML` (old sheet unchanged, still used for history).
- Nothing new saved. Test: 1 check in `dayend`.

## v175: food kept, finish fixed, photo demos back, day wrap
- **Food gone after leaving the app** (back after a refresh): iPhones drop the IndexedDB connection in the background; writes then failed quietly (memory and Muse had the food, the store didn't). `51-store-loader.html`: a failed write reopens the store and writes again (`reopen`, `wire` on close/versionchange); every write is also journalled in localStorage (`__cj:<key>`) until the store confirms it, and anything unconfirmed is put back on the next open. Test hooks `CS.__drop()`, `CS.__hold()`.
- **Sync = catching up:** after a change, sync waits for 30 s of quiet (was 8 s); a sync that brings nothing new doesn't touch the phone; only days/workouts that differ are written; the index keeps `en`.
- **Finish left the workout running:** the PB question was a second sheet and closing it never finished. Now one sheet (energy, missed + why, first-time PBs preselected "Yes"); Save commits and saves at once with a plain-save fallback; summary opens after. (`trGymAsk` still used by the exercise page.)
- **Demos:** back to the Free Exercise DB photo loop (v151). The silhouette code is kept in `proto/44d-train-anim-v166.js`, not built.
- **PBs:** gold star dot on the set, gold row, "New PB" toast; one PB per lift per session (the best set). `trPBBadge()` in lists.
- **Session score** (`trSessionScore`): Progress 40, Completed 30 (sets done of planned), Reps 15 (5–30), Time 15 (25–50 min; >2 h not judged), +0.25 per PB up to 0.5. Parts shown under the score.
- **Day wrapped** (`js/45b-day-end.js`, CSS end of `03c-launch.css`): ticking the day complete opens a full-screen review on the launch canvas (score ring counting up, three goal orbs, numbers, training, best of the day, 3 tips, every nutrient on tap). **End day** → "See you tomorrow" night page (moon, stars, streak, tomorrow's targets, **Go to today**). Saves `coachday:ended` (synced); later opens that day show the night page; un-ticking clears it. Sunday still opens the weekly review.
- Tests: `keep` (4), `dayend` (4), `finish` updated (8), v166 demo check replaced.

## v174: deleted food coming back (sync fix + sweep)
- Bailey: deleting recent entries, they reappear. Cause: a Muse sync took a copy of the phone's data, spent a few seconds talking to GitHub, then wrote its merged copy back over the phone, undoing anything changed meanwhile (deleted food, a weigh-in, a ticked set). Syncs run 2 s after opening, 8 s after every change, on leaving the app and on pull-to-refresh, so it hit often.
- `museSyncNow`: before writing back, compares the phone with the copy the sync started from; anything changed since is merged on top (three-way, with that copy as the base) and goes up on the next sync.
- Merge rules: food deleted on the phone stays deleted, even if the synced copy was touched since (only food Muse added after the last sync comes in; a day cleared on the phone keeps only what Muse added). Hashes ignore key order (`museSyncCanon`/`museSyncH`), so Muse rewriting a file isn't a "change"; old snapshots still match through the old hash (`museSyncSame`, `museSyncEntrySame`).
- Rows, the food page and the edit sheet now find their food by id just before acting (`entryIdxNow`, `detailNow`, `editingNow`, `rowIds` set in `renderDay`), so a list that changed underneath can't delete or edit the wrong food.
- Ships v173 too (it was built but never pushed).
- Tests: `syncrace` suite (5 checks; 4 fail on v173's code). `routines` PB check test now calls the check the way Finish does.

## v173: workout start and finish
- Bailey's Jot ideas. `js/44f-train-finish.js` (+ CSS at the end of `05-polish-v161.css`, sheet `tr-rev-backdrop` in `50-page.html`).
- **Start:** "Before you lift" sheet comes up right after Start (pre-workout food, add food, Start lifting). The PB check no longer runs at the start or when adding an exercise.
- **Finish:** review sheet first: energy 1–5 (Drained…Great) and, for each exercise with sets not ticked, why (Out of time / Tired / Pain / Kit busy / On purpose). Then the first-time PB check (before saving, so "first time here" still holds), then save. `trFinish({quick:true})` saves straight away (tests).
- Saved on the workout (new optional fields): `plan`, `missed`, `energy`, `pre` (food snapshot); index gets `en`. Shown on the finish screen and in history (`trReviewHTML`).
- Session score: minus up to 5 for missed sets (`trMissPenalty`: missed ÷ planned × 6), with a line saying why. The "weakest group" stays data-based (unchanged, Bailey OK'd).
- **Demos fixed:** Chest Press (Machine) was a lying bench; now seated upright presses (flat/incline/decline), pec deck seated, cable crossovers standing, machine rear delt seated facing the pad, seated leg curl seated, glute kickback (was drawn as a triceps pushdown), hack/pendulum squat as squats, decline smith as bench.
- Tests: `finish` suite (8 checks); old `trFinish()` test calls use the quick path.

## v172: weigh-in and food "lost" after reopening
- Bailey: logged weight + food, reopened, had to weigh in again and the food was gone; a minute later it was back. Cause: on a slow start the store (IndexedDB) took over 4 s to open, so COACH fell back to the days-old localStorage copy from the v142 move (and wrote to it). Next open, IndexedDB worked and the real data showed again.
- `51-store-loader.html`: opens IndexedDB up to 4 times (3–6 s each, nudged with `indexedDB.databases()`). If it still won't open and the data has moved (`coach:idb`), the splash says "taking a moment… Try again" (auto-retry up to 3 times) instead of running on the old copy. `recoverFallback()` brings back food (by entry) and weigh-ins logged in such a session after the move date; never replaces what's in the store. Start the day flushes to the store at once.
- Morning page: "No weigh-in today" is a tick box right under the scale (tick/untick; Start the day then reads "Start the day, no weigh-in" and saves no weight, no re-ask today).
- The old weigh-in sheet (`maybePromptWeighIn`) no longer pops up by itself when the morning page is on (it raced the launch page on resume). Manual weigh-ins still use it.
- Tests: `weighfix` suite (6 checks).

## v171: pull down to refresh
- Bailey: no more closing and reopening to get updates or Muse changes. `js/46-pull-refresh.js` (+ CSS at the end of `05-polish-v161.css`): at the top of any main screen, drag down (70 px) and let go. A pill shows "Pull to refresh" / "Let go to refresh" and the page follows the finger (only non-fixed children of `.wrap` move).
- On release: checks GitHub for a new COACH version (`reg.update()`); if one is installing, a loading screen ("Updating to the new version") covers the app, `skipWaiting` is posted and the existing `controllerchange` reload brings in the new build (12 s fallback reload). Otherwise syncs with Muse (if on) and redraws (`setMode(trMode, true)`), then says "Synced with Muse" / "Up to date".
- Not while a sheet, the launch page or the boot splash is up. Nothing new is saved. Tests: `ptr` suite (4 checks).

## v170: Muse sync as small files
- Bailey: the single `coach-sync.json` was too big for Muse to read. The sync now writes a folder `coach/` in the private repo: one file per day (`coach/days/YYYY-MM/YYYY-MM-DD.json`), one per workout (`coach/workouts/YYYY-MM/<id>.json`), `weight.json`, one per setting (`coach/store/<name>.json`, per-day settings by month), `insights.json` and `index.json`. Biggest file a few KB.
- Same merge as before (files joined into one pack, merged three ways, split again). The phone reads the repo's file list once, fetches only changed files (the rest from `coachmusesync-cache`, never backed up or synced), and writes all changes in one commit (git data API: tree, commit, ref). A repo moved underneath → read again, merge, retry. An empty repo gets its first commit through the contents API.
- The old `coach-sync.json` is read once on the first v170 sync, moved over and deleted. `COACH_SYNC.md` rewritten for the new paths.
- Tests: `v145sync` now runs against a pretend git repo; 3 new checks (small files, only changed files fetched, old file moved).

## v169: long food names
- Bailey: a long food name pushed its kcal off the Day screen. The name now shortens with … (`.nm` span inside `.entry .name`, CSS at the end of `05-polish-v161.css`); the amount and kcal always stay in view. Full name still on the food's own page. Test: 1 check in `tidy`.

## v168: supersets, accurate demos, packet brands
- **Supersets** (Bailey: not using them yet, but wanted the feature). `js/44e-train-superset.js`. Exercises side by side with the same `ss` letter (routines, live workout, saved workouts) are one superset. Routine editor: "Superset with next" pill under each card (tap again to split). Live workout: ⋯ menu "Superset with next exercise" / "Take out of the superset"; a violet rail and a "Superset A" label; no rest timer between partners ("Then straight on"), the round's rest after the last one, and the next partner's open set scrolls into view. Routine time and rest score count no rest between partners. Hevy's `superset_id` comes across on import. Old data has no `ss`, nothing changes for it. Synced (it's part of routines/workouts); `COACH_SYNC.md` updated.
- **Demos fixed** (Bailey: weights not in the hands, feet facing backwards): feet now always point to the front of the shin (flat on the floor when standing), the far foot is drawn too; weights sit in the palm (`gp`, 4 px past the wrist); dumbbells seen end-on; bar on the upper back with the hands on it (squat), hands on the hip bar (hip thrust), dumbbell held at the chest (goblet); flyes and rear-delt flyes swing out toward you (arms shorten, `al`); flyes use dumbbells; leg extension/curl get the roller pad; calf raise toes stay down as the heel lifts; deadlift bar starts on the floor; dips elbows go back; pull-ups and hanging raises clear the floor; taller frame so overhead lockouts fit.
- **Packet brands:** 433 more filled by barcode prefix: Aldi (4088600) and Lidl (4056489) own-label prefixes, plus any 7-digit prefix with 20+ named packets where 85%+ share one brand (Co-op, Morrisons, Waitrose, Asda, Tesco, Ocado, Heinz, Kellogg's…). 1,445 still blank (Open Food Facts has no brand for them either).
- Tests: `superset` suite (6 checks, incl. feet/grip check over every pose), 2 more in `chains`. The v162 week-aim check no longer fails on Mondays.

## v167: more chain menus
- From each chain's own data, 23 Nov 2026 (`import/chains/*.json`, merged with `merge_chain.py`): Subway UK (124), Five Guys (10 new, 18 refreshed), Krispy Kreme UK (148, Christmas range), Wendy's UK (146), LEON (120), itsu (111), PizzaExpress (393, every base), wagamama UK (184). Rows that failed the kcal check, or had a clear typo in the chain's sheet, left out.
- Skipped: Popeyes and Wingstop UK (publish no full figures), Harvester and Toby (menus only per pub, no national sheet found). Not refreshed yet: Domino's, Papa John's, Pizza Hut, Burger King.

## v166: exercise demos as a moving silhouette
- Bailey: no real person, a clean repeating motion. Free sets checked first (Everkinetic/Workout Guide: CC BY-SA but two frames only; Gym visual/ExerciseDB GIFs: copyrighted; WorkoutLabs, MoveKit: paid; DAREBEE: no-derivatives), so option 2: our own.
- `js/44d-train-anim.js`: one jointed figure (tapered limbs, chest, far-side limbs in shadow) posed by joint angles (`TX_P`, 34 movement types, side view; lateral raise front view) and eased there-and-back on a 2.8 s loop (`txAnimate`, runs only while a demo is on screen). `txPattern(name)` sorts exercises by name rules (`TX_RULES`), then main muscle for gym-kit lifts (`TX_BY_MUSCLE`); 653 of 888 covered. Stretches, foam rolling and odd drills keep their photos.
- Exercise page: the demo replaces the two-photo loop (`trClipHTML`). Thumbnails everywhere (`trThumb`) show the figure held mid-rep. How-to steps unchanged.
- Gradients live once in `#sx-defs`. Tests: 1 check in `v161`; the v151 picture check now expects silhouettes.

## v165: the body lights up as goals land
- Bailey: no lines, just the fill, plus something cool at 1/3, 2/3 and 3/3 goals (calories, protein, health score = `dayVerdict` cal/protein/quality).
- Nerve network and the dashed target line removed; the seam where the two mirrored halves meet is masked (`bcseam`), so the outline is one edge.
- `bcBackFX` / `bcGlowFX` in `42e-body-card.js`: 1/3 = soft breathing aura; 2/3 = aura + a light sweeping up through the liquid + rising bubbles; 3/3 = gold liquid, slow turning rays (faded at the edges), a halo and orbiting sparks. A one-off burst when a step lands while the app is open (`bodyCard.tiers`, memory only). Three dots under the feet show which goals are hit (mint calories, purple protein, gold health).
- Nothing new is saved. Tests: 2 checks in the `v161` suite.

## v164: glass + nerve body, reviews summarised
- **Day body (Body view)** = Bailey's pick, ideas 10 + 13 combined (`42e-body-card.js`): glass figure (gradient fill, rim light, shine) that the day's food fills from the feet up (the existing liquid), plus a nerve network (`bcNerves`): a spine and a branch to every body system, each branch in its system's colour (green/amber/red), pulses running out from the spine, the selected system's branch brighter. Nodes, taps and the system sheet work as before.
- **Reviews** (weekly and monthly), "same love and summarising": closing remarks (Done well / Focus next) moved up under the calendar as "The summary"; every other section folds to its heading plus one line (`rvFoldify`, also inside the nutrient part); What to change uses the short tips; new look (glass cards, gradient title, rise-in). Nothing removed.
- Exercise demos: Bailey asked for Hevy's own animations. Not possible (Hevy's copyrighted work, and this repo is public). Built our own in v166.
- Tests: 2 more checks in the `v161` suite.

## v163: Exercises page + Data screen bottom
- Exercises: "Your body, ranked" hero (muscle map in a lit card: figure with rim light and floor glow, muscles in gradients with a glow by tier, selected muscle pulses), podium of top 3 lifts, Strongest / Work on tiles, Stat library, search, your lifts.
- Data: "What to change" tips fold to title + one line (`tipsHTML(res, true)`; reviews still use the full version), count chip in the header; Hydration gets a hit-rate bar; Your record rows as glass cards.
- Body silhouette: ideas given; built in v164.
- Tests: 2 more checks in the `v161` suite.

## v162: tidy items + two training ideas
- Week tab "Target check" uses the three short lines (`adaptWhyShort`), like the Day card. Full sentence still saved in the history.
- Data: bars sit in a track (`.dt-bar`), so short bars no longer leave an empty gap; figures don't wrap.
- Water page: the reading (what it does, running short, training, what to do) folds into tap-to-open sections (`details.v-fold`, same ids inside).
- Weekly review: four figures in one row, slimmer calendar tiles.
- Weigh-in sheet: big-number style (v161 CSS).
- Train: This week shows sessions against the 3–5 aim (`TR_WEEK_AIM`), and a "Legs last trained N days ago" nudge after 7 days (`trLegsAgo`; only when a routine has leg lifts).
- Supersets: not built; offered to Bailey.

## v161: the launch look, everywhere; Train rebuilt
- New last CSS layer `css/05-polish-v161.css` (after the v120 layer; pull it out and v160's look returns): slow ambient glow behind every screen (`.app-amb` in `50-page.html`; mint on Eat, blue on Train via `html.m-train` set in `setMode`), see-through cards with hairline edges, gradient wordmark, glowing Eat/Train switch, screens rise in block by block (`.view-in > *`), main buttons in the launch gradient with a shine, sheets with a soft top glow, weigh-in sheet's number big.
- **Train, Workout tab** (`trRenderWorkout`): "Up next" hero = the routine done longest ago (`trNextRt`), with score ring (`txRing`), sets, time, last done, exercise pictures, sets per area and a big Start button. Then Empty workout / New routine, the other routines as cards with a round start button, This week (ticked days), Your week, Last workout.
- **Live workout:** sticky glass header with a progress bar of sets done; bigger inputs and round glowing ticks. **History:** date tiles, stat chips, lift pictures. **Exercises:** your own lifts first, "Browse all 888" for the rest; pictures in every row.
- Tests: `v161` suite (6 checks, incl. v162).

## v160: launch page, Eat or Train, streak medals, PB check
- **Morning page** (`js/45-launch.js`, `css/03c-launch.css`): first open of each day, full screen. Greeting, streak pill, weigh-in on a swipe tape (0.1 kg ticks, ± buttons, tap the number to type; 4am to midday, same rules as the old popup), last 14 weigh-ins, goal bar, yesterday (score ring, kcal, protein, training, "Tick yesterday complete"), today's targets. "Start the day" saves the weight (`commitWeighIn`, shared with the weigh-in sheet) and sets `coachlaunch:day`.
- **Eat or Train** after it, and on every later open: two big cards. Picking one closes the page and opens that side. Reviews (`coachAfterLaunch()` in `42-week-budget-and-gestures.js`) wait until then.
- **Blank screen fix:** opening on the Train side drew nothing (Train drew before the code below it had loaded, hit an error). `trInit` now runs after the whole script.
- **Streak:** the badge is an animated flame tinted by your medal; tap it for the medal page. Medals by calendar month: Ember 1, Flame 3, Blaze 6, Inferno 12, Phoenix 18, Eternal 24. Each one gets a full-screen celebration once (`coachstreak:months`). Streak count cap raised 365 → 800 days.
- **PB check:** first time an exercise is done in COACH (machines: first time per gym): "Is this your PB?" Yes keeps the best on record, No makes today the PB. Nothing on record = no question. "My best here" (typing a best) is gone; old saved answers still work.
- Tests switch the launch page off with `window.__COACH_NO_LAUNCH` (in `page()`); suites `launch` (11), `streak` (5), `pb` (3).

## v159: drag fixes
- Bailey: holding and dragging an exercise in a routine pulled the whole sheet down. Sheets now only close when pulled from the top (handle or the top 64 px), on every sheet (`12-sheets-drag.js`). A grip drag stops there and the sheet holds still while a card is lifted (`nodrag`). Long-press pick-up rewritten: any move in the first 350 ms (scroll or pull) cancels it, so it can't get stuck.
- Tests: `sheetdrag` suite (3 checks).

## v158: routine score without Progress
- Bailey: the score should judge the routine, not his effort (shoulders lost points only because a gym change dropped his weights). Progress removed. Now Volume 45, Time 20, Reps 20, Rest 15. "Going down" tips gone from the routine page; the finish screen still shows up/same/down and targets still go lighter when a lift trends down.

## v156: routine score by area
- Bailey: traps aren't a main group; judge routines the way they're built: chest, back, legs, shoulders, arms. Adding 3 sets of shrugs had dropped his back day 7.8 → 7.3 (traps counted as their own muscle at 3 of 10 sets).
- `TR_CAT` maps each muscle to an area (traps/lower back → back, glutes/calves → legs, forearms → arms; abs not scored). Weekly aims `TR_CAT_AIM`: chest, back, shoulders 10; legs, arms 15. `trCatSets()` counts own area in full, helper area half.
- Volume (35) is now weighted by the routine's own sets per area, so a small add-on counts a little. Tips name the area. Week card shows sets per area with aims. Finish-screen balance uses areas.
- The muscle map and ranks still work per muscle (unchanged).
- Tests: `areas` suite (4 checks). v157: week card layout fix (numbers no longer wrap; aim line at two thirds).

## v155: chain menus, current (Christmas included)
- From each chain's own data, 22 Nov 2026, merged by `_source/import/chains/merge_chain.py` (raw files kept there; see its README). New items added, items already in COACH refreshed, rows whose kcal don't match their macros dropped.
- Nando's (Christmas Cracker 705 kcal, Toffee Apple Pastel de Nata, breakfast), McDonald's UK, KFC UK (Gravymus, Festive Loaded Fries), Greggs (Festive Bake, Christmas range), Starbucks UK (all sizes; Gingerbread, Toffee Nut, Eggnog), **new:** Pret (222), Taco Bell UK (Nutritionix, linked from tacobell.co.uk), Caffè Nero UK (festive range).
- Not done yet: Burger King (its June 2026 sheet is a picture-only PDF, OCR unreliable), Wetherspoon (only kcal published), Wagamama on Nutritionix is the US menu. Still to try: Subway, Five Guys, Domino's, Papa John's, Pizza Hut, Popeyes, Wingstop, Krispy Kreme, Wendy's, Leon, Itsu, Pizza Express, Toby, Harvester.
- How: the cloud can't reach chain sites. Open the site in the built-in browser, pull its data in the page, save it with a data: link download, then on the laptop `Downloads/coachx/grab.sh <name>` copies the newest download and waits out the bridge's hardlink check, then stage it.
- Tests: `chains` suite (2 checks).

## v154: food page + supplements tidy, activity fix
- Food's own page: protein/carbs/fat tiles, score folded to one line (`foldScore` covers `fd-score`), body tags on one swipe line, buttons as centred pills.
- Supplements: the grey line under each one is gone when it just repeats the name (Iron/Iron, Vitamin D3/Vitamin D); kept where it says something (EPA + DHA, Folate).
- Fix: `activityFactor()` turns a saved activity word or blank into the right number (was a 0 kcal formula and a 1,500 suggestion). The app itself always saved numbers; the demo and test seeds used the word, so they now save 1.55 plus a manual target change (as a real phone has).

## v153: adding food, option A (tidy)
- Picked by Bailey from the designs page (A on all four: add sheet, results, How much?, manual). Text centred on every button.
- CSS block "v153" at the end of `04-redesign-v120.css` (scoped to `#add-backdrop` / `#portion-backdrop`): meal picker as a segmented bar, Search/Meals/Manual/Scan as equal pills, score circle left of kcal in results, one-line portion chips and body tags, slimmer meal picks.
- "How much?": the score folds into one line (`foldScore` in `32-swaps.js`); tap for the full breakdown. "My serving" is now a "☆ Set as my serving" link.
- Tests: `addfood` suite (6 checks).

## v152: camera off after a scan
- Bailey: stop the camera as soon as an item is scanned, until he taps Scan again. `parkCamera()` now just calls `releaseCamera()` (the v131 one-minute park is gone). iPhone may ask for camera permission again on the next scan.

## v151: routines rebuilt (`src/js/44c-train-plus.js`, styles at the end of `03b-train.css`)
- **Bailey's training rules:** trains to failure, short sessions (25–50 min), 3–5 sessions a week, lean bulk 75 → 80 kg. He is making a leg day himself.
- **Routine page** (tap a routine): score out of 10 (v158 weights: Volume 45 by area, Time 20: 25–50 min; Reps 20: 5–30; Rest 15: 90 s+ big lifts, 60 s+ small). Under 8 shows tips with one-tap fixes (+1 set, add a suggested exercise from `TR_SUGGEST`, rest 2 min, −1 set when over 55 min). Score pill on each routine card.
- **Targets** (`trTarget`): judged on set 1 because he trains to failure: 12+ reps → add a step (2.5 kg, 2 kg dumbbells); under 6, or the lift trending down → a step lighter; otherwise beat set 1's reps. Shown on the routine page and in the live workout under each exercise name.
- **Editor:** hold ⋮⋮ (or long-press the card) and drag to reorder (`trDragWire`), sets −/+, rest 60/90/120/180.
- **Gyms** (`coachtrain:gyms`): gym chip on the Workout tab (switch, rename, add). Machines/cables/smith use only this gym's sets (or the best you set) for bests, previous numbers, trophies and ranks. First time per gym for machines, once ever for free weights: one "Check your bests" sheet (Same / My best here / Find it today). Exercise page has "Change" to redo it. Workouts save `gym`.
- **Pictures:** Free Exercise DB (public domain) picture id in `EXERCISES.json` column 9 (703 of 888); start/end frames loop on the exercise page, thumbnails everywhere; how-to steps fetched from `raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/<id>.json`. Hevy's own videos can't be copied.
- **Muscle map fix:** a muscle is ranked on the lifts that mainly train it; helper lifts only when there's none (triceps were dragged to "average" by presses).
- **Your week:** sets per muscle across routines on the Workout tab.
- **Finish screen:** session score /10, Next time, vs last time, Your balance.
- Research used: 10–20 weekly sets (Schoenfeld 2017, Pelland 2024), rest past 90 s adds nothing (Singer 2024), 1–3 RIR or failure, lean bulk 0.25–0.5% bodyweight a week (Iraki 2019).
- Tests: `routines` suite (11 checks).

## v150: Hevy import + library fix
- **Import from Hevy** (Train > History, card at the top): reads Hevy's own export file (Hevy: Settings > Export & Import Data > Export workouts, a CSV) or Hevy API JSON. All on the phone; the public repo never sees workout data. Code: `src/js/44b-hevy-import.js`.
  - Ids `hevy<start in base36>`, `src: 'hevy'`, Hevy's description saved as the workout's `note` (shown on the workout page). Set types warmup/dropset/failure → w/d/f. Distance in km, time in sec. lbs and miles converted.
  - Name map `HEVY_NAMES` (Seated Incline Curl (Dumbbell) → Incline Curl (Dumbbell), Seated Shoulder Press (Machine) → Shoulder Press (Machine)); other unknown names become custom exercises (type guessed from the sets).
  - Skips any workout that starts in the same minute as one already there, so it is safe to run again and never replaces anything. Trophies set where a set beat the running best. Days marked as training.
  - Claude can read Bailey's Hevy through the Hevy connector (9 pages of 10 workouts, Nov 2026), but the private `coach-sync` repo was not reachable from the cloud, so the import runs on the phone from Hevy's file.
- **Fix:** rebuilding the exercise list (new custom exercise, deleting one, a Muse sync) used to lose the whole built-in library until the app reopened, because the data block can only be read once. The parsed rows are now kept (`TR_ROWS`).
- Tests: `hevy` suite (8 checks).

## v149: data fill-ins
- **Bundaberg:** Ginger Beer Aussie Original (182 kJ/100 ml) and Diet (34 kJ) from bundaberg.com; Spiced (184 kJ) from its pack label as listed by Woolworths AU/NZ (not on Bundaberg's site). 375 ml bottle. Sugar/sodium in `LABEL_DB`.
- **Packet brands:** 216 of 2,094 blank brands filled: 112 where the product name starts with a brand already in the packets (generic words like "Pure", "Simply" skipped), 104 by barcode prefix (8 digits, 10+ products, 95%+ one brand). Open Food Facts itself has no brand for the rest, so 1,878 stay blank.
- **Ranked lifts:** Strength Level standards 64 → 158 (sitemap list, `/strength-standards/<slug>/kg` tables, fetched in the built-in browser). 163 library exercises now ranked. Bodyweight ones are judged on reps. Left out: plank/side plank (timed), and timed or odd matches (mountain climbers, scissor kicks, side leg raises, superman, split squats, donkey calf raise).
- Tests: `v149` suite (5 checks).

## v148: Eat | Train on its own row
- The switch moved off the tab row (looked crammed) onto its own full-width row above the tabs, with words: "Eat" and "Train" (option 1 on the designs page). Picked by Bailey from 3 mocks (own row, pill under COACH, big words).

## v147: tighter Day screen + Eat/Train in the tab row
- **Header:** streak | COACH | profile + settings, so COACH is dead centre. The Eat/Train switch now sits at the start of the tab row (`#nav-row`, left of Day/Week/Data or Workout/History/Exercises). Same ids, so `setMode` and the tests work unchanged.
- **Day screen, option B from the designs page** (about 25% shorter, 3.9 → 3.0 screens): "+ Add" sits beside each meal's total; food rows are one line (name, amount, kcal; brand under the name when there is one); protein/carbs/fat moved to the food's page (`#fd-macros` under the subtitle); slimmer chips, date bar and "Add a supplement"; body systems in 3 columns without the "x of y nutrients" line; tighter water cards. All CSS is scoped to `#view-day` at the end of `04-redesign-v120.css`.
- Tests: new `tidy` suite (8 checks).

## v146: Sync with Muse covers everything
- **Standing rule:** everything in COACH must be visible to and editable by Muse. Any new feature's saved data goes into the sync (store keys sync automatically if they start with `coach`/`calorie`; anything needing structure gets its own part plus an `insights` entry). Update `_source/COACH_SYNC.md` with it.
- The sync file now has `workouts`, `store` (every other key) and read-only `insights` (ranks, muscle map, bests, targets). Secrets and caches are left out (`MUSE_SYNC_SKIP`). Any `lsSet` on a coach/calorie key schedules a sync. Files over 1 MB are fetched raw. 90 days of data is about 150 KB.

## v145: merge
- Two chats both shipped a "v144" from v143: **Train** (this chat) and **Sync with Muse** (another chat). v145 has both. The Muse code came across line for line from its built page (`src/js/44-muse-sync.js`, the Settings block and its hooks). Its own tests and `_source/COACH_SYNC.md` came from that chat, but its test suite was never pushed, so the Muse checks here are basic.
- **Lesson:** only one chat should build COACH at a time. Before building, check `git log` in the repo. If someone else has pushed, start from their build.

## v144 (other chat): Sync with Muse
- **Sync with Muse.** Same pattern as Jot sync (v35): food, water, weight and training days sync to ONE file, `coach-sync.json`, in a **private** repo `baileywalsh-maker/coach-sync` (Bailey creates it, installs the Muse GitHub App on it, and pastes a fine-grained token — Contents read/write on that repo only — into Settings → Sync with Muse). Full design + Muse's instructions: `_source/COACH_SYNC.md`. Code: `src/js/44-muse-sync.js`.
- **What syncs:** one record per day (food entries, water in ml, complete tick, training tick) plus the weight log. What never syncs: profile, targets, target snapshots, My foods, label fixes, reviews, adjust log, recents, settings.
- **Merge:** three-way by day, then by entry id, against the last good sync — same rules as Jot. A day changed on both sides merges entry by entry (newer `upd` wins, listed in Settings); water keeps the larger amount; ticks are kept if either side ticked them; a date weighed on both sides keeps the phone's reading.
- **Entry ids:** food entries never had ids, so sync stamps a stable `id` (and `upd` when the food changes) on every save, in `saveEntries`. Entries restored from a backup get ids on the next sync. The id changes nothing the app shows, and old days keep working.
- **Token safety:** the token and the sync state live under `coachmusesync*` keys and are left out of both backup paths (a test checks this). They are never in the app code.
- **Still to do (needs Bailey):** create the private `coach-sync` repo, install the Muse GitHub App on it, make the token, paste it in Settings, open COACH, tap Sync now, and check a test entry Muse adds appears. Sync is **not** proved live until that run — same as Jot was.
- **Workouts:** synced from v145.


## v144: Train (the workout side)
- **Eat / Train switch** in the header swaps all the tabs. Train has Workout, History and Exercises. All in `js/44-train.js` and `css/03b-train.css`.
- Hevy-style logging: routines, previous numbers, tick to log, rest timer (kept as an end time), warm-up/drop/failure sets, notes, swap/move exercises. Saves on every change.
- Storage, new keys only: `coachtrain:mode`, `:active`, `:idx`, `:w:<id>`, `:routines`, `:custom`, `:prefs`, `:rest`. Included in the gist backup.
- Library: `data/EXERCISES.json`, 888 exercises: about 180 Hevy-named core lifts plus free-exercise-db (public domain). Search forgives typos (4+ letters) and gym shorthand.
- Ranks: `data/STRENGTH.json`, Strength Level standards for 64 lifts by sex and bodyweight. Six ranks: Rookie, Apprentice, Contender, Strong, Beast, Champion (5/20/50/80/95% lines). Estimated 1RM is Epley (≤12 reps), and bodyweight lifts are judged on reps. Machine ranks are flagged as rough.
- Muscle map: front and back, using the Day card figure. Red weak (below 20%), yellow average (20–50%), green strong (50–95%), animated gold champion (95%+), grey no data. A lift counts fully for its main muscle and half for the others. Exercises tab shows Highlights (top 3 lifts, strongest and weakest group) plus a Stat library (groups, then lifts, then the lift page).
- Links to food: a workout marks the day as training. Water top-up is 0.5 L per hour (minimum 0.5 L). The Day chip names the session. Reviews get a Training line. Calories burned (Compendium METs) are shown only, never added to the target. Pre-workout card shows food from the 3 h before the start, and food added from it is a normal entry tagged `pw`.
- Started fresh: no Hevy import.
- Next ideas: body view muscle highlights on the Day card, more ranked lifts, cardio pace.

## v143
- **Search:** forgives typos (one slip in 5+ letter words, two in 8+), ignores accents ("nestle" finds Nestlé), finds words typed together ("mullerlight"). Close spellings sit below exact matches, marked "close spelling". If the live search finds little, it retries with the close spelling.
- **Faster search:** results worked out once per letter (was twice), live results remembered for the session, live search starts sooner (300 ms), packets load as soon as the add sheet opens.
- **UK packets:** 27,629 → 33,799. Added 6,170 UK products (UK, Aldi and Lidl barcodes only) scanned 2+ times on Open Food Facts, each checked: named, full figures, and calories adding up. 161 blank brands filled from Open Food Facts (confirmed only), Bundaberg Ginger Beer included. Raw files kept in `_source/import/`.
- **Costa food:** 50 items added from Costa's own in-store guide (Nov 2026), with sugar, sat fat, fibre and salt. Rows where Costa's own numbers didn't add up were dropped.
- **Cup sizes:** Starbucks (Short 240, Tall 355, Grande 473, Venti 591 ml; iced liquid Tall 192, Grande 273, Venti 326), Tim Hortons (Small 355, Medium 473, Large 591; iced stays unknown), Nando's (300 ml glass, bottomless counted per glass). KFC publishes no cup sizes, so those stay "size unknown".
- **Shorter text:** review summaries are now short points ("2,022 kcal a day · 878 under · trained 3 of 7"), "what to change" cards, the nutrient plan, Data screen notes and the burn card all cut. The suggested-change card shows Weight / You burn / You ate as three lines.
- **Tidy:** the food rules in `40-reviews.js` live in one place now (`FOOD_*`).

## v142
- **Bigger storage.** Data now lives in IndexedDB (gigabytes) instead of localStorage (about 5 MB on iPhone).
  - `51-store-loader.html` sets up `window.CS`, with the same calls as localStorage (`getItem`, `setItem`, `removeItem`, `key`, `length`, plus `keys()`, `whenSaved()`, `mode`). Every `localStorage.` call in `js/` now goes through `CS.`. Reads come from memory, and writes go to IndexedDB in batches.
  - The app script sits in `<script type="text/coach-app">` and only runs once the store has loaded (`COACH_BOOT()` in `99-tail.html`).
  - First open after the update: COACH copies every COACH item from localStorage, reads it back, checks every item matches, and only then switches (it sets flag `coach:idb` in localStorage and `__coach_idb_done` in IndexedDB). The old localStorage copy is never deleted.
  - If IndexedDB is missing or fails, COACH runs on localStorage as before. If the phone empties IndexedDB after the move, COACH restores from the kept copy and tells me to use Put back.
  - Jot and Ledger items, or a store with no `coach*`/`calorie*` items, are never copied in.
  - The Settings storage line now reads "storage X MB, plenty of room".
- **Less fine print**, cut across Profile, Settings, Water page, My foods, Weigh-in, the cloud backup card, Recently deleted and the heart panel. The profile's formula warning is now one line.
- **Profile Save bar fixed:** it now sits flush at the bottom with a solid fill, so nothing shows underneath it.

## Built in (high level)
- Day / Week / Data. The day card has four views you slide between: Today (ring), Body, Living day, Cockpit. Food log by meal, supplements, water card plus Hydration card.
- Same calorie and protein target every day. The training/rest tick is data only (+0.5 L water).
- Weekly review runs once Sunday is ticked complete. Weekly and monthly reviews have a calendar of unfinished days.
- Day score (v200): calories 22, protein 20, carbs & fat 15, quality 18, body systems 12, hydration 8, fuelled 5 (gym days only).
- Hydration: water in each drink from its own figures. Dairy milk ×1.5, no coffee penalty, alcohol never counts, and wine/spirits lose 1 ml per g. There's a "Count as a drink" switch per food.
- Scanner: keeps scanning past unknown barcodes, needs two matching reads on iPhone, checks the phone first. Camera goes off as soon as a scan lands (v152).
- Speed: a loading screen covers the warm-up, day scores are remembered, and summaries are pre-built.
- Cloud backup: a secret gist on my GitHub, saved daily on the first open. "Put back" restores, and a new phone finds the backup once the key is pasted.
- Weigh-in starts at my last weight, with ±0.1 / ±0.5 buttons.
- v141 sweep:
  - Target safety (`targetChosenByYou()`).
  - Weekly budget wording.
  - One water target (`waterGoalMl()`).
  - Protein hit = protein floor.
  - Data cards count finished days.
  - Food ideas filter (`oddIdea()`).
  - Storage counted in bytes.
- v133–v140: Settings and Profile redesign, burn engine (`burnNow`/`adaptSuggestion` everywhere), pace line, today chips, week scoreboard, weight path, body card and views, sliding views done by hand.

## Search notes (found in this chat)
- Search already matches name **and** brand, both on the phone's UK packets and live on Open Food Facts.
- 567 of the 27,629 UK packets have a blank brand (Bundaberg Ginger Beer 9311493003289 is one of them), so brand searches miss those. The search needs exact letters ("bunderberg" finds nothing).

## Open items
1. **Hevy import:** done (Bailey ran it, Nov 2026).
2. **Workout feedback:** built in v151 (all three plus a session score).
3. **Strength muscle map is general, not daily** (Bailey, 21 Nov): it already lives in Train → Exercises (weakest groups over all time). The old "light up today's muscles on the Day card" idea is dropped.
4. About 1,445 packets still have no brand anywhere (v168 filled 433 by barcode prefix).
5. KFC cup sizes: not published by KFC, so they stay "size unknown".
6. The streak counts logged days, not confirmed days (medals use the same count).
7. Open Food Facts' bulk data is only as good as its contributors, so a few packets may carry odd names.
8. Muse sync: small files from v170. Needs one sync from the phone after the update (open COACH) before Muse can read the new folder.
9. **Chain menus left** (see v167): refresh Domino's, Papa John's, Pizza Hut; Toby and Harvester need a per-pub menu. Burger King's sheet is a picture: offered to read it by eye. Wetherspoon only publishes kcal, so skipped.
10. **Tidy ideas: done in v161/v162.** Was: Data screen (empty gap in "Days on target", stats wrapping), Week target check as 3 short lines, Water page reading folded into sections, weekly review tightened, Weigh-in in the big-number style. Mock first, he picks.
11. Training ideas: sessions-per-week and leg-day check built (v162). Supersets built (v168).
12. Laptop `Downloads/coachx` holds the chain files and `grab.sh`; Bailey may delete it (re-create grab.sh from v155 notes if so).

## How to get data the cloud can't reach
v143 method that worked: open the site in the built-in browser, fetch the file in the page, save it to Downloads, then copy it into a subfolder with `cat a > b` (the bridge refuses freshly saved downloads as "hardlinked" for a few seconds) and stage it.

My laptop (Windows, Claude desktop app open) must be online. Connect my **Downloads** folder, open the chain's site in the built-in browser and download its nutrition PDF, stage it, and read it with pdfplumber. Check every row: total kcal ≈ kcal/100 g × weight, and drop rows that fail.
