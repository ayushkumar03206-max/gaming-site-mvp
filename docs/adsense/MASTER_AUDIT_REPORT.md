# Master audit — 2026-12-11 (live site + repo commit da93567)

Covers SEO, technical, AdSense compliance and game-content findings (separate reports will be split out only if they grow).

## What is already good (evidence)
- 15 original games, each with its own page of ~550–620 words: description, instructions, controls, tips, FAQ (`data/games.json`, `data/game_guides.json`).
- Policy pages exist: About, Contact (real email), Privacy (~470 words, mentions AdSense), Terms, FAQ, Game licensing.
- `ads.txt` correct (pub-8005198757488209), `robots.txt` + sitemap OK, play-only pages are `noindex`, old URLs redirect with noindex.
- Build link checker: 0 broken links; 30 Python tests pass.

## Risks behind "low value content" (priority order)
| P | Finding | Evidence | Fix |
|---|---|---|---|
| P1 | Thin indexed pages | racing 44 words, shooting 45, simulation 49, categories index 57, search 11 — all in sitemap | Fixed on branch: guides on 8 categories; search + 3 single-game categories noindex & out of sitemap |
| P1 | Site is ~3 weeks old (opened 18 Nov 2026) with no visible sign of upkeep | no changelog/blog | Fixed on branch: /updates/ page from real history. Keep adding entries |
| P1 | No editorial content beyond game pages | only game/category/policy pages | TODO: 4–6 original articles from real game mechanics |
| P2 | About page does not say who runs the site | "we" only, 136 words | Expanded on branch; owner name needs approval |
| P2 | Game tips/FAQ may read templated across 15 games | not yet reviewed game-by-game | TODO roadmap #8 |
| P2 | Consent for EEA/UK must be a Google-certified CMP | custom `consent.js` present; repo also mentions an AdSense consent message logo | TODO verify |
| P3 | Homepage word count is mostly repeated game cards | 1071 words, cards repeated across sections | Later |
