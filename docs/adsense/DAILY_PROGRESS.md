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
