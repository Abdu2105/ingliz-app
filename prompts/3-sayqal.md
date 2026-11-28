# Phase 3 — Polish

Read `CLAUDE.md` and `docs/PRODUCT.md`. The full A1 course is deployed. Talk to the owner in Uzbek.

**Goal of this phase:** the app feels finished on the learner's Samsung phone.

## Steps

1. **Collect feedback.** Ask the owner for everything they and the learner noticed while using the app: bugs, confusing words or screens, missing things. Turn it into a numbered list and confirm it with the owner before changing anything.

2. **Fix the list.** Work through the confirmed items. Write a failing test first for every logic bug.
   - *Done when* every item is fixed, or the owner has explicitly deferred it.

3. **Design pass.** Review every screen at 360×800 in both themes, checking:
   - spacing and visual hierarchy;
   - the lesson path visuals;
   - feedback animations and sound effects;
   - empty states (no due reviews, everything finished, "Tayyorlanmoqda");
   - text overflow on long Uzbek strings;
   - 200% font scaling.

   Then read the whole of `src/i18n/uz.ts` aloud in your head as the learner: plain, warm, siz.

4. **Quality bar.** Bring the deployed URL in Lighthouse mobile to 90 or more in Performance, Accessibility and Best Practices, and make it installable. Check the following for screen readers:
   - every interactive element has an accessible name;
   - focus order is correct;
   - colour contrast is AA in both themes.

5. **Mualliflar va manbalar.** Make sure the credits screen renders all of `credits.json` readably (grouped by source, licence links), and that the owner's own credit as author and reviewer is in place.

6. **Owner README.** Write `README.md` in Uzbek for the owner:
   - how to add or change a word;
   - how to run a review round;
   - how to deploy;
   - how to back up and restore the learner's progress;
   - where the decisions live (`docs/`).

7. **Final device check.** Repeat the Samsung checklist from phase 1 on the deployed build, and add the following:
   - an update over an existing install keeps progress (migration check);
   - Samsung Internet works.

Commit after each step.
