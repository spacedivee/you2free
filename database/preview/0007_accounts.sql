CREATE TABLE IF NOT EXISTS yf_account(
 owner TEXT PRIMARY KEY,
 handle TEXT NOT NULL UNIQUE,
 person TEXT NOT NULL UNIQUE,
 credential TEXT UNIQUE,
 public_key TEXT,
 counter INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE TABLE IF NOT EXISTS yf_nonce(
 id TEXT PRIMARY KEY, challenge TEXT NOT NULL, handle TEXT, expires INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS yf_nonce_expiry ON yf_nonce(expires);
CREATE TABLE IF NOT EXISTS yf_session(
 digest TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES yf_account(owner), expires INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS yf_session_expiry ON yf_session(expires);
INSERT OR IGNORE INTO preview_viewer(id,expires,updated) VALUES('network',9007199254740991,0);
CREATE INDEX IF NOT EXISTS yf_chat_sender ON preview_dm(sender,seq);
CREATE INDEX IF NOT EXISTS yf_chat_recipient ON preview_dm(recipient,seq);
