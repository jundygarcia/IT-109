/* Resident: illegal dumping reports (Ivan Revilla)
   create (photo + GPS + map pin + address), list, search, filter, view with
   status history, edit/delete while pending, community map */
(async function () {
  const E = window.Eco;
  const { el, icon, api } = E;
  const ctx = await E.init({ roles: ['resident'], title: 'My Dumping Reports', subtitle: 'Report illegal dumping and follow its status' });
  const { me, content, actions } = ctx;
  const cfg = await E.config();
  actions.prepend(el('button', { class: 'btn', type: 'button', onclick: () => openForm() }, icon('plus'), 'New report'));

  const state = { page: 1, limit: 10, status: '', search: '' };
  const tbody = el('tbody');
  const pagerBox = el('div', { class: 'pager' });
  const listCard = el('div', { class: 'card flush' });
  const mapCard = el('div', { class: 'card hidden' });
  const statusSel = E.select('status', [['', 'All statuses'], ['pending', 'Pending'], ['under_review', 'Under review'], ['in_progress', 'In progress'], ['resolved', 'Resolved'], ['rejected', 'Rejected']], '', { 'aria-label': 'Filter by status' });
  const search = el('input', { type: 'search', placeholder: 'Search title, description or address', 'aria-label': 'Search reports' });

  const tabs = el('div', { class: 'tabs', role: 'tablist' });
  const tabBtn = (text, show) => {
    const b = el('button', { type: 'button', role: 'tab', 'aria-selected': 'false' }, text);
    b.addEventListener('click', () => { E.$$('button', tabs).forEach((x) => x.setAttribute('aria-selected', 'false')); b.setAttribute('aria-selected', 'true'); show(); });
    tabs.append(b); return b;
  };
  const listTab = tabBtn('My reports', () => { listCard.classList.remove('hidden'); mapCard.classList.add('hidden'); });
  tabBtn('Community map', () => { listCard.classList.add('hidden'); mapCard.classList.remove('hidden'); loadCommunityMap(); });
  listTab.setAttribute('aria-selected', 'true');

  listCard.append(
    el('div', { class: 'card-head', style: 'padding:18px 20px 0' },
      el('div', { class: 'toolbar', style: 'width:100%;margin:0' },
        el('div', { class: 'grow input-icon' }, icon('search'), search), statusSel)),
    el('div', { class: 'table-wrap mt' }, el('table', null,
      el('thead', null, el('tr', null, el('th', null, ''), el('th', null, 'Report'), el('th', null, 'Status'), el('th', { class: 'hide-sm' }, 'Barangay'), el('th', { class: 'hide-sm' }, 'Submitted'), el('th', { class: 'num' }, 'Actions'))),
      tbody)),
    pagerBox);
  content.replaceChildren(tabs, listCard, mapCard);

  statusSel.addEventListener('change', () => { state.status = statusSel.value; state.page = 1; load(); });
  search.addEventListener('input', E.debounce(() => { state.search = search.value.trim(); state.page = 1; load(); }));

  async function load() {
    tbody.replaceChildren(el('tr', null, el('td', { colspan: 6 }, E.loading())));
    try {
      const r = await api('/api/reports' + E.qs({ page: state.page, limit: state.limit, status: state.status, search: state.search }));
      if (!r.items.length) {
        tbody.replaceChildren(el('tr', null, el('td', { colspan: 6 }, state.search || state.status
          ? E.emptyState('No matching reports', 'Try a different search or status filter.', 'search')
          : E.emptyState('No reports yet', 'Seen illegal dumping? Create your first report.', 'map-pin', el('button', { class: 'btn', type: 'button', onclick: () => openForm() }, icon('plus'), 'New report')))));
      } else {
        tbody.replaceChildren(...r.items.map(row));
      }
      E.pager(pagerBox, r, (p) => { state.page = p; load(); });
    } catch (err) { tbody.replaceChildren(el('tr', null, el('td', { colspan: 6 }, E.errorState(err, load)))); }
  }

  function row(x) {
    const pending = x.status === 'pending';
    return el('tr', null,
      el('td', null, x.photo_url ? el('img', { class: 'thumb', src: x.photo_url, alt: '' }) : el('div', { class: 'thumb placeholder' }, icon('image'))),
      el('td', null, el('div', { class: 'cell-title' }, x.title), el('div', { class: 'cell-sub' }, x.address || `${x.latitude}, ${x.longitude}`)),
      el('td', null, E.badge(x.status)),
      el('td', { class: 'hide-sm' }, x.barangay_name),
      el('td', { class: 'hide-sm' }, E.fmtDate(x.created_at)),
      el('td', { class: 'actions' },
        el('button', { class: 'btn sm ghost', type: 'button', onclick: () => openDetail(x.id) }, icon('eye'), 'View'),
        pending ? el('button', { class: 'btn sm ghost', type: 'button', onclick: () => openForm(x), 'aria-label': 'Edit report' }, icon('pencil')) : null,
        pending ? el('button', { class: 'btn sm ghost', type: 'button', onclick: () => remove(x), 'aria-label': 'Delete report' }, icon('trash-2')) : null));
  }

  async function remove(x) {
    const ok = await E.confirmDialog({ title: 'Delete this report?', message: `"${x.title}" will be permanently deleted. This cannot be undone.`, confirmText: 'Delete report' });
    if (!ok) return;
    try { await api(`/api/reports/${x.id}`, { method: 'DELETE' }); E.toast('Report deleted'); load(); } catch (err) { E.toast(err.message, 'error'); }
  }

  /* ---------------- Create / edit form ---------------- */
  async function openForm(existing) {
    const list = await E.barangays();
    const form = el('form', { class: 'form-grid', novalidate: true });
    const title = el('input', { name: 'title', maxlength: 150, value: existing ? existing.title : '', placeholder: 'e.g. Garbage pile near the creek' });
    const desc = el('textarea', { name: 'description', maxlength: 2000, placeholder: 'What did you see? How big is it? Since when?' });
    desc.value = existing ? existing.description : '';
    const brgy = E.select('barangay_id', list.map((b) => [b.id, b.name]), existing ? existing.barangay_id : me.barangay_id);
    const lat = el('input', { name: 'latitude', inputmode: 'decimal', value: existing ? existing.latitude : '', placeholder: '14.599500' });
    const lng = el('input', { name: 'longitude', inputmode: 'decimal', value: existing ? existing.longitude : '', placeholder: '120.984200' });
    const addr = el('input', { name: 'address', maxlength: 255, value: existing && existing.address ? existing.address : '', placeholder: 'Street, landmark or purok' });
    const photo = el('input', { name: 'photo', type: 'file', accept: 'image/jpeg,image/png,image/webp' });
    const preview = el('div');
    const mapEl = el('div', { class: 'map short', role: 'region', 'aria-label': 'Choose the location on the map' });
    const pinStatus = el('span', { class: 'small muted' }, 'Click the map, search an address, or use GPS to set the location.');

    photo.addEventListener('change', () => {
      preview.replaceChildren();
      const f = photo.files[0];
      if (!f) return;
      if (f.size > cfg.max_upload_mb * 1024 * 1024) { E.toast(`Photo is too large. Maximum is ${cfg.max_upload_mb} MB.`, 'error'); photo.value = ''; return; }
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) { E.toast('Only JPG, PNG or WEBP images are allowed.', 'error'); photo.value = ''; return; }
      preview.append(el('img', { class: 'photo mt-sm', src: URL.createObjectURL(f), alt: 'Selected photo preview' }));
    });

    const mapHolder = el('div', { class: 'full' });
    form.append(
      E.field('Title', title, { full: true, required: true }),
      E.field('Description', desc, { full: true, required: true, hint: 'At least 10 characters.' }),
      E.field('Barangay', brgy, { required: true }),
      E.field('Photo', photo, { hint: `JPG, PNG or WEBP up to ${cfg.max_upload_mb} MB${existing && existing.photo_url ? '. Leave empty to keep the current photo.' : ''}` }),
      el('div', { class: 'full' }, preview),
      el('div', { class: 'field full' }, el('span', { class: 'label req' }, 'Location'), mapHolder, mapEl, pinStatus),
      E.field('Latitude', lat, { required: true }),
      E.field('Longitude', lng, { required: true }),
      E.field('Address / landmark', addr, { full: true, hint: 'Filled in automatically when available (needs internet). You can edit it.' }));

    const submit = el('button', { class: 'btn', type: 'submit', form: 'reportForm' }, icon('send'), existing ? 'Save changes' : 'Submit report');
    form.id = 'reportForm';
    const m = E.modal({ title: existing ? 'Edit report' : 'Report illegal dumping', body: form, wide: true,
      footer: [el('button', { class: 'btn secondary', type: 'button', onclick: () => m.close() }, 'Cancel'), submit] });

    const center = existing ? { lat: existing.latitude, lng: existing.longitude, zoom: 16 }
      : (me.center_lat ? { lat: me.center_lat, lng: me.center_lng } : null);
    const picker = await EcoMap.locationPicker({ mapEl, latInput: lat, lngInput: lng, addressInput: addr, center, statusEl: pinStatus });
    mapHolder.append(picker.tools);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      E.clearFieldErrors(form);
      const la = parseFloat(lat.value); const ln = parseFloat(lng.value);
      if (!EcoMap.validLatLng(la, ln)) {
        E.showFieldErrors(form, { data: { errors: [{ path: 'latitude', msg: 'Pick a location on the map or enter valid coordinates' }] } });
        return;
      }
      const fd = new FormData(form);
      if (!photo.files.length) fd.delete('photo');
      await E.busy(submit, async () => {
        try {
          const r = await api(existing ? `/api/reports/${existing.id}` : '/api/reports', { method: existing ? 'PUT' : 'POST', form: fd });
          m.close();
          E.toast(existing ? 'Report updated' : 'Report submitted! Your barangay has been notified.');
          load();
          if (!existing) openDetail(r.report.id);
        } catch (err) { E.showFieldErrors(form, err); E.toast(err.message, 'error'); }
      });
    });
  }

  /* ---------------- Detail ---------------- */
  async function openDetail(id) {
    const body = el('div', null, E.loading());
    const m = E.modal({ title: 'Report details', body, wide: true });
    try {
      const r = await api(`/api/reports/${id}`);
      const mapEl = el('div', { class: 'map short' });
      body.replaceChildren(el('div', { class: 'grid grid-2' },
        el('div', { class: 'stack' },
          el('div', null, el('h2', null, r.title), el('div', { class: 'row mt-sm' }, E.badge(r.status), el('span', { class: 'small muted' }, 'Submitted ' + E.fmtDateTime(r.created_at)))),
          r.photo_url ? el('a', { href: r.photo_url, target: '_blank', rel: 'noopener' }, el('img', { class: 'photo', src: r.photo_url, alt: 'Photo of the reported dumping site' })) : el('div', { class: 'alert info' }, icon('image'), 'No photo was attached.'),
          el('p', { style: 'white-space:pre-wrap' }, r.description),
          el('dl', { class: 'dl' },
            el('dt', null, 'Barangay'), el('dd', null, r.barangay_name),
            el('dt', null, 'Address'), el('dd', null, r.address || '-'),
            el('dt', null, 'Coordinates'), el('dd', { class: 'coords' }, `${r.latitude}, ${r.longitude}`),
            el('dt', null, 'Admin remarks'), el('dd', null, r.admin_remarks || '-'))),
        el('div', { class: 'stack' }, mapEl,
          el('div', null, el('h3', { class: 'mb' }, 'Status history'),
            el('ul', { class: 'timeline' }, r.history.map((h) => el('li', null,
              el('div', { class: 't-title' }, h.old_status ? `${E.label(h.old_status)} → ${E.label(h.new_status)}` : E.label(h.new_status)),
              el('div', { class: 't-meta' }, `${E.fmtDateTime(h.changed_at)}${h.changed_by_name ? ' · ' + h.changed_by_name : ''}`),
              h.remarks ? el('div', { class: 'small' }, h.remarks) : null)))))));
      const map = await EcoMap.createMap(mapEl, { lat: r.latitude, lng: r.longitude, zoom: 16 });
      EcoMap.addReportMarkers(map, [r]);
      map.setView([r.latitude, r.longitude], 16);
    } catch (err) { body.replaceChildren(E.errorState(err)); }
    return m;
  }

  /* ---------------- Community map ---------------- */
  let communityLoaded = false;
  async function loadCommunityMap() {
    if (communityLoaded) return;
    communityLoaded = true;
    const mapEl = el('div', { class: 'map tall' });
    mapCard.replaceChildren(el('div', { class: 'card-head' }, el('div', null, el('h2', null, 'Community map'),
      el('p', null, 'All reported dumping sites. Reporter names are hidden for privacy.'))), mapEl, EcoMap.legend());
    try {
      const markers = await api('/api/reports/map');
      const map = await EcoMap.createMap(mapEl, me.center_lat ? { lat: me.center_lat, lng: me.center_lng } : null);
      EcoMap.addReportMarkers(map, markers, (x) => (x.is_mine ? `/reports.html?id=${x.id}` : null));
    } catch (err) { mapCard.append(E.errorState(err)); }
  }

  await load();
  const params = new URLSearchParams(location.search);
  if (params.get('new')) openForm();
  if (params.get('id')) openDetail(params.get('id'));
})();
