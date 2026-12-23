import json
import re
import shutil
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import build_static_site  # noqa: E402
import check_site  # noqa: E402


class BuildTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp())
        cls.out = cls.tmp / "dist"
        # preview build: includes games whose rights are still pending, so every registered game is checked.
        # Multiplayer is forced off here (mp_server="") so the "off" behaviour is tested whatever site.json says.
        cls.ctx = build_static_site.build(cls.out, data_dir=ROOT / "data", today=date(2026, 11, 18), preview_pending=True, mp_server="")
        cls.registry = json.loads((ROOT / "data" / "games.json").read_text(encoding="utf-8"))["games"]

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp)

    def read(self, rel):
        return (self.out / rel).read_text(encoding="utf-8")

    def test_required_pages_exist(self):
        for rel in ["index.html", "games/index.html", "categories/index.html", "search/index.html",
                    "about/index.html", "contact/index.html", "privacy/index.html", "terms/index.html",
                    "licensing/index.html", "faq/index.html", "404.html", "sitemap.xml", "robots.txt",
                    "assets/site.css", "assets/consent.js", "assets/site-data.js"]:
            self.assertTrue((self.out / rel).exists(), rel)

    def test_each_game_has_page_and_playable_bundle(self):
        for slug in [g["slug"] for g in self.registry]:
            page = self.read(f"games/{slug}/index.html")
            self.assertIn(f'data-src="../../play/{slug}/index.html"', page)
            self.assertIn("How to play", page)
            self.assertIn('"@type": "VideoGame"', page)
            self.assertTrue((self.out / "play" / slug / "index.html").exists())
            self.assertTrue((self.out / "play" / slug / "game.js").exists())

    def test_home_has_all_sections(self):
        home = self.read("index.html")
        for sid in ("featured", "trending", "new", "categories", "popular"):
            self.assertIn(f'id="{sid}"', home)
        # "Recently added" only appears when it has a game that no earlier section shows
        if 'id="recent"' in home:
            self.assertIn("<h3>", home.split('id="recent"', 1)[1].split("</section>", 1)[0])
        self.assertIn("About the platform", home)

    def test_no_fabricated_stats(self):
        for page in self.out.rglob("*.html"):
            text = page.read_text(encoding="utf-8").lower()
            for bad in ("plays</", "k plays", "ratingvalue", "aggregaterating", "reviewcount"):
                self.assertNotIn(bad, text, f"{page} contains '{bad}'")

    def test_login_is_absent_when_switched_off_and_honest_when_on(self):
        out = self.tmp / "login"
        for on in (False, True):
            build_static_site.build(out, data_dir=ROOT / "data", mp_server="", demo_login=on) if on else None
            base = out if on else self.out
            acc = json.loads((ROOT / "data" / "account.json").read_text(encoding="utf-8"))
            if not on and acc["enabled"]:
                continue
            home, privacy, faq = ((base / f).read_text(encoding="utf-8") for f in ("index.html", "privacy/index.html", "faq/index.html"))
            self.assertEqual("assets/account.js" in home, on)
            self.assertEqual((base / "profile" / "index.html").exists(), on)
            self.assertEqual("Firebase" in privacy, on)
            self.assertEqual("No accounts" in privacy, not on)
            self.assertEqual("There are no accounts" in faq, not on)
        prof = (out / "profile" / "index.html").read_text(encoding="utf-8")
        self.assertIn('content="noindex', prof)
        self.assertNotIn("adsbygoogle", prof)
        self.assertNotIn("/profile/", (out / "sitemap.xml").read_text(encoding="utf-8"))

    def test_clean_links_leave_games_alone(self):
        import re
        out = self.tmp / "clean"
        ctx = build_static_site.build(out, data_dir=ROOT / "data", mp_server="")
        build_static_site.clean_links(ctx)
        home, game = (out / "index.html").read_text(encoding="utf-8"), (out / "games" / "chess" / "index.html").read_text(encoding="utf-8")
        self.assertIsNone(re.search(r'href="[^":]*index\.html"', home))
        self.assertIn('href="games/chess/"', home)
        self.assertIn('data-src="../../play/chess/index.html"', game)
        self.assertIn('href="../../"', game)

    def test_withheld_game_is_not_built(self):
        data = Path(tempfile.mkdtemp())
        try:
            for f in (ROOT / "data").iterdir():
                shutil.copy(f, data / f.name)
            assets = json.loads((data / "assets.json").read_text(encoding="utf-8"))
            assets["records"][1]["status"] = "pending"  # neon-dodge
            (data / "assets.json").write_text(json.dumps(assets), encoding="utf-8")
            out = data / "dist"
            build_static_site.build(out, data_dir=data)
            self.assertFalse((out / "games" / "rush-arena").exists())
            self.assertFalse((out / "play" / "rush-arena").exists())
            self.assertNotIn("rush-arena", (out / "assets" / "site-data.js").read_text(encoding="utf-8"))
            with self.assertRaises(SystemExit):
                build_static_site.build(data / "dist2", data_dir=data, strict=True)
        finally:
            build_static_site.DATA = ROOT / "data"
            shutil.rmtree(data)

    def test_search_index_matches_games(self):
        js = self.read("assets/site-data.js")
        m = re.search(r"window\.GL_GAMES=(\[.*?\]);", js)
        games = json.loads(m.group(1))
        self.assertEqual(sorted(g["slug"] for g in games), sorted(g["slug"] for g in self.registry))

    def test_no_broken_links(self):
        problems = check_site.check(self.out)
        self.assertEqual(problems, [], "\n".join(problems))

    def test_placeholder_contact_email_is_never_rendered(self):
        # a placeholder address is replaced by a notice, never shown as a mailto link
        for placeholder in ("hello@example.com", ""):
            html = build_static_site.contact_html({"contact_email": placeholder})
            self.assertNotIn("example.com", html)
            self.assertIn("contact email not yet published", html)
        for rel in ("contact/index.html", "privacy/index.html", "terms/index.html", "licensing/index.html"):
            self.assertNotIn("example.com", self.read(rel), rel)

    def test_real_contact_email_is_linked(self):
        site = {"contact_email": "owner@realdomain.test", "base_url": "https://x.test"}
        self.assertEqual(build_static_site.config_warnings(site), [])
        self.assertIn('href="mailto:owner@realdomain.test"', build_static_site.contact_html(site))
        self.assertTrue(build_static_site.is_placeholder_email("hello@example.com"))
        self.assertTrue(build_static_site.is_placeholder_email(""))

    def test_player_has_error_states_and_no_fake_ready(self):
        page = self.read("games/rush-arena/index.html")
        for marker in ('data-state="loading"', 'data-state="error"', "data-retry", "data-notice", "data-exit-fs"):
            self.assertIn(marker, page)
        js = self.read("assets/player.js")
        self.assertIn("LOAD_GRACE", js)
        self.assertIn("gl:ready", js)

    def test_games_announce_ready_and_errors(self):
        for slug in ("wayblocker", "rush-arena", "chroma-shift"):
            js = (self.out / "play" / slug / "game.js").read_text(encoding="utf-8")
            self.assertIn("gl:ready", js, slug)
            self.assertIn("gl:error", js, slug)
            self.assertIn("gl:restart", js, slug)
        # kit-based games get the protocol from games/_kit/gl-kit.js
        kit = (self.out / "play" / "_kit" / "gl-kit.js").read_text(encoding="utf-8")
        for msg in ("gl:ready", "gl:error", "gl:restart"):
            self.assertIn(msg, kit)
        for g in self.registry:
            html = (self.out / "play" / g["slug"] / "index.html").read_text(encoding="utf-8")
            if "../_kit/gl-kit.js" in html:
                js = (self.out / "play" / g["slug"] / "game.js").read_text(encoding="utf-8")
                self.assertIn("K.ready()", js, g["slug"])
                self.assertIn("K.init(", js, g["slug"])

    def test_registry_is_consistent(self):
        ids, slugs = set(), set()
        for g in self.registry:
            self.assertNotIn(g["id"], ids); self.assertNotIn(g["slug"], slugs)
            ids.add(g["id"]); slugs.add(g["slug"])
            self.assertIn("modes", g, g["slug"])
            self.assertTrue((ROOT / g["source_dir"] / g["thumbnail"]).exists(), g["slug"])
        self.assertEqual(len(self.registry), 16)

    def test_no_online_badge_without_a_server(self):
        # online play must never be advertised until a multiplayer server is configured
        for page in self.out.rglob("*.html"):
            text = page.read_text(encoding="utf-8")
            self.assertNotIn('badge-new">Online<', text, page)
            self.assertNotIn("Online with a friend", text, page)
        self.assertIn("2P same device", self.read("games/chess/index.html"))
        self.assertNotIn("Online play not available yet", self.read("games/chess/index.html"))
        self.assertNotIn("Online play with friends", self.read("privacy/index.html"))

    def test_preview_build_is_marked_and_not_indexable(self):
        self.assertIn("Preview build, not for publishing", self.read("index.html"))
        self.assertIn('name="robots" content="noindex"', self.read("index.html"))
        self.assertIn("Disallow: /", self.read("robots.txt"))

    def test_strict_build_refuses_pending_rights_and_preview_cannot_be_strict(self):
        pending = [g for g in self.ctx.gate.pending]
        if pending:  # while the owner has not approved new games, a publishable build must stop
            with self.assertRaises(SystemExit):
                build_static_site.build(self.tmp / "strict", data_dir=ROOT / "data", strict=True)
        build_static_site.DATA = ROOT / "data"
        with self.assertRaises(SystemExit):
            build_static_site.build(self.tmp / "both", data_dir=ROOT / "data", strict=True, preview_pending=True)

    def test_multiplayer_config_is_off_without_a_server(self):
        js = self.read("play/_kit/mp-config.js")
        self.assertIn('"serverUrl": ""', js)
        self.assertIn('"games": []', js)

    def test_multiplayer_config_with_a_server(self):
        out = self.tmp / "mp"
        try:
            build_static_site.build(out, data_dir=ROOT / "data", preview_pending=True, mp_server="https://mp.example.test")
            js = (out / "play" / "_kit" / "mp-config.js").read_text(encoding="utf-8")
            self.assertIn("https://mp.example.test", js)
            self.assertIn("tic-tac-toe", js); self.assertIn("chess", js)
            self.assertNotIn("rush-arena", js)
            page = (out / "games" / "chess" / "index.html").read_text(encoding="utf-8")
            self.assertIn("Online with a friend", page)
            privacy = (out / "privacy" / "index.html").read_text(encoding="utf-8")
            self.assertIn("Online play with friends", privacy)  # the policy explains online play once it is on
            self.assertIn("display name", privacy); self.assertIn("IP address", privacy)
            with self.assertRaises(SystemExit):  # plain http is refused except for localhost
                build_static_site.build(self.tmp / "mp2", data_dir=ROOT / "data", preview_pending=True, mp_server="http://mp.example.test")
        finally:
            build_static_site.DATA = ROOT / "data"

    def test_sitemap_lists_game_pages(self):
        sm = self.read("sitemap.xml")
        self.assertIn("/games/wayblocker/", sm)
        self.assertNotIn("404", sm)

    def test_sitemap_lastmod_is_newest_update_date(self):
        import json, re
        sm = self.read("sitemap.xml")
        entries = json.loads((ROOT / "data" / "changelog.json").read_text(encoding="utf-8"))["entries"]
        newest = max(x[0] for x in entries)
        self.assertEqual(sm.count("<url>"), sm.count(f"<lastmod>{newest}</lastmod>"))
        self.assertTrue(re.fullmatch(r"\d{4}-\d{2}-\d{2}", newest))

    def test_game_pages_share_a_jpeg_image(self):
        import json, re
        games = [g for g in json.loads((ROOT / "data" / "games.json").read_text(encoding="utf-8"))["games"] if g.get("status") == "published"]
        for g in games:
            if not (ROOT / g["source_dir"] / "og.jpg").exists():
                continue
            html = self.read(f"games/{g['slug']}/index.html")
            m = re.search(r'<meta property="og:image" content="([^"]+)"', html)
            self.assertTrue(m and m.group(1).endswith(f"/play/{g['slug']}/og.jpg"), g["slug"])

    def test_about_names_owner_without_phone_number(self):
        import re
        about = self.read("about/index.html")
        self.assertIn("Ayush Kumar", about)
        self.assertIn("Brand Banao", about)
        for p in self.out.rglob("*.html"):
            html = p.read_text(encoding="utf-8")
            self.assertNotIn("tel:", html, str(p))
            self.assertIsNone(re.search(r"\+91[\s-]?\d", html), str(p))

    def test_hidden_attribute_beats_component_display(self):
        # the All games filter sets card.hidden; .card is display:flex, so without this rule nothing was filtered
        self.assertIn("[hidden] { display: none !important; }", self.read("assets/site.css"))

    def test_heading_levels_are_not_skipped(self):
        import re
        pages = [p for p in self.out.rglob("index.html") if "play" not in p.relative_to(self.out).parts]
        self.assertTrue(pages)
        for p in pages:
            levels = [int(n) for n in re.findall(r"<h([1-6])[\s>]", p.read_text(encoding="utf-8"))]
            for prev, cur in zip(levels, levels[1:]):
                self.assertLessEqual(cur - prev, 1, f"{p}: h{prev} then h{cur}")

    def test_homepage_shows_each_game_card_once(self):
        import re
        home = self.read("index.html")
        main = home.split('<section class="section', 1)[1]  # skip the hero, which spotlights one game
        links = re.findall(r'<h3><a href="games/([a-z0-9-]+)/index.html"', main)
        self.assertTrue(links)
        self.assertEqual(len(links), len(set(links)), f"repeated cards: {links}")


if __name__ == "__main__":
    unittest.main()
