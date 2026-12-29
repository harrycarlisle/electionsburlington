import {dateKey,shiftKey,dayLabel,dateRange,available,inRange,selectEvents,detailLink,
  checkedOn,requiresCheck,loadExplore,listingTitle} from './lib/explore-calendar.js?v=20261229p1';

(() => {
  const qs = selector => document.querySelector(selector);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
  const CLOSE_SVG = '<svg class="icon-close" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  const storage = {
    done: 'burlington-news-passport',
    want: 'burlington-news-passport-want',
    events: 'burlington-news-explore-saved'
  };
  const readSet = key => {
    try { return new Set(JSON.parse(localStorage.getItem(key) || '[]')); }
    catch (_) { return new Set(); }
  };
  const writeSet = (key, set) => {
    try { localStorage.setItem(key, JSON.stringify([...set])); }
    catch (_) {}
  };
  const categoryIcon = value => {
    const type = String(value || '').toLowerCase();
    if (type.includes('market')) return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h16l-1.5-5h-13L4 9Zm2 0v11h12V9M9 20v-6h6v6"/></svg>';
    if (type.includes('sky') || type.includes('moon')) return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 14.8A8 8 0 0 1 9.2 4.5 8 8 0 1 0 19.5 14.8Z"/><path d="m17.5 4 .5 1.4 1.5.5-1.5.5-.5 1.4-.5-1.4-1.5-.5 1.5-.5.5-1.4Z"/></svg>';
    if (type.includes('concert') || type.includes('music')) return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V6l10-2v12M9 18c0 1.1-1.3 2-3 2s-3-.9-3-2 1.3-2 3-2 3 .9 3 2Zm10-2c0 1.1-1.3 2-3 2s-3-.9-3-2 1.3-2 3-2 3 .9 3 2Z"/></svg>';
    if (type.includes('volunteer')) return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20v-9M12 14c-4 0-6-2-6-6 4 0 6 2 6 6Zm0 3c4 0 6-2 6-6-4 0-6 2-6 6Z"/></svg>';
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s7-5.2 7-12a7 7 0 1 0-14 0c0 6.8 7 12 7 12Z"/><circle cx="12" cy="9" r="2.5"/></svg>';
  };
  const imageSrc = path => {
    const raw = String(path || '');
    if (!raw) return '';
    if (/^https?:\/\//i.test(raw) || raw.startsWith('data:')) return raw;
    return raw.startsWith('/') ? raw : `/${raw}`;
  };
  const mapsSearchUrl = query => `https://www.google.com/maps/search/?${new URLSearchParams({api:'1',query:String(query || 'Burlington, Ontario')})}`;
  const categoryArt = (item, className) => `<div class="${className} category-art category-${esc(String(item.category || item.visualText || 'local').toLowerCase().replace(/[^a-z]+/g,'-'))}"><span class="category-art-icon">${categoryIcon(item.category || item.visualText)}</span><span class="category-art-label">${esc(item.visualText || item.category || 'Local')}</span></div>`;
  const imageMarkup = (item, className) => item.image
    ? `<div class="${className}"><img src="${esc(imageSrc(item.image))}" alt="${esc(item.imageAlt || '')}" loading="lazy">${item.credit && !item.illustration && !/^Burlington News/i.test(item.credit) ? `<span class="image-credit">${esc(item.credit)}</span>` : ''}</div>`
    : categoryArt(item, className);
  const addToVisual = (markup, content) => markup.replace(/^(<div class="[^"]+">)/, `$1${content}`);

  let events = [];
  let places = [], bonus = null;
  const done = readSet(storage.done);
  const wanted = readSet(storage.want);
  const savedEvents = readSet(storage.events);

  const detailDialog = qs('#detailDialog');
  const dialogContent = qs('#dialogContent');

  function setTab(name) {
    const upcoming = name === 'upcoming';
    qs('#upcomingTab').classList.toggle('is-active', upcoming);
    qs('#myTab').classList.toggle('is-active', !upcoming);
    qs('#upcomingTab').setAttribute('aria-selected', String(upcoming));
    qs('#myTab').setAttribute('aria-selected', String(!upcoming));
    qs('#upcomingTab').tabIndex = upcoming ? 0 : -1;
    qs('#myTab').tabIndex = upcoming ? -1 : 0;
    qs('#upcomingPanel').hidden = !upcoming;
    qs('#myPanel').hidden = upcoming;
    if (!upcoming) paintSavedEvents();
  }

  const params = new URLSearchParams(location.search);
  const query = qs('#eventQuery'), free = qs('#eventFree'), family = qs('#eventFamily'), view = qs('#calendarView');
  const category = qs('#eventCategory');
  const filterToggle = qs('#filterToggle'), filters = qs('#eventFilters');
  function toggleFilters(show) {
    filters.hidden = !show;
    filterToggle.setAttribute('aria-expanded',String(show));
  }
  function resetFilters() {
    category.value = '';
    family.checked = free.checked = false;
  }
  function updateSavedCount() {
    const count = events.filter(event => savedEvents.has(event.id) && available(event)).length;
    qs('#savedCount').textContent = count ? ' ('+count+')' : '';
  }
  const choices = [...view.options].map(option => option.value).filter(mode => mode !== 'picked');
  const defaultMode = params.has('category') || params.has('q') || params.has('free') || params.has('family') ? 'all' : 'next-7';
  let calendarMode = choices.includes(params.get('view')) ? params.get('view') : defaultMode;
  const requestedDay = params.get('day') || '';
  if (/^\d{4}-\d\d-\d\d$/.test(requestedDay) && requestedDay >= dateKey() && requestedDay <= shiftKey(dateKey(),6) && dateKey(requestedDay+'T12:00:00Z') === requestedDay) calendarMode = requestedDay;
  query.value = (params.get('q') || '').slice(0,120);
  free.checked = params.get('free') === '1';
  family.checked = params.get('family') === '1';
  const pageSize = 8;
  let limit = pageSize;
  let failed = false;

  function paintWeek(candidates, today) {
    const strip = qs('#weekStrip');
    strip.hidden = ['all','weekend','next-30'].includes(calendarMode);
    if (strip.hidden) return;
    const days = Array.from({length:7},(_,index) => shiftKey(today,index));
    const [first,last] = dateRange(calendarMode,today);
    const focusDate = document.activeElement?.dataset.weekDate;
    strip.innerHTML = days.map(key => {
      const selected = key === first && first === last;
      const count = candidates.filter(event => inRange(event,[key,key])).length;
      return `<button class="day-button ${selected ? 'is-selected' : ''} ${count ? 'has-event' : ''}" type="button" data-week-date="${key}" aria-pressed="${selected}" aria-label="${dayLabel(key)}, ${count} ${count === 1 ? 'event' : 'events'}"><span>${dayLabel(key,{weekday:'short'})}</span><strong>${parseInt(key.slice(-2),10)}</strong></button>`;
    }).join('');
    if (focusDate) strip.querySelector(`[data-week-date="${focusDate}"]`)?.focus({preventScroll:true});
    strip.setAttribute('aria-label','Week of '+dayLabel(today));
  }

  function setCalendarMode(mode) {
    calendarMode = mode;
    limit = pageSize;
    const url = new URL(location.href);
    const data = {view:choices.includes(mode) ? mode : '',day:choices.includes(mode) ? '' : mode,
      q:query.value.trim(),category:category.value,free:free.checked ? '1':'',family:family.checked ? '1':''};
    for (const [key,value] of Object.entries(data)) {
      if (value) url.searchParams.set(key,value);
      else url.searchParams.delete(key);
    }
    history.replaceState(history.state,'',url);
    paintEvents();
  }

  function eventCard(event) {
    const title = listingTitle(event);
    const photo = event.image ? imageMarkup(event,'event-visual') : '';
    const labels = [event.isFree === true && !/\bfree\b/i.test(title) && 'Free',event.familyFriendly === true && 'Family‑friendly'].filter(Boolean);
    const place = event.venue || event.location;
    const showVenue = !title.toLowerCase().includes(place.toLowerCase());
    const nearby = event.city && event.city !== 'Burlington' && !place.includes(event.city) ? ' · '+event.city : '';
    return `<article class="event-card"><button class="event-open" type="button" data-event="${esc(event.id)}" aria-haspopup="dialog">
      <span class="event-copy">
        <time class="event-meta" datetime="${esc(event.start)}">${esc(event.dateLabel)}</time>
        <strong>${esc(title)}</strong>
        <span class="event-place">${esc([showVenue && place, nearby && event.city, ...labels].filter(Boolean).join(' · '))}</span>
        ${requiresCheck(event) ? '<span class="event-check">Confirm with organizer</span>' : ''}
      </span>
      ${photo}<span class="event-arrow" aria-hidden="true">›</span>
    </button></article>`;
  }

  function paintEvents() {
    const today = dateKey();
    if (!choices.includes(calendarMode) && calendarMode < today) calendarMode = 'next-7';
    const custom = !choices.includes(calendarMode);
    if (custom) qs('#pickedDay').textContent = dayLabel(calendarMode);
    view.value = custom ? 'picked' : calendarMode;
    const all = selectEvents(events);
    const candidates = selectEvents(all,{query:query.value,free:free.checked,family:family.checked,category:category.value});
    const range = dateRange(calendarMode,today);
    const matches = candidates.filter(event => inRange(event,range));
    const list = matches.slice(0,limit);
    paintWeek(candidates,today);
    const active = [category.value,free.checked,family.checked].filter(Boolean).length;
    filterToggle.querySelector('span').textContent = active ? 'Filters ('+active+')' : 'Filters';
    filterToggle.classList.toggle('has-filters',Boolean(active));
    qs('#clearFilters').disabled = !active;
    updateSavedCount();
    const count = matches.length;
    qs('#eventCount').textContent = failed ? 'Listings unavailable' : `${count} ${count === 1 ? 'event' : 'events'}`;
    qs('#eventGrid').innerHTML = list.map(eventCard).join('');
    qs('#eventEmpty').hidden = count > 0;
    qs('#emptyMessage').textContent = failed ? 'The calendar could not load. Try refreshing this page.' :
      query.value.trim() || category.value || free.checked || family.checked ? 'No events match these filters.' : 'No verified events for these dates yet.';
    qs('#resetEvents').hidden = !all.length;
    qs('#resetEvents').textContent = candidates.length ? 'Search all dates' : 'Clear filters and see all dates';
    qs('#showAllEvents').hidden = count <= limit;
    qs('#showAllEvents').textContent = `Show more (${count-list.length} left)`;
  }

  function openEvent(id, { updateUrl = true } = {}) {
    const event = events.find(item => item.id === id && available(item));
    if (!event) return;
    const saved = savedEvents.has(id);
    const address = event.city && !event.location.includes(event.city) ? event.location+', '+event.city : event.location;
    const link = detailLink(event);
    const checked = checkedOn(event);
    dialogContent.innerHTML = `${event.image ? imageMarkup(event,'dialog-visual') : ''}
      <div class="dialog-body">
        <h2 id="eventTitle">${esc(event.title)}</h2>
        <div class="dialog-meta">${esc(event.dateLabel)}</div>
        <a class="dialog-map-link" href="${esc(mapsSearchUrl(address))}" target="_blank" rel="noopener">${esc(address)}</a>
        ${requiresCheck(event) ? '<p class="event-check">Confirm the date and time with the organizer before heading out.</p>' : ''}
        ${event.details || event.summary ? `<p>${esc(event.details || event.summary)}</p>` : ''}
        ${event.price || event.isFree === true ? `<p><strong>Admission</strong> · ${esc(event.price || 'Free')}</p>` : ''}
        ${event.age ? `<p><strong>Audience</strong> · ${esc(event.age)}</p>` : ''}
        ${event.booking && !event.details?.includes(event.booking) ? `<p>${esc(event.booking)}</p>` : ''}
        ${event.parking ? `<p><strong>Parking</strong> · ${esc(event.parking)}</p>` : ''}
        ${event.bring?.length ? `<div class="bring-list"><strong>What to bring</strong><ul>${event.bring.map(item => `<li>${esc(item)}</li>`).join('')}</ul></div>` : ''}
        <div class="dialog-actions">
          <a href="${esc(event.source)}" target="_blank" rel="noopener">Official listing</a>
          <a class="dialog-map-action" href="${esc(mapsSearchUrl(address))}" target="_blank" rel="noopener">Directions</a>
          <button type="button" id="dialogSave" aria-pressed="${saved}" data-id="${esc(id)}">${saved ? 'Saved ✓' : 'Save event'}</button>
        </div>
        <p class="publication-credit">${esc(event.sourceName || 'Organizer')}${checked ? ' · Checked '+esc(checked) : ''}</p>
        ${link ? `<a class="dialog-map-link" href="${esc(link)}">Read the event guide</a>` : ''}
      </div>`;
    if (typeof detailDialog.showModal === 'function') detailDialog.showModal();
    else detailDialog.setAttribute('open','');
    detailDialog.scrollTop = 0;
    if (updateUrl) {
      const url = new URL(location.href);
      url.searchParams.set('event', id);
      history.pushState({ eventId: id }, '', `${url.pathname}${url.search}${url.hash}`);
    }
    qs('#dialogSave')?.addEventListener('click', () => {
      if (savedEvents.has(id)) savedEvents.delete(id); else savedEvents.add(id);
      writeSet(storage.events, savedEvents);
      qs('#dialogSave').setAttribute('aria-pressed',String(savedEvents.has(id)));
      updateSavedCount();
      if (!qs('#myPanel').hidden) paintSavedEvents();
      qs('#dialogSave').textContent = savedEvents.has(id) ? 'Saved ✓' : 'Save event';
    });
  }

  function paintSavedEvents() {
    updateSavedCount();
    const list = selectEvents(events).filter(event => savedEvents.has(event.id));
    qs('#savedEvents').innerHTML = list.length ? list.map(event => `<div class="saved-event"><time>${esc(event.dateLabel.split('·')[0])}</time><button type="button" class="saved-title" data-event="${esc(event.id)}">${esc(event.title)}</button><button type="button" class="icon-action" data-remove-event="${esc(event.id)}" aria-label="Remove ${esc(event.title)}">${CLOSE_SVG}</button></div>`).join('') : '<p class="empty-note">Save an event and it will appear here.</p>';
  }

  function paintPassport() {
    done.forEach(id => { if (!places.some(place => place.id === id)) done.delete(id); });
    wanted.forEach(id => { if (!places.some(place => place.id === id)) wanted.delete(id); });
    writeSet(storage.done, done);
    writeSet(storage.want, wanted);
    qs('#passportCount').textContent = `${done.size} of ${places.length} explored`;
    qs('#passportProgress').style.width = `${places.length ? done.size / places.length * 100 : 0}%`;
    qs('#passportMap').querySelectorAll('.map-pin').forEach(pin => pin.remove());
    qs('#passportMap').insertAdjacentHTML('beforeend', places.map(place => `<button class="map-pin ${done.has(place.id) ? 'is-done' : ''}" type="button" style="left:${place.x}%;top:${place.y}%" data-place="${esc(place.id)}" aria-label="Show ${esc(place.title)}">${place.number}</button>`).join(''));
    const cards = places.map(place => passportCard(place)).join('');
    const unlocked = done.size === places.length;
    qs('#passportRail').innerHTML = `${cards}${passportCard(bonus, true, unlocked)}`;
  }

  function passportCard(place, isBonus = false, unlocked = false) {
    if (isBonus && !unlocked) return `<article class="passport-card bonus-card is-locked" data-card-place="${esc(place.id)}"><div class="bonus-teaser"><span class="bonus-lock-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg></span><small>Stop 13</small><strong>One more Burlington stop</strong><p>Explore all twelve places to reveal it.</p></div></article>`;
    const isDone = done.has(place.id);
    const isWanted = wanted.has(place.id);
    const placeholder = place.image ? '' : ' is-placeholder';
    const actions = isBonus ? `<div class="passport-actions passport-bonus-actions"><a class="done-button" href="${esc(place.url)}" target="_blank" rel="noopener">Open bonus stop</a></div>` : `<div class="passport-actions"><button class="save-button ${isWanted ? 'is-saved' : ''}" type="button" data-want="${esc(place.id)}">${isWanted ? 'Want to go ✓' : 'Want to go'}</button><button class="done-button ${isDone ? 'is-done' : ''}" type="button" data-done="${esc(place.id)}">${isDone ? 'Done ✓' : 'Done'}</button></div>`;
    return `<article class="passport-card${isBonus ? ' bonus-card is-unlocked' : ''}${placeholder}" data-card-place="${esc(place.id)}">${addToVisual(imageMarkup(place,'passport-visual'),`<span class="passport-number">${isBonus ? '13' : place.number}</span>`)}<div class="passport-copy"><h3>${esc(place.title)}</h3><p>${esc(place.copy)}</p>${actions}</div></article>`;
  }

  function scrollToPlace(id) {
    const card = qs(`[data-card-place="${CSS.escape(id)}"]`);
    card?.scrollIntoView({behavior:'smooth',block:'nearest',inline:'start'});
    qs('#passportMap').querySelectorAll('.map-pin').forEach(pin => pin.classList.toggle('is-active', pin.dataset.place === id));
  }

  function installEvents() {
    document.addEventListener('error', event => {
      if (!(event.target instanceof HTMLImageElement)) return;
      const frame = event.target.closest('.event-visual,.dialog-visual,.bored-visual');
      if (frame) frame.remove();
      else if (event.target.closest('.passport-visual')) event.target.remove();
    },true);
    qs('#upcomingTab').addEventListener('click', () => setTab('upcoming'));
    qs('#myTab').addEventListener('click', () => setTab('my'));
    qs('.explore-tabs').addEventListener('keydown', event => {
      if (!['ArrowRight','ArrowLeft','Home','End'].includes(event.key)) return;
      event.preventDefault();
      const upcoming = event.key === 'Home' || (event.key !== 'End' && event.target.id === 'myTab');
      const tab = qs(upcoming ? '#upcomingTab' : '#myTab');
      tab.click();
      tab.focus();
    });
    filterToggle.addEventListener('click', () => toggleFilters(filters.hidden));
    filters.addEventListener('keydown', event => {
      if (event.key === 'Escape') { toggleFilters(false); filterToggle.focus(); }
    });
    qs('#clearFilters').addEventListener('click', () => {
      resetFilters();
      setCalendarMode(calendarMode);
      filterToggle.focus();
    });
    view.addEventListener('change', () => setCalendarMode(view.value));
    for (const control of [query,free,family,category]) control.addEventListener('input', () => setCalendarMode(calendarMode));
    qs('#resetEvents').addEventListener('click', () => {
      if (!selectEvents(events,{query:query.value,free:free.checked,family:family.checked,category:category.value}).length) {
        query.value = '';
        resetFilters();
      }
      setCalendarMode('all');
    });
    qs('#weekStrip').addEventListener('click', event => {
      const button = event.target.closest('[data-week-date]');
      if (!button) return;
      const key = button.dataset.weekDate;
      const today = dateKey();
      const mode = key === today ? 'today' : key === shiftKey(today,1) ? 'tomorrow' : key;
      setCalendarMode(calendarMode === mode ? 'next-7' : mode);
    });
    qs('#eventGrid').addEventListener('click', event => {
      const button = event.target.closest('[data-event]');
      if (button) openEvent(button.dataset.event);
    });
    qs('#showAllEvents').addEventListener('click', () => { limit += pageSize; paintEvents(); });
    qs('#savedEvents').addEventListener('click', event => {
      const openButton = event.target.closest('[data-event]');
      if (openButton) return openEvent(openButton.dataset.event);
      const button = event.target.closest('[data-remove-event]');
      if (!button) return;
      savedEvents.delete(button.dataset.removeEvent);
      writeSet(storage.events, savedEvents);
      paintSavedEvents();
    });
    qs('#passportRail').addEventListener('click', event => {
      const wantButton = event.target.closest('[data-want]');
      const doneButton = event.target.closest('[data-done]');
      if (wantButton) {
        const id = wantButton.dataset.want;
        if (wanted.has(id)) wanted.delete(id); else wanted.add(id);
        paintPassport();
      }
      if (doneButton) {
        const id = doneButton.dataset.done;
        if (done.has(id)) done.delete(id); else done.add(id);
        paintPassport();
      }
    });
    qs('#passportMap').addEventListener('click', event => {
      const pin = event.target.closest('[data-place]');
      if (pin) scrollToPlace(pin.dataset.place);
    });
    qs('#passportNext').addEventListener('click', () => qs('#passportRail').scrollBy({left:260,behavior:'smooth'}));
    qs('#passportInfo').addEventListener('click', () => {
      const dialog = qs('#passportDialog');
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open','');
    });
    qs('#passportDialogClose').addEventListener('click', () => qs('#passportDialog').close());
    qs('#dialogClose').addEventListener('click', () => detailDialog.close());
    [detailDialog,qs('#passportDialog')].forEach(dialog => dialog.addEventListener('click', event => {
      if (event.target === dialog) dialog.close();
    }));
    detailDialog.addEventListener('close', () => {
      const url = new URL(location.href);
      if (!url.searchParams.has('event')) return;
      url.searchParams.delete('event');
      history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    });
  }

  async function init() {
    if (!qs('#eventGrid') || !qs('#boredIdea') || !qs('#passportRail')) return;
    installEvents();
    loadExplore('places').then(data => {
      if (!data?.places?.length || !data.bonus) {
        qs('.passport-layout').innerHTML = '<p>Looking for a local walk? <a href="/stories/why-brant-street-pier-turns-red/">Start at Brant Street Pier</a>.</p>';
        qs('.passport-progress-block').hidden = true;
        return;
      }
      places = data.places;
      bonus = data.bonus;
      paintPassport();
    });
    const data = await loadExplore('events');
    failed = !Array.isArray(data?.events);
    events = failed ? [] : data.events;
    if (data?.recurring?.some(item => item.seasonEnd >= dateKey())) {
      try {
        const {mergeExploreEvents} = await import('./lib/explore-recurrence.mjs');
        events = mergeExploreEvents(data);
      } catch { /* Keep the verified one-off listings. */ }
    }
    const categories = [...new Set(selectEvents(events).map(event => event.category).filter(Boolean))].sort();
    for (const label of categories) category.add(new Option(label,label));
    if (categories.includes(params.get('category'))) category.value = params.get('category');
    category.hidden = categories.length < 2;
    if (category.value || free.checked || family.checked) toggleFilters(true);
    if (data?.boredIdeas) window.BurlingtonIdeas?.mountExplore(qs('#boredIdea'), qs('#pickAnother'), data.boredIdeas).catch(() => {});
    paintEvents();
    const requested = params.get('event') || (location.hash.startsWith('#event-') ? location.hash.slice(7) : '');
    if (requested) {
      if (events.some(item => item.id === requested && available(item))) openEvent(requested, {updateUrl:false});
      else qs('#eventCount').textContent = 'This listing is no longer available.';
    }
    window.addEventListener('popstate', () => {
      const eventId = new URLSearchParams(location.search).get('event') || '';
      if (eventId && events.some(item => item.id === eventId && available(item))) openEvent(eventId, {updateUrl:false});
      else if (detailDialog.open) detailDialog.close();
    });
    let lastDate = dateKey();
    const update = () => {
      if (document.hidden) return;
      const day = dateKey();
      if (lastDate === day && !events.some(event => event && Date.parse(event.end) <= Date.now())) return;
      events = events.filter(event => available(event));
      lastDate = day;
      paintEvents();
      if (!qs('#myPanel').hidden) paintSavedEvents();
      const openId = qs('#dialogSave')?.dataset.id;
      if (detailDialog.open && !events.some(item => item.id === openId)) detailDialog.close();
    };
    setInterval(update,60000);
    document.addEventListener('visibilitychange', update);
  }

  init();
})();
