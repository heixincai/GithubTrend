import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(scriptDir, "..");
const mobileWeb = path.join(root, "mobile-web");

async function run(command, args) {
  await new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: root, env: process.env, stdio: "inherit" });
    child.on("error", reject);
    child.on("exit", (code) => code === 0 ? resolve() : reject(new Error(`${command} exited with ${code}`)));
  });
}

await run("pnpm", ["--dir", path.join(root, "mobile-app-client"), "install"]);
await run("pnpm", ["--dir", path.join(root, "mobile-app-client"), "build"]);
await rm(mobileWeb, { recursive: true, force: true });
await mkdir(mobileWeb, { recursive: true });
await cp(path.join(root, "mobile-app-client", "out"), mobileWeb, { recursive: true });
await writeFile(path.join(root, "mobile-web", "build-info.json"), JSON.stringify({
  builtAt: new Date().toISOString(),
  app: "GithubTrend",
}, null, 2));
