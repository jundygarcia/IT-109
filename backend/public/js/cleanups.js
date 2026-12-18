/* Community cleanup events (Hector)
   Residents: browse, register, cancel. Admin: create/edit/delete, participants, attendance, reminders. */
(async function () {
  const E = window.Eco;
  const { el, icon, api } = E;
  const ctx = await E.init({
    title: 'Community Cleanup Events',
    subtitle: (me) => (me.role === 'admin' ? 'Organize cleanup drives and track participation' : 'Volunteer with your neighbours for a cleaner barangay')
  });
  const { me, content, actions } = ctx;
  const isAdmin = me.role === 'admin';
  const isResident = me.role === 'resident';
  const list = await E.barangays();
  if (isAdmin) actions.prepend(el('button', { class: 'btn', type: 'button', onclick: () => openForm() }, icon('plus'), 'New event'));

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const tabs = el('div', { class: 'tabs', role: 'tablist' });
  const grid = el('div', { class: 'grid grid-3' });
  const mineBox = el('div');
  const brgySel = E.select('barangay_id', [['', 'All barangays'], ...list.map((b) => [b.id, b.name])], '', { 'aria-label': 'Barangay' });
  let view = 'upcoming';
  [['upcoming', 'Upcoming'], ['past', 'Past & cancelled'], ...(isResident ? [['mine', 'My registrations']] : [])].forEach(([k, t], i) => {
    const b = el('button', { type: 'button', role: 'tab', 'aria-selected': i === 0 ? 'true' : 'false' }, t);
    b.addEventListener('click', () => { E.$$('button', tabs).forEach((x) => x.setAttribute('aria-selected', 'false')); b.setAttribute('aria-selected', 'true'); view = k; load(); });
    tabs.append(b);
  });
  content.replaceChildren(el('div', { class: 'row between' }, tabs, el('div', { style: 'margin-bottom:16px' }, brgySel)), grid, mineBox);
  brgySel.addEventListener('change', load);

  async function load() {
    mineBox.replaceChildren();
    if (view === 'mine') { grid.replaceChildren(); return loadMine(); }
    grid.replaceChildren(E.loading());
    try {
      const rows = await api('/api/cleanup-events' + E.qs({ barangay_id: brgySel.value }));
      const today = E.todayStr();
      const shown = rows.filter((e) => (view === 'upcoming' ? e.status === 'scheduled' && e.event_date >= today : !(e.status === 'scheduled' && e.event_date >= today)));
      if (view === 'past') shown.reverse();
      grid.replaceChildren(...(shown.length ? shown.map(card) : [el('div', { class: 'card span-2' }, E.emptyState(view === 'upcoming' ? 'No upcoming events' : 'No past events',
        isAdmin && view === 'upcoming' ? 'Create a cleanup event to invite residents.' : 'Check back soon.', 'hand-heart',
        isAdmin && view === 'upcoming' ? el('button', { class: 'btn', type: 'button', onclick: () => openForm() }, icon('plus'), 'New event') : null))]));
    } catch (err) { grid.replaceChildren(E.errorState(err, load)); }
  }

  function card(ev) {
    const [, m, d] = ev.event_date.split('-');
    const full = ev.max_participants && ev.total_signups >= ev.max_participants;
    const footer = el('div', { class: 'row between' });
    if (isResident && ev.status === 'scheduled' && ev.event_date >= E.todayStr()) {
      const registered = ev.my_signup_status === 'registered';
      const btn = el('button', { class: 'btn sm ' + (registered ? 'secondary' : ''), type: 'button', disabled: !registered && full }, registered ? 'Cancel registration' : full ? 'Event full' : 'Register');
      btn.addEventListener('click', async () => {
        if (registered && !(await E.confirmDialog({ title: 'Cancel registration?', message: `You will no longer be registered for "${ev.title}".`, confirmText: 'Cancel registration' }))) return;
        E.busy(btn, async () => {
          try {
            if (registered) await api(`/api/cleanup-signups/${ev.id}/signup/cancel`, { method: 'PATCH' });
            else await api(`/api/cleanup-signups/${ev.id}/signup`, { method: 'POST' });
            E.toast(registered ? 'Registration cancelled' : 'You are registered! A confirmation was added to your notifications.');
            E.refreshUnread(); load();
          } catch (err) { E.toast(err.message, 'error'); }
        });
      });
      footer.append(registered ? E.badge('registered', 'You are going') : el('span'), btn);
    } else if (isAdmin) {
      footer.append(
        el('button', { class: 'btn sm secondary', type: 'button', onclick: () => participants(ev) }, icon('users'), 'Participants'),
        el('div', { class: 'row' },
          ev.status === 'scheduled' ? el('button', { class: 'btn sm ghost', type: 'button', title: 'Send reminder', 'aria-label': 'Send reminder', onclick: () => remind(ev) }, icon('send')) : null,
          el('button', { class: 'btn sm ghost', type: 'button', 'aria-label': 'Edit event', onclick: () => openForm(ev) }, icon('pencil')),
          el('button', { class: 'btn sm ghost', type: 'button', 'aria-label': 'Delete event', onclick: () => remove(ev) }, icon('trash-2'))));
    } else {
      footer.append(ev.my_signup_status ? E.badge(ev.my_signup_status) : el('span'), el('span'));
    }
    return el('article', { class: 'card event-card' },
      el('div', { class: 'row', style: 'align-items:flex-start' },
        el('div', { class: 'date-chip' }, el('div', { class: 'm' }, MONTHS[Number(m) - 1]), el('div', { class: 'd' }, Number(d))),
        el('div', { style: 'flex:1;min-width:0' }, el('h3', null, ev.title), el('div', { class: 'small muted' }, ev.barangay_name)),
        E.badge(ev.status)),
      ev.description ? el('p', { class: 'small', style: 'color:var(--gray-600)' }, ev.description) : null,
      el('div', { class: 'meta' },
        el('span', null, icon('clock'), E.fmtTime(ev.start_time) + (ev.end_time ? ' - ' + E.fmtTime(ev.end_time) : '')),
        el('span', null, icon('map-pin'), ev.location),
        el('span', null, icon('users'), `${ev.total_signups}${ev.max_participants ? ' / ' + ev.max_participants : ''} registered`),
        ev.total_attended ? el('span', null, icon('circle-check'), `${ev.total_attended} attended`) : null),
      ev.max_participants ? el('div', { class: 'bar' + (full ? ' amber' : '') }, el('span', { style: `width:${Math.min(100, Math.round(ev.total_signups / ev.max_participants * 100))}%` })) : null,
      footer);
  }

  async function loadMine() {
    mineBox.replaceChildren(E.loading());
    try {
      const rows = await api('/api/cleanup-signups/mine');
      mineBox.replaceChildren(el('div', { class: 'card flush' }, rows.length ? el('div', { class: 'table-wrap' }, el('table', null,
        el('thead', null, el('tr', null, el('th', null, 'Event'), el('th', null, 'Date'), el('th', { class: 'hide-sm' }, 'Location'), el('th', null, 'My status'), el('th', null, 'Event status'))),
        el('tbody', null, rows.map((s) => el('tr', null, el('td', { class: 'cell-title' }, s.event_title), el('td', null, `${E.fmtDate(s.event_date)} ${E.fmtTime(s.start_time)}`),
          el('td', { class: 'hide-sm' }, s.location), el('td', null, E.badge(s.status)), el('td', null, E.badge(s.event_status)))))))
        : E.emptyState('No registrations yet', 'Register for an upcoming cleanup event.', 'calendar-check')));
    } catch (err) { mineBox.replaceChildren(E.errorState(err)); }
  }

  async function remind(ev) {
    if (!(await E.confirmDialog({ title: 'Send reminder?', message: `All registered residents of "${ev.title}" will receive a reminder.`, confirmText: 'Send reminder', danger: false }))) return;
    try { const r = await api(`/api/cleanup-events/${ev.id}/remind`, { method: 'POST' }); E.toast(r.message); } catch (err) { E.toast(err.message, 'error'); }
  }

  async function remove(ev) {
    if (!(await E.confirmDialog({ title: 'Delete event?', message: `"${ev.title}" and all its registrations will be deleted. To keep the record, edit the event and set its status to Cancelled.`, confirmText: 'Delete event' }))) return;
    try { await api(`/api/cleanup-events/${ev.id}`, { method: 'DELETE' }); E.toast('Event deleted'); load(); } catch (err) { E.toast(err.message, 'error'); }
  }

  async function participants(ev) {
    const body = el('div', null, E.loading());
    const m = E.modal({ title: `Participants · ${ev.title}`, body, wide: true });
    async function render() {
      try {
        const rows = await api(`/api/cleanup-signups/${ev.id}/signups`);
        body.replaceChildren(rows.length ? el('div', { class: 'table-wrap' }, el('table', null,
          el('thead', null, el('tr', null, el('th', null, 'Resident'), el('th', { class: 'hide-sm' }, 'Barangay'), el('th', null, 'Registered'), el('th', null, 'Status'), el('th', { class: 'num' }, 'Attendance'))),
          el('tbody', null, rows.map((s) => {
            const can = s.status !== 'cancelled';
            const btn = can ? el('button', { class: 'btn sm ' + (s.status === 'attended' ? 'secondary' : ''), type: 'button' }, s.status === 'attended' ? 'Undo' : 'Mark attended') : el('span', { class: 'small muted' }, '-');
            if (can) btn.addEventListener('click', () => E.busy(btn, async () => {
              try { await api(`/api/cleanup-signups/${ev.id}/signups/${s.id}/attendance`, { method: 'PATCH', body: { status: s.status === 'attended' ? 'registered' : 'attended' } }); render(); load(); } catch (err) { E.toast(err.message, 'error'); }
            }));
            return el('tr', null, el('td', null, el('div', { class: 'cell-title' }, s.resident_name), el('div', { class: 'cell-sub' }, s.resident_email)),
              el('td', { class: 'hide-sm' }, s.barangay_name || '-'), el('td', null, E.fmtDate(s.signup_date)), el('td', null, E.badge(s.status)), el('td', { class: 'actions' }, btn));
          }))))
          : E.emptyState('No registrations yet', 'Residents of the barangay were notified about this event.', 'users'));
      } catch (err) { body.replaceChildren(E.errorState(err)); }
    }
    render();
    return m;
  }

  function openForm(ev) {
    const form = el('form', { class: 'form-grid', novalidate: true, id: 'eventForm' });
    const desc = el('textarea', { name: 'description', maxlength: 2000, style: 'min-height:80px' });
    desc.value = ev && ev.description ? ev.description : '';
    form.append(
      E.field('Title', el('input', { name: 'title', maxlength: 150, value: ev ? ev.title : '', placeholder: 'e.g. Creek and Canal Cleanup' }), { full: true, required: true }),
      E.field('Description', desc, { full: true }),
      E.field('Barangay', E.select('barangay_id', list.map((b) => [b.id, b.name]), ev ? ev.barangay_id : ''), { required: true }),
      E.field('Date', el('input', { name: 'event_date', type: 'date', min: ev ? null : E.todayStr(), value: ev ? ev.event_date : '' }), { required: true }),
      E.field('Start time', el('input', { name: 'start_time', type: 'time', value: ev ? ev.start_time.slice(0, 5) : '06:00' }), { required: true }),
      E.field('End time', el('input', { name: 'end_time', type: 'time', value: ev && ev.end_time ? ev.end_time.slice(0, 5) : '' })),
      E.field('Meeting place', el('input', { name: 'location', maxlength: 255, value: ev ? ev.location : '', placeholder: 'e.g. Barangay hall' }), { full: true, required: true }),
      E.field('Maximum participants', el('input', { name: 'max_participants', type: 'number', min: 1, max: 10000, value: ev && ev.max_participants ? ev.max_participants : '' }), { hint: 'Leave empty for no limit' }),
      ev ? E.field('Status', E.select('status', [['scheduled', 'Scheduled'], ['completed', 'Completed'], ['cancelled', 'Cancelled']], ev.status), { required: true }) : el('div'));
    const save = el('button', { class: 'btn', type: 'submit', form: 'eventForm' }, icon('check'), ev ? 'Save changes' : 'Create event');
    const m = E.modal({ title: ev ? 'Edit cleanup event' : 'New cleanup event', wide: true,
      body: el('div', null, el('div', { class: 'alert info mb' }, icon('bell'), ev ? 'Registered residents will be notified of the changes.' : 'All residents of the selected barangay will be notified.'), form),
      footer: [el('button', { class: 'btn secondary', type: 'button', onclick: () => m.close() }, 'Cancel'), save] });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      E.clearFieldErrors(form);
      const body = E.formData(form);
      body.barangay_id = Number(body.barangay_id);
      if (!body.end_time) delete body.end_time;
      body.max_participants = body.max_participants ? Number(body.max_participants) : null;
      await E.busy(save, async () => {
        try {
          await api(ev ? `/api/cleanup-events/${ev.id}` : '/api/cleanup-events', { method: ev ? 'PUT' : 'POST', body });
          m.close(); E.toast(ev ? 'Event updated' : 'Event created and residents notified'); load();
        } catch (err) { E.showFieldErrors(form, err); E.toast(err.message, 'error'); }
      });
    });
  }

  load();
})();
