const pool = require('../config/db');
const { notifyUsers, notifyBarangayResidents, safeNotify } = require('../services/notificationService');

/*
 * Garbage collection scheduling (Hector)
 * Admin: full CRUD. Collector: own assigned schedules. Resident: schedules of
 * their own barangay (read only) so they know when to put out their garbage.
 */

const SELECT = `
  SELECT cs.*, b.name AS barangay_name, u.full_name AS collector_name
  FROM collection_schedules cs
  JOIN barangays b ON cs.barangay_id = b.id
  JOIN users u ON cs.assigned_collector_id = u.id`;

const DAY_ORDER = `CASE cs.collection_day WHEN 'Monday' THEN 1 WHEN 'Tuesday' THEN 2 WHEN 'Wednesday' THEN 3
  WHEN 'Thursday' THEN 4 WHEN 'Friday' THEN 5 WHEN 'Saturday' THEN 6 ELSE 7 END`;

function fmtTime(t) {
  const [h, m] = String(t).split(':');
  const hour = Number(h);
  return `${hour % 12 || 12}:${m} ${hour >= 12 ? 'PM' : 'AM'}`;
}

// Checks that the assigned user really is an active collector
async function checkCollector(id) {
  const r = await pool.query(`SELECT id FROM users WHERE id = $1 AND role = 'collector' AND is_active = TRUE`, [id]);
  return r.rows.length > 0;
}

// GET: Display collection schedules  (?barangay_id=&day=&collector_id=)
exports.list = async (req, res) => {
  const where = [];
  const values = [];
  if (req.user.role === 'collector') {
    values.push(req.user.id); where.push(`cs.assigned_collector_id = $${values.length}`);
  } else if (req.user.role === 'resident') {
    values.push(req.user.barangay_id || 0); where.push(`cs.barangay_id = $${values.length} AND cs.is_active = TRUE`);
  }
  if (req.query.barangay_id) { values.push(req.query.barangay_id); where.push(`cs.barangay_id = $${values.length}`); }
  if (req.query.day) { values.push(req.query.day); where.push(`cs.collection_day = $${values.length}`); }
  if (req.query.collector_id && req.user.role === 'admin') {
    values.push(req.query.collector_id); where.push(`cs.assigned_collector_id = $${values.length}`);
  }
  const result = await pool.query(
    `${SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
     ORDER BY ${DAY_ORDER}, cs.collection_time, cs.id`,
    values
  );
  res.json(result.rows);
};

// GET: Display one collection schedule
exports.getOne = async (req, res) => {
  const result = await pool.query(`${SELECT} WHERE cs.id = $1`, [req.params.id]);
  const schedule = result.rows[0];
  if (!schedule) return res.status(404).json({ message: 'Schedule not found' });
  if (req.user.role === 'collector' && schedule.assigned_collector_id !== req.user.id) {
    return res.status(403).json({ message: 'Access denied' });
  }
  if (req.user.role === 'resident' && schedule.barangay_id !== req.user.barangay_id) {
    return res.status(403).json({ message: 'Access denied' });
  }
  res.json(schedule);
};

async function announce(schedule, verb) {
  const text = `${schedule.route_name}: every ${schedule.collection_day} at ${fmtTime(schedule.collection_time)} in ${schedule.barangay_name}.`;
  await safeNotify(notifyUsers([schedule.assigned_collector_id], {
    type: 'schedule_assigned',
    title: `Collection schedule ${verb}`,
    message: `You are assigned to ${text}`,
    link: '/collector.html'
  }));
  await safeNotify(notifyBarangayResidents(schedule.barangay_id, {
    type: 'schedule_alert',
    title: `Garbage collection schedule ${verb}`,
    message: `Collection schedule for your barangay - ${text} Please put out segregated waste before this time.`,
    link: '/schedules.html'
  }));
}

// POST: Create a collection schedule
exports.create = async (req, res) => {
  const { route_name, collection_day, collection_time, barangay_id, assigned_collector_id, notes, is_active } = req.body;
  if (!(await checkCollector(assigned_collector_id))) {
    return res.status(400).json({ message: 'Assigned user must be an active collector' });
  }
  try {
    const ins = await pool.query(
      `INSERT INTO collection_schedules
         (route_name, collection_day, collection_time, barangay_id, assigned_collector_id, notes, is_active, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,COALESCE($7, TRUE),$8) RETURNING id`,
      [route_name, collection_day, collection_time, barangay_id, assigned_collector_id, notes || null, is_active ?? null, req.user.id]
    );
    const full = (await pool.query(`${SELECT} WHERE cs.id = $1`, [ins.rows[0].id])).rows[0];
    await announce(full, 'created');
    res.status(201).json({ message: 'Collection schedule created successfully', schedule: full });
  } catch (err) {
    if (err.code === '23503') return res.status(400).json({ message: 'Invalid barangay or collector' });
    throw err;
  }
};

// PUT: Update a collection schedule
exports.update = async (req, res) => {
  const { route_name, collection_day, collection_time, barangay_id, assigned_collector_id, notes, is_active } = req.body;
  if (!(await checkCollector(assigned_collector_id))) {
    return res.status(400).json({ message: 'Assigned user must be an active collector' });
  }
  try {
    const result = await pool.query(
      `UPDATE collection_schedules
       SET route_name = $1, collection_day = $2, collection_time = $3, barangay_id = $4,
           assigned_collector_id = $5, notes = $6, is_active = COALESCE($7, is_active)
       WHERE id = $8 RETURNING id`,
      [route_name, collection_day, collection_time, barangay_id, assigned_collector_id, notes || null, is_active ?? null, req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ message: 'Schedule not found' });
    const full = (await pool.query(`${SELECT} WHERE cs.id = $1`, [req.params.id])).rows[0];
    await announce(full, 'updated');
    res.json({ message: 'Collection schedule updated successfully', schedule: full });
  } catch (err) {
    if (err.code === '23503') return res.status(400).json({ message: 'Invalid barangay or collector' });
    throw err;
  }
};

// DELETE: Delete a collection schedule (its tracking records are deleted too)
exports.remove = async (req, res) => {
  const result = await pool.query('DELETE FROM collection_schedules WHERE id = $1 RETURNING id', [req.params.id]);
  if (result.rows.length === 0) return res.status(404).json({ message: 'Schedule not found' });
  res.json({ message: 'Collection schedule deleted successfully' });
};

exports.fmtTime = fmtTime;
