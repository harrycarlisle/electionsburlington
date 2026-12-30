(() => {
  'use strict';

  const root = document.getElementById('crossword');
  const preview = document.getElementById('puzzlePreview');
  // Reuse the static page heading across date changes.
  const pageHeading = root?.previousElementSibling;
  if (!root && !preview) return;
  const todayURL = '/games/crossword/data/calendar.json';

  function editionDate(now = new Date()) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone:'America/Toronto', year:'numeric', month:'2-digit', day:'2-digit',
      hour:'2-digit', hourCycle:'h23'
    }).formatToParts(now);
    const {year, month, day, hour} = Object.fromEntries(parts.map(p => [p.type,p.value]));
    return new Date(Date.UTC(+year,+month-1,+day - (Number(hour) < 6 ? 1 : 0))).toISOString().slice(0,10);
  }

  async function read(path) {
    const url = new URL(path,location.href);
    if (url.origin !== location.origin) throw Error('Unknown puzzle location');
    const r = await fetch(url,{cache:'no-cache'});
    if (!r.ok) throw Error('Missing puzzle');
    return r.json();
  }

  function el(tag, cls, text) {
    const item = document.createElement(tag);
    if (cls) item.className = cls;
    if (text != null) item.textContent = text;
    return item;
  }

  function button(cls, text, handler) {
    const item = el('button',cls,text);
    item.type = 'button';
    item.addEventListener('click',handler);
    return item;
  }

  function prepare(data) {
    const {grid,words,id} = data;
    if (!Array.isArray(grid) || grid.length !== 5 || !Array.isArray(words) || words.length !== 10 ||
        grid.some(row => typeof row !== 'string' || !/^[A-Z#]{5}$/.test(row)) ||
        new Set(words.map(w=>w.answer)).size !== 10) throw Error('Expected a 5×5 mini');
    const width = 5;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(id) || !words.length ||
        grid.some(row => row.length !== width || /[^A-Z#]/.test(row))) throw Error('Invalid grid');
    const tiles = [...grid.join('')].map((answer,i) => ({answer,i,entries:[],value:''}));
    const play = tiles.filter(t => t.answer !== '#');
    const entries = words.map(w=>{
      const dir = String(w.dir).toLowerCase();
      if (!['across','down'].includes(dir) || !w.clue || !w.answer) throw Error('Missing clue');
      const entry = {...w,dir,heading:w.n+' '+(dir === 'across' ? 'Across' : 'Down')};
      entry.cells = [...w.answer].map((letter,i) => {
        const r = w.row + (dir === 'down' ? i : 0);
        const c = w.col + (dir === 'across' ? i : 0);
        if (grid[r]?.[c] !== letter) throw Error('Broken crossing');
        const tile = tiles[r*width+c];
        if (!i) tile.number = w.n;
        tile.entries.push(entry);
        return tile;
      });
      return entry;
    }).sort((a,b)=>a.dir.localeCompare(b.dir) || a.n - b.n);
    const starts = [...new Set(entries.map(e=>e.row*width+e.col))].sort((a,b)=>a-b);
    if (play.some(t=>t.entries.length !== 2 || t.entries[0].dir===t.entries[1].dir) ||
        entries.some(e=>e.cells.length<3 || e.cells.length>5 ||
          e.n!==starts.indexOf(e.row*width+e.col)+1 ||
          !Number.isInteger(e.col) || !Number.isInteger(e.row) ||
          (e.dir==='across' ? grid[e.row].split('#').indexOf(e.answer)<0 :
           grid.map(r=>r[e.col]).join('').split('#').indexOf(e.answer)<0)))
      throw Error('Incomplete mini');
    return {tiles,entries,play,width};
  }

  function showPreview(data, model, day) {
    const {tiles,width} = model;
    const board = el('span','cw-sample');
    board.style.setProperty('--cols',width);
    const middle = Math.floor(tiles.length/width/2);
    const featured = model.entries.filter(w=>w.dir==='across')
      .sort((a,b)=>Math.abs(a.row-middle)-Math.abs(b.row-middle))[0] || model.entries[0];
    for (const t of tiles) {
      const square = el('span',t.entries.length ? 'open' : '',t.number);
      if (t.entries.includes(featured)) square.classList.add('on');
      board.append(square);
    }
    preview.replaceChildren(board);
    document.getElementById('puzzleDate').textContent = data.label;
    document.getElementById('puzzleName').textContent = data.title;
    document.getElementById('puzzlePlay').textContent = data.id === day ? 'Play today’s crossword' : 'Play latest crossword';
  }

  const home = '/games/crossword/';
  const editions = new Map();
  const puzzles = new Map();
  const monthly = new Set(Array.from({length:12}, (_, i) =>
    '2026-' + String(i+1).padStart(2,'0') + '-01'));
  const shortDay = new Intl.DateTimeFormat('en-US',{
    weekday:'short', month:'short', day:'numeric', year:'numeric', timeZone:'UTC'
  });
  const shortMonth = new Intl.DateTimeFormat('en-CA',{
    month:'long', year:'numeric', timeZone:'UTC'
  });
  const labelFor = id => (monthly.has(id) ? shortMonth : shortDay).format(new Date(id+'T12:00:00Z'));
  const puzzleURL = id => home + '?date=' + id;
  const progressKey = id => 'bn-crossword-mini-v2-' + id;
  const inMemory = new Map();
  let lastCheer;
  const cheers = ['Woo, you did it!', 'Nice one!', 'Great work!', 'You nailed it!',
    'That’s a wrap!', 'Way to go!', 'Ten out of ten!', 'You got it!'];

  function timeText(ms) {
    const seconds = Math.floor(ms/1000);
    return [Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
  }

  // Compare different puzzles on this device only. Hints and partial times never count.
  function personalResult(id, seconds) {
    try {
      const key = 'bn-mini-recent-v1';
      const other = JSON.parse(localStorage.getItem(key) || '[]')
        .filter(row=>row.id!==id && Number.isInteger(row.seconds) && row.seconds>0).slice(0,3);
      localStorage.setItem(key,JSON.stringify([{id,seconds},...other]));
      if (other.length===3) {
        const average = other.reduce((total,row)=>total+row.seconds,0)/3;
        const percent = Math.round(100*(1-seconds/average));
        if (percent>0 && percent<100) return percent+'% under your 3-puzzle average';
        return 'Your last 3 averaged '+timeText(Math.round(average)*1000);
      }
    } catch (_) { /* A result still works without storage. */ }
    return '';
  }

  function dateNav(id, dates) {
    const nav = el('div','cw-dates');
    nav.setAttribute('role','group');
    nav.setAttribute('aria-label','Puzzle date');
    const index = dates.indexOf(id);
    function arrow(step, name, glyph) {
      const target = dates[index+step];
      const control = button('cw-day',glyph,()=>go(target));
      control.setAttribute('aria-label',name+' puzzle');
      control.disabled = !target;
      if (target) control.title = name+' puzzle · '+labelFor(target);
      return control;
    }
    const select = el('select');
    select.setAttribute('aria-label','Choose a puzzle date');
    for (const date of [...dates].reverse()) {
      const option = el('option','',labelFor(date));
      option.value = date;
      select.append(option);
    }
    select.value = id;
    select.addEventListener('change',()=>{
      const target = select.value;
      select.value = id;
      if (target!==id) go(target);
    });
    const picker = el('label','cw-picker');
    const date = el('time','',labelFor(id));
    date.dateTime = monthly.has(id) ? id.slice(0,7) : id;
    date.setAttribute('aria-hidden','true');
    picker.append(date,select);
    nav.append(arrow(-1,'Previous','‹'),picker,arrow(1,'Next','›'));
    return nav;
  }

  function shareControl(data, result) {
    const container = el('div','cw-share-wrap');
    const feedback = el('span','cw-feedback');
    feedback.setAttribute('role','status');
    const copyBox = el('textarea','cw-copy');
    copyBox.readOnly = true;
    copyBox.hidden = true;
    copyBox.setAttribute('aria-label','Result to copy');
    const share = button('cw-share','',async()=>{
      feedback.textContent = '';
      copyBox.hidden = true;
      const url = new URL(puzzleURL(data.id),'https://burlingtonnews.ca').href;
      const text = result();
      if (navigator.share) {
        try {
          await navigator.share({title:'Burlington Mini',text,url});
          return;
        } catch (e) {
          if (e.name==='AbortError') return;
        }
      }
      const message = text+'\n'+url;
      try {
        await navigator.clipboard.writeText(message);
        feedback.textContent = 'Result and link copied';
      } catch (_) {
        copyBox.value = message;
        copyBox.hidden = false;
        copyBox.focus();
        copyBox.select();
        feedback.textContent = 'Copy your result below';
      }
    });
    share.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3m-5 5 5-5 5 5M5 11H3v10h18V11h-2"/></svg>Share';
    container.append(share,feedback,copyBox);
    return container;
  }

  function player(data,{tiles,entries,play,width},dates) {
    const controller = new AbortController();
    const {signal} = controller;
    const key = progressKey(data.id);
    const signature = data.grid.join('/');
    let canSave = true, started = false, elapsed = 0, since = null, timer, winDelay;
    let resumed = false, comparison = '', cheer = '';
    let active = entries[0], cursor = active.cells[0], checked = false;
    const empty = t => !t.value;
    const solved = () => play.every(t=>t.value === t.answer);
    const start = word => word.cells.find(empty) || word.cells[0];
    let state = inMemory.get(key);
    try {
      if (!state) state = JSON.parse(localStorage.getItem(key));
    } catch (_) { canSave=false; }
    if (state?.signature === signature && state.letters?.length === play.length) {
      play.forEach((tile,i)=>{
        const value = state.letters[i];
        if (/^[A-Z]$/.test(value)) tile.value = value;
        tile.revealed = Boolean(state.hints?.includes(i));
      });
      active = entries[state.entry] || active;
      cursor = active.cells.find(t=>t.i===state.position) || start(active);
      elapsed = Number.isFinite(state.elapsed) && state.elapsed>=0 ? state.elapsed : 0;
      started = !!state.started;
      resumed = !!state.resumed || (!started && play.some(t=>t.value));
      comparison = state.comparison || '';
      cheer = state.cheer || '';
    }
    let completed = solved();
    const clock = el('span','cw-clock');
    const icon = el('span','cw-stopwatch');
    icon.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M10 2h4m-2 0v3m6.6 2.4 1.7-1.7M12 14l3-4"/><circle cx="12" cy="14" r="8.5"/></svg>';
    const digits = el('span','cw-digits');
    clock.append(icon,digits);
    clock.setAttribute('role','timer');
    clock.setAttribute('aria-label','Solve time');
    const duration = () => elapsed + (since===null ? 0 : performance.now()-since);
    function tick() {
      const value = completed && !started ? '–:––' : timeText(duration());
      if (digits.textContent!==value) digits.textContent=value;
    }
    function run() {
      if (!started || completed || document.hidden || since!==null) return;
      since = performance.now();
      timer = setInterval(tick,250);
    }
    function pause() {
      if (since===null) return;
      elapsed = duration();
      since = null;
      clearInterval(timer);
      tick();
      save();
    }
    document.addEventListener('visibilitychange',()=>document.hidden ? pause() : run(),{signal});
    window.addEventListener('pagehide',pause,{signal});
    window.addEventListener('pageshow',run,{signal});

    function save() {
      const snapshot = {
        signature, letters:play.map(t=>t.value || '-').join(''),
        hints:play.flatMap((t,i)=>t.revealed ? [i] : []),
        entry:entries.indexOf(active),position:cursor.i,
        elapsed:duration(),started,resumed,comparison,cheer
      };
      if (canSave) {
        try {
          localStorage.setItem(key,JSON.stringify(snapshot));
          inMemory.delete(key);
          return;
        } catch (_) { canSave=false; }
      }
      inMemory.set(key,snapshot);
    }

    const actions = el('div','cw-actions');
    const check = button('cw-tool','Check',()=>{
      checked=true;
      const errors = play.filter(t=>t.value && t.value !== t.answer);
      if (errors.length) {
        cursor=errors[0];
        active=cursor.entries.includes(active) ? active : cursor.entries[0];
      }
      const msg = errors.length ? errors.length + (errors.length===1?' letter needs':' letters need') + ' another look.' :
        play.every(empty) ? 'Add some letters first.' : 'Every letter entered is correct.';
      update(msg,true);
    });
    const reveal = button('cw-tool','Reveal',()=>chooser.showModal());
    const clear = button('cw-tool','Restart',()=>restart.showModal());
    actions.append(check,reveal,clear);
    const top = el('div','cw-top');
    const tools = el('div','cw-tools');
    const toggle = button('cw-tools-toggle','Tools',()=>{
      setTools(toggle.getAttribute('aria-expanded')!=='true');
    });
    actions.id='cw-tools-panel';
    toggle.setAttribute('aria-controls',actions.id);
    function setTools(open) {
      toggle.setAttribute('aria-expanded',String(open));
      tools.classList.toggle('is-open',open);
    }
    setTools(false);
    tools.append(toggle,actions);
    // Close before an action moves focus to the board or a confirmation dialog.
    actions.addEventListener('click',()=>setTools(false),{capture:true});
    function closeOutside(e) {
      if (tools.classList.contains('is-open') && !tools.contains(e.target)) setTools(false);
    }
    document.addEventListener('pointerdown',closeOutside,{signal});
    document.addEventListener('focusin',closeOutside,{signal});
    tools.addEventListener('keydown',e=>{
      if (e.key==='Escape') {
        setTools(false);
        toggle.focus();
        e.preventDefault();
      }
    });
    const heading = pageHeading?.tagName==='H1' ? pageHeading : el('h1');
    heading.textContent=data.title;
    heading.classList.toggle('cw-long-title',data.title.length>14);
    document.title=data.title+' · Burlington Mini · '+labelFor(data.id)+' | Burlington News';
    top.append(heading,clock,dateNav(data.id,dates),tools);
    const status = el('div','cw-status');
    status.setAttribute('role','status');
    const currentClue = el('div','cw-strip');
    const prev = button('cw-shift','‹',()=>switchWord(-1));
    prev.setAttribute('aria-label','Previous clue');
    const next = button('cw-shift','›',()=>switchWord(1));
    next.setAttribute('aria-label','Next clue');
    const clue = el('div','cw-current');
    clue.setAttribute('aria-live','polite');
    currentClue.append(prev,clue,next);

    const board = el('div','cw-board');
    board.setAttribute('role','group');
    board.setAttribute('aria-label','Five by five crossword. Arrow keys move. Space changes direction at a crossing.');
    board.style.setProperty('--cols',width);
    board.style.setProperty('--rows',data.grid.length);
    for (const tile of tiles) {
      if (tile.answer === '#') {
        board.append(el('span','cw-black'));
        continue;
      }
      const cell = button('cw-cell','',()=>{
        if (solved()) return;
        if (tile === cursor) changeDirection();
        else {
          cursor = tile;
          active = tile.entries.find(e=>e.dir===active.dir) || tile.entries[0];
          update('',true);
        }
      });
      if (tile.number) cell.append(el('small','',tile.number));
      tile.glyph = el('span','cw-glyph');
      cell.append(tile.glyph);
      tile.node = cell;
      cell.style.setProperty('--step',Math.floor(tile.i/width) + tile.i%width);
      board.append(cell);
    }

    const keyboard = el('div','cw-keys');
    keyboard.setAttribute('aria-label','On-screen keyboard');
    for (const line of ['QWERTYUIOP','ASDFGHJKL','ZXCVBNM']) {
      const row = el('div','cw-row');
      for (const letter of line) row.append(button('',letter,()=>type(letter)));
      if (line.startsWith('Z')) {
        const back = button('cw-back','',()=>erase(true));
        back.setAttribute('aria-label','Delete letter');
        back.innerHTML = '<svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 4H9L2 12l7 8h12a1 1 0 0 0 1-1V5a1 1 0 0 0-1-1zM12 9l6 6m0-6l-6 6"/></svg>';
        row.append(back);
      }
      keyboard.append(row);
    }
    const rail = el('div','cw-clues');
    for (const dir of ['across','down']) {
      const block = el('section','cw-group');
      block.append(el('h2','',dir==='across'?'Across':'Down'));
      for (const entry of entries.filter(w=>w.dir===dir)) {
        const pick = button('cw-pick','',()=>{
          active=entry;
          cursor=start(entry);
          update('',true);

        });
        pick.append(el('span','',entry.n),el('span','',entry.clue + ' (' + entry.cells.length + ')'));
        entry.control=pick;
        block.append(pick);
      }
      rail.append(block);
    }

    const layout = el('div','cw-layout'), left = el('div','cw-left');
    const done=el('div','cw-finish');
    done.setAttribute('role','status');
    const summary=el('div');
    const finishTitle=el('strong','','Puzzle complete');
    const finishNote=el('span');
    const win=el('dialog','cw-win');
    win.setAttribute('aria-labelledby','cw-celebration');
    win.setAttribute('aria-describedby','cw-score');
    const close=button('cw-close','×',()=>win.close());
    close.setAttribute('aria-label','Close results');
    const badge=el('div','cw-badge');
    badge.setAttribute('aria-hidden','true');
    for (let i=0;i<14;i++) {
      const fleck=el('i');
      fleck.style.setProperty('--angle',i*360/14+'deg');
      badge.append(fleck);
    }
    const mark=el('span');
    mark.innerHTML='<svg viewBox="0 0 48 48" width="48" height="48" fill="none" aria-hidden="true"><path d="m11 25 9 9 18-20" stroke="currentColor" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" pathLength="1"/></svg>';
    badge.append(mark);
    const congrats=el('h2');
    congrats.id='cw-celebration';
    const score=el('div','cw-score');
    score.id='cw-score';
    const compare=el('p','cw-compare');
    const detail=el('p','cw-detail');
    const nextDate=dates[dates.indexOf(data.id)+1];
    const another=nextDate || dates[dates.indexOf(data.id)-1];
    const hintText=()=>{
      const count=play.filter(t=>t.revealed).length;
      return count ? count+' '+(count===1?'letter':'letters')+' revealed' : 'No reveals';
    };
    const allRevealed=()=>play.every(t=>t.revealed);
    const timeLabel=()=>allRevealed() ? 'Elapsed time' :
      started ? (resumed ? 'Time since resuming' : 'Your time') : 'Puzzle complete';
    const share=shareControl(data,()=>{
      if (allRevealed()) return 'I tried the Burlington Mini.\n'+data.title+' · '+labelFor(data.id)+'\nAll letters revealed\nCan you solve it?';
      const timing=started ? (resumed ? 'Time since resuming ' : '')+timeText(elapsed)+' · ' : '';
      return 'I did the Burlington Mini.\n'+data.title+' · '+labelFor(data.id)+'\n'+timing+hintText()+
        (started && !resumed ? '\nThink you can beat it?' : '');
    });
    win.append(close,badge,congrats,el('p','cw-subtitle',data.title+' · '+labelFor(data.id)),
      score,detail,compare,share);
    if (another) win.append(button('cw-another',nextDate?'Play the next mini →':'Play the previous mini',()=>{
      win.close();
      go(another);
    }));
    function showResult() {
      clearTimeout(winDelay);
      if (!completed || win.open || restart.open) return;
      share.querySelector('.cw-feedback').textContent='';
      share.querySelector('.cw-copy').hidden=true;
      badge.hidden=allRevealed();
      congrats.textContent=allRevealed() ? 'Puzzle revealed' : cheer || 'Puzzle complete';
      score.replaceChildren(el('span','',timeLabel()));
      if (started) score.append(el('strong','',timeText(elapsed)));
      detail.textContent=allRevealed() ? 'All letters revealed' : hintText();
      compare.hidden=!comparison;
      compare.textContent=comparison;
      win.showModal();
    }
    const results=button('cw-tool','View result',showResult);
    win.addEventListener('close',()=>{
      if (completed && !signal.aborted) results.focus({preventScroll:true});
    });
    summary.append(finishTitle,finishNote);
    done.append(summary,results);
    left.append(board,currentClue,status,keyboard,done);
    layout.append(left,rail);
    const help=el('details','cw-help');
    help.append(el('summary','','How to play'),el('p','','Use the date arrows to change puzzles. Tap a square again or press Space to switch direction. On a phone, open Tools to check, reveal or restart. A dot marks each revealed letter.'),
      el('p','','The clock starts with your first letter and pauses when you leave. After three timed minis without reveals, see how your next solve compares with your average on this device.'));
    const note=el('p','cw-note');
    const chooser=el('dialog','cw-dialog'),restart=el('dialog','cw-dialog');
    chooser.setAttribute('aria-label','Reveal answers');
    restart.setAttribute('aria-label','Restart puzzle');
    function cancel(dialog) {
      return button('cw-tool','Cancel',()=>dialog.close());
    }
    chooser.append(el('strong','','Reveal an answer'),el('p','','Revealed squares will be marked for this puzzle.'),
      button('cw-tool','Reveal letter',()=>hint([cursor])),
      button('cw-tool','Reveal word',()=>hint(active.cells)),cancel(chooser));
    restart.append(el('strong','','Clear this puzzle?'),el('p','','This will clear your letters and reset the timer for '+data.label+'.'),
      cancel(restart),button('cw-tool','Clear puzzle',()=>{
        for(const tile of play) { tile.value='';tile.revealed=false; }
        pause();
        clearTimeout(winDelay);
        elapsed=0; started=completed=resumed=false; comparison=cheer='';
        board.classList.remove('cw-solved');
        tick();
        active=entries[0];cursor=start(active);checked=false;restart.close();update('',true);
      }));
    root.replaceChildren(top,layout,help,note,chooser,restart,win);
    function update(message='',focus=false) {
      const complete = solved();
      const justSolved = complete && !completed;
      if (justSolved) {
        pause();
        completed=true;
        elapsed=Math.max(1000,elapsed);
        tick();
        if (!resumed && !play.some(t=>t.revealed)) {
          comparison=personalResult(data.id,Math.floor(elapsed/1000));
        }
        const choices=cheers.filter(line=>line!==lastCheer);
        lastCheer=cheer=choices[Math.floor(Math.random()*choices.length)];
      }
      const count = play.filter(t=>t.value).length;
      for (const tile of play) {
        const wrong = checked && tile.value && tile.value !== tile.answer;
        const cell = tile.node;
        cell.tabIndex=cursor===tile ? 0:-1;
        tile.glyph.textContent=tile.value;
        cell.classList.toggle('cw-active',active.cells.includes(tile) && !complete);
        cell.classList.toggle('cw-cursor',cursor===tile && !complete);
        cell.classList.toggle('cw-error',!!wrong);
        cell.classList.toggle('cw-hint',!!tile.revealed);
        cell.setAttribute('aria-label','Row '+(1+Math.floor(tile.i/width))+', column '+(tile.i%width+1)+', '+
          (tile.value || 'empty')+(wrong?', incorrect':'')+(tile.revealed?', revealed':'')+', '+
          tile.entries.map(e=>e.heading).join(' and '));
      }
      for (const word of entries) {
        word.control.setAttribute('aria-pressed',String(word===active && !complete));
        word.control.classList.toggle('cw-filled',!word.cells.some(empty));
      }
      const phrase=active.clue+' ('+active.cells.length+')';
      if (clue.dataset.entry!==active.heading) {
        clue.dataset.entry=active.heading;
        clue.replaceChildren(el('strong','',active.heading),el('span','',phrase));
      }
      const full = count === play.length;
      status.textContent=message || (full && !complete ? 'Grid filled. Check for a mistake.' : count+' of '+play.length+' letters');
      status.classList.toggle('attention',!!message || (full && !complete));
      for(const node of [currentClue,status,keyboard]) node.hidden=complete;
      done.hidden=!complete;
      check.disabled=reveal.disabled=complete;
      if (complete) {
        finishTitle.textContent=allRevealed() ? 'Puzzle revealed' : 'Puzzle complete';
        finishNote.textContent=(started ? (resumed ? 'Since resuming ' : '')+timeText(elapsed)+' · ' : '')+hintText();
        if (justSolved) {
          if (!allRevealed()) board.classList.add('cw-solved');
          winDelay=setTimeout(showResult,matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 540);
        }
      }
      save();
      note.hidden=canSave;
      if(!canSave)note.textContent='This browser can’t save your progress.';
      if (focus) {
        cursor.node.focus({preventScroll:true});
        if (!complete && matchMedia('(max-width:820px)').matches) {
          const bounds = left.getBoundingClientRect();
          if (bounds.top < 55 || bounds.bottom > innerHeight) {
            // Bring the full grid and the last keyboard row into reach on phones.
            const offset = Math.max(62, Math.min(bounds.top, innerHeight-bounds.height-8));
            if (Math.abs(bounds.top-offset)>2) scrollBy({top:bounds.top-offset,behavior:'instant'});
          }
        }
      }
    }

    function switchWord(step, blanksOnly=false) {
      const n=entries.length, ix=entries.indexOf(active);
      for (let k=1;k<=n;k++) {
        const entry=entries[(ix+step*k+n)%n];
        if (blanksOnly && !entry.cells.some(empty)) continue;
        active=entry;cursor=start(active);return update('',true);
      }
      update('',true);
    }

    function changeDirection() {
      active=cursor.entries.find(e=>e!==active) || active;
      update('',true);
    }

    function advance() {
      const cells=active.cells, i=cells.indexOf(cursor);
      const nextEmpty=cells.slice(i+1).find(empty) || cells.find(empty);
      if (!nextEmpty) return switchWord(1,true);
      cursor=nextEmpty;update('',true);
    }

    function type(letter) {
      if (solved()) return;
      started=true;
      run();
      cursor.value=letter;
      checked=false;
      advance();
    }

    function hint(cells) {
      chooser.close();
      started=true;
      run();
      for(const tile of cells) {
        if(tile.value!==tile.answer) tile.revealed=true;
        tile.value=tile.answer;
      }
      advance();
    }

    function erase(backwards) {
      if (solved()) return;
      const i=active.cells.indexOf(cursor);
      if (backwards && empty(cursor) && i>0) cursor=active.cells[i-1];
      cursor.value='';checked=false;update('',true);
    }

    function move(key) {
      const vertical=key==='ArrowUp'||key==='ArrowDown';
      const step=(vertical ? width:1) * (key==='ArrowUp'||key==='ArrowLeft' ? -1:1);
      const dest=tiles[cursor.i+step];
      if (!dest?.node || (!vertical && Math.floor(dest.i/width)!==Math.floor(cursor.i/width))) return;
      cursor=dest;
      active=dest.entries.find(w=>w.dir===(vertical?'down':'across')) || dest.entries[0];
      update('',true);
    }

    document.addEventListener('keydown', event=>{
      if (event.altKey||event.ctrlKey||event.metaKey||event.defaultPrevented||solved()||
          chooser.open||restart.open||document.documentElement.classList.contains('menu-is-open')) return;
      if (event.target!==document.body && !board.contains(event.target)) return;
      const k=event.key;
      if (/^[a-z]$/i.test(k)) type(k.toUpperCase());
      else if(k==='Backspace'||k==='Delete') erase(k==='Backspace');
      else if(k===' ') changeDirection();
      else if(k.startsWith('Arrow')) move(k);
      else return;
      event.preventDefault();
    },{signal});
    tick();
    run();
    update();
    // Keep the static clue list when a dated puzzle cannot load.
    const printedClues=document.querySelector('.game-notes');
    if (printedClues) printedClues.hidden=true;
    return ()=>{
      pause();
      clearTimeout(winDelay);
      controller.abort();
    };
  }

  let dispose, current, request=0;
  const original = root?.dataset.puzzle || 'today';
  const datedPage = original!=='today';
  const days = () => {
    const day = editionDate();
    return Array.from(editions.keys()).filter(id=>id<=day).sort();
  };

  async function go(id,push=true) {
    if (!id || !editions.has(id) || id>editionDate()) return;
    // Archive HTML has its own canonical address and printed clues. Leave it intact.
    if (datedPage && push) {
      location.assign(puzzleURL(id));
      return;
    }
    const version=++request;
    if (current===id) {
      root?.removeAttribute('aria-busy');
      return;
    }
    root?.setAttribute('aria-busy','true');
    try {
      const data = puzzles.get(id) || await read(editions.get(id));
      if (version!==request) return;
      if (data.id!==id) throw Error('Different edition');
      const model=prepare(data);
      if (!root) return showPreview(data,model,editionDate());
      puzzles.set(id,data);
      if (push) history.pushState(null,'',puzzleURL(id));
      dispose?.();
      dispose=player(data,model,days());
      if (current) {
        const top=root.getBoundingClientRect().top;
        if (top<54) scrollBy({top:top-65,behavior:'instant'});
      }
      current=id;
    } catch (error) {
      if (version!==request) return;
      if (!current) throw error;
      const notice=root.querySelector('.cw-note');
      notice.hidden=false;
      notice.textContent='Couldn’t load that mini. Please try again.';
      if (!push) history.replaceState(null,'',puzzleURL(current));
    } finally {
      if (version===request) root?.removeAttribute('aria-busy');
    }
  }

  (async()=>{
    const pinned = new URL(location.href).searchParams.get('date');
    const archiveID = datedPage && original.match(/\/(\d{4}-\d\d-\d\d)\.json$/)?.[1];
    for (const id of monthly) editions.set(id,home+'data/'+id+'.json');
    try {
      const calendar=await read(todayURL);
      for (const [id,path] of Object.entries(calendar)) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(id) && path===home+'data/'+id+'.json') editions.set(id,path);
      }
    } catch (e) {
      if (!archiveID && !monthly.has(pinned)) throw e;
    }
    if (archiveID) editions.set(archiveID,original);
    const available=days();
    const latest=available.at(-1);
    const id=archiveID || (root && available.includes(pinned) ? pinned : latest);
    if (root && !datedPage && pinned && id!==pinned) history.replaceState(null,'',home);
    if (!id || !available.includes(id)) throw Error('No edition');
    await go(id,false);
    if (root && !datedPage) {
      window.addEventListener('popstate',()=>{
        const date=new URL(location.href).searchParams.get('date');
        go(days().includes(date) ? date : days().at(-1),false);
      });
    }
  })().catch(()=>{
    if (!root) return;
    const message=el('p','','We couldn’t load the crossword. ');
    const archive=el('a','','Browse the archive');
    archive.href='/games/crossword/archive/';
    message.append(archive);
    root.replaceChildren(message,button('cw-tool','Try again',()=>location.reload()));
  });
})();
