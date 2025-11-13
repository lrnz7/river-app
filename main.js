// ==================== main.js — RiverApp (final fix) ====================

// Basic map init
const map = L.map('map', { zoomControl: false }).setView([-6.4, 106.8], 10);

// Add OSM tiles
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '&copy; OpenStreetMap contributors',
  maxZoom: 19
}).addTo(map);

// Move zoom control bottom-right
L.control.zoom({ position: 'bottomright' }).addTo(map);

// Custom panes
map.createPane('adminPane');
map.getPane('adminPane').style.zIndex = 350;
map.getPane('adminPane').style.pointerEvents = 'auto';

map.createPane('riverPane');
map.getPane('riverPane').style.zIndex = 400;
map.getPane('riverPane').style.pointerEvents = 'auto';

// Global layers & states
let riverLayer = null;
let adminLayer = null;
let adminOverlayLayer = null;
let selectedRiverLayer = null;
let selectedAdminLayer = null;

const wikiCache = JSON.parse(localStorage.getItem('wikiCache') || '{}');
const riverPrefixes = ['Sungai_', 'Kali_', ''];
const adminPrefixes = ['Kota_', 'Kabupaten_', ''];

// Normalize for Wikipedia query
function normalizeTitle(name) {
  if (!name) return '';
  return name.trim().replace(/\s+/g, '_');
}

// ----------------- RIVER STYLE & LOAD -----------------
function riverStyle(feature) {
  return {
    color: '#1e88ff',
    weight: 2,
    opacity: 0.95
  };
}

fetch('river.geojson')
  .then(r => r.json())
  .then(data => {
    riverLayer = L.geoJSON(data, {
      style: riverStyle,
      onEachFeature: onEachRiverFeature,
      pane: 'riverPane'
    }).addTo(map);
  })
  .catch(err => console.error('Gagal load river.geojson:', err));

// per-feature river events
function onEachRiverFeature(feature, layer) {
  const name = (feature.properties && (feature.properties.name || feature.properties.NAMA || feature.properties.NAME)) || 'Sungai tanpa nama';
  layer.riverName = name;

  layer.on('mouseover', () => {
    layer.bindTooltip(name, { direction: 'center', className: 'river-hover-tooltip' }).openTooltip();
    layer.setStyle({ weight: 4 });
    layer.bringToFront();
  });

  layer.on('mouseout', () => {
    layer.closeTooltip();
    if (selectedRiverLayer !== layer) {
      riverLayer.resetStyle(layer);
    } else {
      layer.setStyle({ color: 'crimson', weight: 4 });
    }
  });

  layer.on('click', async (e) => {
    L.DomEvent.stopPropagation(e);
    highlightRiver(layer);
    const content = await getWikiSummaryForRiver(name);
    showDetailPanel({ title: name, body: content });
  });
}

// highlight river
function highlightRiver(layer) {
  if (!riverLayer) return;
  if (selectedRiverLayer && selectedRiverLayer !== layer) {
    riverLayer.resetStyle(selectedRiverLayer);
  }
  selectedRiverLayer = layer;
  layer.setStyle({ color: 'crimson', weight: 4 });
  layer.bringToFront();

  const bounds = layer.getBounds();
  if (bounds && bounds.isValid()) {
    const targetZoom = Math.min(14, map.getBoundsZoom(bounds));
    map.fitBounds(bounds, { maxZoom: targetZoom, padding: [20, 20], animate: false }); // disable animation
  }
}

// ----------------- ADMIN STYLE & LOAD -----------------
function adminBaseStyle() {
  return {
    color: 'rgba(34,34,34,0.55)',
    weight: 1.2,
    opacity: 0.9,
    fillOpacity: 0
  };
}

fetch('IDN_adm_2_kabkota.json')
  .then(r => r.json())
  .then(data => {
    adminLayer = L.geoJSON(data, {
      style: adminBaseStyle,
      onEachFeature: onEachAdminFeature,
      pane: 'adminPane'
    });
  })
  .catch(err => console.error('Gagal load admin geojson:', err));

function onEachAdminFeature(feature, layer) {
  const props = feature.properties || {};
  const keys = Object.keys(props).reduce((acc, k) => { acc[k.toLowerCase()] = props[k]; return acc; }, {});
  const adminName = props.NAME_2 || props.name || props.NAME || props.kabkota || props.KABKOT || props.NAMOBJ || props.WADMKK || keys['name_2'] || keys['nam_2'] || 'Unknown';
  layer.adminName = adminName;

  layer.on('mouseover', () => {
    layer.bindTooltip(adminName, { direction: 'center', className: 'admin-hover-tooltip' }).openTooltip();
    layer.setStyle({ weight: 2, color: 'rgba(34,34,34,0.85)' });
    layer.bringToFront();
  });

  layer.on('mouseout', () => {
    layer.closeTooltip();
    if (selectedAdminLayer !== layer) {
      adminLayer.resetStyle(layer);
    } else {
      layer.setStyle({ color: '#444', weight: 2 });
    }
  });

  layer.on('click', async (e) => {
    L.DomEvent.stopPropagation(e);
    selectAdminArea(layer, feature);
  });
}

// select polygon
async function selectAdminArea(layer, feature) {
  if (selectedAdminLayer && selectedAdminLayer !== layer) {
    adminLayer.resetStyle(selectedAdminLayer);
    if (adminOverlayLayer) map.removeLayer(adminOverlayLayer);
  }

  selectedAdminLayer = layer;
  layer.setStyle({ color: '#444', weight: 2, opacity: 0.95 });

  if (adminOverlayLayer) map.removeLayer(adminOverlayLayer);
  adminOverlayLayer = L.geoJSON(feature, {
    style: { fillColor: '#808080', fillOpacity: 0.2, color: '#666', weight: 1 },
    pane: 'adminPane'
  }).addTo(map);

  const b = layer.getBounds();
  if (b && b.isValid()) map.fitBounds(b, { padding: [20, 20], maxZoom: 13, animate: false });

  let count = 0;
  if (riverLayer) {
    riverLayer.eachLayer(r => {
      try {
        if (turf.booleanIntersects(layer.toGeoJSON(), r.toGeoJSON())) count++;
      } catch {}
    });
  }

  const adminName = layer.adminName || 'Unknown';
  const content = await getWikiSummaryForAdmin(adminName);
  const bodyHtml = `<div class="subtitle">Kawasan: <strong>${adminName}</strong></div>
    <div style="margin-bottom:8px"><strong>${count}</strong> sungai terdeteksi melewati area ini (perkiraan)</div>
    <div>${content}</div>`;
  showDetailPanel({ title: adminName, body: bodyHtml });
}

// ----------------- SEARCH FUNCTION -----------------
const searchInput = document.getElementById('search');
const searchBtn = document.getElementById('search-btn');
searchBtn.addEventListener('click', () => {
  const q = searchInput.value.trim();
  if (!q) return;
  searchAndHighlightRiver(q);
});
searchInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') searchBtn.click();
});

function searchAndHighlightRiver(q) {
  if (!riverLayer) return;
  const qLower = q.toLowerCase().replace(/\s+/g, '');
  let found = false;
  riverLayer.eachLayer(l => {
    const nameRaw = l.feature?.properties?.name || l.feature?.properties?.NAME || l.feature?.properties?.NAMA || l.riverName || '';
    const name = String(nameRaw).toLowerCase().replace(/\s+/g, '');
    if (name.includes(qLower)) {
      found = true;
      highlightRiver(l);
      getWikiSummaryForRiver(l.riverName || nameRaw).then(content => {
        showDetailPanel({ title: l.riverName || nameRaw, body: content });
      });
    } else {
      if (selectedRiverLayer !== l) riverLayer.resetStyle(l);
    }
  });
  if (!found) alert('Sungai tidak ditemukan.');
}

// ----------------- WIKIPEDIA FETCH -----------------
async function tryFetchWiki(title, lang = 'id') {
  if (!title) return null;
  const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    return await resp.json();
  } catch {
    return null;
  }
}

async function getWikiSummaryForRiver(name) {
  const base = normalizeTitle(name);
  if (wikiCache[`river_${base}`]) return wikiCache[`river_${base}`];

  let data = null;
  for (const pref of riverPrefixes) {
    const candidate = normalizeTitle(pref + name);
    data = await tryFetchWiki(candidate, 'id');
    if (data) break;
  }
  if (!data) {
    for (const pref of riverPrefixes) {
      const candidate = normalizeTitle(pref + name);
      data = await tryFetchWiki(candidate, 'en');
      if (data) break;
    }
  }

  let content;
  if (data?.extract) {
    const link = data.content_urls?.desktop?.page || '#';
    content = `<div>${data.extract}</div><div style="margin-top:8px"><a href="${link}" target="_blank">Baca selengkapnya di Wikipedia</a></div>`;
  } else {
    content = `<div>Deskripsi tidak ditemukan untuk "${name}".</div>`;
  }

  wikiCache[`river_${base}`] = content;
  localStorage.setItem('wikiCache', JSON.stringify(wikiCache));
  return content;
}

async function getWikiSummaryForAdmin(name) {
  const base = normalizeTitle(name);
  if (wikiCache[`admin_${base}`]) return wikiCache[`admin_${base}`];

  let data = null;
  for (const pref of adminPrefixes) {
    const cand = normalizeTitle(pref + name);
    data = await tryFetchWiki(cand, 'id');
    if (data) break;
  }
  if (!data) {
    for (const pref of adminPrefixes) {
      const cand = normalizeTitle(pref + name);
      data = await tryFetchWiki(cand, 'en');
      if (data) break;
    }
  }

  let content;
  if (data?.extract) {
    const link = data.content_urls?.desktop?.page || '#';
    content = `<div>${data.extract}</div><div style="margin-top:8px"><a href="${link}" target="_blank">Baca selengkapnya di Wikipedia</a></div>`;
  } else {
    content = `<div>Deskripsi tidak ditemukan untuk "${name}".</div>`;
  }

  wikiCache[`admin_${base}`] = content;
  localStorage.setItem('wikiCache', JSON.stringify(wikiCache));
  return content;
}

// ----------------- DETAIL PANEL -----------------
const detailPanel = document.getElementById('detail-panel');
const detailContent = document.getElementById('detail-content');
const closePanelBtn = document.getElementById('close-panel');
closePanelBtn.addEventListener('click', hideDetailPanel);

function showDetailPanel({ title, body }) {
  detailContent.innerHTML = `<div class="title">${title}</div><div>${body}</div>`;
  detailPanel.classList.remove('hidden');
  detailPanel.setAttribute('aria-hidden', 'false');
}
function hideDetailPanel() {
  detailPanel.classList.add('hidden');
  detailPanel.setAttribute('aria-hidden', 'true');
  detailContent.innerHTML = '';
  if (selectedAdminLayer) {
    adminLayer.resetStyle(selectedAdminLayer);
    selectedAdminLayer = null;
  }
  if (adminOverlayLayer) {
    map.removeLayer(adminOverlayLayer);
    adminOverlayLayer = null;
  }
  if (selectedRiverLayer) {
    riverLayer.resetStyle(selectedRiverLayer);
    selectedRiverLayer = null;
  }
}
map.on('click', hideDetailPanel);

// ----------------- TOGGLE ADMIN LAYER -----------------
const toggleAdmin = document.getElementById('toggle-admin');
toggleAdmin.addEventListener('change', (e) => {
  if (e.target.checked) {
    if (adminLayer && !map.hasLayer(adminLayer)) {
      adminLayer.setStyle({ color: 'rgba(34,34,34,0.85)', weight: 1.6 });
      map.addLayer(adminLayer);
    }
  } else {
    if (adminLayer && map.hasLayer(adminLayer)) map.removeLayer(adminLayer);
    if (selectedAdminLayer) {
      adminLayer.resetStyle(selectedAdminLayer);
      selectedAdminLayer = null;
    }
    if (adminOverlayLayer) {
      map.removeLayer(adminOverlayLayer);
      adminOverlayLayer = null;
    }
  }
});

// ----------------- End -----------------
