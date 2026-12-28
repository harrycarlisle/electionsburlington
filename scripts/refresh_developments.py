"""Check Burlington's application index and supporting records. Rebuild /development/."""
import argparse
import concurrent.futures
import datetime as dt
import hashlib
import html
import json
import re
import time
import urllib.request
from html.parser import HTMLParser
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data/developments.json'
WATCH = ROOT / 'data/development-watch.json'
INDEX = ROOT / 'development/index.html'
CITY = 'https://www.burlington.ca'
FEED = CITY + '/news-and-notices/news-views/current-development-projects/'
PREFIX = '/news-and-notices/posts/current-development-projects/'
ZONE = ZoneInfo('America/Toronto')
LINK = 'https://burlingtonnews.ca/development/'
STATUSES = {'Approved', 'Appealed', 'Under Review', 'Refused', 'Pre-Application',
            'On Hold', 'Received', 'Site Plan Application'}
esc = html.escape


def save(path, text):
    if not path.exists() or path.read_text() != text:
        tmp = path.with_suffix(path.suffix + '.tmp')
        tmp.write_text(text)
        tmp.replace(path)


def fetch(url):
    if not url.startswith((CITY + '/', 'https://ero.ontario.ca/')):
        return None
    req = urllib.request.Request(url, headers={'User-Agent': 'BurlingtonNews/1.0 (+https://burlingtonnews.ca/feedback/)'})
    for attempt in range(2):
        try:
            with urllib.request.urlopen(req, timeout=16) as res:
                if res.geturl().rstrip('/') != url.rstrip('/'):
                    return None
                raw = res.read(6_000_001)
                if len(raw) > 6_000_000:
                    return None
                return raw
        except OSError:
            if not attempt:
                time.sleep(1)
    return None


class Record(HTMLParser):
    """Ignore changing navigation, scripts, widgets and random CMS element IDs."""
    def __init__(self):
        super().__init__()
        self.parts = []
        self.docs = []
        self.inside = self.skip = False

    def handle_starttag(self, tag, attrs):
        if tag == 'main':
            self.inside = True
        if tag in ('script', 'style', 'noscript'):
            self.skip = True
        if tag == 'a' and self.inside:
            url = dict(attrs).get('href') or ''
            if '.pdf' in url.lower() or 'jus-olt' in url or 'escribemeetings' in url:
                self.docs.append(url)

    def handle_endtag(self, tag):
        if tag == 'main':
            self.inside = False
        if tag in ('script', 'style', 'noscript'):
            self.skip = False

    def handle_data(self, text):
        if self.inside and not self.skip:
            self.parts.append(text)


def fingerprint(raw):
    if not raw:
        return None
    content = raw
    if not raw.startswith(b'%PDF'):
        parser = Record()
        parser.feed(raw.decode('utf-8', 'replace'))
        text = ' '.join(' '.join(parser.parts).split()).split(' Subscribe Make us')[0]
        if len(text) < 260 or re.search('access denied|captcha challenge', text, re.I):
            return None
        content = (text + '\n' + '\n'.join(sorted(parser.docs))).encode()
    return hashlib.sha256(content).hexdigest()


def field(block, pattern):
    m = re.search(pattern, block, re.S | re.I)
    return ' '.join(html.unescape(re.sub('<[^>]+>', ' ', m[1])).split()) if m else ''


def read_feed(raw, today):
    """Use only the City's named, dated, local records. Never interpret an absent listing as withdrawal."""
    if not raw:
        return []
    found = {}
    for block in re.split(r'<li\s+class="gs-feed-list-item\b', raw.decode('utf-8', 'replace'))[1:]:
        path = field(block, r'<a[^>]+href="(' + PREFIX + r'[a-z0-9-]+/)"[^>]*class="gs-feed-list-title')
        name = field(block, r'<a[^>]+class="gs-feed-list-title[^"]*"[^>]*>(.*?)</a>')
        stamp = field(block, r'class="gs-feed-list-date"[^>]*>(.*?)</span>')
        stage = field(block, r'class="news-tag [^"]*"[^>]*>\s*<span>(.*?)</span>')
        try:
            day = dt.datetime.strptime(stamp, '%b %d, %Y').date()
        except ValueError:
            continue
        if not path or not 3 < len(name) < 205 or day > today or stage not in STATUSES:
            continue
        url = CITY + path
        found[url] = dict(name=name, recordDate=day.isoformat(), source=url, status=stage)
    return list(found.values())


def sources(p):
    if p['kind'] == 'History':
        return []
    return [p['source']] + [a['source'] for a in p['support']]


def refresh(data, previous, today, fetcher=fetch):
    stamp = today.isoformat()
    projects = data['projects']
    urls = {url for p in projects for url in sources(p)}
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        pages = dict(zip(sorted(urls | {FEED}), pool.map(fetcher, sorted(urls | {FEED}))))
    stream = read_feed(pages.pop(FEED), today)
    report = dict(checkedAt=stamp, changes=[], review=[], discoveries=[])
    if not stream:
        report['review'].append(dict(id='index', name='Application index', source=FEED,
                                     reason='No valid dated records. Preserved last good index.'))
        report['discoveries'] = previous.get('discoveries', [])
    else:
        tracked = {p['source'] for p in projects}
        report['discoveries'] = [row for row in stream if row['source'] not in tracked]
        report['indexCheckedAt'] = stamp
    if not stream and previous.get('indexCheckedAt'):
        report['indexCheckedAt'] = previous['indexCheckedAt']
    hashes = {url: fingerprint(raw) for url, raw in pages.items()}
    for p in projects:
        ref = {k: p[k] for k in ('id','name','recordDate','source','status')}
        if p.get('editorCheck'):
            report['review'].append(dict(ref, reason=p['editorCheck']))
        if not sources(p):
            continue
        # An automated check never overwrites the reviewed baseline. Compare all
        # supporting decisions. City category tags can lag the dated decision.
        missing = [u for u in sources(p) if hashes[u] is None]
        changed = [u for u in sources(p) if hashes[u] and hashes[u] != p.get('evidence', {}).get(u)]
        index = next((r for r in stream if r['source'] == p['source']), None)
        if index and index['status'].lower() != p.get('indexLabel', p['status']).lower():
            changed.append(FEED)
        if changed:
            report['changes'].append(dict(ref, changedSources=changed, indexEntry=index))
            report['review'].append(dict(ref, reason='Compare changed City or tribunal records before revising the summary.'))
            p['checkNote'] = 'The source changed. This summary reflects the earlier check.'
        elif missing:
            report['review'].append(dict(ref, reason='Record unavailable. Last verified facts retained.', sources=missing))
            p['checkNote'] = 'A source was unavailable at the latest check.'
        else:
            p['verifiedAt'] = stamp
            p.pop('checkNote', None)
    return report


def validate(data):
    seen = set()
    for p in data['projects']:
        if not re.fullmatch('[a-z0-9-]+', p['id']) or p['id'] in seen:
            raise ValueError('Check project identifier ' + p['id'])
        seen.add(p['id'])
        if not all(p.get(k) for k in ('status','source','location','name','details','neighbourhood','verifiedAt','recordDate')):
            raise ValueError('Missing fields in ' + p['id'])
        if not (43.25 < p['lat'] < 43.6 and -80.1 < p['lng'] < -79.6):
            raise ValueError('Check coordinates for ' + p['id'])
        if dt.date.fromisoformat(p['recordDate']) > dt.date.fromisoformat(p['verifiedAt']):
            raise ValueError('Record dated after check')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--offline', action='store_true', help='Render only from the stored records')
    args = parser.parse_args()
    data = json.loads(DATA.read_text())
    validate(data)
    report = json.loads(WATCH.read_text()) if WATCH.is_file() else {}
    if not args.offline:
        report = refresh(data, report, dt.datetime.now(ZONE).date())
    from render_developments import render
    page = render(data, report)
    for path, value in ((WATCH,report), (DATA,data)):
        save(path, json.dumps(value, indent=2, ensure_ascii=False) + '\n')
    save(INDEX, page)
    print(f"Development tracker: {len(data['projects'])} entries, {len(report.get('discoveries', []))} additional City listings, "
          f"{len(report.get('changes', []))} changed, {len(report.get('review', []))} for review.")
    for row in report.get('review', []):
        print('Check:', row['name'], row['reason'])
    if not args.offline and any('unavailable' in r['reason'] or r['id'] == 'index' for r in report['review']):
        print('::warning::At least one development source failed. Kept the last verified information.')


if __name__ == '__main__':
    main()
