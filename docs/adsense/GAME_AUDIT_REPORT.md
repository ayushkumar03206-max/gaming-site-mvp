# Game audit — 2026-12-11

Method: all 15 play pages loaded in Chrome (built-in browser) from the live site; console errors captured; each game's logic file read and every page claim checked against it.

| Game | Loads, no JS errors | Page words before → after | Content finding | Action |
|---|---|---|---|---|
| Wayblocker | yes | 1220 → 1351 | AI levels not explained | Added AI levels + tournament results (WAYBLOCKER_REPORT §12) |
| RUSH ARENA | yes | 611 → 772 | difficulty curve not explained | Added scoring, level timings, bar-speed cap |
| Chroma Shift | yes | 584 → 765 | board sizes / solvability not explained | Added level table, "order never matters" insight, hint caps stars |
| Highway Rush | yes | 577 → 753 | fairness rule not explained | Added reachable-gap rule, km/h ranges per difficulty |
| Brick Breaker | yes | 592 → 746 | scoring not explained | Added scoring, paddle angle, power-up odds |
| Fruit Slice | yes | 544 → 702 | combo maths not explained | Added combo window, bomb odds, worked example |
| Space Shooter | yes | 623 → 806 | weapon/enemy stats missing | Added weapon, enemy and boss numbers |
| Memory Match | yes | 579 → 727 | par/scoring formula missing | Added board sizes, par, score formula, party rules |
| Tic Tac Toe | yes | 594 → 712 | AI levels vague | Added exact Easy/Medium/Hard behaviour |
| Snake Arena | yes | 546 → 740 | **2-player mode not described at all** | Added speeds, input buffer, tail rule, versus rules |
| Tile Fusion | yes | 589 → 693 | spawn odds missing | Added 90/10 spawn, merge-once rule, 3 undos |
| Tower Builder | yes | 547 → 705 | perfect-drop rule vague | Added 1.6% tolerance, streak scoring, party mode |
| Bubble Shooter | yes | 604 → 759 | ceiling rule missing | Added level growth, 5-miss ceiling, specials |
| Car Parking | yes | 624 → 794 | park condition unclear | Added level list, par range, 8° tolerance |
| Chess | yes | 626 → 752 | AI strength unexplained | Added rules coverage, search depth per level |

Source: `data/how_it_works.json`, rendered by `build_static_site.py` as "How <game> works". `tests/test_content.py` fails the build if a game lacks it or copies a paragraph from another game.

Also removed "Online play not available yet" from the Modes line of 12 games (read as unfinished).

Not done (needs a human): real-device play-through on Android/iPhone; gameplay balance judgement.
