// Calendar boundaries follow Burlington, even when readers travel or clocks change.
const zone = 'America/Toronto';
const keyFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit'
});
export function dateKey(value = Date.now()) {
  if (typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value)) return value;
  const date = new Date(value);
  if (!Number.isFinite(date.valueOf())) return '';
  const parts = Object.fromEntries(keyFormatter.formatToParts(date).map(part => [part.type, part.value]));
  return [parts.year, parts.month, parts.day].join('-');
}

export function shiftKey(key, days) {
  const stamp = new Date(key + 'T12:00:00Z');
  stamp.setUTCDate(stamp.getUTCDate() + days);
  return stamp.toISOString().slice(0,10);
}

export function dayLabel(key, options = {weekday:'short',month:'short',day:'numeric'}) {
  return new Date(key+'T12:00:00Z').toLocaleDateString('en-CA', {timeZone:'UTC', ...options});
}

export function checkedOn(event) {
  const date = event.verifiedAt && dateKey(event.verifiedAt);
  return date ? dayLabel(date,{month:'short',day:'numeric',year:'numeric'}) : '';
}

// Friday through Sunday, including the remaining part of the current weekend.
export function weekendDays(today = dateKey()) {
  const weekday = new Date(today+'T12:00:00Z').getUTCDay() || 7;
  const first = shiftKey(today, Math.max(0,5-weekday));
  return Array.from({length: Math.min(3,8-weekday)}, (_,i) => shiftKey(first,i));
}

export function dateRange(mode,today = dateKey()) {
  if (mode === 'weekend') {
    const days = weekendDays(today);
    return [days[0], days.at(-1)];
  }
  if (mode === 'today') return [today,today];
  if (mode === 'tomorrow') return [shiftKey(today,1),shiftKey(today,1)];
  if (mode === 'all') return [today,'9999-12-31'];
  if (/^\d{4}-\d\d-\d\d$/.test(mode)) return [mode,mode];
  return [today,shiftKey(today,mode === 'next-30' ? 29 : 6)];
}

export function available(event, now = Date.now()) {
  if (!event?.id || !event.title || !event.location || !event.dateLabel || !/^https?:\/\//i.test(event.source)) return false;
  if (event.cancelled || /cancelled|canceled|postponed|removed/i.test(event.status || '')) return false;
  const end = Date.parse(event.end);
  return end > now && Date.parse(event.start) < end;
}

// The seven date buttons, the result list and the weekend planner all ask the
// same question. Cache local date boundaries once per loaded listing.
const dateBounds = new WeakMap();
export function inRange(event, [first,last]) {
  let bounds = dateBounds.get(event);
  if (!bounds || event.start !== bounds.start || event.end !== bounds.end) {
    // Midnight closures belong to the previous day.
    bounds = {start:event.start,end:event.end,first:dateKey(event.start),last:dateKey(Date.parse(event.end)-1)};
    dateBounds.set(event,bounds);
  }
  return bounds.first <= last && bounds.last >= first;
}

export function requiresCheck(event, now = Date.now()) {
  if (!event.verifiedAt || event.status === 'check-needed') return true;
  const checked = dateKey(event.verifiedAt);
  return !checked || checked < shiftKey(dateKey(now), -1);
}

const normal = value => value.toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function selectEvents(events,{query = '',category = '',free = false,family = false} = {},now = Date.now()) {
  const words = normal(query).split(' ').filter(Boolean);
  const seen = new Set();
  return events.filter(event => {
    if (!available(event,now) || seen.has(event.id)) return false;
    if (category && category !== event.category) return false;
    if ((free && event.isFree !== true) || (family && event.familyFriendly !== true)) return false;
    if (words.length) {
      const index = normal([event.title,event.category,event.venue,event.location,event.city,
        event.neighbourhood,event.topic,event.age,event.summary,event.sourceName,event.dateLabel].join(' '));
      if (!words.every(word => index.includes(word))) return false;
    }
    seen.add(event.id);
    return true;
  }).sort((a,b) => Date.parse(a.start)-Date.parse(b.start) || a.title.localeCompare(b.title));
}

export const detailLink = event => /^\/events\/[a-z0-9-]+\/$/.test(event.url || '') ? event.url : '';

export async function loadExplore(name) {
  try {
    const response = await fetch('/data/explore-'+name+'.json',{
      cache:'no-cache',signal:AbortSignal.timeout?.(10000)
    });
    return response.ok ? await response.json() : null;
  } catch { return null; }
}

// Keep full organizer titles in the detail view. On listing cards, a rink
// name or admission label already on its own line only needs to appear once.
export function listingTitle(event) {
  if (event.feed === 'skating' && event.isFree === true && event.title === 'Free holiday skate at ' + event.venue) return 'Holiday skate';
  return event.title;
}
