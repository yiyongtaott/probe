ALTER TABLE visitor_profiles ADD COLUMN timing TEXT;
ALTER TABLE fingerprint_groups ADD COLUMN timing TEXT;
ALTER TABLE visitor_profiles ADD COLUMN last_ipv4 TEXT;
UPDATE visitor_profiles SET last_ipv4=last_ip WHERE last_ip LIKE '%.%.%.%' AND last_ip NOT LIKE '%:%';
