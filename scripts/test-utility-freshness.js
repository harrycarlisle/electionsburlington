import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import * as go from '../lib/go-times.js';

const pageScript = readFileSync('authority.js', 'utf8');
const now = '2026-12-27T18:00:00-05:00';
class Clock extends Date {
  constructor(...args) { super(...(args.length ? args : [now])); }
}
async function render(page, data) {
  const elements = {};
  const document = {
    body: {getAttribute: () => page},
    getElementById: key => elements[key] ||= {},
    addEventListener: () => {}
  };
  runInNewContext(pageScript, {
    Date: Clock, document, window: {BNGoTimes: go}, setInterval: () => {},
    fetch: async () => ({ok: !!data, json: async () => data})
  });
  await new Promise(resolve => setImmediate(resolve));
  return elements;
}

const parking = readFileSync('parking/index.html', 'utf8');
const train = readFileSync('go/burlington-to-union/index.html', 'utf8');
assert.match(parking, /www\.burlington\.ca\/roads-parking-and-traffic\/parking\/winter-parking\//);
assert.doesNotMatch(parking, /NO SNOW EVENT/);
assert.match(train, /www\.gotransit\.com\/en\/plan-your-trip/);
assert.match(train, /<tbody id="goRows"><\/tbody>/);

for (const snow of [null, {}, {updated: now, season: 'off', declared: false},
    {updated: '2026-08-26T12:00:00-04:00', declared: false},
    {updated: '2026-12-27T18:04:00-05:00', declared: true}]) {
  const result = await render('parking', snow);
  assert.equal(result.snowChip.textContent, 'UNKNOWN');
  assert.equal(result.parkingChip.textContent, 'CHECK CITY');
  assert.equal(result.parkingUpdated.textContent, '');
}
for (const declared of [true, false]) {
  const result = await render('parking', {updated: now, declared});
  assert.equal(result.snowChip.textContent, declared ? 'SNOW EVENT' : 'NO SNOW EVENT');
}
const timetable = {
  generatedAt: now, dataKind: 'scheduled',
  routes: [{origin: {stopCode: 'BU'}, destination: {stopCode: 'UN'}, journeys: [{departure: '18:45:00'}]}]
};
for (const feed of [null, {}, {...timetable, generatedAt: '2026-09-18T10:00:00-04:00'}]) {
  const result = await render('go', feed);
  assert.equal(result.goChip.textContent, 'UNAVAILABLE');
  assert.equal(result.goBoard.hidden, true);
  assert.equal(result.goRows.innerHTML, '');
}
const active = await render('go', timetable);
assert.equal(active.goChip.textContent, 'SCHEDULED');
assert.equal(active.goBoard.hidden, false);
assert.match(active.goNext.textContent, /6:45 p.m./);
console.log('Parking and GO page freshness checks passed');
