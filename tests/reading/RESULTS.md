# Reading accuracy log

Each run: one test bill, one AI reader, scored field by field with
`node tools/score-reading.mjs <expected.json> --gemma|--qwen <image>` (or `--reading <saved.json>`).
A field counts as correct only if it matches the value printed on the bill; an invented value counts as wrong.

| Date | Bill | Image | Reader | Fields correct | Time |
|---|---|---|---|---|---|
| 2026-11-28 | sample-bill-1 | sample-bill-1-photo.jpg (tilted, uneven light) | google/gemma-4-31b-it:free via OpenRouter | 36 of 36 (100 %) | 34.3 s |

## What this does and does not show

- It shows the free open-source model read one synthetic German supplier bill without a single
  wrong field, including the five traps listed in `sample-bill-1.expected.json`.
- It does not show accuracy on real bills: one bill, one run, printed (not handwritten), made by
  us. Real bills from different suppliers, crumpled paper, bad light and handwriting are untested.
- The prompt was written before this bill existed, but this bill is now known; new test bills
  should come from real suppliers and be scored before any prompt change.
