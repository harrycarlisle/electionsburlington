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
    def test_size_and_coverage(self):
        bank,local=load()
        for key,deck in bank.items():
            p=dict(id='2027-01-01',label='January',title='Test',
                   grid=[key[i:i+5] for i in range(0,25,5)], words=deck)
            self.assertGreaterEqual(validate(p,bank,local),15)
            self.assertEqual([w['dir'] for w in deck].count('across'),5)
            self.assertEqual([w['dir'] for w in deck].count('down'),5)
        for grid in (['ABCDEF']*5, ['ABCDE']*6, ['AB#DE']*5, ['#####']*5):
            with self.assertRaises(ValueError):
                validate(dict(p,grid=grid),bank,local)
        for wrong in (deck[:-1],deck[:9]+[deck[0]], [dict(deck[0],n=9)]+deck[1:]):
            with self.assertRaises(ValueError):
                validate(dict(p,words=wrong),bank,local)

if __name__=='__main__': unittest.main()
