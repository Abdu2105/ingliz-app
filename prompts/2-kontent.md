# Phase 2 — Content pipeline and the full A1 course

Read `CLAUDE.md`, then `docs/CONTENT.md` and `docs/LEARNING.md`. Phase 1 is deployed. Its two sample units are the format reference. Talk to the owner in Uzbek.

**Goal of this phase:** every A1 unit drafted, reviewed by the owner and approved, so the full course is playable. The owner is the quality gate: each checkpoint below ends with you stopping and waiting for their answer.

## Steps

1. **Pipeline.** Implement `content:fetch`, `content:build`, `review:export` and `review:import` as described in `docs/CONTENT.md`, with tests for the CSV round trip. Cover a BOM, CRLF, a file re-saved by Excel, and Uzbek characters.
   - *Done when* the round trip export → edit → import changes exactly the edited rows.

2. **Checkpoint A: the course plan.** From CEFR-J A1, gap-filled with NGSL, propose:
   - the unit list: 25–30 units with title, order and topic;
   - the grammar list: 15–20 topics, each attached to a unit;
   - the approximate word count per unit, about 300–500 words in total.

   Present it as one table, then **stop** for the owner's edits and approval.

3. **Checkpoint B: the uzRead mapping.** Propose the mapping table from English sounds to Uzbek Latin, with 3 example words per row. **Stop** for approval, then add the table to `docs/CONTENT.md` under "uzRead mapping".

4. **Draft.** Run `content:build` with the approved plan. Then write, as `draft`:
   - Uzbek meanings, uzRead, and Uzbek translations of the examples for every word;
   - every grammar explanation card with its examples and `build` exercises;
   - the rest of unit 0: all 26 letters and every sound listed in `docs/LEARNING.md`.

   Prefer Tatoeba sentences and fill the gaps yourself. Check each entry against the four translation risks.
   - *Done when* `content:validate` passes with every planned unit fully drafted.

5. **Checkpoint C: review.** Run `review:export` and tell the owner in Uzbek how to fill `review.csv` (`ok`/`fix` plus comment) and send it back. **Stop.**

6. **Apply the review.** Run `review:import`, then redraft every `fix` item using its note, export only those, and repeat checkpoint C.
   - *Done when* no `draft` or `fix` items remain, every unit is playable, `credits.json` lists every source used (including each Tatoeba sentence link), and `npm run check` is green.

7. **Ship.** Push, confirm the deploy, and give the owner a one-paragraph Uzbek summary: how many units, words, grammar topics and sentences, and from which sources.

Commit after each step.
