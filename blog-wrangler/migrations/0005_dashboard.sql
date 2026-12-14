CREATE TABLE IF NOT EXISTS daily_summaries (
 day TEXT PRIMARY KEY, start_ms INTEGER NOT NULL, end_ms INTEGER NOT NULL,
 summary TEXT, status TEXT NOT NULL, error TEXT, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS visitor_profiles (
 id TEXT PRIMARY KEY, token_hash TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
 avatar BLOB, avatar_type TEXT, avatar_version INTEGER NOT NULL DEFAULT 0,
 preset INTEGER NOT NULL DEFAULT 0, first_seen INTEGER NOT NULL, last_seen INTEGER NOT NULL,
 last_ip TEXT, observed_ms INTEGER NOT NULL DEFAULT 0, checkpoint INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_profiles_seen ON visitor_profiles(last_seen DESC);
CREATE TABLE IF NOT EXISTS device_states (
 device_id TEXT NOT NULL, at INTEGER NOT NULL, state TEXT NOT NULL, title TEXT,
 PRIMARY KEY(device_id, at)
);
CREATE INDEX IF NOT EXISTS idx_states_at ON device_states(at);
CREATE TABLE IF NOT EXISTS presence_tickets (
 ticket TEXT PRIMARY KEY, visitor_id TEXT NOT NULL, connection_id TEXT NOT NULL,
 auth_until INTEGER NOT NULL, expires_at INTEGER NOT NULL, auth_token TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_tickets_expiry ON presence_tickets(expires_at);
