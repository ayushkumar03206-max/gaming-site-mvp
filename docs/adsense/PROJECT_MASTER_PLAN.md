# Gridlight Arcade — AdSense readiness: master plan & resume state

Branch: `adsense-readiness` (main = production; pushing to main deploys via GitHub Actions → needs owner approval).
Rejection: Low value content (27 Nov 2026). Target: resubmit when FINAL_READINESS_REPORT says A or B; absolute deadline 31 Dec 2026.

## Roadmap (highest impact first)
| # | Task | Status |
|---|---|---|
| 1 | Initial audit of live site + repo | DONE 2026-12-11 |
| 2 | Noindex thin utility pages (search, 1-game categories without guide) + drop from sitemap | DONE 2026-12-11 |
| 3 | Original guide text on every multi-game category page | DONE 2026-12-11 |
| 4 | Public Updates page (real change history) — "ongoing curation" signal | DONE 2026-12-11 |
| 5 | About: how games are built/tested | DONE 2026-12-11 |
| 6 | Owner approval → merge branch to main (deploy) | DONE 2026-12-11 (deployed, merge 33b9a8b) |
| 7 | About: name the real person/business behind the site | DONE 2026-12-15 (live, 40ef48e) |
| 8 | Game-by-game content review + code-verified "How it works" section on all 15 games; drop "Online play not available yet" | DONE 2026-12-11 (GAME_AUDIT_REPORT) |
| 9 | Original articles (4–6): e.g. "How the Chess AI picks a move", "Why every Highway Rush gap is reachable", "Wayblocker beginner strategy" — written from the actual code | DONE 2026-12-15: 6 articles, all live (Chess AI, Highway Rush — 1c8ef99; Wayblocker beginner strategy, Tile Fusion strategy guide — 62eddbb). 7th guide (Gummy Grid) live since 2026-12-25 |
| 10 | Verify consent: EEA/UK ads need a Google-certified CMP (AdSense Privacy & messaging is one). Confirm site uses it, not only consent.js | DONE 2026-12-25 (owner's AdSense report: message status Published; we have not seen the message on screen ourselves) |
| 11 | Live checks: console errors on all 15 games DONE (0 errors); page weight/LCP/a11y basics on local build DONE 2026-12-14 (61–82 KB, LCP 0.35–1.4 s); live speed with ad script measured 2026-12-15 (LCP 1.1–2.7 s, CLS 0); official PageSpeed score still TODO (tool unavailable) | PARTIAL |
| 11b | Homepage: remove repeated cards (Wayblocker 3×), short original intro; sitemap `<lastmod>` | DONE 2026-12-14 (each game card once below the hero; lastmod = newest changelog date; tests added). Intro: existing hero + About band kept |
| 12 | Final audit → FINAL_READINESS_REPORT.md (A/B/C) | FULL LIVE AUDIT 2026-12-16: B (ready with identified risks), do not submit until owner items #4/#5 are done (#2 done 2026-12-15) and ~7+ days of recrawl. Re-checked live 2026-12-22: still B, no site faults; only owner items left. Live pages re-checked 2026-12-23 after the Gummy Grid deploy: 41/41 fine; again 2026-12-24: 41/41 fine. Master audit 2026-12-25: still B. Live pages 2026-12-26 and 2026-12-27: 42/42 fine. Full live re-check 2026-12-28 after the party effects and login: still B, no fault found; only owner items left. Pre-submission check 2026-12-31: still B, no live fault found. Submission approved for 2027-01-01 (task gridlight-adsense-submit) |
| 13 | High-quality game boards (owner request 2026-12-13) | DONE 2026-12-14, extended 2026-12-15, 12-16, 12-17 and 12-22: upgraded all 15 (all live since 2026-12-22, with the sticker style and the new tower; Chess, Wayblocker, Tic Tac Toe, Tile Fusion, Chroma Shift, Snake Arena, Space Shooter, Highway Rush, Bubble Shooter, Fruit Slice, Brick Breaker). PNG share images for all 15 DONE |
| 14 | Thin indexed pages: Categories 86 -> 384 words, Two Player 243 -> 329 | DONE 2026-12-24, live since 2026-12-25 |

## Resume instructions
Clone repo, `git checkout adsense-readiness`, read this table, start the first TODO. Build: `python scripts/build_static_site.py --strict && python scripts/check_site.py && python -m unittest discover -s tests`.
