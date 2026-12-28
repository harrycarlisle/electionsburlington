(() => {
  const grid = document.getElementById('newsGrid');
  const search = document.getElementById('newsFilter');
  const select = document.getElementById('newsTopic');
  const more = document.getElementById('showMore');
  if (!grid) return;

  const INITIAL_DESKTOP = 6;
  const INITIAL_MOBILE = 6;
  const DISTINCT_MEDIA_WINDOW = 6;
  const TORONTO_TZ = 'America/Toronto';
  let expanded = false;
  let cards = [...grid.querySelectorAll('.news-card')];

  const esc = value => String(value || '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const normalizeImage = value => {
    const raw = String(value || '').trim().replace(/^(\/?)assets\/(ultimate-frisbee-burlington|e-scooter|road-closure|king-road|back-to-school|rib-fest|costco|cops-2|burling-car-crash)\.png$/, '$1assets/optimized/$2.webp');
    if (!raw) return '';
    if (/^https?:\/\//.test(raw) || raw.startsWith('/')) return raw;
    return `/${raw}`;
  };
  const mediaKey = value => {
    const raw = String(value || '').trim();
    if (!raw) return '';
    try { return new URL(raw, location.origin).pathname.toLowerCase(); }
    catch (_) { return raw.toLowerCase(); }
  };
  const publicPath = value => {
    let raw = String(value || '').trim();
    if (!raw) return '';
    if (/^https?:\/\//.test(raw)) {
      try {
        const parsed = new URL(raw);
        if (parsed.origin !== location.origin) return '';
        raw = parsed.pathname;
      } catch (_) { return ''; }
    }
    if (!raw.startsWith('/')) raw = `/${raw}`;
    raw = raw.replace(/^\/articles\/auto\//, '/articles/');
    const storyMatch = raw.match(/^\/articles\/([^/]+)\.html$/i);
    if (storyMatch) return `/stories/${storyMatch[1]}/`;
    return raw;
  };
  const topicFor = item => {
    if (['city','sports','roads','history','schools','food','election','public-safety'].includes(item?.topic)) return item.topic;
    const topic = `${item?.topic || ''} ${item?.label || ''} ${(item?.subjects || []).join(' ')}`.toLowerCase();
    if (/public.?safety|public.?health|police|crime|fire|emergency/.test(topic)) return 'public-safety';
    if (/traffic|road|transport|transit|e.?scooter|closure/.test(topic)) return 'roads';
    if (/school|student|education/.test(topic)) return 'schools';
    if (/food|event|restaurant|ribfest|festival|business|cafe/.test(topic)) return 'food';
    if (/sport|ultimate|hockey|lacrosse|ringette/.test(topic)) return 'sports';
    if (/history|explainer|skyway|heritage/.test(topic)) return 'history';
    if (/election|candidate|ward|vote|ballot/.test(topic)) return 'election';
    if (/development|burlington|city|infrastructure|housing|quarry|factory|costco|stormwater/.test(topic)) return 'city';
    return 'city';
  };
  const topicTokens = item => {
    const tokens = new Set([topicFor(item)]);
    const kind = String(item?.kind || '').toLowerCase();
    if (['original','explainer','feature'].includes(kind)) tokens.add('originals');
    if (/history|explainer/.test(`${item?.topic || ''} ${item?.label || ''}`.toLowerCase())) tokens.add('history');
    const subjectText = (item?.subjects || []).join(' ').toLowerCase();
    if (/traffic|road|transit|transport/.test(subjectText)) tokens.add('roads');
    if (/school|education|student/.test(subjectText)) tokens.add('schools');
    if (/food|restaurant|event|festival|business/.test(subjectText)) tokens.add('food');
    if (/sport/.test(subjectText)) tokens.add('sports');
    if (/candidate|election|ward|vote|ballot/.test(subjectText)) tokens.add('election');
    return [...tokens].join(' ');
  };
  const timestamp = item => item?.publishedAt || item?.datePublished || item?.published || item?.date || item?.activeFrom || '';
  const calendarDay = /^\d{4}-\d{2}-\d{2}$/;
  const torontoDay = new Intl.DateTimeFormat('en-CA', {timeZone:TORONTO_TZ, year:'numeric', month:'2-digit', day:'2-digit'});
  const dateLabel = value => {
    // Date-only records name a local calendar day. UTC midnight would display a day early in Toronto.
    const time = Date.parse(calendarDay.test(value) ? value + 'T12:00:00Z' : value);
    if (!Number.isFinite(time)) return 'Recent';
    const now = Date.now();
    const dayOf = torontoDay.format;
    if (dayOf(time) === dayOf(now)) {
      if (calendarDay.test(value)) return 'Today';
      const hours = Math.max(0, Math.floor((now - time) / 3600000));
      return hours < 1 ? 'Just now' : `${hours} hour${hours === 1 ? '' : 's'} ago`;
    }
    if (dayOf(time) === dayOf(now - 86400000)) return 'Yesterday';
    return new Intl.DateTimeFormat('en-CA',{timeZone:TORONTO_TZ,month:'short',day:'numeric'}).format(new Date(time));
  };
  const gatesPass = item => {
    const gates = item?.gates;
    if (!gates) return true;
    return ['evidence','burlington','imageRights','duplicate'].every(key => gates[key] === 'passed');
  };
  const eligible = item => !item?.archiveHidden && gatesPass(item) &&
    [item?.activeFrom, timestamp(item)].every(value => !value || (calendarDay.test(value)
      ? value <= torontoDay.format(Date.now()) : Date.parse(value) <= Date.now()));
  const isOwnedStory = item => {
    const raw = String(item?.url || item?.path || '');
    return ["/development/2076-old-lakeshore-road/", "/taxes/2027/"].includes(raw) || /^(\/?stories\/|\/?articles\/)/.test(raw) || raw.startsWith(location.origin);
  };
  const mergedItem = (item, overrides) => ({...item,...(overrides?.[String(item?.id || '')] || {})});

  function renderStory(item) {
    const path = publicPath(item.url || item.path);
    if (!path) return null;
    const card = document.createElement('a');
    const isBreaking = String(item.status || '').toLowerCase() === 'breaking';
    card.className = `news-card${isBreaking ? ' news-card-breaking' : ''}`;
    card.href = path;
    if (item.id) card.dataset.storyId = item.id;
    card.dataset.topic = topicTokens(item);
    card.dataset.keywords = [...(item.subjects || []), item.keywords || ''].join(' ');
    if (item.coverage) card.dataset.coverage = item.coverage;
    else card.dataset.published = timestamp(item);
    const date = item.coverageLabel || dateLabel(timestamp(item));
    const label = item.label || item.tag || (topicFor(item) === 'public-safety' ? 'Public safety' : 'Burlington');
    const image = normalizeImage(item.image);
    const media = image ? `<div class="news-card-media" data-card-media><img data-card-image src="${esc(image)}" alt="${esc(item.alt || '')}" loading="lazy" decoding="async"></div>` : '';
    card.innerHTML = `${media}<div class="news-card-copy"><small>${esc(label)} · ${esc(date)}</small><strong>${esc(item.headline)}</strong>${item.deck ? `<p>${esc(item.deck)}</p>` : ''}</div>`;
    card.querySelector('img[data-card-image]')?.addEventListener('error', event => {
      event.currentTarget.parentElement.remove();
      card.classList.add('news-card-text-only');
    });
    return card;
  }

  async function loadJson(url) {
    const response = await fetch(url, {cache:'no-store'});
    if (!response.ok) throw new Error(`${response.status} ${url}`);
    return response.json();
  }

  async function hydrateArchive() {
    try {
      const [catalogResult, overridesResult, breakingResult, autoResult, indexResult, historyResult] = await Promise.allSettled([
        loadJson('/data/story-catalog.json'),
        loadJson('/data/story-overrides.json'),
        loadJson('/data/breaking-archive.json'),
        loadJson('/data/auto-published.json'),
        loadJson('/stories/search-index.json'),
        window.BurlingtonSearch?.loadEditions?.() ?? loadJson('/news/editions.json')
      ]);
      const catalog = catalogResult.status === 'fulfilled' ? catalogResult.value : {items:[]};
      const overrides = overridesResult.status === 'fulfilled' ? overridesResult.value : {};
      const breaking = breakingResult.status === 'fulfilled' ? breakingResult.value : {items:[]};
      const auto = autoResult.status === 'fulfilled' ? autoResult.value : {items:[]};
      const merged = new Map();

      // Keep a feed's decision to withhold a story across every source, including the search index.
      const blocked = new Set();
      const allow = (item, path) => {
        if (!path) return false;
        if (!eligible(item)) blocked.add(path);
        return !blocked.has(path);
      };
      (catalog.items || []).forEach(raw => {
        if (!isOwnedStory(raw)) return;
        const item = mergedItem(raw, overrides);
        const path = publicPath(item.url || item.path);
        if (allow(raw, path) && allow(item, path) && item.headline) merged.set(path, item);
      });

      (auto.items || []).forEach(item => {
        const path = publicPath(item?.path);
        if (!allow(item, path) || !item.headline || merged.has(path)) return;
        merged.set(path, {
          ...item,
          id: `auto-${path}`,
          url: path,
          label: item.tag || 'Local update',
          topic: item.tag || 'city',
          subjects: [item.tag || 'city',item.visual || ''],
          kind: 'brief'
        });
      });

      (breaking.items || []).forEach(item => {
        const path = publicPath(item?.url);
        if (!allow(item, path) || !item.headline) return;
        merged.set(path, {...(merged.get(path) || {}),...item,url:path});
      });

      // Some canonical stories predate the feeds. Only add them when all gating data is available.
      const feedsReady = [catalogResult, overridesResult, breakingResult, autoResult].every(result => result.status === 'fulfilled');
      if (Array.isArray(indexResult.value)) indexResult.value.forEach(item => {
        const path = item?.url;
        if (!/^\/stories\/[a-z0-9-]+\/$/.test(path) || !item.title || !allow(item, path)) return;
        const existing = merged.get(path);
        if (existing) {
          merged.set(path, {...existing, keywords: [item.title, item.keywords].join(' ')});
        } else if (feedsReady && item.date) {
          merged.set(path, {
            ...item, headline: item.title, label: item.section,
            topic: topicFor({label: item.section, subjects: [item.keywords]})
          });
        }
      });

      if (Array.isArray(historyResult.value)) historyResult.value.forEach(item => {
        if (!/^\/news\/20\d{2}\/[a-z0-9-]+\/$/.test(item?.url) || !item.headline || !item.coverageLabel ||
            !/^20\d{2}-\d{2}(-\d{2})?$/.test(item.coverage) || item.url.slice(6,10) !== item.coverage.slice(0,4) || !eligible(item)) return;
        merged.set(item.url, item);
      });
      blocked.forEach(path => merged.delete(path));
      const sortDate = item => Date.parse(item.coverage || timestamp(item)) || 0;
      const rows = [...merged.values()].sort((a, b) => sortDate(b) - sortDate(a));
      if (!rows.length) return;
      const fragment = document.createDocumentFragment();
      rows.forEach(item => {
        const card = renderStory(item);
        if (card) fragment.appendChild(card);
      });
      if (fragment.childNodes.length) {
        grid.replaceChildren(fragment);
        cards = [...grid.querySelectorAll('.news-card')];
        expanded = false;
      }
    } catch (_) {
      // The server-rendered six cards remain a complete, useful fallback.
    }
  }

  const params = new URLSearchParams(location.search);
  const requestedTopic = params.get('topic');
  const requestedYear = params.get('year');
  if (search && /^20[0-9]{2}$/.test(requestedYear)) search.value = requestedYear;
  if (select && requestedTopic && [...select.options].some(option => option.value === requestedTopic)) select.value = requestedTopic;

  const isMobile = () => matchMedia('(max-width:760px)').matches;
  const hay = card => `${card.dataset.topic || ''} ${card.dataset.keywords || ''} ${card.textContent || ''}`.toLowerCase();

  function ensureDistinctMedia(visible) {
    const used = new Set();
    visible.forEach(card => {
      const key = mediaKey(card.querySelector('img')?.getAttribute('src'));
      card.classList.toggle('news-card-text-only', !key || used.has(key));
      if (key) used.add(key);
    });
  }

  function filteredCards() {
    const query = (search?.value || '').trim().toLowerCase();
    const topic = select?.value || 'all';
    return cards.filter(card => {
      const matchesTopic = topic === 'all' || (card.dataset.topic || '').split(/\s+/).includes(topic);
      const year = (card.dataset.coverage || card.dataset.published || '').slice(0,4);
      const matchesQuery = /^20[0-9]{2}$/.test(query) ? year === query : !query || hay(card).includes(query);
      return matchesTopic && matchesQuery;
    });
  }

  function paint() {
    const matches = filteredCards();
    const heading = document.getElementById('latestTitle');
    if (heading) {
      const filtering = search?.value.trim() || (select && select.value !== 'all');
      document.querySelector('.originals')?.toggleAttribute('hidden', Boolean(filtering));
      heading.closest('.news-count')?.classList.toggle('is-filtered', Boolean(filtering));
      heading.textContent = filtering ? (matches.length === 1 ? '1 story' : matches.length + ' stories') : 'Latest';
    }
    const baseLimit = isMobile() ? INITIAL_MOBILE : INITIAL_DESKTOP;
    const limit = expanded ? Infinity : baseLimit;
    const allowed = new Set(matches.slice(0, limit));
    cards.forEach(card => { card.hidden = !allowed.has(card); });
    ensureDistinctMedia(matches.slice(0,DISTINCT_MEDIA_WINDOW));

    let empty = grid.querySelector('.news-empty');
    if (!matches.length) {
      if (!empty) {
        empty = document.createElement('p');
        empty.className = 'news-empty';
        empty.textContent = 'No Burlington News stories match that search yet.';
        grid.appendChild(empty);
      }
      empty.hidden = false;
    } else if (empty) empty.hidden = true;

    if (more) {
      const needsMore = matches.length > baseLimit;
      more.hidden = !needsMore;
      more.textContent = expanded ? 'Show less' : 'Show more';
      more.setAttribute('aria-expanded', String(expanded));
    }
  }

  search?.addEventListener('input', () => {
    if (requestedYear) {
      const url = new URL(location.href);
      if (url.searchParams.has('year')) {
        url.searchParams.delete('year');
        history.replaceState(null, '', url.pathname + url.search + url.hash);
      }
    }
    expanded = false;
    paint();
  });
  select?.addEventListener('change', () => {
    expanded = false;
    const value = select.value;
    const url = new URL(location.href);
    if (value === 'all') url.searchParams.delete('topic'); else url.searchParams.set('topic', value);
    history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    paint();
  });
  more?.addEventListener('click', () => { expanded = !expanded; paint(); });
  addEventListener('resize', paint, {passive:true});

  paint();
  hydrateArchive().finally(paint);
})();
