/**
 * Content validation. Pure: takes raw parsed JSON, returns errors.
 * `scripts/content/validate.ts` reads data/ from disk and calls this.
 */
import type { z } from 'zod';
import {
  Credits,
  GrammarTopic,
  PlacementFile,
  SoundsFile,
  Unit,
  WordsFile,
  visitUzFields,
  type ContentBundle,
  type ContentFileKind,
  type RawContent,
} from './schema';
import { apostropheIssue, hasCyrillic } from './uzText';

export interface ValidationResult {
  errors: string[];
  /** Present when every file passed its schema (other checks may still have failed). */
  bundle?: ContentBundle;
}

function formatIssues(file: string, error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const at = issue.path.length ? issue.path.map((p) => (typeof p === 'number' ? `[${p}]` : `.${String(p)}`)).join('') : '';
    return `${file}${at}: ${issue.message}`;
  });
}

function checkUzText(kind: ContentFileKind, file: string, doc: unknown, errors: string[]): void {
  visitUzFields(kind, doc, (value, at) => {
    if (hasCyrillic(value)) errors.push(`${file} ${at}: Cyrillic character in Uzbek text "${value}"`);
    const issue = apostropheIssue(value);
    if (issue) errors.push(`${file} ${at}: ${issue}`);
  });
}

function findDuplicates(values: string[]): string[] {
  const seen = new Set<string>();
  const dups = new Set<string>();
  for (const v of values) {
    if (seen.has(v)) dups.add(v);
    seen.add(v);
  }
  return [...dups];
}

export function validateContent(raw: RawContent): ValidationResult {
  const errors: string[] = [];

  // 1. Uzbek text rules run on the raw documents, so they report even when a schema fails.
  checkUzText('words', 'words.json', raw.words, errors);
  for (const [file, doc] of Object.entries(raw.units)) checkUzText('unit', `units/${file}`, doc, errors);
  for (const [file, doc] of Object.entries(raw.grammar)) checkUzText('grammar', `grammar/${file}`, doc, errors);
  checkUzText('sounds', 'sounds.json', raw.sounds, errors);

  if (raw.placement !== undefined) checkUzText('placement', 'placement.json', raw.placement, errors);

  // 2. Schemas.
  let schemaOk = true;
  const parse = <T>(schema: z.ZodType<T>, file: string, doc: unknown): T | undefined => {
    const r = schema.safeParse(doc);
    if (!r.success) {
      schemaOk = false;
      errors.push(...formatIssues(file, r.error));
      return undefined;
    }
    return r.data;
  };

  const words = parse(WordsFile, 'words.json', raw.words);
  const units: { file: string; unit: Unit }[] = [];
  for (const [file, doc] of Object.entries(raw.units)) {
    const unit = parse(Unit, `units/${file}`, doc);
    if (unit) units.push({ file, unit });
  }
  const grammar: { file: string; topic: GrammarTopic }[] = [];
  for (const [file, doc] of Object.entries(raw.grammar)) {
    const topic = parse(GrammarTopic, `grammar/${file}`, doc);
    if (topic) grammar.push({ file, topic });
  }
  const sounds = parse(SoundsFile, 'sounds.json', raw.sounds);
  const credits = parse(Credits, 'credits.json', raw.credits);
  const placement = raw.placement === undefined ? undefined : parse(PlacementFile, 'placement.json', raw.placement);

  // 3. Per-word content rules.
  for (const w of words ?? []) {
    if (w.uz.length === 0) errors.push(`words.json ${w.id}: no Uzbek meaning`);
    if (w.examples.length === 0) errors.push(`words.json ${w.id}: no example sentence`);
  }

  // 4. File naming.
  for (const { file, unit } of units) {
    const m = /^(\d{2})-[a-z0-9-]+\.json$/.exec(file);
    if (!m) errors.push(`units/${file}: file name must look like NN-slug.json`);
    else if (Number(m[1]) !== unit.order) errors.push(`units/${file}: file prefix ${m[1]} does not match order ${unit.order}`);
  }
  for (const { file, topic } of grammar) {
    if (file !== `${topic.id}.json`) errors.push(`grammar/${file}: file name must be ${topic.id}.json`);
  }

  // 5. Duplicates.
  const dup = (label: string, values: string[]) => {
    for (const d of findDuplicates(values)) errors.push(`duplicate ${label}: ${d}`);
  };
  dup('word id', (words ?? []).map((w) => w.id));
  dup('English headword', (words ?? []).map((w) => w.en.trim().toLowerCase()));
  dup('unit id', units.map((u) => u.unit.id));
  dup('unit order', units.map((u) => String(u.unit.order)));
  dup('lesson id', units.flatMap((u) => u.unit.lessons.map((l) => l.id)));
  dup('grammar id', grammar.map((g) => g.topic.id));
  dup(
    'exercise id',
    [
      ...units.flatMap((u) => u.unit.lessons.flatMap((l) => l.extra.map((e) => e.id))),
      ...grammar.flatMap((g) => g.topic.exercises.map((e) => e.id)),
    ],
  );
  dup('letter id', (sounds?.letters ?? []).map((l) => l.id));
  // The "which letter does this word start with" drill answers with the letter itself.
  for (const l of sounds?.letters ?? []) {
    if (!l.example.en.toLowerCase().startsWith(l.id)) errors.push(`sounds.json letter ${l.id}: example "${l.example.en}" does not start with "${l.id}"`);
  }
  dup('sound id', (sounds?.sounds ?? []).map((s) => s.id));

  // 6. Dangling references.
  const wordIds = new Set((words ?? []).map((w) => w.id));
  const grammarIds = new Set(grammar.map((g) => g.topic.id));
  const letterIds = new Set((sounds?.letters ?? []).map((l) => l.id));
  const soundIds = new Set((sounds?.sounds ?? []).map((s) => s.id));
  for (const { file, unit } of units) {
    const at = `units/${file}`;
    for (const g of unit.grammar) if (!grammarIds.has(g)) errors.push(`${at}: unknown grammar topic "${g}"`);
    for (const lesson of unit.lessons) {
      for (const w of lesson.words) if (!wordIds.has(w)) errors.push(`${at} ${lesson.id}: unknown word "${w}"`);
      for (const l of lesson.letters) if (!letterIds.has(l)) errors.push(`${at} ${lesson.id}: unknown letter "${l}"`);
      for (const s of lesson.sounds) if (!soundIds.has(s)) errors.push(`${at} ${lesson.id}: unknown sound "${s}"`);
      for (const q of lesson.reading?.questions ?? []) {
        if (new Set([q.answer, ...q.wrong]).size !== 4) errors.push(`${at} ${lesson.id}: repeated options in "${q.uz}"`);
      }
      if (lesson.grammar !== undefined) {
        if (!grammarIds.has(lesson.grammar)) errors.push(`${at} ${lesson.id}: unknown grammar topic "${lesson.grammar}"`);
        else if (!unit.grammar.includes(lesson.grammar))
          errors.push(`${at} ${lesson.id}: grammar "${lesson.grammar}" is not listed in the unit's grammar`);
      }
    }
  }

  // 7. Placement stages cover the units in order, up to the last one.
  if (placement) {
    dup('placement stage id', placement.stages.map((s) => s.id));
    let last = 0;
    for (const s of placement.stages) {
      const order = units.find((u) => u.unit.id === s.through)?.unit.order;
      if (order === undefined) errors.push(`placement.json ${s.id}: unknown unit "${s.through}"`);
      else if (order <= last) errors.push(`placement.json ${s.id}: must end after the stage before it`);
      else last = order;
      for (const q of s.questions) {
        if (new Set([q.answer, ...q.wrong]).size !== 4) errors.push(`placement.json ${s.id}: repeated options in "${q.uz}"`);
      }
    }
    // A new level's units come in batches, before the test has stages for them.
    const at = (order: number) => units.find((u) => u.unit.order === order)?.unit.cefr;
    if (at(last + 1) !== undefined && at(last + 1) === at(last)) errors.push('placement.json: the last stage must end at the last unit of its level');
  }

  const bundle =
    schemaOk && words && sounds && credits
      ? {
          words,
          units: units.map((u) => u.unit),
          grammar: grammar.map((g) => g.topic),
          sounds,
          credits,
          ...(placement ? { placement } : {}),
        }
      : undefined;
  return bundle ? { errors, bundle } : { errors };
}
