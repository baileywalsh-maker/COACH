# COACH: handover (short)

Current state and rules only. **Full version history (v12–now) is in `_source/HISTORY.md`.**
Don't read it by default: open it only when you need the detail of an old change
(grep it for the version, function or key name).

Current version: **v230**.

## What COACH is
My own calorie, nutrition, hydration and training tracker. Personal use only. PWA on my
iPhone home screen, hosted on GitHub Pages: https://baileywalsh-maker.github.io/COACH/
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
  `06-coach2.css`, `07-export.css`, `08-train2.css`, `09-type-v193.css`, `10-fuel-plan.css`).
- `data/`: food data, `EXERCISES.json` (888), `STRENGTH.json` (158 lifts). Edit JSON as JSON.
- `VERSION` (bump every build), `build.py`, `ship.sh` (build + test + copy into root),
  `tests/run.js` (~360 checks; `--only <suite>`), `demo/` (make_demo.py, tryit.js).
- `share-worker/`: trainer-sharing Cloudflare worker. Deployed by the **jot** repo's
  "COACH trainer helper" workflow: bump `coach-share-retry.txt` in jot to redeploy.

## How it works now (the parts that bite)
- **Storage:** IndexedDB via `window.CS` (same calls as localStorage). Writes journalled in
  localStorage until confirmed; failed writes back off, then one safe reload. Add ledger
  (`__coachadds`) puts back food that vanished without being deleted.
- **Sync** (called "Sync" in the app, Muse reads it): small files under `coach/` in private
  repo `coach-sync`. Three-way merge; deletions kept in `coachtomb`. Live workout not synced.
- **Home:** COACH 2 look (`47-coach2.js`): large title, floating tab bar (Today, Week, +, Train,
  Insights), body card with time-of-day sky, glass body that fills with the day's food.
- **Day score** (v200): calories 22, protein 20, carbs & fat 15, quality 18, body systems 12,
  hydration 8, fuelled 5 (gym days). Tap the score for the breakdown (`scoreOpen`).
- **COACH suggests** (`56-coach-suggests.js`, v219): targets to review (ask only), habits to tighten, what fuels your best sessions (lags + food kinds).
- **Food library** (`57-food-library.js`, v221): Insights → every nutrient by body system, foods ranked from the tables at 1 g / 10 g / 100 g / 1 kg / portion / custom, Wikipedia photos. On Today: Library link + nutrient spotlight under "Your body today" (v225).
- **Fuel Gauge** (`51-fuel-gauge.js`): 0–100 on gym days; swaps food for food,
  drink for drink. **Week Lock** (`52-week-plan.js`) plans training days, pushed to HQ.
- **Fuel, automatic** (`53-fuel-auto-remind.js`, v205): no pre-workout log; Start shows a Fuel check read from the food
  log; Finish stores `fuel.auto`. Tomorrow's tank card on rest days before a session. Fuel reminders 3 h (and a get-ready alert 30 min) before each
  planned session through Jot's helper (words in the `coach-rem` cache, shown by sw.js); tap → Fuel snapshot card.
- **Train:** routines with score (Volume 45, Time 20, Reps 20, Rest 15), targets judged on set 1,
  gyms, supersets, PBs on any set (each set vs the best so far, v209), Workout wrapped, Hevy import, training exports + insights.
- **Day / Week / Month wrapped** full-screen reviews; night page after End day.
- **Trainer sharing** (`48-pt.js` + `share-worker/`, v222: Durable Object per code, not KV): one trainer per code, read-only unless I switch on edits. Changes carry a `cid`; meals must be Breakfast/Lunch/Snack/Dinner.
- **Skip a day** (`58-skip-day.js`, v222): empty days can be skipped (`coachskipdays`); counts toward nothing, settles the day.
- **Smoother** (`59-smooth.js`, `css/14-smooth.css`, v226): screens skip rebuilds when nothing was saved (`writeEpoch`, `viewFresh`); body-card slides lazy; static background glow; one .32 s screen fade.
- **Saving food** (`60-add-confirm.js`, v228): Add waits for the store (Saving → Added); strict writes; other adds show a pill.
- **Plain foods** (`62-typical-foods.js`, v228): single-ingredient packets borrow table figures as "typical"; every food card links to its Food library page.
- **Body stages** (`61-stages.js`, `css/16-stages.css`, v229): Glass / Lit / Charged / Radiant, one light per goal; `bcFigSVG` draws the figure (also used by the COACH designs page).
- **Morning page:** weigh-in tape, yesterday, Eat or Train. Streak medals by month.

## Next build (agreed with Bailey, 20 Dec 2026) — do these, test, ship, demo the visual ones
1. **Clean code:** remove what the v229 stages replaced (bcBackFX, bcGlowFX, old `.bc-aura/.bc-sweep/.bc-bub/.bc-rays/
   .bc-halo/.bc-orbit/.bc-burst` CSS in 04/05/06 css) and any other dead code. Set `TARGETS_CHANGED` back to false
   in tests/run.js (compat test).
2. **One look:** consistent sheets, cards and buttons across every screen (same radii, padding, headings, buttons).
3. **Faster first visits:** Insights and the Food library take ~300 ms the first time (4x CPU); prebuild quietly
   when idle, or build in slices.
4. **Faster to Today:** food tables (`nfStep` warm-up) load only after Today is on screen; startup test limit 4.5 s.
5. **Times on food (Cronometer "time stamps"):** each new entry gets `at` (ms) — NEW optional field, old entries
   without it stay valid. Show the time quietly on the entry; edit it on the entry page; fuel tools use it when
   present (what you ate before training and how long before). Add the field to COACH_SYNC.md.
6. **Charts of anything (custom charts):** pick any nutrient and see its daily trend over 4 / 12 / 52 weeks with the
   target line. Lives in Insights (and from a nutrient's page in the Food library).
7. **Fill my gaps** (Cronometer's "Nutrient Oracle"), inside the **Day wrapped** review: 2–3 foods that would top up
   what today is short on, picked from the Food library tables (real figures only), with the amount needed.
8. **Morning check-in on the weigh-in page:** a few quick taps after the weigh-in: roughly when you slept and woke
   (sleep hours), and how you feel (energy 1–5, maybe mood/soreness). New key (e.g. `coachcheckin` by date), synced;
   shown next to food and training in Insights. Keep it 10 seconds, skippable.
9. **Quick text logging, robust:** type (or dictate with the iPhone keyboard) "2 eggs, toast and a coffee" → split
   into items, read amounts/units ("200g", "2", "a cup", "half"), match each to the best food (local + tables +
   recents/usuals first), show a confirm list where each line can be changed or removed before adding. Never adds
   anything without that confirm. No AI service or key. Tests with many phrasings.
Not now: recipe builder, fasting timer. Apple Health isn't reachable from a web app (Shortcut bridge only if asked).

## Open items
1. ~1,445 packets have no brand anywhere.
2. KFC cup sizes not published: "size unknown".
3. Chain menus still to refresh: Domino's, Papa John's, Pizza Hut; Burger King sheet is a picture.
4. Streak counts logged days, not confirmed days.

## Getting data the cloud can't reach
Laptop online with the Claude app: open the chain's site in the built-in browser, download its
nutrition file to Downloads, stage it, read it. Check every row (kcal ≈ kcal/100 g × weight).
