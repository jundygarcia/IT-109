CREATE TABLE barangays (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE users (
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

BEGIN;
CREATE TABLE IF NOT EXISTS dumping_reports (
 id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES users(id), barangay_id INT NOT NULL REFERENCES barangays(id),
 title VARCHAR(150) NOT NULL, description TEXT NOT NULL, waste_type TEXT NOT NULL CHECK(waste_type IN ('Household Waste','Plastic Waste','Construction Waste','Electronic Waste','Hazardous Waste','Mixed Waste','Other')),
 photo_url TEXT, latitude DOUBLE PRECISION NOT NULL CHECK(latitude BETWEEN -90 AND 90), longitude DOUBLE PRECISION NOT NULL CHECK(longitude BETWEEN -180 AND 180), address TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending','Under Review','In Progress','Resolved','Rejected')), admin_remarks TEXT, resolved_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS waste_segregation_logs (
 id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES users(id), barangay_id INT NOT NULL REFERENCES barangays(id), household_reference VARCHAR(150) NOT NULL,
 biodegradable_kg NUMERIC(12,3) NOT NULL CHECK(biodegradable_kg >= 0), recyclable_kg NUMERIC(12,3) NOT NULL CHECK(recyclable_kg >= 0), residual_kg NUMERIC(12,3) NOT NULL CHECK(residual_kg >= 0), special_waste_kg NUMERIC(12,3) NOT NULL CHECK(special_waste_kg >= 0),
 compliance_status TEXT NOT NULL CHECK(compliance_status IN ('Compliant','Partially Compliant','Non-Compliant')), notes TEXT, log_date DATE NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS dumping_report_status_history (id SERIAL PRIMARY KEY, report_id INT NOT NULL REFERENCES dumping_reports(id) ON DELETE CASCADE, changed_by INT NOT NULL REFERENCES users(id), previous_status TEXT, new_status TEXT NOT NULL, remarks TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS dumping_owner_idx ON dumping_reports(user_id,created_at);
CREATE INDEX IF NOT EXISTS dumping_barangay_idx ON dumping_reports(barangay_id,status);
CREATE INDEX IF NOT EXISTS segregation_owner_idx ON waste_segregation_logs(user_id,log_date);
CREATE INDEX IF NOT EXISTS segregation_barangay_idx ON waste_segregation_logs(barangay_id);
CREATE INDEX IF NOT EXISTS report_history_idx ON dumping_report_status_history(report_id);
COMMIT;
BEGIN;
ALTER TABLE notification_logs ADD COLUMN IF NOT EXISTS delivery_attempts integer NOT NULL DEFAULT 0 CHECK (delivery_attempts >= 0);
ALTER TABLE notification_logs ADD COLUMN IF NOT EXISTS next_attempt_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX IF NOT EXISTS idx_report_notification_retry ON notification_logs(next_attempt_at,id) WHERE notification_type='dumping_report_status' AND status='pending';
COMMIT;
