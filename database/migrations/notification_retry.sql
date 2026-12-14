BEGIN;
ALTER TABLE notification_logs ADD COLUMN IF NOT EXISTS delivery_attempts integer NOT NULL DEFAULT 0 CHECK (delivery_attempts >= 0);
ALTER TABLE notification_logs ADD COLUMN IF NOT EXISTS next_attempt_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX IF NOT EXISTS idx_report_notification_retry ON notification_logs(next_attempt_at,id) WHERE notification_type='dumping_report_status' AND status='pending';
COMMIT;
