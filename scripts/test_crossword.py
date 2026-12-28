import json, unittest
from datetime import datetime,timedelta
from crossword import edition,load,validate,DATA,START,create
class Puzzles(unittest.TestCase):
    def test_edition(self):
        for day, utc_hour in [('2026-12-28',11),('2027-03-14',10),('2027-11-07',11)]:
            now=datetime.fromisoformat(f'{day}T{utc_hour}:00:00+00:00')
            self.assertEqual(edition(now),now.date())
            self.assertEqual(edition(now-timedelta(seconds=1)),now.date()-timedelta(days=1))
    def test_archive_and_next(self):
        bank,local=load()
        data=[json.loads(p.read_text()) for p in sorted(DATA.glob('20*.json'))]
        self.assertGreaterEqual(len(data),20)
        self.assertEqual(len({tuple(row['grid']) for row in data}),len(data))
        for row in data: validate(row,bank,local)
        calendar=json.loads((DATA/'calendar.json').read_text())
        for n,(key,url) in enumerate(calendar.items()):
            self.assertEqual(str(START+timedelta(days=n)),key)
            self.assertEqual(url,'/games/crossword/data/'+key+'.json')
            self.assertTrue((DATA/(key+'.json')).is_file())
        nextday=START+timedelta(days=len(calendar))
        nextp=create(nextday,data,bank,local)
        validate(nextp,bank,local)
        self.assertFalse({w['answer'] for p in data[-16:] for w in p['words']} & {w['answer'] for w in nextp['words']})
if __name__=='__main__': unittest.main()
