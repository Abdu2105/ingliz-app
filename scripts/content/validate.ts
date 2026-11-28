import { validateContent } from '../../src/content/validate';
import { readRawContent } from './fsContent';

const { errors, bundle } = validateContent(readRawContent());
if (errors.length) {
  console.error(`content:validate — ${errors.length} error(s):`);
  for (const e of errors) console.error(`  ✗ ${e}`);
  process.exit(1);
}
const approved = bundle!.words.filter((w) => w.status === 'approved').length;
console.log(
  `content:validate — OK: ${bundle!.words.length} words (${approved} approved), ${bundle!.units.length} units, ` +
    `${bundle!.grammar.length} grammar topics, ${bundle!.sounds.letters.length} letters, ${bundle!.sounds.sounds.length} sounds`,
);
