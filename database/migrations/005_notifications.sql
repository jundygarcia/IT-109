-- Migration 005: notifications (Hector)
-- Adds in-app notifications and extends the e-mail delivery log with a
-- channel, a "skipped" status (e-mail not configured) and an error message.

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

ALTER TABLE notification_logs ADD COLUMN IF NOT EXISTS notification_id INT REFERENCES notifications(id) ON DELETE SET NULL;
ALTER TABLE notification_logs ADD COLUMN IF NOT EXISTS channel VARCHAR(10) NOT NULL DEFAULT 'email';
ALTER TABLE notification_logs ADD COLUMN IF NOT EXISTS error_message VARCHAR(500);
ALTER TABLE notification_logs ALTER COLUMN sent_at TYPE TIMESTAMPTZ;
ALTER TABLE notification_logs ALTER COLUMN created_at TYPE TIMESTAMPTZ;
ALTER TABLE notification_logs DROP CONSTRAINT IF EXISTS notification_logs_status_check;
ALTER TABLE notification_logs ADD CONSTRAINT notification_logs_status_check CHECK (status IN ('pending','sent','failed','skipped'));
ALTER TABLE notification_logs DROP CONSTRAINT IF EXISTS notification_logs_channel_check;
ALTER TABLE notification_logs ADD CONSTRAINT notification_logs_channel_check CHECK (channel IN ('email','sms'));
CREATE INDEX IF NOT EXISTS idx_notification_logs_status ON notification_logs(status);
