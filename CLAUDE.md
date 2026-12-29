# COACH — notes for Claude

Read this first in any chat about COACH. The short handover (current state, rules, open items) is imported at the bottom.
Full version history: `_source/HISTORY.md`, read only when needed.

## The setup (same as Jot, from Nov 2026)
1. **This repo IS the current app.** `baileywalsh-maker/COACH`, hosted on GitHub Pages at
   https://baileywalsh-maker.github.io/COACH/ (case-sensitive). No zips, no uploads.
   - Repo root = the live files (`index.html`, `sw.js`, `foods.<hash>.js`, `packets.<hash>.txt`, icons…).
   - `_source/` = the source, as plain files. GitHub Pages doesn't publish `_` folders.
2. **Claude pushes straight to `main`.** He uses COACH on his phone and his computer (linked, v248). He opens it,
   closes it once, and the next open is the new version (about a minute after the push).
3. **Muse runs COACH day to day and can change its code too.** Before any change:
   `git pull`, then read the recent commits (`git log`) and `_source/MUSE_CHANGES.md`
   (no need to open the large `_source/COACH_SYNC.md` unless the change touches saved data or sync). Never assume the code is where you left it. Build on what's in `main`,
   keep any Muse changes, and mention them to Bailey in one line.
   **Then read the fault log**: `coachfaults` in the private `coach-sync` repo (see `COACH_SYNC.md`, v247), and any open
   "COACH tests failed" issue. Fix what they show, without being asked, and tell Bailey in one line.
4. **Pull again right before pushing**, so nothing Muse did in the meantime is lost.
5. **Every update:** run the tests (add tests for anything new), bump `_source/VERSION`, and never
   wipe or break data already saved on his phone (same keys, same entry shapes; new features use new keys).
6. **Keep this file up to date** whenever the setup or the app changes.
7. **Mockups and demos go on ONE page: "COACH designs"**
   https://claude.ai/artifact/JPNdyYgguyEKx27A8FbQ1F. Republish to that link every time and never
   make a new one. Show the real app (built from the real code), not a drawing. Old ideas get replaced.
8. **What Bailey gets back:** a short summary of the changes, plus a picture if something visual
   changed. No zips. No handover docs unless he asks or the chat is getting full.
9. **This repo is PUBLIC.** It must never hold personal data, keys, tokens or backups.
   Before each push, check the diff for them. (Last full scan of the history: clean, Nov 2026.)
- **Project rule (24 Nov 2026): every change must be expressed in the Muse sync files on GitHub** (`coach/` folder in the
  private `coach-sync` repo) so Muse connects fully. Any new saved data uses a `coach…`/`calorie…` key (synced automatically)
  or gets its own part; update `_source/COACH_SYNC.md` in the same build. The `v145sync` test fails if a saved item
  doesn't reach the files (only secrets, caches and rebuilt lists may stay out).
- **Facts for all apps** (hosting, accounts, cancelled services, standing rules) live in the APPS project doc
  `claude/APPS-shared-notes.md`. Read it at the start; add any new shared fact there the same day. Netlify is cancelled.

## How to ship an update
```
git pull
# edit files under _source/ (bump _source/VERSION)
bash _source/ship.sh      # builds, tests against the live files, copies the build into the root
git add -A && git commit -m "vN" && git pull --rebase && git push
```
- `ship.sh` needs Python 3, Node and Playwright with Chrome (set `CHROME=` / `NODE_PATH=` if needed).
- GitHub runs the same tests on every push (`.github/workflows/tests.yml`) and opens an issue if one fails.
- Commit message = the version, e.g. `v147`.
- `ship.sh` keeps the `foods.<hash>.js` / `packets.<hash>.txt` that this version and the last one use, and removes older ones.
- Rolling back = revert the last commit. Every version stays in the history.
- Demo: run `python3 _source/demo/make_demo.py` (after a build; add `demo/ideas.js` / `ideas.css` for unbuilt ideas),
  and publish `_source/demo/coach_demo.html` to the "COACH designs" link above.

@_source/COACH_handover.md
