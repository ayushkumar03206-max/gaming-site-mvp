"""Content checks for game pages: every published game has its own guide and 'How it works' section,
and the text is not copied between games."""
import json
import re
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
sys.path.insert(0, str(ROOT / "scripts"))

import build_static_site  # noqa: E402


def load(name):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


class ContentTests(unittest.TestCase):
    def setUp(self):
        self.games = [g for g in load("games.json")["games"] if g.get("status") != "draft"]
        self.guides = load("game_guides.json")
        self.hiw = load("how_it_works.json")

    def test_every_game_has_guide_and_how_it_works(self):
        for g in self.games:
            with self.subTest(game=g["slug"]):
                self.assertTrue(self.guides.get(g["slug"], {}).get("tips"), "missing tips")
                self.assertTrue(self.guides.get(g["slug"], {}).get("faq"), "missing FAQ")
                self.assertGreaterEqual(len(self.hiw.get(g["slug"], [])), 3, "need 3+ 'How it works' paragraphs")

    def test_no_paragraph_is_reused_across_games(self):
        seen = {}
        for slug, paras in self.hiw.items():
            if slug.startswith("_"):
                continue
            for p in paras:
                self.assertNotIn(p, seen, f"{slug} repeats text from {seen.get(p)}")
                seen[p] = slug

    def test_game_links_in_category_text_name_real_games(self):
        data = load("categories.json")
        slugs = {g["slug"] for g in self.games}
        found = re.findall(r"\[\[(.*?)\]\]", json.dumps(data))
        self.assertTrue(found)
        for ref in found:
            self.assertIn(ref, slugs)

    def test_categories_page_helps_to_choose(self):
        tmp = Path(tempfile.mkdtemp())
        try:
            ctx = build_static_site.build(tmp / "dist", data_dir=DATA, mp_server="")
            page = (tmp / "dist" / "categories" / "index.html").read_text(encoding="utf-8")
            two = (tmp / "dist" / "categories" / "multiplayer" / "index.html").read_text(encoding="utf-8")
        finally:
            shutil.rmtree(tmp)
        main = re.search(r"<main.*?</main>", page, re.S)[0]
        self.assertGreaterEqual(len(re.sub(r"<[^>]+>", " ", main).split()), 250)
        self.assertNotIn("[[", page + two)
        chess = next(g["title"] for g in ctx.games if g["slug"] == "chess")
        self.assertIn(f'<a href="../games/chess/index.html">{chess}</a>', page)
        self.assertIn('href="../../games/tower-builder/index.html"', two)


if __name__ == "__main__":
    unittest.main()
