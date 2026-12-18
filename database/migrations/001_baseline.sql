-- Migration 001: baseline
-- The ORIGINAL schema.sql from the team repository (Jundy's core tables and
-- Hector's collection/cleanup/notification tables), unchanged except that the
-- first two CREATE TABLE statements now use IF NOT EXISTS so this file is safe
-- to run on a database that already has them.

CREATE TABLE IF NOT EXISTS barangays (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'resident'
    CHECK (role IN ('resident','collector','admin')),
  barangay_id INT REFERENCES barangays(id),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);


-- Garbage Collection Scheduling

CREATE TABLE IF NOT EXISTS collection_schedules (
    id SERIAL PRIMARY KEY,

    route_name VARCHAR(120) NOT NULL,

    collection_day VARCHAR(10) NOT NULL
        CHECK (collection_day IN (
            'Monday', 'Tuesday', 'Wednesday',
            'Thursday', 'Friday', 'Saturday', 'Sunday'
        )),

    collection_time TIME NOT NULL,

    barangay_id INT NOT NULL
        REFERENCES barangays(id) ON DELETE RESTRICT,

    assigned_collector_id INT NOT NULL
        REFERENCES users(id) ON DELETE RESTRICT,

    notes VARCHAR(500),

    created_by INT
        REFERENCES users(id) ON DELETE SET NULL,

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_collection_schedules_barangay
ON collection_schedules(barangay_id);

CREATE INDEX IF NOT EXISTS idx_collection_schedules_collector
ON collection_schedules(assigned_collector_id);


-- Garbage Collection Tracking

CREATE TABLE IF NOT EXISTS collection_tracking (
    id SERIAL PRIMARY KEY,

    schedule_id INT NOT NULL UNIQUE
        REFERENCES collection_schedules(id) ON DELETE CASCADE,

    collector_id INT NOT NULL
        REFERENCES users(id) ON DELETE RESTRICT,

    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'ongoing', 'collected')),

    remarks VARCHAR(500),

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);


--  Community Cleanup Events

CREATE TABLE IF NOT EXISTS cleanup_events (
    id SERIAL PRIMARY KEY,

    title VARCHAR(150) NOT NULL,

    description TEXT,

    barangay_id INT NOT NULL
        REFERENCES barangays(id) ON DELETE RESTRICT,

    event_date DATE NOT NULL,

    start_time TIME NOT NULL,

    location VARCHAR(255) NOT NULL,

    created_by INT
        REFERENCES users(id) ON DELETE SET NULL,

    status VARCHAR(20) NOT NULL DEFAULT 'scheduled'
        CHECK (status IN ('scheduled', 'completed', 'cancelled')),

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);


-- Community Cleanup Sign-ups

CREATE TABLE IF NOT EXISTS cleanup_signups (
    id SERIAL PRIMARY KEY,

    event_id INT NOT NULL
        REFERENCES cleanup_events(id) ON DELETE CASCADE,

    resident_id INT NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    signup_date TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    status VARCHAR(20) NOT NULL DEFAULT 'registered'
        CHECK (status IN ('registered', 'cancelled')),

    UNIQUE(event_id, resident_id)
);


-- Email Notification Logs

CREATE TABLE IF NOT EXISTS notification_logs (
    id SERIAL PRIMARY KEY,

    user_id INT
        REFERENCES users(id) ON DELETE SET NULL,

    notification_type VARCHAR(50) NOT NULL,

    subject VARCHAR(200) NOT NULL,

    message TEXT NOT NULL,

    recipient_email VARCHAR(150) NOT NULL,

    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'sent', 'failed')),

    sent_at TIMESTAMP,

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);


-- Database Indexes

CREATE INDEX IF NOT EXISTS idx_collection_tracking_schedule
ON collection_tracking(schedule_id);

CREATE INDEX IF NOT EXISTS idx_cleanup_events_barangay
ON cleanup_events(barangay_id);

CREATE INDEX IF NOT EXISTS idx_cleanup_events_date
ON cleanup_events(event_date);

CREATE INDEX IF NOT EXISTS idx_cleanup_signups_event
ON cleanup_signups(event_id);

CREATE INDEX IF NOT EXISTS idx_notification_logs_user
ON notification_logs(user_id);
