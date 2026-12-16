/* =====================================================================
   EcoSync maps (Ivan Revilla) - Leaflet + OpenStreetMap
   - interactive map with coloured report markers
   - GPS capture (browser geolocation)
   - address search (geocoding) and reverse geocoding through our server
   - manual pin placement when GPS is unavailable
   - latitude / longitude validation
   Map tiles need an internet connection. Without it the map stays grey,
   but clicking, GPS and manual coordinates still work.
   ===================================================================== */
(function () {
  'use strict';
  const { el, icon, api, toast } = window.Eco;

  const STATUS_COLOR = { pending: '#f59e0b', under_review: '#2563eb', in_progress: '#7c3aed', resolved: '#16a34a', rejected: '#6b7280' };

  function validLatLng(lat, lng) {
    return Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
  }

  async function createMap(container, center) {
    const cfg = await window.Eco.config();
    const c = center && validLatLng(center.lat, center.lng) ? center : cfg.map;
    const map = L.map(container, { scrollWheelZoom: true }).setView([c.lat, c.lng], c.zoom || cfg.map.zoom);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);
    setTimeout(() => map.invalidateSize(), 200);
    return map;
  }

  function pinIcon(status) {
    const cls = status === 'pick' || STATUS_COLOR[status] ? status : 'pending'; // whitelist: never raw input
    return L.divIcon({ className: '', html: `<div class="pin ${cls}"></div>`, iconSize: [26, 26], iconAnchor: [13, 26], popupAnchor: [0, -24] });
  }

  // Popup content is built with DOM nodes (textContent) so report titles cannot inject HTML
  function reportPopup(r, linkBuilder) {
    const box = el('div', null,
      el('strong', null, r.title), el('br'),
      el('span', null, r.barangay_name || ''), el('br'),
      window.Eco.badge(r.status), ' ',
      el('span', { class: 'small muted' }, window.Eco.fmtDate(r.created_at)));
    if (linkBuilder) {
      const href = linkBuilder(r);
      if (href) box.append(el('div', { class: 'mt-sm' }, el('a', { href }, 'View details')));
    }
    return box;
  }

  function addReportMarkers(map, reports, linkBuilder) {
    const layer = L.layerGroup().addTo(map);
    const bounds = [];
    reports.forEach((r) => {
      if (!validLatLng(r.latitude, r.longitude)) return;
      L.marker([r.latitude, r.longitude], { icon: pinIcon(r.status), title: r.title })
        .bindPopup(() => reportPopup(r, linkBuilder)).addTo(layer);
      bounds.push([r.latitude, r.longitude]);
    });
    if (bounds.length) map.fitBounds(bounds, { padding: [30, 30], maxZoom: 16 });
    return layer;
  }

  function legend() {
    return el('div', { class: 'map-legend' }, Object.entries(STATUS_COLOR).map(([s, c]) =>
      el('span', null, el('i', { style: `background:${c}` }), window.Eco.label(s))));
  }

  /**
   * Location picker used in the report form.
   * Fills the given latitude/longitude/address inputs.
   */
  async function locationPicker({ mapEl, latInput, lngInput, addressInput, center, statusEl }) {
    const map = await createMap(mapEl, center);
    let marker = null;
    const setStatus = (text) => { if (statusEl) statusEl.textContent = text; };

    async function place(lat, lng, { reverse = true, zoom } = {}) {
      if (!validLatLng(lat, lng)) { toast('That location is not valid. Latitude must be -90 to 90 and longitude -180 to 180.', 'error'); return; }
      latInput.value = lat.toFixed(6);
      lngInput.value = lng.toFixed(6);
      if (!marker) {
        marker = L.marker([lat, lng], { draggable: true, icon: pinIcon('pick'), title: 'Report location' }).addTo(map);
        marker.on('dragend', () => { const p = marker.getLatLng(); place(p.lat, p.lng); });
      } else marker.setLatLng([lat, lng]);
      map.setView([lat, lng], zoom || Math.max(map.getZoom(), 16));
      setStatus(`Pinned at ${lat.toFixed(5)}, ${lng.toFixed(5)}`);
      if (reverse && addressInput) {
        try {
          const r = await api(`/api/geo/reverse?lat=${lat}&lng=${lng}`);
          if (r.display_name) addressInput.value = r.display_name.slice(0, 255);
        } catch (err) { setStatus('Pinned. Address lookup unavailable - you can type the address.'); }
      }
    }

    map.on('click', (e) => place(e.latlng.lat, e.latlng.lng));

    // Typing coordinates by hand also moves the pin
    const fromInputs = () => {
      const lat = parseFloat(latInput.value); const lng = parseFloat(lngInput.value);
      if (validLatLng(lat, lng)) place(lat, lng, { reverse: false });
    };
    latInput.addEventListener('change', fromInputs);
    lngInput.addEventListener('change', fromInputs);

    function useGps(button) {
      if (!navigator.geolocation) { toast('GPS is not available in this browser. Click the map to place the pin.', 'error'); return; }
      button.disabled = true;
      setStatus('Getting your GPS location...');
      navigator.geolocation.getCurrentPosition(
        (pos) => { button.disabled = false; place(pos.coords.latitude, pos.coords.longitude, { zoom: 17 }); toast(`GPS location captured (accuracy about ${Math.round(pos.coords.accuracy)} m)`); },
        (err) => {
          button.disabled = false;
          const msg = err.code === 1 ? 'Location permission was denied.' : 'Could not get your GPS location.';
          setStatus(msg + ' Click on the map to place the pin manually.');
          toast(msg + ' Click on the map to place the pin manually.', 'error');
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 }
      );
    }

    function searchBox() {
      const input = el('input', { type: 'search', placeholder: 'Search an address or landmark...', 'aria-label': 'Search address' });
      const results = el('div', { class: 'map-results hidden' });
      const run = async () => {
        const q = input.value.trim();
        if (q.length < 3) return;
        results.classList.remove('hidden');
        results.replaceChildren(el('div', { class: 'loading' }, el('span', { class: 'spinner' })));
        try {
          const list = await api('/api/geo/search?q=' + encodeURIComponent(q));
          results.replaceChildren(...(list.length ? list.map((r) => el('button', {
            type: 'button',
            onclick: () => { results.classList.add('hidden'); if (addressInput) addressInput.value = r.display_name.slice(0, 255); place(r.lat, r.lng, { reverse: false, zoom: 17 }); }
          }, r.display_name)) : [el('div', { class: 'empty small' }, 'No match. Try another name or click the map.')]));
        } catch (err) {
          results.replaceChildren(el('div', { class: 'empty small' }, err.message));
        }
      };
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); run(); } });
      input.addEventListener('blur', () => setTimeout(() => results.classList.add('hidden'), 200));
      return el('div', { class: 'map-search' }, el('div', { class: 'input-icon' }, icon('search'), input), results);
    }

    const gpsBtn = el('button', { class: 'btn secondary', type: 'button', onclick: () => useGps(gpsBtn) }, icon('locate-fixed'), 'Use my GPS');
    const tools = el('div', { class: 'map-tools' }, searchBox(),
      el('button', { class: 'btn secondary', type: 'button', onclick: () => run2() }, icon('search'), 'Find'), gpsBtn);
    function run2() { const i = tools.querySelector('input'); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); }

    const lat0 = parseFloat(latInput.value); const lng0 = parseFloat(lngInput.value);
    if (validLatLng(lat0, lng0)) place(lat0, lng0, { reverse: false });
    return { map, tools, place, useGps };
  }

  window.EcoMap = { createMap, addReportMarkers, pinIcon, legend, locationPicker, validLatLng, STATUS_COLOR, reportPopup };
})();
