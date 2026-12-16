/* Waste segregation monitoring (Ivan Revilla)
   Residents: own household logs. Collectors: area/household inspections.
   Admins: all logs, every barangay. */
(async function () {
  const E = window.Eco;
  const { el, icon, api } = E;
  const ctx = await E.init({
    title: 'Waste Segregation',
    subtitle: (me) => ({
      resident: 'Log how your household separates its waste',
      collector: 'Record segregation checks for households and areas on your routes',
      admin: 'Monitor segregation compliance across all barangays'
    }[me.role])
  });
  const { me, content, actions } = ctx;
  const isResident = me.role === 'resident';
  const list = await E.barangays();
  actions.prepend(el('button', { class: 'btn', type: 'button', onclick: () => openForm() }, icon('plus'), 'New log'));

  const COMPLIANCE = [['compliant', 'Compliant'], ['partially_compliant', 'Partially compliant'], ['non_compliant', 'Non-compliant']];
  const state = { page: 1, limit: 10, compliance_status: '', barangay_id: '', log_type: '', from: '', to: '', search: '' };
  const summary = el('div', { class: 'grid grid-4' });
  const tbody = el('tbody');
  const pagerBox = el('div', { class: 'pager' });
  const compSel = E.select('compliance_status', [['', 'All compliance'], ...COMPLIANCE], '', { 'aria-label': 'Compliance' });
  const brgySel = E.select('barangay_id', [['', 'All barangays'], ...list.map((b) => [b.id, b.name])], '', { 'aria-label': 'Barangay' });
  const typeSel = E.select('log_type', [['', 'Household and area'], ['household', 'Household'], ['area', 'Area']], '', { 'aria-label': 'Type' });
  const from = el('input', { type: 'date', 'aria-label': 'From date' });
  const to = el('input', { type: 'date', 'aria-label': 'To date' });
  const search = el('input', { type: 'search', placeholder: 'Search household or area', 'aria-label': 'Search' });

  content.replaceChildren(summary,
    el('div', { class: 'card flush mt' },
      el('div', { style: 'padding:18px 20px 0' }, el('div', { class: 'toolbar' },
        el('div', { class: 'grow input-icon' }, icon('search'), search), compSel, isResident ? null : brgySel, isResident ? null : typeSel, from, to)),
      el('div', { class: 'table-wrap' }, el('table', null,
        el('thead', null, el('tr', null, el('th', null, 'Date'), el('th', null, 'Household / area'), el('th', null, 'Compliance'),
          el('th', { class: 'num hide-sm' }, 'Bio (kg)'), el('th', { class: 'num hide-sm' }, 'Recyclable'), el('th', { class: 'num hide-sm' }, 'Residual'), el('th', { class: 'num hide-sm' }, 'Special'),
          isResident ? null : el('th', { class: 'hide-sm' }, 'Logged by'), el('th', { class: 'num' }, ''))),
        tbody)),
      pagerBox));

  [compSel, brgySel, typeSel, from, to].forEach((s) => s.addEventListener('change', () => {
    Object.assign(state, { page: 1, compliance_status: compSel.value, barangay_id: brgySel.value, log_type: typeSel.value, from: from.value, to: to.value }); load();
  }));
  search.addEventListener('input', E.debounce(() => { state.search = search.value.trim(); state.page = 1; load(); }));

  function renderSummary(s) {
    const tile = (ic, c, lbl, val, sub, bar) => el('div', { class: 'card' }, el('div', { class: 'kpi' }, el('span', { class: 'kpi-icon ' + c }, icon(ic, 'icon-lg')),
      el('div', { style: 'flex:1' }, el('div', { class: 'label' }, lbl), el('div', { class: 'value' }, val), el('div', { class: 'sub' }, sub),
        bar !== undefined ? el('div', { class: 'bar mt-sm' }, el('span', { style: `width:${bar}%` })) : null)));
    const totalKg = s.biodegradable_kg + s.recyclable_kg + s.residual_kg + s.special_kg;
    const diverted = totalKg ? Math.round(((s.biodegradable_kg + s.recyclable_kg) / totalKg) * 100) : 0;
    summary.replaceChildren(
      tile('circle-check', '', 'Compliance rate', s.total ? s.compliance_rate + '%' : '-', `${s.compliant} of ${s.total} logs compliant`, s.compliance_rate),
      tile('triangle-alert', 'amber', 'Partially compliant', s.partially_compliant, 'Needs some improvement'),
      tile('circle-x', 'red', 'Non-compliant', s.non_compliant, 'Mixed waste found'),
      tile('scale', 'blue', 'Waste recorded', E.num(totalKg, 1) + ' kg', `${diverted}% biodegradable or recyclable`, diverted));
  }

  async function load() {
    tbody.replaceChildren(el('tr', null, el('td', { colspan: 9 }, E.loading())));
    try {
      const r = await api('/api/segregation' + E.qs(state));
      renderSummary(r.summary);
      tbody.replaceChildren(...(r.items.length ? r.items.map(row) : [el('tr', null, el('td', { colspan: 9 },
        E.emptyState('No segregation logs', isResident ? 'Record how your household separated its waste this week.' : 'No logs match these filters.', 'recycle',
          el('button', { class: 'btn', type: 'button', onclick: () => openForm() }, icon('plus'), 'New log'))))]));
      E.pager(pagerBox, r, (p) => { state.page = p; load(); });
    } catch (err) { tbody.replaceChildren(el('tr', null, el('td', { colspan: 9 }, E.errorState(err, load)))); }
  }

  function canEdit(x) { return me.role === 'admin' || x.logged_by === me.id; }

  function row(x) {
    return el('tr', null,
      el('td', null, E.fmtDate(x.log_date)),
      el('td', null, el('div', { class: 'cell-title' }, x.household_or_area),
        el('div', { class: 'cell-sub' }, `${E.label(x.log_type)} · ${x.barangay_name}`), x.notes ? el('div', { class: 'cell-sub' }, x.notes) : null),
      el('td', null, E.badge(x.compliance_status)),
      el('td', { class: 'num hide-sm' }, E.num(x.biodegradable_kg, 2)),
      el('td', { class: 'num hide-sm' }, E.num(x.recyclable_kg, 2)),
      el('td', { class: 'num hide-sm' }, E.num(x.residual_kg, 2)),
      el('td', { class: 'num hide-sm' }, E.num(x.special_kg, 2)),
      isResident ? null : el('td', { class: 'hide-sm' }, x.logged_by_name, el('div', { class: 'cell-sub' }, E.label(x.logged_by_role))),
      el('td', { class: 'actions' }, canEdit(x) ? [
        el('button', { class: 'btn sm ghost', type: 'button', 'aria-label': 'Edit log', onclick: () => openForm(x) }, icon('pencil')),
        el('button', { class: 'btn sm ghost', type: 'button', 'aria-label': 'Delete log', onclick: () => remove(x) }, icon('trash-2'))] : el('span', { class: 'small muted' }, 'View only')));
  }

  async function remove(x) {
    if (!(await E.confirmDialog({ title: 'Delete this log?', message: `The segregation log for "${x.household_or_area}" on ${E.fmtDate(x.log_date)} will be deleted.`, confirmText: 'Delete' }))) return;
    try { await api(`/api/segregation/${x.id}`, { method: 'DELETE' }); E.toast('Log deleted'); load(); } catch (err) { E.toast(err.message, 'error'); }
  }

  function openForm(x) {
    const form = el('form', { class: 'form-grid', novalidate: true });
    const name = el('input', { name: 'household_or_area', maxlength: 150, value: x ? x.household_or_area : (isResident ? me.full_name.split(' ').slice(-1)[0] + ' household' : ''), placeholder: isResident ? 'e.g. Dela Cruz household' : 'e.g. Purok 2' });
    const date = el('input', { name: 'log_date', type: 'date', max: E.todayStr(), value: x ? x.log_date : E.todayStr() });
    const comp = E.select('compliance_status', COMPLIANCE, x ? x.compliance_status : 'compliant');
    const kg = (n) => el('input', { name: n, type: 'number', min: 0, max: 10000, step: '0.01', value: x ? x[n] : '' , placeholder: '0.00' });
    const notes = el('textarea', { name: 'notes', maxlength: 500, style: 'min-height:70px' });
    notes.value = x && x.notes ? x.notes : '';
    form.append(E.field(isResident ? 'Household name' : 'Household or area', name, { required: true }), E.field('Date', date, { required: true }));
    if (!isResident) {
      form.append(E.field('Barangay', E.select('barangay_id', list.map((b) => [b.id, b.name]), x ? x.barangay_id : me.barangay_id), { required: true }),
        E.field('Type', E.select('log_type', [['household', 'Household'], ['area', 'Area / purok']], x ? x.log_type : 'area')));
    }
    form.append(E.field('Compliance', comp, { required: true, full: true, hint: 'Compliant = waste properly separated into biodegradable, recyclable, residual and special.' }),
      E.field('Biodegradable (kg)', kg('biodegradable_kg')), E.field('Recyclable (kg)', kg('recyclable_kg')),
      E.field('Residual (kg)', kg('residual_kg')), E.field('Special / hazardous (kg)', kg('special_kg')),
      E.field('Notes', notes, { full: true }));
    const save = el('button', { class: 'btn', type: 'submit', form: 'segForm' }, icon('check'), x ? 'Save changes' : 'Save log');
    form.id = 'segForm';
    const m = E.modal({ title: x ? 'Edit segregation log' : 'New segregation log', body: form,
      footer: [el('button', { class: 'btn secondary', type: 'button', onclick: () => m.close() }, 'Cancel'), save] });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      E.clearFieldErrors(form);
      const body = E.formData(form);
      ['biodegradable_kg', 'recyclable_kg', 'residual_kg', 'special_kg'].forEach((k) => { body[k] = body[k] === '' ? 0 : Number(body[k]); });
      if (body.barangay_id) body.barangay_id = Number(body.barangay_id);
      await E.busy(save, async () => {
        try {
          await api(x ? `/api/segregation/${x.id}` : '/api/segregation', { method: x ? 'PUT' : 'POST', body });
          m.close(); E.toast(x ? 'Log updated' : 'Segregation log saved'); load();
        } catch (err) { E.showFieldErrors(form, err); E.toast(err.message, 'error'); }
      });
    });
  }

  load();
})();
