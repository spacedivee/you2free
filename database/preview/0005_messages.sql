-- Private local simulations only. Each accepted friendship has a new edge ID.
CREATE TABLE IF NOT EXISTS preview_dm (
 seq INTEGER PRIMARY KEY AUTOINCREMENT,
 owner TEXT NOT NULL REFERENCES preview_viewer(id) ON DELETE CASCADE,
 edge TEXT NOT NULL,
 sender TEXT NOT NULL,
 recipient TEXT NOT NULL CHECK(recipient<>sender),
 id TEXT NOT NULL CHECK(length(id)=36),
 body TEXT NOT NULL CHECK(length(CAST(body AS BLOB)) BETWEEN 1 AND 2000 AND length(trim(body))>0),
 sent INTEGER NOT NULL,
 seen INTEGER CHECK(seen IS NULL OR (seen>=sent AND seen<sent+2592000000)),
 expires INTEGER NOT NULL CHECK(expires=COALESCE(seen+86400000,sent+2592000000)),
 UNIQUE(owner,sender,id)
) STRICT;
CREATE INDEX IF NOT EXISTS preview_dm_history ON preview_dm(owner,edge,seq);
CREATE INDEX IF NOT EXISTS preview_dm_unread ON preview_dm(owner,recipient,seen,edge,expires);
CREATE INDEX IF NOT EXISTS preview_dm_expiry ON preview_dm(expires);
