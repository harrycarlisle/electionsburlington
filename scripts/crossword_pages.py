"""Stable daily destination and a crawlable page for each completed edition."""
from html import escape as esc
from pathlib import Path
import json,re
from datetime import date
BASE='https://burlingtonnews.ca'
ROOT=Path(__file__).resolve().parents[1]
HOME='/games/crossword/'
ARCH=HOME+'archive/'

def write(path,doc):
    path.parent.mkdir(exist_ok=True,parents=True)
    if not path.exists() or path.read_text()!=doc:path.write_text(doc)
def link(path,label):return f'<a href="{path}">{esc(label)}</a>'

def page(path,title,description,h1,html,ld):
    base=(ROOT/'games/index.html').read_text().split('<h1>')[0]
    doc=re.sub('<title>.*?</title>',f'<title>{esc(title)} | Burlington News</title>',base)
    doc=re.sub('<meta name="description"[^>]*>',f'<meta name="description" content="{esc(description)}">',doc)
    doc=doc.replace('href="'+BASE+'/games/"','href="'+BASE+path+'"')
    schema={'@context':'https://schema.org','name':title,'url':BASE+path,'description':description,'inLanguage':'en-CA',**ld}
    doc=doc.replace('</head>',f'''<meta property="og:title" content="{esc(title)}"><meta property="og:url" content="{BASE+path}">
<meta property="og:description" content="{esc(description)}">
<script type="application/ld+json">{json.dumps(schema,ensure_ascii=False).replace('<','&lt;')}</script>
</head>''')
    doc+=f'<h1>{esc(h1)}</h1>\n{html}\n</main></body></html>\n'
    write(ROOT/path.strip('/')/'index.html',doc)

def pages(puzzles,today):
    past=[p for p in puzzles if date.fromisoformat(p['id'])<today]
    routes=['/games/',HOME,ARCH]
    nav='<nav class="local-links" aria-label="More puzzles">'+link(HOME,'Today’s crossword')+link(ARCH,'Past puzzles')+link('/games/#visualQuiz','Burlington photo quiz')+'</nav>'
    play=lambda src:f'<div id="crossword" data-puzzle="{src}"><p>Loading crossword…</p><noscript>Turn on JavaScript to play.</noscript></div>'
    game={'@type':'Game','genre':'Crossword','isAccessibleForFree':True,'numberOfPlayers':1}
    page(HOME,'Daily Burlington crossword','Play the free daily crossword with clues from Burlington, Hamilton, Oakville and Toronto. A new puzzle opens every morning at 6 a.m. Eastern.',
         'The Burlington crossword',play('today')+nav.replace(link(HOME,'Today’s crossword'),'')+
         '<p class="game-intro">A new crossword opens at 6 a.m. Burlington time.</p>',game)
    listing=[]
    for puzzle in reversed(past):
        label,title=puzzle['label'],puzzle['title']
        key=puzzle['id']
        path=HOME+(key[:7] if key<='2026-12-01' else key)+'/'
        routes.append(path)
        listing.append((path,label,title))
        source=HOME+'data/'+key+'.json'
        clues=''.join(f'<li>{w["n"]} {w["dir"]} · {esc(w["clue"])} ({len(w["answer"])})</li>' for w in puzzle['words'])
        desc=label+' | '+title+'. Try this clue from the Burlington crossword. '+puzzle['words'][0]['clue']+'.'
        page(path,title+' · Burlington crossword, '+label,desc,'The Burlington crossword',
             play(source)+nav+'<details class="game-notes"><summary>Read the clues</summary><ul>'+clues+'</ul></details>',game)
    archive='<p class="game-intro">A new crossword opens at 6 a.m. Burlington time. Pick a puzzle to play or continue where you left off.</p>'+nav.replace(link(ARCH,'Past puzzles'),'')
    for heading,items in [('Daily editions',listing[:-12]),('The 2026 monthly collection',listing[-12:])]:
        if not items: continue
        archive+='<h2>'+heading+'</h2><ul class="game-list">'+''.join(f'<li><a href="{u}"><span>{esc(d)}</span><strong>{esc(t)}</strong></a></li>' for u,d,t in items)+'</ul>'
    page(ARCH,'Burlington crossword archive','Choose a free local crossword from the daily archive or the 2026 monthly collection.','Crossword archive',archive,
         {'@type':'CollectionPage','mainEntity':{'@type':'ItemList','itemListElement':[{'@type':'ListItem','name':d+' · '+t,'url':BASE+url,'position':i} for i,(url,d,t) in enumerate(listing,1)]}})
    site=ROOT/'sitemap.xml'
    doc=re.sub(r'^  <url><loc>https://burlingtonnews.ca/games/.*?\n','',site.read_text(),flags=re.M)
    write(site,doc.replace('</urlset>',''.join(f'  <url><loc>{BASE}{u}</loc></url>\n' for u in routes)+'</urlset>'))
