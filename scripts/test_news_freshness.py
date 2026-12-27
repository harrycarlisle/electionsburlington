"""Isolated freshness tests. Never contact live sources or write to the site."""
import datetime as dt
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import build_editorial_queue as queue
import update_civic_watch as watch
from news_freshness import TZ, current_scan, fresh_brief
from refresh_breaking_now import contextual_story_candidates
from render_live_homepage import selected_breaking_visible, editorial_hero
from sources import metrolinx, weather
from sources.score import passes_breaking_threshold

NOW = dt.datetime(2026, 12, 27, 6, tzinfo=TZ)
HEADLINE = "Council approves Burlington transit budget at Monday meeting"
FRESH = {"headline": HEADLINE, "sourcePublishedAt": NOW.isoformat()}


class FreshnessTests(unittest.TestCase):
    def test_quiet_day_replaces_stale_article_and_queue(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            data = root / "data"
            data.mkdir()
            brief = data / "daily-brief.json"
            brief.write_text(json.dumps({"items": [FRESH]}))
            with patch.multiple(watch, DATA=data, ARCHIVE=data / "archive",
                                IMAGE_HISTORY=data / "images.json", SOURCES=[]):
                watch.main()
            doc = json.loads(brief.read_text())
            self.assertEqual(doc["items"], [])
            stamp = json.loads((data / "source-monitor.json").read_text())["checkedAt"]
            self.assertEqual(doc["sourcesCheckedAt"], stamp)
            row = dict(FRESH, sourcePublishedAt=stamp, sourceType="official",
                       verificationTier="primary", url="https://example.org/notice",
                       summary="Burlington approves expanded bus service for commuters.", importance=5)
            output = data / "queue.json"
            with patch.multiple(queue, ROOT=root, OUT=output):
                for checked, expected in [(stamp, 1), (NOW.isoformat() + "bad", 0), (None, 0)]:
                    brief.write_text(json.dumps({"items": [row], "sourcesCheckedAt": checked}))
                    queue.main()
                    self.assertEqual(len(json.loads(output.read_text())["publishReady"]), expected)

    def test_toronto_day_and_scan_identity(self):
        probe = NOW.replace(hour=0, minute=5)
        for minutes, expected in [(1, True), (6, False), (-5, False)]:
            stamp = (probe - dt.timedelta(minutes=minutes)).isoformat()
            self.assertEqual(current_scan({"sourcesCheckedAt": stamp}, {"checkedAt": stamp}, probe), expected)
        self.assertFalse(current_scan({"sourcesCheckedAt": probe.isoformat()},
                                     {"checkedAt": NOW.replace(hour=0).isoformat()}, probe))

    def test_publication_date_is_required(self):
        self.assertTrue(fresh_brief(FRESH, NOW))
        for fields in [
            {"headline": "Water Safety Water Safety Water Safety"},
            {"sourcePublishedAt": None, "date": NOW.date().isoformat()},
            {"sourcePublishedAt": (NOW - dt.timedelta(hours=37)).isoformat()},
            {"sourcePublishedAt": (NOW + dt.timedelta(minutes=3)).isoformat()},
            {"sourcePublishedAt": NOW.date().isoformat(), "radarClass": "Breaking"},
            {"expiresAt": NOW.isoformat()},
        ]:
            self.assertFalse(fresh_brief({**FRESH, **fields}, NOW))

    def test_no_fake_publication_time_on_recheck(self):
        stamp = NOW.isoformat()
        go = {"generatedAt": stamp, "alerts": [{"headline": "Service suspended"}]}
        warning = {"headline": "Tornado warning for Burlington"}
        for row in [metrolinx.collect(stamp, go)[0], weather.collect(stamp, cached=[warning])[0]]:
            self.assertFalse(row["publishedAt"])
            self.assertFalse(passes_breaking_threshold(row, NOW)[0])

    def test_timing_guards_for_breaking_and_hero(self):
        fresh = {"headline": "Police close Brant Street in Burlington", "url": "/stories/test/",
                 "image": "/assets/test.webp", "publishedAt": NOW.isoformat(),
                 "confidenceScore": 5, "sourceType": "official", "city": "Burlington"}
        self.assertTrue(passes_breaking_threshold(fresh, NOW)[0])
        for invalid in [{"status": "expired"}, {"expiresAt": NOW.isoformat()},
                        {"publishedAt": (NOW + dt.timedelta(hours=1)).isoformat()}]:
            row = {**fresh, **invalid}
            self.assertFalse(passes_breaking_threshold(row, NOW)[0])
            live = {"items": [row], "mode": "breaking"}
            self.assertFalse(selected_breaking_visible(live, {}, NOW))
            self.assertIsNone(editorial_hero({}, live, {}, NOW))

    def test_old_context_does_not_reset_on_refresh(self):
        story = {"id": "park", "url": "/stories/park/", "headline": "LaSalle Park",
                 "publishedAt": "2026-06-01T08:00:00-04:00", "localUpdateReason": "New agreement"}
        self.assertFalse(contextual_story_candidates({}, {"items": [story]}, [], "", NOW))
        story["contextTimestamp"] = (NOW - dt.timedelta(hours=2)).isoformat()
        current = contextual_story_candidates({}, {"items": [story]}, [], "", NOW)
        self.assertEqual(dt.datetime.fromisoformat(current[0]["contextTimestamp"]), dt.datetime.fromisoformat(story["contextTimestamp"]))
        self.assertIsNone(editorial_hero({}, {"mode": "breaking", "items": [dict(story, image="/image.webp")]}, {}, NOW))


if __name__ == "__main__":
    unittest.main()
