#!/usr/bin/env python3
"""Static site generator for Gridlight Arcade.

Reads data/*.json, runs the rights gate, and writes a fully static site to
dist/ (or --out). Only the Python standard library is used.

All internal links are *relative* (e.g. ``../games/pathforge/index.html``)
so the output works from any sub-path, on GitHub Pages, Netlify, Cloudflare
Pages, or straight from disk via file://. The 404 page is the exception: it
can be served from any URL, so it uses ``base_path`` from data/site.json.

Usage:
    python scripts/build_static_site.py [--out dist] [--strict]
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import sys
from datetime import date, datetime
from html import escape
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import rights_gate  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
SITE_SRC = ROOT / "site_src"
GAMES_SRC = ROOT / "games"

e = escape


def load(name: str):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


# --------------------------------------------------------------------------
# Context
# --------------------------------------------------------------------------
class Ctx:
    def __init__(self, data_dir: Path, out: Path, today: date | None = None, preview_pending: bool = False):
        global DATA
        DATA = data_dir
        self.out = out
        self.preview = preview_pending
        self.site = load("site.json")
        cat_data = load("categories.json")
        self.categories = cat_data["categories"]
        self.chooser = cat_data.get("chooser") or []
        self.cat_by_slug = {c["slug"]: c for c in self.categories}
        self.tracking = load("tracking.json")
        guides_path = DATA / "game_guides.json"
        self.guides = json.loads(guides_path.read_text(encoding="utf-8")) if guides_path.exists() else {}
        art_path = DATA / "articles.json"
        self.articles = json.loads(art_path.read_text(encoding="utf-8"))["articles"] if art_path.exists() else []
        hiw_path = DATA / "how_it_works.json"
        self.how_it_works = json.loads(hiw_path.read_text(encoding="utf-8")) if hiw_path.exists() else {}
        acc_path = data_dir / "account.json"
        self.account = json.loads(acc_path.read_text(encoding="utf-8")) if acc_path.exists() else {}
        gate = rights_gate.evaluate(load("games.json"), load("assets.json"), allow_pending=preview_pending)
        self.gate = gate
        self.games = sorted(gate.publishable, key=lambda g: (g.get("date_added", ""), g["title"]), reverse=True)
        self.assets = {r["id"]: r for r in load("assets.json")["records"]}
        self.today = today or date.today()
        self.pages: list[str] = []  # relative paths written, for the sitemap

    def games_in(self, cat_slug: str):
        return [g for g in self.games if cat_slug in g.get("categories", [])]

    def is_new(self, g) -> bool:
        try:
            added = datetime.strptime(g.get("date_added", ""), "%Y-%m-%d").date()
        except ValueError:
            return False
        return (self.today - added).days <= int(self.site.get("new_game_window_days", 60))

    def url(self, rel: str) -> str:
        base = self.site["base_url"].rstrip("/")
        rel = rel[:-len("index.html")] if rel.endswith("index.html") else rel
        return f"{base}/{rel}"


# --------------------------------------------------------------------------
# Building blocks
# --------------------------------------------------------------------------
def logo(ctx: Ctx, root: str) -> str:
    """Brand logo (site_src/logo.webp, 357x96: icon + "Gridlight Arcade" wordmark). The alt text carries the name."""
    return f'<img class="logo" src="{root}assets/logo.webp" width="357" height="96" alt="{e(ctx.site["name"])}">'


def account_config(ctx: Ctx) -> dict | None:
    """Firebase settings for the optional player login (data/account.json), or None while login is switched off."""
    acc = ctx.account or {}
    fb = {k: str(v).strip() for k, v in (acc.get("firebase") or {}).items()}
    if not acc.get("enabled"):
        return None
    missing = [k for k in ("apiKey", "authDomain", "projectId", "appId") if not fb.get(k)]
    if missing:
        raise SystemExit("data/account.json: login is enabled but these Firebase values are empty: " + ", ".join(missing))
    return fb


def adsense_client(ctx: Ctx) -> str:
    """AdSense publisher ID from data/site.json, or "" when ads are off. Never on preview builds."""
    client = ((ctx.site.get("adsense") or {}).get("client") or "").strip()
    if ctx.preview or not re.fullmatch(r"ca-pub-\d{10,20}", client):
        return ""
    return client


_CSS = None


def inline_css() -> str:
    """site.css, minified lightly and inlined into every page: no render-blocking stylesheet request before the
    first paint (the biggest cost on slow mobile connections). assets/site.css is still published for anything
    that links it directly."""
    global _CSS
    if _CSS is None:
        css = (SITE_SRC / "site.css").read_text(encoding="utf-8")
        css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)          # comments
        css = re.sub(r"\s*\n\s*", "\n", css).strip()            # indentation and blank lines
        _CSS = css.replace("</", "<\\/")                        # never close the <style> element early
    return _CSS


def head(ctx: Ctx, root: str, title: str, desc: str, rel_path: str, extra_head: str = "", og_image: str | None = None,
         ads_ok: bool = True) -> str:
    site = ctx.site
    full_title = title if site["name"] in title else f"{title} | {site['name']}"
    canonical = ctx.url(rel_path)
    og = f'<meta property="og:image" content="{e(ctx.url(og_image or "assets/og-image.png"))}">'
    ads = ""
    client = adsense_client(ctx) if ads_ok else ""
    if client:
        ads = (f'<meta name="google-adsense-account" content="{e(client)}">\n'
               f'<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client={e(client)}" crossorigin="anonymous"></script>')
    return f"""<!doctype html>
<html lang="{e(site.get('default_locale', 'en'))}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(full_title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{e(canonical)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="{e(site['name'])}">
<meta property="og:title" content="{e(full_title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{e(canonical)}">
{og}
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0b0d1a">{'<meta name="robots" content="noindex">' if ctx.preview else ''}
<link rel="icon" href="{root}assets/icon-32.png" type="image/png" sizes="32x32">
<link rel="apple-touch-icon" href="{root}assets/icon-180.png">
<style>{inline_css()}</style>
{ads}
{extra_head}
</head>"""


def profile_link(ctx: Ctx, root: str, active: str) -> str:
    if not account_config(ctx):
        return ""
    cur = ' aria-current="page"' if active == "profile" else ""
    return f'<a href="{root}profile/index.html" data-profile-link{cur}>Log in</a>'


def header(ctx: Ctx, root: str, active: str) -> str:
    def nav(key, href, label):
        cur = ' aria-current="page"' if key == active else ""
        return f'<a href="{root}{href}"{cur}>{label}</a>'

    banner = ""
    if ctx.preview:
        names = ", ".join(g["title"] for g in ctx.gate.pending) or "none"
        banner = (f'<div class="preview-banner" role="note"><strong>Preview build, not for publishing.</strong> '
                  f'Includes games whose rights review is still pending: {e(names)}.</div>')
    return f"""<body data-root="{root}">
{banner}<a class="skip" href="#main">Skip to content</a>
<header class="site-header">
  <div class="wrap header-row">
    <a class="brand" href="{root}index.html">{logo(ctx, root)}</a>
    <form class="search" role="search" action="{root}search/index.html" method="get">
      <label class="sr" for="q">Search games</label>
      <input id="q" name="q" type="search" placeholder="Search games or categories" autocomplete="off">
      <button type="submit" aria-label="Search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg></button>
    </form>
    <button class="menu-btn" type="button" aria-expanded="false" aria-controls="main-nav" aria-label="Menu"><span></span><span></span><span></span></button>
    <nav id="main-nav" class="main-nav" aria-label="Main">
      {nav('home', 'index.html', 'Home')}
      {nav('games', 'games/index.html', 'All Games')}
      {nav('categories', 'categories/index.html', 'Categories')}
      {nav('guides', 'guides/index.html', 'Guides') if ctx.articles else ''}
      {nav('about', 'about/index.html', 'About')}
      {profile_link(ctx, root, active)}
    </nav>
  </div>
</header>
<main id="main">"""


def footer(ctx: Ctx, root: str, extra_js: str = "") -> str:
    cats = "".join(f'<li><a href="{root}categories/{c["slug"]}/index.html">{e(c["name"])}</a></li>'
                   for c in ctx.categories if ctx.games_in(c["slug"]))
    year = ctx.today.year
    account_js = "".join(f'<script src="{root}assets/{f}"></script>\n' for f in ("account-core.js", "account.js")) if account_config(ctx) else ""
    return f"""</main>
<footer class="site-footer">
  <div class="wrap footer-grid">
    <div>
      <a class="brand" href="{root}index.html">{logo(ctx, root)}</a>
      <p class="muted">{e(ctx.site['tagline'])}</p>
    </div>
    <div><h2>Play</h2><ul>
      <li><a href="{root}games/index.html">All games</a></li>
      <li><a href="{root}categories/index.html">Categories</a></li>
      {f'<li><a href="{root}guides/index.html">Guides</a></li>' if ctx.articles else ''}
      <li><a href="{root}search/index.html">Search</a></li></ul></div>
    <div><h2>Categories</h2><ul>{cats}</ul></div>
    <div><h2>Info</h2><ul>
      <li><a href="{root}about/index.html">About us</a></li>
      <li><a href="{root}contact/index.html">Contact</a></li>
      <li><a href="{root}faq/index.html">FAQ</a></li>
      <li><a href="{root}updates/index.html">Updates</a></li>
      <li><a href="{root}licensing/index.html">Game licensing</a></li>
      <li><a href="{root}privacy/index.html">Privacy policy</a></li>
      <li><a href="{root}terms/index.html">Terms &amp; conditions</a></li>
      <li><button type="button" class="linklike" data-consent-open>Privacy settings</button></li></ul></div>
  </div>
  <div class="wrap legal">© {year} {e(ctx.site['operator'])}. All games on this site are original works.</div>
</footer>
<script src="{root}assets/site-data.js"></script>
<script src="{root}assets/consent.js"></script>
<script src="{root}assets/app.js"></script>
{account_js}{extra_js}
</body>
</html>
"""


PLACEHOLDER_DOMAINS = ("example.com", "example.org", "example.net")


def is_placeholder_email(addr: str | None) -> bool:
    addr = (addr or "").strip().lower()
    return not addr or "@" not in addr or addr.split("@")[-1] in PLACEHOLDER_DOMAINS


def config_warnings(site: dict) -> list[str]:
    """Placeholder values that must be replaced by the owner before a public launch."""
    out = []
    if is_placeholder_email(site.get("contact_email")):
        out.append("data/site.json contact_email is a placeholder; the site shows 'contact email not yet published' instead of a mailto link")
    if any(d in (site.get("base_url") or "") for d in PLACEHOLDER_DOMAINS):
        out.append("data/site.json base_url is a placeholder; canonical/OG/sitemap URLs will be wrong unless --base-url is passed")
    return out


def contact_html(site: dict) -> str:
    """Never render a fake address: placeholder emails become an explicit notice."""
    addr = site.get("contact_email")
    if is_placeholder_email(addr):
        return '<span class="muted">contact email not yet published</span>'
    return f'<a href="mailto:{e(addr)}">{e(addr)}</a>'


def cat_name(ctx: Ctx, slug: str) -> str:
    c = ctx.cat_by_slug.get(slug)
    return c["name"] if c else slug.title()


def modes(g) -> dict:
    m = g.get("modes") or {}
    return {"single": bool(m.get("single", True)), "local": bool(m.get("local", False)), "online": bool(m.get("online", False))}


def online_live(ctx: Ctx, g) -> bool:
    """Online play is only advertised when the game says so AND a multiplayer server is configured."""
    return modes(g)["online"] and bool((ctx.site.get("multiplayer") or {}).get("server_url"))


def local_max(g) -> int:
    """Most players supported on one device (registry players.max, at least 2 when local play exists)."""
    return max(2, int((g.get("players") or {}).get("max", 2)))


def badges(ctx: Ctx, g) -> str:
    m = modes(g)
    out = ['<span class="badge badge-play">Playable now</span>']
    if m["single"]:
        out.append('<span class="badge">1 player</span>')
    if m["local"]:
        n = local_max(g)
        out.append('<span class="badge">2P same device</span>' if n == 2 else f'<span class="badge">2–{n}P same device</span>')
    if online_live(ctx, g):
        out.append('<span class="badge badge-new">Online</span>')
    if ctx.is_new(g):
        out.append('<span class="badge badge-new">New</span>')
    if g.get("saves_progress") and account_config(ctx):
        out.append('<span class="badge">Saves with login</span>')
    return "".join(out)


def mode_text(ctx: Ctx, g) -> str:
    m = modes(g)
    n = local_max(g)
    local = "2 players on one device" if n == 2 else f"2–{n} players on one device"
    parts = (["Single player"] if m["single"] else []) + ([local] if m["local"] else [])
    # Only mention online play where it works. "Not available yet" on every game read as an unfinished site.
    if online_live(ctx, g):
        parts.append("Online with a friend")
    return " · ".join(parts)


def card(ctx: Ctx, g, root: str) -> str:
    first = g["categories"][0] if g.get("categories") else ""
    href = f'{root}games/{g["slug"]}/index.html'
    return f"""<article class="card">
  <a class="card-thumb" href="{href}" tabindex="-1" aria-hidden="true"><img src="{root}play/{g['slug']}/{g['thumbnail']}" alt="" width="320" height="200" loading="lazy"></a>
  <div class="card-body">
    <div class="card-meta"><a class="chip" href="{root}categories/{first}/index.html">{e(cat_name(ctx, first))}</a></div>
    <h3><a href="{href}">{e(g['title'])}</a></h3>
    <p>{e(g['short_description'])}</p>
    <div class="badges">{badges(ctx, g)}</div>
    <a class="btn btn-primary btn-sm" href="{href}">Play now</a>
  </div>
</article>"""


def grid(ctx, games, root, empty="No games here yet.") -> str:
    if not games:
        return f'<p class="muted">{e(empty)}</p>'
    return '<div class="grid">' + "".join(card(ctx, g, root) for g in games) + "</div>"


def section(title: str, body: str, sub: str = "", link: str = "", sid: str = "") -> str:
    more = f'<a class="more" href="{link}">View all →</a>' if link else ""
    subp = f'<p class="section-sub">{sub}</p>' if sub else ""
    ida = f' id="{sid}"' if sid else ""
    return f"""<section class="section"{ida}><div class="wrap">
<div class="section-head"><div><h2>{title}</h2>{subp}</div>{more}</div>
{body}
</div></section>"""


def cat_tiles(ctx, root) -> str:
    tiles = []
    for c in ctx.categories:
        n = len(ctx.games_in(c["slug"]))
        if not n:
            continue
        tiles.append(f'<a class="cat-tile" href="{root}categories/{c["slug"]}/index.html">'
                     f'<span class="cat-icon" aria-hidden="true">{e(c["icon"])}</span>'
                     f'<span class="cat-name">{e(c["name"])}</span>'
                     f'<span class="cat-count">{n} game{"s" if n != 1 else ""}</span></a>')
    return '<div class="cat-grid">' + "".join(tiles) + "</div>"


def write(ctx: Ctx, rel: str, html: str, sitemap: bool = True) -> None:
    path = ctx.out / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(html, encoding="utf-8")
    if sitemap:
        ctx.pages.append(rel)


def page(ctx: Ctx, rel: str, title: str, desc: str, active: str, body: str, extra_head="", extra_js="", og_image=None,
         noindex: bool = False, ads_ok: bool = True) -> None:
    depth = rel.count("/")
    root = "../" * depth
    if noindex and not ctx.preview:
        extra_head = '<meta name="robots" content="noindex, follow">' + extra_head
    html = head(ctx, root, title, desc, rel, extra_head, og_image, ads_ok) + header(ctx, root, active) + body + footer(ctx, root, extra_js)
    write(ctx, rel, html, sitemap=not noindex)


def breadcrumb(root, items) -> str:
    parts = [f'<li><a href="{root}index.html">Home</a></li>']
    for label, href in items:
        parts.append(f'<li><a href="{href}">{e(label)}</a></li>' if href else f'<li aria-current="page">{e(label)}</li>')
    return '<nav class="crumbs" aria-label="Breadcrumb"><ol>' + "".join(parts) + "</ol></nav>"


# --------------------------------------------------------------------------
# Pages
# --------------------------------------------------------------------------
def build_home(ctx: Ctx) -> None:
    root = ""
    feat = [g for g in ctx.games if g.get("featured")] or ctx.games[:1]
    hero_game = next((g for g in feat if g["slug"] == "wayblocker"), feat[0] if feat else None)  # our own original leads the page
    # Each game card appears once on the homepage: a later section skips games an earlier one already shows.
    shown = {g["slug"] for g in feat}
    trending = [g for g in ctx.games if g.get("curated_trending") and g["slug"] not in shown]
    shown |= {g["slug"] for g in trending}
    new = [g for g in ctx.games if ctx.is_new(g) and g["slug"] not in shown]
    shown |= {g["slug"] for g in new}
    recent = [g for g in sorted(ctx.games, key=lambda g: g.get("date_added", ""), reverse=True) if g["slug"] not in shown][:8]

    hero = ""
    if hero_game:
        hg = hero_game
        hero = f"""<section class="hero"><div class="wrap hero-grid">
  <div class="hero-copy">
    <p class="eyebrow">Free original browser games</p>
    <h1>Play smart.<br><span class="grad">Play instantly.</span></h1>
    <p class="lead">Hand-built games that load in seconds on phone, tablet or desktop. {"No downloads, no login needed" if account_config(ctx) else "No downloads, no accounts"}, no fake hype.</p>
    <div class="hero-cta"><a class="btn btn-primary" href="games/{hg['slug']}/index.html">Play {e(hg['title'])}</a>
    <a class="btn btn-ghost" href="games/index.html">Browse all games</a></div>
    <ul class="hero-points"><li>Runs in your browser</li><li>Touch &amp; keyboard</li><li>No download or sign-up</li></ul>
  </div>
  <a class="hero-card" href="games/{hg['slug']}/index.html">
    <img src="play/{hg['slug']}/{hg['thumbnail']}" alt="{e(hg['title'])} artwork" width="640" height="400" fetchpriority="high" decoding="async">
    <span class="hero-card-label"><strong>{e(hg['title'])}</strong><span>{e(hg['short_description'])}</span></span>
  </a>
</div></section>"""

    about = """<section class="section"><div class="wrap about-band">
<div><h2>About the platform</h2>
<p>Gridlight Arcade is a small, independent collection of original HTML5 games. Every game here is designed and coded in-house, checked through our rights review before it goes live, and built to run well on low-end phones as well as desktops.</p>
<p>We don't show invented player counts, ratings or reviews. When a section says <em>curated</em>, it means a person picked it.</p>
<a class="btn btn-ghost" href="about/index.html">More about us</a></div>
<ul class="facts"><li><strong>0</strong><span>downloads needed</span></li><li><strong>100%</strong><span>original games</span></li><li><strong>0</strong><span>accounts required</span></li></ul>
</div></section>"""

    body = hero
    body += section("Featured games", grid(ctx, feat, root), "Our current highlights.", "games/index.html", "featured")
    body += section("Trending games", grid(ctx, trending, root), "Curated by our team. We don't publish play counts.", "", "trending")
    body += section("New games", grid(ctx, new, root, "No new releases right now. Check back soon."),
                    f"Added in the last {ctx.site.get('new_game_window_days', 60)} days.", "", "new")
    body += section("Game categories", cat_tiles(ctx, root), "", "categories/index.html", "categories")
    body += section("Popular with you",
                    '<div class="grid" data-popular data-empty="Play a few games and your most-played will show up here. This list lasts for your current visit."></div>',
                    "Based only on games you've played during this visit.", "", "popular")
    if recent:
        body += section("Recently added", grid(ctx, recent, root), "", "games/index.html", "recent")
    body += about
    ld = {"@context": "https://schema.org", "@type": "WebSite", "name": ctx.site["name"], "url": ctx.url("index.html"),
          "potentialAction": {"@type": "SearchAction", "target": ctx.url("search/index.html") + "?q={search_term_string}",
                              "query-input": "required name=search_term_string"}}
    page(ctx, "index.html", ctx.site["name"] + ": free online browser games", ctx.site["tagline"] + " Strategy, arcade and puzzle games that run on any device.",
         "home", body, extra_head=f'<script type="application/ld+json">{json.dumps(ld)}</script>')


def build_all_games(ctx: Ctx) -> None:
    root = "../"
    chips = '<button type="button" class="chip is-on" data-filter="all" aria-pressed="true">All</button>' + "".join(
        f'<button type="button" class="chip" data-filter="{c["slug"]}" aria-pressed="false">{e(c["name"])}</button>'
        for c in ctx.categories if ctx.games_in(c["slug"]))
    cards = "".join(card(ctx, g, root).replace('<article class="card">',
                    f'<article class="card" data-cats="{" ".join(g["categories"])}">', 1) for g in ctx.games)
    body = f"""<div class="wrap page-head">{breadcrumb(root, [("All games", None)])}
<h1>All games</h1><p class="lead">{len(ctx.games)} original game{'s' if len(ctx.games) != 1 else ''}, all playable right now.</p>
<div class="chips" role="toolbar" aria-label="Filter by category">{chips}</div></div>
<section class="section tight"><div class="wrap"><h2 class="sr">Game list</h2><div class="grid" data-filter-grid>{cards}</div>
<p class="muted" data-filter-empty hidden>No games in this category yet.</p></div></section>"""
    page(ctx, "games/index.html", "All games", f"Browse all {len(ctx.games)} original browser games on {ctx.site['name']}: puzzle, arcade, action, board and more. Free, with no download or sign-up.", "games", body)


GAME_REF = re.compile(r"\[\[([a-z0-9-]+)\]\]")


def linked_text(ctx: Ctx, root: str, tag: str, text: str) -> str:
    """One <p> or <li> of category text. [[slug]] becomes a link with the game's current title. Text that names a game
    which is not published is left out."""
    titles = {g["slug"]: g["title"] for g in ctx.games}
    if any(s not in titles for s in GAME_REF.findall(text)):
        return ""
    return f"<{tag}>" + GAME_REF.sub(lambda m: f'<a href="{root}games/{m[1]}/index.html">{e(titles[m[1]])}</a>', e(text)) + f"</{tag}>"


def chooser_html(ctx: Ctx, root: str) -> str:
    """Help with picking a game, shown on /categories/ (data/categories.json "chooser")."""
    out = []
    for b in ctx.chooser:
        if "ul" in b:
            items = "".join(linked_text(ctx, root, "li", t) for t in b["ul"])
            out.append(f"<ul>{items}</ul>" if items else "")
        else:
            out.append(f"<h2>{e(b['h'])}</h2>" if "h" in b else linked_text(ctx, root, "p", b["p"]))
    return f'<section class="section tight"><div class="wrap prose">{"".join(out)}</div></section>' if out else ""


def build_categories(ctx: Ctx) -> None:
    root = "../"
    body = f"""<div class="wrap page-head">{breadcrumb(root, [("Categories", None)])}
<h1>Categories</h1><p class="lead">Pick a mood.</p>
<p>Every game sits in one or more categories, so a game like Wayblocker appears under both Strategy and Puzzle. Each category page explains what its games have in common and which one to try first.</p></div>
<section class="section tight"><div class="wrap">{cat_tiles(ctx, root)}</div></section>
{chooser_html(ctx, root)}"""
    page(ctx, "categories/index.html", "Game categories", "Browse games by category: strategy, puzzle, arcade and more.", "categories", body)
    for c in ctx.categories:
        games = ctx.games_in(c["slug"])
        if not games:
            continue
        r2 = "../../"
        body = f"""<div class="wrap page-head">{breadcrumb(r2, [("Categories", r2 + "categories/index.html"), (c["name"], None)])}
<h1><span aria-hidden="true">{e(c['icon'])}</span> {e(c['name'])} games</h1><p class="lead">{e(c['description'])}</p></div>
<section class="section tight"><div class="wrap"><h2 class="sr">{e(c['name'])} game list</h2>{grid(ctx, games, r2)}</div></section>"""
        guide = c.get("guide") or []
        if guide:
            body += ('<section class="section tight"><div class="wrap prose"><h2>About these games</h2>'
                     + "".join(linked_text(ctx, r2, "p", t) for t in guide) + "</div></section>")
        # A category with one game and no guide adds nothing a game page doesn't: keep it out of search.
        page(ctx, f"categories/{c['slug']}/index.html", f"{c['name']} games", category_meta(c, games), "categories", body,
             noindex=len(games) < 2 and not guide)


def category_meta(c, games) -> str:
    """Search description of a category page: its own line plus the first games in it."""
    names = [g["title"] for g in games[:3]]
    text = " and ".join([", ".join(names[:-1]), names[-1]]) if len(names) > 1 else "".join(names)
    return f"{c['description']} Play {text} free in your browser."


def related_for(ctx: Ctx, g, limit=4):
    cats = set(g.get("categories", []))
    others = [o for o in ctx.games if o["slug"] != g["slug"]]
    others.sort(key=lambda o: (-len(cats & set(o.get("categories", []))), o["title"]))
    return others[:limit]


def build_game_pages(ctx: Ctx) -> None:
    for g in ctx.games:
        root = "../../"
        slug = g["slug"]
        cats = "".join(f'<a class="chip" href="{root}categories/{c}/index.html">{e(cat_name(ctx, c))}</a>' for c in g["categories"])
        steps = "".join(f"<li>{e(s)}</li>" for s in g.get("instructions", []))
        guide = ctx.guides.get(slug) or {}
        guide_html = ""
        hiw = ctx.how_it_works.get(slug) or []
        if hiw:
            # Facts read from the game's own code: speeds, scoring, AI levels. See data/how_it_works.json.
            guide_html += f"<h2>How {e(g['title'])} works</h2>\n    " + "".join(f"<p>{e(t)}</p>" for t in hiw) + "\n    "
        if guide.get("tips"):
            guide_html += f"<h2>Tips &amp; strategy</h2>\n    <ul class=\"tips\">{''.join(f'<li>{e(t)}</li>' for t in guide['tips'])}</ul>"
        if guide.get("faq"):
            guide_html += f"\n    <h2>{e(g['title'])} FAQ</h2>\n    <div class=\"faq\">" + "".join(
                f"<h3>{e(q)}</h3><p>{e(a)}</p>" for q, a in guide["faq"]) + "</div>"
        arts = [a for a in ctx.articles if a.get("game") == slug]
        if arts:
            guide_html += "\n    <h2>In-depth guides</h2>\n    <ul class=\"tips\">" + "".join(
                f'<li><a href="{root}guides/{e(a["slug"])}/index.html">{e(a["title"])}</a>: {e(a["description"])}</li>'
                for a in arts) + "</ul>"
        rec = ctx.assets.get(g["rights_id"], {})
        related = related_for(ctx, g)
        ld = {"@context": "https://schema.org", "@type": "VideoGame", "name": g["title"], "description": g["description"],
              "url": ctx.url(f"games/{slug}/index.html"), "image": ctx.url(f"play/{slug}/{g['thumbnail']}"),
              "genre": [cat_name(ctx, c) for c in g["categories"]], "gamePlatform": ["Web browser"],
              "applicationCategory": "Game", "operatingSystem": "Any", "isAccessibleForFree": True,
              "author": {"@type": "Organization", "name": rec.get("owner", ctx.site["operator"])},
              "datePublished": g.get("date_added")}
        body = f"""<div class="wrap page-head">{breadcrumb(root, [("Games", root + "games/index.html"), (cat_name(ctx, g['categories'][0]), root + "categories/" + g['categories'][0] + "/index.html"), (g['title'], None)])}</div>
<section class="player-section"><div class="wrap">
  <div class="player orient-{e(g.get('orientation', 'landscape'))}" data-player data-src="{root}{e(g['entry'])}" data-slug="{e(slug)}" data-title="{e(g['title'])}">
    <div class="player-poster" data-state="idle">
      <img src="{root}play/{slug}/{g['thumbnail']}" alt="" aria-hidden="true">
      <div class="poster-inner">
        <h1>{e(g['title'])}</h1>
        <button type="button" class="btn btn-primary btn-lg" data-play><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>Play now</button>
        <p class="muted small">Free · runs in your browser</p>
      </div>
    </div>
    <div class="player-state" data-state="loading" hidden><div class="spinner" aria-hidden="true"></div><p role="status">Loading {e(g['title'])}…</p></div>
    <div class="player-state" data-state="error" hidden><p role="alert"><strong>The game didn't load.</strong><br><span data-error-msg>Check your connection and try again.</span></p><button type="button" class="btn btn-primary" data-retry>Try again</button></div>
    <div class="player-notice" data-notice hidden role="alert"><span data-notice-msg></span><button type="button" class="btn btn-primary btn-sm" data-notice-restart>Restart</button><button type="button" class="btn btn-ghost btn-sm" data-notice-close aria-label="Dismiss">✕</button></div>
    <div class="play-bar" data-play-bar hidden>
      <button type="button" data-exit-fs aria-label="Close the game view">✕</button>
      <span>{e(g['title'])}</span>
      <button type="button" data-bar-fs aria-label="Fullscreen">⛶</button>
      <button type="button" data-bar-restart aria-label="Restart">↻</button>
    </div>
  </div>
  <div class="player-bar">
    <div class="pb-title"><img src="{root}play/{slug}/{g['thumbnail']}" alt="" width="40" height="40"><span><strong>{e(g['title'])}</strong><span class="muted small">{e(cat_name(ctx, g['categories'][0]))}</span></span></div>
    <div class="pb-actions">
      <button type="button" class="btn btn-ghost btn-sm" data-restart disabled>↻ Restart</button>
      <button type="button" class="btn btn-ghost btn-sm" data-share>⤴ Share</button>
      <button type="button" class="btn btn-primary btn-sm" data-fullscreen aria-pressed="false">⛶ Fullscreen</button>
    </div>
  </div>
  <p class="share-msg muted small" data-share-msg role="status" aria-live="polite"></p>
</div></section>
<section class="section tight"><div class="wrap detail-grid">
  <article class="detail-main">
    <h2>About {e(g['title'])}</h2>
    <p>{e(g['description'])}</p>
    <h2>How to play</h2>
    <ol class="steps">{steps}</ol>
    <h2>Controls</h2>
    <dl class="controls"><dt>Desktop</dt><dd>{e(g['controls']['desktop'])}</dd><dt>Mobile &amp; tablet</dt><dd>{e(g['controls']['mobile'])}</dd></dl>
    {guide_html}
  </article>
  <aside class="detail-side">
    <h2>Game details</h2>
    <dl class="facts-list">
      <dt>Categories</dt><dd class="chips">{cats}</dd>
      <dt>Platform</dt><dd>Desktop, tablet &amp; mobile browsers</dd>
      <dt>Modes</dt><dd>{e(mode_text(ctx, g))}</dd>
      <dt>Progress</dt><dd>{('Saved if you log in; guests start fresh each visit' if account_config(ctx) else 'Kept until you close the tab') if g.get('saves_progress') else 'Not saved'}</dd>
      <dt>Added</dt><dd><time datetime="{e(g.get('date_added', ''))}">{e(g.get('date_added', ''))}</time></dd>
      <dt>Made by</dt><dd>{e(rec.get('owner', ctx.site['operator']))}</dd>
      <dt>Rights</dt><dd><a href="{root}licensing/index.html#{e(g['rights_id'])}">Rights record ({e(rec.get('status', 'unknown'))})</a></dd>
    </dl>
  </aside>
</div></section>
{section("You might also like", grid(ctx, related, root, "More games are on the way."), "", root + "games/index.html")}"""
        page(ctx, f"games/{slug}/index.html", f"{g['title']}: {g.get('search_title') or 'play free online'}", g["short_description"], "games", body,
             extra_head=f'<script type="application/ld+json">{json.dumps(ld)}</script>',
             extra_js=f'<script src="{root}assets/player.js"></script>',
             # JPEG share image made by tools/make-og.js (social sites don't preview SVG); thumbnail as fallback
             og_image=f"play/{slug}/og.jpg" if (ROOT / g["source_dir"] / "og.jpg").exists() else f"play/{slug}/{g['thumbnail']}")


def build_search(ctx: Ctx) -> None:
    root = "../"
    body = f"""<div class="wrap page-head">{breadcrumb(root, [("Search", None)])}
<h1 data-search-title>Search games</h1>
<form class="search search-lg" role="search" action="index.html" method="get">
  <label class="sr" for="q2">Search games</label>
  <input id="q2" name="q" type="search" placeholder="Try “strategy” or “color”" data-search-input>
  <button type="submit" aria-label="Search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg></button>
</form></div>
<section class="section tight"><div class="wrap">
<p class="muted" data-search-count role="status" aria-live="polite"></p>
<h2 class="sr">Results</h2><div class="grid" data-search-results></div>
</div></section>"""
    page(ctx, "search/index.html", "Search", "Search all games by name, category or tag.", "", body, noindex=True)


def build_profile(ctx: Ctx) -> None:
    """Login and player profile. Not in the sitemap and without ads: it is a tool, not content."""
    if not account_config(ctx):
        return
    root = "../"
    body = f"""<div class="wrap page-head">{breadcrumb(root, [("Profile", None)])}<h1>Your player profile</h1></div>
<section class="section tight"><div class="wrap prose profile" data-account>
<p class="profile-status" data-status role="status" aria-live="polite"></p>
<div data-guest>
<p class="lead">Logging in is optional. Every game works without it.</p>
<div class="table-scroll"><table><thead><tr><th scope="col">What you get</th><th scope="col">Guest</th><th scope="col">Logged in</th></tr></thead><tbody>
<tr><th scope="row">All games</th><td>Yes</td><td>Yes</td></tr>
<tr><th scope="row">Scores and stars</th><td>Until you close the tab</td><td>On every device you log in to</td></tr>
<tr><th scope="row">Player level</th><td>No</td><td>Yes, it grows as you play</td></tr></tbody></table></div>
<p><button type="button" class="btn btn-primary btn-lg" data-login>Continue with Google</button></p>
<p class="muted small">Scores from this visit are added to your profile. We never see your Google password. Under 18? Ask a parent or guardian first. See what is stored in our <a href="../privacy/index.html">Privacy policy</a>.</p>
</div>
<div data-member hidden>
<h2 data-hello tabindex="-1">Player</h2>
<p class="profile-level">Level <strong data-level>1</strong> <span data-xp>0 XP</span></p>
<progress data-bar max="50" value="0" aria-label="Progress to the next level"></progress>
<p class="muted small"><span data-next></span>. You earn 10 XP for each game you start, 20 for each star and 30 for each best score you set.</p>
<ul class="profile-facts"><li><strong data-stars>0</strong> stars</li><li><strong data-plays>0</strong> games started</li><li><strong data-games>0</strong> different games</li></ul>
<form data-name-form class="profile-name"><label for="pname">Player name (a nickname is fine)</label><div><input id="pname" data-name maxlength="24" autocomplete="nickname"><button class="btn btn-ghost" type="submit">Save name</button></div></form>
<p class="muted small" data-saved></p>
<p class="profile-actions"><button type="button" class="btn btn-ghost" data-logout>Log out</button> <button type="button" class="linklike" data-delete>Delete my profile</button></p>
</div>
<h2>Your scores</h2>
<p class="muted" data-empty>No scores yet. <a href="../games/index.html">Pick a game</a> and come back.</p>
<div class="table-scroll" data-table hidden><table><thead><tr><th scope="col">Game</th><th scope="col">What</th><th scope="col">Score</th></tr></thead><tbody data-scores></tbody></table></div>
</div></section>"""
    page(ctx, "profile/index.html", "Your player profile", "Log in to keep your scores, stars and level on every device.", "profile", body,
         noindex=True, ads_ok=False)


def text_page(ctx: Ctx, slug: str, title: str, desc: str, inner: str, active="") -> None:
    root = "../"
    body = f"""<div class="wrap page-head">{breadcrumb(root, [(title, None)])}<h1>{e(title)}</h1></div>
<section class="section tight"><div class="wrap prose">{inner}</div></section>"""
    page(ctx, f"{slug}/index.html", title, desc, active, body)


def build_info_pages(ctx: Ctx) -> None:
    s = ctx.site
    mail = contact_html(s)
    acc = bool(account_config(ctx))
    updated = "2026-12-26"
    text_page(ctx, "about", "About us", f"Who runs {s['name']}, how we design, code and test our original browser games, and what we promise players.", f"""
<p class="lead">{e(s['name'])} is an independent home for original browser games.</p>
<p>We design and code every game ourselves using open web technology (HTML5, CSS and JavaScript), so games start instantly and work on phones, tablets and computers without installs or plug-ins.</p>
<h2>Who runs this site</h2>
<p>I'm Ayush Kumar, founder of Brand Banao, and I run {e(s['name'])}. {e(s['name'])} is a separate project from Brand Banao: a place for free, original browser games.</p>
<p><strong>About Brand Banao.</strong> Brand Banao is a coaching and consultancy business that also works as an agency.</p>
<ul><li><strong>Agency services:</strong> setting up Google Business Profiles, growing a business's online presence, and building websites, CMS websites and online dashboards.</li>
<li><strong>Coaching:</strong> advanced Excel, AI automations, workflows and dashboard making, Google page development, Google optimization and SEO.</li></ul>
<p>Find Brand Banao at <a href="https://brandbanao.online/" rel="noopener">brandbanao.online</a> and on <a href="https://www.youtube.com/@Brandbanao.online" rel="noopener">YouTube</a>.</p>
<p>To reach me, email {mail}.</p>
<h2>What we believe</h2>
<ul><li><strong>Honest presentation.</strong> No invented play counts, ratings or reviews.</li>
<li><strong>Rights first.</strong> Every game passes a recorded rights review before it is published. See <a href="../licensing/index.html">Game licensing</a>.</li>
<li><strong>Light and fast.</strong> No heavy frameworks and no analytics trackers. Ads are served by Google AdSense, as explained in our <a href="../privacy/index.html">Privacy policy</a>.</li>
<li><strong>Playable by more people.</strong> Keyboard and touch controls, readable contrast, and color-independent cues where color matters.</li></ul>
<h2>How we build and test games</h2>
<ul><li><strong>Rules are checked, not guessed.</strong> The Checkmate Club chess engine is verified with standard perft move counts, every Bay Boss level is checked by a solver to be possible, Mood Tiles levels are generated so they can always be solved, and the hardest Tic Tac Glow opponent is proven unbeatable.</li>
<li><strong>Automated tests on every change.</strong> Game logic has unit tests, and browser tests play each game on desktop, tablet and phone screen sizes before an update goes live.</li>
<li><strong>Games keep improving after launch.</strong> We fix bugs players hit, retune difficulty and add features. Every change players would notice is listed on our <a href="../updates/index.html">Updates</a> page.</li></ul>
<h2>The games</h2><p>We currently have {len(ctx.games)} games, and we add new ones as they are finished and reviewed. Each game page has instructions, controls, strategy tips and a short FAQ written for that game.</p>
<p>Found a bug or have an idea for a game? <a href="../contact/index.html">Tell us</a>.</p>""", "about")
    build_updates(ctx)

    text_page(ctx, "contact", "Contact us", f"How to reach {s['name']} about bugs, rights requests, privacy or partnerships, and what to include for a quick answer.", f"""
<p>We read every message. For the fastest reply, choose the topic that fits:</p>
<ul><li><strong>Bug reports:</strong> tell us the game, your device and browser, and what happened.</li>
<li><strong>Rights or takedown requests:</strong> include the work concerned, proof of ownership, and the page URL. We act on these first.</li>
<li><strong>Privacy requests:</strong> see the <a href="../privacy/index.html">Privacy policy</a>.</li>
<li><strong>Partnerships:</strong> game licensing and distribution.</li></ul>
<p class="callout">Email: {mail}</p>
<p class="muted small">We don't run a contact form, so we don't store your message on this website.</p>
<h2>What helps us fix a bug</h2>
<ul><li>The name of the game, and the level or score you had reached.</li>
<li>Your device and browser, for example "Android phone, Chrome".</li>
<li>What you did just before it went wrong, and whether it happens every time.</li>
<li>A screenshot, if you can take one.</li></ul>
<h2>Before you write</h2>
<ul><li><strong>Lost progress or best scores:</strong> {"if you were logged in, log in again on the Profile page to get them back. Without a login they last only until you close the tab, so we have no copy to restore." if acc else "these last only until you close the tab, and every new visit starts from zero. We have no copy to restore."}</li>
<li><strong>An online room that is slow to open:</strong> the multiplayer server may need a short moment to wake up. Wait a little and try again.</li>
<li><strong>How a game works:</strong> every game page has instructions, tips and a short FAQ, and the <a href="../faq/index.html">site FAQ</a> covers general questions.</li></ul>""")

    online_section = ""
    if (ctx.site.get("multiplayer") or {}).get("server_url"):
        online_section = """
<h2>Online play with friends</h2>
<p>Some games let you play with a friend online. This only happens if you choose “Play with a friend online”. When you do:</p>
<ul><li>Your browser connects to our multiplayer server. The server receives the <strong>display name</strong> you type (it does not need to be your real name), the room code, your moves, and, like any internet connection, your <strong>IP address</strong>.</li>
<li>Rooms exist only in the server's memory. They are deleted about 10 minutes after everyone has left, and in any case after 3 hours. We do not keep match history or store your moves in a database.</li>
<li>The server does not use cookies. Your browser remembers your display name in <code>localStorage</code>, and a temporary reconnect key in <code>sessionStorage</code> (deleted when you close the tab) so you can rejoin after a dropped connection.</li>
<li>Other players in your room see your display name. Please don't use your full name or other personal details as a display name.</li>
<li>The multiplayer server is hosted by Render (render.com). Like most hosts, Render may keep technical logs such as IP addresses and request times for security and reliability.</li></ul>
"""
    account_section = ""
    if acc:
        account_section = f"""
<h2>Optional login and player profile</h2>
<p>You can play every game without logging in. If you choose “Continue with Google” on the <a href="../profile/index.html">Profile page</a>:</p>
<ul><li>Google confirms who you are and shares your <strong>name, email address, profile picture link and an account ID</strong> with our login service, Firebase Authentication. We never receive your Google password.</li>
<li>We store the <strong>player name</strong> you type, your <strong>best scores, stars, unlocked levels, wins and losses, and how often you started each game</strong> in Cloud Firestore, a Google database. We use this only to show you the same profile on every device.</li>
<li>Your profile is private. Other players cannot see it, we do not sell it, and we do not use it for advertising.</li>
<li>Firebase is run by Google, which processes this data for us and may store it outside your country. It also handles technical data such as IP addresses for security. See <a href="https://firebase.google.com/support/privacy" rel="noopener">Privacy and Security in Firebase</a>.</li>
<li>We keep the profile until you delete it. “Delete my profile” on the Profile page erases your saved scores and your login. You can also write to {mail}.</li>
<li>Opening the Profile page loads Google's login code. Other pages load it only while you are logged in.</li></ul>
"""
    ads_section = ""
    if adsense_client(ctx):
        ads_section = """
<h2>Advertising</h2>
<p>We use Google AdSense to show ads. Google and its partners, as third-party vendors, use cookies and similar technologies to serve ads based on your prior visits to this website and other websites. Google's use of advertising cookies enables it and its partners to serve ads to you based on your visits to this site and/or other sites on the internet.</p>
<ul><li>You can opt out of personalised advertising in <a href="https://adssettings.google.com" rel="noopener">Google Ads Settings</a>, or opt out of some third-party vendors' cookies at <a href="https://www.aboutads.info/choices/" rel="noopener">aboutads.info</a>.</li>
<li>Learn <a href="https://policies.google.com/technologies/partner-sites" rel="noopener">how Google uses information from sites that use its services</a>.</li>
<li>Visitors in the European Economic Area, the UK and Switzerland are asked for consent through Google's consent message before personalised ads are shown.</li></ul>
"""
    text_page(ctx, "privacy", "Privacy policy", f"What {s['name']} stores on your device, how Google ads use cookies, what online play sends, and the choices you have.", f"""
<p class="muted">Last updated {updated}.</p>
<h2>Summary</h2><p>{"Login is optional. If you play as a guest, your game progress stays in your own browser until you close the tab. If you log in, it is saved in your player profile." if acc else "No accounts. Game progress stays in your own browser and is gone when you close the tab."} {"The site is free because it shows ads from Google." if adsense_client(ctx) else "No advertising trackers."}</p>
<h2>Data stored on your device</h2>
<p>We use your browser's own storage (<code>sessionStorage</code>, which empties when you close the tab, and <code>localStorage</code>) for strictly functional purposes:</p>
<ul><li>Game progress and high scores (for example unlocked levels and best scores). {"For guests these last until you close the tab; if you log in, they are kept." if acc else "These last until you close the tab."}</li>
<li>Game settings such as sound, speed and difficulty.</li>
<li>A list of games you've played recently and how often, used {"for the “Popular with you” section and, if you log in, for your player level. For guests it is cleared when you close the tab and never leaves the device." if acc else "only for the “Popular with you” section. It is cleared when you close the tab and never leaves your device."}</li>
<li>An optional name for your shared game videos, if you add one. Replays of your last game are made in your browser and are gone when you close or reload the page. A video leaves your device only if you choose to post it.</li>
<li>Your privacy choices.</li></ul>
<p>You can clear this at any time by clearing site data in your browser.</p>
<h2>Optional analytics</h2>
<p>Optional analytics scripts are only loaded if you opt in through <button type="button" class="linklike" data-consent-open>Privacy settings</button>. At the moment no optional scripts are enabled.</p>
{account_section}{ads_section}{online_section}<h2>Server logs</h2><p>Our hosting provider may keep standard access logs (IP address, time, page requested) for security and reliability.</p>
<h2>Children</h2><p>Our games are designed to be suitable for a general audience. {"If you are under 18, please ask a parent or guardian before you log in. If a child has made a profile without permission, write to us and we will delete it." if acc else "We don't knowingly collect personal data from anyone."}</p>
<h2>Contact</h2><p>Questions: {mail}.</p>""")

    terms_login = ""
    if acc:
        terms_login = """
<h2>Player profile</h2><p>Logging in is optional. Use only your own Google account and a player name that does not insult or impersonate anyone. Scores and levels are for fun and have no money value. You can delete your profile at any time on the <a href="../profile/index.html">Profile page</a>.</p>"""
    text_page(ctx, "terms", "Terms & conditions", f"The rules for playing games on {s['name']}: allowed use, ownership, online rooms, advertising and liability.", f"""
<p class="muted">Last updated 2026-12-16.</p>
<h2>Use of the site</h2><p>You may play the games for personal, non-commercial entertainment. Please don't copy, rehost, scrape or modify the games or website without written permission.</p>
<h2>Ownership</h2><p>All games, code, artwork and text on this site are owned by {e(s['operator'])} unless stated otherwise on the <a href="../licensing/index.html">licensing page</a>.</p>
<h2>Playing with other people</h2><p>Online rooms are private and opened with a code or invite link. Please choose a display name that doesn't insult or impersonate anyone, and don't try to cheat, overload or break into the multiplayer server.</p>{terms_login}
<h2>Advertising and other websites</h2><p>This site is free to use and may show ads from Google AdSense. Ads and links can lead to websites we don't control, and those sites have their own terms. How ads use cookies is explained in our <a href="../privacy/index.html">Privacy policy</a>.</p>
<h2>No warranty</h2><p>Games are provided “as is”. We work hard to keep them bug-free but can't guarantee uninterrupted availability. {"Unless you log in, progress" if acc else "Progress"} lasts only until you close the tab.</p>
<h2>Limitation of liability</h2><p>To the extent permitted by law, we are not liable for indirect losses arising from use of the site.</p>
<h2>Changes</h2><p>We may update these terms. The date above shows the latest version.</p>
<h2>Contact</h2><p>{mail}</p>""")

    rows = []
    for g in ctx.games:
        r = ctx.assets.get(g["rights_id"], {})
        tp = r.get("third_party_components") or []
        tp_txt = ", ".join(f"{c.get('name')} ({c.get('license')})" for c in tp) or "None"
        rows.append(f"""<tr id="{e(g['rights_id'])}"><th scope="row"><a href="../games/{g['slug']}/index.html">{e(g['title'])}</a></th>
<td>{e(r.get('owner', ''))}</td><td>{e(r.get('origin', ''))}</td><td>{e(r.get('license', ''))}</td><td>{e(tp_txt)}</td>
<td><span class="badge badge-play">{e(r.get('status', ''))}</span><br><span class="muted small">{e((r.get('reviewed_at') or '')[:10])}</span></td></tr>""")
    text_page(ctx, "licensing", "Game licensing", f"Who owns each game on {s['name']}, its licence and rights status, and how to report a rights concern.", f"""
<p>Every game passes our rights gate before it is published. A game only appears on this site when its rights record is <strong>approved</strong> and lists an owner, a licence and the evidence that was checked. Every approval and change is written to an append-only audit log.</p>
<div class="table-scroll"><table><thead><tr><th>Game</th><th>Owner</th><th>Origin</th><th>Licence</th><th>Third-party parts</th><th>Status</th></tr></thead>
<tbody>{''.join(rows)}</tbody></table></div>
<h2>Fonts &amp; libraries</h2><p>The site uses your device's system fonts and no third-party JavaScript libraries{", apart from Google Firebase for the optional login" if acc else ""}.</p>
<h2>Rights concerns</h2><p>If you believe something here infringes your rights, contact us ({mail}) with details. We review takedown requests promptly and can withdraw a game from the site within one build.</p>""")

    faqs = [
        ("Are the games free?", "Yes. Every game is free to play in your browser."),
        ("Do I need to download or sign up?", ("No. Games run directly in the browser. Logging in is optional and only keeps your scores the same on every device."
         if acc else "No. Games run directly in the browser. There are no accounts.")),
        ("Does it work on my phone?", "Yes. Every game supports touch controls and adapts to small screens. Use Fullscreen for the best experience."),
        ("Where is my progress saved?", ("As a guest, only until you close the tab: every new visit starts from zero. If you log in on the Profile page, your best scores, stars and levels follow you to every device. A half-finished game stays on the device you played it on."
         if acc else "Your scores, stars and levels are kept while the tab is open, even if you refresh the page. When you close it they are cleared, so every new visit starts from zero. Settings such as sound stay.")),
        ("Why don't you show play counts or ratings?", "We won't display numbers we can't verify. Sections like “Trending” are picked by our team and labelled that way."),
        ("A game won't load. What can I do?", "Press “Try again”, then reload the page. If it still fails, tell us your browser and device via the Contact page."),
        ("Can I put your games on my website?", "Not without permission. Contact us about licensing."),
        ("Who makes these games?", "Our own small team designs and codes every game. Each game page lists who made it and links to its rights record on the Game licensing page."),
        ("How often are new games added?", "We add a game when it is finished, tested on desktop and mobile, and has passed our rights review. New games are marked “New” for their first weeks on the site."),
    ]
    if adsense_client(ctx):
        faqs.append(("Why are there ads?", "Ads from Google keep every game free to play. Ads are shown on the website pages, not inside the games while you play. See the Privacy policy for how ad cookies work and how to opt out of personalised ads."))
    items = "".join(f"<details><summary>{e(q)}</summary><p>{e(a)}</p></details>" for q, a in faqs)
    ld = {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
        {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faqs]}
    root = "../"
    body = f"""<div class="wrap page-head">{breadcrumb(root, [("FAQ", None)])}<h1>Frequently asked questions</h1></div>
<section class="section tight"><div class="wrap prose faq">{items}</div></section>"""
    page(ctx, "faq/index.html", "FAQ", "Answers to common questions about playing games on this site.", "", body,
         extra_head=f'<script type="application/ld+json">{json.dumps(ld)}</script>')


def build_updates(ctx: Ctx) -> None:
    try:
        data = load("changelog.json")
    except FileNotFoundError:
        data = {"entries": []}
    rows = "".join(f'<li><time datetime="{e(d)}">{e(d)}</time> <strong>{e(area)}:</strong> {e(t)}</li>'
                   for d, area, t in data["entries"])
    text_page(ctx, "updates", "Updates", f"What changed recently on {ctx.site['name']}: new games, fixes and improvements.",
              f"""<p class="lead">New games, fixes and improvements, newest first.</p><ul class="updates">{rows}</ul>""")


def article_words(a) -> int:
    parts = []
    for b in a["blocks"]:
        parts += b["ul"] if "ul" in b else [b.get("p") or b.get("h") or ""]
    return len(" ".join(parts).split())


def render_blocks(blocks) -> str:
    out = []
    for b in blocks:
        if "h" in b:
            out.append(f"<h2>{e(b['h'])}</h2>")
        elif "ul" in b:
            out.append("<ul>" + "".join(f"<li>{e(t)}</li>" for t in b["ul"]) + "</ul>")
        else:
            out.append(f"<p>{e(b['p'])}</p>")
    return "\n".join(out)


def build_guides(ctx: Ctx) -> None:
    """Long-form, code-verified player guides from data/articles.json: /guides/ index + /guides/<slug>/."""
    if not ctx.articles:
        return
    games = {g["slug"]: g for g in ctx.games}
    items = []
    for a in ctx.articles:
        root = "../../"
        g = games.get(a.get("game"))
        mins = max(1, round(article_words(a) / 220))
        play = ""
        if g:
            play = (f'<p class="callout">Try it yourself: <a href="{root}games/{g["slug"]}/index.html">play {e(g["title"])}</a> '
                    f'free in your browser.</p>')
        ld = {"@context": "https://schema.org", "@type": "Article", "headline": a["title"], "description": a["description"],
              "datePublished": a["published"], "dateModified": a.get("updated", a["published"]),
              "author": {"@type": "Organization", "name": ctx.site["operator"]},
              "publisher": {"@type": "Organization", "name": ctx.site["name"]},
              "mainEntityOfPage": ctx.url(f"guides/{a['slug']}/index.html")}
        crumbs = [("Guides", root + "guides/index.html")]
        body = f"""<div class="wrap page-head">{breadcrumb(root, crumbs + [(a['title'], None)])}<h1>{e(a['title'])}</h1>
<p class="muted small">Published <time datetime="{e(a['published'])}">{e(a['published'])}</time> · {mins} min read{' · about ' + e(g['title']) if g else ''}</p></div>
<section class="section tight"><div class="wrap prose"><article>
<p class="lead">{e(a['description'])}</p>
{render_blocks(a['blocks'])}
{play}
<p class="muted small">Every number in this guide was checked against the game's source code. If you spot something that no longer matches the game, <a href="{root}contact/index.html">tell us</a>.</p>
<p><a href="{root}guides/index.html">← All guides</a></p>
</article></div></section>"""
        page(ctx, f"guides/{a['slug']}/index.html", a["title"], a["description"], "guides", body,
             extra_head=f'<script type="application/ld+json">{json.dumps(ld)}</script>')
        about = f' · <a href="../games/{g["slug"]}/index.html">{e(g["title"])}</a>' if g else ""
        items.append(f'<li><h2><a href="{e(a["slug"])}/index.html">{e(a["title"])}</a></h2><p>{e(a["description"])}</p>'
                     f'<p class="muted small"><time datetime="{e(a["published"])}">{e(a["published"])}</time> · {mins} min read{about}</p></li>')
    root = "../"
    body = f"""<div class="wrap page-head">{breadcrumb(root, [("Guides", None)])}<h1>Player guides</h1></div>
<section class="section tight"><div class="wrap prose">
<p class="lead">Longer reads about how our games work under the hood, and how to use that to play better. Each guide is written from the game's own code, so the numbers match what you see on screen.</p>
<ul class="guide-list">{''.join(items)}</ul></div></section>"""
    page(ctx, "guides/index.html", "Player guides",
         f"In-depth {ctx.site['name']} guides: how the game AIs think, how levels are generated, and strategy written from each game's code.",
         "guides", body)


def build_404(ctx: Ctx) -> None:
    root = ctx.site.get("base_path", "/")
    if not root.endswith("/"):
        root += "/"
    body = f"""<section class="section"><div class="wrap center-block">
<p class="big-code grad">404</p><h1>This level doesn't exist</h1>
<p class="lead">The page you're looking for moved or never spawned.</p>
<div class="hero-cta"><a class="btn btn-primary" href="{root}index.html">Back to home</a><a class="btn btn-ghost" href="{root}games/index.html">All games</a></div>
</div></section>"""
    html = head(ctx, root, "Page not found", "Page not found.", "404.html",
                '<meta name="robots" content="noindex">') + header(ctx, root, "") + body + footer(ctx, root)
    write(ctx, "404.html", html, sitemap=False)


# --------------------------------------------------------------------------
# Assets
# --------------------------------------------------------------------------
def copy_assets(ctx: Ctx) -> None:
    dest = ctx.out / "assets"
    dest.mkdir(parents=True, exist_ok=True)
    for f in SITE_SRC.iterdir():
        if f.name in ("account.js", "account-core.js", "cloud.js") and not account_config(ctx):
            continue
        if f.is_file():
            shutil.copy2(f, dest / f.name)
    # site-data.js: search index + tracking config, as a script so it works on file:// too
    index = [{"slug": g["slug"], "title": g["title"], "desc": g["short_description"], "tags": g.get("tags", []),
              "cats": [{"slug": c, "name": cat_name(ctx, c)} for c in g["categories"]],
              "thumb": f"play/{g['slug']}/{g['thumbnail']}", "saves": bool(g.get("saves_progress") and account_config(ctx)),
              "isNew": ctx.is_new(g)} for g in ctx.games]
    trackers = [t for t in ctx.tracking.get("trackers", [])]
    (dest / "site-data.js").write_text(
        "window.GL_GAMES=" + json.dumps(index, ensure_ascii=False) + ";\n"
        "window.GL_TRACKING=" + json.dumps(trackers, ensure_ascii=False) + ";\n"
        + ("window.GL_ACCOUNT=" + json.dumps(account_config(ctx)) + ";\n" if account_config(ctx) else ""), encoding="utf-8")


def copy_games(ctx: Ctx) -> None:
    kit = ROOT / "games" / "_kit"
    if kit.exists():
        shutil.copytree(kit, ctx.out / "play" / "_kit", dirs_exist_ok=True)
        # Multiplayer config for the games. Online play is offered only for games whose registry entry has
        # modes.online = true AND when a server URL is configured; the game still checks /health before showing it.
        mp = ctx.site.get("multiplayer") or {}
        cfg = {"serverUrl": (mp.get("server_url") or "").rstrip("/"),
               "games": [g.get("mp_id", g["slug"]) for g in ctx.games if modes(g)["online"]] if mp.get("server_url") else []}
        (ctx.out / "play" / "_kit" / "mp-config.js").write_text(
            "window.GL_MP=" + json.dumps(cfg) + ";\n", encoding="utf-8")
    for g in ctx.games:
        src = ROOT / g["source_dir"]
        if not (src / "index.html").exists():
            raise SystemExit(f"Game {g['slug']}: {src}/index.html not found")
        dst = ctx.out / "play" / g["slug"]
        shutil.copytree(src, dst, dirs_exist_ok=True,
                        ignore=shutil.ignore_patterns("*.test.js", "README.md", "__pycache__"))
        stamp_assets(dst / "index.html")


def stamp_assets(page: Path) -> None:
    """Add ?v=<content hash> to the page's own .js/.css links, so after a release a browser never mixes a cached old
    script with a new page (each file's URL changes only when its content does)."""
    html = page.read_text(encoding="utf-8")

    def repl(m: re.Match) -> str:
        url = m.group(2)
        if "://" in url or url.startswith("/") or "?" in url:
            return m.group(0)
        f = (page.parent / url).resolve()
        if not f.is_file():
            return m.group(0)
        v = hashlib.sha256(f.read_bytes()).hexdigest()[:10]
        return f'{m.group(1)}="{url}?v={v}"'
    page.write_text(re.sub(r'\b(src|href)="([^"#]+\.(?:js|css))"', repl, html), encoding="utf-8")


REDIRECT_PAGE = """<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>{title} has moved</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="{title} has moved to a new address.">
<meta name="robots" content="noindex"><link rel="canonical" href="{canonical}">
<meta http-equiv="refresh" content="0; url={target}">
<script>location.replace({target_js} + location.search + location.hash);</script>
</head><body><h1>{title} has moved</h1><p>New address: <a href="{target}">{title}</a>.</p></body></html>
"""


def build_redirects(ctx: Ctx) -> None:
    """Old addresses of renamed games keep working (bookmarks, shared links, invite links with #join=CODE)."""
    for g in ctx.games:
        for old in g.get("old_slugs", []):
            for kind, page_path in (("games", f"games/{g['slug']}/index.html"), ("play", g["entry"])):
                target = "../../" + page_path
                out = ctx.out / kind / old / "index.html"
                out.parent.mkdir(parents=True, exist_ok=True)
                out.write_text(REDIRECT_PAGE.format(title=e(g["title"]), canonical=e(ctx.url(f"games/{g['slug']}/index.html")),
                                                    target=e(target), target_js=json.dumps(target)), encoding="utf-8")


def clean_links(ctx: Ctx) -> None:
    """Site pages link to /games/chess/ instead of /games/chess/index.html: the same address as the canonical tag and
    the sitemap, so search engines do not meet two addresses for one page. Game bundles (play/) are left alone."""
    def repl(m: re.Match) -> str:
        return f'{m.group(1)}="{m.group(2) or "./"}{m.group(3)}"'
    for f in ctx.out.rglob("*.html"):
        if f.relative_to(ctx.out).parts[0] == "play":
            continue
        html = f.read_text(encoding="utf-8")
        new = re.sub(r'\b(href|action)="((?:[^":?#]*/)?)index\.html((?:[?#][^"]*)?)"', repl, html)
        if new != html:
            f.write_text(new, encoding="utf-8")


def build_meta(ctx: Ctx) -> None:
    # <lastmod> = date of the newest entry in the public update log (data/changelog.json). Every site
    # update listed there regenerates all pages (shared nav/footer), so it is a real change date, not the build date.
    entries = load("changelog.json").get("entries", [])
    last = max((x[0] for x in entries), default="")
    lm = f"<lastmod>{e(last)}</lastmod>" if re.fullmatch(r"\d{4}-\d{2}-\d{2}", last) else ""
    urls = "".join(f"<url><loc>{e(ctx.url(p))}</loc>{lm}</url>" for p in sorted(ctx.pages))
    (ctx.out / "sitemap.xml").write_text(
        f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{urls}</urlset>\n',
        encoding="utf-8")
    (ctx.out / "robots.txt").write_text(
        f"User-agent: *\n{'Disallow: /' if ctx.preview else 'Allow: /'}\nSitemap: {ctx.site['base_url'].rstrip('/')}/sitemap.xml\n", encoding="utf-8")
    (ctx.out / ".nojekyll").write_text("", encoding="utf-8")
    client = adsense_client(ctx)
    if client:
        (ctx.out / "ads.txt").write_text(
            f"google.com, {client.removeprefix('ca-')}, DIRECT, f08c47fec0942fa0\n", encoding="utf-8")


def build(out: Path, data_dir: Path = None, strict: bool = False, today: date | None = None,
          base_url: str | None = None, base_path: str | None = None, preview_pending: bool = False,
          mp_server: str | None = None, demo_login: bool = False) -> Ctx:
    if strict and preview_pending:
        raise SystemExit("--preview-pending cannot be combined with --strict: preview builds are never publishable.")
    ctx = Ctx(data_dir or ROOT / "data", out, today, preview_pending)
    for g in ctx.gate.pending:
        print(f"PREVIEW: including {g['slug']} although its rights record is pending")
    if demo_login:  # local tests only: the tests replace Google with a stand-in, these values reach nobody
        ctx.account = {"enabled": True, "firebase": {k: "demo" for k in ("apiKey", "authDomain", "projectId", "appId")}}
    if base_url:
        ctx.site["base_url"] = base_url.rstrip("/")
    if base_path:
        ctx.site["base_path"] = base_path if base_path.endswith("/") else base_path + "/"
    if mp_server is not None:
        ctx.site["multiplayer"] = dict(ctx.site.get("multiplayer") or {}, server_url=mp_server)
    mp_url = (ctx.site.get("multiplayer") or {}).get("server_url") or ""
    if mp_url and not (mp_url.startswith("https://") or mp_url.startswith("http://localhost") or mp_url.startswith("http://127.0.0.1")):
        raise SystemExit("multiplayer server_url must be https:// (or http://localhost for local testing)")
    if ctx.gate.errors or ctx.gate.withheld:
        for g, why in ctx.gate.withheld:
            print(f"WARNING: withholding {g.get('slug')}: {why}")
        for err in ctx.gate.errors:
            print(f"WARNING: {err}")
        if strict:
            raise SystemExit("Build stopped by rights gate (--strict).")
    ctx.warnings = config_warnings(ctx.site)
    for w in ctx.warnings:
        print("CONFIG WARNING: " + w)
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)
    copy_assets(ctx)
    copy_games(ctx)
    build_redirects(ctx)
    build_home(ctx)
    build_all_games(ctx)
    build_categories(ctx)
    build_game_pages(ctx)
    build_search(ctx)
    build_profile(ctx)
    build_info_pages(ctx)
    build_guides(ctx)
    build_404(ctx)
    build_meta(ctx)
    return ctx


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="Build the static site")
    ap.add_argument("--out", type=Path, default=ROOT / "dist")
    ap.add_argument("--strict", action="store_true", help="fail if the rights gate withholds anything")
    ap.add_argument("--base-url", help="override site.json base_url (e.g. https://user.github.io/repo)")
    ap.add_argument("--base-path", help="override site.json base_path (e.g. /repo/)")
    ap.add_argument("--preview-pending", action="store_true",
                    help="LOCAL PREVIEW ONLY: also build games whose rights record is pending (adds a banner and noindex)")
    ap.add_argument("--mp-server", help="override site.json multiplayer.server_url (e.g. http://localhost:3001 for local testing)")
    ap.add_argument("--demo-login", action="store_true", help="LOCAL TESTS ONLY: switch the login on with dummy Firebase values")
    args = ap.parse_args(argv)
    if args.demo_login and not (args.base_url or "").startswith(("http://127.0.0.1", "http://localhost")):
        raise SystemExit("--demo-login is for local tests: use it with --base-url http://127.0.0.1:PORT")
    ctx = build(args.out, strict=args.strict, base_url=args.base_url, base_path=args.base_path,
                preview_pending=args.preview_pending, mp_server=args.mp_server, demo_login=args.demo_login)
    clean_links(ctx)
    print(f"Built {len(ctx.pages) + 1} pages and {len(ctx.games)} games into {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
