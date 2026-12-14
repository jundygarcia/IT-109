# V3 release candidate

Baseline: uploaded IT-109-main(2).zip, including its historical TESTING_REPORT.md. The previous 97 API and 45 Postman passes are not new V3 results.

Changes: persistent bounded report email retry worker with PostgreSQL advisory locks, explicit email opt-in, SMTP timeouts, non-destructive migration, safer image signature and WebP dimension validation, mobile resident layout adjustments and responsive browser smoke checks. No runtime dependencies added. Existing teammate manual notification endpoint now respects the opt-in switch.

Verified in this environment: eight Node unit tests (three image and five mocked delivery tests), JavaScript syntax checks. PostgreSQL is not installed here; SQL migration, actual worker concurrency, live SMTP, full API/Postman and browser regression remain unverified for V3. Physical GPS, physical mobile browsers, production load, full image decoding and malware scanning remain outstanding. No production readiness claim. Base64 upload retained for compatibility. No GitHub changes made.

For local acceptance: apply migration; run npm test; run the full API/Postman/Chrome suite described in README; test a real authorized email recipient and verify sent status, retry timing and recovery; check physical GPS and mobile browsers; verify backups and load under representative deployment conditions. Keep email disabled during automated regression. Existing pending messages may be delivered when enabled; review recipients first.
