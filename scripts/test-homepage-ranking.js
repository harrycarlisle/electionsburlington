import {
  canLabelMostRead,
  effectiveFreshnessTimestamp,
  popularityScore,
  relativeTime,
  selectNewest,
  uniqueCameraCount
} from '../lib/homepage-ranking.js';
import {runInNewContext} from 'node:vm';
import {readFileSync} from 'node:fs';

let failed = 0;
function assert(cond, message) {
  if (!cond) {
    failed += 1;
    console.error('FAIL', message);
  }
}

const now = Date.parse('2026-08-26T15:00:00-04:00');
const stories = [
  {id: 'a', topic: 'schools', publishedAt: '2026-08-26T14:48:00-04:00'},
  {id: 'b', topic: 'development', publishedAt: '2026-08-26T13:30:00-04:00'},
  {id: 'c', topic: 'food', publishedAt: '2026-08-26T10:15:00-04:00'},
  {id: 'd', topic: 'history', publishedAt: '2026-08-25T20:00:00-04:00'}
];

const full = selectNewest(stories, {now, limit: 3});
assert(full.items.map(item => item.id).join(',') === 'a,b,c', `6-hour window kept afternoon stories: ${full.items.map(item => item.id)}`);
assert(!full.items.some(item => item.id === 'd'), 'yesterday is excluded from Newest');
assert(full.diversityChangedOrder === false, 'same-order when categories already differ');

const thin = selectNewest([stories[1], stories[3]], {now, limit: 3});
assert(thin.items.map(item => item.id).join(',') === 'b', `do not fill with yesterday: ${thin.items.map(item => item.id)}`);

const sameCat = selectNewest([
  {id: 'new-dev', topic: 'development', publishedAt: '2026-08-26T14:50:00-04:00'},
  {id: 'old-dev', topic: 'development', publishedAt: '2026-08-26T14:40:00-04:00'},
  {id: 'food', topic: 'food', publishedAt: '2026-08-26T14:20:00-04:00'}
], {now, limit: 2});
assert(sameCat.items[0].id === 'new-dev', 'newest story still leads');
assert(sameCat.items[1].id === 'food', 'diversity may break a same-category tie within 90 minutes');

const staleDiversity = selectNewest([
  {id: 'fresh', topic: 'development', publishedAt: '2026-08-26T14:30:00-04:00'},
  {id: 'five-hours', topic: 'food', publishedAt: '2026-08-26T10:00:00-04:00'}
], {now, limit: 2});
assert(staleDiversity.items[0].id === 'fresh', 'a 5-hour-old story cannot outrank a 30-minute-old story');

assert(relativeTime('2026-08-26T14:36:00-04:00', now) === '24 min ago', relativeTime('2026-08-26T14:36:00-04:00', now));
assert(relativeTime('2026-08-26T11:00:00-04:00', now) === '4 hours ago', relativeTime('2026-08-26T11:00:00-04:00', now));
assert(relativeTime('2026-08-25T20:00:00-04:00', now) === 'Yesterday', relativeTime('2026-08-25T20:00:00-04:00', now));
assert(relativeTime('2026-08-27T15:00:00-04:00', now) === '', 'no future timestamps');
assert(effectiveFreshnessTimestamp({published: '2026-08-25', lastMeaningfulUpdate: '2026-08-26T14:00:00-04:00'}) === Date.parse('2026-08-26T14:00:00-04:00'), 'meaningful update wins');

const empty = selectNewest(stories.map(item => ({...item, publishedAt: '2026-08-24T12:00:00-04:00'})), {now});
assert(empty.items.length === 0, 'stale catalog hides Newest');

const popularA = popularityScore({reads1h: 40, reads6h: 80, reads24h: 90, firstSeen: now - 45 * 60000, lastSeen: now}, 50, now);
const popularB = popularityScore({reads1h: 2, reads6h: 10, reads24h: 900, firstSeen: now - 20 * 3600000, lastSeen: now - 8 * 3600000}, 50, now);
assert(popularA > popularB, 'recent velocity outranks lifetime reads');
assert(canLabelMostRead(12) === false, 'cold start cannot be called Most Read');
assert(canLabelMostRead(40) === true, 'mature sample can use a readership label');
assert(uniqueCameraCount([{viewId: 1}, {cameraId: 1}, {viewId: 2}]) === 2, 'unique cameras');

const homepage = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const breakingArchive = JSON.parse(readFileSync(new URL('../data/breaking-archive.json', import.meta.url), 'utf8'));
const exploreMarkup = homepage.match(/<section class="explore-band"[\s\S]*?<\/section>/)?.[0] || '';
// Check the current edition against its published records, so this works after a change of lead.
const surface = JSON.parse(readFileSync(new URL('../data/home-surface.json', import.meta.url), 'utf8'));
const live = JSON.parse(readFileSync(new URL('../data/breaking-now.json', import.meta.url), 'utf8'));
const rail = homepage.match(/<section[^>]*id="breakingNow"[\s\S]*?<\/section>/)?.[0] || '';
const published = Date.parse(surface.feature[0]?.publishedAt || surface.generatedFor);
const updates = [...live.items, ...breakingArchive.items].filter(row => row.status !== 'expired')
  .map(row => ({row, time: Date.parse(row.contextTimestamp || row.lastMeaningfulUpdate || row.publishedAt || row.datePublished)}))
  .filter(({time}) => Number.isFinite(time))
  .sort((a,b) => b.time - a.time);
assert(rail && updates.length, 'homepage has a live-update region and dated data');
if (published - updates[0].time > 36 * 3600000) {
  assert(/ hidden/.test(rail) && !/breaking-row/.test(rail), 'an old local alert must not appear above the current edition');
} else {
  assert(/class="breaking-row"/.test(rail) && /breaking-status/.test(rail), 'fresh local update has a link and visible date or time');
  assert(rail.includes(updates[0].row.url.replaceAll('&','&amp;')), 'most recent qualifying local update appears');
}
const top = homepage.match(/<article class="top-story"[\s\S]*?<\/article>/)?.[0] || '';
const lead = surface.feature[0];
assert(top.includes('data-story-id="'+lead.id+'"') && top.includes(lead.image), 'homepage uses the selected feature and its assigned art');
const latest = homepage.match(/id="latestList"[\s\S]*?<\/section>/)?.[0] || '';
const ids = [...latest.matchAll(/data-story-id="([^"]+)"/g)].map(m => m[1]);
assert(ids.length === 3 && new Set([lead.id,...ids]).size === 4, 'three recent stories are distinct from the lead');
assert(ids.every(id => [...surface.feature,...surface.latest,...surface.rail,...breakingArchive.items].some(row => row.id === id)), 'latest stories match published records');
assert(breakingArchive.items.some(item => item.id === 'domcon-2026-burlington-atrium' && item.image.endsWith('/IMG_5125.jpeg')), 'Atrium article retains its original photograph in the archive');
assert(/class="pick-grid"/.test(exploreMarkup) && /class="pick-card"/.test(exploreMarkup), 'Explore reuses Top Picks grid and card markup');
assert(!/explore-home-card|explore-home-grid|explore-intro|explore-heading/.test(exploreMarkup), 'legacy Explore-only presentation is absent');
assert(/<footer class="site-legal-footer">/.test(homepage), 'homepage uses the shared publication footer');
assert(!/<footer class="site-footer">/.test(homepage), 'legacy homepage footer is absent');

const exploreLive = readFileSync(new URL('../homepage-explore-live.js', import.meta.url), 'utf8');
// Exercise the live renderer so the test covers both the class and the destination.
const grid = {children:[{},{ }],replaceChildren(...rows){this.children=rows}};
const sample = {id:'free-skate',feed:'skating',start:'2026-12-29T02:30:00Z',dateLabel:'Mon, Dec 28 · 9:30 p.m.',isFree:true,end:new Date(Date.now()+3600000).toISOString(),verifiedAt:new Date().toISOString(),title:'Free holiday skate at Aldershot Arena',venue:'Aldershot Arena'};
runInNewContext(exploreLive, {
  document:{querySelector:()=>grid, createElement:tag=>({tag,children:[],append(...nodes){this.children.push(...nodes)}}),addEventListener(){}},
  fetch:async()=>({ok:true,json:async()=>({events:[sample, sample, {...sample,feed:'library',id:'books',title:'Storytime',venue:'Library'}]})}),
  setInterval(){}
});
await new Promise(resolve=>setImmediate(resolve));
assert(grid.children.length===2 && grid.children.every(a=>a.tag==='a' && a.className.split(' ').includes('pick-card')), 'live Explore cards preserve Top Picks markup');
assert(grid.children[0].href==='/explore/?event=free-skate' && grid.children[1].href==='/explore/?event=books','live Explore cards link to different sources');

const [day, eventCopy] = grid.children[0].children;
assert(day.tag==='time' && day.children[1].textContent==='28' && eventCopy.children[0].textContent==='Mon · 9:30 p.m.', 'Toronto date survives a UTC midnight crossing');
assert(eventCopy.children[1].textContent==='Holiday skate' && eventCopy.children[2].textContent==='Aldershot Arena · Free','skate price and location appear once');
assert(grid.children[1].children[1].children[1].textContent==='Storytime','keep organizer title for library events');

const siteExtra = readFileSync(new URL('../site-extra.js', import.meta.url), 'utf8');
const footerFunction = siteExtra.match(/function ensureFooter\(\)[\s\S]*?\n  }/)?.[0] || '';
assert(!/if \(isHome\(\)\) return/.test(footerFunction), 'shared footer updater runs on the homepage');

if (failed) {
  console.error(`${failed} homepage ranking checks failed`);
  process.exit(1);
}
console.log('homepage ranking checks passed');
console.log(JSON.stringify({
  newestAt3pm: full.items.map((item, index) => ({
    position: index + 1,
    id: item.id,
    category: item.topic,
    publishedAt: item.publishedAt,
    relative: relativeTime(item.publishedAt, now)
  })),
  diversityChangedOrder: full.diversityChangedOrder
}, null, 2));
