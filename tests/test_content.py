"""Content checks for game pages: every published game has its own guide and 'How it works' section,
and the text is not copied between games."""
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"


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


if __name__ == "__main__":
    unittest.main()
