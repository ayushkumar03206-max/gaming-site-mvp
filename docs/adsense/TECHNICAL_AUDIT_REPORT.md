# Technical audit — 2026-12-11

Hosting: GitHub Pages behind Fastly (`Server: GitHub.com`), `Cache-Control: max-age=600`. Deploy: `.github/workflows/pages.yml` on every push to `main` (tests → strict build → link check → deploy).

| Check | Result | Evidence |
|---|---|---|
| All sitemap URLs | 36/36 HTTP 200, 0.4–5.4 s first byte from this machine | curl run 2026-12-11 |
| Broken links | 0 | `check_site.py`: 40 pages |
| JS errors | 0 on homepage, game page, and all 15 `/play/<slug>/` builds | built-in browser console + iframe probe |
| Mobile layout (375 px) | no horizontal scroll on game page | `scrollWidth == innerWidth` |
| Touch targets | 28 links/buttons smaller than 24 px on a game page | DOM probe; WCAG 2.2 target-size, minor |
| Page weight | HTML 23–51 KB, no web fonts, no frameworks | curl sizes |
| Tests | 32 Python tests pass (30 existing + 2 new) | `python -m unittest discover -s tests` |

Not run yet: Lighthouse/Core Web Vitals (no Lighthouse on this machine); Playwright e2e against live (`npm run test:e2e`, needs `npm install`).
