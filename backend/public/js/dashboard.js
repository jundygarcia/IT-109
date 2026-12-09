const token = sessionStorage.getItem('token');
if (!token) window.location.href = '/index.html';

const authHeaders = { Authorization: `Bearer ${token}` };
const message = document.getElementById('message');

function show(text) {
  message.textContent = text;
  message.className = 'message';
}

function cell(text) {
  const td = document.createElement('td');
  td.textContent = text;
  return td;
}

// Fills a table with rows: label | number | bar
function renderRows(bodyId, rows, labelKey, valueKey) {
  const body = document.getElementById(bodyId);
  body.replaceChildren();

  if (rows.length === 0) {
    const tr = document.createElement('tr');
    const td = cell('No data yet');
    td.colSpan = 3;
    td.className = 'empty';
    tr.append(td);
    body.append(tr);
    return;
  }

  const max = Math.max(1, ...rows.map((r) => r[valueKey]));
  rows.forEach((r) => {
    const tr = document.createElement('tr');

    const barCell = document.createElement('td');
    barCell.className = 'bar-cell';
    const track = document.createElement('div');
    track.className = 'bar-track';
    const fill = document.createElement('div');
    fill.className = 'bar-fill';
    fill.style.width = `${Math.round((r[valueKey] / max) * 100)}%`;
    track.append(fill);
    barCell.append(track);

    tr.append(cell(r[labelKey]), cell(r[valueKey]), barCell);
    body.append(tr);
  });
}

async function loadSummary() {
  show('');
  try {
    const res = await fetch('/api/analytics/summary', { headers: authHeaders });

    if (res.status === 401) {          // not logged in or token expired
      sessionStorage.clear();
      window.location.href = '/index.html';
      return;
    }
    if (res.status === 403) {          // logged in but not an admin
      window.location.href = '/home.html';
      return;
    }
    if (!res.ok) throw new Error('Could not load analytics');

    const data = await res.json();

    document.getElementById('totalUsers').textContent = data.totals.total_users;
    document.getElementById('activeUsers').textContent = data.totals.active_users;
    document.getElementById('totalBarangays').textContent = data.totals.total_barangays;

    renderRows('roleRows', data.users_by_role, 'role', 'total');
    renderRows('barangayRows', data.residents_by_barangay, 'name', 'residents');

    document.getElementById('updated').textContent =
      `Last updated: ${new Date().toLocaleTimeString()}`;
  } catch (err) {
    show(err.message);
  }
}

document.getElementById('refreshBtn').addEventListener('click', loadSummary);
document.getElementById('logoutBtn').addEventListener('click', () => {
  sessionStorage.clear();
  window.location.href = '/index.html';
});

loadSummary();