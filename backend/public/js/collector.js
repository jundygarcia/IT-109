/* Collector dashboard (Hector) - today's routes, start/finish collections, history */
(async function () {
  const E = window.Eco;
  const { el, icon, api } = E;
  const ctx = await E.init({
    roles: ['collector'],
    title: (me) => `Good day, ${me.full_name.split(' ')[0]}!`,
    subtitle: () => new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
  });
  const { content, actions } = ctx;
  const refreshBtn = el('button', { class: 'btn secondary', type: 'button', onclick: () => loadAll() }, icon('refresh-cw'), 'Refresh');
  actions.prepend(refreshBtn);

  const kpis = el('div', { class: 'grid grid-4' });
  const todayBox = el('div');
  const histBody = el('tbody');
  const statusSel = E.select('status', [['', 'All statuses'], ['pending', 'Pending'], ['ongoing', 'Ongoing'], ['collected', 'Collected']], '', { 'aria-label': 'Status' });
  const dateIn = el('input', { type: 'date', 'aria-label': 'Date' });
  const prepBtn = el('button', { class: 'btn', type: 'button' }, icon('list-checks'), "Prepare today's collections");

  content.replaceChildren(kpis,
    el('section', { class: 'card mt' },
      el('div', { class: 'card-head' }, el('div', null, el('h2', null, "Today's collections"), el('p', null, 'Start a route when you leave, mark it collected when you finish. Residents are notified automatically.')), prepBtn),
      todayBox),
    el('section', { class: 'card flush mt' },
      el('div', { class: 'card-head' }, el('div', null, el('h2', null, 'Collection history'), el('p', null, 'Your tracking records, newest first'))),
      el('div', { style: 'padding:0 20px' }, el('div', { class: 'toolbar' }, statusSel, dateIn,
        el('button', { class: 'btn secondary', type: 'button', onclick: () => { statusSel.value = ''; dateIn.value = ''; loadHistory(); } }, 'Clear'))),
      el('div', { class: 'table-wrap' }, el('table', null,
        el('thead', null, el('tr', null, el('th', null, 'Date'), el('th', null, 'Route'), el('th', { class: 'hide-sm' }, 'Barangay'), el('th', null, 'Status'), el('th', { class: 'hide-sm' }, 'Remarks'), el('th', { class: 'num' }, ''))),
        histBody))));

  [statusSel, dateIn].forEach((x) => x.addEventListener('change', loadHistory));

  prepBtn.addEventListener('click', () => E.busy(prepBtn, async () => {
    try {
      const r = await api('/api/tracking/generate', { method: 'POST', body: { date: E.todayStr() } });
      E.toast(r.created ? r.message : 'Today\'s collections are already prepared.', r.created ? 'success' : 'info');
      loadAll();
    } catch (err) { E.toast(err.message, 'error'); }
  }));

  async function setStatus(t, status, remarks, btn) {
    await E.busy(btn, async () => {
      try {
        await api(`/api/tracking/${t.id}/status`, { method: 'PATCH', body: { status, remarks: remarks || null } });
        E.toast(status === 'ongoing' ? 'Collection started. Residents have been notified.' : 'Collection completed. Great work!');
        loadAll();
      } catch (err) { E.toast(err.message, 'error'); }
    });
  }

  function todayCard(t) {
    const remarks = el('input', { type: 'text', maxlength: 500, placeholder: 'Remarks (optional)', value: t.remarks || '', 'aria-label': 'Remarks' });
    let action;
    if (t.status === 'pending') {
      action = el('button', { class: 'btn', type: 'button' }, icon('play'), 'Start collection');
      action.addEventListener('click', () => setStatus(t, 'ongoing', remarks.value.trim(), action));
    } else if (t.status === 'ongoing') {
      action = el('button', { class: 'btn', type: 'button' }, icon('circle-check'), 'Mark as collected');
      action.addEventListener('click', () => setStatus(t, 'collected', remarks.value.trim(), action));
    } else {
      action = el('span', { class: 'badge green' }, 'Done ' + (t.completed_at ? new Date(t.completed_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''));
    }
    return el('div', { class: 'card', style: 'box-shadow:none' },
      el('div', { class: 'row between' }, el('div', null, el('h3', null, t.route_name), el('div', { class: 'meta mt-sm' },
        el('span', null, icon('clock'), E.fmtTime(t.collection_time)), el('span', null, icon('map-pin'), t.barangay_name))), E.badge(t.status)),
      t.status !== 'collected' ? el('div', { class: 'row mt' }, el('div', { style: 'flex:1;min-width:180px' }, remarks), action) : el('div', { class: 'row mt between' }, el('span', { class: 'small muted' }, t.remarks || ''), action));
  }

  async function loadToday() {
    todayBox.replaceChildren(E.loading());
    try {
      const rows = await api('/api/tracking?date=' + E.todayStr());
      todayBox.replaceChildren(rows.length ? el('div', { class: 'grid grid-2' }, rows.map(todayCard))
        : E.emptyState('No collections prepared for today', 'If you have a route today, press "Prepare today\'s collections".', 'truck'));
    } catch (err) { todayBox.replaceChildren(E.errorState(err, loadToday)); }
  }

  async function loadKpis() {
    try {
      const [schedules, all] = await Promise.all([api('/api/schedules'), api('/api/tracking')]);
      const todayRows = all.filter((t) => t.collection_date === E.todayStr());
      const weekAgo = new Date(Date.now() - 7 * 86400000);
      const recent = all.filter((t) => new Date(t.collection_date) >= weekAgo);
      const rate = all.length ? Math.round((all.filter((t) => t.status === 'collected').length / all.length) * 100) : 0;
      const tile = (ic, c, lbl, v, sub) => el('div', { class: 'card' }, el('div', { class: 'kpi' }, el('span', { class: 'kpi-icon ' + c }, icon(ic, 'icon-lg')),
        el('div', null, el('div', { class: 'label' }, lbl), el('div', { class: 'value' }, v), el('div', { class: 'sub' }, sub))));
      kpis.replaceChildren(
        tile('route', 'blue', 'Assigned routes', schedules.filter((s) => s.is_active).length, 'Active weekly schedules'),
        tile('truck', 'amber', 'Today', todayRows.length, `${todayRows.filter((t) => t.status === 'pending').length} pending · ${todayRows.filter((t) => t.status === 'ongoing').length} ongoing`),
        tile('circle-check', '', 'Collected (7 days)', recent.filter((t) => t.status === 'collected').length, `of ${recent.length} scheduled`),
        tile('trending-up', 'violet', 'Completion rate', all.length ? rate + '%' : '-', 'All your tracking records'));
    } catch (err) { kpis.replaceChildren(E.errorState(err)); }
  }

  async function loadHistory() {
    histBody.replaceChildren(el('tr', null, el('td', { colspan: 6 }, E.loading())));
    try {
      const rows = (await api('/api/tracking' + E.qs({ status: statusSel.value, date: dateIn.value }))).slice(0, 60);
      histBody.replaceChildren(...(rows.length ? rows.map((t) => el('tr', null,
        el('td', null, E.fmtDate(t.collection_date)), el('td', null, el('div', { class: 'cell-title' }, t.route_name), el('div', { class: 'cell-sub' }, E.fmtTime(t.collection_time))),
        el('td', { class: 'hide-sm' }, t.barangay_name), el('td', null, E.badge(t.status)), el('td', { class: 'hide-sm' }, t.remarks || '-'),
        el('td', { class: 'actions' }, el('button', { class: 'btn sm ghost', type: 'button', onclick: () => showHistory(t.id) }, icon('history'), 'History'))))
        : [el('tr', null, el('td', { colspan: 6 }, E.emptyState('No records', 'Nothing matches these filters.', 'clipboard-list')))]));
    } catch (err) { histBody.replaceChildren(el('tr', null, el('td', { colspan: 6 }, E.errorState(err, loadHistory)))); }
  }

  async function showHistory(id) {
    const body = el('div', null, E.loading());
    E.modal({ title: 'Status history', body });
    try {
      const t = await api(`/api/tracking/${id}`);
      body.replaceChildren(el('p', { class: 'mb' }, el('strong', null, t.route_name), ` · ${E.fmtDate(t.collection_date)}`),
        el('ul', { class: 'timeline' }, t.history.map((h) => el('li', null,
          el('div', { class: 't-title' }, h.old_status ? `${E.label(h.old_status)} → ${E.label(h.new_status)}` : E.label(h.new_status)),
          el('div', { class: 't-meta' }, `${E.fmtDateTime(h.changed_at)}${h.changed_by_name ? ' · ' + h.changed_by_name : ''}`),
          h.remarks ? el('div', { class: 'small' }, h.remarks) : null))));
    } catch (err) { body.replaceChildren(E.errorState(err)); }
  }

  function loadAll() { loadKpis(); loadToday(); loadHistory(); E.refreshUnread(); }
  loadAll();
})();
