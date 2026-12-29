import unittest
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
from search_indexing_hygiene import recent_news

class NewsWindow(unittest.TestCase):
    def test_exact_age(self):
        for today in ("2026-12-28", "2027-03-15", "2027-11-08"):
            now = datetime.fromisoformat(today + "T01:00:00+00:00")
            rows = [dict(type="NewsArticle",title="Local",path=str(hours),
                    published=(now-timedelta(hours=hours)).astimezone(ZoneInfo("America/Toronto")).isoformat())
                    for hours in (0, 47.99, 48, 49, -1)]
            other = [dict(rows[0], path="undated",published=today), dict(rows[0],path="short-story",type="ShortStory")]
            self.assertEqual([item["path"] for item in recent_news(rows + rows + other, now)], ["0","47.99"])

if __name__ == "__main__": unittest.main()
