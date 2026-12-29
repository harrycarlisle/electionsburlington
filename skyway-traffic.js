import {BURLINGTON_ROUTE_ORIGIN, clipPolyline, incidentMatchesRoute, selectRouteCameras} from '/lib/traffic-route.js';

const el = id => document.getElementById(id);
const destination = el('destination');
const choice = el('cameraChoice');
const shot = el('roadShot');
const params = new URLSearchParams(location.search);
const skyway = params.get('focus') === 'skyway';
const requested = params.get('destination') || params.get('route') || (skyway ? 'hamilton' : 'toronto');
if ([...destination.options].some(option => option.value === requested)) destination.value = requested;
const east = () => ['toronto', 'oakville'].includes(destination.value);
let surface, inventory, routes, cameras = [], line = [], index = 0;
let map, tiles, markers, path, request = 0, deadline;
const active = () => cameras[index];
const name = camera => camera.officialName || camera.cameraName || camera.displayName || 'Highway camera';
const same = (a,b) => String(a) === String(b);
const cameraURL = cam => 'https://511on.ca/map/Cctv/' + encodeURIComponent(cam.viewId);

function readRoute(keepSkyway) {
  const id = destination.value;
  const fullLine = routes?.routes?.[id]?.polyline || [];
  const clip = clipPolyline(fullLine, BURLINGTON_ROUTE_ORIGIN);
  line = clip.line;
  const available = surface?.routes?.[id]?.cameras || [];
  const options = {start: BURLINGTON_ROUTE_ORIGIN, fullLine, startIndex: clip.startIndex, max: 999};
  let items = selectRouteCameras(id, available, inventory, line, options);
  // A few routes include the first two eastbound cameras behind the westbound departure.
  if (!east()) items = items.filter(cam => !(cam.longitude > BURLINGTON_ROUTE_ORIGIN.lon + .003 && cam.latitude > BURLINGTON_ROUTE_ORIGIN.lat));
  const bridge = inventory.find(cam => same(cam.viewId, east() ? 12 : 10));
  if (bridge && keepSkyway && !items.some(cam => same(cam.viewId, bridge.viewId))) {
    items.unshift(bridge);
  }
  return items;
}

function status() {
  const block = el('routeStatus');
  const age = Date.now() - Date.parse(surface?.generatedAt);
  const route = surface?.routes?.[destination.value];
  const current = age >= 0 && age < 15*60000;
  const reports = current ? (route?.incidents || []).filter(item =>
    item.title && incidentMatchesRoute(item, destination.value) &&
    (!item.endTime || Date.parse(item.endTime) > Date.now())) : [];
  block.hidden = !reports.length;
  block.replaceChildren();
  const wanted = params.get('incident');
  if (wanted) reports.sort((a,b)=>Number(same(b.id,wanted))-Number(same(a.id,wanted)));
  for (const item of reports.slice(0,3)) {
    const line = document.createElement('div');
    line.textContent = item.title;
    block.append(line);
  }
}

function message(text) {
  const p = document.createElement('p');
  p.textContent = text;
  shot.replaceChildren(p);
}

// Ontario 511 sometimes serves a white “no feed” card with HTTP 200.
function placeholder(img) {
  if (img.naturalWidth !== 540 || img.naturalHeight !== 330) return false;
  try {
    const canvas = document.createElement('canvas');
    canvas.width=32;
    canvas.height=20;
    const context=canvas.getContext('2d');
    context.drawImage(img,0,0,32,20);
    const pixels=context.getImageData(0,0,32,20).data;
    let white=0;
    for (let i=0;i<pixels.length;i+=4) {
      if (Math.min(pixels[i],pixels[i+1],pixels[i+2])>246) white++;
    }
    return white>460;
  } catch (_) {
    return false;
  }
}

function loadPhoto(again = false) {
  const cam = active();
  const serial = ++request;
  clearTimeout(deadline);
  if (!cam) return;
  const img = new Image();
  img.alt = 'Ontario 511 highway camera at ' + name(cam);
  img.decoding = 'async';
  img.crossOrigin = 'anonymous';
  img.referrerPolicy = 'no-referrer';
  const state = el('fetchStatus');
  state.textContent = again ? 'Refreshing…' : 'Getting image…';
  if (!again) message('Loading camera…');
  el('large').href = cameraURL(cam);
  el('large').textContent = 'Open full image';
  const fail = () => {
    if (serial !== request) return;
    ++request;
    clearTimeout(deadline);
    message('Camera unavailable. Try another location or refresh this view.');
    state.textContent = 'Image unavailable';
    el('large').textContent = 'Check Ontario 511';
    el('large').href = 'https://511on.ca/';
  };
  img.onerror = () => {
    if (serial !== request) return;
    if (!img.hasAttribute('crossorigin')) return fail();
    // A provider without CORS support can still serve an ordinary image.
    img.removeAttribute('crossorigin');
    img.src = cameraURL(cam);
  };
  img.onload = () => {
    if (serial !== request) return;
    clearTimeout(deadline);
    if (!img.naturalWidth || placeholder(img)) return fail();
    shot.replaceChildren(img);
    const now = new Date().toLocaleTimeString('en-CA',{timeZone:'America/Toronto',hour:'numeric',minute:'2-digit'});
    state.textContent = 'Retrieved ' + now + ' ET · Refreshes every minute';
  };
  deadline = setTimeout(fail,12000);
  img.src = cameraURL(cam) + '?t=' + (again ? Date.now() : Math.floor(Date.now()/20000));
}

function choose(i,update=true) {
  if (!cameras.length) return;
  index = (i + cameras.length) % cameras.length;
  choice.selectedIndex = index;
  el('locationText').textContent = choice.options[index].textContent.replace('Fort Erie', 'Fort\u00a0Erie').replace('-bound', '\u2011bound');
  el('position').textContent = (index+1)+' of '+cameras.length;
  if (update) {
    const url = new URL(location.href);
    if (url.searchParams.get('destination') !== destination.value) url.searchParams.delete('incident');
    url.searchParams.delete('route');
    url.searchParams.delete('focus');
    url.searchParams.set('destination', destination.value);
    url.searchParams.set('camera', active().viewId);
    history.replaceState(null,'',url);
  }
  loadPhoto();
  if (map) {
    const point = [active().latitude,active().longitude];
    if (!map.getBounds().contains(point)) map.panTo(point,{animate:false});
    paintMarkers();
  }
}

function render(preferred,keepSkyway=false) {
  cameras = readRoute(keepSkyway);
  const label = destination.selectedOptions[0].textContent;
  el('mapHeading').textContent = 'Burlington to ' + label;
  status();
  choice.replaceChildren(...cameras.map((cam,i) => new Option((i+1)+' · '+name(cam),cam.viewId)));
  const missing = !cameras.length;
  choice.disabled = el('refreshCam').disabled = missing;
  el('prevCam').disabled = el('nextCam').disabled = cameras.length<2;
  if (!missing) {
    choose(Math.max(0,cameras.findIndex(c => same(c.viewId,preferred))));
  } else {
    ++request;
    clearTimeout(deadline);
    choice.add(new Option('No cameras available'));
    el('locationText').textContent = 'No cameras available';
    el('position').textContent = '';
    el('fetchStatus').textContent = '';
    message('Cameras are unavailable for this route. Choose another route or use Ontario 511.');
    el('large').href = 'https://511on.ca/';
    el('large').textContent = 'Open Ontario 511 ↗';
  }
  drawMap();
}

function tileLayer() {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'dark_all' : 'light_all';
  return window.L.tileLayer('https://{s}.basemaps.cartocdn.com/'+theme+'/{z}/{x}/{y}{r}.png',{maxZoom:18});
}
function mapUnavailable(){
  if (!map) el('routeMap').textContent = 'Map unavailable. Select a camera by location.';
  el('mapHint').hidden = !cameras.length;
  el('mapHint').textContent = 'You can still select a camera by location.';
  if (!cameras.length && !map) el('routeMap').textContent = 'Route map unavailable.';
}
function drawMap(){
  if (!window.L || !line.length) return mapUnavailable();
  const L = window.L;
  if (!map) {
    el('routeMap').replaceChildren();
    map = L.map('routeMap',{scrollWheelZoom:false, attributionControl:false,zoomControl:false});
    L.control.zoom({position:'topright'}).addTo(map);
    tiles = tileLayer().addTo(map);
    markers = L.layerGroup().addTo(map);
    map.on('moveend',paintMarkers);
    new MutationObserver(() => {
      map.removeLayer(tiles);
      tiles=tileLayer().addTo(map);
    }).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  }
  el('mapHint').hidden = !cameras.length;
  el('mapHint').textContent = 'Choose a marker to see its camera. Zoom in for more locations.';
  if (path) map.removeLayer(path);
  path = L.polyline(line,{color:'#377fba',weight:4}).addTo(map);
  const bounds = path.getBounds();
  if (active()) bounds.extend([active().latitude,active().longitude]);
  map.fitBounds(bounds,{padding:[25,25],maxZoom:13,animate:false});
  paintMarkers();
}
function paintMarkers() {
  if (!map || !markers) return;
  markers.clearLayers();
  const occupied = [];
  // Place the chosen camera first and avoid covering it with the next one.
  const order = cameras.map((_,i)=>i).sort((a,b)=>Number(b===index)-Number(a===index));
  for (const i of order) {
    const cam = cameras[i];
    const point = [cam.latitude,cam.longitude];
    if (!map.getBounds().contains(point)) continue;
    const xy=map.latLngToContainerPoint(point);
    if (occupied.some(pos=>pos.distanceTo(xy)<42)) continue;
    occupied.push(xy);
    const size = i===index ? 36 : 30;
    const label = (i+1)+' · '+name(cam);
    const icon=window.L.divIcon({className:'route-puck'+(i===index?' is-selected':''),html:String(i+1),iconSize:[size,size]});
    const marker=window.L.marker(point,{icon,title:label,alt:label});
    marker.on('click',()=>{
      choose(i);
      choice.focus({preventScroll:true});
      if (matchMedia('(max-width:760px)').matches) choice.scrollIntoView({block:'center'});
    });
    markers.addLayer(marker);
    marker.getElement()?.setAttribute('aria-label',label);
  }
}

destination.addEventListener('change',()=>render());
choice.addEventListener('change',()=>choose(choice.selectedIndex));
el('prevCam').addEventListener('click',()=>choose(index-1));
el('nextCam').addEventListener('click',()=>choose(index+1));
el('refreshCam').addEventListener('click',()=>loadPhoto(true));
let start;
shot.addEventListener('touchstart',e=>{start=e.touches.length===1 ? e.touches[0] : null},{passive:true});
shot.addEventListener('touchend',e=>{
  if (!start || !e.changedTouches.length) return;
  const dx=e.changedTouches[0].clientX-start.clientX;
  const dy=e.changedTouches[0].clientY-start.clientY;
  if (Math.abs(dx)>45 && Math.abs(dx)>Math.abs(dy)*1.6) choose(index+(dx<0?1:-1));
  start=null;
},{passive:true});

const read = file => fetch('/data/traffic-'+file+'.json',{cache:'no-cache',signal:AbortSignal.timeout?.(10000)})
  .then(response=>response.ok ? response.json() : null).catch(()=>null);
inventory=[];
el('mapLibrary').addEventListener('load',()=>{if (routes) drawMap()});
Promise.all(['cameras','surface','routes'].map(read)).then(([doc,data,geometry])=>{
  inventory = doc?.cameras || [];
  surface=data;
  routes=geometry;
  const cam=params.get('camera');
  const bridge=skyway || ['10','12'].includes(cam);
  render(cam || (bridge ? (east()?12:10) : null),bridge);
});
async function refresh(){
  if (document.hidden) return;
  loadPhoto(true);
  status();
  const latest = await read('surface');
  if (latest && (!surface || Date.parse(latest.generatedAt) >= Date.parse(surface.generatedAt))) {
    surface = latest;
    status();
  }
}
setInterval(refresh,60000);
document.addEventListener('visibilitychange',refresh);
