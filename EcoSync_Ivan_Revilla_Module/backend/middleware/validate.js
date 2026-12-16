const { validationResult } = require('express-validator');

// Shared by every route: stops the request with 400 if any rule failed.
function validate(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    // If a photo was already uploaded with an invalid form, delete it
    if (req.file) require('./upload').removeFile(req.file.filename);
    return res.status(400).json({
      message: 'Please check the highlighted fields',
      errors: errors.array().map((e) => ({ path: e.path, msg: e.msg }))
    });
  }
  next();
}

module.exports = validate;
