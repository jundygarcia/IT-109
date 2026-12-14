// Uses the admin page's authenticated API helper and table controls.
(() => {
  const schedule = document.getElementById('scheduleForm');
  const cleanup = document.getElementById('cleanupForm');
  function choices(select, label, rows) {
    const previous = select.value;
    select.replaceChildren(new Option(label, ''));
    for (const row of rows) select.add(new Option(row.name || row.full_name, row.id));
    select.value = previous;
  }
  document.addEventListener('usersloaded', ({detail: users}) => {
    for (const form of [schedule, cleanup]) choices(form.elements.barangay_id, 'Barangay', barangays);
    choices(schedule.elements.assigned_collector_id, 'Collector',
      users.filter(user => user.role === 'collector' && user.is_active));
  });

  function manage(form, path, body) {
    const notice = form.nextElementSibling;
    const isRoute = form === schedule;
    const read = url => api(url, {headers: authHeaders});
    let editing;
    form.onreset = () => {
      editing = null;
      if (!isRoute) form.elements.status.disabled = true;
      notice.textContent = '';
    };
    async function change(url, method, data) {
      try {
        await api(url, {method, headers: jsonHeaders, body: JSON.stringify(data)});
        form.reset();
        notice.textContent = method === 'DELETE' ? 'Deleted.' : 'Saved.';
        await load();
      } catch (err) { notice.textContent = err.message; }
    }
    form.onsubmit = event => {
      event.preventDefault();
      change(editing ? path + '/' + editing : path, editing ? 'PUT' : 'POST',
        Object.fromEntries(new FormData(form)));
    };
    async function load() {
      const rows = await read(path);
      const tracking = isRoute ? await read('/api/tracking') : [];
      body.replaceChildren();
      for (const row of rows) {
        const tr = document.createElement('tr');
        const actions = cell('');
        const record = tracking.find(t => t.schedule_id === row.id);
        if (isRoute) {
          tr.append(cell(row.route_name), cell(row.barangay_name),
            cell(row.collection_day + ' ' + row.collection_time), cell(row.collector_name),
            cell(record?.status || 'Not started'));
          if (!record) actions.append(button('Start tracking', '', () =>
            change('/api/tracking', 'POST', {schedule_id: row.id})));
        } else {
          tr.append(cell(row.title), cell(row.barangay_name + ' / ' + row.location),
            cell(row.event_date + ' ' + row.start_time), cell(row.status), cell(row.total_signups));
          actions.append(button('Signups', '', async () => {
            try {
              const people = await read('/api/cleanup-signups/' + row.id + '/signups');
              notice.textContent = people.filter(p => p.status === 'registered')
                .map(p => p.resident_name).join(', ') || 'No active signups.';
            } catch (err) { notice.textContent = err.message; }
          }));
        }
        actions.append(button('Edit', '', () => {
          editing = row.id;
          if (!isRoute) form.elements.status.disabled = false;
          for (const field of form.elements) if (field.name) field.value = row[field.name] ?? '';
          notice.textContent = 'Editing ' + (row.route_name || row.title);
          form.elements[0].focus();
        }), button('Delete', 'danger', () => {
          const related = isRoute ? 'tracking record' : 'signups';
          if (confirm('Delete ' + (row.route_name || row.title) + ' and associated ' + related + '?'))
            change(path + '/' + row.id, 'DELETE');
        }));
        tr.append(actions);
        body.append(tr);
      }
    }
    document.addEventListener('usersloaded', () => {
      load().catch(err => { notice.textContent = err.message; });
    }, {once:true});
  }
  manage(schedule, '/api/schedules', document.getElementById('scheduleRows'));
  manage(cleanup, '/api/cleanup-events', document.getElementById('cleanupRows'));
})();
