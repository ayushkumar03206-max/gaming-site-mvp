# Gridlight Arcade: gaming-site-mvp

A static, mobile-first website for **original HTML5 browser games**. A small Python
generator turns JSON data into a fast static site. Before anything is published, it
runs a **rights gate**, and it ships with a **consent manager**.

Sixteen original games are included. Pathforge, Neon Dodge and Mood Tiles are live; games 04–15
are built and tested but their rights records are **pending** the owner's approval, so the deploy
refuses to publish them until then. See `docs/GAME_CATALOG.md` and `docs/GAME_DEVELOPMENT_STATUS.md`.

| Game | Genre | Highlights |
|---|---|---|
| **Pathforge** | Strategy / board | Cell-blocking race, BFS pathfinding with path-sealing prevention, AI (Easy/Normal/Hard), local 2-player |
| **Rush Arena** (was Neon Dodge) | Arcade / action | Telegraphed lasers, difficulty ramp, saved high score, relative-drag touch, sound + music |
| **Mood Tiles** | Puzzle / brain | 30 generated levels that are always solvable, stars, hints, colour-blind symbols |
| Honk Dash | Racing | 4-lane traffic that always leaves a reachable gap, coins, near misses, 3 difficulties |
| Grumpy Bricks | Arcade | 8 levels, multi-hit and steel bricks, 4 power-ups, lives |
| Splat Salad | Action | 60-second swipe rounds, combos up to ×5, bombs |
| Cosmo Zap | Shooting | Enemy waves, a two-phase boss every 5th wave, 3 upgradable weapons, shields |
| Flip Twins | Brain | 3 board sizes, solo scoring or 2 players on one device |
| Tic Tac Glow | Board | Easy/medium/unbeatable AI, local 2-player, scoreboard |
| Noodle Snek | Arcade | 3 speeds, bonus food, swipe and d-pad |
| Number Melt | Number puzzle | Sliding-merge to the 2048 tile, undo, saved game (original name for the requested "2048") |
| Vibe Tower | Skill | One-tap stacking, sliced overhangs, perfect-drop streaks |
| Bubble Besties | Puzzle | Hex grid, bank shots, falling clusters, bomb and rainbow bubbles |
| Bay Boss | Simulation | Real steering, 9 solver-verified levels, star times |
| Gummy Grid | Puzzle | Match three, 30 levels with move limits, 4 special gummies, hints |
| Checkmate Club | Board | Own perft-verified rules engine (all rules and draws), 3 AI levels, local 2-player |

No frameworks, no paid services, no third-party runtime libraries, no web fonts. New games share a small kit in `games/_kit/`.

## Quick start

Requirements: **Python 3.10+** (stdlib only). Node 18+ is optional, needed only for the game-logic tests.

```bash
python scripts/build_static_site.py --strict   # build into dist/
python scripts/check_site.py                   # broken-link and page-quality check
python scripts/serve.py 8000 dist              # preview at http://localhost:8000
python scripts/build_static_site.py --preview-pending   # local preview incl. games with pending rights (banner + noindex)
```

Run the tests:

```bash
python -m unittest discover -s tests -v
node --test tests/js/*.test.js
```

Browser end-to-end tests use Playwright (`playwright-core`, open source, Apache-2.0) with
your **installed Chrome**, so no browser download is needed. They emulate desktop, tablet and phone
viewports. That is **not** the same as testing on real Android or iPhone devices.

```bash
npm install
python scripts/test_all.py                 # builds, serves and runs every test, one group after another
python scripts/test_all.py pages fun     # only some browser groups (tests/e2e/<name>.e2e.js)
BASE_URL=https://gridlightarcade.games/ node --test --test-force-exit tests/e2e/pages.e2e.js   # live site
```

The custom 404 page links to `base_path`. Every other page uses relative links and works at any path.

## Project layout

```
data/
  site.json              site name, base_url, contact email (edit before launch)
  games.json             game catalogue (one entry per game)
  categories.json        category list
  assets.json            rights records (schema v2), one per game and site asset
  tracking.json          optional trackers (all disabled; consent-gated)
  rights_audit_log.jsonl append-only rights decisions
games/<slug>/            each game is a self-contained module (index.html, game.js, game.css, cover.webp made by tools/make-covers.js)
site_src/                site CSS/JS: app.js, player.js, consent.js, site.css
scripts/
  build_static_site.py   generator → dist/
  rights_gate.py         decides which games may be published
  rights_review.py       approve / reject / revoke records (writes audit log)
  migrate_rights.py      upgrades assets.json from schema v1 to v2
  check_site.py          link and page checker for dist/
tests/                   Python unittest + Node game-logic tests
docs/                    rights & consent, adding a game, deployment, references
```

## Generated pages

Home (hero, featured, trending (curated), new, categories, popular with you (stored only on the
visitor's device), recently added, about), All Games with category filter, Categories plus one page
per category, one page per game (player, instructions, controls, details, related games, share,
fullscreen, JSON-LD), Search, About, Contact, Privacy, Terms, Game Licensing (generated from
assets.json), FAQ (with FAQPage JSON-LD), custom 404, sitemap.xml, robots.txt.

The site never shows fabricated play counts, ratings or reviews. A test enforces this.

## How games plug in

Each game page loads `play/<slug>/index.html` in an iframe **only after the visitor presses
Play**, which keeps page loads light. The host and the game talk through `postMessage`:

| Direction | Message | Meaning |
|---|---|---|
| game → host | `{type:'gl:ready'}` | hide the loading spinner |
| game → host | `{type:'gl:error', message}` | show the error state with a Retry button |
| host → game | `{type:'gl:restart'}` | the Restart button |

If no `gl:ready` arrives within 15 s, the player shows the error state.
See [docs/ADDING_A_GAME.md](docs/ADDING_A_GAME.md).

## Before launch

1. Set `base_url` and `contact_email` in `data/site.json`.
2. Have the Privacy and Terms templates reviewed for your jurisdiction.
3. Deploy `dist/`. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
