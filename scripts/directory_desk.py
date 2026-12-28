"""Select evidence-backed local follow-ups. Never publish draft stories."""
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo
from urllib.request import Request, urlopen
from urllib.parse import urljoin
import html, json, re, os, argparse
from concurrent.futures import ThreadPoolExecutor

ROOT=Path(__file__).resolve().parents[1]
ZONE=ZoneInfo('America/Toronto')
CITY='https://www.burlington.ca'
SOURCES=['/news-and-notices/public-notices/', '/news-and-notices/news-views/mayor-and-councillor-news-meetings-and-events/']
def signals(path):
    # Search the City's public decisions, not an unrendered meeting-calendar iframe.
    try:
        with urlopen(Request(CITY+path,headers={'User-Agent':'BurlingtonNews/1.0 public records'}),timeout=15) as r:
            body=r.read(1600000).decode(errors='replace')
        posts = re.findall(r'href="(/news-and-notices/posts/(?:public-notices|council-news-and-events)/[a-z0-9-]+/)"',body)
        if not posts: raise ValueError('No valid notices')
        return list(dict.fromkeys(CITY+p for p in posts if re.search('planning|zoning|decision|amendment|development|appeal|tribunal|budget|centre|propos|meeting',p)))
    except (ValueError,OSError):
        print('::warning::Public notices unavailable '+CITY+path)
        return []

def select(items,now):
    friday = now.date() + timedelta(days=max(0,4-now.weekday()))
    sunday = friday+timedelta(days=6-friday.weekday())
    live=[r for r in items if not r.get('status') and datetime.fromisoformat(r['end'])>now
          and datetime.fromisoformat(r['verifiedAt']).astimezone(ZONE) > now-timedelta(hours=36)]
    upcoming=sorted((r for r in live if friday<=datetime.fromisoformat(r['start']).astimezone(ZONE).date()<=sunday),
                    key=lambda r:(not r.get('isFree'),r['start']))
    picks=[]; seen=set()
    for r in upcoming:
        key=r.get('series') or r['title']
        if key in seen: continue
        seen.add(key)
        picks.append({k:r[k] for k in ('title','venue','source','id','dateLabel','end','start','isFree') if k in r})
        if len(picks)==5:break
    return picks

def run(now, daily):
    read=lambda name: json.loads((ROOT/'data'/(name+'.json')).read_text())
    dev=read('development-watch')
    live=read('explore-events')['events']
    picks=select(live,now)
    # Refresh the Thursday shortlist through the weekend as sessions end.
    shortlist={'picks':picks}
    (ROOT/'data/weekend-picks.json').write_text(json.dumps(shortlist,ensure_ascii=False,indent=2)+'\n')
    records=[*dev.get('changes',[]),*dev.get('discoveries',[])]
    projects=read('developments')['projects']
    angles=[]
    for r in records[:5]:
        angles.append({'question':'What changed at '+r['name'].rstrip('.')+'?','check':'Compare the newest record with the previous decision. Identify the next public deadline and what residents can do.','source':r['source']})
    for p in projects:
        if p.get('checkNote') or p['status']!='Appealed':continue
        angles.append({'question':'Which part of the plan for '+p['name'].rstrip('.')+' is still on appeal?', 'check':'Read the order, confirm the parties and scope, and check whether a hearing is scheduled.', 'source':p['source']})
        if len(angles)>=6: break
    if picks:
        angles.insert(0,{'question':'What can we do this weekend in Burlington?','check':'Put price, exact time, address and booking conditions first. Count activities separately from repeated sessions.','listings':picks})
    notices=[]
    if daily:
        with ThreadPoolExecutor(max_workers=2) as pool:
            notices=sorted(set(u for row in pool.map(signals,SOURCES) for u in row))
    result={'asOf':now.isoformat(),'proposals':angles,'noticesToCheck':notices,
            'eventExceptions':read('event-refresh')['review'],'projectExceptions':dev['review']}
    target=Path(os.getenv('RUNNER_TEMP','/tmp'))/'burlington-desk.json'
    target.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    print(f'{len(angles)} proposed follow-ups, {len(notices)} council and public notices, {len(picks)} weekend activities')
    if os.getenv('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'],'a') as f:
            f.write(f"## Burlington editor review\n\n{len(live)} event sessions, {len(projects)} planning records, {len(picks)} weekend picks.\n\n")
            for r in angles:f.write('- '+html.escape(r['question'])+'\n')
            f.write(f"\nCheck {len(dev['review'])} project exceptions and {len(result['eventExceptions'])} event exceptions before reporting.\n")

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--daily',action='store_true')
    run(datetime.now(ZONE),parser.parse_args().daily)
