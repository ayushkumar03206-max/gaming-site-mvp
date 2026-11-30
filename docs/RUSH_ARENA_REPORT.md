# RUSH ARENA: development report (2026-11-30)

Upgrade of **Neon Dodge** into **RUSH ARENA**. Branch `feature/rush-arena`.

**Scope:**
- Only this game was changed, plus two small, clearly separated fixes in the site's game player, explained under BUG-01.
- The page address stays `/games/neon-dodge/` and the best-score storage key stays `gl_neon_dodge_best`, so existing records, such as 798, carry over.

**Workflow followed:**
1. Inspect the code.
2. Capture "before" evidence on the live site.
3. Move the simulation into a testable module.
4. Fix the bugs.
5. Measure.
6. Rebrand and redesign.
7. Run the regression tests.
8. Write this report.

**Backup:** the original implementation is the live `main` branch, last commit `095bc58`.

## A. Rebranding

- **Where the name appears:** RUSH ARENA is shown on the start screen (logo), in the in-game page title, and on the site page: title, `<title>`, metadata, breadcrumbs, descriptions, instructions and controls.
  - Loading and error messages on the site use the registry title, so they say RUSH ARENA too.
  - The pause, game-over and result screens carry no game name, by design.
- **Old name removed:** the old name was removed from every user-facing text. Automated test `branding` fails if "Neon Dodge" or "NEON" appears in the game or on its page.
- **Kept on purpose:**
  - The URL slug `neon-dodge` and the storage key, so links, search results and best scores aren't lost.
  - Code file names.
- **Brand:** the Gridlight Arcade master brand (site header, logo) is unchanged.

## B. Bug fix report

| Issue | Status | Evidence |
|---|---|---|
| **BUG-01** Play Now scrolled the page and the sticky header covered the top of the game | **Fixed** | See "BUG-01 details" below. |
| Input "took several seconds" | **Investigated: not a game delay** | See section E. Key-to-movement latency was measured with real browser key events. The automation delay was the tool's own round-trips. |
| Orb moving without input | **Root cause found and fixed** | See "Orb moving without input" below. |
| Diagonal faster than straight | **Confirmed (≈1.41×) and fixed** | See "Diagonal speed" below. |
| "+50" text carrying into the next run | **Confirmed and fixed** | Floating texts weren't cleared on a new run. Now every run starts with no particles, texts, trail, shake or flash. Test: collect a core, restart immediately, and 0 floating texts remain, with bonus 0. |
| Obstacles wrong after a window resize | **Confirmed and fixed** | See "Resize" below. |
| Bottom corners safer | **Confirmed by measurement and fixed** | See section C. |
| Time going backwards at the start of a run (found during this work) | **Fixed** | See "Time going backwards" below. |
| Pause button off-screen on phones (found during this work) | **Fixed** | See "Pause button on phones" below. |

**BUG-01 details:**
- **Before** (live site, 1142×686, `tools/rush-before.js`): the game's top was at y = 0 under the 65 px header. At the centre of the Pause button the browser found the site's **"About" link**. Screenshot: `docs/rush-arena/before-1142x686-playing.png`.
- **Cause:** when the game loaded, the player put keyboard focus on the game frame with a plain `focus()`. The browser then scrolled the page by itself and ignored the sticky header.
- **Fix:**
  - The focus now uses `preventScroll`.
  - The player scrolls once, only if the game isn't fully visible, so the game sits just below the header. All players also get `scroll-margin-top`.
  - The RUSH ARENA box is capped to the screen height (`100svh − 150px`), so the whole 16:10 arena fits.
  - z-index wasn't touched: the site navigation stays on top and works.
- **After:**
  - The game's top is at y = 130, below the header (65), and its bottom at 664, inside 686. At the Pause button the browser finds the game. Screenshot: `docs/rush-arena/after-1142x686-playing.png`.
  - Automated at all 8 sizes: the game is fully visible under the header, the score is visible, Pause works by pointer, and the site navigation is still clickable.

**Orb moving without input:**
- **Cause:** a key released while the game had no focus never sent its "key up" to the game, so the key stayed "held" and the orb kept drifting.
- **Fix:** held keys are now cleared whenever the game loses focus or is hidden.
- **Other checks:** mouse hover doesn't move the orb (only click-and-drag does), and with no input the orb stays still. Both are tested.

**Diagonal speed:**
- **Cause:** the keyboard direction wasn't normalised.
- **Fix:** it is now normalised, so every direction is the same speed.
- **Tests:** a unit test gives a ratio of 1.00, and a browser test with real key presses gives a diagonal/straight ratio under 1.2. The two-key timing adds some noise in the browser.

**Resize:**
- **Cause:** only the orb was clamped to the new size; obstacles kept their old pixel positions.
- **Fix:** the world now lives in arena units, and a resize rescales every object's position, so collisions stay exact.
- **Tests:** a unit test and a browser test, with a viewport change mid-run, check that objects keep their relative place to 6 decimals.

**Time going backwards:**
- **Cause:** the first animation frame's timestamp can be older than the Play click. The run clock then went slightly negative, and "LEVEL 1" briefly appeared as if the level had changed.
- **Fix:** time never steps backwards. A unit test covers it.

**Pause button on phones:**
- **Cause:** the HUD was wider than a 326 px game frame, so Pause was pushed outside it.
- **Fix:** a compact HUD on narrow screens. The 390×844 and 360×800 tests now pass.

## C. Gameplay changes (and why)

| Change | Why |
|---|---|
| Bars may start anywhere in `[−width, arena width]` (was `[−0.3w, W−0.7w]`), with the spawn rate raised by about 15–20% to keep the middle's density | The old range covered the left/right edges only ~30% as often as the middle |
| Shards may enter from 8–92% of the height (was 10–70%), with a gentler vertical drift | The lower third was almost never crossed by shards |
| Bar speed capped at 92 u/s (from level 12, ~2:45) | It grew without limit, so long runs became physically impossible rather than hard |
| Laser warning never shorter than 0.75 s (was 0.65 s) | A fair reaction window at high levels |
| Keyboard movement normalised; no key "stuck" after focus loss | See B |

**Unchanged:**
- One hit ends the run, 10 points per second, +50 per core, and a new level every 15 s.
- Shards come from level 2 and lasers from level 3; lasers aim near the player.
- The forgiving hitbox (82% of the orb), drag-to-steer, and relative touch movement.

**Corner study** (`tools/rush-corners.js`): a player who never moves, 60 runs per spot, average survival:

| Spot | Neon Dodge spawning | RUSH ARENA spawning |
|---|---|---|
| Bottom-left corner | **16.4 s** | 10.6 s |
| Bottom-right corner | 13.1 s | 8.3 s |
| Bottom centre | 10.1 s | 11.2 s |
| Centre | 8.3 s | 9.4 s |
| Top-left corner | 13.4 s | 7.0 s |

The old corners were up to **2× safer** than the middle. Now no spot gives a lasting advantage. A unit test locks this in: the old corner advantage is reproduced, and the new corner stays within 1.3× of the middle.

## D. Graphics and UI (before / after)

Screenshots are in `docs/rush-arena/`:
- **Before:** `before-start.png`, `before-play.png`, `before-over.png`, `before-1142x686-playing.png`.
- **After:** `after-start.png`, `after-play.png`, `after-level3.png`, `after-over.png`, `after-1142x686-playing.png`.

What changed visually:
- **Start screen:** RUSH ARENA logo, short description, Play now, keyboard/mouse/touch controls (each shown only where it applies), best score, music on/off and volume.
- **HUD:** score, best, level (pulses on level-up) and time, plus 🔊 sound and ❚❚ Pause buttons. It is drawn as page elements, updated only when a value changes.
- **Arena:**
  - A glowing frame and a vignette.
  - The static background is drawn once per size instead of every frame.
- **Player orb:** a glossy orb, a pulsing ring and a short light trail. Size and hitbox are unchanged.
- **Obstacles:**
  - Pink bars with a gradient and highlight.
  - Orange shards with a bright core.
  - Lasers: a flashing dashed line, a filling bar that shows how soon the beam fires, and markers at both ends; then a solid red beam with a white core.
  - Energy cores: spinning gold hexagons.
- **Pause screen:** "Game paused" with Resume, Restart, Main menu.
- **Game over:** final score, best score, time survived, level reached, energy cores, "New best!", Play again, Main menu.

## E. Input performance

- **What the audit saw:** the "several seconds" in the audit came from the automation tool. Each scripted step is a round-trip between the test runner and the browser. The game itself was not slow.
- **Measured** with real browser key events (CDP input, the same path as a keyboard): the time from the key-down event to visible orb movement is recorded in the game (`RushDebug.perf().inputLatencyMs`). The browser test requires every sample to be **under 100 ms**. Measured with `tools/rush-latency.js` (10 key presses, twice): **median 8–9 ms, max 21 ms**. That is at most about one frame at 60 Hz.
- **Controls verified by tests:**
  - WASD and arrows.
  - P / Esc pause and resume.
  - Enter / R play again.
  - Enter / Space start.
  - Mouse click-and-drag, and touch drag (emulated).
  - Keys keep working after Restart, Resume, Share and Fullscreen.
  - Arrow keys never scroll the page.
- **Accidental double triggers:** Enter / Space on a focused button only press that button, and key auto-repeat doesn't toggle pause repeatedly.

## F. Scoring

- **Formula:** `floor(seconds × 10) + 50 × cores`, unchanged. Unit-tested, including "a core is counted once".
- **Best score:**
  - Stored under the same key as before, so an existing best of **798 is kept**.
  - Browser test: with 798 stored, a short run doesn't overwrite it, the game-over screen shows 798, and it is still 798 after a page refresh.
  - A higher score replaces the best and shows "New best!".
- **No carryover:** nothing carries between runs, neither score, bonus nor floating text.

## G. Responsive testing (automated, desktop Chrome; touch sizes emulated)

| Size | Whole game under the header | Score visible | Pause not covered + clickable | No horizontal overflow |
|---|---|---|---|---|
| 1920×1080 | ✅ | ✅ | ✅ | ✅ |
| 1366×768 | ✅ | ✅ | ✅ | ✅ |
| 1280×720 | ✅ | ✅ | ✅ | ✅ |
| 1142×686 | ✅ | ✅ | ✅ | ✅ |
| 1024×768 | ✅ | ✅ | ✅ | ✅ |
| 768×1024 | ✅ | ✅ | ✅ | ✅ |
| 390×844 (touch) | ✅ | ✅ | ✅ | ✅ |
| 360×800 (touch) | ✅ | ✅ | ✅ | ✅ |

No real touch device was used.

## H. Performance (measured, `tools/rush-perf.js`, Chrome, 1366×768, 15 s of play)

| | Neon Dodge (live) | RUSH ARENA |
|---|---|---|
| FPS | 61.1 / 60.1 | 60.1 / 60.3 / 61.3 / 60.8 / 60.3 |
| Frame time p50 / p95 | 16.7 / 16.8 ms | 16.7 / 16.8–17.0 ms |
| Script time per second | 49–52 ms | 46–60 ms |
| JS heap | 2.6–2.9 MB | 2.0–2.5 MB |

- **Overall:** with more graphics (trail, gradients, HUD, music), frame rate and cost stay the same, at a steady 60 FPS.
- **Our own work per frame** is measured inside the game: on every frame longer than 40 ms it was **0–1 ms**.
- **Long frames that remain:** a few happen at run start and at the crash. They are the browser starting audio and showing the overlay, not game code.
- **Audio startup moved:** the audio engine is now created on the Play click, before the run's clock starts, instead of at the first sound mid-run.

## I. Remaining issues / not verified

- **No real phone or tablet tested;** touch was emulated in Chrome.
- **One long frame at the start of a run** (≈80–200 ms, while the browser starts audio, before any obstacle exists) and **≈50 ms at the crash.** They are harmless to play, but measurable.
- **Music** is simple synthesised background music (Web Audio, no files). It never starts before the player presses Play and can be switched off; its loudness is a matter of taste.
- **Two site-level changes affect every game page:**
  - Focus without the scroll jump, and the one-time scroll so the game sits below the header when it isn't fully visible.
  - `scroll-margin-top` on the player.
  - These fix the same header problem for all games; all other games' tests still pass.
- **Future ideas (not built, scope kept):** difficulty modes, achievements, an online leaderboard, power-ups beyond energy cores.

## J. Quality score (my assessment, out of 10)

| Category | Score |
|---|---|
| Gameplay | 9 |
| Controls | 9 |
| Obstacle design | 9 |
| Collision detection | 9 |
| Graphics | 8.5 |
| UI/UX | 9 |
| Performance | 9 |
| Responsiveness | 8.5 (no real-device test) |
| **Overall** | **9** |

## K. Release status

- **Development completed:** yes.
- **Bugs fixed:**
  - BUG-01, diagonal speed, stuck key / drift, bonus carryover, resize, corner bias.
  - Plus two found during the work: negative time step, Pause off-screen on phones.
- **Testing completed:** yes for the automated suites (results below). Not covered: real devices.
- **Remaining issues:** none critical or high. Low: the start-of-run audio frame, and no real-device test.
- **Ready for production:** **YES**, after the owner approves the deploy and plays once on a phone.

### Test log (this branch, local build)
- **Unit tests** (`tests/js`): **114 / 114**, including 10 new RUSH ARENA logic tests.
- **Server tests:** 26 / 26.
- **Python build and rights tests:** 30 / 30.
- **Browser tests:** **99 / 101** in one long run, covering the whole site, every game, replay, party mode, Wayblocker, and the 20 new RUSH ARENA tests.
  - The 2 failures:
    - The site's search test still expected the old name "Neon Dodge". It was updated and now passes.
    - Tile Fusion on the narrowest screen timed out once (a slow machine during the long run) and passed on rerun. That game isn't changed here.
- **Stability test** (60 s of play): 61 FPS, our work per frame 0.53 ms on average and 0.9 ms at p95, at most 10 objects on screen.

### Live release (2026-11-30)
- **Deploy:** merged to `main` (09c3db4). The GitHub Pages deploy and CI both succeeded.
- **BUG-01 on the live site** at 1142×686:
  - The game's top is at y = 130, below the header (65), and its bottom at 664, inside 686.
  - At the Pause button the browser finds the game, not "About". Screenshot: `docs/rush-arena/live-1142x686-playing.png`.
- **RUSH ARENA browser tests on the live site:** 20 / 20.
  - On the first run only the branding test failed, because of console noise from Google's ad frames (AdSense is active). The tests now ignore that noise and pass.
  - Live stability: 61 FPS, our work per frame 0.77 ms on average and 1.6 ms at p95.
- **Site tests on the live site:** 21 / 22 on the first run. The Rush Arena touch test timed out once while the ads were loading, then passed 2 / 2 on rerun.
