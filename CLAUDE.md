# Inglizcha — English from zero, for Uzbek speakers

Offline PWA that teaches CEFR A1 English to an absolute beginner. UI language: Uzbek (Latin script). Primary learner uses an Android Samsung phone (Chrome; Samsung Internet must also work). The repo owner knows English, authors and reviews all content, and practises alongside the learner on their own phone.

## Pointers — read before working on these areas
- **Content** (`data/`, `scripts/content/`, `review.csv`, translations, examples, credits, licences) → `docs/CONTENT.md`
- **Learning engine** (curriculum structure, spaced repetition, exercises, answer checking, lesson/session composition, TTS) → `docs/LEARNING.md`
- **Product & UI** (screens, navigation, onboarding, XP/streak, sharing, backup, settings, visual design) → `docs/PRODUCT.md`
- `DESIGN-SESSION.md` is the original decision log in Uzbek (history only). When it disagrees with this file or `docs/`, `docs/` wins.

## Stack
- Vite + TypeScript (`strict`), no UI framework. `vite-plugin-pwa` (precache everything, works fully offline after first load).
- `ts-fsrs` for scheduling, `idb` for IndexedDB, `zod` for content schemas, Vitest for tests.
- Hosted on GitHub Pages from the public repo `ingliz-app`, deployed by GitHub Actions; Vite `base` and the PWA `scope`/`start_url` are `/ingliz-app/`.

## Ground rules
- Every learner-facing string is Uzbek Latin, addresses the learner as **siz**, and lives in `src/i18n/uz.ts` (one place, so wording can be reviewed in one file). Uzbek uses `oʻ gʻ` with U+02BB and the tutuq belgisi `ʼ` U+02BC; see `docs/CONTENT.md` for normalisation.
- Learner data stays on the device (IndexedDB). At runtime the app fetches only its own assets: no accounts, analytics, external APIs or CDNs.
- AI is out of scope for the MVP. Explanations and hints go through the `Explainer` interface in `src/ai/` with a static implementation, so an AI-backed one can be added later without touching callers.
- Code licence MIT (`/LICENSE`); everything under `data/` is CC BY-SA 4.0 (`/data/LICENSE`). Keep them separate.
- Code, identifiers, comments and commit messages are in English.
- Core logic (scheduling, answer checking, session building, storage/migrations, export/import) is written test-first.

## Done means
`npm run check` is green: type-check, Vitest, and `content:validate`. For UI changes, the change has also been exercised in a browser at a 360×800 viewport.

## Environment
Windows 11, Node 22, git. GitHub CLI (`gh`) is not installed; GitHub web steps (creating the repo, enabling Pages with source "GitHub Actions") are done by the owner, with exact instructions from you.
