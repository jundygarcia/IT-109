const pool = require('../config/db');
const { today } = require('../utils/pagination');
const { TRACKING_TRANSITIONS, DAYS } = require('../config/constants');
const { notifyBarangayResidents, notifyUsers, safeNotify } = require('../services/notificationService');

/*
 * Garbage collection tracking (Hector)
 * One tracking record = one schedule on one date. Status: pending -> ongoing -> collected.
 * Every change is stored in collection_status_history.
 */

const SELECT = `
  SELECT ct.*, cs.route_name, cs.collection_day, cs.collection_time, cs.barangay_id,
         b.name AS barangay_name, u.full_name AS collector_name
  FROM collection_tracking ct
  JOIN collection_schedules cs ON ct.schedule_id = cs.id
  JOIN barangays b ON cs.barangay_id = b.id
  JOIN users u ON ct.collector_id = u.id`;

function dayName(dateStr) {
  // dateStr is YYYY-MM-DD; use UTC so the weekday never shifts
  const d = new Date(dateStr + 'T00:00:00Z');
  return DAYS[(d.getUTCDay() + 6) % 7];
}

// GET: tracking records (?date=&status=&schedule_id=&from=&to=)
exports.list = async (req, res) => {
  const where = [];
  const values = [];
  if (req.user.role === 'collector') {
    values.push(req.user.id); where.push(`ct.collector_id = $${values.length}`);
  } else if (req.user.role === 'resident') {
    values.push(req.user.barangay_id || 0); where.push(`cs.barangay_id = $${values.length}`);
  }
  const q = req.query;
  if (q.date) { values.push(q.date); where.push(`ct.collection_date = $${values.length}::date`); }
  if (q.from) { values.push(q.from); where.push(`ct.collection_date >= $${values.length}::date`); }
  if (q.to) { values.push(q.to); where.push(`ct.collection_date <= $${values.length}::date`); }
  if (q.status) { values.push(q.status); where.push(`ct.status = $${values.length}`); }
  if (q.schedule_id) { values.push(q.schedule_id); where.push(`ct.schedule_id = $${values.length}`); }
  if (q.barangay_id) { values.push(q.barangay_id); where.push(`cs.barangay_id = $${values.length}`); }
  const result = await pool.query(
    `${SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
     ORDER BY ct.collection_date DESC, cs.collection_time, ct.id DESC LIMIT 500`,
    values
  );
  res.json(result.rows);
};

async function loadAllowed(req, res) {
  const r = await pool.query(`${SELECT} WHERE ct.id = $1`, [req.params.id]);
  const t = r.rows[0];
  if (!t) { res.status(404).json({ message: 'Tracking record not found' }); return null; }
  if (req.user.role === 'collector' && t.collector_id !== req.user.id) {
    res.status(403).json({ message: 'Access denied' }); return null;
  }
  if (req.user.role === 'resident' && t.barangay_id !== req.user.barangay_id) {
    res.status(403).json({ message: 'Access denied' }); return null;
  }
  return t;
}

// GET: one tracking record with its status history
exports.getOne = async (req, res) => {
  const t = await loadAllowed(req, res);
  if (!t) return;
  const h = await pool.query(
    `SELECT h.*, u.full_name AS changed_by_name FROM collection_status_history h
     LEFT JOIN users u ON u.id = h.changed_by WHERE h.tracking_id = $1 ORDER BY h.changed_at, h.id`,
    [t.id]
  );
  res.json({ ...t, history: h.rows });
};

async function insertTracking(scheduleId, collectorId, date, userId) {
  const ins = await pool.query(
    `INSERT INTO collection_tracking (schedule_id, collector_id, collection_date, status)
     VALUES ($1, $2, $3, 'pending') RETURNING id`,
    [scheduleId, collectorId, date]
  );
  await pool.query(
    `INSERT INTO collection_status_history (tracking_id, old_status, new_status, changed_by, remarks)
     VALUES ($1, NULL, 'pending', $2, 'Tracking record created')`,
    [ins.rows[0].id, userId]
  );
  return ins.rows[0].id;
}

// POST: create a tracking record for one schedule and date.
// Admin: any schedule. Collector: only their own schedule.
exports.create = async (req, res) => {
  const { schedule_id } = req.body;
  const date = req.body.collection_date || today();
  const s = await pool.query('SELECT id, assigned_collector_id, is_active FROM collection_schedules WHERE id = $1', [schedule_id]);
  const schedule = s.rows[0];
  if (!schedule) return res.status(404).json({ message: 'Collection schedule not found' });
  if (req.user.role === 'collector' && schedule.assigned_collector_id !== req.user.id) {
    return res.status(403).json({ message: 'You can only track your own schedules' });
  }
  try {
    const id = await insertTracking(schedule.id, schedule.assigned_collector_id, date, req.user.id);
    const full = await pool.query(`${SELECT} WHERE ct.id = $1`, [id]);
    res.status(201).json({ message: 'Tracking record created successfully', tracking: full.rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ message: 'A tracking record already exists for this schedule on that date' });
    }
    throw err;
  }
};

// POST /generate: create pending records for every active schedule that falls on the date
exports.generate = async (req, res) => {
  const date = req.body.date || today();
  const day = dayName(date);
  const values = [day, date];
  let extra = '';
  if (req.user.role === 'collector') { values.push(req.user.id); extra = 'AND cs.assigned_collector_id = $3'; }
  const s = await pool.query(
    `SELECT cs.id, cs.assigned_collector_id FROM collection_schedules cs
     WHERE cs.is_active = TRUE AND cs.collection_day = $1 ${extra}
       AND NOT EXISTS (SELECT 1 FROM collection_tracking ct WHERE ct.schedule_id = cs.id AND ct.collection_date = $2::date)`,
    values
  );
  let created = 0;
  for (const row of s.rows) {
    try { await insertTracking(row.id, row.assigned_collector_id, date, req.user.id); created += 1; } catch (e) {
      if (e.code !== '23505') throw e;
    }
  }
  res.status(201).json({ message: `${created} tracking record(s) created for ${day}, ${date}`, created, date, day });
};

// PATCH: Update collection status
exports.updateStatus = async (req, res) => {
  const { status, remarks } = req.body;
  const t = await loadAllowed(req, res);
  if (!t) return;

  if (t.status === status && (remarks ?? '') === (t.remarks ?? '')) {
    return res.status(409).json({ message: `Collection is already ${status}` });
  }
  if (req.user.role === 'collector' && t.status !== status) {
    const allowed = TRACKING_TRANSITIONS[t.status] || [];
    if (!allowed.includes(status)) {
      return res.status(409).json({
        message: `Cannot change status from ${t.status} to ${status}. Collections go pending -> ongoing -> collected.`,
        allowed_next: allowed
      });
    }
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `UPDATE collection_tracking
       SET status = $1::varchar, remarks = $2,
           started_at = CASE WHEN $1::varchar = 'ongoing' AND started_at IS NULL THEN CURRENT_TIMESTAMP
                             WHEN $1::varchar = 'pending' THEN NULL ELSE started_at END,
           completed_at = CASE WHEN $1::varchar = 'collected' THEN CURRENT_TIMESTAMP ELSE NULL END
       WHERE id = $3`,
      [status, remarks || null, t.id]
    );
    if (t.status !== status) {
      await client.query(
        `INSERT INTO collection_status_history (tracking_id, old_status, new_status, changed_by, remarks)
         VALUES ($1, $2, $3, $4, $5)`,
        [t.id, t.status, status, req.user.id, remarks || null]
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  if (t.status !== status && status !== 'pending') {
    const msg = status === 'ongoing'
      ? `Garbage collection for ${t.route_name} has started in ${t.barangay_name}. Please bring out your segregated waste now.`
      : `Garbage collection for ${t.route_name} in ${t.barangay_name} is complete for ${t.collection_date}. Thank you!`;
    await safeNotify(notifyBarangayResidents(t.barangay_id, {
      type: 'collection_update',
      title: status === 'ongoing' ? 'Garbage collection in progress' : 'Garbage collection completed',
      message: msg,
      link: '/schedules.html',
      email: false
    }));
    if (req.user.role === 'admin' && t.collector_id !== req.user.id) {
      await safeNotify(notifyUsers([t.collector_id], {
        type: 'collection_update', title: 'Collection status changed by admin',
        message: `${t.route_name} (${t.collection_date}) was set to ${status}.`, link: '/collector.html', email: false
      }));
    }
  }

  const full = await pool.query(`${SELECT} WHERE ct.id = $1`, [t.id]);
  res.json({ message: 'Collection status updated successfully', tracking: full.rows[0] });
};

// DELETE (admin)
exports.remove = async (req, res) => {
  const r = await pool.query('DELETE FROM collection_tracking WHERE id = $1 RETURNING id', [req.params.id]);
  if (!r.rows.length) return res.status(404).json({ message: 'Tracking record not found' });
  res.json({ message: 'Tracking record deleted' });
};

exports.dayName = dayName;
