CREATE TABLE devices (id TEXT PRIMARY KEY,status TEXT,last_seen INTEGER,updated_at TEXT,last_ip TEXT,lan TEXT,wifi TEXT,battery TEXT);
CREATE TABLE messages (id INTEGER PRIMARY KEY AUTOINCREMENT,user TEXT,content TEXT,timestamp INTEGER,session_id TEXT);
CREATE TABLE online_users (session_id TEXT PRIMARY KEY,user_name TEXT,last_seen INTEGER,ip TEXT);
CREATE TABLE activity_history (id INTEGER PRIMARY KEY AUTOINCREMENT,device_id TEXT NOT NULL,window_title TEXT NOT NULL,lan TEXT,wifi TEXT,battery TEXT,recorded_at INTEGER NOT NULL,started_at INTEGER,duration_ms INTEGER);
CREATE INDEX idx_history_device_time ON activity_history(device_id,recorded_at DESC);
CREATE INDEX idx_history_time ON activity_history(recorded_at DESC);
