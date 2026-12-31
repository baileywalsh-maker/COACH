# COACH sync with Muse — v145 (everything, v146; small files, v170)

## The shape of it

The phone and Muse never talk to each other directly. They share one file:

- **Private repo:** `baileywalsh-maker/coach-sync` (private — Bailey creates it;
  Muse's GitHub App cannot create repos, it can only write to repos it is
  installed on, so Bailey also installs the Muse GitHub App on it)
- **Files in it (v170):** a folder `coach/` of small JSON files (see "The files"). The old single
  `coach-sync.json` grew too big for Muse to read; the phone moves it over on its first v170 sync and deletes it.
- **Phone side:** COACH reads/writes that file with a token Bailey pastes into
  Settings → Sync with Muse (see below)
- **Muse side:** Muse reads/writes that same file through the GitHub
  connector (`get_file_contents` / `create_or_update_file` on
  `baileywalsh-maker/coach-sync`)

The **public** `COACH` repo holds the app code only. It never holds food logs,
weights, backups, tokens or any personal data. The sync file format and the
token rules are the whole privacy story — read them before touching sync.

This mirrors Jot's sync (`jot/_source/SYNC.md`) exactly: same token rules,
same three-way merge, same quiet failures. Only the data shape differs —
Jot syncs one flat list of notes, COACH syncs one record per day plus the
weight log. The code is `src/js/44-muse-sync.js`.

## If Muse changes the app itself (rule, v146)

Muse may change COACH's code, not just the data. When it does:

1. Say what changed and why in the commit message (start it with `Muse:`).
2. Add a dated line to `_source/MUSE_CHANGES.md`, naming the files touched.
3. Change the source under `_source/` too (e.g. `_source/src/js/`), not only the
   built files in the root, or the next Claude build will wipe the change.
   `bash _source/ship.sh` builds, tests and copies the build into the root.
5. Pull before changing and again before pushing; bump `_source/VERSION`.
4. Never break saved data, never commit personal data or tokens (this repo is public).

Claude checks this list and the git history before every build.

## Workouts from Hevy (v150)
Workouts imported from Hevy look like any other workout, plus `src: "hevy"` and, when Hevy had a description,
`note` (the workout's own note). Ids start with `hevy`. Exercises COACH didn't know are added to
`coachtrain:custom` (in `store`). Muse can read and edit them like any workout.

## Gyms, routine scores (v151)
- `coachtrain:gyms` (in `store`): `{cur, list:[{id,name}], best:{<gymId or "all">:{<exercise>:{how:"same"|"set"|"today", kg, reps, at, d}}}, asked:{<exercise>:1}}`.
  Machines, cables and smith machines keep bests per gym (`best[gymId]`); free weights use `best.all`.
- Every workout now has `gym` (the gym id it was done at). Hevy imports and older workouts have none.
- Routine exercises may have `rest` (seconds) and `ss` (v168: a superset letter; exercises next to each other with the same letter are done back to back, rest after the round). Routine scores, targets and feedback are worked out, not saved.

## Launch page and streak medals (v160)
- `coachlaunch:day` (in `store`, raw text `YYYY-MM-DD`): the day "Start the day" was last pressed. The morning page shows on the first open of any other day.
- `coachstreak:months` (in `store`, raw number): the biggest streak medal already celebrated (1, 3, 6, 12, 18 or 24). Lower it and the celebration plays again.
- First-time PB check (`coachtrain:gyms`): "Yes, keep it" saves `how:"same"` with the best on record; "No, set it today" saves `how:"today"` (history before `at` no longer counts). Lifts with nothing on record are saved as `"today"` without asking.

## Sound set and store safety (v180)
- `coachsoundpack` (in `store`): `"soft"` (default), `"glass"` or `"deep"`, picked in Settings. Any other value means soft.
- The phone's store keeps one extra internal record (`__cjt`, last-write times) so an old journal note can never overwrite newer data. It never syncs and Muse never sees it.

## Set-up and trainer sharing (v183–v185)
- `coachonboard:done` (in `store`): the date a new phone finished the first-time set-up. Bailey's phone never shows it (it already has a profile).
- `calorieprofile` may now carry `name` (first name, shown to the trainer).
- Trainer sharing: `coachpt:state` = `{trainer: {name, since} | null, pending: {name, at} | null, at}` as last seen; `coachpt:notes` = `[{id, from: "trainer"|"client", text, at, read}]` (the notes between Bailey and his trainer, newest last); `coachpt:seen` = note ids Bailey tapped "Got it" on. Read them, don't write them (the server holds the real copy).
- `coachpt:role` is only set on a trainer's phone. The secrets `coachptkey:me` / `coachptkey:trainer` never sync and never go in a backup.
- The trainer sees a read-only copy kept on Bailey's Cloudflare Worker `coach-share` (code in `_source/share-worker/` of the COACH repo, deployed by the "COACH trainer helper" workflow in the jot repo). Stop sharing (Settings → Your trainer) deletes it.

## Fuel Gauge, Carbs & fat, Week Lock (v200)
- `coachfuelstart` (in `store`, raw text `YYYY-MM-DD`): the day the two new day-score parts began. Days before it keep their old score.
- A food entry may carry `eat` (ms): when Bailey says he actually ate it ("ate it earlier" in Lifts & drags). Without it, `at` (when logged) is used. Nothing else about the entry changes.
- `coachplan:weeks` (in `store`): `{"<Monday YYYY-MM-DD>": {days: {"YYYY-MM-DD": "HH:MM" or ""}, skip: [dates], set: ms, by?: trainer name, hush?: 1}}`. `days` = planned gym sessions ("" = no time; COACH assumes 17:00). `skip` = planned days he chose to skip (not counted as missed). `hush` = he dismissed the "plan your week" card. Muse may plan or move days here.
- Day score (from `coachfuelstart`): Calories 22, Protein 20, **Carbs & fat 15**, Food quality 18, Body systems 12, Hydration 8, **Fuelled 5** (only on days with a workout; rest days are scored out of 95). Carbs & fat = full marks from 90% of the carb target and up to 110% of the fat target.
- Fuel Gauge (worked out, never stored): Stores 30 (carbs yesterday + today before the session vs 90% of target for that stretch), Top-up 50 (carbs in the 4 h before vs 1 g per kg), Light 20 (fat in the 2 h before: full up to 15 g, none at 40 g). `insights.json` has `fuelGaugeToday` and `formula` (energy 1–5 by gauge band, carbs before, fat before, time of day, rest days).
- HQ link: COACH also writes `coach-plan.json` to the private **HQ-sync** repo (plan + days trained, last 35 days). HQ's Gym habit follows it. Change the plan in `coachplan:weeks`, not in that file (COACH rewrites it).

## Food before training is read, not logged; fuel reminders (v205)
- There's no hand-made pre-workout log any more. COACH reads food before a session from the day's food (using `eat`, else `at`).
  At Finish a workout gets `fuel: {auto: 1, items: [...], ago}` = a copy of the day's food from the 4 h before it started
  (for history and the trainer). Those items are already in the day, so never count them twice. Older workouts keep their
  hand-logged `fuel` (no `auto`), which was never in the day's food.
- `coachpush:dev` / `coachpush:on` / `coachpush:ready` (fuel reminders and the 30-min get-ready alert on this phone) are phone-only and never sync.
- Fuel reminders go out 3 h before each planned session in `coachplan:weeks` (via Jot's reminder helper; ids and times only).
  To change when they come, change the plan.

## v248 (26 Dec 2026): two devices, one COACH
- COACH now runs on Bailey's phone **and computer** at once, both through these same files. Nothing moved and no file changed shape.
- New saved key **`coachdevices`** (in `store`) = `{"<id>": {"n": "iPhone", "at": ms}}`: each linked device and when it last sent something. Leave it alone.
- `coach/index.json` `updatedBy` is now `phone` or `computer` (it was always `phone`); commit messages say the same.
- **It looks for changes while open:** every 5 s with two devices linked (20 s if left alone, once a minute for one device), and sends about 3 s after
  a change (30 s for one device). So what Muse adds shows up by itself; no need to close and reopen COACH.
- **Changed in two places** is now joined, not picked: a `store` item is compared piece by piece with the last synced copy, so a routine renamed on the
  phone and one added on the computer both stay. Only the same figure changed on both sides keeps the sending device's. Water adds up both sides'
  changes (it used to keep the larger). Ticks follow the side that changed them.
- A device with no food, weight or workouts takes the synced copy whole.
- `insights.json` is worked out at most every 20 minutes (check its `at`).
- This replaces older lines in this guide that say the phone doesn't poll, that COACH is one phone, that water keeps the larger amount, or that a store
  item keeps the phone's copy.
- Computer layout, Logbook (year, days, sessions, foods) and Find are display only: nothing new is saved.

## v249 (26 Dec 2026)
- Look only: COACH's logo in the browser tab. Nothing saved or synced changed.

## v250 (27 Dec 2026)
- The mouse wheel scrolls anywhere on the computer layout.
- The morning check-in is done once for all devices: a linked device reads `coachlaunch:day`, `coachcheckin` and `weight.json` before it asks. No file changed shape.

## v251 (28 Dec 2026): continue a workout
- A workout can be picked up again from History. It stays **one file with the same id**, and gains `parts`: `[{s, e, en?, fuel?}, ...]` (start and end in ms,
  energy 1-5, food before that part). Workouts done in one go have no `parts` and are unchanged.
- With `parts`: `start` = the first part's start, `end` = the last part's end, `energy` = the parts' average, `fuel` = part 1's. **Never work out minutes as `end - start`**:
  add up `e - s` over the parts. The gap in between is not training.
- Its row in `coachtrain:index` gains `pt`: `[[start, minutes, energy], ...]`; `m` is the minutes trained.
- **Fuel is per part.** Insights `workoutFuel` rows gain `parts` (`startedAt`, `finishedAt`, `gauge`, `energy`, `carbs4hBefore`, `fat2hBefore`) and `gaugeWhole` (average by minutes).
  The older `gauge` field is still the first start. A part done the next day counts toward that day's Fuelled score and water.
- If you edit such a workout, keep `parts` as it is.

## v252 (29 Dec 2026): readiness (the Fuel Gauge rebuilt)
- The gauge now follows food through digestion. It has two sides, **Fuel** and **Comfort** (both 0-100), and Readiness, which combines them. Worked out live, never stored.
- New on a workout (or on each of its `parts`): `gut`, the stomach answer: `["ok"]`, or any of `heavy`, `bloat`, `reflux`, `sick`. Optional. Its list row gains `g` (a check number, ignore it).
- New store files: `coachgut` (`{dairy: 0 no | 1 a bit | 2 a lot, u}`) and `coachfuel2start` (first day of the new model; workouts before it keep the gauge and day score they had).
- Insights `fuelGaugeToday` gains `fuel`, `comfort`, `likely` [low, high], `confidence`, `stomach`, `limitedBy`, `bestFrom`, `bestTo`, `ahead` (+30/60/90/120 min).
  `workoutFuel` rows gain `fuel`, `comfort`, `stomach`, `stomachAnswer`. New `readinessLearning`: what the ratings have taught it. All read-only.
- What it learns is worked out from the workouts each time, so correcting an `energy` or `gut` on a workout corrects the learning too.
- **Times matter more now**: when adding food for him, set `at` (or `eat`) to when it was eaten, and keep `sugar` and `micros.fiber` if known.

## v256 (31 Dec 2026): too little, too much
- Screens only: what too little and too much of each nutrient does to each part of the body, and a rebuilt Every nutrient section. No saved data, file or insight changed.
- If he asks why something is bad for a body system, the words COACH uses are in `_source/src/js/76-too-little-too-much.js` in the app's repo.

## v255 (31 Dec 2026): meals (Muse: read this)
**The four meals are `Breakfast`, `Lunch`, `Snack`, `Dinner`.** Every food goes in one. Two ways in:
1. **As a trainer** (`POST /trainer/change`), put `meal` inside `entry`:
   `{"op": "add", "d": "today", "entry": {"name": "Porridge", "grams": 250, "kcal": 230, "protein": 8, "carbs": 38, "fat": 5, "meal": "Breakfast", "time": "08:15"}, "cid": "any-unique-id"}`
   - Usual words work too ("brekkie", "evening meal", "snacks"), and so does `category` or `mealType`. With no meal it goes by `time`, or by the time it is for them.
   - **The answer has `meal`: the meal it went in.** A word that isn't a meal is refused with the list, and nothing is saved.
2. **Move a food to another meal:** `{"op": "meal", "d": "today", "id2": "<the food's id>", "meal": "Dinner"}`. Ids are in the copy from `/trainer/view`.
3. **In the sync files** (`coach/days/...`), set `"meal"` on the entry. A loose word is put right when the phone reads it. An entry with no `id` is given one.
4. `/trainer/view` now carries `guide`: the meals and an example of each kind of change. `GET /` on the server shows it too, with the version (`do-3`).
5. Changes now show on their phone within about 12 seconds while COACH is open and in use.
- No saved data changed.

## v257 (31 Dec 2026): trainer changes pop up, held changes, proof they landed (Muse as a trainer: read this)
1. **Edits off no longer refuses your change.** `/trainer/change` answers `ok: true, held: true` and keeps it. The client's phone pops up
   "<your name> wants to update your log · N changes waiting" with Allow / Not now. Once they Allow, every held change goes straight in. Don't resend.
2. **Every change pops up on their phone** the moment it lands (any screen, and when COACH opens), each with Undo, and "Looks good".
   Their phone now checks every 2.5 s while they're using COACH (every 30 s if it's just left open).
3. **Proof it landed:** `/trainer/view` now has `applied`: `[{id, cid, op, d, name, applied (ms)}]` (last 30). A change is in their log once its `cid`
   is there; until then it's in `queue`. Always send a `cid` so you can match it.
4. **Undo:** if they undo one of your changes, you get a note from them starting `Undid:` with the food and what it was. Don't add it again unless asked.
5. `/trainer/view` now returns `queue` whether or not edits are on, plus `held` (true while edits are off). Server version `do-4`.
- Synced `coachpt:changes` items may now carry `k` (change id), `eid` (the food's id), `g0`/`m0` (amount/meal before), `was` (a removed food), `undone: 1`, `kcal`, `g`.
- No other saved data changed.

## v254 (31 Dec 2026): time zones and trainer changes (Muse as a trainer: read this)
**Every date is the client's own.** A client in Australia is on tomorrow's date for much of the UK day, and on "today" while UTC still says yesterday. Never use your own date or UTC for them.
1. `/trainer/view` now has `client`: `{timeZone, today, localTime, seen, open, waiting}`. Use `client.today` as today. `today` is null until their phone has opened COACH v254 once.
2. In `/trainer/change`, send `"d": "today"` or `"d": "yesterday"`: the server turns it into their date. A date (`YYYY-MM-DD`) still works. A day that hasn't begun for them is refused, with their date in the answer.
3. For food, add `"time": "08:15"` to `entry` when you know when it was eaten (their clock). With no `meal`, it goes by that time.
4. Read the answer: `client` (as above), `delivered` ("within a minute" or "when they next open COACH"), and `check` if the date you sent is yesterday for them.
5. **`open: false` is not a failed connection.** A phone can only collect changes while COACH is open on screen. `ok: true` means the change is safely stored and goes in, on the right day, when they next open it. Don't resend it, don't reconnect, and don't tell them it failed.
   Only `status: "denied"` means not connected.
6. Until they open COACH, `/trainer/view` shows the last copy sent (`at`) plus your waiting changes in `queue`: add both together when working out their day so far.
- `coach/insights.json` gains `clock`: `{timeZone, today}` for the phone that wrote it. Dates in the sync files are that phone's own days.
- No saved data changed.

## v253 (29 Dec 2026): every week runs off the plan
- New store file `coachplan_base` (`coachplan:base`): the usual week, `{days: {"0": {t: "17:00", rt: "p1-upper1"}, ...}, set}` (0 = Monday, `t` "" = any time). To change his plan for good, change this **and** the current week.
- A week in `coachplan:weeks` can carry `auto: 1` (copied from the usual week when it began), `one: 1` (just that week) or `mv: 1` (a day was moved). Weeks that haven't begun aren't written until they do.
- Insights gain `weekPlan`: `{week, done, of, sessions: [{session, planned, time, status, movedTo, trainedAt}], next: {session, date, time}, weekDone}`. Status: done, to come, still to do, skipped. Use this for "what's next". Read-only.
- When adding a workout for him, set `rt` to the routine's id so it ticks off the right session. It counts whichever day it was done.
- HQ's `coach-plan.json` now also has next week, and leaves out a day whose session was done early.

### Muse's app changes
Listed in `_source/MUSE_CHANGES.md` (short file, so it can be checked before every change). Add new lines there.

## The files (v170)

Start at `coach/index.json` (lists every file). Each file is small and holds one thing:

| Path | Holds |
|---|---|
| `coach/days/YYYY-MM/YYYY-MM-DD.json` | one day: `{"2026-11-24": {"entries": [...], "waterMl": 1500, "complete": true, "training": true}}` |
| `coach/weight.json` | the weight log `[{"date": "2026-11-24", "kg": 75.2}]` |
| `coach/workouts/YYYY-MM/<id>.json` | one workout: `{"<id>": {id, name, d, start, end, ex: [...], parts?}}` (`parts` only if it was continued, see v251) |
| `coach/store/<name>.json` | one saved setting: `{"calorieprofile": {...}}` (name = the key with `:` and other odd characters as `_`, e.g. `coachtrain_routines.json` holds `coachtrain:routines`) |
| `coach/store/<name>/YYYY-MM.json` | per-day settings by month, e.g. `coach/store/calorietargetsnap/2026-11.json` holds every `calorietargetsnap:2026-11-DD` |
| `coach/insights.json` | read-only summary (ranks, muscle map, bests, today's targets) |
| `coach/index.json` | what's where; version and who wrote last. Don't put data here. |

To add a new day (or workout), create its file at the path above. To delete a whole day or workout, delete its file.
The phone reads only files whose content changed and writes all its changes in one commit.

What syncs: **everything COACH saves.** Since v146 the file has five parts:

- `days`: one record per date: food entries (`calorielog:`, supplements included, as entries with `"supp": true`), plain water in ml (`caloriewater:`), the complete tick (`caloriecomplete:`) and the training-day tick (`calorietrain:`).
- `weight`: the weight log (`calorieweightlog`).
- `workouts`: every finished workout, keyed by id. Shape: `{id, name, d: "YYYY-MM-DD", start, end (ms), rt (routine id or null), ex: [{n: exercise name, note, ss (optional superset letter, v168), sets: [{t: "n"|"w"|"d"|"f", done: true, kg, reps, km, sec, pr: 1}]}}]}], gym, plan, missed, energy, pre}`. v173 (all optional, older workouts have none): `plan` = work sets planned (warm-ups not counted); `missed: [{n, sets (how many work sets were not done), all (true = whole exercise skipped), why ("Out of time"|"Tired"|"Pain"|"Kit busy"|"On purpose", optional)}]`; `energy` 1–5 (Drained, Low, OK, Good, Great); `pre: [{name, kcal, protein, carbs, fat, at}]` = a copy of the food logged in the 3 hours before (or added from the workout). **v180:** new workouts carry `fuel: {items: [{name, kcal, protein, carbs, fat, grams?, unit?, code?}], ago (minutes before the start: 15, 45, 90, 150 or 240), none (true = trained on an empty stomach)}` instead of `pre`. This is the pre-workout log entered at Start; it is NOT food in the day log and never counts toward calories, so don't copy it into `days`. The workout in progress (`store` → `coachtrain:active`) carries the same `fuel` while it runs. `insights.json` → `fuelAndEnergy` holds the read-only analysis (average energy by when eaten, by carbs and by food, with `n` sessions per group). The session score loses up to 5 points for missed sets (`missed sets ÷ plan × 6`). The workout index entry may carry `en` (energy). Set types are normal, warm-up, drop and failure. `kg` is per dumbbell for dumbbell lifts, added weight for bodyweight lifts and kg taken off for assisted lifts. Exercise names must match COACH's library (e.g. "Bench Press (Barbell)"), or they appear as custom exercises.
- `store`: every other thing COACH saves, under its own storage name, e.g. `calorieprofile` (profile), `calorietarget`, `calorietargetsnap:YYYY-MM-DD`, `coachmyfoods`, `coachlabels`, `coachsupps`, `caloriereviews`, `coachmonthreviews`, `calorieadjustlog`, `caloriesavedmeals`, `calorierecents`, `coachtrain:routines`, `coachtrain:custom` (Bailey's own exercises), `coachtrain:prefs`, `coachtrain:active` (a workout in progress), `coachtrain:mode`, plus display settings. A JSON value appears as JSON. Any other value appears as `{"__raw": "text"}`.
- `insights` (**read-only**): worked out fresh by the phone on every sync. It holds today's targets, the hydration target, every lift's rank (Rookie → Champion, % of lifters beaten, next rank), bests per exercise, and the muscle map (Weak/Average/Strong/Champion/Not sure per muscle). Anything Muse writes here is ignored and replaced.

Never in the file: the sync token and sync state (`coachmusesync*`), the backup token (`coachcloudtoken`), the USDA key (`coachfdckey`), and throwaway caches (Open Food Facts cache, thumbnails, scan diagnostics, local backups, corrupt-day copies, the rest timer, the workout list, which is rebuilt from `workouts`).

Muse **may** change anything in `days`, `weight`, `workouts` and `store`. Bailey wants Muse to have full access. Be careful with targets and the profile: only change them when Bailey asks.

**Merging:** each workout and each store item is compared with the last good sync. Changed on one side only: that side wins. Added on either side: kept. Deleted on one side and untouched on the other: deleted. Changed on both sides: a workout keeps the newer copy (`upd`, then `end`), and a store item keeps the phone's. Settings lists every such case.

Entry fields: an entry is exactly what the phone stored for that food —
name, grams, kcal, protein, carbs, fat, sugar, sat, micros, meal, basis,
qty, unit, plate, supp, perItem — plus two sync fields the phone adds:
`"id"` (a stable id, stamped the first time the entry is saved) and
`"upd"` (milliseconds, when the entry last changed; `"at"` is when it
was logged, today only). Never invent nutrition figures: a food Muse
adds needs real figures from the app's own tables or a real source, the
same rule as the app itself. If the figures are not known, say so
rather than guessing.

## The token (phone side)

- Bailey makes a **fine-grained personal access token** in GitHub:
  Settings → Developer settings → Personal access tokens → Fine-grained
  tokens. Repository access: **only `baileywalsh-maker/coach-sync`**.
  Permissions: **Contents — Read and write** only. Nothing else.
  No expiry is convenient; 90 days is safer — if it expires, sync just
  stops and Settings says the token was not accepted.
- He pastes it into COACH → Settings → Sync with Muse → token field.
- It is stored in the store under `coachmusesync-token` only. It is never
  written into the app code, never included in a backup (both backup
  paths skip every `coachmusesync*` key — a test checks this), and only
  ever sent to `https://api.github.com`. Revoking it in GitHub stops
  syncing instantly.
- This is a **separate token** from the cloud-backup key (which has gist
  scope and cannot write a repo). Do not reuse that key.
- Muse **never sees the token** and must never ask for it. If Bailey says
  sync stopped working, the first thing to check is whether the token
  expired or was revoked — Settings will say "GitHub did not accept the
  token".

## How the phone syncs

- Off by default. Switching it on shows the token box and a Sync now button.
  Status line says Off / no token yet / Last synced … / Last sync failed: …
- **Auto:** on opening the app (2s after load), ~8 seconds after any food,
  water, weight, training-day or complete change, and when the app is
  hidden/closed (best effort).
- **Manual:** Settings → Sync now.
- **Merge (three-way, by day, then by entry id):** the phone keeps a snapshot
  of the days as they were at the last good sync (`coachmusesync` in the
  store). A day changed on one side only is taken from that side. A day
  added on either side is kept. A day deleted on one side and unchanged on
  the other is deleted. A day changed on **both** sides is merged entry by
  entry, with Jot's rules: an entry changed on one side only is taken from
  that side, an entry added on either side is kept, an entry changed on
  both sides keeps the newer copy (`upd`, then `at`) and is listed in
  Settings ("kept the newer copy"). Water changed on both sides keeps the
  larger amount (until v248; now both sides' water adds up). Training and complete ticks changed on both sides are
  kept if either side ticked them. The weight log merges by date; a date
  weighed on both sides keeps the phone's reading and Settings says so.
  Nothing is ever deleted silently outside that rule.
- **v177:** new store keys: `coachhomeview` (which view the Day screen's Home card shows: 0 ring, 1 body, 2 living day, 3 cockpit), `coachtomb` (food entry ids deleted on purpose on the phone → time; kept 90 days), `coachtomb:seeded`, `coachdiag` (the phone's last 80 storage events: opened, write failed, healed, sync-restored; read-only for you). Food missing on the phone that has **no** `coachtomb` record is treated as lost, not deleted, and the phone takes it back from the synced copy. If you delete a food yourself, just remove it from the day file as before.
- **v175:** `coach/store/coachday_ended.json` (key `coachday:ended`) = the date Bailey pressed End day. Workouts' session score is worked out on the phone (Progress, Completed, Reps, Time); nothing new is stored for it. The phone syncs ~30 s after changes go quiet, on open, on leaving the app and on pull-to-refresh.
- **v174:** food deleted on the phone stays deleted, even if you (Muse) edited
  that entry since: to bring one back, add it as a new entry with a new `id`.
  A day cleared on the phone keeps only entries Muse added after the last sync.
  Key order inside a file doesn't matter (hashes are worked out with sorted
  keys), so rewriting a file with the same values is not a change. Anything
  changed on the phone while a sync is running is kept and goes up next sync.
- **Conflicts with GitHub itself:** if the file changed under the phone
  (HTTP 409 on PUT), the phone re-fetches, re-merges and retries once.
- **Failures are quiet and safe:** no token, bad token (401/403), offline,
  or a bad file all leave the phone's days exactly as they are and say
  so in Settings. A failed sync never wipes local data.

## How Muse adds a food entry / a weigh-in (Muse's instructions)

1. Read the day's file from the private repo:
   `get_file_contents` on `baileywalsh-maker/coach-sync`, path
   `coach/days/YYYY-MM/YYYY-MM-DD.json` (e.g. `coach/days/2026-11/2026-11-24.json`).
   If that one file is a 404, the day has nothing logged yet: create it
   (step 3). If `coach/index.json` is a 404 too, nothing is synced yet —
   tell Bailey to open COACH and tap Sync now once, then try again.
2. Keep every entry and every field exactly as it is, except the change
   Bailey asked for. Keep the key order as you found it — the phone
   compares snapshots, and a reordered day looks like a change.
3. To **add a food entry** to a day: append to that day's `entries`
   `{ "id": "<uid>", "name": "<Bailey's words>", "grams": <grams>,
   "kcal": <kcal>, "protein": <g>, "carbs": <g>, "fat": <g>,
   "meal": "<Breakfast|Lunch|Dinner|Snack|Supplement>",
   "upd": <now ms>, "at": <now ms> }`. Add `"sugar"`, `"sat"` and
   `"micros"` only when the figures are really known — missing is
   better than invented. Use `uid()` style ids:
   `Date.now().toString(36) + random 5 chars` — never reuse an id, and
   never use an id already in the file. If the day does not exist yet,
   create its file holding `{ "YYYY-MM-DD": { "entries": [ … ] } }`. Do not touch
   `waterMl`, `complete` or `training` on that day unless Bailey asked.
   A supplement is an entry with `"supp": true` and `"meal": "Supplement"`.
4. To **add a weigh-in**: in `coach/weight.json`, append `{ "date": "YYYY-MM-DD", "kg": <kg> }` or replace the `kg` on that date's entry if one is
   already there. Do not touch the profile — the phone's profile weight
   is Bailey's to change, and the adaptive engine reads the weight log
   directly.
5. To **delete a food entry**: remove that one object from that day's
   `entries` and nothing else. To edit one: change its fields and set
   `upd` to now. Never change another entry's `id` or `upd`.
6. To **log water**: set that day's `waterMl` to the new total in
   millilitres (0 or 100+, never 1–8 — tiny numbers are read as legacy
   glass counts). To tick a training day: set `"training": true` on
   that day. Do not tick a day complete unless Bailey asked — ticking
   it runs his weekly review.
7. Touch only the file(s) you changed. No version to bump (the phone sees
   changes by the file's content), and leave `coach/index.json` alone.
8. Write it back with `create_or_update_file` on the same repo/path,
   passing the `sha` from step 1 (none for a new file) and a message like
   `Coach sync: add "Chicken breast" to 2026-11-19`. If the write fails
   with a sha conflict, re-read the file and redo the change on the
   fresh copy — never overwrite blindly.
9. Tell Bailey the entry is synced and that it will appear in COACH the
   next time he opens it (or immediately if COACH is open — the phone
   auto-syncs on open and ~8s after its own edits; it does not poll
   while open, so if COACH is already open, ask him to close and reopen
   it, or tap Sync now in Settings).

## Limits (say these plainly, don't paper over them)

- Sync covers **everything except secrets and caches** (see The file). A
  store item changed on both sides keeps the phone's copy.
- The phone does **not** poll while open. Something Muse adds shows up
  when COACH is next opened, or after a manual Sync now — not live
  while Bailey stares at the app.
- If Bailey edits an entry on the phone and Muse edits the same entry
  before the phone syncs, the newer copy wins and the older edit is
  lost. The phone reports this in Settings; Muse cannot see it happened.
- If two phones ever shared one token, last-write-wins per entry still
  applies, but the snapshot logic assumes one phone. COACH is one phone.
- The token is a bearer credential on the phone: anyone with the phone
  unlocked and the token could read/write the private repo. That is the
  same trust level as the phone itself. Revoke the token if the phone is
  lost.
- Entries restored from a backup get fresh ids and `upd` set to now on
  the next sync. If the same entry is then edited on both sides before
  the phone syncs, the phone's copy looks newer and wins. The conflict
  is still listed in Settings.

## Tests

`node tests/run.js --only v145sync --new dist` — checks against a pretend
GitHub repo (git data + contents API, v170): small files, only changed files fetched, the old
single file moved over, plus off by default, bad token refused
and not kept, first sync uploads every day and the weight log, a Muse
entry pulled on open, a phone entry pushed, a delete propagating both
ways, both-ways conflict keeps newer + is reported, water keeps the
larger amount, token never in a backup. Full suite:
`node tests/run.js --old <last shipped build> --new dist`.


## How Muse adds or edits a workout (v146)

1. A workout lives in `coach/workouts/YYYY-MM/<id>.json`. Fetch it fresh (and keep its `sha`).
2. To add one: create a new file at that path; pick a new id (`Date.now().toString(36)` plus 4 random characters), set `d`, `start` and `end` in ms, `name`, and `ex` with each set marked `done: true`. Set `upd` to now.
3. To edit one: change its sets or name, and set `upd` to now. Never change its `id`.
4. To change a routine, edit `coach/store/coachtrain_routines.json` (`{"coachtrain:routines": [...]}`): `[{id, name, circ?, ex: [{n, sets, rest, ss, reps?, rir?, tempo?, wu?}]}]` (`rest`, `ss` and the v232 program fields `reps` ("8-12"), `rir`, `tempo` ("3111"), `wu` (true = warm-up item) are optional; to make a superset give neighbouring exercises the same `ss` letter).
5. Write that one file back with its `sha`. If GitHub says it changed, fetch again and redo the edit.
6. The phone picks it up when COACH is next opened, or after Sync now. Ranks, the muscle map and history update by themselves.

## v186–v187: look only
Layout, glass tab bar, body outline, slide gesture. Nothing new is saved and no synced data changed.

## v188: Export
Report / share card / spreadsheet export of any week, month, 90 days or everything. It only reads data; nothing new is saved and nothing synced changes. Muse can make the same numbers from the synced day and workout files.

## v189: Train
- The workout in progress (`coachtrain:active`) no longer syncs: half-done sessions stay on the phone, and the finished workout arrives as `coach/workouts/YYYY-MM/<id>.json` as before. An old `coach/store/coachtrain_active.json` can be ignored (it is dropped on the next sync).
- Finished sets may carry `pk` next to `pr: 1`: why it is a PB, `"kg"` (heaviest ever), `"load"` (most kg × reps in one set) or `"reps"` (bodyweight).
- Routines (`coach/store/coachtrain_routines.json`) can now change from the review at the end of a session ("Update <routine>"), or gain a new routine saved from an empty workout. Same shape as before: `{id, name, ex: [{n, sets, rest?, ss?}]}`.

## v191: workout times
- A finished workout's `start` and `end` (ms) can now be edited on the phone (History → the workout → Times), and the finish time can be set at Finish. Same fields as before; the list's minutes follow. Muse may correct them the same way (keep `end` after `start`, under 6 h).

## v192: training exports and insights
Read-only views: training reports, share cards and spreadsheets (a period or one workout), and Insights → Training. Nothing new is saved or synced.

## v193: body system pages and readable text
Read-only: body system pages now show "Working for you" / "Holding it back" from the last 14 logged days (food, alcohol, ultra-processed share, training sessions). Text sizes and greys changed across the app. Nothing new is saved or synced.

## v194: nothing new to sync
COACH keeps a small local list of food added on the phone (in the phone's localStorage, never synced) and puts back any that go missing without being deleted. A food Muse deletes through the sync stays deleted. `coachdiag` may show `add-restored`, `store-ok` and `write-failed` with a `why`.

## v196: the phone calls it "Sync"
In COACH the feature is now just "Sync" (Settings → Your data). Nothing about the files, keys or merge changed; Muse reads and writes them exactly as before.

## v197: trainer view
The copy sent to the trainer (Cloudflare `coach-share`, not GitHub) now holds much more (90 days of food, 120 days of workouts with every set, routines, profile, body systems). Nothing new is saved on the phone or in the sync files.

## v198: trainer changes
New synced key `coachpt:changes`: the last 30 changes a trainer made through COACH sharing ([{t: add|del|amt|water|weight, n, m, g, ml, kg, d, by, at, seen}]). Foods a trainer added carry `by: "<trainer name>"`. Muse can keep logging the normal way (through these files); it doesn't need the trainer sharing.


## v211 (16 Dec 2026)
- Built-in foods only: Fuel Juice Bars (names `Fuel Juice Bars <drink>, small 450 ml` / `large 700 ml`) and Boost Juice (`Boost Juice <drink>, regular 18 oz` / `small 12 oz`) added. No change to any saved key or field.

## v212 (16 Dec 2026)
- Display only: food names are shown as product + `Brand · size` underneath. Stored names (entries, my foods, labels) are unchanged, so Muse keeps writing full names as before (e.g. `Costa Latte, Medium, oat milk`). No key or field changes.

## v213 (16 Dec 2026)
- Training ranks in the insights export now have 7 names: Rookie, Apprentice, Contender, Solid (Average, new), Strong, Beast, Champion. `meaning` says the plain word (e.g. "Average"). Nothing stored changed.

## v214 (16 Dec 2026)
- Entries: `eat` (ms timestamp, optional) = when the food was actually had, if not when it was logged (`at`). Set from the food sheet's Eaten card. If Muse logs something eaten at another time, set `eat`.
- Workouts: `fuel` with `auto: 1` is now re-worked whenever that day's (or the day before's) food changes. Hand-entered `fuel` (no `auto`) is left alone.

## v215 (16 Dec 2026)
- Entries: `mealWas` (optional) = the meal a food was logged under before its `eat` time moved it to Snack. Keep it when editing an entry; COACH uses it to move the food back.

## v216 (16 Dec 2026)
- Insights: `workoutFuel` = last 20 workouts with their Fuel Gauge at the start (live from the food log: `gauge`, `word`, `carbs4hBefore`, `fat2hBefore`). Read-only.
- Workouts: the automatic `fuel` is re-worked after any change to that day's or the day before's food, including food Muse writes. If Muse edits food times (`eat`), the workout follows on the phone's next open or sync.

## v227 — Train cards visible again
- Display fix only. No data changes.

## v226 — Smoother
- Performance and motion only. No saved data changes.

## v225 — Food library on Today
- A Library link and a nutrient spotlight card under "Your body today". Display only: no new saved data.

## v223 — Reconnecting a trainer
- If a trainer's screen says "Not connected", it now has **Ask to connect again**. The client then taps **Allow** on
  Today (or Settings → Your trainer) and, to let the trainer log food, switches on "Let … log food and make changes".
  No data changes.

## v222 — Trainer sharing fixed; skip a day
- **Sharing server rebuilt** (`share-worker/worker.js`): one Cloudflare Durable Object per client code instead of KV.
  Same addresses, same requests, same answers. What changed for anyone acting as a trainer (Muse as Bruce):
  - Food sent close together is never lost, and "Not connected" no longer flips on and off. Old connections, notes and
    waiting changes are carried over automatically the first time each code is used.
  - **Give every change a `cid`** (any unique text, e.g. `"cid": "lunch-2026-12-18-1"`) in `/trainer/change`. Sending the
    same `cid` again (a retry, a double press of Send) never makes a second copy, even after it has gone in.
  - **`entry.meal` must be one of `Breakfast`, `Lunch`, `Snack`, `Dinner`** (COACH's meals). The phone now also fixes
    other spellings ("breakfast" → Breakfast, "Drinks" → Snack, none → by the time it was sent), and once repaired any
    trainer-added foods saved before this with a meal COACH doesn't use.
  - `/trainer/view` (and a `denied`/`pending` answer) now includes `seen`: when the client's phone last checked in.
    Changes go in when that phone next opens COACH; it checks every minute while it's open and changes are switched on.
  - Changes still need the client's "Let … log food and make changes" switch on. There is no per-change approval prompt.
- New saved key **`coachskipdays`** = `["2026-12-17", ...]`: days the user chose to skip (no food logged, not to be counted).
  A skipped day counts toward nothing: not a missed day, not a streak break, not in averages, the weekly budget,
  reviews or hydration averages; it settles the weekly review / target check like a ticked day. A day with food on it
  is never treated as skipped, whatever the list says. Muse may add or remove days here.
- New keys `coachpt:applied` (ids of trainer changes already applied on this phone, so none is applied twice) and
  `coachpt:mealfix` (`"1"` once the meal repair has run). Both synced; leave them alone.
- The trainer's copy of each day now carries `skip: true` for a skipped day.

## v221 — Food library
- New saved key `coachlib:amount` = `{"mode":"g","g":100}` or `{"mode":"portion"}`: the amount last picked in the Food library
  (1 g, 10 g, 100 g, 1 kg, any typed weight, or a normal portion). Synced like any coach key. A display choice only:
  changes no food, target or score. Muse can leave it alone.
- The library itself is read-only. It ranks foods per nutrient straight from the built-in food tables (UK CoFID,
  Australian AFCD, USDA FoodData Central) and COACH's own food list. Nothing new is stored about foods.
- Food photos come from Wikipedia on the phone and are cached in `coachthumbs` (never synced, as before).

## v220 — COACH suggests wording
- No new keys. In `museSyncInsights().coachSuggests.links[]` each link now also has `says`: the full plain sentence
  shown in the app (e.g. "Better after at least 1.5 g per kg of carbs the day before"). `after` stays as before
  (the phrase only). Use `says` when telling Bailey about a link.

## v219 (17 Dec 2026)
- New saved keys: `coachcs:snooze` = {suggestion key: 'YYYY-MM-DD' it stays quiet until}; `coachcs:log` = [{date, key, t, from, to}] changes accepted from COACH suggests. Keys: kcal, protein, carbs, water, h-fat, h-protein, h-carbs, h-water, h-plan.
- Insights: `coachSuggests` = {targets[], habits[], sessions, metric ('strength' or 'energy'), ready, links[{better, after, lag, confidence, effect, with, without, sessionsWith, sessionsWithout}]}. Read-only; worked out from the log. Muse should never apply a suggestion without Bailey saying so.

## v228 (19 Dec 2026)
- No new saved keys. Food entries are unchanged in shape.
- Health log (`coachdiag`): new event `add-slow` = {ms, res} when a food took over 1.5 s to be confirmed saved
  (`res: 'slow'` means over 4 s). Muse can mention it if it keeps happening; nothing to fix by hand.
- Plain foods whatever the brand: a single-ingredient packet (chia seeds, walnuts, oats, lentils in water...) now
  borrows its missing nutrients from the food tables when its calories, protein and fat agree. As before this is
  done when the log is READ, never written: stored entries still hold only what the packet said. Borrowed figures
  are marked `typical` inside the phone's fill (`gapFill.typical`); nothing new reaches the sync files.
- Muse adding food: unchanged. A plain food named plainly (e.g. "Chia seeds") gets the same filled nutrients on the phone.

## v229 (19 Dec 2026)
- Look only: new body stages on Today. No new keys, nothing new synced.

## v230 (19 Dec 2026)
- No new keys. Nutrient targets changed (fibre 35 g flat; B12 4 ug; B6 1.7 mg; potassium 3,500 mg; selenium 70 ug;
  copper 1.6 mg; vitamin E 13 mg; choline 400 mg; trans fat <1% of energy; MUFA 12% / PUFA 6% of energy;
  cholesterol shown but not judged). Insights that report targets carry the new figures.

## v231 (20 Dec 2026)
- **New saved key `coachcheckin`** (synced automatically, `coach/store/coachcheckin.json`): the morning check-in, by date.
  `{"2026-12-20": {"bed": "23:00", "wake": "07:00", "sleepH": 8, "energy": 4, "mood": 3, "sore": 2, "u": <ms>}}`.
  Every field except `u` is optional (skippable). `sleepH` is worked out from bed/wake. Energy, mood and sore are 1–5
  (sore: 1 = fresh, 5 = very sore). Muse may add or edit a day; keep `u`.
- Trainer/Muse snapshot (`ptSnapshot`) now carries `checkins` (the last 30 days).
- Time on food: no new field. The existing `at` (logged, today only) and `eat` (when actually eaten) are now shown quietly on each entry as HH:MM.
- Custom charts, Fill my gaps, quick text logging: nothing saved, nothing new to sync (quick text adds normal entries only after the confirm list).
- Look: one shared set of radii for sheets, cards and buttons. Startup order changed (food tables load after Today shows). No data change.

## v232 — coach's program (21 Dec 2026)
- Four routines from Bailey's trainer's Google Sheet (Block 1): ids `p1-upper1`, `p1-lower1`, `p1-upper2`, `p1-lower2` in `coach/store/coachtrain_routines.json`.
  Each starts with a 3-item warm-up circuit (`wu: true`, same `ss: "A"`, `rest: 0`), then the working exercises: 3 sets, `rir: 1`, plus `reps`, `tempo` and `rest` (seconds) exactly as in the sheet. Routine field `circ` is the circuit's note.
- One-time switch: on first open of v232 the routines that were there are copied unchanged into a new key `coachtrain:routines-archive` (`coach/store/coachtrain_routines-archive.json`), and `coachtrain:program1` marks it done. Nothing else is touched; finished workouts are never changed.
- Exercises: 26 new library rows (the trainer's own names, e.g. "Pull-up (Pronated Grip)", "Goblet SS"). Library only, no saved data.
- Live workout: each exercise copies `reps`, `rir`, `tempo`, `wu` from its routine; `wu` exercises start as warm-up (`t: "w"`) sets. Saved workouts keep these fields; nothing reads them back except the screen.


## v234 — plan week sessions, Copy for sheet (21 Dec 2026)
- `coachplan:weeks` (already synced): each week may now also hold `rt` = {"YYYY-MM-DD": "<routine id>"} (p1-upper1, p1-lower1, p1-upper2, p1-lower2). Optional; older weeks have none. A week is "needs fixing" unless it has the four sessions once each on four days; it is never auto-changed.
- HQ file `coach-plan.json`: weeks now may carry `sessions` {date: "Upper 1"}. Other fields are unchanged.
- Routine exercise "Goblet SS" became "Goblet Split Squat" in `coachtrain:routines` (his p1-lower2). Finished workouts keep the old name.
- Copy for sheet saves nothing; no new keys.

## v236 — RIR per set (21 Dec 2026)
- Finished workouts (`coachtrain:w:<id>`) and the live workout: a working set may now carry `rir` (number 0-10, or "" if not typed). Optional; older sets have none. No new keys.

## v239 (21 Dec 2026)
- Look only: planned days on the Eat or Train page. Reads the existing Week Lock plan (`coachplan:weeks`). No new keys.

## v240 (21 Dec 2026)
- No new keys. Stretches, mobility moves and circles (name contains "stretch", "circles" or "child's pose") are now check-only: a workout stores them as ONE set `{t:'n', done:true}` with no kg, reps or sec. Old workouts that logged them with reps still read fine. Muse adding one of these to a workout: one set, `done: true`, no numbers.

## v241 (21 Dec 2026)
- No new keys. Warm-up items (`wu: true`) that are not stretches keep their sets but each set is only ticked: `{t:'w', done:true}`, no numbers. Old warm-ups with saved kg/reps still show them.

## v242 (21 Dec 2026)
- **New saved key `coachtrainlogas`** (synced automatically): `{"Banded Lat Stretch": "one", "Pull Up": "full"}`: how each exercise is logged. `"one"` = one tick, `"sets"` = each set is a tick, `"full"` = kg/reps (or time/km). Only exercises the user changed (plus any he switched) are in it.
- A saved workout exercise can carry `"mode"` (same values). Muse: a `one` exercise has a single set `{done:true}` and no numbers.

## v247 (22 Dec 2026)
- New key `coachfaults`: COACH's own fault log, a list of `{at: "file:line" (in _source/src/js), msg, v: version, n: times, first, last (ms), crash?: 1}`. Written by the app only. Muse: read it if something seems wrong, don't edit it.
- **Every push to `main` is now tested on GitHub** (`.github/workflows/tests.yml`), Muse's too. Change `_source/`, bump `VERSION`, and commit the built files with it: a push where `index.html` isn't what `_source` builds fails. Failures open an issue called "COACH tests failed".
- The next-weight suggestion now uses each set's `rir` and the routine's `reps` and `rir`.

## v246 (22 Dec 2026)
- No new keys. `coachtrain:prefs` can carry `focus` (true = workouts open in Focus mode) and `blockMon` (`YYYY-MM-DD`, the Monday of week 1 of the training block, only if Bailey corrected it).
- Sets logged in Focus mode are saved exactly like sets logged in the list. "Your usual" adds ordinary food entries.
- On an open today the Home score is shown as "points so far"; the number and its parts are worked out as before.

## v245 (22 Dec 2026)
- No new keys. `coachtrain:gyms` (`best`, `asked`): `Preacher Curl (Barbell)` is now `Preacher Curl (EZ Bar)` there too. `coachtrainrenamed` gains `gyms: 1` once done.

## v244 (21 Dec 2026)
- New key `coachtrainrenamed` (map old name → new name, set once the rename ran). Muse: exercise `Preacher Curl (Barbell)` is now `Preacher Curl (EZ Bar)` everywhere (workouts `coachtrain:w:<id>`, `coachtrain:idx` `x`, routines, `coachtrainlogas`). Treat the old name as an alias. 62 new exercise names in the library (Base (Equipment) pattern).

## v243 (21 Dec 2026)
- No new keys. Any weight/reps exercise can now carry `rir` on its sets (was program exercises only); same field as v237.

## v258: widget.json
`widget.json` (repo root, not inside `coach/`) is a read-only summary for the iPhone widgets, rewritten by the app after a sync. Muse should not edit it.

## New address (31 Dec 2026)
- COACH is also served at https://coach.bailey-walsh.workers.dev (Cloudflare Worker `coach`, passes through GitHub Pages, no data kept). Same app, same sync files. Needed so iPhone links open the right app.

## v259
- Files are read 8 at a time. No change to the files, their format or the rules.
