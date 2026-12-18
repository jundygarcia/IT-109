/* Notifications (Hector): in-app inbox for everyone; admins also send announcements
   and see the e-mail delivery log (sent / failed / skipped). */
(async function () {
  const E = window.Eco;
  const { el, icon, api } = E;
  const ctx = await E.init({ title: 'Notifications', subtitle: 'Schedule alerts, report updates, cleanup reminders and announcements' });
  const { me, content, actions } = ctx;
  const isAdmin = me.role === 'admin';
  actions.prepend(el('button', { class: 'btn secondary', type: 'button', onclick: markAll }, icon('check'), 'Mark all read'));

  const tabs = el('div', { class: 'tabs', role: 'tablist' });
  const panel = el('div');
  const views = { inbox: inbox, ...(isAdmin ? { broadcast, log } : {}) };
  [['inbox', 'My notifications'], ...(isAdmin ? [['broadcast', 'Send announcement'], ['log', 'E-mail delivery log']] : [])].forEach(([k, t], i) => {
    const b = el('button', { type: 'button', role: 'tab', 'aria-selected': i === 0 ? 'true' : 'false' }, t);
    b.addEventListener('click', () => { E.$$('button', tabs).forEach((x) => x.setAttribute('aria-selected', 'false')); b.setAttribute('aria-selected', 'true'); views[k](); });
    tabs.append(b);
  });
  content.replaceChildren(tabs, panel);

  async function markAll() {
    try { const r = await api('/api/notifications/read-all', { method: 'PATCH' }); E.toast(r.message); E.refreshUnread(); inbox(); } catch (err) { E.toast(err.message, 'error'); }
  }

  const inboxState = { page: 1, limit: 15, unread: 'false' };
  async function inbox() {
    const filter = E.select('unread', [['false', 'All notifications'], ['true', 'Unread only']], inboxState.unread, { 'aria-label': 'Filter' });
    filter.addEventListener('change', () => { inboxState.unread = filter.value; inboxState.page = 1; inbox(); });
    const listBox = el('div', null, E.loading());
    const pagerBox = el('div', { class: 'pager' });
    panel.replaceChildren(el('div', { class: 'card flush' }, el('div', { class: 'card-head' }, el('h2', null, 'Inbox'), filter), listBox, pagerBox));
    try {
      const r = await api('/api/notifications/mine' + E.qs(inboxState));
      listBox.replaceChildren(r.items.length ? el('div', null, r.items.map((n) => {
        const item = E.notifItem(n);
        item.append(el('div', { class: 'row', style: 'flex-wrap:nowrap' },
          n.link ? el('button', { class: 'btn sm ghost', type: 'button', onclick: () => E.openNotification(n) }, 'Open') : null,
          !n.is_read ? el('button', { class: 'btn sm ghost', type: 'button', 'aria-label': 'Mark as read', title: 'Mark as read', onclick: async () => { await api(`/api/notifications/${n.id}/read`, { method: 'PATCH' }); E.refreshUnread(); inbox(); } }, icon('check')) : null,
          el('button', { class: 'btn sm ghost', type: 'button', 'aria-label': 'Delete notification', title: 'Delete', onclick: async () => { await api(`/api/notifications/${n.id}`, { method: 'DELETE' }); E.toast('Notification deleted'); E.refreshUnread(); inbox(); } }, icon('trash-2'))));
        return item;
      })) : E.emptyState(inboxState.unread === 'true' ? 'No unread notifications' : 'No notifications yet', 'You will be notified about schedules, reports and cleanup events here.', 'bell'));
      E.pager(pagerBox, r, (p) => { inboxState.page = p; inbox(); });
    } catch (err) { listBox.replaceChildren(E.errorState(err, inbox)); }
  }

  async function broadcast() {
    const list = await E.barangays();
    const form = el('form', { class: 'form-grid', novalidate: true });
    const msg = el('textarea', { name: 'message', maxlength: 2000, placeholder: 'e.g. No garbage collection on Monday due to the holiday.' });
    const send = el('button', { class: 'btn', type: 'submit' }, icon('megaphone'), 'Send announcement');
    form.append(
      E.field('Title', el('input', { name: 'title', maxlength: 200 }), { full: true, required: true }),
      E.field('Message', msg, { full: true, required: true }),
      E.field('Send to role', E.select('role', [['', 'Everyone'], ['resident', 'Residents'], ['collector', 'Collectors'], ['admin', 'Admins']])),
      E.field('Barangay', E.select('barangay_id', [['', 'All barangays'], ...list.map((b) => [b.id, b.name])])),
      el('div', { class: 'full row', style: 'justify-content:flex-end' }, send));
    panel.replaceChildren(el('div', { class: 'card' }, el('div', { class: 'card-head' }, el('div', null, el('h2', null, 'Send an announcement'),
      el('p', null, 'Creates an in-app notification for each matching active user, and an e-mail when e-mail is configured.'))), form));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      E.clearFieldErrors(form);
      const body = E.formData(form);
      if (!body.role) delete body.role;
      if (body.barangay_id) body.barangay_id = Number(body.barangay_id); else delete body.barangay_id;
      const ok = await E.confirmDialog({ title: 'Send announcement?', message: 'This will notify every matching user right away.', confirmText: 'Send', danger: false });
      if (!ok) return;
      await E.busy(send, async () => {
        try { const r = await api('/api/notifications/broadcast', { method: 'POST', body }); E.toast(r.message); form.reset(); } catch (err) { E.showFieldErrors(form, err); E.toast(err.message, 'error'); }
      });
    });
  }

  const logState = { page: 1, limit: 15, status: '' };
  async function log() {
    const filter = E.select('status', [['', 'All statuses'], ['sent', 'Sent'], ['failed', 'Failed'], ['skipped', 'Skipped'], ['pending', 'Pending']], logState.status, { 'aria-label': 'Status' });
    filter.addEventListener('change', () => { logState.status = filter.value; logState.page = 1; log(); });
    const box = el('div', null, E.loading());
    const pagerBox = el('div', { class: 'pager' });
    const head = el('div');
    panel.replaceChildren(head, el('div', { class: 'card flush' }, el('div', { class: 'card-head' }, el('h2', null, 'Delivery log'), filter), box, pagerBox));
    try {
      const r = await api('/api/notifications' + E.qs(logState));
      head.replaceChildren(el('div', { class: 'alert ' + (r.email_enabled ? 'success' : 'warn') + ' mb' }, icon(r.email_enabled ? 'mail' : 'info'),
        el('div', null, r.email_enabled ? 'E-mail delivery is enabled on this server.' : 'E-mail delivery is turned off (EMAIL_TRANSPORT=disabled). In-app notifications still work; e-mails are logged as "skipped". See README section "E-mail notifications".',
          el('div', { class: 'row mt-sm' }, r.by_status.map((s) => E.badge(s.status, `${E.label(s.status)}: ${s.total}`))))));
      box.replaceChildren(r.items.length ? el('div', { class: 'table-wrap' }, el('table', null,
        el('thead', null, el('tr', null, el('th', null, 'When'), el('th', null, 'Recipient'), el('th', null, 'Subject'), el('th', { class: 'hide-sm' }, 'Type'), el('th', null, 'Status'), el('th', { class: 'hide-sm' }, 'Detail'))),
        el('tbody', null, r.items.map((l) => el('tr', null, el('td', null, E.fmtDateTime(l.created_at)),
          el('td', null, el('div', { class: 'cell-title' }, l.user_name || '-'), el('div', { class: 'cell-sub' }, l.recipient_email)),
          el('td', null, l.subject), el('td', { class: 'hide-sm' }, E.label(l.notification_type)), el('td', null, E.badge(l.status)),
          el('td', { class: 'hide-sm small muted' }, l.error_message || (l.sent_at ? 'Sent ' + E.fmtDateTime(l.sent_at) : '-')))))))
        : E.emptyState('No deliveries logged', null, 'mail'));
      E.pager(pagerBox, r, (p) => { logState.page = p; log(); });
    } catch (err) { box.replaceChildren(E.errorState(err, log)); }
  }

  inbox();
})();
