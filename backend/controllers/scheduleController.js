const pool = require('../config/db');

// GET: Display all collection schedules
exports.list = async (req, res) => {
  try {
    let query = `
      SELECT
        cs.*,
        b.name AS barangay_name,
        u.full_name AS collector_name
      FROM collection_schedules cs
      JOIN barangays b ON cs.barangay_id = b.id
      JOIN users u ON cs.assigned_collector_id = u.id
    `;

    let values = [];

    // Collectors can only see their assigned schedules
    if (req.user.role === 'collector') {
      query += ' WHERE cs.assigned_collector_id = $1';
      values.push(req.user.id);
    }

    query += ' ORDER BY cs.created_at DESC';

    const result = await pool.query(query, values);

    res.json(result.rows);
  } catch (err) {
    if (err.code === '23503') return res.status(400).json({message:'Invalid reference'});
    console.error('List schedules error:', err);
    res.status(500).json({ message: 'Failed to retrieve schedules' });
  }
};


// GET: Display one collection schedule
exports.getOne = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
        cs.*,
        b.name AS barangay_name,
        u.full_name AS collector_name
       FROM collection_schedules cs
       JOIN barangays b ON cs.barangay_id = b.id
       JOIN users u ON cs.assigned_collector_id = u.id
       WHERE cs.id = $1`,
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Schedule not found' });
    }

    const schedule = result.rows[0];

    if (
      req.user.role === 'collector' &&
      schedule.assigned_collector_id !== req.user.id
    ) {
      return res.status(403).json({ message: 'Access denied' });
    }

    res.json(schedule);
  } catch (err) {
    if (err.code === '23503') return res.status(400).json({message:'Invalid reference'});
    console.error('Get schedule error:', err);
    res.status(500).json({ message: 'Failed to retrieve schedule' });
  }
};


// POST: Create a collection schedule
exports.create = async (req, res) => {
  try {
    const {
      route_name,
      collection_day,
      collection_time,
      barangay_id,
      assigned_collector_id,
      notes
    } = req.body;

    const collector = await pool.query(
      "SELECT id FROM users WHERE id=$1 AND role='collector' AND is_active",
      [assigned_collector_id]
    );
    if (!collector.rowCount) return res.status(400).json({message:'Choose an active collector'});

    const result = await pool.query(
      `INSERT INTO collection_schedules
       (route_name, collection_day, collection_time,
        barangay_id, assigned_collector_id, notes, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        route_name,
        collection_day,
        collection_time,
        barangay_id,
        assigned_collector_id,
        notes || null,
        req.user.id
      ]
    );

    res.status(201).json({
      message: 'Collection schedule created successfully',
      schedule: result.rows[0]
    });
  } catch (err) {
    if (err.code === '23503') return res.status(400).json({message:'Invalid reference'});
    console.error('Create schedule error:', err);
    res.status(500).json({ message: 'Failed to create schedule' });
  }
};


// PUT: Update a collection schedule
exports.update = async (req, res) => {
  try {
    const {
      route_name,
      collection_day,
      collection_time,
      barangay_id,
      assigned_collector_id,
      notes
    } = req.body;

    const collector = await pool.query(
      "SELECT id FROM users WHERE id=$1 AND role='collector' AND is_active",
      [assigned_collector_id]
    );
    if (!collector.rowCount) return res.status(400).json({message:'Choose an active collector'});

    const result = await pool.query(
      `WITH changed AS (UPDATE collection_schedules
       SET route_name = $1,
           collection_day = $2,
           collection_time = $3,
           barangay_id = $4,
           assigned_collector_id = $5,
           notes = $6,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $7
       RETURNING *), reassigned AS (
         UPDATE collection_tracking t SET collector_id=c.assigned_collector_id,
           updated_at=CURRENT_TIMESTAMP
         FROM changed c WHERE t.schedule_id=c.id AND t.collector_id<>c.assigned_collector_id
       ) SELECT * FROM changed`,
      [
        route_name,
        collection_day,
        collection_time,
        barangay_id,
        assigned_collector_id,
        notes || null,
        req.params.id
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Schedule not found' });
    }

    res.json({
      message: 'Collection schedule updated successfully',
      schedule: result.rows[0]
    });
  } catch (err) {
    if (err.code === '23503') return res.status(400).json({message:'Invalid reference'});
    console.error('Update schedule error:', err);
    res.status(500).json({ message: 'Failed to update schedule' });
  }
};


// DELETE: Delete a collection schedule
exports.remove = async (req, res) => {
  try {
    const result = await pool.query(
      `DELETE FROM collection_schedules
       WHERE id = $1
       RETURNING id`,
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Schedule not found' });
    }

    res.json({ message: 'Collection schedule deleted successfully' });
  } catch (err) {
    if (err.code === '23503') return res.status(400).json({message:'Invalid reference'});
    console.error('Delete schedule error:', err);
    res.status(500).json({ message: 'Failed to delete schedule' });
  }
};