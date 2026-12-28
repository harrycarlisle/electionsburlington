"""Static HTML is the source of each card, map marker, filter and rich result."""
from datetime import date
from html import escape as e
import json

URL = 'https://burlingtonnews.ca/development/'
CITY_MAP = 'https://burlington.maps.arcgis.com/home/webmap/viewer.html?webmap=64655c40535f478b8d3adbbbecdb683e'
CITY_LIST = 'https://www.burlington.ca/news-and-notices/news-views/current-development-projects/'
FAQ = [
    ('Does planning approval mean construction can start?',
     'A zoning decision sets out what a site can accommodate. The owner may still need a site plan, permits and clearance of conditions. Check the project file for each step.'),
    ('What does “appealed” mean?',
     'Someone has challenged a decision or a delay. The Ontario Land Tribunal can hear a dispute about one part of a proposal, such as a condition on the zoning. The appeal may leave other approvals intact.'),
    ('Why are there two entries for Aldershot GO?',
     'The district plan sets policies for land around the station. The proposal at 119 Masonry Court concerns one site inside that area.'),
    ('How can I check an address outside this list?',
     'Use the City’s application map to locate a property or search its development index by street. The individual file includes supporting documents and any posted meeting dates.')
]


def label(stamp):
    return date.fromisoformat(stamp).strftime('%b %d, %Y').replace(' 0', ' ')


def link(url, name):
    return f'<a href="{e(url)}">{e(name)}</a>'


def options(values):
    return ''.join(f'<option>{e(v)}</option>' for v in sorted(set(values)))


def card(p):
    key, name, zone = p['id'], p['name'], p['neighbourhood']
    title = f'<h3>{link("#"+key, name)}</h3>'
    address = f'<p class="street">{e(p["location"])}</p>' if name != p['location'] else ''
    checked = label(p['verifiedAt'])
    foot = 'Sources checked ' + checked
    if p.get('checkNote'):
        foot = p['checkNote'] + ' Last checked ' + checked
    links = [link(p['source'], p['sourceName'])] + [link(a['source'], a['name']) for a in p['support']]
    if key == 'old-lakeshore':
        links.append(link('/development/2076-old-lakeshore-road/', 'Why 23 storeys or 25?'))
    if p.get('article'):
        links.append(link(p['article'], 'Background'))
    if zone.lower() in ('aldershot','downtown'):
        zone = link('/neighbourhoods/' + zone.lower() + '/', zone)
    return f'''<article class="dev-card" id="{key}" data-place="{e(p['neighbourhood'])}" data-stage="{e(p['status'])}" data-lat="{p['lat']}" data-lng="{p['lng']}" data-name="{e(name)}">
<div class="dev-tags"><span>{zone}</span><span class="stage">{e(p['status'])}</span></div>
{title}{address}<p class="file-date">Record dated <time datetime="{p['recordDate']}">{label(p['recordDate'])}</time></p>
<p>{e(p['details'])}</p><p>{e(p['nextMilestone'])}</p>
<div class="dev-sources">{' '.join(links)}</div><small>{e(foot)}</small></article>'''


def render(data, report):
    rows = sorted(data['projects'], key=lambda p: p['recordDate'], reverse=True)
    guides = sum(p['kind'] == 'District' for p in rows)
    count = sum(p['kind'] == 'Project' for p in rows)
    latest = ''.join(f'''<li>{link('#'+p['id'],p['name'])}<span>{label(p['recordDate'])} · {e(p['status'])}</span></li>''' for p in rows[:3])
    qas = ''.join(f'<details><summary>{e(q)}</summary><p>{e(a)}</p></details>' for q,a in FAQ)
    schema = {'@context':'https://schema.org','@graph':[
        {'@type':'CollectionPage','name':data['title'],'url':URL,'datePublished':'2026-08-26',
         'dateModified':data['updated'],'inLanguage':'en-CA','mainEntity':{'@id':URL+'#projects'}},
        {'@type':'ItemList','@id':URL+'#projects','numberOfItems':len(rows),
         'itemListElement':[{'@type':'ListItem','position':i,'url':URL+'#'+p['id'],'name':p['name']} for i,p in enumerate(rows,1)]},
        {'@type':'FAQPage','mainEntity':[{'@type':'Question','name':q,'acceptedAnswer':{'@type':'Answer','text':a}} for q,a in FAQ]},
        {'@type':'BreadcrumbList','itemListElement':[
         {'@type':'ListItem','position':1,'name':'Home','item':'https://burlingtonnews.ca/'},
         {'@type':'ListItem','position':2,'name':'Development','item':URL}]}]}
    ld = json.dumps(schema, ensure_ascii=False, separators=(',',':')).replace('<',r'\u003c')
    extras = ''
    if report.get('discoveries'):
        additional = ''.join(f'''<li>{link(r['source'],r['name'])}<span>City listing dated {label(r['recordDate'])}</span></li>''' for r in report['discoveries'])
        extras = f'''<section class="extra-files"><h2>More from the City’s application index</h2><p>Additional files indexed on {label(report['indexCheckedAt'])}. Follow the links for the latest decisions.</p><ul>{additional}</ul></section>'''
    return f'''<!doctype html>
<html lang="en-CA">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Burlington development map, proposals and approvals | Burlington News</title>
<meta name="description" content="Look up Burlington development applications by street, neighbourhood or planning status. Check what’s proposed, what changed and where to find City decisions.">
<link rel="canonical" href="{URL}">
<link rel="icon" type="image/png" sizes="32x32" href="/assets/brand/favicon-32x32.png">
<meta name="theme-color" content="#071b35">
<meta property="og:title" content="What is being built in Burlington?">
<meta property="og:url" content="{URL}">
<meta property="og:image" content="https://burlingtonnews.ca/assets/editorial/development-map.svg?v=20261227">
<link rel="stylesheet" href="/site-extra.css?v=20260826seo">
<link rel="stylesheet" href="/site-bundle.css?v=20260824z4">
<link rel="stylesheet" href="/site-shell.css?v=20260824z5">
<link rel="stylesheet" href="/authority.css?v=20260826dev">
<link rel="stylesheet" href="/development/tracker.css?v=1">
<script src="/site-extra.js?v=20261227c" defer></script>
<script src="/development/tracker.js?v=2" defer></script>
<script type="application/ld+json">{ld}</script>
</head>
<body class="authority-page dev-tracker">
<a class="skip" href="#main">Skip to content</a>
<header class="header"><div class="wrap header-inner"><a class="brand" href="/">Burlington News</a><button class="menu" id="menuBtn" type="button" aria-expanded="false" aria-controls="mainNav">Menu</button><nav class="nav" id="mainNav" aria-label="Primary"></nav></div></header>
<main id="main" class="authority-shell">
<h1>What’s being built in Burlington?</h1>
<p class="intro">Track {count} projects and {guides} GO station districts, plus the history of 730 Brant Street. <a href="#projects">Search by street</a>.</p>
<div class="dev-hero">
<figure class="map-frame">
<div id="staticMap"><a href="/assets/editorial/development-map.svg?v=20261227" aria-label="Open the overview map at full size"><img src="/assets/editorial/development-map.svg?v=20261227" width="760" height="420" alt="Selected project areas in orange and the three GO stations in green, from Aldershot to Appleby."></a></div>
<div id="devMap" hidden aria-label="Map of project locations" role="region"></div>
<figcaption><button id="mapToggle" type="button" hidden>Explore all locations</button><span id="mapText" role="status">Selected sites and GO stations. Locations are approximate.</span>
<span><a href="https://www.burlington.ca/council-and-city-administration/open-data/">City of Burlington open data</a> · <a href="https://opendata.burlington.ca/opendata-terms-of-use/City%20of%20Burlington%20-%20Open%20Data%20Terms%20of%20Use.pdf">Terms of use</a></span></figcaption>
</figure>
<section class="recent"><h2>Recently updated</h2><ul>{latest}</ul><a href="{CITY_MAP}">City application map</a></section>
</div>
<section id="projects">
<h2>Find a project</h2>
<div id="devFilters" hidden>
<label>Address or project<input id="projectQuery" type="search" placeholder="Try Millcroft or Plains" autocomplete="off"></label>
<label>Neighbourhood<select id="area"><option value="">All areas</option>{options(p['neighbourhood'] for p in rows)}</select></label>
<label>Status<select id="stage"><option value="">All statuses</option>{options(p['status'] for p in rows)}</select></label>
<div class="matches"><span role="status" id="resultCount"></span><button id="resetProjects" type="button">Clear filters</button></div></div>
<div class="project-grid">{''.join(card(p) for p in rows)}</div></section>
{extras}
<section id="questions"><h2>Reading a development file</h2>{qas}
<p>Each card shows the date of the underlying record and the last time we checked the source. A change to a City file gets a separate review before we revise the summary.</p>
<p><a href="{CITY_LIST}">All City development applications</a> · <a href="/neighbourhoods/">Neighbourhood guides</a> · <a href="/go/which-station/">GO station guide</a> · <a href="/taxes/">Property taxes</a></p>
</section></main></body></html>
'''
