# Bug tracker

| # | Severity | Area | Bug | Status |
|---|---|---|---|---|
| 1 | Content | Snake Arena page | 2-player versus mode listed under Modes but never explained | Fixed on branch 2026-12-11 |
| 2 | Content | 12 game pages | "Online play not available yet" made the site look unfinished | Fixed on branch 2026-12-11 |
| 3 | A11y (minor) | site pages, mobile | Footer, breadcrumb and game-card title links were 19–23 px tall (under the 24 px WCAG 2.2 minimum) | Fixed on branch 2026-12-12 (min-height 24 px) |
| 4 | A11y (minor) | Tile Fusion, phone landscape | Sound button squeezed to 29 px wide | Fixed on branch 2026-12-12 (flex-shrink: 0) |
| 5 | A11y (minor) | Chroma Shift | "Reset progress" button 19 px tall | Fixed on branch 2026-12-12 (min-height 32 px) |
| 6 | A11y (minor) | Rush Arena | Music volume slider 16 px tall | Fixed on branch 2026-12-12 (height 32 px) |
| 7 | Test infra | tests/e2e/wayblocker.e2e.js | Run with `--test-name-pattern=pathforge` hung after all 5 matched tests passed; stopped by hand. Not a site bug | Open (low) |
| 8 | Test infra | tests/e2e/kit-games.e2e.js, share.e2e.js (chess) | Desktop chess launch sometimes times out waiting 30 s for the game iframe to be visible. Same on the code before 2026-12-14; 0 failures in 12 separate launches; passes on rerun. Also: e2e against a production build fails on CORS from the multiplayer health check, so build with `--mp-server ""` for local e2e | Open (low) |
| 9 | Function (medium) | All games page | Category filter chips changed state but all 15 cards stayed visible (.card display:flex overrode the hidden attribute) | Fixed 2026-12-16 (9921995, global [hidden] rule + test), live |
| 10 | Visual (minor) | Fruit Slice | Cut halves were drawn at the fruit's old spin angle, so the cut did not follow the swipe, and after a horizontal swipe the halves overlapped | Fixed 2026-12-16 (drawing only), live |
| 11 | Visual (minor) | Brick Breaker, phones | The side rims of the arena frame were off screen | Fixed 2026-12-16 (board about 3% smaller, full frame visible), live |
| 12 | Visual (minor) | Memory Match | Matched cards looked grey and washed out (75% opacity over the dark table) | Fixed on branch 2026-12-17 (opaque, green edge and tick) |
| 13 | Function (low) | Replay videos, canvas games | Rotating the phone or resizing the window during a run changed the size of the recorded canvas: Chrome logged an "avc1" encoder error and the replay could be missing (reproduced in Noodle Snek and Highway Rush; first seen in Tower Builder). At 1920x1080 with 2x pixels no replay appeared at all | Fixed on branch 2026-12-26 (records a fixed-size copy, at most 1280 px; new browser test fails on the old code), live since 2026-12-26 |
| 14 | Content (low) | Gummy Grid page | The jelly tip said squares at the edge of the jelly are in fewer possible lines. That is not true for the small jelly shapes; what counts is the edge of the board | Fixed 2026-12-23, live since 2026-12-25 |
| 15 | A11y (minor) | Search page | Result titles were h3 directly under the h1 (skipped a heading level) | Fixed 2026-12-24 (hidden h2), live since 2026-12-25 |
| 16 | Function (low) | Replay videos, first run after opening the browser | Chrome's video encoder took about 3-4 s to start on the test PC, so a first run of about 3 s gets a very short clip or no replay button (no replay in 1 of 5 first runs on the new code, a 0.2 s clip in one on the old code). Later runs are fine. Same start delay before the bug #13 fix | Open (low) |
| 17 | Test infra | tests/e2e/party.e2e.js | A test sometimes waited 30 s for a game that had already loaded, because the check began while the iframe was still blank. Not a site bug | Fixed on branch 2026-12-26 (waits for the game address first) |
| 18 | Function (medium) | Wayblocker, with approval #19 | The chosen opponent and board size were stored together with the win record, so "guests start from zero" also reset them on every visit, although the site says settings stay. An old Wayblocker player name was lost too. Found before the deploy | Fixed on branch 2026-12-27 (settings have their own key; 2 new browser tests fail on the old code), never live |
| 19 | Content (low) | Puzzle category, Categories page, with approval #19 | "Leave and resume later" (Number Melt) and "remember your best result" were no longer true once progress ends with the tab | Fixed on branch 2026-12-27, never live |
| 20 | Test infra | tests/e2e/wayblocker.e2e.js (PF-04) | The test pressed Magenta's first key right after Cyan's move; the game ignores move keys for 160 ms after a move, so the key was lost (5 of 6 runs failed, with and without the 2026-12-27 changes). Not a site bug | Fixed on branch 2026-12-27 (test waits first) |
| 21 | Content (low) | Terms, Privacy, Privacy settings, 5 guides, 3 descriptions | After the login went live: old date on Terms, settings and login state not listed as stored on the device, "only in your browser" in Privacy settings; 5 guide titles over 65 characters; 3 very short search descriptions | Fixed 2026-12-27 (9aa35ed), live |
| 22 | Test infra | all browser tests | Tests that failed now and then: the local server had no custom 404 page, waits of 3-10 s were too short on a busy PC, Chrome's shutdown could hang (also #7, #20) | Fixed on branch 2026-12-27; `python scripts/test_all.py` runs everything |

Phone check 2026-12-12 (live, 360x640 and 640x360, all 15 games): no page-level overflow, no unlabelled buttons, 0 JS errors. Menus taller than a landscape phone (Wayblocker, Chroma Shift, Car Parking) scroll inside their panel and every button can be reached, so that is not a bug. A one-off 404 on the first Brick Breaker load did not repeat.

Live checks 2026-12-11: 0 JS console errors on the homepage, the Snake Arena page and all 15 play builds; 0 broken links.
