-- Journey schema. Users are keyed by Google's `sub`, never by email.
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT,
  name TEXT,
  created_at INTEGER NOT NULL,
  last_login_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);

-- One row per log: (user, day, habit). Deletes are soft so other devices learn about them.
CREATE TABLE IF NOT EXISTS logs (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL,            -- YYYY-MM-DD in the player's calendar
  habit TEXT NOT NULL,          -- exercise | steps | reading | drinking | eating
  value REAL NOT NULL,          -- 1 for a day log, a count for steps/calories/drinks
  deleted INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,  -- client time of the change (last write wins)
  synced_at INTEGER NOT NULL,   -- server time it arrived (drives "changes since")
  PRIMARY KEY (user_id, day, habit)
);
CREATE INDEX IF NOT EXISTS logs_sync ON logs(user_id, synced_at);

-- Small documents: 'settings' (habits, targets, rest, reminders) and 'game' (gear, boss progress).
CREATE TABLE IF NOT EXISTS docs (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  synced_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, key)
);

-- Web Push subscriptions, one per device.
CREATE TABLE IF NOT EXISTS push_subs (
  endpoint TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  prefs TEXT NOT NULL,          -- {on, time, streak, recap, tz}
  last_checkin_day TEXT,
  last_recap_day TEXT,
  sent_day TEXT,
  sent_count INTEGER NOT NULL DEFAULT 0,
  message TEXT,
  message_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS push_user ON push_subs(user_id);
