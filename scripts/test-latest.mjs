// node scripts/test-latest.mjs — deterministic archive behavior, no network or npm installs
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read = path => readFileSync(new URL('..' + path, import.meta.url), 'utf8');
const script = read('/news-archive.js');
const html = read('/news/index.html');
const initial = [...html.matchAll(/<a (class="news-card(?: [^"]*)?"[^>]+)>([\s\S]*?)<\/a>/g)];
const attr = (text,key) => text.match(new RegExp(key + '="([^"]+)"'))?.[1];
const fallback = initial.map(([,text]) => attr(text,'href'));
assert.ok(fallback.length >= 6);
const fixtures = ['/data/story-catalog.json','/data/story-overrides.json','/data/auto-published.json',
  '/data/breaking-archive.json','/stories/search-index.json','/news/editions.json'];
const CATALOG = fixtures[0];
const INDEX = fixtures[4];
class Clock extends Date {static now() {return Date.parse('2026-12-31T22:00:00Z');}}

async function render(params='', overrides={}) {
  const location = new URL('https://burlingtonnews.test/news/' + params);
  const history = {replaceState(a,b,url) {location.href = new URL(url,location);}};
  const elements = {};
  const make = () => ({
    dataset:{}, value:'', hidden:false, isConnected:true, classList:{toggle(){}},
    setAttribute(key, value) { this[key] = value; },
    addEventListener(type, action) { this[type] = action; },
    get textContent() { return this.text ?? this.innerHTML?.replace(/<[^>]*>/g, ' ') ?? ''; },
    set textContent(value) { this.text = value; },
    get pathname() { return new URL(this.href, location).pathname; },
    remove() { this.isConnected = false; },
    before(divider) { this.divider = divider; },
    closest() {return null;}, querySelector() {return null;}, focus() {}
  });
  const years = ['2024','2025','2026',undefined].map(year => ({...make(),dataset:{year}}));
  const document = {
    getElementById: id => elements[id] ??= make(), createElement: make,
    querySelectorAll: selector => selector.includes('news-years') ? years : [],
    querySelector: () => null,
  };
  const grid = document.getElementById('newsGrid');
  const status = document.getElementById('newsStatus');
  status.hidden = true;
  status.querySelector = () => make();
  const topics = document.getElementById('newsTopic');
  topics.options = [...html.matchAll(/<option value="([^"]+)"/g)].map(([,value]) => ({value}));
  topics.value = 'all';
  grid.children = initial.map(([,text,body]) => {
    const card = make();
    card.dataset = {published:attr(text, 'data-published'),topic:attr(text, 'data-topic')};
    card.href = attr(text,'href');
    card.innerHTML = body;
    return card;
  });
  const visible = () => grid.children.filter(c => !c.hidden && c.href);
  grid.querySelectorAll = selector => selector === '.news-card' ? grid.children :
    selector === '.news-card:not([hidden])' ? visible() : [];
  grid.replaceChildren = (...children) => {grid.children=children;};
  grid.appendChild = child => {grid.children.push(child);};
  const fetch = async path => ({
    ok: overrides[path] !== null,
    json: async () => overrides[path] ?? JSON.parse(read(path))
  });
  runInNewContext(script, {window:{},document,location,history,fetch,URL,URLSearchParams,
    Date:Clock,AbortController,setTimeout,clearTimeout});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(grid['aria-busy'],'false');
  return {visible,urls:()=>visible().map(c=>c.pathname),location,years,...elements};
}

const legacy = read('/updates.html');
let redirected;
runInNewContext(legacy.match(/<script>(.*?)<\/script>/)[1], {location:{
  search:'?year=2024&topic=roads&q=Guelph', hash:'#latestTitle',replace(url){ redirected=url;}
}});
assert.equal(redirected,'/news/?year=2024&topic=roads&q=Guelph#latestTitle');
assert.match(legacy,/noindex,follow/);
assert.match(legacy,/rel="canonical" href="https:\/\/burlingtonnews.ca\/news\//);
const page = await render();
assert.equal(page.newsStatus.hidden,true);
assert.deepEqual(page.urls(),fallback.slice(0,6));
assert.ok(page.visible().every(card=>card.textContent.includes('2026')));
page.showMore.click();
assert.ok(page.urls().length > 50);
assert.equal(page.urls().length,new Set(page.urls()).size);
assert.ok(!page.urls().some(url => url.includes('flight-risk')));
page.newsTopic.value='fiction';
page.newsTopic.change();
assert.ok(page.urls().some(url => url.includes('flight-risk')));
page.newsTopic.value='all';
page.newsTopic.change();
page.newsFilter.value='2024';
page.newsFilter.input();
assert.ok(page.urls().length && page.urls().every(url => url.startsWith('/news/2024/')));
const year = await render('?year=2024&topic=roads&q=Guelph');
assert.deepEqual(year.urls(), ['/news/2024/guelph-line-red-light-cameras/']);
year.newsFilter.value='';
year.newsFilter.input();
assert.equal(year.urls().length,2);
assert.equal(year.years.at(-1).href, '/news/?topic=roads');
assert.equal(year.years[1].href,'/news/?year=2025&topic=roads');
console.log('PASS real feeds, publication order, duplicate suppression, years, topics, fiction and legacy filters');

for (const outage of [{[CATALOG]:null},{[CATALOG]:{}},Object.fromEntries(fixtures.map(f=>[f,null]))]) {
  const result = await render('',outage);
  assert.equal(result.newsStatus.hidden,false);
  assert.deepEqual(result.urls(),fallback.slice(0,6));
}
const withheld = await render('',{[CATALOG]:{items:[{url:fallback[0],archiveHidden:true}]}, [INDEX]:null});
assert.ok(!withheld.urls().includes(fallback[0]));
console.log('PASS missing catalogue, malformed response, total outage and withdrawn static card');

const story = (id,publishedAt,extra={}) => ({id,headline:id,url:'/stories/'+id+'/',publishedAt,...extra});
const custom = await render('',{
  [CATALOG]:{items:[
    story('older','2026-12-29T12:00:00Z',{activeFrom:'2026-12-31',updatedAt:'2026-12-31T21:59:59Z'}),
    story('untimed','2026-12-30'),story('yesterday-local','2026-12-31T04:55:00Z'),
    story('tied-one','2026-12-31T08:00:00-05:00'),story('tied-two','2026-12-31T13:00:00Z'),
    story('newest','2026-12-31T17:00:00Z'),story('future','2027-01-01'),
    story('withdrawn','2026-12-31T21:00:00Z',{archiveHidden:true}),
    story('no-evidence','2026-12-31T20:00:00Z',{gates:{evidence:'pending'}}),
    story('novel','2026-12-31T21:01:00Z',{kind:'ShortStory'}),
    story('undated','',{activeFrom:'2026-12-31'})
  ]},
  [INDEX]:[{url:'/stories/withdrawn/',title:'withdrawn',date:'2026-12-31'}]
});
assert.deepEqual(custom.visible().map(c=>c.dataset.storyId),
  ['newest','tied-one','tied-two','yesterday-local','untimed','older']);
assert.match(custom.visible()[3].textContent,/30, 2026/);
assert.equal(custom.visible()[3].divider.textContent,'Earlier stories');
console.log('PASS stable ties, Toronto midnight, future stories and editorial gates');
