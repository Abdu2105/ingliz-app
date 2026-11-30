import { describe, expect, it } from 'vitest';
import { uzReadFromIpa } from '../scripts/content/uzRead';

// Every example row of the approved table in docs/CONTENT.md "uzRead mapping", from US IPA.
const TABLE: [string, string, string][] = [
  ['tea', 'tiː', 'tii'],
  ['green', 'ɡriːn', 'griin'],
  ['big', 'bɪɡ', 'big'],
  ['bed', 'bɛd', 'bed'],
  ['cat', 'kæt', 'kæt'],
  ['black', 'blæk', 'blæk'],
  ['bus', 'bʌs', 'bas'],
  ['mother', 'ˈmʌðər', 'maðər'],
  ['hot', 'hɑːt', 'hot'],
  ['car', 'kɑːr', 'kor'],
  ['all', 'ɔːl', 'ol'],
  ['water', 'ˈwɔːtər', 'wotər'],
  ['book', 'bʊk', 'buk'],
  ['two', 'tuː', 'tuu'],
  ['school', 'skuːl', 'skuul'],
  ['about', 'əˈbaʊt', 'əbaut'],
  ['teacher', 'ˈtiːtʃər', 'tiichər'],
  ['girl', 'ɡɜːrl', 'gərl'],
  ['nurse', 'nɜːrs', 'nərs'],
  ['name', 'neɪm', 'neym'],
  ['five', 'faɪv', 'fayv'],
  ['boy', 'bɔɪ', 'boy'],
  ['house', 'haʊs', 'haus'],
  ['hello', 'həˈloʊ', 'həlou'],
  ['home', 'hoʊm', 'houm'],
  ['he', 'hiː', 'hii'],
  ['room', 'ruːm', 'ruum'],
  ['yes', 'jɛs', 'yes'],
  ['you', 'juː', 'yuu'],
  ['we', 'wiː', 'wii'],
  ['one', 'wʌn', 'wan'],
  ['very', 'ˈvɛri', 'veri'],
  ['three', 'θriː', 'θrii'],
  ['this', 'ðɪs', 'ðis'],
  ['she', 'ʃiː', 'shii'],
  ['lunch', 'lʌntʃ', 'lanch'],
  ['chair', 'tʃɛr', 'cher'],
  ['jeans', 'dʒiːnz', 'jiinz'],
  ['usually', 'ˈjuːʒuːəli', 'yuujuuəli'],
  ['sing', 'sɪŋ', 'sing'],
  ['think', 'θɪŋk', 'θink'],
  ['English', 'ˈɪŋɡlɪʃ', 'inglish'],
  ['family', 'ˈfæməli', 'fæməli'],
];

describe('uzRead from IPA', () => {
  it.each(TABLE)('%s /%s/ → %s', (_en, ipa, uz) => {
    expect(uzReadFromIpa(ipa)).toBe(uz);
  });

  it('keeps spaces in multi-word entries and drops stress marks', () => {
    expect(uzReadFromIpa('θæŋk juː')).toBe('θænk yuu');
    expect(uzReadFromIpa('ˌɡʊd ˈmɔːrnɪŋ')).toBe('gud morning');
  });

  it('refuses a symbol the table does not cover, so it is fixed by hand', () => {
    expect(() => uzReadFromIpa('kʰæt')).toThrow(/ʰ/);
  });
});
