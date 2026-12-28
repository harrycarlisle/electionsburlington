"""Publish useful multi-date guides, time-limited listings and neighbourhood reporting."""
from datetime import datetime
from pathlib import Path
from html import escape as esc
from zoneinfo import ZoneInfo
from urllib.parse import urlencode, quote
from collections import defaultdict
import json, re

ROOT=Path(__file__).resolve().parents[1]
BASE='https://burlingtonnews.ca'
TZ=ZoneInfo('America/Toronto')
EVENTS=ROOT/'data/explore-events.json'
def put(p,s):
    if p.exists() and p.read_text()==s: return
    p.parent.mkdir(exist_ok=True,parents=True)
    p.write_text(s)
def ld(obj):
    text=json.dumps({'@context':'https://schema.org',**obj},ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')
    return f'<script type="application/ld+json">{text}</script>'
def link(url,title):
    return f'<a href="{esc(url)}">{esc(title)}</a>'
def nav(*pairs):
    return '<p class="hub-links">'+''.join(link(*p) for p in pairs)+'</p>'
def page(path,title,description,body,*,schema=None,archive=False):
    url=BASE+path
    meta='<meta name="robots" content="noindex,follow">' if archive else ''
    name=esc(title)
    desc=esc(description)
    lds=''.join(ld(row) for row in schema or [])
    doc=f'''<!doctype html>
<html lang="en-CA">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{name} | Burlington News</title>
<meta name="description" content="{desc}">{meta}
<link rel="canonical" href="{url}">
<meta property="og:title" content="{name}"><meta property="og:description" content="{desc}"><meta property="og:url" content="{url}">
<link rel="icon" href="/assets/brand/favicon-32x32.png">
<link rel="stylesheet" href="/site-bundle.css"><link rel="stylesheet" href="/site-shell.css">
<link rel="stylesheet" href="/site-extra.css"><link rel="stylesheet" href="/authority.css">
<link rel="stylesheet" href="/directory.css?v=1">
<script src="/site-extra.js" defer></script>
<script src="/directory.js?v=1" defer></script>
{lds}
</head>
<body class="authority-page">
<a class="skip" href="#main">Skip to content</a>
<header class="header"><div class="wrap header-inner"><a class="brand" href="/">Burlington News</a><button class="menu" id="menuBtn" aria-expanded="false" aria-controls="mainNav">Menu</button><nav class="nav" id="mainNav" aria-label="Primary"></nav></div></header>
<main id="main" class="authority-shell directory">
<h1>{name}</h1>
{body}
</main>
</body></html>
'''
    put(ROOT/path.strip('/')/'index.html',doc)

def topic_photo(story, asset):
    # Keep the original file caption, attribution and reuse terms with each photo.
    doc=(ROOT/story.strip('/')/'index.html').read_text()
    fig=next(x for x in re.findall('<figure.*?</figure>',doc,re.S) if '/'+asset+'.webp' in x)
    caption=re.search('<figcaption>.*?</figcaption>',fig,re.S)[0]
    alt=re.search('<img[^>]*alt="([^"]*)"',fig)[1]
    return f'<figure><img src="/assets/archive/{asset}.webp" alt="{alt}">{caption}</figure>'

def faq(rows):
    markup='<section><h2>Common questions</h2>'+''.join(f'<details><summary>{esc(q)}</summary><p>{esc(a)}</p></details>' for q,a in rows)+'</section>'
    data={'@type':'FAQPage','mainEntity':[{'@type':'Question','name':q,'acceptedAnswer':{'@type':'Answer','text':a}} for q,a in rows]}
    return markup,data

# Only create a guide for a series with independently edited context. Other listings
# have directly linkable calendar detail views, not hundreds of near-identical URLs.
SERIES={
'burlington-festival-of-lights-2026':(
 'Burlington Festival of Lights at Spencer Smith Park',
 'The lights come on at 4 p.m. The City lists more than 60 displays along the waterfront, with the last evening on Jan. 3, 2027.',
 [('Where do I start?', 'Head to Spencer Smith Park at 1400 Lakeshore Rd. The displays are on the park side of the waterfront.'),('How late do the lights stay on?', 'The City lists midnight as the closing time each evening.')],
 ('/news/2024/burlington-festival-of-lights-rooftop/','A view of the lights from the museum roof')),
'burlington-free-holiday-skating-2026':(
 'Free holiday skating in Burlington',
 'Skating is free. No reservation is needed. Entry is first come, first served until the rink fills.',
 [('Can I reserve a spot?', 'The City takes skaters in arrival order until the rink reaches capacity. There is no online booking for these holiday sessions.'),('Where can I check for a cancellation?', 'Follow the City link below to its drop-in calendar before leaving for the arena.')],
 ('/stories/free-outdoor-skating-burlington/','Where to skate outdoors for free')),
'winter-wonders-rbg-2026':(
 'Winter Wonders at Royal Botanical Gardens',
 'Winter Wonders is a ticketed evening visit. Pick a night below and check the entry times with Royal Botanical Gardens before travelling.',
 [('Does a listed evening guarantee a ticket?', 'No. Check the time and remaining availability with Royal Botanical Gardens. A date on this calendar is a scheduled night, not a reserved spot.')],
 ('/news/2025/royal-botanical-gardens-pumpkin-carving-assembly-line/','Behind the scenes at the gardens'))}

def event_schema(r, url):
    return {'@type':'Event','@id':url,'url':url,'name':r['title'],'description':r['summary'],
            'startDate':r['start'],'endDate':r['end'],'eventStatus':'https://schema.org/EventScheduled',
            'eventAttendanceMode':'https://schema.org/OfflineEventAttendanceMode',
            'location':{'@type':'Place','name':r['venue'],'address':r['location']},
            'sameAs':r['source'],**({'isAccessibleForFree':r['isFree']} if isinstance(r.get('isFree'),bool) else {})}

def show_series(key, rows):
    title,intro,questions,story=SERIES[key]
    info,structured=faq(questions)
    path='/events/'+key+'/'
    body=f'<p class="directory-intro">{esc(intro)}</p><h2>Dates and locations</h2><p>All times are local to Burlington.</p>'
    sessions=[]
    for r in rows:
        anchor='time-'+quote(str(r['id']),safe='-')
        sessions.append(event_schema(r,BASE+path+'#'+anchor))
        maps=link('https://www.google.com/maps/search/?'+urlencode({'api':1,'query':r['location']+', Ontario'}),r['location'])
        body+=f'<div class="slot" id="{anchor}" data-end="{esc(r["end"])}"><strong>{esc(r["dateLabel"])}</strong>{maps}</div>'
    first=rows[0]
    body+='<p class="expired" hidden>These sessions have ended. Check the calendar for other dates.</p>'
    if first.get('price') and not first.get('isFree'):body+=f'<p>{esc(first["price"])}</p>'
    if first.get('parking'):body+=f'<p>{esc(first["parking"])}</p>'
    body+=info+nav((first['source'],first['sourceName']+' schedule'),('/explore/','All events'),story)
    body+=f'<p class="updated">Schedule checked {esc(first["verifiedAt"][:10])}</p>'
    page(path,title,intro,body,schema=[{'@type':'EventSeries','name':title,'url':BASE+path,'subEvent':sessions},structured])

def retire(slug, title, note, details=''):
    path='/events/'+slug+'/'
    # Retain old inbound URLs and original notes, without advertising an expired date.
    body=f'<p class="directory-intro">{esc(note)}</p>'+nav(('/explore/','Find upcoming events'),('/explore/weekend/','Plan a weekend'))
    if details: body+='<h2>From the listing</h2><p>'+esc(details)+'</p>'
    page(path,title,note,body,archive=True)

GUIDES={
 'aldershot':('Aldershot','On Plains Road, a change can be as small as a new sidewalk. Up by Aldershot GO, a single proposal spans six towers. Start with the street or the station to see what is in each file.',
    'aldershot',[('/news/2026/aldershot-park-avenue-east-sidewalk-count/','Why the two sides of Park Avenue got different traffic counts'),
    ('/news/2024/king-road-early-salamander-crossing/','The spring crossing that closes King Road'),
    ('/news/2026/royal-botanical-gardens-oz-fighting-trees/','The trees behind a garden exhibition')],
    'Aldershot'),
 'downtown':('Downtown Burlington','Start at Brant Street and Lakeshore Road. The pier is on the water side. North along Brant, a redevelopment file predates the 2026 fire. East along the lake, the storey count for a single proposal depends on which document you read.',
    'louise',[('/news/2025/louise-stone-sofa-spencer-smith-park/','Who put a granite sofa in Spencer Smith Park?'),
    ('/stories/why-brant-street-pier-turns-red/','Why does the pier turn red?'),
    ('/development/2076-old-lakeshore-road/','One waterfront tower, two storey counts'),
    ('/stories/730-brant-vacant-building/','The history of the empty building on Brant Street')],
    'Downtown')}
def neighbourhoods():
    projects=json.loads((ROOT/'data/developments.json').read_text())['projects']
    by_area=defaultdict(list)
    for p in projects: by_area[p['neighbourhood']].append(p)
    directory='<p class="directory-intro">Find a planning file by street, or take a closer look at two parts of Burlington through local reporting and photographs.</p>'
    directory+=nav(('/neighbourhoods/aldershot/','Explore Aldershot'),('/neighbourhoods/downtown/','Explore downtown'),('/development/','Development map'))
    for area,items in sorted(by_area.items()):
        directory+='<section><h2>'+esc(area)+'</h2>'+''.join('<p>'+link('/development/#'+row['id'],row['name'])+(' · '+esc(row['location']) if row['name']!=row['location'] else '')+'</p>' for row in items)+'</section>'
    page('/neighbourhoods/','Burlington neighbourhoods','A street-by-street index of Burlington planning files and neighbourhood guides.',directory,schema=[{'@type':'CollectionPage','name':'Burlington neighbourhoods','url':BASE+'/neighbourhoods/'}])
    for slug,(name,intro,img,stories,area) in GUIDES.items():
        title=name+' neighbourhood guide'
        body=f'<p class="directory-intro">{esc(intro)}</p>'+topic_photo(stories[0][0],img)
        body+='<section><h2>On the ground</h2>'+''.join('<p>'+link(*s)+'</p>' for s in stories)+'</section><section><h2>Planning files</h2>'
        for row in by_area[area]:
            body+='<article><h3>'+link('/development/#'+row['id'],row['name'])+'</h3><p>'+esc(row['location'] if row['name']!=row['location'] else row['status'])+'</p></article>'
        body+='</section>'+nav(('/neighbourhoods/','More neighbourhoods'),('/explore/?view=all&q='+quote(area),'Search local events'),('/development/','Development map'))
        page('/neighbourhoods/'+slug+'/',title,intro,body,schema=[{'@type':'CollectionPage','name':title,'url':BASE+'/neighbourhoods/'+slug+'/','about':{'@type':'Place','name':name+', Burlington, Ontario'}}])

def rebuild():
    data=json.loads(EVENTS.read_text())
    past=json.loads((ROOT/'data/explore-events-archive.json').read_text())['events']
    for e in past:
        if e.get('slug') and re.fullmatch('[a-z0-9-]+',e['slug']):
            dest=ROOT/'events'/e['slug']/'index.html'
            if dest.exists() and 'noindex,follow' not in dest.read_text():
                retire(e['slug'],e['title'],'This listing ended on '+e['end'][:10]+'.',e.get('details',''))
    buckets=defaultdict(list)
    now=datetime.now(TZ)
    for e in data['events']:
        key=e.get('series')
        if key not in SERIES: continue
        e.pop('url',None)
        if e.get('status') in ('cancelled','check-needed','postponed') or datetime.fromisoformat(e['end'])<=now: continue
        e['url']=f'/events/{key}/'
        buckets[key].append(e)
    for key,(title,*_) in SERIES.items():
        if buckets[key]: show_series(key,sorted(buckets[key],key=lambda e:e['start']))
        elif (ROOT/'events'/key/'index.html').exists():
            retire(key,title,'No upcoming dates are currently verified for this series.')
    put(EVENTS,json.dumps(data,ensure_ascii=False,indent=2)+'\n')
    neighbourhoods()
    # Avoid loading the monthly event feed on every visit to the front page.
    picks=[]
    names=set()
    per_source=defaultdict(int)
    for i,e in enumerate(data['events']*2):
        if i<len(data['events']) and per_source[e.get('feed')]>=4: continue
        if e.get('status') == 'check-needed' or e['title'] in names: continue
        names.add(e['title'])
        per_source[e.get('feed')]+=1
        picks.append({k:e[k] for k in ('id','title','start','end','feed','verifiedAt','venue','booking','summary','dateLabel','isFree') if k in e})
        if len(picks)>=16: break
    picks.sort(key=lambda e:e['start'])
    put(ROOT/'data/calendar-highlights.json',json.dumps({'events':picks},ensure_ascii=False)+'\n')
    explore=ROOT/'explore/index.html'
    doc=re.sub(r'<!-- scheduled -->.*?<!-- /scheduled -->','',explore.read_text(),flags=re.S)
    featured=''.join('<li>'+link('/events/'+k+'/',SERIES[k][0])+'</li>' for k in buckets if buckets[k])
    block='<section class="calendar-guides"><h2>Event guides</h2><ul>'+featured+'</ul></section>' if featured else ''
    doc=doc.replace('<section class="passport-panel"', '<!-- scheduled -->'+block+'<!-- /scheduled --><section class="passport-panel"')
    put(explore,doc)
    live=sorted('/'+p.parent.relative_to(ROOT).as_posix()+'/' for d in ('events','neighbourhoods') for p in (ROOT/d).rglob('index.html') if 'noindex' not in p.read_text())
    site=ROOT/'sitemap.xml'
    doc=re.sub(r'^  <url><loc>https://burlingtonnews.ca/(?:events|neighbourhoods)/.*?\n','',site.read_text(),flags=re.M)
    anchor='  <url><loc>https://burlingtonnews.ca/games/</loc></url>' if 'https://burlingtonnews.ca/games/</loc>' in doc else '</urlset>'
    put(site,doc.replace(anchor,''.join(f'  <url><loc>{BASE}{p}</loc></url>\n' for p in live)+anchor))
    print('Indexed',len(live),'current guides including',sum(bool(buckets[x]) for x in SERIES),'event series')

if __name__=='__main__': rebuild()
