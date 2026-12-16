/* Resident dashboard (Ivan Revilla) - everything a resident needs at a glance */
(async function () {
  const E = window.Eco;
  const { el, icon, api } = E;
  const ctx = await E.init({
    roles: ['resident'],
    title: (me) => `Hello, ${me.full_name.split(' ')[0]}!`,
    subtitle: (me) => (me.barangay_name ? `Barangay ${me.barangay_name}` : 'Resident dashboard')
  });
  const { me, content, actions } = ctx;
  actions.prepend(el('a', { class: 'btn', href: '/reports.html?new=1' }, icon('plus'), 'Report dumping'));

  const kpi = (ico, color, labelText, id, sub) => el('div', { class: 'card' },
    el('div', { class: 'kpi' }, el('span', { class: 'kpi-icon ' + color }, icon(ico, 'icon-lg')),
      el('div', null, el('div', { class: 'label' }, labelText), el('div', { class: 'value', id }, el('span', { class: 'skeleton', style: 'display:inline-block;width:40px' })),
        el('div', { class: 'sub', id: id + 'Sub' }, sub || ''))));

  const nextBox = el('div', null, E.loading());
  const reportsBox = el('div', null, E.loading());
  const eventsBox = el('div', null, E.loading());
  const notifBox = el('div', null, E.loading());
  const mapEl = el('div', { class: 'map short', role: 'region', 'aria-label': 'Map of my reports' });

  content.replaceChildren(
    el('div', { class: 'card hero-card' },
      el('div', { class: 'row between' },
        el('div', null, el('h2', null, 'See illegal dumping? Report it in under a minute.'),
          el('p', { class: 'mt-sm' }, 'Pin the location, add a photo, and your barangay will be notified right away.')),
        el('a', { class: 'btn white', href: '/reports.html?new=1' }, icon('camera'), 'New report'))),
    el('div', { class: 'grid grid-4 mt' },
      kpi('map-pin', 'amber', 'Open reports', 'kOpen', 'Pending, under review or in progress'),
      kpi('circle-check', '', 'Resolved reports', 'kResolved', 'Thank you for helping!'),
      kpi('recycle', 'blue', 'Segregation compliance', 'kComp', 'Based on your logs'),
      kpi('hand-heart', 'violet', 'Cleanups joined', 'kClean', 'Registered or attended')),
    el('div', { class: 'grid grid-3 mt' },
      el('section', { class: 'card' }, el('div', { class: 'card-head' }, el('div', null, el('h2', null, 'Garbage collection'), el('p', null, 'Your barangay schedule'))), nextBox),
      el('section', { class: 'card span-2' }, el('div', { class: 'card-head' }, el('div', null, el('h2', null, 'My recent reports'), el('p', null, 'Latest status of what you reported')),
        el('a', { class: 'btn sm secondary', href: '/reports.html' }, 'View all')), reportsBox)),
    el('div', { class: 'grid grid-3 mt' },
      el('section', { class: 'card span-2' }, el('div', { class: 'card-head' }, el('div', null, el('h2', null, 'Upcoming cleanup events'), el('p', null, 'Join your neighbours'))), eventsBox),
      el('section', { class: 'card flush' }, el('div', { class: 'card-head' }, el('h2', null, 'Latest notifications'), el('a', { class: 'btn sm ghost', href: '/notifications.html' }, 'All')), notifBox)),
    el('section', { class: 'card mt' }, el('div', { class: 'card-head' }, el('div', null, el('h2', null, 'My reports on the map'))), mapEl, EcoMap.legend())
  );

  const setKpi = (id, value, sub) => { document.getElementById(id).textContent = value; if (sub !== undefined) document.getElementById(id + 'Sub').textContent = sub; };

  // ---- Reports ----
  try {
    const r = await api('/api/reports?limit=100');
    const open = r.items.filter((x) => ['pending', 'under_review', 'in_progress'].includes(x.status)).length;
    setKpi('kOpen', open);
    setKpi('kResolved', r.items.filter((x) => x.status === 'resolved').length);
    const recent = r.items.slice(0, 5);
    reportsBox.replaceChildren(recent.length ? el('div', { class: 'table-wrap' }, el('table', null,
      el('thead', null, el('tr', null, el('th', null, 'Report'), el('th', null, 'Status'), el('th', { class: 'hide-sm' }, 'Submitted'))),
      el('tbody', null, recent.map((x) => el('tr', null,
        el('td', null, el('a', { class: 'cell-title', href: `/reports.html?id=${x.id}` }, x.title), el('div', { class: 'cell-sub' }, x.address || x.barangay_name)),
        el('td', null, E.badge(x.status)), el('td', { class: 'hide-sm' }, E.timeAgo(x.created_at)))))))
      : E.emptyState('No reports yet', 'When you see illegal dumping, report it here.', 'map-pin',
        el('a', { class: 'btn', href: '/reports.html?new=1' }, icon('plus'), 'Create first report')));
    const map = await EcoMap.createMap(mapEl, me.center_lat ? { lat: me.center_lat, lng: me.center_lng } : null);
    EcoMap.addReportMarkers(map, r.items, (x) => `/reports.html?id=${x.id}`);
  } catch (err) { reportsBox.replaceChildren(E.errorState(err)); }

  // ---- Collection schedule + today's status ----
  try {
    const [schedules, tracking] = await Promise.all([api('/api/schedules'), api('/api/tracking?date=' + E.todayStr())]);
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const todayIdx = new Date().getDay();
    const sorted = schedules.map((s) => ({ ...s, wait: (days.indexOf(s.collection_day) - todayIdx + 7) % 7 }))
      .sort((a, b) => a.wait - b.wait || a.collection_time.localeCompare(b.collection_time));
    if (!sorted.length) {
      nextBox.replaceChildren(E.emptyState('No schedule yet', me.barangay_id ? 'Your barangay has no collection schedule yet.' : 'Set your barangay in your profile.', 'truck'));
    } else {
      const next = sorted[0];
      const todayTrack = tracking.find((t) => t.schedule_id === next.id);
      nextBox.replaceChildren(...[
        el('div', { class: 'kpi' }, el('span', { class: 'kpi-icon blue' }, icon('truck', 'icon-lg')),
          el('div', null, el('div', { class: 'label' }, next.wait === 0 ? 'Today' : next.wait === 1 ? 'Tomorrow' : `In ${next.wait} days`),
            el('div', { class: 'value', style: 'font-size:1.25rem' }, `${next.collection_day}, ${E.fmtTime(next.collection_time)}`),
            el('div', { class: 'sub' }, next.route_name))),
        todayTrack ? el('div', { class: 'mt' }, el('span', { class: 'small muted' }, "Today's status: "), E.badge(todayTrack.status)) : null,
        el('ul', { class: 'mt', style: 'padding-left:18px;margin-bottom:0' }, sorted.slice(1, 4).map((s) => el('li', { class: 'small' }, `${s.collection_day} ${E.fmtTime(s.collection_time)} - ${s.route_name}`))),
        el('a', { class: 'btn sm secondary mt', href: '/schedules.html' }, 'Full schedule')].filter(Boolean));
    }
  } catch (err) { nextBox.replaceChildren(E.errorState(err)); }

  // ---- Segregation ----
  try {
    const s = await api('/api/segregation?limit=1');
    setKpi('kComp', s.summary.total ? s.summary.compliance_rate + '%' : '-', s.summary.total ? `${s.summary.total} log(s) recorded` : 'No logs yet');
  } catch { setKpi('kComp', '-'); }

  // ---- Cleanup events ----
  async function loadEvents() {
    try {
      const [events, mine] = await Promise.all([api('/api/cleanup-events?upcoming=true&status=scheduled'), api('/api/cleanup-signups/mine')]);
      setKpi('kClean', mine.filter((s) => s.status !== 'cancelled').length);
      const list = events.slice(0, 4);
      eventsBox.replaceChildren(list.length ? el('div', { class: 'stack' }, list.map((ev) => {
        const [y, m, d] = ev.event_date.split('-');
        const registered = ev.my_signup_status === 'registered';
        const btn = el('button', { class: 'btn sm ' + (registered ? 'secondary' : ''), type: 'button' }, registered ? 'Cancel registration' : 'Register');
        btn.addEventListener('click', () => E.busy(btn, async () => {
          try {
            if (registered) await api(`/api/cleanup-signups/${ev.id}/signup/cancel`, { method: 'PATCH' });
            else await api(`/api/cleanup-signups/${ev.id}/signup`, { method: 'POST' });
            E.toast(registered ? 'Registration cancelled' : 'You are registered. See you there!');
            E.refreshUnread();
            loadEvents();
          } catch (err) { E.toast(err.message, 'error'); }
        }));
        return el('div', { class: 'row', style: 'align-items:flex-start' },
          el('div', { class: 'date-chip' }, el('div', { class: 'm' }, ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(m) - 1]), el('div', { class: 'd' }, Number(d))),
          el('div', { style: 'flex:1;min-width:0' }, el('h3', null, ev.title),
            el('div', { class: 'meta mt-sm' }, el('span', null, icon('clock'), E.fmtTime(ev.start_time)), el('span', null, icon('map-pin'), ev.location), el('span', null, icon('users'), `${ev.total_signups} going`))),
          btn);
      })) : E.emptyState('No upcoming events', 'New cleanup drives will appear here.', 'hand-heart'));
    } catch (err) { eventsBox.replaceChildren(E.errorState(err)); }
  }
  loadEvents();

  // ---- Notifications ----
  try {
    const n = await api('/api/notifications/mine?limit=5');
    notifBox.replaceChildren(n.items.length ? el('div', null, n.items.map((x) => E.notifItem(x, E.openNotification)))
      : E.emptyState('All caught up', 'No notifications yet.', 'bell'));
  } catch (err) { notifBox.replaceChildren(E.errorState(err)); }
})();
