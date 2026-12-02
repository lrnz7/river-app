// RiverApp map setup.
const map = L.map('map', { zoomControl: false }).setView([-6.4, 106.8], 10);

const baseLayers = {
  OpenStreetMap: L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors', maxZoom: 19
  }),
  'Dark Mode': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
    attribution: 'Tiles &copy; Esri', maxZoom: 16
  })
};
baseLayers.OpenStreetMap.addTo(map);

// Move zoom control bottom-right
L.control.zoom({ position: 'bottomright' }).addTo(map);
const layerControl = L.control.layers(baseLayers, {}, { position: 'topright', collapsed: true }).addTo(map);

// Custom panes
map.createPane('adminPane');
map.getPane('adminPane').style.zIndex = 400;
map.getPane('adminPane').style.pointerEvents = 'auto';

map.createPane('railPane');
map.getPane('railPane').style.zIndex = 410;
map.createPane('riverPane');
map.getPane('riverPane').style.zIndex = 420;
map.getPane('riverPane').style.pointerEvents = 'auto';
map.createPane('infraPane');
map.getPane('infraPane').style.zIndex = 450;

// Global layers & states
let riverLayer = null;
let adminLayer = null;
let adminOverlayLayer = null;
let selectedRiverLayer = null;
let selectedAdminLayer = null;
let railLayer = null;
let infraLayer = null;

// Keep the compact sidebar toggles and Leaflet's native layer chooser in sync.
map.on('overlayadd', event => {
  if (event.name === 'Sungai') document.getElementById('toggle-river').checked = true;
  if (event.name === 'Batas wilayah') document.getElementById('toggle-admin').checked = true;
});
map.on('overlayremove', event => {
  if (event.name === 'Sungai') document.getElementById('toggle-river').checked = false;
  if (event.name === 'Batas wilayah') document.getElementById('toggle-admin').checked = false;
});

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
  const waterwayType = feature.properties?.waterway_type || feature.properties?.waterway;
  const weights = { river: 3.5, canal: 2.5, stream: 1.2 };
  return {
    color: '#087f8c',
    weight: weights[waterwayType] || 3.5,
    opacity: 0.92,
    lineCap: 'round',
    lineJoin: 'round',
    className: 'river-network-line'
  };
}

const riverDataUrl = document.getElementById('map').dataset.riverSource;
fetch(riverDataUrl)
  .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
  .then(data => {
    riverLayer = L.geoJSON(data, {
      style: riverStyle,
      onEachFeature: onEachRiverFeature,
      pane: 'riverPane'
    }).addTo(map);
    // The count reflects loaded GeoJSON features so users can see when the river layer is ready.
    const featureCount = data.features?.length ?? 0;
    const riverStatus = document.getElementById('river-status');
    const riverIndicator = document.getElementById('river-indicator');
    riverStatus.textContent = featureCount
      ? `${featureCount} fitur sungai dan kanal dimuat`
      : 'Tidak ada fitur sungai atau kanal dalam data';
    riverIndicator.classList.remove('is-loading');
    if (!featureCount) riverIndicator.classList.add('is-error');
    layerControl.addOverlay(riverLayer, 'Sungai');
  })
  .catch(err => {
    document.getElementById('river-status').textContent = 'Gagal memuat data hidrologi';
    document.getElementById('river-indicator').classList.add('is-error');
    console.error(`Gagal memuat ${riverDataUrl}:`, err);
  });

// per-feature river events
function onEachRiverFeature(feature, layer) {
  const name = (feature.properties && (feature.properties.name || feature.properties.NAMA || feature.properties.NAME)) || 'Sungai tanpa nama';
  layer.riverName = name;

  layer.on('mouseover', () => {
    layer.bindTooltip(name, { direction: 'center', className: 'river-hover-tooltip' }).openTooltip();
    layer.setStyle({ weight: 6, color: '#00f5d4' });
    layer.bringToFront();
  });

  layer.on('mouseout', () => {
    // Leaflet removes the transient hover tooltip when the pointer leaves the feature.
    riverLayer.resetStyle(layer);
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
  layer.setStyle({ color: '#d65b37', weight: 4 });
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
    color: '#64748b',
    weight: 1.2,
    opacity: 0.6,
    fillOpacity: 0.03,
    dashArray: '8, 4, 2, 4'
  };
}

fetch('IDN_adm_2_kabkota.json')
  .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
  .then(data => {
    adminLayer = L.geoJSON(data, {
      style: adminBaseStyle,
      onEachFeature: onEachAdminFeature,
      pane: 'adminPane'
    });
    layerControl.addOverlay(adminLayer, 'Batas wilayah');
    updateAdminLabels();
  })
  .catch(err => console.error('Gagal load admin geojson:', err));

fetch('data/rail_lines.geojson')
  .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
  .then(data => {
    railLayer = L.geoJSON(data, {
      pane: 'railPane',
      style: { color: '#94a3b8', weight: 1.5, opacity: 0.85, dashArray: '5, 5' }
    });
    layerControl.addOverlay(railLayer, 'Rel KRL Jabodetabek');
  })
  .catch(err => console.error('Gagal memuat jalur rel:', err));

fetch('data/water_nodes.geojson')
  .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
  .then(data => {
    const waterNodeIcon = feature => {
      const isConfluence = feature.properties.category === 'Confluence';
      return L.divIcon({
        className: `water-node-icon ${isConfluence ? 'is-confluence' : 'is-control'}`,
        iconSize: [14, 14],
        iconAnchor: [7, 7]
      });
    };
    infraLayer = L.geoJSON(data, {
      pane: 'infraPane',
      pointToLayer: (feature, latlng) => L.marker(latlng, { icon: waterNodeIcon(feature) }),
      onEachFeature: (feature, layer) => {
        const p = feature.properties;
        layer.bindPopup(`<section class="water-node-popup"><strong>${p.name}</strong><dl><dt>Kategori</dt><dd>${p.category}</dd><dt>Sungai terkait</dt><dd>${p.related_river}</dd><dt>Peran hidrologis</dt><dd>${p.hydrologic_role}</dd></dl></section>`);
      }
    });
    layerControl.addOverlay(infraLayer, 'Titik infrastruktur air');
    infraLayer.addTo(map);
  })
  .catch(err => console.error('Gagal memuat titik infrastruktur:', err));

function onEachAdminFeature(feature, layer) {
  const props = feature.properties || {};
  const keys = Object.keys(props).reduce((acc, k) => { acc[k.toLowerCase()] = props[k]; return acc; }, {});
  const adminName = props.NAME_2 || props.name || props.NAME || props.kabkota || props.KABKOT || props.NAMOBJ || props.WADMKK || keys['name_2'] || keys['nam_2'] || 'Unknown';
  layer.adminName = adminName;

  layer.on('mouseover', () => {
    layer.setStyle({ weight: 2, color: 'rgba(34,34,34,0.85)' });
    layer.bringToFront();
  });

  layer.on('mouseout', () => {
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

function updateAdminLabels() {
  if (!adminLayer) return;
  adminLayer.eachLayer(layer => {
    if (map.getZoom() >= 11 && !layer.getTooltip()) {
      layer.bindTooltip(layer.adminName, { permanent: true, direction: 'center', className: 'admin-hover-tooltip' }).openTooltip();
    } else if (map.getZoom() < 11 && layer.getTooltip()) {
      layer.unbindTooltip();
    }
  });
}
map.on('zoomend', updateAdminLabels);
map.on('overlayadd', e => { if (e.layer === adminLayer) updateAdminLabels(); });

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
    content = `<p>${data.extract}</p><a href="${link}" target="_blank" rel="noopener">Baca selengkapnya di Wikipedia</a>`;
  } else {
    content = `<p>Deskripsi tidak ditemukan untuk "${name}".</p>`;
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
    content = `<p>${data.extract}</p><a href="${link}" target="_blank" rel="noopener">Baca selengkapnya di Wikipedia</a>`;
  } else {
    content = `<p>Deskripsi tidak ditemukan untuk "${name}".</p>`;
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
  detailContent.innerHTML = `<h2 class="title">${title}</h2><div class="detail-body">${body}</div>`;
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
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !detailPanel.classList.contains('hidden')) hideDetailPanel();
});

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

// Keep the checkbox and Leaflet layer in sync; hiding a selected river also clears its detail state.
const toggleRiver = document.getElementById('toggle-river');
toggleRiver.addEventListener('change', (e) => {
  if (e.target.checked) {
    if (riverLayer && !map.hasLayer(riverLayer)) map.addLayer(riverLayer);
  } else {
    if (selectedRiverLayer) hideDetailPanel();
    if (riverLayer && map.hasLayer(riverLayer)) map.removeLayer(riverLayer);
  }
});

// ----------------- End -----------------
