'use strict';

const STORAGE_KEY = 'underrail-oddity-field-log-v1';
const MAPS = [
  { id: 'upper-caves', name: 'Upper Caves', subtitle: 'Survey the upper cave network and log each discovered oddity.', region: 'Upper region', image: 'assets/maps/upper-caves.webp', width: 2048, height: 1024 },
  { id: 'upper-underrail', name: 'Upper Underrail', subtitle: 'Track discoveries across the upper transit network.', region: 'Transit network', image: 'assets/maps/upper-underrail.webp', width: 1776, height: 888 },
  { id: 'foundry', name: 'Foundry', subtitle: 'Keep a record of oddities recovered around the industrial sector.', region: 'Industrial sector', image: 'assets/maps/foundry.webp', width: 1440, height: 720 },
  { id: 'lower-caves', name: 'Lower Caves', subtitle: 'Track the oddities marked across the lower cave network.', region: 'Lower region', image: 'assets/maps/lower-caves.webp', width: 2048, height: 1024 },
  { id: 'lower-passages', name: 'Lower Passages', subtitle: 'Log discoveries through the lower passage network.', region: 'Passage network', image: 'assets/maps/lower-passages.webp', width: 1104, height: 552 },
  { id: 'lower-underrail', name: 'Lower Underrail', subtitle: 'Track discoveries across the lower transit network.', region: 'Transit network', image: 'assets/maps/lower-underrail.webp', width: 2048, height: 1024 }
];

// The seventh supplied image was a marked-up copy of Lower Caves. These locations
// were reconstructed from its red X marks and placed over the clean map image.
const IMPORTED_LOWER_CAVES = [
  [0.411133,0.213867],[0.422363,0.213867],[0.280273,0.259766],[0.288574,0.259766],[0.297852,0.259766],[0.298340,0.282227],
  [0.350586,0.303711],[0.328613,0.304688],[0.282227,0.327148],[0.291992,0.327148],[0.302246,0.327148],[0.315430,0.327148],
  [0.313965,0.348633],[0.373535,0.348633],[0.358398,0.349609],[0.369629,0.350586],[0.338867,0.352539],[0.348145,0.352539],
  [0.406250,0.371094],[0.343750,0.373047],[0.354980,0.373047],[0.380859,0.394531],[0.351562,0.416016],[0.382812,0.417969],
  [0.389160,0.417969],[0.291992,0.439453],[0.407227,0.440430],[0.495117,0.441406],[0.501953,0.441406],[0.509277,0.441406],
  [0.256836,0.461914],[0.508301,0.462891],[0.528320,0.482422],[0.489746,0.485352],[0.581055,0.486328],[0.498047,0.504883],
  [0.268555,0.506836],[0.486816,0.506836],[0.265625,0.527344],[0.276367,0.527344],[0.252930,0.528320],[0.461426,0.528320],
  [0.218750,0.553711],[0.223145,0.574219],[0.479492,0.574219],[0.487793,0.574219],[0.234375,0.575195],[0.211914,0.576172],
  [0.522461,0.595703],[0.512207,0.597656],[0.535156,0.598633],[0.226562,0.641602]
];

const $ = (selector) => document.querySelector(selector);
const els = {
  sidebar: $('#sidebar'), mapNav: $('#map-nav'), mapCount: $('#map-count'), breadcrumb: $('#breadcrumb-map'),
  mapIndex: $('#map-index'), title: $('#map-title'), description: $('#map-description'), image: $('#map-image'),
  dimensions: $('#map-dimensions'), stage: $('#map-stage'), layer: $('#marker-layer'), viewport: $('#map-viewport'),
  mapCollected: $('#map-collected'), mapRemaining: $('#map-remaining'), mapPercent: $('#map-percent'),
  totalTracked: $('#total-tracked'), totalCollected: $('#total-collected'), overallBar: $('#overall-progress-bar'),
  overallLabel: $('#overall-progress-label'), overallCount: $('#overall-count'),
  filterAll: $('#filter-all-count'), filterRemaining: $('#filter-remaining-count'), filterCollected: $('#filter-collected-count'),
  visibleCount: $('#visible-count'), emptyState: $('#empty-map-state'), placementHint: $('#placement-instructions'),
  mapHint: $('#map-hint'), zoomLevel: $('#zoom-level'), editModeButton: $('#edit-mode-button'), addButton: $('#add-marker-button'),
  search: $('#marker-search'), modal: $('#modal-backdrop'), markerForm: $('#marker-form'), markerName: $('#marker-name'), markerNote: $('#marker-note'),
  statusToggle: $('#status-toggle'), statusLabel: $('#status-toggle-label'), statusExplainer: $('#status-explainer'),
  modalTitle: $('#modal-title'), modalSubtitle: $('#modal-subtitle'), modalKicker: $('#modal-kicker'), deleteButton: $('#delete-marker'),
  saveStatus: $('#save-status'), toast: $('#toast')
};

let state = loadState();
let currentMapId = state.currentMapId || MAPS[0].id;
let currentFilter = 'all';
let editMode = false;
let placementMode = false;
let draftCollected = false;
let editingMarkerId = null;
let pendingPosition = null;
let scale = 1;
let fitScale = 1;
let pan = { x: 0, y: 0 };
let imageReady = false;
let dragging = null;
let toastTimer = null;
let resizeObserver = null;

function defaultState() {
  const lowerMarkers = IMPORTED_LOWER_CAVES.map(([x, y], index) => ({
    id: `lc-${String(index + 1).padStart(2, '0')}`,
    name: `Collected ${String(index + 1).padStart(2, '0')}`,
    x, y, collected: true,
    note: 'Imported from the red X marks in your provided Lower Caves reference image.'
  }));
  return {
    version: 1,
    currentMapId: 'upper-caves',
    maps: Object.fromEntries(MAPS.map(map => [map.id, { markers: map.id === 'lower-caves' ? lowerMarkers : [] }]))
  };
}

function loadState() {
  const base = defaultState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 1 || !parsed.maps) return base;
    for (const map of MAPS) {
      if (!parsed.maps[map.id] || !Array.isArray(parsed.maps[map.id].markers)) parsed.maps[map.id] = base.maps[map.id];
      parsed.maps[map.id].markers = parsed.maps[map.id].markers.filter(isValidMarker).map(normalizeMarker);
    }
    parsed.currentMapId = MAPS.some(m => m.id === parsed.currentMapId) ? parsed.currentMapId : base.currentMapId;
    return parsed;
  } catch (error) {
    console.warn('Could not load saved tracker data:', error);
    return base;
  }
}

function isValidMarker(marker) {
  return marker && typeof marker.id === 'string' && typeof marker.name === 'string'
    && Number.isFinite(marker.x) && Number.isFinite(marker.y)
    && marker.x >= 0 && marker.x <= 1 && marker.y >= 0 && marker.y <= 1;
}
function normalizeMarker(marker) {
  return { id: marker.id, name: marker.name.slice(0, 80), x: marker.x, y: marker.y, collected: Boolean(marker.collected), note: typeof marker.note === 'string' ? marker.note.slice(0, 500) : '' };
}
function currentMap() { return MAPS.find(map => map.id === currentMapId) || MAPS[0]; }
function markersFor(mapId = currentMapId) { return state.maps[mapId]?.markers || []; }
function saveState() {
  state.currentMapId = currentMapId;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    els.saveStatus.textContent = 'LOCAL SAVE ACTIVE';
    return true;
  } catch (error) {
    console.error('Could not save tracker data:', error);
    els.saveStatus.textContent = 'LOCAL SAVE FAILED';
    showToast('Browser storage is unavailable. Export a backup to keep your progress.');
    return false;
  }
}
function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2400);
}
function countsFor(mapId) {
  const markers = markersFor(mapId);
  const collected = markers.filter(marker => marker.collected).length;
  return { total: markers.length, collected, remaining: markers.length - collected, percent: markers.length ? Math.round(collected / markers.length * 100) : null };
}
function allCounts() {
  return MAPS.reduce((totals, map) => {
    const count = countsFor(map.id);
    totals.total += count.total;
    totals.collected += count.collected;
    return totals;
  }, { total: 0, collected: 0 });
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function renderSidebar() {
  const total = allCounts();
  els.mapNav.querySelectorAll('[data-map]').forEach(button => {
    const mapId = button.dataset.map;
    const count = countsFor(mapId);
    button.classList.toggle('active', mapId === currentMapId);
    button.querySelector('.map-nav-progress').textContent = `${count.collected}/${count.total}`;
  });
  els.mapCount.textContent = String(MAPS.length).padStart(2, '0');
  els.totalTracked.textContent = total.total;
  els.totalCollected.textContent = total.collected;
  els.overallCount.textContent = `${total.collected} / ${total.total}`;
  const percent = total.total ? Math.round(total.collected / total.total * 100) : 0;
  els.overallBar.style.width = `${percent}%`;
  els.overallLabel.textContent = total.total ? `${percent}% recovered` : 'No oddities logged';
}

function renderMapHeader() {
  const map = currentMap();
  const index = MAPS.findIndex(item => item.id === map.id) + 1;
  const count = countsFor(map.id);
  els.breadcrumb.textContent = map.name.toUpperCase();
  els.mapIndex.textContent = String(index).padStart(2, '0');
  els.title.textContent = map.name;
  els.description.textContent = map.subtitle;
  els.mapCollected.innerHTML = `${count.collected} <small>/ ${count.total}</small>`;
  els.mapRemaining.textContent = count.remaining;
  els.mapPercent.textContent = count.percent === null ? '—' : `${count.percent}%`;
  els.filterAll.textContent = count.total;
  els.filterRemaining.textContent = count.remaining;
  els.filterCollected.textContent = count.collected;
  els.dimensions.textContent = `${map.width} × ${map.height}`;
}

function visibleMarkers() {
  const term = els.search.value.trim().toLowerCase();
  return markersFor().filter(marker => {
    if (currentFilter === 'remaining' && marker.collected) return false;
    if (currentFilter === 'collected' && !marker.collected) return false;
    if (term && !`${marker.name} ${marker.note}`.toLowerCase().includes(term)) return false;
    return true;
  });
}

function renderMarkers() {
  const markers = markersFor();
  const visible = visibleMarkers();
  const visibleIds = new Set(visible.map(marker => marker.id));
  els.layer.innerHTML = markers.map(marker => {
    const filtered = !visibleIds.has(marker.id);
    const glyph = marker.collected ? '×' : '•';
    const classes = `map-marker${marker.collected ? ' collected' : ''}${filtered ? ' filtered-out' : ''}`;
    const label = `${marker.name}, ${marker.collected ? 'collected' : 'not collected'}`;
    return `<button type="button" class="${classes}" data-marker-id="${escapeHtml(marker.id)}" style="left:${marker.x * 100}%;top:${marker.y * 100}%" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}"><span class="marker-glyph">${glyph}</span></button>`;
  }).join('');
  const search = els.search.value.trim().toLowerCase();
  if (search) {
    els.layer.querySelectorAll('.map-marker:not(.filtered-out)').forEach(node => {
      const marker = markers.find(item => item.id === node.dataset.markerId);
      node.classList.toggle('search-dim', !`${marker?.name || ''} ${marker?.note || ''}`.toLowerCase().includes(search));
      node.classList.toggle('search-match', !node.classList.contains('search-dim'));
    });
  }
  els.visibleCount.textContent = `${visible.length} of ${markers.length} markers shown`;
  els.emptyState.hidden = markers.length > 0;
  els.emptyState.style.display = markers.length > 0 ? 'none' : 'flex';
}

function renderAll() {
  renderSidebar();
  renderMapHeader();
  renderMarkers();
}

function setMap(mapId) {
  if (!MAPS.some(map => map.id === mapId)) return;
  currentMapId = mapId;
  state.currentMapId = mapId;
  const map = currentMap();
  els.image.src = map.image;
  els.image.alt = `${map.name} map`;
  els.image.onload = () => {
    imageReady = true;
    fitMap();
    renderMarkers();
  };
  if (els.image.complete && els.image.naturalWidth > 0) {
    imageReady = true;
    fitMap();
  } else imageReady = false;
  cancelPlacement();
  els.search.value = '';
  renderAll();
  saveState();
  els.sidebar.classList.remove('mobile-open');
}

function updateStageTransform() {
  if (!imageReady) return;
  els.stage.style.transform = `translate(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px)) scale(${scale})`;
  els.zoomLevel.textContent = `${Math.round((scale / fitScale) * 100)}%`;
}
function fitMap() {
  if (!imageReady) return;
  const map = currentMap();
  const rect = els.viewport.getBoundingClientRect();
  const padding = 64;
  fitScale = Math.min((rect.width - padding) / map.width, (rect.height - padding) / map.height);
  if (!Number.isFinite(fitScale) || fitScale <= 0) fitScale = 0.2;
  scale = fitScale;
  pan = { x: 0, y: 0 };
  updateStageTransform();
}
function zoomAt(clientX, clientY, factor) {
  if (!imageReady) return;
  const rect = els.viewport.getBoundingClientRect();
  const pointX = clientX - rect.left - rect.width / 2;
  const pointY = clientY - rect.top - rect.height / 2;
  const newScale = Math.max(fitScale * 0.35, Math.min(fitScale * 5, scale * factor));
  const ratio = newScale / scale;
  pan.x = pointX - (pointX - pan.x) * ratio;
  pan.y = pointY - (pointY - pan.y) * ratio;
  scale = newScale;
  updateStageTransform();
}
function zoomCenter(factor) {
  const rect = els.viewport.getBoundingClientRect();
  zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, factor);
}

function enterPlacement() {
  placementMode = true;
  editMode = true;
  els.editModeButton.setAttribute('aria-pressed', 'true');
  els.addButton.classList.add('active');
  els.viewport.classList.add('is-placement');
  els.placementHint.hidden = false;
  els.mapHint.textContent = 'Click anywhere on the map to place a marker';
  showToast('Click the map where the oddity is located.');
}
function cancelPlacement() {
  placementMode = false;
  editMode = false;
  els.editModeButton.setAttribute('aria-pressed', 'false');
  els.addButton.classList.remove('active');
  els.viewport.classList.remove('is-placement');
  els.placementHint.hidden = true;
  els.mapHint.textContent = 'Scroll to zoom · Drag to pan · Select a marker to update it';
}
function setEditMode(enabled) {
  editMode = Boolean(enabled);
  els.editModeButton.setAttribute('aria-pressed', String(editMode));
  els.mapHint.textContent = editMode ? 'Edit mode active · Click “Add oddity” to place a marker' : 'Scroll to zoom · Drag to pan · Select a marker to update it';
  if (!editMode) cancelPlacement();
}

function imagePositionFromClient(clientX, clientY) {
  const rect = els.stage.getBoundingClientRect();
  const x = (clientX - rect.left) / rect.width;
  const y = (clientY - rect.top) / rect.height;
  return { x: Math.max(0, Math.min(1, x)), y: Math.max(0, Math.min(1, y)) };
}

function openMarkerDialog(marker = null, position = null) {
  editingMarkerId = marker?.id || null;
  pendingPosition = position;
  draftCollected = marker ? marker.collected : false;
  els.modalTitle.textContent = marker ? 'Oddity details' : 'New oddity';
  els.modalSubtitle.textContent = marker ? 'Update this marker or change its collection status.' : `Add a marker to ${currentMap().name}.`;
  els.modalKicker.textContent = marker ? 'ODDITY RECORD / EDIT' : 'ODDITY RECORD / NEW';
  els.markerName.value = marker?.name || '';
  els.markerNote.value = marker?.note || '';
  els.deleteButton.hidden = !marker;
  updateStatusToggle();
  els.modal.hidden = false;
  document.body.style.overflow = 'hidden';
  setTimeout(() => els.markerName.focus(), 20);
}
function closeModal() {
  els.modal.hidden = true;
  document.body.style.overflow = '';
  editingMarkerId = null;
  pendingPosition = null;
}
function updateStatusToggle() {
  els.statusToggle.setAttribute('aria-pressed', String(draftCollected));
  els.statusLabel.textContent = draftCollected ? 'COLLECTED' : 'NOT COLLECTED';
  els.statusExplainer.textContent = draftCollected ? 'This oddity is marked as recovered.' : 'Mark this oddity when you collect it.';
}
function handleMarkerSave(event) {
  event.preventDefault();
  const name = els.markerName.value.trim();
  if (!name) { els.markerName.focus(); return; }
  const note = els.markerNote.value.trim();
  const mapData = state.maps[currentMapId];
  const wasEditing = Boolean(editingMarkerId);
  if (editingMarkerId) {
    const marker = mapData.markers.find(item => item.id === editingMarkerId);
    if (marker) { marker.name = name; marker.note = note; marker.collected = draftCollected; }
  } else if (pendingPosition) {
    const marker = { id: createId(), name, note, x: pendingPosition.x, y: pendingPosition.y, collected: draftCollected };
    mapData.markers.push(marker);
  }
  closeModal();
  saveState();
  renderAll();
  showToast(wasEditing ? 'Oddity record updated.' : 'Oddity added to the map.');
}
function createId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `oddity-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
function deleteCurrentMarker() {
  if (!editingMarkerId) return;
  const marker = markersFor().find(item => item.id === editingMarkerId);
  if (!marker || !window.confirm(`Delete “${marker.name}” from this map?`)) return;
  state.maps[currentMapId].markers = markersFor().filter(item => item.id !== editingMarkerId);
  closeModal();
  saveState();
  renderAll();
  showToast('Oddity marker deleted.');
}

function exportBackup() {
  const backup = { ...state, exportedAt: new Date().toISOString(), app: 'UnderRail Oddity Field Log' };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `underrail-oddity-backup-${new Date().toISOString().slice(0,10)}.json`;
  document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  showToast('Backup exported. Keep this file somewhere safe.');
}
function importBackup(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      if (!parsed || parsed.version !== 1 || !parsed.maps || !MAPS.every(map => parsed.maps[map.id] && Array.isArray(parsed.maps[map.id].markers))) {
        throw new Error('This file does not look like an UnderRail tracker backup.');
      }
      const imported = defaultState();
      for (const map of MAPS) imported.maps[map.id].markers = parsed.maps[map.id].markers.filter(isValidMarker).map(normalizeMarker);
      imported.currentMapId = MAPS.some(map => map.id === parsed.currentMapId) ? parsed.currentMapId : currentMapId;
      if (!window.confirm('Import this backup and replace the tracker data currently saved in this browser?')) return;
      state = imported;
      currentMapId = imported.currentMapId;
      saveState();
      setMap(currentMapId);
      renderAll();
      showToast('Backup restored successfully.');
    } catch (error) {
      console.error(error);
      showToast(error.message || 'Could not read that backup file.');
    } finally { $('#import-file').value = ''; }
  };
  reader.onerror = () => showToast('Could not read that file.');
  reader.readAsText(file);
}

// Navigation and controls
els.mapNav.addEventListener('click', event => {
  const button = event.target.closest('[data-map]');
  if (button) setMap(button.dataset.map);
});
$('#mobile-menu').addEventListener('click', () => els.sidebar.classList.toggle('mobile-open'));
$('#export-button').addEventListener('click', exportBackup);
$('#import-button').addEventListener('click', () => $('#import-file').click());
$('#import-file').addEventListener('change', event => importBackup(event.target.files?.[0]));
$('#add-marker-button').addEventListener('click', () => placementMode ? cancelPlacement() : enterPlacement());
els.editModeButton.addEventListener('click', () => setEditMode(!editMode));
$('#cancel-placement').addEventListener('click', cancelPlacement);
$('#zoom-in').addEventListener('click', () => zoomCenter(1.25));
$('#zoom-out').addEventListener('click', () => zoomCenter(0.8));
$('#fit-map').addEventListener('click', fitMap);
$('#reset-view').addEventListener('click', fitMap);
$('#cancel-modal').addEventListener('click', closeModal);
$('#modal-close').addEventListener('click', closeModal);
$('#delete-marker').addEventListener('click', deleteCurrentMarker);
els.statusToggle.addEventListener('click', () => { draftCollected = !draftCollected; updateStatusToggle(); });
els.markerForm.addEventListener('submit', handleMarkerSave);
els.modal.addEventListener('click', event => { if (event.target === els.modal) closeModal(); });
els.search.addEventListener('input', renderMarkers);
els.search.addEventListener('keydown', event => { if (event.key === 'Escape') { els.search.value = ''; renderMarkers(); els.search.blur(); } });
document.querySelectorAll('[data-filter]').forEach(button => button.addEventListener('click', () => {
  currentFilter = button.dataset.filter;
  document.querySelectorAll('[data-filter]').forEach(item => item.classList.toggle('active', item === button));
  renderMarkers();
}));

// Marker interactions are delegated so rerendering does not lose listeners.
els.layer.addEventListener('click', event => {
  const markerButton = event.target.closest('[data-marker-id]');
  if (!markerButton) return;
  const marker = markersFor().find(item => item.id === markerButton.dataset.markerId);
  if (marker) openMarkerDialog(marker);
});

// Pointer drag pans the map. Marker buttons remain clickable because their pointerdown is ignored.
els.viewport.addEventListener('pointerdown', event => {
  if (event.target.closest('.map-marker') || placementMode || event.button !== 0) return;
  dragging = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, panX: pan.x, panY: pan.y, moved: false };
  els.viewport.setPointerCapture(event.pointerId);
  els.viewport.classList.add('is-panning');
});
els.viewport.addEventListener('pointermove', event => {
  if (!dragging || dragging.pointerId !== event.pointerId) return;
  const dx = event.clientX - dragging.startX;
  const dy = event.clientY - dragging.startY;
  if (Math.abs(dx) + Math.abs(dy) > 3) dragging.moved = true;
  pan.x = dragging.panX + dx;
  pan.y = dragging.panY + dy;
  updateStageTransform();
});
function endDrag(event) {
  if (!dragging || dragging.pointerId !== event.pointerId) return;
  const moved = dragging.moved;
  dragging = null;
  els.viewport.classList.remove('is-panning');
  els.viewport.dataset.moved = moved ? 'true' : 'false';
  setTimeout(() => { delete els.viewport.dataset.moved; }, 0);
}
els.viewport.addEventListener('pointerup', endDrag);
els.viewport.addEventListener('pointercancel', endDrag);
els.viewport.addEventListener('click', event => {
  if (event.target.closest('.map-marker')) return;
  if (els.viewport.dataset.moved === 'true') return;
  if (placementMode || editMode) {
    const stageRect = els.stage.getBoundingClientRect();
    const insideImage = event.clientX >= stageRect.left && event.clientX <= stageRect.right
      && event.clientY >= stageRect.top && event.clientY <= stageRect.bottom;
    if (!insideImage) return;
    const position = imagePositionFromClient(event.clientX, event.clientY);
    openMarkerDialog(null, position);
  }
});
els.viewport.addEventListener('wheel', event => {
  event.preventDefault();
  zoomAt(event.clientX, event.clientY, event.deltaY < 0 ? 1.12 : 0.89);
}, { passive: false });

// Keyboard shortcuts
window.addEventListener('keydown', event => {
  const target = event.target;
  const typing = target && (target.matches('input, textarea, select') || target.isContentEditable);
  if (event.key === 'Escape') {
    if (!els.modal.hidden) closeModal();
    else if (placementMode) cancelPlacement();
    else els.sidebar.classList.remove('mobile-open');
    return;
  }
  if (typing || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === '+' || event.key === '=') zoomCenter(1.2);
  if (event.key === '-') zoomCenter(0.83);
  if (event.key.toLowerCase() === 'f') fitMap();
  if (event.key === '/') { event.preventDefault(); els.search.focus(); }
  if (event.key.toLowerCase() === 'a') enterPlacement();
});

window.addEventListener('resize', () => fitMap());
if ('ResizeObserver' in window) {
  resizeObserver = new ResizeObserver(() => fitMap());
  resizeObserver.observe(els.viewport);
}

// Initial render
renderAll();
setMap(currentMapId);
