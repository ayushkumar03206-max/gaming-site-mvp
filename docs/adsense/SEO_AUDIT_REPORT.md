# SEO audit — 2026-12-11 (live site)

Good: unique `<title>` and meta description on all 36 sitemap URLs; canonical on every page; one `<h1>` per page; VideoGame JSON-LD on game pages, FAQPage on FAQ; OG tags; robots.txt allows all and points to the sitemap; 404 returns HTTP 404 with `noindex`; http→https and www→apex redirect with 301.

| P | Issue | Evidence | Status |
|---|---|---|---|
| P1 | Thin indexed pages | racing 44 words, shooting 45, simulation 49, search 11 | Fixed on branch (guides / noindex + removed from sitemap) |
| P2 | Homepage text is mostly repeated cards | Wayblocker card appears 3× (hero, Featured, Trending) | TODO: dedupe sections, add a short original intro |
| P2 | Homepage h1 "Play smart.Play instantly." | line break without space in text extraction | Check render; cosmetic |
| P3 | Sitemap has no `<lastmod>` | sitemap.xml | TODO (cheap) |
| P3 | No editorial articles to rank for informational queries | — | TODO roadmap #9 |
