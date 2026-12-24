CREATE TABLE fixture_owner (
 id TEXT PRIMARY KEY NOT NULL, label TEXT NOT NULL CHECK(length(trim(label)) BETWEEN 1 AND 80)
) STRICT;
CREATE TABLE fixture_item (
 id TEXT PRIMARY KEY NOT NULL,
 owner_id TEXT NOT NULL REFERENCES fixture_owner(id) ON DELETE RESTRICT,
 label TEXT NOT NULL CHECK(label=trim(label) AND length(label) BETWEEN 1 AND 80),
 start_at_ms INTEGER NOT NULL CHECK(start_at_ms>=0),
 end_at_ms INTEGER NOT NULL CHECK(end_at_ms>start_at_ms AND end_at_ms-start_at_ms<=7948800000),
 version INTEGER NOT NULL DEFAULT 1 CHECK(version>=1),
 created_at_ms INTEGER NOT NULL,
 updated_at_ms INTEGER NOT NULL CHECK(updated_at_ms>=created_at_ms)
) STRICT;
CREATE INDEX fixture_range ON fixture_item(owner_id,start_at_ms,id);
