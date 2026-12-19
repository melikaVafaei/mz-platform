// mz.mjs — "one terminal for the whole project" (docker-compose replacement, no Docker needed)
//
// Run (from the platform folder):
//   node mz.mjs up            <- builds everything and starts it
//   node mz.mjs up --no-build <- skip build (if already built)
//
// Once it is up, type in this same terminal:
//   status             <- what is running
//   deploy app-two     <- rebuild and swap only app-two (the rest stay untouched)
//   restart app-one    <- restart without rebuilding
//   quit               <- close everything
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");           // parent folder: D:\mz-lab
const win = process.platform === "win32";

// ---------- service list (ports here and in gateway.config.json must match) ----------
const services = {
  online:     { cwd: "platform/online-api", start: "node server.js", env: { PORT: process.env.ONLINE_API_PORT || "3910" } },
  gateway:    { cwd: "platform/gateway",    start: "node gateway.js" },
  // The standalone server (node .next/standalone/server.js) is a "headless" Next.js runtime:
  // it does NOT load .env.* files by itself, so runtime env vars must reach it via the process.
  // NEXT_PUBLIC_* (browser) is inlined at build time; SERVICE_URL (server-side) is injected here.
  "auth-zone": { cwd: "platform/auth-zone",  build: "npm run build", start: "node .next/standalone/server.js", env: { PORT: "3103", HOSTNAME: "0.0.0.0", SERVICE_URL: process.env.SERVICE_URL || "http://localhost:8000/api/v1" } },
  "app-one":   { cwd: "app-one",   build: "npm run build", start: "node .next/standalone/server.js", env: { PORT: "3101", HOSTNAME: "0.0.0.0", SERVICE_URL: process.env.SERVICE_URL || "http://localhost:8000/api/v1" } },
  "app-two":   { cwd: "app-two",   build: "npm run build", start: "node .next/standalone/server.js", env: { PORT: "3102", HOSTNAME: "0.0.0.0", SERVICE_URL: process.env.SERVICE_URL || "http://localhost:8000/api/v1" } },
};

const running = {}; // name → process

// print each service's output prefixed with its name
function pipeLogs(name, p) {
  for (const s of [p.stdout, p.stderr]) {
    readline.createInterface({ input: s }).on("line", (l) => console.log(`[${name}] ${l}`));
  }
}
const opts = (name) => ({
  cwd: path.join(root, services[name].cwd),
  shell: true,
  detached: !win,
  env: { ...process.env, ...services[name].env },
});

function start(name) {
  if (running[name]) return console.log(`[mz] ${name} already running`);
  const p = spawn(services[name].start, opts(name));
  running[name] = p;
  pipeLogs(name, p);
  p.on("exit", (code) => {
    if (running[name] === p) delete running[name];
    console.log(`[mz] ${name} stopped (code ${code})`);
  });
  console.log(`[mz] ${name} started`);
}

// stop a service together with its child processes
function stop(name) {
  const p = running[name];
  if (!p) return Promise.resolve();
  delete running[name];
  return new Promise((resolve) => {
    p.once("exit", resolve);
    if (win) spawnSync("taskkill", ["/pid", String(p.pid), "/T", "/F"]);
    else { try { process.kill(-p.pid, "SIGTERM"); } catch {} }
    setTimeout(resolve, 4000);
  });
}

function build(name) {
  return new Promise((resolve) => {
    console.log(`[mz] build ${name} ...`);
    const p = spawn(services[name].build, opts(name));
    pipeLogs(name, p);
    p.on("exit", (code) => {
      // The standalone server does not pick up .next/static or public by itself —
      // copy them out of the build so pages served by it get their JS/CSS.
      if (code === 0 && services[name].start.includes("standalone")) {
        const base = path.join(root, services[name].cwd, ".next");
        fs.cpSync(path.join(base, "static"), path.join(base, "standalone", ".next", "static"), { recursive: true });
        const pub = path.join(root, services[name].cwd, "public");
        if (fs.existsSync(pub)) fs.cpSync(pub, path.join(base, "standalone", "public"), { recursive: true });
      }
      resolve(code);
    });
  });
}

// deploy only one service: build first (the old version keeps serving), then swap
async function deploy(name) {
  const s = services[name];
  if (!s) return console.log(`[mz] unknown service: ${name}`);
  if (s.build) {
    const code = await build(name);
    if (code !== 0) return console.log(`[mz] build ${name} failed; previous version still up.`);
  }
  await stop(name);
  start(name);
  console.log(`[mz] ✔ ${name} updated (others untouched)`);
}

// ---------- main command ----------
const [cmd, ...flags] = process.argv.slice(2);
if (cmd !== "up") { console.log("usage: node mz.mjs up [--no-build]"); process.exit(1); }

if (!flags.includes("--no-build")) {
  for (const n of Object.keys(services)) if (services[n].build) {
    const code = await build(n);
    if (code !== 0) { console.log(`[mz] build ${n} failed; aborting.`); process.exit(1); }
  }
}
for (const n of Object.keys(services)) start(n);
console.log("\n[mz] ready. URLs: http://localhost:8000/app-one  and  /app-two");
console.log("[mz] commands: status | deploy <name> | restart <name> | quit\n");

const rl = readline.createInterface({ input: process.stdin });
async function quit() { console.log("[mz] shutting down..."); await Promise.all(Object.keys(running).map(stop)); process.exit(0); }
process.on("SIGINT", quit);
rl.on("line", async (line) => {
  const [c, name] = line.trim().split(/\s+/);
  if (c === "status") for (const n of Object.keys(services)) console.log(`[mz] ${n}: ${running[n] ? "up" : "down"}`);
  else if (c === "deploy") await deploy(name);
  else if (c === "restart") { if (services[name]) { await stop(name); start(name); } }
  else if (c === "quit") await quit();
  else if (c) console.log("[mz] commands: status | deploy <name> | restart <name> | quit");
});
