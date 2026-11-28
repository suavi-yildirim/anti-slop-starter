// Compares what an AI read from a bill with the correct values, field by field.
// Lines are matched by position (the model is told to keep the printed order).

const FIELDS = {
  pesticide: ["kind", "product", "approvalNo", "packCount", "packSize", "unit"],
  fertiliser: ["kind", "product", "packCount", "packSize", "unit", "nPercent", "p2o5Percent", "k2oPercent"],
  other: ["kind", "product"],
};

const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9äöüß]/g, "");

function same(field, want, got) {
  if (field === "product" || field === "supplier") {
    // Names may be shortened or extended ("Feldschutz Duo" vs "Fungizid Feldschutz Duo").
    const a = norm(want);
    const b = norm(got);
    return a !== "" && b !== "" && (a.includes(b) || b.includes(a));
  }
  if (typeof want === "number") return typeof got === "number" && Math.abs(want - got) < 1e-9;
  if (want === null) return got === null || got === undefined;
  return String(want).trim() === String(got ?? "").trim();
}

export function compareReading(expected, reading) {
  const wrong = [];
  let total = 0;
  for (const field of ["supplier", "invoiceDate"]) {
    total += 1;
    if (!same(field, expected[field], reading[field])) wrong.push(`${field}: want "${expected[field]}", got "${reading[field]}"`);
  }
  const got = Array.isArray(reading.lines) ? reading.lines : [];
  expected.lines.forEach((want, i) => {
    const line = got[i];
    for (const field of FIELDS[want.kind] || FIELDS.other) {
      total += 1;
      if (!line) wrong.push(`line ${i + 1} ${field}: line missing`);
      else if (!same(field, want[field], line[field])) wrong.push(`line ${i + 1} ${field}: want ${JSON.stringify(want[field])}, got ${JSON.stringify(line[field])}`);
    }
  });
  for (let i = expected.lines.length; i < got.length; i += 1) {
    total += 1;
    wrong.push(`line ${i + 1}: extra line that is not on the bill ("${got[i].printedText || got[i].product}")`);
  }
  const correct = total - wrong.length;
  return { total, correct, wrong, percent: Math.round((correct / total) * 1000) / 10 };
}
