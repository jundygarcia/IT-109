const pool = require('../config/db');

exports.summary = async (req, res) => {
  try {
    const [totals, byRole, residentsByBarangay] = await Promise.all([
      // Overall counts
      pool.query(
        `SELECT COUNT(*)::int AS total_users,
                COUNT(*) FILTER (WHERE is_active)::int AS active_users,
                (SELECT COUNT(*)::int FROM barangays) AS total_barangays
         FROM users`
      ),
      // Active users grouped by role
      pool.query(
        `SELECT role, COUNT(*)::int AS total
         FROM users
         WHERE is_active = TRUE
         GROUP BY role
         ORDER BY role`
      ),
      // Active residents in each barangay (barangays with none show 0)
      pool.query(
        `SELECT b.id, b.name, COUNT(u.id)::int AS residents
         FROM barangays b
         LEFT JOIN users u
           ON u.barangay_id = b.id AND u.role = 'resident' AND u.is_active = TRUE
         GROUP BY b.id, b.name
         ORDER BY b.name`
      )
    ]);

    res.json({
      totals: totals.rows[0],
      users_by_role: byRole.rows,
      residents_by_barangay: residentsByBarangay.rows
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Server error' });
  }
};