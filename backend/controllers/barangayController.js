const pool = require('../config/db');

// READ all. Admins also get usage counts for the management table.
exports.list = async (req, res) => {
  const result = await pool.query(
    `SELECT b.id, b.name, b.center_lat, b.center_lng, b.created_at,
            (SELECT COUNT(*)::int FROM users u WHERE u.barangay_id = b.id AND u.role = 'resident') AS residents,
            (SELECT COUNT(*)::int FROM dumping_reports r WHERE r.barangay_id = b.id) AS reports,
            (SELECT COUNT(*)::int FROM collection_schedules s WHERE s.barangay_id = b.id) AS schedules
     FROM barangays b ORDER BY b.name`
  );
  res.json(result.rows);
};

exports.getOne = async (req, res) => {
  const result = await pool.query(
    'SELECT id, name, center_lat, center_lng, created_at FROM barangays WHERE id = $1',
    [req.params.id]
  );
  if (!result.rows[0]) return res.status(404).json({ message: 'Barangay not found' });
  res.json(result.rows[0]);
};

exports.create = async (req, res) => {
  const { name, center_lat, center_lng } = req.body;
  try {
    const result = await pool.query(
      `INSERT INTO barangays (name, center_lat, center_lng) VALUES ($1, $2, $3)
       RETURNING id, name, center_lat, center_lng, created_at`,
      [name, center_lat ?? null, center_lng ?? null]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ message: 'Barangay already exists' });
    throw err;
  }
};

exports.update = async (req, res) => {
  const { name, center_lat, center_lng } = req.body;
  try {
    const result = await pool.query(
      `UPDATE barangays SET name = $1,
         center_lat = CASE WHEN $2::boolean THEN $3::numeric ELSE center_lat END,
         center_lng = CASE WHEN $4::boolean THEN $5::numeric ELSE center_lng END
       WHERE id = $6 RETURNING id, name, center_lat, center_lng, created_at`,
      [name, center_lat !== undefined, center_lat ?? null, center_lng !== undefined, center_lng ?? null, req.params.id]
    );
    if (!result.rows[0]) return res.status(404).json({ message: 'Barangay not found' });
    res.json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ message: 'Barangay already exists' });
    throw err;
  }
};

exports.remove = async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM barangays WHERE id = $1 RETURNING id', [req.params.id]);
    if (!result.rows[0]) return res.status(404).json({ message: 'Barangay not found' });
    res.json({ message: 'Barangay deleted' });
  } catch (err) {
    // Users, reports or schedules still point to this barangay
    if (err.code === '23503') {
      return res.status(409).json({ message: 'Barangay is in use (users, reports or schedules) and cannot be deleted' });
    }
    throw err;
  }
};
