import { build } from "vite";

for (const [entry, fileName] of [
  ["entry.ts", "worker"],
  ["../../backend/src/accounts.ts", "accounts"],
  ["../../backend/src/private.ts", "private"],
  ["screen.tsx", "screen"],
]) {
  await build({
    configFile: false,
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
    build: {
      target: "es2023",
      rolldownOptions: {
        onwarn(warning, warn) {
          if (warning.code === "MODULE_LEVEL_DIRECTIVE" && warning.message.includes("use client"))
            return;
          warn(warning);
        },
      },
      emptyOutDir: false,
      outDir: "dist/test-only",
      lib: { entry: "tests/fixture/" + entry, formats: ["es"], fileName: () => fileName + ".js" },
    },
  });
}
