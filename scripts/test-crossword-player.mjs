// Run with node scripts/test-crossword-player.mjs on Node 24+. Exercises the actual local script, JSON and events on a minimal test DOM.
import {readFileSync as read,readdirSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import {mock} from 'node:test';
const home='https://burlingtonnews.ca/games/crossword/', src=read('games/crossword.js','utf8');
const day='2026-12-30', prev='2026-12-29', puzzle=id=>JSON.parse(read('games/crossword/data/'+id+'.json')), answer=id=>puzzle(id).grid.join('').replaceAll('#','');
const settle=()=>new Promise(r=>setImmediate(r)), storage=new Map(), key=id=>'bn-crossword-mini-v2-'+id;
class El extends EventTarget {
  constructor(tag='div'){super();this.tagName=tag.toUpperCase()}
  className='';children=[];dataset={};attrs={};style={setProperty(){}};txt='';hidden=false;disabled=false;open=false;
  classList={contains:k=>this.className.split(/\s+/).includes(k),add:(...k)=>this.className+=' '+k.join(' '),remove:(...k)=>this.className=this.className.split(' ').filter(c=>!k.includes(c)).join(' '),toggle:(k,b)=>{this.classList.remove(k);if(b)this.classList.add(k)}};
  set textContent(s){this.txt=String(s??'');this.children=[]}
  get textContent(){return this.txt+this.children.map(c=>c.textContent??c).join('')}
  set innerHTML(html){this.textContent=html.replace(/<[^>]+>/g,'')}
  get firstChild(){return this.children[0]}
  get options(){return this.children}
  append(...kids){this.children.push(...kids)}
  appendChild(k){this.append(k);return k}
  replaceChildren(...kids){this.children=kids}
  contains(e){return this===e||this.children.some(c=>c.contains?.(e))}
  setAttribute(k,v){this.attrs[k]=String(v)}
  getAttribute(k){return this.attrs[k]}
  removeAttribute(k){delete this.attrs[k]}
  emit(k,v={}){this.dispatchEvent(Object.assign(new Event(k),v))}
  click(){assert(!this.disabled,this.textContent+' disabled');this.emit('click')}
  focus(){} select(){} scrollIntoView(){} getBoundingClientRect(){return {top:55,left:1,height:200,width:250,bottom:255}}
  showModal(){this.open=true} close(){this.open=false;this.emit('close')}
  all(){return [this,...this.children.flatMap(c=>c.all?.()||[])]}
  querySelectorAll(q){return this.all().filter(e=>q[0]==='.'?e.classList.contains(q.slice(1)):e.tagName===q.toUpperCase())}
  querySelector(q){return this.querySelectorAll(q)[0]}
}
let now,root,doc,win,shared,loc,requested;
const node=(q,r=root)=>{const x=r.querySelector(q);assert(x,'Missing '+q+': '+r.textContent.slice(0,180));return x};
const btn=(q,r=root)=>{const x=r.all().find(e=>e.tagName==='BUTTON'&&q.test(e.attrs['aria-label']||e.textContent));assert(x,'Missing '+q);return x};
const tick=ms=>mock.timers.tick(ms), type=text=>{for(const c of text)doc.emit('keydown',{key:c})};
const glyphs=()=>root.querySelectorAll('.cw-glyph').map(g=>g.textContent).join('');
const clock=()=>node('.cw-clock').textContent.match(/\d+:\d\d/)?.[0];
const check=(id,txt='',time='00:00')=>{
  const {title}=puzzle(id);
  assert.equal(root.querySelectorAll('h1').length,1);
  assert.equal(node('h1').textContent,title);
  assert.equal(node('.cw-top').textContent.split(title).length,2);
  assert(doc.title.startsWith(title+' · Burlington Mini · '));
  assert.equal(node('select').value,id);assert.equal(root.querySelectorAll('.cw-cell').length,answer(id).length);assert.equal(root.querySelectorAll('.cw-pick').length,10);assert.equal(glyphs(),txt);if(time)assert.equal(clock(),time)};
const hide=b=>{doc.hidden=b;doc.visibilityState=b?'hidden':'visible';doc.emit('visibilitychange')};
const back=()=>btn(/^Previous puzzle/i),next=()=>btn(/^Next puzzle/i);
async function start(path='',iso='2026-12-30T14:00:00Z',mode='native'){
  mock.timers.reset();now=Date.parse(iso);mock.timers.enable({apis:['Date','setTimeout','setInterval'],now});
  root=new El();root.dataset.puzzle='today';doc=new El();doc.body=doc;doc.documentElement=new El('html');doc.hidden=false;doc.visibilityState='visible';doc.append(root);
  doc.getElementById=id=>id==='crossword'?root:null;doc.createElement=tag=>new El(tag);doc.createElementNS=(_,tag)=>new El(tag);
  loc=new URL(path||home,home);win=new El();shared=[];requested=[];
  const nav=async payload=>{if(mode==='cancel')throw new DOMException('cancel','AbortError');shared.push(payload)};
  Object.assign(win,{window:win,document:doc,location:loc,URL,Date,URLSearchParams,console,Event,AbortController,DOMException,
    setTimeout,clearTimeout,setInterval,clearInterval,requestAnimationFrame:f=>setTimeout(f,16),cancelAnimationFrame:clearTimeout,
    performance:{now:()=>Date.now()-now},innerHeight:820,innerWidth:1280,matchMedia:()=>({matches:false}),scrollTo(){},scrollBy(){},
    navigator:{share:['copy','manual'].includes(mode)?undefined:nav,canShare:()=>true,clipboard:mode==='manual'?null:{writeText:async t=>shared.push(t)}},
    localStorage:{getItem:k=>{if(mode==='blocked')throw Error('Storage unavailable');return storage.get(k)??null},setItem:(k,v)=>{if(mode==='blocked')throw Error('Storage unavailable');storage.set(k,v)},removeItem:k=>storage.delete(k)},
    history:{pushState:(_,__,url)=>loc.href=new URL(url,loc.href).href,replaceState:(_,__,url)=>loc.href=new URL(url,loc.href).href},
    fetch:async u=>{const {pathname}=new URL(u,home);requested.push(pathname);return {ok:true,json:async()=>JSON.parse(read('.'+pathname))}}
  });
  runInNewContext(src,win,{filename:'games/crossword.js'});await settle();
}
async function tests(){
  await start();check(day);assert(next().disabled);
  assert(!node('select').options.some(o=>o.value>day));
  assert.equal(node('h1').textContent,'On the Move');
  assert(!node('.cw-top').textContent.includes('Burlington Mini'));
  const tools=btn(/^Tools$/);
  tools.click();assert.equal(tools.getAttribute('aria-expanded'),'true');
  node('.cw-tools').emit('keydown',{key:'Escape'});
  assert.equal(tools.getAttribute('aria-expanded'),'false');
  tools.click();doc.emit('pointerdown');
  assert.equal(tools.getAttribute('aria-expanded'),'false');
  console.log('PASS single edition heading, tool menu opens and dismisses');
  tick(3500);check(day);const s=answer(day);type(s.slice(0,3));tick(3400);check(day,s.slice(0,3),'00:03');
  hide(true);tick(60000);hide(false);tick(2000);check(day,s.slice(0,3),'00:05');
  back().click();await settle();check(prev);assert.equal(loc.searchParams.get('date'),prev);
  type(answer(prev).slice(0,2));tick(9100);next().click();await settle();check(day,s.slice(0,3),'00:05');
  console.log('PASS day filter, date arrows, hidden tab pause, separate clocks and progress');
  win.emit('pagehide');await start();check(day,s.slice(0,3),'00:05');
  type(s.slice(3,-1)+(s.at(-1)==='Z'?'Y':'Z'));tick(2200);
  assert(!node('.cw-win').open);btn(/^Check$/).click();assert.equal(root.querySelectorAll('.cw-error').length,1);
  type(s.at(-1));tick(2000);const dialog=node('.cw-win');assert(dialog.open);assert.equal(glyphs(),s);
  const stopped=clock();assert.match(dialog.textContent,new RegExp(stopped));tick(10000);assert.equal(clock(),stopped);
  assert.equal(shared.length,0);btn(/share/i,dialog).click();await settle();assert.equal(shared.length,1);
  console.log('PASS corrected grid, win, frozen time; simulated share payload',shared[0]);
  assert(dialog.textContent.includes(puzzle(day).title));
  assert.match(shared[0].text,/No reveals\nThink you can beat it\?/);
  const msg=shared[0];assert.equal(msg.title,'Burlington Mini');assert.match(msg.text,/I did the Burlington Mini\./);assert(msg.text.includes(puzzle(day).title));assert(!msg.text.includes(s));
  const link=msg.url||msg.text.match(/https?:\/\/\S+/)[0];assert.equal(new URL(link).searchParams.get('date'),day);
  dialog.close();await start();tick(3000);check(day,s,stopped);assert(!node('.cw-win').open);
  btn(/^Restart$/).click();btn(/^Clear puzzle$/).click();tick(2000);check(day);
  back().click();await settle();check(prev,answer(prev).slice(0,2),'00:09');
  console.log('PASS solved reload, restart, prior puzzle restored');
  storage.clear();await start(link,'2026-12-31T14:00:00Z','copy');check(day);type(s[0]);tick(70000);type(s.slice(1));tick(3000);
  btn(/share/i,node('.cw-win')).click();await settle();assert.equal(shared.length,1);assert(shared[0].includes(link));assert(shared[0].includes('Burlington Mini'));assert(shared[0].includes(puzzle(day).title));assert(shared[0].includes('01:10'));
  storage.clear();await start('?date=2027-01-03','2026-12-30T10:58:00Z','cancel');check(prev);assert(next().disabled);assert(!requested.some(p=>p.includes('2027')));
  type(answer(prev));tick(2000);btn(/share/i,node('.cw-win')).click();await settle();assert.equal(shared.length,0);
  console.log('PASS next-day pinned URL, clipboard fallback, future URL blocked before Toronto 6 a.m., cancelled share');
  storage.clear();await start('?date=2026-01-01');check('2026-01-01');assert(back().disabled);
  const select=node('select');select.value='2026-12-01';select.emit('change');await settle();check('2026-12-01');
  next().click();await settle();check('2026-12-27');back().click();await settle();check('2026-12-01');
  console.log('PASS first boundary, date selection, monthly to daily and back');
  loc.href=home+'?date='+prev;win.emit('popstate');await settle();check(prev);
  loc.href=home;win.emit('popstate');await settle();check(day);
  console.log('PASS browser history date restoration');
  storage.clear();await start('','2026-12-30T14:00Z','manual');
  const recent='bn-mini-recent-v1';
  storage.set(recent,JSON.stringify([27,28,29].map(d=>({id:'2026-12-'+d,seconds:50}))));
  type(s[0]);tick(27000);type(s.slice(1));tick(2000);
  const result=node('.cw-win');assert.match(result.textContent,/46%/);assert(!result.textContent.includes('other players'));
  btn(/share/i,result).click();await settle();const box=node('.cw-copy',result);assert(!box.hidden&&box.value.includes(link));
  console.log('PASS real personal 3-puzzle comparison, manual copy fallback');
  storage.clear();await start();btn(/^Reveal$/).click();btn(/^Reveal letter$/).click();tick(5000);type(s.slice(1));tick(2000);
  assert.equal(glyphs(),s);assert.equal(storage.has(recent),false);
  btn(/share/i,node('.cw-win')).click();await settle();assert.match(shared[0].text,/1 letter revealed/);
  storage.clear();await start();
  for (let i=0;i<5;i++){btn(/^Reveal$/).click();btn(/^Reveal word$/).click()}
  tick(1500);assert(node('.cw-win').open);assert.equal(storage.has(recent),false);
  btn(/share/i,node('.cw-win')).click();await settle();assert.match(shared[0].text,/All letters revealed/);assert.match(shared[0].text,/I tried the Burlington Mini/);
  assert(!shared[0].text.includes('beat it'));
  console.log('PASS partial and full reveals disclosed and excluded from personal times');
  storage.clear();storage.set(key(day),JSON.stringify({signature:puzzle(day).grid.join('/'),letters:s[0]+'-'.repeat(s.length-1),hints:[],entry:0,position:3}));
  await start();assert.equal(glyphs(),s[0]);type(s.slice(1));tick(2000);assert(node('.cw-win').open);
  await start('','2026-12-30T14:00:00Z','blocked');assert.equal(glyphs(),'');type(s);tick(2000);assert(node('.cw-win').open);
  console.log('PASS existing pre-timer progress and storage unavailable');
  storage.clear();
  const days=readdirSync('games/crossword/data').filter(k=>/^202[67]-[0-9-]+\.json$/.test(k)).map(k=>k.replace('.json','')).sort();
  await start('?date='+days[0],days.at(-1)+'T14:00:00Z');
  for (const [i,id] of days.entries()){
    if(i){next().click();await settle()}
    check(id);type(answer(id));tick(1400);const popup=node('.cw-win');assert(popup.open);assert.equal(glyphs(),answer(id));popup.close();
  }
  assert(days.length>=22);
  console.log('PASS all',days.length,'editions via Next puzzle and keyboard entry');
}
try{await tests()}finally{mock.timers.reset()}
