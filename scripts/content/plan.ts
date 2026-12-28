/**
 * The course plan approved by the owner at checkpoint A: units in order, the words each one
 * teaches, and the grammar topics. content:build turns it into data/. Unit 0 (letters and
 * sounds) is written by hand and is not part of the plan.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { Cefr, Id } from '../../src/content/schema';

export const PLAN_PATH = join(import.meta.dirname, 'plan.json');

/** "headword" or "headword:pos" when CEFR-J lists the headword under several parts of speech. */
const PlanWord = z.string().regex(/^[^:]+(:[a-z -]+)?$/);

export const PlanUnit = z
  .object({
    order: z.number().int().min(1),
    slug: Id,
    /** Uzbek title shown in the app. */
    title: z.string().trim().min(1),
    /** English topic, for the owner's overview. */
    topic: z.string().trim().min(1),
    cefr: Cefr.default('A1'),
    grammar: z.array(Id).max(2).default([]),
    words: z.array(PlanWord),
  })
  .strict();
export type PlanUnit = z.infer<typeof PlanUnit>;

export const PlanGrammar = z
  .object({
    id: Id,
    /** The English pattern, e.g. "I am, you are". */
    title: z.string().trim().min(1),
  })
  .strict();

export const Plan = z
  .object({
    units: z.array(PlanUnit).min(1),
    grammar: z.array(PlanGrammar).default([]),
  })
  .strict()
  .superRefine((p, ctx) => {
    const orders = p.units.map((u) => u.order);
    if (new Set(orders).size !== orders.length) ctx.addIssue({ code: 'custom', message: 'duplicate unit order' });
    const topics = new Set(p.grammar.map((g) => g.id));
    for (const u of p.units) for (const g of u.grammar) if (!topics.has(g)) ctx.addIssue({ code: 'custom', message: `unit ${u.order}: unknown grammar ${g}` });
    const seen = new Map<string, number>();
    for (const u of p.units)
      for (const w of u.words) {
        const prev = seen.get(w);
        if (prev !== undefined) ctx.addIssue({ code: 'custom', message: `"${w}" is in unit ${prev} and unit ${u.order}` });
        seen.set(w, u.order);
      }
  });
export type Plan = z.infer<typeof Plan>;

export function parsePlanWord(w: string): { head: string; pos?: string } {
  const [head, pos] = w.split(':');
  return pos ? { head: head!.trim(), pos: pos.trim() } : { head: head!.trim() };
}

export function readPlan(path = PLAN_PATH): Plan | null {
  if (!existsSync(path)) return null;
  return Plan.parse(JSON.parse(readFileSync(path, 'utf8').replace(/^﻿/, '')));
}

/** Every headword in the plan (empty before checkpoint A). */
export function planHeadwords(path = PLAN_PATH): string[] {
  return readPlan(path)?.units.flatMap((u) => u.words.map((w) => parsePlanWord(w).head)) ?? [];
}
