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
  })
  .catch(goToLogin);

document.getElementById('logoutBtn').addEventListener('click', goToLogin);