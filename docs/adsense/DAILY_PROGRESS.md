# Daily progress

## 2026-12-11
Done: audit; branch `adsense-readiness`; tasks 2–5 of master plan. Build, link check, unit tests pass.
Next: roadmap #8 (game-by-game content review), then #9 articles.

## 2026-12-11 (session 2)
Done: live crawl of all 36 sitemap URLs (all 200) and all 15 `/play/` builds (0 JS errors, mobile no overflow); task #8: `data/how_it_works.json` (15 games, every number checked in the game logic) rendered on game pages, +110–195 words each; Snake Arena's 2-player mode is now documented; removed "Online play not available yet"; `tests/test_content.py`. Wrote GAME/SEO/TECHNICAL/ADSENSE_COMPLIANCE/FINAL_READINESS reports. 32 tests, build, link check pass.
Next: #9 articles, then #11b homepage. Blocked on owner: APPROVAL #1, #2, #4, #5.

## 2026-12-12
Done: re-ran the 3 e2e tests that failed under load: all games load (desktop/tablet/mobile) and all 5 Wayblocker tests pass, so they were flakes. Phone-size check of all 15 games in portrait and landscape. Fixed bugs #3–#6 (small touch targets on site pages and in 3 games). Set up a daily 3 PM IST status report (local scheduled task `gridlight-3pm-report`; it runs only while the Claude app is open and the computer is on).
Not done yet: "every internal link" e2e test (the run hung before reaching it; `check_site.py` covers links in the build).
Next (2026-12-13): see PROJECT_MASTER_PLAN — 2 original articles, homepage dedupe (Wayblocker shown 3 times), sitemap `<lastmod>`, PNG share images, Lighthouse run.

## 2026-12-13
Done: roadmap #9 part 1 (commit 1c8ef99). New article page type: `data/articles.json` → `/guides/` index + `/guides/<slug>/` (Article JSON-LD, in sitemap, linked from main nav, footer and the game page). Two articles, written from the code and checked by running it: "How the Chess AI picks a move" (996 words; Casual grabs a defended pawn 20/20 times, Strong finds a mate in two 10/10, Normal 1/10) and "Why every Highway Rush gap is reachable" (984 words; row-to-row time 1.43→0.99 s Easy, 1.17→0.77 s Normal, 0.94→0.62 s Hard vs 0.29 s per lane change). Updates page entry added. New `tests/test_articles.py` (6 tests). All tests pass: 38 Python, 120 JS, build, `check_site: OK (43 pages)`; ads.txt and ca-pub ID unchanged. Mobile screenshot of /guides/: no overflow, 0 JS errors.
Not done: articles 3–6; #11b homepage dedupe + sitemap `<lastmod>`; PNG share images; Lighthouse run.
Waiting on owner: #7 owner name on About, #10 EEA consent (CMP) in the AdSense account, domain email; approval to merge this branch to main.
Next: Wayblocker beginner strategy + Tile Fusion guide, then #11b.

## 2026-12-14
Done:
- Roadmap #9 part 2 (commit 62eddbb): two new guides, written from the code and checked by running it. "Wayblocker beginner strategy: walls, races and the vault" (993 words): of the 72 legal first walls on 7×7, 60 add no steps to the rival's route and 12 add one (9×9: 112 and 16); 2 or 3 joined walls add 2 or 3 steps; a pure middle-column race is won by Magenta via the vault. "Tile Fusion strategy guide" (861 words): 200 seeded games per strategy using fusion-logic.js: random swipes average 1,094 points, fixed corner order 2,524, corner + keep more empty squares 2,989 (512 tile in 25 of 200 games). Updates page entry; article test now expects ≥ 4. Both pages checked at 360 px: no overflow, 0 JS errors.
- Roadmap #13 Chess board (1 of 15). CSS + one small JS block only (no rule, control, AI or save changes): wood-grain squares (static gradients, 3 offsets), walnut frame with gold inlay and inner shade, ivory/ebony gradient pieces (shared SVG gradients, vector so sharp at any devicePixelRatio), warmer last-move highlight, ring + tint on the selected square, gradient legal-move dots, capture rings, hover tint on targets (mouse only), 0.2 s landing animation on the moved piece (off with prefers-reduced-motion). Nothing is drawn per frame, so no 60 fps risk. Squares stay 42 px on a 360 px phone. New `tools/chess-shots.js` (phone 360x640 + desktop 1280x800 at DPR 2).
  Screenshots (not committed, docs/adsense/reports/boards/): before `chess-before-phone.png`, `chess-before-desk.png`; after `chess-after-phone.png`, `chess-after-desk.png`.
- Tests: 38 Python OK, 120/120 JS, build OK, `check_site: OK (45 pages)`, ads.txt and ca-pub ID unchanged. Chess e2e (kit-games ×3 viewports + share video): all 4 passed in one run; in other runs desktop + share hit a 30 s "iframe not visible" timeout, which happens the same way on the old code and never in 12 separate launches (bug #8, test flake).
Not done: Wayblocker board (#13 next); #11b homepage dedupe + sitemap `<lastmod>`; PNG share images; Lighthouse run; optional 5th article (Car Parking).
Waiting on owner: #7 owner name on About, #10 EEA consent (CMP) in the AdSense account, domain email; approval to merge this branch to main.
Next: #11b homepage + `<lastmod>`, and Wayblocker board upgrade.

## 2026-12-14 (afternoon, owner asked to keep working)
Done: #13 Wayblocker board (game 2 of 15) — CSS only in games/pathforge/game.css: lit glass board slab with bevelled rim, raised glass tiles with top sheen and drop shadow, striped finish rows, metal wall pegs, ringed pawns. No rule/control/AI change. Screenshots (not committed): docs/adsense/reports/boards/wb-before/, wb-after/. #11b: homepage shows each game card once below the hero; sitemap `<lastmod>` from the newest changelog date. Updates page entry. 2 new tests.
Tests: 40 Python OK, 120/120 JS, build OK, `check_site: OK (45 pages)`, AdSense tag on 42/42 pages, ads.txt unchanged. Wayblocker e2e (local build): 12/14 in the full run; the 2 failures (local 2 players, tray drag-and-drop) both passed when re-run alone — load flake like bug #8.
Next: board upgrades for the remaining 13 games; PNG share images; Lighthouse run.

## 2026-12-14 (evening)
Done: #13 boards 3–5, CSS only, no rule/control change. Tic Tac Toe: lit glass board, neon-tube X and O drawn in CSS (cell text kept for screen readers/tests), gold winning cells. Tile Fusion: glass tray, inset wells, glossy bevelled tiles (colour still from game.js). Chroma Shift: framed tray, glossy candy tiles (.cN now set background-color so the gloss layer survives). Screenshots (not committed): docs/adsense/reports/boards/before/, after/.
Tests: 40 Python OK, 120/120 JS, build OK, check_site OK (45 pages), AdSense tag 42/42, ads.txt unchanged. e2e on local build: kit-games Tic Tac Toe + Tile Fusion 6/6 (desktop, mobile, narrow), Chroma Shift 2/2, all games load 3/3. A run over all e2e files at once hung with no output after 14 min and was stopped; per-file runs pass.
Next: canvas-game boards (Bubble Shooter, Brick Breaker, Snake Arena, ...), PNG share images, Lighthouse.

## 2026-12-14 (night)
Done: #13 boards 6–7 (drawing code only, no rule/control change). Snake Arena (e6b2e22): one rounded tube body with shadow/rim/fade/sheen that breaks at wrap edges, glossy head with eyes facing the move, shaded apple with stem and leaf (also 2-player). Space Shooter (29e3204): nebula clouds, engine glow + shaded hull + glass cockpit, enemy aura/top light/glowing core, shots with halo and hot core.
Tests: 120/120 JS; e2e on local build: snake kit-games 3/3, snake 2-player 2/2, snake replay 1/1, space-shooter kit-games 3/3. share.e2e.js hung again when run with others; stopped.
Next: Highway Rush cars, then the other Dec-1 boards; PNG share images; Lighthouse.

## 2026-12-14 (late)
Done: Highway Rush cars (63e5083, board 8 of 15). PNG share images for all 15 games (9010c05): tools/make-og.js -> <game>/og.png 1200x630, used as og:image on game pages; test added.
Speed/a11y check (local build, phone 390x800, ad scripts blocked so only our own files are measured): home 82 KB / 7 requests / LCP 1.4 s; Chess page 75 KB / LCP 0.75 s; Chess guide 61 KB / LCP 0.47 s; Puzzle category 63 KB / LCP 0.35 s. All: lang=en, one h1, meta description, viewport, 0 images without alt. 'Links without a name' found were only the card thumbnail links, which are aria-hidden with tabindex -1 (the title link next to them is the real link) — not an issue. Real Lighthouse on the live site with ads still to do.
Next: remaining Dec-1 boards (Brick Breaker, Bubble Shooter, Fruit Slice, Tower Builder, Car Parking, Rush Arena) if worth it; final audit #12.

## 2026-12-15 (morning, manual session)
Done: heading order fixed on All games and category pages (hidden h2, h1 no longer jumps to h3), 'Rights record' link on game pages now >= 24 px tall, test added (42 Python tests).
Checked 12 page types at 375 px on the local build: no JS errors, no horizontal overflow, no heading jumps, no low contrast where the background is a plain colour. Text over gradients was NOT measured. Remaining links under 24 px are inside sentences (WCAG exempts those).
Live speed with the ad script loading (own Playwright script, 1.6 Mbps / 150 ms / 4x slower CPU, 390 px): home LCP 2.68 s on a cold first load, then 2.0 / 1.3 / 1.1 s; Chess 1.5 s; Chess guide 1.7 s; About 1.4 s. CLS 0 everywhere. Our files 51-78 KB; the Google ad script adds about 872 KB.
NOT done: an official Lighthouse/PageSpeed score. The PageSpeed API returned 429 and pagespeed.web.dev stayed on 'Running analysis' for over 5 minutes.
Next: Firefox and real-phone check; owner items #2, #4, #5; final re-check before submission.

## 2026-12-15 (scheduled run)
Done:
- Roadmap #9 finished (6 articles). "Car Parking driving guide" (1000 words): figures measured by running parking-logic.js. A forward-only search driving the real step() parked on all 9 levels in 4.9–8.7 s, inside par on each. "Bubble Shooter strategy" (about 935 words): 60 seeded games per strategy, up to 100 shots: random 350 points, biggest group without wall bounces 2,442, with bounces 2,908, best shot of current/next bubble 3,458. Article test now expects at least 6. Checked at 360 px: no overflow, 0 JS errors.
- #13 Bubble Shooter (board 9 of 15): drawing code only, no rule/control change. Shaded glass bubbles and the framed starry field are cached offscreen and redrawn on resize; launcher rings, aim guide in the current bubble's colour, pop ring, lit ceiling. New tools/bubble-shots.js. Frame callback with CPU 4x slower: median 0.8 -> 0.6 ms phone, 0.8 -> 1.0 ms desktop (JavaScript time only, single runs; not measured on a real phone). Bomb, rainbow, six colours, lowered ceiling and resize checked.
  Screenshots (not committed), docs/adsense/reports/boards/bub/: before `bubble-before-phone.png`, `bubble-before-desk.png`; after `bubble-after-phone.png`, `bubble-after-desk.png`, `bubble-after-specials.png`.
Tests: 42 Python OK, 120/120 JS, build OK, `check_site: OK (47 pages)`, Bubble Shooter e2e 3/3 (desktop, mobile, narrow) on the local build; ads.txt and ca-pub ID unchanged. The other e2e files were not run (no other game changed).
Not done: official PageSpeed score, Firefox/Safari, real phone.
Waiting on owner: approval #9 (deploy), #2 owner name, #4 domain email, #5 EEA/UK consent message.
Next: Fruit Slice or Brick Breaker board if wanted; final re-check (#12) after the owner items.

## 2026-12-16 (morning, manual session)
Done: full live audit (40 URLs, 15 games in Edge), 0 site problems; see FINAL_READINESS_REPORT.md.
Not done: Firefox (not installed; download needs owner's OK), official PageSpeed score (429).
Waiting on owner: #5 EEA consent, #4 domain email, real-phone check.

Also done 2026-12-16 (~09:45): short pages expanded with facts from the code-checked game guides: Board 161->304 words, Skill 169->316, Brain 190->301, Action 225->336, Contact 80->203, Terms 128->212 (new sections: playing with other people, advertising and other websites). Corrected a wrong claim on Brain (Memory Match does score faster finishes higher). Text contrast over gradients calculated from the CSS colours: 5.7:1 or better. Not live yet; needs owner OK.
Owner decided 2026-12-16: no Firefox download; owner will run PageSpeed themself.

## 2026-12-16 (scheduled run)
Done:
- #13 Fruit Slice (board 10 of 15), drawing code only: shaded fruit with peel, stripes, stems and leaves; cut halves with segments, seeds or a stone; juice stains and drops (no flying drops with reduced motion); glossy bomb with an upright cross; blade glow; wood wall now sharp on high-DPI screens. Halves now split along the swipe (bug #10).
- #13 Brick Breaker (board 11 of 15), drawing code only: framed arena with hexagon floor, bevelled bricks, riveted steel, star on the bricks that always drop a power-up, clearer cracks, steel-capped paddle, ball glow and trail (no trail with reduced motion). The whole frame now fits on phones (bug #11), so the board is about 3% smaller there.
- Both games paint their art once per size into offscreen canvases. JavaScript per frame, CPU 4x slower, median: Fruit Slice 0.4 -> 0.4 ms; Brick Breaker 0.7 -> 0.5 ms phone, 0.8 -> 0.6 ms desktop. Whole-page frame rate in headless Chrome was too noisy to compare (old code 15-56 fps, new 32-53 fps at 2560x1600 pixels, CPU not slowed); 60 fps on a real phone is NOT confirmed.
- Screenshots (not committed), docs/adsense/reports/boards/fruit-brick/: `fruit-slice-before-phone.png`, `fruit-slice-before-desk.png`, `brick-breaker-before-phone.png`, `brick-breaker-before-desk.png`, the same four with `after`, and close-ups `fruit-sheet.png`, `brick-sheet.png`. New tools/canvas-shots.js.
- All 40 sitemap pages checked in the local build at 360 px: status, one h1, heading order, alt, labels, duplicate ids/titles/descriptions, JSON-LD, overflow, JS errors. No faults. Tile Fusion guide description shortened (was 168 characters). Four guide titles are 75-78 characters with the site name, so Google may cut them; left as they are.
Tests: 44 Python OK, 120/120 JS, build OK, `check_site: OK (47 pages)`, e2e Fruit Slice + Brick Breaker 6/6 (desktop, mobile, narrow), Brick Breaker replay pause test 1/1; ads.txt and ca-pub ID unchanged. Other e2e files not run (no other game changed).
Not done: real phone, Firefox/Safari, official PageSpeed score (owner will run it).
Waiting on owner: approval #10 (deploy), #4 domain email, #5 EEA/UK consent message.
Next: Tower Builder or Memory Match board if wanted; final re-check (#12) after the owner items and the recrawl. Each new deploy restarts the ~7 day recrawl wait, so one combined deploy is best.

## 2026-12-16 (afternoon, manual session)
Done (owner request): new covers for all 15 games. tools/make-covers.js runs each game's own code, arranges a lively position, freezes it and saves <game>/cover.webp (960x600, 11-39 KB). data/games.json thumbnail = cover.webp; share images regenerated from the covers as og.jpg (50-92 KB; the PNG versions reached 570 KB). Homepage: Featured and Trending now fill a row of 4 (picks set in games.json), empty "Recently added" is hidden, Wayblocker stays the hero, darker label under the hero text.
To refresh a cover after a board change: build locally, serve with scripts/serve.py, run make-covers.js then make-og.js.

## 2026-12-17 (scheduled run, started 17:04 IST)
Done:
- Live check after the 2026-12-16 deploy (main = cb6e00d): all 40 sitemap pages 200, AdSense tag and exactly one h1 on each, ads.txt correct. Approval #10 record corrected.
- #13 Tower Builder (board 12 of 15), drawing code only: shaded floors with a ledge, framed windows, blinds and a lobby door; crane cable on the sliding floor; moonlit two-layer skyline; street with lamps and trees; dust on a landing, gold sparks on a perfect drop (none with reduced motion). Static art is painted once per size into offscreen canvases.
- #13 Memory Match (board 13 of 15), CSS and symbol colours only: lit table, lacquered backs with a gold inlay, shaded symbols, opaque matched cards with a tick (bug #12), short deal and match animations (off with reduced motion).
- No rule, control, difficulty or saved-data change. Covers and share images of both games regenerated. Updates page entry.
- JavaScript per frame, Tower Builder, CPU 4x slower, median, single runs: phone 0.5 -> 0.3 ms, desktop 1.0 -> 0.8 ms. Desktop p95 in the last run was 10.8 ms (2.7 ms in the run before it), still under one 60 fps frame. 60 fps on a real phone is NOT confirmed.
- Also looked at: 22-floor tower, landscape, 3 players, a miss, Memory Match Hard with 4 players at 360x640 (cards 51x68 px) and 640x360 (40x53 px), no overflow.
- Screenshots (not committed), docs/adsense/reports/boards/tower-memory/: `tower-builder-before-phone.png`, `tower-builder-before-desk.png`, `memory-match-before-phone.png`, `memory-match-before-desk.png`, and the same four with `after`. tools/canvas-shots.js now covers both games.
Tests: 44 Python OK, 120/120 JS, build OK, `check_site: OK (47 pages)`; e2e on the local build: kit-games 6/6 (both games, 3 viewports), party 2/2 (both games), Memory Match share video 1/1; ads.txt and ca-pub ID unchanged. Other e2e files not run (no other game changed).
Not done: real phone, Firefox/Safari, official PageSpeed score, final audit #12 (waits for the owner items and the recrawl).
Waiting on owner: approval #11 (deploy now or after submission), #5 EEA/UK consent message (required), #4 domain email.
Next: hold further content deploys; final re-check on or after 2026-12-23. Car Parking and Rush Arena boards only if wanted.

## 2026-12-22 (scheduled run)
Done:
- Checked state: main = cb6e00d (unchanged since 2026-12-16); branch has the 2026-12-17 work (approval #11) waiting.
- #13 Car Parking (board 14 of 15), drawing code only: night car park with grainy asphalt (fixed per level, no flicker), soft oil stains, warm lamp pools and a vignette; bevelled kerb with joints; rounded concrete barriers with a soft shadow, hazard stripes, a lit ridge and reflectors; cars with shaded bodies, glass with a reflection, roof gloss, bumpers, mirrors (inside the hit box) and lamps; brake lights when braking, white reversing lights when backing up; target bay with a soft pulsing glow and a P tile (still with reduced motion); green glow on the hold ring; red ring on a crash.
- Everything static (lot, markings, barriers, parked cars) is painted once per level and size into one offscreen canvas at device pixels; the player's car body is a cached sprite per colour. JavaScript per frame, CPU 4x slower, median, single runs: phone 0.8 -> 0.5 ms, desktop 1.2 -> 0.6 ms (p95 desktop 5.3 -> 3.3 ms). 60 fps on a real phone is NOT confirmed.
- No rule, level, control or saved-data change (parking-logic.js untouched). Cover and share image regenerated. Updates entry added.
- Screenshots (not committed), docs/adsense/reports/boards/car-parking/: `car-parking-before-phone.png`, `car-parking-before-desk.png`, `car-parking-after-phone.png`, `car-parking-after-desk.png`, close-up `car-parking-after-desk-crop.png`, states `car-parking-after-inbay-phone.png`, `car-parking-after-crash-phone.png`, `car-parking-states.png`. tools/canvas-shots.js now covers Car Parking (and skips #playBtn when a game has none).
Tests: 44 Python OK, 120/120 JS, build OK, `check_site: OK (47 pages)`; e2e on the local build: kit-games car-parking 3/3 (desktop, mobile, narrow), party car parking 1/1, share car-parking 1/1; ads.txt and ca-pub ID unchanged. Other e2e files not run (no other game changed).
Not done: real phone, Firefox/Safari, official PageSpeed score; Rush Arena board (kept as is); final audit #12 (on or after 2026-12-23).
Waiting on owner: approval #11 (now also covers Car Parking), #5 EEA/UK consent message (required), #4 domain email.
Next: final re-check (#12) on or after 2026-12-23; Rush Arena board only if wanted.

## 2026-12-22 (afternoon, manual session; owner: "aap apne baki kaam complete karo")
Done:
- #13 Rush Arena (board 15 of 15), drawing code only: tiled floor, violet sky, neon tubes, cut crystals with a tail, gold gems, glass orb, clearer laser with emitters. Glow is painted once per size into sprites. neon-logic.js untouched. Cover, share image and Updates entry.
- JavaScript per frame, CPU 4x slower, single runs: phone median 0.7 -> 0.7 ms (p95 2.7 -> 2.7), desktop median 1.0 -> 1.2 ms (p95 4.3 -> 8.3). 60 fps on a real phone is NOT confirmed.
- #12 final live check: verdict B, see FINAL_READINESS_REPORT.md.
Tests: 44 Python OK, 120/120 JS, build and check_site OK. e2e rush-arena 19/20 while other suites ran at the same time; the failed one (keyboard speed) then passed 2/2 alone on both the old and the new version. One JS unit run under that same load also reported a failure; not identified, clean on two later runs.
Waiting on owner: approval #11, #5 consent message (required), #4 domain email, PageSpeed, real phone.

## 2026-12-22 (evening, manual session; owner: improve the tower, Gen Z style elements in all games)
Done (drawing code, CSS and markup styles only; no *-logic/core/rules file touched):
- Tower Builder: six room themes per storey, shop signs, taller floors, brighter sky, crane helper, flag on the finished tower.
- All 15 games: shared sticker style in gl-kit.css, `K.face` and `K.hype` in gl-kit.js, restyled pieces in each game. Bubble and Chroma symbols kept (colour is never the only cue).
- All 15 covers and share images redone; Car Parking cover shows the parked cars again. Two Updates entries.
- tests/e2e/share: Tic Tac Toe now plays "Friend, same device", because the result against the computer was random.
Tests: 44 Python OK, 120/120 JS, build and check_site OK; 15 games start on phone and desktop size with 0 page errors. e2e: kit-games 36/36, party 6/6, replay 4/4, browser 20/22 (404 test needs a server that serves 404.html; one blocked Google ad request on 127.0.0.1). Wayblocker 7/8, Rush Arena 14/15 and two share tests failed while the computer was at 100% CPU; each passed when rerun, and the Rush Arena keyboard test also fails now and then on the previous version.
Not done: real phone, Firefox/Safari, speed measured for Tower Builder only.
Waiting on owner: approval #11 (now covers this too), #5 consent message (required), #4 domain email, PageSpeed, real phone.

Deployed 2026-12-22 (evening): main = 0bfb84e, approval #11 (owner: "Abhi live karo"). Live check: 40/40 sitemap pages 200 with the AdSense tag, ads.txt unchanged, 15/15 games start at phone size with 0 errors, 15/15 new covers. The ~7 day recrawl wait starts again: suggested AdSense submission on or after 2026-12-29, once consent (#5) is confirmed. No further visual deploys before that.

Deployed 2026-12-22 (night): main = 31beb6c, approval #12. New match-three game Gummy Grid (30 levels) and new Title Case names for 13 games; URLs, save keys and rules unchanged. Live check: 41/41 sitemap pages with the AdSense tag, ads.txt unchanged, 16/16 games start at phone size with 0 errors. The server still uses the old titles for Chess and Tic Tac Toe internally. Suggested AdSense submission stays on or after 2026-12-29, once consent (#5) is confirmed; no further big changes before that.

## 2026-12-23 (scheduled run)
Done:
- Live check after the 2026-12-22 night deploy (main = 31beb6c): 41/41 sitemap pages 200 with the AdSense tag, one h1, correct canonical, no noindex, no duplicate titles or descriptions; ads.txt, robots.txt and 404 correct. Old game names appear only in the Updates history.
- Roadmap #9, extra guide: "Gummy Grid strategy: low lines, special gummies and stars" (/guides/gummy-grid-strategy-guide/, under 1000 words). Numbers from gummy-logic.js: six test players, 3,000 games each, 37% -> 92% of games won. Reproduce with tools/gummy-sim.js.
- Wrong jelly tip on the Gummy Grid page corrected (bug #14). Updates entry; article test now expects 7.
- No game code changed.
Tests: 44 Python OK, 127/127 JS, build OK, `check_site: OK (49 pages)`, ads.txt and ca-pub ID unchanged. New guide, guide index, Gummy Grid and Updates pages at 360 and 1280 px: no overflow, 0 JS errors. e2e Gummy Grid: desktop hit the known launch timeout (bug #8) in the first run, then 3/3 twice. Other e2e files not run (no game code changed).
Not done: real phone, Firefox/Safari, official PageSpeed score.
Waiting on owner: approval #13 (deploy now or after the submission), #5 EEA/UK consent message (required), #4 domain email.
Next: final re-check on or after 2026-12-29, then submission by the owner if #5 is confirmed (deadline 2026-12-31).

## 2026-12-23 (evening, commit 67bb6d1; entry added 2026-12-24 because the commit had none)
Done, on the branch, not live: optional Google login with a player profile, switched OFF in data/account.json; search-friendly page titles for the 16 games; site links now use one address per page (/games/chess/ instead of /games/chess/index.html), the same as the canonical tag and the sitemap.

## 2026-12-24 (scheduled run)
Done:
- Live check (main = 31beb6c): 41/41 sitemap pages 200 with the AdSense tag, one h1, correct canonical, no noindex, no duplicate titles or descriptions; ads.txt, robots.txt, 404 page and http/www redirects correct.
- Reviewed 67bb6d1. With login off, the build contains no login page, no login script and no Firebase code. Login browser tests 6/6 with a stand-in for Google; a real Google login has not been tested.
- Categories page (the shortest indexed page): 86 -> 384 words. New "Not sure where to start?" section that suggests games by time, players and mood, with links. Facts checked in the game code.
- Two Player page: 243 -> 329 words. It left out the same-device modes of Vibe Tower, Bay Boss and Noodle Snek.
- Search page: results no longer skip a heading level (bug #15). Updates entry added. 2 new tests.
- No game code, AdSense code or ads.txt change.
Tests: 48 Python OK, 135/135 JS, build OK, `check_site: OK (49 pages)`. Browser, local build: 24 pages at 360 and 1280 px with no overflow and 0 page errors; browser.e2e.js selected tests 12/13, including all games loading on 3 screen sizes and every internal link. The failed one needs a server that serves 404.html (the live 404 is correct). Other e2e files not run (no game code changed).
Not done: real phone, Firefox/Safari, official PageSpeed score, starting each game on the live site today.
Waiting on owner: approval #13 (now covers more, see APPROVAL_REQUESTS), #5 EEA/UK consent message (required), #4 domain email.
Next: final re-check on or after 2026-12-29, then submission by the owner if #5 is confirmed (deadline 2026-12-31).

## 2026-12-25 (manual session; entry added 2026-12-26 from git and APPROVAL_REQUESTS)
Two approved deploys: 121fefc (#13, #14: bigger games, Gummy Grid guide, titles, one address per page, longer Categories and Two Player pages) and 66edbe7 (#16: master-audit fixes). Login kept off (#15 postponed). Master audit: verdict B. The replay video fix was written but not committed.

## 2026-12-26 (scheduled run)
Done:
- Finished the replay video fix left uncommitted on 2026-12-25 (bug #13). The recorder now films a fixed-size copy of the game, at most 1280 px on the long side. New browser test: fails on the old code, passes on the new.
- Old and new compared with tools/replay-check.js (one run each): resize and rotation gave an encoder error before, none now; 1920x1080 with 2x pixels gave no replay before, now a 3.3 s clip.
- Frame times at phone size, CPU 4x slower, single runs of Tower Builder, Noodle Snek and Highway Rush: median 16.7 ms before and after, p95 no worse. A real phone was not tested.
- New low bug #16: a first run of about 3 s right after opening the browser can end without a replay. The slow encoder start was there before the fix too.
- Party test helper fixed (bug #17). It failed on the old kit too; the game itself had loaded each time. The live Noodle Snek page opened 12/12 times at phone size.
- Live check (main = 66edbe7): 42/42 sitemap pages 200 with the AdSense tag, one h1, correct canonical, no noindex, no duplicate titles or descriptions; ads.txt, robots.txt and 404 correct. The other games were not opened on the live site today.
Tests: 48 Python OK, 135/135 JS, build OK, `check_site: OK (49 pages)`, ads.txt and ca-pub ID unchanged. Browser, local build: replay 5/5, kit-games 39/39, share 5/5, party 5/6 in two of the first three full runs, then 6/6 four times after the helper fix (bug #17). The browser, Wayblocker, Rush Arena and online suites were not run.
Not done: real phone, Firefox/Safari, official PageSpeed score. No new content or visual change on purpose, this close to the submission.
Waiting on owner: #5 EEA/UK consent message (required), #17 replay fix (suggested after the submission), #4 domain email.
Next: final re-check 2026-12-29 or 30, then submission by the owner if #5 is confirmed (deadline 2026-12-31).

## 2026-12-26 (manual session; entry added 2026-12-27 from git and APPROVAL_REQUESTS)
Approved deploy b33ef8a: replay video fix (#17) and party effects in all 16 games (#18). After it, on the branch only: b955119, guests start from zero on every visit (#19, pending).

## 2026-12-27 (scheduled run)
Done:
- Reviewed #19 (b955119) before any deploy. Found and fixed: Wayblocker forgot the chosen opponent and board size on every visit, although the site says settings stay (bug #18). Two new browser tests fail on the old code and pass now.
- Two sentences on the Puzzle and Categories pages still promised saved progress; corrected (bug #19).
- Wayblocker two-player test fixed (bug #20, a timing fault in the test).
- Ran the suites with no recorded run since the party effects and #19 (below).
- Live check (main = b33ef8a): 42/42 sitemap pages 200 with the AdSense tag, one h1, correct canonical, no noindex, no duplicate titles or descriptions; ads.txt, robots.txt, 404 page and http/www redirects correct. The games were not opened on the live site today.
Tests: 48 Python OK, 135/135 JS, build OK, `check_site: OK (49 pages)`, ads.txt and ca-pub ID unchanged. Browser, local build: guest visits 5/5, login 7/7 (stand-in for Google), browser 24/24, Rush Arena 20/20, effects 3/3, party 6/6, replay 5/5, kit-games 39/39, Wayblocker 13/14, then 14/14 after the test fix. Online: only the Wayblocker test, 1/1, against the real multiplayer server. In 3 of 6 runs of the fixed test on its own, the runner also reported a second failure that was not captured; it did not repeat in 3 more runs or in the full file (perhaps bug #7). Not run: share.e2e.js, the other online tests.
Not done: real phone, Firefox/Safari, official PageSpeed score. No new content or visual change on purpose, this close to the submission.
Waiting on owner: #5 EEA/UK consent message (required), #19 (suggested after the submission), #4 domain email.
Next: final re-check 2026-12-29 or 30, then submission by the owner if #5 is confirmed (deadline 2026-12-31).

## 2026-12-27 (manual session; entry added 2026-12-28 from git and APPROVAL_REQUESTS)
Two approved deploys: 8ece5d2 (#15, optional Google login, after the owner's own test) and 9aa35ed (#20, policy texts, guide titles, descriptions, steadier tests). #19 (guests start from zero) was withdrawn by the owner and reverted; it never went live.

## 2026-12-28 (scheduled run)
Done:
- Full test suite after yesterday's releases, local build: all passed.
- Live re-check of the whole site (main = 9aa35ed): 42/42 pages, 88 links, all 16 games start. No fault found. Details in FINAL_READINESS_REPORT; verdict still B.
- Privacy, Terms and FAQ read against the login code: they match.
- Bug tracker: #7 and #8 (test faults) updated.
Tests: 48 Python OK, 135/135 JS, build OK, `check_site: OK (50 pages)`, ads.txt and ca-pub ID unchanged. Browser, local build: pages 2/2, browser 24/24, kit-games 39/39, Rush Arena 20/20, Wayblocker 14/14, party 6/6, replay 5/5, share 5/5, effects 3/3, login 6/6 (stand-in for Google). Browser, live site: pages 2/2, kit-games 39/39, browser 24/24. Not run: online.e2e.js.
Not done: real phone, Firefox/Safari, official PageSpeed score, real Google login. No site change on purpose, this close to the submission; nothing to deploy. The live files match this branch's build (177 compared; 3 online game pages differ only in the version tag of one script with the same content). Multiplayer server health: OK.
Waiting on owner: #5 EEA/UK consent message (required), #4 domain email, the decision to submit by 2026-12-31 or wait until about 2027-01-03 for the recrawl.
Next: submission by the owner once #5 is confirmed.

## 2026-12-29 (manual session)
- Search Console (owner's account, in the app's browser): 47 indexed, 41 not indexed (34 index.html duplicates, 4 noindex, 3 redirects; 0 "discovered, not indexed"). All 42 sitemap pages are indexed. Sitemap read 28 Dec, Success.
- 10 of them were last crawled in November (privacy, faq, contact, chess, chroma-shift, bubble-shooter, fruit-slice, highway-rush, categories/action, categories/arcade): indexing requested for all ten, accepted.
- AdSense: still "Needs attention, Low-value content", last updated 27 Nov 2026; ads.txt status "Not found" (same old date; the file itself is correct). Request review not pressed.
- Live re-check: 42/42 pages, 88 links, 16/16 games start, every page fine at phone and computer size.

## 2026-12-30 (entry added 2026-12-31 from git and the daily report)
The owner approved the AdSense submission for the morning of 2027-01-01. The scheduled run did not finish: its live and online browser results were not recorded.

## 2026-12-31 (scheduled run)
Done:
- Pre-submission check of the live site: no fault that affects the review; verdict still B. Details in FINAL_READINESS_REPORT.
- Online two-player tests run in full: 6/6 (not run on 2026-12-28).
- Bug #16, first part: Tic Tac Glow and the other move-by-move games could give no video when the browser's encoder started slowly. Fixed on the branch with a new browser test. Not live (APPROVAL #21).
- Documents corrected: the consent message (#10) was still shown as open in three files.
Tests, final code: 48 Python OK, 135/135 JS, build OK, `check_site: OK (50 pages)`, ads.txt and ca-pub ID unchanged. Browser, local build: share 6/6, kit-games 39/39, Wayblocker 14/14, effects 3/3, party 6/6, browser 23/24 then 24/24 twice; before the fix also pages 2/2, login 6/6, Rush Arena 19/20 then 20/20.
FAILING on this PC: replay 4/5 (Highway Rush; Noodle Snek also failed once). Reason: the slow hardware encoder; the code of these recordings was not changed, and with software encoding all 5 pass.
Not done: canvas-game part of bug #16; real phone, Firefox/Safari, official PageSpeed score. No content or design change on purpose, one day before the submission.
Waiting on owner: APPROVAL #21 (suggested after the submission), #4 domain email.
Next: submission on 2027-01-01 by its own task; then #21.
