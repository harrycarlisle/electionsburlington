/* Check the JS rail with fake fetches and an isolated page. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source = fs.readFileSync(new URL('../breaking-now.js', import.meta.url), 'utf8');

async function render(fields, updates = []) {
  const host = {dataset: {}, classList: {add() {}, remove() {}}, setAttribute() {}, removeAttribute() {}};
  const row = {id: 'alert', headline: 'Test', url: '/test/', publishedAt: new Date().toISOString(), ...fields};
  vm.runInNewContext(source, {
    document: {getElementById: () => host}, setTimeout, clearTimeout, setInterval() {}, AbortController,
    fetch: async url => ({ok: true, json: async () => url.includes('archive') ? {} : {
      mode: 'breaking', items: [row], lifecycleUpdates: updates.map(f => ({...row, ...f}))
    }})
  });
  await new Promise(resolve => setImmediate(resolve));
  return host.hidden ? 'hidden' : host.dataset.state;
}

(async () => {
  const ts = hours => new Date(Date.now() + hours * 3600000).toISOString();
  assert.equal(await render({}), 'breaking');
  for (const invalid of [{publishedAt: ts(2)}, {publishedAt: ts(-37)}, {expiresAt: ts(-1)},
    {status: 'expired'}, {lifecycleStatus: 'cancelled'}, {expiresAt: 'invalid'}, {publishedAt: ''}]) {
    assert.equal(await render(invalid), 'hidden');
  }
  assert.equal(await render({publishedAt: ts(-4)}), 'local-update');
  assert.equal(await render({publishedAt: ts(-72), contextTimestamp: ts(-1)}), 'local-update');
  assert.equal(await render({}, [{status: 'resolved'}]), 'local-update');
  console.log('Breaking window checks passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
