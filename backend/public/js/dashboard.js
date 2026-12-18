/* Government / admin analytics dashboard (Jundy Tautjo)
   Every number comes from GET /api/analytics/summary (live PostgreSQL queries). */
(async function () {
  const E = window.Eco;
  const { el, icon, api } = E;
  const ctx = await E.init({ roles: ['admin'], title: 'Environmental Analytics', subtitle: 'Live performance of waste management across all barangays' });
  const { content, actions } = ctx;
  const list = await E.barangays();

  // Chart colours: categorical slots in fixed order (validated reference palette), one hue for magnitude
  const SERIES_1 = '#257de0';
  const SERIES_2 = '#f47230';
  const MAGNITUDE = '#15803d';
  const TEXT = '#4d5953';
  const GRID = '#eef1ef';
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  Chart.defaults.color = TEXT;
  Chart.defaults.plugins.legend.labels.usePointStyle = true;
  Chart.defaults.plugins.legend.labels.boxWidth = 8;

  const brgySel = E.select('barangay_id', [['', 'All barangays'], ...list.map((b) => [b.id, b.name])], '', { 'aria-label': 'Barangay' });
  const from = el('input', { type: 'date', 'aria-label': 'From date' });
  const to = el('input', { type: 'date', 'aria-label': 'To date' });
  const refresh = el('button', { class: 'btn secondary', type: 'button' }, icon('refresh-cw'), 'Refresh');
  actions.prepend(refresh);
  const body = el('div', null, E.loading('Calculating analytics...'));
  content.replaceChildren(
    el('div', { class: 'card', style: 'padding:14px 18px' }, el('div', { class: 'toolbar', style: 'margin:0' },
      el('span', { class: 'label' }, icon('filter'), ' Filters'), brgySel, el('span', { class: 'small muted' }, 'from'), from, el('span', { class: 'small muted' }, 'to'), to,
      el('button', { class: 'btn ghost sm', type: 'button', onclick: () => { brgySel.value = ''; from.value = ''; to.value = ''; load(); } }, 'Clear'),
      el('span', { class: 'small muted', id: 'updated', style: 'margin-left:auto' }))),
    el('div', { class: 'mt' }, body));
  [brgySel, from, to].forEach((x) => x.addEventListener('change', load));
  refresh.addEventListener('click', load);

  const charts = [];
  let hotMap = null;

  const kpi = (ic, color, lbl, value, sub, bar) => el('div', { class: 'card' }, el('div', { class: 'kpi' },
    el('span', { class: 'kpi-icon ' + color }, icon(ic, 'icon-lg')),
    el('div', { style: 'flex:1;min-width:0' }, el('div', { class: 'label' }, lbl), el('div', { class: 'value' }, value), el('div', { class: 'sub' }, sub),
      bar !== undefined ? el('div', { class: 'bar mt-sm', role: 'img', 'aria-label': `${bar}%` }, el('span', { style: `width:${bar}%` })) : null)));

  const section = (title, sub, ...children) => el('section', { class: 'card' },
    el('div', { class: 'card-head' }, el('div', null, el('h2', null, title), sub ? el('p', null, sub) : null)), ...children);
  const canvasBox = (label, cls) => { const c = el('canvas', { role: 'img', 'aria-label': label }); return [el('div', { class: 'chart-box ' + (cls || '') }, c), c]; };

  function baseOptions(extra) {
    return Object.assign({
      responsive: true, maintainAspectRatio: false, animation: { duration: 500 },
      interaction: { mode: 'index', intersect: false },
      plugins: { legend: { position: 'top', align: 'start' }, tooltip: { padding: 10, cornerRadius: 8 } },
      scales: {
        x: { grid: { display: false }, border: { color: GRID } },
        y: { beginAtZero: true, grid: { color: GRID }, border: { display: false }, ticks: { precision: 0 } }
      }
    }, extra || {});
  }

  async function load() {
    charts.splice(0).forEach((c) => c.destroy());
    if (hotMap) { hotMap.remove(); hotMap = null; }
    body.replaceChildren(E.loading('Calculating analytics...'));
    let d;
    try {
      d = await api('/api/analytics/summary' + E.qs({ barangay_id: brgySel.value, from: from.value, to: to.value }));
    } catch (err) { body.replaceChildren(E.errorState(err, load)); return; }
    document.getElementById('updated').textContent = 'Updated ' + new Date(d.generated_at).toLocaleTimeString();

    const roles = Object.fromEntries(d.users_by_role.map((r) => [r.role, r.total]));
    const [stBox, stCanvas] = canvasBox('Bar chart of reports by status');
    const [rbBox, rbCanvas] = canvasBox('Bar chart of open and resolved reports per barangay');
    const [trBox, trCanvas] = canvasBox('Line chart of reports submitted and resolved per month');
    const [rtBox, rtCanvas] = canvasBox('Line chart of collection completion and segregation compliance rates per month');
    const [ccBox, ccCanvas] = canvasBox('Bar chart of collection completion rate per barangay', 'short');
    const [sgBox, sgCanvas] = canvasBox('Bar chart of segregation compliance rate per barangay', 'short');
    const mapEl = el('div', { class: 'map' });
    const s = d.segregation;
    const totalKg = s.biodegradable_kg + s.recyclable_kg + s.residual_kg + s.special_kg;

    body.replaceChildren(
      el('div', { class: 'grid grid-4' },
        kpi('users', 'blue', 'Registered users', E.num(d.totals.total_users), `${d.totals.active_users} active · ${roles.resident || 0} residents · ${roles.collector || 0} collectors`),
        kpi('building-2', 'violet', 'Barangays', E.num(d.totals.total_barangays), 'Served by EcoSync'),
        kpi('map-pin', 'amber', 'Dumping reports', E.num(d.reports.total), `${d.reports.open} open · ${d.reports.resolved} resolved`),
        kpi('circle-check', '', 'Report resolution rate', d.reports.resolution_rate + '%', 'Resolved out of all reports', d.reports.resolution_rate)),
      el('div', { class: 'grid grid-4 mt' },
        kpi('truck', 'blue', 'Collection completion', d.collection.completion_rate + '%', `${d.collection.collected} collected · ${d.collection.pending} pending · ${d.collection.ongoing} ongoing`, d.collection.completion_rate),
        kpi('recycle', '', 'Segregation compliance', d.segregation.compliance_rate + '%', `${s.compliant} of ${s.total} logs compliant`, d.segregation.compliance_rate),
        kpi('scale', 'amber', 'Waste recorded', E.num(totalKg, 0) + ' kg', totalKg ? `${Math.round((s.biodegradable_kg + s.recyclable_kg) / totalKg * 100)}% biodegradable or recyclable` : 'No segregation logs yet'),
        kpi('hand-heart', 'violet', 'Cleanup participation', E.num(d.cleanup.registrations), `${d.cleanup.events} events · ${d.cleanup.attended} attended (${d.cleanup.attendance_rate}% of completed-event sign-ups)`)),
      el('div', { class: 'grid grid-3 mt' },
        el('div', { class: 'span-2' }, section('Illegal dumping hotspots', 'Reports grouped within about 100 m. Bigger circle = more reports. Red = still has open reports.', mapEl)),
        section('Top hotspots', 'Locations with the most reports', hotspotTable(d.hotspots))),
      el('div', { class: 'grid grid-2 mt' },
        section('Reports by status', 'Where every report is in the review process', stBox),
        section('Reports per barangay', 'Open versus resolved reports', rbBox)),
      el('div', { class: 'grid grid-2 mt' },
        section('Environmental performance trend', 'Reports submitted and resolved, last 6 months', trBox),
        section('Service quality trend', 'Collection completion and segregation compliance (%), last 6 months', rtBox)),
      el('div', { class: 'grid grid-2 mt' },
        section('Collection completion rate by barangay', 'Collected out of all scheduled collections', ccBox),
        section('Segregation compliance by barangay', 'Compliant logs out of all logs', sgBox)),
      section('Barangay summary table', 'All numbers in one table', barangayTable(d)));
    body.lastChild.classList.add('mt');

    const order = ['pending', 'under_review', 'in_progress', 'resolved', 'rejected'];
    charts.push(new Chart(stCanvas, {
      type: 'bar',
      data: { labels: order.map(E.label), datasets: [{ label: 'Reports', data: order.map((k) => d.reports[k]), backgroundColor: MAGNITUDE, borderRadius: 4, maxBarThickness: 26 }] },
      options: baseOptions({ indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true, grid: { color: GRID }, ticks: { precision: 0 } }, y: { grid: { display: false } } } })
    }));
    charts.push(new Chart(rbCanvas, {
      type: 'bar',
      data: {
        labels: d.reports_by_barangay.map((b) => b.name),
        datasets: [
          { label: 'Open', data: d.reports_by_barangay.map((b) => b.open), backgroundColor: SERIES_2, borderRadius: 4, maxBarThickness: 22 },
          { label: 'Resolved', data: d.reports_by_barangay.map((b) => b.resolved), backgroundColor: SERIES_1, borderRadius: 4, maxBarThickness: 22 }
        ]
      },
      options: baseOptions()
    }));
    const line = (label, data, color) => ({ label, data, borderColor: color, backgroundColor: color, borderWidth: 2, pointRadius: 4, pointHoverRadius: 6, tension: 0.3 });
    charts.push(new Chart(trCanvas, {
      type: 'line',
      data: { labels: d.trends.map((t) => t.month), datasets: [line('Reports submitted', d.trends.map((t) => t.reports_submitted), SERIES_2), line('Reports resolved', d.trends.map((t) => t.reports_resolved), SERIES_1)] },
      options: baseOptions()
    }));
    charts.push(new Chart(rtCanvas, {
      type: 'line',
      data: { labels: d.trends.map((t) => t.month), datasets: [line('Collection completion %', d.trends.map((t) => t.collections ? t.collection_completion_rate : null), SERIES_1), line('Segregation compliance %', d.trends.map((t) => t.segregation_logs ? t.compliance_rate : null), SERIES_2)] },
      options: baseOptions({ scales: { x: { grid: { display: false } }, y: { min: 0, max: 100, grid: { color: GRID }, ticks: { callback: (v) => v + '%' } } } })
    }));
    const pctBar = (canvas, rows, labelText) => charts.push(new Chart(canvas, {
      type: 'bar',
      data: { labels: rows.map((r) => r.name), datasets: [{ label: labelText, data: rows.map((r) => r.completion_rate ?? r.compliance_rate), backgroundColor: MAGNITUDE, borderRadius: 4, maxBarThickness: 26 }] },
      options: baseOptions({ indexAxis: 'y', plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${c.parsed.x}% (${rows[c.dataIndex].collected ?? rows[c.dataIndex].compliant} of ${rows[c.dataIndex].total})` } } },
        scales: { x: { min: 0, max: 100, grid: { color: GRID }, ticks: { callback: (v) => v + '%' } }, y: { grid: { display: false } } } })
    }));
    pctBar(ccCanvas, d.collection_by_barangay, 'Completion rate');
    pctBar(sgCanvas, d.segregation_by_barangay, 'Compliance rate');

    // Hotspot map
    hotMap = await EcoMap.createMap(mapEl);
    const pts = [];
    d.hotspots.forEach((h) => {
      const open = h.open_reports > 0;
      L.circleMarker([h.lat, h.lng], {
        radius: 8 + Math.min(18, h.reports * 4), weight: 2, color: '#ffffff',
        fillColor: open ? '#dc2626' : '#16a34a', fillOpacity: 0.75
      }).bindPopup(() => el('div', null, el('strong', null, h.barangay_name), el('br'), `${h.reports} report(s), ${h.open_reports} open`, el('br'),
        el('span', { class: 'small muted' }, 'Last report ' + E.fmtDate(h.last_reported)))).addTo(hotMap);
      pts.push([h.lat, h.lng]);
    });
    if (pts.length) hotMap.fitBounds(pts, { padding: [40, 40], maxZoom: 16 });
  }

  function hotspotTable(rows) {
    if (!rows.length) return E.emptyState('No reports yet', null, 'map-pin');
    return el('div', { class: 'table-wrap' }, el('table', null,
      el('thead', null, el('tr', null, el('th', null, '#'), el('th', null, 'Barangay'), el('th', { class: 'num' }, 'Reports'), el('th', { class: 'num' }, 'Open'))),
      el('tbody', null, rows.slice(0, 8).map((h, i) => el('tr', null, el('td', null, i + 1),
        el('td', null, el('div', { class: 'cell-title' }, h.barangay_name), el('div', { class: 'cell-sub coords' }, `${h.lat.toFixed(4)}, ${h.lng.toFixed(4)}`)),
        el('td', { class: 'num' }, h.reports), el('td', { class: 'num' }, h.open_reports ? E.badge('pending', String(h.open_reports)) : '0'))))));
  }

  function barangayTable(d) {
    const by = (arr, name) => arr.find((x) => x.name === name) || {};
    const rows = d.reports_by_barangay;
    return el('div', { class: 'table-wrap' }, el('table', null,
      el('thead', null, el('tr', null, el('th', null, 'Barangay'), el('th', { class: 'num' }, 'Residents'), el('th', { class: 'num' }, 'Reports'), el('th', { class: 'num' }, 'Open'), el('th', { class: 'num' }, 'Resolved'),
        el('th', { class: 'num' }, 'Collection rate'), el('th', { class: 'num' }, 'Compliance rate'))),
      el('tbody', null, rows.map((b) => {
        const res = by(d.residents_by_barangay, b.name); const col = by(d.collection_by_barangay, b.name); const seg = by(d.segregation_by_barangay, b.name);
        return el('tr', null, el('td', { class: 'cell-title' }, b.name), el('td', { class: 'num' }, res.residents ?? 0), el('td', { class: 'num' }, b.total), el('td', { class: 'num' }, b.open), el('td', { class: 'num' }, b.resolved),
          el('td', { class: 'num' }, col.total ? col.completion_rate + '%' : '-'), el('td', { class: 'num' }, seg.total ? seg.compliance_rate + '%' : '-'));
      }))));
  }

  load();
})();
