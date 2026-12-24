import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
export const target = {
  TARGET: "staging",
  BRANCH: "dev",
  WORKER: "you2free-staging",
  CLOUDFLARE_ACCOUNT_ID: "b1ff40d1a321b24a30af78bc545749ad",
  DATABASE_ID: "f3a75007-304d-45a5-9cf0-073113c5a310",
};
export function validate(input, head) {
  for (const [key, value] of Object.entries(target))
    if (input[key] !== value) throw Error("Refusing deployment: " + key);
  if (!/^[a-f0-9]{40}$/.test(head) || input.BUILD !== head) throw Error("Wrong revision");
}
if (import.meta.main) {
  const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
  const head = git("rev-parse", "HEAD");
  const env = process.env;
  validate(env, head);
  if (
    (env.GITHUB_ACTIONS
      ? env.GITHUB_REF !== "refs/heads/dev" ||
        env.GITHUB_EVENT_NAME !== "push" ||
        env.GITHUB_REPOSITORY !== "spacedivee/you2free"
      : git("branch", "--show-current") !== "dev") ||
    git("status", "--porcelain") ||
    git("ls-remote", "origin", "refs/heads/dev").split(/\s/)[0] !== head
  )
    throw Error("Expected clean current dev");
  const local = JSON.parse(readFileSync("wrangler.json", "utf8"));
  const config = {
    name: target.WORKER,
    account_id: target.CLOUDFLARE_ACCOUNT_ID,
    workers_dev: true,
    preview_urls: false,
    main: "backend/src/index.ts",
    compatibility_date: local.compatibility_date,
    assets: local.assets,
    ratelimits: local.ratelimits,
    observability: local.observability,
    vars: { TARGET: "staging", BUILD: head },
    d1_databases: [
      {
        binding: "DB",
        database_name: "you2free-staging-db",
        database_id: target.DATABASE_ID,
        migrations_dir: "database/migrations",
      },
    ],
  };
  writeFileSync(".staging.json", JSON.stringify(config, null, 2));
  console.log("Verified staging target", config.name, head);
}
