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
| 7 | About: name the real person/business behind the site | WAITING (APPROVAL_REQUESTS #2) |
| 8 | Game-by-game content review + code-verified "How it works" section on all 15 games; drop "Online play not available yet" | DONE 2026-12-11 (GAME_AUDIT_REPORT) |
| 9 | Original articles (4–6): e.g. "How the Chess AI picks a move", "Why every Highway Rush gap is reachable", "Wayblocker beginner strategy" — written from the actual code | PARTIAL 2026-12-14: 4 of 4–6 articles on branch (Chess AI, Highway Rush — 1c8ef99; Wayblocker beginner strategy, Tile Fusion strategy guide — 62eddbb). Optional next: Car Parking driving guide |
| 10 | Verify consent: EEA/UK ads need a Google-certified CMP (AdSense Privacy & messaging is one). Confirm site uses it, not only consent.js | TODO |
| 11 | Live checks: console errors on all 15 games DONE (0 errors); page weight/LCP/a11y basics on local build DONE 2026-12-14 (61–82 KB, LCP 0.35–1.4 s); Lighthouse on live with ads still TODO | PARTIAL |
| 11b | Homepage: remove repeated cards (Wayblocker 3×), short original intro; sitemap `<lastmod>` | DONE 2026-12-14 (each game card once below the hero; lastmod = newest changelog date; tests added). Intro: existing hero + About band kept |
| 12 | Final audit → FINAL_READINESS_REPORT.md (A/B/C) | TODO |
| 13 | High-quality game boards (owner request 2026-12-13): premium-looking playfields for all 15 games (Chess, Wayblocker first), same rules/controls, 60 fps on phones, before/after screenshots | IN PROGRESS: 8 of 15 done 2026-12-14 (Chess, Wayblocker, Tic Tac Toe, Tile Fusion, Chroma Shift, Snake Arena, Space Shooter, Highway Rush). PNG share images (og.png, 1200x630, tools/make-og.js) for all 15 games DONE 2026-12-14. Memory Match already premium (Dec 1 card art). Next: Highway Rush, Brick Breaker, Bubble Shooter, Fruit Slice, Tower Builder, Car Parking, Rush Arena (all already got a Dec 1 pass; canvas drawing code, keep 60 fps) |

## Resume instructions
Clone repo, `git checkout adsense-readiness`, read this table, start the first TODO. Build: `python scripts/build_static_site.py --strict && python scripts/check_site.py && python -m unittest discover -s tests`.
