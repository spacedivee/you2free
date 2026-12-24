CREATE TABLE IF NOT EXISTS preview_viewer (
 id TEXT PRIMARY KEY NOT NULL,
 expires INTEGER NOT NULL,
 name TEXT NOT NULL DEFAULT '' CHECK(length(name)<=60),
 bio TEXT NOT NULL DEFAULT '' CHECK(length(bio)<=250),
 profile_version INTEGER NOT NULL DEFAULT 1 CHECK(profile_version>0),
 avatar TEXT,
 school TEXT CHECK(school IN ('cegep','none')),
 visible INTEGER CHECK(visible IN (0,1)),
 sharing INTEGER CHECK(sharing IN (0,1)),
 discovery INTEGER CHECK(discovery IN (0,1)),
 timezone TEXT,
 notifications INTEGER CHECK(notifications IN (0,1)),
 version INTEGER NOT NULL DEFAULT 1 CHECK(version>0),
 requirements INTEGER NOT NULL DEFAULT 1,
 completed INTEGER,
 updated INTEGER NOT NULL,
 CHECK(completed IS NULL OR (length(trim(name))>0 AND school IS NOT NULL AND visible IS NOT NULL AND sharing IS NOT NULL AND discovery IS NOT NULL AND timezone IS NOT NULL AND notifications IS NOT NULL))
) STRICT;
CREATE TABLE IF NOT EXISTS preview_media (
 id TEXT PRIMARY KEY NOT NULL,
 owner TEXT NOT NULL REFERENCES preview_viewer(id) ON DELETE RESTRICT,
 operation TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('pending','active','retired')),
 bytes INTEGER NOT NULL CHECK(bytes BETWEEN 1 AND 204800),
 created INTEGER NOT NULL,
 UNIQUE(owner,operation)
) STRICT;
CREATE INDEX IF NOT EXISTS preview_media_cleanup ON preview_media(status,created);
CREATE INDEX IF NOT EXISTS preview_expiry ON preview_viewer(expires);
