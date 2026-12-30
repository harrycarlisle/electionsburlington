(() => {
  'use strict';

  const root = document.getElementById('crossword');
  const preview = document.getElementById('puzzlePreview');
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

  function player(data,{tiles,entries,play,width}) {
    const key = 'bn-crossword-mini-v2-' + data.id;
    const signature = data.grid.join('/');
    let canSave = true;
    let active = entries[0], cursor = active.cells[0], checked = false;
    const empty = t => !t.value;
    const solved = () => play.every(t=>t.value === t.answer);
    const start = word => word.cells.find(empty) || word.cells[0];
    try {
      const state = JSON.parse(localStorage.getItem(key));
      if (state?.signature === signature && state.letters?.length === play.length) {
        play.forEach((tile,i)=>{
          const value = state.letters[i];
          if (/^[A-Z]$/.test(value)) tile.value = value;
          tile.revealed = Boolean(state.hints?.includes(i));
        });
        active = entries[state.entry] || active;
        cursor = active.cells.find(t=>t.i===state.position) || start(active);
      }
    } catch (_) { canSave=false; }

    function save() {
      if (!canSave) return;
      try {
        localStorage.setItem(key,JSON.stringify({
          signature, letters:play.map(t=>t.value || '-').join(''),
          hints:play.flatMap((t,i)=>t.revealed ? [i] : []),
          entry:entries.indexOf(active),position:cursor.i
        }));
      } catch (_) { canSave=false; }
    }

    const title = el('div','cw-date');
    title.append(el('time','',data.label),el('strong','',data.title));
    title.firstChild.dateTime = data.id;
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
    top.append(title,actions);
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
    const finishTitle=el('strong','','Puzzle complete');
    const finishNote=el('span');
    const archive=el('a','','Choose another puzzle');
    archive.href='/games/crossword/archive/';
    done.append(finishTitle,finishNote,archive);
    left.append(board,currentClue,status,keyboard,done);
    layout.append(left,rail);
    const help=el('details','cw-help');
    help.append(el('summary','','How to play'),el('p','','Choose a clue or square. Tap a crossing twice to switch direction. Type letters or use the on-screen keys. On a computer, use the arrow keys to move and Space to switch direction. Check flags incorrect letters. Reveal marks the letters it fills with a dot.'));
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
    restart.append(el('strong','','Clear this puzzle?'),el('p','','This will erase your progress for '+data.label+'.'),
      cancel(restart),button('cw-tool','Clear puzzle',()=>{
        for(const tile of play) { tile.value='';tile.revealed=false; }
        active=entries[0];cursor=start(active);checked=false;restart.close();update('',true);
      }));
    root.replaceChildren(top,layout,help,note,chooser,restart);

    function update(message='',focus=false) {
      const complete = solved();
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
        const hints=play.filter(t=>t.revealed).length;
        finishNote.textContent=entries.length+' answers · '+(hints ? hints+' revealed '+(hints===1?'letter':'letters'):'Solved without reveals');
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
      cursor.value=letter;
      checked=false;
      advance();
    }

    function hint(cells) {
      chooser.close();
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
    });
    update();
  }

  (async()=>{
    let path=root?.dataset.puzzle || 'today', expected;
    const day=editionDate();
    if (path==='today') {
      const calendar=await read(todayURL);
      const id=Object.keys(calendar).filter(id=>/^\d{4}-\d{2}-\d{2}$/.test(id)&&id<=day).sort().pop();
      if (!id) throw Error('No edition');
      expected = id;
      path=calendar[id];
    }
    const data=await read(path);
    if (expected && data.id !== expected) throw Error('Different edition');
    const model=prepare(data);
    if (root) player(data,model);
    else showPreview(data,model,day);
  })().catch(()=>{
    if (!root) return;
    const message=el('p','','We couldn’t load the crossword. ');
    const archive=el('a','','Browse the archive');
    archive.href='/games/crossword/archive/';
    message.append(archive);
    root.replaceChildren(message,button('cw-tool','Try again',()=>location.reload()));
  });
})();
