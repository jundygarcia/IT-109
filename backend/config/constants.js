// Shared status values so every module uses exactly the same words.
module.exports = {
  ROLES: ['resident', 'collector', 'admin'],

  REPORT_STATUSES: ['pending', 'under_review', 'in_progress', 'resolved', 'rejected'],
  // Which report status can follow which (admin review workflow)
  REPORT_TRANSITIONS: {
    pending: ['under_review', 'in_progress', 'resolved', 'rejected'],
    under_review: ['in_progress', 'resolved', 'rejected'],
    in_progress: ['resolved', 'under_review'],
    resolved: ['in_progress'],          // re-open if dumping returns
    rejected: ['under_review']          // re-open if rejected by mistake
  },

  TRACKING_STATUSES: ['pending', 'ongoing', 'collected'],
  // Collectors move forward one step at a time. Admins may correct any status.
  TRACKING_TRANSITIONS: {
    pending: ['ongoing'],
    ongoing: ['collected'],
    collected: []
  },

  CLEANUP_STATUSES: ['scheduled', 'completed', 'cancelled'],
  SIGNUP_STATUSES: ['registered', 'cancelled', 'attended'],

  COMPLIANCE_STATUSES: ['compliant', 'partially_compliant', 'non_compliant'],
  SEGREGATION_TYPES: ['household', 'area'],

  DAYS: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],

  TIME_REGEX: /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/
};
