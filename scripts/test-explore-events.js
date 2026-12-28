import data from '../data/explore-events.json' with { type: 'json' };
import archive from '../data/explore-events-archive.json' with { type: 'json' };

const events = data.events;
const ids = new Set();
let failed = 0;
function fail(message) {
  console.error('FAIL', message);
  failed += 1;
}

const checked = Date.parse(data.updated);
if (!Number.isFinite(checked) || data.timezone !== 'America/Toronto') fail('missing local check time');
const past = new Set(archive.events.map(e => e.id));
events.forEach(event => {
  if (ids.has(event.id)) fail('duplicate ' + event.id);
  ids.add(event.id);
  if (past.has(event.id)) fail(event.id + ' also archived');
  if (Date.parse(event.end) <= checked) fail(event.id + ' expired before refresh');
  if (![event.start,event.end,event.verifiedAt].every(v=>Number.isFinite(Date.parse(v)))) fail('invalid date');
  if (!/^https:\/\//.test(event.source)) fail('missing official link');
  if (event.image && !event.imageAlt) fail('missing event image description');
  ['id', 'title', 'category', 'start', 'end', 'dateLabel', 'location', 'source', 'sourceName', 'scope', 'city', 'venue', 'verifiedAt', 'details'].forEach(key => {
    if (!event[key]) fail(event.id + ' missing ' + key);
  });
  if (event.scope !== 'Burlington') {
    if (event.visualText !== 'NEARBY') fail(event.id + ' nearby events need visualText NEARBY');
    if (!event.travel) fail(event.id + ' nearby events need travel context');
    if (event.city === 'Burlington') fail(event.id + ' nearby event marked as Burlington city');
  }
  if (new Date(event.end) < new Date(event.start)) fail(event.id + ' ends before it starts');
});

const screenings = [...events, ...archive.events].filter(event => event.id === 'movies-under-the-stars-2026-09-03');
const movie = screenings[0];
if (screenings.length !== 1 || !movie.verifiedAt || !movie.start.startsWith('2026-09-03T')) {
  fail('expected one verified Sept. 3 movie night');
} else if (ids.has(movie.id) === (new Date(movie.end) < new Date(data.updated))) {
  fail('Sept. 3 movie night must move to the archive after the screening ends');
}
// Only these historic sessions are expired. The same attraction can return next year.
for (const id of ['supercrawl-2026','anchorball-rbg-2026','movies-under-the-stars-2026-08-28']) {
  if (ids.has(id)) fail(id + ' should not be active');
}

if (failed) process.exit(1);
console.log('PASS', events.length, 'verified events');
