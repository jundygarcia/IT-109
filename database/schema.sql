-- =====================================================================
-- EcoSync - Waste Management System
-- Complete PostgreSQL schema (final version, 2.0)
--
-- HOW TO USE (pgAdmin 4):
--   1. Create an empty database named "ecosync".
--   2. Open Query Tool on that database, open this file, press F5.
--   3. (Optional) Run database/seed.sql for demonstration data.
--
-- This file is SAFE TO RE-RUN: every object uses IF NOT EXISTS and it
-- never drops tables or deletes data.
--
-- If your database was created with the OLD schema.sql (before 2.0),
-- do NOT use this file. Run "npm run db:setup" from the backend folder
-- instead; it applies the files in database/migrations/ in order and
-- keeps your existing data.
--
-- Module owners:
--   Jundy Tautjo  - users, barangays, security, analytics
--   Ivan Revilla  - dumping_reports, report_status_history, segregation_logs
--   Hector        - collection_schedules, collection_tracking,
--                   collection_status_history, cleanup_events,
--                   cleanup_signups, notifications, notification_logs
-- =====================================================================

-- ---------------------------------------------------------------------
-- Helper: keeps updated_at current on every UPDATE
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Records which migration files have been applied (used by npm run db:setup)
CREATE TABLE IF NOT EXISTS schema_migrations (
  version    VARCHAR(100) PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================================
-- CORE (Jundy Tautjo)
-- =====================================================================

CREATE TABLE IF NOT EXISTS barangays (
  id         SERIAL PRIMARY KEY,
  name       VARCHAR(100) NOT NULL,
  center_lat NUMERIC(9,6),
  center_lng NUMERIC(9,6),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT barangays_name_key UNIQUE (name),
  CONSTRAINT barangays_center_lat_check CHECK (center_lat IS NULL OR center_lat BETWEEN -90 AND 90),
  CONSTRAINT barangays_center_lng_check CHECK (center_lng IS NULL OR center_lng BETWEEN -180 AND 180)
);

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  full_name     VARCHAR(100) NOT NULL,
  email         VARCHAR(150) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role          VARCHAR(20)  NOT NULL DEFAULT 'resident',
  barangay_id   INT REFERENCES barangays(id),
  phone         VARCHAR(20),
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT users_email_key UNIQUE (email),
  CONSTRAINT users_role_check CHECK (role IN ('resident','collector','admin'))
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_barangay ON users(barangay_id);

-- =====================================================================
-- RESIDENT MODULE (Ivan Revilla)
-- =====================================================================

-- Illegal dumping reports submitted by residents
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

-- Every status change of a report (who, when, from what, to what)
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

-- Waste segregation monitoring (household or area based)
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
  -- one log per household/area per person per day (prevents duplicate submissions)
  CONSTRAINT segregation_logs_unique_daily UNIQUE (logged_by, household_or_area, log_date)
);

CREATE INDEX IF NOT EXISTS idx_segregation_barangay ON segregation_logs(barangay_id);
CREATE INDEX IF NOT EXISTS idx_segregation_date     ON segregation_logs(log_date);

-- =====================================================================
-- COLLECTION OPERATIONS AND NOTIFICATIONS (Hector)
-- =====================================================================

CREATE TABLE IF NOT EXISTS collection_schedules (
  id                    SERIAL PRIMARY KEY,
  route_name            VARCHAR(120) NOT NULL,
  collection_day        VARCHAR(10) NOT NULL,
  collection_time       TIME NOT NULL,
  barangay_id           INT NOT NULL REFERENCES barangays(id) ON DELETE RESTRICT,
  assigned_collector_id INT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  notes                 VARCHAR(500),
  is_active             BOOLEAN NOT NULL DEFAULT TRUE,
  created_by            INT REFERENCES users(id) ON DELETE SET NULL,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT collection_schedules_collection_day_check CHECK (collection_day IN (
    'Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'))
);

CREATE INDEX IF NOT EXISTS idx_collection_schedules_barangay  ON collection_schedules(barangay_id);
CREATE INDEX IF NOT EXISTS idx_collection_schedules_collector ON collection_schedules(assigned_collector_id);

-- One tracking record per schedule per collection date
CREATE TABLE IF NOT EXISTS collection_tracking (
  id              SERIAL PRIMARY KEY,
  schedule_id     INT NOT NULL REFERENCES collection_schedules(id) ON DELETE CASCADE,
  collector_id    INT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  collection_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status          VARCHAR(20) NOT NULL DEFAULT 'pending',
  remarks         VARCHAR(500),
  started_at      TIMESTAMPTZ,
  completed_at    TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT collection_tracking_status_check CHECK (status IN ('pending','ongoing','collected')),
  CONSTRAINT collection_tracking_schedule_date_key UNIQUE (schedule_id, collection_date)
);

CREATE INDEX IF NOT EXISTS idx_collection_tracking_schedule  ON collection_tracking(schedule_id);
CREATE INDEX IF NOT EXISTS idx_collection_tracking_collector ON collection_tracking(collector_id);
CREATE INDEX IF NOT EXISTS idx_collection_tracking_date      ON collection_tracking(collection_date);

CREATE TABLE IF NOT EXISTS collection_status_history (
  id          SERIAL PRIMARY KEY,
  tracking_id INT NOT NULL REFERENCES collection_tracking(id) ON DELETE CASCADE,
  old_status  VARCHAR(20),
  new_status  VARCHAR(20) NOT NULL,
  changed_by  INT REFERENCES users(id) ON DELETE SET NULL,
  remarks     VARCHAR(500),
  changed_at  TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_collection_history_tracking ON collection_status_history(tracking_id);

CREATE TABLE IF NOT EXISTS cleanup_events (
  id               SERIAL PRIMARY KEY,
  title            VARCHAR(150) NOT NULL,
  description      TEXT,
  barangay_id      INT NOT NULL REFERENCES barangays(id) ON DELETE RESTRICT,
  event_date       DATE NOT NULL,
  start_time       TIME NOT NULL,
  end_time         TIME,
  location         VARCHAR(255) NOT NULL,
  latitude         NUMERIC(9,6),
  longitude        NUMERIC(9,6),
  max_participants INT,
  created_by       INT REFERENCES users(id) ON DELETE SET NULL,
  status           VARCHAR(20) NOT NULL DEFAULT 'scheduled',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT cleanup_events_status_check CHECK (status IN ('scheduled','completed','cancelled')),
  CONSTRAINT cleanup_events_max_check CHECK (max_participants IS NULL OR max_participants > 0),
  CONSTRAINT cleanup_events_time_check CHECK (end_time IS NULL OR end_time > start_time)
);

CREATE INDEX IF NOT EXISTS idx_cleanup_events_barangay ON cleanup_events(barangay_id);
CREATE INDEX IF NOT EXISTS idx_cleanup_events_date     ON cleanup_events(event_date);

CREATE TABLE IF NOT EXISTS cleanup_signups (
  id           SERIAL PRIMARY KEY,
  event_id     INT NOT NULL REFERENCES cleanup_events(id) ON DELETE CASCADE,
  resident_id  INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  signup_date  TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status       VARCHAR(20) NOT NULL DEFAULT 'registered',
  cancelled_at TIMESTAMPTZ,
  CONSTRAINT cleanup_signups_status_check CHECK (status IN ('registered','cancelled','attended')),
  CONSTRAINT cleanup_signups_event_id_resident_id_key UNIQUE (event_id, resident_id)
);

CREATE INDEX IF NOT EXISTS idx_cleanup_signups_event    ON cleanup_signups(event_id);
CREATE INDEX IF NOT EXISTS idx_cleanup_signups_resident ON cleanup_signups(resident_id);

-- In-app notifications shown in the bell / Notifications page
CREATE TABLE IF NOT EXISTS notifications (
  id         SERIAL PRIMARY KEY,
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type       VARCHAR(50) NOT NULL,
  title      VARCHAR(200) NOT NULL,
  message    TEXT NOT NULL,
  link       VARCHAR(255),
  is_read    BOOLEAN NOT NULL DEFAULT FALSE,
  read_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id, is_read);

-- Email / SMS delivery log (one row per delivery attempt)
CREATE TABLE IF NOT EXISTS notification_logs (
  id                SERIAL PRIMARY KEY,
  user_id           INT REFERENCES users(id) ON DELETE SET NULL,
  notification_id   INT REFERENCES notifications(id) ON DELETE SET NULL,
  channel           VARCHAR(10) NOT NULL DEFAULT 'email',
  notification_type VARCHAR(50) NOT NULL,
  subject           VARCHAR(200) NOT NULL,
  message           TEXT NOT NULL,
  recipient_email   VARCHAR(150) NOT NULL,
  status            VARCHAR(20) NOT NULL DEFAULT 'pending',
  error_message     VARCHAR(500),
  sent_at           TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT notification_logs_status_check CHECK (status IN ('pending','sent','failed','skipped')),
  CONSTRAINT notification_logs_channel_check CHECK (channel IN ('email','sms'))
);

CREATE INDEX IF NOT EXISTS idx_notification_logs_user   ON notification_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_notification_logs_status ON notification_logs(status);

-- =====================================================================
-- updated_at triggers
-- =====================================================================
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['users','dumping_reports','segregation_logs',
                           'collection_schedules','collection_tracking','cleanup_events']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%s_updated_at ON %I', t, t);
    EXECUTE format('CREATE TRIGGER trg_%s_updated_at BEFORE UPDATE ON %I
                    FOR EACH ROW EXECUTE FUNCTION set_updated_at()', t, t);
  END LOOP;
END $$;

-- Mark all migrations as applied so "npm run db:setup" will not re-run them
INSERT INTO schema_migrations (version) VALUES
  ('001_baseline.sql'),
  ('002_core_improvements.sql'),
  ('003_resident_module.sql'),
  ('004_collection_operations.sql'),
  ('005_notifications.sql'),
  ('006_triggers.sql')
ON CONFLICT (version) DO NOTHING;
