import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";

const cwd = process.cwd();
const nextBin = path.join(cwd, "node_modules", "next", "dist", "bin", "next");
const port = process.env.PORT || "3000";

const nextDir = path.join(cwd, ".next");
if (fs.existsSync(nextDir)) {
  fs.rmSync(nextDir, { recursive: true, force: true });
  console.log("[start:stable] Cleared .next cache");
}

console.log("[start:stable] Building app...");
const build = spawnSync(process.execPath, [nextBin, "build"], {
  cwd,
  stdio: "inherit",
  env: process.env,
});

if (build.status !== 0) {
  process.exit(build.status ?? 1);
}

console.log(`[start:stable] Starting server on port ${port}...`);
const start = spawn(process.execPath, [nextBin, "start", "-p", String(port)], {
  cwd,
  stdio: "inherit",
  env: process.env,
});

start.on("exit", (code) => {
  process.exit(code ?? 0);
});
