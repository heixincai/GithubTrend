import { access, copyFile, mkdir, readFile, readdir, stat } from "node:fs/promises";
import { spawn, spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(scriptDir, "..");
const androidDir = path.join(root, "android");
const mode = process.argv[2] === "release" ? "release" : "debug";
const appBuildGradle = await readFile(path.join(androidDir, "app/build.gradle"), "utf8");
const versionName = appBuildGradle.match(/versionName\s+["']([^"']+)["']/)?.[1];
if (!versionName) throw new Error("无法从 android/app/build.gradle 读取 versionName。");
const javaCandidates = [
  process.env.JAVA_HOME,
  process.env.HOME ? path.join(process.env.HOME, ".local/jdk21") : undefined,
  "/opt/homebrew/opt/openjdk@21",
  "/opt/homebrew/opt/openjdk",
].filter(Boolean);
const sdkCandidates = [
  process.env.ANDROID_HOME,
  process.env.ANDROID_SDK_ROOT,
  process.env.HOME ? path.join(process.env.HOME, "Library/Android/sdk") : undefined,
  "/opt/homebrew/share/android-commandlinetools",
].filter(Boolean);

let javaHome = "";
for (const candidate of javaCandidates) {
  const homes = candidate.endsWith(".local/jdk21")
    ? (await readdir(candidate, { withFileTypes: true }).catch(() => []))
      .filter((entry) => entry.isDirectory())
      .map((entry) => path.join(candidate, entry.name, "Contents/Home"))
    : [candidate];
  for (const home of homes) {
    try {
      await access(path.join(home, "bin/java"));
      const probe = spawnSync(path.join(home, "bin/java"), ["-version"], { encoding: "utf8" });
      const version = `${probe.stdout || ""}${probe.stderr || ""}`;
      if (probe.status === 0 && /version "21\./.test(version)) {
        javaHome = home;
        break;
      }
    } catch {
      // Try the next installed JDK.
    }
  }
  if (javaHome) break;
}

if (!javaHome) {
  throw new Error("未找到 JDK 21。Capacitor 8 构建 APK 需要 JDK 21，请设置 JAVA_HOME。");
}

let sdkRoot = "";
for (const candidate of sdkCandidates) {
  try {
    await access(path.join(candidate, "platforms"));
    sdkRoot = candidate;
    break;
  } catch {
    // Try the next known SDK location.
  }
}

if (!sdkRoot) {
  throw new Error("未找到 Android SDK。请安装 Android SDK，或设置 ANDROID_HOME。");
}

const env = {
  ...process.env,
  JAVA_HOME: javaHome,
  ANDROID_HOME: sdkRoot,
  ANDROID_SDK_ROOT: sdkRoot,
  PATH: `${path.join(javaHome, "bin")}:${path.join(sdkRoot, "platform-tools")}:${path.join(sdkRoot, "cmdline-tools/latest/bin")}:${process.env.PATH || ""}`,
};

async function run(command, args, cwd = root) {
  await new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env, stdio: "inherit" });
    child.on("error", reject);
    child.on("exit", (code) => code === 0 ? resolve() : reject(new Error(`${command} exited with ${code}`)));
  });
}

await run("node", ["scripts/build-mobile.mjs"]);
await run("pnpm", ["exec", "cap", "sync", "android"]);
await run("./gradlew", [mode === "release" ? "assembleRelease" : "assembleDebug", "--no-daemon"], androidDir);

const apkName = mode === "release" ? "app-release-unsigned.apk" : "app-debug.apk";
const outputDir = path.join(root, "releases");
const output = path.join(outputDir, `GithubTrend-${versionName}-${mode}.apk`);
await mkdir(outputDir, { recursive: true });
await copyFile(path.join(androidDir, "app/build/outputs/apk", mode, apkName), output);

const { createHash } = await import("node:crypto");
const hash = createHash("sha256").update(await readFile(output)).digest("hex");
const info = await stat(output);
console.log(`\nAPK: ${output}`);
console.log(`SHA256: ${hash}`);
console.log(`SIZE: ${(info.size / 1024 / 1024).toFixed(1)} MB`);
