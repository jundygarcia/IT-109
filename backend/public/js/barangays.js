/* Admin: barangay management CRUD (Jundy Tautjo) with map centre picker (Ivan's maps) */
(async function () {
  const E = window.Eco;
  const { el, icon, api } = E;
  const ctx = await E.init({ roles: ['admin'], title: 'Barangays', subtitle: 'Areas served by EcoSync and their map centres' });
  const { content, actions } = ctx;
  actions.prepend(el('button', { class: 'btn', type: 'button', onclick: () => openForm() }, icon('plus'), 'Add barangay'));

  const search = el('input', { type: 'search', placeholder: 'Search barangay', 'aria-label': 'Search barangay' });
  const tbody = el('tbody');
  const mapEl = el('div', { class: 'map short' });
  content.replaceChildren(el('div', { class: 'grid grid-3' },
    el('div', { class: 'card flush span-2' },
      el('div', { style: 'padding:18px 20px 0' }, el('div', { class: 'toolbar' }, el('div', { class: 'grow input-icon' }, icon('search'), search))),
      el('div', { class: 'table-wrap' }, el('table', null,
        el('thead', null, el('tr', null, el('th', null, 'Barangay'), el('th', { class: 'num' }, 'Residents'), el('th', { class: 'num' }, 'Reports'), el('th', { class: 'num hide-sm' }, 'Schedules'), el('th', { class: 'hide-sm' }, 'Map centre'), el('th', { class: 'num' }, ''))),
        tbody))),
    el('div', { class: 'card' }, el('div', { class: 'card-head' }, el('h2', null, 'Map')), mapEl)));

  let rows = [];
  const map = await EcoMap.createMap(mapEl);
  let layer = L.layerGroup().addTo(map);
  search.addEventListener('input', render);

  async function load() {
    tbody.replaceChildren(el('tr', null, el('td', { colspan: 6 }, E.loading())));
    try { rows = await api('/api/barangays'); render(); } catch (err) { tbody.replaceChildren(el('tr', null, el('td', { colspan: 6 }, E.errorState(err, load)))); }
  }

  function render() {
    const q = search.value.trim().toLowerCase();
    const shown = rows.filter((b) => b.name.toLowerCase().includes(q));
    tbody.replaceChildren(...(shown.length ? shown.map((b) => el('tr', null,
      el('td', { class: 'cell-title' }, b.name),
      el('td', { class: 'num' }, b.residents), el('td', { class: 'num' }, b.reports), el('td', { class: 'num hide-sm' }, b.schedules),
      el('td', { class: 'hide-sm coords' }, b.center_lat ? `${b.center_lat}, ${b.center_lng}` : 'Not set'),
      el('td', { class: 'actions' },
        el('button', { class: 'btn sm ghost', type: 'button', 'aria-label': 'Edit barangay', onclick: () => openForm(b) }, icon('pencil')),
        el('button', { class: 'btn sm ghost', type: 'button', 'aria-label': 'Delete barangay', onclick: () => remove(b) }, icon('trash-2')))))
      : [el('tr', null, el('td', { colspan: 6 }, E.emptyState('No barangays', 'Add the first barangay.', 'building-2')))]));
    layer.clearLayers();
    const pts = [];
    shown.filter((b) => b.center_lat).forEach((b) => {
      L.circleMarker([b.center_lat, b.center_lng], { radius: 9, color: '#15803d', fillColor: '#22c55e', fillOpacity: 0.6 })
        .bindTooltip(b.name).addTo(layer);
      pts.push([b.center_lat, b.center_lng]);
    });
    if (pts.length) map.fitBounds(pts, { padding: [30, 30], maxZoom: 15 });
  }

  async function remove(b) {
    if (!(await E.confirmDialog({ title: 'Delete barangay?', message: `"${b.name}" will be deleted. This is only possible when no users, reports or schedules use it.`, confirmText: 'Delete' }))) return;
    try { await api(`/api/barangays/${b.id}`, { method: 'DELETE' }); E.toast("Barangay deleted"); load(); } catch (err) { E.toast(err.message, 'error'); }
  }

  async function openForm(b) {
    const form = el('form', { class: 'form-grid', novalidate: true, id: 'brgyForm' });
    const lat = el('input', { name: 'center_lat', inputmode: 'decimal', value: b && b.center_lat ? b.center_lat : '' });
    const lng = el('input', { name: 'center_lng', inputmode: 'decimal', value: b && b.center_lng ? b.center_lng : '' });
    const mapBox = el('div', { class: 'map short' });
    const holder = el('div', { class: 'full' });
    const status = el('span', { class: 'small muted' }, 'Optional: click the map to set where the map opens for this barangay.');
    form.append(E.field('Barangay name', el('input', { name: 'name', maxlength: 100, value: b ? b.name : '' }), { full: true, required: true }),
      el('div', { class: 'field full' }, el('span', { class: 'label' }, 'Map centre'), holder, mapBox, status),
      E.field('Latitude', lat), E.field('Longitude', lng));
    const save = el('button', { class: 'btn', type: 'submit', form: 'brgyForm' }, icon('check'), b ? 'Save changes' : 'Add barangay');
    const m = E.modal({ title: b ? 'Edit barangay' : 'Add barangay', body: form, wide: true, footer: [el('button', { class: 'btn secondary', type: 'button', onclick: () => m.close() }, 'Cancel'), save] });
    const picker = await EcoMap.locationPicker({ mapEl: mapBox, latInput: lat, lngInput: lng, center: b && b.center_lat ? { lat: b.center_lat, lng: b.center_lng } : null, statusEl: status });
    holder.append(picker.tools);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      E.clearFieldErrors(form);
      const body = E.formData(form);
      body.center_lat = body.center_lat === '' ? null : Number(body.center_lat);
      body.center_lng = body.center_lng === '' ? null : Number(body.center_lng);
      await E.busy(save, async () => {
        try {
          await api(b ? `/api/barangays/${b.id}` : '/api/barangays', { method: b ? 'PUT' : 'POST', body });
          m.close(); E.toast(b ? 'Barangay updated' : 'Barangay added'); load();
        } catch (err) { E.showFieldErrors(form, err); E.toast(err.message, 'error'); }
      });
    });
  }

  load();
})();
