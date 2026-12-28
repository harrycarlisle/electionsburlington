"""Offline regressions for the municipal, gardens and library schedules."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from refresh_events import BUDGET, BPL, LIGHTS, SKATE, WINTER, local, refresh, write


class RefreshTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.data = Path(folder.name)
        self.live = self.data / "explore-events.json"
        self.archive = self.data / "explore-events-archive.json"
        self.nearby = self.data / "explore-events-nearby.json"
        for path in (self.live, self.archive, self.nearby):
            write(path, {"events":[]})
        self.now = local("2026-12-27T20:00")
        self.row = dict(id="23", changed=None, title="Family Storytime", location="Central",
                        location_id="6", raw_start_time="2026-12-29 09:00:00", raw_end_time="2026-12-29 10:00:00",
                        url=BPL + "/event/23", ages="Children Early Years", event_type="INPERSON",
                        private_event="0", registration_cost="0", enable_billing="0", third_party_reg="0")
        self.rows = [self.row]

    def get(self, url):
        if url == BUDGET:
            return "<main>proposed 2027 budget. Both meetings are hybrid. Tuesday, Jan. 12, 7 – 8:30 p.m. at Alton Community Centre, Community Room 1, 3040 Tim Dobbie Dr. Thursday, Jan. 14, 7 – 8:30 p.m. at Burlington Seniors’ Centre, Community Room 3, 2285 New St.</main>"
        if url == SKATE:
            return "<main>Tim Hortons Free Holiday Skating Drop-in only <p>Monday, Dec. 28, 2026</p><p>Skyway Arena</p><p>4 - 8 p.m.</p><p>Saturday, Jan. 2, 2027</p><p>Appleby Rink 2</p><p>Noon - 4 p.m.</p></main>"
        if url == LIGHTS:
            return "<main>Burlington Festival of Lights Nov. 27, 2026 to Jan. 3, 2027 4 p.m. to Midnight daily Spencer Smith Park 1400 Lakeshore Rd more than 60</main>"
        if url == WINTER:
            return "<main>2026 Operational Dates December 27-30 (Sun-Wed) January 2 to 3 (Sat-Sun) 5:30 to 10 p.m. Hendrie Park Adult $22 Child (age 3 to 12) $18 Parking is included 680 Plains Road W Infant / Toddler (age 0-2) FREE +HST &amp; $2 Service Fee</main>"
        if "communico.co" in url:
            return '[{"line1":"2331 New Street","name":"Central","id":"6","locality":"Burlington"}]'
        if "eeventcaldata" in url:
            return json.dumps(self.rows)
        if "burlingtondowntown.ca" in url:
            return '{"events":[], "total_pages":0}'
        raise AssertionError(url)

    def run_check(self, **kwargs):
        return refresh(self.data, self.now, get=kwargs.pop("get", self.get), **kwargs)

    def events(self, path=None):
        return json.loads((path or self.live).read_text())["events"]

    def test_first_pull_and_repeat(self):
        self.rows.append(dict(self.row))
        self.assertEqual(self.run_check()["added"],19)
        self.assertEqual(self.run_check()["added"],0)
        events = self.events()
        self.assertEqual(len({e["id"] for e in events}),19)
        self.assertEqual(next(e for e in events if e["feed"]=="skating")["start"],"2026-12-28T16:00:00-05:00")
        self.assertEqual(events[0]["end"],"2026-12-28T00:00:00-05:00")
        winter = [e["start"][:10] for e in events if e["feed"]=="winter"]
        self.assertNotIn("2026-12-31",winter)
        self.assertNotIn("2027-01-01",winter)

    def test_expiry_and_duplicate_nearby(self):
        self.run_check()
        write(self.nearby, {"events":[dict(self.events()[0], id="other-id")]})
        self.now = local("2026-12-28T00:00")
        self.assertEqual(self.run_check(offline=True, get=lambda _:self.fail("network"))["expired"],2)
        self.assertEqual(len(self.events(self.archive)),2)
        self.assertEqual(self.events(self.archive)[0]["alternateIds"],["other-id"])
        self.assertEqual(self.events(self.nearby),[])

    def test_failure_retains_date_and_marks_listing(self):
        self.run_check()
        first = self.events()
        self.now = local("2026-12-27T21:00")
        def fail(_):
            raise TimeoutError("offline")
        report = self.run_check(get=fail)
        self.assertTrue(all(not x["ok"] for x in report["sources"].values()))
        self.assertEqual(self.events(), [dict(e, status="check-needed") for e in first])
        self.run_check()
        self.assertTrue(all(e.get("status") is None for e in self.events()))

    def test_removed_or_cancelled(self):
        self.run_check()
        self.row["changed"] = "2"
        self.run_check()
        self.assertTrue(any(e.get("status")=="check-needed" for e in self.events()))
        self.row["changed"] = "1"
        self.assertEqual(self.run_check()["cancelled"],1)
        self.assertFalse(any(e["id"]=="bpl-23" for e in self.events()))
        self.assertEqual(self.events(self.archive)[0]["archiveReason"],"cancelled")
        self.row["changed"] = None
        self.assertTrue(any("reappeared" in r["reason"] for r in self.run_check()["review"]))

    def test_private_external_and_ambiguous(self):
        self.rows.append(dict(self.row, id="99",private_event="1"))
        self.rows.append(dict(self.row, id="90",url="https://example.org"))
        report = self.run_check()
        self.assertEqual(report["sources"]["bpl"]["count"],1)
        self.assertEqual(report["review"][0]["id"],"bpl-90")
        self.assertEqual(local("2027-07-10T14:00").isoformat(),"2027-07-10T14:00:00-04:00")
        with self.assertRaises(ValueError):
            local("2027-03-14T02:30")

    def test_damaged_storage_fails_closed(self):
        self.archive.write_text("broken")
        with self.assertRaises(ValueError):
            self.run_check()
        self.assertEqual(self.archive.read_text(),"broken")
        self.assertEqual(self.events(),[])


if __name__ == "__main__":
    unittest.main()
