-- Migration 003: resident module (Ivan Revilla)
-- Illegal dumping reports with GPS + photo, their status history, and
-- waste segregation monitoring logs.

CREATE TABLE IF NOT EXISTS dumping_reports (
  id            SERIAL PRIMARY KEY,
  resident_id   INT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  barangay_id   INT NOT NULL REFERENCES barangays(id) ON DELETE RESTRICT,
  title         VARCHAR(150) NOT NULL,
  description   TEXT NOT NULL,
  latitude      NUMERIC(9,6) NOT NULL,
  longitude     NUMERIC(9,6) NOT NULL,
  address       VARCHAR(255),
  photo_path    VARCHAR(255),
  status        VARCHAR(20) NOT NULL DEFAULT 'pending',
  admin_remarks VARCHAR(500),
  resolved_at   TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT dumping_reports_status_check
    CHECK (status IN ('pending','under_review','in_progress','resolved','rejected')),
  CONSTRAINT dumping_reports_latitude_check  CHECK (latitude  BETWEEN -90  AND 90),
  CONSTRAINT dumping_reports_longitude_check CHECK (longitude BETWEEN -180 AND 180)
);

CREATE INDEX IF NOT EXISTS idx_dumping_reports_resident ON dumping_reports(resident_id);
CREATE INDEX IF NOT EXISTS idx_dumping_reports_barangay ON dumping_reports(barangay_id);
CREATE INDEX IF NOT EXISTS idx_dumping_reports_status   ON dumping_reports(status);
CREATE INDEX IF NOT EXISTS idx_dumping_reports_created  ON dumping_reports(created_at);

CREATE TABLE IF NOT EXISTS report_status_history (
  id         SERIAL PRIMARY KEY,
  report_id  INT NOT NULL REFERENCES dumping_reports(id) ON DELETE CASCADE,
  old_status VARCHAR(20),
  new_status VARCHAR(20) NOT NULL,
  changed_by INT REFERENCES users(id) ON DELETE SET NULL,
  remarks    VARCHAR(500),
  changed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_report_history_report ON report_status_history(report_id);

CREATE TABLE IF NOT EXISTS segregation_logs (
  id                SERIAL PRIMARY KEY,
  barangay_id       INT NOT NULL REFERENCES barangays(id) ON DELETE RESTRICT,
  logged_by         INT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  log_type          VARCHAR(20) NOT NULL DEFAULT 'household',
  household_or_area VARCHAR(150) NOT NULL,
  log_date          DATE NOT NULL DEFAULT CURRENT_DATE,
  compliance_status VARCHAR(25) NOT NULL,
  biodegradable_kg  NUMERIC(8,2) NOT NULL DEFAULT 0,
  recyclable_kg     NUMERIC(8,2) NOT NULL DEFAULT 0,
  residual_kg       NUMERIC(8,2) NOT NULL DEFAULT 0,
  special_kg        NUMERIC(8,2) NOT NULL DEFAULT 0,
  notes             VARCHAR(500),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT segregation_logs_type_check CHECK (log_type IN ('household','area')),
  CONSTRAINT segregation_logs_compliance_check
    CHECK (compliance_status IN ('compliant','partially_compliant','non_compliant')),
  CONSTRAINT segregation_logs_weights_check
    CHECK (biodegradable_kg >= 0 AND recyclable_kg >= 0 AND residual_kg >= 0 AND special_kg >= 0),
  CONSTRAINT segregation_logs_unique_daily UNIQUE (logged_by, household_or_area, log_date)
);

CREATE INDEX IF NOT EXISTS idx_segregation_barangay ON segregation_logs(barangay_id);
CREATE INDEX IF NOT EXISTS idx_segregation_date     ON segregation_logs(log_date);
