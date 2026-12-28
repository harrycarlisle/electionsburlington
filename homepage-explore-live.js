// Keep the local guides if the calendar has no recent, unexpired listings.
(() => {
  const grid = document.querySelector('.explore-band .pick-grid');
  if (!grid) return;
  const fallback = Array.from(grid.children);
  const date = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto', month: 'short', day: 'numeric', weekday: 'short'
  });
  const part = (tag, text, style) => {
    const el = document.createElement(tag);
    if (style) el.className = style;
    el.textContent = text;
    return el;
  };
  function eventCard(event) {
    const card = part('a', '', 'pick-card upcoming-pick');
    card.href = '/explore/?event=' + encodeURIComponent(event.id);
    const start = Date.parse(event.start);
    const info = part('div', '', 'event-copy');
    if (Number.isFinite(start)) {
      const {month, day, weekday} = Object.fromEntries(date.formatToParts(start).map(p => [p.type,p.value]));
      const calendar = part('time', '', 'event-day');
      calendar.dateTime = event.start;
      calendar.append(part('span', month.replace('.', '')), part('b', day));
      card.append(calendar);
      const label = event.dateLabel || '';
      const time = label.includes('·') ? label.slice(label.indexOf('·')+1).trim() : label;
      info.append(part('span', time ? weekday + ' · ' + time : weekday, 'event-time'));
    } else if (event.dateLabel) {
      info.append(part('span', event.dateLabel, 'event-time'));
    }
    // Do not repeat a venue or price already in the event name.
    const venue = (event.venue || '').trim();
    let title = event.title.trim();
    // The city skate feed uses the same title format for each rink.
    if (event.feed === 'skating' && venue && event.isFree && title === 'Free holiday skate at ' + venue) {
      title = 'Holiday skate';
    }
    const where = venue && !title.toLowerCase().includes(venue.toLowerCase()) ? venue : '';
    const price = event.isFree === true && !/\bfree\b/i.test(title) ? 'Free' : '';
    const details = [where, price].filter(Boolean).join(' · ');
    info.append(part('h3', title));
    if (details) info.append(part('p', details, 'event-place'));
    const note = event.booking || event.summary;
    if (note && note !== title && note !== venue) info.append(part('p', note, 'event-note'));
    card.append(info);
    return card;
  }
  let shown;
  function render(events) {
    const now = Date.now(), seen = new Set(), next = [];
    for (const event of events) {
      if (!event?.id || !event.title || !event.feed || seen.has(event.feed) ||
          !(Date.parse(event.end) > now) || !(Date.parse(event.verifiedAt) >= now - 36*3600000)) continue;
      seen.add(event.feed);
      next.push(event);
      if (next.length === 2) break;
    }
    const key = JSON.stringify(next.map(e => e.id));
    if (key === shown) return;
    shown = key;
    grid.replaceChildren(...next.map(eventCard), ...fallback.slice(next.length));
  }
  fetch('/data/calendar-highlights.json', {cache:'no-cache'}).then(r => r.ok ? r.json() : null).then(data => {
    if (!Array.isArray(data?.events)) return;
    render(data.events);
    setInterval(() => render(data.events), 60000);
    document.addEventListener('visibilitychange', () => {if (!document.hidden) render(data.events)});
  }).catch(() => {});
})();
