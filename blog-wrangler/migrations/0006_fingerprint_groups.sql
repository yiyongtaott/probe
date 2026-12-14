CREATE TABLE fingerprint_groups (
 id TEXT PRIMARY KEY, anchor_id TEXT NOT NULL, baseline TEXT NOT NULL,
 browser TEXT NOT NULL, platform TEXT NOT NULL, version INTEGER NOT NULL,
 canvas TEXT, webgl TEXT, audio TEXT, fonts TEXT,
 created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
 observed_ms INTEGER NOT NULL DEFAULT 0, checkpoint INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_fp_canvas ON fingerprint_groups(canvas,updated_at);
CREATE INDEX idx_fp_webgl ON fingerprint_groups(webgl,updated_at);
CREATE INDEX idx_fp_audio ON fingerprint_groups(audio,updated_at);
CREATE INDEX idx_fp_fonts ON fingerprint_groups(fonts,updated_at);
CREATE TABLE fingerprint_members (
 visitor_id TEXT PRIMARY KEY, group_id TEXT NOT NULL, joined_at INTEGER NOT NULL,
 legacy_ms INTEGER NOT NULL DEFAULT 0, match_status TEXT NOT NULL,
 FOREIGN KEY(group_id) REFERENCES fingerprint_groups(id)
);
CREATE INDEX idx_fp_members_group ON fingerprint_members(group_id);
CREATE TABLE fingerprint_observations (
 id INTEGER PRIMARY KEY AUTOINCREMENT, visitor_id TEXT NOT NULL,
 observed_at INTEGER NOT NULL, fingerprint TEXT NOT NULL, context TEXT NOT NULL,
 rule_version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX idx_fp_observations_visitor ON fingerprint_observations(visitor_id,observed_at DESC);
CREATE INDEX idx_fp_observations_age ON fingerprint_observations(observed_at);
CREATE TABLE fingerprint_throttle (visitor_id TEXT PRIMARY KEY, submitted_at INTEGER NOT NULL);
CREATE TABLE fingerprint_blocks (visitor_id TEXT PRIMARY KEY, created_at INTEGER NOT NULL);
