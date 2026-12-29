CREATE TABLE IF NOT EXISTS purchase_sessions (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL, label TEXT NOT NULL,
 confirmation TEXT NOT NULL, expires INTEGER NOT NULL, challenge TEXT UNIQUE NOT NULL
);
CREATE INDEX IF NOT EXISTS purchase_expiry ON purchase_sessions(expires);
