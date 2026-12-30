// Run with node scripts/test-search-hints.mjs. Use a controlled clock, no network or DOM dependency.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

class Element extends EventTarget {
  dataset = {};
  attributes = {};
  value = '';
  isConnected = true;
  hidden = false;
  clientWidth = 116;
  classList = Object.assign(new Set(), {
    toggle(name, on) { if (on) this.add(name); else this.delete(name); },
    remove(name) { this.delete(name); }
  });
  get scrollWidth() { return Math.max(this.clientWidth, this.textContent.length * 8); }
  setAttribute(name, value) { this.attributes[name] = value; }
  hasAttribute(name) { return name in this.attributes; }
  fire(type) { this.dispatchEvent(new Event(type)); }
}

function setup({drawer=false, rotate=true, reduced=false, value='', width=116}={}) {
  const form = new Element(), input = new Element(), popover = new Element();
  const document = new Element(), motion = new Element(), window = new Element();
  const results = new Element(), suggestions = new Element();
  motion.matches = reduced;
  form.clientWidth = width;
  input.value = value;
  document.createElement = () => new Element();
  form.insertBefore = node => { form.hint = node; };
  form.querySelector = key => ({
    'input[type="search"], input': input, '.search-popover': popover,
    '.search-results': results, '.search-suggestions': suggestions
  })[key];
  let id = 0, resize;
  const jobs = new Map();
  window.setTimeout = (fn, ms) => { jobs.set(++id, {fn, ms}); return id; };
  window.setInterval = (fn, ms) => { jobs.set(++id, {fn, ms, repeat:true}); return id; };
  window.clearTimeout = window.clearInterval = key => jobs.delete(key);
  window.ResizeObserver = class {
    constructor(fn) { resize = fn; }
    observe(node) { assert.equal(node, form); }
  };
  const location = {pathname:'/',search:''};
  runInNewContext(readFileSync('site-search.js','utf8'), {
    window, location, document, matchMedia: () => motion, URLSearchParams, Event, AbortController,
    ResizeObserver: window.ResizeObserver, fetch: async () => ({ok:false})
  });
  const api = window.BurlingtonSearch;
  const options = {homepage:!drawer, drawer, rotate};
  api.install(form, options);
  api.install(form, options);
  function tick(ms) {
    const tasks = [...jobs].filter(([,job]) => job.ms === ms);
    assert.equal(tasks.length, 1, 'One timer for ' + ms);
    for (const [key,job] of tasks) { if (!job.repeat) jobs.delete(key); job.fn(); }
  }
  const active = () => [...jobs.values()].filter(job => job.ms <= 220 || job.repeat).length;
  return {api,form,input,document,tick,active,resize,motion,location,suggestions};
}

for (const drawer of [false, true]) {
  const {api,form,input,tick,document,active,resize,motion,location,suggestions} = setup({drawer});
  const list = drawer ? api.DRAWER_PROMPTS : api.HOME_PROMPTS;
  const hint = form.hint;
  assert.equal(input.attributes['aria-label'], 'Search Burlington News');
  assert.equal(hint.attributes['aria-hidden'], 'true');
  assert.equal(hint.textContent, 'This weekend');
  assert.equal(input.value, '');
  assert.equal(active(), 1);
  assert.equal(suggestions.hidden, drawer);
  assert.doesNotMatch(suggestions.innerHTML, /Best tacos/);
  for (const example of list) {
    assert.equal(hint.textContent, example);
    assert.doesNotMatch(example, /Search|[“”]/);
    assert.ok(api.intentHref(example), 'Working shortcut for ' + example);
    tick(5000);
    assert.ok(hint.classList.has('is-hidden'));
    tick(220);
    assert.ok(!hint.classList.has('is-hidden'));
  }
  assert.equal(hint.textContent, list[0]);
  tick(5000);
  document.activeElement = input;
  input.fire('focus');
  assert.equal(input.placeholder, 'Search');
  assert.equal(active(), 0);
  assert.ok(hint.hidden);
  input.value='This weekend';
  input.fire('input');
  form.fire('submit');
  assert.equal(location.href, '/explore/weekend/');
  document.activeElement = null;
  input.fire('blur');
  assert.equal(active(), 0);
  assert.equal(input.value, 'This weekend');
  input.value = '';
  input.fire('input');
  assert.equal(active(), 1);
  assert.ok(!hint.hidden);
  motion.matches = true;
  motion.fire('change');
  assert.equal(active(), 0);
  assert.ok(!hint.hidden);
  motion.matches = false;
  motion.fire('change');
  tick(5000);
  document.hidden=true;
  document.fire('visibilitychange');
  assert.equal(active(), 0);
  document.hidden=false;
  document.fire('visibilitychange');
  hint.clientWidth=60;
  resize();
  assert.equal(hint.textContent, 'Search');
  form.clientWidth=0;
  resize();
  assert.equal(active(), 0);
  form.clientWidth=hint.clientWidth=152;
  resize();
  assert.equal(active(), 1);
  assert.equal(hint.textContent, list[0]);
}

const cold = setup({width:0, drawer:true});
assert.equal(cold.active(), 0);
cold.form.clientWidth = 170;
cold.resize();
assert.equal(cold.active(), 1);
assert.equal(cold.form.hint.textContent,'This weekend');
assert.equal(setup({rotate:false}).form.hint, undefined);
assert.equal(setup({reduced:true}).active(), 0);
assert.equal(setup({value:'Appleby'}).form.hint.hidden, true);
console.log('PASS home and drawer rotation, interruption, text entry, reduced motion, sizing, visibility and routes');
