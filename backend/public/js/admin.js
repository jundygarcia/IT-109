const token = sessionStorage.getItem('token');
if (!token) window.location.href = '/index.html';

const authHeaders = { Authorization: `Bearer ${token}` };
const jsonHeaders = { ...authHeaders, 'Content-Type': 'application/json' };
const message = document.getElementById('message');

let barangays = [];

function show(text, ok = false) {
  message.textContent = text;
  message.className = ok ? 'message ok' : 'message';
}

// One helper for every request: handles expired tokens and error messages
async function api(url, options = {}) {
  const res = await fetch(url, options);
  let data = null;
  try { data = await res.json(); } catch (e) { /* no body */ }
  if (res.status === 401) {
    sessionStorage.clear();
    window.location.href = '/index.html';
    throw new Error('Session expired');
  }
  if (!res.ok) {
    const text = data && data.errors
      ? data.errors.map((er) => `${er.path}: ${er.msg}`).join(', ')
      : (data && data.message) || 'Request failed';
    throw new Error(text);
  }
  return data;
}

function cell(text) {
  const td = document.createElement('td');
  td.textContent = text;
  return td;
}

function button(label, className, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.className = `small ${className || ''}`.trim();
  b.addEventListener('click', onClick);
  return b;
}

/* ---------- Barangays ---------- */
async function loadBarangays() {
  barangays = await api('/api/barangays');
  const body = document.getElementById('barangayRows');
  body.replaceChildren();

  barangays.forEach((b) => {
    const tr = document.createElement('tr');
    tr.append(cell(b.id), cell(b.name));

    const actions = document.createElement('td');
    actions.append(
      button('Rename', '', async () => {
        const name = window.prompt('New name:', b.name);
        if (!name || name.trim() === b.name) return;
        try {
          await api(`/api/barangays/${b.id}`, {
            method: 'PUT', headers: jsonHeaders, body: JSON.stringify({ name: name.trim() })
          });
          show('Barangay updated', true);
          await refresh();
        } catch (err) { show(err.message); }
      }),
      button('Delete', 'danger', async () => {
        if (!window.confirm(`Delete "${b.name}"?`)) return;
        try {
          await api(`/api/barangays/${b.id}`, { method: 'DELETE', headers: authHeaders });
          show('Barangay deleted', true);
          await refresh();
        } catch (err) { show(err.message); }
      })
    );
    tr.append(actions);
    body.append(tr);
  });

  // Fill the barangay dropdown of the user form
  const select = document.getElementById('uBarangay');
  select.replaceChildren(new Option('No barangay', ''));
  barangays.forEach((b) => select.append(new Option(b.name, b.id)));
}

document.getElementById('barangayForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = document.getElementById('barangayName');
  try {
    await api('/api/barangays', {
      method: 'POST', headers: jsonHeaders, body: JSON.stringify({ name: input.value.trim() })
    });
    input.value = '';
    show('Barangay added', true);
    await refresh();
  } catch (err) { show(err.message); }
});

/* ---------- Users ---------- */
async function loadUsers() {
  const users = await api('/api/users', { headers: authHeaders });
  document.dispatchEvent(new CustomEvent('usersloaded',{detail:users}));
  const body = document.getElementById('userRows');
  body.replaceChildren();

  users.forEach((u) => {
    const tr = document.createElement('tr');
    const barangay = barangays.find((b) => b.id === u.barangay_id);
    tr.append(cell(u.id), cell(u.full_name), cell(u.email));

    // Role dropdown (update)
    const roleTd = document.createElement('td');
    const roleSelect = document.createElement('select');
    ['resident', 'collector', 'admin'].forEach((r) => roleSelect.append(new Option(r, r)));
    roleSelect.value = u.role;
    roleSelect.addEventListener('change', async () => {
      try {
        await api(`/api/users/${u.id}`, {
          method: 'PUT', headers: jsonHeaders, body: JSON.stringify({ role: roleSelect.value })
        });
        show('Role updated', true);
        await loadUsers();
      } catch (err) { show(err.message); await loadUsers(); }
    });
    roleTd.append(roleSelect);
    tr.append(roleTd, cell(barangay ? barangay.name : '-'), cell(u.is_active ? 'Active' : 'Inactive'));

    const actions = document.createElement('td');
    actions.append(
      button(u.is_active ? 'Deactivate' : 'Activate', '', async () => {
        try {
          await api(`/api/users/${u.id}`, {
            method: 'PUT', headers: jsonHeaders, body: JSON.stringify({ is_active: !u.is_active })
          });
          show('Status updated', true);
          await loadUsers();
        } catch (err) { show(err.message); }
      }),
      button('Delete', 'danger', async () => {
        if (!window.confirm(`Delete ${u.email}?`)) return;
        try {
          await api(`/api/users/${u.id}`, { method: 'DELETE', headers: authHeaders });
          show('User deleted', true);
          await loadUsers();
        } catch (err) { show(err.message); }
      })
    );
    tr.append(actions);
    body.append(tr);
  });
}

document.getElementById('userForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    full_name: document.getElementById('uName').value.trim(),
    email: document.getElementById('uEmail').value.trim(),
    password: document.getElementById('uPassword').value,
    role: document.getElementById('uRole').value
  };
  const barangayId = document.getElementById('uBarangay').value;
  if (barangayId) payload.barangay_id = Number(barangayId);

  try {
    await api('/api/users', { method: 'POST', headers: jsonHeaders, body: JSON.stringify(payload) });
    e.target.reset();
    show('User created', true);
    await loadUsers();
  } catch (err) { show(err.message); }
});

/* ---------- Start ---------- */
async function refresh() {
  await loadBarangays();
  await loadUsers();
}

document.getElementById('logoutBtn').addEventListener('click', () => {
  sessionStorage.clear();
  window.location.href = '/index.html';
});

(async () => {
  try {
    // Only admins may stay on this page
    const me = await api('/api/auth/me', { headers: authHeaders });
    if (me.role !== 'admin') { window.location.href = '/home.html'; return; }
    await refresh();
  } catch (err) { show(err.message); }
})();