-- Display only. Never use this identifier for authorization or profile changes.
ALTER TABLE visitor_profiles ADD COLUMN account_display TEXT;
CREATE INDEX idx_profiles_display ON visitor_profiles(account_display) WHERE account_display IS NOT NULL;
