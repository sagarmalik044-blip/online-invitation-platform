/**
 * A first suggestion for writing a name in the Hindi script (FR-GST-13, L-3), by spelling rules: "Rohan Mehta" →
 * "रोहन मेहता", "Priya Sharma" → "प्रिया शर्मा". Names have many spellings, so every suggestion is marked for the
 * host to check, and the host's correction always wins. The product asks the AI module for this (with a confidence);
 * these rules stand in for it in the prototype.
 */
const VOWELS: [string, string, string][] = [
  // [Latin, letter at the start of a syllable, sign after a consonant]
  ['aa', 'आ', 'ा'],
  ['ai', 'ऐ', 'ै'],
  ['au', 'औ', 'ौ'],
  ['ee', 'ई', 'ी'],
  ['ii', 'ई', 'ी'],
  ['oo', 'ऊ', 'ू'],
  ['uu', 'ऊ', 'ू'],
  ['a', 'अ', ''],
  ['i', 'इ', 'ि'],
  ['u', 'उ', 'ु'],
  ['e', 'ए', 'े'],
  ['o', 'ओ', 'ो'],
];
const CONSONANTS: [string, string][] = [
  ['ksh', 'क्ष'],
  ['chh', 'छ'],
  ['sh', 'श'],
  ['ch', 'च'],
  ['kh', 'ख'],
  ['gh', 'घ'],
  ['jh', 'झ'],
  ['th', 'थ'],
  ['dh', 'ध'],
  ['ph', 'फ'],
  ['bh', 'भ'],
  ['k', 'क'],
  ['g', 'ग'],
  ['c', 'क'],
  ['j', 'ज'],
  ['t', 'त'],
  ['d', 'द'],
  ['n', 'न'],
  ['p', 'प'],
  ['b', 'ब'],
  ['m', 'म'],
  ['y', 'य'],
  ['r', 'र'],
  ['l', 'ल'],
  ['v', 'व'],
  ['w', 'व'],
  ['s', 'स'],
  ['h', 'ह'],
  ['f', 'फ़'],
  ['z', 'ज़'],
  ['q', 'क़'],
  ['x', 'क्स'],
];
const HALANT = '्';
/** frequent name parts whose usual spelling the rules would miss (a long vowel written short in English, and so on) */
const KNOWN: Record<string, string> = {
  kumar: 'कुमार', singh: 'सिंह', kaur: 'कौर', devi: 'देवी', raj: 'राज', rajesh: 'राजेश', ram: 'राम', kabir: 'कबीर', sara: 'सारा',
  sunita: 'सुनीता', anita: 'अनीता', sita: 'सीता', gita: 'गीता', geeta: 'गीता', ravi: 'रवि', hari: 'हरि', shanti: 'शांति',
  jyoti: 'ज्योति', lakshmi: 'लक्ष्मी', mohan: 'मोहन', krishna: 'कृष्ण', prakash: 'प्रकाश', suresh: 'सुरेश', ramesh: 'रमेश',
  mahesh: 'महेश', ganesh: 'गणेश', khan: 'ख़ान', ali: 'अली', anaya: 'अनाया', aarav: 'आरव', ishaan: 'ईशान', ananya: 'अनन्या',
  verma: 'वर्मा', varma: 'वर्मा', harpreet: 'हरप्रीत', gurpreet: 'गुरप्रीत',
};
const take = <T extends [string, ...string[]]>(list: T[], w: string, i: number) => list.find(([l]) => w.startsWith(l, i));

function word(w: string): string {
  let out = '';
  let i = 0;
  let afterConsonant = false;
  while (i < w.length) {
    const v = take(VOWELS, w, i);
    if (v) {
      const end = i + v[0].length === w.length;
      // a final a or i is usually long in names: Riya → रिया, Devi → देवी
      if (afterConsonant) out += end && v[0] === 'a' ? 'ा' : end && v[0] === 'i' ? 'ी' : v[2];
      else out += v[1];
      i += v[0].length;
      afterConsonant = false;
      continue;
    }
    // a final y after a consonant sounds "ee": Chaudhary → चौधरी
    if (w[i] === 'y' && i === w.length - 1 && afterConsonant) {
      out += 'ी';
      i++;
      continue;
    }
    // n before k or g is a nasal mark: Ganga → गंगा
    if (w[i] === 'n' && /[kg]/.test(w[i + 1] ?? '') && i > 0) {
      out += 'ं';
      i++;
      afterConsonant = false;
      continue;
    }
    const c = take(CONSONANTS, w, i);
    if (!c) {
      out += w[i];
      i++;
      afterConsonant = false;
      continue;
    }
    // two consonants in a row join (शर्मा), except after h, which keeps its vowel (मेहता)
    if (afterConsonant && !out.endsWith('ह')) out += HALANT;
    out += c[1];
    i += c[0].length;
    afterConsonant = true;
  }
  return out;
}

export function toHindi(name: string): string {
  return name
    .toLowerCase()
    .split(/(\s+|-)/)
    .map((part) => (/^[a-z]+$/.test(part) ? KNOWN[part] ?? word(part) : part))
    .join('');
}
