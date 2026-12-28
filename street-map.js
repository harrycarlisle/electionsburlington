(() => {
  const panel = document.getElementById('street-map');
  if (!panel) return;
  const picker = panel.querySelector('select');
  const picture = panel.querySelector('img');
  const caption = panel.querySelector('.map-location');
  const note = panel.querySelector('.map-note');
  const satellite = panel.querySelector('.satellite');
  const controls = [...panel.querySelectorAll('button[data-scale]')];
  function choose(id, scale) {
    picker.value = id;
    const street = picker.selectedOptions[0];
    if (!street) return;
    const area = scale === 'area';
    controls.forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.scale === scale)));
    const label = street.textContent + ' · ' + street.dataset.area;
    caption.textContent = label;
    note.textContent = street.dataset.note;
    picture.alt = label + (area ? ' in the surrounding neighbourhood' : ' from above') + ', highlighted in orange.';
    picture.src = '/assets/streets/' + street.value + (area ? '-area' : '') + '.svg';
    const view = new URL('https://www.google.com/maps/@');
    view.search = new URLSearchParams({api:1,map_action:'map',center:street.dataset.center,zoom:Number(street.dataset.zoom)-(area ? 2 : 0),basemap:'satellite'});
    satellite.href = view.href;
    satellite.setAttribute('aria-label','Open satellite view of ' + street.textContent + ' in Google Maps');
  }
  picker.addEventListener('change', () => choose(picker.value, controls.find(btn => btn.getAttribute('aria-pressed') === 'true').dataset.scale));
  controls.forEach(btn => btn.addEventListener('click', () => choose(picker.value, btn.dataset.scale)));
  document.querySelectorAll('.map-jump').forEach(link => link.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    choose(link.dataset.street,'detail');
    picker.focus({preventScroll:true});
    panel.scrollIntoView({block:'start'});
  }));
  choose(picker.value,'detail');
  panel.querySelector('.map-toolbar').hidden = false;
})();
