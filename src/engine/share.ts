/** "Natijamni ulashish" text. Format: docs/PRODUCT.md "Sharing". */
import { uz } from '../i18n/uz';

export interface ShareStats {
  name: string;
  streak: number;
  todayMinutes: number;
  words: number;
  /** Qiyin words, most lapses first; at most 3 are shown. */
  qiyin: string[];
}

export function buildShareText(s: ShareStats): string {
  const lines = [uz.share.header(s.name.trim()), uz.share.streak(s.streak, s.todayMinutes), uz.share.words(s.words)];
  if (s.qiyin.length) lines.push(uz.share.qiyin(s.qiyin.slice(0, 3)));
  return lines.join('\n');
}
