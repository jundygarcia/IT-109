const pool = require('../config/db');
const { REPORT_TRANSITIONS } = require('../config/constants');
const { getPaging, likePattern } = require('../utils/pagination');
const { removeFile } = require('../middleware/upload');
const { notifyUsers, notifyRole, safeNotify } = require('../services/notificationService');

/*
 * Illegal dumping reports (Ivan Revilla)
 * Residents create and manage their own reports. Admins review them and
 * change the status. Every status change is saved in report_status_history
 * and the resident gets a notification.
 */

const SELECT = `
  SELECT r.id, r.resident_id, r.barangay_id, r.title, r.description, r.latitude, r.longitude,
         r.address, r.photo_path, r.status, r.admin_remarks, r.resolved_at, r.created_at, r.updated_at,
         b.name AS barangay_name, u.full_name AS resident_name
  FROM dumping_reports r
  JOIN barangays b ON b.id = r.barangay_id
  JOIN users u ON u.id = r.resident_id`;

const photoUrl = (row) => ({ ...row, photo_url: row.photo_path ? `/uploads/reports/${row.photo_path}` : null });

// Collectors can see reports in barangays they serve
async function collectorBarangays(userId) {
  const r = await pool.query(
    'SELECT DISTINCT barangay_id FROM collection_schedules WHERE assigned_collector_id = $1', [userId]
  );
  return r.rows.map((x) => x.barangay_id);
}

async function canView(user, report) {
  if (user.role === 'admin') return true;
  if (user.role === 'resident') return report.resident_id === user.id;
  if (user.role === 'collector') return (await collectorBarangays(user.id)).includes(report.barangay_id);
  return false;
}

// GET /api/reports?status=&barangay_id=&search=&from=&to=&page=&limit=
exports.list = async (req, res) => {
  const { status, barangay_id, search, from, to } = req.query;
  const { page, limit, offset } = getPaging(req.query);
  const where = [];
  const values = [];

  if (req.user.role === 'resident') {
    values.push(req.user.id); where.push(`r.resident_id = $${values.length}`);
  } else if (req.user.role === 'collector') {
    values.push(await collectorBarangays(req.user.id)); where.push(`r.barangay_id = ANY($${values.length}::int[])`);
  }
  if (status) { values.push(status); where.push(`r.status = $${values.length}`); }
  if (barangay_id) { values.push(barangay_id); where.push(`r.barangay_id = $${values.length}`); }
  if (from) { values.push(from); where.push(`r.created_at >= $${values.length}::date`); }
  if (to) { values.push(to); where.push(`r.created_at < ($${values.length}::date + 1)`); }
  if (search) {
    values.push(likePattern(search));
    where.push(`(r.title ILIKE $${values.length} OR r.description ILIKE $${values.length} OR r.address ILIKE $${values.length})`);
  }
  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';

  const total = await pool.query(`SELECT COUNT(*)::int AS n FROM dumping_reports r ${whereSql}`, values);
  values.push(limit, offset);
  const rows = await pool.query(
    `${SELECT} ${whereSql} ORDER BY r.created_at DESC, r.id DESC LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values
  );
  res.json({ items: rows.rows.map(photoUrl), total: total.rows[0].n, page, limit });
};

// GET /api/reports/map - markers for the community map.
// Every logged-in user can see WHERE problems are, but not WHO reported them.
exports.mapMarkers = async (req, res) => {
  const { status, barangay_id } = req.query;
  const values = [];
  const where = [];
  if (status) { values.push(status); where.push(`r.status = $${values.length}`); }
  if (barangay_id) { values.push(barangay_id); where.push(`r.barangay_id = $${values.length}`); }
  const rows = await pool.query(
    `SELECT r.id, r.title, r.status, r.latitude, r.longitude, r.created_at, b.name AS barangay_name,
            (r.resident_id = $${values.length + 1}) AS is_mine
     FROM dumping_reports r JOIN barangays b ON b.id = r.barangay_id
     ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
     ORDER BY r.created_at DESC LIMIT 1000`,
    [...values, req.user.id]
  );
  res.json(rows.rows);
};

exports.getOne = async (req, res) => {
  const r = await pool.query(`${SELECT} WHERE r.id = $1`, [req.params.id]);
  const report = r.rows[0];
  if (!report) return res.status(404).json({ message: 'Report not found' });
  if (!(await canView(req.user, report))) return res.status(403).json({ message: 'Access denied' });

  const history = await pool.query(
    `SELECT h.id, h.old_status, h.new_status, h.remarks, h.changed_at, u.full_name AS changed_by_name, u.role AS changed_by_role
     FROM report_status_history h LEFT JOIN users u ON u.id = h.changed_by
     WHERE h.report_id = $1 ORDER BY h.changed_at, h.id`,
    [report.id]
  );
  res.json({ ...photoUrl(report), history: history.rows });
};

// POST /api/reports  (multipart/form-data with optional "photo")
exports.create = async (req, res) => {
  const { title, description, latitude, longitude, address } = req.body;
  const barangayId = req.body.barangay_id || req.user.barangay_id;
  if (!barangayId) {
    if (req.file) removeFile(req.file.filename);
    return res.status(400).json({ message: 'Please select a barangay' });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const ins = await client.query(
      `INSERT INTO dumping_reports
         (resident_id, barangay_id, title, description, latitude, longitude, address, photo_path)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [req.user.id, barangayId, title, description, latitude, longitude, address || null,
        req.file ? req.file.filename : null]
    );
    await client.query(
      `INSERT INTO report_status_history (report_id, old_status, new_status, changed_by, remarks)
       VALUES ($1, NULL, 'pending', $2, 'Report submitted')`,
      [ins.rows[0].id, req.user.id]
    );
    await client.query('COMMIT');

    const full = await pool.query(`${SELECT} WHERE r.id = $1`, [ins.rows[0].id]);
    const report = photoUrl(full.rows[0]);
    await safeNotify(notifyRole('admin', {
      type: 'report_submitted',
      title: 'New illegal dumping report',
      message: `"${report.title}" was reported in ${report.barangay_name}.`,
      link: `/manage-reports.html?id=${report.id}`,
      email: false
    }));
    res.status(201).json({ message: 'Report submitted successfully', report });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (req.file) removeFile(req.file.filename);
    if (err.code === '23503') return res.status(400).json({ message: 'Invalid barangay_id' });
    throw err;
  } finally {
    client.release();
  }
};

// PUT /api/reports/:id - the owner can edit while the report is still pending
exports.update = async (req, res) => {
  const cur = await pool.query('SELECT * FROM dumping_reports WHERE id = $1', [req.params.id]);
  const report = cur.rows[0];
  const cleanup = () => { if (req.file) removeFile(req.file.filename); };
  if (!report) { cleanup(); return res.status(404).json({ message: 'Report not found' }); }
  if (report.resident_id !== req.user.id) { cleanup(); return res.status(403).json({ message: 'You can only edit your own reports' }); }
  if (report.status !== 'pending') {
    cleanup();
    return res.status(409).json({ message: 'This report is already being reviewed and can no longer be edited' });
  }

  const b = req.body;
  try {
    const upd = await pool.query(
      `UPDATE dumping_reports SET
         title = COALESCE($1, title), description = COALESCE($2, description),
         latitude = COALESCE($3, latitude), longitude = COALESCE($4, longitude),
         address = COALESCE($5, address), barangay_id = COALESCE($6, barangay_id),
         photo_path = COALESCE($7, photo_path)
       WHERE id = $8 RETURNING id`,
      [b.title ?? null, b.description ?? null, b.latitude ?? null, b.longitude ?? null,
        b.address ?? null, b.barangay_id ?? null, req.file ? req.file.filename : null, report.id]
    );
    if (req.file && report.photo_path) removeFile(report.photo_path);
    const full = await pool.query(`${SELECT} WHERE r.id = $1`, [upd.rows[0].id]);
    res.json({ message: 'Report updated successfully', report: photoUrl(full.rows[0]) });
  } catch (err) {
    cleanup();
    if (err.code === '23503') return res.status(400).json({ message: 'Invalid barangay_id' });
    throw err;
  }
};

// DELETE /api/reports/:id - owner while pending, or admin at any time
exports.remove = async (req, res) => {
  const cur = await pool.query('SELECT id, resident_id, status, photo_path FROM dumping_reports WHERE id = $1', [req.params.id]);
  const report = cur.rows[0];
  if (!report) return res.status(404).json({ message: 'Report not found' });
  if (req.user.role !== 'admin') {
    if (report.resident_id !== req.user.id) return res.status(403).json({ message: 'You can only delete your own reports' });
    if (report.status !== 'pending') {
      return res.status(409).json({ message: 'Only pending reports can be deleted' });
    }
  }
  await pool.query('DELETE FROM dumping_reports WHERE id = $1', [report.id]);
  removeFile(report.photo_path);
  res.json({ message: 'Report deleted' });
};

// PATCH /api/reports/:id/status  (admin)
exports.updateStatus = async (req, res) => {
  const { status, remarks } = req.body;
  const client = await pool.connect();
  let report;
  try {
    await client.query('BEGIN');
    const cur = await client.query('SELECT * FROM dumping_reports WHERE id = $1 FOR UPDATE', [req.params.id]);
    report = cur.rows[0];
    if (!report) { await client.query('ROLLBACK'); return res.status(404).json({ message: 'Report not found' }); }
    if (report.status === status) {
      await client.query('ROLLBACK');
      return res.status(409).json({ message: `Report is already ${status.replace('_', ' ')}` });
    }
    const allowed = REPORT_TRANSITIONS[report.status] || [];
    if (!allowed.includes(status)) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        message: `Cannot change status from ${report.status} to ${status}`,
        allowed_next: allowed
      });
    }
    await client.query(
      `UPDATE dumping_reports SET status = $1::varchar, admin_remarks = COALESCE($2, admin_remarks),
         resolved_at = CASE WHEN $1::varchar = 'resolved' THEN CURRENT_TIMESTAMP ELSE NULL END
       WHERE id = $3`,
      [status, remarks || null, report.id]
    );
    await client.query(
      `INSERT INTO report_status_history (report_id, old_status, new_status, changed_by, remarks)
       VALUES ($1, $2, $3, $4, $5)`,
      [report.id, report.status, status, req.user.id, remarks || null]
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  const label = status.replace('_', ' ');
  await safeNotify(notifyUsers([report.resident_id], {
    type: 'report_status',
    title: `Your report is now ${label}`,
    message: `Your illegal dumping report "${report.title}" was updated to "${label}".` +
      (remarks ? ` Remarks: ${remarks}` : ''),
    link: `/reports.html?id=${report.id}`
  }));

  const full = await pool.query(`${SELECT} WHERE r.id = $1`, [report.id]);
  res.json({ message: 'Report status updated', report: photoUrl(full.rows[0]) });
};
