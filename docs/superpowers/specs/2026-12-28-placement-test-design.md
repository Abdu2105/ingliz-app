# Placement test ("Daraja testi")

The owner asked for it on 2026-12-28 and chose approach 1 (conversation in Uzbek). It replaces the earlier "no placement test" decision.

## Intent

Someone who already knows some English should find out where to start. The test covers vocabulary, listening, grammar and reading. Afterwards the learner chooses: mark everything before their level as learned, or study it all from the beginning. Skipped lessons stay open for replay.

## Approaches

1. **Measure inside A1 only (chosen).** Every result has a lesson to start from. It cannot tell A2 from B1.
2. Measure A1–B1. A finer level, but A2/B1 learners would get no lessons.
3. Write an A2 course first. The most complete, but hundreds of words to review before anything ships.

## Design

- **Stages.** `data/placement.json` splits units 1–27 into 5 stages (units 1–5, 6–11, 12–17, 18–22, 23–27). Each has one short passage with two questions.
- **Questions.** 10 per stage: 3 words (choice), 3 listening (1 word, 2 sentences → Uzbek meaning), 2 grammar (`build`), 2 reading. Everything but the passages comes from approved course content. Words are never typed, because a correct synonym would count as wrong.
- **Fallbacks.** No English voice: listening becomes word questions. Passage not approved: reading becomes word questions.
- **Climbing.** Stages run from easiest to hardest. A stage is passed with 8 of 10; the third mistake ends the test. A beginner is done in 3 questions, someone who knows A1 in 50. "Bilmayman" counts as a mistake and discourages guessing.
- **Result.** The learner starts at the first unit of the first stage not passed. The screen shows stages passed, the score per skill, and the choice.
- **Skipping.** Every earlier unit not yet passed, unit 0 included, is skipped the way "Bilaman" does it, but outside the daily limit and without using up that day's budget. First reviews are spread at about 10 a day (at least the usual 14 days), so hundreds of words do not come due together.
- **No XP, study time or streak**, and no cards are rated. Leaving midway saves nothing. The test can be retaken.
- **Where.** A card on Bosh until the first lesson is done or the test is taken; always in Profil.
- **Storage.** Optional `meta.placement` `{ at, passed, total, skippedAt? }`. Old backups stay valid, so the format number does not change.

## Non-goals

A2+ levels, per-lesson placement, undo.
