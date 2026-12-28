import datetime as dt
import json
import unittest
from refresh_developments import DATA, FEED, WATCH, fingerprint, refresh, read_feed, validate
from render_developments import render


class Tracker(unittest.TestCase):
    def setUp(self):
        self.data = json.loads(DATA.read_text())
        self.today = dt.date.fromisoformat(self.data['updated']) + dt.timedelta(days=5)
        self.watch = json.loads(WATCH.read_text())

    def test_summary_and_links(self):
        validate(self.data)
        page = render(self.data, self.watch)
        for p in self.data['projects']:
            self.assertIn(f'id="{p["id"]}"', page)
            self.assertIn(p['verifiedAt'].split('-')[0], page)
        self.assertIn('application/ld+json', page)

    def test_outage_does_not_reverify(self):
        row = self.data['projects'][0]
        checked = row['verifiedAt']
        report = refresh(self.data, self.watch, self.today, lambda _: None)
        self.assertEqual(row['verifiedAt'], checked)
        self.assertEqual(report['discoveries'], self.watch['discoveries'])
        self.assertTrue(report['review'])

    def test_changed_record_is_held(self):
        row = self.data['projects'][0]
        checked = row['verifiedAt']
        fixture = b'<main>' + b'City record. ' * 30 + b'</main>'
        report = refresh(self.data, self.watch, self.today, lambda _: fixture)
        self.assertEqual(row['verifiedAt'], checked)
        self.assertEqual(report['changes'][0]['id'], row['id'])
        self.assertIsNone(fingerprint(b'<main>Unknown page</main>'))

    def test_only_dated_local_filings(self):
        sample = b'''<li class="gs-feed-list-item test"><a href="/news-and-notices/posts/current-development-projects/a-road/" class="gs-feed-list-title heading">A Road</a><span class="gs-feed-list-date">Jan 01, 2025</span><span class="news-tag tag"><span>Approved</span></span></li>'''
        self.assertEqual(len(read_feed(sample * 2, self.today)), 1)
        self.assertFalse(read_feed(sample.replace(b'2025', b'2099'), self.today))
        self.assertFalse(read_feed(sample.replace(b'/news-', b'https://other.test/news-'), self.today))


if __name__ == '__main__':
    unittest.main()
