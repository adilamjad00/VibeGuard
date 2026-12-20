// Runs every workspace's tests under Node's test runner with coverage, and merges
// the results into coverage/lcov.info at the repo root for SonarQube Cloud.
// Each workspace compiles with source maps so coverage maps back to the .ts files;
// file paths are rewritten from workspace-relative to repo-relative.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const tsc = path.join(root, "node_modules", "typescript", "bin", "tsc");

const workspaces = [
  { dir: "packages/core", tsconfig: "tsconfig.json", tests: "dist/*.test.js" },
  { dir: "apps/api", tsconfig: "tsconfig.json", tests: "dist/*.test.js" },
  { dir: "apps/worker", tsconfig: "tsconfig.json", tests: "dist/**/*.test.js" },
  { dir: "apps/web", tsconfig: "tsconfig.test.json", tests: "dist-test/*.test.js" },
];

const outDir = path.join(root, "coverage");
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const merged = [];
for (const ws of workspaces) {
  const cwd = path.join(root, ws.dir);
  const lcovFile = path.join(outDir, `${ws.dir.replaceAll("/", "-")}.lcov.info`);
  execFileSync(process.execPath, [tsc, "-p", ws.tsconfig, "--sourceMap"], { cwd, stdio: "inherit" });
  execFileSync(
    process.execPath,
    [
      "--test",
      "--enable-source-maps",
      "--experimental-test-coverage",
      "--test-reporter=spec",
      "--test-reporter-destination=stdout",
      "--test-reporter=lcov",
      `--test-reporter-destination=${lcovFile}`,
      ws.tests,
    ],
    { cwd, stdio: "inherit" },
  );
  const lcov = readFileSync(lcovFile, "utf8").replace(/^SF:(.+)$/gm, (_line, file) => {
    const absolute = path.resolve(cwd, file);
    return `SF:${path.relative(root, absolute).split(path.sep).join("/")}`;
  });
  merged.push(lcov);
}

writeFileSync(path.join(outDir, "lcov.info"), merged.join("\n"));
console.log(`coverage written to ${path.relative(root, path.join(outDir, "lcov.info"))}`);
