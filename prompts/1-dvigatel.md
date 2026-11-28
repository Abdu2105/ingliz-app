# Phase 1 — Engine, with two sample units

Read `CLAUDE.md` and all of `docs/` first. They hold every product decision, so this prompt only sets the scope and order of the work. The learner-facing language is Uzbek. Talk to the owner in Uzbek too.

**Goal of this phase:** a working, installable, deployed app that teaches two small hand-written units end to end. The full A1 course comes in phase 2, so build the engine to handle any amount of content.

## Steps

1. **Scaffold.**
   - Run `git init` and create a Vite + TypeScript project in this folder. Keep the existing files.
   - Add `vite-plugin-pwa`, `ts-fsrs`, `idb`, `zod` and Vitest.
   - Add `.gitignore` (with `sources/`), `LICENSE` (MIT) and `data/LICENSE` (CC BY-SA 4.0).
   - Add an `npm run check` script that runs type-check, tests and `content:validate`.
   - *Done when* `npm run check` and `npm run build` pass on the empty skeleton.

2. **Content schema and loader.**
   - Write the zod schemas from `docs/CONTENT.md` in `src/content/schema.ts`.
   - Write `content:validate` and `content:normalize`, with tests.
   - Write the loader that gives the app only approved, playable content.
   - *Done when* the validator fails on a fixture for each listed failure case and passes on valid data.

3. **Core logic, test-first.**
   - Scheduling: the FSRS wrapper with rating mapping, per-session worst outcome, direction by stability, and lapse/qiyin tracking.
   - Answer checking: normalisation, contractions, the almost-correct rule.
   - The session builder.
   - Lesson composition and exercise generation, including distractors.
   - Daily-goal active time, the 04:00 day boundary, and streak with weekly muzlatish.
   - XP.
   - IndexedDB storage with versioned migrations.
   - Export/import.
   - *Done when* every rule in `docs/LEARNING.md` and the backup rules in `docs/PRODUCT.md` have at least one test, and all of them are green.

4. **Sample content.** Hand-write two units and mark them `approved` so the app is usable:
   - **Unit 0**: 8 letters and 3 hard sounds, with minimal pairs.
   - **Unit 1, Salomlashish**: 2 lessons of about 5 words, plus one grammar topic (*I am / you are*) with 3 `build` exercises.

   Follow the Uzbek writing rules. These units are the format reference for phase 2.

5. **UI.** Build every screen from `docs/PRODUCT.md`, every exercise type from `docs/LEARNING.md`, TTS with the no-voice banner, onboarding, settings, sharing, backup, the hidden unlock, and the `Explainer` seam with its static implementation. Put all strings in `src/i18n/uz.ts`.
   - *Done when* you have driven the production build (`npm run preview`) at 360×800 through all of the following, in light and dark theme:
     - onboarding;
     - unit 0;
     - one full lesson of unit 1 (every exercise type appears);
     - a review session, after faking time forward with a dev-only clock override;
     - a unit test;
     - export, then wiping storage, then import, with progress identical afterwards;
     - the share text.

6. **PWA and deploy.**
   - Write the manifest and icons, and precache all assets and `data/`.
   - Add a GitHub Actions workflow that runs `npm run check`, builds, and deploys to Pages.
   - Ask the owner to create the empty public repo `ingliz-app` on github.com and set Settings → Pages → Source to "GitHub Actions". Give exact click-by-click steps in Uzbek, then push.
   - *Done when* the deployed URL loads, works offline after one visit (check in DevTools with network offline), and Lighthouse reports it installable.

7. **Hand-off to the owner.** Write a short checklist in Uzbek for testing on the Samsung phone:
   - install from Chrome;
   - voice check;
   - one lesson in airplane mode;
   - share to Telegram;
   - export to Saved Messages.

   Also list any decision you had to make that the docs did not cover. Record each such decision in the right `docs/` file.

Work through the steps in order. After each step, commit with a clear message.
