/* Profile and settings (all roles) */
(async function () {
  const E = window.Eco;
  const { el, icon, api } = E;
  const ctx = await E.init({ title: 'Profile & Settings', subtitle: 'Manage your personal details and password' });
  const { me, content } = ctx;
  const list = await E.barangays();

  const profile = el('form', { class: 'form-grid', novalidate: true });
  const saveP = el('button', { class: 'btn', type: 'submit' }, icon('check'), 'Save profile');
  profile.append(
    E.field('Full name', el('input', { name: 'full_name', maxlength: 100, value: me.full_name }), { full: true, required: true }),
    E.field('Email', el('input', { value: me.email, disabled: true }), { hint: 'Contact an administrator to change your email.' }),
    E.field('Mobile number', el('input', { name: 'phone', type: 'tel', maxlength: 20, value: me.phone || '' })),
    E.field('Barangay', E.select('barangay_id', [['', 'Not set'], ...list.map((b) => [b.id, b.name])], me.barangay_id || ''), { full: true, hint: me.role === 'resident' ? 'Your schedule, notifications and reports use this barangay.' : '' }),
    el('div', { class: 'full row', style: 'justify-content:flex-end' }, saveP));

  const pw = el('form', { class: 'stack', novalidate: true });
  const saveW = el('button', { class: 'btn', type: 'submit' }, icon('lock'), 'Change password');
  pw.append(
    E.field('Current password', el('input', { name: 'current_password', type: 'password', autocomplete: 'current-password' }), { required: true }),
    E.field('New password', el('input', { name: 'new_password', type: 'password', autocomplete: 'new-password', minlength: 8, maxlength: 72 }), { required: true, hint: 'At least 8 characters with letters and numbers.' }),
    E.field('Confirm new password', el('input', { name: 'confirm', type: 'password', autocomplete: 'new-password' }), { required: true }),
    el('div', { class: 'row', style: 'justify-content:flex-end' }, saveW));

  content.replaceChildren(el('div', { class: 'grid grid-3' },
    el('div', { class: 'card' }, el('div', { class: 'empty', style: 'padding:10px' },
      el('div', { class: 'avatar', style: 'width:72px;height:72px;font-size:1.4rem;margin:0 auto 12px' }, E.initials(me.full_name)),
      el('h2', null, me.full_name), el('p', { class: 'muted' }, me.email), el('div', { class: 'mt-sm' }, E.badge(me.role)),
      el('p', { class: 'small muted mt' }, 'Member since ' + E.fmtDate(me.created_at)))),
    el('section', { class: 'card span-2' }, el('div', { class: 'card-head' }, el('h2', null, 'Personal details')), profile)),
  el('section', { class: 'card mt', style: 'max-width:560px' }, el('div', { class: 'card-head' }, el('h2', null, 'Password')), pw));

  profile.addEventListener('submit', async (e) => {
    e.preventDefault();
    E.clearFieldErrors(profile);
    const body = E.formData(profile);
    if (body.barangay_id) body.barangay_id = Number(body.barangay_id); else delete body.barangay_id;
    await E.busy(saveP, async () => {
      try { await api('/api/auth/me', { method: 'PUT', body }); E.toast('Profile saved'); setTimeout(() => location.reload(), 700); } catch (err) { E.showFieldErrors(profile, err); E.toast(err.message, 'error'); }
    });
  });

  pw.addEventListener('submit', async (e) => {
    e.preventDefault();
    E.clearFieldErrors(pw);
    const body = E.formData(pw);
    if (body.new_password !== body.confirm) { E.showFieldErrors(pw, { data: { errors: [{ path: 'confirm', msg: 'Passwords do not match' }] } }); return; }
    delete body.confirm;
    await E.busy(saveW, async () => {
      try { await api('/api/auth/me/password', { method: 'PUT', body }); E.toast('Password changed'); pw.reset(); } catch (err) { E.showFieldErrors(pw, err); E.toast(err.message, 'error'); }
    });
  });
})();
