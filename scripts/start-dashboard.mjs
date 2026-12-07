// Starts both the Studio API (port 3031) and Vite Creator App (port 5173) from a single command: npm run dashboard
import { spawn } from "node:child_process";

const procs = [
  spawn("node", ["scripts/studio-api.mjs"], { stdio: "inherit", shell: true }),
  spawn("npm", ["--prefix", "dashboard", "run", "dev"], { stdio: "inherit", shell: true }),
];

const cleanup = () => {
  for (const p of procs) p.kill();
  process.exit(0);
};

process.on("SIGINT", cleanup);
process.on("SIGTERM", cleanup);
