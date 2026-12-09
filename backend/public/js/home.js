const token = sessionStorage.getItem('token');

function goToLogin() {
  sessionStorage.clear();
  window.location.href = '/index.html';
}

if (!token) goToLogin();

// Ask the server who we are, so an expired or fake token is rejected
fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } })
  .then((res) => {
    if (!res.ok) throw new Error('unauthorized');
    return res.json();
  })
  .then((user) => {
    document.getElementById('welcome').textContent = `Welcome, ${user.full_name}`;
    document.getElementById('email').textContent = user.email;
    document.getElementById('role').textContent = user.role;
    if (user.role === 'admin') {
  document.getElementById('adminLink').hidden = false;
  document.getElementById('dashboardLink').hidden = false;
}

    // Links shown to each role. Ivan and Hector add their pages here.
  const MENU = {
    resident: [
      // { label: 'Report illegal dumping', href: '/dumping.html' },
      // { label: 'Cleanup events', href: '/cleanups.html' }
    ],
    collector: [
          { label: 'Open Collector Dashboard', href: '/collector.html' }
    ],
    admin: []
  };

  const navLinks = document.getElementById('navLinks');
  (MENU[user.role] || []).forEach((item) => {
    const a = document.createElement('a');
    a.className = 'link-btn';
    a.href = item.href;
    a.textContent = item.label;
    navLinks.append(a);
  });
  })
  .catch(goToLogin);

document.getElementById('logoutBtn').addEventListener('click', goToLogin);