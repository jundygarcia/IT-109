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
