/** "Natijamni ulashish" text. Format: docs/PRODUCT.md "Sharing". */
import { uz } from '../i18n/uz';

export interface ShareStats {
  name: string;
  streak: number;
  todayMinutes: number;
  /** Lessons finished so far. */
  lessons: number;
  /** Letters, sounds and words met so far (items with a card). */
  letters: number;
  sounds: number;
  words: number;
  /** Qiyin words, most lapses first; at most 3 are shown. */
  qiyin: string[];
}

/** Zero counts are left out, and a line with nothing to say is dropped. */
export function buildShareText(s: ShareStats): string {
  const lines = [uz.share.header(s.name.trim())];

  if (s.streak > 0) lines.push(uz.share.streak(s.streak, s.todayMinutes));
  else if (s.todayMinutes > 0) lines.push(uz.share.today(s.todayMinutes));

  const learned = [
    s.letters > 0 ? uz.share.letters(s.letters) : null,
    s.sounds > 0 ? uz.share.sounds(s.sounds) : null,
    s.words > 0 ? uz.share.words(s.words) : null,
  ].filter((x): x is string => x !== null);
  if (s.lessons > 0 || learned.length) lines.push(uz.share.progress(s.lessons, learned));

  if (s.qiyin.length) lines.push(uz.share.qiyin(s.qiyin.slice(0, 3)));
  return lines.join('\n');
}
