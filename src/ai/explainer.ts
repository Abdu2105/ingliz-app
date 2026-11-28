/**
 * The seam for explanations and hints. The MVP ships StaticExplainer; an AI-backed
 * implementation can replace it later without touching callers.
 */
import type { Exercise } from '../engine/lesson';
import type { Outcome } from '../engine/answer';

export interface MistakeContext {
  exercise: Exercise;
  /** What the learner typed, built or picked. */
  given: string;
  /** The answer shown as correct. */
  expected: string;
  outcome: Exclude<Outcome, 'correct'>;
}

export interface Explainer {
  /** A short Uzbek line explaining a mistake, or null when there is nothing useful to say. */
  explainMistake(ctx: MistakeContext): Promise<string | null>;
  /** The Uzbek explanation for a grammar topic. */
  explainGrammar(topicId: string): Promise<string | null>;
}
