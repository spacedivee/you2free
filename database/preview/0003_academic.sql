CREATE TABLE IF NOT EXISTS preview_campus (
 owner TEXT PRIMARY KEY REFERENCES preview_viewer(id) ON DELETE CASCADE,
 campus TEXT
) STRICT;
CREATE TABLE IF NOT EXISTS preview_academic (
 owner TEXT PRIMARY KEY REFERENCES preview_viewer(id) ON DELETE CASCADE,
 version INTEGER NOT NULL CHECK(version>0),
 payload TEXT NOT NULL CHECK(json_valid(payload)),
 operation TEXT NOT NULL,
 updated INTEGER NOT NULL
) STRICT;
