#!/usr/bin/env node
// The svg-sheet command line. Every command that computes runs the pinned engine in headless
// Chrome with no network; nothing here evaluates a formula in Node.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from './chrome.mjs';
import { sha256 } from './build.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const USAGE = `Usage: node sheet.mjs <command> <name.sheet.svg> ...
       node sheet.mjs embeds <doc.md>... [--write] [--alt]

  recalc <name.sheet.svg>...   recompute every cell and rewrite the static values in place
  check <name.sheet.svg>...    fail if a static value is stale, the file is not in canonical form,
                               a style could load something, the engine is not a pinned release,
                               or the guide for agents on line 4 is not its release's
  new <name.sheet.svg> [--title T] [--cols N] [--rows N]
                               make an empty sheet with the latest engine, 10 columns and 20 rows
                               unless told otherwise
  new <name.sheet.svg> --builder <script.js> [--data <data.json>] [--title T]
                               make a file from a builder, which it reads once and keeps in the file,
                               with the JSON its builder reads as lib.data, in a read-only
                               object sheet named Data
  build <name.sheet.svg>... [--data <data.json>]
                               run each file's builder and rebuild the sheets and figures it makes;
                               with --data, put that JSON first into the object sheet that the
                               builder reads, or into a new read-only one, Data
  upgrade <name.sheet.svg>...  replace the engine and the guide for agents with the latest
                               release's, then recalc; in a file with a builder, rebuild the sheets
                               that were in sync
  show <name.sheet.svg> [--inputs] [--sheet NAME]
                               print the values (or the inputs) as a grid
  csv <name.sheet.svg> [--sheet NAME]
                               print the values as comma-separated text, as the menu's Export CSV does
  embeds <doc.md>... [--write] [--alt]
                               check each stack of pages in a markdown document against its sheet:
                               every page in order, a blank line before, <br clear="all"> after;
                               with --write, rewrite each stack to match; with --alt, also check
                               that each image's alt text says what it shows and where the guide
                               to the file's data is, and rewrite it

show and csv print the first sheet of a document with several, or the one --sheet names.

recalc and check refuse a sheet whose engine is not a pinned release: run upgrade, after reading
its formulas. From 0.20, recalc and build refuse a file with no guide for agents: run upgrade.
check fails a file whose built sheets differ from what its builder makes, and a page that uses
their changed cells. A file of figures only from 0.17 to 0.19 has no engine line: its root names
the release that these commands run.
Exit status: 0 good, 1 check failed, 2 usage or setup error.`;

const ENGINE_LINE = /^<script data-engine="([^"]*)" data-sha256="([0-9a-f]{64})"><!\[CDATA\[(.*)\]\]><\/script>$/;
const HOST = 'https://svg-sheet.invalid/';
// The page that computes: as strict as the sandbox, so the engine itself cannot fetch either.
const HOST_CSP = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; worker-src blob:";

// releases.json pins each release's engine under its version, as svg-sheet/0.20, and from 0.20 its
// guide for agents under the version and " guide".
const pins = () => JSON.parse(fs.readFileSync(path.join(HERE, 'releases.json'), 'utf8'));
const vnum = v => v.split('/')[1].split('.').map(Number);
export const latest = () => Object.keys(pins()).filter(k => /^svg-sheet\/[0-9.]+$/.test(k)).sort((a, b) => {
  const x = vnum(a), y = vnum(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
}).pop();

// A pinned release's code, checked against its pin, and from 0.20 its guide for agents: the text
// of line 4 of every file of that version, and the element on lines 3 to 6 that holds it, whose map
// on line 5 the engine writes.
function release(version) {
  const want = pins()[version];
  if (!want) throw new Error(`${version} is not a pinned release`);
  const code = fs.readFileSync(path.join(HERE, 'releases', version.split('/')[1] + '.min.js'), 'utf8');
  if (sha256(code) !== want) throw new Error(`releases/ holds other bytes for ${version} than releases.json pins`);
  let guide = null;
  if (!older(version, GUIDED)) {
    const text = fs.readFileSync(path.join(HERE, 'releases', version.split('/')[1] + '.guide.txt'), 'utf8');
    if (sha256(text) !== pins()[version + ' guide']) throw new Error(`releases/ holds another guide for ${version} than releases.json pins`);
    guide = text.replace(/\n$/, '');
  }
  return { version, code, guide, line: `<script data-engine="${version}" data-sha256="${want}"><![CDATA[${code}]]></script>`,
           guideLines: guide === null ? [] : [GUIDE_OPEN, guide, '{}', GUIDE_CLOSE] };
}
// The first release whose files carry the guide, and the lines of its element.
const GUIDED = 'svg-sheet/0.20', GUIDE_OPEN = '<metadata class="ss-guide"><![CDATA[', GUIDE_CLOSE = ']]></metadata>';
// The file's lines with its guide element taken out, if it has one, where the engine writes it.
function withoutGuide(lines) {
  const at = lines.indexOf(GUIDE_OPEN), end = at < 0 ? -1 : lines.indexOf(GUIDE_CLOSE, at);
  return end < 0 ? lines : [...lines.slice(0, at), ...lines.slice(end + 1)];
}
// What is wrong with a file's guide for agents: from 0.20, line 4 is its release's guide, inside the
// element on lines 3 to 6. Each is a problem that upgrade fixes.
// A file with none isn't run at all, since its engine refuses it.
function guideProblems(text, version) {
  if (older(version, GUIDED)) return { problems: [] };
  const lines = text.split('\n'), guide = release(version).guide;
  if (!lines.includes(GUIDE_OPEN)) return { problems: [`it has no guide for agents, which every file of ${version} carries on its line 4; run upgrade`], missing: true };
  if (lines[2] !== GUIDE_OPEN || lines[3] !== guide || lines[5] !== GUIDE_CLOSE) return { problems: [`its line 4 isn't the guide for agents that ${version} pins; run upgrade`] };
  return { problems: [] };
}

// The guide, the tables, the inputs blocks, the chart blocks, the object blocks and the builder are
// CDATA, so a value, a formula, an object's JSON or the builder's code may hold text such as
// "<script" or ' style="'. The scans below leave them out, but only when they are well formed: their
// own first and last lines, and no "]]>" in them except where the writer splits one. Anything else
// stays in, and the comparison with the canonical form catches what the scans miss. A document with
// several sheets has a table and an inputs block for each, marked with the sheet's data-name.
function withoutBlocks(text) {
  const block = /\n<metadata class="ss-(guide|table|inputs|chart|object|builder|data)"(?: data-(?:name|reads)="[A-Za-z][A-Za-z0-9_-]*")?(?: data-format="json")?(?: data-readonly="on")?><!\[CDATA\[\n([\s\S]*?)\n\]\]><\/metadata>(?=\n)/g;
  return text.replace(block, (m, kind, body) => body.split(']]]]><![CDATA[>').join('').includes(']]>') ? m : '');
}

const older = (a, b) => { const x = vnum(a), y = vnum(b); for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) < (y[i] ?? 0); return false; };
// Whether every sheet of the file is a figure, which needs no engine.
const figuresOnly = text => { const sheets = [...withoutBlocks(text).matchAll(/^<svg class="ss-sheet" data-name="[^"]*"([^>]*)>$/gm)]; return sheets.length > 0 && sheets.every(x => / data-figure="/.test(x[1])); };

// The sheet's engine line, and what is wrong with it. A file of figures only from 0.17 to 0.19 has
// none: its root's data-sheet names the release that runs it, whose line this gives, with none: true.
// From 0.20, every file carries the engine.
export function engineOf(text) {
  const problems = [];
  const lines = text.split('\n').filter(l => l.startsWith('<script'));
  const m = lines.length === 1 ? ENGINE_LINE.exec(lines[0]) : null;
  const others = (withoutBlocks(text).replace(m ? m[0] : '\0', '').match(/<script\b/gi) ?? []).length;
  if (others) problems.push(`it has ${others} script element${others > 1 ? 's' : ''} besides the engine line`);
  if (!lines.length && figuresOnly(text)) {
    const version = /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" data-sheet="(svg-sheet\/[0-9.]+)"/m.exec(text)?.[1];
    if (!version) return { problems: [...problems, 'it has no engine line, and its root names no version'] };
    if (!pins()[version]) return { problems: [...problems, `${version} is not a pinned release`] };
    if (older(version, 'svg-sheet/0.17')) return { problems: [...problems, `it has no engine line, which ${version} needs; a file of figures only names 0.17 or later`] };
    if (!older(version, GUIDED)) return { problems: [...problems, `it has no engine line, which every file of ${version} carries; run upgrade`] };
    return { line: release(version).line, version, problems, none: true };
  }
  if (!m) return { problems: [...problems, 'it has no engine line'] };
  const [line, version, attr, code] = m;
  if (sha256(code) !== attr) problems.push(`its engine's sha256 is not the one its data-sha256 states`);
  const pin = pins()[version];
  if (!pin) problems.push(`${version} is not a pinned release`);
  else if (pin !== sha256(code)) problems.push(`its engine is not the pinned build of ${version}`);
  return { line, version, problems };
}

// Styles are the one free-form part a browser acts on; refuse anything that could load a file.
function styleProblems(text) {
  text = withoutBlocks(text).split('\n').filter(l => !l.startsWith('<script')).join('\n');
  const user = /<style class="ss-user">([\s\S]*?)<\/style>/.exec(text)?.[1] ?? '';
  const attrs = [...text.matchAll(/ style="([^"]*)"/g)].map(m => m[1]);
  const styles = [user, ...attrs].filter(s => /url\s*\(|@import|image-set|image\s*\(|\\|&#|@font-face/i.test(s))
    .map(s => `a style could load something: ${s.trim().slice(0, 80)}`);
  // The engine drops a background that is not a colour; say so rather than leave only a diff.
  const fills = [...text.matchAll(/<text id="((?:[A-Za-z][A-Za-z0-9_-]*\.)?[A-Z]+[0-9]+)"[^>]* data-bg="([^"]*)"/g)]
    .filter(m => !/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(m[2])).map(m => `cell ${m[1]}: data-bg="${m[2].slice(0, 60)}" is not a #rgb or #rrggbb colour`);
  return [...styles, ...fills];
}

// One Chrome for the whole command, one page per engine version.
async function withEngine(fn) {
  const browser = await launch();
  const pages = new Map();
  const page = async version => {
    if (!pages.has(version)) {
      const r = release(version);
      const html = `<!doctype html><meta charset="utf-8"><title>svg-sheet</title><body><script data-engine="${r.version}">${r.code}</script></body>`;
      const p = await browser.newPage({
        intercept: url => url === HOST ? { body: html, type: 'text/html; charset=utf-8', headers: { 'Content-Security-Policy': HOST_CSP } } : null,
      });
      await p.goto(HOST);
      pages.set(version, p);
    }
    return pages.get(version);
  };
  const recalc = async (text, version, line) => (await page(version)).eval(`SvgSheet.recalcText(${JSON.stringify(text)}, ${JSON.stringify(line)})`);
  const build = async (text, version, line, opts = {}) => (await page(version)).eval(`SvgSheet.buildText ? SvgSheet.buildText(${JSON.stringify(text)}, ${JSON.stringify(line)}, ${JSON.stringify(opts)}) : null`);
  const table = async (text, version, inputs, sheet) => (await page(version)).eval(`SvgSheet.tableText(${JSON.stringify(text)}, ${inputs}, ${JSON.stringify(sheet ?? '')})`);
  const csv = async (text, version, sheet) => (await page(version)).eval(`SvgSheet.csvText(${JSON.stringify(text)}, ${JSON.stringify(sheet ?? '')})`);
  try { return await fn({ recalc, build, table, csv }); } finally { await browser.close(); }
}

const errorsLine = errors => errors.length ? `; errors in ${errors.map(([id, e]) => `${id} ${e}`).join(', ')}` : '';
// An object sheet whose JSON isn't valid, from 0.21: each formula that reads it gives #ERR.
const brokenLine = broken => (broken ?? []).map(b => `\n  error: ${b}`).join('');

// ---- builders ---------------------------------------------------------------------------------------
// A file's builder runs only in the engine's sandbox. Here it is only parsed, with acorn when it is
// installed, so that a syntax error names its line of the file before anything runs. An error that
// the engine reports as "the builder, line N" is given the file's name.
function builderSyntax(text) {
  const lines = text.split('\n'), start = lines.findIndex(l => /^<metadata class="ss-builder"[ >]/.test(l));
  if (start < 0 || !acorn) return null;
  const end = lines.indexOf(']]></metadata>', start), code = lines.slice(start + 1, end < 0 ? undefined : end).join('\n').split(']]]]><![CDATA[>').join(']]>');
  try { acorn.parse(code, { ecmaVersion: 'latest', allowReturnOutsideFunction: true }); return null; } catch (x) {
    return { line: start + 1 + (x.loc ? x.loc.line : 0), message: `the builder has a syntax error: ${x.message.replace(/ \(\d+:\d+\)$/, '')}` };
  }
}
const named = (f, x) => { const m = /the builder, line (\d+): (.*)/.exec(x.message.split('\n')[0]); return new Error(m ? `${f}:${m[1]}: the builder ${m[2]}` : `${f}: ${x.message.split('\n')[0].replace(/^Error: /, '')}`); };
let acorn = null;
try { acorn = await import('acorn'); } catch {}
// Content larger than its page is cut off in the picture, and a sheet whose name no formula can use
// still works: each is worth a warning, not a failure.
const warningsLine = warnings => (warnings ?? []).map(w => `\n  warning: ${w}`).join('');

function changedLines(a, b, max = 8) {
  const x = a.split('\n'), y = b.split('\n'), out = [];
  // A cell's line starts with its fill and borders, so name the cell and show the text from just
  // before the first character that differs.
  const near = (s, at) => s === undefined ? '(none)' : (at > 40 ? '…' : '') + s.slice(Math.max(0, at - 40), at + 110);
  for (let i = 0; i < Math.max(x.length, y.length) && out.length < max; i++) {
    if (x[i] === y[i]) continue;
    const a = x[i] ?? '', b = y[i] ?? '';
    let at = 0;
    while (at < a.length && a[at] === b[at]) at++;
    const cell = /<text id="((?:[A-Za-z][A-Za-z0-9_-]*\.)?[A-Z]+[0-9]+)"/.exec(a || b)?.[1], input = /^([A-Z]{1,2}[0-9]+)[ =']/.exec(a || b)?.[1];
    const row = /^\| ([0-9]+) \|/.exec(a || b)?.[1];
    const what = cell ? `, cell ${cell} (id="${cell}")` : input ? `, the input of cell ${input}` : row ? `, row ${row} of the table` : '';
    out.push(`  line ${i + 1}${what}:\n    file:   ${near(x[i], at)}\n    recalc: ${near(y[i], at)}`);
  }
  return out;
}

export async function recalc(files) {
  return withEngine(async e => {
    for (const f of files) {
      const text = fs.readFileSync(f, 'utf8'), eng = engineOf(text);
      if (eng.problems.length) throw new Error(`${f}: ${eng.problems.join('; ')}. Read its formulas, then run upgrade.`);
      const syntax = builderSyntax(text);
      if (syntax) throw new Error(`${f}:${syntax.line}: ${syntax.message}`);
      const r = await e.recalc(text, eng.version, eng.line).catch(x => { throw named(f, x); });
      if (r.text !== text) fs.writeFileSync(f, r.text);
      console.log(`${f}: ${r.text === text ? 'unchanged' : 'rewritten'}${errorsLine(r.errors)}${brokenLine(r.broken)}${warningsLine([...(r.drift ?? []), ...(r.uses ?? []), ...(r.warnings ?? [])])}`);
    }
  });
}

export async function check(files) {
  let failed = 0;
  await withEngine(async e => {
    for (const f of files) {
      const text = fs.readFileSync(f, 'utf8'), eng = engineOf(text), guide = eng.problems.length ? { problems: [] } : guideProblems(text, eng.version);
      const problems = [...eng.problems, ...guide.problems, ...styleProblems(text)];
      let errors = [], warnings = [];
      const syntax = builderSyntax(text);
      if (syntax) problems.push(`line ${syntax.line}: ${syntax.message}`);
      if (!eng.problems.length && !guide.missing && !syntax) {
        let r;
        try { r = await e.recalc(text, eng.version, eng.line); } catch (x) { problems.push(x.message.split('\n')[0].replace(/^Error: /, '')); }
        if (r) {
          errors = r.errors;
          warnings = r.warnings;
          for (const d of r.drift ?? []) problems.push(`${d}; change the builder to make what the sheet holds, or run build`);
          problems.push(...(r.uses ?? []), ...(r.broken ?? []));
          for (const name of r.stale ?? []) problems.push(`figure ${name} isn't what its builder draws; run build`);
          if (!eng.none && !/\n<script data-engine=/.test(r.text)) problems.push('it carries the engine, which a file of figures only doesn\'t; run recalc');
          const diff = changedLines(text, r.text);
          if (diff.length) problems.push(`its static view is stale or not in canonical form; run recalc:\n${diff.join('\n')}`);
        }
      }
      if (problems.length) failed++;
      console.log(`${f}: ${problems.length ? 'FAIL\n- ' + problems.join('\n- ') : `ok (${eng.version})`}${errorsLine(errors)}${warningsLine(warnings)}`);
    }
  });
  return failed;
}

// The guide for agents goes in after the root's start tag, where the engine writes it as lines 3 to
// 6 when it writes the file in its new form.
export async function upgrade(files) {
  const r = release(latest());
  for (const f of files) {
    const text = fs.readFileSync(f, 'utf8'), had = text.split('\n').filter(l => l.startsWith('<script'));
    const lines = withoutGuide(text.split('\n').filter(l => !l.startsWith('<script')));
    const end = lines.lastIndexOf('</svg>');
    if (end < 0) throw new Error(`${f}: no closing </svg> line`);
    lines.splice(end, 0, r.line);
    const root = lines.findIndex(l => /^<svg\b/.test(l)), open = root < 0 ? -1 : lines.findIndex((l, i) => i >= root && l.includes('>'));
    if (open < 0) throw new Error(`${f}: no root <svg> start tag`);
    const old = text.split('\n'), at = old.indexOf(GUIDE_OPEN), guide = at < 0 ? null : old[at + 1];
    lines.splice(open + 1, 0, ...r.guideLines);
    const next = lines.join('\n');
    if (next !== text) fs.writeFileSync(f, next);
    const engine = !had.length ? 'engine added, the pinned' : had.length === 1 && had[0] === r.line ? 'already has the pinned' : 'engine replaced by the pinned';
    console.log(`${f}: ${engine} ${latest()}${guide === r.guide ? '' : guide === null ? ', and its guide for agents' : ', and its guide for agents replaced'}`);
  }
  // A file with a builder is rebuilt, but only its sheets that were in sync, so that a change in what
  // the new engine's lib makes doesn't leave them out of sync; a sheet that had diverged stays as it is.
  const built = files.filter(f => /\n<metadata class="ss-builder"[ >]/.test(fs.readFileSync(f, 'utf8')));
  const rest = files.filter(f => !built.includes(f));
  if (rest.length) await recalc(rest);
  if (built.length) await build(built, { inSync: true });
}

// A JSON file's text, as an object sheet keeps it: its line ends as \n, without the last.
function readJson(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/\r\n?/g, '\n').replace(/\n+$/, '');
  try { JSON.parse(text); } catch (x) { throw new Error(`${file} is not JSON: ${x.message}`); }
  return text;
}

export async function build(files, opts = {}) {
  if (opts.data) opts = { ...opts, data: readJson(opts.data) };
  return withEngine(async e => {
    for (const f of files) {
      const text = fs.readFileSync(f, 'utf8'), eng = engineOf(text);
      if (eng.problems.length) throw new Error(`${f}: ${eng.problems.join('; ')}. Read its formulas, then run upgrade.`);
      const syntax = builderSyntax(text);
      if (syntax) throw new Error(`${f}:${syntax.line}: ${syntax.message}`);
      const r = await e.build(text, eng.version, eng.line, opts).catch(x => { throw named(f, x); });
      if (!r) throw new Error(`${f}: its engine, ${eng.version}, has no builders; run upgrade`);
      if (r.text !== text) fs.writeFileSync(f, r.text);
      const what = [...r.changed, ...r.removed.map(n => 'removed ' + n)];
      console.log(`${f}: ${what.length ? what.join(', ') : r.text === text ? 'unchanged' : 'rewritten'}${errorsLine(r.errors)}${brokenLine(r.broken)}${warningsLine([...r.drift, ...(r.uses ?? []), ...r.warnings])}`);
    }
  });
}

// A file's first line, so that the guide for agents is on its line 4 from the start.
const XML = '<?xml version="1.0" encoding="UTF-8"?>';

export async function create(file, { title = '', cols = 10, rows = 20, builder = null, data = null } = {}) {
  if (fs.existsSync(file)) throw new Error(`${file} exists`);
  if (builder) {
    // A file of only a builder, and its data, as a read-only object sheet named Data that the builder
    // reads: build then makes its sheets, before Data.
    const r = release(latest()), esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;'), code = fs.readFileSync(builder, 'utf8').replace(/\r\n?/g, '\n').replace(/\n+$/, '');
    const cdata = s => s.split(']]>').join(']]]]><![CDATA[>'), json = data ? readJson(data) : null;
    fs.writeFileSync(file, [XML, '<svg xmlns="http://www.w3.org/2000/svg">', ...r.guideLines, title ? `<title>${esc(title)}</title>` : '',
      `<metadata class="ss-builder"${json === null ? '' : ' data-reads="Data"'}><![CDATA[`, cdata(code), ']]></metadata>',
      ...(json === null ? [] : ['<metadata class="ss-object" data-name="Data" data-format="json" data-readonly="on"><![CDATA[', cdata(json), ']]></metadata>']),
      r.line, '</svg>', ''].filter(l => l !== '').join('\n'));
    return build([file]);
  }
  const r = release(latest()), esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const columns = Array.from({ length: cols }, (_, c) => `<svg class="ss-col" id="col-${String.fromCharCode(65 + c)}" width="80"/>`);
  fs.writeFileSync(file, [XML, `<svg xmlns="http://www.w3.org/2000/svg" data-rows="${rows}">`, ...r.guideLines, title ? `<title>${esc(title)}</title>` : '',
                          ...columns, r.line, '</svg>', ''].join('\n'));
  await recalc([file]);
}

async function show(file, inputs, sheet) {
  const text = fs.readFileSync(file, 'utf8'), eng = engineOf(text);
  if (eng.problems.length) throw new Error(`${file}: ${eng.problems.join('; ')}`);
  const grid = await withEngine(e => e.table(text, eng.version, inputs, sheet));
  if (grid.figure) { console.log(`${grid.figure.name}: a figure, ${grid.figure.w} x ${grid.figure.h} px\n${grid.figure.alt}`); return; }
  if (grid.object) { console.log(grid.object.text); return; }
  const cols = grid[0]?.length ?? 0, head = ['', ...Array.from({ length: cols }, (_, c) => c < 26 ? String.fromCharCode(65 + c) : String.fromCharCode(64 + Math.floor(c / 26), 65 + c % 26))];
  // A cell with line breaks takes as many lines as it has, as its row does in the sheet.
  const rows = [head, ...grid.map((r, i) => [String(i + 1), ...r])].map(r => r.map(s => s.split('\n')));
  const w = head.map((_, c) => Math.max(...rows.flatMap(r => r[c].map(s => s.length))));
  for (const r of rows) {
    for (let k = 0; k < Math.max(...r.map(ls => ls.length)); k++) console.log(r.map((ls, c) => (ls[k] ?? '').padEnd(w[c])).join('  ').trimEnd());
  }
}

async function csv(file, sheet) {
  const text = fs.readFileSync(file, 'utf8'), eng = engineOf(text);
  if (eng.problems.length) throw new Error(`${file}: ${eng.problems.join('; ')}`);
  process.stdout.write(await withEngine(e => e.csv(text, eng.version, sheet)));
}

// ---- embeds: the stacks of pages in a markdown document --------------------------------------------
// A sheet of several pages is embedded as a stack: an <img align="left"> for each page, each on a line
// of its own, after a blank line, and a <br clear="all"> after the last. Each image is a float, so the
// pages stack with no gap. Straight after a line of text the stack would join that line's paragraph,
// where WebKit clears only the first float and sets the text after the stack beside the later pages;
// and text straight after the <br> would be read as HTML, since the stack is an HTML block.
// This reads each sheet's pages from its file, with no engine: the <svg class="ss-sheet"> of each
// sheet, with data-pages when it has several. A file of one sheet drawn at its root, as before 0.20,
// has one page.

const attrOf = (tag, name) => { const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i').exec(tag); return m ? m[1] ?? m[2] ?? m[3] : null; };
const htmlAttr = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const unAttr = s => s === null ? null : s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
// A markdown image's alt text can't hold square brackets, so they become round ones.
const mdAlt = s => s.replace(/\[/g, '(').replace(/\]/g, ')');
const BR = /^<br\s+clear\s*=\s*["']?(all|both)["']?\s*\/?>$/i;
const FENCE = /^(`{3,}|~{3,})/;

// A figure's alt text, from the <desc> its frame starts with, or null when the sheet isn't a figure.
function figureAlt(file, name) {
  if (!name) return null;
  const text = fs.readFileSync(file, 'utf8'), at = text.indexOf(`\n<svg class="ss-sheet" data-name="${name}" data-figure="`);
  const m = at < 0 ? null : /\n<svg class="ss-fig"[^>]*>\n<desc>([^<]*)<\/desc>/.exec(text.slice(at));
  return m ? unAttr(m[1].replace(/&#(\d+);/g, (x, n) => String.fromCharCode(+n))) : at < 0 ? null : '';
}

// The sheets of a file, in order, as [name, pages, kind], where kind is sheet, chart, figure or object
// sheet; a file of one sheet drawn at its root, as before 0.20, is [[null, 1, 'sheet']].
function sheetsIn(file) {
  const text = fs.readFileSync(file, 'utf8'), head = text.split('\n').filter(l => !l.startsWith('<script')).join('\n');
  if (!/<svg [^>]*data-sheet="svg-sheet\//.test(head)) return null;
  const sheets = [...withoutBlocks(head).matchAll(/^<svg class="ss-sheet" data-name="([A-Za-z][A-Za-z0-9_-]*)"([^>]*)>$/gm)]
    .map(m => [m[1], Math.max(1, +(/ data-pages="(\d+)"/.exec(m[2])?.[1] ?? 1)), / data-figure="/.test(m[2]) ? 'figure' : / data-chart="/.test(m[2]) ? 'chart' : / data-object="/.test(m[2]) ? 'object sheet' : 'sheet']);
  return sheets.length ? sheets : [[null, 1, 'sheet']];
}
// The end of every alt text --alt writes. A web server serves the file as an image, and some agents'
// fetch tools fail on it, so it names a download. The first 16 KB of a file hold its guide and its
// map, and in every example all of its data.
const FOR_AGENTS = 'in an svg-sheet spreadsheet file. For agents: the file is text, though served as an image; if a fetch tool fails on it, download it, with curl for example, and read its first 16 KB, whose line 4 is a one-line guide to its data.';

export function embeds(docs, write, alt) {
  let left = 0;
  for (const md of docs) {
    const text = fs.readFileSync(md, 'utf8'), lines = text.split('\n'), dir = path.dirname(md), problems = [], edits = [];
    const files = new Map();
    // What an image's src shows: its file, the sheet, the page and how many the sheet has; or null
    // for an image that isn't of a local sheet.
    const target = src => {
      if (!src || /^[a-z][a-z0-9+.-]*:|^\/\//i.test(src)) return null;
      const [ref, frag = ''] = src.split('#'), rel = ref.split('?')[0], file = path.join(dir, decodeURI(rel));
      if (!files.has(file)) files.set(file, fs.existsSync(file) && fs.statSync(file).isFile() && /\.svg$/i.test(file) ? sheetsIn(file) : null);
      const sheets = files.get(file);
      if (!sheets) return null;
      const m = /^([A-Za-z][A-Za-z0-9_-]*)(?:\.([1-9][0-9]*))?$/.exec(frag), at = frag ? sheets.findIndex(([n]) => n === m?.[1]) : 0;
      if (frag && (!m || at < 0)) return { ref, rel, why: `${rel} has no sheet ${frag.split('.')[0]}` };
      const [name, n, kind] = sheets[at], page = m?.[2] ? +m[2] : 1;
      if (page > n) return { ref, rel, why: `sheet ${name} of ${rel} has ${n} page${n > 1 ? 's' : ''}, so there is no page ${page}` };
      return { ref, rel, file, name, n, page, kind };
    };
    // With --alt, the alt text of page k of t's sheet: the title, then what the image is a picture of,
    // and where an agent finds the guide to the file's data. A figure's starts with its description,
    // the <desc> its drawing starts with, instead, since nothing else describes it to a person.
    const altFor = (t, k, title) => {
      const name = t.name ?? 'Sheet1';
      if (t.kind === 'figure') { const desc = figureAlt(t.file, t.name); return `${desc ? desc + ' ' : ''}A picture of the figure ${name} ${FOR_AGENTS}`; }
      return `${title || name}${t.n > 1 ? `, page ${k} of ${t.n}` : ''}: a picture of the ${t.kind} ${name} ${FOR_AGENTS}`;
    };
    // The title in an alt text: what comes before ", page k of n" or ": a picture of the", or with
    // --alt before the first colon.
    const titleOf = a => {
      a = (a ?? '').trim();
      const m = /^([\s\S]*?)(?:,? page \d+ of \d+|: a picture of the (?:sheet|chart|object sheet) )/.exec(a);
      return (m ? m[1] : alt && a.includes(': ') ? a.slice(0, a.indexOf(': ')) : a).trim();
    };
    // The lines of a stack of every page of t's sheet, as --write writes it.
    const stackAlt = (t, k, title) => alt ? altFor(t, k, title) : `${title || t.name}, page ${k} of ${t.n}`;
    const stack = (t, title, width, indent) => [...Array.from({ length: t.n }, (_, k) => `${indent}<img align="left" src="${t.ref}#${t.name}${k ? '.' + (k + 1) : ''}" alt="${htmlAttr(stackAlt(t, k + 1, title))}"${width ? ` width="${htmlAttr(width)}"` : ''}>`), `${indent}<br clear="all">`];
    const where = i => `${md}:${i + 1}`;
    let fence = null;
    for (let i = 0; i < lines.length; i++) {
      const t = lines[i].trim(), f = FENCE.exec(t);
      if (fence) { if (f && f[1][0] === fence[0] && f[1].length >= fence.length && t === f[1]) fence = null; continue; }
      if (f) { fence = f[1]; continue; }
      const one = /^<img\b[^>]*>$/i.test(t) ? t : null;
      if (one && (attrOf(one, 'align') || '').toLowerCase() === 'left' && target(attrOf(one, 'src'))) {
        // A stack: the lines that follow, each one image of the same sheet with align="left".
        const first = target(attrOf(one, 'src')), imgs = [];
        let j = i;
        for (; j < lines.length; j++) {
          const u = lines[j].trim(), x = /^<img\b[^>]*>$/i.test(u) && (attrOf(u, 'align') || '').toLowerCase() === 'left' ? target(attrOf(u, 'src')) : null;
          if (!x || x.why || first.why || x.rel !== first.rel || x.name !== first.name) { if (j === i) j++; break; }
          imgs.push({ page: x.page, alt: unAttr(attrOf(u, 'alt')), width: attrOf(u, 'width') });
        }
        if (first.why) { problems.push({ text: `${where(i)}: ${first.why}` }); i = j - 1; continue; }
        const pages = imgs.map(x => x.page), wrong = [];
        if (pages.join() !== Array.from({ length: first.n }, (_, k) => k + 1).join()) wrong.push(`it lists page${pages.length > 1 ? 's' : ''} ${pages.join(', ')} of ${first.n}`);
        if (i > 0 && lines[i - 1].trim() !== '') wrong.push('no blank line comes before it, so it joins the paragraph above, and WebKit sets the text after it beside its pages');
        const br = j < lines.length && BR.test(lines[j].trim()), after = br && j + 1 < lines.length && lines[j + 1].trim() !== '';
        if (!br) wrong.push('no <br clear="all"> follows it on the next line');
        if (after) wrong.push('no blank line follows its <br clear="all">, so markdown reads the text after it as HTML');
        if (wrong.length) {
          problems.push({ text: `${where(i)}: the stack of ${first.name} in ${first.rel}: ${wrong.join('; ')}`, fixed: true });
          const indent = /^\s*/.exec(lines[i])[0], out = stack(first, titleOf(imgs[0].alt), imgs[0].width, indent);
          edits.push({ from: i, to: br ? j + 1 : j, lines: [...(i > 0 && lines[i - 1].trim() !== '' ? [''] : []), ...out, ...(after || !br && j < lines.length && lines[j].trim() !== '' ? [''] : [])] });
        } else if (alt && imgs.some((x, k) => x.alt !== altFor(first, k + 1, titleOf(imgs[0].alt)))) {
          problems.push({ text: `${where(i)}: the alt text of the stack of ${first.name} in ${first.rel} isn't the one --alt writes`, fixed: true });
          edits.push({ from: i, to: j, lines: stack(first, titleOf(imgs[0].alt), imgs[0].width, /^\s*/.exec(lines[i])[0]).slice(0, -1) });
        }
        i = br ? j : j - 1;
        continue;
      }
      // An image of the first page of a sheet of several, alone, shows that page only.
      const singles = [...lines[i].matchAll(/<img\b[^>]*>/gi)].map(m => ({ tag: m[0], src: attrOf(m[0], 'src'), alt: unAttr(attrOf(m[0], 'alt')), width: attrOf(m[0], 'width'), html: true }))
        .concat([...lines[i].matchAll(/!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)].map(m => ({ tag: m[0], src: m[2], alt: m[1], width: null, html: false })));
      let line = lines[i], stacked = false;
      for (const x of singles) {
        const tg = target(x.src);
        if (!tg) continue;
        if (tg.why) { problems.push({ text: `${where(i)}: ${tg.why}` }); continue; }
        if (tg.n > 1 && tg.page === 1) {
          problems.push({ text: `${where(i)}: an image of sheet ${tg.name} in ${tg.rel} shows page 1 of its ${tg.n}; embed it as a stack of every page${t === x.tag ? '' : ', on a line of its own'}`, fixed: t === x.tag });
          if (t === x.tag) { stacked = true; edits.push({ from: i, to: i + 1, lines: [...(i > 0 && lines[i - 1].trim() !== '' ? [''] : []), ...stack(tg, titleOf(x.alt), x.width, /^\s*/.exec(lines[i])[0]), ...(i + 1 < lines.length && lines[i + 1].trim() !== '' ? [''] : [])] }); }
          continue;
        }
        // With --alt, the alt text of an image of a sheet's only page, or of one later page alone.
        const want = alt ? altFor(tg, tg.page, titleOf(x.alt)) : null;
        if (!alt || (x.html ? x.alt : x.alt) === (x.html ? want : mdAlt(want))) continue;
        problems.push({ text: `${where(i)}: the alt text of an image of ${tg.kind} ${tg.name ?? 'Sheet1'} in ${tg.rel} isn't the one --alt writes`, fixed: true });
        const fixedTag = x.html ? (/\salt\s*=/i.test(x.tag) ? x.tag.replace(/(\salt\s*=\s*)(?:"[^"]*"|'[^']*'|[^\s"'>]+)/i, `$1"${htmlAttr(want)}"`) : x.tag.replace(/^<img/i, `<img alt="${htmlAttr(want)}"`))
          : `![${mdAlt(want)}]` + x.tag.slice(x.tag.indexOf(']') + 1);
        line = line.replace(x.tag, () => fixedTag);
      }
      if (line !== lines[i] && !stacked) edits.push({ from: i, to: i + 1, lines: [line] });
    }
    if (write && edits.length) {
      for (const e of edits.sort((a, b) => b.from - a.from)) lines.splice(e.from, e.to - e.from, ...e.lines);
      fs.writeFileSync(md, lines.join('\n'));
    }
    // --write fixes what it can, and leaves the rest to be fixed by hand.
    const shown = write ? problems.filter(x => !x.fixed) : problems, fixed = write ? edits.length : 0;
    const head = !problems.length ? 'ok' : !write ? 'FAIL' : `rewrote ${fixed} embed${fixed === 1 ? '' : 's'}${shown.length ? `; ${shown.length} left to fix by hand:` : ''}`;
    console.log(`${md}: ${head}${shown.map(x => '\n- ' + x.text).join('')}`);
    left += shown.length;
  }
  return left;
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const opts = {}, files = [];
  for (let i = 0; i < rest.length; i++) {
    if (rest[i].startsWith('--')) opts[rest[i].slice(2)] = ['inputs', 'write', 'alt'].includes(rest[i].slice(2)) ? true : rest[++i];
    else files.push(rest[i]);
  }
  if (!files.length || !['recalc', 'check', 'new', 'build', 'upgrade', 'show', 'csv', 'embeds'].includes(cmd)) { console.error(USAGE); process.exit(2); }
  if (cmd === 'build') await build(files, { data: opts.data });
  if (cmd === 'embeds') process.exitCode = embeds(files, !!opts.write, !!opts.alt) ? 1 : 0;
  if (cmd === 'recalc') await recalc(files);
  if (cmd === 'check') process.exitCode = (await check(files)) ? 1 : 0;
  if (cmd === 'upgrade') await upgrade(files);
  if (cmd === 'new') await create(files[0], { title: opts.title, cols: +(opts.cols ?? 10), rows: +(opts.rows ?? 20), builder: opts.builder, data: opts.data });
  if (cmd === 'show') await show(files[0], !!opts.inputs, opts.sheet);
  if (cmd === 'csv') await csv(files[0], opts.sheet);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // An error thrown in the engine's page arrives with that page's stack; its first line says it.
  main().catch(e => { console.error(`sheet: ${e.message.split('\n')[0].replace(/^Error: /, '')}`); process.exit(2); });
}
