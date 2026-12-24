CREATE TABLE IF NOT EXISTS preview_event (
 owner TEXT NOT NULL REFERENCES preview_viewer(id) ON DELETE CASCADE,
 id TEXT NOT NULL,
 version INTEGER NOT NULL CHECK(version>0),
 digest TEXT NOT NULL,
 first_day TEXT NOT NULL,
 last_day TEXT NOT NULL,
 payload TEXT CHECK(payload IS NULL OR json_valid(payload)),
 PRIMARY KEY(owner,id)
) STRICT;
CREATE INDEX IF NOT EXISTS preview_range ON preview_event(owner,last_day,first_day) WHERE payload IS NOT NULL;
CREATE TABLE IF NOT EXISTS preview_revision (
 owner TEXT PRIMARY KEY REFERENCES preview_viewer(id) ON DELETE CASCADE,
 revision INTEGER NOT NULL
) STRICT;
