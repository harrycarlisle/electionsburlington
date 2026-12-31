(() => {
  const root = document.documentElement;
  const storageKey = 'burlington-news-theme';
  const path = location.pathname;
  const isHome = () => {
    const clean = path.replace(/index\.html$/, '').replace(/\/+$/, '') || '/';
    return clean === '/';
  };
  const isArticle = () => /\/(articles|stories)\//.test(path);
  const isElectionGuide = () => /elections/.test(path) || /election-guide\.html$/.test(path);
  const isElectionPage = () => isElectionGuide() || /(head-to-head|ballot|ward|promises|elections-for-beginners)\.html$/.test(path);

  function preferredTheme() {
    if (window.BurlingtonTheme) {
      return window.BurlingtonTheme.apply(window.BurlingtonTheme.savedMode(), false);
    }
    try {
      const saved = localStorage.getItem(storageKey) || localStorage.getItem('burlington-election-theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch (_) {}
    return 'light';
  }

  function themeIcon(theme) {
    return theme === 'dark'
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.8A8.7 8.7 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  }

  function setTheme(theme, persist = true) {
    if (window.BurlingtonTheme) {
      const mode = theme === 'auto' ? 'auto' : (theme === 'dark' ? 'dark' : 'light');
      const appearance = window.BurlingtonTheme.apply(mode, persist);
      document.querySelectorAll('[data-theme-toggle]').forEach(button => {
        const target = appearance === 'dark' ? 'light' : 'dark';
        const label = target === 'dark' ? 'Dark mode' : 'Light mode';
        button.innerHTML = themeIcon(appearance);
        button.setAttribute('aria-label', label);
        button.setAttribute('title', label);
      });
      return appearance;
    }
    const next = theme === 'dark' ? 'dark' : 'light';
    root.dataset.theme = next;
    root.style.colorScheme = next;
    document.querySelectorAll('[data-theme-toggle]').forEach(button => {
      const target = next === 'dark' ? 'light' : 'dark';
      const label = target === 'dark' ? 'Dark mode' : 'Light mode';
      button.innerHTML = themeIcon(next);
      button.setAttribute('aria-label', label);
      button.setAttribute('title', label);
    });
    if (persist) try { localStorage.setItem(storageKey, next); } catch (_) {}
    return next;
  }

  function ensureStyle(href, key) {
    const existing = document.querySelector(`link[data-style="${key}"]`);
    if (existing) {
      if (existing.getAttribute('href') !== href) existing.href = href;
      return;
    }
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.dataset.style = key;
    document.head.appendChild(link);
  }

  function ensureScript(src, key) {
    const base = src.split('?')[0];
    const existing = document.querySelector(`script[data-feature="${key}"], script[src*="${base}"]`);
    if (existing) return existing;
    const script = document.createElement('script');
    script.src = src;
    script.async = false;
    script.dataset.feature = key;
    document.head.appendChild(script);
    return script;
  }

  function ensureStyles() {
    ensureStyle('/site-bundle.css?v=20261230mark1', 'site-bundle');
    ensureStyle('/site-shell.css?v=20261227p1', 'site-shell');
    ensureStyle('/publication-polish.css?v=20260826hu', 'publication-polish');
    ensureStyle('/product-pass.css?v=20260826hu', 'product-pass');
    if (isArticle()) ensureStyle('/article-modern.css?v=20261227p4', 'article-modern');
    if (isElectionGuide()) ensureStyle('/elections-guide.css?v=20260826f', 'elections-guide');
    ensureStyle('/type-system.css?v=20260826a', 'type-system');
    ensureStyle('/site-header.css?v=20261230hint1', 'site-header');
    ensureStyle('/desktop-system.css?v=20260826hu', 'desktop-system');
  }

  function ensureUtilityBar() {
    document.querySelector('.publication-utility')?.remove();
    const label = document.querySelector('h1')?.previousElementSibling;
    if (label?.matches('.news-kicker,.page-kicker,.weekend-kicker,.feedback-kicker,.food-kicker,.authority-kicker,.article-kicker,.kicker') &&
        !label.querySelector('a,button,time') && !/short story|opinion|sponsored|election|advertis/i.test(label.textContent)) label.hidden = true;
  }

  const BRAND_ICON = '/assets/brand/favicon-32x32.png?v=20260830logo1';
  const BRAND_TOUCH = '/assets/brand/apple-touch-icon.png?v=20260830logo1';
  const BRAND_MARK = '/assets/optimized/bn-logo-transparent.webp';

  function brandMarkup() {
    return `<img class="news-brand-logo" src="${BRAND_MARK}" alt="">`;
  }

  function ensureHeadLink(rel, href, attrs) {
    let node = document.querySelector(`link[rel="${rel}"]${attrs?.sizes ? `[sizes="${attrs.sizes}"]` : ''}`);
    if (!node) {
      node = document.createElement('link');
      node.rel = rel;
      document.head.appendChild(node);
    }
    node.href = href;
    Object.entries(attrs || {}).forEach(([key, value]) => node.setAttribute(key, value));
    return node;
  }

  function applyBrand() {
    document.querySelectorAll('.header .brand, .site-header .brand').forEach(brand => {
      brand.className = 'brand news-brand brand-mark-only';
      if (brand.querySelector('img.news-brand-logo')?.getAttribute('src') !== BRAND_MARK) {
        brand.innerHTML = brandMarkup();
      }
      brand.setAttribute('href', '/');
      brand.setAttribute('aria-label', 'Burlington News home');
      brand.removeAttribute('tabindex');
    });
    ensureHeadLink('icon', BRAND_ICON, { type: 'image/png', sizes: '32x32' });
    ensureHeadLink('icon', '/assets/brand/favicon-16x16.png?v=20260830logo1', { type: 'image/png', sizes: '16x16' });
    ensureHeadLink('shortcut icon', BRAND_ICON);
    ensureHeadLink('apple-touch-icon', BRAND_TOUCH);
    ensureHeadLink('manifest', '/site.webmanifest?v=20260830logo1');
    let theme = document.querySelector('meta[name="theme-color"]');
    if (!theme) {
      theme = document.createElement('meta');
      theme.name = 'theme-color';
      document.head.appendChild(theme);
    }
    theme.content = '#071b35';
  }

  function addSeo() {
    if (isHome()) document.title = 'Burlington News | Local news, events and neighbourhood guides';
    const description = document.querySelector('meta[name="description"]');
    if (isHome() && description) description.content = 'Independent Burlington, Ontario news, things to do, food, sports, local discoveries and neighbourhood guides.';
    if (!document.querySelector('link[rel="canonical"]')) {
      const canonical = document.createElement('link');
      canonical.rel = 'canonical';
      canonical.href = `https://burlingtonnews.ca${location.pathname === '/' ? '/' : location.pathname}`;
      document.head.appendChild(canonical);
    }
    const canonical = document.querySelector('link[rel="canonical"]')?.href || location.href;
    const metas = [
      ['og:type', document.querySelector('meta[property="og:type"]')?.content === 'article' || isArticle() || /^\/news\/\d{4}\/[^/]+\//.test(path) ? 'article' : 'website'],
      ['og:site_name', 'Burlington News'],
      ['og:locale', 'en_CA'],
      ['og:title', document.title || 'Burlington News'],
      ['og:description', description?.content || 'Independent Burlington, Ontario civic news and election explainers.'],
      ['og:url', canonical],
      ['twitter:card', 'summary_large_image']
    ];
    metas.forEach(([key, value]) => {
      let meta = document.querySelector(`meta[property="${key}"],meta[name="${key}"]`);
      if (!meta) {
        meta = document.createElement('meta');
        if (key.startsWith('twitter:')) meta.name = key;
        else meta.setAttribute('property', key);
        document.head.appendChild(meta);
      }
      meta.content = value;
    });
    if (!document.querySelector('meta[property="og:image"]')) {
      const meta = document.createElement('meta');
      meta.setAttribute('property', 'og:image');
      meta.content = 'https://burlingtonnews.ca/assets/editorial/home-share.webp';
      document.head.appendChild(meta);
    }
    if (!isArticle()) {
      document.getElementById('siteStructuredData')?.remove();
      const ld = document.createElement('script');
      ld.id = 'siteStructuredData';
      ld.type = 'application/ld+json';
      ld.textContent = JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'NewsMediaOrganization',
        name: 'Burlington News',
        url: 'https://burlingtonnews.ca/',
        logo: { '@type': 'ImageObject', url: 'https://burlingtonnews.ca/assets/brand/android-chrome-512x512.png' },
        description: 'Independent Burlington, Ontario news, local discoveries and municipal election coverage.',
        inLanguage: 'en-CA',
        areaServed: { '@type': 'City', name: 'Burlington, Ontario, Canada' }
      });
      document.head.appendChild(ld);
    }
  }

  function torontoToday() {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });
  }

  function electionInPrimaryNav() {
    const until = window.BN_ELECTION_PRIMARY_UNTIL || '2026-11-09';
    return torontoToday() <= until;
  }

  function currentSection() {
    if (isHome()) return 'home';
    if (isElectionPage()) return 'elections';
    if (path.includes('explore')) return 'explore';
    if (path.includes('sports')) return 'sports';
    if (path.includes('puzzles') || path.includes('/games')) return 'games';
    if (path.includes('work-with-us')) return 'work';
    if (path.includes('feedback')) return 'feedback';
    if (path.includes('about') || path.includes('editorial-standards') || path.includes('corrections')) return 'about';
    if (path.includes('methodology') || path.includes('/sources')) return 'sources';
    if (path.includes('/go')) return 'go';
    if (path.includes('/traffic') || path.includes('skyway')) return 'traffic';
    if (path.includes('/development')) return 'development';
    if (path.startsWith('/parking/')) return 'parking';
    if (path.includes('/beach') || path.includes('/taxes')) return 'utility';
    if (path.includes('/safety') || path.includes('crime')) return 'safety';
    if (path.includes('/food') || path.includes('food-spots')) return 'food';
    if (path.includes('help')) return 'help';
    if (path.includes('updates') || path.includes('/news') || path.includes('/articles/') || path.includes('/stories/') || path.includes('/guides/')) return 'news';
    return '';
  }

  function navLink(href, key, label, kind) {
    const section = currentSection();
    const active = section === key;
    const extra = kind === 'secondary' ? ' menu-secondary-link' : '';
    return `<a class="menu-link${extra}${active ? ' is-active' : ''}" role="listitem" href="${href}"${active ? ' aria-current="page"' : ''}><span>${label}</span></a>`;
  }

  function drawerSearchMarkup() {
    return `<form class="drawer-search header-search" data-drawer-search role="search" autocomplete="off"><label class="sr-only" for="drawerSearchInput">Search Burlington News</label><input id="drawerSearchInput" type="search" spellcheck="false" aria-autocomplete="list" aria-controls="drawerSearchResults" aria-expanded="false" placeholder="This weekend"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="5.8"></circle><path d="m15 15 4.2 4.2"></path></svg><div class="search-popover" hidden><div class="search-suggestions" hidden></div><div class="search-results" id="drawerSearchResults" role="listbox" aria-live="polite"></div></div></form>`;
  }

  function buildDrawer(nav) {
    const electionPrimary = electionInPrimaryNav();
    const divider = '<div class="menu-section-divider" aria-hidden="true" style="height:1px!important;margin:10px 6px!important;padding:0!important;border:0!important;background:var(--line,#d8e2ec)!important;overflow:visible!important"></div>';
    nav.className = 'nav menu-panel';
    nav.innerHTML = `
      <div class="menu-drawer-top">
        <button class="menu-theme-toggle" type="button" data-theme-toggle aria-label="Dark mode"></button>
        ${drawerSearchMarkup()}
      </div>
      <div class="menu-scroll-cue" data-menu-scroll-cue hidden aria-hidden="true">
        <span>More menu items below</span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 9 5 5 5-5"></path></svg>
      </div>
      <div class="menu-primary" role="list">
        ${navLink('/', 'home', 'Home')}
        ${navLink('/news/', 'news', 'News')}
        ${electionPrimary ? navLink('/elections/', 'elections', 'Elections') : ''}
        ${navLink('/explore/', 'explore', 'Explore')}
        ${navLink('/sports/', 'sports', 'Sports')}
        ${navLink('/games/', 'games', 'Puzzles')}
        ${navLink('/lights/', 'lights', 'Light Up Burlington')}
      </div>
      ${divider}
      <div class="menu-primary menu-utility-links" role="list">
        ${electionPrimary ? '' : navLink('/elections/', 'elections', 'Elections', 'secondary')}
        ${navLink('/traffic/', 'traffic', 'Traffic', 'secondary')}
        ${navLink('/go/', 'go', 'GO trains', 'secondary')}
        ${navLink('/parking/', 'parking', 'Parking', 'secondary')}
        ${navLink('/development/', 'development', 'Development', 'secondary')}
      </div>
      ${divider}
      <div class="menu-primary menu-publication-links" role="list">
        ${navLink('/feedback/', 'feedback', 'Give feedback', 'secondary')}
        ${navLink('/about/', 'about', 'About', 'secondary')}
        ${navLink('/work-with-us/', 'work', 'Work with us', 'secondary')}
      </div>
      <div class="menu-drawer-util">
        <a class="drawer-weather-line" href="https://weather.gc.ca/city/pages/on-15_metric_e.html" rel="noopener" data-weather-temperature data-weather-drawer>Burlington weather</a>
      </div>`;
    const syncScrollCue = () => {
      const cue = nav.querySelector('[data-menu-scroll-cue]');
      if (!cue) return;
      cue.hidden = nav.scrollHeight <= nav.clientHeight + 4 || nav.scrollTop > 24;
    };
    nav._menuScrollCueSync = syncScrollCue;
    if (nav.dataset.scrollCueBound !== 'true') {
      nav.addEventListener('scroll', () => nav._menuScrollCueSync?.(), { passive: true });
      nav.dataset.scrollCueBound = 'true';
    }
    installDrawerSearch(nav);
    try { window.BurlingtonWeather?.load(); } catch (_) {}
  }

  function installDrawerSearch(nav) {
    const form = (nav || document).querySelector('[data-drawer-search]');
    if (form && window.BurlingtonSearch) {
      window.BurlingtonSearch.install(form, { homepage: false, drawer: true });
    }
  }

  function weatherChipMarkup() {
    return '<span class="header-weather" hidden data-weather-chip data-weather-alert-host><span class="weather-chip-summary" data-weather-temperature aria-label="Burlington weather"></span></span>';
  }

  function themeToggleMarkup() {
    return '<button class="header-theme-toggle" type="button" data-theme-toggle title="Dark mode" aria-label="Dark mode"></button>';
  }

  function searchMarkup() {
    return '<form class="header-search" role="search" autocomplete="off"><label class="sr-only" for="siteSearch">Search Burlington News</label><input id="siteSearch" type="search" spellcheck="false" aria-autocomplete="list" aria-controls="searchResults" aria-expanded="false" placeholder="Search Burlington News"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="5.8"></circle><path d="m15 15 4.2 4.2"></path></svg><div class="search-popover" hidden><div class="search-suggestions"></div><div class="search-results" role="listbox" aria-live="polite"></div></div></form>';
  }

  function ensureBackdrop() {
    let backdrop = document.querySelector('.menu-backdrop');
    if (!backdrop) {
      backdrop = document.createElement('div');
      backdrop.className = 'menu-backdrop';
      backdrop.hidden = true;
      document.body.appendChild(backdrop);
    }
    return backdrop;
  }

  function prepareHeader() {
    const header = document.querySelector('.header, .site-header');
    if (header?.dataset.bnShell === 'ready') return;
    let inner = document.querySelector('.header-inner');
    if (!inner) {
      const masthead = document.querySelector('.masthead');
      if (masthead) {
        masthead.classList.add('header-inner');
        inner = masthead;
      }
    }
    if (!inner) return;

    inner.querySelector('.back')?.remove();
    let brand = inner.querySelector('.brand');
    if (!brand) {
      brand = document.createElement('a');
      inner.prepend(brand);
    }
    brand.className = 'brand news-brand brand-mark-only';
    brand.href = '/';
    brand.innerHTML = brandMarkup();
    brand.setAttribute('aria-label', 'Burlington News home');

    let nav = document.getElementById('mainNav') || document.getElementById('primaryNav');
    if (!nav) {
      nav = document.createElement('nav');
      nav.id = 'mainNav';
      nav.setAttribute('aria-label', 'Primary');
      inner.appendChild(nav);
    }
    nav.id = 'mainNav';

    let old = document.getElementById('menuBtn') || document.getElementById('menuButton');
    if (!old) {
      old = document.createElement('button');
      old.id = 'menuBtn';
      old.type = 'button';
      old.className = 'menu';
      old.setAttribute('aria-controls', 'mainNav');
      inner.appendChild(old);
    }

    const menu = old.cloneNode(false);
    menu.id = 'menuBtn';
    menu.className = 'menu menu-icon-button';
    menu.setAttribute('aria-label', 'Open site menu');
    menu.setAttribute('aria-expanded', 'false');
    menu.setAttribute('aria-controls', 'mainNav');
    menu.innerHTML = '<span class="menu-bars" aria-hidden="true"><i></i><i></i><i></i></span>';
    old.replaceWith(menu);

    let controls = inner.querySelector('.header-controls');
    if (!controls) {
      controls = document.createElement('div');
      controls.className = 'header-controls';
      inner.insertBefore(controls, menu);
    }

    let search = controls.querySelector('.header-search') || inner.querySelector('.header-search');
    if (!search) {
      controls.insertAdjacentHTML('beforeend', searchMarkup());
      search = controls.querySelector('.header-search');
    } else {
      const input = search.querySelector('input');
      const label = search.querySelector('label');
      if (input && !isHome()) {
        input.placeholder = 'Search anything...';
        input.removeAttribute('id');
        input.id = 'siteSearch';
      }
      if (label) {
        label.textContent = 'Search Burlington News';
        label.setAttribute('for', 'siteSearch');
      }
      if (!controls.contains(search)) controls.appendChild(search);
    }

    syncHeaderWeather(controls, search);

    controls.querySelector('.site-search-link')?.remove();
    controls.appendChild(menu);
    const live = inner.querySelector('#headerLive');
    if (live) {
      const brand = inner.querySelector('.brand');
      if (brand) brand.after(live);
    }
    inner.querySelector('#primaryNav')?.remove();

    buildDrawer(nav);
    const backdrop = ensureBackdrop();
    let lockY = 0;

    const unlockScroll = () => {
      document.documentElement.classList.remove('menu-is-open');
      document.body.classList.remove('menu-is-open');
      document.body.style.position = '';
      document.body.style.top = '';
      document.body.style.left = '';
      document.body.style.right = '';
      document.body.style.width = '';
      window.scrollTo(0, lockY);
    };

    const lockScroll = () => {
      lockY = window.scrollY || window.pageYOffset || 0;
      document.documentElement.classList.add('menu-is-open');
      document.body.classList.add('menu-is-open');
      document.body.style.position = 'fixed';
      document.body.style.top = `-${lockY}px`;
      document.body.style.left = '0';
      document.body.style.right = '0';
      document.body.style.width = '100%';
    };

    const close = (focus = false) => {
      nav.classList.remove('open');
      menu.setAttribute('aria-expanded', 'false');
      menu.setAttribute('aria-label', 'Open site menu');
      backdrop.hidden = true;
      unlockScroll();
      if (focus) menu.focus();
    };

    const openMenu = () => {
      const headerEl = document.querySelector('.header, .site-header');
      const bottom = Math.ceil((headerEl?.getBoundingClientRect().bottom || 0));
      root.style.setProperty('--mobile-menu-top', `${bottom + 8}px`);
      nav.scrollTop = 0;
      nav.classList.add('open');
      menu.setAttribute('aria-expanded', 'true');
      menu.setAttribute('aria-label', 'Close site menu');
      backdrop.hidden = false;
      lockScroll();
      requestAnimationFrame(() => {
        nav._menuScrollCueSync?.();
        nav.querySelector('.menu-primary a, a.menu-link')?.focus();
      });
    };

    if (header) header.dataset.bnShell = 'ready';

    menu.addEventListener('click', event => {
      event.stopPropagation();
      if (nav.classList.contains('open')) close();
      else openMenu();
    });
    nav.addEventListener('click', event => {
      event.stopPropagation();
      if (event.target.closest('[data-theme-toggle]')) {
        if (window.BurlingtonTheme) window.BurlingtonTheme.toggleManual();
        else setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');
        setTheme(root.dataset.theme, false);
        return;
      }
      const link = event.target.closest('a');
      if (link && !link.closest('[data-drawer-search]')) close();
    });
    backdrop.addEventListener('click', () => close());
    document.addEventListener('keydown', event => {
      if (!nav.classList.contains('open')) return;
      if (event.key === 'Escape') return close(true);
      if (event.key !== 'Tab' || event.defaultPrevented) return;
      // Keep the close button and visible drawer contents in one keyboard loop.
      const controls = [menu, ...nav.querySelectorAll('a[href], button, input, select, [tabindex]')]
        .filter(el => el.tabIndex >= 0 && !el.disabled && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
      if (!controls.length) return;
      const at = controls.indexOf(document.activeElement);
      const direction = event.shiftKey ? -1 : 1;
      event.preventDefault();
      controls[at < 0 ? 0 : (at + direction + controls.length) % controls.length].focus();
    });
    matchMedia('(min-width:721px)').addEventListener?.('change', event => {
      if (event.matches) close();
      syncHeaderWeather(controls, search);
    });
    window.addEventListener('resize', () => {
      if (!nav.classList.contains('open')) return;
      const headerEl = document.querySelector('.header, .site-header');
      root.style.setProperty('--mobile-menu-top', `${Math.ceil((headerEl?.getBoundingClientRect().bottom || 0) + 8)}px`);
    });
    setTheme(root.dataset.theme || preferredTheme(), false);
  }

  function syncHeaderWeather(controls, search) {
    if (!controls) return;
    const desktop = matchMedia('(min-width:721px)').matches;
    let weather = controls.querySelector('[data-weather-chip]') || document.querySelector('.header [data-weather-chip], .site-header [data-weather-chip]');
    let theme = controls.querySelector('.header-theme-toggle');
    if (!desktop) {
      weather?.remove();
      theme?.remove();
      return;
    }
    if (!weather) {
      controls.insertAdjacentHTML('afterbegin', weatherChipMarkup());
      weather = controls.querySelector('[data-weather-chip]');
      try { window.BurlingtonWeather?.load(); } catch (_) {}
    } else if (!controls.contains(weather)) {
      controls.insertBefore(weather, search || controls.firstChild);
    }
    if (theme && search) search.after(theme);
    if (!theme) {
      if (search) search.insertAdjacentHTML('afterend', themeToggleMarkup());
      else controls.insertAdjacentHTML('beforeend', themeToggleMarkup());
      theme = controls.querySelector('.header-theme-toggle');
      theme?.addEventListener('click', event => {
        event.preventDefault();
        if (window.BurlingtonTheme) window.BurlingtonTheme.toggleManual();
        else setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');
        setTheme(root.dataset.theme, false);
      });
    }
    setTheme(root.dataset.theme || preferredTheme(), false);
  }

  function installDesktopNav() {
    const inner = document.querySelector('.header-inner');
    const controls = document.querySelector('.header-controls');
    if (!inner || !controls) return;
    inner.querySelector('.desktop-primary-nav')?.remove();
    inner.querySelector('.home-desktop-nav')?.remove();
    const nav = document.createElement('nav');
    nav.className = 'desktop-primary-nav publication-nav';
    nav.setAttribute('aria-label', 'Sections');
    nav.innerHTML = electionInPrimaryNav()
      ? '<a href="/" data-section="home">Home</a><a href="/news/" data-section="news">News</a><a href="/elections/" data-section="elections">Elections</a><a href="/explore/" data-section="explore">Explore</a><a href="/sports/" data-section="sports">Sports</a><a href="/games/" data-section="games">Puzzles</a>'
      : '<a href="/" data-section="home">Home</a><a href="/news/" data-section="news">News</a><a href="/explore/" data-section="explore">Explore</a><a href="/sports/" data-section="sports">Sports</a><a href="/games/" data-section="games">Puzzles</a>';
    const active = currentSection();
    if (active) {
      const link = nav.querySelector(`[data-section="${active}"]`);
      link?.classList.add('active');
      link?.setAttribute('aria-current', 'page');
    }
    inner.insertBefore(nav, controls);
  }

  function candidateData() {
    return [...document.querySelectorAll('#candidateStrip .candidate-card')].map((card, index) => ({
      card,
      index,
      name: card.querySelector('h3')?.textContent.trim() || `Candidate ${index + 1}`,
      img: card.querySelector('img')?.src || '',
      initials: (card.querySelector('h3')?.textContent || '').split(/\s+/).map(part => part[0]).join('').slice(0, 2)
    }));
  }

  function buildHero() {
    const candidates = document.getElementById('candidates');
    const main = document.getElementById('main');
    if (!candidates || !main || document.querySelector('.election-hero')) return;
    document.body.classList.add('landing-home');
    candidates.querySelector(':scope > .eyebrow')?.remove();
    candidates.querySelector(':scope > .section-intro')?.remove();
    candidates.querySelector(':scope > .section-deck')?.remove();
    const old = candidates.querySelector(':scope > h1');
    if (old) {
      const heading = document.createElement('h2');
      heading.textContent = 'Meet the mayoral candidates';
      old.replaceWith(heading);
    }
    const people = candidateData();
    const hero = document.createElement('section');
    hero.className = 'election-hero';
    hero.setAttribute('aria-labelledby', 'heroTitle');
    hero.innerHTML = `<div class="hero-copy"><h1 id="heroTitle">Burlington's municipal election, explained.</h1><div class="hero-actions"><a class="hero-button hero-button-primary" href="head-to-head.html">Compare mayoral candidates <span aria-hidden="true">→</span></a><a class="hero-button hero-button-secondary" href="ballot.html">See your ballot</a></div><div class="hero-trust"><span>No endorsements</span><span>Independent</span></div></div><div class="hero-visual" aria-hidden="true"><div class="hero-map-card"><div class="hero-place-dot"></div><div class="hero-candidate-slide" id="heroCandidateSlide"></div><div class="hero-date-card"><span>Election day</span><strong>OCT 26</strong><small>2026</small></div><div class="hero-voting-note"><span>Voting starts</span><strong>Oct. 14</strong></div></div></div>`;
    main.insertBefore(hero, candidates);
    const slide = hero.querySelector('#heroCandidateSlide');
    let i = 0;
    const paint = () => {
      if (!people.length) return;
      const person = people[i % people.length];
      slide.classList.add('is-changing');
      setTimeout(() => {
        const label = document.createElement('span');
        label.textContent = person.name;
        const portrait = document.createElement('span');
        portrait.className = 'hero-candidate-initials';
        portrait.textContent = person.initials;
        slide.replaceChildren(portrait, label);
        if (person.img) {
          try {
            const url = new URL(person.img);
            if (url.origin === location.origin && /^https?:$/.test(url.protocol) && !url.username && !url.password) {
              const image = document.createElement('img');
              image.alt = '';
              image.src = url.href;
              portrait.replaceWith(image);
            }
          } catch (_) { /* Keep the initials if the image URL is invalid. */ }
        }
        slide.classList.remove('is-changing');
      }, 120);
    };
    paint();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches && people.length > 1) {
      setInterval(() => {
        i = (i + 1) % people.length;
        paint();
      }, 3200);
    }
  }

  function setupCandidateScroll() {}

  function ensureFooter() {
    document.querySelectorAll('a[href="/feedback/?type=partner"], a[href="feedback/?type=partner"]').forEach(link => {
      link.href = '/work-with-us/';
    });
    document.querySelectorAll('footer.site-footer:not(.site-legal-footer)').forEach(footer => footer.remove());
    let footer = document.querySelector('.site-legal-footer');
    if (!footer) {
      footer = document.createElement('footer');
      footer.className = 'site-legal-footer';
      document.body.appendChild(footer);
    }
    // The legacy bundle respects this marker and leaves the linked wordmark intact.
    footer.dataset.newsFooter = '3';
    footer.innerHTML = '<div class="site-legal-footer-inner"><a class="footer-news-brand" href="/" aria-label="Burlington News home"><span class="news-brand-mark" aria-hidden="true"></span><div><strong>Burlington News</strong><p>Independent news for Burlington, Ontario.</p></div></a><div class="site-footer-columns"><nav aria-label="Explore"><strong>Explore</strong><a href="/news/">News</a><a href="/elections/">Elections</a><a href="/explore/">Explore</a><a href="/traffic/">Traffic</a><a href="/go/">GO</a><a href="/development/">Development</a><a href="/sports/">Sports</a></nav><nav aria-label="About"><strong>About</strong><a href="/about/">About</a><a href="/editorial-standards/">Editorial standards</a><a href="/corrections/">Corrections</a><a href="/methodology.html">Sources</a><a href="/feedback/">Feedback</a><a href="/work-with-us/">Work with us</a></nav></div><p class="preferred-source"><a href="https://www.google.com/preferences/source?q=burlingtonnews.ca">Add Burlington News as a preferred source on Google</a></p></div>';
  }

  function applyTiming(data) {
    if (data?.election?.primaryNavUntil) window.BN_ELECTION_PRIMARY_UNTIL = data.election.primaryNavUntil;
  }

  setTheme(preferredTheme(), false);
  fetch('/data/site-timing.json', { cache: 'no-store' })
    .then(response => response.ok ? response.json() : null)
    .then(data => {
      const wasPrimary = electionInPrimaryNav();
      applyTiming(data);
      const primary = electionInPrimaryNav();
      const nav = document.getElementById('mainNav');
      if (nav?.classList.contains('menu-panel') && primary !== wasPrimary) {
        // Late timing data must not recreate a focused search field or its timers.
        const link = nav.querySelector('a[href="/elections/"]');
        if (link) {
          link.classList.toggle('menu-secondary-link', !primary);
          if (primary) nav.querySelector('a[href="/news/"]')?.after(link);
          else nav.querySelector('.menu-utility-links')?.prepend(link);
        }
        installDesktopNav();
      }
    })
    .catch(() => {});


  // Keep the article's headline, summary, date and text together on every template.
  function prepareReading() {
    const article = document.querySelector('main.article, main#main .year-story, main#main.lakeshore article, main#main.budget article');
    const head = article?.querySelector('.article-head') || article;
    const meta = article?.querySelector('.article-byline, .byline, .year-credit, .dateline, .by');
    if (!meta || !head || article.querySelector('.reader-switch')) return;
    const oldMeta = meta.closest('.article-post-hero-meta');
    if (oldMeta) {
      head.append(meta);
      if (!oldMeta.children.length) oldMeta.remove();
    }
    // Keep attribution available next to the photo, without several lines of
    // licensing information between the headline and the opening paragraph.
    for (const credit of article.querySelectorAll('figcaption > span, figcaption > small')) {
      if (!credit.querySelector('a') || !/photo|licen[cs]e|CC BY|public domain/i.test(credit.textContent)) continue;
      const details = document.createElement('details');
      details.className = 'picture-credit';
      const summary = document.createElement('summary');
      summary.textContent = 'Photo credit';
      details.append(summary);
      credit.replaceWith(details);
      details.append(credit);
    }

    const row = document.createElement('div');
    row.className = 'reader-row';
    meta.before(row);
    const control = document.createElement('button');
    control.type = 'button';
    control.className = 'reader-switch';
    row.append(meta, control);
    const key = 'bn-reader-view';
    const apply = active => {
      article.classList.toggle('reading-only', active);
      control.textContent = active ? 'Exit reader' : 'Reader view';
    };
    let active = false;
    try { active = localStorage.getItem(key) === 'on'; } catch (_) {}
    apply(active);
    control.addEventListener('click', () => {
      active = !active;
      apply(active);
      try { localStorage.setItem(key, active ? 'on' : 'off'); } catch (_) {}
    });
  }

  // Use dates with an explicit Toronto offset. Evergreen copy works without JS.
  function refreshStoryNotices() {
    for (const el of document.querySelectorAll('.article-body [data-until-local]')) {
      const until = Date.parse(el.dataset.untilLocal);
      function refresh() {
        const left = until - Date.now();
        el.hidden = !(left > 0);
        if (left > 0) setTimeout(refresh, Math.min(left, 2147483647));
      }
      refresh();
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.body.classList.add('publication-shell');
    if (isHome()) document.body.classList.add('home-shell');
    if (!isHome()) ensureStyles();
    else {
      ensureStyle('/type-system.css?v=20260826a', 'type-system');
      ensureStyle('/site-header.css?v=20261230hint1', 'site-header');
      ensureStyle('/desktop-system.css?v=20260826hu', 'desktop-system');
    }
    ensureScript('/theme-boot.js?v=20260830logo1', 'theme-boot');
    // Keep the article uninterrupted. Group extra navigation with the end matter.
    const reading = document.querySelector('main.article .article-body, main .year-prose');
    if (reading) {
      const topics = document.querySelector('main.article .article-post-hero-meta .article-topics');
      if (topics) reading.closest('.article-layout')?.after(topics);
      const sources = reading.querySelector('section.year-sources');
      if (sources?.querySelector('h2') && sources.querySelector('ul')) {
        const details = document.createElement('details');
        details.className = 'year-sources';
        const summary = document.createElement('summary');
        summary.textContent = sources.querySelector('h2').textContent;
        details.append(summary, sources.querySelector('ul'));
        sources.replaceWith(details);
      }
    }
    prepareReading();
    refreshStoryNotices();
    ensureUtilityBar();
    addSeo();
    prepareHeader();
    installDesktopNav();
    if (!isElectionGuide()) {
      buildHero();
      setupCandidateScroll();
    }
    const electionHeading = document.querySelector('#candidates>h2, #candidates>h1');
    if (electionHeading) electionHeading.textContent = 'Meet the mayoral candidates';
    ensureFooter();
    applyBrand();
    const searchScript = ensureScript('/site-search.js?v=20261230hint1', 'site-search');
    if (!isHome() && !isElectionPage() && !isArticle() && !document.body.classList.contains('authority-page') && !document.body.classList.contains('food-passport-page')) {
      ensureScript('/site-bundle.js?v=20261231secure', 'site-bundle');
    }
    ensureScript('/weather-alert.js?v=20260826f', 'weather-alert');
    if (isArticle()) {
      ensureScript('/article-modern.js?v=20261229p1', 'article-modern');
      ensureScript('/news/story-actions.js?v=1', 'story-actions');
    }
    setTheme(root.dataset.theme || preferredTheme(), false);
    const search = document.querySelector('.header-controls .header-search');
    const ready = () => {
      if (search && window.BurlingtonSearch) {
        window.BurlingtonSearch.install(search, { homepage: isHome(), rotate: isHome() });
      }
      installDrawerSearch(document.getElementById('mainNav'));
    };
    if (window.BurlingtonSearch) ready();
    else searchScript.addEventListener('load', ready, { once: true });
  });

  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
    if (window.BurlingtonTheme) {
      if (window.BurlingtonTheme.savedMode() === 'auto') {
        window.BurlingtonTheme.apply('auto', false);
        setTheme(root.dataset.theme, false);
      }
      return;
    }
    let saved = '';
    try { saved = localStorage.getItem(storageKey) || localStorage.getItem('burlington-election-theme') || ''; } catch (_) {}
    if (!saved) setTheme(preferredTheme(), false);
  });
})();
