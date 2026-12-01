# Wayblocker: development report (2026-11-29)

Upgrade of the existing **Pathforge** game into **Wayblocker**. Only this game was changed, plus three small shared
pieces it needs (listed under "Other files touched"). **Live on https://gridlightarcade.games/games/pathforge/ since 2026-11-29.**

## 1. Development summary

| Area | What changed |
|---|---|
| Name and look | Wayblocker everywhere the player sees a name (menu, page title, site page, HUD, result, replay, video). Neon board with a gradient frame, glowing goal rows, 3D-style tokens that glide between cells, golden sparks, energy-barrier blockers. |
| Bugs PF-01 to PF-05 | All fixed and covered by automated tests (section 2). |
| Block counter | Cube icon in the player's colour + the exact number + the word "blockers"; animates on every change (section 3). |
| Blockers | Glowing bars in the colour of the player who placed them; horizontal on their own or in a row, vertical in a column, and joined into continuous walls. The rules are unchanged (section 6). |
| AI | Four levels: Easy, Normal, Hard and a new Expert (alpha-beta search). Tested by tournaments (section 4). |
| Local 2 players | Cyan = W A S D, Magenta = arrow keys; the other player's keys are ignored; one move per key press. |
| Online | Real server-side multiplayer: create a room, share the code, ready, start; the server checks every action. The host picks 7×7 or 9×9. A reload rejoins the match. |
| Replay | After every match (AI, local, online): watch it step by step, download it as a video (MP4 in Chrome, otherwise WebM) or as a replay file. One replay per browser tab; it is gone when the tab closes. |

**Kept on purpose:**
- The page address stays `/games/pathforge/`. Old links, Google's index and the AdSense review keep working.
- The rules are unchanged: move or block, vaulting, sparks (+1), route protection, 7×7 / 9×9, turn limit.
- Saved win/loss records are kept (same storage key); Expert gets its own record.

**Other files touched (shared, small):**
- `site_src/player.js`: after Share and after leaving fullscreen, the keyboard goes back to the game (PF-03).
- `site_src/site.css`: the Wayblocker box fits the screen height (rules scoped to this game only, PF-02).
- `games/_kit/gl-mp.js` + `server/`:
  - Optional room settings: board size, whitelisted by the server.
  - `GLMP.hasSession()` for rejoin after reload.
  - New server adapter `server/src/games/wayblocker.js`.
  - Tic Tac Toe and Chess behave exactly as before (their online tests pass).

## 2. Bug fix report

| ID | Problem | Cause | Fix | Status |
|---|---|---|---|---|
| PF-01 | Rows with sparks were taller (7×7: 104 vs 60 px; 9×9: 76 vs 41 px) | The spark ✦ was text sized from the board width, so it stretched its grid row | Fixed square grid tracks (`--cell` px); sparks, tokens and blockers are absolutely positioned and can't change a cell. Cell size is computed from the space available. | **Fixed.** Test: one cell size on 7×7 and 9×9, unchanged after collecting a spark. All 14 screen/board combinations show one square size. |
| PF-02 | Part of the game was off-screen on a laptop | The site box was 760 px tall regardless of the window; the board was sized from `innerHeight − 150` | Box height capped to the window (`100svh − 150px`) on desktop and uses the phone's height on phones. Inside, the board takes exactly the space left between HUD and controls. | **Fixed.** HUD, whole board, controls and message fit at all 7 sizes; no horizontal overflow (section 8). |
| PF-03 | After Share / Restart / Fullscreen, arrow keys scrolled the page | Focus stayed on the site's button outside the game | Focus returns to the game after Share (also with the system share sheet) and when fullscreen ends (button or Esc). The game also refocuses its board when the frame regains focus. Arrow keys never scroll while the game is open. | **Fixed.** Test: after Share, Restart, Fullscreen and exit, the next key moves the runner and arrows don't scroll the page. |
| PF-04 | After the end, the status still said "Your move" / "Cyan to play" | Status text was not refreshed at the end | "Game over" (or "Draw") status, a message naming the winner, the winning token pulses. Blocker / Path / Undo are disabled and greyed out; clicks and keys do nothing. | **Fixed.** Test: controls disabled, no move accepted after the end. |
| PF-05 | Menu dropped an active match with no warning | Menu went straight to the menu | "Are you sure you want to leave this match?" with **Continue playing** / **Leave match**. Online it warns that leaving gives the win to the opponent. Before the first move, Menu leaves directly. | **Fixed.** Test: Continue keeps the match, Leave ends it. |

## 3. Block counter report ("5 that looks like 6")

- **The counting logic was correct.** Automated tests confirm that the stock starts at 5 (7×7) or 8 (9×9) and that placing a blocker removes exactly one. A spark adds exactly one, the count never goes below zero, and the AI follows the same rule.
- **The mismatch was visual.** The old HUD showed a small purple `◆` glyph squeezed against the digit. Purple was the same colour as every block on the board, for both players, with no label. At small sizes the glyph reads like an extra character or digit, and nothing said that the number meant "blockers left".
- **Now:**
  - A cube icon in the player's own colour and a bold number with tabular digits.
  - The word "blockers", hidden only on very narrow HUDs.
  - An accessible label ("5 blockers available").
  - The number bumps when it rises (spark) and dips when it falls (blocker placed).
  - Sparks are gold stars, so the two can't be confused.
- **Tests:** unit tests for the counts, and a browser test that checks the number shown equals the real stock.

## 4. AI intelligence report

All levels see only the public board; nothing in this game is hidden, so there is nothing to cheat with. All levels always take an immediate win.

| Level | How it decides |
|---|---|
| Easy | Mostly follows its shortest route, sometimes a random move, places a block only ~12% of the time. Beatable. |
| Normal | Looks one move ahead. Scores race lead (route lengths), blockers in hand, small randomness so games differ. |
| Hard | Looks two moves ahead (its move + your best reply) over moves and blocks on and next to your shortest route. |
| Expert | Iterative-deepening **alpha-beta search** on a time budget (≈0.6 s on 7×7, ≈0.9 s on 9×9; usually answers in 0.1–0.35 s). Candidate blocks are taken from **every** shortest route of the rival plus the cells next to the rival, ranked by how much they lengthen the rival's route versus its own. The evaluation weighs route lengths with tempo, and blockers in hand (tuned: a blocker in hand ≈ 1.5 steps of lead, so it saves them for the decisive moment). It also counts a small pull toward nearby sparks. It "adapts" by evaluating the actual position each turn; it does not learn across games. |

**Tournaments** (both colours equally, fixed seeds, `tools/wayblocker-tournament.js`):

| Pairing | 7×7 | 9×9 |
|---|---|---|
| Easy vs Normal | Normal 18–2 | Normal 19–1 |
| Normal vs Hard | Hard 20–0 | Hard 20–0 |
| Hard vs Expert | **Expert 20–0** | **Expert 19–1** |

- The first Expert version only edged Hard (6–4 and 5–4). The problem was that it valued blockers too low and spent them early.
- Tuning with `tools/tune.js` fixed that.
- A short version of this ladder runs in the unit tests on every CI run.
- Unit tests also check that Expert:
  - Plays only legal actions.
  - Answers within budget.
  - Wins in one move when it can.
  - Blocks a rival who is one step from winning.

## 5. Multiplayer report

**Same device (tested, local):**
- 2-player mode with turn indicator, player names and colours, separate keys (WASD / arrows), one move per key press, and correct counters.
- Winner screen, Play again, and the leave confirmation.
- Covered by browser tests on desktop and the phone viewport.

**Different devices (tested with two separate browsers against a local copy of the server):**
- **Room flow:** create room with board 9×9, then join by code, ready and start; the lobby shows "Board 9 × 9".
- **Same match on both devices:** both see the same board, size, sparks and pawns. Host = Cyan, guest = Magenta; colours swap on rematch.
- **Server enforces the rules:**
  - The guest has no move targets on the host's turn.
  - Moves out of turn, illegal moves, blocks on occupied cells, route-sealing blocks and unknown actions are refused by the server (unit tests).
- **Blocker counter sync:** a blocker placed by the host appears on the guest's board, and both counters update (8 → 7).
- **Reconnection:** the guest reloads mid-match and is back in the same match automatically.
- **End of match:** played to the end, both devices show the same result and the online replay works.
- **Disconnects:** a "your opponent disconnected" notice appears; the existing room system gives about 60 s to come back before forfeiting.
- **Hosted server, after deploy:** the same two-browser test passed on the live site against `https://gridlight-mp.onrender.com`, with all 6 online tests passing (Tic Tac Toe and Chess included).
- **Clock bug found and fixed:** the live run exposed a real bug. A device whose clock ran behind the server kept the Blocker button disabled after the countdown. The game now follows the server's clock, and the test runs the host with a clock 5 minutes slow.

## 6. Graphics report

Screenshots are in `docs/wayblocker/`:
- **Before:** `before-menu.png`, `before-game-9x9.png`. These show the uneven rows and the cut-off bottom.
- **After:** `after-menu.png`, `after-game-9x9.png`, `after-mobile.png`, `after-result.png`, `after-replay-mobile.png`.

What changed visually:
- **Board:** equal square cells, rounded with depth, a cyan-to-magenta glowing frame, and clearer goal rows (cyan top, magenta bottom).
- **Tokens:** glossy 3D spheres with glow and a soft shadow. They glide to the new cell; the active token pulses and the winning token pulses brighter.
- **Sparks:** gold four-point stars with glow; on pickup a ring bursts with "+1" and the counter bumps.
- **Blockers:** neon energy bars in the placing player's colour, with a bright core line. They animate in when placed and are horizontal alone or in a row, vertical in a column, with joints that bridge the gaps.
  - **Design decision:** in this game blockers occupy *cells*, not the edges between cells as in your third reference screenshot. Switching to edge walls would change the rules, so the look follows the reference while the rules stay the same.
- **Menus:** premium buttons, a confirmation dialog, a result screen with replay and download buttons, and fade/pop animations.
- **Reduced motion:** with "reduce motion" switched on in the system settings, the animations turn off.

## 7. Replay report

- **Recording:** the game records the list of actions from the starting position. A replay is rebuilt by re-applying those actions with the real rules engine, so it is the actual match, not a new game. On loading, a replay file whose moves don't follow the rules, or whose result doesn't match, is refused (tested with a tampered file).
- **Viewer:** play/pause, restart, step back/forward and a timeline slider, with a move counter and a short caption per move ("Cyan placed a blocker"). Keyboard: ←/→ step, Space play/pause, Esc close.
- **Download video:** the replay is drawn frame by frame on a hidden canvas and recorded with the browser's MediaRecorder (about 0.65 s per move plus a final hold). Chrome 158 (tested) produces **MP4**; browsers without MP4 recording produce **WebM**, with a note saying so. If a browser can't record video at all, the replay file is saved instead.
- **Download replay file:** a small `.json` file. "Open a replay file" in the menu plays it again on any device.
- **Temporary storage:**
  - Exactly one replay is kept, the latest, in `sessionStorage` for this tab only.
  - It survives a reload of the same tab and disappears when the tab or browser is closed.
  - A new tab starts with none, and nothing goes to `localStorage` or any server.
  - All of this is covered by a browser test.

## 8. Responsive testing (automated, Chrome, 7×7 and 9×9)

| Screen | 7×7 cell | 9×9 cell | HUD / board / controls fit, no overlap, no horizontal overflow, one cell size |
|---|---|---|---|
| 1920×1080 | 78 px | 59 px | ✅ |
| 1366×768 | 59 px | 44 px | ✅ |
| 1280×720 | 53 px | 40 px | ✅ |
| 1024×768 | 59 px | 44 px | ✅ |
| 768×1024 | 74 px | 56 px | ✅ |
| 390×844 (touch) | 42 px | 32 px | ✅ |
| 360×800 (touch) | 38 px | 29 px | ✅ |

- These are emulated viewports in desktop Chrome, not real phones.
- On a 360 px phone the 9×9 cells are 29 px, below the usual 44 px touch target. It's usable but tight, and 7×7 is the comfortable choice on small phones.

## 9. Remaining issues / not verified

- **Real devices:** no real phone or tablet tests (iPhone Safari, Android Chrome); everything above ran in desktop Chrome with emulation.
- **Video:** in this run MP4 was verified only in Chrome. Safari and Firefox are expected to record MP4 or WebM respectively, but this was not tested.
- **Live-network test runs:** on the live site, two browser tests each failed once and passed on reruns (3/3 for one of them). The cause was test timing under load; the test now waits longer between key presses.
- **Expert "adapts to the player"** by evaluating each position, not by learning a player's style across games.
- **No clocks or timers** in online matches (none existed before either).

## 10. Quality score (my assessment, out of 10)

| Category | Score | Note |
|---|---|---|
| Gameplay | 9 | Rules unchanged and fully tested; faster, clearer feedback |
| AI intelligence | 9 | Four clearly separated levels, proven by tournaments |
| Board design | 9 | Equal cells, depth, glow |
| Blocker design | 8 | Joined neon walls; cells, not edge walls (rules) |
| Play zone UI | 9 | Fits every tested size; confirm dialog; disabled states |
| Multiplayer | 9 | Full flow tested with two browsers on the live site and the hosted server |
| Replay system | 9 | Viewer, MP4/WebM video, file, session-only storage |
| Performance | 9 | Expert ≈0.1–0.35 s per move; no frame drops seen |
| Mobile responsiveness | 7 | Fits and works; 9×9 cells small on 360 px; no real-device test |
| **Overall** | **8.5** | |

## 11. Final release status

- **Development completed:** yes.
- **Testing completed:** yes for automated tests, locally and on the live site with the hosted server. Not covered: real devices.
- **Pending external configuration:** none.
- **Remaining known bugs:** none confirmed.
- **Released:** yes, live on 2026-11-29. The only remaining check is one real-phone play-through by the owner.

## 12. Update 2026-11-29: two-cell walls replace cell blockers (owner's request)

The owner asked for blockers that lie **between** cells, horizontal or vertical, each blocking **two cells at once**,
and chose to replace the cell blockers completely.

**Rules now (engine `games/pathforge/pathforge-core.js`, used by the browser, the AI and the server):**
- **What you can do on a turn:** move one cell, or place a wall from your stock (5 on 7×7, 8 on 9×9; sparks give +1).
- **Placement:** a wall sits on the grid lines between cells, is two cells long, and is horizontal (stops up/down moves) or vertical (stops left/right moves).
- **What's not allowed:** walls may not overlap or cross another wall, and may never cut off either player's last route.
- **Vault:** you may vault an adjacent rival only if no wall stands between you, or between the rival and the landing cell.
- **Replay files:** they are now version 2. Old replay files from the cell-blocker version can't be replayed with the new rules and are refused with a message.

**How to place a wall:**
- **Mouse:** press **Blocker**, a pulsing preview follows the pointer between cells, click to place.
- **Touch:** first tap aims, second tap on the same spot places.
- **Keyboard:** **B**, then the arrows aim, **R** turns, **Enter** places.
- **Turning the wall:** in wall mode the second button switches between **Horizontal** and **Vertical**.
- **Not allowed spots:** the preview turns red with ✕, and the message says why ("Walls cannot overlap or cross" / "would seal off a route").

**AI with walls** (all four levels reworked to choose walls that cut the rival's shortest routes):

| Pairing | 7×7 | 9×9 |
|---|---|---|
| Easy vs Normal | Normal 10–0 | Normal 10–0 |
| Normal vs Hard | Hard 10–0 | Hard 9–1 |
| Hard vs Expert | **Expert 20–0** | **Expert 18–1 (1 draw)** |

**Tests added or changed:**
- **Unit tests:** walls block exactly two cell edges, no overlap or crossing, route protection, counters, vault blocked by walls, and Expert legality and speed. The difficulty ladder runs too.
- **Server tests:** wall actions need an orientation; overlapping walls are refused.
- **Browser tests:** placing walls with the mouse (desktop) and with two taps (touch), turning the wall, reasons shown for refused walls, a wall in the replay and in the MP4 video, and online wall sync between two browsers.

## 13. Update 2026-11-29: 10 walls each, name written "Wayblocker"

- **Walls:** every player has **10 walls** on both boards and can never hold more than 10. A spark gives back one used wall; with a full hand the spark stays on the board.
- **Name:** written **Wayblocker** everywhere (site, page title, game logo, video, server). A test fails if "WAYBLOCKER" in capitals appears on the page.
- **AI ladder with 10 walls:**

| Pairing | 7×7 | 9×9 |
|---|---|---|
| Easy vs Normal | Normal 10–0 | Normal 10–0 |
| Normal vs Hard | Hard 10–0 | Hard 9–1 |
| Hard vs Expert | Expert 17–3 | Expert 19–0 (1 draw) |

- **Tests:** logic 105/105, server 26/26, Python 30/30, and online 6/6 (local server). Browser tests: 79/81 in the long run. The 2 failures were in Bubble Shooter and Highway Rush, whose code this change doesn't touch; both passed 2/2 when rerun.

## 14. Update 2026-11-30 / 2026-12-01: tray, erasers, 7 walls on 7×7, easy invite, new address

What changed (owner's requests):

| Area | Before | Now |
|---|---|---|
| Placing walls | Blocker button, then a Horizontal/Vertical toggle | Tray above the board: drag ━ or ┃ onto the board (or tap the piece, then tap the board twice). Keys: B, arrows, R, Enter |
| Erasers | none | 2 per player per match. Drag the eraser onto **any** wall (own or rival's). Uses the turn. The wall is **not** returned to anyone's stock (2 placed + 2 erased = 2 fewer for good). Key: E |
| Walls per player | 10 on both boards | **7 on 7×7**, 10 on 9×9 (`wallsFor(size)`); sparks refill up to that number, never above |
| Wall look | 14 px wall in an 11 px gap: it overlapped the cells and looked like it sat on the blocks | Wider channels (7–16 px), walls ~62 % of the channel so they never cover a cell, anchor dots where channels cross |
| Online invite | Create room form → name → code → both press Ready → host presses Start | **Invite a friend** (one tap) → WhatsApp / Share link → friend opens the link and is in the room → match starts by itself. Code box on the first screen. Rematches still use Ready. Password rooms still possible ("Room options") |
| Address | /games/pathforge/ | **/games/wayblocker/**; old /games/pathforge/ and /play/pathforge/ links redirect, `#join=CODE` invite links included |
| Sharing | download only | **Share video**: phone share sheet (Instagram, YouTube, Snapchat, WhatsApp…) with the MP4 attached; the caption is written in the app. No share sheet (desktop): video downloads, caption copied, app links shown. Optional on-device profile (name + handles) goes into the caption and video; no login, nothing sent to a server |
| Thumbnail | cell blocks | walls, tray pieces and an eraser |

Honest limits: a website cannot post to Instagram/Snapchat/YouTube by itself or "connect" an account without each platform's
own developer approval; the share sheet is the supported way. Internal ids stay `pathforge` (storage key, server game id,
source folder) so records, replays and the live server keep working without a server redeploy.

AI with erasers and 7 walls (7×7, 10 games each, `tools/wayblocker-tournament.js`): Normal beats Easy 8–2, Hard beats Normal
10–0, Expert beats Hard 9–0 with 1 draw. Hard and Expert use erasers when a wall costs them 2+ steps more than it costs the
rival; Easy and Normal never erase (owner: "basic doesn't try much, advanced performs well").

Replays: format v4 stores the wall count; v2/v3 files (10 walls) still replay.

## 15. Update 2026-12-01: AI levels, Expert variety, no more draws

Problems reported: Expert played the same game every time; Expert vs Expert walked back and forth until the turn
limit (Draw); AI at every level sometimes stepped backward; Hard was too easy.

| Change | Where |
|---|---|
| No level ever steps backward or wastes a step: only moves on a shortest route (sideways only when the way is blocked) | `goodMoves()`; Easy/Normal candidates, Hard/Expert root |
| Easy: always walks its best route, rarely walls (10 %, only walls worth 2+ steps), never erases | `chooseAction` |
| Normal: one move ahead + never hands the rival a win on the next move | `winsNow()` safety filter |
| Hard: the Expert search limited to 3 moves deep (was a 2-ply guess) | `chooseAction` → `expertAction({maxDepth: 3})` |
| Expert variety: picks at random (seeded rng) among moves within 3 points of the best; a forced win is always taken | `expertAction` (`TUNE.margin`) |
| Repetition: position history in the state (`hist`, real moves only); a move that recreates a position costs 40, a third time costs 5000 | `posKey`, `seenCount`, `TUNE.repeat/repeat3` |
| Progress bonus: closer to the goal is better when nothing else differs | `evaluateX` (`TUNE.progress`) |
| Blocking walls are always considered when the rival is 1–2 steps from winning (before, a wall that also cost the AI a step was skipped, so Expert could walk into an immediate loss) | `searchCandidates` |
| Tournaments are reproducible: Expert searches a fixed 9,000 positions (about its in-game strength); `--time` uses the real clock | `tools/wayblocker-tournament.js` |

The same `pathforge-core.js` runs in the browser and on the server; the server keeps `hist` but never sends it.
Move time unchanged: Expert 641 ms (7×7) / 916 ms (9×9); Hard ~8 ms; Easy/Normal < 1 ms.

Results (20 games each, both colours, `node tools/wayblocker-tournament.js`):

| Match | 7×7 | 9×9 |
|---|---|---|
| Normal vs Easy | 20–0 | 20–0 |
| Hard vs Normal | 18–2 | 19–1 |
| Expert vs Hard | 16–4 | 16–4 |
| Expert vs Expert | Cyan 7 – Magenta 13, **0 draws**, avg 49.5 turns (max 69 of 147) | Cyan 7 – Magenta 13, **0 draws**, avg 84.3 turns (max 102 of 243) |

Before (old code, same setup): 7×7 one game ran to 147 turns and 9×9 one game to 243 turns, both draws.
Colour balance: Magenta won 13 of 20 Expert mirror games on both boards; with 20 games that is within chance
(p ≈ 0.26), and in Expert vs Hard Cyan won more often (12–8, 14–6), so there is no clear colour bias.

Keyboard side-jump (owner's point 3): this game has no side/diagonal jump rule. With a wall behind the rival there is
no jump at all, so "Can't move there" is correct and clicks offer the same targets. Adding side-jumps would be a rule
change (owner's decision).
