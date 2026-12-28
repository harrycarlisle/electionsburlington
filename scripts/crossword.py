"""Daily, locally timed original mini crosswords. No network calls or runtime generation on a phone."""
import json, random, re
from pathlib import Path
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo
from collections import defaultdict

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'games/crossword'
DATA=OUT/'data'
START=date(2026,12,27)
LOCAL=ZoneInfo("America/Toronto")
MONTHS=[date(2026,m,1) for m in range(1,13)]
SEEDS=[
 ('ALDERSHOT','Westbound'), ('HENDRIE','Among the blooms'), ('HAMILTON','Steeltown'),
 ('PEARSON','Up in the air'), ('DUNDURN','A day at the castle'), ('BURLOAK','On the border'),
 ('BEACHWAY','A day by the lake'), ('OAKVILLE','The next stop east'), ('WESTDALE','Near campus'),
 ('SPENCER','Along the waterfront'), ('PRESTO','Tap and go'), ('APPLEBY','East end'),
 ('SKYWAY','Across the bay'), ('MOUNTAIN','Up the escarpment'), ('KIPLING','End of the line'),
 ('FAIRVIEW','The station approach'), ('ONTARIO','At the water’s edge'), ('LASALLE','Down to the marina'),
 ('COOTES','In the reeds'), ('BRONTE','A walk by the creek')]
SPECIAL=dict(zip(MONTHS+[START+timedelta(i) for i in range(8)],SEEDS))
VARIANTS=json.loads((ROOT/'scripts/crossword_alternates.json').read_text())
DIRECTIONS={'across':(0,1),'down':(1,0)}
def edition(now):
    here=now.astimezone(LOCAL)
    return here.date()-timedelta(days=int(here.hour<6))

def load():
    local=json.loads((ROOT/'scripts/crossword_local.json').read_text())
    generic=[dict(zip(('answer','clue'),line.split('|'))) for line in (ROOT/'scripts/crossword_words.txt').read_text().splitlines() if line]
    bank={}
    for row in local+generic:
        w=row['answer']
        if w in bank or not re.fullmatch('[A-Z]{3,10}',w) or not row['clue'].strip(): raise ValueError(w)
        if row in local and not row.get('source','').startswith('https://'):raise ValueError(w)
        bank[w]=row['clue']
    return bank,{r['answer'] for r in local}

def conflicts(bank,w,used):
    return any(re.search(r'\b'+a+r'\b',bank[w],re.I) or re.search(r'\b'+w+r'\b',bank[a],re.I) for a in used)

def try_grid(pool,seed,bank,rng):
    cells={}; placed=[];used=set()
    def add(w,r,c,d):
        dr,dc=DIRECTIONS[d]
        for i,x in enumerate(w):
            p=(r+dr*i,c+dc*i)
            cells[p]=(x,'both' if p in cells else d)
        placed.append((w,r,c,d))
        used.add(w)
    add(seed,0,0,'across')
    low=left=high=0;right=len(seed)-1
    while len(placed)<11:
        candidates=[]
        positions=list(cells.items())
        rng.shuffle(positions)
        checked=set()
        for (y,x),(ch,orientation) in positions:
            if orientation=='both':continue
            d='down' if orientation=='across' else 'across'
            dr,dc=DIRECTIONS[d]
            for w,off in pool[ch]:
                if w in used:continue
                r=y-dr*off;c=x-dc*off
                er=r+dr*(len(w)-1);ec=c+dc*(len(w)-1)
                if (r-dr,c-dc) in cells or (er+dr,ec+dc) in cells:continue
                height=max(er,high)-min(r,low)+1;width=max(ec,right)-min(c,left)+1
                if width>10 or height>10:continue
                token=(w,r,c,d)
                if token in checked: continue
                checked.add(token)
                count=0
                for i,v in enumerate(w):
                    yy,xx=r+i*dr,c+i*dc
                    if (yy,xx) in cells:
                        if cells[yy,xx]!=(v,orientation):break
                        count+=1
                    elif (yy-dc,xx-dr) in cells or (yy+dc,xx+dr) in cells:break
                else:
                    gain=4.5*count + rng.random()*3.4 -.15*(height+width) - .16*abs(height-width)
                    if len(placed)<5:gain+=.4*len(w)
                    candidates.append((gain,token))
        for _,(w,r,c,d) in sorted(candidates,reverse=True):
            if not conflicts(bank,w,used):break
        else:break
        dr,dc=DIRECTIONS[d]
        low,left,high,right=min(low,r),min(left,c),max(high,r+dr*(len(w)-1)),max(right,c+dc*(len(w)-1))
        add(w,r,c,d)
    grid=[''.join(cells.get((r,c),'#')[0] for c in range(left,right+1)) for r in range(low,high+1)]
    starts=sorted(set((r,c) for _,r,c,d in placed))
    words=[dict(n=starts.index((r,c))+1,row=r-low,col=c-left,dir=d,answer=w,clue=bank[w]) for w,r,c,d in placed]
    return grid,sorted(words,key=lambda x:(x['n'],x['dir']))

def validate(p,bank,local):
    g=p['grid']; deck=p['words']; used={x['answer'] for x in deck}
    assert 8<=len(deck)==len(used) and len(local&used)>=4
    assert all(len(s)==len(g[0]) and re.fullmatch('[A-Z#]+',s) for s in g)
    actual=set()
    for d,rows in [('across',g),('down',[''.join(x) for x in zip(*g)])]:
        for i,s in enumerate(rows):
            for match in re.finditer('[A-Z]{2,}',s):
                r,c=(i,match.start()) if d=='across' else (match.start(),i)
                actual.add((match[0],r,c,d))
    assert actual=={(x['answer'],x['row'],x['col'],x['dir']) for x in deck}
    indexes=sorted({(x['row'],x['col']) for x in deck})
    by_cell=defaultdict(set)
    for x in deck:
        w=x['answer']
        assert x['clue'] in (bank[w],VARIANTS.get(w)) and x['clue'] and indexes[x['n']-1]==(x['row'],x['col'])
        assert not conflicts(bank,w,used-{w})
        a,b=DIRECTIONS[x['dir']]
        for k,ch in enumerate(w):
            pos=x['row']+a*k,x['col']+b*k
            assert g[pos[0]][pos[1]]==ch
            by_cell[pos].add(w)
    assert len(by_cell)==sum(ch!='#' for line in g for ch in line)
    reach={deck[0]['answer']}
    for _ in deck:
        for group in by_cell.values():
            if group&reach:reach.update(group)
    assert reach==used
    return sum(len(e)==2 for e in by_cell.values())

def create(day,previous,bank,local):
    rng=random.Random(day.isoformat())
    avoid={v[0] for v in SPECIAL.values()}
    eligible=sorted(set(bank)-{w['answer'] for p in previous[-16:] for w in p['words']})
    if day<=START+timedelta(days=7):eligible=[w for w in eligible if w not in avoid]
    if day in SPECIAL: seed,title=SPECIAL[day]
    else: seed,title=rng.choice([w for w in eligible if w in local and 5<=len(w)<=9]),'Lakeshore Mini № '+str((day-START).days+1)
    best=None
    for attempt in range(55):
        pool=defaultdict(list)
        selection=[]
        for choices,limit in [(sorted(local.intersection(eligible)),32),([w for w in eligible if w not in local],30)]:
            selection.extend(rng.sample(choices,min(len(choices),limit)))
        for w in selection:
            for i,ch in enumerate(w):pool[ch].append((w,i))
        grid,words=try_grid(pool,seed,bank,rng)
        local_count=sum(w['answer'] in local for w in words)
        if len(words)<8 or local_count<4 or (previous and any(p['grid']==grid for p in previous)):continue
        label=day.strftime('%B %Y') if day in MONTHS else f'{day:%A, %B} {day.day}, {day.year}'
        puzzle=dict(id=day.isoformat(),label=label,title=title,grid=grid,words=words)
        cross=validate(puzzle,bank,local)
        score=cross*3+len(words)+min(local_count,5)+sum(len(w['answer']) for w in words)*.2-len(grid)*len(grid[0])*.07
        if best is None or score>best[0]:best=(score,puzzle)
        if attempt>=9 and best[0]>57:break
    if not best:raise ValueError('No connected verified puzzle for '+str(day))
    return best[1]

def write(path,doc):
    path.parent.mkdir(parents=True,exist_ok=True)
    if not path.exists() or path.read_text()!=doc:path.write_text(doc)
def build(today):
    bank,local=load()
    days=MONTHS+[START+timedelta(days=i) for i in range((today-START).days+8)]
    archive=[]; index={}
    for day in days:
        path=DATA/(day.isoformat()+'.json')
        p=json.loads(path.read_text()) if path.exists() else create(day,archive,bank,local)
        assert p['id']==day.isoformat()
        validate(p,bank,local)
        assert all(p['grid']!=old['grid'] for old in archive)
        archive.append(p)
        if not path.exists(): write(path,json.dumps(p,ensure_ascii=False,indent=1)+'\n')
        if day>=START:index[day.isoformat()]='/games/crossword/data/'+path.name
    write(DATA/'calendar.json',json.dumps(index,indent=2)+'\n')
    return archive
if __name__=='__main__':
    today=edition(datetime.now(LOCAL))
    puzzles=build(today)
    print(len(puzzles),'boards checked, through',puzzles[-1]['id'])
    if (ROOT/'scripts/crossword_pages.py').exists():
        from crossword_pages import pages
        pages(puzzles,today)
