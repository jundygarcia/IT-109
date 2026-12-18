// Kept for old links: sends each role to its own dashboard
(async function () {
  const { api, session, HOME, logout } = window.Eco;
  if (!session.token) return logout();
  try {
    const me = await api('/api/auth/me');
    location.replace(HOME[me.role] || '/');
  } catch { /* api() already redirects on 401 */ }
})();
