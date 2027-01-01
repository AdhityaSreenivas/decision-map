// About 60 words and phrases that sound like requirements but settle nothing.
// A quote that contains one of them can never be Confirmed.

const WORDS: Array<[string, string]> = [
  ['modern', 'look'], ['simple', 'scope'], ['clean', 'look'], ['minimal', 'look'], ['sleek', 'look'], ['premium', 'look'],
  ['elegant', 'look'], ['stylish', 'look'], ['attractive', 'look'], ['beautiful', 'look'], ['nice', 'look'], ['cool', 'look'],
  ['fancy', 'look'], ['nothing too fancy', 'look'], ['professional', 'look'], ['unique', 'look'], ['catchy', 'look'],
  ['eye-catching', 'look'], ['trendy', 'look'], ['aesthetic', 'look'], ['proper', 'scope'], ['basic', 'scope'],
  ['standard', 'scope'], ['complete', 'scope'], ['full', 'scope'], ['everything', 'scope'], ['all features', 'scope'],
  ['something like', 'scope'], ['some kind of', 'scope'], ['something for', 'scope'], ['etc', 'scope'], ['and so on', 'scope'],
  ['user-friendly', 'quality'], ['user friendly', 'quality'], ['easy to use', 'quality'], ['intuitive', 'quality'],
  ['seamless', 'quality'], ['smooth', 'quality'], ['fast', 'quality'], ['best', 'quality'], ['good', 'quality'],
  ['high quality', 'quality'], ['world class', 'quality'], ['scalable', 'quality'], ['secure', 'quality'],
  ['asap', 'date'], ['as soon as possible', 'date'], ['quickly', 'date'], ['quick', 'date'], ['urgent', 'date'],
  ['urgently', 'date'], ['soon', 'date'], ['next week', 'date'], ['next month', 'date'], ['in a few days', 'date'],
  ['flexible', 'money'], ['not too much', 'money'], ['reasonable', 'money'], ['affordable', 'money'], ['cheap', 'money'],
  ['around', 'number'], ['approx', 'number'], ['approximately', 'number'], ['roughly', 'number'], ['about', 'number'],
  ['few', 'number'], ['some', 'number'], ['many', 'number'], ['lots of', 'number'],
  // Hinglish, in the spellings clients use
  ['jaldi', 'date'], ['jldi', 'date'], ['jaldi se', 'date'], ['turant', 'date'],
  ['simple sa', 'look'], ['achha sa', 'look'], ['acha sa', 'look'], ['accha sa', 'look'], ['badhiya', 'look'], ['sundar', 'look'],
  ['thoda', 'number'], ['kuch', 'number'], ['bahut', 'number'], ['sasta', 'money'], ['saste', 'money'], ['kam budget', 'money'], ['budget kam', 'money'],
  // Devanagari
  ['जल्दी', 'date'], ['तुरंत', 'date'], ['सस्ता', 'money'], ['सस्ते', 'money'], ['थोड़ा', 'number'], ['कुछ', 'number'], ['बहुत', 'number'],
  ['बढ़िया', 'look'], ['सुंदर', 'look'], ['अच्छा सा', 'look'], ['सिंपल', 'look'], ['मॉडर्न', 'look'],
];

const WHY: Record<string, string> = {
  look: 'no reference for the look',
  scope: 'the scope is not named',
  quality: 'no test for it',
  date: 'no date',
  money: 'no amount',
  number: 'not an exact number',
};

export interface LexiconHit {
  word: string;
  why: string;
  start: number;
  end: number;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// "About" and "around" are only vague in front of a number ("about 20 pages"), not in "not sure about the look".
const BEFORE_NUMBER = new Set(['around', 'approx', 'approximately', 'roughly', 'about']);
const ENTRIES = WORDS.map(([w, kind]) => ({
  w,
  why: WHY[kind],
  re: new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${escape(w)}${BEFORE_NUMBER.has(w) ? '(?=\\.?\\s*(rs\\.?|₹|inr)?\\s*\\d)' : '(?![\\p{L}\\p{M}\\p{N}])'}`, 'giu'),
})).sort(
  (a, b) => b.w.length - a.w.length,
);

export const LEXICON_SIZE = WORDS.length;

export function lexiconHits(text: string, offset = 0): LexiconHit[] {
  const hits: LexiconHit[] = [];
  for (const e of ENTRIES) {
    e.re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = e.re.exec(text))) {
      const start = offset + m.index;
      const end = start + m[0].length;
      if (hits.some((h) => start < h.end && end > h.start)) continue;
      hits.push({ word: m[0], why: e.why, start, end });
    }
  }
  return hits.sort((a, b) => a.start - b.start);
}
