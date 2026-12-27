"""Checks for the long-form player guides (data/articles.json -> /guides/): each article is long enough,
original (no paragraph copied from other data files), tied to a real game, built, linked and in the sitemap."""
import json
import shutil
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
sys.path.insert(0, str(ROOT / "scripts"))

import build_static_site  # noqa: E402


def load(name):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def texts(article):
    out = []
    for b in article["blocks"]:
        out += b["ul"] if "ul" in b else [b.get("p") or b.get("h") or ""]
    return out


class ArticleDataTests(unittest.TestCase):
    def setUp(self):
        self.articles = load("articles.json")["articles"]
        self.games = {g["slug"] for g in load("games.json")["games"] if g.get("status") != "draft"}

    def test_there_are_articles(self):
        self.assertGreaterEqual(len(self.articles), 7)

    def test_fields_and_uniqueness(self):
        for key in ("slug", "title", "description"):
            vals = [a[key] for a in self.articles]
            self.assertEqual(len(vals), len(set(vals)), f"duplicate {key}")
        for a in self.articles:
            with self.subTest(article=a["slug"]):
                self.assertRegex(a["slug"], r"^[a-z0-9-]+$")
                self.assertRegex(a["published"], r"^\d{4}-\d{2}-\d{2}$")
                self.assertIn(a["game"], self.games)
                self.assertTrue(50 <= len(a["description"]) <= 170, "description length for search snippets")

    def test_length(self):
        for a in self.articles:
            with self.subTest(article=a["slug"]):
                words = build_static_site.article_words(a)
                self.assertGreaterEqual(words, 600)
                self.assertLessEqual(words, 1000)
                self.assertGreaterEqual(sum(1 for b in a["blocks"] if "h" in b), 3, "needs section headings")

    def test_no_text_copied_from_other_pages(self):
        other = set()
        for paras in load("how_it_works.json").values():
            if isinstance(paras, list):
                other.update(paras)
        for c in load("categories.json")["categories"]:
            other.add(c.get("description", ""))
            other.update(c.get("guide", []))
        for g in load("game_guides.json").values():
            if isinstance(g, dict):
                other.update(g.get("tips", []))
                other.update(a for _, a in g.get("faq", []))
        seen = {}
        for a in self.articles:
            for t in texts(a):
                if len(t.split()) < 8:
                    continue  # headings and short lines may repeat
                self.assertNotIn(t, other, f"{a['slug']} copies text from another data file")
                self.assertNotIn(t, seen, f"{a['slug']} repeats text from {seen.get(t)}")
                seen[t] = a["slug"]


class ArticleBuildTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp())
        cls.out = cls.tmp / "dist"
        cls.ctx = build_static_site.build(cls.out, data_dir=DATA, today=date(2026, 12, 13), mp_server="")
        cls.articles = load("articles.json")["articles"]

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp)

    def read(self, rel):
        return (self.out / rel).read_text(encoding="utf-8")

    def test_pages_built_and_in_sitemap(self):
        sitemap = self.read("sitemap.xml")
        self.assertIn("/guides/</loc>", sitemap)
        for a in self.articles:
            with self.subTest(article=a["slug"]):
                html = self.read(f"guides/{a['slug']}/index.html")
                full = a["title"] + " | Gridlight Arcade"   # the site name is left out when search engines would cut the title
                self.assertIn(f"<title>{full if len(full) <= 65 else a['title']}</title>", html.replace("&#x27;", "'"))
                self.assertEqual(html.count("<h1"), 1)
                self.assertIn('"@type": "Article"', html)
                self.assertNotIn("noindex", html)
                self.assertIn(f"/guides/{a['slug']}/</loc>", sitemap)

    def test_articles_are_linked(self):
        index = self.read("guides/index.html")
        home = self.read("index.html")
        self.assertIn('href="guides/index.html"', home, "nav/footer link to /guides/")
        for a in self.articles:
            with self.subTest(article=a["slug"]):
                self.assertIn(f'href="{a["slug"]}/index.html"', index)
                if (self.out / "games" / a["game"] / "index.html").exists():
                    game = self.read(f"games/{a['game']}/index.html")
                    self.assertIn(f'guides/{a["slug"]}/index.html', game, "game page links its guide")


if __name__ == "__main__":
    unittest.main()
