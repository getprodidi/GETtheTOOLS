// A rough estimate of how hard a password is to guess. Pure, usable in Node.
//
// The estimate walks the password once and prices each part: a repeated character, a sequence such as
// "abc" or "qwerty", a year, a dictionary word, or otherwise single characters from the sets used.
// It is a rule of thumb in the spirit of zxcvbn, not a replacement for it.
import { humanDuration } from './time.js';

const KEYBOARD = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm', '1234567890'];
const ALPHABETS = ['abcdefghijklmnopqrstuvwxyz', '0123456789', ...KEYBOARD];

// Frequently used passwords, first names and everyday words.
const COMMON_TEXT = `
password passwort letmein welcome monkey dragon login abc123 sunshine princess master hello freedom superman
trustno1 shadow merlin iceman harley ranger buster hunter thunder spider nascar guitar mister challenger cookie
pepper michael andrew ashley jennifer jordan jesus ninja mustang computer internet service whatever captain action
mouse jackson batman joshua robert access matrix flower please cheese hockey rangers charlie purple orange banana
secret eagle steelers camaro winner chelsea america forever chicken little guest mercury tigger accident silver
admin administrator root test testing qwerty qwertyuiop qwertz azerty 1234 12345 123456 1234567 12345678
123456789 1234567890 0000 1111 1212 1313 159753 1q2w3e 2222 5555 654321 666666 7777 888888 987654321
alex andrea angel anna anthony arsenal arthur baby barcelona barney baseball basketball bear beatles beauty bella
berlin bestfriend black blink182 blonde brown butter carlos changeme charles cherry christina claude cocacola
coffee copper cristina daniel daniela dave david december diamond diana disney dog dolores donald duncan edward
elizabeth emily emma eric estrella example felipe fender fernando fish flakes fluffy football franklin frank
freddy gabriel garfield george georgia giorgio giulia giuseppe gonzalo graham grant gregory happy heather helen
helper henry homer honey horse houston iloveyou irene Isabel jackson jaguar james jamie janet january jasper
jessie jewel john johnny joker jose joseph joyce judith julia julian julie justin karen katherine kathleen katie
kevin kitty knight langley laura lawrence leonard london love lovely lucas luis luke madison maggie malcolm maria
marina marine mark marlboro marshmallow martin mary matthew maurice melissa mercedes meredith mexico michelle
mickey miller miracle monica morgan muffin nancy naomi nathan neil nick nicole nikita november oliver olivia
oscar panic parrot patrick peace peach peanut penelope peter phoenix pierre pink pisces polly pookie porsche
prince purple quantum quarter queen quinn rabbit rainbow rachel ralph random raymond rebecca red republic
richard river robin rock roger romeo rose rosebud ronald runner russell samantha sammy sample sandra santiago
saturn scarlet scooter scorpion scott scotty sesame shannon shark shelly sherlock sidney sierra simon skippy
smiling snoopy snowball soccer sophie southpark sparky spring stella stephanie stephen steven summer susan
suzanne sweetheart sweetie sydney tangerine tanya taylor teresa terry tequila texas theresa thomas tiger tigger
timothy titanic toast tomcat tomorrow tornado trevor trout tucker tuesday turtle tyler unicorn valentine
vanessa veronica victoria vincent virginia walter wanda warrior whitney william willie wilson window winner
winter wizard wolf wonder wolverine wonderland wyoming xavier yankee yellow yoga yoda zachary zander zebra
zenith ziggy zombie
`;
const COMMON = new Set(COMMON_TEXT.trim().split(/\s+/).map((word) => word.toLowerCase()));
const LONGEST = Math.max(...[...COMMON].map((word) => word.length));
// An attacker's dictionary holds far more words than the list above.
const WORD_BITS = Math.log2(100000);

const CLASSES = [['lowercase', /[a-z]/], ['uppercase', /[A-Z]/], ['digits', /[0-9]/], ['symbols', /[^\w\s]/u]];
const classOf = (char) => CLASSES.find(([, pattern]) => pattern.test(char))?.[0] ?? 'other';

// How many characters an attacker would try for this one.
const choices = (char) => {
  const group = classOf(char);
  if (group === 'lowercase' || group === 'uppercase') return 26;
  if (group === 'digits') return 10;
  if (group === 'symbols') return 33;
  if (group === 'other') return 100;
  return 1;
};

function sequenceLength(text, start) {
  let best = 1;
  for (const alphabet of ALPHABETS) {
    const index = alphabet.indexOf(text[start].toLowerCase());
    if (index < 0) continue;
    for (const step of [1, -1]) {
      let length = 1;
      while (text[start + length] && alphabet[index + step * length] === text[start + length].toLowerCase()) length += 1;
      best = Math.max(best, length);
    }
  }
  return best;
}

function dictionaryWord(lower, start) {
  const limit = Math.min(LONGEST, lower.length - start);
  for (let length = limit; length >= 4; length -= 1) {
    if (COMMON.has(lower.slice(start, start + length))) return length;
  }
  return 0;
}

// Characters that often stand in for letters: "p@ssw0rd".
const LEET = { '@': 'a', '4': 'a', '0': 'o', '1': 'l', '3': 'e', '5': 's', '7': 't', '$': 's', '!': 'i', '|': 'l' };

export function estimateStrength(password) {
  const text = String(password ?? '');
  const lower = text.toLowerCase();
  const warnings = new Set();
  const suggestions = new Set();
  const classes = new Set([...text].map(classOf));

  let entropy = 0;
  let i = 0;
  while (i < text.length) {
    let run = 1;
    while (text[i + run]?.toLowerCase() === text[i].toLowerCase()) run += 1;
    if (run >= 3) {
      entropy += Math.log2(30 + run);
      warnings.add('Runs of the same character, such as "aaa", add very little.');
      i += run;
      continue;
    }
    const sequence = sequenceLength(text, i);
    if (sequence >= 3) {
      entropy += Math.log2(160 * sequence);
      warnings.add('Sequences such as "abc", "789" or "asdf" are among the first things guessed.');
      i += sequence;
      continue;
    }
    if (/^(19|20)\d\d$/.test(text.slice(i, i + 4)) && (i === 0 || !/\d/.test(text[i - 1])) && !/\d/.test(text[i + 4] ?? '')) {
      entropy += Math.log2(120);
      warnings.add('Years are common in passwords.');
      i += 4;
      continue;
    }
    const word = dictionaryWord(lower, i);
    if (word) {
      entropy += WORD_BITS + (text[i] !== lower[i] ? 1 : 0);
      warnings.add('Dictionary words are guessed long before random characters.');
      i += word;
      continue;
    }
    entropy += Math.log2(choices(text[i]));
    i += 1;
  }

  // A whole common password, or one with symbols standing in for letters, is guessed almost at once.
  const disguised = lower.replace(/[@401357$!|]/g, (char) => LEET[char]);
  if (COMMON.has(lower)) {
    entropy = Math.min(entropy, Math.log2(10000));
    warnings.add('This is a commonly used password.');
  } else if (COMMON.has(disguised)) {
    entropy = Math.min(entropy, Math.log2(50000));
    warnings.add('This is a common word with characters swapped for look-alikes, which is well known to guessers.');
  }
  if (/^(.+)\1+$/.test(lower)) warnings.add('The password repeats the same block of characters.');

  if (classes.size === 1 && text.length < 16) suggestions.add('Mix letters, digits and symbols, or make it much longer.');
  if (classes.size <= 2 && !classes.has('other')) suggestions.add('Another kind of character makes it harder to guess.');
  if (text.length < 12) suggestions.add('Use at least 12 characters; 16 or more is better.');
  suggestions.add('A passphrase of four or more unrelated words is easier to remember than a jumble of characters.');

  const guesses = 2 ** entropy;
  const average = guesses / 2;
  const score = entropy < 28 ? 0 : entropy < 36 ? 1 : entropy < 60 ? 2 : entropy < 100 ? 3 : 4;
  return {
    length: text.length,
    classes: [...classes],
    entropy,
    score,
    label: ['Very weak', 'Weak', 'Fair', 'Strong', 'Very strong'][score],
    // Average time at 100 guesses a second (a throttled login form) and at 10 billion a second (a stolen fast hash).
    online: humanDuration(average / 100),
    offline: humanDuration(average / 1e10),
    warnings: [...warnings],
    suggestions: [...suggestions],
  };
}
