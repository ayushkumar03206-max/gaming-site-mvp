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
| 13 | Console (low) | Tower Builder | Rotating or resizing the window during a run logs a Chrome "avc1" video-encoder message (from the shared clip recorder, seen in one resize test). The game keeps running; the effect on the saved clip was not checked | Open (low) |
| 14 | Content (low) | Gummy Grid page | The jelly tip said squares at the edge of the jelly are in fewer possible lines. That is not true for the small jelly shapes; what counts is the edge of the board | Fixed on branch 2026-12-23 (live page still has the old tip) |
| 15 | A11y (minor) | Search page | Result titles were h3 directly under the h1 (skipped a heading level) | Fixed on branch 2026-12-24 (hidden h2) |

Phone check 2026-12-12 (live, 360x640 and 640x360, all 15 games): no page-level overflow, no unlabelled buttons, 0 JS errors. Menus taller than a landscape phone (Wayblocker, Chroma Shift, Car Parking) scroll inside their panel and every button can be reached, so that is not a bug. A one-off 404 on the first Brick Breaker load did not repeat.

Live checks 2026-12-11: 0 JS console errors on the homepage, the Snake Arena page and all 15 play builds; 0 broken links.
