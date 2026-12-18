/* Admin: user management CRUD + activation (Jundy Tautjo) */
(async function () {
  const E = window.Eco;
  const { el, icon, api } = E;
  const ctx = await E.init({ roles: ['admin'], title: 'User Management', subtitle: 'Create accounts, assign roles and activate or deactivate users' });
  const { me, content, actions } = ctx;
  const list = await E.barangays();
  actions.prepend(el('button', { class: 'btn', type: 'button', onclick: () => openForm() }, icon('user-plus'), 'Add user'));

  const state = { page: 1, limit: 10, search: '', role: '', status: '', barangay_id: '' };
  const search = el('input', { type: 'search', placeholder: 'Search name or email', 'aria-label': 'Search users' });
  const roleSel = E.select('role', [['', 'All roles'], ['resident', 'Residents'], ['collector', 'Collectors'], ['admin', 'Admins']], '', { 'aria-label': 'Role' });
  const statusSel = E.select('status', [['', 'Any status'], ['active', 'Active'], ['inactive', 'Inactive']], '', { 'aria-label': 'Status' });
  const brgySel = E.select('barangay_id', [['', 'All barangays'], ...list.map((b) => [b.id, b.name])], '', { 'aria-label': 'Barangay' });
  const tbody = el('tbody');
  const pagerBox = el('div', { class: 'pager' });

  content.replaceChildren(el('div', { class: 'card flush' },
    el('div', { style: 'padding:18px 20px 0' }, el('div', { class: 'toolbar' }, el('div', { class: 'grow input-icon' }, icon('search'), search), roleSel, statusSel, brgySel)),
    el('div', { class: 'table-wrap' }, el('table', null,
      el('thead', null, el('tr', null, el('th', null, 'User'), el('th', null, 'Role'), el('th', { class: 'hide-sm' }, 'Barangay'), el('th', { class: 'hide-sm' }, 'Phone'), el('th', null, 'Status'), el('th', { class: 'hide-sm' }, 'Joined'), el('th', { class: 'num' }, ''))),
      tbody)),
    pagerBox));

  [roleSel, statusSel, brgySel].forEach((s) => s.addEventListener('change', () => { Object.assign(state, { page: 1, role: roleSel.value, status: statusSel.value, barangay_id: brgySel.value }); load(); }));
  search.addEventListener('input', E.debounce(() => { state.search = search.value.trim(); state.page = 1; load(); }));

  async function load() {
    tbody.replaceChildren(el('tr', null, el('td', { colspan: 7 }, E.loading())));
    try {
      const r = await api('/api/users' + E.qs(state));
      tbody.replaceChildren(...(r.items.length ? r.items.map(row) : [el('tr', null, el('td', { colspan: 7 }, E.emptyState('No users found', 'Try a different search or filter.', 'users')))]));
      E.pager(pagerBox, r, (p) => { state.page = p; load(); });
    } catch (err) { tbody.replaceChildren(el('tr', null, el('td', { colspan: 7 }, E.errorState(err, load)))); }
  }

  function row(u) {
    const self = u.id === me.id;
    const toggle = el('button', { class: 'btn sm ' + (u.is_active ? 'secondary' : ''), type: 'button', disabled: self }, u.is_active ? 'Deactivate' : 'Activate');
    toggle.addEventListener('click', async () => {
      if (u.is_active && !(await E.confirmDialog({ title: 'Deactivate account?', message: `${u.full_name} will be logged out and will not be able to log in until the account is activated again. Their records are kept.`, confirmText: 'Deactivate' }))) return;
      E.busy(toggle, async () => {
        try { const r = await api(`/api/users/${u.id}/status`, { method: 'PATCH', body: { is_active: !u.is_active } }); E.toast(r.message); load(); } catch (err) { E.toast(err.message, 'error'); }
      });
    });
    return el('tr', null,
      el('td', null, el('div', { class: 'row', style: 'flex-wrap:nowrap' }, el('span', { class: 'avatar' }, E.initials(u.full_name)),
        el('div', null, el('div', { class: 'cell-title' }, u.full_name, self ? ' (you)' : ''), el('div', { class: 'cell-sub' }, u.email)))),
      el('td', null, E.badge(u.role)),
      el('td', { class: 'hide-sm' }, u.barangay_name || '-'),
      el('td', { class: 'hide-sm' }, u.phone || '-'),
      el('td', null, E.badge(u.is_active ? 'active' : 'inactive', u.is_active ? 'Active' : 'Inactive')),
      el('td', { class: 'hide-sm' }, E.fmtDate(u.created_at)),
      el('td', { class: 'actions' }, toggle,
        el('button', { class: 'btn sm ghost', type: 'button', 'aria-label': 'Edit user', onclick: () => openForm(u) }, icon('pencil')),
        el('button', { class: 'btn sm ghost', type: 'button', 'aria-label': 'Delete user', disabled: self, onclick: () => remove(u) }, icon('trash-2'))));
  }

  async function remove(u) {
    if (!(await E.confirmDialog({ title: 'Delete user?', message: `${u.full_name} (${u.email}) will be permanently deleted. Users who already have reports, logs or schedules cannot be deleted - deactivate them instead.`, confirmText: 'Delete user' }))) return;
    try { await api(`/api/users/${u.id}`, { method: 'DELETE' }); E.toast('User deleted'); load(); } catch (err) { E.toast(err.message, 'error'); }
  }

  function openForm(u) {
    const form = el('form', { class: 'form-grid', novalidate: true, id: 'userForm' });
    form.append(
      E.field('Full name', el('input', { name: 'full_name', maxlength: 100, value: u ? u.full_name : '' }), { full: true, required: true }),
      E.field('Email', el('input', { name: 'email', type: 'email', value: u ? u.email : '', disabled: !!u }), { required: !u, hint: u ? 'Email cannot be changed.' : '' }),
      E.field(u ? 'New password' : 'Password', el('input', { name: 'password', type: 'password', autocomplete: 'new-password', maxlength: 72 }), { required: !u, hint: u ? 'Leave empty to keep the current password.' : 'At least 8 characters with letters and numbers.' }),
      E.field('Role', E.select('role', [['resident', 'Resident'], ['collector', 'Collector'], ['admin', 'Admin']], u ? u.role : 'collector', { disabled: u && u.id === me.id }), { required: true }),
      E.field('Barangay', E.select('barangay_id', [['', 'None'], ...list.map((b) => [b.id, b.name])], u ? u.barangay_id || '' : '')),
      E.field('Mobile number', el('input', { name: 'phone', type: 'tel', maxlength: 20, value: u && u.phone ? u.phone : '' })));
    const save = el('button', { class: 'btn', type: 'submit', form: 'userForm' }, icon('check'), u ? 'Save changes' : 'Create user');
    const m = E.modal({ title: u ? 'Edit user' : 'Add user', body: form, footer: [el('button', { class: 'btn secondary', type: 'button', onclick: () => m.close() }, 'Cancel'), save] });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      E.clearFieldErrors(form);
      const body = E.formData(form);
      if (!body.password) delete body.password;
      body.barangay_id = body.barangay_id ? Number(body.barangay_id) : (u ? null : undefined);
      if (u && u.id === me.id) delete body.role;
      await E.busy(save, async () => {
        try {
          await api(u ? `/api/users/${u.id}` : '/api/users', { method: u ? 'PUT' : 'POST', body });
          m.close(); E.toast(u ? 'User updated' : 'User created'); load();
        } catch (err) { E.showFieldErrors(form, err); E.toast(err.message, 'error'); }
      });
    });
  }

  load();
})();
