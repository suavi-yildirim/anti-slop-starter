// normalizeReading() turns a loose model answer into the exact shape the rules expect.
// It must never invent a value: unreadable becomes "" or null, and the rules flag it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeReading, readWithOpenRouter, READERS } from "../site/reader.js";

test("German number strings become numbers; units are tidied", () => {
  const r = normalizeReading({ supplier: " Landhandel ", invoiceDate: "2026-11-20", lines: [{ kind: "fertiliser", product: "NPK", packCount: "1", packSize: "1,5", unit: "Tonnen", nPercent: "15" }] });
  assert.equal(r.supplier, "Landhandel");
  assert.deepEqual(r.lines[0], { printedText: "", kind: "fertiliser", product: "NPK", approvalNo: "", packCount: 1, packSize: 1.5, unit: "t", nPercent: 15, p2o5Percent: null, k2oPercent: null });
});

test("missing fields stay empty, never 0", () => {
  const line = normalizeReading({ lines: [{ kind: "pesticide" }] }).lines[0];
  assert.equal(line.approvalNo, "");
  assert.equal(line.packSize, null);
  assert.equal(line.nPercent, null);
});

test("words where a number belongs become null, not a guess", () => {
  const line = normalizeReading({ lines: [{ kind: "fertiliser", nPercent: "ca. 27", packSize: "unleserlich" }] }).lines[0];
  assert.equal(line.nPercent, null);
  assert.equal(line.packSize, null);
});

test("unknown kind becomes other; a German date format is dropped, not converted", () => {
  const r = normalizeReading({ invoiceDate: "20.11.2026", lines: [{ kind: "herbicide" }] });
  assert.equal(r.lines[0].kind, "other");
  assert.equal(r.invoiceDate, "");
});

test("an answer without lines is an error, not an empty bill", () => {
  assert.throws(() => normalizeReading({ supplier: "x" }), /no item lines/);
  assert.throws(() => normalizeReading(null), /no item lines/);
});

test("free Gemma: JSON with schema, a second free model as fallback, 429 retried then explained", async () => {
  let sent;
  let calls = 0;
  const fetchImpl = async (url, init) => {
    calls += 1;
    sent = JSON.parse(init.body);
    return { ok: false, status: 429, headers: { get: () => "1" }, json: async () => ({}) };
  };
  const waits = [];
  await assert.rejects(readWithOpenRouter("gemma", "AAAA", "k", { fetchImpl, wait: async (ms) => waits.push(ms) }), /50 per day/);
  assert.equal(calls, 3);
  assert.deepEqual(waits, [1000, 1000]);
  assert.deepEqual(sent.models, [READERS.gemma.model, ...READERS.gemma.fallbackModels]);
  assert.deepEqual(sent.response_format, { type: "json_object" });
  assert.match(sent.messages[0].content, /JSON schema exactly/);
});

test("a Gemma answer in a code fence is read and normalized", async () => {
  const answer = '```json\n{"supplier":"L","invoiceDate":"2026-11-20","lines":[{"kind":"pesticide","product":"A","approvalNo":"099901-60","packCount":2,"packSize":"5","unit":"Liter"}]}\n```';
  const fetchImpl = async () => ({ ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: "stop", message: { content: answer } }] }) });
  const r = await readWithOpenRouter("gemma", "AAAA", "k", { fetchImpl });
  assert.equal(r.lines[0].packSize, 5);
  assert.equal(r.lines[0].unit, "l");
});
