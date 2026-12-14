CREATE TABLE sleep_daily_stats (
  day TEXT NOT NULL, phone_id TEXT NOT NULL, computer_set TEXT NOT NULL,
  bedtime INTEGER, wake_time INTEGER, duration_ms INTEGER, switches INTEGER,
  confidence TEXT NOT NULL, source TEXT, algorithm_version INTEGER NOT NULL,
  computed_at INTEGER NOT NULL, dirty INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (algorithm_version,phone_id,computer_set,day)
) WITHOUT ROWID;
CREATE INDEX sleep_dirty ON sleep_daily_stats(algorithm_version,day) WHERE dirty=1;
CREATE INDEX sleep_day ON sleep_daily_stats(algorithm_version,day);

CREATE TABLE activity_daily_stats (
  day TEXT NOT NULL, device_id TEXT NOT NULL, duration_ms REAL NOT NULL,
  record_count INTEGER NOT NULL, algorithm_version INTEGER NOT NULL,
  computed_at INTEGER NOT NULL, dirty INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (algorithm_version,device_id,day)
) WITHOUT ROWID;
CREATE INDEX activity_dirty ON activity_daily_stats(algorithm_version,day) WHERE dirty=1;
CREATE TABLE activity_daily_apps (
  algorithm_version INTEGER NOT NULL, device_id TEXT NOT NULL, day TEXT NOT NULL,
  part INTEGER NOT NULL, distribution TEXT NOT NULL,
  PRIMARY KEY (algorithm_version,device_id,day,part)
) WITHOUT ROWID;

CREATE TABLE statistics_jobs (
  job TEXT NOT NULL, day TEXT NOT NULL, algorithm_version INTEGER NOT NULL,
  status TEXT NOT NULL, updated_at INTEGER NOT NULL, pending INTEGER DEFAULT 0,
  rows_read INTEGER DEFAULT 0, rows_written INTEGER DEFAULT 0,
  PRIMARY KEY(job,algorithm_version,day)
) WITHOUT ROWID;
CREATE TABLE dictionary_gc (
  kind TEXT PRIMARY KEY, cursor INTEGER NOT NULL DEFAULT 0,
  scanned INTEGER NOT NULL DEFAULT 0, ceiling INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE vitals_gc (id INTEGER PRIMARY KEY);
CREATE TRIGGER vitals_gc_insert AFTER INSERT ON activity_history
WHEN NEW.vitals_id IS NOT NULL
BEGIN
  DELETE FROM vitals_gc WHERE id=NEW.vitals_id;
END;
CREATE TRIGGER vitals_gc_update AFTER UPDATE OF vitals_id ON activity_history
WHEN NEW.vitals_id IS NOT NULL
BEGIN
  DELETE FROM vitals_gc WHERE id=NEW.vitals_id;
END;
