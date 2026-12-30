(() => {
  const grid = document.getElementById('newsGrid');
  const search = document.getElementById('newsFilter');
  const select = document.getElementById('newsTopic');
  const more = document.getElementById('showMore');
  if (!grid) return;

  const PAGE_SIZE = 6;
  const status = document.getElementById('newsStatus');
  const staticCards = [...grid.querySelectorAll('.news-card')];
  const TORONTO_TZ = 'America/Toronto';
  let expanded = false;
  let loading = true;
  let cards = [...staticCards];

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
    if (raw.startsWith('//') || raw.includes('\\')) return '';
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
    if (isFiction(item)) return 'fiction';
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
  const isFiction = item => [item.kind, item.type, item.section, item.label]
    .some(value => /\b(?:fiction|short\s*story)\b/i.test(value || ''));
  // A placement window or an edit is never a publication timestamp.
  const timestamp = item => item?.publishedAt || item?.datePublished || item?.published || item?.date || '';
  const calendarDay = /^\d{4}-\d{2}-\d{2}$/;
  const torontoDay = new Intl.DateTimeFormat('sv-SE', {timeZone:TORONTO_TZ, year:'numeric', month:'2-digit', day:'2-digit'});
  const displayDate = new Intl.DateTimeFormat('en-CA', {timeZone:TORONTO_TZ, year:'numeric', month:'short', day:'numeric'});
  const localDay = value => calendarDay.test(value) ? value : torontoDay.format(Date.parse(value));
  // A date-only record belongs to its Toronto day. Show it behind timed stories from that day.
  function newestFirst(a, b) {
    const x = a.dataset.published, y = b.dataset.published;
    if (!x || !y) {
      if (x || y) return x ? -1 : 1;
      return (b.dataset.coverage || '').localeCompare(a.dataset.coverage || '');
    }
    const dayOrder = localDay(y).localeCompare(localDay(x));
    if (dayOrder) return dayOrder;
    if (calendarDay.test(x) || calendarDay.test(y)) return Number(calendarDay.test(x)) - Number(calendarDay.test(y));
    return Date.parse(y) - Date.parse(x);
  }
  const dateLabel = value => displayDate.format(Date.parse(calendarDay.test(value) ? value + 'T12:00:00Z' : value));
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
    const published = timestamp(item);
    if (published && Number.isFinite(Date.parse(published))) card.dataset.published = published;
    else if (item.coverage && item.coverageLabel) card.dataset.coverage = item.coverage;
    else return null;
    const date = card.dataset.published
      ? `<time datetime="${esc(published)}">${esc(dateLabel(published))}</time>`
      : `Archive · ${esc(item.coverageLabel)}`;
    const label = item.label || item.tag || (topicFor(item) === 'public-safety' ? 'Public safety' : 'Burlington');
    const image = normalizeImage(item.thumbnail || item.image);
    const media = image ? `<div class="news-card-media" data-card-media><img data-card-image src="${esc(image)}" alt="${esc(item.alt || '')}" loading="lazy" decoding="async"></div>` : '';
    card.innerHTML = `${media}<div class="news-card-copy"><small>${esc(label)} · ${date}</small><strong>${esc(item.headline)}</strong>${item.deck ? `<p>${esc(item.deck)}</p>` : ''}</div>`;
    card.querySelector('img[data-card-image]')?.addEventListener('error', event => {
      event.currentTarget.parentElement.remove();
      card.classList.add('news-card-text-only');
    });
    return card;
  }

  async function loadJson(url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    try {
      const response = await fetch(url, {cache:'no-store', signal:controller.signal});
      if (!response.ok) throw new Error(`${response.status} ${url}`);
      const data = await response.json();
      const valid = url === '/data/story-overrides.json' ? data && typeof data === 'object' && !Array.isArray(data)
        : url.endsWith('index.json') || url.endsWith('editions.json') ? Array.isArray(data) : Array.isArray(data?.items);
      if (!valid) throw new Error('Invalid news feed');
      return data;
    } finally { clearTimeout(timer); }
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
      const partial = [catalogResult, overridesResult, breakingResult, autoResult, indexResult, historyResult]
        .some(result => result.status !== 'fulfilled') || !catalog.items.length || !historyResult.value?.length;
      if (status) status.hidden = !partial;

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
        const existing = merged.get(path);
        const publishedAt = timestamp(existing) || timestamp(item);
        merged.set(path, {...existing,...item,url:path,publishedAt});
      });

      // Some canonical stories predate the feeds. Only add them when all gating data is available.
      const feedsReady = [catalogResult, overridesResult, breakingResult, autoResult].every(result => result.status === 'fulfilled');
      if (Array.isArray(indexResult.value)) indexResult.value.forEach(item => {
        const path = item?.url;
        if (!/^\/stories\/[a-z0-9-]+\/$/.test(path) || !item.title || !allow(item, path)) return;
        const existing = merged.get(path);
        if (existing) {
          merged.set(path, {...existing, date: timestamp(existing) || item.date, section: item.section,
            keywords: [item.title, item.keywords].join(' ')});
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
      document.querySelectorAll('a.original-card').forEach(link => {
        if (blocked.has(link.pathname)) link.remove();
      });

      const ready = new Map();
      merged.forEach((item, path) => {
        const card = renderStory(item);
        if (card) ready.set(path, card);
      });
      // A failed or partially refreshed feed must not replace the initial news with older editions.
      if (partial) staticCards.forEach(card => {
        const path = publicPath(card.pathname);
        if (!blocked.has(path) && !ready.has(path) && eligible(card.dataset)) ready.set(path, card);
      });
      cards = [...ready.values()].sort(newestFirst);
      grid.replaceChildren(...cards);
    } catch (_) {
      if (status) status.hidden = false;
    }
  }

  const params = new URLSearchParams(location.search);
  const requestedTopic = params.get('topic');
  const requestedYear = /^20\d{2}$/.test(params.get('year')) ? params.get('year') : '';
  const incomingSearch = params.get('q') || params.get('search') || '';
  if (search && incomingSearch) search.value = incomingSearch;
  if (select && requestedTopic && [...select.options].some(option => option.value === requestedTopic)) select.value = requestedTopic;

  function updateLinks() {
    const url = new URL(location.href);
    if (status) status.querySelector('a').href = url.href;
    document.querySelectorAll('.news-years [data-year], #allYears').forEach(link => {
      const year = link.dataset.year;
      if (year) url.searchParams.set('year', year);
      else url.searchParams.delete('year');
      if (!year) link.hidden = !requestedYear;
      if (year === requestedYear) link.setAttribute('aria-current', 'true');
      link.href = url.pathname + url.search;
    });
  }

  function ensureDistinctMedia(visible) {
    const used = new Set();
    visible.forEach(card => {
      const key = mediaKey(card.querySelector('img')?.getAttribute('src'));
      card.classList.toggle('news-card-text-only', !key || used.has(key));
      if (key) used.add(key);
    });
  }

  function filteredCards(query, topic) {
    const yearQuery = /^20\d{2}$/.test(query);
    return cards.filter(card => {
      const topics = (card.dataset.topic || '').split(/\s+/);
      if (topic !== 'all' && !topics.includes(topic)) return false;
      if (topics.includes('fiction') && topic !== 'fiction' && !query) return false;
      const date = card.dataset.published ? localDay(card.dataset.published) : card.dataset.coverage || '';
      const year = date.slice(0,4);
      if (requestedYear && requestedYear !== year) return false;
      if (yearQuery) return query === year;
      return !query || [card.dataset.topic, card.dataset.keywords, card.textContent].join(' ').toLowerCase().includes(query);
    });
  }

  function paint() {
    const query = (search?.value || '').trim().toLowerCase();
    const topic = select?.value || 'all';
    const filtering = Boolean(query || requestedYear || topic !== 'all');
    const matches = filteredCards(query, topic);
    const heading = document.getElementById('latestTitle');
    if (heading) {
      document.querySelector('.originals')?.toggleAttribute('hidden', filtering || expanded);
      heading.closest('.news-count')?.classList.toggle('is-filtered', filtering);
      const count = matches.length === 1 ? '1 story' : matches.length + ' stories';
      heading.textContent = !filtering ? 'Latest' : loading ? 'Loading stories…' : requestedYear ? requestedYear + ' · ' + count : count;
    }
    const visible = expanded ? matches : matches.slice(0, PAGE_SIZE);
    const allowed = new Set(visible);
    cards.forEach(card => { card.hidden = !allowed.has(card); });
    ensureDistinctMedia(visible);
    grid.querySelectorAll('.news-divider, .news-empty').forEach(el => el.remove());
    const addDivider = (card, text) => {
      if (!card) return;
      const divider = document.createElement('h2');
      divider.className = 'news-divider';
      divider.textContent = text;
      card.before(divider);
    };
    if (!filtering && visible[0]?.dataset.published) {
      const leadDay = localDay(visible[0].dataset.published);
      addDivider(visible.find(card => card.dataset.published && localDay(card.dataset.published) < leadDay), 'Earlier stories');
    }
    // The historical catalogue documents coverage dates, not publication dates.
    if (visible[0]?.dataset.published) addDivider(visible.find(card => card.dataset.coverage), 'From the archive');

    if (!loading && !matches.length) {
      const empty = document.createElement('p');
      empty.className = 'news-empty';
      empty.textContent = status && !status.hidden ? 'No matches in the available stories.' : 'No stories found. Try another topic or year.';
      grid.appendChild(empty);
    }
    if (more) {
      more.hidden = matches.length <= PAGE_SIZE;
      more.textContent = expanded ? 'Show fewer stories' : 'Show more stories';
      more.setAttribute('aria-expanded', String(expanded));
    }
  }

  search?.addEventListener('input', () => {
    if (incomingSearch) {
      const url = new URL(location.href);
      url.searchParams.delete('q');
      url.searchParams.delete('search');
      history.replaceState(null, '', url.pathname + url.search + url.hash);
      updateLinks();
    }
    expanded = false;
    paint();
  });
  select?.addEventListener('change', () => {
    expanded = false;
    const value = select.value;
    const url = new URL(location.href);
    if (value === 'all') url.searchParams.delete('topic'); else url.searchParams.set('topic', value);
    history.replaceState(null, '', url.pathname + url.search + url.hash);
    updateLinks();
    paint();
  });
  more?.addEventListener('click', () => {
    expanded = !expanded;
    paint();
    const visible = grid.querySelectorAll('.news-card:not([hidden])');
    visible[expanded ? PAGE_SIZE : 0]?.focus();
  });

  updateLinks();
  staticCards.forEach(card => {
    if (!eligible(card.dataset)) card.remove();
  });
  cards = staticCards.filter(card => card.isConnected).sort(newestFirst);
  grid.replaceChildren(...cards);
  grid.setAttribute('aria-busy', 'true');
  paint();
  hydrateArchive().finally(() => {
    loading = false;
    grid.setAttribute('aria-busy', 'false');
    paint();
  });
})();
