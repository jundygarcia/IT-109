/* Admin: collection tracking (Hector) - monitor every route, correct statuses, view history */
(async function () {
  const E = window.Eco;
  const { el, icon, api } = E;
  const ctx = await E.init({ roles: ['admin'], title: 'Collection Tracking', subtitle: 'Live status of every garbage collection route' });
  const { content, actions } = ctx;
  const list = await E.barangays();

  const dateIn = el('input', { type: 'date', value: E.todayStr(), 'aria-label': 'Collection date' });
  const statusSel = E.select('status', [['', 'All statuses'], ['pending', 'Pending'], ['ongoing', 'Ongoing'], ['collected', 'Collected']], '', { 'aria-label': 'Status' });
  const brgySel = E.select('barangay_id', [['', 'All barangays'], ...list.map((b) => [b.id, b.name])], '', { 'aria-label': 'Barangay' });
  const genBtn = el('button', { class: 'btn', type: 'button' }, icon('list-checks'), 'Generate for date');
  actions.prepend(genBtn);
  const tiles = el('div', { class: 'grid grid-4' });
  const tbody = el('tbody');

  content.replaceChildren(tiles,
    el('section', { class: 'card flush mt' },
      el('div', { style: 'padding:18px 20px 0' }, el('div', { class: 'toolbar' }, el('span', { class: 'label' }, 'Date'), dateIn, statusSel, brgySel,
        el('button', { class: 'btn secondary', type: 'button', onclick: () => { dateIn.value = ''; load(); } }, 'All dates'))),
      el('div', { class: 'table-wrap' }, el('table', null,
        el('thead', null, el('tr', null, el('th', null, 'Date'), el('th', null, 'Route'), el('th', null, 'Barangay'), el('th', { class: 'hide-sm' }, 'Collector'), el('th', null, 'Status'), el('th', { class: 'hide-sm' }, 'Remarks'), el('th', { class: 'num' }, ''))),
        tbody))));

  [dateIn, statusSel, brgySel].forEach((x) => x.addEventListener('change', load));
  genBtn.addEventListener('click', () => E.busy(genBtn, async () => {
    try {
      const r = await api('/api/tracking/generate', { method: 'POST', body: { date: dateIn.value || E.todayStr() } });
      E.toast(r.message, r.created ? 'success' : 'info'); load();
    } catch (err) { E.toast(err.message, 'error'); }
  }));

  async function load() {
    tbody.replaceChildren(el('tr', null, el('td', { colspan: 7 }, E.loading())));
    try {
      const rows = await api('/api/tracking' + E.qs({ date: dateIn.value, status: statusSel.value, barangay_id: brgySel.value }));
      const c = (s) => rows.filter((r) => r.status === s).length;
      const tile = (ic, col, lbl, v) => el('div', { class: 'card' }, el('div', { class: 'kpi' }, el('span', { class: 'kpi-icon ' + col }, icon(ic, 'icon-lg')), el('div', null, el('div', { class: 'label' }, lbl), el('div', { class: 'value' }, v))));
      tiles.replaceChildren(tile('clipboard-list', 'blue', 'Records shown', rows.length), tile('clock', 'amber', 'Pending', c('pending')),
        tile('truck', 'violet', 'Ongoing', c('ongoing')), tile('circle-check', '', 'Collected', `${c('collected')}${rows.length ? ` (${Math.round(c('collected') / rows.length * 100)}%)` : ''}`));
      tbody.replaceChildren(...(rows.length ? rows.map(row) : [el('tr', null, el('td', { colspan: 7 }, E.emptyState('No tracking records', 'Use "Generate for date" to create pending records for every schedule on that day.', 'truck')))]));
    } catch (err) { tbody.replaceChildren(el('tr', null, el('td', { colspan: 7 }, E.errorState(err, load)))); }
  }

  function row(t) {
    return el('tr', null,
      el('td', null, E.fmtDate(t.collection_date)),
      el('td', null, el('div', { class: 'cell-title' }, t.route_name), el('div', { class: 'cell-sub' }, `${t.collection_day} ${E.fmtTime(t.collection_time)}`)),
      el('td', null, t.barangay_name), el('td', { class: 'hide-sm' }, t.collector_name), el('td', null, E.badge(t.status)),
      el('td', { class: 'hide-sm' }, t.remarks || '-'),
      el('td', { class: 'actions' },
        el('button', { class: 'btn sm ghost', type: 'button', onclick: () => edit(t) }, icon('pencil'), 'Update'),
        el('button', { class: 'btn sm ghost', type: 'button', 'aria-label': 'Delete record', onclick: () => remove(t) }, icon('trash-2'))));
  }

  async function edit(t) {
    const body = el('div', null, E.loading());
    const m = E.modal({ title: `${t.route_name} · ${E.fmtDate(t.collection_date)}`, body });
    const full = await api(`/api/tracking/${t.id}`);
    const sel = E.select('status', [['pending', 'Pending'], ['ongoing', 'Ongoing'], ['collected', 'Collected']], full.status);
    const remarks = el('textarea', { name: 'remarks', maxlength: 500, style: 'min-height:70px' });
    remarks.value = full.remarks || '';
    const save = el('button', { class: 'btn', type: 'button' }, icon('check'), 'Save');
    body.replaceChildren(el('div', { class: 'alert info mb' }, icon('info'), 'Admins can correct any status. Residents of the barangay are notified when a collection starts or finishes.'),
      el('div', { class: 'stack' }, E.field('Status', sel), E.field('Remarks', remarks), el('div', { class: 'row', style: 'justify-content:flex-end' }, save)),
      el('h3', { class: 'mt mb' }, 'History'),
      el('ul', { class: 'timeline' }, full.history.map((h) => el('li', null,
        el('div', { class: 't-title' }, h.old_status ? `${E.label(h.old_status)} → ${E.label(h.new_status)}` : E.label(h.new_status)),
        el('div', { class: 't-meta' }, `${E.fmtDateTime(h.changed_at)}${h.changed_by_name ? ' · ' + h.changed_by_name : ''}`),
        h.remarks ? el('div', { class: 'small' }, h.remarks) : null))));
    save.addEventListener('click', () => E.busy(save, async () => {
      try {
        await api(`/api/tracking/${t.id}/status`, { method: 'PATCH', body: { status: sel.value, remarks: remarks.value.trim() || null } });
        E.toast('Collection status updated'); m.close(); load();
      } catch (err) { E.toast(err.message, 'error'); }
    }));
  }

  async function remove(t) {
    if (!(await E.confirmDialog({ title: 'Delete tracking record?', message: `The ${E.fmtDate(t.collection_date)} record for "${t.route_name}" and its history will be deleted.`, confirmText: 'Delete' }))) return;
    try { await api(`/api/tracking/${t.id}`, { method: 'DELETE' }); E.toast('Record deleted'); load(); } catch (err) { E.toast(err.message, 'error'); }
  }

  load();
})();
