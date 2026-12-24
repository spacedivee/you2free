import { handle, privacyChange } from "../../backend/src/services/identity-input";
import type { Store } from "../support/storage";

// Synthetic data only. These operations consume trusted test IDs, never browser identity claims.
export function identityHarness(db: Store) {
  const stmt = (sql: string, ...args: (string | number)[]) => db.prepare(sql).bind(...args);
  return {
    async seed(id: string, display: string) {
      const name = handle.parse(display);
      return db.batch([
        stmt(
          "INSERT INTO fixture_identity(id,handle_key,handle_display) VALUES (?,?,?)",
          id,
          name.key,
          name.display,
        ),
        stmt("INSERT INTO fixture_preferences(owner) VALUES (?)", id),
      ]);
    },
    settings: (id: string) =>
      stmt(
        `SELECT onboarded,discovery,sharing,revision FROM fixture_preferences
 WHERE owner=? AND EXISTS(SELECT 1 FROM fixture_identity WHERE id=owner AND state='active')`,
        id,
      ).first(),
    save(id: string, epoch: number, change: unknown) {
      const v = privacyChange.parse(change);
      return stmt(
        `UPDATE fixture_preferences SET discovery=?,sharing=?,revision=revision+1
WHERE owner=? AND revision=? AND EXISTS(SELECT 1 FROM fixture_identity WHERE id=owner AND state='active' AND epoch=?)
RETURNING discovery,sharing,revision`,
        Number(v.discoverable),
        Number(v.shareWithFriends),
        id,
        v.version,
        epoch,
      ).first();
    },
    block: (actor: string, target: string, now: number) =>
      stmt(
        `INSERT INTO fixture_block
 SELECT a.id,b.id,? FROM fixture_identity a JOIN fixture_identity b
 WHERE a.id=? AND b.id=? AND a.state='active' AND b.state='active'
 ON CONFLICT(actor,target) DO NOTHING`,
        now,
        actor,
        target,
      ).run(),
    unblock: (actor: string, target: string) =>
      stmt("DELETE FROM fixture_block WHERE actor=? AND target=?", actor, target).run(),
    // A test for the pairwise veto only. Passing it never establishes permission to contact.
    pairClear: (a: string, b: string) =>
      stmt(
        `SELECT 1 AS ok FROM fixture_identity a JOIN fixture_identity b
 WHERE a.id=? AND b.id=? AND a.id<>b.id AND a.state='active' AND b.state='active'
 AND NOT EXISTS(SELECT 1 FROM fixture_block WHERE (actor=a.id AND target=b.id) OR (actor=b.id AND target=a.id))`,
        a,
        b,
      ).first("ok"),
    report: (actor: string, subject: string, category: string, context: string, expires: number) =>
      stmt(
        `INSERT INTO fixture_case(id,reporter,subject,category,context,reviewer,expires_ms)
 SELECT ?,a.id,b.id,?,?,'reviewer-1',? FROM fixture_identity a JOIN fixture_identity b
 WHERE a.id=? AND b.id=? AND a.state='active' AND b.state='active' RETURNING id,status`,
        crypto.randomUUID(),
        category,
        context,
        expires,
        actor,
        subject,
      ).first<{ id: string; status: string }>(),
    evidence: (reviewer: string, id: string, now: number) =>
      stmt(
        "SELECT category,context,status FROM fixture_case WHERE id=? AND reviewer=? AND expires_ms>?",
        id,
        reviewer,
        now,
      ).first(),
    triage: (reviewer: string, id: string, now: number) =>
      stmt(
        "UPDATE fixture_case SET status='triaged' WHERE id=? AND reviewer=? AND status='received' AND expires_ms>? RETURNING status",
        id,
        reviewer,
        now,
      ).first(),
    freeze: (id: string, epoch: number) =>
      db.batch([
        stmt(
          "UPDATE fixture_identity SET state='deletion_pending',epoch=epoch+1 WHERE id=? AND epoch=? AND state='active'",
          id,
          epoch,
        ),
        stmt(
          "INSERT INTO fixture_cleanup SELECT id,0 FROM fixture_identity WHERE id=? AND epoch=? AND state='deletion_pending' ON CONFLICT(owner) DO NOTHING",
          id,
          epoch + 1,
        ),
      ]),
    cleanup: (id: string) =>
      db.batch([
        stmt(
          `DELETE FROM fixture_preferences WHERE owner=? AND EXISTS(
 SELECT 1 FROM fixture_cleanup c JOIN fixture_identity u ON u.id=c.owner
 WHERE c.owner=fixture_preferences.owner AND c.step=0 AND u.state='deletion_pending')`,
          id,
        ),
        stmt(
          "UPDATE fixture_cleanup SET step=1 WHERE owner=? AND step=0 AND NOT EXISTS(SELECT 1 FROM fixture_preferences WHERE owner=?)",
          id,
          id,
        ),
      ]),
    // Bounded synthetic slots stand in for server-derived pseudonymous account buckets.
    consume: (slot: number, now: number) =>
      stmt(
        `INSERT INTO fixture_budget VALUES (?,?,1)
ON CONFLICT(bucket) DO UPDATE SET hits=CASE WHEN until_ms<=? THEN 1 ELSE hits+1 END,
until_ms=CASE WHEN until_ms<=? THEN excluded.until_ms ELSE until_ms END
WHERE hits<5 OR until_ms<=? RETURNING hits`,
        slot,
        now + 60000,
        now,
        now,
        now,
      ).first("hits"),
  };
}
