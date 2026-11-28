/** Explanations from the course content only: no network, no AI. */
import type { Course } from '../content/loader';
import { normalizeAnswer } from '../engine/answer';
import { parseItemKey } from '../engine/items';
import { uz } from '../i18n/uz';
import type { Explainer, MistakeContext } from './explainer';

export class StaticExplainer implements Explainer {
  constructor(private readonly course: Course) {}

  async explainMistake(ctx: MistakeContext): Promise<string | null> {
    if (ctx.outcome === 'almost') return uz.explain.spelling;
    const given = normalizeAnswer(ctx.given);
    // The learner picked or typed another word they know: say what it means.
    for (const w of this.course.words.values()) {
      if (normalizeAnswer(w.en) === given) return uz.explain.otherWord(w.en, w.uz.join(', '));
      if (w.uz.some((m) => m.toLowerCase() === ctx.given.trim().toLowerCase())) return uz.explain.otherMeaning(ctx.given, w.en);
    }
    // A grammar sentence: point back to the topic.
    if (ctx.exercise.type === 'build') {
      const { id } = parseItemKey(ctx.exercise.item);
      for (const topic of this.course.grammar.values()) {
        if (topic.exercises.some((e) => e.id === id)) return uz.explain.grammarTopic(topic.title);
      }
    }
    return null;
  }

  async explainGrammar(topicId: string): Promise<string | null> {
    return this.course.grammar.get(topicId)?.explanation ?? null;
  }
}
