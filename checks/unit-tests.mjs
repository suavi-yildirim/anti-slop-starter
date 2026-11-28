// Check: the unit tests in tests/*.test.mjs (rules that have no owner-confirmed case yet).
// Runs them with Node's built-in test runner. Any failing or crashing test fails this check.
import { readdirSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

export function unitTests() {
  const dir = join(root, "tests");
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".test.mjs")).map((f) => join(dir, f)) : [];
  if (files.length === 0) return { files: 0, passed: 0, problems: [] };
  const run = spawnSync(process.execPath, ["--test", "--test-reporter=tap", ...files], { encoding: "utf8", timeout: 60000 });
  const out = `${run.stdout || ""}\n${run.stderr || ""}`;
  const count = (name) => Number((out.match(new RegExp(`^# ${name} (\\d+)`, "m")) || [])[1] || 0);
  const problems = out
    .split("\n")
    .filter((line) => /^\s*not ok \d+/.test(line))
    .map((line) => line.trim());
  if (run.status !== 0 && problems.length === 0) problems.push(`the test runner stopped (exit ${run.status}): ${out.trim().slice(-300)}`);
  return { files: files.length, passed: count("pass"), problems };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = unitTests();
  console.log(`Unit tests: ${r.passed} passed in ${r.files} files`);
  for (const p of r.problems) console.log(`  WRONG  ${p}`);
  process.exit(r.problems.length === 0 ? 0 : 1);
}
