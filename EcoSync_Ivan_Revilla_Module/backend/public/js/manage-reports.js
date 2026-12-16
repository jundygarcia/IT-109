/* Admin: review illegal dumping reports (Jundy Tautjo + Ivan Revilla)
   Collectors get a read-only view of reports in the barangays they serve. */
(async function () {
  const E = window.Eco;
  const { el, icon, api } = E;
  const ctx = await E.init({
    roles: ['admin', 'collector'],
    title: (me) => (me.role === 'admin' ? 'Illegal Dumping Reports' : 'Reports in My Areas'),
    subtitle: (me) => (me.role === 'admin' ? 'Review reports, update their status and keep residents informed' : 'Reports from the barangays on your routes (read only)')
  });
  const { me, content } = ctx;
  const isAdmin = me.role === 'admin';
  const NEXT = {
    pending: ['under_review', 'in_progress', 'resolved', 'rejected'],
    under_review: ['in_progress', 'resolved', 'rejected'],
    in_progress: ['resolved', 'under_review'],
    resolved: ['in_progress'],
    rejected: ['under_review']
  };

  const list = await E.barangays();
  const state = { page: 1, limit: 10, status: '', barangay_id: '', search: '', from: '', to: '' };
  const statusSel = E.select('status', [['', 'All statuses'], ...Object.keys(NEXT).map((s) => [s, E.label(s)])], '', { 'aria-label': 'Status' });
  const brgySel = E.select('barangay_id', [['', 'All barangays'], ...list.map((b) => [b.id, b.name])], '', { 'aria-label': 'Barangay' });
  const search = el('input', { type: 'search', placeholder: 'Search reports...', 'aria-label': 'Search' });
  const from = el('input', { type: 'date', 'aria-label': 'From date' });
  const to = el('input', { type: 'date', 'aria-label': 'To date' });
  const tbody = el('tbody');
  const pagerBox = el('div', { class: 'pager' });
  const counts = el('div', { class: 'grid grid-4 mb' });
  const mapEl = el('div', { class: 'map' });

  content.replaceChildren(
    counts,
    el('div', { class: 'card flush' },
      el('div', { style: 'padding:18px 20px 0' }, el('div', { class: 'toolbar' },
        el('div', { class: 'grow input-icon' }, icon('search'), search), statusSel, brgySel, from, to,
        el('button', { class: 'btn secondary', type: 'button', onclick: reset }, icon('refresh-cw'), 'Reset'))),
      el('div', { class: 'table-wrap' }, el('table', null,
        el('thead', null, el('tr', null, el('th', null, ''), el('th', null, 'Report'), el('th', null, 'Status'), el('th', { class: 'hide-sm' }, 'Barangay'), el('th', { class: 'hide-sm' }, 'Reported by'), el('th', { class: 'hide-sm' }, 'Date'), el('th', { class: 'num' }, ''))),
        tbody)),
      pagerBox),
    el('section', { class: 'card mt' }, el('div', { class: 'card-head' }, el('div', null, el('h2', null, 'Map of reports on this page'))), mapEl, EcoMap.legend()));

  const map = await EcoMap.createMap(mapEl);
  let layer = null;

  function reset() {
    Object.assign(state, { page: 1, status: '', barangay_id: '', search: '', from: '', to: '' });
    statusSel.value = ''; brgySel.value = ''; search.value = ''; from.value = ''; to.value = '';
    load();
  }
  const onFilter = () => { Object.assign(state, { page: 1, status: statusSel.value, barangay_id: brgySel.value, from: from.value, to: to.value }); load(); };
  [statusSel, brgySel, from, to].forEach((x) => x.addEventListener('change', onFilter));
  search.addEventListener('input', E.debounce(() => { state.search = search.value.trim(); state.page = 1; load(); }));

  async function loadCounts() {
    const tiles = [['pending', 'amber', 'circle-alert', 'Pending'], ['under_review', 'blue', 'eye', 'Under review'], ['in_progress', 'violet', 'truck', 'In progress'], ['resolved', '', 'circle-check', 'Resolved']];
    try {
      const results = await Promise.all(tiles.map(([s]) => api('/api/reports' + E.qs({ status: s, limit: 1 }))));
      counts.replaceChildren(...tiles.map(([s, c, ic, lbl], i) => el('button', { class: 'card', type: 'button', style: 'text-align:left;cursor:pointer;font:inherit', onclick: () => { statusSel.value = s; onFilter(); } },
        el('div', { class: 'kpi' }, el('span', { class: 'kpi-icon ' + c }, icon(ic, 'icon-lg')), el('div', null, el('div', { class: 'label' }, lbl), el('div', { class: 'value' }, results[i].total))))));
    } catch { counts.replaceChildren(); }
  }

  async function load() {
    tbody.replaceChildren(el('tr', null, el('td', { colspan: 7 }, E.loading())));
    try {
      const r = await api('/api/reports' + E.qs(state));
      tbody.replaceChildren(...(r.items.length ? r.items.map(row)
        : [el('tr', null, el('td', { colspan: 7 }, E.emptyState('No reports found', 'Try changing the filters.', 'map-pin')))]));
      E.pager(pagerBox, r, (p) => { state.page = p; load(); });
      if (layer) layer.remove();
      layer = EcoMap.addReportMarkers(map, r.items, (x) => `#report-${x.id}`);
    } catch (err) { tbody.replaceChildren(el('tr', null, el('td', { colspan: 7 }, E.errorState(err, load)))); }
  }

  function row(x) {
    return el('tr', null,
      el('td', null, x.photo_url ? el('img', { class: 'thumb', src: x.photo_url, alt: '' }) : el('div', { class: 'thumb placeholder' }, icon('image'))),
      el('td', null, el('div', { class: 'cell-title' }, x.title), el('div', { class: 'cell-sub' }, x.address || `${x.latitude}, ${x.longitude}`)),
      el('td', null, E.badge(x.status)),
      el('td', { class: 'hide-sm' }, x.barangay_name),
      el('td', { class: 'hide-sm' }, x.resident_name),
      el('td', { class: 'hide-sm' }, E.fmtDate(x.created_at)),
      el('td', { class: 'actions' }, el('button', { class: 'btn sm ' + (isAdmin ? '' : 'secondary'), type: 'button', onclick: () => openDetail(x.id) }, isAdmin ? icon('clipboard-list') : icon('eye'), isAdmin ? 'Review' : 'View')));
  }

  async function openDetail(id) {
    const body = el('div', null, E.loading());
    const m = E.modal({ title: 'Report #' + id, body, wide: true });
    let r;
    try { r = await api(`/api/reports/${id}`); } catch (err) { body.replaceChildren(E.errorState(err)); return; }
    const mapEl2 = el('div', { class: 'map short' });

    let statusForm = null;
    if (isAdmin) {
      const options = NEXT[r.status] || [];
      const sel = E.select('status', options.map((s) => [s, E.label(s)]));
      const remarks = el('textarea', { name: 'remarks', maxlength: 500, placeholder: 'Message for the resident (optional)', style: 'min-height:70px' });
      const save = el('button', { class: 'btn', type: 'submit' }, icon('check'), 'Update status');
      const del = el('button', { class: 'btn danger-soft', type: 'button' }, icon('trash-2'), 'Delete report');
      statusForm = el('form', { class: 'card', style: 'background:var(--gray-25)' },
        el('h3', null, 'Update status'),
        el('p', { class: 'small muted mt-sm' }, 'The resident is notified in-app (and by e-mail if configured).'),
        el('div', { class: 'stack mt' }, E.field('New status', sel), E.field('Remarks', remarks), el('div', { class: 'row between' }, del, save)));
      if (!options.length) sel.disabled = true;
      statusForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        await E.busy(save, async () => {
          try {
            await api(`/api/reports/${id}/status`, { method: 'PATCH', body: { status: sel.value, remarks: remarks.value.trim() || undefined } });
            E.toast(`Status changed to ${E.label(sel.value)}. Resident notified.`);
            m.close(); load(); loadCounts();
          } catch (err) { E.toast(err.message, 'error'); }
        });
      });
      del.addEventListener('click', async () => {
        const ok = await E.confirmDialog({ title: 'Delete report?', message: `Report "${r.title}" and its history will be permanently deleted.`, confirmText: 'Delete' });
        if (!ok) return;
        try { await api(`/api/reports/${id}`, { method: 'DELETE' }); E.toast('Report deleted'); m.close(); load(); loadCounts(); } catch (err) { E.toast(err.message, 'error'); }
      });
    }

    body.replaceChildren(el('div', { class: 'grid grid-2' },
      el('div', { class: 'stack' },
        el('div', null, el('h2', null, r.title), el('div', { class: 'row mt-sm' }, E.badge(r.status), el('span', { class: 'small muted' }, E.fmtDateTime(r.created_at)))),
        r.photo_url ? el('a', { href: r.photo_url, target: '_blank', rel: 'noopener' }, el('img', { class: 'photo', src: r.photo_url, alt: 'Reported dumping site' })) : el('div', { class: 'alert info' }, icon('image'), 'No photo attached.'),
        el('p', { style: 'white-space:pre-wrap' }, r.description),
        el('dl', { class: 'dl' },
          el('dt', null, 'Reported by'), el('dd', null, r.resident_name),
          el('dt', null, 'Barangay'), el('dd', null, r.barangay_name),
          el('dt', null, 'Address'), el('dd', null, r.address || '-'),
          el('dt', null, 'Coordinates'), el('dd', { class: 'coords' }, `${r.latitude}, ${r.longitude}`))),
      el('div', { class: 'stack' }, mapEl2, statusForm,
        el('div', null, el('h3', { class: 'mb' }, 'Status history'),
          el('ul', { class: 'timeline' }, r.history.map((h) => el('li', null,
            el('div', { class: 't-title' }, h.old_status ? `${E.label(h.old_status)} → ${E.label(h.new_status)}` : E.label(h.new_status)),
            el('div', { class: 't-meta' }, `${E.fmtDateTime(h.changed_at)}${h.changed_by_name ? ' · ' + h.changed_by_name : ''}`),
            h.remarks ? el('div', { class: 'small' }, h.remarks) : null)))))));
    const m2 = await EcoMap.createMap(mapEl2, { lat: r.latitude, lng: r.longitude, zoom: 16 });
    EcoMap.addReportMarkers(m2, [r]);
    m2.setView([r.latitude, r.longitude], 16);
  }

  // Popup links "#report-ID" open the review dialog
  window.addEventListener('hashchange', () => {
    const mm = location.hash.match(/^#report-(\d+)$/);
    if (mm) { openDetail(mm[1]); history.replaceState(null, '', location.pathname + location.search); }
  });

  loadCounts();
  await load();
  const pid = new URLSearchParams(location.search).get('id');
  if (pid) openDetail(pid);
})();
