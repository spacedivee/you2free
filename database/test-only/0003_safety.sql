CREATE TABLE fixture_identity (
 id TEXT PRIMARY KEY,
 handle_key TEXT NOT NULL UNIQUE CHECK(length(handle_key) BETWEEN 3 AND 24 AND handle_key NOT GLOB '*[^a-z0-9_]*'),
 handle_display TEXT NOT NULL CHECK(lower(handle_display)=handle_key),
 state TEXT NOT NULL DEFAULT 'active' CHECK(state IN ('active','suspended','deletion_pending','deleted')),
 epoch INTEGER NOT NULL DEFAULT 1 CHECK(epoch>0)
) STRICT;
CREATE TABLE fixture_preferences (
 owner TEXT PRIMARY KEY REFERENCES fixture_identity(id) ON DELETE RESTRICT,
 onboarded INTEGER NOT NULL DEFAULT 0 CHECK(onboarded IN (0,1)),
 discovery INTEGER NOT NULL DEFAULT 0 CHECK(discovery IN (0,1)),
 sharing INTEGER NOT NULL DEFAULT 0 CHECK(sharing IN (0,1)),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 policy_revision INTEGER NOT NULL DEFAULT 1 CHECK(policy_revision>0)
) STRICT;
CREATE TABLE fixture_block (
 actor TEXT NOT NULL REFERENCES fixture_identity(id) ON DELETE RESTRICT,
 target TEXT NOT NULL REFERENCES fixture_identity(id) ON DELETE RESTRICT,
 created_ms INTEGER NOT NULL,
 PRIMARY KEY(actor,target), CHECK(actor<>target)
) STRICT;
CREATE TABLE fixture_case (
 id TEXT PRIMARY KEY,
 reporter TEXT NOT NULL REFERENCES fixture_identity(id) ON DELETE RESTRICT,
 subject TEXT NOT NULL REFERENCES fixture_identity(id) ON DELETE RESTRICT,
 reviewer TEXT NOT NULL,
 category TEXT NOT NULL CHECK(category IN ('harassment','spam','impersonation','unsafe_contact','other')),
 context TEXT NOT NULL CHECK(length(context)<=500),
 status TEXT NOT NULL DEFAULT 'received' CHECK(status IN ('received','triaged','investigating','resolved','dismissed')),
 expires_ms INTEGER NOT NULL, CHECK(reporter<>subject)
) STRICT;
CREATE TABLE fixture_cleanup (
 owner TEXT PRIMARY KEY REFERENCES fixture_identity(id) ON DELETE RESTRICT,
 step INTEGER NOT NULL CHECK(step IN (0,1,2))
) STRICT;
CREATE TABLE fixture_budget (
 bucket INTEGER PRIMARY KEY CHECK(bucket BETWEEN 0 AND 4095),
 until_ms INTEGER NOT NULL,
 hits INTEGER NOT NULL CHECK(hits BETWEEN 1 AND 5)
) STRICT;
