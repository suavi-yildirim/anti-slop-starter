// The AI readers: a bill photo in, the printed item lines out. They only read; bill.js decides.
// Works in the browser (scan.js) and in Node (tools/score-reading.mjs).
import { KINDS } from "./bill.js";

export const READERS = {
  gemma: {
    label: "Gemma 4 31B · Open Source (Apache 2.0) · kostenlos/free über OpenRouter",
    model: "google/gemma-4-31b-it:free",
    // Free models are often busy; OpenRouter then tries the next one in this list.
    fallbackModels: ["google/gemma-4-26b-a4b-it:free"],
    keyHint: "OpenRouter API key (sk-or-…), kostenloses Konto · free account",
    openrouter: true,
    strictSchema: false, // the free endpoint has no strict JSON schema; normalizeReading() checks the shape
  },
  qwen: {
    label: "Qwen3-VL 235B · Open Source (Apache 2.0) über OpenRouter",
    model: "qwen/qwen3-vl-235b-a22b-instruct",
    keyHint: "OpenRouter API key (sk-or-…), braucht Guthaben · needs credits",
    openrouter: true,
    strictSchema: true,
  },
  claude: {
    label: "Claude Opus 5.5 · Anthropic (nicht Open Source)",
    model: "claude-opus-5-5",
    keyHint: "Anthropic API key (sk-ant-…)",
  },
};

const num = { anyOf: [{ type: "number" }, { type: "null" }] };
export const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["supplier", "invoiceDate", "lines"],
  properties: {
    supplier: { type: "string" },
    invoiceDate: { type: "string" },
    lines: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["printedText", "kind", "product", "approvalNo", "packCount", "packSize", "unit", "nPercent", "p2o5Percent", "k2oPercent"],
        properties: {
          printedText: { type: "string" },
          kind: { type: "string", enum: KINDS },
          product: { type: "string" },
          approvalNo: { type: "string" },
          packCount: num,
          packSize: num,
          unit: { type: "string", enum: ["l", "kg", "t", "Stk", ""] },
          nPercent: num,
          p2o5Percent: num,
          k2oPercent: num,
        },
      },
    },
  },
};

export const SYSTEM = `You read photos of bills and delivery notes that farmers get from agricultural suppliers (mostly German).
Return every item line of the bill, in the printed order. For each line:
- printedText: the line exactly as printed (article number, name, quantity).
- kind: "pesticide" for plant-protection products (Pflanzenschutzmittel: herbicide, fungicide, insecticide, growth regulator, adjuvant with approval), "fertiliser" for mineral or organic fertilisers and lime (Dünger, Kalk), "other" for everything else (seed, diesel, deposit, delivery fee, discount).
- product: the trade name without pack size and without words like "Fungizid" or "Herbizid".
- approvalNo: the German approval number (Zulassungsnummer, "Zul.-Nr.") only if it is printed on the bill; otherwise "".
- packCount and packSize: number of packs and size of one pack (e.g. "2 Kan." with "Kanister 10 l" -> 2 and 10; "1,5 t lose" -> 1 and 1.5). Use null if not printed.
- unit: unit of packSize: "l", "kg", "t", "Stk" or "".
- nPercent, p2o5Percent, k2oPercent: nutrient contents only if printed (for example "KAS 27 % N" gives N 27 and nothing else; "NPK 15-15-15" gives 15, 15, 15); otherwise null. Never use 0 for a value that is not printed.
supplier: the company that issued the bill. invoiceDate: YYYY-MM-DD, or "" if not readable.
Never guess. If a value is not printed or not readable, use "" or null. Decimal commas become decimal points.
Answer with the JSON object only.`;

const ASK = "Read all item lines of this bill.";

export class ReadError extends Error {
  constructor(message, kind) {
    super(message);
    this.kind = kind; // "key" | "busy" | "offline" | "other"
  }
}

function parseJson(text) {
  const clean = String(text).trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/, "").trim();
  try {
    return JSON.parse(clean);
  } catch {
    throw new ReadError("The model's answer was not valid JSON. Try again or type the lines in by hand.", "other");
  }
}

// Brings any model answer into the exact shape the page and the rules expect.
// It never invents values: anything missing or unreadable becomes "" or null, which the rules then flag.
const UNITS = ["l", "kg", "t", "Stk", ""];
function toNumber(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const t = v.trim().replace(/\s/g, "").replace(",", ".");
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}
const toText = (v) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
function toUnit(v) {
  const u = toText(v).toLowerCase().replace(/\.$/, "");
  if (["l", "liter", "litre"].includes(u)) return "l";
  if (u === "kg") return "kg";
  if (["t", "to", "tonne", "tonnen"].includes(u)) return "t";
  if (["stk", "stück", "st"].includes(u)) return "Stk";
  return UNITS.includes(u) ? u : "";
}
export function normalizeReading(raw) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.lines)) {
    throw new ReadError("The model's answer had no item lines. Try again or type the lines in by hand.", "other");
  }
  const date = toText(raw.invoiceDate);
  return {
    supplier: toText(raw.supplier),
    invoiceDate: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "",
    lines: raw.lines
      .filter((l) => l && typeof l === "object")
      .map((l) => ({
        printedText: toText(l.printedText),
        kind: KINDS.includes(l.kind) ? l.kind : "other",
        product: toText(l.product),
        approvalNo: toText(l.approvalNo),
        packCount: toNumber(l.packCount),
        packSize: toNumber(l.packSize),
        unit: toUnit(l.unit),
        nPercent: toNumber(l.nPercent),
        p2o5Percent: toNumber(l.p2o5Percent),
        k2oPercent: toNumber(l.k2oPercent),
      })),
  };
}

// Open models through OpenRouter (plain HTTP, works from a phone browser).
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function readWithOpenRouter(reader, imageBase64, apiKey, { fetchImpl = fetch, mediaType = "image/jpeg", retries = 2, wait = sleep } = {}) {
  const r = READERS[reader];
  const format = r.strictSchema
    ? { response_format: { type: "json_schema", json_schema: { name: "bill", strict: true, schema: SCHEMA } }, provider: { require_parameters: true } }
    : { response_format: { type: "json_object" } };
  const system = r.strictSchema ? SYSTEM : `${SYSTEM}\nThe JSON must match this JSON schema exactly:\n${JSON.stringify(SCHEMA)}`;
  const models = r.fallbackModels ? { models: [r.model, ...r.fallbackModels] } : { model: r.model };
  let res;
  for (let attempt = 0; ; attempt += 1) {
    try {
      res = await fetchImpl("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "X-Title": "Feldbuch" },
        body: JSON.stringify({
          ...models,
          temperature: 0,
          max_tokens: 8000,
          ...format,
          messages: [
            { role: "system", content: system },
            {
              role: "user",
              content: [
                { type: "image_url", image_url: { url: `data:${mediaType};base64,${imageBase64}` } },
                { type: "text", text: ASK },
              ],
            },
          ],
        }),
      });
    } catch {
      throw new ReadError("No connection.", "offline");
    }
    // Busy free servers answer 429; wait as long as OpenRouter asks (at most 20 s) and try again.
    if (res.status !== 429 || attempt >= retries) break;
    const after = Number(res.headers && res.headers.get && res.headers.get("retry-after"));
    await wait(Number.isFinite(after) && after > 0 ? Math.min(after, 20) * 1000 : 5000 * (attempt + 1));
  }
  const body = await res.json().catch(() => ({}));
  const said = body.error && body.error.message ? ` (OpenRouter: ${body.error.message})` : "";
  if (res.status === 401) throw new ReadError(`The API key was rejected${said}.`, "key");
  if (res.status === 403) throw new ReadError(`OpenRouter refused the request${said}.`, "key");
  if (res.status === 402) throw new ReadError(`The OpenRouter account has no credits left${said}.`, "key");
  if (res.status === 429) throw new ReadError(`The free model is busy or the daily limit is reached (about 20 per minute, 50 per day). Wait a minute and try again, or type the lines in by hand${said}.`, "busy");
  if (!res.ok) throw new ReadError(`OpenRouter error ${res.status}: ${(body.error && body.error.message) || "unknown"}`, "other");
  const choice = body.choices && body.choices[0];
  if (!choice || !choice.message || !choice.message.content) throw new ReadError("The model returned no result.", "other");
  if (choice.finish_reason === "length") throw new ReadError("The bill is too long to read in one go. Photograph one page at a time.", "other");
  return normalizeReading(parseJson(choice.message.content));
}

// Claude through the official Anthropic SDK, loaded only when needed.
let Anthropic = null;
export async function readWithClaude(imageBase64, apiKey) {
  try {
    if (!Anthropic) Anthropic = (await import("https://esm.sh/@anthropic-ai/sdk")).default;
  } catch {
    throw new ReadError("No connection.", "offline");
  }
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  let response;
  try {
    response = await client.beta.messages.create({
      model: READERS.claude.model,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: "image/jpeg", data: imageBase64 } },
            { type: "text", text: ASK },
          ],
        },
      ],
    });
  } catch (problem) {
    if (problem instanceof Anthropic.AuthenticationError) throw new ReadError("The API key was rejected.", "key");
    if (problem instanceof Anthropic.RateLimitError) throw new ReadError("Too many requests.", "busy");
    if (problem instanceof Anthropic.APIConnectionError) throw new ReadError("No connection.", "offline");
    throw new ReadError(problem.message, "other");
  }
  if (response.stop_reason === "refusal") throw new ReadError("The model declined to read this image.", "other");
  if (response.stop_reason === "max_tokens") throw new ReadError("The bill is too long to read in one go. Photograph one page at a time.", "other");
  const text = response.content.find((b) => b.type === "text");
  if (!text) throw new ReadError("The model returned no result.", "other");
  return normalizeReading(parseJson(text.text));
}

export function readBill(reader, imageBase64, apiKey) {
  return reader === "claude" ? readWithClaude(imageBase64, apiKey) : readWithOpenRouter(reader, imageBase64, apiKey);
}
