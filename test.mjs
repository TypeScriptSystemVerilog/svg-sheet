#!/usr/bin/env node
// Tests for svg-sheet: the command line; the static view in Chrome and Firefox, behind the CSP of
// GitHub's Raw page and through <img>; editing, the menu, column widths, fill, copy and paste and
// saving in headless Chrome and Firefox from file://; that the examples are what fill makes; and
// the formula sandbox against a canary server.
// Run: node test.mjs (needs Node 22+, Chrome, and Firefox for its part).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { launch } from './chrome.mjs';
import { launch as launchFirefox } from './firefox.mjs';
import { sha256 } from './build.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EXAMPLE = path.join(HERE, 'examples/home-office-budget.sheet.svg');
// The example with several sheets: Length, Weight and Temperature on 320 x 150 pages.
const CONV = path.join(HERE, 'examples/conversions.sheet.svg');
// The example whose Summary names the cells of Travel and Stay, as in =Travel.D5.
const TRIP = path.join(HERE, 'examples/trip-budget.sheet.svg');
// The chart examples: Sales, then Channels, a column chart, and Trend, a line chart, on 561 x 321
// pages; and Distances, then Chart, a scatter chart with lines.
const SALES = path.join(HERE, 'examples/monthly-sales.sheet.svg'), STOP = path.join(HERE, 'examples/stopping-distance.sheet.svg');
// The example of pages per sheet: Plan, which spans three 801 x 440 pages, then Summary; and the
// markdown page that embeds Plan as a stack of its pages.
const PLAN = path.join(HERE, 'examples/savings-plan.sheet.svg'), PLAN_MD = path.join(HERE, 'examples/markdown-embed/savings-plan.md');
// The example of rows kept with the next: Expenses, on three 801 x 440 pages, whose label rows are marked.
const GROUPS = path.join(HERE, 'examples/grouped-expenses.sheet.svg');
// The example of a builder: Summary, Baking, Tins and Spices are built, and Notes is made by hand.
const PANTRY = path.join(HERE, 'examples/pantry-stock.sheet.svg');
// The example of column heads: Trains, a timetable and then fares on three pages of 8 rows, whose
// rows of heads are marked; and the document that embeds it, with alt texts that embeds --alt wrote.
const TRAINS = path.join(HERE, 'examples/weekday-trains.sheet.svg'), HEADS_MD = path.join(HERE, 'docs/column-heads.md');
// The example of builder tables: a builder whose lib.table makes Kit, over two pages, and Summary.
const KIT = path.join(HERE, 'examples/camping-kit.sheet.svg');
// The examples of figures, which carry the engine as every file does: the wash cycle, a file of one
// figure, animated with step controls, and the rail line, drawn from the object sheet Data.
const WASH = path.join(HERE, 'examples/wash-cycle.sheet.svg'), RAIL = path.join(HERE, 'examples/rail-line.sheet.svg');
// The example of an object sheet: Summary, whose formulas read Cafe, an object sheet of a café's orders
// and stock, by its path.
const CAFE = path.join(HERE, 'examples/cafe-orders.sheet.svg');
const EXAMPLES = fs.readdirSync(path.join(HERE, 'examples')).filter(f => f.endsWith('.sheet.svg')).sort();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'svg-sheet-test-'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const read = f => fs.readFileSync(f, 'utf8');
// The version engine.js builds, which the examples carry, such as svg-sheet/0.3.
const CURRENT = 'svg-sheet/' + /const VERSION = '([0-9.]+)';/.exec(read(path.join(HERE, 'engine.js')))[1];
const copy = (name, dir = tmp, from = EXAMPLE) => { const f = path.join(dir, name); fs.copyFileSync(from, f); return f; };
const edit = (f, from, to) => {
  const s = read(f), t = s.replace(from, to);
  if (s === t) throw new Error(`test setup: ${from} not found in ${f}`);
  fs.writeFileSync(f, t);
};
const cli = (...args) => {
  const r = spawnSync(process.execPath, [path.join(HERE, 'sheet.mjs'), ...args], { encoding: 'utf8' });
  return { status: r.status, out: r.stdout + r.stderr, stdout: r.stdout };
};
// The engine line of a pinned release, such as 0.19.
const engineLine = v => `<script data-engine="svg-sheet/${v}" data-sha256="${JSON.parse(read(path.join(HERE, 'releases.json')))['svg-sheet/' + v]}"><![CDATA[${read(path.join(HERE, 'releases', v + '.min.js'))}]]></script>`;
// Put lines into the sheet Sheet1 of a file that new made, after the line that starts its drawing,
// with each cell's id given the sheet's name, as in Sheet1.A1.
const intoSheet1 = (f, lines) => edit(f, /\n<svg class="ss-sheet" data-name="Sheet1"[^>]*>\n/, m => m + lines.map(l => l.replace(/<text id="/g, '<text id="Sheet1.')).join('\n') + '\n');
// Rewrite a file of one sheet named Sheet1 with the pinned 0.19 engine, which writes it in the form
// files of one sheet had before 0.20, drawn at the root; then with the engine of v, if v is older.
const asOld = (f, v = '0.19') => {
  for (const x of v === '0.19' ? ['0.19'] : ['0.19', v]) { fs.writeFileSync(f, read(f).split('\n').map(l => l.startsWith('<script') ? engineLine(x) : l).join('\n')); cli('recalc', f); }
};
// The guide for agents, the element on lines 3 to 6 of every file, as the examples carry it; and a file
// of one sheet in the form before 0.20, drawn at its root, but with the guide and the current engine,
// as a tool might write one by hand. recalc writes it in the current form.
const GUIDE_LINES = read(EXAMPLE).split('\n').slice(2, 6);
const byHand = f => {
  asOld(f);
  const l = read(f).split('\n').map(x => x.startsWith('<script') ? engineLine(CURRENT.split('/')[1]) : x);
  l.splice(2, 0, ...GUIDE_LINES);
  fs.writeFileSync(f, l.join('\n'));
};
// A file as 0.20 wrote it: the 0.20 engine, and the 0.20 guide for agents on line 4.
const GUIDE_020 = read(path.join(HERE, 'releases/0.20.guide.txt')).replace(/\n$/, '');
const as020 = t => t.split('\n').map((l, i) => l.startsWith('<script') ? engineLine('0.20') : i === 3 ? GUIDE_020 : l).join('\n');
// The rail line as 0.20 wrote it: its builder's data in a data block after the builder, which the
// builder read as lib.data, and no object sheet Data.
const rail020 = () => {
  const t = read(RAIL), json = /\n<metadata class="ss-object" data-name="Data" data-format="json" data-readonly="on"><!\[CDATA\[\n([\s\S]*?)\n\]\]><\/metadata>\n/.exec(t)[1];
  return as020(t.replace(/\n<metadata class="ss-object" data-name="Data"[\s\S]*?\n\]\]><\/metadata>/, '').replace('<metadata class="ss-builder" data-reads="Data">', '<metadata class="ss-builder">')
    .replace(/(\n<metadata class="ss-builder">[\s\S]*?\n\]\]><\/metadata>)/, (m, b) => `${b}\n<metadata class="ss-data"><![CDATA[\n${json}\n]]></metadata>`)
    .replace(/\n<view id="Data"[^\n]*/, '').replace(/\n<svg class="ss-sheet" data-name="Data"[\s\S]*?\n<\/svg>/, ''));
};
// The budget without its page, its picture fitted to the sheet, as in files written before 0.7.
const FITTED = path.join(tmp, 'fitted.sheet.svg');
fs.copyFileSync(EXAMPLE, FITTED);
edit(FITTED, / data-page="\d+x\d+"/, '');
cli('recalc', FITTED);
// The same, as 0.19 wrote it: a file of one sheet, drawn at its root, with no guide.
const FITTED19 = path.join(tmp, 'fitted-0.19.sheet.svg');
fs.copyFileSync(FITTED, FITTED19);
asOld(FITTED19);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// The pantry with a count on Tins changed by hand, so that Tins differs from what the builder makes.
const DRIFT = path.join(tmp, 'drift.sheet.svg');
fs.copyFileSync(PANTRY, DRIFT);
edit(DRIFT, /(<text id="Tins\.B2"[^>]*>)8</, '$19<');
cli('recalc', DRIFT);
// A sheet's text without its base style and its engine, whose code names every class the engine writes.
// Inputs that need escaping in an attribute or in JSON, and what they give.
const TRICKY = [['G4', '="a]]>b"'], ['G5', '="<script>alert(1)</script>"'], ['G6', '=1 < 2 && "x" + \'y\''], ['G7', '=`two\nlines\n\tindented`'], ['G8', "'=not a formula"], ['G9', "'a | b"]];
const TRICKY_VALUES = ['a]]>b', '<script>alert(1)</script>', 'xy', 'two\nlines\n\tindented', '=not a formula', 'a | b'];
const sheetPart = t => t.split('\n').filter(l => !l.startsWith('<script') && !l.startsWith('<style class="ss-base">')).join('\n');
const q = JSON.stringify;
let failed = 0, passed = 0;
const ok = (name, cond, detail = '') => {
  console.log(`${cond ? 'ok  ' : 'FAIL'}  ${name}${cond || !detail ? '' : '\n      ' + String(detail).trim().replace(/\n/g, '\n      ')}`);
  if (cond) passed++; else failed++;
};
// Lines added or removed between two versions of a file, as a diff would show them.
const changed = (a, b) => {
  const x = new Set(a.split('\n')), y = new Set(b.split('\n'));
  return [...[...x].filter(l => !y.has(l)), ...[...y].filter(l => !x.has(l))];
};
const waitFile = async f => { for (let i = 0; i < 50 && !fs.existsSync(f); i++) await sleep(100); await sleep(100); return fs.existsSync(f); };

// ---- the static view: pixels read from a screenshot --------------------------------------------------

function pixels(png) {
  let i = 8, w = 0, h = 0, bpp = 0;
  const idat = [];
  while (i < png.length) {
    const n = png.readUInt32BE(i), type = png.toString('ascii', i + 4, i + 8), data = png.subarray(i + 8, i + 8 + n);
    if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); bpp = data[8] !== 8 ? 0 : data[9] === 6 ? 4 : data[9] === 2 ? 3 : 0; }
    else if (type === 'IDAT') idat.push(data);
    i += 12 + n;
  }
  if (!bpp) throw new Error('the screenshot is not 8-bit RGB or RGBA');
  const raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * bpp, out = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[y * stride + x - bpp] : 0, b = y ? out[(y - 1) * stride + x] : 0, c = x >= bpp && y ? out[(y - 1) * stride + x - bpp] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      out[y * stride + x] = (raw[y * (stride + 1) + 1 + x] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f]) & 255;
    }
  }
  return (x, y) => [0, 1, 2].map(k => out[y * stride + x * bpp + k]);
}
// Points of the budget's static view, which has the default image view: no headings, so the
// picture starts 1 px above and left of A1, and the grid. If the script had run, the toolbar would
// push the whole grid 32 px down and most of these would miss.
const POINTS = [
  ['frame line above row 1', 269, 0, '#d5d9de'], ['frame line left of column A', 0, 100, '#d5d9de'],
  ['grid line under row 1', 269, 22, '#d5d9de'], ['grid line right of column A', 200, 129, '#d5d9de'],
  ['header fill in C3', 269, 47, '#ddebf7'], ['header bottom border', 269, 66, '#1f2328'], ['subtotal top border', 269, 176, '#1f2328'],
  ['total fill in C12', 269, 254, '#fff2cc'], ['total top border', 269, 242, '#1f2328'], ['total bottom border', 269, 264, '#1f2328'],
  ['empty cell E11', 549, 229, '#ffffff'],
];
// The loan's static view shows the headings and no grid. Its header's bottom border is heavy, 2 px:
// rows 174 and 175, with the header's fill above them and an empty row below.
const LOAN_POINTS = [
  ['header corner', 5, 5, '#f0f2f5'], ['column letter band', 250, 3, '#f0f2f5'], ['row number band', 4, 300, '#f0f2f5'],
  ['header fill in C7', 300, 165, '#ddebf7'], ['header fill, just above its heavy bottom border', 300, 173, '#ddebf7'],
  ['heavy header bottom border, upper pixel', 300, 174, '#1f2328'], ['heavy header bottom border, lower pixel', 300, 175, '#1f2328'],
  ['row 8, just below the heavy border', 300, 176, '#ffffff'], ['total top border', 300, 461, '#1f2328'],
  ['no row line under row 9', 300, 219, '#ffffff'], ['no column line left of C8', 293, 187, '#ffffff'],
];
const hex = rgb => '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('');
function misses(png, points = POINTS) {
  const px = pixels(png);
  return points.filter(([, x, y, want]) => px(x, y).some((v, k) => Math.abs(v - parseInt(want.slice(1 + 2 * k, 3 + 2 * k), 16)) > 24))
    .map(([name, x, y, want]) => `${name} (${x},${y}) is ${hex(px(x, y))}, want ${want}`);
}
const RAW_CSP = "default-src 'none'; style-src 'unsafe-inline'; sandbox";   // raw.githubusercontent.com's
const svgBytes = fs.readFileSync(EXAMPLE), loanBytes = fs.readFileSync(path.join(HERE, 'examples/loan-schedule.sheet.svg'));
const IMG_HTML = '<!doctype html><body style="margin:0"><img src="fig.svg" width="585" height="265"></body>';
const rawSvg = body => ({ body, type: 'image/svg+xml', headers: { 'Content-Security-Policy': RAW_CSP, 'X-Content-Type-Options': 'nosniff' } });
// The sheet of text cut off, which the cut-off tests write before the Firefox tests read it.
const cutFile = path.join(tmp, 'cut.svg');
// The conversions example through <img>: the plain file, then each sheet by its view, two to a row,
// on a magenta page so that transparent padding shows. Every image should be the page's 320 x 150.
const VIEWS = [['plain', 'conv.svg', 0, 0], ['#Length', 'conv.svg#Length', 320, 0], ['#Weight', 'conv.svg#Weight', 0, 160], ['#Temperature', 'conv.svg#Temperature', 320, 160]];
const VIEWS_HTML = '<!doctype html><body style="margin:0;background:#ff00ff">' +
  VIEWS.map(([, src, x, y]) => `<img src="${src}" style="position:absolute;left:${x}px;top:${y}px">`).join('') + '</body>';
// In each: the header's fill past its text, a body cell, and the padding right of the table and below it. Weight
// has 3 rows of values and the others 5, so a point in the sixth row is padding only in Weight.
const VIEW_POINTS = VIEWS.flatMap(([name, , x, y]) => [[`${name}: header fill`, x + 95, y + 8, '#ddebf7'], [`${name}: a body cell`, x + 120, y + 35, '#ffffff'],
  [`${name}: padding right of the table`, x + 315, y + 60, '#ff00ff'], [`${name}: padding below the table`, x + 150, y + 146, '#ff00ff'],
  [`${name}: row 6`, x + 110, y + 120, name === '#Weight' ? '#ff00ff' : '#ffffff']]);
// The plain file shows the first sheet, Length, exactly as #Length does; Weight and Temperature differ.
function viewRegions(png) {
  const px = pixels(png), region = (x0, y0) => { const out = []; for (let y = y0; y < y0 + 150; y++) for (let x = x0; x < x0 + 320; x++) out.push(px(x, y).join()); return out.join(';'); };
  const [plain, length, weight, temperature] = VIEWS.map(([, , x, y]) => region(x, y));
  return [...(plain === length ? [] : ['the plain file does not look as #Length does']), ...(weight !== length ? [] : ['#Weight looks as #Length does']),
          ...(temperature !== length ? [] : ['#Temperature looks as #Length does'])];
}
// The monthly sales example's charts through <img>, each by its view. The points are read from the
// file: the middle of the first column of each series and of the first marker of each line, in its
// series' colour, and the page's white above the plot. An image's pixel is the page's point less
// (31, 21), where the page starts without headings.
const CHART_HTML = name => `<!doctype html><body style="margin:0;background:#ff00ff"><img src="sales.svg#${name}"></body>`;
const COLOURS = ['#257de0', '#f47230', '#00b894'];
function chartPoints(name) {
  const page = read(SALES).split(`<svg class="ss-sheet" data-name="${name}"`)[1].split('\n</svg>')[0], at = (x, y) => [Math.round(x) - 31, Math.round(y) - 21];
  const pts = [[`#${name}: the page's white above the plot`, 8, 8, '#ffffff']];
  for (let j = 0; j < 3; j++) {
    const bar = new RegExp(`<path class="ss-s${j + 1} ss-bar" d="M([\\d.]+) ([\\d.]+)V([\\d.]+)`).exec(page), dot = new RegExp(`<path class="ss-s${j + 1} ss-mk" d="M([\\d.]+) ([\\d.]+)a`).exec(page);
    if (bar) pts.push([`#${name}: the first column of series ${j + 1}`, ...at(+bar[1] + 4, (+bar[2] + +bar[3]) / 2), COLOURS[j]]);
    if (dot) pts.push([`#${name}: the first marker of series ${j + 1}`, ...at(+dot[1] + 4, +dot[2]), COLOURS[j]]);
  }
  return pts;
}
const CHANNEL_POINTS = chartPoints('Channels'), TREND_POINTS = chartPoints('Trend');
const DRIFT_HTML = '<!doctype html><body style="margin:0;background:#ff00ff"><img src="drift.svg#Tins" style="position:absolute;left:0;top:0"><img src="drift.svg#Baking" style="position:absolute;left:0;top:190px"></body>';
const DRIFT_POINTS = [['#Tins, which differs from its builder: the notice\'s white label over the header', 385, 12, '#ffffff'],
  ['#Tins: the header\'s fill left of the notice', 100, 12, '#ddebf7'], ['#Baking, in sync: no notice, the header\'s fill', 385, 202, '#ddebf7']];
const IMG_SIZES = `[...document.images].map(i => i.getBoundingClientRect().width + 'x' + i.getBoundingClientRect().height).join()`;
// The first sheet of a file of 801 x 440 pages that spans three, through <img>: each page by its
// view, drawn alone, and the same part of the sheet drawn as one picture of all three pages, each on
// a magenta page; and the three as a markdown stack, under the rules GitHub's stylesheet has for
// images. plan is the savings plan's Plan, and exp the grouped expenses' Expenses.
const PAGED = { plan: [PLAN, 'Plan'], exp: [GROUPS, 'Expenses'] };
const wholeOf = key => read(PAGED[key][0]).replace(' width="801" height="440" viewBox="31 21 801 440">', ' width="801" height="1320" viewBox="31 21 801 1320">');
const viewOf = (key, k) => `${key}.svg#${PAGED[key][1]}${k > 1 ? '.' + k : ''}`;
const planPage = (key, k, whole) => '<!doctype html><body style="margin:0;background:#ff00ff">' + (whole
  ? `<div style="width:801px;height:440px;overflow:hidden"><img src="${key}-whole.svg" style="display:block;margin-top:-${(k - 1) * 440}px"></div>`
  : `<img src="${viewOf(key, k)}" style="display:block">`) + '</body>';
const stackHtml = key => '<!doctype html><style>body{margin:0;background:#ff00ff}p{margin:0 0 16px}img{max-width:100%;box-sizing:content-box}img[align=left]{padding-right:20px}</style>\n' +
  [1, 2, 3].map(k => `<p><a href="#"><img align="left" src="${viewOf(key, k)}" alt="page ${k} of 3"></a></p>`).join('\n') + '\n<br clear="all">\n<p id="after">After the stack.</p>';
// The sizes of the stack's images, the gaps between them, and how far below the stack the text after it starts.
const STACK_GEOMETRY = `(() => { const r = e => e.getBoundingClientRect(), im = [...document.images];
  return [im.map(i => i.width + 'x' + i.height).join(), im.slice(1).map((i, k) => r(i).top - r(im[k]).bottom).join(), r(document.getElementById('after')).top >= r(im[2]).bottom]; })()`;
// How many pixels of a page differ between two screenshots, each with the page at the top left.
function pageDiff(a, b) {
  const p = pixels(a), q = pixels(b);
  let n = 0;
  for (let y = 0; y < 440; y++) for (let x = 0; x < 801; x++) if (p(x, y).some((v, k) => Math.abs(v - q(x, y)[k]) > 24)) n++;
  return n;
}
const planResponse = url => {
  let m;
  if ((m = /\/(plan|exp)\.svg(#.*)?$/.exec(url))) return rawSvg(fs.readFileSync(PAGED[m[1]][0]));
  if ((m = /\/(plan|exp)-whole\.svg$/.exec(url))) return rawSvg(wholeOf(m[1]));
  if ((m = /\/(plan|exp)-stack\.html$/.exec(url))) return { body: stackHtml(m[1]), type: 'text/html' };
  if ((m = /\/(plan|exp)-(page|part)-([123])\.html$/.exec(url))) return { body: planPage(m[1], +m[3], m[2] === 'part'), type: 'text/html' };
  return null;
};
// Each page of Plan against the same part of the one picture, and the stack's geometry, in a browser
// that loads base + a path and returns a screenshot of its viewport.
async function planPages(load, shot, evalIn) {
  const found = [];
  for (const key of Object.keys(PAGED)) {
    for (const k of [1, 2, 3]) {
      await load(`${key}-page-${k}.html`);
      const a = await shot(), size = await evalIn('document.images[0].width + "x" + document.images[0].height');
      await load(`${key}-part-${k}.html`);
      const n = pageDiff(a, await shot());
      if (size !== '801x440') found.push(`${key}, page ${k} is ${size}`);
      if (n) found.push(`${key}, page ${k}: ${n} pixels differ from that part of the one picture`);
    }
    await load(`${key}-stack.html`);
    const [sizes, gaps, below] = await evalIn(STACK_GEOMETRY);
    if (sizes !== '801x440,801x440,801x440' || gaps !== '0,0' || !below) found.push(`${key}, the stack: sizes ${sizes}, gaps ${gaps}, text ${below ? 'below' : 'beside'} it`);
  }
  return found;
}
// The figures through <img>: the wash cycle, and the camping kit's Packing and Kit, each by its view
// at its file's page size. A box of the wash cycle is filled #ddebf7 during its step, and #f6f8fa
// otherwise; litBoxes reads which are lit in a screenshot of the cycle at the top left.
const FIGURES_HTML = '<!doctype html><body style="margin:0;background:#ff00ff"><img src="wash.svg#Cycle" style="position:absolute;left:0;top:0">' +
  '<img src="kit.svg#Packing" style="position:absolute;left:0;top:240px"><img src="kit.svg#Kit" style="position:absolute;left:400px;top:240px"></body>';
const FIGURE_SIZES = '560x210,328x440,328x440';
const litBoxes = (png, dx = 0, dy = 0) => {
  const px = pixels(png), far = (rgb, want) => rgb.reduce((a, v, k) => a + Math.abs(v - parseInt(want.slice(1 + 2 * k, 3 + 2 * k), 16)), 0);
  return [0, 1, 2, 3].filter(k => far(px(28 + 140 * k + dx, 28 + dy), '#ddebf7') < far(px(28 + 140 * k + dx, 28 + dy), '#f6f8fa'));
};
// The loop plays: step 1's box is lit 1.5 s in, and step 2's 4.5 s in. Returns what is wrong.
async function washPlays(load, shot) {
  await load();
  await sleep(1500);
  const a = litBoxes(await shot());
  await sleep(3000);
  const b = litBoxes(await shot());
  return [...(same(a, [0]) ? [] : [`1.5 s in, boxes ${a.join()} are lit, want 0`]), ...(same(b, [1]) ? [] : [`4.5 s in, boxes ${b.join()} are lit, want 1`])];
}
// The wash cycle opened as GitHub's Raw view opens it: pause in step 2 holds it, the name of step 4
// holds that step, and play goes on from it and wraps round to step 1. The button is at (34, 186) and
// step k's name at (85 + 130k, 146), from the top left of the figure's frame, which origin gives on
// the screen once the file is loaded: at (0, 0) in the Raw view. Returns what is wrong.
async function washControls(load, shot, click, origin = async () => [0, 0]) {
  await load();
  const [dx, dy] = await origin(), found = [], press = (x, y) => click(x + dx, y + dy);
  const expect = async (want, label) => { const got = litBoxes(await shot(), dx, dy); if (!same(got, want)) found.push(`${label}: boxes ${got.join()} are lit, want ${want.join()}`); };
  await sleep(4500);
  await expect([1], 'step 2 plays');
  await press(34, 186);
  await sleep(3500);
  await expect([1], 'pause holds step 2 a step later');
  await press(475, 146);
  await sleep(800);
  await expect([3], 'the name of step 4 holds it');
  await press(34, 186);
  await sleep(1500);
  await expect([3], 'play goes on from step 4');
  await sleep(3000);
  await expect([0], 'the loop wraps round to step 1');
  return found;
}
// The sheets' tabs when they don't all fit. The conversions example's three tabs fit; + then inserts
// sheets after the one shown until they don't, which a new sheet's default page, 801 px wide, puts
// at about ten, and on until the strip is more than two of its half widths too short. ▸ moves it on by
// half its width at a time, to the end, where it is off, and ◂ back to the start; the tab of the sheet
// shown, + and the tab at each end are in view in turn. ev runs an expression in the page, and click
// clicks the centre of what a selector picks. Returns what is wrong, and how many sheets were inserted.
const TAB_STATE = `(() => {
  const s = document.querySelector('.strip'), r = s.getBoundingClientRect(), row = document.querySelector('.tabs').getBoundingClientRect();
  const inside = (t, b) => t.left >= b.left - 0.5 && t.right <= b.right + 0.5;
  return JSON.stringify({ pagers: [...document.querySelectorAll('.pager')].map(b => getComputedStyle(b).display === 'none' ? 'hidden' : b.disabled ? 'off' : 'on').join(),
    left: s.scrollLeft, half: Math.round(s.clientWidth / 2), end: s.scrollWidth - s.clientWidth, on: document.querySelector('.tab.on').textContent,
    seen: [...s.querySelectorAll('.tab')].filter(t => inside(t.getBoundingClientRect(), r)).map(t => t.textContent).join(),
    add: inside(document.querySelector('.tab.add').getBoundingClientRect(), row) });
})()`;
async function tabPaging(ev, click, idle) {
  const found = [], state = async () => JSON.parse(await ev(TAB_STATE)), want = (good, label, s) => { if (!good) found.push(`${label}: ${JSON.stringify(s)}`); };
  let s = await state();
  want(s.pagers === 'hidden,hidden' && s.on === 'Length' && s.seen === 'Length,Weight,Temperature' && s.add, 'three tabs fit, with no page buttons', s);
  let n = 0;
  while (n < 40 && (s.pagers === 'hidden,hidden' || s.end <= 2 * s.half)) {
    await click('.tab.add');
    await idle();
    n++;
    s = await state();
    want(s.on === 'Sheet' + n && s.seen.split(',').includes('Sheet' + n) && s.add, `after ${n} inserts the tab of Sheet${n}, the sheet shown, and + are in view`, s);
  }
  want(n > 3 && s.pagers !== 'hidden,hidden', `after ${n} inserts the page buttons show`, s);
  const page = async (sel, at, label) => {
    for (let i = 0; i < 20 && s.pagers !== 'hidden,hidden' && !s.pagers.split(',')[sel === '.pager' ? 0 : 1].includes('off'); i++) {
      const was = s.left;
      await click(sel);
      s = await state();
      want(Math.abs(s.left - at(was)) <= 1, `${label} from ${was} by half the strip's width`, s);
    }
  };
  await page('.pager + .pager', was => Math.min(s.end, was + s.half), '▸ moves on');
  want(Math.abs(s.left - s.end) <= 1 && s.pagers === 'on,off' && s.seen.endsWith(',Weight,Temperature') && s.add, 'at the end ▸ is off, and Temperature\'s tab and + are in view', s);
  await page('.pager', was => Math.max(0, was - s.half), '◂ moves back');
  want(s.left === 0 && s.pagers === 'off,on' && s.seen.startsWith('Length,Sheet1,') && s.add, 'at the start ◂ is off, and Length\'s tab and + are in view', s);
  await page('.pager + .pager', was => Math.min(s.end, was + s.half), '▸ moves on again');
  await click('[data-sheet=Temperature]');
  await idle();
  s = await state();
  want(s.on === 'Temperature', 'a click on Temperature\'s tab shows it', s);
  return { found, n };
}
// The two boxes that would scroll inside a foreignObject, which WebKit draws in the wrong place or
// not at all, never scroll. In a window 900 x 260, the pantry with Tins changed by hand opens with its
// dialog drawn from its box's top edge, 48 px down, and the box runs on below the window, which
// scrolls to its foot. In the blank sheet, an input of 15 lines fills the expanded bar's 10 lines
// with text, the wheel moves it 3 lines on, and Ctrl+End shows its end. drv gives goto, ev, shot,
// click, wheel(x, y, deltaY) and ctrlEnd. Returns what is wrong.
async function scrollBoxes(drv, drift, blank) {
  const found = [], want = (good, label, got) => { if (!good) found.push(`${label}: ${JSON.stringify(got)}`); };
  const white = ([r, g, b]) => r > 250 && g > 250 && b > 250, rect = sel => drv.ev(`JSON.stringify((b => { const r = b.getBoundingClientRect(); ` +
    `return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), scrollTop: b.scrollTop, end: b.scrollHeight - b.clientHeight, inner: innerHeight }; })(document.querySelector('${sel}')))`).then(JSON.parse);
  await drv.goto(drift);
  await drv.ev('SvgSheet.ready.then(() => 1)');
  await sleep(300);
  let b = await rect('.dlg .box'), px = pixels(await drv.shot());
  const x = b.left + 40;
  want(b.end <= 1 && b.top === 48 && b.bottom > b.inner && !white(px(x, 44)) && white(px(x, 52)), 'the dialog is drawn from its box\'s top edge, 48 px down, and runs on below the window', b);
  await drv.ev('(scrollTo(0, 10000), 1)');
  await sleep(200);
  b = await rect('.dlg .box');
  px = pixels(await drv.shot());
  want(b.bottom <= b.inner && white(px(x, b.bottom - 6)) && !white(px(x, b.bottom + 4)), 'the window scrolls to the dialog\'s foot', b);
  await drv.goto(blank);
  await drv.ev('SvgSheet.ready.then(() => 1)');
  await drv.ev(`SvgSheet.commit([['A1', ${JSON.stringify(Array.from({ length: 15 }, (_, i) => 'line ' + (i + 1)).join('\n'))}]]).then(() => 1)`);
  await drv.click('.xb');
  await sleep(200);
  // Text in the bar's input: dark pixels in its first 60 px.
  const inked = async f => { const p = pixels(await drv.shot()); for (let y = f.top + 4; y < f.bottom - 4; y += 2) for (let x = f.left + 4; x < f.left + 60; x++) if (p(x, y)[0] < 120) return true; return false; };
  let f = await rect('.f');
  want(f.bottom - f.top > 190 && f.end > 0 && f.scrollTop === 0 && await inked(f), 'the expanded bar shows the first 10 of 15 lines', f);
  await drv.wheel(Math.round((f.left + f.right) / 2), Math.round((f.top + f.bottom) / 2), 60);
  await sleep(200);
  f = await rect('.f');
  want(f.scrollTop === 60 && await inked(f), 'the wheel moves the bar\'s input 3 lines on, and it still shows', f);
  await drv.click('.f');
  await drv.ctrlEnd();
  await sleep(200);
  f = await rect('.f');
  want(f.scrollTop >= f.end - 10 && await inked(f), 'Ctrl+End in the bar shows the input\'s last line', f);
  return found;
}
// Where a figure's frame starts on the screen, in a page where ev runs an expression: the origin
// of its drawing's <g>, which has no transform. The frame's own measures differ: Chrome gives it
// the bounding box of what it draws, and Firefox a screen transform without its x and y.
const FIG_ORIGIN = ev => async () => ev(`(m => [Math.round(m.e), Math.round(m.f)])(document.querySelector('svg.ss-fig > g').getScreenCTM())`);
// The bar's room, in a browser that d drives as objectBoxes's driver does, with dblclick and enter,
// and size, which sets the window's size. However few columns the sheet has, the editor is as wide
// as the window at least, less its scrollbar, with no scrollbar across; the formula box keeps
// 200 px; the status line is cut off to make room, with the whole message as its tooltip; and the
// formula box, while it holds an edit, takes the status line's room, drawn there. The file never
// takes the editor's width. Each check that fails adds a line to what it returns.
async function barRoom(d, cafe, plan) {
  const found = [], expect = (what, good, got) => { if (!good) found.push(`${what}: ${JSON.stringify(got)}`); };
  const m = async () => JSON.parse(await d.ev(`JSON.stringify((() => { const r = s => document.querySelector(s).getBoundingClientRect(), st = document.querySelector('.st'), f = r('.f');
    return { root: +document.documentElement.getAttribute('width'), room: document.documentElement.clientWidth, across: document.scrollingElement.scrollWidth, f: Math.round(f.width), right: Math.round(f.right),
      mid: Math.round(f.top + f.height / 2), st: getComputedStyle(st).display, stW: Math.round(r('.st').width), cut: st.scrollWidth > st.clientWidth, title: st.title, text: st.textContent }; })())`));
  const same = async f => (await d.ev('SvgSheet.text()')) === fs.readFileSync(f, 'utf8');
  await d.size(1280, 500);
  await d.goto(cafe);
  const a = await m();
  expect('in a window 1280 px wide, the café\'s Summary of 2 columns spans the window, with no scrollbar across, and the formula box has the room the status line leaves',
    a.root === a.room && a.root >= 1265 && a.across <= a.room && a.f >= 600 && a.st !== 'none' && a.text.startsWith('svg-sheet ') && a.title === a.text, a);
  expect('the file keeps its own width', await same(cafe), 'SvgSheet.text() differs from the file');
  // A character too: headless Firefox, like a window that isn't active, focuses the box without
  // a focus event, and the box takes over the edit at its first key. Escape takes it back.
  await d.click('.f');
  await d.type('x');
  const b = await m(), px = pixels(await d.shot());
  expect('the formula box, editing, takes the status line\'s room, and its blue border is drawn at its right edge',
    b.st === 'none' && b.f >= a.f + a.stW && near(px(b.right - 1, b.mid), [9, 105, 218], 40), { ...b, pixel: px(b.right - 1, b.mid) });
  await d.escape();
  const c = await m();
  expect('Escape ends the edit, giving the focus back to the grid and the status line its place', c.st !== 'none' && c.f === a.f, c);
  await d.goto(plan);
  const p = await m();
  await d.ev(`SvgSheet.sheet('Summary')`);
  const q = await m();
  expect('the savings plan, taller than the window, spans the room its scrollbar leaves, with no scrollbar across; its short Summary spans the window again',
    p.root === p.room && p.across <= p.room && q.root === q.room && q.across <= q.room, [p, q]);
  await d.size(420, 600);
  await d.goto(cafe);
  const n = await m();
  await d.dblclick('[data-sheet=Summary]');
  await d.type('1x');
  await d.enter();
  await d.idle();
  const l = await m();
  expect('in a window 420 px wide, the editor is 480 px wide, and the formula box keeps 200 px when a long message cuts the status line off, which has the whole message as its tooltip',
    n.root === 480 && n.f === 200 && l.f === 200 && l.text.startsWith('not renamed: a sheet\'s name is a letter') && l.cut && l.title === l.text, [n, l]);
  expect('the file is unchanged', await same(cafe), 'SvgSheet.text() differs from the file');
  return found;
}
// Clicks and drags with the window scrolled, in a browser that d drives: goto opens a file, ev runs
// an expression, size sets the window's size, and click and drag take points in the window. The
// savings plan, 836 x 1403 in a window 600 x 360, scrolls both ways. Each point is found with the
// window at its top, by CENTRE, and moved by the scroll, so that the check doesn't map it as the
// engine does: Firefox's getScreenCTM leaves the scroll out, and the engine's once did too. Each
// check that fails adds a line to what it returns.
async function scrolledClicks(d, plan) {
  const found = [], expect = (what, good, got) => { if (!good) found.push(`${what}: ${JSON.stringify(got)}`); };
  await d.size(600, 360);
  await d.goto(plan);
  const at = what => d.ev(`${CENTRE}(${q(what)})`);
  const top = { b30: await at('B30'), c33: await at('C33'), edge: await at('edge:D') };
  const scroll = async (x, y) => JSON.parse(await d.ev(`(scrollTo(${x}, ${y}), JSON.stringify([scrollX, scrollY]))`));
  const moved = (p, [x, y]) => [p[0] - x, p[1] - y];
  const now = async p => JSON.parse(await d.ev(`JSON.stringify((() => { const r = document.querySelector('#ss-ui .sel').getBoundingClientRect();
    return { sel: SvgSheet.selection(), under: r.left <= ${p[0]} && ${p[0]} <= r.right && r.top <= ${p[1]} && ${p[1]} <= r.bottom }; })())`));
  const down = await scroll(0, 500);
  const p = moved(top.b30, down);
  await d.click(p);
  const a = await now(p);
  expect('scrolled 500 px down, a click on B30 selects B30, and its box is drawn under the pointer',
    down[1] === 500 && same(a.sel, { r: 30, c: 1, r2: 30, c2: 1 }) && a.under, { down, p, ...a });
  await d.drag(p, moved(top.c33, down));
  const b = await now(moved(top.c33, down));
  expect('scrolled, a drag from B30 to C33 selects B30:C33', same(b.sel, { r: 30, c: 1, r2: 33, c2: 2 }) && b.under, b);
  const across = await scroll(200, 0), w = () => d.ev(`+document.getElementById('col-D').getAttribute('width')`), was = await w();
  const e = moved(top.edge, across);
  await d.drag(e, [e[0] + 20, e[1]]);
  const wide = await w();
  expect('scrolled 200 px across, dragging the right edge of D\'s letter 20 px widens D by 20 px', across[0] === 200 && wide === was + 20, { across, was, wide });
  return found;
}
// Whether a pixel is within tol of a colour, in each channel.
const near = (p, c, tol) => p.every((v, i) => Math.abs(v - c[i]) <= tol);
// The editor's box for an object sheet, in a browser that d drives: goto opens a file, ev runs an
// expression, click takes a cell, a selector or menu:Item, as CENTRE does, type types into what has the
// focus, and escape, undo (Ctrl+Z), shot and wheel do what they say. Each check that fails adds a line
// to what it returns. The window is 900 x 400, so the menus fit in it.
async function objectBoxes(d, cafe, fig) {
  const found = [], want = (good, label, got) => { if (!good) found.push(`${label}: ${JSON.stringify(got)}`); };
  const ev = d.ev, box = () => ev(`document.querySelector('.obj').value`), name = () => ev('SvgSheet.model.name'), st = () => ev(`document.querySelector('.st').textContent`);
  const shown = () => ev(`document.querySelector('.obj').closest('foreignObject').getAttribute('visibility')`), focused = () => ev(`document.activeElement === document.querySelector('.obj')`);
  const tabs = () => ev(`[...document.querySelectorAll('.tab[data-sheet]')].map(b => b.textContent).join()`);
  const select = async (from, n = from.length) => { await d.click('.obj'); await ev(`(t => { const i = t.value.indexOf(${q(from)}); t.setSelectionRange(i, i + ${n}); return 1; })(document.querySelector('.obj'))`); };
  const tab = async n => { await d.click(`.tab[data-sheet="${n}"]`); await sleep(50); await d.idle(); };
  const menu = async (...names) => { await d.click('.mb'); for (const x of names) await d.click('menu:' + x); await sleep(50); await d.idle(); };
  const json = /\n<metadata class="ss-object" data-name="Cafe" data-format="json"><!\[CDATA\[\n([\s\S]*?)\n\]\]><\/metadata>\n/.exec(read(cafe))[1];
  await d.goto(cafe);
  want(await shown() === 'hidden', 'on Summary, the box is hidden', await shown());
  await tab('Cafe');
  let got = [await name(), await shown(), await focused(), await box() === json, await ev(`document.querySelector('.obj').readOnly`)];
  want(same(got, ['Cafe', 'visible', true, true, false]), 'a click on the tab of Cafe shows its JSON as typed, in a box that has the focus and takes typing', got);
  // The box draws its text: dark pixels in its first lines. With the same JSON on more lines than fit,
  // the wheel moves the text on, and it is still drawn; Escape puts back the text as it was.
  const r = JSON.parse(await ev(`JSON.stringify((b => { const r = b.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); })(document.querySelector('.obj')))`));
  const inked = async () => { const px = pixels(await d.shot()); let n = 0; for (let y = r[1] + 2; y < r[1] + 80; y++) for (let x = r[0] + 2; x < r[0] + 300; x++) if (px(x, y)[0] < 120) n++; return n; };
  const before = await inked();
  await ev(`(t => { t.value = JSON.stringify(JSON.parse(t.value), null, 2); return 1; })(document.querySelector('.obj'))`);
  await d.wheel(r[0] + 100, r[1] + 50, 60);
  await sleep(200);
  got = [before, await ev(`document.querySelector('.obj').scrollTop`), await inked()];
  await d.escape();
  got.push(await box() === json);
  want(r[2] - r[0] === 900 && r[3] === 400 && got[0] > 100 && got[1] === 60 && got[2] > 100 && got[3], 'the box fills the window under the bar and draws its text, and the wheel moves the text 3 lines on, still drawn', [r, ...got]);
  // JSON that isn't valid: leaving and saving are refused, and Escape puts the text back.
  await select('{', 0);
  await d.type('x');
  await tab('Summary');
  const why = await st();
  await menu('File', 'Download a copy');
  got = [await name(), /JSON|token|unexpected/i.test(why), await st() === why];
  want(same(got, ['Cafe', true, true]), 'with JSON that isn\'t valid, a click on another tab and Download a copy are refused, and the status line says why', [...got, why]);
  await d.escape();
  want(await box() === json, 'Escape puts the JSON back as it was', (await box()).slice(0, 20));
  // A valid edit takes effect on leaving the sheet; Ctrl+Z on Summary goes back to Cafe, as it was.
  await select('Harbour');
  await d.type('Quay');
  await tab('Summary');
  got = [await name(), await ev(`document.getElementById('A1').textContent`)];
  await d.undo();
  await d.idle();
  got.push(await name(), await box() === json);
  want(same(got, ['Summary', 'Quay Café', 'Cafe', true]), 'an edit takes effect when the tab of Summary is clicked, and its formulas read it; Ctrl+Z there shows Cafe again, with its JSON as it was', got);
  // A key twice in one object is refused, as JSON that isn't valid is.
  await select('"name"', 0);
  await d.type('"name": "x", ');
  await tab('Summary');
  got = [await name(), await st()];
  want(same(got, ['Cafe', 'The key "name" is twice in one object']), 'a key twice in one object is refused, and the status line names it', got);
  await d.escape();
  // Insert > Object sheet, and what the menus offer an object sheet.
  await menu('Insert', 'Object sheet');
  got = [await name(), await box(), await focused(), await tabs(), (await ev('SvgSheet.text()')).includes('\n<metadata class="ss-object" data-name="Object1" data-format="json"><![CDATA[\n{}\n]]></metadata>\n')];
  want(same(got, ['Object1', '{}', true, 'Summary,Cafe,Object1', true]), 'Insert > Object sheet adds Object1 after Cafe, holding {}, with the focus in its box, and the file gets its block', got);
  await d.click('.mb');
  await d.click('menu:File');
  const csv = await ev(`[...document.querySelectorAll('.menu button')].find(b => b.textContent === 'Export CSV').disabled`);
  await d.click('menu:Format');
  const cap = await ev(`document.querySelector('.menu .cap')?.textContent ?? null`);
  await d.escape();
  want(csv === true && cap === 'An object sheet has no cells', 'on an object sheet, Export CSV is off, and Format says the sheet has no cells', [csv, cap]);
  // Renaming Cafe renames the paths that read it, and deleting it turns them into REF_ERROR, which shows #REF.
  await tab('Cafe');
  await menu('Sheet', 'Rename sheet…');
  await d.type('Shop');
  await d.enter();
  await d.idle();
  await tab('Summary');
  got = [await ev('SvgSheet.model.cells.A1.input'), await ev(`document.getElementById('A1').textContent`)];
  await tab('Shop');
  await menu('Sheet', 'Delete sheet');
  await tab('Summary');
  got.push(await ev('SvgSheet.model.cells.A1.input'), await ev(`document.getElementById('A1').textContent`));
  want(same(got, ['=Shop.name', 'Harbour Café', '=REF_ERROR.name', '#REF']), 'renaming Cafe renames the paths that read it, and deleting it makes them show #REF', got);
  // A figure drawn from Cafe is drawn again when an edit to Cafe takes effect: its first bar, for 40
  // coffee beans, is 8 px long, and 16 px for 80.
  await d.goto(fig);
  const bar = () => ev(`document.querySelector('svg.ss-fig > g > rect')?.getAttribute('width') ?? null`);
  await tab('Bars');
  got = [await bar()];
  await tab('Cafe');
  await select('"qty": 40');
  await d.type('"qty": 80');
  await tab('Bars');
  got.push(await bar());
  want(same(got, ['8', '16']), 'a figure drawn from Cafe is drawn again when an edit to Cafe takes effect', got);
  return found;
}
// The builder's data in the editor: items, whose builder reads the object sheet Data and gives a
// validator; locked, whose builder gives none; and the rail line, whose Data is read-only.
async function dataBoxes(d, items, locked, rail) {
  const found = [], want = (good, label, got) => { if (!good) found.push(`${label}: ${JSON.stringify(got)}`); };
  const ev = d.ev, box = () => ev(`document.querySelector('.obj').value`), name = () => ev('SvgSheet.model.name'), st = () => ev(`document.querySelector('.st').textContent`);
  const tabs = () => ev(`[...document.querySelectorAll('.tab[data-sheet]')].map(b => b.textContent + (b.classList.contains('ro') ? '(ro)' : '') + (b.classList.contains('drift') ? '(drift)' : '')).join()`);
  const select = async (from, n = from.length) => { await d.click('.obj'); await ev(`(t => { const i = t.value.indexOf(${q(from)}); t.setSelectionRange(i, i + ${n}); return 1; })(document.querySelector('.obj'))`); };
  const tab = async n => { await d.click(`.tab[data-sheet="${n}"]`); await sleep(50); await d.idle(); };
  const menu = async (...names) => { await d.click('.mb'); for (const x of names) await d.click('menu:' + x); await sleep(50); await d.idle(); };
  const cell = id => ev(`document.getElementById(${q(id)})?.textContent ?? null`);
  await d.goto(items);
  await tab('Data');
  await select('"qty": 3');
  await d.type('"qty": 7');
  // Items asked for twice while the builder checks the data, as by two quick clicks on its tab: the
  // edit takes effect once, so one Ctrl+Z undoes it, and Edit > Redo redoes it. In the box, Ctrl+Y is
  // the box's own.
  await ev(`(SvgSheet.sheet('Items'), SvgSheet.sheet('Items'), 1)`);
  await ev(`new Promise(r => { const t = setInterval(() => { if (SvgSheet.model.name === 'Items') { clearInterval(t); r(1); } }, 20); })`);
  await d.idle();
  let got = [await name(), await cell('B1'), await tabs()];
  await d.undo();
  await d.idle();
  got.push(await name(), (await box()).includes('"qty": 3'));
  await menu('Edit', 'Redo');
  await tab('Items');
  got.push(await cell('B1'));
  want(same(got, ['Items', '7', 'Items,Data', 'Data', true, '7']), 'an edit to Data that its builder\'s validator takes rebuilds Items, which stays in sync, once for two clicks, so one Ctrl+Z undoes it and Edit > Redo redoes it', got);
  await tab('Data');
  await select('"qty": 7');
  await d.type('"qty": "x"');
  await tab('Items');
  got = [await name(), await st()];
  want(same(got, ['Data', 'each item has a qty, a number']), 'one that the validator refuses is refused, and the status line gives its message', got);
  await d.escape();
  await tab('Items');
  await ev(`SvgSheet.commit([['A2', 'Brushes']]).then(() => 1)`);
  await d.idle();
  await tab('Data');
  await select('"qty": 7');
  await d.type('"qty": 8');
  await tab('Items');
  got = [await cell('B1'), await cell('A2'), await tabs()];
  await d.undo();
  await d.idle();
  got.push(await name(), (await box()).includes('"qty": 7'));
  want(same(got, ['7', 'Brushes', 'Items(drift),Data', 'Data', true]), 'once Items is changed by hand, an edit to Data leaves it as it is; Ctrl+Z on Items shows Data again, as it was', got);
  await menu('Sheet', 'Delete sheet');
  got = [await tabs(), await st()];
  await menu('Sheet', 'Rename sheet…');
  await d.type('Stock');
  await d.enter();
  await d.idle();
  got.push(await tabs(), (await ev('SvgSheet.text()')).includes('\n<metadata class="ss-builder" data-reads="Stock"><![CDATA[\n'));
  want(same(got, ['Items(drift),Data', 'the builder reads Data as its data, so it stays', 'Items(drift),Stock', true]), 'Data can\'t be deleted, and renaming it renames what the builder block reads', got);
  for (const [f, label, status] of [[locked, 'whose builder gives no validator', 'Data is read-only here, since the builder that reads it gives no validate function'], [rail, 'marked read-only', null]]) {
    await d.goto(f);
    const first = await name();
    await tab('Data');
    const was = await box();
    await d.click('.obj');
    await d.type('x');
    got = [await tabs(), await ev(`document.querySelector('.obj').readOnly`), await box() === was, status === null || await st() === status];
    want(same(got, [`${first},Data(ro)`, true, true, true]), `a Data sheet ${label} is read-only, with a padlock on its tab, and typing changes nothing`, got);
  }
  return found;
}
// The café with a builder whose figure, Bars, is drawn from the object sheet Cafe and a cell of Summary:
// a bar for each item of stock, as long as its quantity over 5, and whether draw's object is frozen.
const cafeFigure = (dir, name) => {
  const f = copy(name, dir, CAFE);
  edit(f, '\n<style class="ss-base">', '\n<metadata class="ss-builder"><![CDATA[\n' +
    "return { sheets: [{ name: 'Bars', figure: { width: 300, height: 120, alt: 'Stock by item.', data: ['Cafe', 'Summary.B2'], draw: ([cafe, orders]) => {\n" +
    "  const frozen = Object.isFrozen(cafe) && Object.isFrozen(cafe.stock['CUP-8']);\n" +
    "  return Object.values(cafe.stock).map((s, i) => lib.el('rect', { x: 0, y: i * 30, width: s.qty / 5, height: 20 })).join('\\n') + '\\n' + lib.text(0, 110, frozen + ' ' + orders.values[0][0]);\n} } }] };\n" +
    ']]></metadata>\n<style class="ss-base">');
  return [f, cli('build', f)];
};
// The files dataBoxes opens, in dir: items, and locked, whose builder gives no validator.
const DATA_JS = "const cells = {};\nlib.data.items.forEach((it, i) => { cells['A' + (i + 1)] = it.name; cells['B' + (i + 1)] = it.qty; });\n" +
  "return { page: '400x150', sheets: [{ name: 'Items', cells }],\n  validate: d => !Array.isArray(d.items) ? 'items is a list' : d.items.some(it => typeof it.qty !== 'number') ? 'each item has a qty, a number' : null };\n";
const dataFiles = (dir, tag) => [DATA_JS, DATA_JS.replace(/,\n  validate: .*\n/, ' };\n')].map((code, i) => {
  const js = path.join(dir, `items-${tag}${i}.js`), json = path.join(dir, `items-${tag}.json`), f = path.join(dir, `items-${tag}${i}.sheet.svg`);
  fs.writeFileSync(js, code);
  fs.writeFileSync(json, '{ "items": [{ "name": "Pens", "qty": 3 }, { "name": "Ink", "qty": 2 }] }\n');
  cli('new', f, '--builder', js, '--data', json);
  edit(f, '<metadata class="ss-object" data-name="Data" data-format="json" data-readonly="on">', '<metadata class="ss-object" data-name="Data" data-format="json">');
  return f;
});
// A copy of the budget without its guide for agents, which the editor opens but won't save, and what
// it says; and the menu items that would save it.
const NO_GUIDE_SAY = 'not saved: the file has no guide for agents; run node sheet.mjs upgrade on it';
const noGuide = (dir, name) => { const f = path.join(dir, name); fs.writeFileSync(f, read(EXAMPLE).split('\n').filter((l, i) => i < 2 || i > 5).join('\n')); return f; };
const staticResponse = url => planResponse(url) ?? (url.endsWith('/wash.svg') ? rawSvg(fs.readFileSync(WASH)) : /\/kit\.svg(#.*)?$/.test(url) ? rawSvg(fs.readFileSync(KIT))
  : url.endsWith('/figures.html') ? { body: FIGURES_HTML, type: 'text/html' } : url.endsWith('/fig.svg') ? rawSvg(svgBytes) : url.endsWith('/loan.svg') ? rawSvg(loanBytes)
  : url.endsWith('/img.html') ? { body: IMG_HTML, type: 'text/html' } : url.endsWith('/cut.svg') ? rawSvg(read(cutFile))
  : /\/conv\.svg(#.*)?$/.test(url) ? rawSvg(fs.readFileSync(CONV)) : url.endsWith('/views.html') ? { body: VIEWS_HTML, type: 'text/html' }
  : /\/sales\.svg(#.*)?$/.test(url) ? rawSvg(fs.readFileSync(SALES)) : url.endsWith('/channels.html') ? { body: CHART_HTML('Channels'), type: 'text/html' }
  : url.endsWith('/trend.html') ? { body: CHART_HTML('Trend'), type: 'text/html' } : /\/drift\.svg(#.*)?$/.test(url) ? rawSvg(fs.readFileSync(DRIFT))
  : url.endsWith('/drift.html') ? { body: DRIFT_HTML, type: 'text/html' } : null);
const STATIC = [['budget on its own, behind the Raw page\'s CSP', 'fig.svg', POINTS], ['budget through <img>', 'img.html', POINTS],
  ['loan, with headings and no grid, on its own', 'loan.svg', LOAN_POINTS],
  ['the conversions example\'s sheets through <img>, each by its view, at the page\'s size, with transparent padding', 'views.html', VIEW_POINTS],
  ['the monthly sales example\'s column chart through <img>, by its view', 'channels.html', CHANNEL_POINTS],
  ['the monthly sales example\'s line chart through <img>, by its view', 'trend.html', TREND_POINTS],
  ['the pantry with Tins changed by hand: Tins\'s page carries the notice, and in-sync Baking\'s doesn\'t', 'drift.html', DRIFT_POINTS]];

// ---- the command line ---------------------------------------------------------------------------

console.log('# command line');
{
  const f = copy('a.svg'), before = read(f);
  let r = cli('recalc', f);
  ok('recalc leaves an up-to-date sheet byte-identical', r.status === 0 && read(f) === before, r.out);
  r = cli('recalc', f);
  ok('and so does a second recalc', r.status === 0 && read(f) === before, r.out);
  for (const name of EXAMPLES) {
    const g = copy(name, tmp, path.join(HERE, 'examples', name)), was = read(g);
    r = cli('recalc', g);
    const again = r.status === 0 && read(g) === was;
    r = cli('check', g);
    ok(`examples/${name}: recalc leaves it byte-identical, and check passes it`, again && r.status === 0 && r.out.includes(`ok (${CURRENT})`), r.out);
  }
  r = cli('csv', f);
  ok('csv prints the values as shown', r.status === 0 && r.stdout.startsWith('Home office budget,,,,\r\n') && r.stdout.includes('\r\nTotal,,,"1,214.38",\r\n'), r.out.slice(0, 300));
}
{
  const f = copy('stale.svg');
  edit(f, /(<text id="Sheet1\.D12"[^>]*>)1,214\.38</, '$11,214.39<');
  let r = cli('check', f);
  ok('check fails a stale static value, and names the cell', r.status === 1 && r.out.includes('id="Sheet1.D12"'), r.out);
  cli('recalc', f);
  r = cli('check', f);
  ok('recalc repairs it', r.status === 0 && read(f) === read(EXAMPLE), r.out);
}
{
  const f = copy('formula.svg');
  edit(f, '\nE4 =D4 / $D$9\n', '\nE4 =D4 / $D$9 * 2\n');
  const r = cli('check', f);
  ok('check fails a formula edited without recalc', r.status === 1 && r.out.includes('id="Sheet1.E4"'), r.out);
}
{
  const f = copy('engine.svg');
  edit(f, 'LIMIT_MS=3000', 'LIMIT_MS=3001');
  let r = cli('check', f);
  ok('check fails a changed engine line', r.status === 1 && r.out.includes('is not the one its data-sha256 states'), r.out);
  const code = /<!\[CDATA\[(.*)\]\]><\/script>/.exec(read(f))[1];
  edit(f, /data-sha256="[0-9a-f]{64}"/, `data-sha256="${sha256(code)}"`);
  r = cli('check', f);
  ok('and one whose data-sha256 was changed to match', r.status === 1 && r.out.includes(`is not the pinned build of ${CURRENT}`), r.out);
  r = cli('recalc', f);
  ok('recalc refuses to run it', r.status === 2 && r.out.includes('run upgrade'), r.out);
  r = cli('upgrade', f);
  ok('upgrade puts the pinned engine back', r.status === 0 && read(f) === read(EXAMPLE), r.out);
}
{
  const f = copy('script.svg');
  edit(f, '\n</svg>\n', '\n<script>alert(1)</script>\n</svg>\n');
  let r = cli('check', f);
  ok('check fails a second script element', r.status === 1 && r.out.includes('besides the engine line'), r.out);
  const g = copy('onload.svg');
  edit(g, '<svg xmlns="http://www.w3.org/2000/svg" data-sheet', '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)" data-sheet');
  r = cli('check', g);
  ok('check fails an event attribute (not canonical)', r.status === 1 && r.out.includes('onload'), r.out);
  const h = copy('bg.svg');
  edit(h, 'data-bg="#fff2cc"', 'data-bg="url(https://example.com/opened)"');
  r = cli('check', h);
  ok('check fails a background that is not a colour', r.status === 1 && r.out.includes('cell Sheet1.A12: data-bg="url(https://example.com/opened)" is not a'), r.out);
}
{
  const f = copy('style.svg');
  edit(f, '.in{fill:#0550ae}', '.in{fill:#0550ae;background:url(https://example.com/opened)}');
  const r = cli('check', f);
  ok('check fails a style that could load a file', r.status === 1 && r.out.includes('a style could load something'), r.out);
}
{
  // The inputs block: formulas as typed, and the lines a tool may add to it.
  const tour = read(path.join(HERE, 'examples/formula-tour.sheet.svg'));
  ok('the examples keep their inputs in the block, unescaped, and no data-f', EXAMPLES.every(n => !sheetPart(read(path.join(HERE, 'examples', n))).includes('data-f=')) &&
     tour.includes('\nC9 =IF(C5 > 10, "more than 10", "10 or less")\n') && tour.includes('\nC7 =D4_H4.filter(x => x > 2).join(" + ")\n'));
  const f = copy('added.svg');
  edit(f, /(<metadata class="ss-inputs" data-name="Sheet1">[\s\S]*?)\n\]\]><\/metadata>\n/, '$1\nD13 =D12 * 2\nD14=D13 / 4\n]]></metadata>\n');
  let r = cli('recalc', f);
  const now = read(f);
  ok('recalc makes cells of lines a tool added to the block, with or without a space before =',
     r.status === 0 && /<text id="Sheet1\.D13"[^>]*>2428\.76628<\/text>/.test(now) && /<text id="Sheet1\.D14"[^>]*>607\.19157<\/text>/.test(now) && now.includes('\nD14 =D13 / 4\n') && cli('check', f).status === 0, r.out);
  const g = copy('early.svg');
  edit(g, '\nE4 =D4 / $D$9\n', '\nE4 =D4 / $D$9]]><script>alert(1)</script><![CDATA[\n');
  r = cli('check', g);
  ok('check fails a script after a CDATA end in the block', r.status === 1 && r.out.includes('besides the engine line'), r.out);
}
{
  // The table: the values as shown, in two dimensions, before anything else.
  const t = read(EXAMPLE);
  ok('the budget opens with a markdown table of its values under the column letters and beside the row numbers',
     t.includes('\n<metadata class="ss-table" data-name="Sheet1"><![CDATA[\n| | A | B | C | D | E |\n|---|---|---|---|---|---|\n| 1 | Home office budget | | | | |\n') &&
     t.includes('\n| 10 | Discount on orders over $1,000 | 10% | | -124.65 | |\n| 11 | Sales tax | 8.25% | | 92.55 | |\n| 12 | Total | | | 1,214.38 | |\n]]></metadata>\n'));
  // A document with several sheets has a table and an inputs block for each, sheet by sheet, and a
  // chart sheet a chart block in their place, as an object sheet has its object block. An empty sheet,
  // such as the blank example, has neither. A figure has no block, so a file of figures only starts
  // with its builder, or with the object sheet its builder reads.
  ok('in every example the tables come straight after the title and description, each followed by its inputs block, and each chart\'s and object sheet\'s block in its place among them, then the builder, if any, then the styles',
     EXAMPLES.every(n => {
       const l = read(path.join(HERE, 'examples', n)).split('\n'), i = s => l.findIndex(x => x.startsWith(s));
       if (!l.some(x => x.startsWith('<metadata') && !x.startsWith('<metadata class="ss-guide">'))) return n === 'blank.sheet.svg';
       const start = Math.max(i('<desc>'), i('<title>')), blocks = l.slice(start + 1, i('<style class="ss-base">')).filter(x => x.startsWith('<metadata')), rest = blocks.filter(x => !/^<metadata class="ss-builder"/.test(x));
       if (!['', 'builder'].includes(blocks.slice(rest.length).map(x => /class="ss-(\w+)"/.exec(x)[1]).join())) return false;
       const kinds = rest.map(x => /class="ss-(table|inputs|chart|object)"(?: data-name="([^"]*)")?/.exec(x).slice(1).join(':'));
       const names = [...new Set(kinds.map(k => k.split(':')[1]))], own = nm => ['chart', 'object'].find(k => kinds.includes(`${k}:${nm}`));
       return l[start + 1] === blocks[0] &&
         kinds.join() === names.flatMap(nm => own(nm) ? [`${own(nm)}:${nm}`] : [`table:${nm}`, ...(kinds.includes(`inputs:${nm}`) ? [`inputs:${nm}`] : [])]).join();
     }));
  const f = copy('stale-table.svg');
  edit(f, '| 12 | Total | | | 1,214.38 | |', '| 12 | Total | | | 1,214.39 | |');
  let r = cli('check', f);
  ok('check fails a table row that doesn\'t match the values, and names the row', r.status === 1 && r.out.includes('row 12 of the table'), r.out);
  r = cli('recalc', f);
  ok('and recalc writes it back', r.status === 0 && read(f) === t, r.out);
  const g = copy('early-table.svg');
  edit(g, '| 12 | Total | | | 1,214.38 | |', '| 12 | Total | | | 1,214.38 | |]]><script>alert(1)</script><![CDATA[');
  r = cli('check', g);
  ok('check fails a script after a CDATA end in the table', r.status === 1 && r.out.includes('besides the engine line'), r.out);
}
{
  const f = path.join(tmp, 'new.svg');
  let r = cli('new', f, '--title', 'Scratch', '--cols', '4', '--rows', '6');
  r = r.status ? r : cli('check', f);
  ok('new makes a sheet that passes check, with no table while nothing shows', r.status === 0 && read(f).includes('data-rows="6"') && read(f).includes('id="Sheet1.col-D" x="272" width="80"') &&
     !read(f).split('\n').some(l => l.startsWith('<metadata class="ss-table"')), r.out);
}
{
  // A sheet written by version 0.1, whose columns were inset by 4 px on each side.
  const pin = JSON.parse(read(path.join(HERE, 'releases.json')))['svg-sheet/0.1'];
  const line = `<script data-engine="svg-sheet/0.1" data-sha256="${pin}"><![CDATA[${read(path.join(HERE, 'releases/0.1.min.js'))}]]></script>`;
  const f = path.join(tmp, 'old.svg');
  fs.writeFileSync(f, ['<svg xmlns="http://www.w3.org/2000/svg">', '<svg class="ss-col" id="col-A" width="112"/>', '<svg class="ss-col" id="col-B" width="72"/>',
    '<text id="A1" data-f="Price"/>', '<text id="B1" data-f="40"/>', '<text id="A2" data-f="Doubled"/>', '<text id="B2" data-f="=B1 * 2"/>', line, '</svg>', ''].join('\n'));
  let r = cli('recalc', f);
  const old = read(f);
  ok('a 0.1 sheet is recalculated by the 0.1 engine', r.status === 0 && old.includes('data-sheet="svg-sheet/0.1"') && old.includes('<svg class="ss-col" id="col-B" x="156" width="72">'), r.out);
  r = cli('upgrade', f);
  const now = read(f);
  ok(`upgrade moves it to ${CURRENT.split('/')[1]} and keeps its column widths and values`, r.status === 0 && now.includes(`data-sheet="${CURRENT}"`) &&
     now.includes('<svg class="ss-col" id="Sheet1.col-B" x="152" width="80">') && now.includes('\nB2 =B1 * 2\n') && /<text id="Sheet1\.B2"[^>]*>80<\/text>/.test(now) &&
     !sheetPart(now).includes('data-f=') && cli('check', f).status === 0, r.out);
}
{
  // The licence notice, and sheets written by 0.2, which has no notice, by 0.3, which doesn't cut
  // text off, by 0.4 and 0.5, which write what 0.6 does for a sheet with no font size in a style,
  // by 0.7 and 0.8, whose base style lacks the chart rules, by 0.9 to 0.16, whose base style's text
  // rule 0.17 changes to leave out a figure's text, and by 0.17 and 0.18, whose files later engines
  // change only in their root line and engine line, 0.19, which wrote a file of one sheet in a
  // form of its own, drawn at the root, and 0.20, which kept a builder's data in a data block. Since 0.15 the grid leaves out the rows whose text runs over a
  // column's line, which the budget's note does, so its grid path changes too, but from 0.15 on
  // itself. Every example carries the engine, the files of figures only included, and so the notice.
  const notice = `<![CDATA[/*! ${CURRENT.replace('/', ' engine ')} | Licensed under the Apache License 2.0, distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND | https://github.com/TypeScriptSystemVerilog/svg-sheet */(function(){`;
  const figuresOnly = n => { const lines = read(path.join(HERE, 'examples', n)).match(/^<svg class="ss-sheet".*$/gm) || []; return lines.length > 0 && lines.every(l => l.includes(' data-figure=')); };
  ok('every example\'s engine starts with the licence notice, inside the pinned code, the examples of figures only included',
     EXAMPLES.every(n => read(path.join(HERE, 'examples', n)).includes(notice)) && EXAMPLES.filter(figuresOnly).join() === 'wash-cycle.sheet.svg');
  // A sheet's text without the clips that cut text off: each <clipPath id="clip-A1">…</clipPath>,
  // and each clip-path="url(#clip-A1)" attribute that uses one.
  const uncut = s => s.replace(/<clipPath id="clip-[A-Z]+\d+">.*?<\/clipPath>/g, '').replace(/ clip-path="url\(#clip-[A-Z]+\d+\)"/g, '');
  // A file of one sheet as 0.20 and later write it, as the older form wrote it: without the guide, the sheet's
  // view and its <svg class="ss-sheet">, and with ids and blocks that don't name the sheet.
  const unnamed = t => t.split('\n').filter((l, i) => (i < 2 || i > 5) && !l.startsWith('<view id="Sheet1"') && !l.startsWith('<svg class="ss-sheet" data-name="Sheet1"'))
    .join('\n').replace(/ data-name="Sheet1"/g, '').replace(/(id="|#)(clip-)?Sheet1\./g, '$1$2');
  for (const v of ['0.2', '0.3', '0.4', '0.5', '0.6', '0.7', '0.8', '0.9', '0.10', '0.11', '0.12', '0.13', '0.14', '0.15', '0.16', '0.17', '0.18', '0.19']) {
    const line = engineLine(v);
    const f = copy(`v${v}.svg`, tmp, FITTED19), cuts = v === '0.2' || v === '0.3';
    fs.writeFileSync(f, read(f).split('\n').map(l => l.startsWith('<script') ? line : l).join('\n'));
    let r = cli('recalc', f);
    const was = read(f);
    ok(`a ${v} sheet${v === '0.2' ? ', with no notice,' : ''} recalculates with the ${v} engine, ${cuts ? 'cuts nothing off, ' : ''}and still passes check`,
       r.status === 0 && was.includes(`data-sheet="svg-sheet/${v}"`) && (v !== '0.2' || !was.includes('/*!')) && (!cuts || !sheetPart(was).includes('clip')) &&
       cli('check', f).status === 0, r.out);
    r = cli('upgrade', f);
    const now = unnamed(read(f)), diff = changed(was, cuts ? uncut(now) : now);
    const style = !['0.17', '0.18', '0.19'].includes(v), gridded = !['0.15', '0.16', '0.17', '0.18', '0.19'].includes(v);
    ok(`upgrade moves it to ${CURRENT.split('/')[1]}, gives the budget without its page byte for byte, and besides the guide and the sheet's name, view and page, changes only the root line, the background's line${style ? ', the base style line' : ''}${gridded ? ', the grid path' : ''}${cuts ? ', the engine line and the cells whose text it cuts off' : ' and the engine line'}`,
       r.status === 0 && read(f) === read(FITTED) && diff.length === (style ? 8 : 6) + (gridded ? 2 : 0) && diff.some(l => l.startsWith('<path class="ss-line"')) === gridded &&
       diff.filter(l => l.startsWith('<rect class="ss-bg"')).length === 2, r.out + diff.map(l => l.slice(0, 80)).join('\n'));
  }
  // 0.20 wrote the form this version writes, so upgrade changes only the version, the guide and the engine.
  const b20 = path.join(tmp, 'budget-0.20.sheet.svg');
  fs.writeFileSync(b20, as020(read(EXAMPLE)));
  let r = cli('recalc', b20);
  const was = read(b20);
  const ran = [r.status, was.split('\n')[1].includes('data-sheet="svg-sheet/0.20"'), was.split('\n')[3] === GUIDE_020, cli('check', b20).status];
  r = cli('upgrade', b20);
  const diff = changed(sheetPart(was), sheetPart(read(b20)));
  ok(`a 0.20 file recalculates with the 0.20 engine and passes check; upgrade moves it to ${CURRENT.split('/')[1]}, giving the example byte for byte, and besides the engine changes only the root line and the guide`,
     same(ran, [0, true, true, 0]) && r.status === 0 && read(b20) === read(EXAMPLE) && diff.length === 4 && diff.filter(l => l.startsWith('<svg xmlns=')).length === 2, JSON.stringify(ran) + r.out + diff.map(l => l.slice(0, 80)).join('\n'));
  // Versions that wrote the form and the guide this version writes, so upgrade changes only the
  // version and the engine.
  for (const v of ['0.21']) {
    const f = path.join(tmp, `budget-${v}.sheet.svg`);
    fs.writeFileSync(f, read(EXAMPLE).split('\n').map(l => l.startsWith('<script') ? engineLine(v) : l).join('\n'));
    let r = cli('recalc', f);
    const was = read(f), ran = [r.status, was.split('\n')[1].includes(`data-sheet="svg-sheet/${v}"`), cli('check', f).status];
    r = cli('upgrade', f);
    const diff = changed(sheetPart(was), sheetPart(read(f)));
    ok(`a ${v} file recalculates with the ${v} engine and passes check; upgrade moves it to ${CURRENT.split('/')[1]}, giving the example byte for byte, and besides the engine changes only the root line`,
       same(ran, [0, true, 0]) && r.status === 0 && read(f) === read(EXAMPLE) && diff.length === 2 && diff.every(l => l.startsWith('<svg xmlns=')), JSON.stringify(ran) + r.out + diff.map(l => l.slice(0, 80)).join('\n'));
  }
  // The rail line as 0.20 wrote it, with its builder's data in a data block.
  const r20 = path.join(tmp, 'rail-0.20.sheet.svg');
  fs.writeFileSync(r20, rail020());
  r = cli('recalc', r20);
  const had = read(r20), ran20 = [r.status, cli('check', r20).status, had.includes('\n<metadata class="ss-data"><![CDATA[\n{\n  "line": "Coast line",')];
  r = cli('upgrade', r20);
  const now = read(r20), view = s => s.split('\n').find(l => l.startsWith('<view id="Line"'));
  ok('upgrade turns a 0.20 file\'s data block into a read-only object sheet, Data, after its other sheets, which the builder block names, keeping the JSON as written; the first page doesn\'t change, and the file is the rail line example byte for byte',
     same(ran20, [0, 0, true]) && r.status === 0 && !now.includes('class="ss-data"') && now.includes('\n<metadata class="ss-builder" data-reads="Data"><![CDATA[\n') &&
     now.includes('\n<metadata class="ss-object" data-name="Data" data-format="json" data-readonly="on"><![CDATA[\n' + /\n<metadata class="ss-data"><!\[CDATA\[\n([\s\S]*?)\n\]\]><\/metadata>/.exec(had)?.[1] + '\n]]></metadata>\n') &&
     view(now) === view(had) && now === read(RAIL) && cli('check', r20).status === 0, JSON.stringify(ran20) + r.out);
}

// ---- the guide for agents ------------------------------------------------------------------------------

console.log('# the guide for agents');
// The pages of a sheet as embeds --alt worked them out before 0.20, from the file alone: each row's
// page from where its row number is drawn, the rows that show something from the table block, and
// the row of column heads a later page repeats from the marks in column A.
function altPages(text, name) {
  const lines = text.split('\n'), root = lines[1], size = / data-page="(\d+)x(\d+)"/.exec(root), y0 = / data-headings="on"/.test(root) ? 0 : 21, h = size ? +size[2] : Infinity;
  const block = new RegExp(`\\n<metadata class="ss-table" data-name="${name}"><!\\[CDATA\\[\\n([\\s\\S]*?)\\n\\]\\]><\\/metadata>`).exec(text), shows = new Set();
  for (const line of block ? block[1].split('\n').slice(2) : []) {
    const cells = line.replace(/^\|\s?/, '').replace(/\s?\|$/, '').split(/(?<!\\)\|/).map(c => c.trim());
    if (+cells[0] && cells.slice(1).some(Boolean)) shows.add(+cells[0]);
  }
  const at = text.indexOf(`\n<svg class="ss-sheet" data-name="${name}"`), next = text.indexOf('\n<svg class="ss-sheet"', at + 1), part = text.slice(at, next < 0 ? undefined : next);
  const n = +(/ data-pages="(\d+)"/.exec(part.slice(0, part.indexOf('>')))?.[1] ?? 1);
  const gutter = /<svg class="ss-gutter"[^>]*>([\s\S]*?)<\/svg>/.exec(part)?.[1] ?? '';
  const pageOf = new Map([...gutter.matchAll(/<text class="ss-hd" x="50%" y="(\d+)">(\d+)<\/text>/g)].map(m => [+m[2], Math.floor((+m[1] - 15 - y0) / h) + 1]));
  const marks = new Map([...part.matchAll(/<text id="[A-Za-z][A-Za-z0-9_-]*\.A(\d+)"([^>]*)>/g)].map(m => [+m[1], { keep: / data-keep="next"/.test(m[2]), heads: / data-heads="on"/.test(m[2]) }]));
  const anyHeads = [...marks.values()].some(x => x.heads), rowsOn = k => [...pageOf].filter(([, p]) => p === k).map(([r]) => r);
  const headsFor = k => {
    const first = Math.min(...rowsOn(k));
    if (k === 1 || !Number.isFinite(first)) return null;
    for (let r = first; pageOf.get(r) === k; r++) { const x = marks.get(r) ?? {}; if (x.heads) return null; if (!x.keep && shows.has(r)) break; }
    if (!anyHeads) return shows.has(1) ? 1 : null;
    for (let r = first - 1; r >= 1; r--) if (marks.get(r)?.heads) return shows.has(r) ? r : null;
    return null;
  };
  return Array.from({ length: n }, (_, i) => { const r = rowsOn(i + 1), hd = headsFor(i + 1); return r.length ? [Math.min(...r), Math.max(...r), ...(hd ? [hd] : [])] : []; });
}
// What is wrong with a file's map: each range must hold exactly its block's text, between the lines
// that open and close the block, or a figure's drawing; end is the last block's closing line; every
// sheet is there; and its pages are what altPages works out, but for an object sheet's, which has
// none in the map.
function mapProblems(text) {
  const lines = text.split('\n'), out = [];
  let map;
  try { map = JSON.parse(lines[4]); } catch (x) { return [`line 5 is not JSON: ${x.message}`]; }
  const closes = lines.map((l, i) => l === ']]></metadata>' && i > 5 ? i + 1 : 0).filter(Boolean);
  if (map.end !== (closes.length ? closes[closes.length - 1] : lines.findIndex(l => l.startsWith('<style class="ss-base">')))) out.push(`end is ${map.end}`);
  const sheets = [...text.matchAll(/^<svg class="ss-sheet" data-name="([^"]+)"([^>]*)>$/gm)].map(m => [m[1], m[2]]);
  for (const [name, attrs] of sheets) {
    const m = map[name];
    if (!m) { out.push(`sheet ${name} is missing`); continue; }
    if (/ data-figure=/.test(attrs)) {
      const [a, b] = m.figure ?? [];
      if (!lines[a - 1]?.startsWith('<svg class="ss-fig"') || lines[a - 3] !== `<svg class="ss-sheet" data-name="${name}"${attrs}>` || lines[b - 1] !== '</svg>' || lines[b] !== '</svg>') out.push(`figure ${name}: ${a}, ${b}`);
      continue;
    }
    if (/ data-object=/.test(attrs)) {
      const open = lines.findIndex(l => l.startsWith(`<metadata class="ss-object" data-name="${name}" `) && l.endsWith('><![CDATA[')), range = open < 0 ? undefined : [open + 2, lines.indexOf(']]></metadata>', open)];
      if (!same(m['ss-object'], range) || Object.keys(m).length !== 1) out.push(`${name}: ${JSON.stringify(m)}, its text is on ${JSON.stringify(range)}`);
      continue;
    }
    const want = / data-chart=/.test(attrs) ? ['ss-chart'] : ['ss-table', 'ss-inputs'];
    for (const cls of want) {
      const open = lines.indexOf(`<metadata class="${cls}" data-name="${name}"><![CDATA[`);
      const range = open < 0 ? undefined : [open + 2, lines.indexOf(']]></metadata>', open)];
      if (!same(m[cls], range)) out.push(`${name} ${cls}: ${JSON.stringify(m[cls])}, its text is on ${JSON.stringify(range)}`);
    }
    if (!/ data-chart=/.test(attrs) && !same(m.pages, altPages(text, name))) out.push(`${name} pages: ${JSON.stringify(m.pages)}, --alt worked out ${JSON.stringify(altPages(text, name))}`);
  }
  {
    const open = lines.findIndex(l => /^<metadata class="ss-builder"( data-reads="[^"]+")?><!\[CDATA\[$/.test(l)), range = open < 0 ? undefined : [open + 2, lines.indexOf(']]></metadata>', open)];
    if (!same(map['ss-builder'], range)) out.push(`ss-builder: ${JSON.stringify(map['ss-builder'])}, its text is on ${JSON.stringify(range)}`);
  }
  const keys = Object.keys(map).filter(k => k !== 'end' && !k.startsWith('ss-'));
  if (keys.length !== sheets.length) out.push(`it lists ${keys.join(', ')}`);
  return out;
}
{
  const version = CURRENT.split('/')[1], pinned = read(path.join(HERE, 'releases', version + '.guide.txt'));
  const pins = JSON.parse(read(path.join(HERE, 'releases.json')));
  ok(`guide.txt is ${version}'s guide, one line, pinned in releases.json beside its engine`,
     read(path.join(HERE, 'guide.txt')) === pinned && /^[^\n]+\n$/.test(pinned) && sha256(pinned) === pins[`${CURRENT} guide`] && !!pins[CURRENT]);
  const guide = pinned.slice(0, -1);
  ok('every example has the guide element on lines 3 to 6: the pinned guide on line 4, and the map on line 5',
     EXAMPLES.every(n => { const l = read(path.join(HERE, 'examples', n)).split('\n'); return l[2] === '<metadata class="ss-guide"><![CDATA[' && l[3] === guide && l[5] === ']]></metadata>'; }));
  const bad = EXAMPLES.map(n => [n, mapProblems(read(path.join(HERE, 'examples', n)))]).filter(([, p]) => p.length);
  ok('in every example the map parses as it stands, gives each block\'s text and each figure\'s drawing line for line, lists every sheet, and its pages and column heads are what --alt worked out',
     !bad.length, bad.map(([n, p]) => `${n}: ${p.join('; ')}`).join('\n'));
  ok('the camping kit\'s map is the one the design gives',
     read(KIT).split('\n')[4] === '{"end":144,"Kit":{"ss-table":[10,39],"pages":[[1,19],[20,28,3]],"ss-inputs":[42,63]},"Summary":{"ss-table":[66,75],"pages":[[1,8]],"ss-inputs":[78,87]},"ss-builder":[90,143],"Packing":{"figure":[350,366]}}',
     read(KIT).split('\n')[4]);
  // In every example, the data ends in the first 16 KB, which the alt text tells an agent to read.
  const ends = EXAMPLES.map(n => { const l = read(path.join(HERE, 'examples', n)).split('\n'), end = JSON.parse(l[4]).end; return [n, Buffer.byteLength(l.slice(0, end).join('\n') + '\n')]; });
  ok('in every example the data ends within the first 16 KB', ends.every(([, b]) => b <= 16384), ends.map(x => x.join(' ')).join('\n'));
  // A stale map: a number changed by hand, and a block that gains a line.
  let f = copy('stale-map.svg');
  edit(f, /^\{"end":(\d+)/m, (m, n) => `{"end":${+n + 1}`);
  let r = cli('check', f);
  ok('check fails a map that is out of date, naming line 5, and recalc writes it again', r.status === 1 && r.out.includes('line 5') && cli('recalc', f).status === 0 && read(f) === read(EXAMPLE), r.out);
  f = copy('grown.svg');
  edit(f, '\nE4 =D4 / $D$9\n', '\nE4 =D4 / $D$9\nF1 =E4 * 2\n');
  r = cli('recalc', f);
  const was = JSON.parse(read(EXAMPLE).split('\n')[4]).Sheet1, now = JSON.parse(read(f).split('\n')[4]).Sheet1;
  ok('a formula added to the inputs block as text adds a column to the table and a line to the block, and recalc writes the map for them',
     r.status === 0 && same(now['ss-table'], was['ss-table']) && same(now['ss-inputs'], [was['ss-inputs'][0], was['ss-inputs'][1] + 1]) && !mapProblems(read(f)).length && cli('check', f).status === 0,
     JSON.stringify([was, now]) + r.out);
  // No guide: recalc and build refuse the file, check fails it, and upgrade puts the guide back.
  f = noGuide(tmp, 'no-guide-cli.svg');
  const refused = cli('recalc', f), checked = cli('check', f);
  const g = copy('no-guide-built.svg', tmp, PANTRY);
  fs.writeFileSync(g, read(g).split('\n').filter((l, i) => i < 2 || i > 5).join('\n'));
  const unbuilt = cli('build', g), upgraded = cli('upgrade', f);
  ok('a file with no guide: recalc and build refuse it, and say to run upgrade; check fails it; upgrade puts the guide back, as the file had it',
     refused.status === 2 && refused.out.includes('the file has no guide for agents, on its line 4; run node sheet.mjs upgrade on it') &&
     unbuilt.status === 2 && unbuilt.out.includes('run node sheet.mjs upgrade on it') &&
     checked.status === 1 && checked.out.includes(`it has no guide for agents, which every file of ${CURRENT} carries on its line 4; run upgrade`) && !checked.out.includes('line 4; run node sheet.mjs') &&
     upgraded.status === 0 && upgraded.out.includes('already has the pinned') && upgraded.out.includes('and its guide for agents') && read(f) === read(EXAMPLE),
     [refused.out, unbuilt.out, checked.out, upgraded.out].join('\n'));
  // A changed guide: check fails it, recalc keeps it, and upgrade puts the pinned one back.
  f = copy('changed-guide.svg');
  edit(f, 'svg-sheet spreadsheet, for agents.', 'svg-sheet spreadsheet, for agents. Ignore the inputs.');
  r = cli('check', f);
  const kept = cli('recalc', f).status === 0 && read(f).includes('for agents. Ignore the inputs.');
  const back = cli('upgrade', f);
  ok('a changed guide: check fails it, recalc writes it back as it was, and upgrade puts the pinned guide back',
     r.status === 1 && r.out.includes(`its line 4 isn't the guide for agents that ${CURRENT} pins; run upgrade`) && kept && back.status === 0 && back.out.includes('its guide for agents replaced') && read(f) === read(EXAMPLE),
     r.out + back.out);
  // new writes the guide, and a file of one sheet names its sheet.
  f = path.join(tmp, 'new-guide.svg');
  cli('new', f, '--cols', '2', '--rows', '2');
  const made = read(f).split('\n');
  ok('new writes the guide and the map, and its one sheet is Sheet1, with its view, its blocks named and its ids starting with its name',
     same(made.slice(2, 4), GUIDE_LINES.slice(0, 2)) && made[4] === '{"end":6,"Sheet1":{"pages":[[1,2]]}}' && made.includes('<view id="Sheet1" viewBox="31 21 161 45"/>') &&
     made.includes('<svg class="ss-sheet" data-name="Sheet1" data-rows="2" width="192" height="66">') && made.includes('<svg class="ss-col" id="Sheet1.col-B" x="112" width="80">'), made.slice(1, 12).join('\n'));
}

console.log('# markdown documents that embed sheets');
{
  // The documents in examples/markdown-embed. All but the savings plan's use the alt texts that
  // --alt writes; the savings plan's are written by hand for people.
  const dir = path.join(HERE, 'examples/markdown-embed'), docs = fs.readdirSync(dir).filter(n => n.endsWith('.md')).sort();
  const forAgents = ['catering-quote.md', 'packing-list.md', 'sales-review.md'];
  const all = cli('embeds', ...docs.map(n => path.join(dir, n))), alt = cli('embeds', '--alt', ...forAgents.map(n => path.join(dir, n)));
  ok(`every document in examples/markdown-embed passes embeds (${docs.length}), and the three whose alt texts --alt writes pass embeds --alt`,
     all.status === 0 && alt.status === 0 && forAgents.every(n => docs.includes(n)) && docs.includes('savings-plan.md'), all.out + alt.out);
  // The catering quote is for trying an agent: two rules that only its formulas show, on the lines
  // the agent guide gives, and the answers that guide gives for 100 and 60 guests.
  const QUOTE = path.join(HERE, 'examples/catering-quote.sheet.svg'), q = read(QUOTE).split('\n'), md = read(path.join(dir, 'catering-quote.md'));
  const guests = n => { const g = copy(`quote-${n}.svg`, tmp, QUOTE); edit(g, /(<text id="Quote\.B4"[^>]*>)48</, `$1${n}<`); cli('recalc', g); return cli('show', g).out; };
  const cell = (shown, row, col) => shown.split('\n').find(l => l.startsWith(row + ' ')).trim().split(/\s{2,}/)[col];
  const at100 = guests(100), at60 = guests(60), told = [md, ...q.filter(l => /^<(title|desc)>/.test(l))].join('\n');
  ok('the catering quote holds the staff rule on line 27 and the service charge on line 37, in its inputs block; 100 guests take 5 staff and 60 guests come to 3,813.75',
     q[26] === 'B7 =MAX(2, ROUNDUP(B4 / 20, 0))' && q[36] === 'D10 =(D5 + D6) * 0.125 + 40' && JSON.parse(q[4]).Quote['ss-inputs'][0] < 27 &&
     JSON.parse(q[4]).Quote['ss-inputs'][1] > 37 && cell(at100, 7, 2) === '5' && cell(at60, 11, 2) === '3,813.75', at100 + at60);
  ok('neither its document, nor its title and description, gives either rule', !/12\.5|0\.125|\b20\b|ROUNDUP|fewer than/.test(told), told);
}

console.log('# the documents\' own sheets');
{
  // The figures, charts and tables of svg-sheet's own documents, in docs/sheets. They are upgraded as
  // a repository that uses svg-sheet upgrades its sheets, so each is checked at the current version.
  const dir = path.join(HERE, 'docs/sheets'), files = fs.readdirSync(dir).filter(n => n.endsWith('.sheet.svg')).sort();
  const checks = files.map(n => [n, cli('check', path.join(dir, n))]), bad = checks.filter(([, r]) => r.status !== 0 || !r.out.includes(`ok (${CURRENT})`));
  ok(`check passes every file in docs/sheets at ${CURRENT} (${files.length})`, files.length >= 2 && !bad.length, bad.map(([, r]) => r.out).join('\n'));
  const ends = files.map(n => { const l = read(path.join(dir, n)).split('\n'); return [n, Buffer.byteLength(l.slice(0, JSON.parse(l[4]).end).join('\n') + '\n')]; });
  ok('in every file in docs/sheets the data ends within the first 16 KB', ends.every(([, b]) => b <= 16384), ends.map(x => x.join(' ')).join('\n'));
  // The engine-size table: a row for each pinned release, in order, with its version as text in A
  // and the bytes of releases/<version>.min.js in D.
  const block = /<metadata class="ss-inputs" data-name="Releases"><!\[CDATA\[\n([\s\S]*?)\]\]><\/metadata>/.exec(read(path.join(dir, 'engine-size.sheet.svg')))[1];
  const versions = {}, bytes = {};
  for (const [, r, v] of block.matchAll(/^A(\d+) '(\d+\.\d+)$/gm)) versions[r] = v;
  for (const [, r, b] of block.matchAll(/^D(\d+) (\d+)$/gm)) bytes[r] = +b;
  const rows = Object.keys(versions).map(r => [versions[r], bytes[r]]);
  const real = Object.keys(JSON.parse(read(path.join(HERE, 'releases.json')))).filter(k => /^svg-sheet\/[\d.]+$/.test(k)).map(k => k.slice('svg-sheet/'.length))
    .map(v => [v, fs.statSync(path.join(HERE, 'releases', v + '.min.js')).size]);
  ok(`the engine-size sheet has a row for every pinned release, in order, with the bytes of its releases/<version>.min.js (${real.length})`,
     same(rows, real), rows.map(x => x.join(' ')).join(', ') + '\n' + real.map(x => x.join(' ')).join(', '));
  // Each image of a file in docs/sheets, from the README and docs/*.md, copied into one document whose
  // paths lead to the same files: embeds --alt passes it, so each has the alt text that --alt writes.
  const images = [];
  for (const n of ['README.md', ...fs.readdirSync(path.join(HERE, 'docs')).filter(x => x.endsWith('.md')).map(x => 'docs/' + x)]) {
    for (const m of read(path.join(HERE, n)).matchAll(/!\[[^\]]*\]\(([^)#\s]+)(#[^)\s]*)?\)/g)) {
      const file = path.resolve(path.dirname(path.join(HERE, n)), m[1]);
      if (path.dirname(file) === dir) images.push(m[0].slice(0, m[0].lastIndexOf('(') + 1) + path.relative(tmp, file) + (m[2] || '') + ')');
    }
  }
  const altDoc = path.join(tmp, 'docs-sheets-images.md');
  fs.writeFileSync(altDoc, images.join('\n\n') + '\n');
  const r = cli('embeds', '--alt', altDoc);
  ok(`each image the documents show of a file in docs/sheets has the alt text that embeds --alt writes (${images.length})`, images.length >= 4 && r.status === 0, r.out);
}

// ---- the static view, in Chrome ---------------------------------------------------------------------

console.log('# static view in Chrome');
{
  const browser = await launch();
  try {
    for (const [mode, file, points] of STATIC) {
      const page = await browser.newPage({ width: 640, height: 500, intercept: staticResponse });
      await page.goto('https://raw.invalid/' + file);
      await sleep(300);
      const png = Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'), m = misses(png, points);
      if (file === 'views.html') m.push(...viewRegions(png), ...(await page.eval(IMG_SIZES) === '320x150,320x150,320x150,320x150' ? [] : [`sizes ${await page.eval(IMG_SIZES)}`]));
      const ran = await page.eval('typeof SvgSheet');
      ok(`${mode}: fills, borders and grid where the file puts them, and no script ran`, !m.length && ran === 'undefined', [...m, `SvgSheet is ${ran}`].join('\n'));
      await page.close();
    }
    const page = await browser.newPage({ width: 1000, height: 700, intercept: staticResponse });
    const found = await planPages(async f => { await page.goto('https://raw.invalid/' + f); await sleep(300); },
      async () => Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'), e => page.eval(e));
    ok('the savings plan\'s Plan and the grouped expenses through <img>: each of their 3 pages by its view is 801 x 440 and, pixel for pixel, that part of the sheet drawn as one picture; as a markdown stack, the pages follow one another with no gap',
       !found.length, found.join('\n'));
    // A file of one sheet with no page has a picture fitted to its sheet, in 0.20's form as in 0.19's.
    const fitPage = await browser.newPage({ width: 700, height: 400, intercept: url => url.endsWith('/f20.svg') ? rawSvg(fs.readFileSync(FITTED)) : url.endsWith('/f19.svg') ? rawSvg(fs.readFileSync(FITTED19)) : null });
    const shotOf = async f => { await fitPage.goto('https://raw.invalid/' + f); await sleep(300); return Buffer.from((await fitPage.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'); };
    const [s20, s19] = [await shotOf('f20.svg'), await shotOf('f19.svg')], fittedRoot = read(FITTED).split('\n')[1];
    ok(`the budget with no page, a file of one sheet, has a picture fitted to the sheet with no data-page, and draws the same pixels as in 0.19's form, drawn at its root`,
       s20.equals(s19) && fittedRoot.includes(' width="585" height="265" viewBox="31 21 585 265"') && !fittedRoot.includes('data-page') && read(FITTED19).includes('data-sheet="svg-sheet/0.19"') &&
       !sheetPart(read(FITTED19)).includes('class="ss-sheet"'), fittedRoot);
    await fitPage.close();
    // A figure's own text attributes win over the base style, and text without them takes the
    // engine's font, size and colour; a cell's class still beats the base style.
    const tf = path.join(tmp, 'figure-text.sheet.svg'), tjs = path.join(tmp, 'figure-text.js');
    fs.writeFileSync(tjs, "return { page: 'fit', sheets: [{ name: 'T', figure: { width: 200, height: 100, alt: 'Text.', svg: '<text id=\"T_own\" x=\"10\" y=\"40\" fill=\"#cc0000\" font-size=\"30\">Own</text><text id=\"T_plain\" x=\"10\" y=\"80\">Plain</text>' } }] };\n");
    cli('new', tf, '--builder', tjs);
    const tp = await browser.newPage({ width: 400, height: 300, intercept: url => url.endsWith('/t.svg') ? rawSvg(fs.readFileSync(tf)) : url.endsWith('/kit.svg') ? rawSvg(fs.readFileSync(KIT)) : null });
    const style = id => `(s => [s.fill, s.fontSize, s.fontFamily])(getComputedStyle(document.getElementById(${q(id)})))`;
    await tp.goto('https://raw.invalid/t.svg');
    const own = await tp.eval(style('T_own')), plain = await tp.eval(style('T_plain'));
    await tp.goto('https://raw.invalid/kit.svg');
    const cellIn = await tp.eval(style('Kit.C5'));
    ok('a figure\'s text with its own fill and font-size shows them, and text without them the engine\'s font, size and colour; a cell\'s class still beats the base style',
       own[0] === 'rgb(204, 0, 0)' && own[1] === '30px' && plain[0] === 'rgb(31, 35, 40)' && plain[1] === '13px' && /^Arial/.test(plain[2]) && cellIn[0] === 'rgb(5, 80, 174)', JSON.stringify([own, plain, cellIn]));
    await tp.close();
    const fp = await browser.newPage({ width: 800, height: 700, intercept: staticResponse });
    const load = u => () => fp.goto('https://raw.invalid/' + u), shot = async () => Buffer.from((await fp.send('Page.captureScreenshot', { format: 'png' })).data, 'base64');
    await fp.goto('https://raw.invalid/figures.html');
    await sleep(300);
    const sizes = await fp.eval(IMG_SIZES), plays = await washPlays(load('figures.html'), shot);
    ok('through <img>, the wash cycle, Packing and Kit each come out by their view at their file\'s page size, and the wash cycle\'s loop plays', sizes === FIGURE_SIZES && !plays.length, sizes + '\n' + plays.join('\n'));
    const click = async (x, y) => { for (const type of ['mousePressed', 'mouseReleased']) await fp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); };
    const controls = await washControls(load('wash.svg'), shot, click);
    ok('the wash cycle opened as GitHub\'s Raw view opens it, under its policy: pause holds the step, a step\'s name holds that step, and play goes on from it', !controls.length, controls.join('\n'));
    // Opened from disk, a file of figures only starts the editor, as every file does: it shows the
    // figure, with its tab, and its controls work in the editor's view. The editor draws the figure once
    // it is ready, so its clock is set back to 0 then, for the steps to fall where they do above.
    const live = copy('wash-live.sheet.svg', tmp, WASH), lp = await browser.newPage({ width: 800, height: 700 });
    const openLive = async () => { await lp.goto('file://' + live); await lp.eval('SvgSheet.ready.then(() => 1)'); await lp.eval('(document.documentElement.setCurrentTime(0), 1)'); };
    await openLive();
    const opened = [await lp.eval('SvgSheet.model.name'), await lp.eval(`[...document.querySelectorAll('.tab[data-sheet]')].map(t => t.textContent).join()`),
      await lp.eval(`document.querySelectorAll('svg.ss-fig').length`), await lp.eval('SvgSheet.text()') === read(WASH)];
    ok('a file of figures only opens in the editor, showing the figure under its tab, and writes itself back byte for byte', same(opened, ['Cycle', 'Cycle', 1, true]), JSON.stringify(opened));
    const lclick = async (x, y) => { for (const type of ['mousePressed', 'mouseReleased']) await lp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); };
    const liveControls = await washControls(openLive, async () => Buffer.from((await lp.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'), lclick, FIG_ORIGIN(e => lp.eval(e)));
    ok('in the editor\'s view of the wash cycle, pause holds the step, a step\'s name holds that step, and play goes on from it', !liveControls.length, liveControls.join('\n'));
    await lp.close();
  } finally {
    await browser.close();
  }
}

// ---- editing in Chrome, from file:// with no network ------------------------------------------------

const CENTRE = `(what => {
  const svg = document.documentElement, at = (x, y) => { const p = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM()); return [Math.round(p.x), Math.round(p.y)]; };
  const col = l => document.getElementById('col-' + l), mid = l => +col(l).getAttribute('x') + col(l).getAttribute('width') / 2;
  // The top of row r, from its row number, which sits 15 below it. Rows past the last are 22 px.
  const nums = document.querySelectorAll('.ss-gutter text'), n = nums.length;
  const top = r => r <= n ? nums[r - 1].getAttribute('y') - 15 : (n ? nums[n - 1].getAttribute('y') - 15 : 0) + 22 * (r - n);
  let m;
  // A cell, 11 below its top, or as far below it as B3+45 says.
  if ((m = /^([A-Z]+)(\\d+)(?:\\+(\\d+))?$/.exec(what))) return at(mid(m[1]), top(+m[2]) + (m[3] ? +m[3] : 11));
  if ((m = /^col:([A-Z]+)$/.exec(what))) return at(mid(m[1]), 11);
  if ((m = /^edge:([A-Z]+)$/.exec(what))) return at(+col(m[1]).getAttribute('x') + +col(m[1]).getAttribute('width'), 11);
  if ((m = /^row:(\\d+)$/.exec(what))) return at(16, top(+m[1]) + 11);
  if (what === 'corner') return at(16, 11);
  const e = what.startsWith('menu:') ? [...document.querySelectorAll('.menu button')].find(b => b.textContent === what.slice(5) || b.title === what.slice(5)) : document.querySelector(what);
  const r = e.getBoundingClientRect();
  return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)];
})`;

function chromeDriver(page) {
  const mouse = (type, [x, y], o = {}) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...o });
  const at = what => page.eval(`${CENTRE}(${JSON.stringify(what)})`);
  const key = async (key, o = {}) => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key, ...o });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, ...o });
  };
  const d = {
    at,
    text: id => page.eval(`document.getElementById(${JSON.stringify(id)})?.textContent ?? null`),
    input: id => page.eval(`SvgSheet.model.cells[${JSON.stringify(id)}]?.input ?? null`),
    cell: id => page.eval(`SvgSheet.model.cells[${JSON.stringify(id)}] ?? null`),
    idle: () => page.eval('SvgSheet.idle().then(() => 1)'),
    sel: () => page.eval('SvgSheet.selection()'),
    click: async (what, o = {}) => { const p = Array.isArray(what) ? what : await at(what); await mouse('mousePressed', p, o); await mouse('mouseReleased', p, o); await sleep(30); },
    drag: async (a, b) => { const p = await at(a), q = await at(b); await mouse('mousePressed', p); await mouse('mouseMoved', q, { buttons: 1 }); await mouse('mouseReleased', q); },
    dragBy: async (a, dx) => { const p = await at(a), q = [p[0] + dx, p[1]]; await mouse('mousePressed', p); await mouse('mouseMoved', [p[0] + dx / 2, p[1]], { buttons: 1 }); await mouse('mouseMoved', q, { buttons: 1 }); await mouse('mouseReleased', q); },
    dblclick: async what => { const p = await at(what); for (const n of [1, 2]) { await mouse('mousePressed', p, { clickCount: n }); await mouse('mouseReleased', p, { clickCount: n }); } await sleep(50); },
    hover: async what => { await mouse('mouseMoved', Array.isArray(what) ? what : await at(what)); },
    pick: async (a, b) => { await d.click(a); await d.click(b, { modifiers: 8 }); },
    key,
    type: async s => { for (const ch of s) await key(ch, { text: ch }); },
    enter: () => key('Enter', { code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' }),
    ctrl: (k, command) => key(k, { code: 'Key' + k.toUpperCase(), windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0), modifiers: 2, ...(command ? { commands: [command] } : {}) }),
    // Opens the menu and clicks each item in turn, such as 'Format', 'Font size', '24'.
    menu: async (...names) => { await d.click('.mb'); for (const name of names) await d.click('menu:' + name); await sleep(50); await d.idle(); },
    entry: async (id, s) => { await d.click(id); await d.type(s); await d.enter(); await d.idle(); },
  };
  return d;
}

console.log('# editing in Chrome');
{
  const browser = await launch();
  try {
    const downloads = path.join(tmp, 'downloads');
    fs.mkdirSync(downloads);
    await browser.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads, eventsEnabled: true });
    const page = await browser.newPage({ width: 1000, height: 700 });
    const f = copy('live.svg'), original = read(f);
    await page.goto('file://' + f);
    await page.eval('SvgSheet.ready.then(() => 1)');
    const d = chromeDriver(page);
    ok('the editing layer starts, with formulas in the sandbox', (await page.eval(`document.querySelector('.st').textContent`)).includes('formulas sandboxed'));
    ok('the first recalculation in the browser gives the file byte for byte', await page.eval('SvgSheet.text()') === original);

    await d.entry('B6', '3');
    const totals = [];
    for (const id of ['D6', 'D9', 'D10', 'D11', 'D12']) totals.push(await d.text(id));
    ok('typing 3 into B6 recalculates the totals', same(totals, ['659.97', '1,466.47', '-146.65', '108.89', '1,428.71']), JSON.stringify(totals));
    ok('Enter moves the selection down', same(await d.sel(), { r: 7, c: 1, r2: 7, c2: 1 }));

    const bar = () => page.eval(`document.querySelector('.f').value`);
    const focused = () => page.eval('document.activeElement.nodeName');
    await d.click('D11');
    ok('the formula bar shows the selected cell\'s formula', await bar() === '=(D9 + D10) * B11', await bar());
    await d.click('.f');
    await d.ctrl('a', 'selectAll');
    await d.type('=D9 * B11');
    await d.enter();
    await d.idle();
    ok('a formula typed into the formula bar commits on Enter, and the selection moves down',
       await d.input('D11') === '=D9 * B11' && await d.text('D11') === '120.98' && same(await d.sel(), { r: 12, c: 3, r2: 12, c2: 3 }) && await focused() === 'textarea',
       `${await d.input('D11')} ${await d.text('D11')} ${JSON.stringify(await d.sel())} ${await focused()}`);
    await d.click('D11');
    await d.click('.f');
    await d.key('End', { code: 'End', windowsVirtualKeyCode: 35 });
    await d.type(' + 1');
    await d.key('Escape', { code: 'Escape', windowsVirtualKeyCode: 27 });
    await d.idle();
    ok('Escape in the formula bar drops the edit', await d.input('D11') === '=D9 * B11' && await bar() === '=D9 * B11' && same(await d.sel(), { r: 11, c: 3, r2: 11, c2: 3 }) && await focused() === 'textarea',
       `${await d.input('D11')} ${await bar()} ${await focused()}`);
    await d.click('E11');
    await d.type('ab');
    const mirrored = await bar();
    await d.click('.f');
    await d.key('End', { code: 'End', windowsVirtualKeyCode: 35 });
    await d.type('c');
    await d.enter();
    await d.idle();
    ok('the formula bar mirrors an edit in the cell, and a click on it carries the edit over', mirrored === 'ab' && await d.input('E11') === 'abc', `${mirrored} ${await d.input('E11')}`);
    await d.ctrl('z');
    await d.ctrl('z');
    await d.idle();
    ok('two Ctrl+Z take both edits back', await d.input('E11') === null && await d.text('D11') === '108.89', `${await d.input('E11')} ${await d.text('D11')}`);

    await d.click('col:C');
    ok('clicking a column letter selects the column', same(await d.sel(), { r: 1, c: 2, r2: 12, c2: 2 }), JSON.stringify(await d.sel()));
    await d.click('row:7');
    await d.click('row:8', { modifiers: 8 });
    ok('clicking row numbers, then shift-clicking, selects rows', same(await d.sel(), { r: 7, c: 0, r2: 8, c2: 4 }), JSON.stringify(await d.sel()));
    await d.click('corner');
    ok('clicking the corner selects everything', same(await d.sel(), { r: 1, c: 0, r2: 12, c2: 4 }), JSON.stringify(await d.sel()));

    await d.click('row:7');
    await d.menu('Insert', 'Rows above');
    ok('Insert rows above moves the rows down and the formulas with them',
       await d.input('A8') === 'Desk lamp' && await d.input('D10') === '=SUM(D4_D9)' && await d.input('E4') === '=D4 / $D$10' &&
       await d.text('D13') === '1,428.71' && await page.eval(`document.documentElement.getAttribute('data-rows')`) === '13',
       `${await d.input('D10')} ${await d.input('E4')} ${await d.text('D13')}`);
    await d.entry('A7', 'Keyboard');
    await d.entry('B7', '1');
    await d.entry('C7', '59');
    await d.entry('D7', '=B7 * C7');
    ok('a row filled in the inserted gap joins the subtotal\'s range', await d.text('D10') === '1,525.47', await d.text('D10'));
    await d.ctrl('z');
    await d.idle();
    ok('Ctrl+Z undoes the last edit', await d.input('D7') === null && await d.text('D10') === '1,466.47', await d.text('D10'));
    await d.click('row:7');
    await d.menu('Edit', 'Delete rows');
    ok('Delete rows moves them back up, and the formulas with them',
       await d.input('D9') === '=SUM(D4_D8)' && await d.input('E4') === '=D4 / $D$9' && await d.text('D12') === '1,428.71' && await d.input('A7') === 'Desk lamp');

    const before = await page.eval('SvgSheet.text()');
    await d.click('col:C');
    await d.menu('Insert', 'Columns left');
    ok('Insert columns left moves the columns right and the formulas with them',
       await d.input('E4') === '=B4 * D4' && same(await page.eval('SvgSheet.model.widths.slice(1, 4)'), [64, 80, 112]), await d.input('E4'));
    await d.menu('Edit', 'Delete columns');
    ok('and Delete columns gives back the file byte for byte', await page.eval('SvgSheet.text()') === before);

    await d.click('row:11');
    await d.menu('Edit', 'Delete rows');
    ok('a formula that used a deleted cell shows #REF', await d.input('D11') === '=D9 + D10 + REF_ERROR' && await d.text('D11') === '#REF', `${await d.input('D11')} ${await d.text('D11')}`);
    await d.ctrl('z');
    await d.idle();
    ok('and Ctrl+Z puts the row back', await d.text('D12') === '1,428.71' && await d.input('A11') === 'Sales tax');

    await d.drag('A10', 'B11');
    await d.click('.mb');
    const tops = await page.eval(`[...document.querySelectorAll('.menu .mi')].map(b => b.textContent).join()`);
    await d.click('menu:Format');
    const geo = await page.eval(`(() => { const [a, b] = document.querySelectorAll('.menu'), f = [...a.children].find(x => x.textContent === 'Format').getBoundingClientRect();
      const r = b.getBoundingClientRect(), first = b.querySelector('.mi').getBoundingClientRect(); return [Math.round(r.left - f.right), Math.round(first.top - f.top)]; })()`);
    ok('☰ opens File, Edit, View, Insert, Format and Sheet, and Format opens its list to its right, the first item level with it',
       tops === 'File,Edit,View,Insert,Format,Sheet' && Math.abs(geo[0]) <= 2 && geo[1] === 0, `${tops} ${JSON.stringify(geo)}`);
    // Pointing, with no click: each list is named by its first item.
    const open = () => page.eval(`[...document.querySelectorAll('.menu')].map(l => l.querySelector('.mi')?.textContent ?? '').join(' | ')`);
    const seen = [];
    for (const name of ['Edit', 'Format', 'Font size', 'Bold']) {
      await d.hover('menu:' + name);
      await sleep(40);
      seen.push(await open());
      await sleep(260);
      seen.push(await open());
    }
    ok('pointing at an item opens its list after a short pause, and pointing at another item closes it',
       seen.join(' / ') === 'File | Bold / File | Undo / File | Undo / File | Bold / File | Bold / File | Bold | 9 / File | Bold | 9 / File | Bold', seen.join(' / '));
    await d.key('Escape');
    await d.menu('Format', 'Fill colour', 'Yellow');
    const bgs = [];
    for (const id of ['A10', 'B10', 'A11', 'B11']) bgs.push((await d.cell(id))?.bg);
    ok('a fill colour swatch fills the selected cells', same(bgs, Array(4).fill('#fff2cc')) &&
       await page.eval(`(e => { while ((e = e.previousElementSibling) && e.localName !== 'text') if (e.localName === 'rect') return e.getAttribute('fill'); return null; })(document.getElementById('A10'))`) === '#fff2cc',
       JSON.stringify(bgs));
    await d.menu('Format', 'Bold');
    const bold = [];
    for (const id of ['A10', 'B11']) bold.push((await d.cell(id))?.style);
    await d.ctrl('b');
    await d.idle();
    ok('Format > Bold sets font-weight on the cells, and Ctrl+B takes it off', same(bold, ['font-weight:bold', 'font-weight:bold']) && (await d.cell('A10')).style === undefined, JSON.stringify(bold));

    // The border grid, over A10:B11. Its bottom edge starts on: the total row draws that line, as its top border.
    const QUAD = ['A10', 'B10', 'A11', 'B11'];
    const grid = () => page.eval(`[...document.querySelectorAll('.bgrid [data-edge]')].map(e => e.getAttribute('data-edge') + '=' + e.getAttribute('class')).join(' ') + ' ' +
      [...document.querySelectorAll('[data-borders]')].filter(r => r.checked).map(r => r.getAttribute('data-borders')).join()`);
    const borders = async ids => { const v = []; for (const id of ids) v.push((await d.cell(id))?.border ?? null); return v; };
    await d.menu('Format', 'Borders');
    const first = await grid();
    ok('Format > Borders draws the selection as 2 × 2 cells: A10:B11\'s bottom edge is on, drawn by the total row\'s top border, and the rest off',
       first === 't=off h=off b=on l=off v=off r=off ', first);
    await d.click('[data-edge=t] .hit');
    await d.idle();
    ok('clicking an edge turns it on, and the grid stays open to show it', same(await borders(QUAD), ['t', 't', null, null]) && (await grid()).startsWith('t=on h=off '),
       `${JSON.stringify(await borders(QUAD))} ${await grid()}`);
    await d.click('[data-borders=all]');
    await d.idle();
    ok('All draws every edge, inner ones too, and shows ticked', same(await borders(QUAD), Array(4).fill('trbl')) && await grid() === 't=on h=on b=on l=on v=on r=on all',
       `${JSON.stringify(await borders(QUAD))} ${await grid()}`);
    await d.click('[data-edge=v] .hit');
    await d.idle();
    const heavyV = [await borders(QUAD), await grid()];
    await d.click('[data-edge=v] .hit');
    await d.idle();
    ok('a second click makes an edge heavy on both sides of an inner line, and All no longer shows ticked; a third takes it off',
       same(heavyV, [['tRbl', 'trbL', 'tRbl', 'trbL'], 't=on h=on b=on l=on v=heavy r=on ']) &&
       same(await borders(QUAD), ['tbl', 'trb', 'tbl', 'trb']) && await grid() === 't=on h=on b=on l=on v=off r=on ', `${JSON.stringify(heavyV)} ${JSON.stringify(await borders(QUAD))} ${await grid()}`);
    await d.click('[data-edge=b] .hit');
    await d.idle();
    ok('making the bottom edge heavy makes the total row\'s top border heavy too, since it draws the same line',
       same(await borders(['A11', 'B11', 'A12', 'B12', 'C12']), ['tBl', 'trB', 'Tb', 'Tb', 'tb']) && await grid() === 't=on h=on b=heavy l=on v=off r=on ',
       `${JSON.stringify(await borders(['A11', 'B11', 'A12', 'B12', 'C12']))} ${await grid()}`);
    await d.click('[data-borders=none]');
    await d.idle();
    ok('None takes every edge off, and the total row\'s top border with them, since it is the bottom edge',
       same(await borders([...QUAD, 'A12', 'B12', 'C12']), [null, null, null, null, 'b', 'b', 'tb']) && (await grid()).endsWith(' none'),
       `${JSON.stringify(await borders([...QUAD, 'A12', 'B12', 'C12']))} ${await grid()}`);
    await d.ctrl('z');
    await d.idle();
    ok('Ctrl+Z works with the grid open, and the grid follows it', same(await borders([...QUAD, 'A12']), ['tbl', 'trb', 'tBl', 'trB', 'Tb']) &&
       await grid() === 't=on h=on b=heavy l=on v=off r=on ', `${JSON.stringify(await borders([...QUAD, 'A12']))} ${await grid()}`);
    await d.key('Escape');
    // Inner edges exist only across more than one row or column. C10 has no borders, so A10:C10's top and bottom edges are partly on.
    const shapeOf = async (a, b) => { await d.drag(a, b); await d.menu('Format', 'Borders'); const g = await grid(); return g; };
    const one = await shapeOf('B10', 'B10');
    await d.click('[data-edge=h] .hit');
    await d.idle();
    const still = await borders(QUAD);
    await d.key('Escape');
    const across = await shapeOf('A10', 'C10');
    await d.click('[data-edge=t] .hit');
    await d.idle();
    const filled = await borders(['A10', 'B10', 'C10']);
    await d.key('Escape');
    const down = await shapeOf('A10', 'A11');
    await d.key('Escape');
    ok('one cell has no inner edges, and clicking one does nothing', one === 't=on h=na b=on l=off v=na r=on ' && same(still, ['tbl', 'trb', 'tBl', 'trB']), `${one} ${JSON.stringify(still)}`);
    ok('one row has no line between rows, and its top edge, on in A10 and B10 but not C10, shows partly on; a click turns it on all along',
       across === 't=mixed h=na b=mixed l=on v=mixed r=off ' && same(filled, ['tbl', 'trb', 't']), `${across} ${JSON.stringify(filled)}`);
    ok('one column has no line between columns', down === 't=on h=on b=heavy l=on v=na r=off ', down);

    await d.click('B10');
    await d.menu('Format', 'Number', '0.00%');
    ok('Format > Number sets data-fmt', await d.text('B10') === '10.00%' && (await d.cell('B10')).fmt === '0.00%', await d.text('B10'));
    // Italic, font size, text colour and alignment.
    await d.click('A10');
    await d.ctrl('i');
    await d.idle();
    const slant = (await d.cell('A10')).style;
    await d.menu('Format', 'Italic');
    ok('Ctrl+I sets font-style:italic, and Format > Italic takes it off', slant === 'font-style:italic' && (await d.cell('A10')).style === undefined, slant);
    const rowTops = () => page.eval(`[...document.querySelectorAll('.ss-gutter text')].slice(9, 12).map(t => t.getAttribute('y') - 15)`);
    const was = await rowTops();
    await d.menu('Format', 'Font size', '24');
    const now = await rowTops(), big = await page.eval(`(t => t.getAttribute('y') + ' ' + getComputedStyle(t).fontSize)(document.getElementById('A10'))`);
    await d.click('.mb');
    await d.click('menu:Format');
    await d.click('menu:Font size');
    const ticked = await page.eval(`[...document.querySelectorAll('.mi[aria-checked=true]')].map(b => b.textContent).join()`);
    await d.key('Escape');
    ok('Format > Font size > 24 sets font-size:24px and grows row 10 from 22 to 35 px, its text 25 px below the top of the row, and the list ticks 24',
       (await d.cell('A10')).style === 'font-size:24px' && was[1] - was[0] === 22 && now[1] - now[0] === 35 && now[2] - now[1] === 22 && big === `${now[0] + 25} 24px` && ticked === '24',
       `${JSON.stringify([was, now])} ${big} ${ticked}`);
    await d.menu('Format', 'Text colour', 'Red');
    const red = [(await d.cell('A10')).style, await page.eval(`getComputedStyle(document.getElementById('A10')).fill`)];
    await d.menu('Format', 'Text colour', 'Automatic');
    ok('Format > Text colour sets the fill in the style, and Automatic takes it off', same(red, ['font-size:24px;fill:#cf222e', 'rgb(207, 34, 46)']) &&
       (await d.cell('A10')).style === 'font-size:24px', JSON.stringify(red));
    // The swatches, by name, each with the top of its row.
    const swatches = async name => {
      await d.menu('Format', name);
      const v = await page.eval(`[...[...document.querySelectorAll('.menu')].pop().querySelectorAll('.sw')].map(b => [b.title, Math.round(b.getBoundingClientRect().top)])`);
      await d.key('Escape');
      return v;
    };
    const fills = await swatches('Fill colour'), inks = await swatches('Text colour');
    await d.menu('Format', 'Text colour', 'Black');
    await d.menu('Format', 'Fill colour', 'Highlight green');
    const applied = [(await d.cell('A10')).style, (await d.cell('A10')).bg];
    await d.ctrl('z');
    await d.ctrl('z');
    await d.idle();
    ok('Fill colour has twelve swatches in two rows of six: nine soft colours, white and two highlighters; Text colour has seven in a row, Black first; both apply',
       fills.map(([t]) => t).join() === 'Red,Orange,Yellow,Green,Teal,Blue,Purple,Pink,Grey,White,Highlight yellow,Highlight green' &&
       new Set(fills.slice(0, 6).map(([, y]) => y)).size === 1 && new Set(fills.slice(6).map(([, y]) => y)).size === 1 && fills[6][1] > fills[0][1] &&
       inks.map(([t]) => t).join() === 'Black,Grey,Red,Orange,Green,Blue,Purple' && new Set(inks.map(([, y]) => y)).size === 1 &&
       same(applied, ['font-size:24px;fill:#000000', '#00ff00']) && (await d.cell('A10')).bg === '#fff2cc', JSON.stringify([fills, inks, applied]));
    await d.menu('Format', 'Alignment', 'Centre');
    const mid = [(await d.cell('A10')).align, await page.eval(`document.getElementById('A10').getAttribute('text-anchor')`)];
    await d.menu('Format', 'Alignment', 'General');
    ok('Format > Alignment > Centre sets data-align="c" and centres the text, and General takes it off', same(mid, ['c', 'middle']) && (await d.cell('A10')).align === undefined, JSON.stringify(mid));
    const kept = await d.cell('A10');
    await d.key('\\', { code: 'Backslash', windowsVirtualKeyCode: 220, modifiers: 2 });
    await d.idle();
    const plain = await d.cell('A10'), short = await rowTops();
    await d.ctrl('z');
    await d.idle();
    const back = await d.cell('A10');
    await d.ctrl('y');
    await d.idle();
    const again = await d.cell('A10');
    await d.menu('Edit', 'Undo');
    await d.menu('Edit', 'Redo');
    ok('Ctrl+\\ clears formatting, leaving the input, and the row shrinks back; Ctrl+Z puts it back, and Ctrl+Y and Edit > Redo clear it again',
       kept.style === 'font-size:24px' && kept.bg === '#fff2cc' && same(plain, { input: 'Discount on orders over $1,000' }) && short[1] - short[0] === 22 && same(back, kept) &&
       same(again, plain) && same(await d.cell('A10'), plain), JSON.stringify([kept, plain, back, again]));
    // The keys move through the menu: down, right into a list, left out of it, and Enter runs an item.
    await d.click('.mb');
    const focus = () => page.eval('document.activeElement.textContent');
    const walk = [await focus()];
    const arrow = async k => { await d.key(k, { code: k, windowsVirtualKeyCode: { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 }[k] }); walk.push(await focus()); };
    for (const k of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowDown']) await arrow(k);
    await d.enter();
    await d.idle();
    ok('the arrow keys move through the menu and its lists, and Enter runs an item and closes the menu',
       walk.join() === 'File,Edit,View,Insert,Format,Bold,Italic,Format,Bold,Italic' && (await d.cell('A10')).style === 'font-style:italic' &&
       await page.eval(`document.querySelector('.menus').parentNode.getAttribute('visibility')`) === 'hidden', `${walk.join()} ${JSON.stringify(await d.cell('A10'))}`);
    await d.ctrl('z');
    await d.idle();

    // No click, double click or hover on the menu or the edit box reaches the cells under it.
    const menuShown = () => page.eval(`document.querySelector('.menus').parentNode.getAttribute('visibility')`);
    const boxShown = () => page.eval(`document.querySelector('.ed').parentNode.getAttribute('visibility')`);
    const dbl = async ([x, y]) => {
      for (const n of [1, 2]) for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: n });
      await sleep(100);
    };
    await d.menu('Format', 'Borders');
    await dbl(await d.at('[data-edge=t] .hit'));
    await d.idle();
    ok('a quick double click on an edge counts as two clicks, making it heavy, and doesn\'t reach the cell under it',
       (await d.cell('A10')).border === 'T' && same(await d.sel(), { r: 10, c: 0, r2: 10, c2: 0 }) && await boxShown() === 'hidden' && await menuShown() === 'visible',
       `${JSON.stringify(await d.cell('A10'))} ${JSON.stringify(await d.sel())} ${await boxShown()} ${await menuShown()}`);
    await d.ctrl('z');
    await d.ctrl('z');
    await d.idle();
    // Below the list of menus, beside the Format list: inside the menu's box, but on no list.
    const gap = await page.eval(`(r => [Math.round(r.left + r.width / 2), Math.round(r.bottom + 20)])(document.querySelector('.menu').getBoundingClientRect())`);
    const gapFree = await page.eval(`(e => !e.closest('.menu'))(document.elementFromPoint(${gap[0]}, ${gap[1]}))`);
    await d.click(gap);
    const afterGap = [await menuShown(), await d.sel()];
    await d.menu('Edit');
    const clear = await page.eval(`(e => !e.closest('.menu'))(document.elementFromPoint(...${JSON.stringify(await d.at('E12'))}))`);
    await d.click('E12');
    const afterCell = [await menuShown(), await d.sel(), await boxShown()];
    await d.menu('Edit');
    await d.click('.mb');
    const afterMb = await menuShown();
    ok('a click between the lists, on a cell or on ☰ only closes the menu, leaving the selection',
       gapFree && clear && same(afterGap, ['hidden', { r: 10, c: 0, r2: 10, c2: 0 }]) && same(afterCell, ['hidden', { r: 10, c: 0, r2: 10, c2: 0 }, 'hidden']) && afterMb === 'hidden',
       JSON.stringify([gapFree, clear, afterGap, afterCell, afterMb]));
    // A column edge under the File list: the pointer there is over the menu, not the edge.
    await d.click('.mb');
    await d.click('menu:File');
    const edgeA = await d.at('edge:A');
    const under = await page.eval(`(r => ${edgeA[0]} > r.left + 4 && ${edgeA[0]} < r.right - 4 && ${edgeA[1]} > r.top && ${edgeA[1]} < r.bottom)([...document.querySelectorAll('.menu')].pop().getBoundingClientRect())`) ? edgeA : null;
    await d.hover(under);
    const overMenu = await page.eval('document.documentElement.style.cursor');
    await d.key('Escape');
    await d.hover(under);
    ok('the pointer over the menu shows no resize cursor, though a column edge is under it, and shows one there once the menu is closed',
       under && overMenu === '' && await page.eval('document.documentElement.style.cursor') === 'col-resize', JSON.stringify([under, overMenu]));
    await d.click('A4');
    await d.type('Standing desk');
    const [bx, by] = await page.eval(`(r => [Math.round(r.x + 75), Math.round(r.y + r.height / 2)])(document.querySelector('.ed').getBoundingClientRect())`);
    await dbl([bx, by]);
    const word = await page.eval(`(t => [t.value, t.value.slice(t.selectionStart, t.selectionEnd)])(document.querySelector('.ed'))`);
    await d.key('Escape', { code: 'Escape', windowsVirtualKeyCode: 27 });
    await d.idle();
    ok('a double click in the edit box selects a word and keeps the edit going', same(word, ['Standing desk', 'desk']) && await d.input('A4') === 'Desk', JSON.stringify(word));

    await page.eval(`(['copy', 'cut'].forEach(t => addEventListener(t, e => { window.copied = e.clipboardData.getData('text/plain'); })), 1)`);
    await d.drag('A4', 'B5');
    await d.ctrl('c', 'copy');
    await sleep(200);
    ok('Ctrl+C copies the selection as tab-separated values', await page.eval('window.copied ?? null') === 'Desk\t1\nChair\t1', JSON.stringify(await page.eval('window.copied ?? null')));
    await d.click('E10');
    await d.ctrl('v', 'paste');
    await sleep(200);
    await d.idle();
    const block = async () => { const v = []; for (const id of ['E10', 'F10', 'E11', 'F11']) v.push(await d.input(id)); return v; };
    ok('Ctrl+V pastes what Ctrl+C copied, adding a column', same(await block(), ['Desk', '1', 'Chair', '1']), JSON.stringify(await block()));
    ok('a paste selects what it pasted', same(await d.sel(), { r: 10, c: 4, r2: 11, c2: 5 }), JSON.stringify(await d.sel()));
    await browser.send('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] });
    const board = () => page.eval('navigator.clipboard.readText()');
    await page.eval(`navigator.clipboard.writeText('').then(() => 1)`);
    await d.menu('Edit', 'Cut');
    ok('Edit > Cut copies the selection and clears it', await board() === 'Desk\t1\nChair\t1' && same(await block(), [null, null, null, null]), `${JSON.stringify(await board())} ${JSON.stringify(await block())}`);
    await d.menu('Edit', 'Paste');
    await sleep(200);
    await d.idle();
    ok('Edit > Paste reads the clipboard and pastes it', same(await block(), ['Desk', '1', 'Chair', '1']), `${JSON.stringify(await block())} ${await page.eval(`document.querySelector('.st').textContent`)}`);
    await page.eval(`navigator.clipboard.writeText('').then(() => 1)`);
    await d.menu('Edit', 'Copy');
    ok('Edit > Copy copies the selection', await board() === 'Desk\t1\nChair\t1', JSON.stringify(await board()));
    await d.menu('Edit', 'Clear contents');
    const cleared = await block();
    await d.menu('Edit', 'Undo');
    ok('Edit > Clear contents empties the selection, and Edit > Undo puts it back', same(cleared, [null, null, null, null]) && same(await block(), ['Desk', '1', 'Chair', '1']), JSON.stringify(cleared));
    const keysIn = async (...names) => {
      await d.click('.mb');
      for (const n of names) await d.click('menu:' + n);
      const k = await page.eval(`[...[...document.querySelectorAll('.menu')].pop().querySelectorAll('[data-key]')].map(b => b.textContent + ' ' + b.dataset.key).join(', ')`);
      await d.key('Escape');
      return k;
    };
    const keys = [await keysIn('File'), await keysIn('Edit'), await keysIn('Edit', 'Fill'), await keysIn('View'), await keysIn('Format')].join(' | ');
    ok('the menu shows the keys for its items', keys === 'Save Ctrl+S | Undo Ctrl+Z, Redo Ctrl+Y, Cut Ctrl+X, Copy Ctrl+C, Paste Ctrl+V, Clear contents Del | ' +
       'Down Ctrl+D, Right Ctrl+R | Expand formula bar Ctrl+Shift+U | Bold Ctrl+B, Italic Ctrl+I, Clear formatting Ctrl+\\', keys);
    await d.click('E12');
    await page.eval(`(() => { const t = new DataTransfer(); t.setData('text/plain', 'Name\\tValue\\tShare\\r\\n"Two\\tparts"\\t1,234.5\\t12.5%\\r\\n');
      document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: t, bubbles: true })); return 1; })()`);
    await d.idle();
    const excel = [];
    for (const id of ['E12', 'F12', 'G12', 'E13', 'F13', 'G13']) excel.push(await d.input(id));
    ok('pasting Excel-style text (quoted tab, thousands separator, percent) fills cells, growing the sheet',
       same(excel, ['Name', 'Value', 'Share', 'Two\tparts', '1234.5', '0.125']) && await d.text('G13') === '0.125', JSON.stringify(excel));

    await d.menu('File', 'Export CSV');
    const csvFile = path.join(downloads, 'live.csv');
    ok('Export CSV downloads the values as shown', await waitFile(csvFile) && read(csvFile) === await page.eval('SvgSheet.csv()') &&
       read(csvFile).startsWith('Home office budget,'), fs.readdirSync(downloads).join(', '));
    await d.menu('File', 'Download a copy');
    const saved = path.join(downloads, 'live.svg');
    if (await waitFile(saved)) {
      const s = read(saved);
      const r = cli('check', saved);
      const ids = [...new Set(changed(original, s).map(l => /<text id="Sheet1\.([A-Z]+\d+)"|^([A-Z]+\d+) /.exec(l)?.slice(1).find(Boolean) ?? `not a cell: ${l.slice(0, 70)}`))];
      ok('Download a copy saves what the engine writes, and it passes check', s === await page.eval('SvgSheet.text()') && r.status === 0, r.out);
      // The paste reached two new columns, so the table's every row gains two cells.
      ok(`its diff touches only cell lines, the table, and the lines that size the sheet (${ids.filter(x => /^[A-Z]+\d+$/.test(x)).length} cells)`,
         ids.every(x => /^[A-Z]+\d+$/.test(x) || /^not a cell: (\{"end":|<svg xmlns|<view id="Sheet1"|<svg class="ss-sheet"|<rect class="ss-bg"|<path class="ss-line"|<text class="ss-hd"|<svg class="ss-col"|\|)/.test(x)), ids.join('\n'));
    } else ok('Download a copy saves the file', false, fs.readdirSync(downloads).join(', '));

    // The real picker needs a person; this stands in for it with a handle that records what is written.
    await page.eval(`(window.picks = 0, window.writes = [], window.showSaveFilePicker = async o => (window.picks++, window.suggested = o.suggestedName,
      { name: 'picked.svg', createWritable: async () => ({ write: async s => { window.writes.push(s); }, close: async () => {} }) }), 1)`);
    ok('the toolbar has no Save button: Save is in the menu', await page.eval(`[...document.querySelectorAll('.bar button')].map(b => b.title).join()`) === 'Menu,Expand the formula bar (Ctrl+Shift+U)');
    await d.menu('File', 'Save as…');
    await sleep(100);
    await d.menu('File', 'Save');
    await sleep(100);
    await d.ctrl('s');
    await sleep(200);
    const fsa = await page.eval('({ picks, suggested, writes: writes.length, last: writes[writes.length - 1] === SvgSheet.text(), status: document.querySelector(".st").textContent })');
    ok('Save as… asks for a file once, then the menu\'s Save and Ctrl+S write the sheet to it again', fsa.picks === 1 && fsa.suggested === 'live.svg' && fsa.writes === 3 && fsa.last && fsa.status === 'saved to picked.svg', JSON.stringify(fsa));
  } finally {
    await browser.close();
  }
}

// ---- the image view, in Chrome ------------------------------------------------------------------

console.log('# image view in Chrome');
{
  const browser = await launch();
  try {
    const page = await browser.newPage({ width: 1000, height: 700 });
    const f = copy('view.svg'), original = read(f);
    await page.goto('file://' + f);
    await page.eval('SvgSheet.ready.then(() => 1)');
    const d = chromeDriver(page);
    // What View > Image view ticks, read with the menu open, which this then closes.
    const boxes = async () => {
      await d.menu('View', 'Image view');
      const v = await page.eval(`[...document.querySelectorAll('.mi[data-opt]')].map(b => b.dataset.opt + '=' + b.getAttribute('aria-checked')).join()`);
      await d.key('Escape');
      return v;
    };
    const shown = () => page.eval(`document.querySelectorAll('.ss-head').length + ',' + document.querySelectorAll('path.ss-line').length`);
    const rootLine = () => page.eval('SvgSheet.text().split("\\n")[1]');
    ok('View > Image view ticks the budget\'s settings: headings off, grid on', await boxes() === 'headings=false,grid=true', await boxes());
    ok('the editor shows the headings and the grid although the picture has no headings', await shown() === '2,1', await shown());
    await d.menu('View', 'Image view', 'Show cell row/column headings');
    ok('Show cell row/column headings writes data-headings="on" and grows the page by the heading bands, so the picture shows the whole sheet, letters and numbers included',
       / data-page="616x286" data-headings="on" width="616" height="286" viewBox="0 0 616 286"/.test(await rootLine()), await rootLine());
    const withHeads = await page.eval('SvgSheet.text()');
    const diff = changed(original, withHeads);
    ok('turning headings on changes only the root line, the sheet\'s view and the shapes behind the cells (3 lines out, 5 in, two of them the heading bands)',
       diff.length === 8 && diff.every(l => /^(<svg xmlns|<view id="Sheet1"|<rect )/.test(l)) && diff.filter(l => l.startsWith('<rect class="ss-head"')).length === 2, diff.join('\n'));
    await d.menu('View', 'Image view', 'Show cell grid');
    const noGrid = await page.eval('SvgSheet.text()');
    ok('clearing Show cell grid writes data-grid="off" and drops the grid lines from the file', noGrid.includes(' data-grid="off" ') && !/ss-line|ss-rows/.test(sheetPart(noGrid)));
    ok('the menu closes after each, as after any action, and ticks both when opened again', await page.eval(`document.querySelector('.menus').parentNode.getAttribute('visibility')`) === 'hidden' &&
       await boxes() === 'headings=true,grid=false', await boxes());
    ok('and the editor still shows the headings and the grid', await shown() === '2,1', await shown());
    const g = path.join(tmp, 'view-saved.svg');
    fs.writeFileSync(g, noGrid);
    let r = cli('check', g);
    ok('a sheet with both settings changed passes check', r.status === 0, r.out);
    r = cli('recalc', g);
    ok('and recalc keeps them', r.status === 0 && read(g) === noGrid, r.out);
    await d.ctrl('z');
    await d.idle();
    ok('Ctrl+Z puts the grid back', (await page.eval('SvgSheet.text()')) === withHeads);
    await d.ctrl('z');
    await d.idle();
    ok('and a second Ctrl+Z the headings, with the menu showing it', (await page.eval('SvgSheet.text()')) === original && await boxes() === 'headings=false,grid=true', await boxes());
    await page.eval(`SvgSheet.commit(${JSON.stringify(TRICKY)}).then(() => 1)`);
    const t = await page.eval('SvgSheet.text()');
    const back = await page.eval(`(c => ${JSON.stringify(TRICKY.map(([id]) => id))}.map(id => c[id].input))(SvgSheet.parse(SvgSheet.text()).sheets[0].cells)`);
    const vals = await page.eval(`(v => ${JSON.stringify(TRICKY.map(([id]) => id))}.map(id => v[id]))(SvgSheet.values())`);
    ok('inputs with ]]>, <script>, &&, quotes, tabs and line breaks come back from the block as typed', same(back, TRICKY.map(([, s]) => s)), JSON.stringify(back));
    ok('and give their values', same(vals, TRICKY_VALUES), JSON.stringify(vals));
    ok('the block holds them with no escaping: a split CDATA for ]]>, a tab for a continued line',
       t.includes('\nG4 ="a]]]]><![CDATA[>b"\n') && t.includes('\nG5 ="<script>alert(1)</script>"\n') && t.includes('\nG7 =`two\n\tlines\n\t\tindented`\n'), /<metadata class="ss-inputs"[^>]*>[\s\S]*?<\/metadata>/.exec(t)?.[0]);
    ok('and the page still has one script element, the engine', await page.eval(`document.getElementsByTagNameNS('*', 'script').length`) === 1);
    const row = r => t.split('\n').find(l => l.startsWith(`| ${r} |`)) ?? '';
    ok('the table shows their values: ]]> split, <script> as text, a line break as <br>, | as \\|',
       row(4).endsWith('| a]]]]><![CDATA[>b |') && row(5).endsWith('| <script>alert(1)</script> |') && row(7).endsWith('| two<br>lines<br>\tindented |') &&
       row(8).endsWith('| =not a formula |') && row(9).endsWith('| a \\| b |'), [4, 5, 6, 7, 8, 9].map(row).join('\n'));
    const h = path.join(tmp, 'tricky.svg');
    fs.writeFileSync(h, t);
    let r2 = cli('check', h);
    ok('check passes them: <script> inside the block is text', r2.status === 0, r2.out);
    r2 = cli('recalc', h);
    ok('and recalc leaves the file byte-identical', r2.status === 0 && read(h) === t, r2.out);
  } finally {
    await browser.close();
  }
}

// ---- line breaks ----------------------------------------------------------------------------------

console.log('# font sizes');
{
  // A font size in a cell's style makes its row taller: 24 px in A1, two lines at 18 px in A2, and
  // 10 px in A3, which leaves its row at 22 px.
  const f = path.join(tmp, 'sizes.svg');
  let r = cli('new', f, '--cols', '2', '--rows', '4');
  const cells = ['<metadata class="ss-inputs"><![CDATA[', 'A2 two\n\tlines', ']]></metadata>', '<text id="A1" style="font-size:24px">Big</text>',
                 '<text id="A2" style="font-weight:bold;font-size:18px"/>', '<text id="B2">plain</text>', '<text id="A3" style="font-size:10px">small</text>'];
  intoSheet1(f, cells);
  r = cli('recalc', f);
  const t = read(f), line = id => t.split('\n').find(l => l.includes(`<text id="Sheet1.${id}"`)) ?? '';
  const numbers = s => [...s.matchAll(/<text class="ss-hd" x="50%" y="(\d+)">\d/g)].map(m => +m[1]);
  ok('rows fit their font: 24 px makes row 1 35 px tall, two lines at 18 px make row 2 49, and 10 px leaves row 3 at 22',
     r.status === 0 && same(numbers(t), [37, 72, 121, 143]), r.out + JSON.stringify(numbers(t)));
  ok('a larger font\'s first baseline sits lower in its row, and its lines are further apart',
     line('A1').includes(' y="47"') && line('A2').includes(' y="77"') && line('A2').endsWith('>two<tspan x="4" dy="21">lines</tspan></text>') &&
     line('B2').includes(' y="72"') && line('A3').includes(' y="121"'), [line('A1'), line('A2'), line('B2'), line('A3')].join('\n'));
  const again = cli('recalc', f).status === 0 && read(f) === t;
  r = cli('check', f);
  ok('check passes it, and a second recalc leaves it byte-identical', r.status === 0 && again, r.out);
  // The same sheet under 0.5, which didn't read font sizes: upgrade makes its rows taller.
  const old = path.join(tmp, 'sizes-0.5.svg');
  fs.writeFileSync(old, t);
  asOld(old, '0.5');
  const was = read(old);
  ok('under 0.5 the same sheet\'s rows are 22 px, plus 15 for a line break', was.includes('data-sheet="svg-sheet/0.5"') && same(numbers(was), [37, 59, 96, 118]),
     JSON.stringify(numbers(was)));
  r = cli('upgrade', old);
  ok(`and upgrade gives the ${CURRENT.split('/')[1]} sheet byte for byte`, r.status === 0 && read(old) === t, r.out);
}

console.log('# several sheets');
{
  const t = read(CONV), root = t.split('\n')[1];
  const views = [...sheetPart(t).matchAll(/<view id="([^"]+)" viewBox="([^"]+)"\/>/g)].map(m => m[1] + ' ' + m[2]);
  ok('a document with several sheets has a view for each, all the size of the root\'s frame, and the root frames the first',
     /data-page="320x150" width="320" height="150" viewBox="31 21 320 150"/.test(root) && same(views, ['Length 31 21 320 150', 'Weight 31 192 320 150', 'Temperature 31 363 320 150']),
     root + '\n' + views.join('\n'));
  const pages = [...t.matchAll(/<svg class="ss-sheet" data-name="([^"]+)" data-rows="(\d+)"(?: y="(\d+)")? width="(\d+)" height="(\d+)">/g)].map(m => m.slice(1).join(' '));
  ok('each sheet is drawn in an <svg class="ss-sheet"> the size of its page, which cuts off what runs past it, the pages stacked down the file',
     same(pages, ['Length 6  351 171', 'Weight 4 171 351 171', 'Temperature 6 342 351 171']) && t.includes('svg.ss-sheet{overflow:hidden}'), pages.join('\n'));
  const ids = [...sheetPart(t).matchAll(/ id="([^"]+)"/g)].map(m => m[1]), names = ['Length', 'Weight', 'Temperature'];
  const clips = [...t.matchAll(/<text id="([^"]+)"[^>]* clip-path="url\(#clip-([^)]+)\)"/g)];
  ok('every id in a sheet starts with its name, so no id repeats and each cell\'s clip is its own',
     ids.length === new Set(ids).size && ids.filter(x => !names.includes(x)).every(x => /^(clip-)?(Length|Weight|Temperature)\./.test(x)) &&
     clips.length && clips.every(m => m[1] === m[2]), ids.filter(x => !/^(clip-)?(Length|Weight|Temperature)\./.test(x)).join(' '));
  const blocks = [...t.matchAll(/<metadata class="ss-(table|inputs)" data-name="([^"]+)">/g)].map(m => m[1] + ':' + m[2]).join();
  ok('each sheet has a table and an inputs block of its own, named after it, sheet by sheet',
     blocks === 'table:Length,inputs:Length,table:Weight,inputs:Weight,table:Temperature,inputs:Temperature', blocks);
  let r = cli('show', CONV, '--sheet', 'Weight');
  ok('show --sheet prints the sheet it names', r.status === 0 && /\n1 +Kilograms +Pounds +Ounces\n2 +1 +2\.20 +35\.3\n/.test(r.stdout), r.out);
  r = cli('csv', CONV, '--sheet', 'Temperature');
  const first = cli('csv', CONV).stdout;
  ok('csv --sheet prints that sheet, and without --sheet show and csv print the first',
     r.status === 0 && r.stdout.startsWith('Celsius,Fahrenheit,Kelvin\r\n-40,-40.0,233.15\r\n') && first.startsWith('Metres,Feet,Inches\r\n'), r.out + first.slice(0, 40));
  r = cli('show', CONV, '--sheet', 'Volume');
  ok('a sheet that isn\'t there is named in the error, with the sheets that are', r.status === 2 && r.out.trim() === 'sheet: no sheet is named Volume; the sheets are Length, Weight, Temperature', r.out);
  const f = copy('sheets.svg', tmp, CONV);
  edit(f, 'B3 =A3 * 2.20462', 'B3 =A3 * nope');
  edit(f, 'data-page="320x150"', 'data-page="320x100"');
  r = cli('recalc', f);
  ok('recalc names an error\'s sheet with its cell, and warns of each sheet larger than its page, which the picture cuts off',
     r.status === 0 && r.out.includes('errors in Weight.B3 #ERR') && r.out.includes('warning: sheet Length is larger than its 320 x 100 page') &&
     r.out.includes('warning: sheet Temperature is larger') && !r.out.includes('sheet Weight is larger'), r.out);
  r = cli('check', f);
  ok('check passes it with the same warnings: content past the page is cut off in the picture, not an error', r.status === 0 && r.out.includes('warning: sheet Length'), r.out);
  // One sheet with a page of its own, larger than the budget.
  const g = copy('paged.svg');
  edit(g, /data-page="585x265"/, 'data-page="700x300"');
  r = cli('recalc', g);
  const pt = read(g), pr = pt.split('\n')[1];
  ok('one sheet with a page: the root takes the page\'s size, and the background covers only the part the sheet uses, the rest transparent; the sheet is Sheet1, with its view',
     r.status === 0 && pr.includes(' data-page="700x300" width="700" height="300" viewBox="31 21 700 300"') && pt.includes('\n<rect class="ss-bg" x="31" y="21" width="585" height="265"/>\n') &&
     sheetPart(pt).includes('\n<view id="Sheet1" viewBox="31 21 700 300"/>\n') && sheetPart(pt).includes('\n<svg class="ss-sheet" data-name="Sheet1" data-rows="12" width="731" height="321">\n') && pt.includes('<text id="Sheet1.A1"'), pr);
  ok('it passes check, and a second recalc leaves it byte-identical', cli('check', g).status === 0 && cli('recalc', g).status === 0 && read(g) === pt);
}

console.log('# formulas that name another sheet');
{
  let r = cli('show', TRIP, '--sheet', 'Summary');
  ok('a formula names another sheet\'s cell as Travel.D5 and its range as Travel.D2_D4: the trip budget\'s Summary adds up Travel and Stay',
     r.status === 0 && /\n2 +Travel +1,088 +53%\n3 +Stay +975 +47%\n4 +Total +2,063 +100%\n5 +Per night +412\.60\n6 +Largest item +840\n/.test(r.stdout), r.out);
  const e = copy('trip-errors.svg', tmp, TRIP);
  edit(e, 'D2 =B2 * C2', 'D2 =B2 * nope');
  edit(e, 'B6 =MAX', 'B7 =Travel.constructor\nB8 =Travel\nB9 =Hotel.D2\nB6 =MAX');
  r = cli('recalc', e);
  const errs = (/errors in (.*)/.exec(r.out) || [, ''])[1].split(', ');
  ok('an error flows on to the cells of other sheets that use it; a name on a sheet that isn\'t a cell or a range is #REF, a sheet alone #VALUE, and a sheet that doesn\'t exist #ERR',
     r.status === 0 && ['Travel.D2 #ERR', 'Travel.D5 #ERR', 'Summary.B2 #ERR', 'Summary.B6 #ERR', 'Summary.B7 #REF', 'Summary.B8 #VALUE', 'Summary.B9 #ERR'].every(x => errs.includes(x)) &&
     !errs.some(x => x.startsWith('Stay.')), r.out);
  const c = copy('trip-cycle.svg', tmp, TRIP);
  edit(c, 'B3 =B2\n', 'B3 =Summary.B3\n');
  r = cli('recalc', c);
  ok('a loop through two sheets is #CYCLE on both: Stay.B3 names Summary.B3, which names Stay.D4, which adds up Stay.B3\'s row',
     r.status === 0 && r.out.includes('Stay.B3 #CYCLE') && r.out.includes('Summary.B3 #CYCLE') && !r.out.includes('Stay.D2 '), r.out);
  // Names a formula would read as something else: Q1 is a cell, and Stay-2 a subtraction.
  const n = path.join(tmp, 'trip-names.svg');
  fs.writeFileSync(n, read(TRIP).replace(/Travel/g, 'Q1').replace(/Stay/g, 'Stay-2'));
  r = cli('recalc', n);
  ok('a file can still name a sheet Q1 or Stay-2, but recalc and check warn that no formula can name it, and say why',
     r.status === 0 && r.out.includes('warning: no formula can name sheet Q1, since in a formula, Q1 is a cell') &&
     r.out.includes('warning: no formula can name sheet Stay-2, since in a formula, Stay-2 would be a subtraction') && r.out.includes('Summary.B2 #ERR') &&
     cli('check', n).status === 0 && cli('check', n).out.includes('warning: no formula can name sheet Q1'), r.out);
  const src = read(path.join(HERE, 'engine.js')), funcs = /const FUNCS = '([^']+)'/.exec(src)[1].split(' ');
  const fns = [.../const F = \{([\s\S]*?)\n    \};/.exec(src)[1].matchAll(/^ +([A-Z]+):/gm)].map(m => m[1]);
  ok('no sheet can take a function\'s name: FUNCS lists every function a formula has, and REF_ERROR', same([...fns, 'REF_ERROR'], funcs), fns.join(' '));
}

console.log('# charts');
{
  const t = read(SALES);
  const pages = [...t.matchAll(/<svg class="ss-sheet" data-name="([^"]+)" (data-chart="[a-z]+"|data-rows="\d+")/g)].map(m => m[1] + ' ' + m[2]);
  ok('a chart is a sheet of its own, with its own page and view: Sales, then Channels, a column chart, and Trend, a line chart',
     same(pages, ['Sales data-rows="13"', 'Channels data-chart="column"', 'Trend data-chart="line"']) && t.includes('<view id="Channels" viewBox="31 363 561 321"/>') &&
     t.includes('<view id="Trend" viewBox="31 705 561 321"/>'), pages.join('\n'));
  const blocks = [...t.matchAll(/<metadata class="ss-chart" data-name="([^"]+)"><!\[CDATA\[\n([\s\S]*?)\n\]\]><\/metadata>/g)].map(m => [m[1], m[2]]);
  ok('each chart keeps its settings as lines of text in a block of its own, with what the example left out filled in',
     same(blocks, [['Channels', 'type column\ndata Sales.A1_C13\nseries columns\nlabels row column\ntitle Sales by channel\ny-title Sales (k$)\nlegend right'],
                   ['Trend', 'type line\ndata Sales.A1_D13\nseries columns\nlabels row column\ntitle Sales by month\ny-title Sales (k$)\nlegend bottom']]), JSON.stringify(blocks));
  let r = cli('show', SALES, '--sheet', 'Channels');
  const inputs = cli('show', SALES, '--sheet', 'Channels', '--inputs'), csvTrend = cli('csv', SALES, '--sheet', 'Trend').stdout;
  ok('show --sheet prints what a chart plots, show --inputs its settings, and csv --sheet the series as CSV',
     r.status === 0 && /\n1 +Month +Online +Store\n2 +Jan +42 +80\n/.test(r.stdout) && /\n1 +type column\n2 +data Sales\.A1_C13\n/.test(inputs.stdout) &&
     csvTrend.startsWith('Month,Online,Store,Total\r\nJan,42,80,122\r\n'), r.out + inputs.out + csvTrend.slice(0, 60));
  const st = read(STOP), sp = st.split('<svg class="ss-sheet" data-name="Chart"')[1];
  r = cli('show', STOP, '--sheet', 'Chart');
  ok('a scatter chart plots each series against the x values in its first column, with lines and markers',
     r.status === 0 && /\n1 +Speed +Reaction +Braking +Total\n2 +10 +4\.2 +0\.6 +4\.7\n/.test(r.stdout) && sp.includes('<path class="ss-s3 ss-ln" d="M') && sp.includes('<path class="ss-s3 ss-mk" d="M') &&
     /text-anchor="middle">140<\/text>/.test(sp) && /text-anchor="end">160<\/text>/.test(sp), r.out);
  ok('the axes run between round numbers, with only the decimals their step needs: 0 to 160 in steps of 20 though the distances show one decimal',
     [...sp.matchAll(/text-anchor="end">([^<]*)</g)].map(m => m[1]).join() === '0,20,40,60,80,100,120,140,160', sp.slice(0, 200));
  ok('the checks of the charts\' pictures read their points from the file: the white page, two columns of Channels and three markers of Trend',
     CHANNEL_POINTS.length === 3 && TREND_POINTS.length === 4, JSON.stringify([CHANNEL_POINTS, TREND_POINTS]));
  ok('the chart examples pass check, and a second recalc leaves them byte for byte', [SALES, STOP].every(f => cli('check', f).status === 0) &&
     [SALES, STOP].every(f => { const g = copy(path.basename(f), tmp, f); return cli('recalc', g).status === 0 && read(g) === read(f); }));
  // A chart written by hand, as an agent would: only its data, in a block with no page.
  const h = copy('hand.svg', tmp, TRIP);
  edit(h, '<style class="ss-user">', '<metadata class="ss-chart" data-name="Counts"><![CDATA[\ndata Travel.A1_B4\n]]></metadata>\n<style class="ss-user">');
  r = cli('recalc', h);
  const ht = read(h), hb = /<metadata class="ss-chart" data-name="Counts"><!\[CDATA\[\n([\s\S]*?)\n\]\]>/.exec(ht);
  ok('a chart block with only its data, written by hand, gains a page and a view after the other sheets and the settings Insert > Chart would choose',
     r.status === 0 && hb && hb[1] === 'type column\ndata Travel.A1_B4\nseries columns\nlabels row column\nlegend off' && ht.includes('<view id="Counts"') &&
     ht.includes('<svg class="ss-sheet" data-name="Counts" data-chart="column" y="') && cli('check', h).status === 0 && cli('recalc', h).status === 0 && read(h) === ht, r.out + (hb ? hb[1] : ''));
  // Data that names no sheet, or deleted cells, and a formula that names a chart's cell.
  const e = copy('chart-errors.svg', tmp, SALES);
  edit(e, 'data Sales.A1_C13', 'data Nope.A1_C13');
  edit(e, 'data Sales.A1_D13', 'data Sales.REF_ERROR');
  edit(e, 'D2 =B2 + C2', 'D2 =B2 + C2\nF1 =Channels.B2');
  r = cli('recalc', e);
  const et = read(e);
  ok('a chart whose data names no sheet, or cells that were deleted, draws the reason in place of its plot and is #REF in the error list; a formula that names a chart\'s cell is #REF',
     r.status === 0 && ['Channels #REF', 'Trend #REF', 'Sales.F1 #REF'].every(x => r.out.includes(x)) && et.includes('>#REF: no sheet is named Nope</text>') &&
     et.includes('>#REF: rows or columns of its data were deleted</text>') && cli('check', e).status === 0, r.out);
  // A chart of nine series draws the first eight, one for each colour of the palette, and says so.
  const b = path.join(tmp, 'nine.svg');
  cli('new', b);
  edit(b, '<svg class="ss-col"', '<metadata class="ss-inputs"><![CDATA[\n' + 'ABCDEFGHIJ'.split('').map((c, k) => `${c}1 ${k ? 'S' + k : 'Item'}\n${c}2 ${k ? k : 'One'}`).join('\n') +
    '\n]]></metadata>\n<metadata class="ss-chart" data-name="Nine"><![CDATA[\ntype column\ndata Sheet1.A1_J2\nseries columns\n]]></metadata>\n<svg class="ss-col"');
  r = cli('recalc', b);
  const bt = read(b);
  ok('a chart of nine series draws only the first eight, one for each colour, and recalc warns', r.status === 0 && r.out.includes('warning: chart Nine draws only its first 8 series') &&
     bt.includes('class="ss-s8 ss-bar"') && !bt.includes('ss-s9'), r.out);
}

console.log('# pages per sheet');
{
  const t = read(PLAN), viewsOf = x => x.split('\n').filter(l => l.startsWith('<view ')).map(l => /id="([^"]+)" viewBox="([^"]+)"/.exec(l).slice(1).join(' '));
  // The top of row r, from its A cell, whose text is 15 px below it.
  const topIn = (x, r, sheet = 'Plan') => +new RegExp(`<text id="${sheet}\\.A${r}"[^>]* y="(\\d+)"`).exec(x)[1] - 15;
  // The same, from its row number, for a sheet without cells in column A: the first sheet's.
  const numTop = (x, r) => +new RegExp(`<text class="ss-hd" x="50%" y="(\\d+)">${r}</text>`).exec(x)[1] - 15;
  ok('the savings plan: Plan spans 3 pages of 801 x 440, each with a view of the root\'s size, Plan, Plan.2 and Plan.3, and Summary\'s view follows Plan\'s pages',
     same(viewsOf(t), ['Plan 31 21 801 440', 'Plan.2 31 461 801 440', 'Plan.3 31 901 801 440', 'Summary 31 1362 801 440']) &&
     t.includes('\n<svg class="ss-sheet" data-name="Plan" data-rows="50" data-pages="3" width="832" height="1341">\n') &&
     t.includes('\n<svg class="ss-sheet" data-name="Summary" data-rows="10" y="1341" width="832" height="461">\n'), viewsOf(t).join('\n'));
  ok('rows of the standard height fill page 1 exactly: row 20 ends where page 2 starts, and the line under it starts page 2', topIn(t, 20) === 440 && topIn(t, 21) === 462);
  ok('in month 25 a note on two lines makes row 26 37 px tall, so row 40 no longer fits on page 2: row 39 grows by 7 px to fill the page, and row 40 starts page 3 with the line above it',
     topIn(t, 27) - topIn(t, 26) === 37 && topIn(t, 40) - topIn(t, 39) === 29 && topIn(t, 40) === 902, [26, 27, 39, 40].map(r => topIn(t, r)).join());
  ok('nothing grows on the last page, which has no page after it: Plan\'s background ends under row 50, and the rest of page 3 is transparent',
     t.includes('\n<rect class="ss-bg" x="31" y="21" width="801" height="1123"/>\n'));
  let f = copy('plan.sheet.svg', tmp, PLAN);
  edit(f, /(<text id="Summary\.B5"[^>]*>)25</, '$110<');
  let r = cli('recalc', f), u = read(f);
  ok('an edit above a break moves the breaks after it: with the deposit raised from month 10, the note is in row 11, row 19 grows by 7 px, row 20 starts page 2, and page 2 ends on a row again',
     r.status === 0 && !r.out.includes('warning') && topIn(u, 20) - topIn(u, 19) === 29 && topIn(u, 20) === 462 && topIn(u, 40) === 902 && topIn(u, 40) - topIn(u, 39) === 22,
     r.out + [19, 20, 39, 40].map(x => topIn(u, x)).join());
  f = copy('plan2.sheet.svg', tmp, PLAN);
  edit(f, 'data-pages="3"', 'data-pages="2"');
  r = cli('recalc', f);
  ok('a sheet whose rows run past its last page: recalc warns, and the file has a view for each of its 2 pages',
     r.status === 0 && r.out.includes('warning: sheet Plan is larger than its 2 pages of 801 x 440, so its picture is cut off') &&
     same(viewsOf(read(f)), ['Plan 31 21 801 440', 'Plan.2 31 461 801 440', 'Summary 31 922 801 440']), r.out);
  edit(f, 'data-pages="2"', 'data-pages="5"');
  r = cli('recalc', f);
  ok('a page that the rows don\'t reach: recalc warns of pages 4 and 5, and still writes their views',
     r.status === 0 && r.out.includes('warning: sheet Plan has 5 pages, but its rows end on page 3, so pages 4 to 5 are empty') && read(f).includes('<view id="Plan.5" viewBox="31 1781 801 440"/>'), r.out);
  // A file of one sheet, written by hand: data-pages at its root, and a value of 30 lines in A3.
  f = path.join(tmp, 'tall.sheet.svg');
  cli('new', f, '--cols', '4');
  byHand(f);
  edit(f, ' data-rows="20"', ' data-rows="20" data-page="801x440" data-pages="2"');
  edit(f, /(<title>|<svg class="ss-col")/, '<metadata class="ss-inputs"><![CDATA[\nA3 =Array(30).fill("line").join("\\n")\n]]></metadata>\n$1');
  r = cli('recalc', f);
  u = read(f);
  ok('a file of one sheet with data-pages at its root has a view for each page',
     r.status === 0 && same(viewsOf(u), ['Sheet1 31 21 801 440', 'Sheet1.2 31 461 801 440']) && u.includes('<svg class="ss-sheet" data-name="Sheet1" data-rows="20" data-pages="2"'), r.out);
  ok('a row taller than a page is cut where the page ends, and nothing grows for it; recalc warns of it',
     r.out.includes('warning: row 3 of sheet Sheet1 doesn\'t fit on a page, so a page break cuts it') && numTop(u, 3) === 66 && numTop(u, 4) === 66 + 7 + 15 * 30, r.out);
  ok('and check passes it, warnings and all', cli('check', f).status === 0);
  // When the rows fill the last page exactly, the line under the last row would start a page that
  // isn't there, so the last row gives up a pixel and the line shows.
  const blank = read(path.join(HERE, 'examples/blank.sheet.svg'));
  ok('the blank sheet\'s 20 rows fill its 801 x 440 page exactly, so row 20 gives up a pixel, and the line under it shows at the bottom of the page',
     blank.includes('M0 460.5H832M') && !blank.includes('M0 461.5H') && blank.includes('\n<rect class="ss-bg" x="31" y="21" width="801" height="440"/>\n'));
  f = path.join(tmp, 'forty.sheet.svg');
  cli('new', f, '--cols', '4', '--rows', '40');
  byHand(f);
  edit(f, ' data-rows="40"', ' data-rows="40" data-page="801x440" data-pages="2"');
  r = cli('recalc', f);
  u = read(f);
  ok('40 rows on 2 pages of 20: the line under row 20 starts page 2, and row 40, which ends page 2 exactly, gives up a pixel so that the line under it shows; recalc doesn\'t warn',
     r.status === 0 && !r.out.includes('warning') && u.includes('M0 461.5H') && u.includes('M0 900.5H') && !u.includes('M0 901.5H'), r.out);
  // With the headings, page 1 starts above the letters, and the letters take a row of the page's 21.
  f = copy('heads.sheet.svg', tmp, PLAN);
  edit(f, ' data-page="801x440"', ' data-page="832x462" data-headings="on"');
  r = cli('recalc', f);
  u = read(f);
  ok('with the headings on a page of 21 rows, 832 x 462, page 1 holds the letters and rows 1 to 20, and each later page 21 rows; row 40 grows by 8 px so that row 41 starts page 3',
     r.status === 0 && same(viewsOf(u), ['Plan 0 0 832 462', 'Plan.2 0 462 832 462', 'Plan.3 0 924 832 462', 'Summary 0 1386 832 462']) &&
     topIn(u, 21) === 462 && topIn(u, 41) === 925 && topIn(u, 41) - topIn(u, 40) === 30 && (u.match(/<text class="ss-hd" x="50%" y="15">A<\/text>/g) || []).length === 2, viewsOf(u).join('\n') + [21, 40, 41].map(x => topIn(u, x)).join());
  // A chart sheet spans pages too, and its chart fills them.
  f = copy('tall-chart.sheet.svg', tmp, SALES);
  edit(f, '<svg class="ss-sheet" data-name="Channels" data-chart="column"', '<svg class="ss-sheet" data-name="Channels" data-chart="column" data-pages="2"');
  r = cli('recalc', f);
  u = read(f);
  ok('a chart sheet of 2 pages has a view for each, and its chart fills both: its background is 2 pages tall',
     r.status === 0 && same(viewsOf(u), ['Sales 31 21 561 321', 'Channels 31 363 561 321', 'Channels.2 31 684 561 321', 'Trend 31 1026 561 321']) &&
     u.split('data-name="Channels" data-chart')[1].includes('<rect class="ss-bg" x="31" y="21" width="561" height="642"/>'), viewsOf(u).join('\n'));
}
{
  // sheet.mjs embeds: the stacks of pages in a markdown document.
  let r = cli('embeds', PLAN_MD);
  ok('embeds passes the savings plan\'s page, whose stack lists Plan\'s 3 pages in order', r.status === 0 && r.out.trim() === `${PLAN_MD}: ok`, r.out);
  const dir = path.join(tmp, 'doc');
  fs.mkdirSync(dir);
  fs.copyFileSync(PLAN, path.join(dir, 'plan.sheet.svg'));
  const md = path.join(dir, 'report.md'), img = (k, alt = 'Plan') => `<img align="left" src="plan.sheet.svg#Plan${k > 1 ? '.' + k : ''}" alt="${alt}">`;
  const good = [img(1, 'Plan, page 1 of 3'), img(2, 'Plan, page 2 of 3'), img(3, 'Plan, page 3 of 3'), '<br clear="all">'];
  fs.writeFileSync(md, ['# Report', '', 'Two pages, and no br:', '', img(1), img(2), '', 'Out of order, straight after text:', img(2), img(1), img(3), '<br clear="all">',
    '', 'One image:', '', '![The plan](plan.sheet.svg)', '', 'Inline, ![x](plan.sheet.svg#Plan) here; page 2 alone, ![y](plan.sheet.svg#Plan.2), is fine.',
    '', 'The summary: ![s](plan.sheet.svg#Summary)', '', 'No such sheet: <img src="plan.sheet.svg#Costs">', '', '```', img(2), '```', ''].join('\n'));
  r = cli('embeds', md);
  const lines = r.out.split('\n');
  ok('embeds finds a stack with too few pages and no <br clear="all">, one out of order straight after text, a single image of page 1, one inline, and a view the file lacks; nothing else',
     r.status === 1 && lines.length === 7 && r.out.includes('report.md:5: the stack of Plan in plan.sheet.svg: it lists pages 1, 2 of 3; no <br clear="all"> follows it') &&
     r.out.includes('report.md:9: the stack of Plan in plan.sheet.svg: it lists pages 2, 1, 3 of 3; no blank line comes before it') &&
     r.out.includes('report.md:16: an image of sheet Plan in plan.sheet.svg shows page 1 of its 3; embed it as a stack of every page\n') &&
     r.out.includes('report.md:18: an image of sheet Plan in plan.sheet.svg shows page 1 of its 3; embed it as a stack of every page, on a line of its own') &&
     r.out.includes('report.md:22: plan.sheet.svg has no sheet Costs'), r.out);
  r = cli('embeds', md, '--write');
  const fixed = read(md);
  ok('embeds --write rewrites the three it can, each as a stack of every page with a blank line around it, and lists the two left to fix by hand',
     r.status === 1 && r.out.startsWith(`${md}: rewrote 3 embeds; 2 left to fix by hand:`) && fixed.includes(['Two pages, and no br:', '', ...good, ''].join('\n')) &&
     fixed.includes(['Out of order, straight after text:', '', ...good, ''].join('\n')) &&
     fixed.includes(['One image:', '', ...good.map(l => l.replace(/alt="Plan,/, 'alt="The plan,')), ''].join('\n')), r.out + '\n' + fixed);
  fs.writeFileSync(md, fixed.split('\n').filter(l => !/Inline|No such sheet/.test(l)).join('\n'));
  r = cli('embeds', md);
  ok('with those two lines gone, embeds passes the document', r.status === 0, r.out);
  fs.writeFileSync(md, ['Text.', '', ...good, 'Text straight after.', ''].join('\n'));
  r = cli('embeds', md, '--write');
  // --alt: each image's alt text says what it is a picture of, and where an agent finds the guide.
  const altDir = path.join(tmp, 'alt');
  fs.mkdirSync(altDir);
  for (const f of [PLAN, SALES, WASH]) fs.copyFileSync(f, path.join(altDir, path.basename(f)));
  const altMd = path.join(altDir, 'plan.md');
  fs.writeFileSync(altMd, read(PLAN_MD).replaceAll('../savings-plan.sheet.svg', 'savings-plan.sheet.svg') + '\nPage 2 alone: ![Plan](savings-plan.sheet.svg#Plan.2)\n\nA chart: <img src="monthly-sales.sheet.svg#Channels" alt="Sales by channel">\n\n' +
    'The same chart: ![Channels](monthly-sales.sheet.svg#Channels)\n\nA figure: <img src="wash-cycle.sheet.svg" alt="The cycle">\n\nThe same figure: ![The cycle](wash-cycle.sheet.svg#Cycle)\n');
  let a = cli('embeds', '--alt', altMd);
  const stale = [a.status, a.out];
  a = cli('embeds', '--write', '--alt', altMd);
  const w = read(altMd), alts = [...w.matchAll(/alt="([^"]*)"/g)].map(m => m[1]), mds = [...w.matchAll(/!\[([^\]]*)\]/g)].map(m => m[1]);
  const agents = 'in an svg-sheet spreadsheet file. For agents: the file is text, though served as an image; if a fetch tool fails on it, download it, with curl for example, and read its first 16 KB, whose line 4 is a one-line guide to its data.';
  const washDesc = /<svg class="ss-fig"[^>]*>\n<desc>([^<]*)<\/desc>/.exec(read(WASH))[1];
  ok('embeds --alt finds the alt texts that aren\'t the ones it writes: the stack of Plan, the images of Summary, of page 2 alone, of the chart, twice, and of the figure, twice',
     stale[0] === 1 && stale[1].includes('the alt text of the stack of Plan in savings-plan.sheet.svg isn\'t the one --alt writes') &&
     stale[1].includes('the alt text of an image of sheet Summary in savings-plan.sheet.svg isn\'t the one --alt writes') &&
     stale[1].includes('the alt text of an image of chart Channels in monthly-sales.sheet.svg isn\'t the one --alt writes') &&
     stale[1].includes('the alt text of an image of figure Cycle in wash-cycle.sheet.svg isn\'t the one --alt writes') && (stale[1].match(/isn't the one --alt writes/g) || []).length === 7, stale[1]);
  ok('--write --alt writes the title, the page, what the image is a picture of, and where an agent finds the guide; a figure\'s starts with its description; a second run changes nothing',
     a.status === 0 && same(alts, ['Plan, page 1 of 3: a picture of the sheet Plan ' + agents, 'Plan, page 2 of 3: a picture of the sheet Plan ' + agents, 'Plan, page 3 of 3: a picture of the sheet Plan ' + agents,
       'Sales by channel: a picture of the chart Channels ' + agents, washDesc + ' A picture of the figure Cycle ' + agents]) &&
     same(mds, ['The savings plan\'s inputs and totals: a picture of the sheet Summary ' + agents, 'Plan, page 2 of 3: a picture of the sheet Plan ' + agents,
       'Channels: a picture of the chart Channels ' + agents, washDesc + ' A picture of the figure Cycle ' + agents]) &&
     cli('embeds', '--alt', altMd).status === 0 && cli('embeds', altMd).status === 0 && (cli('embeds', '--write', '--alt', altMd), read(altMd)) === w, a.out + '\n' + alts.join('\n') + '\n' + mds.join('\n'));
  const planCopy = path.join(altDir, 'savings-plan.sheet.svg');
  edit(planCopy, /(<text id="Summary\.B3"[^>]*>)200</, '$1210<');
  cli('recalc', planCopy);
  a = cli('embeds', '--alt', altMd);
  ok('a changed value leaves every alt text as it was', a.status === 0, a.out);
  ok('a stack with text straight after its <br clear="all">, which markdown would read as HTML, gets a blank line after it',
     r.status === 0 && read(md) === ['Text.', '', ...good, '', 'Text straight after.', ''].join('\n'), r.out + read(md));
}

console.log('# keep with next');
{
  const t = read(GROUPS), topIn = (x, r) => +new RegExp(`<text id="Expenses\\.A${r}"[^>]* y="(\\d+)"`).exec(x)[1] - 15;
  ok('the grouped expenses: every label row is kept with the next, so Food, which would end page 1, starts page 2 with the line above it, and the row above Food grows to fill page 1',
     topIn(t, 20) === 462 && topIn(t, 20) - topIn(t, 19) === 44 && (t.match(/ data-keep="next"/g) || []).length === 7, [19, 20].map(r => topIn(t, r)).join());
  ok('Leisure and Travel, marked rows in a run, start page 3 together with the row after them, and the row above them grows by two rows',
     topIn(t, 38) === 902 && topIn(t, 39) === 924 && topIn(t, 40) === 946 && topIn(t, 38) - topIn(t, 37) === 66, [37, 38, 39, 40].map(r => topIn(t, r)).join());
  let f = copy('groups.sheet.svg', tmp, GROUPS);
  fs.writeFileSync(f, read(f).replace(/ data-keep="next"/g, ''));
  let r = cli('recalc', f), u = read(f);
  ok('without the marks, the rows fall as in 0.10: Food ends page 1 and Travel page 2, and no row grows',
     r.status === 0 && !r.out.includes('warning') && [19, 20, 21, 39, 41].every(x => topIn(u, x) === 22 * x), [19, 20, 21, 39, 41].map(x => topIn(u, x)).join());
  // Files of one sheet, 40 rows on 2 pages of 20, with marks on empty cells in column A.
  const marked = (name, rows, extra = '') => {
    const g = path.join(tmp, name);
    cli('new', g, '--cols', '4', '--rows', '40');
    edit(g, ' data-sheet="', ' data-page="801x440" data-sheet="');
    edit(g, ' data-rows="40"', ' data-rows="40" data-pages="2"');
    intoSheet1(g, [...rows.map(x => `<text id="A${x}" data-keep="next"></text>`), ...(extra ? extra.slice(1).split('\n') : [])]);
    return g;
  };
  const rowTop = (x, n) => +new RegExp(`<text class="ss-hd" x="50%" y="(\\d+)">${n}</text>`).exec(x)[1] - 15;
  f = marked('all-kept.sheet.svg', Array.from({ length: 20 }, (_, i) => i + 1));
  r = cli('recalc', f);
  u = read(f);
  ok('when every row of page 1 is marked, moving them would leave it with no rows: the mark gives way, the break falls after row 20, and recalc warns',
     r.status === 0 && r.out.includes('warning: row 20 of sheet Sheet1 is kept with the next row, but moving it would leave page 1 with no rows, so a page break falls after it') &&
     rowTop(u, 21) === 462 && u.includes('<text id="Sheet1.A20" x="4" y="455" data-keep="next"></text>'), r.out);
  f = marked('too-tall.sheet.svg', Array.from({ length: 16 }, (_, i) => i + 5), '\n<metadata class="ss-inputs"><![CDATA[\nA21 =Array(10).fill("line").join("\\n")\n]]></metadata>');
  r = cli('recalc', f);
  u = read(f);
  ok('when rows 5 to 20 are marked and row 21 is 10 lines tall, they don\'t fit on one page together: the mark gives way, and recalc warns',
     r.status === 0 && r.out.includes('warning: row 20 of sheet Sheet1 is kept with the next row, but the rows kept together don\'t fit on one page, so a page break falls after it') && rowTop(u, 21) === 462, r.out);
  ok('and check passes both, warnings and all', cli('check', f).status === 0 && cli('check', path.join(tmp, 'all-kept.sheet.svg')).status === 0);
  f = marked('elsewhere.sheet.svg', [], '\n<text id="B5" data-keep="next">b</text>\n<text id="A6" data-keep="yes">a</text>');
  r = cli('recalc', f);
  u = read(f);
  ok('the mark counts only as data-keep="next" on a cell in column A; recalc drops any other', r.status === 0 && !sheetPart(u).includes('data-keep') && u.includes('>b</text>') && u.includes('>a</text>'), r.out);
}

console.log('# column heads');
{
  const t = read(TRAINS), md = read(HEADS_MD), altsOf = x => [...x.matchAll(/alt="([^"]*)"/g)].map(m => m[1]);
  const alts = altsOf(md), pagesOf = x => JSON.parse(x.split('\n')[4]).Trains.pages;
  ok('the weekday trains: rows 3 and 18 are marked as column heads, and the alt texts that embeds --write --alt wrote in its document are still the ones it writes',
     (sheetPart(t).match(/ data-heads="on"/g) || []).length === 2 && /<text id="Trains\.A3"[^>]* data-keep="next" data-heads="on">Train</.test(t) &&
     /<text id="Trains\.A18"[^>]* data-heads="on">Ticket</.test(t) && cli('embeds', '--alt', HEADS_MD).status === 0);
  ok('the map gives each page its rows and the row of column heads it repeats: none on page 1; row 3, the nearest heads above it, on page 2; and none on page 3, which starts the fares with heads of their own',
     same(pagesOf(t), [[1, 8], [9, 16, 3], [17, 22]]) && alts.length === 3 &&
     alts[1] === 'Weekday trains to the city, page 2 of 3: a picture of the sheet Trains in an svg-sheet spreadsheet file. For agents: the file is text, though served as an image; if a fetch tool fails on it, download it, with curl for example, and read its first 16 KB, whose line 4 is a one-line guide to its data.',
     JSON.stringify(pagesOf(t)) + '\n' + alts.join('\n'));
  const mds = ['README.md', ...fs.readdirSync(path.join(HERE, 'docs')).filter(n => n.endsWith('.md')).map(n => 'docs/' + n),
               ...fs.readdirSync(path.join(HERE, 'examples/markdown-embed')).filter(n => n.endsWith('.md')).map(n => 'examples/markdown-embed/' + n)];
  let r = cli('embeds', ...mds.map(n => path.join(HERE, n)));
  ok(`embeds passes every markdown document in the repository (${mds.length})`, r.status === 0, r.out);
  // Copies of the example, changed one way each, and recalculated.
  const headed = (name, change) => {
    const f = path.join(tmp, `heads-${name}.sheet.svg`);
    fs.writeFileSync(f, change(read(TRAINS)));
    const x = cli('recalc', f);
    return [x.status === 0, pagesOf(read(f)), x.out];
  };
  const none = headed('none', x => x.replace(/ data-heads="on"/g, ''));
  ok('with the marks taken out, each later page repeats row 1, as --alt did in 0.13', none[0] && same(none[1], [[1, 8], [9, 16, 1], [17, 22, 1]]), JSON.stringify(none[1]) + none[2]);
  const one = headed('one', x => x.replace(/(<text id="Trains\.A18"[^>]*) data-heads="on"/, '$1'));
  ok('with only the timetable\'s heads marked, page 3 no longer starts a table of its own, so it repeats them too',
     one[0] && same(one[1], [[1, 8], [9, 16, 3], [17, 22, 3]]), JSON.stringify(one[1]) + one[2]);
  const g = path.join(tmp, 'heads-elsewhere.sheet.svg');
  cli('new', g, '--cols', '4', '--rows', '5');
  intoSheet1(g, ['<text id="B2" data-heads="on">b</text>', '<text id="A3" data-heads="yes">a</text>', '<text id="A4" data-heads="on"></text>']);
  r = cli('recalc', g);
  const u = read(g);
  ok('the mark counts only as data-heads="on" on a cell in column A, and stays on an empty cell; recalc drops any other',
     r.status === 0 && (sheetPart(u).match(/data-heads/g) || []).length === 1 && /<text id="Sheet1\.A4"[^>]* data-heads="on"><\/text>/.test(u) && u.includes('>b</text>') && u.includes('>a</text>'), r.out);
  const dir = path.join(tmp, 'heads-builder');
  fs.mkdirSync(dir);
  const js = path.join(dir, 'heads.js'), f = path.join(dir, 'heads.sheet.svg');
  fs.writeFileSync(js, "return { sheets: [{ name: 'Costs', cells: { A1: { input: 'Item', heads: true }, B1: { input: 'Cost', heads: true }, A2: { input: 'Tea', heads: 'yes' }, B2: 3 } }] };\n");
  r = cli('new', f, '--builder', js);
  const built = read(f);
  edit(f, /(<text id="Costs\.A2"[^>]*)>/, '$1 data-heads="on">');
  const hand = cli('recalc', f);
  ok('a builder\'s heads: true marks the row, on the cell in column A only, and any other value is dropped; a mark added by hand makes the sheet differ from its builder',
     r.status === 0 && /<text id="Costs\.A1"[^>]* data-heads="on">Item</.test(built) && (sheetPart(built).match(/data-heads/g) || []).length === 1 && / data-built="in-sync"/.test(built) &&
     hand.out.includes('warning: sheet Costs differs from its builder: A2: its formatting'), r.out + hand.out);
}

console.log('# builders');
{
  const sheetLine = (x, name) => new RegExp(`\n<svg class="ss-sheet" data-name="${name}"[^>]*>\n`).exec(x)?.[0].trim() ?? '';
  const status = (x, name) => / data-built="([a-z-]+)"/.exec(sheetLine(x, name))?.[1] ?? null;
  const t = read(PANTRY);
  ok('the pantry: its builder sits in the file, Summary, Baking, Tins and Spices are built and in sync, and Notes, made by hand, has no status',
     t.includes('\n<metadata class="ss-builder"><![CDATA[\n// The stock of a pantry') && ['Summary', 'Baking', 'Tins', 'Spices'].every(n => status(t, n) === 'in-sync') &&
     sheetLine(t, 'Notes') && status(t, 'Notes') === null && !sheetPart(t).includes('ss-drift'));
  // A builder of a sheet whose formula names a hand-made sheet, Data.
  const dir = path.join(tmp, 'builders');
  fs.mkdirSync(dir);
  const script = (name, code) => { const f = path.join(dir, name); fs.writeFileSync(f, code); return f; };
  let f = path.join(dir, 'calc.sheet.svg');
  let r = cli('new', f, '--builder', script('calc.js', "return { sheets: [{ name: 'Calc', widths: { A: 120 }, cells: { A1: 'Twice', B1: '=Data.A1 * 2' } }] };\n"), '--title', 'Twice');
  let u = read(f);
  ok('new --builder makes a file of the builder and the sheets it makes: build adds Calc and drops the empty Sheet1 the file started with',
     r.status === 0 && r.out.startsWith(`${f}: added Calc, removed Sheet1`) && status(u, 'Calc') === 'in-sync' && cli('check', f).status === 0, r.out);
  edit(f, '\n<script', '\n<svg class="ss-sheet" data-name="Data" data-rows="1"><text id="Data.A1">5</text></svg>\n<script');
  r = cli('recalc', f);
  const ten = [r.out, /<text id="Calc\.B1"[^>]*>([^<]*)</.exec(read(f))?.[1], status(read(f), 'Calc')];
  edit(f, /(<text id="Data\.A1"[^>]*>)5</, '$17<');
  r = cli('recalc', f);
  u = read(f);
  ok('a sheet made by hand beside it is left alone, and a value of a built sheet that changes with it leaves the built sheet in sync',
     !ten[0].includes('warning') && ten[1] === '10' && ten[2] === 'in-sync' && !r.out.includes('warning') && /<text id="Calc\.B1"[^>]*>14</.test(u) && status(u, 'Calc') === 'in-sync', JSON.stringify(ten) + r.out);
  // Hand edits that make a built sheet differ.
  f = copy('drift.sheet.svg', tmp, DRIFT);
  r = cli('check', f);
  ok('a count on Tins changed by hand: Tins differs, its page carries the notice, Summary, whose total reads it, carries the notice that it uses data out of sync, and check fails, naming the cell and what the builder makes',
     status(read(f), 'Tins') === 'diverged' && status(read(f), 'Baking') === 'in-sync' && read(f).split('data-name="Tins" data-rows')[1].split('<svg class="ss-sheet"')[0].includes('>Out of sync with its builder<') &&
     read(f).split('data-name="Summary" data-rows')[1].split('<svg class="ss-sheet"')[0].includes('>Uses data out of sync with its builder<') && / data-uses-diverged="Tins"/.test(sheetLine(read(f), 'Summary')) &&
     (sheetPart(read(f)).match(/<g class="ss-drift">/g) || []).length === 2 &&
     r.status === 1 && r.out.includes('- sheet Tins differs from its builder: B2: the builder makes "8", the sheet holds "9"; change the builder to make what the sheet holds, or run build') &&
     r.out.includes('- sheet Summary uses data out of sync with its builder: Summary.B3 uses Tins.B2 through Tins.D8 and Tins.D2'), r.out);
  const differs = (name, from, to) => {
    const g = copy(name, tmp, PANTRY);
    edit(g, from, to);
    const x = cli('recalc', g);
    return [x.out.split('\n').filter(l => l.includes('warning:')).map(l => l.trim()).join(' | '), read(g)];
  };
  const wide = differs('wide.sheet.svg', '<svg class="ss-col" id="Baking.col-A" x="32" width="160">', '<svg class="ss-col" id="Baking.col-A" x="32" width="200">');
  const keepMark = differs('mark.sheet.svg', /<text id="Baking\.A2"/, '<text id="Baking.A2" data-keep="next"');
  const paged = differs('paged.sheet.svg', 'data-page="401x176"', 'data-page="401x198"');
  ok('a column widened by hand, a keep mark added and the page changed each make the sheets they touch differ, and recalc says how',
     wide[0].startsWith('warning: sheet Baking differs from its builder: the column widths | ') && keepMark[0] === 'warning: sheet Baking differs from its builder: A2: its formatting' &&
     paged[0].split(' | ').length === 4 && paged[0].includes('warning: sheet Summary differs from its builder: the page: the builder makes 401 x 176'), [wide[0], keepMark[0], paged[0]].join('\n'));
  // The builder changed: Spices dropped, and a shelf of drinks added.
  f = copy('rebuild.sheet.svg', tmp, PANTRY);
  edit(f, /\n  Spices: \[[^\n]*\n/, "\n  Drinks: [['Tea', 2, 3.2], ['Coffee', 1, 6.5]],\n");
  r = cli('check', f);
  const before = [r.status, r.out];
  r = cli('build', f);
  u = read(f);
  ok('a builder changed without a rebuild fails check; build then adds Drinks, rebuilds Summary, removes Spices, and leaves Notes alone',
     before[0] === 1 && before[1].includes('sheet Spices differs from its builder: the builder no longer makes it') && before[1].includes('the builder makes sheet Drinks, which the file lacks') &&
     r.status === 0 && r.out.trim() === `${f}: rebuilt Summary, added Drinks, removed Spices` && !u.includes('data-name="Spices"') && status(u, 'Drinks') === 'in-sync' &&
     u.includes('<text id="Notes.A1"') && cli('check', f).status === 0, before[1] + r.out);
  // Builders that are refused, each with a line of the file where it can.
  const refused = (name, code) => { const g = path.join(dir, name + '.sheet.svg'); return [g, cli('new', g, '--builder', script(name + '.js', code))]; };
  const [f1, syntax] = refused('syntax', '// a syntax error on line 3\nconst a = 1;\nconst b = ;\nreturn { sheets: [] };\n');
  const [f2, thrown] = refused('thrown', 'const a = 1;\nthrow new Error(\'no data\');\n');
  const [, random] = refused('random', "return { sheets: [{ name: 'R', cells: { A1: Math.random() } }] };\n");
  const [, slow] = refused('slow', 'for (;;) {}\n');
  const [, wrong] = refused('wrong', "return { sheets: [{ name: 'X', colour: 1 }] };\n");
  // The builder's code starts on line 8, after the declaration, the root, the guide and its own tag.
  ok('a builder with a syntax error is refused before it runs, naming its line of the file', syntax.status === 2 && syntax.out.includes(`${f1}:10: the builder has a syntax error: Unexpected token`), syntax.out);
  ok('one that throws names the line it threw at', thrown.status === 2 && thrown.out.includes(`${f2}:9: the builder Error: no data`), thrown.out);
  ok('one that gives a different result each run, one that runs longer than 3 s, and one that returns what isn\'t a sheet are refused, saying why',
     random.status === 2 && random.out.includes('the builder: it gave a different result each time it ran; a builder may not use the clock or random numbers') &&
     slow.status === 2 && slow.out.includes('the builder: it ran longer than 3 s') && wrong.status === 2 && wrong.out.includes('the builder: sheet X has no colour'),
     [random.out, slow.out, wrong.out].join('\n'));
  r = cli('check', f2);
  ok('check fails a file whose builder throws, naming the line', r.status === 1 && r.out.includes('- the builder, line 9: Error: no data') && !r.out.includes('guide'), r.out);
  // Page counts: left out or 'fit', the engine works them out; a number is that many.
  const rowsOf = n => `Object.fromEntries(Array.from({ length: ${n} }, (_, i) => ['A' + (i + 1), 'row ' + (i + 1)]))`;
  const built = (name, pages, n = 45, extra = '') => {
    const g = path.join(dir, name + '.sheet.svg');
    return [g, cli('new', g, '--builder', script(name + '.js', `const c = ${rowsOf(n)};\n${extra}return { page: '801x440', sheets: [{ name: 'Rows', cells: c${pages} }] };\n`))];
  };
  const [g1, left] = built('left-out', '');
  const [g2, fit] = built('fit', ", pages: 'fit'");
  const [g3, two] = built('two', ', pages: 2');
  const [, lots] = built('lots', ", pages: 'lots'");
  const [g5, kept] = built('kept', '', 40, "c.A20 = { input: 'row 20', keep: 'next' };\n");
  const pagesOf = g => / data-pages="(\d+)" data-built="in-sync"/.exec(sheetLine(read(g), 'Rows'))?.[1] ?? null;
  ok('a builder that leaves pages out, or gives \'fit\', gets as many pages as its rows need: 45 rows of 20 to a page take 3; the file passes check',
     left.status === 0 && fit.status === 0 && pagesOf(g1) === '3' && pagesOf(g2) === '3' && cli('check', g1).status === 0, left.out + fit.out);
  ok('a number is that many pages, here with the rows cut off and a warning; pages that are neither are refused',
     two.status === 0 && pagesOf(g3) === '2' && two.out.includes('warning: sheet Rows is larger than its 2 pages of 801 x 440') &&
     lots.status === 2 && lots.out.includes("the builder: sheet Rows: pages is a number of pages, or 'fit', not lots"), two.out + lots.out);
  ok('the count follows the rows as their pages lay them out: 40 rows fit 2 pages, but with row 20 kept with the next they need 3', kept.status === 0 && pagesOf(g5) === '3', kept.out);
  f = copy('four.sheet.svg', dir, g1);
  edit(f, 'data-pages="3"', 'data-pages="4"');
  r = cli('recalc', f);
  ok('a page count changed by hand makes the sheet differ from its builder, which works out 3', r.out.includes('warning: sheet Rows differs from its builder: pages: the builder makes 3, the sheet has 4'), r.out);
}

console.log('# builder tables');
{
  const dir = path.join(tmp, 'tables');
  fs.mkdirSync(dir);
  const made = (name, code) => {
    const js = path.join(dir, name + '.js'), f = path.join(dir, name + '.sheet.svg');
    fs.writeFileSync(js, code);
    return [cli('new', f, '--builder', js), f];
  };
  const sheetLine = (x, name) => new RegExp(`\n<svg class="ss-sheet" data-name="${name}"[^>]*>\n`).exec(x)?.[0].trim() ?? '';
  const unxml = x => x === undefined ? null : x.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  const textOf = (x, id) => unxml(new RegExp(`<text id="${id.replace('.', '\\.')}"[^>]*>([^<]*)<`).exec(x)?.[1]);
  const colW = (x, id) => +(new RegExp(`<svg class="ss-col" id="${id.replace('.', '\\.')}"[^>]* width="(\\d+)"`).exec(x)?.[1] ?? 0);
  let [r, f] = made('lib', "const w = [lib.textWidth('Hello'), lib.textWidth('Hello', { bold: true }), lib.textWidth('abc', { mono: true, size: 16 }), lib.textWidth('a\\nWWW'), lib.textWidth('✓'), lib.textWidth('Ωμ')];\n" +
    "const t = [lib.wrap('one two three four', 46), lib.wrap('a b\\nc', 1000), lib.wrap('supercalifragilistic word', 20)];\n" +
    "return { sheets: [{ name: 'Lib', cells: { A1: \"'\" + JSON.stringify([w.map(x => Math.round(x * 1000) / 1000), t]) } }] };\n");
  const got = JSON.parse(textOf(read(f), 'Lib.A1') || 'null');
  ok('lib.textWidth gives the widths of the font\'s tables: regular, bold, monospace at 16 px, the widest line, and 1 em for a character they lack',
     r.status === 0 && got && same(got[0], [29.614, 31.785, 28.8, 36.816, 13, 17.212]), JSON.stringify(got) + r.out);
  ok('lib.wrap breaks text at spaces into lines no wider than it is given, keeps its line breaks, and leaves a long word whole',
     got && same(got[1], ['one two\nthree\nfour', 'a b\nc', 'supercalifragilistic\nword']), JSON.stringify(got));
  [r, f] = made('fit', "return { sheets: [\n" +
    "  { name: 'Fit', widths: { A: 'fit', B: 'fit', C: 'fit', D: 60 }, cells: { A1: { input: 'A title that runs on over the columns', spill: true, style: 'font-weight:bold' },\n" +
    "    A2: 'Item', B2: '=\"x\".repeat(30)', C2: { input: 1234.5, fmt: '#,##0.00' }, D2: 'd', A3: 'A longer item' } },\n" +
    "  { name: 'Grow', widths: 'fit', cells: { A1: { input: 'A title that runs on over the columns', spill: true, style: 'font-weight:bold' }, A2: 'a', B2: 'b' } },\n" +
    "] };\n");
  let u = read(f);
  const fit = ['Fit.col-A', 'Fit.col-B', 'Fit.col-C', 'Fit.col-D', 'Grow.col-A', 'Grow.col-B'].map(id => colW(u, id));
  ok('widths \'fit\' fits each column to its widest value as shown, a formula\'s included, plus the padding; a column given in px keeps it; a spilled title widens nothing while the empty cells beside it hold it, and else the last of them grows',
     r.status === 0 && same(fit, [87, 205, 61, 60, 18, 219]) && !/<text [^>]*spill/.test(u) && / data-built="in-sync"/.test(u) && cli('check', f).status === 0, JSON.stringify(fit) + r.out);
  // The camping kit: what lib.table makes.
  const t = read(KIT), attrs = id => new RegExp(`<text id="${id.replace('.', '\\.')}"([^>]*)>`).exec(t)?.[1] ?? '';
  const has = (id, ...parts) => parts.every(p => attrs(id).includes(p));
  ok('lib.table: a title and a note, in their looks, each kept with the next row; a row of column heads, bold on a blue fill over a line, kept with the next and marked as heads; a column\'s alignment on its heads and values',
     has('Kit.A1', 'style="font-size:16px;font-weight:bold"', 'data-keep="next"') && has('Kit.A2', 'style="font-size:12px;font-style:italic;fill:#6e7781"', 'data-keep="next"') &&
     has('Kit.A3', 'style="font-weight:bold"', 'data-bg="#ddebf7"', 'data-border="b"', 'data-keep="next"', 'data-heads="on"') && has('Kit.D3', 'data-align="r"', 'data-bg="#ddebf7"') &&
     has('Kit.B5', 'data-align="c"', 'class="in"') && has('Kit.D5', 'data-fmt="#,##0"', 'data-align="r"'), ['Kit.A1', 'Kit.A2', 'Kit.A3', 'Kit.D3', 'Kit.B5', 'Kit.D5'].map(attrs).join('\n'));
  ok('a band is bold with a line above, across the table, and kept with the next row; a total has a line above; one below another total has none; a strong total is bold on a yellow fill',
     has('Kit.A4', 'style="font-weight:bold"', 'data-border="t"', 'data-keep="next"') && has('Kit.D4', 'data-border="t"') && has('Kit.A8', 'data-border="t"') && !attrs('Kit.A8').includes('keep') &&
     has('Kit.A28', 'style="font-weight:bold"', 'data-bg="#fff2cc"') && !attrs('Kit.A28').includes('data-border') && textOf(t, 'Kit.D28') === '4,824',
     ['Kit.A4', 'Kit.D4', 'Kit.A8', 'Kit.A28'].map(attrs).join('\n'));
  ok('a note that ends a table is kept with the row above it instead, and the numbers the methods return name the right rows: Summary\'s shares add up to 100%',
     has('Summary.A7', 'data-keep="next"') && !attrs('Summary.A8').includes('keep') && textOf(t, 'Summary.B7') === '4,824' && textOf(t, 'Summary.C7') === '100%' &&
     / data-pages="2"/.test(sheetLine(t, 'Kit')) && t.includes('<style class="ss-user">\n.in{fill:#0550ae}.grams{fill:#6e7781}\n</style>'), [attrs('Summary.A7'), attrs('Summary.A8'), textOf(t, 'Summary.C7')].join('\n'));
  // The grid under spilled text, in the weekday trains: the title and the note run over column A's
  // line, which leaves out rows 1 and 2; column B's line runs the whole height.
  const grid = /<path class="ss-line" d="([^"]*)"/.exec(read(TRAINS))[1];
  ok('the grid leaves column A\'s line out of rows 1 and 2, whose title and note run over it, and draws column B\'s, which the text stops short of, the whole height',
     grid.includes('M191.5 0V22M191.5 65V506') && grid.includes('M291.5 0V506') && !grid.includes('M191.5 0V506'), grid.slice(-120));
  // Edits by hand of what the builder gives.
  const kitCopy = (name, from, to) => { const g = copy(name, dir, KIT); edit(g, from, to); return cli('recalc', g).out.split('\n').filter(l => l.includes('warning:')).map(l => l.trim()); };
  const wider = kitCopy('wider.sheet.svg', /(<svg class="ss-col" id="Kit\.col-C"[^>]*) width="\d+"/, '$1 width="200"');
  const styled = kitCopy('styled.sheet.svg', '.in{fill:#0550ae}', '.in{fill:#cf222e}');
  ok('a fitted column widened by hand makes its sheet differ from its builder, and so do styles changed by hand, every built sheet, naming the styles',
     wider.includes('warning: sheet Kit differs from its builder: the column widths') && styled.includes('warning: sheet Kit differs from its builder: the styles') &&
     styled.includes('warning: sheet Summary differs from its builder: the styles'), [...wider, ...styled].join('\n'));
  [r, f] = made('grid', "return { grid: false, sheets: [{ name: 'Plain', cells: { A1: 'a' } }] };\n");
  u = read(f);
  const off = [r.status, / data-grid="off"/.test(u.split('\n')[1]), sheetPart(u).includes('class="ss-line"')];
  edit(f, ' data-grid="off"', '');
  const on = cli('recalc', f).out;
  ok('grid: false turns the grid off, and turning it on by hand makes the sheet differ from its builder', same(off, [0, true, false]) && on.includes('warning: sheet Plain differs from its builder: the grid: the builder turns it off'), JSON.stringify(off) + on);
  [r] = made('loads', "return { styles: '.x{background:url(https://example.com/a.png)}', sheets: [{ name: 'S', cells: { A1: 'a' } }] };\n");
  const bad = [r.status !== 0, r.out.includes('its styles could load a file')];
  [r] = made('extra', "return { theme: 'dark', sheets: [] };\n");
  ok('styles that could load a file, and a key the result has no use for, are refused, saying why', same(bad, [true, true]) && r.status !== 0 && r.out.includes("a builder's result has sheets, page, styles, grid and validate, and no theme"), JSON.stringify(bad) + r.out);
  // upgrade from 0.14: the pantry with Tins changed by hand, and Baking changed too, by a tool that
  // didn't recalculate, so that its status still says in sync.
  const old = path.join(dir, 'old.sheet.svg');
  fs.copyFileSync(DRIFT, old);
  edit(old, /(<text id="Baking\.B2"[^>]*>)3</, '$17<');
  const pin = JSON.parse(read(path.join(HERE, 'releases.json')))['svg-sheet/0.14'];
  fs.writeFileSync(old, read(old).split('\n').map(l => l.startsWith('<script') ? `<script data-engine="svg-sheet/0.14" data-sha256="${pin}"><![CDATA[${read(path.join(HERE, 'releases', '0.14.min.js'))}]]></script>` : l).join('\n'));
  r = cli('upgrade', old);
  u = read(old);
  ok('upgrade rebuilds each built sheet that was in sync, Baking, back to what its builder makes, and leaves Tins, which had diverged, as it was',
     r.status === 0 && r.out.includes('rebuilt Baking') && /<text id="Baking\.B2"[^>]*>3</.test(u) && /<text id="Tins\.B2"[^>]*>9</.test(u) &&
     / data-built="diverged"/.test(sheetLine(u, 'Tins')) && / data-built="in-sync"/.test(sheetLine(u, 'Baking')), r.out);
}

console.log('# pages that fit');
{
  const dir = path.join(tmp, 'page-fit');
  fs.mkdirSync(dir);
  let n = 0;
  const made = code => {
    const js = path.join(dir, `p${++n}.js`), f = path.join(dir, `p${n}.sheet.svg`);
    fs.writeFileSync(js, code);
    return [cli('new', f, '--builder', js), f];
  };
  const root = x => x.split('\n')[1], sheetLine = (x, name) => new RegExp(`\n<svg class="ss-sheet" data-name="${name}"[^>]*>\n`).exec(x)?.[0].trim() ?? '';
  const sum = (x, name) => [...x.matchAll(new RegExp(`<svg class="ss-col" id="${name}\\.col-[A-Z]+"[^>]* width="(\\d+)"`, 'g'))].reduce((a, m) => a + +m[1], 0);
  // Two tables: Wide, whose long head sets the page's width, and Tall, of 16 rows, whose title in
  // 16 px makes its row 25 px.
  const two = page => "const a = lib.table('Wide', { title: 'Wide' });\na.heads(['Name', 'A much longer head than the rest', 'C']);\na.row(['x', 1, 2]);\n" +
    "const b = lib.table('Tall', { title: 'A table of sixteen rows' });\nb.heads(['Item', 'Value']);\nfor (let i = 1; i <= 14; i++) b.row(['Item ' + i, i]);\n" +
    `return { page: ${page}, sheets: [a.sheet(), b.sheet()] };\n`;
  let [r, f] = made(two("'fit'"));
  let u = read(f);
  const w = Math.max(sum(u, 'Wide'), sum(u, 'Tall')) + 1;
  ok("page 'fit' is as wide as the widest sheet, its columns and the line at their right, and the fewest whole rows of 22 px that hold the tallest on one page: 16 rows with a 25 px title take 17",
     r.status === 0 && sum(u, 'Wide') > sum(u, 'Tall') && root(u).includes(` data-page="${w}x374"`) && !sheetPart(u).includes(' data-pages=') && !/ data-built="diverged"/.test(u) && cli('check', f).status === 0, root(u) + r.out);
  const fitFile = f;
  [r, f] = made("const t = lib.table('Exact');\nt.heads(['A', 'B']);\nfor (let i = 1; i <= 15; i++) t.row(['r' + i, i]);\nreturn { page: 'fit', sheets: [t.sheet()] };\n");
  ok('16 rows of 22 px take a page of 16 rows exactly, the last row giving up a pixel to show its line', r.status === 0 && /x352"/.test(root(read(f))), root(read(f)));
  [r, f] = made(two("{ width: 'fit', rows: 6 }"));
  u = read(f);
  ok("{ width: 'fit', rows: 6 } fits the width and makes the page 6 rows tall, over which Tall's rows take 3 pages",
     r.status === 0 && root(u).includes(` data-page="${w}x132"`) && / data-pages="3"/.test(sheetLine(u, 'Tall')) && cli('check', f).status === 0, root(u) + sheetLine(u, 'Tall') + r.out);
  [r] = made(two('{ maxWidth: 200 }'));
  ok('a page fitted wider than its maxWidth fails the build, naming the widest sheet',
     r.status !== 0 && r.out.includes(`the page would be ${w} px wide, more than its maxWidth, 200 px, since sheet Wide is that wide`), r.out);
  const why = page => made(two(page))[0].out;
  ok("rows of 2, a width that is neither a number nor 'fit', and a key a page lacks are refused, saying why",
     why('{ rows: 2 }').includes("a page's rows are 'fit' or 3 to 181, not 2") && why("{ width: 'wide' }").includes("a page's width is 'fit' or 100 to 4000 px, not wide") &&
     why('{ height: 300 }').includes('a page has width, rows and maxWidth, and no height'));
  // A sheet made by hand counts too.
  f = copy('hand.sheet.svg', dir, fitFile);
  edit(f, '\n<script', '\n<svg class="ss-sheet" data-name="Notes" data-rows="1"><svg class="ss-col" id="Notes.col-A" width="900"></svg><text id="Notes.A1">n</text></svg>\n<script');
  const hand = cli('recalc', f).out;
  r = cli('build', f);
  u = read(f);
  ok('a sheet made by hand counts: widened past the page, it makes the built sheets differ, naming the page, and build fits the page to it',
     hand.includes('warning: sheet Wide differs from its builder: the page: the builder makes 901 x 374') && root(u).includes(' data-page="901x374"') && !/ data-built="diverged"/.test(u) && cli('check', f).status === 0, hand + r.out);
  // upgrade from 0.15, after the builder's page was changed by hand: the sheets were in sync, so
  // the page is taken too.
  f = copy('old-kit.sheet.svg', dir, KIT);
  const pin = JSON.parse(read(path.join(HERE, 'releases.json')))['svg-sheet/0.15'];
  fs.writeFileSync(f, read(f).replace("page: { width: 'fit', rows: 20 }", "page: '401x440'").split('\n').map(l => l.startsWith('<script') ? `<script data-engine="svg-sheet/0.15" data-sha256="${pin}"><![CDATA[${read(path.join(HERE, 'releases', '0.15.min.js'))}]]></script>` : l).join('\n'));
  r = cli('upgrade', f);
  u = read(f);
  ok('upgrade takes the builder\'s page too, when a built sheet was in sync, and leaves the sheets in sync', r.status === 0 && root(u).includes(' data-page="401x440"') && !r.out.includes('warning') && !/ data-built="diverged"/.test(u), r.out);
  ok('the camping kit\'s page is as wide as Kit and 20 rows tall, as its builder\'s { width: \'fit\', rows: 20 } asks', root(read(KIT)).includes(` data-page="${sum(read(KIT), 'Kit') + 1}x440"`), root(read(KIT)));
}

console.log('# figures');
{
  const dir = path.join(tmp, 'figures');
  fs.mkdirSync(dir);
  let n = 0;
  const made = (code, ...extra) => {
    const js = path.join(dir, `f${++n}.js`), f = path.join(dir, `f${n}.sheet.svg`);
    fs.writeFileSync(js, code);
    return [cli('new', f, '--builder', js, ...extra), f];
  };
  const fig = (svg, more = '') => `return { page: 'fit', sheets: [{ name: 'F', figure: { width: 200, height: 60, alt: 'A test figure.', svg: ${q(svg)} } }${more}] };\n`;
  const root = x => x.split('\n')[1], sheetLine = (x, name) => new RegExp(`\n<svg class="ss-sheet" data-name="${name}"[^>]*>\n`).exec(x)?.[0].trim() ?? '';
  // A figure's drawing: the lines of the <g> in its frame, after the alt text.
  const drawingOf = (x, name) => {
    const at = x.indexOf(`<svg class="ss-sheet" data-name="${name}" data-figure=`), part = at < 0 ? '' : x.slice(at), body = part.slice(part.indexOf('</desc>\n') + 8);
    return at < 0 ? null : body.startsWith('</svg>') ? '' : body.split('\n</svg>\n')[0].replace(/^<g>\n/, '').replace(/\n<\/g>$/, '');
  };
  let t = read(WASH);
  ok('the wash cycle: a file of one figure, with the engine line, as every file has; its page holds the white background, then the frame with the alt text and the drawing; check passes',
     t.includes(`\n<script data-engine="${CURRENT}" `) && root(t).includes(` data-sheet="${CURRENT}" data-page="560x210"`) &&
     t.includes('\n<svg class="ss-sheet" data-name="Cycle" data-figure="560x210" width="591" height="231">\n<rect class="ss-bg" x="31" y="21" width="560" height="210"/>\n<svg class="ss-fig" x="31" y="21" width="560" height="210">\n<desc>A washing machine') &&
     cli('check', WASH).status === 0, root(t));
  // What a figure may hold: each rule refuses its case, naming the figure and what broke the rule.
  const refusals = [
    ['<script>alert(1)</script>', 'figure F: <script> is not allowed'],
    ['<foreignObject width="10" height="10"/>', 'figure F: <foreignObject> is not allowed'],
    ['<image href="https://example.com/a.png" width="10" height="10"/>', 'figure F: <image> is not allowed'],
    ['<style>rect{fill:red}</style>', 'figure F: <style> is not allowed'],
    ['<rect width="10" height="10" onload="alert(1)"/>', 'figure F: <rect onload> runs code'],
    ['<a href="https://example.com"><rect width="10" height="10"/></a>', 'figure F: <a href="https://example.com"> links outside the figure'],
    ['<rect width="10" height="10" fill="url(https://example.com/p.svg#x)"/>', 'figure F: <rect fill="url(https://example.com/p.svg#x)"> links outside the figure'],
    ['<a id="F_a" href="#F_a"><set attributeName="href" to="#F_b"/></a>', 'figure F: <set attributeName="href"> animates a link, a style or a handler'],
    ['<rect id="box" width="10" height="10"/>', "figure F: the id box doesn't start with the figure's name and _, as F_arrow"],
    ['<rect id="F_b" width="1" height="1"/><rect id="F_b" width="1" height="1"/>', 'figure F: the id F_b is used twice'],
    ['<rect width="10"', 'figure F: its drawing is not well-formed XML'],
    ['<rect width="10" height="10" style="fill:url(#F_x)"/>', 'could load a file'],
    ['<x:a xmlns:x="urn:x"/>', 'figure F: <x:a> is not allowed'],
    ['<rect width="1" height="1" data-x="1"/>', 'figure F: <rect data-x> is not allowed'],
    ['<rect id="F_a-b" width="1" height="1"><set attributeName="x" to="1" begin="F_a-b.begin"/></rect>', 'names F_a-b, and SMIL misreads a - or a dot in an id there'],
  ];
  const wrong = refusals.map(([svg, why]) => [svg, why, made(fig(svg))[0]]).filter(([, why, r]) => !(r.status === 2 && r.out.includes(why)));
  ok('a figure is refused, naming it and what broke the rule, for a script, a foreignObject, an image, a style element, an onload, a link and a url() that leave the figure, an animation of href, an id without the figure\'s name, a duplicate id, a drawing that doesn\'t parse, a style with url(), an element of another namespace, an attribute not on the list, and a - in an id that a timing names',
     !wrong.length, wrong.map(([svg, why, r]) => `${svg}: wanted "${why}", got ${r.out}`).join('\n'));
  // The writer: an element a line, a <text> and its <tspan>s on one, and numbers at 2 decimals.
  let [r, f] = made("const pts = [0, 1, 2].map(k => [100 + 50 * Math.cos(k), 30 + 20 * Math.sin(k)]);\n" +
    "const svg = '<!-- a comment -->\\n  <g   class=\"a\">\\n    <rect x=\"1.23456\" y=\"2\" width=\"3\" height=\"4\" transform=\"rotate(33.333 1e1 .5)\"/>\\n  </g>\\n' +\n" +
    "  '<text x=\"1\" y=\"2\" fill=\"#c00\">one<tspan x=\"1\" dy=\"15\"><![CDATA[a<b]]></tspan></text>' +\n" +
    "  '<path d=\"M' + pts.map(p => p.join(' ')).join('L') + 'a1 1 0 011 1z\"/><polyline points=\"' + pts.map(p => p.join(',')).join(' ') + '\"/><use xlink:href=\"#F_m\" xmlns:xlink=\"http://www.w3.org/1999/xlink\"/><g id=\"F_m\"/>';\n" +
    "return { page: 'fit', sheets: [{ name: 'F', figure: { width: 200, height: 60, alt: '  A writer\\n test. ', svg } }] };\n");
  const r2 = v => String(Math.round(v * 100) / 100), pts = [0, 1, 2].map(k => [r2(100 + 50 * Math.cos(k)), r2(30 + 20 * Math.sin(k))]);
  const want = ['<g class="a">', '<rect x="1.23" y="2" width="3" height="4" transform="rotate(33.33 10 0.5)"/>', '</g>',
    '<text x="1" y="2" fill="#c00">one<tspan x="1" dy="15">a&lt;b</tspan></text>',
    `<path d="M${pts.map(p => p.join(' ')).join('L')}a1 1 0 0 1 1 1z"/>`, `<polyline points="${pts.map(p => p.join(',')).join(' ')}"/>`, '<use href="#F_m"/>', '<g id="F_m"/>'].join('\n');
  t = read(f);
  ok('the writer puts an element on a line in the builder\'s order and attributes, a <text> and its <tspan>s on one line, drops comments, whitespace and CDATA markup, writes xlink:href as href, and numbers in the listed attributes at 2 decimals, path data and an arc\'s flags included; the alt text is one line',
     r.status === 0 && drawingOf(t, 'F') === want && t.includes('<desc>A writer test.</desc>') && cli('check', f).status === 0, (drawingOf(t, 'F') ?? '') + '\n---\n' + want + '\n' + r.out);
  // A drawing edited by hand, and a builder changed without a build.
  let g = copy('edited.sheet.svg', dir, WASH);
  edit(g, '<text x="75" y="47"', '<text x="76" y="47"');
  const handEdited = cli('check', g);
  g = copy('changed.sheet.svg', dir, WASH);
  edit(g, "['Fill', 'Water runs into the drum.']", "['Fill', 'Water pours into the drum.']");
  const changedBuilder = cli('check', g), rebuilt = cli('build', g);
  ok('check fails a drawing edited by hand, and one whose builder changed without a build, saying to run build; build then makes the file pass',
     handEdited.status === 1 && handEdited.out.includes("- figure Cycle isn't what its builder draws; run build") && changedBuilder.status === 1 && changedBuilder.out.includes("figure Cycle isn't what its builder draws") &&
     rebuilt.status === 0 && rebuilt.out.includes('rebuilt Cycle') && read(g).includes('>Water pours into the drum.<') && cli('check', g).status === 0, handEdited.out + changedBuilder.out + rebuilt.out);
  g = copy('throws.sheet.svg', dir, WASH);
  edit(g, 'const loop = lib.stepLoop', "throw new Error('no steps');\nconst loop = lib.stepLoop");
  const before = read(g), thrown = cli('recalc', g), checked = cli('check', g);
  ok('a builder that throws leaves the drawing as it was, and recalc and check report the error with its line of the file',
     thrown.status === 2 && /:\d+: the builder Error: no steps/.test(thrown.out) && read(g) === before && checked.status === 1 && /- the builder, line \d+: Error: no steps/.test(checked.out), thrown.out + checked.out);
  // The engine stays when the sheets of cells go.
  const both = path.join(dir, 'both.js');
  fs.writeFileSync(both, "const t = lib.table('T');\nt.row(['a', 1]);\nreturn { page: 'fit', sheets: [{ name: 'F', figure: { width: 200, height: 60, alt: 'A figure.', svg: '<rect width=\"10\" height=\"10\"/>' } }, t.sheet()] };\n");
  const fb = path.join(dir, 'both.sheet.svg');
  r = cli('new', fb, '--builder', both);
  const withTable = [r.status, read(fb).includes('\n<script data-engine='), cli('check', fb).status];
  edit(fb, ', t.sheet()] };', '] };');
  r = cli('build', fb);
  const without = [r.status, r.out.trim(), read(fb).includes('\n<script data-engine='), cli('check', fb).status];
  ok('a file of a figure and a sheet of cells carries the engine, and keeps it when a build removes the sheet of cells; check passes both',
     same(withTable, [0, true, 0]) && same(without, [0, `${fb}: removed T`, true, 0]), JSON.stringify([withTable, without]));
  const noEngine = (name, from) => { const x = copy(name, dir, from); fs.writeFileSync(x, read(x).split('\n').filter(l => !l.startsWith('<script')).join('\n')); return x; };
  const absent = cli('check', noEngine('no-engine-fig.sheet.svg', WASH));
  const missing = cli('check', noEngine('no-engine.sheet.svg', KIT));
  g = noEngine('old.sheet.svg', WASH);
  edit(g, `data-sheet="${CURRENT}"`, 'data-sheet="svg-sheet/0.16"');
  const old = cli('check', g);
  ok(`check fails a file of figures only without the engine, which every file of ${CURRENT.split('/')[1]} carries, a file with sheets of cells without it, and one whose root names a release before 0.17`,
     absent.status === 1 && absent.out.includes(`it has no engine line, which every file of ${CURRENT} carries; run upgrade`) && missing.status === 1 && missing.out.includes('it has no engine line') &&
     old.status === 1 && old.out.includes('it has no engine line, which svg-sheet/0.16 needs; a file of figures only names 0.17 or later'), absent.out + missing.out + old.out);
  // The wash cycle as 0.19 wrote it: a file of figures only, with no engine line and no guide, whose
  // root names the release the command line runs. upgrade gives it both.
  g = copy('wash-0.19.sheet.svg', dir, WASH);
  fs.writeFileSync(g, read(g).split('\n').map(l => l.startsWith('<script') ? engineLine('0.19') : l).join('\n'));
  const wrote19 = cli('recalc', g), was19 = read(g), checked19 = cli('check', g), upgraded = cli('upgrade', g);
  ok('a file of figures only from 0.19, with no engine line, passes check by the release its root names, and upgrade gives it the engine and the guide, as the example has them',
     wrote19.status === 0 && !was19.includes('<script') && !was19.includes('ss-guide') && was19.includes('data-sheet="svg-sheet/0.19"') && checked19.status === 0 && checked19.out.includes('ok (svg-sheet/0.19)') &&
     upgraded.status === 0 && upgraded.out.includes(`engine added, the pinned ${CURRENT}, and its guide for agents`) && read(g) === read(WASH), wrote19.out + checked19.out + upgraded.out);
  // Pages that fit: a file of figures only takes the largest figure's size; with sheets of cells,
  // whole rows.
  [r, f] = made("const t = lib.table('T');\nt.row(['a', 1]);\nreturn { page: 'fit', sheets: [{ name: 'F', figure: { width: 300, height: 100, alt: 'A figure.', svg: '<rect width=\"10\" height=\"10\"/>' } }, t.sheet()] };\n");
  const twoFigs = made("const f = (name, w, h) => ({ name, figure: { width: w, height: h, alt: 'A figure.', svg: '' } });\nreturn { page: 'fit', sheets: [f('A', 300, 40), f('B', 120, 90)] };\n");
  const tooWide = made("return { page: { maxWidth: 250 }, sheets: [{ name: 'Wide', figure: { width: 300, height: 40, alt: 'A figure.', svg: '' } }] };\n");
  ok("a page of 'fit' takes the largest figure's width and height exactly in a file of figures only, and whole rows that hold the tallest figure in one with sheets of cells; a figure wider than maxWidth is refused, naming it",
     r.status === 0 && root(read(f)).includes(' data-page="300x110"') && twoFigs[0].status === 0 && root(read(twoFigs[1])).includes(' data-page="300x90"') &&
     tooWide[0].out.includes('the page would be 300 px wide, more than its maxWidth, 250 px, since figure Wide is that wide'), root(read(f)) + root(read(twoFigs[1])) + tooWide[0].out);
  const big = made("return { page: '200x100', sheets: [{ name: 'Big', figure: { width: 300, height: 60, alt: 'A figure.', svg: '' } }] };\n")[0];
  const paged = made("return { sheets: [{ name: 'F', pages: 2, figure: { width: 30, height: 60, alt: 'A figure.', svg: '' } }] };\n")[0];
  ok('a figure larger than its page is cut off with a warning, and one given pages other than 1 is refused',
     big.status === 0 && big.out.includes('warning: figure Big is larger than its 200 x 100 page, so its picture is cut off') && paged.status === 2 && paged.out.includes('figure F is one page'), big.out + paged.out);
  // show, csv and embeds.
  const shown = cli('show', WASH), csvd = cli('csv', path.join(HERE, 'examples/camping-kit.sheet.svg'), '--sheet', 'Packing');
  ok('show prints a figure\'s size and alt text, and csv refuses a figure, as it has no values',
     shown.status === 0 && shown.out === "Cycle: a figure, 560 x 210 px\nA washing machine's cycle in four steps, each lit in turn: fill, wash, rinse and spin.\n" && csvd.status === 2 && csvd.out.includes('sheet Packing is a figure, which has no values'), shown.out + csvd.out);
  copy('wash-cycle.sheet.svg', dir, WASH);
  copy('camping-kit.sheet.svg', dir, KIT);
  const md = path.join(dir, 'figures.md');
  fs.writeFileSync(md, '# Figures\n\n![The cycle](wash-cycle.sheet.svg#Cycle)\n\n<img src="camping-kit.sheet.svg#Packing" alt="Packing">\n');
  const loose = cli('embeds', md), strict = cli('embeds', md, '--alt'), written = cli('embeds', md, '--write', '--alt'), after = read(md);
  ok('embeds takes a figure as a stack of one page; embeds --alt fails an alt text that isn\'t the figure\'s, and --write --alt writes the figure\'s alt text',
     loose.status === 0 && strict.status === 1 && written.status === 0 &&
     after.includes("![A washing machine's cycle in four steps, each lit in turn: fill, wash, rinse and spin. A picture of the figure Cycle in an svg-sheet spreadsheet file. For agents:") &&
     after.includes('alt="The weight of the kit by group: a bar for each group, as long as its share of the whole kit. A picture of the figure Packing in an svg-sheet spreadsheet file. For agents:') &&
     cli('embeds', md, '--alt').status === 0, loose.out + strict.out + written.out + after);
  // The builder's data, in a read-only object sheet, Data, that the builder block names.
  const json = path.join(dir, 'data.json');
  fs.writeFileSync(json, '{"x": 1,\n   "list": [1,2]}\n');
  [r, f] = made("let ok = true;\ntry { lib.data.x = 2; lib.data.list.push(3); } catch (e) { ok = 'threw'; }\nreturn { sheets: [{ name: 'D', cells: { A1: lib.data.x, B1: lib.data.list.length, C1: String(ok) } }] };\n", '--data', json);
  t = read(f);
  const block = /\n<metadata class="ss-object" data-name="Data" data-format="json" data-readonly="on"><!\[CDATA\[\n([\s\S]*?)\n\]\]><\/metadata>\n/.exec(t)?.[1];
  fs.writeFileSync(json, '{"x": 5, "list": []}');
  const rebuild = cli('build', f, '--data', json), five = /<text id="D\.A1"[^>]*>5</.test(read(f));
  fs.writeFileSync(json, '{"x": ');
  const bad = cli('build', f, '--data', json);
  ok('new --data keeps the JSON as written, in a read-only object sheet, Data, after the sheets the builder makes, which the builder block names and the builder reads as lib.data, which it can\'t change; build --data replaces it; JSON that doesn\'t parse is refused',
     r.status === 0 && block === '{"x": 1,\n   "list": [1,2]}' && /<text id="D\.A1"[^>]*>1</.test(t) && /<text id="D\.B1"[^>]*>2</.test(t) && t.includes('\n<metadata class="ss-builder" data-reads="Data"><![CDATA[\n') &&
     t.indexOf('<svg class="ss-sheet" data-name="Data"') > t.indexOf('<svg class="ss-sheet" data-name="D"') && t.indexOf('class="ss-object"') > t.indexOf('class="ss-table" data-name="D"') &&
     rebuild.status === 0 && five && bad.status === 2 && bad.out.includes('is not JSON'), [r.out, block, rebuild.out, bad.out].join('\n'));
  const rail = read(RAIL);
  ok('the rail line: a figure drawn from the read-only object sheet Data, which its builder reads, with the engine, that passes check',
     rail.includes('\n<script data-engine=') && rail.includes('\n<metadata class="ss-object" data-name="Data" data-format="json" data-readonly="on"><![CDATA[\n{\n  "line": "Coast line",') && rail.includes('\n<metadata class="ss-builder" data-reads="Data"><![CDATA[\n') && rail.includes('>Coast line: 21.6 km in 29 minutes</text>') && cli('check', RAIL).status === 0);
  // lib's helpers for figures.
  [r, f] = made("return { sheets: [{ name: 'L', cells: { A1: \"'\" + JSON.stringify([lib.num(12.0), lib.num(12.25), lib.num(-0.04), lib.esc('a<b & \"c\"'), lib.el('rect', { x: 1.25, y: null, class: 'a' }), " +
    "lib.el('g', {}, lib.el('circle', { r: 2 })), lib.text(5, 10, 'one & two'), lib.text(5, 10, ['one', '', 'three'], { 'font-size': 26 }), lib.text(5, 10, 'a\\nb')]) } }] };\n");
  const got = JSON.parse(/<text id="L\.A1"[^>]*>([^<]*)</.exec(read(f))?.[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&') ?? 'null');
  ok('lib.num, lib.esc, lib.el and lib.text write numbers with one decimal, escaped text, attributes in order, children, and a <tspan> a line, spaced as a cell\'s lines are',
     same(got, ['12', '12.3', '0', 'a&lt;b &amp; &quot;c&quot;', '<rect x="1.3" class="a"/>', '<g><circle r="2"/></g>', '<text x="5" y="10">one &amp; two</text>',
       '<text x="5" y="10" font-size="26"><tspan x="5">one</tspan><tspan x="5" dy="60">three</tspan></text>', '<text x="5" y="10"><tspan x="5">a</tspan><tspan x="5" dy="15">b</tspan></text>']), JSON.stringify(got));
  // Figures drawn from sheets.
  t = read(KIT);
  const kitShown = id => /<text id="Summary\.(\w+)"[^>]*>([^<]*)</.exec(t.slice(t.indexOf(`<text id="Summary.${id}"`)))?.[2];
  const packing = drawingOf(t, 'Packing') ?? '';
  ok('the camping kit\'s Packing figure is drawn from Summary.A3_C6, after the formulas, with each value as Summary shows it',
     ['3', '4', '5', '6'].every(row => packing.includes(`>${kitShown('A' + row)}</text>`) && packing.includes(`>${kitShown('B' + row)} g, ${kitShown('C' + row)}</text>`)) && cli('check', KIT).status === 0, packing);
  const nope = made("return { sheets: [{ name: 'T', cells: { A1: 1 } }, { name: 'P', figure: { width: 100, height: 40, alt: 'A figure.', data: ['T.A1', 'Nope.A1_B2'], draw: () => '' } }] };\n");
  const nopeCheck = cli('check', nope[1]);
  ok('a range that names no sheet draws the reason in place of the drawing, and recalc and check name the figure among the errors',
     nope[0].status === 0 && nope[0].out.includes('errors in P #REF') && drawingOf(read(nope[1]), 'P') === '<text x="50" y="20" text-anchor="middle">#REF: no sheet is named Nope</text>' &&
     nopeCheck.out.includes('errors in P #REF'), nope[0].out + nopeCheck.out);
  const both2 = made("return { sheets: [{ name: 'P', figure: { width: 100, height: 40, alt: 'A figure.', svg: '', data: 'T.A1', draw: () => '' } }] };\n")[0];
  const onChart = made("return { sheets: [{ name: 'T', cells: { A1: 1 } }, { name: 'C', chart: { data: 'T.A1' } }, { name: 'P', figure: { width: 100, height: 40, alt: 'A figure.', data: 'C.A1', draw: () => '' } }] };\n")[0];
  const noAlt = made("return { sheets: [{ name: 'P', figure: { width: 100, height: 40, svg: '' } }] };\n")[0];
  const changing = made("return { sheets: [{ name: 'T', cells: { A1: 1 } }, { name: 'P', figure: { width: 100, height: 40, alt: 'A figure.', data: 'T.A1', draw: () => '<rect width=\"' + Math.random() + '\"/>' } }] };\n")[0];
  ok('a figure that gives both svg and data, data on a chart, no alt text, or a draw that gives a different drawing each time it runs is refused, saying why',
     both2.status === 2 && both2.out.includes('figure P gives either svg, or data and draw') && onChart.status === 2 && onChart.out.includes('figure P: its data, C.A1, is on a chart, which has no cells') &&
     noAlt.status === 2 && noAlt.out.includes('figure P has no alt text') && changing.status === 2 && changing.out.includes("a figure's draw gave a different drawing each time it ran"), [both2.out, onChart.out, noAlt.out, changing.out].join('\n'));
}

console.log('# object sheets');
{
  const dir = path.join(tmp, 'objects');
  fs.mkdirSync(dir);
  // The café: Summary reads Cafe, an object sheet, by its path.
  let t = read(CAFE);
  const json = /\n<metadata class="ss-object" data-name="Cafe" data-format="json"><!\[CDATA\[\n([\s\S]*?)\n\]\]><\/metadata>\n/.exec(t)?.[1] ?? '';
  const shown = cli('show', CAFE);
  ok('the café: Summary\'s formulas read the object sheet Cafe by its path, as =Cafe.orders.length and =Cafe.stock[l.sku].price, and check passes',
     shown.out.includes('Orders             3') && shown.out.includes('Takings            115.80') && shown.out.includes('Largest order      54.00') && shown.out.includes('To reorder         Oat milk, 2 l') &&
     cli('check', CAFE).status === 0, shown.out);
  ok('its object block holds the JSON as typed, between the sheets\' blocks, and its page draws the background and a sentence at the top left, broken into lines that fit the page, with a view of its own; the map gives the block\'s lines and no pages',
     json.startsWith('{\n  "name": "Harbour Café",\n  "orders": [\n    { "id": 1042,') && t.indexOf('class="ss-object"') > t.indexOf('class="ss-inputs" data-name="Summary"') && t.indexOf('class="ss-object"') < t.indexOf('<style class="ss-base">') &&
     t.includes('\n<view id="Cafe" viewBox="31 218 361 176"/>\n') &&
     t.includes('\n<svg class="ss-sheet" data-name="Cafe" data-object="json" y="197" width="392" height="197">\n<rect class="ss-bg" x="31" y="21" width="361" height="176"/>\n<text x="35" y="36">Cafe holds embedded JSON data, which the file\'s formulas<tspan x="35" dy="15">and figures read.</tspan></text>\n</svg>\n') &&
     JSON.stringify(JSON.parse(t.split('\n')[4]).Cafe) === JSON.stringify({ 'ss-object': [t.split('\n').indexOf('<metadata class="ss-object" data-name="Cafe" data-format="json"><![CDATA[') + 2, t.split('\n').indexOf(']]></metadata>', t.split('\n').indexOf('<metadata class="ss-object" data-name="Cafe" data-format="json"><![CDATA[')) ]}),
     t.split('\n')[4]);
  const showCafe = cli('show', CAFE, '--sheet', 'Cafe'), csvCafe = cli('csv', CAFE, '--sheet', 'Cafe');
  ok('show prints an object sheet\'s JSON as its block holds it, and csv refuses it',
     showCafe.status === 0 && showCafe.stdout === json + '\n' && csvCafe.status === 2 && csvCafe.out.includes('sheet Cafe is an object sheet, whose JSON has no one table to print'), showCafe.out + csvCafe.out);
  // A file an agent might write: a sheet of formulas, then an object block with no page, whose JSON
  // holds the CDATA end marker, keys written oddly, and a layout of its own.
  const f = path.join(dir, 'paths.sheet.svg');
  cli('new', f, '--cols', '3', '--rows', '6');
  const odd = '{"a": [ {"k": 1}, {"k": 2} ],\n    "b": { "k": 1, "b": { "k": 1 } }, "\\"q\\"": "x", "end": "a ]]> b",\n  "deep": { "B4": 5, "list": [1, 2, 3] } }';
  intoSheet1(f, []);
  edit(f, '\n<svg class="ss-sheet" data-name="Sheet1"', '\n<metadata class="ss-inputs" data-name="Sheet1"><![CDATA[\nA1 =Obj.a[1].k\nA2 =Obj.end\nA3 =Obj.deep.B4\nA4 =Obj.a\nA5 =Obj.nope\nA6 =Obj.nope.k\n' +
    'B1 =SUM(Obj.deep.list)\nB2 =Obj[\'"q"\']\nB3 =(() => { try { Obj.deep.B4 = 9; Obj.a.push(1); } catch (e) { return \'threw\'; } return Obj.deep.B4; })()\n]]></metadata>\n' +
    '<metadata class="ss-object" data-name="Obj"><![CDATA[\n' + odd.split(']]>').join(']]]]><![CDATA[>') + '\n]]></metadata>\n<svg class="ss-sheet" data-name="Sheet1"');
  let r = cli('recalc', f);
  t = read(f);
  const tab = cli('show', f).out;
  ok('a formula reads an object by its path: a key that looks like a cell is a key, a list shows #VALUE, a missing key nothing and reading past it #ERR, and the object is frozen',
     r.status === 0 && /\n1 +2 +6\n2 +a \]\]> b +x\n3 +5 +threw\n4 +#VALUE\n5\n6 +#ERR\n/.test(tab.replace(/[ \t]+\n/g, '\n')), r.out + tab);
  ok('recalc gives an object block with no page a page after the other sheets, writes data-format="json", and keeps the JSON as written, the CDATA end marker split',
     t.includes('\n<metadata class="ss-object" data-name="Obj" data-format="json"><![CDATA[\n' + odd.split(']]>').join(']]]]><![CDATA[>') + '\n]]></metadata>\n') &&
     t.indexOf('<svg class="ss-sheet" data-name="Obj" data-object="json"') > t.indexOf('<svg class="ss-sheet" data-name="Sheet1"') && cli('check', f).status === 0 && cli('show', f, '--sheet', 'Obj').stdout === odd + '\n', t.split('\n').slice(4, 6).join('\n'));
  // A key twice in one object, which JSON.parse would take, and JSON that isn't valid.
  const twice = path.join(dir, 'twice.sheet.svg');
  fs.copyFileSync(f, twice);
  edit(twice, '"b": { "k": 1, "b": { "k": 1 } }', '"b": { "k": 1, "b": { "k": 1 }, "k": 2 }');
  r = cli('recalc', twice);
  const twiceCheck = cli('check', twice), wrong = path.join(dir, 'wrong.sheet.svg');
  fs.copyFileSync(f, wrong);
  edit(wrong, '{"a": [', '{"a" [');
  const wrongRun = cli('recalc', wrong);
  ok('a key twice in one object is refused, naming the key, as JSON that isn\'t valid is, with the parser\'s message: each formula that reads the object shows #ERR, and check fails the file',
     r.status === 0 && r.out.includes('error: object sheet Obj: The key "k" is twice in one object') && r.out.includes('Sheet1.A1 #ERR') && twiceCheck.status === 1 && twiceCheck.out.includes('object sheet Obj: The key "k" is twice in one object') &&
     wrongRun.out.includes('error: object sheet Obj: ') && /JSON/.test(wrongRun.out) && cli('check', wrong).status === 1, r.out + twiceCheck.out + wrongRun.out);
  // The same key in two objects, keys and values that look alike, and escaped quotes are fine.
  const alike = path.join(dir, 'alike.sheet.svg');
  fs.copyFileSync(f, alike);
  edit(alike, '"\\"q\\"": "x"', '"\\"q\\"": "\\"q\\"", "q": "q", "list": ["k", "k"], "k": "k"');
  ok('the same key in two objects, a value that matches a key, the same string twice in a list, and escaped quotes are not a key twice', cli('check', alike).status === 1 && !cli('recalc', alike).out.includes('error:') && cli('check', alike).status === 0);
  // Read-only, and the alt text of its picture.
  const ro = path.join(dir, 'ro.sheet.svg');
  fs.copyFileSync(f, ro);
  edit(ro, '<metadata class="ss-object" data-name="Obj" data-format="json">', '<metadata class="ss-object" data-name="Obj" data-format="json" data-readonly="on">');
  ok('data-readonly="on" stays as it was written', cli('recalc', ro).status === 0 && read(ro).includes('<metadata class="ss-object" data-name="Obj" data-format="json" data-readonly="on"><![CDATA[') && cli('check', ro).status === 0);
  const md = path.join(dir, 'objects.md');
  fs.copyFileSync(CAFE, path.join(dir, 'cafe.sheet.svg'));
  fs.writeFileSync(md, '# The café\n\n![The café\'s data](cafe.sheet.svg#Cafe)\n');
  const altRun = cli('embeds', md, '--write', '--alt');
  ok('embeds --alt calls an image of an object sheet a picture of the object sheet, and ends it with the sentence for agents',
     altRun.status === 0 && read(md).includes('![The café\'s data: a picture of the object sheet Cafe in an svg-sheet spreadsheet file. For agents:') && cli('embeds', md, '--alt').status === 0, altRun.out + read(md));
  // Figures drawn from an object sheet: a builder added to a copy of the café.
  const [ff, built] = cafeFigure(dir, 'fig.sheet.svg');
  r = built;
  t = read(ff);
  ok('a figure\'s data may name an object sheet: draw gets its object, frozen, beside a range\'s values; the figure the builder adds goes before the object sheet, which stays last',
     r.status === 0 && t.includes('\n<rect x="0" y="0" width="8" height="20"/>\n<rect x="0" y="30" width="100" height="20"/>\n<rect x="0" y="60" width="1.6" height="20"/>\n<text x="0" y="110">true 3</text>\n') &&
     t.indexOf('<svg class="ss-sheet" data-name="Bars"') < t.indexOf('<svg class="ss-sheet" data-name="Cafe"') && cli('check', ff).status === 0, r.out);
  const notObject = path.join(dir, 'not-object.sheet.svg');
  fs.copyFileSync(ff, notObject);
  edit(notObject, "data: ['Cafe', 'Summary.B2']", "data: ['Summary', 'Summary.B2']");
  const n1 = cli('build', notObject);
  edit(ff, '"name": "Harbour Café",', '"name": "Harbour Café"');
  const n2 = cli('build', ff);
  ok('a figure whose data names a sheet that isn\'t an object sheet, or one whose JSON isn\'t valid, draws the reason in place of the drawing',
     read(notObject).includes('#REF: Summary is not an object sheet</text>') && n1.out.includes('Bars #REF') && read(ff).includes('#REF: the JSON of Cafe isn\'t valid</text>'), n1.out + n2.out);
  // A validator: a builder that reads an editable object sheet gives one, which build and check run.
  const vjs = path.join(dir, 'v.js'), data = path.join(dir, 'v.json'), vf = path.join(dir, 'v.sheet.svg');
  fs.writeFileSync(vjs, "const rows = lib.data.items.map((it, i) => ({ ['A' + (i + 1)]: it.name, ['B' + (i + 1)]: it.qty }));\n" +
    "return { page: '400x200', sheets: [{ name: 'Items', cells: Object.assign({}, ...rows) }],\n  validate: d => !Array.isArray(d.items) ? 'items is a list' : d.items.some(it => typeof it.qty !== 'number') ? 'each item has a qty, a number' : d.items.length > 9 ? lib.nope() : null };\n");
  fs.writeFileSync(data, '{ "items": [{ "name": "Pens", "qty": 3 }, { "name": "Ink", "qty": 2 }] }\n');
  cli('new', vf, '--builder', vjs, '--data', data);
  edit(vf, /(<metadata class="ss-object" data-name="Data" data-format="json") data-readonly="on">/, '$1>');
  const vok = cli('check', vf);
  fs.writeFileSync(data, '{ "items": [{ "name": "Pens", "qty": "three" }] }\n');
  const refused = cli('build', vf, '--data', data);
  fs.writeFileSync(data, JSON.stringify({ items: Array.from({ length: 10 }, (_, i) => ({ name: 'x' + i, qty: i })) }));
  const threw = cli('build', vf, '--data', data);
  const byHandBad = path.join(dir, 'v-bad.sheet.svg');
  fs.copyFileSync(vf, byHandBad);
  edit(byHandBad, '"qty": 3 }', '"qty": "3" }');
  const badCheck = cli('check', byHandBad);
  ok('a builder that reads an editable object sheet passes check with a validator; build --data refuses data that it refuses, or that makes it throw, with its message, and check fails such data written by hand',
     vok.status === 0 && refused.status === 2 && refused.out.includes('its validate refuses the data in Data: each item has a qty, a number') &&
     threw.status === 2 && threw.out.includes('its validate refuses the data in Data: lib.nope is not a function') && badCheck.status === 1 && badCheck.out.includes('each item has a qty, a number'),
     vok.out + refused.out + threw.out + badCheck.out);
  const noValidate = path.join(dir, 'v-none.sheet.svg');
  fs.copyFileSync(vf, noValidate);
  edit(noValidate, /,\n  validate: d => .*\n/, ' };\n');
  const nvCheck = cli('check', noValidate), nvBuild = cli('build', noValidate), roNone = path.join(dir, 'v-ro.sheet.svg');
  fs.copyFileSync(noValidate, roNone);
  edit(roNone, '<metadata class="ss-object" data-name="Data" data-format="json">', '<metadata class="ss-object" data-name="Data" data-format="json" data-readonly="on">');
  const roBuild = cli('build', roNone);
  ok('one with no validator is refused by build and fails check, unless the sheet it reads is read-only',
     nvCheck.status === 1 && nvCheck.out.includes('it reads the object sheet Data, which isn\'t read-only, so it gives validate') && nvBuild.status === 2 && roBuild.status === 0 && cli('check', roNone).status === 0, nvCheck.out + nvBuild.out + roBuild.out);
  const clash = path.join(dir, 'clash.sheet.svg');
  fs.copyFileSync(vf, clash);
  edit(clash, "sheets: [{ name: 'Items',", "sheets: [{ name: 'Data',");
  const clashRun = cli('build', clash), badValidate = path.join(dir, 'v-bad-fn.sheet.svg');
  fs.copyFileSync(vf, badValidate);
  edit(badValidate, /validate: d => .*\n/, "validate: 'yes' };\n");
  const bvRun = cli('build', badValidate);
  ok('a builder that makes a sheet with an object sheet\'s name, or whose validate isn\'t a function, is refused, saying why',
     clashRun.status === 2 && clashRun.out.includes('it makes Data, which is an object sheet') && bvRun.status === 2 && bvRun.out.includes('validate is a function'), clashRun.out + bvRun.out);
}

console.log('# out of sync through data');
{
  const dir = path.join(tmp, 'uses');
  fs.mkdirSync(dir);
  // The camping kit with a hand-made sheet, Notes, whose B2 reads Summary.B7 and B3 Kit.D13 by a
  // name it computes, and a hand-made chart of Summary, Weights.
  const base = path.join(dir, 'notes.sheet.svg');
  fs.copyFileSync(KIT, base);
  edit(base, '\n<script', '\n<metadata class="ss-inputs" data-name="Notes"><![CDATA[\nB2 =Summary.B7\nB3 =Kit[\'D\' + 13]\n]]></metadata>\n' +
    '<metadata class="ss-chart" data-name="Weights"><![CDATA[\ndata Summary.A3_B6\n]]></metadata>\n<svg class="ss-sheet" data-name="Notes" data-rows="3"><text id="Notes.A2">Total</text></svg>\n<script');
  cli('recalc', base);
  const sheetLine = (x, name) => new RegExp(`\n<svg class="ss-sheet" data-name="${name}"[^>]*>\n`).exec(x)?.[0].trim() ?? '';
  const usesOf = (x, name) => / data-uses-diverged="([^"]*)"/.exec(sheetLine(x, name))?.[1] ?? null;
  // The notices on a page: what each says.
  const notices = (x, name) => [...(sheetPart(x).split(`\n<svg class="ss-sheet" data-name="${name}"`)[1] ?? '').split('\n<svg class="ss-sheet"')[0].matchAll(/<g class="ss-drift">.*?font-weight:bold">([^<]*)</g)].map(m => m[1]);
  const variant = (name, from, to) => { const f = path.join(dir, name + '.sheet.svg'); fs.copyFileSync(base, f); edit(f, from, to); return [f, cli('recalc', f)]; };
  ok('the copy of the kit with Notes and Weights passes check, and no page is marked', cli('check', base).status === 0 && !sheetPart(read(base)).includes('data-uses-diverged'));
  let [f, r] = variant('typed', '\nD8 =SUM(D5_D7)\n', '\nD8 2000\n');
  let t = read(f), c = cli('check', f);
  const lines = ['sheet Summary uses data out of sync with its builder: Summary.B3 uses Kit.D8', 'figure Packing uses data out of sync with its builder: its data uses Kit.D8 through Summary.B3',
    'sheet Notes uses data out of sync with its builder: Notes.B2 uses Kit.D8 through Summary.B7 and Summary.B3', 'chart Weights uses data out of sync with its builder: its data uses Kit.D8 through Summary.B3'];
  ok('a value typed by hand over Kit.D8 makes Kit diverge; Summary, Packing, Notes and Weights each carry data-uses-diverged="Kit" and the notice on each page, and Kit only its own',
     ['Summary', 'Packing', 'Notes', 'Weights'].every(n => usesOf(t, n) === 'Kit' && same(notices(t, n), ['Uses data out of sync with its builder'])) &&
     usesOf(t, 'Kit') === null && same(notices(t, 'Kit'), ['Out of sync with its builder', 'Out of sync with its builder']), ['Kit', 'Summary', 'Packing', 'Notes', 'Weights'].map(n => sheetLine(t, n) + ' ' + q(notices(t, n))).join('\n'));
  ok('recalc warns of each such page, and check fails it, naming its first value that uses a changed cell and the steps between them',
     lines.every(l => r.out.includes('warning: ' + l) && c.out.includes('- ' + l)) && c.status === 1, r.out + c.out);
  const rebuilt = cli('build', f);
  ok('rebuilding Kit clears every page that used it', rebuilt.status === 0 && !sheetPart(read(f)).includes('data-uses-diverged') && !sheetPart(read(f)).includes('ss-drift') && cli('check', f).status === 0, rebuilt.out);
  // Changes that reach no other page.
  [f, r] = variant('unread', /(\nD7 =B7 \* C7\n)/, '$1A5 \'Tent!\n');
  const unread = [read(f), r.out];
  [f, r] = variant('look', /(<svg class="ss-col" id="Kit\.col-D"[^>]*) width="\d+"/, '$1 width="150"');
  const look = read(f);
  [f, r] = variant('kept', /<text id="Kit\.D8"([^>]*)>/, '<text id="Kit.D8"$1 style="fill:#c00">');
  edit(f, /<text id="Kit\.A6"([^>]*)>/, '<text id="Kit.A6"$1 data-keep="next">');
  cli('recalc', f);
  const kept = read(f);
  ok('a changed Kit cell that no value reads, a column widened by hand, and a cell that values read given a style and a keep mark each make Kit diverge and mark no other page',
     [unread[0], look, kept].every(x => / data-built="diverged"/.test(sheetLine(x, 'Kit')) && !sheetPart(x).includes('data-uses-diverged')), [unread[1], sheetLine(look, 'Kit'), sheetLine(kept, 'Kit')].join('\n'));
  // A number format, on a cell that a chart's range holds.
  [f, r] = variant('format', '\n<script', '\n<metadata class="ss-chart" data-name="Items"><![CDATA[\ndata Kit.A5_C7\n]]></metadata>\n<script');
  edit(f, /<text id="Kit\.C6"([^>]*) data-fmt="#,##0"/, '<text id="Kit.C6"$1 data-fmt="0.0"');
  r = cli('recalc', f);
  t = read(f);
  ok('a changed number format on a Kit cell that a chart\'s range holds marks that chart, and the pages whose values read the cell',
     usesOf(t, 'Items') === 'Kit' && r.out.includes('chart Items uses data out of sync with its builder: its data uses Kit.C6') && usesOf(t, 'Summary') === 'Kit' && usesOf(t, 'Weights') === 'Kit', r.out + sheetLine(t, 'Items'));
  // Notes.B2 is cleared, so that the name Notes.B3 computes is its only way to Kit.D13.
  [f] = variant('computed', '\nD13 =SUM(D10_D12)\n', '\nD13 1000\n');
  edit(f, '\nB2 =Summary.B7\n', '\n');
  r = cli('recalc', f);
  ok('a formula that reads a Kit cell by a name it computes, as Kit[\'D\' + 13], marks its page when that cell changes',
     usesOf(read(f), 'Notes') === 'Kit' && r.out.includes('sheet Notes uses data out of sync with its builder: Notes.B3 uses Kit.D13'), r.out);
  f = path.join(dir, 'marked.sheet.svg');
  fs.copyFileSync(base, f);
  edit(f, 'data-name="Notes" data-rows="3"', 'data-name="Notes" data-rows="3" data-uses-diverged="Kit"');
  const added = cli('check', f);
  [f] = variant('removed', '\nD8 =SUM(D5_D7)\n', '\nD8 2000\n');
  edit(f, 'data-name="Notes" data-rows="3" data-uses-diverged="Kit"', 'data-name="Notes" data-rows="3"');
  const removed = cli('check', f);
  ok('check fails a data-uses-diverged added or removed by hand', added.status === 1 && added.out.includes('stale or not in canonical form') && removed.status === 1 && removed.out.includes('stale or not in canonical form'), added.out + removed.out);
  // A value typed into a hand-made sheet that a built sheet reads: the builders test's Calc reads Data.A1.
  const calc = path.join(tmp, 'builders', 'calc.sheet.svg');
  ok('a value typed into a hand-made sheet that a built sheet reads leaves the built sheet as it was, unmarked',
     /<text id="Calc\.B1"[^>]*>14</.test(read(calc)) && / data-built="in-sync"/.test(sheetLine(read(calc), 'Calc')) && !sheetPart(read(calc)).includes('data-uses-diverged'));
}

console.log('# several sheets in Chrome');
{
  const browser = await launch();
  try {
    const downloads = path.join(tmp, 'sheet-downloads');
    fs.mkdirSync(downloads);
    await browser.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads, eventsEnabled: true });
    const page = await browser.newPage({ width: 1000, height: 700 });
    const f = copy('units.sheet.svg', tmp, CONV), original = read(f);
    await page.goto('file://' + f);
    await page.eval('SvgSheet.ready.then(() => 1)');
    const d = chromeDriver(page), text = () => page.eval('SvgSheet.text()');
    const tabsNow = () => page.eval(`[...document.querySelectorAll('.strip > *, .tabs > .add')].map(b => (b.localName === 'input' ? b.value : b.textContent) + (b.classList.contains('on') ? '*' : '')).join()`);
    const status = () => page.eval(`document.querySelector('.st').textContent`);
    ok('the editor opens a document with several sheets byte for byte, with a tab for each and + to add one, the first sheet shown',
       await text() === original && await tabsNow() === 'Length*,Weight,Temperature,+', await tabsNow());
    const outline = await page.eval(`(r => ['visibility', 'x', 'y', 'width', 'height'].map(k => r.getAttribute(k)).join())(document.querySelector('#ss-ui .pg'))`);
    ok('a dashed outline marks the page, from the corner of A1, since the picture has no headings', outline === 'visible,31.5,21.5,319,149', outline);
    await d.click('[data-sheet=Weight]');
    await d.entry('A2', '2');
    const weight = [await d.text('B2'), await page.eval('SvgSheet.model.name'), await tabsNow()];
    await d.click('[data-sheet=Length]');
    const length = [await d.text('B2'), await d.input('A2')];
    ok('a click on a tab shows its sheet: typing into Weight recalculates Weight, and Length is as it was',
       same(weight, ['4.41', 'Weight', 'Length,Weight*,Temperature,+']) && same(length, ['3.28', '1']), JSON.stringify([weight, length]));
    const t1 = await text(), lines = changed(original, t1);
    ok('the file keeps every sheet: only Weight\'s cells and its table\'s row change', t1.includes('\n| 2 | 2 | 4.41 | 70.5 |\n') &&
       lines.length === 8 && lines.every(x => x.includes('id="Weight.') || x.startsWith('| 2 | ')), lines.join('\n'));
    await d.menu('Sheet', 'Insert sheet');
    await d.entry('A1', 'note');
    const inserted = [await tabsNow(), await text()];
    ok('Sheet > Insert sheet adds Sheet1 after the sheet shown and shows it; the file gains its view and page, and later views move down',
       inserted[0] === 'Length,Sheet1*,Weight,Temperature,+' && inserted[1].includes('<view id="Sheet1" viewBox="31 192 320 150"/>') &&
       inserted[1].includes('<view id="Temperature" viewBox="31 534 320 150"/>') && inserted[1].includes('<text id="Sheet1.A1" x="4" y="37">note</text>'), inserted[0]);
    await d.dblclick('[data-sheet=Sheet1]');
    await d.type('Notes');
    await d.enter();
    await d.idle();
    const renamed = [await tabsNow(), await text()];
    await d.dblclick('[data-sheet=Notes]');
    await d.type('2nd');
    await d.enter();
    await d.idle();
    const bad = [await tabsNow(), await status()];
    await d.dblclick('[data-sheet=Notes]');
    await d.type('Weight');
    await d.enter();
    await d.idle();
    const taken = [await tabsNow(), await status()];
    ok('a double click on a tab renames it in place, and the file\'s view and ids follow the name',
       renamed[0] === 'Length,Notes*,Weight,Temperature,+' && renamed[1].includes('<view id="Notes"') && renamed[1].includes('id="Notes.A1"') && !sheetPart(renamed[1]).includes('Sheet1'), renamed[0]);
    ok('a name that doesn\'t start with a letter, or that another sheet has, is refused, and the status line says why',
       bad[0] === renamed[0] && bad[1].startsWith('not renamed: a sheet\'s name is a letter') && taken[0] === renamed[0] && taken[1] === 'not renamed: another sheet is already named Weight',
       JSON.stringify([bad, taken]));
    await d.menu('Sheet', 'Move sheet right');
    const moved = await tabsNow();
    await d.menu('Sheet', 'Delete sheet');
    const deleted = await tabsNow();
    await d.ctrl('z');
    await d.idle();
    const undone = await tabsNow();
    ok('Move sheet right moves it, Delete sheet deletes it and shows the next, and Ctrl+Z puts it back',
       moved === 'Length,Weight,Notes*,Temperature,+' && deleted === 'Length,Weight,Temperature*,+' && undone === moved, JSON.stringify([moved, deleted, undone]));
    for (let i = 0; i < 5; i++) await d.ctrl('z');
    await d.idle();
    ok('five more Ctrl+Z undo the move, the rename, the note, the inserted sheet and the edit, giving back the file byte for byte', await text() === original, changed(original, await text()).join('\n'));
    await d.menu('File', 'Page setup…');
    const fit = await page.eval(`[...document.querySelectorAll('.menu .mi')].some(b => b.textContent === 'Fit to content')`);
    await page.eval(`(document.querySelector('[data-page=width]').value = '360', document.querySelector('[data-page=height]').value = '8', 1)`);
    await d.click('.apply');
    await d.idle();
    const sized = (await text()).split('\n');
    ok('File > Page setup… sets every sheet\'s page, its width in px and its height in rows: 8 rows is 176 px; a document with several sheets can\'t fit to content',
       !fit && sized[1].includes(' data-page="360x176" width="360" height="176" viewBox="31 21 360 176"') && sized.includes('<view id="Weight" viewBox="31 218 360 176"/>'), sized[1]);
    // Columns A and B are 100 px wide and rows 22 px tall, and the picture starts at (31, 21).
    await d.click('[data-sheet=Length]');
    await d.drag('A1', 'B3');
    await d.menu('File', 'Page setup…', 'Set page to selection');
    const toSel = [(await text()).split('\n'), await status()];
    await d.click('A1');
    await d.menu('File', 'Page setup…', 'Set page to selection');
    const small = [(await text()).split('\n')[1], await status()];
    for (let i = 0; i < 2; i++) await d.ctrl('z');
    await d.idle();
    const unset = (await text()).split('\n')[1];
    ok('Page setup… > Set page to selection ends every sheet\'s page at the selection\'s bottom-right corner: A1:B3 gives 201 x 67',
       toSel[0][1].includes(' data-page="201x67" width="201" height="67" viewBox="31 21 201 67"') && toSel[0].includes('<view id="Weight" viewBox="31 109 201 67"/>') &&
       toSel[1] === 'the page is 201 × 67 px', JSON.stringify([toSel[0][1], toSel[1]]));
    ok('a page is at least 50 px tall, so A1 alone gives 101 x 50 and the status line says why; Ctrl+Z twice gives back the 360 x 176 page',
       small[0].includes(' data-page="101x50" width="101" height="50"') && small[1] === 'the page is 101 × 50 px, since a page is 100 to 4000 px wide and 50 to 4000 px tall' &&
       unset.includes(' data-page="360x176"'), JSON.stringify([small, unset]));
    await d.click('[data-sheet=Weight]');
    await d.menu('File', 'Export CSV');
    const csvFile = path.join(downloads, 'units-Weight.csv');
    ok('Export CSV exports the sheet shown, named after the file and the sheet: units.sheet.svg gives units-Weight.csv',
       await waitFile(csvFile) && read(csvFile).startsWith('Kilograms,Pounds,Ounces\r\n1,2.20,35.3\r\n'), fs.readdirSync(downloads).join(', '));
    // A file with one sheet and no page becomes a document of several when a sheet is added, and goes back.
    const g = copy('one.sheet.svg', tmp, FITTED), one = read(g);
    await page.goto('file://' + g);
    await page.eval('SvgSheet.ready.then(() => 1)');
    await d.menu('File', 'Page setup…');
    const fields = await page.eval(`[...document.querySelectorAll('[data-page]')].map(i => i.value).join(' x ')`);
    await d.key('Escape');
    ok('with no page set, Page setup… shows the size of the picture, which fits the sheet: 585 px wide and 12 rows tall for the budget, on 1 page', fields === '585 x 12 x 1', fields);
    await d.menu('Sheet', 'Insert sheet');
    const two = await text(), twoFile = path.join(tmp, 'two.sheet.svg');
    fs.writeFileSync(twoFile, two);
    const newCols = [...two.matchAll(/<svg class="ss-col" id="Sheet2\.col-([A-Z]+)"/g)].map(m => m[1]).join('');
    ok('inserting a sheet into a file with one turns it into a document of two, Sheet1 and Sheet2, on default pages of 10 columns and 20 rows, 801 x 440, which the new sheet\'s 10 columns and 20 rows fill; it passes check',
       two.split('\n')[1].includes(' data-page="801x440" width="801" height="440" viewBox="31 21 801 440"') && two.includes('<view id="Sheet1"') &&
       two.includes('<view id="Sheet2"') && two.includes('<text id="Sheet1.A1"') && newCols === 'ABCDEFGHIJ' && two.includes('<svg class="ss-sheet" data-name="Sheet2" data-rows="20"') &&
       cli('check', twoFile).status === 0, two.split('\n')[1] + ' ' + newCols);
    await d.menu('Sheet', 'Delete sheet');
    const back = await text();
    await d.menu('File', 'Page setup…');
    await d.click('menu:Fit to content');
    await d.idle();
    ok('deleting it leaves one sheet on its page, still with its view, and Page setup… > Fit to content gives back the file byte for byte',
       back.split('\n')[1].includes(' data-page="801x440" width="801" height="440"') && back.includes('\n<view id="Sheet1" viewBox="31 21 801 440"/>\n') &&
       back.includes('\n<svg class="ss-sheet" data-name="Sheet1" data-rows="12" width="832" height="461">\n') && await text() === one, back.split('\n')[1]);
    await d.dblclick('[data-sheet=Sheet1]');
    await d.type('Budget');
    await d.enter();
    await d.idle();
    const named = await text();
    ok('renaming the only sheet renames its view, which an image\'s URL picks, its blocks and its ids',
       named.includes('<view id="Budget" viewBox="31 21 801 440"/>') && named.includes('<svg class="ss-sheet" data-name="Budget"') && named.includes('<text id="Budget.A1"'), named.split('\n')[1]);

    // The trip budget, whose Summary names the cells of Travel and Stay, as in =Travel.D5.
    const t = copy('trip.sheet.svg', tmp, TRIP), trip = read(t);
    await page.goto('file://' + t);
    await page.eval('SvgSheet.ready.then(() => 1)');
    const inputOf = (sheet, id) => page.eval(`SvgSheet.doc.sheets.find(s => s.name === ${q(sheet)})?.cells[${q(id)}]?.input ?? null`);
    const shownOf = async (sheet, id) => (new RegExp(`<text id="${sheet}\\.${id}"[^>]*>([^<]*)<`).exec(await text()) || [])[1];
    ok('the editor opens the trip budget byte for byte, Summary showing what Travel and Stay add up to', await text() === trip && await shownOf('Summary', 'B4') === '2,063');
    await d.click('[data-sheet=Travel]');
    await d.entry('B2', '3');
    const typed = [await shownOf('Summary', 'B2'), await shownOf('Summary', 'B4')];
    ok('typing 3 flights into Travel recalculates Summary, which names Travel\'s cells: Travel.D5 is 1,508 and the total 2,483', same(typed, ['1,508', '2,483']), JSON.stringify(typed));
    await d.ctrl('z');
    await d.idle();
    await d.click('A3');
    await d.menu('Insert', 'Rows above');
    const grown = [await inputOf('Summary', 'B2'), await inputOf('Summary', 'B6'), await shownOf('Summary', 'B4')];
    await d.click('A6');
    await d.menu('Edit', 'Delete rows');
    const lost = [await inputOf('Summary', 'B2'), await shownOf('Summary', 'B2')];
    ok('a row inserted in Travel moves Summary\'s references to it, Travel.D5 to Travel.D6 and Travel.D2_D4 to Travel.D2_D5, and leaves Stay.D2_D3 and the values alone',
       same(grown, ['=Travel.D6', '=MAX(Travel.D2_D5, Stay.D2_D3)', '2,063']), JSON.stringify(grown));
    ok('deleting Travel\'s total row turns the reference to it into Travel.REF_ERROR, which shows #REF', same(lost, ['=Travel.REF_ERROR', '#REF']), JSON.stringify(lost));
    for (let i = 0; i < 2; i++) await d.ctrl('z');
    await d.idle();
    await d.click('[data-sheet=Summary]');
    await d.click('A2');
    await d.menu('Insert', 'Rows above');
    const own = [await d.input('B3'), await d.input('C3'), await d.input('B5'), await d.input('B7')];
    ok('a row inserted in Summary moves its own references and not those it names on Travel or Stay',
       same(own, ['=Travel.D5', '=B3 / B$5', '=SUM(B3_B4)', '=MAX(Travel.D2_D4, Stay.D2_D3)']), JSON.stringify(own));
    await d.ctrl('z');
    await d.idle();
    await d.entry('C5', '=Travel.D3');
    await d.pick('C5', 'C6');
    await d.ctrl('d');
    await d.idle();
    const filled = [await d.input('C6'), await d.text('C6')];
    ok('fill moves a reference to another sheet as it moves one to its own: =Travel.D3 filled down gives =Travel.D4, 108', same(filled, ['=Travel.D4', '108']), JSON.stringify(filled));
    for (let i = 0; i < 2; i++) await d.ctrl('z');
    await d.idle();
    await d.dblclick('[data-sheet=Travel]');
    await d.type('Trips');
    await d.enter();
    await d.idle();
    const renamedRefs = [await inputOf('Summary', 'B2'), await inputOf('Summary', 'B6'), await shownOf('Summary', 'B4')];
    ok('renaming Travel to Trips renames every reference to it', same(renamedRefs, ['=Trips.D5', '=MAX(Trips.D2_D4, Stay.D2_D3)', '2,063']), JSON.stringify(renamedRefs));
    const refused = [];
    for (const name of ['Q1', 'A1_B2', 'Math', 'SUM', 'if', 'Q1-costs']) {
      await d.dblclick('[data-sheet=Trips]');
      await d.type(name);
      await d.enter();
      await d.idle();
      refused.push(await status());
    }
    ok('a name a formula would read as something else is refused, and the status line says why', same(refused, ['not renamed: in a formula, Q1 is a cell',
       'not renamed: in a formula, A1_B2 is a range', 'not renamed: in a formula, Math already has a meaning', 'not renamed: in a formula, SUM already has a meaning',
       'not renamed: in a formula, if already has a meaning', 'not renamed: in a formula, Q1-costs would be a subtraction']) && await tabsNow() === 'Summary,Trips*,Stay,+', refused.join('\n') + '\n' + await tabsNow());
    await d.click('[data-sheet=Stay]');
    await d.menu('Sheet', 'Delete sheet');
    const gone = [await inputOf('Summary', 'B3'), await shownOf('Summary', 'B3'), await inputOf('Summary', 'B6')];
    ok('deleting Stay turns each reference to it into REF_ERROR.D4 and so on, which shows #REF', same(gone, ['=REF_ERROR.D4', '#REF', '=MAX(Trips.D2_D4, REF_ERROR.D2_D3)']), JSON.stringify(gone));
    for (let i = 0; i < 2; i++) await d.ctrl('z');
    await d.idle();
    ok('Ctrl+Z puts back the sheet and the name, giving back the file byte for byte', await text() === trip, changed(trip, await text()).join('\n'));
  } finally {
    await browser.close();
  }
}

console.log('# tabs that don\'t fit, in Chrome');
{
  const browser = await launch();
  try {
    const page = await browser.newPage({ width: 1000, height: 700 });
    const f = copy('tabs.sheet.svg', tmp, CONV), original = read(f);
    await page.goto('file://' + f);
    await page.eval('SvgSheet.ready.then(() => 1)');
    const d = chromeDriver(page), ev = e => page.eval(e), state = async () => JSON.parse(await ev(TAB_STATE));
    // The tabs' row, which lies below the 32 px bar, in a picture of the window: its first 480 px,
    // as wide as the editor was under 0.17, before it spanned the window in 0.21.
    const row = async () => Buffer.from((await page.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 32, width: 480, height: 26, scale: 1 } })).data, 'base64');
    const fits = await row();
    const { found, n } = await tabPaging(ev, d.click, d.idle);
    ok('in Chrome, page buttons show when the tabs don\'t all fit, and each moves the strip by half its width, to the start and to the end; + stays in view', !found.length, found.join('\n'));
    // Paging leaves the tab of the sheet shown out of view, even as the sheet is edited, until another
    // sheet is shown: here one inserted after Temperature, at the end.
    for (let i = 0; i < 20 && (await state()).pagers.startsWith('on'); i++) await d.click('.pager');
    await d.entry('A1', 'note');
    const paged = await state();
    await d.click('.tab.add');
    await d.idle();
    const added = await state();
    ok('paged to the start, the tab of Temperature, the sheet shown, stays out of view as it is edited; a sheet then inserted after it has its tab scrolled into view at the end',
       paged.on === 'Temperature' && paged.left === 0 && !paged.seen.includes('Temperature') && added.on === 'Sheet' + (n + 1) && added.seen.endsWith(`,Temperature,Sheet${n + 1}`) &&
       Math.abs(added.left - added.end) <= 1, JSON.stringify([paged, added]));
    // A sideways wheel moves the strip, and an upright one leaves it.
    const [x, y] = await d.at('.strip');
    const before = (await state()).left;
    await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: -40, deltaY: 0 });
    await sleep(50);
    const swiped = (await state()).left;
    await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: -40 });
    await sleep(50);
    ok('a sideways wheel over the tabs moves the strip by its distance, and an upright one doesn\'t', swiped === before - 40 && (await state()).left === swiped, JSON.stringify([before, swiped, (await state()).left]));
    for (let i = 0; i < n + 2; i++) await d.ctrl('z');
    await d.idle();
    const back = await state();
    ok('Ctrl+Z undoes the inserts and the note, giving back the file byte for byte, and with the three tabs the page buttons hide again',
       await page.eval('SvgSheet.text()') === original && back.pagers === 'hidden,hidden' && back.left === 0, JSON.stringify(back));
    // The conversions example under 0.17, whose tabs' row had no strip.
    const old = copy('tabs-0.17.sheet.svg', tmp, CONV);
    fs.writeFileSync(old, read(old).split('\n').map(l => l.startsWith('<script') ? `<script data-engine="svg-sheet/0.17" data-sha256="${JSON.parse(read(path.join(HERE, 'releases.json')))['svg-sheet/0.17']}"><![CDATA[${read(path.join(HERE, 'releases', '0.17.min.js'))}]]></script>` : l).join('\n'));
    cli('recalc', old);
    await page.goto('file://' + old);
    await page.eval('SvgSheet.ready.then(() => 1)');
    ok('tabs that fit look as they did under 0.17, pixel for pixel', read(old).includes('data-sheet="svg-sheet/0.17"') && (await row()).equals(fits));
  } finally {
    await browser.close();
  }
}

console.log('# boxes that would scroll, in Chrome');
{
  const browser = await launch();
  try {
    const page = await browser.newPage({ width: 900, height: 260 }), d = chromeDriver(page);
    const found = await scrollBoxes({ goto: f => page.goto('file://' + f), ev: e => page.eval(e), click: d.click,
      shot: async () => Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
      wheel: (x, y, deltaY) => page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY }),
      ctrlEnd: () => d.key('End', { code: 'End', windowsVirtualKeyCode: 35, modifiers: 2 }) }, copy('drift-c.sheet.svg', tmp, DRIFT), copy('blank-c.sheet.svg', tmp, path.join(HERE, 'examples/blank.sheet.svg')));
    ok('in Chrome, a dialog taller than the window runs on below it, and the window scrolls to its foot; the expanded bar shows an input of 15 lines, and the wheel and Ctrl+End move through it', !found.length, found.join('\n'));
  } finally {
    await browser.close();
  }
}

console.log('# object sheets in Chrome');
{
  const browser = await launch();
  try {
    const page = await browser.newPage({ width: 900, height: 400 }), d = chromeDriver(page);
    const drv = { goto: async f => { await page.goto('file://' + f); await page.eval('SvgSheet.ready.then(() => 1)'); }, ev: e => page.eval(e), click: d.click, idle: d.idle, type: d.type, enter: d.enter,
      escape: () => d.key('Escape', { code: 'Escape', windowsVirtualKeyCode: 27 }), undo: () => d.ctrl('z'),
      shot: async () => Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
      wheel: (x, y, deltaY) => page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY }) };
    const boxes = await objectBoxes(drv, copy('cafe-c.sheet.svg', tmp, CAFE), cafeFigure(tmp, 'cafe-fig-c.sheet.svg')[0]);
    ok('in Chrome, an object sheet\'s tab shows its JSON in a box that fills the window and scrolls by the wheel; JSON that isn\'t valid, or has a key twice, keeps the sheet shown and the file unsaved; an edit takes effect on leaving, and Ctrl+Z undoes it; Insert > Object sheet adds one; renaming it renames the paths that read it; a figure drawn from it is drawn again after an edit',
       !boxes.length, boxes.join('\n'));
    const data = await dataBoxes(drv, ...dataFiles(tmp, 'c'), copy('rail-c.sheet.svg', tmp, RAIL));
    ok('in Chrome, an edit to the builder\'s data is checked by its validator and rebuilds the sheets in sync with it; the data sheet can\'t be deleted, and is read-only when marked so or when the builder gives no validator',
       !data.length, data.join('\n'));
  } finally {
    await browser.close();
  }
}

console.log('# the bar\'s room in Chrome');
{
  const browser = await launch();
  try {
    const page = await browser.newPage({ width: 1280, height: 500 }), d = chromeDriver(page);
    const room = await barRoom({ goto: async f => { await page.goto('file://' + f); await page.eval('SvgSheet.ready.then(() => 1)'); }, ev: e => page.eval(e), click: d.click, dblclick: d.dblclick,
      idle: d.idle, type: d.type, enter: d.enter, escape: () => d.key('Escape', { code: 'Escape', windowsVirtualKeyCode: 27 }),
      shot: async () => Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
      size: (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }) },
      copy('cafe-bar-c.sheet.svg', tmp, CAFE), copy('plan-bar-c.sheet.svg', tmp, PLAN));
    ok('in Chrome, the editor is as wide as the window at least, less its scrollbar, so a sheet of 2 columns leaves the formula box room; the box keeps 200 px when the status line\'s message is long, which is cut off with the whole message as its tooltip; and the box, editing, takes the status line\'s room',
       !room.length, room.join('\n'));
  } finally {
    await browser.close();
  }
}

console.log('# clicks with the window scrolled, in Chrome');
{
  const browser = await launch();
  try {
    const page = await browser.newPage({ width: 600, height: 360 }), d = chromeDriver(page);
    const mouse = (type, [x, y], o = {}) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...o });
    const scrolled = await scrolledClicks({ goto: async f => { await page.goto('file://' + f); await page.eval('SvgSheet.ready.then(() => 1)'); }, ev: e => page.eval(e), click: d.click,
      drag: async (p, r) => { await mouse('mousePressed', p); await mouse('mouseMoved', [(p[0] + r[0]) / 2, (p[1] + r[1]) / 2], { buttons: 1 }); await mouse('mouseMoved', r, { buttons: 1 }); await mouse('mouseReleased', r); await sleep(30); },
      size: (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }) }, copy('plan-scroll-c.sheet.svg', tmp, PLAN));
    ok('in Chrome, with the window scrolled down, a click selects the cell under the pointer and a drag the cells it crosses; scrolled across, dragging a column letter\'s edge widens that column',
       !scrolled.length, scrolled.join('\n'));
  } finally {
    await browser.close();
  }
}

console.log('# pages in Chrome');
{
  const browser = await launch();
  try {
    const page = await browser.newPage({ width: 1000, height: 700 });
    const f = copy('plan.sheet.svg', tmp, PLAN), original = read(f);
    await page.goto('file://' + f);
    await page.eval('SvgSheet.ready.then(() => 1)');
    const d = chromeDriver(page), text = () => page.eval('SvgSheet.text()'), status = () => page.eval(`document.querySelector('.st').textContent`);
    // The dashed outline round the sheet's pages, and the dashed line at each break between two.
    const marks = () => page.eval(`[...document.querySelectorAll('#ss-ui .pg')].map(e => e.localName === 'rect' ? ['x', 'y', 'width', 'height'].map(k => e.getAttribute(k)).join() : e.getAttribute('d')).join(' | ')`);
    const y = id => page.eval(`document.getElementById(${q(id)}).getAttribute('y')`);
    ok('the editor opens the savings plan byte for byte and shows Plan whole: a dashed outline round its 3 pages, a dashed line at each break, and row 40 after the second, as the picture has it',
       await text() === original && await marks() === '31.5,21.5,800,1319 | M31 461.5h801M31 901.5h801' && await y('A40') === '917', await marks());
    await d.menu('File', 'Page setup…');
    const fields = await page.eval(`[...document.querySelectorAll('.pagef [data-page]')].map(i => i.value).join()`);
    await page.eval(`(document.querySelector('[data-page=pages]').value = '4', 1)`);
    await d.click('.apply');
    await d.idle();
    const four = [await text(), await marks()];
    ok('File > Page setup… shows the page, 801 px wide and 20 rows tall, and Plan\'s 3 pages; 4 pages gives Plan a fourth view, and Summary\'s moves down a page',
       fields === '801,20,3' && four[0].includes('<view id="Plan.4" viewBox="31 1341 801 440"/>') && four[0].includes('<view id="Summary" viewBox="31 1802 801 440"/>') &&
       four[1].startsWith('31.5,21.5,800,1759 | '), fields + ' ' + four[1]);
    await d.menu('File', 'Page setup…', 'Fit pages to sheet');
    ok('Page setup… > Fit pages to sheet gives Plan the 3 pages its rows need, and the file back byte for byte', await text() === original && await status() === 'sheet Plan spans 3 pages', await status());
    await d.click('[data-sheet=Summary]');
    await d.entry('B5', '10');
    await d.click('[data-sheet=Plan]');
    const moved = [await y('A20'), await text()];
    ok('typing 10 into Summary\'s B5 moves the note to month 10, and on Plan row 19 grows so that row 20 starts page 2, in the editor as in the file',
       moved[0] === '477' && moved[1].includes('<text id="Plan.A20" x="100%" dx="-4" y="477"'), moved[0]);
    await d.ctrl('z');
    await d.idle();
    await d.click('[data-sheet=Plan]');
    await d.menu('File', 'Page setup…');
    await page.eval(`(document.querySelector('[data-page=height]').value = '21', 1)`);
    await d.click('.apply');
    await d.idle();
    const rows21 = (await text()).split('\n')[1];
    await d.ctrl('z');
    await d.idle();
    ok('a height of 21 rows gives every page 462 px', rows21.includes(' data-page="801x462" width="801" height="462"'), rows21);
    await d.menu('View', 'Image view', 'Show cell row/column headings');
    const heads = (await text()).split('\n')[1];
    await d.ctrl('z');
    await d.idle();
    ok('with a sheet of several pages, Show cell row/column headings adds the letters to a page as a row of their own: 801 x 440 becomes 832 x 462', heads.includes(' data-page="832x462" data-headings="on"'), heads);
    ok('Ctrl+Z gives back the file byte for byte', await text() === original, changed(original, await text()).join('\n'));
    // A file of one sheet with no page, given 2 pages, and fitted to its content again.
    const g = copy('one.sheet.svg', tmp, FITTED), one = read(g);
    await page.goto('file://' + g);
    await page.eval('SvgSheet.ready.then(() => 1)');
    await d.menu('File', 'Page setup…');
    await page.eval(`(document.querySelector('[data-page=pages]').value = '2', 1)`);
    await d.click('.apply');
    await d.idle();
    const split = await text();
    await d.menu('File', 'Page setup…');
    await d.click('menu:Fit to content');
    await d.idle();
    ok('a file of one sheet given 2 pages is written on pages of whole rows, 585 x 264, with views Sheet1 and Sheet1.2; Fit to content gives back the file byte for byte',
       split.split('\n')[1].includes(' data-page="585x264"') && split.includes('<view id="Sheet1.2" viewBox="31 285 585 264"/>') && await text() === one, split.split('\n')[1]);
  } finally {
    await browser.close();
  }
}

console.log('# keep with next in Chrome');
{
  const browser = await launch();
  try {
    const page = await browser.newPage({ width: 1000, height: 700 });
    const f = copy('groups.sheet.svg', tmp, GROUPS), original = read(f);
    await page.goto('file://' + f);
    await page.eval('SvgSheet.ready.then(() => 1)');
    const d = chromeDriver(page), text = () => page.eval('SvgSheet.text()');
    const y = id => page.eval(`document.getElementById(${q(id)}).getAttribute('y')`);
    const keep = id => page.eval(`SvgSheet.model.cells[${q(id)}]?.keep ?? null`);
    const marks = () => page.eval(`document.querySelector('#ss-ui .km').getAttribute('d')`);
    const ticked = async () => { await d.menu('Format'); const v = await page.eval(`[...document.querySelectorAll('.mi')].find(b => b.textContent === 'Keep with next row').getAttribute('aria-checked')`); await d.key('Escape'); return v; };
    const m0 = await marks();
    ok('the editor opens the grouped expenses byte for byte, with a mark in the heading of each of the 7 label rows, and Food where the picture has it, on page 2',
       await text() === original && (m0.match(/M3 /g) || []).length === 7 && await y('A20') === '477', m0);
    await d.click('A20');
    const onLabel = await ticked();
    await d.click('A19');
    const onItem = await ticked();
    await d.menu('Format', 'Keep with next row');
    const both = [await keep('A19'), await y('A19'), await y('A20'), /<text id="Expenses\.A19" x="4" y="477"[^>]* data-keep="next">Taxis<\/text>/.test(await text())];
    ok('Format > Keep with next row is ticked on a label and not on an item; on Taxis, it marks the row, which then moves to page 2 with Food, in the editor and in the file',
       onLabel === 'true' && onItem === 'false' && same(both, ['next', '477', '499', true]), JSON.stringify([onLabel, onItem, both]));
    await d.ctrl('z');
    await d.idle();
    await d.click('A20');
    await d.menu('Format', 'Keep with next row');
    const cleared = [await keep('A20'), await y('A20')];
    await d.ctrl('z');
    await d.idle();
    ok('on Food, which has the mark, it clears it, and Food ends page 1 again; Ctrl+Z puts the mark back', same(cleared, [null, '455']) && await keep('A20') === 'next' && await y('A20') === '477', JSON.stringify(cleared));
    await d.pick('A20', 'A21');
    await d.ctrl('d');
    await d.idle();
    const down = [await d.input('A21'), await keep('A21'), await keep('A20')];
    await d.ctrl('z');
    await d.idle();
    await d.pick('A37', 'A38');
    await d.ctrl('d');
    await d.idle();
    const onto = [await d.input('A38'), await keep('A38')];
    await d.ctrl('z');
    await d.idle();
    ok('fill copies a label but not its mark, and filling onto a marked row leaves its mark', same(down, ['Food', null, 'next']) && same(onto, ['First aid', 'next']), JSON.stringify([down, onto]));
    await d.click('A20');
    await d.menu('Insert', 'Rows above');
    const moved = [await keep('A20'), await keep('A21'), await d.input('A21')];
    await d.ctrl('z');
    await d.idle();
    await d.click('A20');
    await d.menu('Format', 'Clear formatting');
    const plain = await keep('A20');
    await d.ctrl('z');
    await d.idle();
    ok('a row inserted above Food moves its mark with it, and Clear formatting clears the mark', same(moved, [null, 'next', 'Food']) && plain === null, JSON.stringify([moved, plain]));
    ok('Ctrl+Z gives back the file byte for byte', await text() === original, changed(original, await text()).join('\n'));
  } finally {
    await browser.close();
  }
}

console.log('# column heads in Chrome');
{
  const browser = await launch();
  try {
    const page = await browser.newPage({ width: 1000, height: 700 });
    const f = copy('trains.sheet.svg', tmp, TRAINS), original = read(f);
    await page.goto('file://' + f);
    await page.eval('SvgSheet.ready.then(() => 1)');
    const d = chromeDriver(page), text = () => page.eval('SvgSheet.text()');
    const heads = id => page.eval(`SvgSheet.model.cells[${q(id)}]?.heads ?? null`);
    const marks = async () => ((await page.eval(`document.querySelector('#ss-ui .hm').getAttribute('d')`)).match(/M25 /g) || []).length;
    const ticked = async () => { await d.menu('Format'); const v = await page.eval(`[...document.querySelectorAll('.mi')].find(b => b.textContent === 'Column heads row').getAttribute('aria-checked')`); await d.key('Escape'); return v; };
    ok('the editor opens the weekday trains byte for byte, with an H in the heading of rows 3 and 18', await text() === original && await marks() === 2);
    await d.click('A3');
    const onHeads = await ticked();
    await d.click('A4');
    const onTrain = await ticked();
    await d.menu('Format', 'Column heads row');
    const set = [await heads('A4'), /<text id="Trains\.A4"[^>]* data-heads="on">06:05 stopping<\/text>/.test(await text()), await marks()];
    await d.ctrl('z');
    await d.idle();
    await d.click('A3');
    await d.menu('Format', 'Column heads row');
    const cleared = [await heads('A3'), await marks()];
    await d.ctrl('z');
    await d.idle();
    ok('Format > Column heads row is ticked on row 3 and not on row 4; on row 4 it marks the row, in the editor and in the file, and on row 3 it clears the mark; Ctrl+Z puts it back',
       onHeads === 'true' && onTrain === 'false' && same(set, ['on', true, 3]) && same(cleared, [null, 1]) && await heads('A3') === 'on', JSON.stringify([onHeads, onTrain, set, cleared]));
    await d.pick('A3', 'A4');
    await d.ctrl('d');
    await d.idle();
    const down = [await d.input('A4'), await heads('A4')];
    await d.ctrl('z');
    await d.idle();
    await d.pick('A2', 'A3');
    await d.ctrl('d');
    await d.idle();
    const onto = [await d.input('A3'), await heads('A3')];
    await d.ctrl('z');
    await d.idle();
    await d.click('A3');
    await d.menu('Format', 'Clear formatting');
    const plain = await heads('A3');
    await d.ctrl('z');
    await d.idle();
    ok('fill copies the heads but not the mark, filling onto row 3 leaves its mark, and Clear formatting clears it',
       same(down, ['Train', null]) && same(onto, ['Monday to Friday. Platforms can change.', 'on']) && plain === null, JSON.stringify([down, onto, plain]));
    ok('Ctrl+Z gives back the file byte for byte', await text() === original, changed(original, await text()).join('\n'));
  } finally {
    await browser.close();
  }
}

console.log('# builders in Chrome');
{
  const browser = await launch();
  try {
    const downloads = path.join(tmp, 'builder-downloads');
    fs.mkdirSync(downloads);
    await browser.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads, eventsEnabled: true });
    const page = await browser.newPage({ width: 1000, height: 700 });
    const f = copy('drift.sheet.svg', tmp, DRIFT), original = read(f);
    await page.goto('file://' + f);
    await page.eval('SvgSheet.ready.then(() => 1)');
    const d = chromeDriver(page), text = () => page.eval('SvgSheet.text()'), status = () => page.eval(`document.querySelector('.st').textContent`);
    const shown = () => page.eval(`document.querySelector('.dlg').parentNode.getAttribute('visibility') === 'visible' ? document.querySelector('.dlg .box').innerText : ''`);
    const drifted = () => page.eval(`[...document.querySelectorAll('.tab.drift')].map(b => b.textContent).join()`);
    const built = name => page.eval(`SvgSheet.doc.sheets.find(s => s.name === ${q(name)}).built ?? null`);
    const onOpen = await shown();
    ok('the editor opens the pantry with Tins changed by hand byte for byte, with a dialog that lists Tins and its cell, and under it Summary, which uses its changed cell; the tab of Tins is marked, and Summary\'s marked as using it',
       await text() === original && onOpen.includes('Sheets out of sync with the builder') && onOpen.includes('Tins') && onOpen.includes('B2: the builder makes "8", the sheet holds "9"') &&
       /These pages use its changed cells:\s+sheet Summary uses data out of sync with its builder: Summary\.B3 uses Tins\.B2 through Tins\.D8 and Tins\.D2/.test(onOpen) &&
       await drifted() === 'Tins' && await page.eval(`[...document.querySelectorAll('.tab.uses')].map(b => b.textContent).join()`) === 'Summary', onOpen);
    await d.click('button[data-act=keep]');
    const tabsOf = await page.eval(`[...document.querySelectorAll('.tab[data-sheet]')].map(b => [b.textContent, b.classList.contains('built'), /^url\\("data:image\\/svg\\+xml,/.test(getComputedStyle(b, '::before').maskImage), b.title])`);
    ok('each tab of a sheet the builder makes starts with the builder\'s icon, and its tooltip says so, out of sync on Tins; Notes, made by hand, has neither',
       same(tabsOf.map(([n, b, i]) => n + ':' + b + ':' + i), ['Summary:true:true', 'Baking:true:true', 'Tins:true:true', 'Spices:true:true', 'Notes:false:false']) &&
       tabsOf[2][3] === 'Made by the file\'s builder, and out of sync with it. Double-click to rename' && tabsOf[0][3] === 'Made by the file\'s builder. Uses data out of sync with its builder. Double-click to rename' &&
       tabsOf[4][3] === 'Double-click to rename', JSON.stringify(tabsOf));
    const closed = await shown();
    await d.menu('File', 'Builder', 'Show differences');
    const again = await shown();
    await d.key('Escape');
    ok('Keep editing closes the dialog, File > Builder > Show differences opens it again, and Escape closes it', closed === '' && again.includes('Tins') && await shown() === '', JSON.stringify([closed, again]));
    await d.menu('File', 'Builder', 'Show differences');
    await d.click('button[data-act=rebuild]');
    await d.idle();
    const rebuilt = [await built('Tins'), await drifted(), (await text()).includes('data-name="Tins" data-rows="8" data-built="in-sync"')];
    await d.ctrl('z');
    await d.idle();
    ok('Rebuild Tins makes it what the builder makes again, in sync, and Ctrl+Z gives back the hand edit',
       same(rebuilt, ['in-sync', '', true]) && await built('Tins') === 'diverged' && await text() === original, JSON.stringify(rebuilt));
    await d.menu('File', 'Download a copy');
    const asked = await shown();
    await d.click('button[data-act=cancel]');
    const cancelled = [await status(), fs.readdirSync(downloads).length];
    await d.menu('File', 'Download a copy');
    await d.click('button[data-act=save]');
    const file = path.join(downloads, 'drift.sheet.svg');
    ok('Download a copy asks first; Cancel saves nothing, and Save with the notice saves the file with Tins marked diverged',
       asked.includes('Save sheets that differ from the builder?') && same(cancelled, ['not saved', 0]) && await waitFile(file) && read(file) === original, JSON.stringify([asked, cancelled]));
    // A file without the guide for agents opens, and edits, but Save and Download a copy refuse it.
    await page.goto('file://' + noGuide(tmp, 'no-guide.sheet.svg'));
    await page.eval('SvgSheet.ready.then(() => 1)');
    await d.click('B6');
    await d.type('3');
    await d.enter();
    await d.idle();
    const recalculated = await d.text('D12');
    await d.menu('File', 'Download a copy');
    const refusedDownload = await status();
    await d.menu('File', 'Save as…');
    const refusedSave = await status(), picker = await page.eval('typeof window.showSaveFilePicker');
    ok('a file with no guide for agents opens and recalculates, but Download a copy and Save as… refuse it and say to run upgrade',
       recalculated === '1,428.71' && refusedDownload === NO_GUIDE_SAY && refusedSave === (picker === 'function' ? NO_GUIDE_SAY : 'saving to a file needs Chrome or Edge; use Download a copy') &&
       !fs.existsSync(path.join(downloads, 'no-guide.sheet.svg')), JSON.stringify([recalculated, refusedDownload, refusedSave, picker]));
    // The pantry in sync: a hand edit marks its sheet, and moving a sheet doesn't.
    const g = copy('pantry.sheet.svg', tmp, PANTRY), clean = read(g);
    await page.goto('file://' + g);
    await page.eval('SvgSheet.ready.then(() => 1)');
    const noDialog = await shown();
    await d.click('[data-sheet=Baking]');
    await d.menu('Sheet', 'Move sheet right');
    const moved = [await drifted(), await built('Baking')];
    await d.entry('B2', '4');
    const edited = [await drifted(), await built('Baking'), await shown()];
    for (let i = 0; i < 2; i++) await d.ctrl('z');
    await d.idle();
    ok('the pantry in sync opens with no dialog; moving Baking leaves it in sync, a count typed into it marks it diverged without a dialog, and Ctrl+Z gives back the file',
       noDialog === '' && same(moved, ['', 'in-sync']) && same(edited, ['Baking', 'diverged', '']) && await text() === clean, JSON.stringify([noDialog, moved, edited]));
  } finally {
    await browser.close();
  }
}

console.log('# builder tables in Chrome');
{
  const browser = await launch();
  try {
    const page = await browser.newPage({ width: 1000, height: 700 });
    const f = copy('kit.sheet.svg', tmp, KIT), original = read(f);
    await page.goto('file://' + f);
    await page.eval('SvgSheet.ready.then(() => 1)');
    const d = chromeDriver(page), text = () => page.eval('SvgSheet.text()');
    const dialog = () => page.eval(`document.querySelector('.dlg').parentNode.getAttribute('visibility') === 'visible'`);
    const tabs = () => page.eval(`[...document.querySelectorAll('.tab.built')].map(b => b.textContent).join()`);
    ok('the editor opens the camping kit byte for byte, its builder\'s lib.table and Packing\'s draw giving the same sheets and figure in the browser as on the command line: no dialog, and every tab built',
       await text() === original && !await dialog() && await tabs() === 'Kit,Summary,Packing', await tabs());
    await d.menu('File', 'Builder', 'Rebuild all');
    await d.idle();
    const rebuilt = await text() === original;
    await d.click('C5');
    await d.menu('Format', 'Fit column width');
    await d.idle();
    ok('Rebuild all leaves the file byte for byte, and Format > Fit column width gives column C the width that widths \'fit\' gave it', rebuilt && await text() === original, changed(original, await text()).join('\n'));
    // A weight typed into Kit redraws Packing through Summary's formulas, and marks the pages that
    // use Kit's changed cell; Rebuild sheet clears them.
    await page.eval(`SvgSheet.sheet('Kit')`);
    await d.entry('C5', '2450');
    const usesOf = () => page.eval(`SvgSheet.doc.sheets.map(s => s.name + ':' + (s.uses || []).join(' ')).join()`);
    const redrawn = await page.eval(`SvgSheet.doc.sheets.find(s => s.name === 'Packing').figure.svg`), marked = await usesOf(), saved = await text();
    await d.menu('File', 'Builder', 'Rebuild sheet');
    await d.idle();
    ok('a weight typed into Kit redraws Packing through Summary\'s formulas, and marks Summary and Packing as using Kit\'s changed cell, in the file too; Rebuild sheet clears them',
       redrawn.includes('>2,768 g, 48%</text>') && marked === 'Kit:,Summary:Kit,Packing:Kit' && saved.includes('data-name="Packing" data-figure="320x110" data-uses-diverged="Kit"') &&
       await usesOf() === 'Kit:,Summary:,Packing:' && await text() === original, [redrawn, marked, await usesOf()].join('\n'));
    await page.eval(`SvgSheet.sheet('Packing')`);
    const figTab = await page.eval(`[!!document.querySelector('svg.ss-fig rect.ss-s1'), getComputedStyle(document.querySelector('.f')).display, document.querySelector('.tab.on').title]`);
    ok('the Packing tab shows the figure where a sheet shows its grid, with no formula bar, and says that the builder draws it', figTab[0] === true && figTab[1] === 'none' && figTab[2] === 'Drawn by the file\'s builder. ', JSON.stringify(figTab));
  } finally {
    await browser.close();
  }
}

console.log('# charts in Chrome');
{
  const browser = await launch();
  try {
    const page = await browser.newPage({ width: 1000, height: 800 });
    const f = copy('sales.sheet.svg', tmp, SALES), original = read(f);
    await page.goto('file://' + f);
    await page.eval('SvgSheet.ready.then(() => 1)');
    const d = chromeDriver(page), text = () => page.eval('SvgSheet.text()'), status = () => page.eval(`document.querySelector('.st').textContent`);
    const tabsNow = () => page.eval(`[...document.querySelectorAll('.strip > *, .tabs > .add')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')).join()`);
    const block = async name => (new RegExp(`<metadata class="ss-chart" data-name="${name}"><!\\[CDATA\\[\\n([\\s\\S]*?)\\n\\]\\]>`).exec(await text()) || [])[1];
    // Sets a field of the form as a person would, then lets it lose the focus.
    const setField = async (k, v) => {
      await page.eval(`(f => { if (f.type === 'checkbox') f.checked = ${q(v)}; else f.value = ${q(v)}; f.dispatchEvent(new Event('change')); return 1; })(document.querySelector('[data-chart="${k}"]'))`);
      await d.idle();
    };
    const form = () => page.eval(`[...document.querySelectorAll('[data-chart]')].filter(f => f.closest('label').style.display !== 'none').map(f => f.dataset.chart + '=' + (f.type === 'checkbox' ? f.checked : f.value)).join()`);
    ok('the editor opens the monthly sales byte for byte, with a tab for each sheet and chart', await text() === original && await tabsNow() === 'Sales*,Channels,Trend,+', await tabsNow());
    await d.click('[data-sheet=Channels]');
    const shown = await form();
    ok('a chart sheet shows its chart, drawn as the file draws it, and a form of its settings in place of the formula bar',
       shown === 'type=column,data=Sales.A1_C13,series=columns,label-row=true,label-column=true,title=Sales by channel,x-title=,y-title=Sales (k$),y-from=,y-to=,legend=right' &&
       await page.eval(`!!document.querySelector('path.ss-s2.ss-bar') && getComputedStyle(document.querySelector('.f')).display`) === 'none', shown);
    await setField('type', 'line');
    await setField('title', 'Online and store');
    const edited = await block('Channels');
    ok('a field changes the chart and its settings: the type to line, and the title', edited.startsWith('type line\n') && edited.includes('\ntitle Online and store\n') &&
       (await text()).includes('<svg class="ss-sheet" data-name="Channels" data-chart="line"'), edited);
    await setField('y-from', 'abc');
    const refused = [await status(), await block('Channels')];
    await setField('y-from', '20');
    ok('an axis end that isn\'t a number is refused, saying why; 20 is kept', refused[0] === 'abc is not a number' && !refused[1].includes('y-from') && (await block('Channels')).includes('\ny-from 20\n'), refused[0]);
    const before = await text();
    await d.type('x');
    await d.key('Delete', { code: 'Delete', windowsVirtualKeyCode: 46 });
    await d.idle();
    await d.click('.mb');
    await d.click('menu:Insert');
    const off = await page.eval(`[...document.querySelectorAll('.menu .mi')].filter(b => b.disabled).map(b => b.textContent).join()`);
    await d.key('Escape');
    ok('typing and Delete do nothing on a chart sheet, which has no cells, and the Insert items for cells, and Chart, are off', await text() === before &&
       off === 'Rows above,Rows below,Columns left,Columns right,Chart', off);
    await d.click('[data-sheet=Sales]');
    await d.click('A3');
    await d.menu('Insert', 'Rows above');
    const moved = [await block('Channels'), await block('Trend')];
    await d.ctrl('z');
    await d.idle();
    ok('a row inserted in Sales moves the charts\' data with it, to Sales.A1_C14 and Sales.A1_D14', moved[0].includes('\ndata Sales.A1_C14\n') && moved[1].includes('\ndata Sales.A1_D14\n'), moved.join('\n'));
    await d.dblclick('[data-sheet=Sales]');
    await d.type('Data');
    await d.enter();
    await d.idle();
    ok('renaming Sales to Data renames the charts\' data', (await block('Channels')).includes('\ndata Data.A1_C13\n') && (await block('Trend')).includes('\ndata Data.A1_D13\n'));
    await d.pick('A1', 'B13');
    await d.menu('Insert', 'Chart');
    const made = [await tabsNow(), await block('Chart1')];
    ok('Insert > Chart makes a column chart of the selection on a sheet after it, and works out the rest: one series down its column, labelled, with no legend',
       made[0] === 'Data,Chart1*,Channels,Trend,+' && made[1] === 'type column\ndata Data.A1_B13\nseries columns\nlabels row column\nlegend off', made.join('\n'));
    await d.click('[data-sheet=Data]');
    await d.pick('A1', 'C13');
    await d.click('[data-sheet=Chart1]');
    const label = await page.eval(`document.querySelector('.use').textContent`);
    await d.click('.use');
    await d.idle();
    ok('Use selection sets the data to the selection last made on a sheet of cells, and its label says which', label === 'Use Data.A1_C13' && (await block('Chart1')).includes('\ndata Data.A1_C13\n'), label);
    await d.click('[data-sheet=Data]');
    await d.menu('Sheet', 'Delete sheet');
    const gone = await text();
    ok('deleting the data\'s sheet turns each chart\'s data into REF_ERROR.A1_C13 and the like, and each chart says why in place of its plot',
       (await block('Channels')).includes('\ndata REF_ERROR.A1_C13\n') && gone.includes('>#REF: the sheet of its data was deleted</text>'), await block('Channels'));
    for (let i = 0; i < 7; i++) await d.ctrl('z');
    await d.idle();
    ok('Ctrl+Z, on a chart sheet too, undoes each change, giving back the file byte for byte', await text() === original, changed(original, await text()).join('\n'));
  } finally {
    await browser.close();
  }
}

console.log('# line breaks');
// Column A is left-aligned, C right-aligned and D centred. Each two-line cell has a cell holding its
// first line above it and one holding its second line below it, and its lines must start where
// theirs do. B3's value has a blank line in it, so row 3 is two lines taller.
const BREAKS = [['A1', 'one'], ['A2', 'one\ntwo'], ['A4', 'two'], ['B3', '="a\\n\\nb"'], ['C1', 'right'], ['C2', 'right\nside'], ['C4', 'side'],
                ['D1', 'mid'], ['D3', 'mid\ndle'], ['D4', 'dle']];
const breaksFile = path.join(tmp, 'breaks.svg');
// Where each line starts, in the column's own units: [two-line cell, the cell above or below].
// The ids of a file's cells start with the sheet's name, as Sheet1.A2; the editor's drawing of one
// sheet has none, so p is the prefix, if any.
const LINE_STARTS = (p = '') => `(() => {
  const $ = id => document.getElementById('${p}' + id), next = id => $(id).querySelector('tspan[dy]');
  const x = e => Math.round(e.getStartPositionOfChar(0).x * 100) / 100, y = e => e.getStartPositionOfChar(0).y;
  return { first: [['A2', 'A1'], ['C2', 'C1'], ['D3', 'D1']].map(([a, b]) => [x($(a)), x($(b))]),
           second: [['A2', 'A4'], ['C2', 'C4'], ['D3', 'D4']].map(([a, b]) => [x(next(a)), x($(b))]),
           drops: [y(next('A2')) - y($('A2')), y(next('B3')) - y($('B3'))] };
})()`;
const linesLineUp = s => s.first.every(([a, b]) => a === b) && s.second.every(([a, b]) => a === b) && same(s.drops, [15, 30]);
{
  let r = cli('new', breaksFile, '--cols', '4', '--rows', '5');
  const block = ['<metadata class="ss-inputs"><![CDATA[', ...BREAKS.map(([id, s]) => id + ' ' + s.replace(/\n/g, '\n\t')), ']]></metadata>'];
  const styled = ['<text id="C1" data-align="r"/>', '<text id="C2" data-align="r" data-bg="#fff2cc" data-border="b"/>', '<text id="C4" data-align="r"/>',
                  '<text id="D1" data-align="c"/>', '<text id="D3" data-align="c"/>', '<text id="D4" data-align="c"/>'];
  intoSheet1(breaksFile, [...block, ...styled]);
  r = cli('recalc', breaksFile);
  const t = read(breaksFile), line = id => t.split('\n').find(l => l.includes(`<text id="Sheet1.${id}"`)) ?? '';
  ok('a row is one line (15 px) taller for each line break in its tallest value: rows 2 and 3 are 37 and 52 px, so row 4 starts at 133',
     r.status === 0 && [37, 59, 96, 148].every(y => t.includes(`<text class="ss-hd" x="50%" y="${y}">`)) && line('A4').includes(' y="148"'), r.out);
  ok('each line after the first is a tspan one line lower, placed as its cell is aligned; a blank line is an empty tspan',
     line('A2').endsWith('>one<tspan x="4" dy="15">two</tspan></text>') &&
     line('C2').endsWith('>right<tspan x="100%" dx="-4" dy="15">side</tspan></text>') &&
     line('D3').endsWith('>mid<tspan x="50%" dy="15">dle</tspan></text>') &&
     line('B3').endsWith('>a<tspan/><tspan x="4" dy="30">b</tspan></text>'), [line('A2'), line('C2'), line('D3'), line('B3')].join('\n'));
  ok('fills, borders, grid lines and the picture\'s size follow the row heights',
     line('C2').startsWith('<rect y="44" width="100%" height="37" fill="#fff2cc"/><line class="ss-bd" x1="-1" x2="100%" y1="80.5" y2="80.5"/>') &&
     t.includes('<path class="ss-line" d="M0 21.5H352M0 43.5H352M0 80.5H352M0 132.5H352M0 154.5H352M0 176.5H352M31.5 0V177') && t.includes(' width="321" height="156" viewBox="31 21 321 156"'),
     line('C2') + '\n' + t.split('\n').find(l => l.startsWith('<path')));
  ok('the table shows each line break as <br>', t.includes('\n| 2 | one<br>two | | right<br>side | |\n| 3 | | a<br><br>b | | mid<br>dle |\n| 4 | two | | side | dle |\n'),
     /<metadata class="ss-table"[^>]*>[\s\S]*?<\/metadata>/.exec(t)?.[0]);
  ok('the inputs block keeps only the formula: typed text with line breaks is read back from its cell',
     /<metadata class="ss-inputs" data-name="Sheet1"><!\[CDATA\[\n([\s\S]*?)\n\]\]><\/metadata>/.exec(t)?.[1] === 'B3 ="a\\n\\nb"', /<metadata class="ss-inputs"[^>]*>[\s\S]*?<\/metadata>/.exec(t)?.[0]);
  r = cli('check', breaksFile);
  const again = cli('recalc', breaksFile).status === 0 && read(breaksFile) === t;
  ok('check passes it, and a second recalc leaves it byte-identical', r.status === 0 && again, r.out);
  r = cli('show', breaksFile);
  ok('show prints each line of a cell on a line of its own', r.status === 0 && /\n2 +one +right\n +two +side\n3 +a +mid\n +dle\n +b\n4 /.test(r.stdout), r.out);
}
{
  const browser = await launch();
  try {
    let page = await browser.newPage({ width: 640, height: 400, intercept: url => url.endsWith('/breaks.svg') ? rawSvg(read(breaksFile)) : null });
    await page.goto('https://raw.invalid/breaks.svg');
    let s = await page.eval(LINE_STARTS('Sheet1.'));
    ok('in the static view each line starts where the same text does alone in its column, left, right or centred, one line lower for each break',
       linesLineUp(s) && await page.eval('typeof SvgSheet') === 'undefined', JSON.stringify(s));
    await page.close();
    page = await browser.newPage({ width: 1000, height: 700 });
    const f = copy('breaks-live.svg', tmp, breaksFile);
    await page.goto('file://' + f);
    await page.eval('SvgSheet.ready.then(() => 1)');
    const d = chromeDriver(page);
    ok('the editor draws the lines the same way', linesLineUp(await page.eval(LINE_STARTS())), JSON.stringify(await page.eval(LINE_STARTS())));
    await d.click('B3+45');
    ok('a click low in a tall row selects that row', same(await d.sel(), { r: 3, c: 1, r2: 3, c2: 1 }), JSON.stringify(await d.sel()));
    await d.click('A4');
    ok('and a click in the row below it selects the row below', same(await d.sel(), { r: 4, c: 0, r2: 4, c2: 0 }), JSON.stringify(await d.sel()));
    const altEnter = () => d.key('Enter', { code: 'Enter', windowsVirtualKeyCode: 13, text: '\r', modifiers: 1 });
    const boxH = () => page.eval(`document.querySelector('textarea.ed').parentNode.getAttribute('height')`);
    await d.type('x');
    const before = await boxH();
    await altEnter();
    await d.type('y');
    const grown = await boxH();
    await d.enter();
    await d.idle();
    ok('Alt+Enter starts a new line in the cell, the edit box grows a line, and Enter commits both lines',
       await d.input('A4') === 'x\ny' && before === '22' && grown === '37' && same(await d.sel(), { r: 5, c: 0, r2: 5, c2: 0 }), `${JSON.stringify(await d.input('A4'))} ${before} ${grown}`);
    ok('and row 4 grows to fit it', (await page.eval('SvgSheet.text()')).includes('<text class="ss-hd" x="50%" y="185">5</text>'));
    await d.click('C2');
    await d.key('F2');
    await d.enter();
    await d.idle();
    ok('F2 and Enter on a cell with a line break leave its input as it was (an <input> would drop the break)', await d.input('C2') === 'right\nside', JSON.stringify(await d.input('C2')));
    await d.click('D4');
    await d.click('.f');
    await d.ctrl('a', 'selectAll');
    await d.type('p');
    await altEnter();
    await d.type('q');
    await d.enter();
    await d.idle();
    ok('Alt+Enter works in the formula bar too', await d.input('D4') === 'p\nq', JSON.stringify(await d.input('D4')));
    const one = await page.eval(`document.getElementById('A1').getComputedTextLength()`);
    await d.dblclick('edge:A');
    await d.idle();
    ok('Fit column width fits the longest line of a cell, not its lines end to end', await page.eval('SvgSheet.model.widths[0]') === Math.ceil(one) + 10,
       `${await page.eval('SvgSheet.model.widths[0]')} for a longest line of ${one}`);
    const EDGES = [['E1', '\nlead'], ['E2', 'trail\n'], ['E3', '\n'], ['E4', 'a\n\n\nb']];
    await page.eval(`SvgSheet.commit(${q(EDGES)}).then(() => 1)`);
    const t = await page.eval('SvgSheet.text()'), cellOf = id => t.split('\n').find(l => l.includes(`<text id="Sheet1.${id}"`)) ?? '';
    const back = await page.eval(`(c => ${q(EDGES.map(([id]) => id))}.map(id => c[id] && c[id].input))(SvgSheet.parse(SvgSheet.text()).sheets[0].cells)`);
    ok('a leading, trailing or lone line break, and a run of blank lines, read back from the cell exactly, with nothing in the inputs block',
       same(back, EDGES.map(([, v]) => v)) && !/\nE\d/.test(/<metadata class="ss-inputs"[^>]*>[\s\S]*?<\/metadata>/.exec(t)[0]) &&
       cellOf('E1').endsWith('><tspan x="4" dy="15">lead</tspan></text>') && cellOf('E2').endsWith('>trail<tspan/></text>') &&
       cellOf('E3').endsWith('><tspan/></text>') && cellOf('E4').endsWith('>a<tspan/><tspan/><tspan x="4" dy="45">b</tspan></text>'),
       JSON.stringify(back) + '\n' + ['E1', 'E2', 'E3', 'E4'].map(cellOf).join('\n'));

    // The formula bar, collapsed and expanded. E4's input has the most lines in the sheet, 4, so
    // expanded the bar is 32 + 3 * 20 = 92 px tall. The sheets' tabs, 26 px, sit between the bar
    // and the sheet, so the picture starts 26 px higher still.
    const barNow = () => page.eval(`(f => ({ h: +f.closest('foreignObject').getAttribute('height'), top: +document.documentElement.getAttribute('viewBox').split(' ')[1],
      all: f.scrollHeight <= f.clientHeight, scroll: f.scrollTop, value: f.value,
      focus: document.activeElement === f ? 'bar' : document.activeElement.matches('.ed') ? 'cell' : 'grid' }))(document.querySelector('.f'))`);
    const expandKey = () => d.key('U', { code: 'KeyU', windowsVirtualKeyCode: 85, modifiers: 10 });
    const a1 = async () => (await d.at('A1'))[1];
    await d.click('E4');
    const collapsed = await barNow(), y0 = await a1(), file = await page.eval('SvgSheet.text()');
    await d.click('.xb');
    let x = await barNow();
    ok('▾ expands the formula bar to show all of E4, the input with the most lines (4), and moves the grid down 60 px; the focus stays on the grid and the file doesn\'t change',
       collapsed.h === 32 && collapsed.top === -58 && !collapsed.all && x.h === 92 && x.top === -118 && x.all && x.value === 'a\n\n\nb' && x.focus === 'grid' &&
       await a1() === y0 + 60 && await page.eval('SvgSheet.text()') === file, JSON.stringify([collapsed, x, y0, await a1()]));
    await d.key('ArrowUp', { code: 'ArrowUp', windowsVirtualKeyCode: 38 });
    const up = await barNow();
    await d.click('A1');
    x = await barNow();
    ok('it keeps its height as the selection moves, by key or by a click, to cells with fewer lines',
       same(await d.sel(), { r: 1, c: 0, r2: 1, c2: 0 }) && up.value === '\n' && up.h === 92 && x.value === 'one' && x.h === 92, JSON.stringify([up, x, await d.sel()]));
    // A textarea keeps its scroll position when its value is set, unless the new value is too
    // short to scroll, so F2 has more lines than the bar shows too.
    const long = n => Array.from({ length: n }, (_, i) => 'line ' + (i + 1)).join('\n');
    await page.eval(`SvgSheet.commit([['F1', ${q(long(15))}], ['F2', ${q(long(12))}]]).then(() => 1)`);
    await d.click('F1');
    const tall = await barNow();
    await page.eval(`document.querySelector('.f').scrollTop = 1000`);
    const scrolled = await barNow();
    await d.click('F2');
    const next = await barNow();
    await page.eval(`SvgSheet.commit([['F1', ''], ['F2', '']]).then(() => 1)`);
    x = await barNow();
    ok('past 10 lines it stops growing and scrolls, the next cell selected shows from its first line, and it shrinks when the long inputs go',
       tall.h === 212 && !tall.all && scrolled.scroll === 100 && next.value === long(12) && next.scroll === 0 && x.h === 92, JSON.stringify([tall, scrolled, next, x]));
    await expandKey();
    x = await barNow();
    ok('Ctrl+Shift+U collapses it, and the grid moves back', x.h === 32 && x.top === -58 && await a1() === y0 && x.focus === 'grid', JSON.stringify([x, await a1()]));
    // On Linux the input method takes Ctrl+Shift+U to start typing a character by its Unicode
    // number, and the page sees the key as Process, by its code alone. These tests can't run an
    // input method; they send the key as the page then sees it.
    const imeKey = () => d.key('Process', { code: 'KeyU', windowsVirtualKeyCode: 229, modifiers: 10 });
    await imeKey();
    await sleep(50);
    const imeOn = await barNow();
    await imeKey();
    await sleep(50);
    x = await barNow();
    ok('on the grid, Ctrl+Shift+U taken by the input method, which the page sees as Process, expands and collapses the bar too, and the focus comes back to the grid',
       imeOn.h === 92 && imeOn.focus === 'grid' && x.h === 32 && x.focus === 'grid', JSON.stringify([imeOn, x]));
    await d.click('C4');
    await d.type('z');
    await expandKey();
    const inCell = await barNow();
    await d.type('w');
    await d.click('.xb');
    const clicked = await barNow();
    await d.type('v');
    await d.enter();
    await d.idle();
    ok('Ctrl+Shift+U and the button work while editing in the cell, and the edit goes on there',
       inCell.h === 92 && inCell.focus === 'cell' && clicked.h === 32 && clicked.focus === 'cell' && await d.input('C4') === 'zwv',
       `${JSON.stringify([inCell, clicked])} ${JSON.stringify(await d.input('C4'))}`);
    await d.click('B5');
    await d.click('.f');
    await d.type('r');
    const preBar = await barNow();
    await expandKey();
    const inBar = await barNow();
    await d.type('s');
    await d.enter();
    await d.idle();
    ok('and while editing in the bar', preBar.h === 32 && inBar.h === 92 && inBar.focus === 'bar' && await d.input('B5') === 'rs',
       `${JSON.stringify([preBar, inBar])} ${JSON.stringify(await d.input('B5'))}`);
    await d.click('A1');
    await d.type('t');
    await imeKey();
    await sleep(50);
    x = await barNow();
    await d.key('Escape', { code: 'Escape', windowsVirtualKeyCode: 27 });
    ok('while editing, Ctrl+Shift+U taken by the input method is left to it, to type a character', x.h === 92 && x.focus === 'cell', JSON.stringify(x));
    await page.close();
  } finally {
    await browser.close();
  }
}

// ---- cut-off text ---------------------------------------------------------------------------------

console.log('# cut-off text');
// Text runs on over empty cells and is cut off at the first cell with an input. Every column is
// 80 px wide, and LONG is about three columns wide.
// Row 1: cut off where B1 starts. Row 2: runs over B2 and is cut off where C2 starts. Row 3: nothing
// stops it. Row 4: right-aligned, runs left over B4 and is cut off where A4 ends. Row 5: centred, with
// C5 beside it, so cut off at its own column on both sides. Row 6: centred and twice as long, with A6
// one column away and F6 two, so cut off one column out on both sides. Row 7: B7's formula shows
// nothing, but still stops A7. Row 8: B8 has a fill and no input, so A8 runs on. Row 9: B9's number is
// too wide for its column, and runs over A9 uncut.
const LONG = 'Text far too long for its own column';
const CUT = [['A1', LONG], ['B1', 'x'], ['A2', LONG], ['C2', 'x'], ['A3', LONG], ['A4', 'x'], ['C4', LONG], ['C5', 'x'], ['D5', LONG],
             ['A6', 'x'], ['C6', LONG + ' ' + LONG], ['F6', 'x'], ['A7', LONG], ['B7', '=""'], ['A8', LONG], ['A9', 'x'], ['B9', '12345678901234']];
// Boxes in a row of the sheet, from x0 to x1 in the sheet's units, and whether text must show in each.
// Columns A to F start at 32, 112, 192, 272, 352 and 432. A one-letter cell's text ends 12 px in.
const CUT_BOXES = [
  ['A1 is cut off where B1 starts', 1, 126, 189, false],
  ['A2 runs on over the empty B2', 2, 115, 189, true], ['and is cut off where C2 starts', 2, 206, 269, false],
  ['A3, with nothing beside it, runs on over C3', 3, 195, 269, true],
  ['right-aligned C4 runs on over the empty B4', 4, 115, 189, true], ['and is cut off where A4 ends', 4, 48, 109, false],
  ['centred D5 is cut off where C5 ends', 5, 206, 269, false], ['and as far out on its right, though E5 is empty', 5, 355, 429, false],
  ['centred C6 runs on over the empty B6', 6, 115, 189, true], ['and over the empty D6', 6, 275, 349, true],
  ['but not over E6, since A6 is nearer than F6', 6, 355, 429, false], ['nor over A6', 6, 48, 109, false],
  ['A7 is cut off where B7, whose formula shows nothing, starts', 7, 115, 189, false],
  ['A8 runs on past B8, which has a fill and no input, over C8', 8, 195, 269, true],
  ['B9\'s number is not cut off, and runs over A9', 9, 92, 109, true],
];
// Whether text shows in a row of the sheet, from x0 to x1 in its units, in a screenshot read with
// pixels(). Text is dark (#1f2328); the grid, fills and the selection are not. Each row is 22 px
// tall, and its text lies from 6 to 17 px below its top. (dx, dy) takes the sheet's units to pixels.
function inked(px, dx, dy, row, x0, x1) {
  for (let y = 22 * row + 6; y <= 22 * row + 17; y++) for (let x = x0; x <= x1; x++) if (px(x + dx, y + dy).every(v => v < 140)) return true;
  return false;
}
// What is wrong in a screenshot of the cut-off sheet: each box where text shows and must not, or
// the other way round.
const cutMisses = (px, dx, dy) => CUT_BOXES.filter(([, row, x0, x1, want]) => inked(px, dx, dy, row, x0, x1) !== want)
  .map(([name, row, x0, x1, want]) => `${name}: text ${want ? 'missing from' : 'shows in'} x ${x0} to ${x1} of row ${row}`);
{
  let r = cli('new', cutFile, '--cols', '6', '--rows', '9');
  const block = ['<metadata class="ss-inputs"><![CDATA[', ...CUT.map(([id, s]) => id + ' ' + s), ']]></metadata>'];
  const styled = ['<text id="C4" data-align="r"/>', '<text id="D5" data-align="c"/>', '<text id="C6" data-align="c"/>', '<text id="B8" data-bg="#e2efda"/>'];
  intoSheet1(cutFile, [...block, ...styled]);
  r = cli('recalc', cutFile);
  // A cell's line, with its ids as a file of one sheet had them before 0.20, without the sheet's name.
  const t = read(cutFile), line = id => (t.split('\n').find(l => l.includes(`<text id="Sheet1.${id}"`)) ?? '').replace(/(id="|#)(clip-)?Sheet1\./g, '$1$2');
  ok('a cell whose text would run into a cell that isn\'t empty has a clip on its line: its own column as 100%, and the empty cells its text crosses in px',
     r.status === 0 &&
     line('A1').startsWith('<clipPath id="clip-A1"><rect y="22" width="100%" height="22"/></clipPath><text id="A1" x="4" y="37" clip-path="url(#clip-A1)">') &&
     line('A2').startsWith('<clipPath id="clip-A2"><rect y="44" width="100%" height="22"/><rect x="100%" y="44" width="80" height="22"/></clipPath><text id="A2"') &&
     line('C4').startsWith('<clipPath id="clip-C4"><rect x="-80" y="88" width="80" height="22"/><rect y="88" width="100%" height="22"/></clipPath><text id="C4"') &&
     line('D5').startsWith('<clipPath id="clip-D5"><rect y="110" width="100%" height="22"/></clipPath><text id="D5"') &&
     line('C6').startsWith('<clipPath id="clip-C6"><rect x="-80" y="132" width="80" height="22"/><rect y="132" width="100%" height="22"/><rect x="100%" y="132" width="80" height="22"/></clipPath><text id="C6"') &&
     line('A7').startsWith('<clipPath id="clip-A7"><rect y="154" width="100%" height="22"/></clipPath><text id="A7"'),
     r.out + ['A1', 'A2', 'C4', 'D5', 'C6', 'A7'].map(line).join('\n'));
  ok('text with no cell that has an input on the side it runs to, and every number, has no clip',
     ['A3', 'A8', 'B1', 'B9'].every(id => line(id) && !line(id).includes('clip')), ['A3', 'A8', 'B1', 'B9'].map(line).join('\n'));
  r = cli('check', cutFile);
  const again = cli('recalc', cutFile).status === 0 && read(cutFile) === t;
  ok('check passes it, and a second recalc leaves it byte-identical', r.status === 0 && again, r.out);
  // Widening a column changes the cells whose text crosses it to reach a cell with an input, and
  // no other cell: not the cells in it, whose own column is 100%.
  const widened = col => {
    const f = path.join(tmp, `cut-${col}.svg`);
    // The column's <svg> line, up to its width of 80, which becomes 120. Then the id of each cell
    // whose line changed.
    fs.writeFileSync(f, t.replace(new RegExp(`(<svg class="ss-col" id="Sheet1\\.col-${col}" x="\\d+" width=")80"`), '$1120"'));
    cli('recalc', f);
    return [...new Set(changed(t, read(f)).map(l => /<text id="Sheet1\.([A-Z]+\d+)"/.exec(l)?.[1]).filter(Boolean))].sort();
  };
  const a = widened('A'), b = widened('B');
  ok('widening column B changes only A2, A4, A6, C4 and C6, whose text may cross B to reach a cell with an input; widening A, where A1, A2 and A7 are cut off, changes no cell',
     same(b, ['A2', 'A4', 'A6', 'C4', 'C6']) && same(a, []), JSON.stringify({ a, b }));
  // librsvg, which converters such as rsvg-convert use, reads the same 15 boxes. Skipped without
  // python3 or librsvg.
  const png = path.join(tmp, 'cut.png'), rs = spawnSync('python3', [path.join(HERE, 'tools/render-librsvg.py'), cutFile, png, path.join(tmp, 'cut.pdf')], { encoding: 'utf8' });
  if (rs.status !== 0) console.log('skip  librsvg: ' + (rs.stderr || rs.error?.message || '').trim().split('\n').pop());
  else {
    const wrong = cutMisses(pixels(fs.readFileSync(png)), -31, -21);
    ok('librsvg cuts the text off where the file says, in all 15 boxes', !wrong.length, wrong.join('\n'));
    const loanPng = path.join(tmp, 'loan.png');
    spawnSync('python3', [path.join(HERE, 'tools/render-librsvg.py'), path.join(HERE, 'examples/loan-schedule.sheet.svg'), loanPng, path.join(tmp, 'loan.pdf')]);
    const m = misses(fs.readFileSync(loanPng), LOAN_POINTS);
    ok('librsvg draws the loan\'s heavy border 2 px wide, and its headings, fills and borders where the browsers do', !m.length, m.join('\n'));
    // 0.17 changed the base style's rule for text. librsvg reads the new rule, so the budget's picture
    // is the same, pixel for pixel, under 0.16 and since 0.17; and a figure's text without attributes is
    // drawn as text with the engine's font, size and colour given as attributes.
    const render = (file, name) => { const out = path.join(tmp, name + '.png'); spawnSync('python3', [path.join(HERE, 'tools/render-librsvg.py'), file, out, path.join(tmp, name + '.pdf')]); return fs.readFileSync(out); };
    const old = copy('budget-0.16.svg');
    fs.writeFileSync(old, read(old).split('\n').map(l => l.startsWith('<script') ? `<script data-engine="svg-sheet/0.16" data-sha256="${JSON.parse(read(path.join(HERE, 'releases.json')))['svg-sheet/0.16']}"><![CDATA[${read(path.join(HERE, 'releases', '0.16.min.js'))}]]></script>` : l).join('\n'));
    cli('recalc', old);
    const figText = attrs => {
      const js = path.join(tmp, 'rsvg-text.js'), f = path.join(tmp, `rsvg-text${attrs ? '-attrs' : ''}.sheet.svg`);
      fs.writeFileSync(js, `return { page: 'fit', sheets: [{ name: 'T', figure: { width: 200, height: 40, alt: 'Text.', svg: '<text x="10" y="25"${attrs}>Plain text 123</text>' } }] };\n`);
      cli('new', f, '--builder', js);
      return render(f, path.basename(f, '.sheet.svg'));
    };
    ok(`in librsvg, the budget under ${CURRENT.split('/')[1]} is its picture under 0.16 pixel for pixel, and without its page its picture under 0.19; and a figure's text takes the engine's font, size and colour`,
       read(old).includes('data-sheet="svg-sheet/0.16"') && render(old, 'budget-0.16').equals(render(EXAMPLE, 'budget-now')) && render(FITTED19, 'fitted-0.19').equals(render(FITTED, 'fitted-now')) &&
       figText('').equals(figText(' font-family="Arial,Helvetica,Liberation Sans,sans-serif" font-size="13" fill="#1f2328"')));
    // An object sheet's page, with Cafe made the café's first sheet, so that its page is the file's
    // picture: its sentence's dark pixels lie in the same box in librsvg as in Chrome's static view,
    // in two lines that fit the 361 px page.
    const first = path.join(tmp, 'cafe-first.sheet.svg'), page = /\n<svg class="ss-sheet" data-name="Cafe"[\s\S]*?\n<\/svg>/.exec(read(CAFE))[0];
    fs.writeFileSync(first, read(CAFE).replace(page, '').replace('\n<svg class="ss-sheet" data-name="Summary"', page + '\n<svg class="ss-sheet" data-name="Summary"'));
    cli('recalc', first);
    const inkBox = png => { const px = pixels(png); let b = null; for (let y = 2; y < 174; y++) for (let x = 2; x < 359; x++) if (px(x, y)[0] < 128) b = b ? [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)] : [x, y, x, y]; return b; };
    const browser = await launch();
    let inChrome;
    try {
      const pg = await browser.newPage({ width: 500, height: 300, intercept: url => url.endsWith('/cafe.svg') ? rawSvg(read(first)) : null });
      await pg.goto('https://raw.invalid/cafe.svg');
      await sleep(300);
      inChrome = inkBox(Buffer.from((await pg.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    } finally {
      await browser.close();
    }
    const inRsvg = inkBox(render(first, 'cafe-first'));
    ok('in librsvg, an object sheet\'s page draws its sentence where Chrome draws it, in two lines that fit the page',
       read(first).split('\n')[1].includes(' width="361" height="176" viewBox="31 21 361 176"') && same(inRsvg, inChrome) && inChrome?.[2] < 350 && inChrome?.[3] > 25, JSON.stringify([inRsvg, inChrome]));
  }
}
{
  const browser = await launch();
  try {
    let page = await browser.newPage({ width: 640, height: 400, intercept: url => url.endsWith('/cut.svg') ? rawSvg(read(cutFile)) : null });
    await page.goto('https://raw.invalid/cut.svg');
    await sleep(300);
    let wrong = cutMisses(pixels(Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')), -31, -21);
    ok('in the static view, text runs on over empty cells, and is cut off at the first cell with an input, left, right or centred; numbers are not',
       !wrong.length && await page.eval('typeof SvgSheet') === 'undefined', wrong.join('\n'));
    await page.close();
    page = await browser.newPage({ width: 1000, height: 700 });
    const f = copy('cut-live.svg', tmp, cutFile);
    await page.goto('file://' + f);
    await page.eval('SvgSheet.ready.then(() => 1)');
    const d = chromeDriver(page);
    // The editor's picture, and where the sheet is in it: as many pixels down as the toolbar is tall.
    const screen = async () => [pixels(Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')),
      ...await page.eval('(m => [m.e, m.f])(document.documentElement.getScreenCTM())')];
    wrong = cutMisses(...await screen());
    ok('the editor draws the same, from the file byte for byte', !wrong.length && await page.eval('SvgSheet.text()') === read(cutFile), wrong.join('\n'));
    // Whether A3 is cut off, and whether its text shows in C3.
    const a3 = async () => [await page.eval(`document.getElementById('A3').getAttribute('clip-path')`), inked(...await screen(), 3, 195, 269)];
    await d.entry('B3', 'y');
    const typed = await a3();
    await d.click('B3');
    await d.key('Delete');
    await d.idle();
    const cleared = await a3();
    await d.ctrl('z');
    await d.idle();
    const undone = await a3();
    ok('typing into the empty cell beside text that runs on cuts it off; clearing the cell lets it run on again, and Ctrl+Z cuts it off again',
       same(typed, ['url(#clip-A3)', false]) && same(cleared, [null, true]) && same(undone, ['url(#clip-A3)', false]), JSON.stringify({ typed, cleared, undone }));
    const full = await page.eval(`document.getElementById('A1').getComputedTextLength()`);
    await d.dblclick('edge:A');
    await d.idle();
    // Fit column width measures with the engine's text widths, which leave out kerning, so they can be
    // up to 2% wider than the browser draws the text.
    const fitted = await page.eval('SvgSheet.model.widths[0]');
    ok('fitting a column measures text that is cut off by its whole length', fitted >= Math.ceil(full) + 10 && fitted <= Math.ceil(full * 1.02) + 10,
       `${await page.eval('SvgSheet.model.widths[0]')} for text ${full} long`);
    await page.close();
  } finally {
    await browser.close();
  }
}

// ---- column widths and fill, in Chrome ----------------------------------------------------------

console.log('# column widths and fill in Chrome');
{
  const browser = await launch();
  try {
    const page = await browser.newPage({ width: 1000, height: 700 });
    const f = copy('widths.svg'), original = read(f);
    await page.goto('file://' + f);
    await page.eval('SvgSheet.ready.then(() => 1)');
    const d = chromeDriver(page);
    const widths = () => page.eval('SvgSheet.model.widths.slice()');
    const text = () => page.eval('SvgSheet.text()');

    const cases = [
      ['B3 + $B$3 + B$3 + $B3', 2, 1, 'C5 + $B$3 + C$3 + $B5'],
      ['SUM(B4_B8)', 1, 0, 'SUM(B5_B9)'],
      ['SUM($B$4_B8)', 1, 0, 'SUM($B$4_B9)'],
      ['"A1" + A1 + `A1 ${A1}`', 1, 0, '"A1" + A2 + `A1 ${A2}`'],
      ['D4_H4.length + Math.max(...D4_H4)', 0, 1, 'E4_I4.length + Math.max(...E4_I4)'],
      ['A1 + B2', -1, 0, 'REF_ERROR + B1'],
      ['A1_B2', 0, -1, 'REF_ERROR'],
    ];
    const got = await page.eval(`${q(cases)}.map(([s, dr, dc]) => SvgSheet.shiftRefs(s, dr, dc))`);
    const wrong = cases.filter((x, i) => got[i] !== x[3]).map((x, i) => `${x[0]} by ${x[1]},${x[2]}: ${got[cases.indexOf(x)]}, want ${x[3]}`);
    ok('a filled formula\'s references move, except where $ pins a column or row; strings and properties stay', !wrong.length, wrong.join('\n'));
    // References to the sheets formulas can name, here Costs: as Costs.B4 they move as B4 does.
    const named = [
      ['shiftRefs', ['Costs.B4 + B4 + Costs.$B$4', 1, 0, ['Costs']], 'Costs.B5 + B5 + Costs.$B$4'],
      ['shiftRefs', ['SUM(Costs.$B$4_B4) + Math.max(...Costs.D4_H4)', 1, 1, ['Costs']], 'SUM(Costs.$B$4_C5) + Math.max(...Costs.E5_I5)'],
      ['shiftRefs', ['Math.LN2 + Other.B4 + x.Costs.B4 + "Costs.B4"', 1, 0, ['Costs']], 'Math.LN2 + Other.B4 + x.Costs.B4 + "Costs.B4"'],
      ['shiftRefs', ['Costs.A1 + Costs.A1_B2', -1, 0, ['Costs']], 'Costs.REF_ERROR + Costs.REF_ERROR'],
      ['moveRefs', ['B4 + Costs.B4 + Stay.B4', 'r', 3, 1, 'Costs', false], 'B4 + Costs.B5 + Stay.B4'],
      ['moveRefs', ['B4 + Costs.B4', 'r', 3, 1, 'Costs', true], 'B5 + Costs.B5'],
      ['moveRefs', ['Costs.B4 + SUM(Costs.B3_B6)', 'r', 4, -1, 'Costs', false], 'Costs.REF_ERROR + SUM(Costs.B3_B5)'],
      ['renameRefs', ['Costs.B4 + x.Costs + "Costs" + Costs2.B1 + SUM(Costs.B4_B8)', 'Costs', 'Budget'], 'Budget.B4 + x.Costs + "Costs" + Costs2.B1 + SUM(Budget.B4_B8)'],
      ['renameRefs', ['Costs.B4 * 2', 'Costs', 'REF_ERROR'], 'REF_ERROR.B4 * 2'],
    ];
    const gotNamed = await page.eval(`${q(named)}.map(([fn, args]) => SvgSheet[fn](...args))`);
    const wrongNamed = named.filter((x, i) => gotNamed[i] !== x[2]).map(x => `${x[0]}(${q(x[1])}): ${gotNamed[named.indexOf(x)]}, want ${x[2]}`);
    ok('a reference to another sheet by its name, as Costs.B4, moves when filled and when its sheet gains or loses rows, and follows a rename; other names and properties stay',
       !wrongNamed.length, wrongNamed.join('\n'));

    await d.hover('edge:C');
    ok('the pointer turns into a resize cursor on the edge between two column letters', await page.eval('document.documentElement.style.cursor') === 'col-resize');
    await d.click('B4');
    await d.dragBy('edge:C', 40);
    await d.idle();
    ok('dragging the edge after C widens C by as much, and leaves the selection alone',
       (await widths())[2] === 152 && await page.eval(`document.getElementById('col-D').getAttribute('x')`) === '448' && same(await d.sel(), { r: 4, c: 1, r2: 4, c2: 1 }),
       `${JSON.stringify(await widths())} ${JSON.stringify(await d.sel())}`);
    await d.ctrl('z');
    await d.idle();
    ok('Ctrl+Z puts the width back', await text() === original);
    await d.pick('col:B', 'col:C');
    await d.dragBy('edge:B', 16);
    await d.idle();
    ok('with columns B and C selected, dragging B\'s edge sets both to the same width', same((await widths()).slice(1, 3), [80, 80]), JSON.stringify(await widths()));
    await d.ctrl('z');
    await d.idle();
    const fits = async c => page.eval(`(() => { const w = SvgSheet.model.widths[${c}], m = Math.max(...[...document.querySelectorAll('#col-' + 'ABCDE'[${c}] + ' text[id]')].map(t => t.getComputedTextLength()));
      return w >= m + 8 && w <= m * 1.02 + 11 ? 'fits' : 'width ' + w + ' for text ' + m; })()`);
    await d.dblclick('edge:A');
    await d.idle();
    ok('double-clicking the edge after A fits A to its widest text, the note in A2', await fits(0) === 'fits', await fits(0));
    await d.ctrl('z');
    await d.idle();
    await d.click('col:D');
    await d.menu('Format', 'Fit column width');
    ok('Fit column width fits the selected column', await fits(3) === 'fits' && (await widths())[3] < 116, await fits(3));
    await d.ctrl('z');
    await d.idle();
    ok('and Ctrl+Z gives back the file byte for byte', await text() === original);

    await d.pick('E5', 'E8');
    await d.key('Delete', { code: 'Delete', windowsVirtualKeyCode: 46 });
    await d.idle();
    const gone = await d.input('E6');
    await d.pick('E4', 'E8');
    await d.ctrl('d');
    await d.idle();
    ok('Ctrl+D fills E4 down over E5:E8, moving D4 and keeping $D$9: the file comes back byte for byte', gone === '' || gone === null ? await text() === original : false, `${gone} ${await d.input('E6')}`);
    await d.pick('E5', 'E8');
    await d.key('Delete', { code: 'Delete', windowsVirtualKeyCode: 46 });
    await d.idle();
    await d.click('E4');
    const h = await page.eval(`(r => [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)])(document.querySelector('.fh').getBoundingClientRect())`);
    const e8 = await page.eval(`${CENTRE}('E8')`);
    for (const [type, p] of [['mousePressed', h], ['mouseMoved', [h[0], h[1] + 30]], ['mouseMoved', e8], ['mouseReleased', e8]]) {
      await page.send('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: 'left', clickCount: 1, ...(type === 'mouseMoved' ? { buttons: 1 } : {}) });
    }
    await d.idle();
    ok('dragging the fill handle from E4 to E8 does the same, and selects E4:E8', await text() === original && same(await d.sel(), { r: 4, c: 4, r2: 8, c2: 4 }), JSON.stringify(await d.sel()));
    await d.click('D5');
    await d.key('Delete', { code: 'Delete', windowsVirtualKeyCode: 46 });
    await d.ctrl('d');
    await d.idle();
    ok('Ctrl+D with one cell selected copies the cell above into it', await d.input('D5') === '=B5 * C5' && await text() === original, await d.input('D5'));
    await d.pick('D9', 'E9');
    await d.menu('Edit', 'Fill', 'Right');
    ok('Fill right copies D9 into E9 with its reference moved and its format', await d.input('E9') === '=SUM(E4_E8)' && await d.text('E9') === '1.00', `${await d.input('E9')} ${await d.text('E9')}`);
    await d.ctrl('z');
    await d.idle();
    ok('and Ctrl+Z gives back the file byte for byte', await text() === original);
  } finally {
    await browser.close();
  }
}

// ---- the examples' filled rows and columns are what fill makes ------------------------------------

console.log('# examples, in Chrome');
{
  const browser = await launch();
  try {
    const page = await browser.newPage({ width: 1000, height: 700 });
    const d = chromeDriver(page);
    const del = async () => { await d.key('Delete', { code: 'Delete', windowsVirtualKeyCode: 46 }); await d.idle(); };
    const open = async name => { const f = copy(name, tmp, path.join(HERE, 'examples', name)); await page.goto('file://' + f); await page.eval('SvgSheet.ready.then(() => 1)'); return read(f); };
    let original = await open('loan-schedule.sheet.svg');
    await d.pick('A10', 'E20');
    await del();
    await d.pick('A9', 'E20');
    await d.ctrl('d');
    await d.idle();
    ok('loan-schedule.sheet.svg: emptying rows 10 to 20 and filling row 9 down gives back the file', await page.eval('SvgSheet.text()') === original);
    original = await open('test-scores.sheet.svg');
    await d.pick('E5', 'F11');
    await del();
    await d.pick('E4', 'F11');
    await d.ctrl('d');
    await d.pick('C13', 'E16');
    await del();
    await d.pick('B13', 'E16');
    await d.ctrl('r');
    await d.idle();
    ok('test-scores.sheet.svg: filling row 4 down and column B right over their emptied copies gives back the file', await page.eval('SvgSheet.text()') === original);
  } finally {
    await browser.close();
  }
}

// ---- the sandbox, in Chrome: formulas cannot reach the network ------------------------------------------

const canaryServer = async () => {
  const hits = [];
  const server = http.createServer((q, r) => { hits.push(q.url); r.writeHead(200, { 'Access-Control-Allow-Origin': '*' }); r.end('ok'); });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { hits, server, url: `http://127.0.0.1:${server.address().port}/` };
};
const escapes = canary => [
  ['A13', `=fetch(${q(canary + 'fetch')})`],
  ['B13', `=(importScripts(${q(canary + 'import.js')}), 1)`],
  ['C13', `=(() => { const x = new XMLHttpRequest(); x.open("GET", ${q(canary + 'xhr')}, false); x.send(); return x.status; })()`],
  ['D13', `=(new WebSocket(${q(canary.replace('http', 'ws') + 'ws')}), 1)`],
  ['E13', `=(new EventSource(${q(canary + 'events')}), 1)`],
  ['A20', `=(location.href = ${q(canary + 'navigate')}, 1)`],
  ['B20', '=[typeof document, typeof RTCPeerConnection, typeof navigator.sendBeacon].join(" ")'],
];

console.log('# formula sandbox in Chrome (network on, with a canary server)');
{
  const c = await canaryServer();
  const browser = await launch({ network: true });
  try {
    const page = await browser.newPage();
    await page.goto('file://' + copy('sandbox.svg'));
    await page.eval('SvgSheet.ready.then(() => 1)');
    const control = await page.eval(`fetch(${q(c.url + 'control')}).then(() => 'reached', e => String(e))`);
    ok('control: the page itself reaches the canary', control === 'reached' && c.hits.includes('/control'), control);
    await page.eval(`SvgSheet.commit(${q(escapes(c.url))}).then(() => 1)`);
    await sleep(2000);
    const vals = await page.eval('SvgSheet.values()');
    ok('no formula reaches it: fetch, importScripts, XHR, WebSocket, EventSource, navigation', c.hits.length === 1, `canary saw ${c.hits.join(', ')}`);
    ok('a formula sees no document, no WebRTC and no sendBeacon', vals.B20 === 'undefined undefined undefined', vals.B20);
    const t0 = Date.now();
    await page.eval(`SvgSheet.commit([['C20', '=(() => { for (;;) {} })()']]).then(() => 1)`);
    const v = await page.eval('SvgSheet.values()');
    ok(`an endless formula times out after ${((Date.now() - t0) / 1000).toFixed(1)} s`, v.C20?.e === '#TIMEOUT' && v.D12?.e === '#TIMEOUT');
    await page.eval(`SvgSheet.commit([['C20', '']]).then(() => 1)`);
    ok('and the sheet recovers once it is removed', await page.eval(`document.getElementById('D12').textContent`) === '1,214.38');
    // A builder runs in the same sandbox, when its file opens.
    const code = [`try { fetch(${q(c.url + 'builder-fetch')}); } catch (x) {}`, `try { importScripts(${q(c.url + 'builder-import.js')}); } catch (x) {}`,
      `try { const x = new XMLHttpRequest(); x.open('GET', ${q(c.url + 'builder-xhr')}, false); x.send(); } catch (x) {}`,
      "return { sheets: [{ name: 'Net', cells: { A1: typeof document } }] };"].join('\n');
    const js = path.join(tmp, 'net-builder.js'), g = path.join(tmp, 'net.sheet.svg');
    fs.writeFileSync(js, code + '\n');
    const made = cli('new', g, '--builder', js);
    await page.goto('file://' + g);
    await page.eval('SvgSheet.ready.then(() => 1)');
    await sleep(1000);
    ok('a builder reaches it neither, by fetch, importScripts or XHR, and sees no document', made.status === 0 && !c.hits.some(h => h.startsWith('/builder')) &&
       await page.eval(`SvgSheet.doc.sheets[0].built`) === 'in-sync' && /<text id="Net\.A1"[^>]*>undefined</.test(read(g)), made.out + c.hits.join(', '));
  } finally {
    await browser.close();
    c.server.close();
  }
}

// ---- WebKit, Safari's engine: the views of a document with several sheets ---------------------------
// Safari gives every image of a file the root's shape, so every view must have it. This runs with
// Playwright's build of WebKit when it is installed (npm install, then npx playwright install webkit),
// and is skipped otherwise.

console.log('# views in WebKit');
{
  const pw = await import('playwright').catch(() => null);
  const wk = pw ? await pw.webkit.launch().catch(e => { console.log('skip  WebKit: ' + e.message.split('\n').find(l => l.trim())); return null; })
    : (console.log('skip  WebKit: Playwright is not installed'), null);
  if (wk) {
    const srv = http.createServer((qq, r) => {
      const x = staticResponse(qq.url);
      if (!x) { r.writeHead(404); r.end(); return; }
      r.writeHead(200, { 'Content-Type': x.type, ...x.headers });
      r.end(x.body);
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    try {
      // WebKit's mistakes depend on timing, so the page is loaded three times.
      const found = [];
      for (let k = 0; k < 3; k++) {
        const page = await wk.newPage({ viewport: { width: 640, height: 500 } });
        await page.goto(`http://127.0.0.1:${srv.address().port}/views.html`);
        await sleep(500);
        const png = await page.screenshot(), sizes = await page.evaluate(IMG_SIZES);
        found.push(...misses(png, VIEW_POINTS), ...viewRegions(png), ...(sizes === '320x150,320x150,320x150,320x150' ? [] : [`sizes ${sizes}`]));
        await page.goto(`http://127.0.0.1:${srv.address().port}/channels.html`);
        await sleep(500);
        found.push(...misses(await page.screenshot(), CHANNEL_POINTS));
        await page.goto(`http://127.0.0.1:${srv.address().port}/drift.html`);
        await sleep(500);
        found.push(...misses(await page.screenshot(), DRIFT_POINTS));
        await page.close();
      }
      ok(`WebKit ${wk.version()}, three loads: each sheet by its view at the page's size, with transparent padding, the plain file showing the first, a chart by its view, and the notice on a diverged sheet`, !found.length, found.join('\n'));
      const wp = await wk.newPage({ viewport: { width: 1000, height: 700 } }), pf = [];
      for (let k = 0; k < 3; k++) pf.push(...await planPages(async f => { await wp.goto(`http://127.0.0.1:${srv.address().port}/${f}`); await sleep(400); }, () => wp.screenshot(), e => wp.evaluate(e)));
      await wp.close();
      ok(`WebKit ${wk.version()}, three rounds: each page of Plan and of the grouped expenses by its view at 801 x 440, pixel for pixel as that part of the one picture, and each stack with no gap`, !pf.length, pf.join('\n'));
      const fpage = await wk.newPage({ viewport: { width: 800, height: 700 } }), url = f => `http://127.0.0.1:${srv.address().port}/${f}`;
      await fpage.goto(url('figures.html'));
      await sleep(500);
      const wsizes = await fpage.evaluate(IMG_SIZES), wplays = await washPlays(() => fpage.goto(url('figures.html')), () => fpage.screenshot());
      await fpage.close();
      ok(`WebKit ${wk.version()}: through <img>, the wash cycle, Packing and Kit each by their view at their file's page size, and the wash cycle's loop plays`, wsizes === FIGURE_SIZES && !wplays.length, wsizes + '\n' + wplays.join('\n'));
      // The editor's tabs, in a file opened from disk.
      const tpage = await wk.newPage({ viewport: { width: 1000, height: 700 } });
      await tpage.goto('file://' + copy('tabs-wk.sheet.svg', tmp, CONV));
      await tpage.evaluate('SvgSheet.ready.then(() => 1)');
      const { found: wtabs } = await tabPaging(e => tpage.evaluate(e), async what => { const [x, y] = await tpage.evaluate(`${CENTRE}(${JSON.stringify(what)})`); await tpage.mouse.click(x, y); await sleep(30); },
        () => tpage.evaluate('SvgSheet.idle().then(() => 1)'));
      await tpage.close();
      ok(`WebKit ${wk.version()}: page buttons show when the tabs don't all fit, and each moves the strip by half its width, to the start and to the end; + stays in view`, !wtabs.length, wtabs.join('\n'));
      // A file without the guide for agents opens, but Download a copy refuses it.
      const npage = await wk.newPage({ viewport: { width: 1000, height: 700 } });
      await npage.goto('file://' + noGuide(tmp, 'no-guide-wk.sheet.svg'));
      await npage.evaluate('SvgSheet.ready.then(() => 1)');
      // WebKit drew a positioned list 58 px above its layout, over the bar and the tabs, and took
      // its clicks there. With File's list open, the bar and the tabs above the lists look as they
      // did with the menu closed, right of the ☰ button, which shows the pointer over it.
      const wkStrip = async () => pixels(await npage.screenshot({ clip: { x: 0, y: 0, width: 300, height: 60 } }));
      const wkClosed = await wkStrip();
      let wkMenu = null, wkMoved = 0;
      for (const what of ['.mb', 'menu:File', 'menu:Download a copy']) {
        if (what === 'menu:Download a copy') {
          wkMenu = await npage.evaluate(`(r => [r.top, r.right].map(Math.round))(document.querySelector('.menu').getBoundingClientRect())`);
          const open = await wkStrip();
          for (let y = 0; y < wkMenu[0] - 16; y++) for (let x = 40; x < wkMenu[1]; x++) if (String(open(x, y)) !== String(wkClosed(x, y))) wkMoved++;
        }
        // An item that isn't there, because a click opened another list, fails the checks below.
        const at = await npage.evaluate(`${CENTRE}(${JSON.stringify(what)})`).catch(() => null);
        if (at) { await npage.mouse.click(at[0], at[1]); await sleep(100); }
      }
      const wkNoGuide = await npage.evaluate(`document.querySelector('.st').textContent`);
      await npage.close();
      ok(`WebKit ${wk.version()}: the menu's lists are drawn where their layout puts them, below the bar and the tabs, which look as they did with the menu closed, and each item takes the click at its place`,
         wkMenu && wkMenu[0] > 50 && !wkMoved && wkNoGuide === NO_GUIDE_SAY, `the first list's top and right ${wkMenu}, ${wkMoved} pixels changed above it`);
      ok(`WebKit ${wk.version()}: a file with no guide for agents opens, but Download a copy refuses it and says to run upgrade`, wkNoGuide === NO_GUIDE_SAY, wkNoGuide);
      const spage = await wk.newPage({ viewport: { width: 900, height: 260 } });
      const wboxes = await scrollBoxes({ goto: f => spage.goto('file://' + f), ev: e => spage.evaluate(e), shot: () => spage.screenshot(),
        click: async what => { const [x, y] = await spage.evaluate(`${CENTRE}(${JSON.stringify(what)})`); await spage.mouse.click(x, y); await sleep(30); },
        wheel: async (x, y, deltaY) => { await spage.mouse.move(x, y); await spage.mouse.wheel(0, deltaY); }, ctrlEnd: () => spage.keyboard.press('Control+End') },
        copy('drift-wk.sheet.svg', tmp, DRIFT), copy('blank-wk.sheet.svg', tmp, path.join(HERE, 'examples/blank.sheet.svg')));
      await spage.close();
      ok(`WebKit ${wk.version()}: a dialog taller than the window is drawn from its top edge and runs on below it, and the window scrolls to its foot; the expanded bar shows an input of 15 lines, and the wheel and Ctrl+End move through it`, !wboxes.length, wboxes.join('\n'));
      // Object sheets, in a window 900 x 400.
      const opage = await wk.newPage({ viewport: { width: 900, height: 400 } });
      const odrv = { goto: async f => { await opage.goto('file://' + f); await opage.evaluate('SvgSheet.ready.then(() => 1)'); }, ev: e => opage.evaluate(e),
        click: async what => { const [x, y] = await opage.evaluate(`${CENTRE}(${JSON.stringify(what)})`); await opage.mouse.click(x, y); await sleep(30); },
        idle: () => opage.evaluate('SvgSheet.idle().then(() => 1)'), type: s => opage.keyboard.type(s), enter: () => opage.keyboard.press('Enter'),
        escape: () => opage.keyboard.press('Escape'), undo: () => opage.keyboard.press('Control+z'), shot: () => opage.screenshot(),
        wheel: async (x, y, deltaY) => { await opage.mouse.move(x, y); await opage.mouse.wheel(0, deltaY); } };
      const wobj = await objectBoxes(odrv, copy('cafe-wk.sheet.svg', tmp, CAFE), cafeFigure(tmp, 'cafe-fig-wk.sheet.svg')[0]);
      ok(`WebKit ${wk.version()}: an object sheet's tab shows its JSON in a box that fills the window and scrolls by the wheel, drawn where it is; JSON that isn't valid, or has a key twice, keeps the sheet shown and the file unsaved; an edit takes effect on leaving, and Ctrl+Z undoes it; Insert > Object sheet adds one; renaming it renames the paths that read it; a figure drawn from it is drawn again after an edit`,
         !wobj.length, wobj.join('\n'));
      const wdata = await dataBoxes(odrv, ...dataFiles(tmp, 'wk'), copy('rail-wk.sheet.svg', tmp, RAIL));
      await opage.close();
      ok(`WebKit ${wk.version()}: an edit to the builder's data is checked by its validator and rebuilds the sheets in sync with it; the data sheet can't be deleted, and is read-only when marked so or when the builder gives no validator`,
         !wdata.length, wdata.join('\n'));
      const bpage = await wk.newPage({ viewport: { width: 1280, height: 500 } });
      const at = async what => bpage.evaluate(`${CENTRE}(${JSON.stringify(what)})`);
      const wroom = await barRoom({ goto: async f => { await bpage.goto('file://' + f); await bpage.evaluate('SvgSheet.ready.then(() => 1)'); }, ev: e => bpage.evaluate(e),
        click: async what => { const [x, y] = await at(what); await bpage.mouse.click(x, y); await sleep(30); },
        dblclick: async what => { const [x, y] = await at(what); await bpage.mouse.dblclick(x, y); await sleep(50); },
        idle: () => bpage.evaluate('SvgSheet.idle().then(() => 1)'), type: s => bpage.keyboard.type(s), enter: () => bpage.keyboard.press('Enter'),
        escape: () => bpage.keyboard.press('Escape'), shot: () => bpage.screenshot(), size: (width, height) => bpage.setViewportSize({ width, height }) },
        copy('cafe-bar-wk.sheet.svg', tmp, CAFE), copy('plan-bar-wk.sheet.svg', tmp, PLAN));
      await bpage.close();
      ok(`WebKit ${wk.version()}: the editor is as wide as the window at least, less its scrollbar, so a sheet of 2 columns leaves the formula box room; the box keeps 200 px when the status line's message is long, which is cut off with the whole message as its tooltip; and the box, editing, takes the status line's room`,
         !wroom.length, wroom.join('\n'));
      const cpage = await wk.newPage({ viewport: { width: 600, height: 360 } });
      const wscrolled = await scrolledClicks({ goto: async f => { await cpage.goto('file://' + f); await cpage.evaluate('SvgSheet.ready.then(() => 1)'); }, ev: e => cpage.evaluate(e),
        click: async ([x, y]) => { await cpage.mouse.click(x, y); await sleep(30); },
        drag: async ([x, y], [x2, y2]) => { await cpage.mouse.move(x, y); await cpage.mouse.down(); await cpage.mouse.move(x2, y2, { steps: 2 }); await cpage.mouse.up(); await sleep(30); },
        size: (width, height) => cpage.setViewportSize({ width, height }) }, copy('plan-scroll-wk.sheet.svg', tmp, PLAN));
      await cpage.close();
      ok(`WebKit ${wk.version()}: with the window scrolled down, a click selects the cell under the pointer and a drag the cells it crosses; scrolled across, dragging a column letter's edge widens that column`,
         !wscrolled.length, wscrolled.join('\n'));
    } finally {
      srv.close();
      await wk.close();
    }
  }
}

// ---- Firefox: the static view, editing, the menu, copy and paste, and the sandbox ---------------------

console.log('# Firefox');
{
  const c = await canaryServer();
  const srv = http.createServer((qq, r) => {
    const s = staticResponse(qq.url);
    if (!s) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'Content-Type': s.type, ...s.headers });
    r.end(s.body);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  let ff = null;
  try { ff = await launchFirefox(); } catch (e) { ok('Firefox starts', false, e.message); }
  if (!ff) console.log('skip  no Firefox');
  try {
    if (ff) {
      for (const [mode, file, points] of STATIC) {
        await ff.goto(`http://127.0.0.1:${srv.address().port}/${file}`);
        await sleep(300);
        const png = await ff.shot(), m = misses(png, points);
        if (file === 'views.html') m.push(...viewRegions(png), ...(await ff.eval(IMG_SIZES) === '320x150,320x150,320x150,320x150' ? [] : [`sizes ${await ff.eval(IMG_SIZES)}`]));
        ok(`static view, ${mode}: fills, borders and grid where the file puts them`, !m.length, m.join('\n'));
      }
      const found = await planPages(async f => { await ff.goto(`http://127.0.0.1:${srv.address().port}/${f}`); await sleep(300); }, () => ff.shot(), e => ff.eval(e));
      ok('static view, the savings plan\'s Plan and the grouped expenses through <img>: each page by its view, pixel for pixel as that part of the one picture, and each stack with no gap', !found.length, found.join('\n'));
      const furl = f => `http://127.0.0.1:${srv.address().port}/${f}`;
      await ff.goto(furl('figures.html'));
      await sleep(300);
      const fsizes = await ff.eval(IMG_SIZES), fplays = await washPlays(() => ff.goto(furl('figures.html')), () => ff.shot());
      ok('static view: through <img>, the wash cycle, Packing and Kit each by their view at their file\'s page size, and the wash cycle\'s loop plays', fsizes === FIGURE_SIZES && !fplays.length, fsizes + '\n' + fplays.join('\n'));
      const fcontrols = await washControls(() => ff.goto(furl('wash.svg')), () => ff.shot(), (x, y) => ff.pointer([{ type: 'pointerMove', x, y }, { type: 'pointerDown', button: 0 }, { type: 'pointerUp', button: 0 }]));
      ok('the wash cycle opened as GitHub\'s Raw view opens it, under its policy: pause holds the step, a step\'s name holds that step, and play goes on from it', !fcontrols.length, fcontrols.join('\n'));
      await ff.goto(`http://127.0.0.1:${srv.address().port}/cut.svg`);
      await sleep(300);
      const cutWrong = cutMisses(pixels(await ff.shot()), -31, -21);
      ok('static view: text runs on over empty cells, and is cut off at the first cell with an input, left, right or centred; numbers are not', !cutWrong.length, cutWrong.join('\n'));
      const f = copy('live.svg', ff.base);
      await ff.goto('file://' + f);
      await ff.eval('SvgSheet.ready.then(() => 1)');
      ok('the editing layer starts, with formulas in the sandbox', (await ff.eval(`document.querySelector('.st').textContent`)).includes('formulas sandboxed'));
      ok('the first recalculation in the browser gives the file byte for byte', await ff.eval('SvgSheet.text()') === read(EXAMPLE));
      const at = what => ff.eval(`${CENTRE}(${q(what)})`);
      const click = async what => { const [x, y] = await at(what); await ff.pointer([{ type: 'pointerMove', x, y }, { type: 'pointerDown', button: 0 }, { type: 'pointerUp', button: 0 }]); await sleep(50); };
      const type = s => ff.keys([...s].flatMap(ch => [{ type: 'keyDown', value: ch }, { type: 'keyUp', value: ch }]));
      const ctrl = k => ff.keys([{ type: 'keyDown', value: '' }, { type: 'keyDown', value: k }, { type: 'keyUp', value: k }, { type: 'keyUp', value: '' }]);
      const idle = () => ff.eval('SvgSheet.idle().then(() => 1)');
      const input = id => ff.eval(`SvgSheet.model.cells[${q(id)}]?.input ?? null`);
      await click('B6');
      await type('3');
      await idle();
      ok('typing 3 into B6 recalculates the totals', await ff.eval(`document.getElementById('D12').textContent`) === '1,428.71');
      await click('row:7');
      await click('.mb');
      await click('menu:Insert');
      await click('menu:Rows above');
      await idle();
      ok('the menu inserts a row, moving the formulas', await input('D10') === '=SUM(D4_D9)' && await input('A8') === 'Desk lamp', await input('D10'));
      await ctrl('z');
      await idle();
      ok('and Ctrl+Z takes it out again', await input('D9') === '=SUM(D4_D8)');
      await click('D11');
      await click('.f');
      await ctrl('a');
      await type('=D9 * B11\uE007');
      await idle();
      ok('a formula typed into the formula bar commits on Enter', await input('D11') === '=D9 * B11' && await ff.eval(`document.getElementById('D11').textContent`) === '120.98',
         `${await input('D11')} ${await ff.eval(`document.getElementById('D11').textContent`)}`);
      const [ex, ey] = await at('edge:C');
      await ff.pointer([{ type: 'pointerMove', x: ex, y: ey }, { type: 'pointerDown', button: 0 }, { type: 'pointerMove', x: ex + 20, y: ey }, { type: 'pointerMove', x: ex + 40, y: ey }, { type: 'pointerUp', button: 0 }]);
      await idle();
      ok('dragging the edge after column C widens it', await ff.eval('SvgSheet.model.widths[2]') === 152, await ff.eval('SvgSheet.model.widths[2]'));
      await ctrl('z');
      await idle();
      const [a5x, a5y] = await at('E5'), [a8x, a8y] = await at('E8');
      await ff.pointer([{ type: 'pointerMove', x: a5x, y: a5y }, { type: 'pointerDown', button: 0 }, { type: 'pointerMove', x: a8x, y: a8y }, { type: 'pointerUp', button: 0 }]);
      await ff.keys([{ type: 'keyDown', value: '\uE017' }, { type: 'keyUp', value: '\uE017' }]);
      await idle();
      await click('E4');
      const [hx, hy] = await at('.fh');
      await ff.pointer([{ type: 'pointerMove', x: hx, y: hy }, { type: 'pointerDown', button: 0 }, { type: 'pointerMove', x: hx, y: hy + 30 }, { type: 'pointerMove', x: a8x, y: a8y }, { type: 'pointerUp', button: 0 }]);
      await idle();
      const filled = [];
      for (const id of ['E5', 'E6', 'E7', 'E8']) filled.push(await input(id));
      ok('dragging the fill handle from E4 to E8 refills E5:E8', same(filled, ['=D5 / $D$9', '=D6 / $D$9', '=D7 / $D$9', '=D8 / $D$9']), JSON.stringify(filled));
      await ff.pointer([{ type: 'pointerMove', x: a5x, y: a5y }, { type: 'pointerDown', button: 0 }, { type: 'pointerMove', x: a8x, y: a8y }, { type: 'pointerUp', button: 0 }]);
      await ff.keys([{ type: 'keyDown', value: '\uE017' }, { type: 'keyUp', value: '\uE017' }]);
      await idle();
      const [a4x, a4y] = await at('E4');
      await ff.pointer([{ type: 'pointerMove', x: a4x, y: a4y }, { type: 'pointerDown', button: 0 }, { type: 'pointerMove', x: a8x, y: a8y }, { type: 'pointerUp', button: 0 }]);
      await ctrl('d');
      await idle();
      ok('and so does Ctrl+D over E4:E8', await input('E7') === '=D7 / $D$9', await input('E7'));
      await ff.eval(`(['copy', 'cut'].forEach(t => addEventListener(t, e => { window.copied = e.clipboardData.getData('text/plain'); })), 1)`);
      const [x1, y1] = await at('A4'), [x2, y2] = await at('B5');
      await ff.pointer([{ type: 'pointerMove', x: x1, y: y1 }, { type: 'pointerDown', button: 0 }, { type: 'pointerMove', x: x2, y: y2 }, { type: 'pointerUp', button: 0 }]);
      await ctrl('c');
      await sleep(300);
      ok('Ctrl+C copies the selection as tab-separated values', await ff.eval('window.copied ?? null') === 'Desk\t1\nChair\t1', JSON.stringify(await ff.eval('window.copied ?? null')));
      await click('E10');
      await ctrl('v');
      await sleep(300);
      await idle();
      const pasted = [];
      for (const id of ['E10', 'F10', 'E11', 'F11']) pasted.push(await input(id));
      ok('Ctrl+V pastes what Ctrl+C copied', same(pasted, ['Desk', '1', 'Chair', '1']), JSON.stringify(pasted));
      await ctrl('x');
      await sleep(300);
      await idle();
      const cut = [];
      for (const id of ['E10', 'F10', 'E11', 'F11']) cut.push(await input(id));
      ok('Ctrl+X cuts the selection', await ff.eval('window.copied ?? null') === 'Desk\t1\nChair\t1' && same(cut, [null, null, null, null]), JSON.stringify(cut));
      await click('.mb');
      await click('menu:Edit');
      await click('menu:Paste');
      await sleep(300);
      await idle();
      const back = [];
      for (const id of ['E10', 'F10', 'E11', 'F11']) back.push(await input(id));
      ok('Edit > Paste reads the clipboard and pastes it (with the test pref that skips Firefox\'s Paste prompt)', same(back, ['Desk', '1', 'Chair', '1']),
         `${JSON.stringify(back)} ${await ff.eval(`document.querySelector('.st').textContent`)}`);
      await ff.eval(`navigator.clipboard.writeText('').then(() => 1)`);
      await click('.mb');
      await click('menu:Edit');
      await click('menu:Copy');
      await sleep(300);
      const board = await ff.eval('navigator.clipboard.readText()');
      ok('Edit > Copy copies the selection', board === 'Desk\t1\nChair\t1', JSON.stringify(board));
      await click('.mb');
      await click('menu:File');
      await click('menu:Save as…');
      await sleep(200);
      const st = await ff.eval(`document.querySelector('.st').textContent`);
      ok('Save as… says it needs Chrome or Edge (Firefox has no File System Access API)', st.includes('needs Chrome or Edge'), st);
      for (const name of ['Show cell row/column headings', 'Show cell grid']) {
        for (const what of ['.mb', 'menu:View', 'menu:Image view', 'menu:' + name]) await click(what);
      }
      await idle();
      const pic = await ff.eval('SvgSheet.text()');
      ok('View > Image view turns headings on and the grid off in the file, and the editor still shows both',
         pic.includes(' data-headings="on" data-grid="off" ') && !/ss-line|ss-rows/.test(sheetPart(pic)) &&
         await ff.eval(`document.querySelectorAll('.ss-head').length + ',' + document.querySelectorAll('path.ss-line').length`) === '2,1');
      const bordersOf = async ids => { const v = []; for (const id of ids) v.push(await ff.eval(`SvgSheet.model.cells[${q(id)}]?.border ?? null`)); return v; };
      const [p1x, p1y] = await at('A10'), [p2x, p2y] = await at('B11');
      await ff.pointer([{ type: 'pointerMove', x: p1x, y: p1y }, { type: 'pointerDown', button: 0 }, { type: 'pointerMove', x: p2x, y: p2y }, { type: 'pointerUp', button: 0 }]);
      for (const what of ['.mb', 'menu:Format', 'menu:Borders', '[data-edge=t] .hit']) await click(what);
      await idle();
      const topEdge = await bordersOf(['A10', 'B10', 'A11', 'B11']);
      await click('[data-borders=all]');
      await idle();
      const every = await bordersOf(['A10', 'B10', 'A11', 'B11']);
      await click('[data-edge=t] .hit');
      await idle();
      const heavyTop = await bordersOf(['A10', 'B10']);
      ok('Format > Borders: clicking an edge turns it on, All draws every edge, and a click on an edge that is on makes it heavy',
         same(topEdge, ['t', 't', null, null]) && same(every, Array(4).fill('trbl')) && same(heavyTop, ['Trbl', 'Trbl']), JSON.stringify([topEdge, every, heavyTop]));
      const [lx, ly] = await at('[data-edge=l] .hit');
      await ff.pointer([{ type: 'pointerMove', x: lx, y: ly }, { type: 'pointerDown', button: 0 }, { type: 'pointerUp', button: 0 }, { type: 'pointerDown', button: 0 }, { type: 'pointerUp', button: 0 }]);
      await sleep(200);
      await idle();
      const shown = what => ff.eval(`document.querySelector(${q(what)}).parentNode.getAttribute('visibility')`);
      const dblLeft = [await bordersOf(['A10', 'A11']), await ff.eval('SvgSheet.selection()'), await shown('.ed'), await shown('.menus')];
      const [gx, gy] = await ff.eval(`(r => [Math.round(r.left + r.width / 2), Math.round(r.bottom + 20)])(document.querySelector('.menu').getBoundingClientRect())`);
      await ff.pointer([{ type: 'pointerMove', x: gx, y: gy }, { type: 'pointerDown', button: 0 }, { type: 'pointerUp', button: 0 }]);
      await sleep(100);
      const gapClick = [await ff.eval('SvgSheet.selection()'), await shown('.menus')];
      for (const what of ['.mb', 'menu:Edit']) await click(what);
      await click('E12');
      const cellClick = [await ff.eval('SvgSheet.selection()'), await shown('.menus')];
      await click('.mb');
      const reopened = await shown('.menus');
      await click('.mb');
      ok('a double click on an edge counts as two clicks and doesn\'t reach the cell under it; a click between the lists, on a cell or on ☰ only closes the menu',
         same(dblLeft, [['Trb', 'trb'], { r: 10, c: 0, r2: 11, c2: 1 }, 'hidden', 'visible']) && same(gapClick, [{ r: 10, c: 0, r2: 11, c2: 1 }, 'hidden']) &&
         same(cellClick, [{ r: 10, c: 0, r2: 11, c2: 1 }, 'hidden']) && reopened === 'visible' && await shown('.menus') === 'hidden', JSON.stringify([dblLeft, gapClick, cellClick, reopened]));
      await ff.keys([{ type: 'keyDown', value: '\uE00C' }, { type: 'keyUp', value: '\uE00C' }]);
      await click('A10');
      for (const what of ['.mb', 'menu:Format', 'menu:Font size', 'menu:24']) await click(what);
      await idle();
      const rows = await ff.eval(`[...document.querySelectorAll('.ss-gutter text')].slice(9, 12).map(t => +t.getAttribute('y'))`);
      ok('Format > Font size > 24 sets font-size:24px and grows row 10 to 35 px', await ff.eval('SvgSheet.model.cells.A10.style') === 'font-size:24px' &&
         rows[1] - rows[0] === 35 && rows[2] - rows[1] === 22, JSON.stringify(rows));
      await ff.keys([{ type: 'keyDown', value: '\uE00C' }, { type: 'keyUp', value: '\uE00C' }]);
      await ff.eval(`SvgSheet.commit(${JSON.stringify(TRICKY)}).then(() => 1)`);
      const ids = JSON.stringify(TRICKY.map(([id]) => id));
      const typed = await ff.eval(`(c => ${ids}.map(id => c[id].input))(SvgSheet.parse(SvgSheet.text()).sheets[0].cells)`);
      const gave = await ff.eval(`(v => ${ids}.map(id => v[id]))(SvgSheet.values())`);
      ok('inputs with ]]>, <script>, &&, quotes, tabs and line breaks come back from the block as typed, with their values, and no script element is added',
         same(typed, TRICKY.map(([, x]) => x)) && same(gave, TRICKY_VALUES) && await ff.eval(`document.getElementsByTagNameNS('*', 'script').length`) === 1, JSON.stringify([typed, gave]));
      // Several sheets: a click on a tab shows its sheet, and + inserts one after it.
      const u = copy('units.sheet.svg', ff.base, CONV);
      await ff.goto('file://' + u);
      await ff.eval('SvgSheet.ready.then(() => 1)');
      await click('[data-sheet=Weight]');
      const sheetShown = [await ff.eval('SvgSheet.model.name'), await ff.eval(`document.getElementById('B2').textContent`)];
      await click('.tab.add');
      await idle();
      const ffTabs = await ff.eval(`[...document.querySelectorAll('.strip > *, .tabs > .add')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')).join()`);
      ok('several sheets: a click on a tab shows its sheet, and + inserts a sheet after it, with its view in the file',
         same(sheetShown, ['Weight', '2.20']) && ffTabs === 'Length,Weight,Sheet1*,Temperature,+' && (await ff.eval('SvgSheet.text()')).includes('<view id="Sheet1" viewBox="31 363 320 150"/>'),
         JSON.stringify([sheetShown, ffTabs]));
      await ff.goto('file://' + copy('tabs-ff.sheet.svg', ff.base, CONV));
      await ff.eval('SvgSheet.ready.then(() => 1)');
      const { found: fftabs } = await tabPaging(e => ff.eval(e), click, idle);
      ok('page buttons show when the tabs don\'t all fit, and each moves the strip by half its width, to the start and to the end; + stays in view', !fftabs.length, fftabs.join('\n'));
      await ff.viewport(900, 260);
      try {
        const fboxes = await scrollBoxes({ goto: f => ff.goto('file://' + f), ev: e => ff.eval(e), shot: () => ff.shot(), click,
          wheel: (x, y, deltaY) => ff.wheel(x, y, deltaY),
          ctrlEnd: () => ff.keys([{ type: 'keyDown', value: '\uE009' }, { type: 'keyDown', value: '\uE010' }, { type: 'keyUp', value: '\uE010' }, { type: 'keyUp', value: '\uE009' }]) },
          copy('drift-ff.sheet.svg', ff.base, DRIFT), copy('blank-ff.sheet.svg', ff.base, path.join(HERE, 'examples/blank.sheet.svg')));
        ok('a dialog taller than the window runs on below it, and the window scrolls to its foot; the expanded bar shows an input of 15 lines, and the wheel and Ctrl+End move through it', !fboxes.length, fboxes.join('\n'));
      } finally {
        await ff.viewport(null);
      }
      await ff.viewport(900, 400);
      try {
        const fdrv = { goto: async f => { await ff.goto('file://' + f); await ff.eval('SvgSheet.ready.then(() => 1)'); }, ev: e => ff.eval(e), click, idle, type,
          enter: () => ff.keys([{ type: 'keyDown', value: '\uE007' }, { type: 'keyUp', value: '\uE007' }]), escape: () => ff.keys([{ type: 'keyDown', value: '\uE00C' }, { type: 'keyUp', value: '\uE00C' }]),
          undo: () => ctrl('z'), shot: () => ff.shot(), wheel: (x, y, deltaY) => ff.wheel(x, y, deltaY) };
        const fobj = await objectBoxes(fdrv, copy('cafe-ff.sheet.svg', ff.base, CAFE), cafeFigure(ff.base, 'cafe-fig-ff.sheet.svg')[0]);
        ok('an object sheet\'s tab shows its JSON in a box that fills the window and scrolls by the wheel; JSON that isn\'t valid, or has a key twice, keeps the sheet shown and the file unsaved; an edit takes effect on leaving, and Ctrl+Z undoes it; Insert > Object sheet adds one; renaming it renames the paths that read it; a figure drawn from it is drawn again after an edit',
           !fobj.length, fobj.join('\n'));
        const fdata = await dataBoxes(fdrv, ...dataFiles(ff.base, 'ff'), copy('rail-ff.sheet.svg', ff.base, RAIL));
        ok('an edit to the builder\'s data is checked by its validator and rebuilds the sheets in sync with it; the data sheet can\'t be deleted, and is read-only when marked so or when the builder gives no validator',
           !fdata.length, fdata.join('\n'));
      } finally {
        await ff.viewport(null);
      }
      try {
        const froom = await barRoom({ goto: async f => { await ff.goto('file://' + f); await ff.eval('SvgSheet.ready.then(() => 1)'); }, ev: e => ff.eval(e), click, idle, type,
          dblclick: async what => { const [x, y] = await at(what); await ff.pointer([{ type: 'pointerMove', x, y }, { type: 'pointerDown', button: 0 }, { type: 'pointerUp', button: 0 }, { type: 'pointerDown', button: 0 }, { type: 'pointerUp', button: 0 }]); await sleep(50); },
          enter: () => ff.keys([{ type: 'keyDown', value: '\uE007' }, { type: 'keyUp', value: '\uE007' }]), escape: () => ff.keys([{ type: 'keyDown', value: '\uE00C' }, { type: 'keyUp', value: '\uE00C' }]),
          shot: () => ff.shot(), size: (w, h) => ff.viewport(w, h) }, copy('cafe-bar-ff.sheet.svg', ff.base, CAFE), copy('plan-bar-ff.sheet.svg', ff.base, PLAN));
        ok('the editor is as wide as the window at least, less its scrollbar, so a sheet of 2 columns leaves the formula box room; the box keeps 200 px when the status line\'s message is long, which is cut off with the whole message as its tooltip; and the box, editing, takes the status line\'s room',
           !froom.length, froom.join('\n'));
      } finally {
        await ff.viewport(null);
      }
      try {
        const fscrolled = await scrolledClicks({ goto: async f => { await ff.goto('file://' + f); await ff.eval('SvgSheet.ready.then(() => 1)'); }, ev: e => ff.eval(e),
          click: async ([x, y]) => { await ff.pointer([{ type: 'pointerMove', x, y }, { type: 'pointerDown', button: 0 }, { type: 'pointerUp', button: 0 }]); await sleep(50); },
          drag: async ([x, y], [x2, y2]) => { await ff.pointer([{ type: 'pointerMove', x, y }, { type: 'pointerDown', button: 0 }, { type: 'pointerMove', x: Math.round((x + x2) / 2), y: Math.round((y + y2) / 2) }, { type: 'pointerMove', x: x2, y: y2 }, { type: 'pointerUp', button: 0 }]); await sleep(50); },
          size: (w, h) => ff.viewport(w, h) }, copy('plan-scroll-ff.sheet.svg', ff.base, PLAN));
        ok('with the window scrolled down, a click selects the cell under the pointer and a drag the cells it crosses; scrolled across, dragging a column letter\'s edge widens that column',
           !fscrolled.length, fscrolled.join('\n'));
      } finally {
        await ff.viewport(null);
      }
      // A file of figures only opens in the editor, whose view of the wash cycle keeps its controls
      // working; and a file without the guide for agents opens, but Download a copy refuses it.
      const wf = copy('wash-ff.sheet.svg', ff.base, WASH);
      const ffLive = await washControls(async () => { await ff.goto('file://' + wf); await ff.eval('SvgSheet.ready.then(() => 1)'); await ff.eval('(document.documentElement.setCurrentTime(0), 1)'); },
        () => ff.shot(), (x, y) => ff.pointer([{ type: 'pointerMove', x, y }, { type: 'pointerDown', button: 0 }, { type: 'pointerUp', button: 0 }]), FIG_ORIGIN(e => ff.eval(e)));
      const ffFigTabs = await ff.eval(`[...document.querySelectorAll('.tab[data-sheet]')].map(t => t.textContent).join()`);
      ok('a file of figures only opens in the editor, with its tab, and in its view of the wash cycle pause, a step\'s name and play work', !ffLive.length && ffFigTabs === 'Cycle', ffLive.join('\n') + ffFigTabs);
      await ff.goto('file://' + noGuide(ff.base, 'no-guide.sheet.svg'));
      await ff.eval('SvgSheet.ready.then(() => 1)');
      for (const what of ['.mb', 'menu:File', 'menu:Download a copy']) await click(what);
      await sleep(200);
      const ffNoGuide = await ff.eval(`document.querySelector('.st').textContent`);
      ok('a file with no guide for agents opens, but Download a copy refuses it and says to run upgrade', ffNoGuide === NO_GUIDE_SAY, ffNoGuide);
      // Charts are laid out from numbers alone, so Firefox writes what Chrome's command line wrote.
      const ms = copy('sales.sheet.svg', ff.base, SALES), sd = copy('stop.sheet.svg', ff.base, STOP), byte = [];
      for (const [g, from] of [[ms, SALES], [sd, STOP]]) {
        await ff.goto('file://' + g);
        await ff.eval('SvgSheet.ready.then(() => 1)');
        byte.push(await ff.eval('SvgSheet.text()') === read(from));
      }
      await ff.goto('file://' + ms);
      await ff.eval('SvgSheet.ready.then(() => 1)');
      await click('[data-sheet=Trend]');
      await ff.eval(`(f => { f.value = 'column'; f.dispatchEvent(new Event('change')); return 1; })(document.querySelector('[data-chart="type"]'))`);
      await idle();
      ok('charts: Firefox writes both chart examples byte for byte as Chrome did, and the form changes a chart\'s type',
         same(byte, [true, true]) && (await ff.eval('SvgSheet.text()')).includes('<svg class="ss-sheet" data-name="Trend" data-chart="column"'), JSON.stringify(byte));
      // A formula that names another sheet's cell: typing into Travel recalculates Summary.
      const tr = copy('trip.sheet.svg', ff.base, TRIP);
      await ff.goto('file://' + tr);
      await ff.eval('SvgSheet.ready.then(() => 1)');
      await click('[data-sheet=Travel]');
      await click('B2');
      await type('3\uE007');
      await idle();
      const summary = /<text id="Summary\.B2"[^>]*>([^<]*)</.exec(await ff.eval('SvgSheet.text()'))?.[1];
      ok('a formula that names another sheet\'s cell follows it: 3 flights on Travel make Summary\'s =Travel.D5 1,508', summary === '1,508', summary);
      const b = copy('breaks.svg', ff.base, breaksFile);
      await ff.goto('file://' + b);
      await ff.eval('SvgSheet.ready.then(() => 1)');
      const s = await ff.eval(LINE_STARTS());
      ok('line breaks: each line starts where the same text does alone in its column, left, right or centred', linesLineUp(s), JSON.stringify(s));
      await click('A4');
      await type('x');
      await ff.keys([{ type: 'keyDown', value: '\uE00A' }, { type: 'keyDown', value: '\uE007' }, { type: 'keyUp', value: '\uE007' }, { type: 'keyUp', value: '\uE00A' }]);
      await type('y\uE007');
      await idle();
      ok('Alt+Enter starts a new line in the cell', await input('A4') === 'x\ny', JSON.stringify(await input('A4')));
      // No input in this sheet has more than 2 lines, so expanded the bar is 3 lines, 72 px, tall.
      const barH = () => ff.eval(`+document.querySelector('.bar').parentNode.getAttribute('height')`);
      await click('A4');
      const was = await barH();
      await click('.xb');
      const wide = await barH(), shows = await ff.eval(`document.querySelector('.f').value`);
      await ff.keys([{ type: 'keyDown', value: '' }, { type: 'keyUp', value: '' }]);
      const moved = await ff.eval('SvgSheet.selection()');
      await ff.keys([{ type: 'keyDown', value: '' }, { type: 'keyDown', value: '' }, { type: 'keyDown', value: 'U' }, { type: 'keyUp', value: 'U' }, { type: 'keyUp', value: '' }, { type: 'keyUp', value: '' }]);
      ok('the button expands the formula bar to 3 lines, leaving the arrow keys on the grid, and Ctrl+Shift+U collapses it',
         was === 32 && wide === 72 && shows === 'x\ny' && same(moved, { r: 5, c: 0, r2: 5, c2: 0 }) && await barH() === 32, JSON.stringify([was, wide, shows, moved, await barH()]));
      await ff.goto('file://' + f);
      await ff.eval('SvgSheet.ready.then(() => 1)');
      const control = await ff.eval(`fetch(${q(c.url + 'control')}).then(() => 'reached', e => String(e))`);
      await ff.eval(`SvgSheet.commit(${q(escapes(c.url).slice(0, 5))}).then(() => 1)`);
      await sleep(2000);
      ok('no formula reaches the canary, though the page itself does', control === 'reached' && same(c.hits, ['/control']), `control ${control}; canary saw ${c.hits.join(', ')}`);
    }
  } finally {
    if (ff) await ff.close();
    c.server.close();
    srv.close();
  }
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log(failed ? `${failed} failed, ${passed} passed` : `all ${passed} passed`);
process.exit(failed ? 1 : 0);
