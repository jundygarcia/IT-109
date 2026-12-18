const pool = require('../config/db');

/*
 * Environmental performance analytics (Jundy Tautjo - government side)
 * Every number here is calculated live from PostgreSQL. Nothing is hardcoded.
 *
 * Optional filters: ?barangay_id=&from=YYYY-MM-DD&to=YYYY-MM-DD
 */

function filters(q, alias, dateCol, values) {
  const parts = [];
  if (q.barangay_id) { values.push(q.barangay_id); parts.push(`${alias}.barangay_id = $${values.length}`); }
  if (q.from) { values.push(q.from); parts.push(`${alias}.${dateCol} >= $${values.length}::date`); }
  if (q.to) { values.push(q.to); parts.push(`${alias}.${dateCol} < ($${values.length}::date + 1)`); }
  return parts;
}
const where = (parts) => (parts.length ? 'WHERE ' + parts.join(' AND ') : '');
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);

exports.summary = async (req, res) => {
  const q = req.query;

  const rv = []; const rWhere = where(filters(q, 'r', 'created_at', rv));
  const sv = []; const sWhere = where(filters(q, 's', 'log_date', sv));
  const tv = []; const tWhere = where(filters(q, 'cs', 'collection_date', tv).map((p) => p.replace('cs.collection_date', 'ct.collection_date')));
  const ev = []; const eWhere = where(filters(q, 'ce', 'event_date', ev));
  // reports per barangay: keep barangays with 0 reports, so date filters go in the JOIN
  const bv = []; const joinParts = [];
  if (q.from) { bv.push(q.from); joinParts.push(`r.created_at >= $${bv.length}::date`); }
  if (q.to) { bv.push(q.to); joinParts.push(`r.created_at < ($${bv.length}::date + 1)`); }
  const bJoin = joinParts.length ? 'AND ' + joinParts.join(' AND ') : '';
  let bWhere = '';
  if (q.barangay_id) { bv.push(q.barangay_id); bWhere = `WHERE b.id = $${bv.length}`; }

  const [
    totals, byRole, residentsByBarangay, reportStatus, reportsByBarangay, hotspots,
    collection, collectionByBarangay, segregation, segregationByBarangay,
    cleanup, trendsReports, trendsCollections, trendsSegregation, deliveries
  ] = await Promise.all([
    pool.query(
      `SELECT COUNT(*)::int AS total_users,
              COUNT(*) FILTER (WHERE is_active)::int AS active_users,
              (SELECT COUNT(*)::int FROM barangays) AS total_barangays
       FROM users`
    ),
    pool.query(`SELECT role, COUNT(*)::int AS total FROM users WHERE is_active = TRUE GROUP BY role ORDER BY role`),
    pool.query(
      `SELECT b.id, b.name, COUNT(u.id)::int AS residents
       FROM barangays b LEFT JOIN users u ON u.barangay_id = b.id AND u.role = 'resident' AND u.is_active = TRUE
       GROUP BY b.id, b.name ORDER BY b.name`
    ),
    pool.query(`SELECT r.status, COUNT(*)::int AS total FROM dumping_reports r ${rWhere} GROUP BY r.status`, rv),
    pool.query(
      `SELECT b.id, b.name,
              COUNT(r.id)::int AS total,
              COUNT(r.id) FILTER (WHERE r.status IN ('pending','under_review','in_progress'))::int AS open,
              COUNT(r.id) FILTER (WHERE r.status = 'resolved')::int AS resolved
       FROM barangays b LEFT JOIN dumping_reports r ON r.barangay_id = b.id ${bJoin}
       ${bWhere}
       GROUP BY b.id, b.name ORDER BY total DESC, b.name`,
      bv
    ),
    // Hotspots: reports grouped into ~110 m grid cells (3 decimal places)
    pool.query(
      `SELECT ROUND(AVG(r.latitude)::numeric, 6)::float AS lat, ROUND(AVG(r.longitude)::numeric, 6)::float AS lng,
              COUNT(*)::int AS reports,
              COUNT(*) FILTER (WHERE r.status <> 'resolved' AND r.status <> 'rejected')::int AS open_reports,
              MIN(b.name) AS barangay_name, MAX(r.created_at) AS last_reported
       FROM dumping_reports r JOIN barangays b ON b.id = r.barangay_id ${rWhere}
       GROUP BY ROUND(r.latitude, 3), ROUND(r.longitude, 3)
       ORDER BY reports DESC, last_reported DESC LIMIT 25`,
      rv
    ),
    pool.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE ct.status = 'pending')::int AS pending,
              COUNT(*) FILTER (WHERE ct.status = 'ongoing')::int AS ongoing,
              COUNT(*) FILTER (WHERE ct.status = 'collected')::int AS collected
       FROM collection_tracking ct JOIN collection_schedules cs ON cs.id = ct.schedule_id ${tWhere}`,
      tv
    ),
    pool.query(
      `SELECT b.name, COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE ct.status = 'collected')::int AS collected
       FROM collection_tracking ct JOIN collection_schedules cs ON cs.id = ct.schedule_id
       JOIN barangays b ON b.id = cs.barangay_id ${tWhere}
       GROUP BY b.name ORDER BY b.name`,
      tv
    ),
    pool.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE s.compliance_status = 'compliant')::int AS compliant,
              COUNT(*) FILTER (WHERE s.compliance_status = 'partially_compliant')::int AS partially_compliant,
              COUNT(*) FILTER (WHERE s.compliance_status = 'non_compliant')::int AS non_compliant,
              COALESCE(SUM(s.biodegradable_kg),0)::float AS biodegradable_kg,
              COALESCE(SUM(s.recyclable_kg),0)::float AS recyclable_kg,
              COALESCE(SUM(s.residual_kg),0)::float AS residual_kg,
              COALESCE(SUM(s.special_kg),0)::float AS special_kg
       FROM segregation_logs s ${sWhere}`,
      sv
    ),
    pool.query(
      `SELECT b.name, COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE s.compliance_status = 'compliant')::int AS compliant
       FROM segregation_logs s JOIN barangays b ON b.id = s.barangay_id ${sWhere}
       GROUP BY b.name ORDER BY b.name`,
      sv
    ),
    pool.query(
      `SELECT COUNT(DISTINCT ce.id)::int AS events,
              COUNT(DISTINCT ce.id) FILTER (WHERE ce.status = 'scheduled')::int AS scheduled,
              COUNT(DISTINCT ce.id) FILTER (WHERE ce.status = 'completed')::int AS completed,
              COUNT(DISTINCT ce.id) FILTER (WHERE ce.status = 'cancelled')::int AS cancelled,
              COUNT(su.id) FILTER (WHERE su.status IN ('registered','attended'))::int AS registrations,
              COUNT(su.id) FILTER (WHERE su.status = 'attended')::int AS attended,
              COUNT(su.id) FILTER (WHERE ce.status = 'completed' AND su.status IN ('registered','attended'))::int AS completed_registrations
       FROM cleanup_events ce LEFT JOIN cleanup_signups su ON su.event_id = ce.id ${eWhere}`,
      ev
    ),
    // Environmental performance trends: last 6 months
    pool.query(
      `WITH months AS (
         SELECT generate_series(date_trunc('month', CURRENT_DATE) - INTERVAL '5 months',
                                date_trunc('month', CURRENT_DATE), INTERVAL '1 month') AS m)
       SELECT to_char(m, 'Mon YYYY') AS month,
              (SELECT COUNT(*)::int FROM dumping_reports r WHERE date_trunc('month', r.created_at) = m
                 ${q.barangay_id ? 'AND r.barangay_id = $1' : ''}) AS reports_submitted,
              (SELECT COUNT(*)::int FROM dumping_reports r WHERE date_trunc('month', r.resolved_at) = m
                 ${q.barangay_id ? 'AND r.barangay_id = $1' : ''}) AS reports_resolved
       FROM months ORDER BY m`,
      q.barangay_id ? [q.barangay_id] : []
    ),
    pool.query(
      `WITH months AS (
         SELECT generate_series(date_trunc('month', CURRENT_DATE) - INTERVAL '5 months',
                                date_trunc('month', CURRENT_DATE), INTERVAL '1 month') AS m)
       SELECT to_char(m, 'Mon YYYY') AS month,
              COUNT(ct.id)::int AS collections,
              COUNT(ct.id) FILTER (WHERE ct.status = 'collected')::int AS collected
       FROM months LEFT JOIN collection_tracking ct ON date_trunc('month', ct.collection_date) = m
         ${q.barangay_id ? 'AND ct.schedule_id IN (SELECT id FROM collection_schedules WHERE barangay_id = $1)' : ''}
       GROUP BY m ORDER BY m`,
      q.barangay_id ? [q.barangay_id] : []
    ),
    pool.query(
      `WITH months AS (
         SELECT generate_series(date_trunc('month', CURRENT_DATE) - INTERVAL '5 months',
                                date_trunc('month', CURRENT_DATE), INTERVAL '1 month') AS m)
       SELECT to_char(m, 'Mon YYYY') AS month,
              COUNT(s.id)::int AS logs,
              COUNT(s.id) FILTER (WHERE s.compliance_status = 'compliant')::int AS compliant
       FROM months LEFT JOIN segregation_logs s ON date_trunc('month', s.log_date) = m
         ${q.barangay_id ? 'AND s.barangay_id = $1' : ''}
       GROUP BY m ORDER BY m`,
      q.barangay_id ? [q.barangay_id] : []
    ),
    pool.query(`SELECT status, COUNT(*)::int AS total FROM notification_logs GROUP BY status`)
  ]);

  const statusMap = Object.fromEntries(reportStatus.rows.map((r) => [r.status, r.total]));
  const totalReports = reportStatus.rows.reduce((a, r) => a + r.total, 0);
  const c = collection.rows[0];
  const s = segregation.rows[0];
  const cl = cleanup.rows[0];

  res.json({
    filters: { barangay_id: q.barangay_id || null, from: q.from || null, to: q.to || null },
    totals: totals.rows[0],
    users_by_role: byRole.rows,
    residents_by_barangay: residentsByBarangay.rows,
    reports: {
      total: totalReports,
      pending: statusMap.pending || 0,
      under_review: statusMap.under_review || 0,
      in_progress: statusMap.in_progress || 0,
      resolved: statusMap.resolved || 0,
      rejected: statusMap.rejected || 0,
      open: (statusMap.pending || 0) + (statusMap.under_review || 0) + (statusMap.in_progress || 0),
      resolution_rate: pct(statusMap.resolved || 0, totalReports)
    },
    reports_by_barangay: reportsByBarangay.rows,
    hotspots: hotspots.rows,
    collection: { ...c, completion_rate: pct(c.collected, c.total) },
    collection_by_barangay: collectionByBarangay.rows.map((r) => ({ ...r, completion_rate: pct(r.collected, r.total) })),
    segregation: { ...s, compliance_rate: pct(s.compliant, s.total) },
    segregation_by_barangay: segregationByBarangay.rows.map((r) => ({ ...r, compliance_rate: pct(r.compliant, r.total) })),
    cleanup: { ...cl, attendance_rate: pct(cl.attended, cl.completed_registrations) },
    trends: trendsReports.rows.map((r, i) => ({
      month: r.month,
      reports_submitted: r.reports_submitted,
      reports_resolved: r.reports_resolved,
      collections: trendsCollections.rows[i].collections,
      collection_completion_rate: pct(trendsCollections.rows[i].collected, trendsCollections.rows[i].collections),
      segregation_logs: trendsSegregation.rows[i].logs,
      compliance_rate: pct(trendsSegregation.rows[i].compliant, trendsSegregation.rows[i].logs)
    })),
    notification_delivery: deliveries.rows,
    generated_at: new Date().toISOString()
  });
};
