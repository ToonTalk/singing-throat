// dictionary.js <folder with cmudict.dict and LICENSE> - writes words.txt and WORDS-LICENSE.txt
// from the CMU Pronouncing Dictionary (github.com/cmusphinx/cmudict), one letter per sound.
const fs = require('fs'), path = require('path'), dir = process.argv[2];
const MAP = { AA: 'a', AE: 'A', AH: 'V', AO: 'O', AW: 'W', AY: 'Y', EH: 'E', ER: 'R', EY: 'e', IH: 'I', IY: 'i', OW: 'o', OY: 'X', UH: 'U', UW: 'u', B: 'b', CH: 'C', D: 'd', DH: 'D', F: 'f', G: 'g', HH: 'h', JH: 'J', K: 'k', L: 'l', M: 'm', N: 'n', NG: 'N', P: 'p', R: 'r', S: 's', SH: 'S', T: 't', TH: 'T', V: 'v', W: 'w', Y: 'j', Z: 'z', ZH: 'Z' };
const out = [];
for (const line of fs.readFileSync(path.join(dir, 'cmudict.dict'), 'utf8').split('\n')) {
  const m = /^([a-z][a-z']*|'[a-z]+) ([A-Z0-2 ]+?)( #.*)?$/.exec(line); if (!m) continue;      // skips second pronunciations
  out.push(m[1] + ' ' + m[2].split(' ').map(p => p === 'AH0' ? '@' : MAP[p.replace(/\d/, '')]).join(''));
}
fs.writeFileSync(path.join(__dirname, 'words.txt'), out.join('\n') + '\n');
fs.copyFileSync(path.join(dir, 'LICENSE'), path.join(__dirname, 'WORDS-LICENSE.txt'));
console.log(out.length, 'words,', out.filter(l => /undefined/.test(l)).length, 'bad');
