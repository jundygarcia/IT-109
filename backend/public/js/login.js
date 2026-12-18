(function () {
  const { el, api, session, HOME, showFieldErrors, clearFieldErrors, busy } = window.Eco;
  const form = document.getElementById('loginForm');
  const notice = document.getElementById('notice');

  function show(type, text) {
    notice.replaceChildren(el('div', { class: `alert ${type} mt`, role: 'alert' }, text));
  }

  const reason = new URLSearchParams(location.search).get('reason');
  if (reason === 'expired') show('warn', 'Your session ended. Please log in again.');
  if (reason === 'registered') show('success', 'Account created! You can log in now.');

  // Already logged in? go straight to the dashboard
  if (session.token && session.user && HOME[session.user.role]) location.replace(HOME[session.user.role]);

  document.querySelectorAll('[data-demo]').forEach((b) => b.addEventListener('click', () => {
    form.email.value = b.dataset.demo;
    form.password.value = 'EcoSync@2026';
    form.password.focus();
  }));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFieldErrors(form);
    notice.replaceChildren();
    if (!form.email.value.trim() || !form.password.value) {
      show('error', 'Please enter your email and password.');
      return;
    }
    await busy(document.getElementById('submitBtn'), async () => {
      try {
        const data = await api('/api/auth/login', {
          method: 'POST', noRedirect: true,
          body: { email: form.email.value.trim(), password: form.password.value }
        });
        session.save(data.token, data.user);
        location.href = HOME[data.user.role] || '/';
      } catch (err) {
        if (err.data && err.data.errors) showFieldErrors(form, err);
        show('error', err.message === 'Please check the highlighted fields' ? 'Please enter a valid email address.' : err.message);
      }
    });
  });
})();
