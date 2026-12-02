'use strict';

const byId = id => document.getElementById(id);
const mobile = matchMedia('(max-width: 760px)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const params = new URLSearchParams(location.hash.slice(1));
const home = [-6.4, 106.8];
const view = (params.get('view') || '').split(',').map(Number);
const validView = view.length === 3 && view.every(Number.isFinite) && Math.abs(view[0]) <= 85 && Math.abs(view[1]) <= 180;
const map = L.map('map', {
  zoomControl: false, zoomSnap: 0.25, zoomDelta: 0.5, wheelPxPerZoomLevel: 90,
  minZoom: 3, maxZoom: 19, zoomAnimation: !reduced.matches
}).setView(validView ? view.slice(0, 2) : home, validView ? view[2] : 10);
byId('metric-scale').append(L.control.scale({ position: 'bottomright', imperial: false }).addTo(map).getContainer());
map.attributionControl.setPrefix(false);
map.attributionControl.addAttribution('<a href="https://www.openstreetmap.org/copyright">Data © OpenStreetMap</a>');

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

const esri = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
const tile = '/MapServer/tile/{z}/{y}/{x}';
const paneFor = { admin: 'boundaryPane', rail: 'railPane', river: 'riverPane', canal: 'riverPane', node: 'nodePane', join: 'nodePane' };
for (const [name, z] of Object.entries({ roadsPane: 250, boundaryPane: 350, railPane: 380, riverCasingPane: 400, riverPane: 410, nodePane: 450, labelsOverlayPane: 620 })) {
  map.createPane(name).style.zIndex = z;
}
map.getPane('roadsPane').style.pointerEvents = 'none';
map.getPane('labelsOverlayPane').style.pointerEvents = 'none';
map.getPane('riverCasingPane').style.pointerEvents = 'none';
const riverPalettes = {
  light: { stroke: '#4a89dc', opacity: 0.85, casing: 'rgba(255, 255, 255, 0.35)' },
  satellite: { stroke: '#5b9bd5', opacity: 0.88, casing: 'rgba(10, 15, 25, 0.45)' },
  dark: { stroke: '#4682b4', opacity: 0.88, casing: 'rgba(15, 23, 42, 0.5)' }
};

const roads = 'Reference/World_Transportation';
const bases = {
  light: { label: 'Peta Bersih', services: ['Canvas/World_Light_Gray_Base', roads, 'Canvas/World_Light_Gray_Reference'], attribution: 'Tiles © Esri and contributors' },
  satellite: { label: 'Satelit', services: ['World_Imagery', roads, 'Reference/World_Boundaries_and_Places'], roadsOpacity: 0.92, labelOpacity: 0.72, attribution: 'Esri, Maxar, Earthstar Geographics and contributors' },
  dark: { label: 'Mode Gelap', services: ['Canvas/World_Dark_Gray_Base', roads, 'Canvas/World_Dark_Gray_Reference'], roadsOpacity: 0.85, attribution: 'Tiles © Esri and contributors' }
};
byId('bases').addEventListener('pointerenter', event => {
  if (event.pointerType === 'mouse' && matchMedia('(hover: hover)').matches) {
    togglePanel('base-menu', 'tray', true);
  }
});
byId('bases').addEventListener('pointerleave', () => {
  if (!byId('bases').contains(document.activeElement)) togglePanel('base-menu', 'tray', false);
});
let ready = false;
let requestedBase;
let activeBase;
let tiles;
let selected;
let preview;
let wikiRequest;
let returnFocus;
let noticeTimer;

function announce(message) {
  byId('notice').textContent = message;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { byId('notice').textContent = ''; }, 5500);
}

function thumbnail(button, key) {
  const { label, services } = bases[key];
  const image = new Image(68, 64);
  image.alt = '';
  image.src = L.Util.template(esri + services[0] + tile, { z: 11, x: 1632, y: 1059 });
  button.replaceChildren(image, element('span', label));
}

function setBase(key) {
  activeBase = key;
  document.documentElement.dataset.theme = key === 'dark' ? 'dark' : 'light';
  entries.forEach(paint);
  renderControls();
  requestedBase = key;
  if (tiles) map.removeLayer(tiles);
  const { label, services, roadsOpacity = 1, labelOpacity = 1, attribution } = bases[key];
  const group = L.layerGroup();
  tiles = group;
  const panes = ['tilePane', 'roadsPane', 'labelsOverlayPane'];
  const opacities = [1, roadsOpacity, labelOpacity];
  services.forEach((service, index) => {
    const layer = L.tileLayer(esri + service + tile, {
      pane: panes[index], opacity: opacities[index], attribution: index === 0 ? attribution : '',
      maxZoom: 19, maxNativeZoom: service.startsWith('Canvas/') ? 16 : 19
    });
    layer.once('tileerror', () => {
      if (tiles === group) announce('Sebagian ubin gagal dimuat. Pilih peta dasar lain atau coba lagi.');
    });
    group.addLayer(layer);
  });
  group.addTo(map);
  thumbnail(byId('base-menu'), key);
  byId('base-menu').ariaLabel = 'Ganti peta dasar · ' + label;
  for (const button of byId('tray').children) button.setAttribute('aria-pressed', button.dataset.key === requestedBase);
  saveState();
}

function togglePanel(button, panel, open) {
  byId(panel).hidden = !open;
  byId(button).setAttribute('aria-expanded', open);
}

for (const key of ['light', 'satellite', 'dark']) {
  const button = element('button', '');
  button.dataset.key = key;
  thumbnail(button, key);
  button.onclick = () => {
    setBase(key);
    togglePanel('base-menu', 'tray', false);
    byId('base-menu').focus();
  };
  byId('tray').append(button);
}
byId('base-menu').onclick = event => {
  const open = event.detail && matchMedia('(hover: hover)').matches ? true : byId('tray').hidden;
  togglePanel('base-menu', 'tray', open);
};

const registry = {};
const entries = [];
const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
for (const [key, label, color, weight] of [
  ['river', 'Alur sungai', '#087f8c', 3.5], ['canal', 'Kanal', '#376599', 2],
  ['rail', 'Rel kereta', '#9b6215', 1.7], ['node', 'Bendung & pos', '#ae3434', 3],
  ['join', 'Pertemuan sungai', '#15624f', 3], ['admin', 'Batas wilayah', '#576766', 1.2]
]) {
  const active = params.has('layers') ? params.get('layers').split(',').includes(key) : ['river','canal','node','join'].includes(key);
  const group = L.layerGroup();
  if (active) group.addTo(map);
  const chip = element('button', '');
  chip.className = 'chip';
  const legend = element('button', '');
  registry[key] = { key, label, color, weight, group, active, count: 0, status: 'loading', chip, legend };
  chip.onclick = legend.onclick = () => switchLayer(key);
  byId('filters').append(chip);
  byId('legend').append(legend);
}

function renderControls() {
  for (const item of Object.values(registry)) {
    const failed = item.status === 'error';
    const count = item.status === 'loading' ? '…' : failed ? 'Gagal · Coba lagi' : number.format(item.count);
    const label = item.label + ' ' + count;
    item.chip.replaceChildren(element('span', label));
    const symbol = element('i', '');
    symbol.className = 'symbol ' + item.key;
    symbol.style.setProperty('--color', vectorColor(item));
    item.legend.replaceChildren(symbol, label);
    for (const button of [item.chip, item.legend]) {
      button.disabled = item.status === 'loading' || (!failed && !item.count);
      button.setAttribute('aria-pressed', item.active && item.count > 0);
      button.setAttribute('aria-label', label);
    }
  }
}

function switchLayer(key) {
  closeTooltip();
  const item = registry[key];
  if (item.status === 'error') { loadDataset(item.dataset); return; }
  item.active = !item.active;
  if (item.active) item.group.addTo(map);
  else {
    if (selected?.key === key) closeSheet(false);
    setPreview(null);
    item.group.remove();
  }
  renderControls();
  saveState();
}

function saveState() {
  if (!ready) return;
  const center = map.getCenter();
  const state = new URLSearchParams({
    view: [center.lat.toFixed(5), center.lng.toFixed(5), map.getZoom()].join(','),
    base: requestedBase, layers: Object.values(registry).filter(item => item.active).map(item => item.key).join(',')
  });
  if (selected) state.set('feature', selected.id);
  history.replaceState(null, '', '#' + state);
}

setBase(['light','dark','satellite'].includes(params.get('base')) ? params.get('base') : 'light');
map.on('moveend', saveState);

function vectorColor(item) {
  const contrast = activeBase === 'satellite' || activeBase === 'dark';
  if (item.key === 'river') return (riverPalettes[activeBase] || riverPalettes.light).stroke;
  if (contrast && item.key === 'rail') return '#f6bb63';
  if (contrast && item.key === 'admin') return '#cbd5e1';
  return item.color;
}

function riverWeight(zoom) {
  if (zoom <= 10) return 1.8;
  if (zoom < 12) return 1.8 + 0.6 * Math.min(zoom - 10, 1);
  if (zoom < 14) return 2.4 + Math.min(zoom - 12, 1);
  return 3.4 + 1.1 * Math.min(zoom - 14, 1);
}
map.on('zoomend', () => entries.filter(entry => entry.casing).forEach(paint));

function paint(entry) {
  if (!entry) return;
  const { key, layer } = entry;
  const item = registry[key];
  const hot = entry === preview;
  const chosen = entry === selected;
  const color = chosen ? '#bf501c' : hot ? (activeBase === 'light' ? '#005151' : '#a5f3fc') : vectorColor(item);
  const delta = chosen ? 2.5 : hot ? 1.5 : 0;
  if (entry.casing) {
    const zoom = map.getZoom();
    const palette = riverPalettes[activeBase] || riverPalettes.light;
    const mainStem = entry.feature.properties.length_km >= 30;
    const weight = riverWeight(zoom) * (mainStem ? 1 : 0.72) + delta;
    const opacity = mainStem ? 0.9 : 0.65;
    entry.casing.setStyle({
      weight: weight + 1, color: palette.casing,
      opacity: palette === riverPalettes.light && zoom < 13 ? 0 : 1
    });
    layer.setStyle({
      weight, color: chosen ? '#d9532f' : palette.stroke,
      opacity: chosen ? 0.98 : hot ? palette.opacity : opacity
    });
    if (hot || chosen) layer.bringToFront();
    return;
  }
  const weight = item.weight;
  layer.setStyle({
    opacity: ['rail','admin'].includes(key) ? (['dark','satellite'].includes(activeBase) ? 0.92 : 0.7) : 1,
    color: entry.point ? '#ffffff' : color, fillColor: color, fillOpacity: entry.point ? 1 : chosen ? 0.16 : hot ? 0.1 : 0.035,
    weight: entry.point ? 2.5 : weight + delta, dashArray: key === 'rail' ? '6 4' : key === 'admin' ? '5 5' : null
  });
  if (entry.point) layer.setRadius((mobile.matches ? 8 : 7) + delta);
  if (hot || chosen) layer.bringToFront();
}

const hoverTooltip = L.tooltip({ permanent: false, sticky: true, direction: 'top' });
function closeTooltip() {
  map.closeTooltip(hoverTooltip);
  // Leaflet otherwise retains a fading label after the pointer leaves the path.
  hoverTooltip.getElement()?.remove();
}
map.on('movestart', closeTooltip);

function setPreview(entry) {
  const old = preview;
  if (old !== entry) closeTooltip();
  preview = entry;
  if (old && !registry[old.key].active) old.layer.remove();
  paint(old);
  if (entry && !registry[entry.key].active) entry.layer.addTo(map);
  paint(entry);
}

const datasets = [
  { path: byId('map').dataset.riverSource, keys: ['river','canal'], classify: p => p.waterway_type === 'canal' ? 'canal' : 'river' },
  { path: 'data/rail_lines.geojson', keys: ['rail'], classify: () => 'rail' },
  { path: 'data/water_nodes.geojson', keys: ['node','join'], classify: p => p.category === 'Confluence' ? 'join' : 'node' },
  { path: 'IDN_adm_2_kabkota.json', keys: ['admin'], classify: () => 'admin' }
];

async function loadDataset(dataset) {
  for (const key of dataset.keys) Object.assign(registry[key], { dataset, status: 'loading' });
  renderControls();
  try {
    const response = await fetch(dataset.path);
    if (!response.ok) throw Error(response.status);
    const data = await response.json();
    const batch = data.features.map((feature, index) => {
      const p = feature.properties;
      const key = dataset.classify(p);
      const point = feature.geometry.type === 'Point';
      const layer = L.GeoJSON.geometryToLayer(feature, {
        pane: paneFor[key], bubblingMouseEvents: false, className: key === 'river' || key === 'canal' ? 'hydro' : '',
        pointToLayer: (_, ll) => L.circleMarker(ll, { pane: paneFor[key], className: 'water-pin', bubblingMouseEvents: false })
      });
      const id = key + '-' + (p.id ?? p.osm_id ?? p.OBJECTID ?? index);
      const name = p.name || p.NAMOBJ || registry[key].label + ' ' + (p.osm_id ?? index + 1);
      const entry = { id, key, feature, name, point, layer };
      if (key === 'river') {
        entry.casing = L.polyline(layer.getLatLngs(), { pane: 'riverCasingPane', interactive: false });
        layer.on('add', () => entry.casing.addTo(map));
        layer.on('remove', () => entry.casing.remove());
      }
      layer.on('mouseover', e => {
        setPreview(entry);
        hoverTooltip.setContent(element('span', name)).setLatLng(e.latlng).addTo(map);
      });
      layer.on('mousemove', e => {
        if (preview === entry && map.hasLayer(hoverTooltip)) hoverTooltip.setLatLng(e.latlng);
      });
      layer.on('mouseout', () => {
        if (preview === entry) setPreview(null);
      });
      layer.on('click', e => selectEntry(entry, e.latlng));
      paint(entry);
      return entry;
    });
    for (const entry of batch) {
      registry[entry.key].group.addLayer(entry.layer);
      registry[entry.key].count++;
      entries.push(entry);
    }
    for (const key of dataset.keys) registry[key].status = 'loaded';
  } catch {
    for (const key of dataset.keys) registry[key].status = 'error';
    announce('Lapisan gagal dimuat. Pilih Coba lagi.');
  }
  renderControls();
  if (!byId('suggestions').hidden) search();
}

function camera(entry) {
  const bounds = entry.point ? L.latLngBounds(entry.layer.getLatLng(), entry.layer.getLatLng()) : entry.layer.getBounds();
  const options = {
    paddingTopLeft: mobile.matches ? [24, 116] : [416, 48],
    paddingBottomRight: mobile.matches ? [54, byId('sheet').offsetHeight + 44] : [48, 48],
    maxZoom: entry.point ? 15 : 16, duration: 0.8, animate: !reduced.matches
  };
  map.stop();
  if (reduced.matches) map.fitBounds(bounds, options);
  else map.flyToBounds(bounds, options);
}

let selectedCoordinate;
const wikiCache = new Map();
async function enrich(entry) {
  const controller = new AbortController();
  wikiRequest = controller;
  const cached = wikiCache.get(entry.name);
  try {
    let summary = cached;
    for (const lang of ['id','en']) {
      if (summary) break;
      const response = await fetch('https://' + lang + '.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(entry.name), { signal: controller.signal });
      if (response.ok) summary = await response.json();
    }
    if (!summary?.extract || selected !== entry || controller.signal.aborted) return;
    wikiCache.set(entry.name, summary);
    const link = element('a', 'Baca di Wikipedia');
    link.href = 'https://id.wikipedia.org/wiki/' + encodeURIComponent(entry.name);
    const url = summary.content_urls?.desktop?.page;
    if (url && /^https:\/\/(id|en)\.wikipedia\.org\//.test(url)) link.href = url;
    byId('wiki').replaceChildren(element('p', summary.extract), link);
  } catch { /* Local attributes are available independently of Wikipedia. */ }
}

function selectEntry(entry, clicked, fly = true) {
  closeTooltip();
  returnFocus = document.activeElement?.closest('button,input') || byId('search');
  closeResults();
  togglePanel('menu','drawer',false);
  wikiRequest?.abort();
  const old = selected;
  selected = entry;
  const item = registry[entry.key];
  item.active = true;
  item.group.addTo(map);
  paint(old);
  paint(entry);
  renderControls();
  const p = entry.feature.properties;
  const coords = entry.feature.geometry.coordinates;
  let first = coords;
  while (Array.isArray(first[0])) first = first[0];
  const ll = entry.point || !clicked ? L.latLng(first[1], first[0]) : clicked;
  selectedCoordinate = ll.lat + ', ' + ll.lng;
  byId('category').textContent = entry.key === 'join' ? item.label : p.category || item.label;
  byId('feature-name').textContent = entry.name;
  const facts = byId('facts');
  facts.replaceChildren();
  function fact(label, value) {
    if (value != null && value !== '') facts.append(element('dt', label), element('dd', value));
  }
  let areas = [];
  if (entry.key === 'admin') areas = [entry.name];
  else if (window.turf) {
    areas = entries.filter(area => area.key === 'admin' && turf.booleanPointInPolygon([ll.lng,ll.lat], area.feature)).map(area => area.name);
  }
  fact('Wilayah titik', areas.join(', ') || 'Belum tersedia');
  fact(entry.point ? 'Koordinat' : clicked ? 'Titik pilihan' : 'Titik awal geometri', selectedCoordinate);
  if (Number.isFinite(p.length_km)) fact('Panjang', number.format(p.length_km) + ' km');
  fact('Sungai terkait', p.related_river);
  fact('Fungsi', p.hydrologic_role);
  fact('Jenis rel', p.service);
  if (typeof p.source === 'string' && /^https?:\/\//.test(p.source)) {
    const source = element('a', 'Lihat sumber');
    source.href = p.source;
    source.target = '_blank';
    source.rel = 'noopener';
    const value = element('dd', '');
    value.append(source);
    facts.append(element('dt', 'Sumber'), value);
  }
  if (entry.key === 'admin' && window.turf && registry.river.status === 'loaded') {
    fact('Fitur aliran yang bersinggungan', entries.filter(e => ['river','canal'].includes(e.key) && turf.booleanIntersects(e.feature, entry.feature)).length);
  }
  byId('external').href = 'https://www.google.com/maps?q=' + encodeURIComponent(selectedCoordinate);
  byId('copy').textContent = 'Salin Koordinat';
  byId('wiki').replaceChildren();
  byId('sheet').hidden = false;
  updateLift();
  byId('close').focus({ preventScroll: true });
  if (fly) camera(entry);
  if (['river','canal','admin'].includes(entry.key)) enrich(entry);
  saveState();
}

function closeSheet(focus = true) {
  closeTooltip();
  wikiRequest?.abort();
  const old = selected;
  selected = null;
  paint(old);
  byId('sheet').hidden = true;
  updateLift();
  if (focus) (returnFocus?.isConnected && !returnFocus.hidden ? returnFocus : byId('search')).focus();
  saveState();
}

function updateLift() {
  document.body.style.setProperty('--lift', (mobile.matches ? byId('sheet').offsetHeight : 0) + 'px');
}
new ResizeObserver(updateLift).observe(byId('sheet'));
mobile.addEventListener('change', () => {
  updateLift();
  entries.filter(entry => entry.point).forEach(paint);
});
byId('fit').onclick = () => camera(selected);
byId('close').onclick = () => closeSheet();
byId('copy').onclick = async () => {
  const entry = selected;
  try {
    await navigator.clipboard.writeText(selectedCoordinate);
    if (selected === entry) { byId('copy').textContent = 'Tersalin'; announce('Koordinat tersalin.'); }
  } catch { announce('Pilih teks koordinat untuk menyalinnya.'); }
};

const input = byId('search');
let matches = [];
let cursor = -1;
function closeResults() {
  setPreview(null);
  cursor = -1;
  byId('suggestions').hidden = true;
  input.setAttribute('aria-expanded', false);
  input.removeAttribute('aria-activedescendant');
}
function highlight(index) {
  cursor = index;
  const options = [...byId('results').children];
  options.forEach((option, i) => option.setAttribute('aria-selected', i === index));
  input.setAttribute('aria-activedescendant', options[index].id);
  options[index].scrollIntoView({ block: 'nearest' });
  setPreview(matches[index]);
}
function search() {
  closeResults();
  const q = input.value.trim().toLocaleLowerCase('id');
  byId('clear').hidden = !input.value;
  if (!q) return;
  if (selected) closeSheet(false);
  togglePanel('menu','drawer',false);
  matches = entries.filter(e => e.name.toLocaleLowerCase('id').includes(q)).slice(0, 40);
  const list = byId('results');
  list.replaceChildren();
  matches.forEach((entry, i) => {
    const option = element('div', entry.name);
    option.id = 'option-' + i;
    option.setAttribute('role','option');
    option.append(element('small', registry[entry.key].label));
    option.onmouseenter = () => highlight(i);
    option.onmouseleave = () => setPreview(null);
    option.onmousedown = event => event.preventDefault();
    option.onclick = () => selectEntry(entry);
    list.append(option);
  });
  byId('suggestions').hidden = false;
  input.setAttribute('aria-expanded', true);
  byId('search-status').textContent = matches.length ? matches.length + ' hasil ditampilkan' : 'Tidak ada hasil. Coba nama lain.';
}
input.oninput = search;
input.onfocus = () => { if (input.value && !selected) search(); };
input.onkeydown = e => {
  if (!['ArrowDown','ArrowUp'].includes(e.key)) return;
  e.preventDefault();
  if (byId('suggestions').hidden) search();
  if (byId('suggestions').hidden) return;
  if (cursor === -1 && e.key === 'ArrowUp' && matches.length) { highlight(matches.length - 1); return; }
  if (matches.length) highlight((cursor + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length);
};
input.form.onsubmit = e => {
  e.preventDefault();
  if (!byId('suggestions').hidden && matches.length) selectEntry(matches[Math.max(cursor,0)]);
};
byId('clear').onclick = () => { input.value = ''; search(); input.focus(); };
byId('menu').onclick = () => {
  const open = byId('drawer').hidden;
  closeResults();
  if (selected) closeSheet(false);
  togglePanel('menu','drawer',open);
};
document.addEventListener('focusin', e => {
  if (!e.target.closest('.search-area') && !byId('suggestions').hidden) closeResults();
});
map.on('click', () => {
  closeResults();
  togglePanel('menu','drawer',false);
  togglePanel('base-menu','tray',false);
  if (selected) closeSheet(false);
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (!byId('suggestions').hidden) closeResults();
  else if (!byId('tray').hidden) { togglePanel('base-menu','tray',false); byId('base-menu').focus(); }
  else if (!byId('drawer').hidden) { togglePanel('menu','drawer',false); byId('menu').focus(); }
  else if (selected) closeSheet();
});
byId('plus').onclick = () => map.zoomIn();
byId('minus').onclick = () => map.zoomOut();
byId('reset').onclick = () => { closeSheet(false); closeResults(); map.stop().setView(home, 10, { animate: !reduced.matches }); };
byId('locate').onclick = () => map.locate({ setView: false });
let locationMarker;
map.on('locationfound', e => {
  locationMarker?.remove();
  locationMarker = L.circleMarker(e.latlng, { radius: 7, color: '#145294' }).addTo(map).bindTooltip('Lokasi Saya');
  closeSheet(false);
  map.setView(e.latlng, 15, { animate: !reduced.matches });
});
map.on('locationerror', () => announce('Lokasi belum tersedia. Periksa izin lokasi browser.'));
Promise.all(datasets.map(loadDataset)).then(() => {
  const target = entries.find(e => e.id === params.get('feature'));
  if (target) selectEntry(target, null, !validView);
  ready = true;
  saveState();
});
