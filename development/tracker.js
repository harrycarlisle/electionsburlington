(() => {
  const $ = id => document.getElementById(id);
  const cards = [...document.querySelectorAll('#projects article')];
  const [query, area, stage] = ['projectQuery','area','stage'].map($);
  const toggle = $('mapToggle'), panel = $('devMap');
  let map, markers;
  function paintMap() {
    if (!map || panel.hidden) return;
    markers.clearLayers();
    const points = [];
    for (const card of cards.filter(c => !c.hidden)) {
      const point = [+card.dataset.lat, +card.dataset.lng];
      points.push(point);
      const anchor = document.createElement('a');
      anchor.href = '#' + card.id;
      anchor.textContent = card.dataset.name + ' · ' + card.dataset.stage;
      L.marker(point,{icon:L.divIcon({className:'dev-dot',iconSize:[20,20]}),title:card.dataset.name})
        .addTo(markers).bindPopup(anchor).getElement().setAttribute('aria-label',card.dataset.name);
    }
    if (points.length) map.fitBounds(points,{padding:[21,21],maxZoom:15,animate:false});
    $('mapText').textContent = points.length ? 'Choose a marker to open a record. Zoom in to separate nearby sites.' : 'No matches. Clear filters to see all locations.';
  }
  const short = {road:'rd',street:'st',drive:'dr',boulevard:'blvd',ave:'ave',avenue:'ave',court:'ct',crescent:'cres',north:'n',east:'e',west:'w',south:'s',center:'centre'};
  const terms = value => (value.toLowerCase().match(/[a-z0-9]+/g) || []).map(w=>short[w] || w);
  function filter() {
    const words = terms(query.value);
    for (const card of cards) {
      const text = terms([card.dataset.name, card.dataset.place, ...Array.from(card.querySelectorAll("p:not(.file-date)"),p=>p.textContent)].join(" "));
      card.hidden = !!((area.value && card.dataset.place !== area.value) ||
        (stage.value && card.dataset.stage !== stage.value) || !words.every(w => text.some(t => w.length < 3 ? t === w : t.startsWith(w))));
    }
    const n = cards.filter(c => !c.hidden).length;
    $('resultCount').textContent = n ? n + ' of ' + cards.length + ' records' : 'No matching records';
    paintMap();
  }
  function reset() {
    area.value = stage.value = query.value = '';
    filter();
  }
  $('resetProjects').addEventListener('click',reset);
  [query,area,stage].forEach(field=>field.addEventListener('input',filter));
  document.addEventListener('click', event=>{
    const a = event.target.closest('a[href^="#"]');
    if (a && cards.some(c=>c.hidden && c.id === a.hash.slice(1))) reset();
  });
  $('devFilters').hidden = toggle.hidden = false;
  filter();

  // Load the interactive view only on request. Keep the local overview if the basemap is unreachable.
  function overview(message) {
    $('staticMap').hidden = false;
    panel.hidden = true;
    toggle.textContent = 'Explore all locations';
    $('mapText').textContent = message || 'Selected sites and GO stations. Locations are approximate.';
  }
  const failed = () => overview('Interactive map unavailable. Use the City application map or search below.');
  function load(tag, href, integrity) {
    const node = document.createElement(tag);
    if (tag === 'link') {node.rel = 'stylesheet';node.href = href;}
    else node.src = href;
    node.integrity = 'sha256-' + integrity;
    node.crossOrigin = 'anonymous';
    return new Promise((resolve,reject)=>{
      node.onload = resolve;
      node.onerror = reject;
      document.head.append(node);
    });
  }
  toggle.addEventListener('click',async ()=>{
    if (!panel.hidden) return overview();
    toggle.disabled = true;
    try {
      if (!window.L) {
        toggle.textContent = 'Opening map…';
        const url = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.';
        await Promise.race([Promise.all([
          load('link',url+'css','p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY='),
          load('script',url+'js','20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=')
        ]), new Promise((_,reject)=>setTimeout(reject,8500))]);
      }
      panel.hidden = false;
      $('staticMap').hidden = true;
      if (!map) {
        map = L.map(panel,{scrollWheelZoom:false}).setView([43.345,-79.815],11);
        let good = false;
        L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',{
          maxZoom:18,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> © <a href="https://carto.com/attributions">CARTO</a>'
        }).on('tileload',()=>{good=true;}).on('load',()=>{
          if (!good) {map?.remove();map=null;failed();}
        }).addTo(map);
        markers = L.layerGroup().addTo(map);
      }
      toggle.textContent = 'Show overview';
      map.invalidateSize();
      paintMap();
    } catch (_) { failed(); }
    finally { toggle.disabled=false; }
  });
})();
