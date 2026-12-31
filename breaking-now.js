(() => {
  const host = document.getElementById('breakingNow');
  if (!host) return;

  const BREAKING_MAX_AGE_MS = 3 * 60 * 60 * 1000;
  const LOCAL_UPDATE_MAX_AGE_MS = 36 * 60 * 60 * 1000;
  const esc = value => String(value || '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const displayHeadline = value => String(value || '').trim().replace(/\.+$/, '');

  // JSON fields are data. Only allow local paths and explicit secure web links.
  function feedUrl(raw, localOnly = false) {
    if (typeof raw !== 'string' || /[\u0000-\u001f\u007f\\]/.test(raw)) return '';
    const value = raw.trim();
    if (!value || value.startsWith('//')) return '';
    if (/^[a-z][a-z0-9+.-]*:/i.test(value) && !/^https?:\/\/[^/]/i.test(value)) return '';
    try {
      const target = new URL(value, location.href);
      if (target.username || target.password) return '';
      if (target.origin === location.origin && /^https?:$/.test(target.protocol)) {
        return target.pathname.startsWith('//') ? target.href : target.pathname + target.search + target.hash;
      }
      return !localOnly && /^https:\/\/[^/]/i.test(value) && target.protocol === 'https:' ? target.href : '';
    } catch (_) { return ''; }
  }

  function storyUrl(item) {
    return feedUrl(item?.storyUrl || item?.url);
  }

  function timestamp(item) {
    const candidates = [item?.contextTimestamp, item?.lastMeaningfulUpdate, item?.meaningfulUpdatedAt, item?.publishedAt, item?.datePublished];
    for (const value of candidates) {
      const parsed = new Date(value || 0).getTime();
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
    return 0;
  }

  function ageMs(item, breaking = false) {
    const now = Date.now();
    if ([item?.status, item?.eventStatus, item?.incidentStatus, item?.lifecycleStatus]
      .some(value => /^(expired|cancell?ed|withdrawn)$/i.test(String(value)))) return Infinity;
    if (item?.expiresAt && !(Date.parse(item.expiresAt) > now)) return Infinity;
    // A new context date can explain a related story, never renew an emergency.
    const source = item?.lastMeaningfulUpdate || item?.meaningfulUpdatedAt || item?.updatedAt || item?.publishedAt || item?.datePublished;
    if (breaking && !/[T ]\d\d:\d\d/.test(String(source))) return Infinity;
    const stamp = breaking ? Date.parse(source) : timestamp(item);
    return stamp && stamp <= now ? now - stamp : Infinity;
  }

  function hasMeaningfulUpdate(item) {
    const published = new Date(item?.publishedAt || item?.datePublished || 0).getTime();
    const updated = new Date(item?.lastMeaningfulUpdate || item?.meaningfulUpdatedAt || 0).getTime();
    return Number.isFinite(published) && Number.isFinite(updated) && updated > published + (5 * 60 * 1000);
  }

  function editorialFamily(item) {
    const value = `${item?.editorialFamily || ''} ${item?.kind || ''} ${item?.label || ''} ${item?.category || ''} ${item?.topic || ''}`.toLowerCase();
    if (/home rules|permit|parking|bylaw|service/.test(value)) return 'service';
    if (/public safety|police|crime|shooting|fire/.test(value)) return 'public-safety';
    if (/traffic|transport|road|qew|collision/.test(value)) return 'traffic';
    if (/history|mystery|heritage/.test(value)) return 'history';
    if (/development|construction|housing/.test(value)) return 'development';
    if (/food|restaurant|drink/.test(value)) return 'food';
    if (/sport/.test(value)) return 'sports';
    if (/event|festival/.test(value)) return 'events';
    if (/school|education/.test(value)) return 'schools';
    if (/election|council|politic/.test(value)) return 'civic';
    return String(item?.category || item?.topic || item?.label || item?.id || 'other').toLowerCase();
  }

  function contextScore(item) {
    if (item?.localUpdateEligible === false) return 0;
    if (item?.anniversaryMatch || item?.localUpdateReason === 'anniversary') return 5;
    if (item?.localUpdateReason || item?.contextSignal || item?.relatedCurrentEvent) return 5;
    if (hasMeaningfulUpdate(item)) return 4;
    const source = String(item?.sourceName || '').trim().toLowerCase();
    if (source === 'burlington news') return 0;
    return source ? 3 : 0;
  }

  function localRank(item) {
    return Number(item?.localUpdateScore || 0) + contextScore(item) * 0.75;
  }

  function pickDiverse(items, limit = 2) {
    const picked = [];
    const families = new Set();
    for (const item of items) {
      const family = editorialFamily(item);
      if (families.has(family)) continue;
      picked.push(item);
      families.add(family);
      if (picked.length >= limit) break;
    }
    return picked;
  }

  function timeLabel(item, multiple) {
    const stamp = timestamp(item);
    if (!stamp) return '';
    const parsed = new Date(stamp);
    const time = new Intl.DateTimeFormat('en-CA', {
      hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'America/Toronto'
    }).format(parsed).replace(/\s/g, ' ').toUpperCase();
    const dateKey = value => new Intl.DateTimeFormat('en-CA', {
      year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'America/Toronto'
    }).format(value);
    const now = new Date();
    const today = dateKey(now);
    const yesterdayDate = new Date(now.getTime() - (24 * 60 * 60 * 1000));
    const yesterday = dateKey(yesterdayDate);
    const itemDay = dateKey(parsed);
    if (isResolved(item)) {
      const published = new Date(item?.publishedAt || item?.datePublished || stamp);
      const publishedDay = dateKey(published);
      const resolvedContext = publishedDay === today
        ? 'TODAY'
        : publishedDay === yesterday
          ? 'YESTERDAY'
          : new Intl.DateTimeFormat('en-CA', {month:'short', day:'numeric', timeZone:'America/Toronto'}).format(published).toUpperCase();
      return `RESOLVED ${resolvedContext}`;
    }
    const dateContext = itemDay === today
      ? time
      : itemDay === yesterday
        ? `YESTERDAY ${time}`
        : `${new Intl.DateTimeFormat('en-CA', {month:'short', day:'numeric', timeZone:'America/Toronto'}).format(parsed).toUpperCase()}, ${time}`;
    if (multiple) return `LATEST ${dateContext}`;
    if (item?.contextTimestamp && !hasMeaningfulUpdate(item)) return `RELEVANT ${dateContext}`;
    return `${hasMeaningfulUpdate(item) ? 'UPDATED' : 'POSTED'} ${dateContext}`;
  }

  function isResolved(item) {
    return item?.resolved === true || item?.isResolved === true || item?.active === false || item?.isActive === false ||
      [item?.lifecycleStatus, item?.status, item?.incidentStatus, item?.eventStatus].some(value =>
        /^(resolved|complete|completed|ended|inactive|reopened|restored)$/i.test(String(value))
      );
  }

  function unique(items) {
    const seen = new Set();
    return items.filter(item => {
      const key = item?.id || storyUrl(item) || item?.headline;
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function hide() {
    host.hidden = true;
    host.classList.add('is-empty');
    host.setAttribute('aria-hidden', 'true');
    host.innerHTML = '';
  }

  function render(doc, archive) {
    const liveItems = unique([
      ...(Array.isArray(doc?.lifecycleUpdates) ? doc.lifecycleUpdates : []),
      ...(Array.isArray(doc?.items) ? doc.items : [])
    ]).filter(item => item?.headline && storyUrl(item));

    const breaking = doc?.mode === 'breaking'
      ? liveItems
          .filter(item => !isResolved(item))
          .filter(item => ageMs(item, true) <= BREAKING_MAX_AGE_MS)
          .sort((a, b) => timestamp(b) - timestamp(a))
      : [];

    const isBreaking = breaking.length > 0;
    const archiveItems = Array.isArray(archive?.items) ? archive.items : [];
    const local = unique([...liveItems, ...archiveItems])
      .filter(item => item?.headline && storyUrl(item) && item.localUpdateEligible !== false)
      .sort((a, b) => timestamp(b) - timestamp(a));
    const freshLocal = local.filter(item => ageMs(item) <= LOCAL_UPDATE_MAX_AGE_MS);
    const visible = isBreaking
      ? pickDiverse(breaking, 2)
      : freshLocal.slice(0, 1);

    if (!visible.length) {
      hide();
      return;
    }

    const freshest = visible[0];
    const label = isBreaking ? 'Breaking News' : 'Local Update';
    const stamp = timeLabel(freshest, visible.length > 1);

    host.hidden = false;
    host.classList.remove('is-empty');
    host.removeAttribute('aria-hidden');
    host.dataset.state = isBreaking ? 'breaking' : 'local-update';
    host.dataset.count = String(visible.length);
    host.dataset.selectionReason = isBreaking
      ? 'verified story published or meaningfully updated within three hours'
      : 'newest qualifying local update from the past 36 hours';

    host.innerHTML = `
      <div class="breaking-heading">
        <strong>${label}</strong>
        ${stamp ? `<span class="breaking-status">${esc(stamp)}</span>` : ''}
      </div>
      <div class="breaking-list" data-count="${visible.length}">
        ${visible.map(item => {
          const href = storyUrl(item);
          const headline = displayHeadline(item.shortHeadline || item.headline);
          return `<a class="breaking-row" href="${esc(href)}" data-breaking-score="${esc(item.breakingScore ?? '')}" data-local-update-score="${esc(item.localUpdateScore ?? '')}" data-context-score="${esc(contextScore(item))}"${/^https?:\/\//.test(href) ? ' target="_blank" rel="noopener"' : ''}><strong>${esc(headline)}</strong><span class="breaking-chevron" aria-hidden="true">›</span></a>`;
        }).join('')}
      </div>`;
  }

  async function fetchJson(url, timeoutMs = 2200) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {cache:'no-store', signal:controller.signal});
      if (!response.ok) return {};
      return await response.json();
    } catch (_) {
      return {};
    } finally {
      clearTimeout(timer);
    }
  }

  async function load() {
    const [live, archive] = await Promise.all([
      fetchJson('/data/breaking-now.json'),
      fetchJson('/data/breaking-archive.json')
    ]);
    render(live, archive);
  }

  load();
  setInterval(load, 60 * 1000);
})();
