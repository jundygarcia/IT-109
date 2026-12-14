
const token = sessionStorage.getItem('token');

if (!token) {
  window.location.href = '/index.html';
}

const authHeaders = {
  Authorization: `Bearer ${token}`,
  'Content-Type': 'application/json'
};

const message = document.getElementById('message');

let trackingRecords = [];

function showMessage(text, type = 'info') {
  message.textContent = text;
  message.className = `message ${type}`;
}

function logout() {
  sessionStorage.clear();
  window.location.href = '/index.html';
}

function cell(text) {
  const td = document.createElement('td');
  td.textContent = text ?? '-';
  return td;
}

function emptyRow(body, colspan, text) {
  const tr = document.createElement('tr');
  const td = cell(text);
  td.colSpan = colspan;
  td.className = 'empty';
  tr.append(td);
  body.append(tr);
}

function formatTime(time) {
  if (!time) return '-';

  const parts = time.split(':');
  let hour = Number(parts[0]);
  const minute = parts[1];

  const period = hour >= 12 ? 'PM' : 'AM';
  hour = hour % 12 || 12;

  return `${hour}:${minute} ${period}`;
}

async function fetchData(url) {
  const response = await fetch(url, {
    headers: authHeaders
  });

  if (response.status === 401) {
    logout();
    throw new Error('Your session has expired. Please log in again.');
  }

  if (response.status === 403) {
    throw new Error('You do not have permission to access this information.');
  }

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || 'Request failed.');
  }

  return data;
}

// Load collector information
async function loadCollector() {
  const user = await fetchData('/api/auth/me');

  if (user.role !== 'collector') {
    window.location.href = '/home.html';
    return false;
  }

  document.getElementById('collectorName').textContent =
    `Welcome, ${user.full_name}`;

  return true;
}

// Load assigned collection schedules
function renderSchedules(schedules) {
  const body = document.getElementById('scheduleRows');
  body.replaceChildren();

  if (!schedules.length) {
    emptyRow(body, 4, 'No assigned schedules found.');
    return;
  }

  schedules.forEach((schedule) => {
    const tr = document.createElement('tr');

    tr.append(
      cell(schedule.route_name),
      cell(schedule.barangay_name),
      cell(schedule.collection_day),
      cell(formatTime(schedule.collection_time))
    );

    body.append(tr);
  });
}

// Load collection tracking records
function renderTracking(records) {
  const body = document.getElementById('trackingRows');
  body.replaceChildren();

  if (!records.length) {
    emptyRow(body, 5, 'No collection tracking records found.');
    return;
  }

  records.forEach((record) => {
    const tr = document.createElement('tr');

    tr.append(
      cell(record.route_name),
      cell(record.barangay_name)
    );

    const statusCell = document.createElement('td');
    const statusSelect = document.createElement('select');

    statusSelect.className = 'status-select';

    ['pending', 'ongoing', 'collected'].forEach((status) => {
      const option = document.createElement('option');
      option.value = status;
      option.textContent =
        status.charAt(0).toUpperCase() + status.slice(1);

      if (record.status === status) {
        option.selected = true;
      }

      statusSelect.append(option);
    });

    statusCell.append(statusSelect);

    const remarksCell = document.createElement('td');
    const remarksInput = document.createElement('input');

    remarksInput.type = 'text';
    remarksInput.className = 'remarks-input';
    remarksInput.placeholder = 'Enter remarks';
    remarksInput.value = record.remarks || '';

    remarksCell.append(remarksInput);

    const actionCell = document.createElement('td');
    const saveButton = document.createElement('button');

    saveButton.type = 'button';
    saveButton.className = 'save-btn';
    saveButton.textContent = 'Save';

    saveButton.addEventListener('click', async () => {
      await updateStatus(
        record.id,
        statusSelect.value,
        remarksInput.value,
        saveButton
      );
    });

    actionCell.append(saveButton);

    tr.append(statusCell, remarksCell, actionCell);
    body.append(tr);
  });
}

// Update collection status
async function updateStatus(id, status, remarks, button) {
  button.disabled = true;
  button.textContent = 'Saving...';

  try {
    const response = await fetch(`/api/tracking/${id}/status`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ status, remarks })
    });

    if (response.status === 401) {
      logout();
      return;
    }

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Failed to update collection.');
    }

    await loadDashboard('Collection status updated successfully.');

  } catch (error) {
    showMessage(error.message, 'error');
  } finally {
    button.disabled = false;
    button.textContent = 'Save';
  }
}

// Update dashboard summary cards
function updateSummary(records) {
  document.getElementById('totalCollections').textContent =
    records.length;

  document.getElementById('pendingCount').textContent =
    records.filter((r) => r.status === 'pending').length;

  document.getElementById('ongoingCount').textContent =
    records.filter((r) => r.status === 'ongoing').length;

  document.getElementById('collectedCount').textContent =
    records.filter((r) => r.status === 'collected').length;
}

// Load all dashboard information
async function loadDashboard(successMessage) {
  try {
    showMessage('Loading dashboard...');

    const [schedules, tracking] = await Promise.all([
      fetchData('/api/schedules'),
      fetchData('/api/tracking')
    ]);

    trackingRecords = tracking;

    renderSchedules(schedules);
    renderTracking(trackingRecords);
    updateSummary(trackingRecords);

    document.getElementById('updated').textContent =
      `Last updated: ${new Date().toLocaleTimeString()}`;

    showMessage(typeof successMessage === 'string' ? successMessage : 'Dashboard loaded successfully.', 'success');

  } catch (error) {
    showMessage(error.message, 'error');
  }
}

// Initial dashboard loading
async function initializeDashboard() {
  try {
    const allowed = await loadCollector();

    if (!allowed) return;

    await loadDashboard();

  } catch (error) {
    showMessage(error.message, 'error');
  }
}

// Button events
document.getElementById('refreshBtn').addEventListener('click', loadDashboard);

document.getElementById('logoutBtn').addEventListener('click', logout);

// Start dashboard
initializeDashboard();
