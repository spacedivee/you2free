import assert from "node:assert/strict";
import { mkdtempDisposableSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { backup, DatabaseSync } from "node:sqlite";

const count = (db, table) => db.prepare("SELECT count(*) AS n FROM " + table).get().n;
function reconcile(db, ledger, cutoff) {
  if (!ledger || ledger.through < cutoff) return "quarantine";
  db.exec("BEGIN IMMEDIATE");
  try {
    db.exec("UPDATE preview_viewer SET expires=0; DELETE FROM preview_dm");
    for (const id of ledger.deleted) {
      db.prepare("DELETE FROM preview_media WHERE owner=?").run(id);
      db.prepare("DELETE FROM preview_viewer WHERE id=?").run(id);
    }
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
    assert.equal(db.prepare("PRAGMA integrity_check").get().integrity_check, "ok");
    assert.equal(db.prepare("SELECT count(*) n FROM preview_viewer WHERE expires>0").get().n, 0);
    assert.equal(count(db, "preview_dm"), 0);
    db.exec("COMMIT");
    return "owner review";
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export async function drill() {
  const dir = mkdtempDisposableSync(join(tmpdir(), "youfree-fixture-"));
  const source = new DatabaseSync(":memory:");
  let restored;
  try {
    const schema = readdirSync("database/preview").sort();
    for (const file of schema) source.exec(readFileSync("database/preview/" + file, "utf8"));
    source.exec(`
 INSERT INTO preview_viewer(id,expires,updated) VALUES ('deleted',999,1),('retained',999,1);
 INSERT INTO preview_media VALUES('image','deleted','photo','active',100,1);
 INSERT INTO preview_event VALUES ('deleted','old',1,'a','2032-01-05','2032-01-05','{}'),('retained','keep',1,'b','2032-01-05','2032-01-05','{}');
 INSERT INTO preview_social VALUES ('deleted',1,'{}','fixture',1);
 INSERT INTO preview_dm(owner,edge,sender,recipient,id,body,sent,expires) VALUES('retained','a','p1','p2','00000000-0000-4000-8000-000000000001','fictional',1,2592000001);`);
    const path = join(dir.path, "synthetic.db");
    await backup(source, path);
    // The deletion ledger is held outside the restored snapshot.
    source.exec(
      "DELETE FROM preview_media; DELETE FROM preview_viewer WHERE id='deleted'; UPDATE preview_event SET version=2 WHERE id='keep'",
    );
    const ledger = { deleted: ["deleted"], through: 3 };
    const started = performance.now();
    restored = new DatabaseSync(path);
    assert.equal(count(restored, "preview_dm"), 1);
    assert.equal(count(restored, "preview_viewer"), 2);
    assert.equal(reconcile(restored, undefined, 3), "quarantine");
    assert.equal(reconcile(restored, { ...ledger, through: 2 }, 3), "quarantine");
    assert.equal(reconcile(restored, ledger, 3), "owner review");
    assert.equal(reconcile(restored, ledger, 3), "owner review");
    for (const table of ["preview_media", "preview_social", "preview_dm"])
      assert.equal(count(restored, table), 0);
    assert.equal(count(restored, "preview_viewer"), 1);
    assert.equal(count(restored, "preview_event"), 1);
    const version = (db) =>
      db.prepare("SELECT version FROM preview_event WHERE owner='retained' AND id='keep'").get()
        .version;
    const lostUpdates = version(source) - version(restored);
    assert.equal(lostUpdates, 1);
    return {
      fixture: "75/recovery/001",
      engine: "SQLite temporary copy",
      schema: schema.at(-1),
      elapsedMs: Math.ceil(performance.now() - started),
      lostUpdates,
      deletedProfilesRestored: 0,
      liveSessions: 0,
      ordinaryMessages: 0,
      reopened: false,
    };
  } finally {
    restored?.close();
    source.close();
    dir.remove();
  }
}
if (import.meta.main) console.log(await drill());
