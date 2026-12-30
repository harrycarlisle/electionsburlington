"""Build Burlington 5×5 editions from a local, curated supply of interlocking fills."""
import json
import re
from collections import Counter
from datetime import date, datetime, timedelta
from functools import cache
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'games/crossword/data'
START = date(2026, 12, 27)
MONTHS = [date(2026, m, 1) for m in range(1, 13)]
LOCAL = ZoneInfo('America/Toronto')
DIRECTIONS = {'across': (0, 1), 'down': (1, 0)}


def edition(now):
    here = now.astimezone(LOCAL)
    return here.date() - timedelta(days=int(here.hour < 6))


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


@cache
def titles():
    # A title stays with its fill even if a date is reassigned.
    return json.loads((ROOT/'scripts/crossword_titles.json').read_text())


def check_title(title, answers):
    require(isinstance(title, str) and 1 <= len(title.split()) <= 3 and
            title == ' '.join(title.split()) and re.search(r'[^\W\d_]', title),
            f'Use a title of one to three words: {title!r}')
    require(not any(answer in title.upper() for answer in answers),
            f'Title contains a grid answer: {title}')


def slots(grid):
    require(isinstance(grid, list) and len(grid) == 5 and
            all(isinstance(s, str) and re.fullmatch('[A-Z#]{5}', s) for s in grid),
            'Only five rows of five cells are allowed')
    found = []
    for direction in DIRECTIONS:
        lines = grid if direction == 'across' else list(map(''.join, zip(*grid)))
        for i, line in enumerate(lines):
            runs = list(re.finditer('[A-Z]+', line))
            require(len(runs) == 1 and len(runs[0][0]) >= 3, 'One 3–5 letter slot per row and column')
            start = runs[0].start()
            r, c = (i, start) if direction == 'across' else (start, i)
            found.append((r, c, direction, runs[0][0]))
    starts = sorted({(r, c) for r, c, _, _ in found})
    for r, c, direction, word in found:
        yield starts.index((r, c)) + 1, r, c, direction, word


def load():
    book = json.loads((ROOT/'scripts/crossword_minis.json').read_text())
    places = book['places']
    for w, (clue, area, url) in places.items():
        require(url.startswith('https://') and area in ('B', 'H', 'R') and clue.strip(), w)
    # Context clues set ordinary wordplay locally. Place facts have source links.
    local = {w: a[1] for w, a in {**places, **book['scenes']}.items()}
    bank = {}
    for key in dict.fromkeys(book['order'] + list(book['layouts'])):
        extra = book['layouts'][key]
        require(len(key) == 25, key)
        grid = [key[i:i+5] for i in range(0, 25, 5)]
        deck = []
        coverage = Counter()
        for n, row, col, direction, answer in slots(grid):
            if answer in places:
                clue = places[answer][0]
            elif answer in extra.split():
                clue = book['scenes'][answer][0]
            else:
                clue = book['fill'][answer]
            if answer in places or answer in extra.split():
                coverage[local[answer]] += 1
            deck.append(dict(n=n, row=row, col=col, dir=direction, answer=answer, clue=clue))
        require(coverage['B'] >= 2 and len(coverage) >= 2 and sum(coverage.values()) >= 5, key)
        bank[key] = deck
    return bank, local


def validate(p, bank, local):
    require(date.fromisoformat(p['id']).isoformat() == p['id'] and p['label'].strip() and p['title'].strip(), 'Edition metadata')
    grid, deck = p['grid'], p['words']
    actual = set(slots(grid))
    key = ''.join(grid)
    answers = {w['answer'] for w in deck}
    check_title(p['title'], answers)
    require(len(deck) == len(answers) == len({w['clue'] for w in deck}) == 10, 'Duplicate or missing clue or answer')
    require(actual == {(w['n'], w['row'], w['col'], w['dir'], w['answer']) for w in deck}, 'Number, start, answer or direction')
    require(key in bank and {w['answer']:w['clue'] for w in deck} ==
            {w['answer']:w['clue'] for w in bank[key]}, 'Unrecognised grid or clue')
    coverage = Counter()
    for n, r, c, d, w in actual:
        dr, dc = DIRECTIONS[d]
        for j, ch in enumerate(w):
            a, b = r+dr*j, c+dc*j
            require(grid[a][b] == ch, 'Bad crossing')
            coverage[a,b] += 1
    live = {(r,c) for r,s in enumerate(grid) for c,ch in enumerate(s) if ch != '#'}
    require(set(coverage) == live and set(coverage.values()) == {2}, 'Unchecked or stray letter')
    seen, stack = set(), [next(iter(live))]
    while stack:
        r,c = stack.pop()
        if (r,c) in seen or (r,c) not in live:
            continue
        seen.add((r,c))
        stack.extend([(r+1,c),(r-1,c),(r,c-1),(r,c+1)])
    require(seen == live, 'Disconnected grid')
    return len(live)


def create(day, previous, bank, local):
    # Layout order is part of the bank. The first available fully checked
    # fill keeps the rolling answer window intact even if an editor swaps a day.
    used = {''.join(x['grid']) for x in previous}
    recent = {w['answer'] for p in previous[-16:] for w in p['words']}
    named = titles()
    taken = {p['title'].casefold() for p in previous}
    key = next((k for k,deck in bank.items() if k not in used and k in named and
                named[k].casefold() not in taken and
                recent.isdisjoint(w['answer'] for w in deck)), None)
    require(key, 'Add a newly titled 5×5 layout without answers from the last 16 editions.')
    label = f'{day:%A, %B} {day.day}, {day.year}'
    p = dict(id=day.isoformat(), label=label, title=named[key],
             grid=[key[i:i+5] for i in range(0,25,5)], words=bank[key])
    validate(p, bank, local)
    return p


def write(path, text):
    if not path.exists() or path.read_text() != text:
        path.write_text(text)


def build(today):
    bank, local = load()
    # Keep every reserved date, including any beyond this week's buffer.
    dates = set(MONTHS) | {START+timedelta(days=i) for i in range((today-START).days+8)}
    dates.update(date.fromisoformat(p.stem) for p in DATA.glob('20*.json'))
    dates.update(map(date.fromisoformat,json.loads((DATA/'calendar.json').read_text())))
    archive, index, missing = [], {}, []
    seen_titles = set()
    for day in sorted(dates):
        path = DATA/(day.isoformat()+'.json')
        if path.exists():
            p = json.loads(path.read_text())
        else:
            require(day >= START, 'A monthly archive file is missing')
            p = create(day, archive, bank, local)
            missing.append((path, p))
        require(p['id'] == day.isoformat(), 'Wrong edition')
        validate(p, bank, local)
        require(p['title'].casefold() not in seen_titles, 'Repeated puzzle title: '+p['title'])
        seen_titles.add(p['title'].casefold())
        require(all(p['grid'] != old['grid'] for old in archive), 'Repeated board')
        archive.append(p)
        if day >= START:
            index[p['id']] = '/games/crossword/data/'+path.name
    for path,p in missing:
        write(path, json.dumps(p,ensure_ascii=False,indent=1)+'\n')
    write(DATA/'calendar.json', json.dumps(index,indent=2)+'\n')
    print(len(archive), 'checked 5×5 boards through', archive[-1]['id'], len(bank)-len(archive), 'unused grids')
    return archive


if __name__ == '__main__':
    from crossword_pages import pages
    today = edition(datetime.now(LOCAL))
    pages(build(today), today)
