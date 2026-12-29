"""Check the static article experience against the same sitemap the site uses."""
from pathlib import Path
import json
import re
import shutil
import tempfile
import unittest

import search_indexing_hygiene as h
from story_navigation import build_navigation


class StoryNavigationTests(unittest.TestCase):
    def test_published_pages(self):
        rows = json.loads((h.ROOT / 'stories/search-index.json').read_text(encoding='utf8'))
        urls = {row['url'] for row in rows}
        self.assertGreater(len(urls), 3)
        with tempfile.TemporaryDirectory() as work:
            root = Path(work)
            shutil.copytree(h.STORIES, root / 'stories')
            (root / 'data').mkdir()
            shutil.copy(h.ROOT / 'data/related-topics.json', root / 'data')
            (root / 'assets').symlink_to(h.ROOT / 'assets', target_is_directory=True)
            build_navigation(root, h.existing_news_schema, h.replace_news_schema)
            for row in rows:
                path = Path(row['url'].strip('/')) / 'index.html'
                doc = (root / path).read_text(encoding='utf8')
                self.assertEqual(doc, (h.ROOT / path).read_text(encoding='utf8'), path)
                links = re.findall(r'<a class="article-related-card" href="([^"]+)"', doc)
                self.assertEqual(len(set(links)), 3, path)
                self.assertTrue(set(links) <= urls - {row['url']}, path)
                self.assertNotIn('<section class="sources">', doc)
                self.assertNotIn('/stories/flight-risk-burlington-ultimate/', links)
                if row['url'] == '/stories/flight-risk-burlington-ultimate/':
                    self.assertEqual(row['section'], 'Short story')
                    self.assertEqual(h.existing_news_schema(doc)['@type'], 'ShortStory')
                    self.assertIn('<div class="article-kicker keep-label">Short story</div>', doc)


if __name__ == '__main__':
    unittest.main()
