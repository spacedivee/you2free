CREATE TABLE fixture_operation (
 owner_id TEXT NOT NULL REFERENCES fixture_owner(id) ON DELETE RESTRICT,
 kind TEXT NOT NULL CHECK(kind='create'),
 operation_key TEXT NOT NULL,
 request_fingerprint TEXT NOT NULL CHECK(length(request_fingerprint)=64),
 item_id TEXT NOT NULL UNIQUE,
 expires_at_ms INTEGER NOT NULL,
 PRIMARY KEY(owner_id,kind,operation_key)
) STRICT;
