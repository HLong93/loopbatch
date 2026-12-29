CREATE TABLE IF NOT EXISTS waffo_intents (
 ref TEXT PRIMARY KEY, scope TEXT NOT NULL, owner TEXT NOT NULL, sku TEXT NOT NULL,
 product TEXT NOT NULL, cents INTEGER NOT NULL, created INTEGER NOT NULL,
 provider_order TEXT, UNIQUE(scope,provider_order)
);
CREATE INDEX IF NOT EXISTS waffo_owner ON waffo_intents(scope,owner);
CREATE TABLE IF NOT EXISTS waffo_entries (
 scope TEXT NOT NULL, kind TEXT NOT NULL, event TEXT NOT NULL, ref TEXT NOT NULL,
 payment TEXT NOT NULL, occurred INTEGER NOT NULL, expires INTEGER NOT NULL,
 PRIMARY KEY(scope,kind,event)
);
CREATE INDEX IF NOT EXISTS waffo_ref ON waffo_entries(ref,kind);
CREATE TABLE IF NOT EXISTS waffo_uses (
 ref TEXT NOT NULL, action TEXT NOT NULL, PRIMARY KEY(ref,action)
);

CREATE TABLE IF NOT EXISTS purchase_sessions (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL, label TEXT NOT NULL,
 confirmation TEXT NOT NULL, expires INTEGER NOT NULL, challenge TEXT UNIQUE NOT NULL
);
CREATE INDEX IF NOT EXISTS purchase_expiry ON purchase_sessions(expires);
