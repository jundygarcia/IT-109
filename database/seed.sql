-- =====================================================================
-- EcoSync - DEMONSTRATION / SAMPLE DATA  (optional)
--
-- Everything created here is FICTIONAL sample data for the class demo:
--   * every demo account uses an e-mail ending in  @ecosync.demo
--   * every demo barangay name ends in  (Demo)
-- so it can always be told apart from real user-generated data, and
-- database/reset_demo_data.sql can remove exactly these rows later.
--
-- All demo accounts use the password:  EcoSync@2026
-- (bcrypt hash below; change or delete these accounts before real use)
--
-- Safe to re-run: if the demo admin already exists, nothing is inserted.
-- Run AFTER schema.sql (pgAdmin: Query Tool -> open file -> F5)
-- or with:  npm run db:seed
-- =====================================================================

DO $$
DECLARE
  pw  CONSTANT TEXT := '$2b$10$nHs0BTJhAs6A4umATktYPePOA23SFwHO4UQKUn7gOvChUIwNLxYZG';
  b1 INT; b2 INT; b3 INT; b4 INT;
  admin_id INT; col1 INT; col2 INT;
  r1 INT; r2 INT; r3 INT; r4 INT; r5 INT;
  s_id INT; t_id INT; rep INT; ev1 INT; ev2 INT; ev3 INT;
  wk INT; d DATE;
BEGIN
  IF EXISTS (SELECT 1 FROM users WHERE email = 'admin@ecosync.demo') THEN
    RAISE NOTICE 'Demo data already present - nothing inserted.';
    RETURN;
  END IF;

  -- ---------------- Barangays (fictional, with map centres) ----------------
  INSERT INTO barangays (name, center_lat, center_lng) VALUES ('San Isidro (Demo)', 14.6010, 120.9830) RETURNING id INTO b1;
  INSERT INTO barangays (name, center_lat, center_lng) VALUES ('Malinis (Demo)', 14.5945, 120.9905) RETURNING id INTO b2;
  INSERT INTO barangays (name, center_lat, center_lng) VALUES ('Bagong Pag-asa (Demo)', 14.6060, 120.9920) RETURNING id INTO b3;
  INSERT INTO barangays (name, center_lat, center_lng) VALUES ('Luntian (Demo)', 14.5920, 120.9790) RETURNING id INTO b4;

  -- ---------------- Users ----------------
  INSERT INTO users (full_name, email, password_hash, role, barangay_id, phone)
    VALUES ('Demo Administrator', 'admin@ecosync.demo', pw, 'admin', NULL, '0917 000 0001') RETURNING id INTO admin_id;
  INSERT INTO users (full_name, email, password_hash, role, barangay_id, phone)
    VALUES ('Rico Santos', 'collector@ecosync.demo', pw, 'collector', b1, '0917 000 0002') RETURNING id INTO col1;
  INSERT INTO users (full_name, email, password_hash, role, barangay_id, phone)
    VALUES ('Lito Ramos', 'collector2@ecosync.demo', pw, 'collector', b3, '0917 000 0003') RETURNING id INTO col2;
  INSERT INTO users (full_name, email, password_hash, role, barangay_id, phone)
    VALUES ('Maria Dela Cruz', 'resident@ecosync.demo', pw, 'resident', b1, '0917 000 0004') RETURNING id INTO r1;
  INSERT INTO users (full_name, email, password_hash, role, barangay_id)
    VALUES ('Jose Reyes', 'resident2@ecosync.demo', pw, 'resident', b2) RETURNING id INTO r2;
  INSERT INTO users (full_name, email, password_hash, role, barangay_id)
    VALUES ('Ana Lim', 'resident3@ecosync.demo', pw, 'resident', b3) RETURNING id INTO r3;
  INSERT INTO users (full_name, email, password_hash, role, barangay_id)
    VALUES ('Paolo Garcia', 'resident4@ecosync.demo', pw, 'resident', b4) RETURNING id INTO r4;
  INSERT INTO users (full_name, email, password_hash, role, barangay_id, is_active)
    VALUES ('Inactive Sample', 'inactive@ecosync.demo', pw, 'resident', b2, FALSE) RETURNING id INTO r5;

  -- ---------------- Illegal dumping reports (spread over 6 months) ----------------
  INSERT INTO dumping_reports (resident_id, barangay_id, title, description, latitude, longitude, address, status, admin_remarks, created_at, resolved_at)
  VALUES
   (r1, b1, 'Garbage pile near the creek', 'Plastic bags and food waste dumped beside the creek bank. It smells bad and blocks water flow.', 14.601420, 120.983510, 'Creek side, San Isidro (Demo)', 'resolved', 'Cleared by the barangay team.', CURRENT_DATE - 150, CURRENT_DATE - 140),
   (r1, b1, 'Construction debris on the sidewalk', 'Broken hollow blocks and sacks of cement waste left on the sidewalk for a week.', 14.600800, 120.982900, 'Main road, San Isidro (Demo)', 'resolved', 'Owner was found and removed the debris.', CURRENT_DATE - 120, CURRENT_DATE - 110),
   (r2, b2, 'Burning of plastic waste', 'Someone burns plastic waste every night behind the market. Smoke enters nearby houses.', 14.594700, 120.990800, 'Behind the public market, Malinis (Demo)', 'in_progress', 'Barangay tanod assigned to monitor at night.', CURRENT_DATE - 95, NULL),
   (r3, b3, 'Dumping at the vacant lot', 'Household garbage is thrown at the vacant lot every weekend. Stray dogs scatter the trash.', 14.606300, 120.992400, 'Vacant lot, Bagong Pag-asa (Demo)', 'resolved', 'Lot fenced and a sign was posted.', CURRENT_DATE - 80, CURRENT_DATE - 60),
   (r3, b3, 'Dumping at the vacant lot again', 'Trash is back at the same vacant lot. Mostly diapers and food containers.', 14.606350, 120.992450, 'Vacant lot, Bagong Pag-asa (Demo)', 'under_review', NULL, CURRENT_DATE - 40, NULL),
   (r3, b3, 'Vacant lot dumping - third time', 'Large bags of mixed waste. Please check the CCTV of the nearby store.', 14.606280, 120.992380, 'Vacant lot, Bagong Pag-asa (Demo)', 'pending', NULL, CURRENT_DATE - 6, NULL),
   (r4, b4, 'Old furniture by the basketball court', 'A broken sofa and cabinet were left next to the basketball court.', 14.592100, 120.979300, 'Basketball court, Luntian (Demo)', 'rejected', 'Duplicate of a report already handled by the city.', CURRENT_DATE - 70, NULL),
   (r4, b4, 'Clogged drainage with plastic', 'Drainage canal full of plastic bottles. Flooding happens when it rains.', 14.591700, 120.978800, 'Drainage canal, Luntian (Demo)', 'in_progress', 'Declogging scheduled.', CURRENT_DATE - 25, NULL),
   (r2, b2, 'Market waste on the road', 'Vegetable waste and boxes left on the road after market hours.', 14.594900, 120.990600, 'Market road, Malinis (Demo)', 'pending', NULL, CURRENT_DATE - 3, NULL),
   (r1, b1, 'Dead animal and trash near school', 'Trash and a dead animal near the elementary school gate. Children pass here every morning.', 14.601900, 120.984100, 'School gate, San Isidro (Demo)', 'pending', NULL, CURRENT_DATE - 1, NULL),
   (r2, b2, 'Burning again behind the market', 'The burning continues. Photos taken last night.', 14.594650, 120.990750, 'Behind the public market, Malinis (Demo)', 'under_review', NULL, CURRENT_DATE - 12, NULL),
   (r4, b4, 'Sacks of garbage on the riverbank', 'About 10 sacks of garbage left on the riverbank.', 14.592400, 120.978200, 'Riverbank, Luntian (Demo)', 'resolved', 'Collected during the river cleanup.', CURRENT_DATE - 35, CURRENT_DATE - 20);

  -- Status history that matches each report's current status
  INSERT INTO report_status_history (report_id, old_status, new_status, changed_by, remarks, changed_at)
  SELECT id, NULL, 'pending', resident_id, 'Report submitted', created_at FROM dumping_reports WHERE resident_id IN (r1, r2, r3, r4);
  INSERT INTO report_status_history (report_id, old_status, new_status, changed_by, remarks, changed_at)
  SELECT id, 'pending', 'under_review', admin_id, 'Report received and checked', created_at + INTERVAL '1 day'
  FROM dumping_reports WHERE resident_id IN (r1, r2, r3, r4) AND status IN ('under_review','in_progress','resolved');
  INSERT INTO report_status_history (report_id, old_status, new_status, changed_by, remarks, changed_at)
  SELECT id, 'under_review', 'in_progress', admin_id, 'Team assigned', created_at + INTERVAL '2 days'
  FROM dumping_reports WHERE resident_id IN (r1, r2, r3, r4) AND status IN ('in_progress','resolved');
  INSERT INTO report_status_history (report_id, old_status, new_status, changed_by, remarks, changed_at)
  SELECT id, 'in_progress', 'resolved', admin_id, admin_remarks, resolved_at
  FROM dumping_reports WHERE resident_id IN (r1, r2, r3, r4) AND status = 'resolved';
  INSERT INTO report_status_history (report_id, old_status, new_status, changed_by, remarks, changed_at)
  SELECT id, 'pending', 'rejected', admin_id, admin_remarks, created_at + INTERVAL '1 day'
  FROM dumping_reports WHERE resident_id IN (r1, r2, r3, r4) AND status = 'rejected';

  -- ---------------- Waste segregation logs (household + area) ----------------
  FOR wk IN 0..23 LOOP
    d := CURRENT_DATE - (wk * 7);
    INSERT INTO segregation_logs (barangay_id, logged_by, log_type, household_or_area, log_date, compliance_status, biodegradable_kg, recyclable_kg, residual_kg, special_kg, notes)
    VALUES (b1, r1, 'household', 'Dela Cruz household', d,
            CASE WHEN wk % 5 = 0 THEN 'partially_compliant' ELSE 'compliant' END,
            3.5 + (wk % 3), 1.2 + (wk % 2) * 0.5, 0.8, CASE WHEN wk % 6 = 0 THEN 0.3 ELSE 0 END, NULL);
    IF wk % 2 = 0 THEN
      INSERT INTO segregation_logs (barangay_id, logged_by, log_type, household_or_area, log_date, compliance_status, biodegradable_kg, recyclable_kg, residual_kg, special_kg, notes)
      VALUES (b2, r2, 'household', 'Reyes household', d,
              CASE WHEN wk % 4 = 0 THEN 'non_compliant' WHEN wk % 4 = 2 THEN 'partially_compliant' ELSE 'compliant' END,
              2.0, 0.6, 2.4, 0, CASE WHEN wk % 4 = 0 THEN 'Mixed waste in one bag' ELSE NULL END);
      INSERT INTO segregation_logs (barangay_id, logged_by, log_type, household_or_area, log_date, compliance_status, biodegradable_kg, recyclable_kg, residual_kg, special_kg, notes)
      VALUES (b1, col1, 'area', 'Purok 1 - San Isidro (Demo)', d,
              CASE WHEN wk % 3 = 0 THEN 'partially_compliant' ELSE 'compliant' END,
              45, 18, 22, 1.5, 'Weekly area inspection');
      INSERT INTO segregation_logs (barangay_id, logged_by, log_type, household_or_area, log_date, compliance_status, biodegradable_kg, recyclable_kg, residual_kg, special_kg, notes)
      VALUES (b3, col2, 'area', 'Purok 3 - Bagong Pag-asa (Demo)', d,
              CASE WHEN wk % 3 = 0 THEN 'non_compliant' WHEN wk % 3 = 1 THEN 'partially_compliant' ELSE 'compliant' END,
              38, 10, 30, 0.5, 'Weekly area inspection');
    END IF;
    IF wk % 3 = 0 THEN
      INSERT INTO segregation_logs (barangay_id, logged_by, log_type, household_or_area, log_date, compliance_status, biodegradable_kg, recyclable_kg, residual_kg, special_kg)
      VALUES (b4, r4, 'household', 'Garcia household', d, CASE WHEN wk % 2 = 0 THEN 'compliant' ELSE 'partially_compliant' END, 2.8, 1.0, 1.1, 0);
    END IF;
  END LOOP;

  -- ---------------- Collection schedules ----------------
  INSERT INTO collection_schedules (route_name, collection_day, collection_time, barangay_id, assigned_collector_id, notes, created_by) VALUES
    ('San Isidro Route A - Biodegradable', 'Monday',    '06:00', b1, col1, 'Biodegradable waste only', admin_id),
    ('San Isidro Route A - Residual',      'Thursday',  '06:00', b1, col1, 'Residual and recyclables', admin_id),
    ('Malinis Market Route',               'Tuesday',   '05:30', b2, col1, 'Start at the public market', admin_id),
    ('Bagong Pag-asa Route B',             'Wednesday', '07:00', b3, col2, NULL, admin_id),
    ('Bagong Pag-asa Route B - Residual',  'Saturday',  '07:00', b3, col2, NULL, admin_id),
    ('Luntian Riverside Route',            'Friday',    '06:30', b4, col2, 'Narrow streets - use small truck', admin_id);

  -- Tracking history for the past 20 weeks (most collected, a few missed/pending)
  FOR s_id IN SELECT id FROM collection_schedules WHERE created_by = admin_id LOOP
    FOR wk IN 1..20 LOOP
      SELECT (date_trunc('week', CURRENT_DATE)::date - wk * 7)
             + (CASE cs.collection_day WHEN 'Monday' THEN 0 WHEN 'Tuesday' THEN 1 WHEN 'Wednesday' THEN 2
                  WHEN 'Thursday' THEN 3 WHEN 'Friday' THEN 4 WHEN 'Saturday' THEN 5 ELSE 6 END)
        INTO d FROM collection_schedules cs WHERE cs.id = s_id;
      INSERT INTO collection_tracking (schedule_id, collector_id, collection_date, status, remarks, started_at, completed_at, created_at)
      SELECT s_id, cs.assigned_collector_id, d,
             CASE WHEN (s_id * 3 + wk * 5) % (6 + s_id % 5) = 0 THEN 'pending' ELSE 'collected' END,
             CASE WHEN (s_id * 3 + wk * 5) % (6 + s_id % 5) = 0 THEN 'Truck under repair - not collected' ELSE NULL END,
             CASE WHEN (s_id * 3 + wk * 5) % (6 + s_id % 5) = 0 THEN NULL ELSE d + cs.collection_time END,
             CASE WHEN (s_id * 3 + wk * 5) % (6 + s_id % 5) = 0 THEN NULL ELSE d + cs.collection_time + INTERVAL '3 hours' END,
             d
      FROM collection_schedules cs WHERE cs.id = s_id
      RETURNING id INTO t_id;
      INSERT INTO collection_status_history (tracking_id, old_status, new_status, changed_by, remarks, changed_at)
      SELECT t_id, NULL, 'pending', admin_id, 'Tracking record created', d;
      INSERT INTO collection_status_history (tracking_id, old_status, new_status, changed_by, changed_at)
      SELECT t_id, 'pending', 'ongoing', collector_id, started_at FROM collection_tracking WHERE id = t_id AND status = 'collected';
      INSERT INTO collection_status_history (tracking_id, old_status, new_status, changed_by, changed_at)
      SELECT t_id, 'ongoing', 'collected', collector_id, completed_at FROM collection_tracking WHERE id = t_id AND status = 'collected';
    END LOOP;
  END LOOP;

  -- ---------------- Community cleanup events ----------------
  INSERT INTO cleanup_events (title, description, barangay_id, event_date, start_time, end_time, location, latitude, longitude, max_participants, created_by, status)
  VALUES ('Riverbank Cleanup Drive', 'Bring gloves. Sacks and snacks will be provided.', b4, CURRENT_DATE - 21, '06:00', '10:00', 'Riverbank, Luntian (Demo)', 14.592400, 120.978200, 50, admin_id, 'completed')
  RETURNING id INTO ev1;
  INSERT INTO cleanup_events (title, description, barangay_id, event_date, start_time, end_time, location, latitude, longitude, max_participants, created_by, status)
  VALUES ('Creek and Canal Cleanup', 'Help clear the creek before the rainy season.', b1, CURRENT_DATE + 7, '06:30', '10:30', 'Creek side, San Isidro (Demo)', 14.601420, 120.983510, 40, admin_id, 'scheduled')
  RETURNING id INTO ev2;
  INSERT INTO cleanup_events (title, description, barangay_id, event_date, start_time, end_time, location, latitude, longitude, max_participants, created_by, status)
  VALUES ('Market Area Clean-up Day', 'Joint cleanup with market vendors.', b2, CURRENT_DATE + 14, '15:00', '18:00', 'Public market, Malinis (Demo)', 14.594700, 120.990800, NULL, admin_id, 'scheduled')
  RETURNING id INTO ev3;

  INSERT INTO cleanup_signups (event_id, resident_id, status, signup_date) VALUES
    (ev1, r4, 'attended', CURRENT_DATE - 30), (ev1, r1, 'attended', CURRENT_DATE - 28),
    (ev1, r2, 'registered', CURRENT_DATE - 27), (ev1, r3, 'attended', CURRENT_DATE - 26),
    (ev2, r1, 'registered', CURRENT_DATE - 2), (ev2, r3, 'registered', CURRENT_DATE - 1),
    (ev3, r2, 'registered', CURRENT_DATE - 1);

  -- ---------------- A few in-app notifications ----------------
  INSERT INTO notifications (user_id, type, title, message, link, created_at) VALUES
    (r1, 'schedule_alert', 'Garbage collection schedule', 'San Isidro Route A - Biodegradable: every Monday at 6:00 AM. Please put out segregated waste before this time.', '/schedules.html', CURRENT_DATE - 10),
    (r1, 'cleanup_event', 'New community cleanup event', 'Join us: "Creek and Canal Cleanup". Register in EcoSync to join.', '/cleanups.html', CURRENT_DATE - 3),
    (r1, 'report_status', 'Your report is now resolved', 'Your illegal dumping report "Construction debris on the sidewalk" was updated to "resolved".', '/reports.html', CURRENT_DATE - 110),
    (col1, 'schedule_assigned', 'Collection schedule created', 'You are assigned to Malinis Market Route: every Tuesday at 5:30 AM.', '/collector.html', CURRENT_DATE - 30),
    (admin_id, 'report_submitted', 'New illegal dumping report', '"Dead animal and trash near school" was reported in San Isidro (Demo).', '/manage-reports.html', CURRENT_DATE - 1);
  UPDATE notifications SET is_read = TRUE, read_at = created_at + INTERVAL '1 hour'
   WHERE user_id = r1 AND type = 'report_status';

  RAISE NOTICE 'EcoSync demo data inserted. Log in with any @ecosync.demo account, password EcoSync@2026';
END $$;
