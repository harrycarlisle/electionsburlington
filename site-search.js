(() => {
  const esc = value => String(value || '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const normalize = value => String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
  const INNER_PLACEHOLDER = 'Search anything...';
  const MIN_CHARS = 2;
  const HOME_PROMPTS = [
    'Search “Date night”',
    'Search “This weekend”',
    'Search “Best food”',
    'Search “Best tacos”',
    'Search “I’m bored”'
  ];
  const DRAWER_PROMPTS = [
    'Search “Best food”',
    'Search “This weekend”',
    'Search “What to do”',
    'Search “Next event”',
    'Search “Election”',
    'Search “Road closures”',
    'Search “Schools”',
    'Search “Crime”',
    'Search “Things to do”'
  ];
  // Utility destinations stay instant. Story records come from the sitemap build.
  const index = [
    ...['2024','2025','2026'].map(year => ({
      title:'Burlington in ' + year, url:'/news/' + year + '/', section:'News', keywords:'stories archive ' + year
    })),
    {title:'Explore Burlington',url:'/explore/',section:'Explore',keywords:'this weekend bored passport calendar places free farmers market date night things to do'},
    {title:'Search the events calendar',url:'/explore/?view=all',section:'Explore',keywords:'events this month tomorrow music family shows library concerts skating festival market today'},
    {title:'Burlington neighbourhoods',url:'/neighbourhoods/',section:'Neighbourhoods',keywords:'planning map street construction'},
    {title:'Aldershot neighbourhood guide',url:'/neighbourhoods/aldershot/',section:'Neighbourhoods',keywords:'Plains Road King Road station district'},
    {title:'Downtown Burlington neighbourhood guide',url:'/neighbourhoods/downtown/',section:'Neighbourhoods',keywords:'Lakeshore waterfront downtown guide'},
    {title:'Burlington food passport',url:'/food-passport/',section:'Food',keywords:'best food tacos burger sandwich banh mi coffee restaurants passport'},
    {title:'Burlington 2026 Election Guide',url:'/elections/',section:'Election',keywords:'vote mayor candidates ward ballot'},
    {title:'Burlington sports',url:'/sports/',section:'Sports',keywords:'soccer hockey lacrosse ultimate ringette golf'},
    {title:'Daily Burlington crossword',url:'/games/crossword/',section:'Puzzles',keywords:'mini Hamilton Toronto crossword word game puzzle daily'},
    {title:'Crossword archive',url:'/games/crossword/archive/',section:'Puzzles',keywords:'past puzzles monthly crossword'},
    {title:'How much more would you pay under Burlington’s 2027 budget?',url:'/taxes/2027/',section:'Taxes',keywords:'property tax calculator assessed value forecast'},
    {title:'Is the tower at 2076 Old Lakeshore Road 23 storeys or 25?',url:'/development/2076-old-lakeshore-road/',section:'Development',keywords:'hotel shoreline waterfront trail tribunal'},
    {title:'Puzzles about Burlington',url:'/games/',section:'Puzzles',keywords:'quiz puzzle trivia swipe games'},
    {title:'Give feedback',url:'/feedback/',section:'About',keywords:'correction error accessibility feedback'},
    {title:'Work with Burlington News',url:'/work-with-us/',section:'About',keywords:'partner sponsor expertise pitch advertising story tip source community work with us'},
    {title:'Live Burlington traffic cameras',url:'/traffic/',section:'Traffic',keywords:'qew skyway traffic camera commute brant guelph walkers appleby burloak'},
    {title:'Compare the 2026 mayoral candidates',url:'/elections/compare/',section:'Election',keywords:'mayor compare taxes housing development traffic meed ward kearns nisan'},
    {title:'What ward am I in?',url:'/elections/ward/',section:'Election',keywords:'ward map finder councillor trustee ballot'},
    {title:'Burlington GO to Union',url:'/go/burlington-to-union/',section:'GO',keywords:'go train union lakeshore west next train delay'},
    {title:'Which GO station should I use?',url:'/go/which-station/',section:'GO',keywords:'aldershot burlington appleby parking transit'},
    {title:'What is being built in Burlington?',url:'/development/',section:'Development',keywords:'data centre 1200 king millcroft old lakeshore mtsa'},
    {title:'Why did my Burlington tax bill change?',url:'/taxes/',section:'Taxes',keywords:'property tax city region education 2026'},
    {title:'Can I park here tonight?',url:'/parking/',section:'Parking',keywords:'overnight downtown snow event exemption'},
    {title:'Can I swim at Burlington Beach today?',url:'/beach/',section:'Beach',keywords:'beachway brant street swim e coli sample'},
    {title:'Things to do this weekend',url:'/explore/weekend/',section:'Explore',keywords:'weekend events ribfest market date night'},
    {title:'Food in this weekend’s Burlington plan',url:'/explore/weekend/?plan=1#eat',section:'Explore',keywords:'restaurants food dinner tonight where to eat weekend plan'}
  ];
  const homeSuggested = ['I’m bored','Best tacos','This weekend','Things to do'];
  const innerSuggested = ['Skyway','Events','Food','Election'];

  function isHomepage() {
    const path = location.pathname.replace(/index\.html$/, '').replace(/\/+$/, '') || '/';
    return path === '/';
  }

  function intentHref(query) {
    const q = normalize(query);
    if (!q) return '';
    if (/^(i m bored|im bored|bored)$/.test(q)) return '/explore/#bored';
    if (/^(this weekend|things to do|what s happening|whats happening|date night|free things to do|what to do|next event)$/.test(q)) return '/explore/weekend/';
    if (/^(where to eat|dinner tonight|food this weekend)$/.test(q)) return '/explore/weekend/?plan=1#eat';
    if (/^(best tacos|best food|food passport)$/.test(q)) return '/food-passport/';
    if (/^(election|elections|mayor|compare candidates)$/.test(q)) return '/elections/compare/';
    if (/^(ward|what ward)$/.test(q)) return '/elections/ward/';
    if (/^(go|next train|union)$/.test(q)) return '/go/burlington-to-union/';
    if (/^(road closures|traffic|qew)$/.test(q)) return '/traffic/?destination=toronto';
    if (/^(parking|overnight parking)$/.test(q)) return '/parking/';
    if (/^(beach|swim)$/.test(q)) return '/beach/';
    if (/^(tax|taxes|property tax)$/.test(q)) return '/taxes/';
    if (/^(daily crossword|crossword|mini crossword)$/.test(q)) return '/games/crossword/';
    if (/^(2027 taxes|2027 budget|tax calculator|budget)$/.test(q)) return '/taxes/2027/';
    if (/^(free skating|free skates|free indoor skating)$/.test(q)) return '/explore/?view=all&q=skat&free=1';
    if (/^skating today$/.test(q)) return '/explore/?view=today&q=skat';
    if (/^(events|calendar|upcoming events)$/.test(q)) return '/explore/?view=all';
    if (/^(events today|today|tonight)$/.test(q)) return '/explore/?view=today';
    if (/^(events tomorrow|tomorrow)$/.test(q)) return '/explore/?view=tomorrow';
    if (/^(development|being built)$/.test(q)) return '/development/';
    if (/^(schools|school)$/.test(q)) return '/stories/back-to-school-2026/';
    if (/^(crime)$/.test(q)) return '/stories/how-bad-is-burlington-crime/';
    return '';
  }

  // The same catalogue powers the News grid and the header. Load it once, on demand.
  let archiveRequest = null;
  let archiveReady = false;
  function loadEditions() {
    if (archiveRequest) return archiveRequest;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);
    archiveRequest = fetch('/news/editions.json', {signal:controller.signal, cache:'no-cache'})
      .then(response => {
        if (!response.ok) throw new Error('Edition catalogue unavailable');
        return response.json();
      }).then(rows => {
        const seen = new Set();
        if (!Array.isArray(rows) || !rows.length) throw new Error('Edition catalogue empty');
        for (const item of rows) {
          const match = /^\/news\/(20[0-9]{2})\/[a-z0-9-]+\/$/.exec(item?.url || '');
          if (!match || !item.headline || !item.coverageLabel || !item.coverage?.startsWith(match[1] + '-') ||
              !/^20[0-9]{2}-[0-9]{2}(-[0-9]{2})?$/.test(item.coverage) || seen.has(item.url)) {
            throw new Error('Invalid edition entry');
          }
          seen.add(item.url);
        }
        index.push(...rows.map(item => ({
          title:item.headline, url:item.url, section:item.label + ' · ' + item.coverageLabel,
          keywords:[item.keywords,item.deck].filter(Boolean).join(' '), coverage:item.coverage
        })));
        archiveReady = true;
        return rows;
      }).catch(() => {
        archiveRequest = null;
        return [];
      }).finally(() => window.clearTimeout(timer));
    return archiveRequest;
  }
  function loadStories() {
    return Promise.all([loadCurrent(),loadEditions()]).then(([ok]) => ok && archiveReady);
  }
  let storiesReady = false;
  let loading = null;
  function loadCurrent() {
    if (storiesReady) return Promise.resolve(true);
    if (loading) return loading;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);
    loading = fetch('/stories/search-index.json', {signal:controller.signal, cache:'no-cache'})
      .then(response => {
        if (!response.ok) throw new Error('Archive unavailable');
        return response.json();
      })
      .then(rows => {
        const seen = new Set();
        if (!Array.isArray(rows) || !rows.length) throw new Error('Missing stories');
        for (const item of rows) {
          if (!/^\/stories\/[a-z0-9_-]+\/$/i.test(item?.url) || !item.title || seen.has(item.url)
            || (item.date && !Number.isFinite(Date.parse(item.date + 'T00:00:00Z')))) {
            throw new Error('Invalid story index');
          }
          seen.add(item.url);
        }
        index.push(...rows);
        storiesReady = true;
        return true;
      })
      .catch(() => false)
      .finally(() => {
        window.clearTimeout(timer);
        loading = null;
      });
    return loading;
  }

  const stopWords = new Set('a an the in is it to for do can what why how at s of i you and burlington have are where when'.split(' '));
  const labels = new Intl.DateTimeFormat('en-CA', {year:'numeric',month:'short',day:'numeric',timeZone:'UTC'});
  function resultLabel(item) {
    if (!item.date) return item.section;
    return item.section + ' · ' + labels.format(new Date(item.date + 'T00:00:00Z'));
  }

  function ranked(query) {
    const phrase = normalize(query);
    if (!phrase) return [];
    const words = [...new Set(phrase.split(' '))];
    const keywords = words.filter(word => !stopWords.has(word));
    const terms = keywords.length ? keywords : words;
    const scores = index.map(item => {
      const title = normalize(item.title);
      const context = normalize(item.section + ' ' + item.keywords + ' ' + (item.date || '').slice(0,4));
      // Match complete words or prefixes, so “shed” won't match “finished”.
      let hits = 0;
      // Prefer current guides to older coverage for undated service questions.
      let score = item.coverage && !terms.includes(item.coverage.slice(0,4)) ? -12 : 0;
      for (const term of terms) {
        if ((' ' + title).includes(' ' + term)) score += 30;
        else if ((' ' + context).includes(' ' + term)) score += 10;
        else continue;
        hits++;
      }
      if (hits === terms.length) score += 100;
      if (/^20[0-9]{2}$/.test(phrase) && item.url === '/news/' + phrase + '/') score += 500;
      if (title === phrase) score += 1000;
      else if ((' ' + title).includes(' ' + phrase)) score += 50;
      return {item,score,hits};
    });
    const complete = scores.some(result => result.hits === terms.length);
    return scores.filter(result => complete ? result.hits === terms.length : result.hits > 0)
      .sort((a,b) => b.score - a.score).map(result => result.item);
  }

  function install(form, options={}) {
    if (!form || form.dataset.searchReady === 'true') return;
    const input = form.querySelector('input[type="search"], input');
    const popover = form.querySelector('.search-popover');
    const results = form.querySelector('.search-results');
    const suggestions = form.querySelector('.search-suggestions');
    if (!input || !popover || !results) return;
    form.dataset.searchReady = 'true';

    const homepage = options.homepage ?? isHomepage();
    const drawer = Boolean(options.drawer || form.hasAttribute('data-drawer-search'));
    const prompts = options.prompts || (drawer ? DRAWER_PROMPTS : HOME_PROMPTS);
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const rotating = options.rotate !== false && !reduceMotion;
    const placeholder = options.placeholder || (rotating ? prompts[0] : INNER_PLACEHOLDER);
    const chips = drawer ? [] : (homepage ? homeSuggested : innerSuggested);
    let promptIndex = 0;
    let timer = 0;
    let fading = false;
    let overlay = form.querySelector('.search-prompt-fade');

    input.placeholder = placeholder;
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('aria-autocomplete', 'list');
    form.classList.toggle('is-home-search', homepage && !drawer);
    form.classList.toggle('is-inner-search', !homepage || drawer);
    form.classList.toggle('is-drawer-search', drawer);
    if (suggestions) {
      suggestions.hidden = !chips.length;
      suggestions.innerHTML = chips.map(term => `<button type="button" data-search="${esc(term)}">${esc(term)}</button>`).join('');
    }

    if (rotating) {
      if (!overlay) {
        overlay = document.createElement('span');
        overlay.className = 'search-prompt-fade';
        overlay.setAttribute('aria-hidden', 'true');
        form.insertBefore(overlay, form.querySelector('svg'));
      }
      overlay.textContent = prompts[0];
      input.placeholder = '';
      input.setAttribute('aria-label', 'Search Burlington News');
    } else if (overlay) {
      overlay.remove();
      overlay = null;
    }

    function currentPrompt() {
      return prompts[promptIndex % prompts.length];
    }

    function showOverlay() {
      if (!overlay) return;
      overlay.hidden = false;
      overlay.classList.toggle('is-hidden', false);
      input.placeholder = '';
    }

    function hideOverlay() {
      if (!overlay) return;
      overlay.classList.add('is-hidden');
      overlay.hidden = true;
    }

    function canRotate() {
      return rotating && document.activeElement !== input && !input.value && !fading;
    }

    function applyPrompt(text, animate) {
      if (!overlay) {
        input.placeholder = text;
        return;
      }
      if (!animate || reduceMotion) {
        overlay.textContent = text;
        if (canRotate() || overlay.hidden === false) showOverlay();
        return;
      }
      fading = true;
      overlay.classList.add('is-hidden');
      window.setTimeout(() => {
        overlay.textContent = text;
        if (document.activeElement !== input && !input.value) {
          overlay.hidden = false;
          overlay.classList.remove('is-hidden');
        }
        fading = false;
      }, 280);
    }

    function rotate() {
      if (!canRotate()) return;
      promptIndex += 1;
      applyPrompt(currentPrompt(), true);
    }

    function startRotation() {
      if (!rotating || timer) return;
      timer = window.setInterval(rotate, 5000);
    }

    function stopRotation() {
      if (!timer) return;
      window.clearInterval(timer);
      timer = 0;
    }

    let revision = 0;
    function hideResults() {
      revision++;
      results.innerHTML = '';
      popover.hidden = true;
      input.setAttribute('aria-expanded', 'false');
    }

    async function render(query, submit = false) {
      const q = String(query || '').trim();
      if (q.length < MIN_CHARS) {
        hideResults();
        return;
      }
      const current = ++revision;
      const intent = intentHref(q);
      if (submit && intent) {
        location.href = intent;
        return;
      }
      popover.hidden = false;
      input.setAttribute('aria-expanded','true');
      if (!storiesReady || !archiveReady) {
        results.innerHTML = '<p role="status">Searching stories…</p>';
        await loadStories();
        // Ignore a superseded query, a cleared input or a dismissed menu.
        if (current !== revision || input.value.trim() !== q || popover.hidden) return;
      }
      const matches = ranked(q);
      // Tapping the first result and pressing Enter should agree.
      const direct = matches.find(item => item.url === intent);
      const list = intent ? [direct || {title:'Open this search',url:intent,section:'Go'},
        ...matches.filter(item => item !== direct)] : matches;
      const fallback = '<a href="/news/"><span>Story search unavailable</span><strong>Browse the news archive</strong></a>';
      results.innerHTML = list.slice(0,7).map(item => `<a role="option" href="${esc(item.url)}"><span>${esc(resultLabel(item))}</span><strong>${esc(item.title)}</strong></a>`).join('')
        + (!storiesReady || !archiveReady ? fallback : !list.length ? '<p>No exact match. Try “Skyway,” “events” or “food.”</p>' : '');
      if (submit && storiesReady && archiveReady && list.length) location.href = list[0].url;
    }

    suggestions?.addEventListener('click', event => {
      const button = event.target.closest('[data-search]');
      if (!button) return;
      const term = button.dataset.search;
      if (intentHref(term)) {
        location.href = intentHref(term);
        return;
      }
      input.value = term;
      hideOverlay();
      render(input.value);
    });
    function onFocus() {
      loadStories();
      stopRotation();
      hideOverlay();
      if (!input.value) input.placeholder = rotating ? currentPrompt() : INNER_PLACEHOLDER;
      if (input.value.trim().length >= MIN_CHARS) render(input.value);
      else hideResults();
    }
    input.addEventListener('focus', onFocus);
    input.addEventListener('input', () => {
      stopRotation();
      hideOverlay();
      if (input.value) input.placeholder = INNER_PLACEHOLDER;
      render(input.value);
    });
    input.addEventListener('blur', () => {
      if (input.value) return;
      hideResults();
      if (rotating) {
        input.placeholder = '';
        applyPrompt(currentPrompt(), false);
        startRotation();
      } else {
        input.placeholder = INNER_PLACEHOLDER;
      }
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      const query = input.value.trim();
      if (query.length < MIN_CHARS) {
        hideResults();
        return;
      }
      render(query, true);
    });
    document.addEventListener('click', event => {
      if (!form.contains(event.target)) hideResults();
    });

    if (document.activeElement === input) onFocus();
    else if (rotating) startRotation();
    if (new URLSearchParams(location.search).get('search') === '1') {
      requestAnimationFrame(() => { input.focus(); });
    }
  }

  window.BurlingtonSearch = { install, ranked, index, loadStories, loadEditions, intentHref, HOME_PROMPTS, DRAWER_PROMPTS, INNER_PLACEHOLDER, MIN_CHARS };
})();
