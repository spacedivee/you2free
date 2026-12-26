CREATE TABLE IF NOT EXISTS preview_sections (
 owner TEXT PRIMARY KEY REFERENCES preview_viewer(id) ON DELETE CASCADE,
 version INTEGER NOT NULL CHECK(version>0),
 enabled TEXT NOT NULL CHECK(json_valid(enabled))
) STRICT;
