/* Garbage collection schedules (Hector)
   Admin: full CRUD. Collector: assigned routes. Resident: own barangay schedule + live status. */
(async function () {
  const E = window.Eco;
  const { el, icon, api } = E;
  const ctx = await E.init({
    title: (me) => (me.role === 'collector' ? 'My Collection Schedules' : 'Collection Schedules'),
    subtitle: (me) => ({
      admin: 'Plan routes, collection days and collector assignments',
      collector: 'Your weekly routes',
      resident: me.barangay_name ? `When garbage is collected in ${me.barangay_name}` : 'Set your barangay in your profile to see your schedule'
    }[me.role])
  });
  const { me, content, actions } = ctx;
  const isAdmin = me.role === 'admin';
  const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const today = DAYS[(new Date().getDay() + 6) % 7];
  const list = await E.barangays();
  let collectors = [];
  if (isAdmin) {
    collectors = (await api('/api/users?role=collector&status=active&limit=100')).items;
    actions.prepend(el('button', { class: 'btn', type: 'button', onclick: () => openForm() }, icon('plus'), 'New schedule'));
  }

  const week = el('div', { class: 'week' });
  const tbody = el('tbody');
  const brgySel = E.select('barangay_id', [['', 'All barangays'], ...list.map((b) => [b.id, b.name])], '', { 'aria-label': 'Barangay' });
  const daySel = E.select('day', [['', 'All days'], ...DAYS.map((d) => [d, d])], '', { 'aria-label': 'Day' });
  const colSel = E.select('collector_id', [['', 'All collectors'], ...collectors.map((c) => [c.id, c.full_name])], '', { 'aria-label': 'Collector' });
  const statusBox = el('div');

  content.replaceChildren(...[
    el('section', { class: 'card' }, el('div', { class: 'card-head' }, el('div', null, el('h2', null, 'Weekly view'), el('p', null, `Today is ${today}`))), week),
    el('section', { class: 'card flush mt' },
      el('div', { class: 'card-head' }, el('h2', null, 'All schedules')),
      isAdmin ? el('div', { style: 'padding:0 20px' }, el('div', { class: 'toolbar' }, brgySel, daySel, colSel)) : null,
      el('div', { class: 'table-wrap' }, el('table', null,
        el('thead', null, el('tr', null, el('th', null, 'Route'), el('th', null, 'Day & time'), el('th', null, 'Barangay'), el('th', { class: 'hide-sm' }, 'Collector'), el('th', null, 'Status'), isAdmin ? el('th', { class: 'num' }, '') : null)),
        tbody))),
    me.role === 'resident' ? el('section', { class: 'card mt' }, el('div', { class: 'card-head' }, el('div', null, el('h2', null, 'Recent collection status'), el('p', null, 'Updated live by your garbage collector'))), statusBox) : null].filter(Boolean));

  [brgySel, daySel, colSel].forEach((s) => s.addEventListener('change', load));

  async function load() {
    tbody.replaceChildren(el('tr', null, el('td', { colspan: 6 }, E.loading())));
    try {
      const rows = await api('/api/schedules' + E.qs({ barangay_id: brgySel.value, day: daySel.value, collector_id: colSel.value }));
      week.replaceChildren(...DAYS.map((d) => el('div', { class: 'day-col' + (d === today ? ' today' : '') }, el('h4', null, d),
        rows.filter((s) => s.collection_day === d && s.is_active).map((s) => el('div', { class: 'slot' }, el('strong', null, E.fmtTime(s.collection_time)), s.route_name,
          el('div', { class: 'muted' }, me.role === 'resident' ? s.collector_name : s.barangay_name))))));
      tbody.replaceChildren(...(rows.length ? rows.map(row) : [el('tr', null, el('td', { colspan: 6 }, E.emptyState('No schedules yet',
        isAdmin ? 'Create the first collection schedule.' : 'No collection schedule has been set up yet.', 'calendar-days',
        isAdmin ? el('button', { class: 'btn', type: 'button', onclick: () => openForm() }, icon('plus'), 'New schedule') : null)))]));
    } catch (err) { tbody.replaceChildren(el('tr', null, el('td', { colspan: 6 }, E.errorState(err, load)))); }
  }

  function row(s) {
    return el('tr', null,
      el('td', null, el('div', { class: 'cell-title' }, s.route_name), s.notes ? el('div', { class: 'cell-sub' }, s.notes) : null),
      el('td', null, `${s.collection_day}, ${E.fmtTime(s.collection_time)}`),
      el('td', null, s.barangay_name),
      el('td', { class: 'hide-sm' }, s.collector_name),
      el('td', null, E.badge(s.is_active ? 'active' : 'inactive', s.is_active ? 'Active' : 'Paused')),
      isAdmin ? el('td', { class: 'actions' },
        el('button', { class: 'btn sm ghost', type: 'button', 'aria-label': 'Edit schedule', onclick: () => openForm(s) }, icon('pencil')),
        el('button', { class: 'btn sm ghost', type: 'button', 'aria-label': 'Delete schedule', onclick: () => remove(s) }, icon('trash-2'))) : null);
  }

  async function remove(s) {
    const ok = await E.confirmDialog({ title: 'Delete schedule?', message: `"${s.route_name}" and all of its tracking history will be deleted. To keep the history, edit the schedule and pause it instead.`, confirmText: 'Delete schedule' });
    if (!ok) return;
    try { await api(`/api/schedules/${s.id}`, { method: 'DELETE' }); E.toast('Schedule deleted'); load(); } catch (err) { E.toast(err.message, 'error'); }
  }

  function openForm(s) {
    if (!collectors.length) { E.toast('Create an active collector account first (Users page).', 'error'); return; }
    const form = el('form', { class: 'form-grid', novalidate: true, id: 'schedForm' });
    const active = el('input', { type: 'checkbox', name: 'is_active', checked: s ? s.is_active : true });
    const notes = el('textarea', { name: 'notes', maxlength: 500, style: 'min-height:70px' });
    notes.value = s && s.notes ? s.notes : '';
    form.append(
      E.field('Route name', el('input', { name: 'route_name', maxlength: 120, value: s ? s.route_name : '', placeholder: 'e.g. San Isidro Route A - Biodegradable' }), { full: true, required: true }),
      E.field('Collection day', E.select('collection_day', DAYS, s ? s.collection_day : 'Monday'), { required: true }),
      E.field('Collection time', el('input', { name: 'collection_time', type: 'time', value: s ? s.collection_time.slice(0, 5) : '06:00' }), { required: true }),
      E.field('Barangay', E.select('barangay_id', list.map((b) => [b.id, b.name]), s ? s.barangay_id : ''), { required: true }),
      E.field('Assigned collector', E.select('assigned_collector_id', collectors.map((c) => [c.id, c.full_name]), s ? s.assigned_collector_id : ''), { required: true }),
      E.field('Notes', notes, { full: true }),
      el('label', { class: 'row full small' }, active, 'Active (uncheck to pause this route)'));
    const save = el('button', { class: 'btn', type: 'submit', form: 'schedForm' }, icon('check'), s ? 'Save changes' : 'Create schedule');
    const m = E.modal({ title: s ? 'Edit schedule' : 'New collection schedule', body: el('div', null,
      el('div', { class: 'alert info mb' }, icon('bell'), 'The collector and all residents of the barangay will be notified.'), form),
    footer: [el('button', { class: 'btn secondary', type: 'button', onclick: () => m.close() }, 'Cancel'), save] });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      E.clearFieldErrors(form);
      const body = E.formData(form);
      body.barangay_id = Number(body.barangay_id);
      body.assigned_collector_id = Number(body.assigned_collector_id);
      body.is_active = active.checked;
      await E.busy(save, async () => {
        try {
          await api(s ? `/api/schedules/${s.id}` : '/api/schedules', { method: s ? 'PUT' : 'POST', body });
          m.close(); E.toast(s ? 'Schedule updated. Notifications sent.' : 'Schedule created. Notifications sent.'); load();
        } catch (err) { E.showFieldErrors(form, err); E.toast(err.message, 'error'); }
      });
    });
  }

  async function loadStatus() {
    statusBox.replaceChildren(E.loading());
    try {
      const from = new Date(Date.now() - 14 * 86400000);
      const p = (n) => String(n).padStart(2, '0');
      const rows = await api('/api/tracking' + E.qs({ from: `${from.getFullYear()}-${p(from.getMonth() + 1)}-${p(from.getDate())}` }));
      statusBox.replaceChildren(rows.length ? el('div', { class: 'table-wrap' }, el('table', null,
        el('thead', null, el('tr', null, el('th', null, 'Date'), el('th', null, 'Route'), el('th', null, 'Status'), el('th', { class: 'hide-sm' }, 'Remarks'))),
        el('tbody', null, rows.map((t) => el('tr', null, el('td', null, E.fmtDate(t.collection_date)), el('td', null, t.route_name), el('td', null, E.badge(t.status)), el('td', { class: 'hide-sm' }, t.remarks || '-'))))))
        : E.emptyState('No collections in the last 2 weeks', null, 'truck'));
    } catch (err) { statusBox.replaceChildren(E.errorState(err)); }
  }

  load();
  if (me.role === 'resident') loadStatus();
})();
