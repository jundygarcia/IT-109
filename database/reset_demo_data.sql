-- =====================================================================
-- OPTIONAL and DESTRUCTIVE: removes ONLY the demonstration data created
-- by seed.sql (accounts ending in @ecosync.demo and barangays ending in
-- "(Demo)") together with every record that belongs to them.
--
-- Real accounts and real barangays are NOT touched, unless a real record
-- points to a demo barangay (for example a real resident who selected
-- "San Isidro (Demo)"). Such barangays are kept and reported below.
--
-- Run only when you want a clean database:
--   pgAdmin: Query Tool -> open this file -> F5
--   or:      npm run db:reset-demo -- --yes
-- =====================================================================
BEGIN;

CREATE TEMP TABLE demo_users ON COMMIT DROP AS
  SELECT id FROM users WHERE email LIKE '%@ecosync.demo';
CREATE TEMP TABLE demo_barangays ON COMMIT DROP AS
  SELECT id FROM barangays WHERE name LIKE '%(Demo)';

DELETE FROM notifications       WHERE user_id IN (SELECT id FROM demo_users);
DELETE FROM notification_logs   WHERE user_id IN (SELECT id FROM demo_users);
DELETE FROM cleanup_signups     WHERE resident_id IN (SELECT id FROM demo_users);
DELETE FROM cleanup_events      WHERE created_by IN (SELECT id FROM demo_users)
                                   OR barangay_id IN (SELECT id FROM demo_barangays);
DELETE FROM collection_schedules WHERE assigned_collector_id IN (SELECT id FROM demo_users)
                                   OR barangay_id IN (SELECT id FROM demo_barangays);
DELETE FROM segregation_logs    WHERE logged_by IN (SELECT id FROM demo_users)
                                   OR barangay_id IN (SELECT id FROM demo_barangays);
DELETE FROM dumping_reports     WHERE resident_id IN (SELECT id FROM demo_users)
                                   OR barangay_id IN (SELECT id FROM demo_barangays);
DELETE FROM users               WHERE id IN (SELECT id FROM demo_users);
DELETE FROM barangays b         WHERE b.id IN (SELECT id FROM demo_barangays)
                                  AND NOT EXISTS (SELECT 1 FROM users u WHERE u.barangay_id = b.id);

SELECT name AS demo_barangay_kept_because_real_users_use_it
FROM barangays WHERE name LIKE '%(Demo)';

COMMIT;
