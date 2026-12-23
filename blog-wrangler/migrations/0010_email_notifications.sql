-- 0010: visitor arrival email reminders and per-account delivery settings
CREATE TABLE IF NOT EXISTS user_email_settings (
    username TEXT PRIMARY KEY,
    enabled INTEGER NOT NULL DEFAULT 1,
    recipient TEXT NOT NULL DEFAULT '2314063607@qq.com',
    updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS visitor_notify_state (
    visitor_id TEXT PRIMARY KEY,
    last_notified_at INTEGER NOT NULL
);
