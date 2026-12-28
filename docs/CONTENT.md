# Content

All course content is JSON under `data/`, edited on a computer and shipped by redeploying. The zod schemas in `src/content/schema.ts` are the single source of truth for its shape: the app loader and every content script import them.

## Files

```
data/
  words.json            all words
  units/NN-slug.json    one file per unit (00-alifbo, 01-salomlashish, …)
  grammar/slug.json     one file per grammar topic
  sounds.json           unit 0: letters, sounds, minimal pairs
  placement.json        placement test: stages, reading passages and their questions
  credits.json          sources, licences, contributors (rendered by "Mualliflar va manbalar")
  LICENSE               CC BY-SA 4.0
```

Illustrative shapes (the schema file is authoritative once it exists):

```jsonc
// words.json element
{ "id": "hello", "en": "hello", "pos": "interj",
  "ipa": { "us": "həˈloʊ", "gb": "həˈləʊ" }, "uzRead": "xelou",
  "uz": ["salom"], "acceptEn": ["hello", "hi"],
  "examples": [{ "en": "Hello, Tom!", "uz": "Salom, Tom!", "source": { "tatoeba": 12345 } }],
  "cefr": "A1", "lists": ["cefrj", "ngsl"], "status": "approved", "note": "" }

// units/01-salomlashish.json
{ "id": "u01", "title": "Salomlashish", "order": 1, "cefr": "A1", "grammar": ["to-be-1"],
  "lessons": [{ "id": "u01l1", "words": ["hello", "goodbye", "yes", "no"],
                "extra": [{ "id": "u01l1b1", "type": "build",
                            "uz": "Salom, mening ismim Ali.", "en": "Hello, my name is Ali.",
                            "accept": [], "status": "approved", "note": "" }] }] }

// grammar/to-be-1.json
{ "id": "to-be-1", "title": "I am, you are", "status": "approved",
  "explanation": "3–6 short Uzbek sentences, incl. a comparison with Uzbek",
  "examples": [{ "en": "I am Ali.", "uz": "Men Aliman." }],
  "exercises": [{ "id": "to-be-1-e1", "type": "build", "uz": "…", "en": "…", "accept": [] }] }
```

Example sentences without a Tatoeba source carry `"source": { "author": "claude" }`.

A reading and listening lesson (`u07r`, always last in its unit) has a `title` and a `reading` block with nothing else: `status`, `lines` (`who?`, `en`, `uz`), exactly 4 `questions` (`uz`, `answer`, 3 `wrong`; the first 2 are asked by ear) and `note`. It uses only words taught up to its unit (`tests/reading.test.ts`). In review it is a `text` row: the owner can edit the translations, one line each, and comments on the questions.

Conventions the validator enforces:
- A unit file is named `NN-slug.json` where `NN` equals the unit's `order`; a grammar file is named `<id>.json`.
- Exercise ids are global across units and grammar files. Use `<lessonId>b<n>` for a lesson's builds and `<grammarId>-e<n>` for a topic's exercises.
- A lesson lists `words`, `letters` or `sounds` (unit 0), an optional `grammar` topic (which must also be in the unit's `grammar`), and `extra` hand-written exercises. An `extra` exercise carries its own `status`: until it is approved only that exercise is hidden. It uses only words taught up to its lesson (`tests/lessonExercises.test.ts`).
- Letters and sounds in `sounds.json` carry a `status` like words do.

## Status and gating

`status` is one of `draft | fix | approved` on words and grammar topics.
- The app only shows approved content. Placement passages carry a `status` too; they are not in `review.csv`, so the owner approves them in conversation.
- A unit is playable only when every word and grammar topic it references is approved. Otherwise it shows as "Tayyorlanmoqda".
- `content:validate` fails on:
  - schema errors;
  - dangling ids;
  - duplicate ids or English headwords;
  - a word with no Uzbek meaning or no example;
  - Cyrillic characters in any Uzbek field (`/[Ѐ-ӿ]/`);
  - non-normalised apostrophes.

## Pipeline (npm scripts)

| script | does |
|---|---|
| `content:fetch` | downloads the raw sources into `sources/` (git-ignored; the raw lists are never committed). URLs and versions live in `scripts/content/sources.ts`. |
| `content:build` | selects A1 words, assigns them to units/lessons per the approved unit plan, attaches Tatoeba example candidates, and writes or updates entries as `draft` without overwriting approved fields |
| `content:normalize` | rewrites Uzbek apostrophes to their proper characters |
| `review:export` | writes `review.csv` covering every `draft`/`fix` item |
| `review:import` | reads the owner's decisions back into `data/` |
| `content:validate` | all checks above; part of `npm run check` |

**Translations, uzRead and Uzbek explanations** are written by Claude Code during the working session, directly into the data files as `draft`. No script calls an LLM API.

**Course plan.** `scripts/content/plan.json` (schema in `scripts/content/plan.ts`) is the plan the owner approved at checkpoint A: units in order (`order`, `slug`, Uzbek `title`, English `topic`, `grammar` ids, `words`) and the grammar topics. A plan word is a headword, or `headword:pos` (CEFR-J pos such as `verb`) when CEFR-J lists it under several parts of speech. A word may appear in only one unit. Unit 0 is not in the plan. A unit's `cefr` is `A1` unless the plan says otherwise. A2 (units 28–51, `docs/superpowers/specs/2026-12-28-a2-course-design.md`) enters `plan.json` in batches of 4 units, each reviewed and shipped before the next.

**content:fetch** keeps everything in `sources/` and skips files already there (`--force` re-downloads). CEFR-J comes as an `.xlsx` inside a zip and Tatoeba as `.bz2`; both are unpacked by the script itself. kaikki.org entries are fetched one per headword (plan + `words.json`), with a pause between requests.

**content:build** (pure core in `scripts/content/buildCore.ts`, tested):
- **Words**: new plan words become `draft` entries with `pos` from CEFR-J, IPA (US from CMUdict, which is consistent General American, with kaikki.org as the fallback; GB from kaikki.org's RP entry; both normalised to one dictionary style), `lists` (`cefrj`, `ngsl`) and every CEFR-J spelling in `acceptEn` (`color/colour`). Uzbek fields are left empty for the drafting pass. Approved words are never touched; draft/fix words only get fields that are still empty.
- **Examples**: up to 2 Tatoeba candidates per word, each sentence used once in the course. A candidate is 3–10 words long, has no digits, and has at most one word outside the course vocabulary (a few function words and Tatoeba's stock names always count as known). Sentences with an Uzbek Latin translation come first; the translation is kept with normalised apostrophes unless it is written in old or Turkish-style Latin (`ş ç ğ ı`), in which case only the English is kept and the Uzbek is drafted by hand. Cyrillic Uzbek is never used.
- **Units**: one file per plan unit (`NN-slug.json`; a file whose slug changed is renamed). Existing lessons are kept; new words are appended as lessons of at most 6 (about 5) words, in plan order. Each grammar topic is attached to the last lesson without one, or gets a grammar-only lesson.
- **Grammar**: a `draft` stub per new topic (explanation and examples are drafted by hand).
- **Report**: new words, words CEFR-J lists neither at A1 nor at the unit's level, headwords with several A1 parts of speech, missing IPA, words with no Tatoeba candidate.

**review.csv**
- Columns: `kind` (word | example | grammar | sentence | text), `id`, `en`, `uz`, `uzRead`, `ipa_us`, `example_en`, `example_uz`, `status`, `comment`.
- The owner fills `status` with `ok` or `fix` and writes a reason in `comment`.
- Write the file as UTF-8 **with BOM** and CRLF, so Excel on Windows shows Uzbek characters correctly. Import must also accept files re-saved by Excel or Google Sheets.
- On import, `ok` → `approved`; `fix` → status `fix` with the comment kept in `note` for the next drafting pass.
- **Rows**: a `word` row carries the word and its first example; each further example is an `example` row with id `word#N`; a `grammar` row has the title in `en`, the explanation in `uz`, and the examples and exercises one per line in `example_en`/`example_uz` (exercises marked `▸`). An item's previous note (a `fix` reason, or a draft's note such as why it went back to draft) is pre-filled in `comment`. Unit 0 rows: a `letter` row has the letter's note in `uz` and its name in `uzRead`; a `sound` row has the title and explanation in `uz` and its examples and minimal pairs (`a / b`) one per line. A `sentence` row is a lesson's `extra` exercise: `en` and `uz`, with the other accepted answers in `example_en`; only `uz` is editable.
- **Edits in the sheet**: the owner may also correct `uz` (meanings separated by `;`), `uzRead` and `example_uz` directly (for grammar: `uz` and the `example_uz` lines). Edits are applied with normalised apostrophes. Changes to any other column are reported and that row is skipped. A `fix` on an example row sends its word back to `fix` with the note `misol N: …`.
- **Phone review page**: the owner may review on a phone instead, in a claude.ai artifact that shows the same rows and saves each decision (`ok`/`fix`, comment, edited Uzbek cells) in the artifact's database under `decisions/<kind>:<id>` (`#` written as `~`). Claude saves that collection to a folder and runs `review:import-decisions <dir>`, which turns the decisions into review rows (`decisionsToRows`) and applies them exactly like `review:import`. Saved decision files are named after the key, percent-encoded with `~` spelled `@` (`example%3Ahello@2.json`). Each round gets its own collection: `review:page-json <out> --collection decisions-r2 --skip-ok <previous round dir>` leaves out rows already marked ok, and the previous round's decisions are imported together with the new ones (a word is approved only when its main row is ok). Example rows on the page show their word's meaning and reading.
- **Reading back**: UTF-8 with or without BOM; comma, semicolon (Excel in Uzbek/Russian locales) or tab; CRLF or LF; columns matched by header name. A file saved in a legacy code page (Excel's plain "CSV") is refused with a request to save as "CSV UTF-8". An untouched sheet changes nothing.

## Uzbek writing rules

- Latin script only. Use `oʻ gʻ` with U+02BB (ʻ) and the tutuq belgisi with U+02BC (ʼ). `content:normalize` converts `' ’ \`` after o/g to ʻ and elsewhere to ʼ.
- Address the learner as **siz**. Keep the tone warm and plain, with short sentences.
- **Meanings** give the 1–3 senses that match the A1 use of the English word, most common first.
- **Word choice**: use the everyday Uzbek word, even when it is an established loan (*telefon*, *mashina*). Use a native Uzbek word over a Russian loan when both are common.
- **Translation risks** to check on every entry:
  1. wrong sense;
  2. Russian loan where an Uzbek word is normal, or the reverse;
  3. sen/siz mismatch in example sentences;
  4. Cyrillic letters slipping in.
- **uzRead** follows the "uzRead mapping" table below. Mark sounds Uzbek lacks (/θ/, /ð/, /w/, /æ/) consistently and never silently merge them.

### uzRead mapping

Approved by the owner on 2026-11-30 (checkpoint B). uzRead is derived from the **US** IPA (the default accent) by `scripts/content/uzRead.ts`, which implements this table, and then checked by hand.

**Vowels**

| sound | uzRead | examples |
|---|---|---|
| /iː/ | ii | tea → tii · see → sii · green → griin |
| /ɪ/, unstressed /i/ | i | big → big · sit → sit · fish → fish |
| /e/ (/ɛ/) | e | bed → bed · ten → ten · yes → yes |
| /æ/ | æ | cat → kæt · black → blæk · bag → bæg |
| /ʌ/ | a | bus → bas · sun → san · mother → maðər |
| /ɑː/ (US) | o | hot → hot · stop → stop · car → kor |
| /ɔː/ | o | all → ol · tall → tol · water → wotər |
| /ʊ/ | u | book → buk · good → gud · foot → fut |
| /uː/ | uu | two → tuu · school → skuul · blue → bluu |
| /ə/ | ə | about → əbaut · sofa → soufə · teacher → tiichər |
| /ɜːr/ | ər | girl → gərl · nurse → nərs · learn → lərn |
| /eɪ/ | ey | name → neym · day → dey · cake → keyk |
| /aɪ/ | ay | I → ay · five → fayv · my → may |
| /ɔɪ/ | oy | boy → boy · toy → toy · oil → oyl |
| /aʊ/ | au | house → haus · now → nau · cow → kau |
| /oʊ/ | ou | no → nou · home → houm · hello → həlou |

**Consonants**

| sound | uzRead | examples |
|---|---|---|
| p b t d k g f v s z m n l | as in Uzbek | pen → pen · milk → milk · dog → dog |
| /h/ | h (never x) | he → hii · house → haus · hand → hænd |
| /r/ | r | red → red · room → ruum · three → θrii |
| /j/ | y | yes → yes · you → yuu · yellow → yelou |
| /w/ | w | we → wii · one → wan · water → wotər |
| /v/ | v | very → veri · have → hæv · seven → sevən |
| /θ/ | θ | three → θrii · think → θink · mouth → mauθ |
| /ð/ | ð | this → ðis · mother → maðər · the → ðə |
| /ʃ/ | sh | she → shii · fish → fish · shop → shop |
| /tʃ/ | ch | chair → cher · lunch → lanch · teacher → tiichər |
| /dʒ/, /ʒ/ | j | job → job · jeans → jiinz · usually → yuujuəli |
| /ŋ/ | ng (n before k/g) | sing → sing · think → θink · English → inglish |

**Rules**
- θ, ð, w, æ, ə and ər are always written with their own letters; they are never replaced by a near Uzbek letter.
- Silent letters are not written (know → nou, write → rayt).
- Stress is not marked (the IPA shows it). Multi-word entries keep their spaces (thank you → θænk yuu).
- Function words follow their US dictionary transcription: the → ðə, to → tuu.

## Sources and licences

| source | use | licence / condition |
|---|---|---|
| CEFR-J Wordlist v1.6 — https://www.cefr-j.org/download.html | A1 word selection | free with citation: "CEFR-J Wordlist Version 1.6, Tono Laboratory, TUFS" |
| NGSL 1.2 — https://www.newgeneralservicelist.com | frequency, gap-filling | CC BY-SA 4.0 |
| Tatoeba — https://tatoeba.org | example sentences (~577 Uzbek sentences linked to English; most Uzbek examples are drafted) | CC BY 2.0 FR; credit each sentence with a link `https://tatoeba.org/en/sentences/show/{id}`. `credits.json` lists Tatoeba once; the credits screen builds every sentence link from the example `source` ids in `words.json`, so the list cannot drift from the examples. Audio only where marked CC BY / CC BY-SA |
| Wiktionary via kaikki.org | IPA; meaning hints (messy, mixed scripts; never copied as-is) | CC BY-SA |
| CMUdict | IPA fallback (ARPAbet → IPA) | BSD-style |
| Lingua Libre (Wikimedia Commons, `Category:Lingua_Libre_pronunciation-eng`) | unit 0 recordings (not shipped yet; TTS covers all audio) | CC BY-SA; per-file attribution in `credits.json`, and the source is listed there only once files ship |
| Open Oregon "A Digital Workbook for Beginning ESOL" | grammar scope and ideas; rewritten in Uzbek | CC BY |

Never use Oxford 3000/5000, Cambridge English Vocabulary Profile, SUBTLEX or Forvo: their licences do not allow reuse here.

Data derived from CC BY-SA sources stays CC BY-SA. That is why `data/` carries its own licence and the app has a credits screen.
