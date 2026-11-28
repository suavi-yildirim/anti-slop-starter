// Rules for a scanned farm-supply bill.
// The AI only reads the photo. These rules decide which lines still need the farmer's attention.
// No network, no AI here: tested by tests/bill.test.mjs through checks/all.mjs.
//
// Sources for the required details:
// - Plant-protection products: product name and approval number are part of every spray record
//   (Annex of Implementing Regulation (EU) 2023/564).
// - Fertilisers: total N and total P2O5 must be known before spreading and recorded
//   (Düngeverordnung § 3 and § 10).

export const KINDS = ["pesticide", "fertiliser", "other"];

const round3 = (x) => Math.round(x * 1000) / 1000;
const known = (x) => typeof x === "number" && Number.isFinite(x);
const filled = (s) => typeof s === "string" && s.trim() !== "";

// One bill line -> total amount bought and the details still missing.
export function checkLine(line) {
  const kind = KINDS.includes(line.kind) ? line.kind : "other";
  const missing = [];
  const hasQuantity = known(line.packCount) && known(line.packSize) && line.packCount > 0 && line.packSize > 0;
  const totalQuantity = hasQuantity ? round3(line.packCount * line.packSize) : null;

  if (kind === "pesticide") {
    if (!filled(line.product)) missing.push("product name");
    if (!filled(line.approvalNo)) missing.push("approval number");
    if (!hasQuantity) missing.push("quantity");
  } else if (kind === "fertiliser") {
    if (!filled(line.product)) missing.push("product name");
    if (!hasQuantity) missing.push("quantity");
    // 0 is a real content (a potash fertiliser has no N); only "not known" is missing.
    if (!known(line.nPercent) || line.nPercent < 0) missing.push("N content");
    if (!known(line.p2o5Percent) || line.p2o5Percent < 0) missing.push("P2O5 content");
  }
  return { kind, totalQuantity, unit: filled(line.unit) ? line.unit : "", missing };
}

// The whole bill -> flat summary (strings, numbers, booleans only).
export function checkBill(bill) {
  const lines = Array.isArray(bill && bill.lines) ? bill.lines : [];
  let pesticides = 0;
  let fertilisers = 0;
  let others = 0;
  const notes = [];
  lines.forEach((line, i) => {
    const r = checkLine(line || {});
    if (r.kind === "pesticide") pesticides += 1;
    else if (r.kind === "fertiliser") fertilisers += 1;
    else others += 1;
    if (r.missing.length > 0) notes.push(`line ${i + 1}: ${r.missing.join(", ")}`);
  });
  return {
    totalLines: lines.length,
    pesticides,
    fertilisers,
    others,
    linesToReview: notes.length,
    missing: notes.join("; "),
    readyToSave: lines.length > 0 && notes.length === 0,
  };
}

// CSV for the farm's records: one row per line, semicolon-separated (opens in German Excel).
export function billToCsv(bill) {
  const head = ["supplier", "invoiceDate", "kind", "product", "approvalNo", "packCount", "packSize", "unit", "totalQuantity", "nPercent", "p2o5Percent", "k2oPercent", "printedText"];
  const cell = (v) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = (bill.lines || []).map((line) => {
    const r = checkLine(line);
    return [bill.supplier, bill.invoiceDate, r.kind, line.product, line.approvalNo, line.packCount, line.packSize, r.unit, r.totalQuantity, line.nPercent, line.p2o5Percent, line.k2oPercent, line.printedText];
  });
  return [head, ...rows].map((row) => row.map(cell).join(";")).join("\n");
}
