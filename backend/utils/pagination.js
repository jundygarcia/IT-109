// Reads ?page= and ?limit= safely (defaults: page 1, 10 rows, max 100)
function getPaging(query) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 10));
  return { page, limit, offset: (page - 1) * limit };
}

// Escapes % and _ so a search term is matched literally inside ILIKE
function likePattern(term) {
  return '%' + String(term).replace(/[\\%_]/g, (c) => '\\' + c) + '%';
}

module.exports = { getPaging, likePattern };

// Today's date (YYYY-MM-DD) in the server's local time zone
function today() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

module.exports.today = today;
