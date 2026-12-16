const pool = require('../config/db');
const { getPaging, likePattern } = require('../utils/pagination');

/*
 * Waste segregation monitoring (Ivan Revilla)
 * - Residents log their own household (always in their own barangay).
 * - Collectors log households or whole areas they inspect.
 * - Admins see and manage everything.
 */

const SELECT = `
  SELECT s.*, b.name AS barangay_name, u.full_name AS logged_by_name, u.role AS logged_by_role,
         (s.biodegradable_kg + s.recyclable_kg + s.residual_kg + s.special_kg) AS total_kg
  FROM segregation_logs s
  JOIN barangays b ON b.id = s.barangay_id
  JOIN users u ON u.id = s.logged_by`;

function scope(user, where, values) {
  if (user.role === 'resident') {
    values.push(user.id); where.push(`s.logged_by = $${values.length}`);
  } else if (user.role === 'collector') {
    // own logs + logs in the barangays the collector serves
    values.push(user.id);
    where.push(`(s.logged_by = $${values.length} OR s.barangay_id IN
      (SELECT barangay_id FROM collection_schedules WHERE assigned_collector_id = $${values.length}))`);
  }
}

// GET /api/segregation?barangay_id=&compliance_status=&log_type=&from=&to=&search=&page=&limit=
exports.list = async (req, res) => {
  const { barangay_id, compliance_status, log_type, from, to, search } = req.query;
  const { page, limit, offset } = getPaging(req.query);
  const where = [];
  const values = [];
  scope(req.user, where, values);
  if (barangay_id) { values.push(barangay_id); where.push(`s.barangay_id = $${values.length}`); }
  if (compliance_status) { values.push(compliance_status); where.push(`s.compliance_status = $${values.length}`); }
  if (log_type) { values.push(log_type); where.push(`s.log_type = $${values.length}`); }
  if (from) { values.push(from); where.push(`s.log_date >= $${values.length}::date`); }
  if (to) { values.push(to); where.push(`s.log_date <= $${values.length}::date`); }
  if (search) { values.push(likePattern(search)); where.push(`s.household_or_area ILIKE $${values.length}`); }
  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';

  const stats = await pool.query(
    `SELECT COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE compliance_status = 'compliant')::int AS compliant,
            COUNT(*) FILTER (WHERE compliance_status = 'partially_compliant')::int AS partially_compliant,
            COUNT(*) FILTER (WHERE compliance_status = 'non_compliant')::int AS non_compliant,
            COALESCE(SUM(biodegradable_kg),0)::float AS biodegradable_kg,
            COALESCE(SUM(recyclable_kg),0)::float AS recyclable_kg,
            COALESCE(SUM(residual_kg),0)::float AS residual_kg,
            COALESCE(SUM(special_kg),0)::float AS special_kg
     FROM segregation_logs s ${whereSql}`,
    values
  );
  values.push(limit, offset);
  const rows = await pool.query(
    `${SELECT} ${whereSql} ORDER BY s.log_date DESC, s.id DESC LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values
  );
  const s = stats.rows[0];
  s.compliance_rate = s.total ? Math.round((s.compliant / s.total) * 1000) / 10 : 0;
  res.json({ items: rows.rows, total: s.total, page, limit, summary: s });
};

async function findAllowed(req, res) {
  const r = await pool.query(`${SELECT} WHERE s.id = $1`, [req.params.id]);
  const log = r.rows[0];
  if (!log) { res.status(404).json({ message: 'Segregation log not found' }); return null; }
  if (req.user.role === 'admin') return log;
  if (req.user.role === 'resident' && log.logged_by === req.user.id) return log;
  if (req.user.role === 'collector') {
    if (log.logged_by === req.user.id) return log;
    if (req.method === 'GET') {
      const a = await pool.query(
        'SELECT 1 FROM collection_schedules WHERE assigned_collector_id = $1 AND barangay_id = $2 LIMIT 1',
        [req.user.id, log.barangay_id]
      );
      if (a.rows.length) return log;
    }
  }
  res.status(403).json({ message: 'You can only access your own segregation logs' });
  return null;
}

exports.getOne = async (req, res) => {
  const log = await findAllowed(req, res);
  if (log) res.json(log);
};

exports.create = async (req, res) => {
  const b = req.body;
  let barangayId = b.barangay_id;
  let logType = b.log_type || 'household';
  if (req.user.role === 'resident') {
    barangayId = req.user.barangay_id;   // residents always log for their own barangay
    logType = 'household';
  }
  if (!barangayId) return res.status(400).json({ message: 'Please select a barangay' });

  try {
    const ins = await pool.query(
      `INSERT INTO segregation_logs
         (barangay_id, logged_by, log_type, household_or_area, log_date, compliance_status,
          biodegradable_kg, recyclable_kg, residual_kg, special_kg, notes)
       VALUES ($1,$2,$3,$4,COALESCE($5::date, CURRENT_DATE),$6,$7,$8,$9,$10,$11) RETURNING id`,
      [barangayId, req.user.id, logType, b.household_or_area, b.log_date || null, b.compliance_status,
        b.biodegradable_kg || 0, b.recyclable_kg || 0, b.residual_kg || 0, b.special_kg || 0, b.notes || null]
    );
    const full = await pool.query(`${SELECT} WHERE s.id = $1`, [ins.rows[0].id]);
    res.status(201).json({ message: 'Segregation log saved', log: full.rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ message: 'You already logged this household/area for that date. Edit the existing log instead.' });
    }
    if (err.code === '23503') return res.status(400).json({ message: 'Invalid barangay_id' });
    throw err;
  }
};

exports.update = async (req, res) => {
  const log = await findAllowed(req, res);
  if (!log) return;
  const b = req.body;
  const barangayId = req.user.role === 'resident' ? null : (b.barangay_id ?? null);
  const logType = req.user.role === 'resident' ? null : (b.log_type ?? null);
  try {
    await pool.query(
      `UPDATE segregation_logs SET
         household_or_area = COALESCE($1, household_or_area),
         log_date = COALESCE($2::date, log_date),
         compliance_status = COALESCE($3, compliance_status),
         biodegradable_kg = COALESCE($4, biodegradable_kg),
         recyclable_kg = COALESCE($5, recyclable_kg),
         residual_kg = COALESCE($6, residual_kg),
         special_kg = COALESCE($7, special_kg),
         notes = CASE WHEN $8::boolean THEN $9 ELSE notes END,
         barangay_id = COALESCE($10, barangay_id),
         log_type = COALESCE($11, log_type)
       WHERE id = $12`,
      [b.household_or_area ?? null, b.log_date ?? null, b.compliance_status ?? null,
        b.biodegradable_kg ?? null, b.recyclable_kg ?? null, b.residual_kg ?? null, b.special_kg ?? null,
        b.notes !== undefined, b.notes || null, barangayId, logType, log.id]
    );
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ message: 'Another log already exists for this household/area and date' });
    if (err.code === '23503') return res.status(400).json({ message: 'Invalid barangay_id' });
    throw err;
  }
  const full = await pool.query(`${SELECT} WHERE s.id = $1`, [log.id]);
  res.json({ message: 'Segregation log updated', log: full.rows[0] });
};

exports.remove = async (req, res) => {
  const log = await findAllowed(req, res);
  if (!log) return;
  await pool.query('DELETE FROM segregation_logs WHERE id = $1', [log.id]);
  res.json({ message: 'Segregation log deleted' });
};
