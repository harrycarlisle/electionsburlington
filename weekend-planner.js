import {dateKey,weekendDays,available,inRange,selectEvents,detailLink,
  checkedOn,requiresCheck,loadExplore,listingTitle} from './lib/explore-calendar.js?v=20261229p1';

(() => {
  'use strict';

  const TIME_ZONE = 'America/Toronto';
  const FALLBACK_IMAGE = '/assets/editorial/explore-collage.webp';
  const $ = selector => document.querySelector(selector);

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>'"]/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
    })[character]);
  }

  function imagePath(value) {
    const path = String(value || FALLBACK_IMAGE);
    if (/^(?:https?:)?\/\//i.test(path) || path.startsWith('/')) return path;
    return `/${path.replace(/^\.\//, '')}`;
  }

  function safeUrl(value, fallback = '#') {
    const url = String(value || '');
    return /^(?:https?:\/\/|\/)/i.test(url) ? url : fallback;
  }

  function eventDeepLink(event) {
    return event?.id ? `/explore/?event=${encodeURIComponent(event.id)}` : '/explore/';
  }

  function mapsSearchUrl(query) {
    const params = new URLSearchParams({ api: '1', query: String(query || 'Burlington, Ontario') });
    return `https://www.google.com/maps/search/?${params.toString()}`;
  }

  function dayLabel(key, compact = false) {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'UTC',
      weekday: compact ? 'short' : 'long',
      month: 'short',
      day: 'numeric'
    }).format(new Date(`${key}T12:00:00Z`));
  }

  function isLiveOn(event, key, today) {
    if (key === today && Date.parse(event.end) <= Date.now()) return false;
    return key >= today && inRange(event,[key,key]);
  }

  let weekendPicks = new Set();
  function eventScore(event) {
    const local = String(event.scope || event.city || '').toLowerCase() === 'burlington' ? 4 : 0;
    return Number(event.weight || 0) + local + (weekendPicks.has(event.id) ? 12 : 0) - (requiresCheck(event) ? 30 : 0);
  }

  function eventAddress(event) {
    return event.city && !event.location.includes(event.city) ? event.location+', '+event.city : event.location;
  }

  function eventArea(event) {
    const place = `${event.location || ''} ${event.venue || ''} ${event.city || ''}`.toLowerCase();
    if (/spencer|brant|pearl|locust|downtown|lions park|ribfest|bpac/.test(place)) return 'downtown';
    if (/rbg|hendrie|plains|freeman|lift bridge|canal|west burlington/.test(place)) return 'west';
    if (/appleby|burloak|fairview|stoney|hamilton|winona|bronte/.test(place)) return 'east';
    return 'central';
  }

  function placeForArea(places, bonus, area, offset = 0) {
    const preferences = {
      downtown: ['brant-street-pier', 'public-art', 'joseph-brant-museum'],
      west: ['royal-botanical-gardens', 'freeman-station', 'lift-bridge'],
      east: ['bonus-stop', 'beachway', 'ireland-house'],
      central: ['ireland-house', 'kerncliff-park', 'freeman-station']
    };
    const pool = bonus ? [...places, bonus] : places;
    const ordered = (preferences[area] || preferences.central)
      .map(id => pool.find(place => place.id === id))
      .filter(Boolean);
    return ordered[offset % ordered.length] || pool[offset % pool.length];
  }

  function foodFor(foods, role, area, excluded = new Set()) {
    const roleMatches = foods.filter(food => (food.roles || []).includes(role) && !excluded.has(food.id));
    return roleMatches.find(food => food.area === area)
      || roleMatches.find(food => food.area === 'downtown')
      || roleMatches[0]
      || foods.find(food => !excluded.has(food.id));
  }

  function mapQuery(stop) {
    if (stop.kind === 'food') return stop.item.address;
    if (stop.kind === 'event') return eventAddress(stop.item);
    return `${stop.item.title}, Burlington, Ontario`;
  }

  function mapsUrl(stops) {
    const queries = stops.map(mapQuery).filter(Boolean);
    if (queries.length === 1) return mapsSearchUrl(queries[0]);
    if (!queries.length) return 'https://www.google.com/maps/search/?api=1&query=Burlington%2C%20Ontario';
    const params = new URLSearchParams({
      api: '1',
      travelmode: 'driving',
      origin: queries[0],
      destination: queries[queries.length - 1]
    });
    if (queries.length > 2) params.set('waypoints', queries.slice(1, -1).join('|'));
    return `https://www.google.com/maps/dir/?${params.toString()}`;
  }

  function stopDetails(stop) {
    if (stop.kind === 'food') return stop.item.dish;
    if (stop.kind === 'event') return stop.item.dateLabel || stop.item.location;
    return stop.item.copy;
  }

  function stopUrl(stop) {
    if (stop.kind === 'event') return eventDeepLink(stop.item);
    return safeUrl(stop.item.source || stop.item.url, mapsUrl([stop]));
  }

  function stopImage(stop) {
    return imagePath(stop.item.image);
  }

  function stopAlt(stop) {
    if (!stop.item.image) return '';
    return stop.item.imageAlt || `${stop.item.title} in the Burlington weekend plan`;
  }

  function buildPlan(primary, places, bonus, foods, day) {
    const hour = value => Number(new Intl.DateTimeFormat('en-CA',{timeZone:TIME_ZONE,hour:'numeric',hourCycle:'h23'}).format(value));
    const nowHour = day === dateKey() ? hour(Date.now()) : 0;
    const area = primary ? eventArea(primary) : 'downtown';
    const breakfast = foodFor(foods, 'morning', area);
    const usedFood = new Set(breakfast ? [breakfast.id] : []);
    const dinner = foodFor(foods, 'dinner', area, usedFood);
    const place = placeForArea(places, bonus, area);
    const secondaryPlace = placeForArea(places, bonus, area, 1);
    const stops = [];
    const eventStop = primary && {kind:'event',item:primary,label:primary.category || 'Event'};
    const evening = primary && dateKey(primary.start) === day && hour(Date.parse(primary.start)) >= 17;
    if (breakfast && nowHour < 10) stops.push({kind:'food',item:breakfast,label:'Breakfast'});
    if (eventStop && !evening) stops.push(eventStop);
    if (place && (nowHour < 17 || !primary)) stops.push({kind:'place',item:place,label:'Local stop'});
    if (!primary && secondaryPlace && secondaryPlace !== place) stops.push({kind:'place',item:secondaryPlace,label:'Explore'});
    if (dinner && nowHour < 20) stops.push({kind:'food',item:dinner,label:'Dinner'});
    if (eventStop && evening) stops.push(eventStop);
    return stops;
  }

  function renderTabs(days, selected, onSelect) {
    const host = $('#dayTabs');
    host.innerHTML = days.map(key => `
      <button type="button" data-day="${key}" aria-pressed="${key === selected}">
        <span>${escapeHtml(dayLabel(key, true).replace(',', ''))}</span>
      </button>`).join('');
    host.querySelectorAll('[data-day]').forEach(button => {
      button.addEventListener('click', () => onSelect(button.dataset.day));
    });
  }

  function renderHero(primary, day, fallbackPlace) {
    const item = primary || fallbackPlace;
    const kind = primary ? `${primary.category} · ${primary.scope || primary.city || 'Burlington'}` : 'A Burlington day';
    const detail = primary ? [primary.dateLabel,primary.venue || primary.location].join(' · ') : fallbackPlace?.copy || '';
    const url = primary ? eventDeepLink(primary) : safeUrl(fallbackPlace?.url, '/explore/');
    const eventAttribute = primary ? ` data-event-id="${escapeHtml(primary.id)}"` : '';
    $('#weekendHero').innerHTML = `
      <img src="${escapeHtml(imagePath(item?.image))}" alt="${escapeHtml(item?.imageAlt || '')}" width="1600" height="900">
      <div class="weekend-hero-shade"></div>
      <div class="weekend-hero-copy">
        <span>${escapeHtml(dayLabel(day))} · ${escapeHtml(kind)}</span>
        <h2>${escapeHtml(item?.title || 'Make a day of Burlington')}</h2>
        <p>${escapeHtml(detail)}</p>
        <a href="${escapeHtml(url)}"${eventAttribute} rel="noopener">View details <span aria-hidden="true">↗</span></a>
      </div>`;
  }

  function renderRoute(stops) {
    $('#planRoute').innerHTML = stops.map((stop, index) => `
      <a class="plan-card" href="${escapeHtml(stopUrl(stop))}"${stop.kind === 'event' ? ` data-event-id="${escapeHtml(stop.item.id)}"` : ''} rel="noopener">
        <figure>
          <img src="${escapeHtml(stopImage(stop))}" alt="${escapeHtml(stopAlt(stop))}" loading="lazy" width="800" height="600">
          <span class="route-number" aria-hidden="true">${index + 1}</span>
        </figure>
        <div class="plan-card-copy">
          <small>${escapeHtml(stop.label)}</small>
          <h3>${escapeHtml(stop.item.title)}</h3>
          <p>${escapeHtml(stopDetails(stop))}</p>
        </div>
      </a>`).join('');
    $('#routeMap').href = mapsUrl(stops);
  }

  function eventCard(group) {
    const [event] = group;
    const title = listingTitle(event);
    const label = [event.category,event.isFree === true && 'Free',event.familyFriendly === true && 'Family-friendly'].filter(Boolean).join(' · ');
    if (group.length > 1) {
      const branches = group.map(row => `<a href="${escapeHtml(eventDeepLink(row))}" data-event-id="${escapeHtml(row.id)}" aria-haspopup="dialog">${escapeHtml(row.venue || row.location)} <span aria-hidden="true">›</span></a>`).join('');
      return `<article class="visual-card"><div>
        <small>${escapeHtml(label)}</small>
        <h3>${escapeHtml(title)}</h3>
        <p>${escapeHtml(event.dateLabel)}</p>
        ${requiresCheck(event) ? '<p class="event-warning">Confirm with organizer</p>' : ''}
        <div class="branch-links">${branches}</div>
      </div></article>`;
    }
    return `
      <a class="visual-card" href="${escapeHtml(eventDeepLink(event))}" data-event-id="${escapeHtml(event.id)}" aria-haspopup="dialog">
        ${event.image ? `<img src="${escapeHtml(imagePath(event.image))}" alt="${escapeHtml(event.imageAlt || '')}" loading="lazy" width="800" height="500">` : ''}
        <div>
          <small>${escapeHtml(label)}</small>
          <h3>${escapeHtml(title)}</h3>
          <p>${escapeHtml(event.dateLabel)}</p>
          <p class="visual-card-place">${escapeHtml(event.venue || event.location)}</p>
          ${requiresCheck(event) ? '<p class="event-warning">Confirm with organizer</p>' : ''}
        </div>
      </a>`;
  }

  function emptyWeekend(failed = false) {
    return `<div class="planner-empty">
      <p>${failed ? 'Weekend listings could not load.' : 'No verified events left for these dates.'}</p>
      <p>Start with <a href="/stories/why-brant-street-pier-turns-red/">the lights at Brant Street Pier</a>, try a meal from the <a href="/food-passport/">Food Passport</a> or <a href="/explore/?view=next-30">look ahead 30 days</a>.</p>
    </div>`;
  }

  function renderWeekendEvents(events, days, today) {
    const rows = events
      .filter(event => days.some(day => isLiveOn(event, day, today)))
      .sort((a, b) => new Date(a.start) - new Date(b.start) || eventScore(b) - eventScore(a));
    const host = $('#weekendEvents');
    // Simultaneous library sessions share a heading, but each branch
    // keeps its own details, registration link and deep link.
    const groups = new Map();
    for (const row of rows) {
      const key = row.feed === 'bpl' ? JSON.stringify([row.title,row.start,row.end,
        row.isFree,row.familyFriendly,row.age,requiresCheck(row)]) : row.id;
      if (!groups.has(key)) groups.set(key,[]);
      groups.get(key).push(row);
    }
    host.innerHTML = rows.length
      ? Array.from(groups.values(),eventCard).join('')
      : emptyWeekend();
    $('#weekendDateRange').textContent = days.length > 1
      ? `${dayLabel(days[0], true)} to ${dayLabel(days[days.length - 1], true)}`
      : dayLabel(days[0]);
  }

  function eventModal() {
    let host = $('#eventModal');
    if (host) return host;
    host = document.createElement('div');
    host.id = 'eventModal';
    host.className = 'event-modal';
    host.hidden = true;
    document.body.append(host);
    return host;
  }

  function closeEventModal({ updateUrl = true } = {}) {
    const host = eventModal();
    if (host.hidden) return;
    const openerId = host.dataset.openerId || '';
    host.hidden = true;
    host.innerHTML = '';
    host.removeAttribute('data-event-id');
    document.body.classList.remove('event-modal-open');
    if (updateUrl) {
      const url = new URL(location.href);
      url.searchParams.delete('event');
      history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    }
    if (openerId) document.getElementById(openerId)?.focus();
  }

  function openEventModal(event, { updateUrl = true, opener = null } = {}) {
    if (!available(event)) return;
    const host = eventModal();
    const address = eventAddress(event);
    const source = safeUrl(event.source, '#');
    const bring = Array.isArray(event.bring) ? event.bring.filter(Boolean) : [];
    const openerId = opener?.id || (opener ? `event-opener-${event.id}` : '');
    if (opener && !opener.id) opener.id = openerId;
    host.dataset.openerId = openerId;
    host.dataset.eventId = event.id || '';
    host.innerHTML = `
      <button class="event-modal-backdrop" type="button" data-event-close aria-label="Close event details"></button>
      <section class="event-dialog" role="dialog" aria-modal="true" aria-labelledby="eventDialogTitle" tabindex="-1">
        <button class="event-dialog-close" type="button" data-event-close aria-label="Close event details"><span aria-hidden="true">×</span></button>
        ${event.image ? `<img class="event-dialog-image" src="${escapeHtml(imagePath(event.image))}" alt="${escapeHtml(event.imageAlt || '')}" width="1200" height="675">` : ''}
        <div class="event-dialog-copy">
          <p class="event-dialog-kicker">${escapeHtml(event.category || 'Event')}${event.scope || event.city ? ` · ${escapeHtml(event.scope || event.city)}` : ''}</p>
          <h2 id="eventDialogTitle">${escapeHtml(event.title)}</h2>
          <p class="event-dialog-meta">${escapeHtml(event.dateLabel || '')}</p>
          <a class="event-dialog-address" href="${escapeHtml(mapsSearchUrl(address))}" target="_blank" rel="noopener" aria-label="Open ${escapeHtml(address)} in Google Maps">
            <span aria-hidden="true">⌖</span>${escapeHtml(address)}<b aria-hidden="true">↗</b>
          </a>
          ${requiresCheck(event) ? '<p class="event-warning">Confirm the date and time with the organizer before heading out.</p>' : ''}
          ${event.price || event.isFree === true ? `<p class="event-dialog-details"><strong>Admission</strong> · ${escapeHtml(event.price || 'Free')}</p>` : ''}
          ${event.age ? `<p class="event-dialog-details"><strong>Audience</strong> · ${escapeHtml(event.age)}</p>` : ''}
          ${event.booking && !event.details?.includes(event.booking) ? `<p class="event-dialog-details">${escapeHtml(event.booking)}</p>` : ''}
          ${event.parking ? `<p class="event-dialog-details"><strong>Parking</strong> · ${escapeHtml(event.parking)}</p>` : ''}
          ${event.details || event.summary ? `<p class="event-dialog-details">${escapeHtml(event.details || event.summary)}</p>` : ''}
          ${bring.length ? `<div class="event-dialog-bring"><h3>What to bring</h3><ul>${bring.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul></div>` : ''}
          <div class="event-dialog-actions">
            ${source !== '#' ? `<a class="event-dialog-primary" href="${escapeHtml(source)}" target="_blank" rel="noopener">Check official details <span aria-hidden="true">↗</span></a>` : ''}
            <a class="event-dialog-map" href="${escapeHtml(mapsSearchUrl(address))}" target="_blank" rel="noopener">Open in Google Maps</a>
          </div>
          <p class="event-dialog-source">${escapeHtml(event.sourceName || 'Organizer')}${checkedOn(event) ? ' · Checked '+escapeHtml(checkedOn(event)) : ''}</p>
          ${detailLink(event) ? `<a href="${escapeHtml(detailLink(event))}">Read the event guide</a>` : ''}
        </div>
      </section>`;
    host.hidden = false;
    document.body.classList.add('event-modal-open');
    host.querySelectorAll('[data-event-close]').forEach(button => button.addEventListener('click', () => closeEventModal()));
    host.querySelector('.event-dialog-image')?.addEventListener('error', imageEvent => {
      imageEvent.currentTarget.remove();
    }, { once: true });
    if (updateUrl) {
      const url = new URL(location.href);
      url.searchParams.set('event', event.id);
      history.pushState({ eventId: event.id }, '', `${url.pathname}${url.search}${url.hash}`);
    }
    requestAnimationFrame(() => host.querySelector('.event-dialog')?.focus());
  }

  function bindEventOpeners(events) {
    const byId = new Map(events.map(event => [String(event.id), event]));
    document.querySelectorAll('a[data-event-id]').forEach(opener => {
      if (opener.dataset.eventBound === 'true') return;
      opener.dataset.eventBound = 'true';
      opener.addEventListener('click', clickEvent => {
        const event = byId.get(String(opener.dataset.eventId || ''));
        if (!event) return;
        clickEvent.preventDefault();
        openEventModal(event, { opener });
      });
    });
  }

  function renderLocal(places, bonus, usedPlace) {
    const pool = [...places, ...(bonus ? [bonus] : [])]
      .filter(place => place.id !== usedPlace?.id)
      .slice(0, 6);
    $('#localStops').innerHTML = pool.map(place => `
      <a class="local-card" href="${escapeHtml(safeUrl(place.url, '/explore/'))}" rel="noopener">
        <img src="${escapeHtml(imagePath(place.image))}" alt="${escapeHtml(place.imageAlt || place.title)}" loading="lazy" width="600" height="430">
        <span>${escapeHtml(place.title)}</span>
      </a>`).join('');
  }

  async function init() {
    document.addEventListener('error', event => {
      const image = event.target;
      if (!(image instanceof HTMLImageElement) || !image.closest('.weekend-shell')) return;
      if (image.closest('.visual-card') || image.src.endsWith(FALLBACK_IMAGE)) image.remove();
      else { image.alt = ''; image.src = FALLBACK_IMAGE; }
    },true);
    const [eventData, placeData, foodData, chosen] = await Promise.all([
      loadExplore('events'),loadExplore('places'),loadExplore('food'),
      fetch('/data/weekend-picks.json',{cache:'no-cache',signal:AbortSignal.timeout?.(3200)}).then(r=>r.ok?r.json():null).catch(()=>null)
    ]);
    weekendPicks=new Set((chosen?.picks||[]).map(item=>item.id));
    let events = selectEvents(Array.isArray(eventData?.events) ? eventData.events : []);
    const places = placeData?.places || [];
    const foods = foodData?.spots || [];
    let today = dateKey(new Date());
    let days = weekendDays(today);
    let requestedEvent = new URLSearchParams(location.search).get('event') || '';
    const requestedRow = events.find(event => event.id === requestedEvent);
    let selected = days.find(day => requestedRow && isLiveOn(requestedRow, day, today)) || days[0];
    let plannerRendered = false;

    function renderPlanner(day) {
      selected = day;
      const currentEvents = events
        .filter(event => isLiveOn(event, day, today))
        .sort((a, b) => eventScore(b) - eventScore(a) || new Date(a.start) - new Date(b.start));
      const primary = currentEvents.find(event => event.id === requestedEvent) || currentEvents[0] || null;
      const fallbackPlace = placeForArea(places, placeData?.bonus, 'downtown');
      const plan = buildPlan(primary, places, placeData?.bonus, foods, day);
      renderTabs(days, selected, nextDay => {
        requestedEvent = '';
        renderPlanner(nextDay);
      });
      renderHero(primary, selected, fallbackPlace);
      renderRoute(plan);
      renderLocal(places, placeData?.bonus, plan.find(stop => stop.kind === 'place')?.item);
      bindEventOpeners(events);
      plannerRendered = true;
    }

    function setPlannerOpen(open, { updateUrl = true, scroll = false } = {}) {
      const panel = $('#plannerPanel');
      const toggle = $('#plannerToggle');
      if (!places.length) {
        $('.planner-callout').hidden = true;
        return;
      }
      if (open && !plannerRendered) renderPlanner(selected);
      panel.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
      toggle.innerHTML = open
        ? 'Hide day plan <span aria-hidden="true">↑</span>'
        : 'Plan my day <span aria-hidden="true">→</span>';
      if (updateUrl) {
        const url = new URL(location.href);
        if (open) url.searchParams.set('plan', '1');
        else url.searchParams.delete('plan');
        history.pushState({ plannerOpen: open }, '', `${url.pathname}${url.search}${url.hash}`);
      }
      if (open && scroll) requestAnimationFrame(() => panel.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }

    renderWeekendEvents(events, days, today);
    if (!Array.isArray(eventData?.events)) $('#weekendEvents').innerHTML = emptyWeekend(true);
    bindEventOpeners(events);
    if (!places.length) $('.planner-callout').hidden = true;
    $('#plannerToggle').addEventListener('click', () => {
      setPlannerOpen($('#plannerPanel').hidden, { scroll: $('#plannerPanel').hidden });
    });
    if (new URLSearchParams(location.search).get('plan') === '1') setPlannerOpen(true, { updateUrl: false });
    if (requestedRow) openEventModal(requestedRow, { updateUrl: false });
    window.addEventListener('popstate', () => {
      const params = new URLSearchParams(location.search);
      setPlannerOpen(params.get('plan') === '1', { updateUrl: false });
      const eventId = params.get('event') || '';
      const row = events.find(event => event.id === eventId);
      if (row) openEventModal(row, { updateUrl: false });
      else closeEventModal({ updateUrl: false });
    });
    const update = () => {
      if (document.hidden) return;
      const now = dateKey();
      if (now === today && events.every(event => available(event))) return;
      today = now;
      days = weekendDays(today);
      events = selectEvents(events);
      if (!days.includes(selected)) selected = days[0];
      renderWeekendEvents(events, days, today);
      if (!Array.isArray(eventData?.events)) $('#weekendEvents').innerHTML = emptyWeekend(true);
      bindEventOpeners(events);
      if (plannerRendered) renderPlanner(selected);
      const modal = $('#eventModal');
      if (modal && !modal.hidden && !events.some(event => event.id === modal.dataset.eventId)) closeEventModal();
    };
    setInterval(update,60000);
    document.addEventListener('visibilitychange', update);
    document.addEventListener('keydown', keyboardEvent => {
      if (keyboardEvent.key === 'Tab' && !eventModal().hidden) {
        const stops = [...eventModal().querySelectorAll('.event-dialog a,.event-dialog button')];
        const first = stops[0], last = stops.at(-1);
        if (keyboardEvent.shiftKey && [first,$('.event-dialog')].includes(document.activeElement)) {
          keyboardEvent.preventDefault();
          last?.focus();
        } else if (!keyboardEvent.shiftKey && document.activeElement === last) {
          keyboardEvent.preventDefault();
          first?.focus();
        }
      }
      if (keyboardEvent.key === 'Escape' && !eventModal().hidden) closeEventModal();
    });
  }

  init().catch(() => {
    const host = $('#weekendEvents') || $('#planRoute');
    if (host) host.innerHTML = emptyWeekend(true);
  });
})();
