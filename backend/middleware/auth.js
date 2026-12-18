const jwt = require('jsonwebtoken');
const pool = require('../config/db');

// Checks the "Authorization: Bearer <token>" header.
async function verifyToken(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'Authentication required' });

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch (err) {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }

  try {
    // Use the current data from the database, not what the token said at login.
    // A deactivated user or a changed role takes effect immediately.
    const result = await pool.query(
      'SELECT id, role, is_active, barangay_id, full_name, email FROM users WHERE id = $1',
      [payload.id]
    );
    const user = result.rows[0];
    if (!user || !user.is_active) {
      return res.status(401).json({ message: 'Account is not active' });
    }
    req.user = {
      id: user.id,
      role: user.role,
      barangay_id: user.barangay_id,
      full_name: user.full_name,
      email: user.email
    };
    next();
  } catch (err) {
    next(err);
  }
}

// Allows the request only for the listed roles.
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Access denied' });
    }
    next();
  };
}

module.exports = { verifyToken, requireRole };
