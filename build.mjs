#!/usr/bin/env node
// Build the engine: minify engine.js to one line, pin it by its sha256 in releases.json with the
// guide for agents that every file of its version carries, and optionally put both into sheets (the
// same as `sheet.mjs upgrade`).
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const USAGE = `Usage: node build.mjs [--repin] [name.sheet.svg ...]

Minifies engine.js to releases/<version>.min.js, copies guide.txt to releases/<version>.guide.txt,
and pins the sha256 of each in releases.json, then upgrades the sheets named, if any. A version
already pinned to other bytes is refused: raise VERSION in engine.js. --repin overwrites the pins,
only for a version not yet in main.`;

// A whitespace and comment stripper that knows strings, template literals and regex literals.
// It keeps a /*! comment, the licence notice, as written. It relies on engine.js ending every
// statement with a semicolon.
export function minify(src) {
  const isId = c => /[\w$\u0080-￿]/.test(c);
  const beforeRegex = new Set(['', 'return', 'typeof', 'case', 'do', 'else', 'in', 'of', 'new', 'delete', 'void', 'throw', 'instanceof']);
  let out = '', prev = '', space = false, i = 0;
  const emit = tok => {
    const a = out[out.length - 1], b = tok[0];
    if (space && out && (isId(a) && isId(b) || '+-/'.includes(a) && a === b)) out += ' ';
    out += tok;
    prev = tok;
    space = false;
  };
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { space = true; i++; continue; }
    if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; space = true; continue; }
    if (c === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2) + 2;
      if (src[i + 2] === '!') out += src.slice(i, end);
      i = end;
      space = true;
      continue;
    }
    let j = i + 1;
    if (c === '"' || c === "'") {
      while (src[j] !== c) { if (src[j] === '\\') j++; if (src[j] === '\n' || j >= src.length) throw new Error(`unterminated string at ${i}`); j++; }
      j++;
    } else if (c === '`') {
      let depth = 0;
      while (depth || src[j] !== '`') {
        if (src[j] === '\\') j++;
        else if (src[j] === '$' && src[j + 1] === '{') { depth++; j++; }
        else if (src[j] === '}' && depth) depth--;
        else if (src[j] === '\n') throw new Error(`template literal over two lines at ${i}`);
        j++;
      }
      j++;
    } else if (c === '/' && (beforeRegex.has(prev) || /^[(,=:[!&|?{};+\-*%<>~^]$/.test(prev) || prev === '}')) {
      let cls = false;
      while (cls || src[j] !== '/') { if (src[j] === '\\') j++; else if (src[j] === '[') cls = true; else if (src[j] === ']') cls = false; j++; }
      j++;
      while (/[a-z]/.test(src[j])) j++;
    } else if (isId(c)) {
      while (j < src.length && isId(src[j])) j++;
    }
    emit(src.slice(i, j));
    i = j;
  }
  return out;
}

// Tokens of both, compared with acorn if it is installed (npm install); null if it isn't.
async function sameTokens(a, b) {
  let acorn;
  try { acorn = await import('acorn'); } catch { return null; }
  const toks = s => [...acorn.tokenizer(s, { ecmaVersion: 'latest' })].map(t => `${t.type.label}:${t.value ?? ''}`);
  const x = toks(a), y = toks(b);
  const k = x.findIndex((t, n) => t !== y[n]);
  return k < 0 && x.length === y.length ? true : `token ${k}: ${x[k]} became ${y[k]}`;
}

export const sha256 = s => crypto.createHash('sha256').update(s, 'utf8').digest('hex');

// The guide for agents, from guide.txt: one line of text, which a file carries as line 4, inside
// CDATA, and which a markdown image's alt text never holds. Its release file ends with a line break.
function readGuide() {
  const text = fs.readFileSync(path.join(HERE, 'guide.txt'), 'utf8');
  if (!/^[^\n]+\n$/.test(text)) throw new Error('guide.txt must be one line, ending with a line break');
  if (/[\x00-\x1f\x7f]/.test(text.slice(0, -1))) throw new Error('guide.txt must hold no tab or control character');
  if (text.includes(']]>')) throw new Error('guide.txt must not hold the CDATA end marker, ]]>');
  return text;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('-h') || args.includes('--help')) { console.log(USAGE); return; }
  const repin = args.includes('--repin');
  const sheets = args.filter(a => a !== '--repin');
  const src = fs.readFileSync(path.join(HERE, 'engine.js'), 'utf8');
  const version = 'svg-sheet/' + /const VERSION = '([0-9.]+)';/.exec(src)[1];
  const code = minify(src);
  const notice = `/*! ${version.replace('/', ' engine ')} | `;
  if (!code.startsWith(notice)) throw new Error(`the engine must start with its licence notice, "${notice}…*/"`);
  for (const bad of ['\n', ']]>', '</script', '<!--']) {
    if (code.toLowerCase().includes(bad)) throw new Error(`the minified engine contains ${JSON.stringify(bad)}`);
  }
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'svg-sheet-build-')), 'engine.js');
  fs.writeFileSync(tmp, code);
  execFileSync(process.execPath, ['--check', tmp]);
  const same = await sameTokens(src, code);
  if (typeof same === 'string') throw new Error(`minifying changed the code: ${same}`);
  const hash = sha256(code), guide = readGuide(), guideHash = sha256(guide);
  const pins = JSON.parse(fs.readFileSync(path.join(HERE, 'releases.json'), 'utf8'));
  for (const [key, h, what] of [[version, hash, 'engine'], [version + ' guide', guideHash, 'guide']]) {
    if (pins[key] && pins[key] !== h && !repin) {
      throw new Error(`${version}'s ${what} is already pinned to other bytes; raise VERSION in engine.js (or --repin if it isn't in main)`);
    }
  }
  pins[version] = hash;
  pins[version + ' guide'] = guideHash;
  fs.mkdirSync(path.join(HERE, 'releases'), { recursive: true });
  fs.writeFileSync(path.join(HERE, 'releases', version.split('/')[1] + '.min.js'), code);
  fs.writeFileSync(path.join(HERE, 'releases', version.split('/')[1] + '.guide.txt'), guide);
  fs.writeFileSync(path.join(HERE, 'releases.json'), JSON.stringify(pins, null, 2) + '\n');
  console.log(`${version}: ${Buffer.byteLength(code)} bytes (from ${Buffer.byteLength(src)}), sha256 ${hash}` +
              (same === null ? '; acorn not found, token check skipped' : '; tokens unchanged') +
              `\n${version} guide: ${Buffer.byteLength(guide)} bytes, sha256 ${guideHash}`);
  if (sheets.length) {
    const { upgrade } = await import('./sheet.mjs');
    await upgrade(sheets);
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(e => { console.error(`build: ${e.message}`); process.exit(1); });
}
