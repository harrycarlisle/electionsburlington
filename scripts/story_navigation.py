"""Publish related-story anchors and the sources readers can inspect in the HTML.

Uses only stdlib, so the same build can run in the existing Pages jobs.
"""
from __future__ import annotations

import html
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

SOURCE = re.compile(r'<section class="sources">\s*<h2>(.*?)</h2>(.*?)</section>', re.S)
DETAILS = re.compile(r'<details class="reporting-links".*?</details>', re.S)
RELATED = re.compile(r'<section class="article-related"[^>]*>.*?</section>', re.S)
IMAGE = re.compile(r'<figure\b[^>]*class="[^"]*\barticle-hero\b[^"]*"[^>]*>.*?<img\b[^>]*\bsrc="([^"]+)"', re.S)
STOP = set("burlington from this that will when what with where how which have here your into about does news they city".split())


def pick_related(current, items, rules):
    themes = rules['themes']
    preferred = rules.get('preferred', {}).get(current, [])
    excluded = set(rules['excludeAsSuggestions'])
    fallback = rules['fallback']
    row = items[current]
    def score(other):
        item = items[other]
        common = sum(current in members and other in members for members in themes.values())
        terms = len(item['terms'] & row['terms'])
        section = item['section'] == row['section'] and row['section'] not in ('News', 'Burlington')
        return (len(preferred) - preferred.index(other) if other in preferred else 0,
                8 * common + 4 * section + min(terms, 5),
                len(fallback) - fallback.index(other) if other in fallback else 0,
                item['date'], other)
    pool = [slug for slug, r in items.items() if slug != current and slug not in excluded and
            not r['is_short_story'] and r['image'] and (slug in fallback or slug in preferred or score(slug)[1])]
    return [items[slug] for slug in sorted(pool, key=score, reverse=True)[:3]]


def related_block(picks):
    cards = []
    for r in picks:
        cards.append(f'<a class="article-related-card" href="{html.escape(r["url"])}">'
                     f'<img src="{html.escape(r["image"])}" loading="lazy" decoding="async" alt="">'
                     f'<span>{html.escape(r["section"])}</span><strong>{html.escape(r["title"])}</strong></a>')
    return ('<section class="article-related" aria-labelledby="relatedTitle">'
            '<div class="article-related-head"><h2 id="relatedTitle">You might also like</h2>'
            '<a href="/news/">All stories →</a></div><div class="article-related-grid">'
            + ''.join(cards) + '</div></section>') if cards else ''


def build_navigation(root, existing_schema, replace_schema):
    rules = json.loads((root / 'data/related-topics.json').read_text(encoding='utf8'))
    rows = json.loads((root / 'stories/search-index.json').read_text(encoding='utf8'))
    items = {}
    for row in rows:
        slug = Path(row['url']).name
        path = root / 'stories' / slug / 'index.html'
        doc = path.read_text(encoding='utf8')
        match = IMAGE.search(doc)
        src = html.unescape(match[1]) if match else ''
        if not src.startswith('/assets/') or not (root / urlsplit(src).path.lstrip('/')).is_file():
            src = ''
        terms = set(re.findall(r'\w{4,}', row['title'].casefold())) - STOP
        items[slug] = dict(row, file=path, doc=doc, image=src, terms=terms,
                           is_short_story=existing_schema(doc).get('@type') == 'ShortStory')
    for slug,row in items.items():
        doc = SOURCE.sub(r'<details class="reporting-links"><summary>\1</summary>\2</details>', row['doc'])
        schema = existing_schema(doc)
        if schema and not row['is_short_story']:
            sources = [html.unescape(url) for block in DETAILS.findall(doc)
                       for url in re.findall(r"""<a\b[^>]*href=["'](https?://[^"']+)["']""", block)]
            if sources:
                schema['citation'] = list(dict.fromkeys(sources))
            schema.setdefault('inLanguage', 'en-CA')
            schema.setdefault('articleSection', row['section'])
            doc = replace_schema(doc, schema)
        block = related_block(pick_related(slug, items, rules))
        if RELATED.search(doc):
            doc = RELATED.sub(lambda _: block, doc, count=1)
        else:
            doc = doc.replace('</main>', block + '\n</main>', 1)
        if doc != row['doc']:
            row['file'].write_text(doc, encoding='utf8')
