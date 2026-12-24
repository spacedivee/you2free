export async function markers(db: D1Database) {
  const { results, meta } = await db
    .prepare("SELECT key,value FROM metadata WHERE key IN (?,?) LIMIT 2")
    .bind("environment", "schema")
    .all<{ key: string; value: string }>();
  return {
    environment: results.find((r) => r.key === "environment")?.value,
    schema: results.find((r) => r.key === "schema")?.value,
    rows: meta.rows_read,
  };
}
