-- Migration 002: core improvements (Jundy Tautjo - core and security)
-- Adds map centre coordinates to barangays, phone and updated_at to users,
-- timezone-aware timestamps and helpful indexes. Never deletes data.

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

ALTER TABLE barangays ADD COLUMN IF NOT EXISTS center_lat NUMERIC(9,6);
ALTER TABLE barangays ADD COLUMN IF NOT EXISTS center_lng NUMERIC(9,6);
ALTER TABLE barangays ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE barangays DROP CONSTRAINT IF EXISTS barangays_center_lat_check;
ALTER TABLE barangays ADD CONSTRAINT barangays_center_lat_check CHECK (center_lat IS NULL OR center_lat BETWEEN -90 AND 90);
ALTER TABLE barangays DROP CONSTRAINT IF EXISTS barangays_center_lng_check;
ALTER TABLE barangays ADD CONSTRAINT barangays_center_lng_check CHECK (center_lng IS NULL OR center_lng BETWEEN -180 AND 180);

ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(20);
ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
-- Existing values were written in the server's local time; PostgreSQL keeps that meaning.
ALTER TABLE users ALTER COLUMN created_at TYPE TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_barangay ON users(barangay_id);
