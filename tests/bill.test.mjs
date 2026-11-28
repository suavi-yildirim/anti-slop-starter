// Unit tests for the bill rules. These are rule tests, not owner-confirmed cases:
// confirmed cases go into cases/cases.json once a farmer has checked a real bill.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkLine, checkBill, billToCsv } from "../site/bill.js";

const fungicide = { kind: "pesticide", product: "Fungizid A", approvalNo: "012345-00", packCount: 2, packSize: 5, unit: "l" };
const can = { kind: "fertiliser", product: "KAS 27", packCount: 1, packSize: 1000, unit: "kg", nPercent: 27, p2o5Percent: 0 };

test("complete pesticide line: total = packs x size, nothing missing", () => {
  assert.deepEqual(checkLine(fungicide), { kind: "pesticide", totalQuantity: 10, unit: "l", missing: [] });
});

test("pesticide without approval number is flagged", () => {
  assert.deepEqual(checkLine({ ...fungicide, approvalNo: "  " }).missing, ["approval number"]);
});

test("fertiliser with 0 % P2O5 is complete (0 is a real content)", () => {
  assert.deepEqual(checkLine(can).missing, []);
});

test("fertiliser with unknown N content is flagged", () => {
  assert.deepEqual(checkLine({ ...can, nPercent: null }).missing, ["N content"]);
});

test("missing or zero pack size means quantity unknown", () => {
  const r = checkLine({ ...fungicide, packSize: 0 });
  assert.equal(r.totalQuantity, null);
  assert.deepEqual(r.missing, ["quantity"]);
});

test("float pack sums round cleanly", () => {
  assert.equal(checkLine({ ...fungicide, packCount: 3, packSize: 0.1 }).totalQuantity, 0.3);
});

test("other lines (diesel, seed) need nothing; unknown kind counts as other", () => {
  assert.deepEqual(checkLine({ kind: "other", product: "Diesel" }).missing, []);
  assert.equal(checkLine({ kind: "seed" }).kind, "other");
});

test("bill summary counts kinds and lists lines to review", () => {
  const r = checkBill({ lines: [fungicide, { ...can, p2o5Percent: null }, { kind: "other", product: "Pfand" }] });
  assert.deepEqual(r, {
    totalLines: 3, pesticides: 1, fertilisers: 1, others: 1,
    linesToReview: 1, missing: "line 2: P2O5 content", readyToSave: false,
  });
});

test("empty bill is not ready to save", () => {
  assert.equal(checkBill({ lines: [] }).readyToSave, false);
  assert.equal(checkBill(null).totalLines, 0);
});

test("CSV quotes cells with semicolons and keeps one row per line", () => {
  const csv = billToCsv({ supplier: "Landhandel; Lager 3", invoiceDate: "2026-11-20", lines: [fungicide] });
  const rows = csv.split("\n");
  assert.equal(rows.length, 2);
  assert.ok(rows[1].startsWith('"Landhandel; Lager 3";2026-11-20;pesticide;Fungizid A;012345-00;2;5;l;10;'));
});

test("sample bill 1: correct values give the expected summary", async () => {
  const { readFileSync } = await import("node:fs");
  const file = JSON.parse(readFileSync(new URL("./reading/sample-bill-1.expected.json", import.meta.url), "utf8"));
  assert.deepEqual(checkBill(file.expected), file.expectedSummary);
});
