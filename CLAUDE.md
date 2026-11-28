# Rules for working in this project

This project is a small helper for a real business. Wrong answers cost the owner money,
so "looks finished" is not the bar. "The checks pass" is the bar.

## The one rule

Nothing is done until `node checks/all.mjs` says `RESULT: all checks passed`.
Run it yourself before you say you are finished. A hook runs it too.

## How to change the helper

1. A new or changed business rule starts as a case in `cases/cases.json`, with the answer
   the business owner confirmed and who confirmed it in `confirmedBy`.
2. Run the checks and watch the new case fail.
3. Change `site/quote.js` until every case passes.

## What you must not do

- Do not change an `expected` value or delete a case to make a check pass. If a case looks
  wrong, stop and ask the person. Only the business can change a right answer.
- Do not edit `cases/retired.json` or a `confirmedBy` entry yourself. Those record what a
  person in the business agreed to. Ask the person to make that change.
- Do not invent prices, rates, rules or `confirmedBy` entries. If you do not know a rule, ask.
- Do not weaken or remove a check, the hook or the pipeline to get to green.
- Do not leave filler in `site/`: no unfinished markers, no sample text, no promises of
  features that are not there.

## When AI reads the input (photo, voice)

The AI that reads a bill photo or a spoken sentence will make mistakes: a misread digit, a
wrong unit, "2 x 10 l" read as "210 l", a misheard field name. Wrong input gives a wrong
record even when every rule is right. So the same anti-slop rules apply to the reading step:

- **The AI only reads. It never decides.** Whether a record is complete or correct is decided
  by the tested rules (`site/bill.js`), never by the model.
- **Nothing is saved without the farmer seeing it.** Every value the AI read is shown next to
  what was printed or said, and the farmer confirms or corrects it before saving.
- **Never guess.** A value that is not printed or not clearly heard stays empty and is flagged
  as missing. Do not fill it from "what is usual".
- **Check what can be checked.** Plausibility checks are rules too, so they start as tested
  cases: for example nutrient contents between 0 and 100 %, N + P2O5 + K2O at most 100 %,
  total quantity = packs x pack size, approval number in the official format (format to
  confirm). A failed check means "ask the farmer", not "fix it silently".
- **When unsure, ask one short question** instead of picking an answer. For example:
  "Is it 2 cans of 10 l, or 210 l?" or "Was this Mitterfeld or Mittelfeld?"
- **Measure accuracy, do not claim it.** Keep a fixed set of real test inputs (bill photos,
  recorded sentences) with the correct values a person checked, and who checked them. Count
  wrong fields per input and report that number honestly. No "accurate" or "reliable" claim on
  the page or in the pitch without that number behind it.
- **A reading error becomes a test input.** When the AI misreads a real bill or sentence, add
  it to the test set with the correct values. Do not tune the prompt to pass the set and then
  report the same set as proof; keep some inputs back that the prompt was never tuned on.
- **Say what it cannot read.** Bad light, handwriting, folded or multi-page bills, dialect or
  field noise: list the known weak spots in `PITCH.md` under "What it does not do yet".

Questions to settle before calling the reading step reliable (ask the team or the farmer,
do not answer them yourself):

1. Which fields hurt most when wrong (approval number, quantity, unit, nutrient content)?
   Those get the strictest checks and a confirm question every time.
2. How many real bills and sentences are in the test set, from how many suppliers and voices?
3. What error rate per field is acceptable before the farmer must type it in by hand?
4. What happens when the photo is unreadable or the network is down? (Typing in by hand must
   always work.)
5. Who checked the correct values in the test set?

## Where things are

- `site/` is what the customer sees. `site/quote.js` holds the business rules.
- `cases/cases.json` holds the real cases and their confirmed answers.
- `site/scan.html` and `site/scan.js` are the bill scanner (photo -> Claude -> farmer checks
  every line). `site/bill.js` holds its rules; `tests/bill.test.mjs` tests them.
  `site/reader.js` holds the AI readers (Qwen3-VL via OpenRouter, Claude via Anthropic).
- `tests/reading/` holds test bills with their correct values. `tools/score-reading.mjs`
  counts the fields a reader got wrong; that number is the accuracy we may report.
- `checks/` holds the checks. `checks/all.mjs` runs all of them: a self-test, the real cases,
  a comparison with the last saved cases, and the slop scan.
- `.claude/settings.json` wires the hook. `.github/workflows/pipeline.yml` is the pipeline.
