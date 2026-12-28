"""Check the public directory, static links, images and machine-readable data without a browser."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit, unquote
from urllib.request import Request, urlopen
import argparse, json, os, sys, xml.etree.ElementTree as ET
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://burlingtonnews.ca"
TZ = ZoneInfo("America/Toronto")

class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.refs = []
        self.json = False
        self.data = []
        self.title = False
        self.canonical = ''
        self.noindex = False

    def handle_starttag(self, tag, pairs):
        attrs = dict(pairs)
        if tag == 'script' and attrs.get('type') == 'application/ld+json':
            self.json = True
        if tag == 'meta' and attrs.get('name') == 'robots' and 'noindex' in attrs.get('content', ''):
            self.noindex = True
        if tag == 'title':
            self.title = True
        if tag == 'link' and attrs.get('rel') == 'canonical':
            self.canonical = attrs.get('href')
        if tag in {'a','link','img','audio','source','script'}:
            self.refs.append(attrs.get('src') or attrs.get('href') or '')
        if tag in {'img','source'} and attrs.get('srcset'):
            self.refs.extend(v.strip().split(' ')[0] for v in attrs['srcset'].split(','))
    def handle_endtag(self, tag):
        if tag == 'script':
            self.json = False
    def handle_data(self, text):
        if self.json:
            self.data.append(json.loads(text))

def path_for(ref):
    path = ROOT / unquote(urlsplit(ref).path).lstrip('/')
    if not path.resolve().is_relative_to(ROOT):
        raise ValueError('Invalid local resource path')
    return path / 'index.html' if path.is_dir() else path

def primary_files():
    return [node.text for node in ET.parse(ROOT/'sitemap.xml').findall('.//{*}loc')]

def public(url):
    try:
        if urlsplit(url).netloc != 'burlingtonnews.ca':
            return 'invalid public URL'
        req = Request(url, headers={'User-Agent':'BurlingtonNews/1.0 public verification'})
        with urlopen(req, timeout=16) as r:
            raw = r.read(4096)
            if r.status != 200 or b'<html' not in raw.lower():
                return 'no HTML'
    except Exception as ex:
        return str(ex)
    return ''

def check(live=False):
    issues = []
    refs = set()
    urls = primary_files()
    if not urls or len(set(urls)) != len(urls):
        issues.append('Empty sitemap or duplicate URLs')
    for url in urls:
        try:
            page = Page()
            page.feed(path_for(url).read_text())
            if not page.title or page.noindex:
                issues.append('Missing title or excluded sitemap page ' + url)
            if page.canonical and page.canonical != url:
                issues.append('Check canonical link ' + url)
            for ref in page.refs:
                uri = urljoin(url,ref)
                if ref and urlsplit(uri).netloc == 'burlingtonnews.ca':
                    refs.add(path_for(uri))
        except Exception as exc:
            issues.append(f'{url} {exc}')
    for filename in ['explore-events','explore-places','explore-food','developments']:
        raw = json.loads((ROOT/'data'/(filename+'.json')).read_text())
        for field in ['events','places','spots','projects','boredIdeas']:
            for item in raw.get(field,[]):
                image = item.get('image')
                if image and not urlsplit(image).netloc:
                    refs.add(path_for(image))
                if field == 'projects' and not all(item.get(k) for k in ('id','name','status','source')):
                    issues.append(f'Incomplete project {item.get("id")}')
                if field == 'events' and not all(item.get(k) for k in ('id','title','source','start','end','verifiedAt')):
                    issues.append(f'Incomplete event {item.get("id")}')
    for ref in sorted(refs):
        if not ref.is_file() or not ref.stat().st_size:
            issues.append(f'Missing or empty {ref.relative_to(ROOT)}')
        elif ref.suffix == '.svg':
            try:
                ET.parse(ref)
            except ET.ParseError:
                issues.append(f'Invalid SVG {ref.relative_to(ROOT)}')
        elif ref.suffix.lower() in ('.webp','.jpg','.jpeg','.png','.gif','.avif'):
            with ref.open('rb') as f:
                head = f.read(20)
            if not head.startswith((b'RIFF', b'\x89PNG',b'GIF8',b'\xff\xd8\xff')) and b'ftyp' not in head:
                issues.append(f'Invalid image {ref.relative_to(ROOT)}')
    if live:
        with ThreadPoolExecutor(max_workers=5) as pool:
            for url, err in zip(urls, pool.map(public,urls)):
                if err and public(url):
                    issues.append(f'{url} {err}')
        feed = json.loads((ROOT/'data/explore-events.json').read_text())
        age = datetime.now(TZ) - datetime.fromisoformat(feed['updated']).astimezone(TZ)
        if age.total_seconds()>14*3600:
            issues.append('Event feed is over 14 hours old. Check the last two scheduled runs.')
    print(f'Checked {len(urls)} pages, {len(refs)} local references and four data files, {len(issues)} issues')
    for issue in issues:
        print(' -',issue)
    return bool(issues)

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--live',action='store_true')
    sys.exit(check(parser.parse_args().live))
