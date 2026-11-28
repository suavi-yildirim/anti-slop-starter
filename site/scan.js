// Bill scanner: photo -> an AI reader (reader.js) reads the lines -> the farmer checks every line ->
// rules in bill.js decide what is still missing -> CSV. The AI never decides that a line is complete.
import { KINDS, checkLine, checkBill, billToCsv } from "./bill.js";
import { READERS, readBill } from "./reader.js";

const MAX_SIDE = 1568; // longest image side sent to the model, in pixels
const keyStore = (reader) => `feldbuch.key.${reader}`;
const $ = (id) => document.getElementById(id);
let bill = null;
let rawReading = null;

for (const [id, r] of Object.entries(READERS)) $("reader").add(new Option(r.label, id));
$("reader").value = localStorage.getItem("feldbuch.reader") || "gemma";
function showKey() {
  const reader = $("reader").value;
  localStorage.setItem("feldbuch.reader", reader);
  $("keyHint").textContent = READERS[reader].keyHint;
  $("apiKey").value = localStorage.getItem(keyStore(reader)) || "";
}
showKey();
$("reader").addEventListener("change", showKey);
$("apiKey").addEventListener("change", () => localStorage.setItem(keyStore($("reader").value), $("apiKey").value.trim()));
$("forgetKey").addEventListener("click", () => {
  localStorage.removeItem(keyStore($("reader").value));
  $("apiKey").value = "";
});

function showError(text) {
  $("error").textContent = text;
  $("error").hidden = !text;
}

// Phone photos are large; shrink before sending.
async function toJpegBase64(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  $("preview").src = canvas.toDataURL("image/jpeg", 0.6);
  $("preview").hidden = false;
  return canvas.toDataURL("image/jpeg", 0.85).split(",")[1];
}

const MESSAGES = {
  key: "Der API-Schlüssel stimmt nicht oder das Guthaben ist leer · The API key was rejected or has no credit.",
  busy: "Zu viele Anfragen, bitte kurz warten · Too many requests, wait a moment.",
  offline: "Keine Verbindung · No connection. Type the lines in by hand instead.",
};

$("photo").addEventListener("change", async () => {
  const file = $("photo").files[0];
  if (!file) return;
  const reader = $("reader").value;
  const apiKey = $("apiKey").value.trim();
  showError("");
  if (!apiKey) {
    showError("Bitte zuerst den API-Schlüssel eingeben · Enter the API key first.");
    return;
  }
  localStorage.setItem(keyStore(reader), apiKey);
  $("busy").hidden = false;
  $("review").hidden = true;
  try {
    const started = Date.now();
    rawReading = { reader, model: READERS[reader].model, result: await readBill(reader, await toJpegBase64(file), apiKey) };
    rawReading.seconds = Math.round((Date.now() - started) / 100) / 10;
    bill = JSON.parse(JSON.stringify(rawReading.result));
    $("readBy").textContent = `Gelesen von · Read by ${READERS[reader].model} in ${rawReading.seconds} s`;
    render();
  } catch (problem) {
    showError(MESSAGES[problem.kind] || `Lesen fehlgeschlagen · Reading failed: ${problem.message}`);
  } finally {
    $("busy").hidden = true;
  }
  $("photo").value = "";
});

$("rawDownload").addEventListener("click", () => {
  if (rawReading) download(`ai-reading-${rawReading.reader}.json`, JSON.stringify(rawReading, null, 2), "application/json");
});

$("manual").addEventListener("click", () => {
  rawReading = null;
  $("readBy").textContent = "";
  bill = { supplier: "", invoiceDate: "", lines: [] };
  addLine();
});
$("addLine").addEventListener("click", addLine);

function addLine() {
  bill.lines.push({ printedText: "", kind: "pesticide", product: "", approvalNo: "", packCount: null, packSize: null, unit: "l", nPercent: null, p2o5Percent: null, k2oPercent: null });
  render();
}

const FIELDS = [
  ["product", "Produkt · Product", "text"],
  ["approvalNo", "Zulassungs-Nr. · Approval no.", "text", "pesticide"],
  ["packCount", "Anzahl · Packs", "number"],
  ["packSize", "Gebinde · Pack size", "number"],
  ["unit", "Einheit · Unit", "text"],
  ["nPercent", "N %", "number", "fertiliser"],
  ["p2o5Percent", "P₂O₅ %", "number", "fertiliser"],
  ["k2oPercent", "K₂O %", "number", "fertiliser"],
];
const KIND_LABEL = { pesticide: "Pflanzenschutz · Plant protection", fertiliser: "Dünger · Fertiliser", other: "Sonstiges · Other" };

function render() {
  $("review").hidden = false;
  $("supplier").value = bill.supplier || "";
  $("invoiceDate").value = bill.invoiceDate || "";
  const list = $("lines");
  list.innerHTML = "";
  bill.lines.forEach((line, i) => {
    const r = checkLine(line);
    const card = document.createElement("div");
    card.className = `line ${r.missing.length ? "todo" : "ok"}`;
    const head = document.createElement("div");
    head.className = "line-head";
    head.innerHTML = `<strong>${i + 1}</strong>`;
    const kind = document.createElement("select");
    kind.setAttribute("aria-label", "Art · Kind");
    for (const k of KINDS) kind.add(new Option(KIND_LABEL[k], k, false, line.kind === k));
    kind.addEventListener("change", () => { line.kind = kind.value; render(); });
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Entfernen · Remove";
    remove.addEventListener("click", () => { bill.lines.splice(i, 1); render(); });
    head.append(kind, remove);
    card.append(head);
    if (line.printedText) {
      const printed = document.createElement("p");
      printed.className = "printed";
      printed.textContent = `Auf der Rechnung · On the bill: ${line.printedText}`;
      card.append(printed);
    }
    const grid = document.createElement("div");
    grid.className = "grid";
    for (const [key, label, type, onlyFor] of FIELDS) {
      if (onlyFor && onlyFor !== r.kind) continue;
      const wrap = document.createElement("label");
      wrap.textContent = label;
      const input = document.createElement("input");
      input.type = type;
      if (type === "number") input.step = "any";
      input.value = line[key] === null || line[key] === undefined ? "" : line[key];
      input.addEventListener("change", () => {
        line[key] = type === "number" ? (input.value === "" ? null : Number(input.value)) : input.value;
        render();
      });
      wrap.append(input);
      grid.append(wrap);
    }
    card.append(grid);
    const status = document.createElement("p");
    status.className = "status";
    status.textContent = r.missing.length
      ? `Fehlt · Missing: ${r.missing.join(", ")}`
      : r.kind === "other"
        ? "Nicht für das Feldbuch · Not needed for the records"
        : `✓ Vollständig · Complete${r.totalQuantity !== null ? ` — ${r.totalQuantity} ${r.unit}` : ""}`;
    card.append(status);
    list.append(card);
  });
  const s = checkBill(bill);
  $("summary").textContent =
    `${s.pesticides} Pflanzenschutz · plant protection, ${s.fertilisers} Dünger · fertiliser, ${s.others} Sonstiges · other. ` +
    (s.readyToSave ? "Alles vollständig · Everything complete." : `${s.linesToReview} Zeile(n) prüfen · line(s) to check.`);
  $("summary").className = s.readyToSave ? "summary ok" : "summary todo";
  $("save").disabled = !s.readyToSave;
}

$("supplier").addEventListener("change", () => { bill.supplier = $("supplier").value; });
$("invoiceDate").addEventListener("change", () => { bill.invoiceDate = $("invoiceDate").value; });

$("save").addEventListener("click", () => {
  if (!checkBill(bill).readyToSave) return;
  const stamp = bill.invoiceDate || new Date().toISOString().slice(0, 10);
  download(`einkauf-${stamp}.csv`, "﻿" + billToCsv(bill), "text/csv");
  download(`einkauf-${stamp}.json`, JSON.stringify(bill, null, 2), "application/json");
});

function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}
