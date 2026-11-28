// The accuracy scorer must itself be right, or the accuracy number means nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compareReading } from "../tools/compare-reading.mjs";

const file = JSON.parse(readFileSync(new URL("./reading/sample-bill-1.expected.json", import.meta.url), "utf8"));
const perfect = () => JSON.parse(JSON.stringify(file.expected));

test("a perfect reading scores 100 %", () => {
  const r = compareReading(file.expected, perfect());
  assert.equal(r.wrong.length, 0);
  assert.equal(r.percent, 100);
});

test("an invented approval number is counted wrong", () => {
  const reading = perfect();
  reading.lines[1].approvalNo = "012345-00";
  assert.deepEqual(compareReading(file.expected, reading).wrong, ['line 2 approvalNo: want "", got "012345-00"']);
});

test("0 instead of null for an unprinted nutrient is wrong", () => {
  const reading = perfect();
  reading.lines[3].p2o5Percent = 0;
  assert.equal(compareReading(file.expected, reading).wrong.length, 1);
});

test("25 l instead of 2 x 5 l is wrong", () => {
  const reading = perfect();
  reading.lines[0].packCount = 1;
  reading.lines[0].packSize = 25;
  assert.equal(compareReading(file.expected, reading).wrong.length, 2);
});

test("a longer product name still matches", () => {
  const reading = perfect();
  reading.lines[0].product = "Fungizid Feldschutz Duo";
  assert.equal(compareReading(file.expected, reading).wrong.length, 0);
});

test("missing and extra lines are counted", () => {
  const short = perfect();
  short.lines.pop();
  assert.equal(compareReading(file.expected, short).wrong.length, 2);
  const long = perfect();
  long.lines.push({ kind: "other", product: "Rabatt" });
  assert.match(compareReading(file.expected, long).wrong[0], /extra line/);
});
