// Run from the repository root with node scripts/test-site-search.js.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source = readFileSync('site-search.js', 'utf8');
const stories = JSON.parse(readFileSync('stories/search-index.json', 'utf8'));
const canonical = [...readFileSync('sitemap.xml', 'utf8')
  .matchAll(/<loc>https:\/\/burlingtonnews\.ca(\/stories\/[^/]+\/)</g)].map(match => match[1]);
const urls = stories.map(item => item.url);
assert.ok(canonical.length);
assert.deepEqual([...urls].sort(), canonical.sort(), 'Every canonical story indexed exactly once');
for (const url of urls) readFileSync('.' + url + 'index.html');

const window = {setTimeout, clearTimeout};
const historical = JSON.parse(readFileSync('news/editions.json', 'utf8'));
let editionCalls = 0;
let calls = 0;
let response;
const fetch = async path => {
  if (path === '/news/editions.json') {
    editionCalls++;
    return {ok:true, json:async () => historical};
  }
  calls++;
  assert.equal(path, '/stories/search-index.json');
  return {ok:true, json:async () => response};
};
runInNewContext(source, {window, fetch, AbortController});
const search = window.BurlingtonSearch;
assert.equal(calls, 0, 'No archive transfer before first use');
response = [{url:'https://untrusted.example/stories/', title:'Invalid path'}];
assert.equal(await search.loadStories(), false);
assert.equal(search.intentHref('This weekend'), '/explore/weekend/');
assert.equal(search.ranked('traffic cameras')[0].url, '/traffic/');
response = stories;
await Promise.all([search.loadStories(), search.loadStories()]);
assert.equal(calls, 2, 'A failed fetch can retry and concurrent calls share a request');
assert.equal(new Set(search.index.map(item => item.url)).size, search.index.length);
for (const story of stories) {
  assert.equal(search.ranked(story.title)[0].url, story.url, story.title);
}
for (const [query, slug] of [
  ['Can I have a backyard fire pit?', 'can-you-have-backyard-fire-pit-burlington'],
  ['firepit', 'can-you-have-backyard-fire-pit-burlington'],
  ['shed permit', 'do-you-need-permit-shed-burlington'],
  ['cheap lunch', 'least-expensive-complete-lunches-burlington'],
  ['red light cameras', 'where-are-burlington-red-light-cameras'],
  ['SalamANder', 'salamander-road-closure'],
  ['Carlisle', 'flight-risk-burlington-ultimate'],
  ['Nostalgia café', 'nostalgia-games-cafe-closure'],
  ['Shoreacres', 'burlington-road-closures-september-2026']
]) assert.equal(search.ranked(query)[0]?.url, '/stories/' + slug + '/', query);
assert.equal(search.ranked('Flight Risk')[0].section, 'Sports fiction');
assert.equal(search.ranked('PRESTO').length >= 2, true);
assert.equal(search.ranked('zzzzzzzzzz').length, 0);
console.log('PASS site search', stories.length, 'canonical stories, title and alias ranking, retries and utility links');

assert.equal(editionCalls, 1, 'The news grid and search share a single edition request');
const historicalPaths = [...readFileSync('sitemap.xml', 'utf8')
  .matchAll(/<loc>https:\/\/burlingtonnews\.ca(\/news\/20\d{2}\/[^/]+\/)<\/loc>/g)].map(match => match[1]);
assert.deepEqual(historicalPaths.sort(), historical.map(item => item.url).sort());
for (const year of ['2024','2025','2026']) assert.equal(search.ranked(year)[0].url, '/news/' + year + '/');
for (const record of historical) {
  assert.equal(search.ranked(record.headline)[0].url, record.url);
  assert.ok(search.ranked(record.coverage.slice(0,4)).some(item => item.url === record.url));
  const cached = readFileSync('.' + record.url + 'index.html', 'utf8');
  assert.ok(cached.includes('"temporalCoverage":"' + record.coverage + '"'));
  assert.doesNotMatch(cached, /datePublished|dateModified|article:published_time/);
}
for (const street of ['Putter Place', 'Tecumseh Drive', 'Tweedsmuir Court', 'Locust Street']) {
  assert.equal(search.ranked(street)[0].url, '/stories/burlington-strangest-street-names/');
}
console.log('PASS coverage dates, archive titles and street search');
