/** XP rules. See docs/PRODUCT.md "Gamification". */

export const XP = {
  correctAnswer: 1,
  lessonFinished: 5,
  lessonNoMistakes: 5,
} as const;

/** XP for a finished lesson: per correct answer, plus the finish bonus, plus the no-mistakes bonus. */
export function lessonXp(stats: { correct: number; mistakes: number }): number {
  return stats.correct * XP.correctAnswer + XP.lessonFinished + (stats.mistakes === 0 ? XP.lessonNoMistakes : 0);
}
