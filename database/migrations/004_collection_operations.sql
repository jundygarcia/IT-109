-- Migration 004: collection operations (Hector)
-- * Tracking is now one record per schedule PER DATE (schedules repeat weekly).
-- * Collection status history.
-- * Schedules can be paused (is_active).
-- * Cleanup events get end time, map pin and capacity; sign-ups can be marked attended.
-- * All timestamps become timezone-aware.

ALTER TABLE collection_schedules ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE collection_schedules ALTER COLUMN created_at TYPE TIMESTAMPTZ;
ALTER TABLE collection_schedules ALTER COLUMN updated_at TYPE TIMESTAMPTZ;

ALTER TABLE collection_tracking ADD COLUMN IF NOT EXISTS collection_date DATE NOT NULL DEFAULT CURRENT_DATE;
ALTER TABLE collection_tracking ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ;
ALTER TABLE collection_tracking ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;
ALTER TABLE collection_tracking ALTER COLUMN created_at TYPE TIMESTAMPTZ;
ALTER TABLE collection_tracking ALTER COLUMN updated_at TYPE TIMESTAMPTZ;
-- Existing rows keep their date: use the day they were created
UPDATE collection_tracking SET collection_date = created_at::date
 WHERE collection_date = CURRENT_DATE AND created_at::date <> CURRENT_DATE;
ALTER TABLE collection_tracking DROP CONSTRAINT IF EXISTS collection_tracking_schedule_id_key;
ALTER TABLE collection_tracking DROP CONSTRAINT IF EXISTS collection_tracking_schedule_date_key;
ALTER TABLE collection_tracking ADD CONSTRAINT collection_tracking_schedule_date_key UNIQUE (schedule_id, collection_date);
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

ALTER TABLE cleanup_events ADD COLUMN IF NOT EXISTS end_time TIME;
ALTER TABLE cleanup_events ADD COLUMN IF NOT EXISTS latitude NUMERIC(9,6);
ALTER TABLE cleanup_events ADD COLUMN IF NOT EXISTS longitude NUMERIC(9,6);
ALTER TABLE cleanup_events ADD COLUMN IF NOT EXISTS max_participants INT;
ALTER TABLE cleanup_events ALTER COLUMN created_at TYPE TIMESTAMPTZ;
ALTER TABLE cleanup_events ALTER COLUMN updated_at TYPE TIMESTAMPTZ;
ALTER TABLE cleanup_events DROP CONSTRAINT IF EXISTS cleanup_events_max_check;
ALTER TABLE cleanup_events ADD CONSTRAINT cleanup_events_max_check CHECK (max_participants IS NULL OR max_participants > 0);
ALTER TABLE cleanup_events DROP CONSTRAINT IF EXISTS cleanup_events_time_check;
ALTER TABLE cleanup_events ADD CONSTRAINT cleanup_events_time_check CHECK (end_time IS NULL OR end_time > start_time);

ALTER TABLE cleanup_signups ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;
ALTER TABLE cleanup_signups ALTER COLUMN signup_date TYPE TIMESTAMPTZ;
ALTER TABLE cleanup_signups DROP CONSTRAINT IF EXISTS cleanup_signups_status_check;
ALTER TABLE cleanup_signups ADD CONSTRAINT cleanup_signups_status_check CHECK (status IN ('registered','cancelled','attended'));
CREATE INDEX IF NOT EXISTS idx_cleanup_signups_resident ON cleanup_signups(resident_id);
