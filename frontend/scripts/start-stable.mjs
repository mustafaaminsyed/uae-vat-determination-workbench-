import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";

const cwd = process.cwd();
const nextBin = path.join(cwd, "node_modules", "next", "dist", "bin", "next");
const port = process.env.PORT || "3000";
const runtimeDist = ".next-runtime";
const runtimeEnv = { ...process.env, NEXT_DIST_DIR: runtimeDist };

const nextDir = path.join(cwd, runtimeDist);
if (fs.existsSync(nextDir)) {
  fs.rmSync(nextDir, { recursive: true, force: true });
  console.log(`[start:stable] Cleared ${runtimeDist} cache`);
}

console.log("[start:stable] Building app...");
const build = spawnSync(process.execPath, [nextBin, "build"], {
  cwd,
  stdio: "inherit",
  env: runtimeEnv,
});

if (build.status !== 0) {
  process.exit(build.status ?? 1);
}

console.log(`[start:stable] Starting server on port ${port}...`);
const start = spawn(process.execPath, [nextBin, "start", "-p", String(port)], {
  cwd,
  stdio: "inherit",
  env: runtimeEnv,
});

start.on("exit", (code) => {
  process.exit(code ?? 0);
});
