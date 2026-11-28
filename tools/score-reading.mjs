// Scores an AI reader against a bill whose correct values are known.
//
// Score a reading saved from the page ("What the AI read (JSON)"):
//   node tools/score-reading.mjs tests/reading/sample-bill-1.expected.json --reading ai-reading-qwen.json
//
// Or let Gemma 4 (free) or Qwen3-VL read the image directly (key from the environment, never from a file in the repo):
//   OPENROUTER_API_KEY=... node tools/score-reading.mjs tests/reading/sample-bill-1.expected.json --gemma tests/reading/sample-bill-1-photo.jpg
import { readFileSync } from "node:fs";
import { compareReading } from "./compare-reading.mjs";
import { readWithOpenRouter, READERS } from "../site/reader.js";

const [expectedPath, mode, source] = process.argv.slice(2);
if (!expectedPath || !["--reading", "--gemma", "--qwen"].includes(mode) || !source) {
  console.log("Usage: node tools/score-reading.mjs <expected.json> --reading <ai-reading.json>");
  console.log("       OPENROUTER_API_KEY=... node tools/score-reading.mjs <expected.json> --gemma|--qwen <image.jpg|png>");
  process.exit(2);
}
const expected = JSON.parse(readFileSync(expectedPath, "utf8")).expected;

let reading;
let label;
if (mode === "--reading") {
  const saved = JSON.parse(readFileSync(source, "utf8"));
  reading = saved.result || saved;
  label = saved.model || "saved reading";
} else {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key || !key.startsWith("sk-or-") || /YOUR|PASTE|\.\.\./i.test(key) || key.length < 30) {
    console.log(`That is not a real OpenRouter key (${key ? `${key.length} characters, starts "${key.slice(0, 9)}"` : "empty"}). Copy the whole key from https://openrouter.ai/keys; it starts with sk-or-v1- and is about 70 characters long.`);
    process.exit(2);
  }
  const mediaType = source.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg";
  const started = Date.now();
  const reader = mode.slice(2);
  try {
    reading = await readWithOpenRouter(reader, readFileSync(source).toString("base64"), key, { mediaType });
  } catch (problem) {
    console.log(`Reading failed: ${problem.message}`);
    process.exit(2);
  }
  label = `${READERS[reader].model}, ${((Date.now() - started) / 1000).toFixed(1)} s`;
}

const r = compareReading(expected, reading);
console.log(`Reader: ${label}`);
console.log(`Fields correct: ${r.correct} of ${r.total} (${r.percent} %)`);
for (const w of r.wrong) console.log(`  WRONG  ${w}`);
process.exit(r.wrong.length === 0 ? 0 : 1);
