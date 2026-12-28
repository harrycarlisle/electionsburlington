const TORONTO = 'America/Toronto';
const LIVE_STALE_MS = 15 * 60 * 1000;
const REALTIME_GRACE_MIN = 4;

export function torontoParts(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TORONTO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: 'numeric',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date);
  const get = type => parts.find(part => part.type === type)?.value || '';
  return {
    day: `${get('year')}-${get('month')}-${get('day')}`,
    hour: Number(get('hour')),
    minute: Number(get('minute')),
    nowMin: Number(get('hour')) * 60 + Number(get('minute'))
  };
}

export function parseClockMinutes(value) {
  const match = String(value || '').match(/(\d{1,2}):(\d{2})/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function formatClock(value) {
  const minutes = parseClockMinutes(value);
  if (minutes == null) return '';
  const hour24 = Math.floor(minutes / 60) % 24;
  const minute = String(minutes % 60).padStart(2, '0');
  const suffix = hour24 >= 12 ? 'p.m.' : 'a.m.';
  return `${hour24 % 12 || 12}:${minute} ${suffix}`;
}

export function hasRealtime(journey) {
  return Boolean(journey?.computedDeparture);
}

export function departureValue(journey) {
  return journey?.computedDeparture || journey?.departure || '';
}

export function journeySortMinutes(journey) {
  const minutes = parseClockMinutes(departureValue(journey));
  if (minutes == null) return null;
  return minutes + (journey?.nextServiceDay && minutes < 1440 ? 1440 : 0);
}

export function isUpcomingJourney(journey, nowMin) {
  const minutes = journeySortMinutes(journey);
  if (minutes == null) return false;
  const grace = hasRealtime(journey) ? REALTIME_GRACE_MIN : 0;
  return minutes > nowMin - grace;
}

export function delayMinutes(journey) {
  const scheduled = parseClockMinutes(journey?.departure);
  const computed = parseClockMinutes(journey?.computedDeparture);
  if (scheduled == null || computed == null || !journey?.computedDeparture) return null;
  const delta = computed - scheduled;
  return delta > 0 ? delta : null;
}

export function findRoute(data, origin, dest) {
  const allRoutes = Array.isArray(data?.routes) ? data.routes : [];
  return allRoutes.find(item =>
    String(item.destination?.stopCode || '').toUpperCase() === dest
    && (!origin || String(item.origin?.stopCode || '').toUpperCase() === origin)
  ) || null;
}

export function upcomingJourneys(route, nowMin) {
  const all = Array.isArray(route?.journeys) ? route.journeys : [];
  return all
    .filter(item => isUpcomingJourney(item, nowMin))
    .sort((a, b) => (journeySortMinutes(a) ?? 9999) - (journeySortMinutes(b) ?? 9999));
}

export function isLiveStale(data, now = new Date()) {
  const kind = String(data?.dataKind || '').toLowerCase();
  if (kind !== 'live' && kind !== 'realtime') return false;
  const generated = Date.parse(data?.generatedAt || '');
  if (!Number.isFinite(generated)) return true;
  const age = now.getTime() - generated;
  return age < 0 || age > LIVE_STALE_MS;
}

// The feed stores wall-clock times for its Toronto service day. Reusing an
// old file on a new day would turn yesterday's trains into today's departures.
export function currentGoSnapshot(data, now = new Date()) {
  const stamp = Date.parse(data?.generatedAt || '');
  const kind = String(data?.dataKind || '').toLowerCase();
  if (!Number.isFinite(stamp) || stamp > now.getTime() ||
      torontoParts(stamp).day !== torontoParts(now).day ||
      !['scheduled', 'live', 'realtime'].includes(kind) ||
      !Array.isArray(data.routes)) return null;
  if (kind !== 'scheduled' && !isLiveStale(data, now)) return data;
  // Retain only timetable information. Never relabel a delayed prediction
  // as a scheduled departure or keep an obsolete platform or cancellation.
  return {
    ...data, alerts: now.getTime() - stamp > LIVE_STALE_MS ? [] : data.alerts,
    routes: data.routes.map(route => ({
      ...route, journeys: (Array.isArray(route?.journeys) ? route.journeys : []).map(journey => ({
        ...journey, scheduled: true, computedDeparture: '', platform: '', departureStatus: ''
      }))
    }))
  };
}

export function officialCause(text) {
  const hay = String(text || '');
  if (!hay) return '';
  if (/police investigation|investigating/i.test(hay)) return 'Police investigation';
  if (/emergency response|ambulance|hazmat/i.test(hay)) return 'Emergency response';
  if (/\bpedestrian|trespass/i.test(hay)) return 'Pedestrian incident';
  if (/track issue|broken rail/i.test(hay)) return 'Track issue';
  if (/signal (issue|problem)/i.test(hay)) return 'Signal issue';
  if (/mechanical|train fault|disabled train/i.test(hay)) return 'Mechanical issue';
  if (/weather|storm|snow|ice/i.test(hay)) return 'Weather';
  return '';
}

export function buildGoModel(data, now = new Date()) {
  data = currentGoSnapshot(data, now);
  if (!data) return {
    headline: 'Burlington → Union', time: '', status: '', unavailable: true,
    detail: 'Schedule unavailable', dataKind: 'stale', alert: false,
    url: 'https://www.gotransit.com/en/plan-your-trip', journey: null
  };
  const clock = torontoParts(now);
  const alert = Array.isArray(data?.alerts) && data.alerts[0];
  const alertText = `${alert?.headline || ''} ${alert?.detail || ''} ${alert?.description || ''}`;

  // The homepage utility is for people leaving Burlington, not trains elsewhere
  // on Lakeshore West. Compare the next Burlington-origin departure eastbound
  // to Union and westbound to West Harbour, then show whichever leaves first.
  const burlingtonRoutes = [
    findRoute(data, 'BU', 'UN'),
    findRoute(data, 'BU', 'WR')
  ].filter(Boolean);
  const candidates = burlingtonRoutes.flatMap(route =>
    upcomingJourneys(route, clock.nowMin).slice(0, 1).map(journey => ({ route, journey }))
  ).sort((a, b) => (journeySortMinutes(a.journey) ?? 9999) - (journeySortMinutes(b.journey) ?? 9999));

  const chosen = candidates[0] || null;
  const chosenRoute = chosen?.route || burlingtonRoutes[0] || null;
  const journey = chosen?.journey || null;
  const staleLive = isLiveStale(data, now);
  const scheduledOnly = staleLive
    || String(data?.dataKind || '').toLowerCase() === 'scheduled'
    || (journey && journey.scheduled !== false && !journey.computedDeparture);
  const critical = Boolean(alert) && /cancel|cancelled|suspend|stopped|stoppage|bus replac/i.test(alertText);
  const delay = journey && !scheduledOnly ? delayMinutes(journey) : null;
  const realtime = Boolean(journey?.computedDeparture) && !scheduledOnly;
  let status = '';
  if (critical) status = '';
  else if (!journey) status = '';
  else if (delay) status = `+${delay} min`;
  else if (realtime && /on time|ontime|arrived/i.test(String(journey.departureStatus || ''))) status = 'On time';
  else if (realtime) status = String(journey.departureStatus || 'Live');
  else status = 'Scheduled';

  const origin = chosenRoute?.origin?.label || 'Burlington';
  const dest = chosenRoute?.destination?.label || 'Union';
  const destCode = chosenRoute?.destination?.stopCode || 'UN';
  const unavailable = !critical && !journey;
  const day = clock.day;
  const goTripUrl = `https://www.gotransit.com/en/see-schedules?tripPoint=7700&departure=BU&destination=${encodeURIComponent(destCode)}&date=${encodeURIComponent(day)}&transfers=true`;

  return {
    alert: Boolean(alert),
    critical,
    severe: critical,
    headline: critical ? (alert.headline || 'Service suspended') : `${origin} → ${dest}`,
    time: critical || unavailable ? '' : formatClock(departureValue(journey)),
    status: unavailable ? '' : status,
    detail: critical
      ? (alert.detail || alert.description || 'Lakeshore West service update')
      : (unavailable ? 'Schedule unavailable' : (officialCause(alertText) || (journey?.platform ? `Platform ${journey.platform}` : ''))),
    scheduled: unavailable ? false : scheduledOnly,
    unavailable,
    dataKind: staleLive ? 'stale' : (data?.dataKind || (scheduledOnly ? 'scheduled' : 'live')),
    url: critical ? (data?.liveStatusUrl || 'https://www.gotransit.com/en/see-schedules') : goTripUrl,
    cause: officialCause(alertText),
    journey
  };
}

if (typeof window !== 'undefined') {
  window.BNGoTimes = {
    torontoParts,
    parseClockMinutes,
    formatClock,
    isUpcomingJourney,
    upcomingJourneys,
    findRoute,
    delayMinutes,
    departureValue,
    officialCause,
    isLiveStale,
    currentGoSnapshot,
    buildGoModel
  };
}
