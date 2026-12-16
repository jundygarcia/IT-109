/* =====================================================================
   EcoSync shared front-end helpers (used by every page)
   - API calls with the login token
   - page layout (sidebar for each role, top bar, notification bell)
   - safe DOM building (text is never inserted as HTML -> prevents XSS)
   - toasts, confirmation dialogs, modals, pagination, badges, formatting
   ===================================================================== */
(function () {
  'use strict';

  const TOKEN_KEY = 'ecosync_token';
  const USER_KEY = 'ecosync_user';

  /* ------------------------------ DOM helpers ------------------------------ */
  // el('div', { class: 'card', onclick: fn }, 'text', childNode, [more])
  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === 'class') node.className = v;
        else if (k === 'dataset') Object.assign(node.dataset, v);
        else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
        else if (k === 'html') throw new Error('html attribute is not allowed');
        else if (v === true) node.setAttribute(k, '');
        else node.setAttribute(k, v);
      }
    }
    append(node, children);
    return node;
  }
  function append(node, children) {
    for (const c of children.flat(Infinity)) {
      if (c === undefined || c === null || c === false) continue;
      node.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return node;
  }
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  // SVG icons (Lucide). Paths come from our own icons.js file, never from user data.
  function icon(name, cls) {
    const span = document.createElement('span');
    span.className = 'icon ' + (cls || '');
    span.setAttribute('aria-hidden', 'true');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '100%');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    const tmpl = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    // trusted static markup bundled with the app
    tmpl.innerHTML = (window.ECO_ICONS && window.ECO_ICONS[name]) || '';
    svg.append(...tmpl.childNodes);
    span.append(svg);
    return span;
  }

  /* ------------------------------ Session ------------------------------ */
  const session = {
    get token() { return sessionStorage.getItem(TOKEN_KEY); },
    get user() { try { return JSON.parse(sessionStorage.getItem(USER_KEY)); } catch { return null; } },
    save(token, user) { sessionStorage.setItem(TOKEN_KEY, token); sessionStorage.setItem(USER_KEY, JSON.stringify(user)); },
    clear() { sessionStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem(USER_KEY); }
  };

  function logout(reason) {
    session.clear();
    location.href = '/login.html' + (reason ? '?reason=' + encodeURIComponent(reason) : '');
  }

  /* ------------------------------ API ------------------------------ */
  class ApiError extends Error {
    constructor(message, status, data) { super(message); this.status = status; this.data = data; }
  }

  async function api(url, options = {}) {
    const opts = { method: options.method || 'GET', headers: {} };
    if (session.token) opts.headers.Authorization = 'Bearer ' + session.token;
    if (options.form) opts.body = options.form;
    else if (options.body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(options.body);
    }
    let res;
    try {
      res = await fetch(url, opts);
    } catch (err) {
      throw new ApiError('Cannot reach the EcoSync server. Check that it is running, then try again.', 0);
    }
    let data = null;
    const text = await res.text();
    try { data = text ? JSON.parse(text) : null; } catch { data = null; }

    if (res.status === 401 && !options.noRedirect) {
      logout('expired');
      throw new ApiError('Your session has expired. Please log in again.', 401, data);
    }
    if (!res.ok) {
      const msg = (data && data.message) || `Request failed (${res.status})`;
      throw new ApiError(msg, res.status, data);
    }
    return data;
  }

  function qs(params) {
    const p = new URLSearchParams();
    Object.entries(params || {}).forEach(([k, v]) => { if (v !== '' && v !== undefined && v !== null) p.set(k, v); });
    const s = p.toString();
    return s ? '?' + s : '';
  }

  /* ------------------------------ Formatting ------------------------------ */
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fmtDate(value) {
    if (!value) return '-';
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const [y, m, d] = value.split('-').map(Number);
      return `${MONTHS[m - 1]} ${d}, ${y}`;
    }
    const d = new Date(value);
    return isNaN(d) ? '-' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }
  function fmtDateTime(value) {
    if (!value) return '-';
    const d = new Date(value);
    return isNaN(d) ? '-' : d.toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  }
  function fmtTime(t) {
    if (!t) return '-';
    const [h, m] = String(t).split(':');
    const hour = Number(h);
    return `${hour % 12 || 12}:${m} ${hour >= 12 ? 'PM' : 'AM'}`;
  }
  function timeAgo(value) {
    const s = Math.round((Date.now() - new Date(value).getTime()) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + ' min ago';
    if (s < 86400) return Math.floor(s / 3600) + ' h ago';
    if (s < 604800) return Math.floor(s / 86400) + ' d ago';
    return fmtDate(value);
  }
  const label = (s) => String(s || '').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
  const num = (n, d = 0) => Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: d, minimumFractionDigits: 0 });
  function todayStr() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
  const initials = (name) => String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');

  const STATUS_COLORS = {
    pending: 'amber', under_review: 'blue', in_progress: 'violet', resolved: 'green', rejected: 'gray',
    ongoing: 'blue', collected: 'green',
    scheduled: 'blue', completed: 'green', cancelled: 'gray',
    registered: 'blue', attended: 'green',
    compliant: 'green', partially_compliant: 'amber', non_compliant: 'red',
    sent: 'green', failed: 'red', skipped: 'gray',
    active: 'green', inactive: 'gray',
    admin: 'violet', collector: 'blue', resident: 'green'
  };
  function badge(status, text) {
    return el('span', { class: 'badge ' + (STATUS_COLORS[status] || 'gray') }, text || label(status));
  }

  /* ------------------------------ Feedback UI ------------------------------ */
  function toast(message, type = 'success') {
    let box = $('.toasts');
    if (!box) { box = el('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.append(box); }
    const t = el('div', { class: 'toast ' + type },
      icon(type === 'error' ? 'circle-alert' : type === 'info' ? 'info' : 'circle-check'), el('div', null, message));
    box.append(t);
    setTimeout(() => { t.classList.add('leaving'); setTimeout(() => t.remove(), 250); }, type === 'error' ? 6000 : 3500);
  }

  function modal({ title, body, footer, wide, onClose }) {
    const close = () => { backdrop.remove(); document.removeEventListener('keydown', onKey); if (onClose) onClose(); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    const closeBtn = el('button', { class: 'btn ghost icon-only', type: 'button', 'aria-label': 'Close', onclick: close }, icon('x'));
    const box = el('div', { class: 'modal' + (wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      el('header', null, el('h2', null, title), closeBtn),
      el('div', { class: 'modal-body' }, body),
      footer ? el('footer', null, footer) : null);
    const backdrop = el('div', { class: 'modal-backdrop', onmousedown: (e) => { if (e.target === backdrop) close(); } }, box);
    document.body.append(backdrop);
    document.addEventListener('keydown', onKey);
    setTimeout(() => { const f = box.querySelector('input, select, textarea'); if (f) f.focus(); else closeBtn.focus(); }, 30);
    return { close, box };
  }

  // Promise-based confirmation for destructive actions
  function confirmDialog({ title = 'Are you sure?', message, confirmText = 'Confirm', danger = true }) {
    return new Promise((resolve) => {
      let done = false;
      const finish = (v) => { if (!done) { done = true; m.close(); resolve(v); } };
      const m = modal({
        title,
        body: el('div', { class: 'row' }, el('div', { class: 'kpi-icon ' + (danger ? 'red' : '') , style: 'width:44px;height:44px;border-radius:12px;display:grid;place-items:center;background:var(--red-50);color:var(--red-600)' }, icon('triangle-alert')), el('p', { style: 'flex:1' }, message)),
        footer: [
          el('button', { class: 'btn secondary', type: 'button', onclick: () => finish(false) }, 'Cancel'),
          el('button', { class: 'btn ' + (danger ? 'danger' : ''), type: 'button', onclick: () => finish(true) }, confirmText)
        ],
        onClose: () => { if (!done) { done = true; resolve(false); } }
      });
    });
  }

  function loading(text = 'Loading...') {
    return el('div', { class: 'loading' }, el('span', { class: 'spinner' }), text);
  }
  function emptyState(title, text, iconName = 'leaf', action) {
    return el('div', { class: 'empty' }, el('div', { class: 'empty-icon' }, icon(iconName, 'icon-lg')),
      el('h3', null, title), text ? el('p', null, text) : null, action ? el('div', { class: 'mt' }, action) : null);
  }
  function errorState(err, retry) {
    return el('div', { class: 'alert error' }, icon('circle-alert'),
      el('div', null, el('strong', null, 'Something went wrong. '), err.message,
        retry ? el('div', { class: 'mt-sm' }, el('button', { class: 'btn sm secondary', type: 'button', onclick: retry }, icon('refresh-cw'), 'Try again')) : null));
  }

  // Button busy state while a request runs
  async function busy(button, fn) {
    const original = Array.from(button.childNodes);
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    button.replaceChildren(el('span', { class: 'spinner' }), 'Please wait...');
    try { return await fn(); } finally {
      button.disabled = false;
      button.removeAttribute('aria-busy');
      button.replaceChildren(...original);
    }
  }

  // Shows server validation errors next to the matching form fields
  function showFieldErrors(form, err) {
    clearFieldErrors(form);
    const list = (err && err.data && err.data.errors) || [];
    list.forEach((e) => {
      const input = form.querySelector(`[name="${CSS.escape(e.path)}"]`);
      if (!input) return;
      input.setAttribute('aria-invalid', 'true');
      const field = input.closest('.field');
      if (field && !field.querySelector('.error-text')) field.append(el('span', { class: 'error-text' }, e.msg));
    });
    const first = form.querySelector('[aria-invalid="true"]');
    if (first) first.focus();
  }
  function clearFieldErrors(form) {
    $$('[aria-invalid]', form).forEach((i) => i.removeAttribute('aria-invalid'));
    $$('.error-text', form).forEach((e) => e.remove());
  }
  function formData(form) {
    const data = {};
    new FormData(form).forEach((v, k) => { if (!(v instanceof File)) data[k] = typeof v === 'string' ? v.trim() : v; });
    return data;
  }

  function field(labelText, input, { hint, full, required } = {}) {
    if (input.id === '') input.id = 'f_' + Math.random().toString(36).slice(2, 9);
    if (required) input.required = true;
    return el('div', { class: 'field' + (full ? ' full' : '') },
      el('label', { for: input.id, class: required ? 'req' : '' }, labelText), input,
      hint ? el('span', { class: 'hint' }, hint) : null);
  }
  function select(name, options, value, attrs) {
    const s = el('select', { name, ...(attrs || {}) });
    options.forEach((o) => {
      const opt = Array.isArray(o) ? new Option(o[1], o[0]) : new Option(o, o);
      s.append(opt);
    });
    if (value !== undefined && value !== null) s.value = String(value);
    return s;
  }

  function pager(container, { page, limit, total }, onPage) {
    const pages = Math.max(1, Math.ceil(total / limit));
    const from = total ? (page - 1) * limit + 1 : 0;
    const to = Math.min(total, page * limit);
    container.replaceChildren(
      el('span', { class: 'info' }, `Showing ${from}-${to} of ${total}`),
      el('div', { class: 'row' },
        el('button', { class: 'btn sm secondary', type: 'button', disabled: page <= 1, onclick: () => onPage(page - 1), 'aria-label': 'Previous page' }, icon('chevron-left'), 'Prev'),
        el('span', { class: 'small muted' }, `Page ${page} of ${pages}`),
        el('button', { class: 'btn sm secondary', type: 'button', disabled: page >= pages, onclick: () => onPage(page + 1), 'aria-label': 'Next page' }, 'Next', icon('chevron-right')))
    );
  }

  function debounce(fn, ms = 350) {
    let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  }

  /* ------------------------------ Layout ------------------------------ */
  const NAV = {
    resident: [
      ['Overview'],
      ['Dashboard', '/resident.html', 'layout-dashboard'],
      ['My Reports', '/reports.html', 'map-pin'],
      ['Segregation Logs', '/segregation.html', 'recycle'],
      ['Collection Schedule', '/schedules.html', 'truck'],
      ['Cleanup Events', '/cleanups.html', 'hand-heart'],
      ['Account'],
      ['Notifications', '/notifications.html', 'bell'],
      ['Profile', '/profile.html', 'user']
    ],
    collector: [
      ['Operations'],
      ['Dashboard', '/collector.html', 'layout-dashboard'],
      ['My Schedules', '/schedules.html', 'calendar-days'],
      ['Area Reports', '/manage-reports.html', 'map-pin'],
      ['Segregation Checks', '/segregation.html', 'recycle'],
      ['Cleanup Events', '/cleanups.html', 'hand-heart'],
      ['Account'],
      ['Notifications', '/notifications.html', 'bell'],
      ['Profile', '/profile.html', 'user']
    ],
    admin: [
      ['Government'],
      ['Analytics', '/dashboard.html', 'chart-column'],
      ['Dumping Reports', '/manage-reports.html', 'map-pin'],
      ['Segregation', '/segregation.html', 'recycle'],
      ['Collection'],
      ['Schedules', '/schedules.html', 'calendar-days'],
      ['Tracking', '/tracking.html', 'truck'],
      ['Cleanup Events', '/cleanups.html', 'hand-heart'],
      ['Management'],
      ['Users', '/users.html', 'users'],
      ['Barangays', '/barangays.html', 'building-2'],
      ['Notifications', '/notifications.html', 'bell'],
      ['Profile', '/profile.html', 'user']
    ]
  };
  const HOME = { resident: '/resident.html', collector: '/collector.html', admin: '/dashboard.html' };

  function buildShell(me, { title, subtitle }) {
    const content = $('main.content') || el('main', { class: 'content' });
    const path = location.pathname;
    const nav = el('nav', { class: 'nav', 'aria-label': 'Main navigation' });
    NAV[me.role].forEach(([text, href, ico]) => {
      if (!href) { nav.append(el('div', { class: 'nav-section' }, text)); return; }
      const a = el('a', { href, class: path === href ? 'active' : '' , 'aria-current': path === href ? 'page' : null }, icon(ico), el('span', null, text));
      if (href === '/notifications.html') a.append(el('span', { class: 'badge-count hidden', id: 'navUnread' }));
      nav.append(a);
    });

    const sidebar = el('aside', { class: 'sidebar', id: 'sidebar' },
      el('a', { class: 'brand', href: HOME[me.role] },
        el('span', { class: 'brand-mark' }, icon('leaf')),
        el('span', null, 'EcoSync', el('small', null, me.role + ' portal'))),
      nav,
      el('div', { class: 'sidebar-foot' },
        el('div', { class: 'user-chip' },
          el('span', { class: 'avatar' }, initials(me.full_name)),
          el('div', { class: 'who' }, el('strong', null, me.full_name), el('span', { class: 'role-pill' }, me.role)),
          el('button', { class: 'btn ghost icon-only', type: 'button', title: 'Log out', 'aria-label': 'Log out', onclick: () => logout() }, icon('log-out')))));

    const bellBtn = el('button', { class: 'btn secondary icon-only bell', type: 'button', 'aria-label': 'Notifications', 'aria-haspopup': 'true' }, icon('bell'));
    const bellWrap = el('div', { style: 'position:relative' }, bellBtn);
    bellBtn.addEventListener('click', () => toggleBell(bellWrap));

    const topbar = el('header', { class: 'topbar' },
      el('button', { class: 'btn secondary icon-only menu-btn', type: 'button', 'aria-label': 'Open menu', onclick: () => document.body.classList.toggle('nav-open') }, icon('menu')),
      el('div', { class: 'title' }, el('h1', null, title), subtitle ? el('p', null, subtitle) : null),
      el('div', { class: 'topbar-actions', id: 'topActions' }, bellWrap));

    const overlay = el('div', { class: 'overlay', onclick: () => document.body.classList.remove('nav-open') });
    const main = el('div', { class: 'main' }, topbar, content);
    document.body.replaceChildren(el('div', { class: 'app' }, sidebar, overlay, main));
    window.addEventListener('scroll', () => topbar.classList.toggle('scrolled', window.scrollY > 4), { passive: true });
    refreshUnread();
    return content;
  }

  async function refreshUnread() {
    try {
      const r = await api('/api/notifications/mine/unread-count');
      const n = r.unread;
      const bell = $('.bell');
      let dot = bell && $('.dot', bell);
      if (bell) {
        if (n > 0) { if (!dot) { dot = el('span', { class: 'dot' }); bell.append(dot); } dot.textContent = n > 99 ? '99+' : n; } else if (dot) dot.remove();
        bell.setAttribute('aria-label', `Notifications (${n} unread)`);
      }
      const navBadge = $('#navUnread');
      if (navBadge) { navBadge.textContent = n; navBadge.classList.toggle('hidden', n === 0); }
    } catch { /* ignore */ }
  }

  const NOTIF_ICONS = {
    report_status: 'map-pin', report_submitted: 'map-pin', schedule_alert: 'truck', schedule_assigned: 'calendar-days',
    collection_update: 'truck', cleanup_event: 'hand-heart', cleanup_reminder: 'clock', cleanup_registration: 'calendar-check',
    announcement: 'megaphone'
  };
  function notifItem(n, onOpen) {
    return el('div', { class: 'list-item' + (n.is_read ? '' : ' unread') },
      el('span', { class: 'li-icon' }, icon(NOTIF_ICONS[n.type] || 'bell')),
      el('div', { class: 'li-body' },
        el('div', { class: 'li-title' }, n.title),
        el('div', { class: 'li-text' }, n.message),
        el('div', { class: 'li-time' }, timeAgo(n.created_at))),
      onOpen ? el('button', { class: 'btn ghost sm', type: 'button', onclick: () => onOpen(n) }, 'Open') : null);
  }

  async function toggleBell(wrap) {
    const existing = $('.dropdown', wrap);
    if (existing) { existing.remove(); return; }
    const list = el('div', { class: 'list' }, loading());
    const dd = el('div', { class: 'dropdown', role: 'menu' },
      el('header', null, el('strong', null, 'Notifications'),
        el('button', { class: 'btn ghost sm', type: 'button', onclick: async () => { await api('/api/notifications/read-all', { method: 'PATCH' }); dd.remove(); refreshUnread(); toast('All notifications marked as read'); } }, 'Mark all read')),
      list,
      el('footer', null, el('a', { href: '/notifications.html' }, 'View all notifications')));
    wrap.append(dd);
    const close = (e) => { if (!wrap.contains(e.target)) { dd.remove(); document.removeEventListener('click', close); } };
    setTimeout(() => document.addEventListener('click', close), 0);
    try {
      const r = await api('/api/notifications/mine?limit=6');
      list.replaceChildren(...(r.items.length ? r.items.map((n) => notifItem(n, openNotification)) : [emptyState('All caught up', 'No notifications yet.', 'bell')]));
    } catch (err) { list.replaceChildren(errorState(err)); }
  }

  async function openNotification(n) {
    if (!n.is_read) { try { await api(`/api/notifications/${n.id}/read`, { method: 'PATCH' }); } catch { /* ignore */ } }
    if (n.link && n.link.startsWith('/')) location.href = n.link; else refreshUnread();
  }

  /**
   * Call at the top of every private page.
   * Checks the token with the server, enforces the allowed roles and draws the layout.
   */
  async function init({ roles, title, subtitle }) {
    if (!session.token) { logout(); return new Promise(() => {}); }
    let me;
    try {
      me = await api('/api/auth/me');
    } catch (err) {
      if (err.status !== 401) {
        document.body.replaceChildren(el('div', { class: 'content' }, errorState(err, () => location.reload())));
      }
      return new Promise(() => {});
    }
    session.save(session.token, me);
    if (roles && !roles.includes(me.role)) { location.href = HOME[me.role]; return new Promise(() => {}); }
    const t = typeof title === 'function' ? title(me) : title;
    const s = typeof subtitle === 'function' ? subtitle(me) : subtitle;
    document.title = `${t} - EcoSync`;
    const content = buildShell(me, { title: t, subtitle: s });
    return { me, content, actions: $('#topActions') };
  }

  /* ------------------------------ Shared data ------------------------------ */
  let barangayCache = null;
  async function barangays() {
    if (!barangayCache) barangayCache = await api('/api/barangays');
    return barangayCache;
  }
  let configCache = null;
  async function config() {
    if (!configCache) configCache = await api('/api/config');
    return configCache;
  }

  window.Eco = {
    el, append, $, $$, icon, api, qs, session, logout, init, HOME,
    fmtDate, fmtDateTime, fmtTime, timeAgo, label, num, todayStr, initials,
    badge, toast, modal, confirmDialog, loading, emptyState, errorState, busy,
    showFieldErrors, clearFieldErrors, formData, field, select, pager, debounce,
    barangays, config, refreshUnread, notifItem, openNotification, ApiError
  };
})();
