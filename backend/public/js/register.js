(function () {
  const { el, api, barangays, showFieldErrors, clearFieldErrors, busy, formData } = window.Eco;
  const form = document.getElementById('registerForm');
  const notice = document.getElementById('notice');
  const select = form.barangay_id;

  const show = (type, text) => notice.replaceChildren(el('div', { class: `alert ${type} mt`, role: 'alert' }, text));

  barangays().then((list) => {
    select.replaceChildren(new Option('Select your barangay', ''), ...list.map((b) => new Option(b.name, b.id)));
  }).catch(() => {
    select.replaceChildren(new Option('Could not load barangays', ''));
    show('error', 'Could not load the list of barangays. Make sure the server and database are running, then refresh.');
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFieldErrors(form);
    notice.replaceChildren();
    const body = formData(form);
    if (!body.phone) delete body.phone;
    await busy(document.getElementById('submitBtn'), async () => {
      try {
        await api('/api/auth/register', { method: 'POST', body, noRedirect: true });
        location.href = '/login.html?reason=registered';
      } catch (err) {
        showFieldErrors(form, err);
        show('error', err.message);
      }
    });
  });
})();
