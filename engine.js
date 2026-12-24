// svg-sheet engine: reads a sheet from its SVG, recalculates it in a sandbox, writes it back
// canonically, and, opened in a browser, adds editing, a menu, copy and paste, and saving.
// README.md describes the format. build.mjs minifies this file to one line and pins its sha256.
// Style rules, so that build.mjs's minifier stays simple: end every statement with a semicolon,
// keep template literals on one line and unnested, and never write the CDATA end marker in a literal.
// The /*! comment below is the licence notice. The minifier keeps it, so every sheet carries it;
// build.mjs refuses a notice that doesn't name VERSION.
/*! svg-sheet engine 0.22 | Licensed under the Apache License 2.0, distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND | https://github.com/TypeScriptSystemVerilog/svg-sheet */
(function () {
  'use strict';
  const VERSION = '0.22';
  const NS = 'http://www.w3.org/2000/svg';
  const XH = 'http://www.w3.org/1999/xhtml';
  const XLINK = 'http://www.w3.org/1999/xlink', XML = 'http://www.w3.org/XML/1998/namespace', XMLNS = 'http://www.w3.org/2000/xmlns/';
  const ROW = 22, LINE = 15, FONT = 13, GUTTER = 32, PAD = 4, WIDTH = 80, BASELINE = 15, BAR = 32, BAR_LINE = 20, TABS = 26, LIMIT_MS = 3000;
  const MIN_W = 16, MAX_W = 2000, clampW = w => Math.max(MIN_W, Math.min(MAX_W, Math.round(w)));
  const CELL = /^([A-Z]{1,2})([1-9][0-9]{0,4})$/;
  const REF_WORD = /^(\$?)([A-Z]{1,2})(\$?)([1-9][0-9]{0,4})$/;
  const NUM = /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i;
  const COLOR = /^#[0-9a-f]{3}([0-9a-f]{3})?$/;
  // The colours of a chart's series, in this order and never cycled: eight hues whose neighbours
  // people with the common forms of colour blindness can tell apart on white.
  const PALETTE = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
  // The engine's text: every <text> it writes is a child of an <svg> (a column, the gutter, or a chart's
  // page), except the notice's. A figure's text is never one, since its drawing sits in a <g> in its
  // frame, .ss-fig, which gives it the same look to inherit; so a figure's own attributes win, where
  // a rule would beat an attribute such as fill="#c00". The rule uses only type selectors, so that a
  // cell's class still beats it, and no :where(), which librsvg doesn't read.
  const BASE_CSS = 'svg>text,.ss-drift text,.ss-fig{font-family:Arial,Helvetica,"Liberation Sans",sans-serif;font-size:13px;fill:#1f2328;font-variant-numeric:tabular-nums}' +
    'svg svg{overflow:visible}svg.ss-fig{overflow:hidden}.ss-bg{fill:#fff}.ss-head{fill:#f0f2f5}.ss-line{stroke:#d5d9de;stroke-width:1;fill:none}' +
    '.ss-hd{fill:#6e7781;font-size:11px;text-anchor:middle}.ss-bd{stroke:#1f2328;stroke-width:1}.ss-hv{stroke-width:2}svg.ss-sheet{overflow:hidden}' +
    '.ss-ct{font-size:11px;fill:#666}.ss-cti{font-size:14px;font-weight:bold}.ss-cg{fill:none;stroke:#e7e7e7}.ss-ca{fill:none;stroke:#c2c2c2}' +
    PALETTE.map((c, i) => `.ss-s${i + 1}{fill:${c};stroke:${c}}`).join('') +
    '.ss-bar{stroke:none}.ss-ln{fill:none;stroke-width:2;stroke-linejoin:round;stroke-linecap:round}.ss-mk{stroke:#fff;stroke-width:4;paint-order:stroke}';
  // The policy for the formula sandbox. A blob worker inherits it from the iframe that starts it.
  const CSP = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; worker-src blob:";

  const colName = i => i < 26 ? String.fromCharCode(65 + i) : String.fromCharCode(64 + Math.floor(i / 26), 65 + i % 26);
  const colIndex = s => s.length === 1 ? s.charCodeAt(0) - 65 : (s.charCodeAt(0) - 64) * 26 + s.charCodeAt(1) - 65;
  const cellId = (r, c) => colName(c) + r;
  const where = id => { const m = CELL.exec(id); return m ? { r: +m[2], c: colIndex(m[1]) } : null; };
  const ENT = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\t': '&#9;', '\n': '&#10;', '\r': '&#13;' };
  const strip = s => String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '');
  // In attributes; in text, quotes stay as they are. Tabs and line ends become references, so a
  // cell stays on one line and its value survives the parser's whitespace rules.
  const esc = s => strip(s).replace(/[&<>"\t\n\r]/g, ch => ENT[ch]);
  const escText = s => strip(s).replace(/[&<>\t\n\r]/g, ch => ENT[ch]);
  // A cell's borders, in the order t, r, b, l: a capital letter is a heavy border, and wins over
  // the same side in lower case.
  const sides = s => [...'trbl'].map(k => !s ? '' : s.includes(k.toUpperCase()) ? k.toUpperCase() : s.includes(k) ? k : '').join('') || undefined;
  // A cell's font size: a font-size in px in its style, or the base style's FONT. A class's font
  // size isn't read, so only the style can make a row taller.
  const fontSize = c => { const m = /(?:^|;)\s*font-size\s*:\s*([0-9.]+)px\s*(?:;|$)/i.exec(c && c.style || ''); return m && +m[1] > 0 ? Math.min(+m[1], 400) : FONT; };
  // How far apart a cell's lines are: LINE at FONT and below, and in proportion above it. And how
  // far below the top of its row its first baseline is: BASELINE at FONT, moved down by four
  // fifths of what the larger pitch adds, which keeps the text about centred in its row.
  const pitch = f => Math.max(LINE, Math.round(f * LINE / FONT));
  const baseline = f => BASELINE + Math.round((pitch(f) - LINE) * 4 / 5);

  // ---- the model ---------------------------------------------------------------------------------
  // A document: {title, desc, css, headings, grid, page, sheets}. headings and grid are how the file
  // looks as a picture: the column letters and row numbers (off unless data-headings="on") and the
  // grid lines (on unless data-grid="off"). page is the size of every page, {w, h} in px, or null for
  // a picture that fits its one sheet. Each sheet is {name, rows, widths: [px per column], cells:
  // {A1: {input, cls, style, fmt, align, bg, border}}, pages}, where pages is how many pages of that
  // size the sheet spans, 1 when it is left out. A cell's input is what was typed:
  // "=expression", a number, or text ("'" forces text). A chart sheet has no cells, and instead a
  // chart: its settings as read from its chart block ({type, data, series, ...}, all text). A figure
  // has no cells either, and instead a figure: {w, h, alt, svg}, its size, its alt text and its
  // drawing as the engine writes it (the figures section). An object sheet has no cells either, and
  // instead an object: {text, readonly}, the JSON of its object block as it was typed, and whether
  // the editor leaves it as it is (the object sheets section). reads is the name of the object sheet
  // that the document's builder reads as lib.data, or null. guide is the guide for agents that the file
  // carries, or null: the engine writes it back as it was, and refuses to write a file without one.
  // Every document is written in its multi-sheet form: each sheet on pages of its own, with a view
  // for each page, named after the sheet. A document with one sheet named Sheet1, on one page, with
  // no page set, has a picture that fits its sheet (multi below says when). builder is the code of
  // the document's builder, or null; a sheet its builder makes has built, in-sync or diverged (the
  // builders section).

  // data-keep="next" on a row's cell in column A keeps the row on the same page as the row below it.
  // data-heads="on" there marks the row as column heads, which the map gives for each later page.
  const ATTRS = [['class', 'cls'], ['style', 'style'], ['data-fmt', 'fmt'], ['data-align', 'align'], ['data-bg', 'bg'], ['data-border', 'border'], ['data-keep', 'keep'], ['data-heads', 'heads']];
  const SHEET1 = 'Sheet1', NAME = /^[A-Za-z][A-Za-z0-9_-]{0,30}$/;
  // A formula names another sheet's cells as Costs.B4 and Costs.B4_B8, so a sheet that formulas can
  // name has a name that is a JavaScript identifier and means nothing else in a formula: not a cell
  // or a range, not a function or REF_ERROR, and not one of JavaScript's reserved words or standard
  // built-ins. The editor gives a sheet only such a name. A file can still have others, since NAME
  // lets a name have a - as 0.7 did: such a sheet is read as before, but no formula can name it.
  const FUNCS = 'SUM MIN MAX COUNT AVERAGE ROUND ROUNDUP ROUNDDOWN CEILING FLOOR ABS SQRT IF AND OR NOT REF_ERROR';
  const TAKEN = new Set((FUNCS + ' await break case catch class const continue debugger default delete do else enum export extends false finally for function if import in instanceof let new null' +
    ' return static super switch this throw true try typeof var void while with yield implements interface package private protected public arguments eval undefined NaN Infinity globalThis' +
    ' AggregateError Array ArrayBuffer AsyncDisposableStack Atomics BigInt BigInt64Array BigUint64Array Boolean DataView Date DisposableStack Error EvalError FinalizationRegistry Float16Array' +
    ' Float32Array Float64Array Function Int8Array Int16Array Int32Array Intl Iterator JSON Map Math Number Object Promise Proxy RangeError ReferenceError Reflect RegExp Set SharedArrayBuffer' +
    ' String SuppressedError Symbol SyntaxError Temporal TypeError URIError Uint8Array Uint8ClampedArray Uint16Array Uint32Array WeakMap WeakRef WeakSet' +
    ' decodeURI decodeURIComponent encodeURI encodeURIComponent escape unescape isFinite isNaN parseFloat parseInt').split(' '));
  // Why formulas can't name a sheet called v, or '' if they can.
  const nameRule = v => !NAME.test(v) ? 'a sheet\'s name is a letter, then up to 30 letters, digits or _' : v.includes('-') ? `in a formula, ${v} would be a subtraction` :
    refParts(v) ? `in a formula, ${v} is a cell` : rangeParts(v) ? `in a formula, ${v} is a range` : TAKEN.has(v) ? `in a formula, ${v} already has a meaning` : '';
  const namable = v => !nameRule(v);
  // The sheets of a document that formulas can name.
  const namedSheets = d => d.sheets.map(sh => sh.name).filter(namable);
  // How many pages a sheet spans: 1 to MAX_PAGES.
  const MAX_PAGES = 999;
  const pagesOf = sh => Math.min(Math.max(Math.floor(+sh.pages) || 1, 1), MAX_PAGES);
  // Whether a document has pages: every document but one sheet named Sheet1, on one page, which was
  // written in a form of its own before 0.20, and whose picture still fits it when no page is set.
  const multi = d => d.sheets.length > 1 || d.sheets[0].name !== SHEET1 || cellless(d.sheets[0]) || pagesOf(d.sheets[0]) > 1 || !!d.builder;
  // A sheet with no cells: a chart, a figure or an object sheet.
  const cellless = sh => !!(sh.chart || sh.figure || sh.object);
  // A page is 100 to 4000 px wide and 50 to 4000 px tall.
  const pageOf = s => { const m = /^(\d+)x(\d+)$/.exec(s || ''); return m ? { w: Math.min(Math.max(+m[1], 100), 4000), h: Math.min(Math.max(+m[2], 50), 4000) } : null; };
  // Where the picture starts within a sheet: 1 px above and left of A1 without headings.
  const origin = d => d.headings ? [0, 0] : [GUTTER - 1, ROW - 1];
  // The default page holds 10 columns of the default width and 20 rows: 801 x 440 px without
  // headings, and 832 x 462 with them, where the column letters take a row of their own. Its height
  // is a whole number of rows, so that rows of the standard height fill each page exactly.
  const defaultPage = d => { const [x0] = origin(d); return { w: GUTTER + 10 * WIDTH - x0, h: ROW * (d.headings ? 21 : 20) }; };
  // The page of every sheet, or null for a picture that fits its one sheet.
  const pageFor = d => d.page || (multi(d) ? defaultPage(d) : null);
  // How sheet sh is cut into pages: where its first page starts (y0), the page's height (h) and how
  // many pages it spans (n); or null when the picture fits the sheet. The editor, which draws one
  // sheet with the headings on, passes the document's own as d.paging.
  const paging = (d, sh) => { const page = pageFor(d); return d.paging || (page ? { y0: origin(d)[1], h: page.h, n: pagesOf(sh) } : null); };

  function parseDoc(root) {
    const d = { title: '', desc: '', css: '', headings: root.getAttribute('data-headings') === 'on', grid: root.getAttribute('data-grid') !== 'off',
      page: pageOf(root.getAttribute('data-page')), sheets: [], builder: null, reads: null, guide: null };
    const block = k => { const b = root.querySelector('metadata.ss-' + k); return b && b.textContent.replace(/\r\n?/g, '\n').replace(/^\n/, '').replace(/\n$/, '') || null; };
    d.builder = block('builder');
    const reads = d.builder && root.querySelector('metadata.ss-builder').getAttribute('data-reads');
    if (reads && NAME.test(reads)) d.reads = reads;
    // The guide is the first line of its block; the map, the second, is written afresh every time.
    d.guide = (block('guide') || '').split('\n')[0] || null;
    for (const el of root.children) {
      if (el.localName === 'title') d.title = el.textContent;
      else if (el.localName === 'desc') d.desc = el.textContent;
      else if (el.localName === 'style' && el.getAttribute('class') === 'ss-user') d.css = el.textContent.trim();
    }
    const inputsOf = name => {
      let inputs = {};
      for (const el of root.querySelectorAll('metadata.ss-inputs')) if ((el.getAttribute('data-name') || SHEET1) === name) inputs = { ...inputs, ...readInputs(el.textContent) };
      return inputs;
    };
    // A sheet is a chart when a chart block names it. Its page only places it among the sheets; a
    // chart block with no page adds a chart after them, as a tool that writes one by hand may.
    const charts = {};
    for (const el of root.querySelectorAll('metadata.ss-chart')) {
      const name = el.getAttribute('data-name') || '';
      if (NAME.test(name) && !charts[name]) charts[name] = readChart(el.textContent);
    }
    const chartSheet = name => ({ name, rows: 0, widths: [], cells: {}, chart: charts[name] });
    // A sheet is an object sheet when an object block names it, and its page places it, as a chart's
    // does. Its JSON is the block's text as it was typed.
    const objects = {};
    for (const el of root.querySelectorAll('metadata.ss-object')) {
      const name = el.getAttribute('data-name') || '';
      if (NAME.test(name) && !objects[name] && !charts[name]) objects[name] = { text: el.textContent.replace(/\r\n?/g, '\n').replace(/^\n/, '').replace(/\n$/, ''), readonly: el.getAttribute('data-readonly') === 'on' };
    }
    const objectSheet = name => ({ name, rows: 0, widths: [], cells: {}, object: objects[name] });
    // A sheet of several pages has data-pages, and a figure data-figure, its size.
    const drawn = [...root.children].filter(el => el.localName === 'svg' && el.getAttribute('class') === 'ss-sheet');
    for (const el of drawn) {
      const name = el.getAttribute('data-name') || '', n = pagesOf({ pages: el.getAttribute('data-pages') }), fig = el.getAttribute('data-figure');
      if (!NAME.test(name) || d.sheets.some(x => x.name === name)) continue;
      const sh = charts[name] ? chartSheet(name) : objects[name] ? objectSheet(name) : fig !== null ? readFigure(el, name, fig) : readSheet(el, name, name + '.', inputsOf(name), 0), built = el.getAttribute('data-built');
      const uses = (el.getAttribute('data-uses-diverged') || '').split(/\s+/).filter(x => NAME.test(x));
      if (n > 1 && !sh.figure && !sh.object) sh.pages = n;
      if (built && !sh.figure && !sh.object) sh.built = built === 'diverged' ? built : 'in-sync';
      if (uses.length) sh.uses = uses;
      d.sheets.push(sh);
    }
    // Version 0.1 inset each column's <svg> by PAD on both sides.
    // A file of one sheet drawn at its root may give its pages there, as one written by hand may; the
    // engine then writes it in the multi-sheet form, with a view for each page.
    if (!drawn.length) {
      const sh = readSheet(root, SHEET1, '', inputsOf(SHEET1), root.getAttribute('data-sheet') === 'svg-sheet/0.1' ? 2 * PAD : 0), n = pagesOf({ pages: root.getAttribute('data-pages') });
      if (n > 1) sh.pages = n;
      d.sheets.push(sh);
    }
    for (const name of Object.keys(charts)) if (!d.sheets.some(x => x.name === name)) d.sheets.push(chartSheet(name));
    for (const name of Object.keys(objects)) if (!d.sheets.some(x => x.name === name)) d.sheets.push(objectSheet(name));
    if (!d.sheets.length) d.sheets.push({ name: SHEET1, rows: 0, widths: [], cells: {} });
    // Before 0.21 the builder read the file's data block. It becomes a read-only object sheet after the
    // others, which the builder reads.
    const data = block('data');
    if (data !== null && d.builder && !d.reads) addData(d, data);
    return d;
  }
  // A read-only object sheet of text that d's builder reads: Data, or Data2, Data3 and so on, the first
  // name no sheet has, after the other sheets.
  function addData(d, text) {
    let n = 1;
    while (d.sheets.some(sh => sh.name === 'Data' + (n > 1 ? n : ''))) n++;
    d.reads = 'Data' + (n > 1 ? n : '');
    d.sheets.push({ name: d.reads, rows: 0, widths: [], cells: {}, object: { text, readonly: true } });
  }
  // One sheet, from the element that draws it. In the multi-sheet form, every id in a sheet starts
  // with its name and a dot, as in Costs.A1, so that the sheets' ids don't clash.
  function readSheet(el, name, prefix, inputs, inset) {
    const s = { name, rows: +el.getAttribute('data-rows') || 0, widths: [], cells: {} };
    const own = id => id && id.startsWith(prefix) ? id.slice(prefix.length) : '';
    for (const col of el.querySelectorAll('svg.ss-col')) {
      const k = /^col-([A-Z]{1,2})$/.exec(own(col.id));
      if (k) s.widths[colIndex(k[1])] = col.hasAttribute('width') ? +col.getAttribute('width') + inset : WIDTH;
    }
    for (const t of el.querySelectorAll('text[id]')) {
      const id = own(t.id);
      if (!CELL.test(id)) continue;
      // Before the inputs block, a cell's input was its data-f attribute.
      const c = { input: id in inputs ? inputs[id] : t.hasAttribute('data-f') ? t.getAttribute('data-f') : shown(t) };
      for (const [a, k] of ATTRS) if (t.hasAttribute(a)) c[k] = t.getAttribute(a);
      if (c.bg !== undefined) c.bg = COLOR.test(c.bg.toLowerCase()) ? c.bg.toLowerCase() : undefined;
      if (c.border !== undefined) c.border = sides(c.border);
      if (c.keep !== undefined) c.keep = c.keep === 'next' && where(id).c === 0 ? 'next' : undefined;
      if (c.heads !== undefined) c.heads = c.heads === 'on' && where(id).c === 0 ? 'on' : undefined;
      s.cells[id] = c;
    }
    for (const [id, input] of Object.entries(inputs)) if (!s.cells[id] && input) s.cells[id] = { input };
    return s;
  }

  // What a cell shows: its text, with a line break before each <tspan>, since each line after the
  // first is a <tspan> (cellLine).
  const shown = el => [...el.childNodes].map(n => n.nodeType === 1 ? '\n' + n.textContent : n.nodeType === 3 || n.nodeType === 4 ? n.data : '').join('');

  // ---- the inputs block -------------------------------------------------------------------------
  // What was typed into each cell whose input differs from what it shows: every formula, and a
  // constant that a number format or a leading ' changes. One line per cell, "B6 =B3 * B4", in a
  // CDATA section, so nothing needs escaping. A line break in an input continues on a line that
  // starts with a tab, and the CDATA end marker in one is split across two CDATA sections, which
  // the XML reader joins back. The reader also takes "B6=B3 * B4", with no space before = or '.

  function readInputs(text) {
    const out = {};
    let last = null;
    for (const line of text.split('\n')) {
      const m = /^([A-Z]{1,2}[1-9][0-9]{0,4})(?: |(?=[='])|$)(.*)$/.exec(line);
      if (m && CELL.test(m[1])) out[last = m[1]] = m[2];
      else if (line[0] === '\t' && last) out[last] += '\n' + line.slice(1);
      else last = null;
    }
    return out;
  }

  // name is the sheet's, in the multi-sheet form; in the one-sheet form the block has none.
  function inputsBlock(entries, name) {
    if (!entries.length) return [];
    const end = ']]' + '>';
    const line = ([id, s]) => id + ' ' + strip(s).replace(/\r\n?/g, '\n').replace(/\n/g, '\n\t').split(end).join(']]' + end + '<![CDATA[>');
    return [`<metadata class="ss-inputs"${name ? ` data-name="${name}"` : ''}><![CDATA[`, ...entries.map(line), end + '</metadata>'];
  }

  function parse(text) {
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    if (doc.getElementsByTagName('parsererror').length || doc.documentElement.localName !== 'svg') {
      throw new Error('not a well-formed SVG file');
    }
    return parseDoc(doc.documentElement);
  }

  // The value of a constant input; formulas are only ever evaluated in the sandbox.
  const constant = s => !s ? null : NUM.test(s) ? Number(s) : s[0] === "'" ? s.slice(1) : s;

  // The sheet's size and where its rows and columns are. A row fits the tallest value it shows: a
  // value takes ROW - LINE, plus its font's pitch for each line, so a row of one line at FONT is ROW
  // tall, each line break adds LINE, and a larger font adds more. Rows are never set by hand.
  // tops[r] is the top of row r: tops[0] is the column letters, and tops[rows + 1] the bottom.
  // With pg (paging), the sheet spans pg.n pages of pg.h px, the first starting at pg.y0. A row is on
  // a page when all of it but the line under it is, since that line may start the next page. When
  // the next row isn't, the last row that is grows to fill the page, so that the next row starts the
  // next page with the line above it; a page that already ends on that line, or just under it, needs
  // nothing. The last page has none after it, so nothing grows there. A row taller than a page, or a
  // first row that doesn't fit under the headings, can't start a page whole: it is cut where the page
  // ends and goes on at the top of the next, and cut lists it. A row marked to keep with the next is
  // never the last row on a page: it moves to the next page with the row below it, and a run of
  // marked rows moves with the first unmarked row after them. The mark gives way, and loose lists
  // the row, when moving would leave the page with no rows, or when the rows kept together don't fit
  // on one page. When the rows fill the last page exactly, the line under the last row would start a
  // page that isn't there, so the last row gives up a pixel and its line shows at the bottom of the
  // last page. Nothing of this is stored in the file.
  function extent(m, vals, pg) {
    let rows = m.rows, cols = m.widths.length;
    const tall = {};
    for (const [id, cell] of Object.entries(m.cells)) {
      const p = where(id), n = vals ? display(vals[id], cell.fmt).split('\n').length : 1, h = ROW - LINE + pitch(fontSize(cell)) * n;
      rows = Math.max(rows, p.r);
      cols = Math.max(cols, p.c + 1);
      if (h > (tall[p.r] || ROW)) tall[p.r] = h;
    }
    const widths = [];
    for (let c = 0; c < cols; c++) widths.push(m.widths[c] || WIDTH);
    const lefts = widths.map((w, c) => GUTTER + widths.slice(0, c).reduce((a, b) => a + b, 0));
    const tops = [0, ROW], cut = [], loose = [];
    for (let r = 1; r <= rows; r++) tops.push(tops[r] + (tall[r] || ROW));
    if (pg) {
      const kept = r => !!(m.cells[cellId(r, 0)] && m.cells[cellId(r, 0)].keep);
      // end is where page k ends, and the next starts; first is the first row on page k.
      for (let r = 1, k = 1, first = 1, end = pg.y0 + pg.h; r <= rows && k < pg.n;) {
        if (tops[r + 1] - 1 <= end) { r++; continue; }
        if (end - (tops[r] - 1) > 1 && (r === first || tops[r + 1] - tops[r] > pg.h)) {
          if (!cut.includes(r)) cut.push(r);
          first = r;
        } else {
          // Row r starts the next page, and so do the marked rows right above it: s is the first.
          let s = r;
          while (s > first && kept(s - 1)) s--;
          if (s < r && (s === first || tops[r + 1] - tops[s] > pg.h)) { loose.push({ r: r - 1, k, empty: s === first }); s = r; }
          const gap = end - (tops[s] - 1);
          if (gap > 1) for (let q = s; q <= rows + 1; q++) tops[q] += gap;
          r = first = s;
        }
        k++;
        end += pg.h;
      }
      if (rows && tops[rows + 1] - 1 === pg.y0 + pg.n * pg.h) tops[rows + 1]--;
    }
    return { rows, cols, widths, lefts, tops, W: GUTTER + widths.reduce((a, b) => a + b, 0), H: tops[rows + 1], cut, loose };
  }
  // A sheet's extent as its pages lay it out.
  const laidOut = (d, sh, v) => extent(sh, v, paging(d, sh));
  // How many of its pages a sheet's rows reach into, the line under the last row aside.
  const pagesUsed = (d, sh, g) => { const p = paging(d, sh); return p ? Math.max(1, Math.ceil((g.H - 1 - p.y0) / p.h)) : 1; };
  // The top of row r, and of rows past the last one at the default height.
  const topOf = (g, r) => r <= g.rows + 1 ? g.tops[r] : g.H + (r - g.rows - 1) * ROW;

  // ---- values and number formats ----------------------------------------------------------------

  // data-fmt: "0", "0.00", "#,##0", "#,##0.0", "0%", "0.0%" and so on. Anything else is general.
  function fmtNum(v, fmt) {
    const f = /^(#,##)?0(?:\.(0+))?(%?)$/.exec(fmt || '');
    if (!f) return String(Number(v.toPrecision(10)));
    const x = f[3] ? v * 100 : v;
    let s = Math.abs(x).toFixed(f[2] ? f[2].length : 0);
    if (f[1]) s = s.replace(/^\d+/, d => d.replace(/\B(?=(\d{3})+$)/g, ','));
    return (x < 0 && /[1-9]/.test(s) ? '-' : '') + s + f[3];
  }

  function display(v, fmt) {
    if (v === null || v === undefined) return '';
    if (typeof v === 'number') return fmtNum(v, fmt);
    if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
    if (typeof v === 'string') return v;
    return v.e;
  }

  // Only plain values cross from the sandbox; anything else becomes an error.
  function clean(v) {
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
    if (typeof v === 'number') return isFinite(v) ? v : { e: '#NUM' };
    if (v && typeof v.e === 'string' && /^#[A-Z0-9/!]{1,12}$/.test(v.e)) return { e: v.e };
    return { e: '#VALUE' };
  }

  // ---- moving references ------------------------------------------------------------------------
  // A reference is a name such as B3 or $B$3, and a range is two joined by _, such as B4_B8. Either
  // can follow the name of another sheet and a dot, as in Costs.B4. They are found by walking the
  // formula's tokens: strings are skipped, and so are names after a dot (properties), except a
  // reference after a sheet's name. A reference that has nowhere to go becomes REF_ERROR, which
  // shows #REF: Costs.REF_ERROR for one that named a deleted row of Costs.

  const refParts = w => { const m = REF_WORD.exec(w); return m && { d1: m[1], c: colIndex(m[2]), d2: m[3], r: +m[4] }; };
  const refName = p => p.r >= 1 && p.r <= 99999 && p.c >= 0 && p.c <= 701 ? p.d1 + colName(p.c) + p.d2 + p.r : null;
  const rangeParts = w => { const k = w.indexOf('_'), a = k > 0 && refParts(w.slice(0, k)), b = a && refParts(w.slice(k + 1)); return b ? [a, b] : null; };

  // Rows or columns inserted or deleted in the sheet named sheet: axis is 'r' (row numbers) or 'c'
  // (column indexes from 0); n > 0 inserts n before index at, n < 0 deletes -n starting at at. In
  // that sheet's own formulas, own is true and every reference moves, with or without $, as in
  // Excel; in every sheet's formulas, so does each reference to it by name, as in Costs.B4. A range
  // that loses some of its cells shrinks.
  function moveRefs(src, axis, at, n, sheet, own = true) {
    const shift = (i, end) => n > 0 ? (i >= at ? i + n : i) : i < at ? i : i >= at - n ? i + n : end === 0 ? at : end === 1 ? at - 1 : null;
    return mapNames(src, (w, q) => {
      if (q ? q !== sheet : !own) return w;
      const p = refParts(w);
      if (p) { const i = shift(p[axis]); return i === null ? 'REF_ERROR' : refName({ ...p, [axis]: i }) || 'REF_ERROR'; }
      const ab = rangeParts(w);
      if (!ab) return w;
      const [a, b] = ab, lo = a[axis] <= b[axis] ? a : b, hi = lo === a ? b : a;
      const i = shift(lo[axis], 0), j = shift(hi[axis], 1);
      const x = refName({ ...lo, [axis]: i }), y = refName({ ...hi, [axis]: j });
      if (i > j || !x || !y) return 'REF_ERROR';
      return lo === a ? x + '_' + y : y + '_' + x;
    }, sheet && namable(sheet) ? [sheet] : []);
  }

  // A formula copied dr rows down and dc columns right, as fill does: each reference moves with it,
  // except that a $ before the column letter pins the column and a $ before the row number pins
  // the row. Each end of a range moves on its own. names are the sheets that formulas can name, whose
  // references, as in Costs.B4, move the same way.
  function shiftRefs(src, dr, dc, names) {
    const move = p => refName({ ...p, r: p.d2 ? p.r : p.r + dr, c: p.d1 ? p.c : p.c + dc });
    return mapNames(src, w => {
      const p = refParts(w);
      if (p) return move(p) || 'REF_ERROR';
      const ab = rangeParts(w);
      if (!ab) return w;
      const x = move(ab[0]), y = move(ab[1]);
      return x && y ? x + '_' + y : 'REF_ERROR';
    }, names);
  }

  // A sheet renamed from one name to another, or deleted, when to is REF_ERROR: each use of its name
  // changes, so Costs.B4 becomes Budget.B4, or REF_ERROR.B4, which shows #REF.
  const renameRefs = (src, from, to) => mapNames(src, (w, q) => q || w !== from ? w : to);

  // Calls word(w, '') on each name in a formula that could be a reference, and puts back what it
  // returns. A name after a dot is a property and stays as it is, unless the name before the dot is
  // one of names, the sheets that formulas can name: then it is word(w, sheet), as for Costs.B4.
  function mapNames(src, word, names) {
    let out = '', i = 0;
    const depth = [];
    while (i < src.length) {
      const ch = src[i];
      let j = i + 1;
      if (ch === '"' || ch === "'") {
        while (j < src.length && src[j] !== ch) j += src[j] === '\\' ? 2 : 1;
        j++;
      } else if (ch === '`' || ch === '}' && depth.length && depth[depth.length - 1] === 0) {
        if (ch === '}') depth.pop();
        while (j < src.length && src[j] !== '`' && !(src[j] === '$' && src[j + 1] === '{')) j += src[j] === '\\' ? 2 : 1;
        if (src[j] === '$') { depth.push(0); j += 2; } else j++;
      } else if (ch === '{' || ch === '}') {
        if (depth.length) depth[depth.length - 1] += ch === '{' ? 1 : -1;
      } else if (/[A-Za-z_$]/.test(ch)) {
        while (j < src.length && /[\w$]/.test(src[j])) j++;
        // The name before the dot, when it isn't a property itself; a spread, ...Costs.B4_B8, is not a dot.
        const w = src.slice(i, j), prop = /(^|[^.])\.\s*$/.test(out), q = prop && /(?:^|[^\w$.]|\.\.\.)([A-Za-z][\w$]*)\s*\.\s*$/.exec(out);
        out += !prop ? word(w, '') : q && names && names.includes(q[1]) ? word(w, q[1]) : w;
        i = j;
        continue;
      } else if (/[0-9]/.test(ch)) {
        while (j < src.length && /[\w.]/.test(src[j])) j++;
      }
      out += src.slice(i, j);
      i = j;
    }
    return out;
  }

  // ---- the table --------------------------------------------------------------------------------
  // The values as shown, as a markdown table under the column letters and beside the row numbers,
  // so that the file read as text shows the sheet in two dimensions. It comes first, before the
  // inputs block and everything that draws. Only the writer uses it; the reader ignores it. A | in
  // a value is \|, a line break is <br>, and the CDATA end marker is split as in the inputs block.
  // Columns are not padded, so a changed value changes one row. The table ends at the last row and
  // column that show anything.

  function tableBlock(m, vals, name) {
    const { rows, cols } = shownSize(m, vals);
    if (!rows) return [];
    const end = ']]' + '>';
    const md = s => strip(s).replace(/\r\n?|\n/g, '<br>').replace(/\|/g, '\\|').split(end).join(']]' + end + '<![CDATA[>');
    const line = cells => '|' + cells.map(s => s ? ' ' + s + ' ' : ' ').join('|') + '|';
    const head = ['', ...Array.from({ length: cols }, (x, c) => colName(c))];
    const body = table(m, vals, false).slice(0, rows).map((row, r) => line([String(r + 1), ...row.slice(0, cols).map(md)]));
    return [`<metadata class="ss-table"${name ? ` data-name="${name}"` : ''}><![CDATA[`, line(head), '|' + head.map(() => '---').join('|') + '|', ...body, end + '</metadata>'];
  }

  // ---- object sheets ------------------------------------------------------------------------------
  // An object sheet holds one JSON value, its object, as the text of its object block, kept as it was
  // typed. Formulas read the object by its path, as Cafe.orders[0].qty, and a figure's data may name
  // it. Its one page says only that it holds JSON data. A read-only one, with data-readonly="on", is
  // shown in the editor and not edited there.

  // The object a text gives, as {value}, or {why} when it isn't JSON, or when an object in it has a key
  // twice: JSON.parse keeps the last, so the text would show a value that nothing reads. JSON.parse
  // only reads data; nothing here runs code.
  function readJson(text) {
    let value;
    try { value = JSON.parse(text); } catch (x) { return { why: x.message }; }
    // The text is JSON, so a scan of its strings and brackets finds each object's keys: a string is a
    // key when it starts an object, or follows a comma in one.
    const open = [];
    let key = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === '"') {
        let j = i + 1;
        while (text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
        if (key) {
          const k = JSON.parse(text.slice(i, j + 1)), seen = open[open.length - 1];
          if (seen.has(k)) return { why: `The key ${JSON.stringify(k)} is twice in one object` };
          seen.add(k);
          key = false;
        }
        i = j;
      } else if (c === '{') { open.push(new Set()); key = true; }
      else if (c === '[') { open.push(null); key = false; }
      else if (c === '}' || c === ']') open.pop();
      else if (c === ',') key = !!open[open.length - 1];
    }
    return { value };
  }
  // An object sheet's JSON, read once for each text it holds.
  const parsed = new WeakMap();
  const objectOf = sh => {
    let r = parsed.get(sh.object);
    if (!r || r.text !== sh.object.text) parsed.set(sh.object, r = { text: sh.object.text, ...readJson(sh.object.text) });
    return r;
  };
  // The object sheets whose JSON isn't valid, as lines for people.
  const objectErrors = d => d.sheets.filter(sh => sh.object && objectOf(sh).why).map(sh => `object sheet ${sh.name}: ${objectOf(sh).why}`);
  // The block holds the JSON as it was typed, its line ends aside, with the CDATA end marker split as
  // in the inputs block.
  function objectBlock(sh) {
    const end = ']]' + '>';
    return [`<metadata class="ss-object" data-name="${sh.name}" data-format="json"${sh.object.readonly ? ' data-readonly="on"' : ''}><![CDATA[`,
      ...strip(sh.object.text).split(end).join(']]' + end + '<![CDATA[>').split('\n'), end + '</metadata>'];
  }
  // An object sheet's page: a white background, as a chart's, and a sentence at its top left.
  function objectLines(d, sh) {
    const [x, y] = origin(d), page = d.page || defaultPage(d);
    // Its sentence, broken at spaces into lines that fit the page, each after the first a <tspan>.
    const lines = LIB.wrap(sh.name + ' holds embedded JSON data, which the file\'s formulas and figures read.', page.w - 2 * PAD).split('\n');
    let s = `<text x="${x + PAD}" y="${y + BASELINE}">${escText(lines[0])}`;
    for (const l of lines.slice(1)) s += `<tspan x="${x + PAD}" dy="${LINE}">${escText(l)}</tspan>`;
    return [`<rect class="ss-bg" x="${x}" y="${y}" width="${page.w}" height="${page.h}"/>`, s + '</text>'];
  }

  // ---- the canonical file -----------------------------------------------------------------------
  // Every column is a nested <svg> whose x and width are the only things that depend on column
  // widths, so widening a column changes one line per column to its right, plus the one path that
  // draws the grid, and no cell. A cell holds only its row's y; its x is 4, 50% or 100% of its
  // column. A cell's background and borders are drawn from its data-bg and data-border on the
  // cell's own line. The grid is drawn before any cell, so text that spills over stays on top; text
  // that would run into a cell that isn't empty is cut off there by a clip on its line (cutOff).
  // Each line of a value after the first is a <tspan> placed a pitch lower, at the cell's x; SVG text
  // has no line break of its own (browsers draw &#10; as a space, or not at all). A blank line is an
  // empty <tspan/>, whose dy would do nothing, so the next line's dy covers it. A reader takes a
  // line break before each <tspan>. A row taller than ROW moves every row below it.
  // Without headings, the picture starts 1 px above and left of A1, where the lines under the
  // letters and beside the numbers frame the table; the letters and numbers stay in the file, out
  // of view, so that turning headings on or off changes only the root line and the shapes around it.

  // Every file puts each sheet in an <svg class="ss-sheet"> as tall as its pages, which cuts off
  // whatever runs past the last one, and stacks the sheets down the file. Each page has a <view>
  // that frames it: the first page's is named after the sheet, and page k's after the sheet and k, as
  // in Costs.2. The root frames the first page of the first sheet, so the plain file shows it,
  // "file.sheet.svg#Costs" shows sheet Costs, and "#Costs.2" its second page. Every view is the
  // root's size: Safari gives every image of a file the root's shape, so views of other sizes come out
  // at the wrong scale. A document with no page set and one sheet named Sheet1 (multi) has one page,
  // the size of its sheet, and no data-page. vals holds the values of each sheet in turn.
  // Lines 3 to 6 are the guide for agents: the guide on line 4, as the file carried it, and on line 5
  // the map, which says where each block's text is (the guide). A file without the guide is refused,
  // since the engine doesn't carry it: upgrade puts it in.

  function serialize(d, vals, engineLine) {
    if (!d.guide) throw new Error('the file has no guide for agents, on its line 4; run node sheet.mjs upgrade on it');
    const heads = !!d.headings, grid = d.grid !== false, [x0, y0] = origin(d), out = ['<?xml version="1.0" encoding="UTF-8"?>'];
    const flags = `${heads ? ' data-headings="on"' : ''}${grid ? '' : ' data-grid="off"'}`;
    const cdata = s => s.split(']]' + '>').join(']]]]' + '><![CDATA[>'), map = { end: 0 };
    // How many lines out holds so far, which is the number of its last line.
    let counted = 0, lines = 0;
    const lineNo = () => { for (; counted < out.length; counted++) lines += out[counted].split('\n').length; return lines; };
    // Push a block, and give the lines of its text, if it has any.
    const block = b => { const at = lineNo(); out.push(...b); return b.length ? [at + 2, lineNo() - 1] : null; };
    const page = pageFor(d) || (g => ({ w: g.W - x0, h: g.H - y0 }))(laidOut(d, d.sheets[0], vals[0])), at = [];
    out.push(`<svg xmlns="${NS}" data-sheet="svg-sheet/${VERSION}"${pageFor(d) ? ` data-page="${page.w}x${page.h}"` : ''}${flags} width="${page.w}" height="${page.h}" viewBox="${x0} ${y0} ${page.w} ${page.h}">`);
    out.push('<metadata class="ss-guide"><![CDATA[', cdata(d.guide), '', ']]' + '></metadata>');
    if (d.title) out.push(`<title>${escText(d.title)}</title>`);
    if (d.desc) out.push(`<desc>${escText(d.desc)}</desc>`);
    d.sheets.forEach((sh, i) => {
      if (sh.figure) return;
      const v = vals[i], m = map[sh.name] = {};
      if (sh.object) { m['ss-object'] = block(objectBlock(sh)); return; }
      if (sh.chart) { m['ss-chart'] = block(chartBlock(sh)); return; }
      const t = block(tableBlock(sh, v, sh.name));
      if (t) m['ss-table'] = t;
      m.pages = pageRows(d, sh, v);
      const n = block(inputsBlock(sortedIds(sh).map(id => [id, sh.cells[id].input]).filter(([id, t]) => t !== display(v[id], sh.cells[id].fmt)), sh.name));
      if (n) m['ss-inputs'] = n;
    });
    if (d.builder) map['ss-builder'] = block([`<metadata class="ss-builder"${d.reads ? ` data-reads="${d.reads}"` : ''}><![CDATA[`, ...cdata(d.builder).split('\n'), ']]' + '></metadata>']);
    map.end = lineNo();
    out.push(`<style class="ss-base">${BASE_CSS}</style>`);
    if (d.css) out.push('<style class="ss-user">', ...escText(d.css).split('&#10;'), '</style>');
    // Each sheet takes y0 above its first page and then its pages, so that its own drawing starts at 0.
    d.sheets.reduce((y, sh) => { at.push(y); return y + y0 + pagesOf(sh) * page.h; }, 0);
    d.sheets.forEach((sh, i) => { for (let k = 1; k <= pagesOf(sh); k++) out.push(`<view id="${sh.name}${k > 1 ? '.' + k : ''}" viewBox="${x0} ${at[i] + y0 + (k - 1) * page.h} ${page.w} ${page.h}"/>`); });
    // A page that uses a diverged sheet's changed cells names those sheets in data-uses-diverged. A
    // figure's drawing is its <svg class="ss-fig">, which starts on the second line of the figure's.
    d.sheets.forEach((sh, i) => {
      const n = pagesOf(sh), uses = sh.uses && sh.uses.length ? ' data-uses-diverged="' + sh.uses.join(' ') + '"' : '';
      const kind = sh.figure ? ` data-figure="${sh.figure.w}x${sh.figure.h}"` : sh.chart ? ` data-chart="${esc(sh.chart.type)}"` : sh.object ? ' data-object="json"' : ` data-rows="${laidOut(d, sh, vals[i]).rows}"`;
      out.push(`<svg class="ss-sheet" data-name="${sh.name}"${kind}${n > 1 ? ` data-pages="${n}"` : ''}${sh.built ? ` data-built="${sh.built}"` : ''}${uses}${at[i] ? ` y="${at[i]}"` : ''} width="${x0 + page.w}" height="${y0 + n * page.h}">`);
      if (sh.figure) { const f = block(figureLines(d, sh)); map[sh.name] = { figure: [f[0], f[1] + 1] }; }
      else out.push(...(sh.object ? objectLines(d, sh) : sh.chart ? drawChart(d, vals, i, sh.name + '.') : drawSheet(d, sh, vals[i], sh.name + '.', true)));
      if (sh.built === 'diverged' || uses) for (let k = 0; k < n; k++) out.push(driftNotice(x0 + page.w, y0 + k * page.h, sh.built === 'diverged' ? DRIFT : USES));
      out.push('</svg>');
    });
    out[4] = JSON.stringify(map);
    if (engineLine) out.push(engineLine);
    out.push('</svg>', '');
    return out.join('\n');
  }
  // One sheet as the editor draws it: at the root, with ids that have no sheet's name, and no blocks.
  function soleSheet(d, sh, v) {
    const [x0, y0] = origin(d), g = laidOut(d, sh, v), w = g.W - x0, h = g.H - y0, out = [];
    out.push(`<svg xmlns="${NS}" data-rows="${g.rows}" width="${w}" height="${h}" viewBox="${x0} ${y0} ${w} ${h}">`);
    if (d.title) out.push(`<title>${escText(d.title)}</title>`);
    if (d.desc) out.push(`<desc>${escText(d.desc)}</desc>`);
    out.push(`<style class="ss-base">${BASE_CSS}</style>`);
    if (d.css) out.push('<style class="ss-user">', ...escText(d.css).split('&#10;'), '</style>');
    out.push(...drawSheet(d, sh, v, '', false), '</svg>');
    return out.join('\n');
  }
  // The rows on each page of sheet sh, as the map gives them: [first, last], then the row of column
  // heads that the page repeats, if one does. That is the nearest row above the page that is marked
  // as column heads, or row 1 in a sheet with no such mark, when the row shows something. The first
  // page has none, and neither has a page that starts a table of its own: one whose first rows lead to
  // a row marked as column heads through rows kept with the next, or rows that show nothing. A row is
  // on the page its top is on, and a page that no row reaches is [].
  function pageRows(d, sh, v) {
    const g = laidOut(d, sh, v), pg = paging(d, sh), n = pg ? pg.n : 1, on = Array.from({ length: n }, () => []);
    for (let r = 1; r <= g.rows; r++) { const k = pg ? Math.floor((g.tops[r] - pg.y0) / pg.h) : 0; if (k < n) on[k].push(r); }
    const mark = (r, k) => !!(sh.cells[cellId(r, 0)] && sh.cells[cellId(r, 0)][k]);
    const shows = r => { for (let c = 0; c < g.cols; c++) { const cell = sh.cells[cellId(r, c)]; if (cell && strip(display(v[cellId(r, c)], cell.fmt)).trim()) return true; } return false; };
    const marked = Object.keys(sh.cells).some(id => sh.cells[id].heads);
    const headsFor = (rows, k) => {
      if (!k || !rows.length) return 0;
      for (const r of rows) { if (mark(r, 'heads')) return 0; if (!mark(r, 'keep') && shows(r)) break; }
      if (!marked) return shows(1) ? 1 : 0;
      for (let r = rows[0] - 1; r >= 1; r--) if (mark(r, 'heads')) return shows(r) ? r : 0;
      return 0;
    };
    return on.map((rows, k) => { const h = headsFor(rows, k); return rows.length ? [rows[0], rows[rows.length - 1], ...(h ? [h] : [])] : []; });
  }
  // A sheet's cells, column by column, as they are written.
  const sortedIds = sh => Object.keys(sh.cells).sort((a, b) => { const p = where(a), q = where(b); return p.c - q.c || p.r - q.r; });

  // The shapes and cells of one sheet. prefix starts every id, in the multi-sheet form. On a page,
  // the background and the heading bands cover only the part of the page the sheet uses, and the
  // rest of the page is transparent. The column letters are drawn once, above the first page.
  function drawSheet(d, sh, v, prefix, paged) {
    const g = laidOut(d, sh, v), out = [], heads = !!d.headings, grid = d.grid !== false, [x0, y0] = origin(d), ids = sortedIds(sh);
    if (paged) out.push(`<rect class="ss-bg" x="${x0}" y="${y0}" width="${g.W - x0}" height="${g.H - y0}"/>`);
    else out.push(`<rect class="ss-bg"${heads ? '' : ` x="${x0}" y="${y0}"`} width="100%" height="100%"/>`);
    if (heads) {
      out.push(`<rect class="ss-head" width="${paged ? g.W : '100%'}" height="${ROW}"/>`, `<rect class="ss-head" width="${GUTTER}" height="${paged ? g.H : '100%'}"/>`);
    }
    if (grid) {
      // One path: the line under each row, then the line right of the row numbers and of each column.
      // A column's line leaves out each row whose text runs over it (spills).
      const across = g.tops.slice(1).map(y => 'M0 ' + (y - 0.5) + 'H' + g.W), over = spills(sh, g, v, d.css);
      const down = [GUTTER, ...g.lefts.map((x, c) => x + g.widths[c])].map((x, j) => {
        let s = '', y = 0;
        for (const r of j ? over.get(j - 1) || [] : []) {
          if (g.tops[r] - y > 1) s += 'M' + (x - 0.5) + ' ' + y + 'V' + g.tops[r];
          y = g.tops[r + 1] - 1;
        }
        return s + 'M' + (x - 0.5) + ' ' + y + 'V' + g.H;
      });
      out.push(`<path class="ss-line" d="${across.join('') + down.join('')}"/>`);
    }
    out.push(`<svg class="ss-gutter" width="${GUTTER}">`);
    for (let r = 1; r <= g.rows; r++) out.push(`<text class="ss-hd" x="50%" y="${g.tops[r] + BASELINE}">${r}</text>`);
    out.push('</svg>');
    let i = 0;
    for (let c = 0; c < g.cols; c++) {
      out.push(`<svg class="ss-col" id="${prefix}col-${colName(c)}" x="${g.lefts[c]}" width="${g.widths[c]}">`);
      out.push(`<text class="ss-hd" x="50%" y="${BASELINE}">${colName(c)}</text>`);
      for (; i < ids.length && where(ids[i]).c === c; i++) {
        const r = where(ids[i]).r;
        out.push(cellLine(prefix + ids[i], sh.cells[ids[i]], v[ids[i]], g.tops[r], g.tops[r + 1] - g.tops[r], room(sh, g, r, c)));
      }
      out.push('</svg>');
    }
    return out;
  }
  // What the pictures cut off or leave out: a sheet wider than its page, or whose rows run past its
  // last page (the line under the last row aside, which may start a next page); a page that the rows
  // don't reach; a row that a page break cuts; and a row kept with the next that a break falls after.
  // And a figure larger than its page, or one with controls beside other sheets: its controls work
  // only where the file is opened as a page of its own, which shows the first sheet.
  function overflows(d, vals) {
    const [x0, y0] = origin(d), page = pageFor(d), out = [];
    if (!page) return [];
    d.sheets.forEach((sh, i) => {
      const f = sh.figure;
      if (f && (f.w > page.w || f.h > page.h)) out.push(`figure ${sh.name} is larger than its ${page.w} x ${page.h} page, so its picture is cut off`);
      if (f && f.controls && d.sheets.length > 1) out.push(`figure ${sh.name} has controls, which work only in a file of that figure alone`);
      if (cellless(sh)) return;
      const g = laidOut(d, sh, vals[i]), n = pagesOf(sh), used = pagesUsed(d, sh, g);
      if (g.W - x0 > page.w || g.H - 1 - y0 > n * page.h) out.push(`sheet ${sh.name} is larger than its ${n > 1 ? n + ' pages of ' : ''}${page.w} x ${page.h}${n > 1 ? '' : ' page'}, so its picture is cut off`);
      if (used < n) out.push(`sheet ${sh.name} has ${n} pages, but its rows end on page ${used}, so ${n - used > 1 ? 'pages ' + (used + 1) + ' to ' + n + ' are' : 'page ' + n + ' is'} empty`);
      for (const r of g.cut) out.push(`row ${r} of sheet ${sh.name} doesn't fit on a page, so a page break cuts it`);
      for (const x of g.loose) out.push(`row ${x.r} of sheet ${sh.name} is kept with the next row, but ${x.empty ? 'moving it would leave page ' + x.k + ' with no rows' : 'the rows kept together don\'t fit on one page'}, so a page break falls after it`);
    });
    return out;
  }
  // The sheets of a document with several whose names no formula can use.
  const unnamable = d => multi(d) ? d.sheets.filter(sh => !sh.figure && !namable(sh.name)).map(sh => `no formula can name sheet ${sh.name}, since ${nameRule(sh.name)}`) : [];

  // A regular border is 1 px wide, on the grid line. A heavy one is 2 px: the grid line and the
  // pixel before it, above it or left of it, so that it is the same line whichever of the two cells
  // beside it draws it. The cells after it, which are drawn later, keep their fills clear of it.
  const BORDER = {
    t: (y, h) => `<line class="ss-bd" x1="-1" x2="100%" y1="${y - 0.5}" y2="${y - 0.5}"/>`,
    r: (y, h) => `<line class="ss-bd" x1="100%" x2="100%" y1="${y - 1}" y2="${y + h}" transform="translate(-0.5)"/>`,
    b: (y, h) => `<line class="ss-bd" x1="-1" x2="100%" y1="${y + h - 0.5}" y2="${y + h - 0.5}"/>`,
    l: (y, h) => `<line class="ss-bd" x1="-0.5" x2="-0.5" y1="${y - 1}" y2="${y + h}"/>`,
    T: (y, h) => `<line class="ss-bd ss-hv" x1="-2" x2="100%" y1="${y - 1}" y2="${y - 1}"/>`,
    R: (y, h) => `<line class="ss-bd ss-hv" x1="100%" x2="100%" y1="${y - 2}" y2="${y + h}" transform="translate(-1)"/>`,
    B: (y, h) => `<line class="ss-bd ss-hv" x1="-2" x2="100%" y1="${y + h - 1}" y2="${y + h - 1}"/>`,
    L: (y, h) => `<line class="ss-bd ss-hv" x1="-1" x2="-1" y1="${y - 2}" y2="${y + h}"/>`,
  };

  // How far text in row r, column c may run past its own column before it reaches a cell that isn't
  // empty: [left, right], each the width of the empty cells in between, or null when no cell on that
  // side has an input. A cell with an input stops text even when its value shows nothing, as in Excel.
  function room(m, g, r, c) {
    return [-1, 1].map(dir => {
      let w = 0;
      for (let k = c + dir; k >= 0 && k < g.cols; k += dir) {
        const n = m.cells[cellId(r, k)];
        if (n && n.input) return w;
        w += g.widths[k];
      }
      return null;
    });
  }

  // For each column's line, the rows, in order, whose text runs over it into an empty cell, as far as
  // the text's width and its clip (cutOff) let it: Map from the column to the rows. The line at the
  // right of the last column is the sheet's edge, and stays.
  function spills(sh, g, v, css) {
    const out = new Map();
    for (const id of sortedIds(sh)) {
      const val = v[id], c = sh.cells[id], { r, c: col } = where(id);
      if (typeof val !== 'string' || !val || r > g.rows || col >= g.cols) continue;
      const align = c.align || 'l', w = LIB.textWidth(display(val, c.fmt), fontFor(css, c)), [left, right] = room(sh, g, r, col);
      const x0 = g.lefts[col], x1 = x0 + g.widths[col];
      const d = align === 'r' ? left : align === 'c' ? (left === null ? right : right === null ? left : Math.min(left, right)) : right;
      const a = Math.max(align === 'r' ? x1 - PAD - w : align === 'c' ? (x0 + x1 - w) / 2 : x0 + PAD, align === 'l' || d === null ? -Infinity : x0 - d);
      const b = Math.min(align === 'r' ? x1 : align === 'c' ? (x0 + x1 + w) / 2 : x0 + PAD + w, align === 'r' || d === null ? Infinity : x1 + d);
      for (let k = 0; k < g.cols - 1; k++) {
        const x = g.lefts[k] + g.widths[k];
        if (x > a && x < b) out.set(k, [...(out.get(k) || []), r]);
      }
    }
    for (const [k, rows] of out) out.set(k, [...new Set(rows)].sort((p, q) => p - q));
    return out;
  }

  // The clip that cuts a cell's text off where it would run into a cell that isn't empty, or ''.
  // Text runs right when aligned left, left when aligned right, and both ways when centred; centred
  // text is cut as far out on both sides as the nearer such cell allows. The clip is the cell's own
  // column, as 100%, and the empty cells the text may cross, in px, so the line changes when one of
  // those is widened but not when its own column is. Only text is cut: a number cut off would look
  // like another number.
  function cutOff(id, v, align, y, h, space) {
    if (typeof v !== 'string' || !v) return '';
    const [left, right] = space;
    const d = align === 'r' ? left : align === 'c' ? (left === null ? right : right === null ? left : Math.min(left, right)) : right;
    if (d === null) return '';
    const part = (x, w) => '<rect' + (x ? ' x="' + x + '"' : '') + ` y="${y}" width="${w}" height="${h}"/>`;
    const toLeft = d && (align === 'r' || align === 'c'), toRight = d && align !== 'r';
    return `<clipPath id="clip-${id}">` + (toLeft ? part(-d, d) : '') + part(0, '100%') + (toRight ? part('100%', d) : '') + '</clipPath>';
  }

  // A cell's line: y is the top of its row and h the row's height; space is what room() gives.
  function cellLine(id, c, v, y, h, space) {
    const text = display(v, c.fmt), f = fontSize(c);
    const align = c.align || (typeof v === 'number' ? 'r' : v && typeof v === 'object' || typeof v === 'boolean' ? 'c' : 'l');
    const x = align === 'r' ? ` x="100%" dx="-${PAD}"` : align === 'c' ? ' x="50%"' : ` x="${PAD}"`;
    const clip = cutOff(id, v, align, y, h, space);
    let s = c.bg ? `<rect y="${y}" width="100%" height="${h}" fill="${c.bg}"/>` : '';
    for (const k of c.border || '') s += BORDER[k](y, h);
    s += clip + `<text id="${id}"${x} y="${y + baseline(f)}"`;
    if (align === 'r') s += ' text-anchor="end"';
    if (align === 'c') s += ' text-anchor="middle"';
    if (clip) s += ` clip-path="url(#clip-${id})"`;
    for (const [a, k] of ATTRS) if (c[k] !== undefined) s += ` ${a}="${esc(c[k])}"`;
    const lines = text.split('\n');
    let down = 0;
    s += '>' + escText(lines[0]);
    for (const line of lines.slice(1)) {
      down += pitch(f);
      if (!line) { s += '<tspan/>'; continue; }
      s += `<tspan${x} dy="${down}">${escText(line)}</tspan>`;
      down = 0;
    }
    return s + '</text>';
  }

  // A grid of display values, or of inputs, for the command line's show.
  function table(m, vals, inputs) {
    const g = extent(m), rows = [];
    for (let r = 1; r <= g.rows; r++) {
      const row = [];
      for (let c = 0; c < g.cols; c++) {
        const id = cellId(r, c), cell = m.cells[id];
        row.push(!cell ? '' : inputs ? cell.input : display(vals[id], cell.fmt));
      }
      rows.push(row);
    }
    return rows;
  }

  // How far the sheet shows anything: the last row and column with a value shown.
  function shownSize(m, vals) {
    let rows = 0, cols = 0;
    for (const [id, c] of Object.entries(m.cells)) {
      if (display(vals[id], c.fmt) === '') continue;
      const p = where(id);
      rows = Math.max(rows, p.r);
      cols = Math.max(cols, p.c + 1);
    }
    return { rows, cols };
  }

  // The sheet as comma-separated values, as shown, up to the last cell that shows anything.
  function csv(m, vals) {
    const { rows, cols } = shownSize(m, vals);
    return csvOf(table(m, vals, false).slice(0, rows).map(row => row.slice(0, cols)));
  }
  const csvOf = rows => rows.map(row => row.map(s => /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s).join(',') + '\r\n').join('');

  // ---- charts -------------------------------------------------------------------------------------
  // A chart sheet draws a chart of a range on another sheet, from the values its formulas give. Its
  // settings are lines of text in its chart block, as "type line", which a tool can write by hand.
  // A chart is drawn from numbers alone, never by measuring text, so every browser writes the same
  // file: a label's width is estimated from its characters, and only +, -, * and /, whose results
  // are the same in every browser, place anything.

  const CHART_KEYS = ['type', 'data', 'series', 'labels', 'title', 'x-title', 'y-title', 'y-from', 'y-to', 'x-from', 'x-to', 'lines', 'legend'];
  // The values a setting takes; title, x-title and y-title take any text, and the ends of an axis a number.
  const CHART_VALUES = { type: ['column', 'line', 'scatter'], series: ['columns', 'rows'], labels: ['row column', 'row', 'column', 'none'], lines: ['on', 'off'], legend: ['off', 'right', 'bottom'] };
  const okSetting = (k, v) => !!v && (CHART_VALUES[k] ? CHART_VALUES[k].includes(v) : /-(from|to)$/.test(k) ? NUM.test(v) : true);
  // "column row" reads as "row column"; "none" says that neither is labels.
  const labelsOf = v => v === 'none' ? v : ['row', 'column'].filter(k => v.split(/\s+/).includes(k)).join(' ');
  function readChart(text) {
    const c = {};
    for (const line of text.split('\n')) {
      const m = /^\s*([a-z-]+)\s+(.*?)\s*$/.exec(line);
      if (!m || !CHART_KEYS.includes(m[1]) || c[m[1]] !== undefined) continue;
      const v = m[1] === 'labels' ? labelsOf(m[2]) : m[2];
      if (okSetting(m[1], v)) c[m[1]] = v;
    }
    return c;
  }
  // The settings in the order of CHART_KEYS, leaving out lines off.
  function chartBlock(sh) {
    const c = sh.chart, end = ']]' + '>';
    const line = k => k + ' ' + strip(c[k]).replace(/\s+/g, ' ').trim().split(end).join(']]' + end + '<![CDATA[>');
    return [`<metadata class="ss-chart" data-name="${sh.name}"><![CDATA[`, ...CHART_KEYS.filter(k => c[k] && !(k === 'lines' && c[k] === 'off')).map(line), end + '</metadata>'];
  }

  // The sheet and the block a chart's data names, as {j, r0, r1, c0, c1}, or {why} when it names none.
  function chartRange(d, data) {
    const m = /^([A-Za-z_$][\w$]*)\.([\w$]+)$/.exec(data || ''), not = { why: `${data} is not a range on another sheet` };
    if (!data) return { why: 'the chart has no data' };
    if (!m) return not;
    if (m[1] === 'REF_ERROR') return { why: 'the sheet of its data was deleted' };
    const j = d.sheets.findIndex(sh => sh.name === m[1]);
    if (j < 0) return { why: `no sheet is named ${m[1]}` };
    if (cellless(d.sheets[j]) || !namable(m[1])) return { why: `sheet ${m[1]} ${d.sheets[j].chart ? 'is a chart' : d.sheets[j].figure ? 'is a figure' : d.sheets[j].object ? 'is an object sheet' : 'can\'t be named in a formula'}` };
    if (m[2] === 'REF_ERROR') return { why: 'rows or columns of its data were deleted' };
    const p = refParts(m[2]), ab = rangeParts(m[2]) || p && [p, p];
    if (!ab) return not;
    const g = { j, r0: Math.min(ab[0].r, ab[1].r), r1: Math.max(ab[0].r, ab[1].r), c0: Math.min(ab[0].c, ab[1].c), c1: Math.max(ab[0].c, ab[1].c) };
    return (g.r1 - g.r0 + 1) * (g.c1 - g.c0 + 1) > 100000 ? { why: 'its data is more than 100,000 cells' } : g;
  }
  // What Insert > Chart works out from the data, as Excel does: the series run down the columns if
  // the range has more rows than columns; the first row and column are labels when they hold text and
  // no number, or when the corner cell is empty, and in a scatter chart the first column, or row,
  // across the series always holds the x values; and a legend shows two or more series.
  function guess(d, vals, data, type) {
    const g = chartRange(d, data);
    if (g.why) return {};
    const v = vals[g.j] || {}, at = (r, c) => v[cellId(r, c)], rows = g.r1 - g.r0 + 1, cols = g.c1 - g.c0 + 1;
    const corner = [null, undefined, ''].includes(at(g.r0, g.c0)), list = (n, f) => Array.from({ length: n }, (x, k) => f(k));
    const texty = xs => xs.some(x => typeof x === 'string' && x !== '') && !xs.some(x => typeof x === 'number');
    let row = rows > 1 && (corner && cols > 1 || texty(cols > 1 ? list(cols - 1, k => at(g.r0, g.c0 + 1 + k)) : [at(g.r0, g.c0)]));
    let col = cols > 1 && (corner && rows > 1 || texty(rows > 1 ? list(rows - 1, k => at(g.r0 + 1 + k, g.c0)) : [at(g.r0, g.c0)]));
    const series = rows > cols ? 'columns' : 'rows', xs = type === 'scatter';
    if (xs && series === 'columns' && cols > 1) col = true;
    if (xs && series === 'rows' && rows > 1) row = true;
    const n = series === 'columns' ? cols - (col ? 1 : 0) : rows - (row ? 1 : 0);
    return { series, labels: [row && 'row', col && 'column'].filter(Boolean).join(' ') || 'none', legend: n > 1 ? 'right' : 'off' };
  }
  // A chart's block may leave out everything but its data, as a tool may write it: the type is then
  // column, and the rest is what Insert > Chart would work out, filled in once and written.
  function settle(d, vals) {
    for (const sh of d.sheets) {
      if (!sh.chart) continue;
      const c = sh.chart;
      if (!c.type) c.type = 'column';
      const g = guess(d, vals, c.data, c.type);
      for (const k of ['series', 'labels', 'legend']) if (!c[k] && g[k]) c[k] = g[k];
    }
  }
  // What a chart plots: each series' name and values, the categories, or the x values of a scatter
  // chart, and the number formats of the first value and the first x value. A value that isn't a
  // number is null, which draws nothing: a gap.
  function chartData(d, vals, c) {
    const g = chartRange(d, c.data);
    if (g.why) return g;
    const sh = d.sheets[g.j], v = vals[g.j] || {}, down = c.series !== 'rows', lab = (c.labels || 'none').split(' ');
    const names = lab.includes(down ? 'row' : 'column'), cats = lab.includes(down ? 'column' : 'row');
    // Point p of series s, counted from the corner of the range, labels included.
    const id = (p, s) => down ? cellId(g.r0 + p, g.c0 + s) : cellId(g.r0 + s, g.c0 + p);
    const val = (p, s) => v[id(p, s)] === undefined ? null : v[id(p, s)];
    const shown = (p, s) => { const x = sh.cells[id(p, s)]; return x ? display(val(p, s), x.fmt).replace(/\n/g, ' ') : ''; };
    const fmtOf = (p, s) => (sh.cells[id(p, s)] || {}).fmt, num = x => typeof x === 'number' && isFinite(x) ? x : null;
    const P = down ? g.r1 - g.r0 + 1 : g.c1 - g.c0 + 1, S = down ? g.c1 - g.c0 + 1 : g.r1 - g.r0 + 1, p0 = names ? 1 : 0, s0 = cats ? 1 : 0;
    const pts = Array.from({ length: Math.max(P - p0, 0) }, (x, k) => p0 + k);
    const series = Array.from({ length: Math.max(S - s0, 0) }, (x, k) => s0 + k)
      .map((s, k) => ({ name: names && shown(0, s) || `Series ${k + 1}`, ys: pts.map(p => num(val(p, s))) }));
    return { series, cats: pts.map((p, k) => cats ? shown(p, 0) : String(k + 1)), xs: pts.map((p, k) => cats ? num(val(p, 0)) : k + 1),
      head: names && cats ? shown(0, 0) : '', fmt: fmtOf(p0, s0), xfmt: cats ? fmtOf(p0, 0) : undefined };
  }
  // A chart sheet for show and csv: its settings, one a line, or what it plots as a grid.
  function chartGrid(d, vals, i, inputs) {
    const sh = d.sheets[i], c = sh.chart;
    if (inputs) return chartBlock(sh).slice(1, -1).map(l => [l]);
    const g = chartData(d, vals, c), f = (y, fmt) => y === null ? '' : display(y, fmt);
    if (g.why) return [['#REF: ' + g.why]];
    return [[g.head, ...g.series.map(s => s.name)], ...g.cats.map((cat, k) => [c.type === 'scatter' ? f(g.xs[k], g.xfmt) : cat, ...g.series.map(s => f(s.ys[k], g.fmt))])];
  }
  // The charts' errors, as [name, '#REF'], and their warnings.
  const chartErrors = (d, vals) => d.sheets.filter(sh => sh.chart && chartData(d, vals, sh.chart).why).map(sh => [sh.name, '#REF']);
  const chartWarnings = (d, vals) => d.sheets.filter(sh => sh.chart && (chartData(d, vals, sh.chart).series || []).length > PALETTE.length)
    .map(sh => `chart ${sh.name} draws only its first ${PALETTE.length} series, one for each of its colours`);

  const CW = 0.6, rd = v => Math.round(v * 10) / 10, tw = (s, f) => String(s).length * f * CW;
  // The round step nearest x: 1, 2 or 5 times a power of 10, found by multiplying and dividing.
  function niceStep(x) {
    let p = 1;
    while (p * 10 <= x) p *= 10;
    while (p > x) p /= 10;
    const f = x / p;
    return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p;
  }
  // The number format of an axis's ticks: the data's, as 0%, #,##0 or 0.00, but with as many decimals
  // as the step needs, so a step of 20 shows 20 where the data shows 20.0. A general format stays.
  function tickFmt(fmt, step) {
    const f = /^(#,##)?0(?:\.0+)?(%?)$/.exec(fmt || '');
    if (!f) return fmt;
    let x = f[2] ? step * 100 : step, n = 0;
    while (n < 6 && Math.abs(Math.round(x) - x) > 1e-9 * Math.max(1, Math.abs(x))) { x *= 10; n++; }
    return (f[1] || '') + '0' + (n ? '.' + '0'.repeat(n) : '') + f[2];
  }
  // An axis over the values in about n steps, {lo, hi, ticks}. Its ends are on whole steps unless
  // from or to sets them, and with zero it runs through 0.
  function scale(xs, n, from, to, zero) {
    if (from !== null && to !== null && !(to > from)) from = to = null;
    let lo = xs.length ? xs.reduce((a, b) => Math.min(a, b)) : 0, hi = xs.length ? xs.reduce((a, b) => Math.max(a, b)) : 1;
    if (zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
    if (from !== null) { lo = from; if (!(hi > lo)) hi = lo + (Math.abs(lo) || 1); }
    if (to !== null) { hi = to; if (!(hi > lo)) lo = hi - (Math.abs(hi) || 1); }
    if (!(hi > lo)) { const w = Math.abs(lo) || 1; lo -= w / 2; hi += w / 2; }
    const step = niceStep((hi - lo) / n), a = from !== null ? lo : Math.floor(lo / step) * step, b = to !== null ? hi : Math.ceil(hi / step) * step, ticks = [];
    for (let k = Math.ceil(a / step - 1e-9); k * step <= b + step * 1e-9; k++) ticks.push(k * step);
    return { lo: a, hi: b, ticks, step };
  }

  // The lines that draw chart sheet i on its pages: the title, the grid, the axes' labels, the
  // series in a clip around the plot, and the legend. On a small page the axis titles, the legend
  // and the title are left out, in that order, until the plot is at least 60 x 40 px.
  function drawChart(d, vals, i, prefix) {
    const c = d.sheets[i].chart, [X, Y] = origin(d), page = d.page || defaultPage(d), W = page.w, H = page.h * pagesOf(d.sheets[i]), M = 12, out = [];
    const text = (x, y, s, cls, anchor) => `<text class="${cls || 'ss-ct'}" x="${rd(x)}" y="${rd(y)}"${anchor ? ` text-anchor="${anchor}"` : ''}>${escText(s)}</text>`;
    const g = chartData(d, vals, c), type = c.type || 'column', scatter = type === 'scatter', end = k => c[k] ? Number(c[k]) : null;
    out.push(`<rect class="ss-bg" x="${X}" y="${Y}" width="${W}" height="${H}"/>`);
    if (c.title) out.push(text(X + W / 2, Y + M + 14, c.title, 'ss-cti', 'middle'));
    if (g.why) return [...out, text(X + W / 2, Y + H / 2, '#REF: ' + g.why, '', 'middle')];
    const series = g.series.slice(0, PALETTE.length), n = g.cats.length, entry = j => 16 + tw(series[j].name, 11);
    const ys = [].concat(...series.map(s => s.ys.filter((y, k) => y !== null && (!scatter || g.xs[k] !== null))));
    const place = o => {
      const top = Y + M + (o.title ? 24 : 0), rows = [];
      // A legend on the right is a column of entries; at the bottom, rows of them across the page.
      const lw = o.legend && c.legend === 'right' ? 16 + Math.max(...series.map((s, j) => entry(j))) : 0;
      if (o.legend && c.legend === 'bottom') {
        let x = 0;
        series.forEach((s, j) => { if (!rows.length || x && x + entry(j) > W - 2 * M) { rows.push([]); x = 0; } rows[rows.length - 1].push([j, x]); x += entry(j) + 16; });
      }
      const bottom = Y + H - M - (o.xt ? 18 : 0) - (rows.length ? rows.length * 18 + 6 : 0) - 18;
      const yAxis = scale(ys, Math.max(2, Math.floor((bottom - top) / 40)), end('y-from'), end('y-to'), type === 'column');
      const left = X + M + (o.yt ? 18 : 0) + 8 + Math.max(0, ...yAxis.ticks.map(t => tw(display(t, tickFmt(g.fmt, yAxis.step)), 11)));
      let right = X + W - M - lw, xAxis = null;
      if (scatter) {
        xAxis = scale(g.xs.filter(x => x !== null), Math.max(2, Math.floor((right - left) / 80)), end('x-from'), end('x-to'), false);
        right -= Math.min(24, tw(display(xAxis.ticks[xAxis.ticks.length - 1], tickFmt(g.xfmt, xAxis.step)), 11) / 2);
      }
      return { top, bottom, left, right, rows, yAxis, xAxis };
    };
    const o = { title: !!c.title, legend: series.length > 0 && (c.legend === 'right' || c.legend === 'bottom'), xt: !!c['x-title'], yt: !!c['y-title'] };
    let L = place(o);
    for (const k of ['xt', 'yt', 'legend', 'title']) {
      if (L.right - L.left >= 60 && L.bottom - L.top >= 40) break;
      if (o[k]) { o[k] = false; L = place(o); }
    }
    if (!o.title && c.title) out.pop();
    const { top, bottom, left, right, yAxis, xAxis } = L, pw = right - left, ph = bottom - top, band = pw / Math.max(n, 1);
    const yOf = v => bottom - (v - yAxis.lo) / (yAxis.hi - yAxis.lo) * ph;
    const xOf = scatter ? v => left + (v - xAxis.lo) / (xAxis.hi - xAxis.lo) * pw : k => left + band * (k + 0.5);
    // A hairline sits on whole pixels.
    const hair = v => Math.round(v) + 0.5, base = type === 'column' ? yOf(Math.min(Math.max(0, yAxis.lo), yAxis.hi)) : bottom;
    const across = yAxis.ticks.map(t => 'M' + rd(left) + ' ' + hair(yOf(t)) + 'H' + rd(right)).join('');
    out.push(`<path class="ss-cg" d="${across + (scatter ? xAxis.ticks.map(t => 'M' + hair(xOf(t)) + ' ' + rd(top) + 'V' + rd(bottom)).join('') : '')}"/>`);
    out.push(`<path class="ss-ca" d="M${rd(left)} ${hair(base)}H${rd(right)}"/>`);
    for (const t of yAxis.ticks) out.push(text(left - 6, yOf(t) + 4, display(t, tickFmt(g.fmt, yAxis.step)), '', 'end'));
    // Labels along the x axis, every one, or every second, third and so on, so that none overlap.
    const labels = scatter ? xAxis.ticks.map(t => display(t, tickFmt(g.xfmt, xAxis.step))) : g.cats, at = scatter ? xAxis.ticks.map(xOf) : g.cats.map((s, k) => xOf(k));
    const gap = labels.length > 1 ? (at[at.length - 1] - at[0]) / (labels.length - 1) : pw, widest = Math.max(0, ...labels.map(s => tw(s, 11)));
    let every = 1;
    while (every * gap < widest + 8 && every < labels.length) every++;
    labels.forEach((s, k) => { if (k % every === 0) out.push(text(at[k], bottom + 14, s, '', 'middle')); });
    if (o.xt) out.push(text((left + right) / 2, bottom + 32, c['x-title'], '', 'middle'));
    if (o.yt) out.push(`<text class="ss-ct" transform="translate(${rd(X + M + 10)} ${rd((top + bottom) / 2)}) rotate(-90)" text-anchor="middle">${escText(c['y-title'])}</text>`);
    // The series, clipped a little outside the plot, so that a marker on its edge shows whole.
    out.push(`<clipPath id="clip-${prefix}plot"><rect x="${rd(left - 6)}" y="${rd(top - 6)}" width="${rd(pw + 12)}" height="${rd(ph + 12)}"/></clipPath>`, `<g clip-path="url(#clip-${prefix}plot)">`);
    if (type === 'column') {
      // Columns at most 24 px wide, 2 px apart, rounded at the end away from the axis.
      const m = series.length, bw = Math.max(1, Math.min(24, (band * 0.8 - (m - 1) * 2) / m)), gw = m * bw + (m - 1) * 2;
      const bar = (j, v, k) => {
        if (v === null) return '';
        const x = xOf(k) - gw / 2 + j * (bw + 2), y = yOf(v), up = y <= base, r = Math.min(4, bw / 2, Math.abs(base - y)), sw = up ? 1 : 0, dy = up ? -r : r;
        if (r < 1) return `M${rd(x)} ${rd(base)}V${rd(y)}H${rd(x + bw)}V${rd(base)}Z`;
        return `M${rd(x)} ${rd(base)}V${rd(y - dy)}a${rd(r)} ${rd(r)} 0 0 ${sw} ${rd(r)} ${rd(dy)}H${rd(x + bw - r)}a${rd(r)} ${rd(r)} 0 0 ${sw} ${rd(r)} ${rd(-dy)}V${rd(base)}Z`;
      };
      series.forEach((s, j) => { const dd = s.ys.map((v, k) => bar(j, v, k)).join(''); out.push(`<path class="ss-s${j + 1} ss-bar" d="${dd}"/>`); });
    }
    // Each point of series s, as [x, y] on the page, or null.
    const point = (s, k) => s.ys[k] === null || scatter && g.xs[k] === null ? null : [xOf(scatter ? g.xs[k] : k), yOf(s.ys[k])];
    if (type === 'line' || scatter && c.lines === 'on') {
      series.forEach((s, j) => {
        let dd = '', pen = 'M';
        s.ys.forEach((y, k) => { const p = point(s, k); if (!p) { pen = 'M'; return; } dd += `${pen}${rd(p[0])} ${rd(p[1])}`; pen = 'L'; });
        out.push(`<path class="ss-s${j + 1} ss-ln" d="${dd}"/>`);
      });
    }
    // Markers 8 px across with a white ring; a line chart leaves them out when its points are closer than 12 px.
    if (scatter || type === 'line' && band >= 12) {
      const dot = p => p ? 'M' + rd(p[0] - 4) + ' ' + rd(p[1]) + 'a4 4 0 1 0 8 0a4 4 0 1 0 -8 0' : '';
      series.forEach((s, j) => { const dd = s.ys.map((y, k) => dot(point(s, k))).join(''); out.push(`<path class="ss-s${j + 1} ss-mk" d="${dd}"/>`); });
    }
    out.push('</g>');
    if (o.legend) {
      const key = (x, y, j) => `<rect class="ss-s${j + 1}" x="${rd(x)}" y="${rd(y)}" width="10" height="10" rx="2"/>` + text(x + 14, y + 9, series[j].name);
      if (c.legend === 'right') series.forEach((s, j) => out.push(key(right + 16, top + j * 18, j)));
      else L.rows.forEach((row, r) => row.forEach(([j, x]) => out.push(key(X + M + x, bottom + 24 + (o.xt ? 18 : 0) + r * 18, j))));
    }
    return out;
  }

  // ---- figures ------------------------------------------------------------------------------------
  // A figure is a sheet that the builder draws: SVG elements in the figure's own coordinates, with
  // (0, 0) at its top left. Its drawing goes into the file and into the editor's page, so the engine
  // accepts only what draws: the elements of FIG_TAGS and the attributes of FIG_ATTRS; links, href
  // and url(), only to an element of the same figure; no style that could load a file; no animation
  // of a link, a style or a handler; and ids that start with the figure's name and _, as Cycle_arrow.
  // SMIL names an element in a timing value by its id and a dot, as Cycle_hold2.begin, and misreads a
  // - or a dot in that id: Chrome drops the timing and Firefox wants a backslash before it.
  // The engine writes a drawing in one form: an element a line, in the builder's order, with its
  // attributes in the builder's order; a <text>, <title> or <desc> and everything in it on one line;
  // an element that holds others on an opening line, their lines and a closing line. Whitespace
  // between elements outside text, comments and processing instructions are dropped, a CDATA
  // section's text is kept as text, and xlink:href is written href. Every number in the attributes
  // of FIG_ROUND has at most 2 decimals, which hides the last digits of Math.sin and the like, which
  // may differ between browsers.

  const FIG_TAGS = new Set(('path rect circle ellipse line polyline polygon text tspan textPath g defs symbol use marker clipPath mask pattern linearGradient radialGradient stop title desc a ' +
    'animate animateTransform animateMotion mpath set filter feBlend feColorMatrix feComponentTransfer feComposite feConvolveMatrix feDiffuseLighting feDisplacementMap feDistantLight ' +
    'feDropShadow feFlood feFuncA feFuncB feFuncG feFuncR feGaussianBlur feMerge feMergeNode feMorphology feOffset fePointLight feSpecularLighting feSpotLight feTile feTurbulence').split(' '));
  const FIG_TEXT = new Set(['text', 'tspan', 'textPath', 'title', 'desc']), FIG_ANIM = new Set(['animate', 'animateTransform', 'animateMotion', 'set']);
  const FIG_ATTRS = new Set(('id class style transform href viewBox preserveAspectRatio lang xml:space role aria-label aria-hidden x y width height x1 y1 x2 y2 cx cy r rx ry fx fy fr d points ' +
    'pathLength dx dy rotate textLength lengthAdjust startOffset method spacing side gradientUnits gradientTransform spreadMethod offset patternUnits patternContentUnits patternTransform ' +
    'markerUnits markerWidth markerHeight refX refY orient maskUnits maskContentUnits clipPathUnits alignment-baseline baseline-shift clip-path clip-rule color color-interpolation ' +
    'color-interpolation-filters cursor direction display dominant-baseline fill fill-opacity fill-rule filter flood-color flood-opacity font-family font-size font-size-adjust ' +
    'font-stretch font-style font-variant font-weight image-rendering letter-spacing lighting-color marker-start marker-mid marker-end mask mask-type opacity overflow paint-order ' +
    'pointer-events shape-rendering stop-color stop-opacity stroke stroke-dasharray stroke-dashoffset stroke-linecap stroke-linejoin stroke-miterlimit stroke-opacity stroke-width ' +
    'text-anchor text-decoration text-rendering transform-origin unicode-bidi vector-effect visibility white-space word-spacing writing-mode in in2 result operator k1 k2 k3 k4 ' +
    'stdDeviation edgeMode type values tableValues slope intercept amplitude exponent mode scale xChannelSelector yChannelSelector radius kernelMatrix order divisor bias targetX ' +
    'targetY preserveAlpha surfaceScale diffuseConstant specularConstant specularExponent kernelUnitLength azimuth elevation pointsAtX pointsAtY pointsAtZ limitingConeAngle ' +
    'baseFrequency numOctaves seed stitchTiles filterUnits primitiveUnits z attributeName attributeType begin dur end min max restart repeatCount repeatDur calcMode keyTimes ' +
    'keySplines from to by additive accumulate path keyPoints origin').split(' '));
  const FIG_ROUND = new Set('x y x1 y1 x2 y2 cx cy r rx ry dx dy width height d points transform'.split(' '));
  // A figure's size: 20 to 4000 px each way.
  const figSize = v => Math.min(Math.max(Math.round(v), 20), 4000);
  // A number with at most 2 decimals, and -0 as 0.
  const r2 = v => { const n = Math.round(v * 100) / 100; return String(n === 0 ? 0 : n); };
  // Every number in an attribute's value rounded, with a space where two numbers would run together.
  const rounded = v => v.replace(/[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g, (m, at, all) => { const x = r2(+m); return (/[\d.]/.test(all[at - 1] || '') && /^\d/.test(x) ? ' ' : '') + x; });
  // Path data with its numbers rounded: each command's letter, then its numbers a space apart. An
  // arc's two flags are single digits, which may run together, as in a1 1 0 011 1. null when it isn't
  // path data.
  function pathData(s) {
    const num = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/y;
    let i = 0, cmd = '', k = 0, out = '';
    const skip = () => { while (i < s.length && /[\s,]/.test(s[i])) i++; };
    for (skip(); i < s.length; skip()) {
      if (/[MLHVCSQTAZ]/i.test(s[i])) { cmd = s[i++]; k = 0; out += cmd; continue; }
      if (!cmd || /z/i.test(cmd)) return null;
      let v;
      if (/a/i.test(cmd) && (k % 7 === 3 || k % 7 === 4)) {
        if (s[i] !== '0' && s[i] !== '1') return null;
        v = s[i++];
      } else {
        num.lastIndex = i;
        const m = num.exec(s);
        if (!m) return null;
        v = r2(+m[0]);
        i = num.lastIndex;
      }
      out += (k ? ' ' : '') + v;
      k++;
    }
    return out;
  }
  // What is wrong with a begin or end value of an animation, or '': each element it names, as in
  // Cycle_hold2.begin, must be one of the figure's, with no - or dot in its id.
  function timing(v, ids) {
    for (const part of v.split(';')) {
      const m = /^(.+?)\.(begin|end|repeat\(\d+\)|[A-Za-z]+)(?:\s*[+-]\s*[\d.:]+\s*(?:h|min|s|ms)?)?$/.exec(part.trim());
      if (!m || /^[+-]?\s*[\d.]/.test(m[1]) || /^(wallclock|accessKey)\(/i.test(m[1])) continue;
      if (/[-.\\]/.test(m[1])) return `names ${m[1]}, and SMIL misreads a - or a dot in an id there`;
      if (!ids.has(m[1])) return `names ${m[1]}, which is not an element of the figure`;
    }
    return '';
  }
  // Figure name's drawing, from its nodes, checked and written in the engine's form: {svg, ids,
  // controls}, controls saying whether it has links, which only an animated figure's controls need;
  // or {why} when it breaks a rule.
  function drawing(name, nodes) {
    const ids = new Set(), own = name + '_', elements = list => [...list].filter(n => n.nodeType === 1);
    let why = '', controls = false;
    const collect = list => {
      for (const n of elements(list)) {
        const id = n.getAttribute('id');
        if (id !== null && !why) {
          if (!id.startsWith(own) || id === own) why = `the id ${id} doesn't start with the figure's name and _, as ${own}arrow`;
          else if (ids.has(id)) why = `the id ${id} is used twice`;
          ids.add(id);
        }
        collect(n.childNodes);
      }
    };
    collect(nodes);
    if (why) return { why: `figure ${name}: ${why}` };
    const inside = v => v[0] === '#' && ids.has(v.slice(1));
    const attrs = n => {
      let s = '', href = false;
      for (const a of n.attributes) {
        if (a.namespaceURI === XMLNS) continue;
        const k = a.namespaceURI === null ? a.localName : a.namespaceURI === XLINK && a.localName === 'href' ? 'href' : a.namespaceURI === XML && a.localName === 'space' ? 'xml:space' : a.name;
        const tag = '<' + n.localName + ' ' + a.name;
        let v = a.value;
        if (/^on/i.test(k)) throw tag + '> runs code';
        if (!FIG_ATTRS.has(k)) throw tag + '> is not allowed';
        if (k === 'href') {
          if (href) throw `<${n.localName}> has two links`;
          href = true;
          if (!inside(v)) throw `${tag}="${v}"> links outside the figure`;
        }
        const urls = (v.match(/url\s*\(/gi) || []).length;
        if (k === 'style' && LOADS.test(v)) throw `${tag}="${v}"> could load a file`;
        if (k !== 'style' && urls && [...v.matchAll(/url\(\s*(['"]?)#([^'")\s]+)\1\s*\)/g)].filter(x => ids.has(x[2])).length !== urls) throw `${tag}="${v}"> links outside the figure`;
        if (k === 'attributeName' && FIG_ANIM.has(n.localName) && /^(xlink:)?href$|^style$|^on/i.test(v.trim())) throw `<${n.localName} attributeName="${v}"> animates a link, a style or a handler`;
        const t = (k === 'begin' || k === 'end') && FIG_ANIM.has(n.localName) ? timing(v, ids) : '';
        if (t) throw `${tag}="${v}"> ${t}`;
        if (FIG_ROUND.has(k)) v = k === 'd' ? pathData(v) : rounded(v);
        if (v === null) throw tag + '> is not path data';
        s += ` ${k}="${esc(v)}"`;
      }
      return s;
    };
    const tagOf = n => {
      if (n.namespaceURI !== NS || !FIG_TAGS.has(n.localName)) throw `<${n.nodeName}> is not allowed`;
      if (n.localName === 'a') controls = true;
      return n.localName;
    };
    const inline = n => {
      const t = tagOf(n), s = '<' + t + attrs(n);
      let body = '';
      for (const c of n.childNodes) body += c.nodeType === 3 || c.nodeType === 4 ? escText(c.data) : c.nodeType === 1 ? inline(c) : '';
      return s + (body ? '>' + body + '</' + t + '>' : '/>');
    };
    const block = n => {
      const t = tagOf(n), kids = elements(n.childNodes);
      if (FIG_TEXT.has(t)) return [inline(n)];
      return kids.length ? ['<' + t + attrs(n) + '>', ...kids.flatMap(block), '</' + t + '>'] : ['<' + t + attrs(n) + '/>'];
    };
    try { return { svg: elements(nodes).flatMap(block).join('\n'), ids: [...ids], controls }; } catch (x) {
      if (typeof x !== 'string') throw x;
      return { why: `figure ${name}: ${x}` };
    }
  }
  // A drawing the builder gives as text, parsed as XML in an inert document and checked.
  function figureText(name, text) {
    const doc = new DOMParser().parseFromString(`<svg xmlns="${NS}" xmlns:xlink="${XLINK}">${text}</svg>`, 'image/svg+xml'), top = doc.documentElement;
    if (top.namespaceURI !== NS || top.localName !== 'svg' || doc.getElementsByTagNameNS('*', 'parsererror').length) return { why: `figure ${name}: its drawing is not well-formed XML` };
    return drawing(name, top.childNodes);
  }
  // A figure from its page in a file: its frame holds its alt text and then a <g>, with no attributes,
  // that holds the drawing. A drawing that breaks a rule is left out, so writing the file changes it,
  // and check fails it.
  function readFigure(el, name, size) {
    const m = /^(\d+)x(\d+)$/.exec(size), frame = [...el.children].find(x => x.localName === 'svg' && x.getAttribute('class') === 'ss-fig');
    const nodes = frame ? [...frame.childNodes] : [], first = nodes.find(n => n.nodeType === 1), desc = first && first.localName === 'desc' ? first : null;
    const rest = nodes.filter(n => n !== desc), kids = rest.filter(n => n.nodeType === 1), wrap = kids.length === 1 && kids[0].localName === 'g' && !kids[0].attributes.length ? kids[0] : null;
    const r = drawing(name, wrap ? [...wrap.childNodes] : rest);
    const figure = { w: m ? figSize(+m[1]) : 100, h: m ? figSize(+m[2]) : 100, alt: desc ? desc.textContent : '', svg: r.svg || '', ids: r.ids || [], controls: !!r.controls };
    return { name, rows: 0, widths: [], cells: {}, figure };
  }
  // A figure's page: its white background, then its frame at the page's top left, which cuts off what
  // lies outside it and holds the alt text and a <g> that holds the drawing.
  function figureLines(d, sh) {
    const [x, y] = origin(d), f = sh.figure, at = ` x="${x}" y="${y}" width="${f.w}" height="${f.h}"`;
    return [`<rect class="ss-bg"${at}/>`, `<svg class="ss-fig"${at}>`, `<desc>${escText(f.alt)}</desc>`, ...(f.svg ? ['<g>', ...f.svg.split('\n'), '</g>'] : []), '</svg>'];
  }
  // What a figure's draw gets for range g: its values, row by row, with null for an empty cell and
  // {error} for an error, and the same cells as the sheet shows them.
  function rangeData(d, vals, g) {
    const sh = d.sheets[g.j], v = vals[g.j] || {}, values = [], shown = [];
    for (let r = g.r0; r <= g.r1; r++) {
      const a = [], b = [];
      for (let c = g.c0; c <= g.c1; c++) {
        const id = cellId(r, c), x = v[id] === undefined ? null : v[id];
        a.push(x && typeof x === 'object' ? { error: x.e } : x);
        b.push(sh.cells[id] ? display(x, sh.cells[id].fmt) : '');
      }
      values.push(a);
      shown.push(b);
    }
    return { values, shown };
  }
  // What an entry of a figure's data names: an object sheet, by its name alone, as {j, object: true},
  // or a range, as chartRange gives it; or {why}.
  function dataSource(d, r) {
    if (r.includes('.')) return chartRange(d, r);
    const j = d.sheets.findIndex(sh => sh.name === r && sh.object);
    return j < 0 ? { why: `${r} is not an object sheet` } : objectOf(d.sheets[j]).why ? { why: `the JSON of ${r} isn't valid` } : { j, object: true };
  }
  // Draws each figure of d that the builder makes: its svg, or what its draw makes of its ranges'
  // values and its object sheets' objects, an object as {object}, which the worker gives draw itself,
  // frozen. A range that names no sheet of cells draws the reason instead, as a chart does. draws runs
  // the builder's draws, given {name: data}, and resolves to {name: drawing as text}. Returns the
  // names of the figures whose drawing, size or alt text changed.
  async function drawFigures(d, vals, made, draws) {
    const changed = [], jobs = {};
    const put = (sh, f, r, ref) => {
      const was = JSON.stringify([sh.figure.w, sh.figure.h, sh.figure.alt, sh.figure.svg]);
      sh.figure = { w: f.w, h: f.h, alt: f.alt, svg: r.svg, ids: r.ids, controls: r.controls, ref };
      if (JSON.stringify([f.w, f.h, f.alt, r.svg]) !== was) changed.push(sh.name);
    };
    for (const sh of d.sheets) {
      const m = sh.figure && made.sheets.find(x => x.name === sh.name && x.figure);
      if (!m) continue;
      const f = m.figure;
      if (!f.data) { put(sh, f, f); continue; }
      const gs = f.data.map(r => dataSource(d, r)), bad = gs.find(g => g.why);
      if (bad) put(sh, f, { svg: `<text x="${rd(f.w / 2)}" y="${rd(f.h / 2)}" text-anchor="middle">#REF: ${escText(bad.why)}</text>`, ids: [], controls: false }, bad.why);
      else jobs[sh.name] = gs.map(g => g.object ? { object: objectOf(d.sheets[g.j]).value } : rangeData(d, vals, g));
    }
    if (Object.keys(jobs).length) {
      const got = await draws(jobs);
      for (const name of Object.keys(jobs)) {
        const sh = d.sheets.find(x => x.name === name), f = made.sheets.find(x => x.name === name).figure, r = figureText(name, got[name] || '');
        if (r.why) throw new Error(`builder:0: ${r.why}`);
        put(sh, f, r);
      }
    }
    // Every id is unique in the file, the views' ids, which are the sheets' names, included.
    const seen = new Set(d.sheets.map(sh => sh.name));
    for (const sh of d.sheets) for (const id of sh.figure && sh.figure.ids || []) {
      if (seen.has(id)) throw new Error(`builder:0: figure ${sh.name}: the id ${id} is used twice in the file`);
      seen.add(id);
    }
    return changed;
  }
  // The figures' errors, as [name, '#REF'].
  const figureErrors = d => d.sheets.filter(sh => sh.figure && sh.figure.ref).map(sh => [sh.name, '#REF']);

  // ---- builders ---------------------------------------------------------------------------------
  // A file may hold a builder: JavaScript in its ss-builder block, the body of a function of lib, which
  // returns the sheets it makes as data, {page, sheets}, with what recalc reads from a file and
  // nothing more. It runs in the formula sandbox, twice, and must give the same result both times.
  // The sheets it returns are built; every other sheet is made by hand and left alone. Each time the
  // engine writes the file, it compares each built sheet with what the builder makes, as it would
  // write them both, values aside, and marks it in-sync or diverged. Each page of a diverged sheet
  // carries a notice, drawn over the cells so that it moves nothing.

  const BUILT_SHEET = ['name', 'widths', 'rows', 'pages', 'cells', 'chart', 'figure'], BUILT_CELL = ['input', 'spill', ...ATTRS.map(([, k]) => k)];
  // Styles that could load a file, which check refuses too.
  const LOADS = /url\s*\(|@import|image-set|image\s*\(|\\|&#|@font-face/i;
  // The builder's result as the engine's model, {page, css, grid, sheets}, or {why} when it isn't
  // one. css and grid are undefined when the builder leaves them to the file.
  function builtModel(out) {
    if (!out || typeof out !== 'object' || !Array.isArray(out.sheets)) return { why: 'a builder returns { sheets: [...] }' };
    const extra = Object.keys(out).find(k => !['page', 'styles', 'grid', 'sheets', 'validate'].includes(k));
    if (extra) return { why: `a builder's result has sheets, page, styles, grid and validate, and no ${extra}` };
    // validate, which the worker gives as true, is a function that says whether an object is data the
    // builder can use.
    if (out.validate !== undefined && out.validate !== true) return { why: 'validate is a function, which returns null for data the builder can use, or a message that says what is wrong' };
    // page is a size, as 801x440, or 'fit', or {width, rows, maxWidth}, where width and rows are each
    // a number or 'fit', and left out is 'fit'. The model's page is {w, h}, plus fitW and fitR for the
    // parts the engine fits (fittedPage), and max, the widest it may fit.
    let page = null;
    if (out.page === 'fit' || out.page && typeof out.page === 'object') {
      const p = out.page === 'fit' ? {} : out.page, bad = Object.keys(p).find(k => !['width', 'rows', 'maxWidth'].includes(k));
      if (bad) return { why: `a page has width, rows and maxWidth, and no ${bad}` };
      const width = p.width === undefined ? 'fit' : p.width, rows = p.rows === undefined ? 'fit' : p.rows;
      if (width !== 'fit' && !(Number.isInteger(width) && width >= 100 && width <= 4000)) return { why: `a page's width is 'fit' or 100 to 4000 px, not ${width}` };
      if (rows !== 'fit' && !(Number.isInteger(rows) && rows >= 3 && rows <= 181)) return { why: `a page's rows are 'fit' or 3 to 181, not ${rows}` };
      if (p.maxWidth !== undefined && !(Number.isInteger(p.maxWidth) && p.maxWidth >= 100 && p.maxWidth <= 4000)) return { why: `a page's maxWidth is 100 to 4000 px, not ${p.maxWidth}` };
      page = { w: width === 'fit' ? null : width, h: rows === 'fit' ? null : rows * ROW };
      if (width === 'fit') Object.assign(page, { fitW: true, max: p.maxWidth });
      if (rows === 'fit') page.fitR = true;
    } else if (out.page !== undefined) {
      page = pageOf(String(out.page));
      if (!page || page.w + 'x' + page.h !== String(out.page)) return { why: `${out.page} is not a page: a page is written as 801x440, or 'fit', from 100 to 4000 px each way` };
    }
    const css = out.styles === undefined ? undefined : String(out.styles).trim();
    if (css !== undefined && LOADS.test(css)) return { why: 'its styles could load a file, with url(), @import, image-set(), @font-face, an escape or a character reference' };
    if (out.grid !== undefined && typeof out.grid !== 'boolean') return { why: `grid is true or false, not ${out.grid}` };
    const sheets = [];
    for (const s of out.sheets) {
      if (!s || typeof s !== 'object' || !NAME.test(String(s.name))) return { why: `a sheet's name is a letter, then up to 30 letters, digits, - or _, not ${s && s.name}` };
      const bad = Object.keys(s).find(k => !BUILT_SHEET.includes(k));
      if (bad) return { why: `sheet ${s.name} has no ${bad}` };
      if (sheets.some(x => x.name === s.name)) return { why: `two sheets are named ${s.name}` };
      // A figure: {width, height, alt, svg}, or data and draw in place of svg, which draw's worker
      // gives as true. Its drawing is checked here; draw's, once the values are known (drawFigures).
      if (s.figure !== undefined) {
        const f = s.figure && typeof s.figure === 'object' ? s.figure : {}, no = why => ({ why: 'figure ' + s.name + why });
        const other = Object.keys(s).find(k => !['name', 'pages', 'figure'].includes(k)), badf = Object.keys(f).find(k => !['width', 'height', 'alt', 'svg', 'data', 'draw'].includes(k));
        if (other) return no(` has no ${other}, as a figure has no cells`);
        if (badf) return no(` has no ${badf}`);
        if (s.pages !== undefined && s.pages !== 1) return no(' is one page, so its pages can only be 1');
        for (const k of ['width', 'height']) if (!(Number.isInteger(f[k]) && f[k] >= 20 && f[k] <= 4000)) return no(`: its ${k} is 20 to 4000 px, not ${f[k]}`);
        const alt = typeof f.alt === 'string' ? strip(f.alt).replace(/\s+/g, ' ').trim() : '';
        if (!alt) return no(' has no alt text, which says what it shows');
        if ((f.svg !== undefined) === (f.data !== undefined || f.draw !== undefined)) return no(' gives either svg, or data and draw');
        const fig = { w: f.width, h: f.height, alt };
        if (f.svg !== undefined) {
          const r = figureText(s.name, String(f.svg));
          if (r.why) return r;
          Object.assign(fig, r);
        } else {
          const data = [].concat(f.data);
          if (f.draw !== true) return no(': draw is a function, which returns the drawing');
          if (!data.length || data.some(r => typeof r !== 'string' || !/^[A-Za-z_$][\w$]*(\.[\w$]+)?$/.test(r))) return no(': data is a range on a sheet, as Summary.A3_C6, or an object sheet\'s name, as Cafe, or a list of them');
          fig.data = data;
        }
        sheets.push({ name: s.name, rows: 0, widths: [], cells: {}, figure: fig });
        continue;
      }
      const sh = { name: s.name, rows: Math.max(0, Math.floor(+s.rows) || 0), widths: [], cells: {} };
      // pages left out, or 'fit', is as many as the sheet's rows need, which the engine works out once
      // it has the values (fitBuilt); a number is that many.
      if (s.pages === undefined || s.pages === 'fit') sh.fit = true;
      else if (!(Math.floor(+s.pages) >= 1)) return { why: `sheet ${s.name}: pages is a number of pages, or 'fit', not ${s.pages}` };
      else if (pagesOf(s) > 1) sh.pages = pagesOf(s);
      // widths 'fit', or 'fit' for a column, is fitted to the values once they are known (fitBuilt).
      if (s.widths === 'fit') sh.fitW = true;
      else for (const [col, w] of Object.entries(s.widths || {})) {
        if (!/^[A-Z]{1,2}$/.test(col) || !(w === 'fit' || +w > 0)) return { why: `sheet ${s.name}: column ${col} can't be ${w} px wide` };
        if (w === 'fit') (sh.fitW = sh.fitW || []).push(colIndex(col));
        else sh.widths[colIndex(col)] = Math.round(+w);
      }
      if (s.chart !== undefined) {
        delete sh.fit;
        delete sh.fitW;
        sh.chart = readChart(Object.entries(s.chart || {}).map(([k, v]) => k + ' ' + v).join('\n'));
        sh.rows = 0;
        sh.widths = [];
      }
      for (const [id, x] of Object.entries(s.chart !== undefined ? {} : s.cells || {})) {
        if (!CELL.test(id)) return { why: `sheet ${s.name}: ${id} is not a cell` };
        const v = x !== null && typeof x === 'object' ? x : { input: x }, badc = Object.keys(v).find(k => !BUILT_CELL.includes(k));
        if (badc) return { why: `sheet ${s.name}, cell ${id}, has no ${badc}` };
        // As the reader takes them from a file.
        const c = { input: v.input === undefined || v.input === null ? '' : String(v.input) };
        for (const [, k] of ATTRS) if (v[k] !== undefined && v[k] !== null && v[k] !== '') c[k] = String(v[k]);
        if (c.bg !== undefined) c.bg = COLOR.test(c.bg.toLowerCase()) ? c.bg.toLowerCase() : undefined;
        if (c.border !== undefined) c.border = sides(c.border);
        if (c.keep !== undefined) c.keep = c.keep === 'next' && where(id).c === 0 ? 'next' : undefined;
        // A builder marks a row of column heads with heads: true, or 'on' as the file has it.
        if (c.heads !== undefined) c.heads = (c.heads === 'true' || c.heads === 'on') && where(id).c === 0 ? 'on' : undefined;
        // spill, which only a builder gives, lets the cell's text run over the empty cells to its
        // right rather than widen its column; the file doesn't keep it.
        if (v.spill && c.input) c.spill = true;
        if (c.input || ATTRS.some(([, k]) => c[k] !== undefined)) sh.cells[id] = c;
      }
      sheets.push(sh);
    }
    for (const sh of sheets) for (const r of sh.figure && sh.figure.data || []) {
      const t = sheets.find(x => x.name === r.split('.')[0]);
      if (t && !r.includes('.')) return { why: `figure ${sh.name}: its data, ${r}, is a sheet that the builder makes, not an object sheet` };
      if (t && cellless(t)) return { why: `figure ${sh.name}: its data, ${r}, is on a ${t.chart ? 'chart' : 'figure'}, which has no cells` };
    }
    return { page, css, grid: out.grid, sheets, validate: !!out.validate };
  }
  // A sheet as it is compared with what its builder makes: what recalc reads from it, values aside.
  const held = c => c.input || ATTRS.some(([, k]) => c[k] !== undefined);
  function shape(sh) {
    if (sh.figure) return JSON.stringify(['figure', sh.figure.w, sh.figure.h, sh.figure.alt, sh.figure.svg || '']);
    if (sh.chart) return JSON.stringify(['chart', pagesOf(sh), chartBlock(sh)]);
    const g = extent(sh), ids = sortedIds(sh).filter(id => held(sh.cells[id]));
    return JSON.stringify([g.rows, g.widths, pagesOf(sh), ids.map(id => [id, sh.cells[id].input || '', ...ATTRS.map(([, k]) => sh.cells[id][k] ?? null)])]);
  }
  // How many pages sheet sh needs, as its pages lay out its rows with its values v: what Fit pages to
  // sheet gives.
  function fitCount(d, sh, v) {
    const page = pageFor(d) || defaultPage(d), y0 = origin(d)[1];
    let n = 1;
    while (n < MAX_PAGES && extent(sh, v, { y0, h: page.h, n }).H - 1 - y0 > n * page.h) n++;
    return n;
  }
  // The width a column needs for a cell's text, with values v and the file's styles css, as Format >
  // Fit column width gives it.
  const needs = (css, sh, v, id) => LIB.textWidth(display(v[id], sh.cells[id].fmt), fontFor(css, sh.cells[id])) + 2 * PAD + 2;
  // Fits the columns a builder left to 'fit' to the values v: each is as wide as its widest text
  // needs, and keeps the default width if it has none. A cell marked spill doesn't widen its column:
  // its text runs over the empty cells to its right, and when they are too narrow, the last of them
  // grows, if it is fitted.
  function fitWidths(sh, v, css) {
    const ids = Object.keys(sh.cells).filter(id => sh.cells[id].input), last = Math.max(-1, ...ids.map(id => where(id).c));
    const fitted = new Set(sh.fitW === true ? Array.from({ length: last + 1 }, (x, c) => c) : sh.fitW);
    const most = new Map();
    for (const id of ids) {
      const c = where(id).c;
      if (fitted.has(c) && !sh.cells[id].spill) most.set(c, Math.max(most.get(c) || 0, needs(css, sh, v, id)));
    }
    for (const c of fitted) if (most.has(c)) sh.widths[c] = clampW(Math.ceil(most.get(c))); else delete sh.widths[c];
    const width = c => sh.widths[c] || WIDTH;
    for (const id of ids) {
      if (!sh.cells[id].spill) continue;
      const p = where(id), need = needs(css, sh, v, id);
      let k = p.c, have = width(k);
      while (have < need && k < last && !(sh.cells[cellId(p.r, k + 1)] || {}).input) have += width(++k);
      if (have < need && fitted.has(k)) sh.widths[k] = clampW(width(k) + Math.ceil(need - have));
    }
  }
  // The page a builder leaves to fit, spec being the model's page, for the sheets of list, each
  // [sheet, its values]: as wide as the widest sheet of cells, its columns and the line at their
  // right, or figure; and the fewest whole rows tall that hold the tallest sheet on one page, by the
  // engine's own row heights and page breaks, and the tallest figure. In a file of figures only, the
  // page is the largest figure's size exactly. A chart sheet takes the page it gets. widest names the
  // widest sheet or figure, as "sheet Kit".
  function fittedPage(d, list, spec) {
    const [x0, y0] = origin(d), cells = list.filter(([sh]) => !cellless(sh)), figs = list.filter(([sh]) => sh.figure).map(([sh]) => sh), dflt = defaultPage(d);
    let w = spec.w, h = spec.h, widest = null;
    if (spec.fitW) {
      w = dflt.w;
      const sizes = [...cells.map(([sh, v]) => ['sheet ' + sh.name, extent(sh, v).W - x0]), ...figs.map(sh => ['figure ' + sh.name, sh.figure.w])];
      if (sizes.length) {
        const wide = sizes.reduce((a, b) => b[1] > a[1] ? b : a);
        [widest, w] = [wide[0], Math.min(4000, Math.max(100, wide[1]))];
      }
    }
    if (spec.fitR) {
      const tall = Math.max(0, ...figs.map(sh => sh.figure.h));
      let n = Math.min(181, Math.max(3, Math.ceil(tall / ROW)));
      while (n < 181 && cells.some(([sh, v]) => extent(sh, v, { y0, h: n * ROW, n: 1 }).H - 1 - y0 > n * ROW)) n++;
      h = cells.length ? n * ROW : figs.length ? Math.min(4000, Math.max(50, tall)) : dflt.h;
    }
    return { w, h, widest };
  }
  // A sheet the builder makes with its widths 'fit' gets them fitted; then the page, when the builder
  // leaves it to fit; then a sheet with its pages left out, or 'fit', gets as many as its rows need.
  // This happens once the values are known: after a build, and after a rebuild in the editor. Returns
  // the page fitted, with max, the widest the builder allows, or null.
  function fitBuilt(d, vals) {
    d.sheets.forEach((sh, i) => {
      if (sh.fitW) fitWidths(sh, vals[i] || {}, d.css);
      delete sh.fitW;
      for (const c of Object.values(sh.cells || {})) delete c.spill;
    });
    let fitted = null;
    if (d.page && (d.page.fitW || d.page.fitR)) {
      fitted = { ...fittedPage(d, d.sheets.map((sh, i) => [sh, vals[i] || {}]), d.page), max: d.page.max };
      d.page = { w: fitted.w, h: fitted.h };
    }
    d.sheets.forEach((sh, i) => {
      if (!sh.fit) return;
      delete sh.fit;
      const n = fitCount(d, sh, vals[i] || {});
      if (n > 1) sh.pages = n; else delete sh.pages;
    });
    return fitted;
  }
  // What the builder makes of sheet name, with a chart's settings filled in as the engine fills them,
  // and a page count worked out as fitBuilt works it out, from the values the sheet has now; or null
  // when it makes no such sheet.
  function wanted(d, vals, made, name) {
    const m = made.sheets.find(x => x.name === name);
    if (!m) return null;
    const w = JSON.parse(JSON.stringify(m));
    if (w.figure) return w;
    if (w.fitW) fitWidths(w, vals[d.sheets.findIndex(x => x.name === name)] || {}, made.css !== undefined ? made.css : d.css);
    delete w.fitW;
    for (const c of Object.values(w.cells || {})) delete c.spill;
    if (w.fit) {
      const n = fitCount(d, w, vals[d.sheets.findIndex(x => x.name === name)] || {});
      delete w.fit;
      if (n > 1) w.pages = n;
    }
    if (w.chart) {
      const i = d.sheets.findIndex(x => x.name === name);
      settle({ ...d, sheets: i < 0 ? [...d.sheets, w] : d.sheets.map((x, j) => j === i ? w : x) }, i < 0 ? [...vals, {}] : vals);
    }
    return w;
  }
  // What differs between a built sheet and what its builder makes, as lines for people.
  function differences(sh, w, off, max = 8) {
    const out = [...off], q = s => JSON.stringify(s);
    const kind = x => x.figure ? 'a figure' : x.chart ? 'a chart' : 'a sheet of cells';
    if (!w) return [...out, sh.figure ? 'the builder no longer draws it' : 'the builder no longer makes it'];
    if (kind(sh) !== kind(w)) return [...out, 'the builder makes ' + kind(w)];
    if (pagesOf(sh) !== pagesOf(w)) out.push(`pages: the builder makes ${pagesOf(w)}, the sheet has ${pagesOf(sh)}`);
    if (sh.chart) {
      for (const k of CHART_KEYS) if ((sh.chart[k] || '') !== (w.chart[k] || '')) out.push(`${k}: the builder makes ${q(w.chart[k] || '')}, the chart has ${q(sh.chart[k] || '')}`);
    } else {
      const g = extent(sh), h = extent(w);
      if (g.rows !== h.rows) out.push(`rows: the builder makes ${h.rows}, the sheet has ${g.rows}`);
      if (q(g.widths) !== q(h.widths)) out.push('the column widths');
      const ids = [...new Set([...Object.keys(sh.cells), ...Object.keys(w.cells)])].sort((a, b) => { const p = where(a), r = where(b); return p.c - r.c || p.r - r.r; });
      for (const id of ids) {
        const a = sh.cells[id] || { input: '' }, b = w.cells[id] || { input: '' };
        if ((a.input || '') !== (b.input || '')) out.push(`${id}: the builder makes ${q(b.input || '')}, the sheet holds ${q(a.input || '')}`);
        else if (ATTRS.some(([, k]) => (a[k] ?? null) !== (b[k] ?? null))) out.push(`${id}: its formatting`);
      }
    }
    return out.length > max ? [...out.slice(0, max), `and ${out.length - max} more`] : out;
  }
  // Marks each built sheet in-sync or diverged against what the builder made, and returns what
  // differs: {sheets: {name: lines}, missing: [names of sheets the builder makes that d lacks],
  // figures: [names of figures among them], file: [lines]}. The page, the styles and the grid that a
  // builder gives belong to the whole file, so when one of them differs, every built sheet does; in a
  // file with no built sheets, the file does. A figure has no status: only a figure the builder no
  // longer draws, or draws as another kind of sheet, differs.
  function markBuilt(d, vals, made) {
    const off = [], drift = { sheets: {}, missing: [] }, wants = new Map(d.sheets.map(sh => [sh.name, wanted(d, vals, made, sh.name)]));
    if (made.page) {
      // A page left to fit is fitted to the built sheets as the builder makes them, and to the others
      // as they are.
      const p = made.page.fitW || made.page.fitR ? fittedPage(d, d.sheets.map((sh, i) => [wants.get(sh.name) || sh, vals[i] || {}]), made.page) : made.page;
      if (made.page.max && p.widest !== null && p.w > made.page.max) off.push(`the page: ${p.widest} is ${p.w} px wide, more than the builder's maxWidth, ${made.page.max} px`);
      else if (!(d.page && d.page.w === p.w && d.page.h === p.h)) off.push(`the page: the builder makes ${p.w} x ${p.h}`);
    }
    if (made.css !== undefined && (d.css || '') !== made.css) off.push('the styles');
    if (made.grid !== undefined && (d.grid !== false) !== made.grid) off.push(`the grid: the builder turns it ${made.grid ? 'on' : 'off'}`);
    d.sheets.forEach(sh => {
      const w = wants.get(sh.name);
      if (sh.figure) {
        if (!w || !w.figure) drift.sheets[sh.name] = differences(sh, w, []);
        return;
      }
      if (!w && !sh.built) return;
      sh.built = !off.length && w && shape(sh) === shape(w) ? 'in-sync' : 'diverged';
      if (sh.built === 'diverged') drift.sheets[sh.name] = differences(sh, w, off);
    });
    drift.missing = made.sheets.map(m => m.name).filter(name => !d.sheets.some(sh => sh.name === name));
    drift.figures = [...d.sheets.filter(sh => sh.figure), ...made.sheets.filter(m => m.figure && drift.missing.includes(m.name))].map(x => x.name);
    drift.file = off.length && !d.sheets.some(sh => sh.built) ? off : [];
    return drift;
  }
  // ---- out of sync through data -------------------------------------------------------------------
  // A changed cell is a cell of a diverged sheet whose input or number format differs from what the
  // builder makes, or that one of them has and the other lacks. A value uses a changed cell when it
  // reads it, or reads a value that uses it, through any number of steps: a formula uses the cells
  // the worker saw it read (vals.reads), a chart the cells of its data, and a figure the cells of its
  // data's ranges. A page uses diverged data when one of its values uses a changed cell of another
  // sheet: its sheet then gets uses, the names of those diverged sheets in the order of the tabs, and
  // each of its pages a notice. markUses sets uses on every sheet and returns, for each diverged
  // sheet, the pages that use it, each with a line for people that names its first value that uses a
  // changed cell and the steps between them: {Kit: [{page: 'Notes', line}]}.
  const byCell = (a, b) => { const p = where(a), q = where(b); return p.c - q.c || p.r - q.r; };
  function markUses(d, vals, made) {
    const reads = vals.reads || [], key = (j, id) => j + ' ' + id, users = new Map(), out = {};
    reads.forEach((r, i) => {
      for (const [id, list] of Object.entries(r || {})) {
        for (let k = 0; k < list.length; k += 2) {
          const from = key(list[k], list[k + 1]), u = users.get(from) || [], me = key(i, id);
          if (!u.includes(me)) u.push(me);
          users.set(from, u);
        }
      }
    });
    const order = (a, b) => { const [i, x] = a.split(' '), [j, y] = b.split(' '); return i - j || byCell(x, y); };
    for (const u of users.values()) u.sort(order);
    const label = k => { const [j, id] = k.split(' '); return d.sheets[j].name + '.' + id; };
    const list = xs => xs.length > 1 ? xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1] : xs[0];
    const uses = d.sheets.map(() => []);
    // The cells of a chart's or a figure's data, row by row.
    const dataOf = sh => {
      const m = sh.figure && made.sheets.find(x => x.name === sh.name && x.figure), ranges = sh.chart ? [sh.chart.data] : m && m.figure.data || [];
      return ranges.map(r => chartRange(d, r)).filter(g => !g.why).flatMap(g => {
        const ks = [];
        for (let r = g.r0; r <= g.r1; r++) for (let c = g.c0; c <= g.c1; c++) ks.push(key(g.j, cellId(r, c)));
        return ks;
      });
    };
    d.sheets.forEach((S, s) => {
      if (S.built !== 'diverged' || cellless(S)) return;
      const w = wanted(d, vals, made, S.name), wc = w && !cellless(w) ? w.cells : {};
      const changed = [...new Set([...Object.keys(S.cells), ...Object.keys(wc)])].filter(id => {
        const a = S.cells[id] || {}, b = wc[id] || {};
        return (a.input || '') !== (b.input || '') || (a.fmt || '') !== (b.fmt || '');
      }).sort(byCell);
      // Breadth first from the changed cells, so that each value's steps are as few as can be: from
      // maps each value reached to the value it read, and a changed cell to null.
      const from = new Map(changed.map(id => [key(s, id), null])), queue = [...from.keys()];
      for (let q = 0; q < queue.length; q++) for (const u of users.get(queue[q]) || []) if (!from.has(u)) { from.set(u, queue[q]); queue.push(u); }
      const steps = k => { const xs = []; for (let x = k; from.get(x) !== null; x = from.get(x)) xs.push(x); return xs; };
      const source = k => { let x = k; while (from.get(x) !== null) x = from.get(x); return x; };
      d.sheets.forEach((P, p) => {
        if (p === s) return;
        const kind = P.figure ? 'figure' : P.chart ? 'chart' : 'sheet';
        let line = '';
        if (cellless(P)) {
          const k = dataOf(P).find(x => from.has(x)), xs = k && steps(k);
          if (k) line = `its data uses ${label(source(k))}${xs.length ? ' through ' + list(xs.map(label)) : ''}`;
        } else {
          const id = sortedIds(P).find(x => from.has(key(p, x))), xs = id && steps(key(p, id)).slice(1);
          if (id) line = `${label(key(p, id))} uses ${label(source(key(p, id)))}${xs.length ? ' through ' + list(xs.map(label)) : ''}`;
        }
        if (!line) return;
        uses[p].push(S.name);
        (out[S.name] = out[S.name] || []).push({ page: P.name, line: `${kind} ${P.name} uses data out of sync with its builder: ${line}` });
      });
    });
    d.sheets.forEach((sh, i) => { if (uses[i].length) sh.uses = uses[i]; else delete sh.uses; });
    return out;
  }

  // Puts what the builder made into the document: each sheet it makes replaces the sheet of that name,
  // in its place, or goes after the others. Rebuilding them all also takes the builder's page, and
  // removes a built sheet it no longer makes, and the empty Sheet1 a file of only a builder starts
  // with, and takes the styles and the grid the builder gives. only names the sheet to rebuild, or
  // lists the sheets. Returns the names of the sheets removed.
  // The page, the styles and the grid the builder gives, put into d. A page left to fit keeps the
  // size it has until fitBuilt fits it.
  function applySettings(d, made) {
    if (made.page) d.page = made.page.fitW || made.page.fitR ? { ...made.page, w: made.page.w || (d.page || defaultPage(d)).w, h: made.page.h || (d.page || defaultPage(d)).h } : { w: made.page.w, h: made.page.h };
    if (made.css !== undefined) d.css = made.css;
    if (made.grid !== undefined) d.grid = made.grid;
  }
  function applyBuild(d, made, only) {
    const removed = [], first = !d.sheets.some(sh => sh.built || sh.figure), pick = only === null || only === undefined ? null : [].concat(only);
    if (!pick) {
      applySettings(d, made);
      for (let i = d.sheets.length - 1; i >= 0; i--) {
        const sh = d.sheets[i], mine = made.sheets.some(m => m.name === sh.name);
        if (!mine && (sh.built || sh.figure || first && sh.name === SHEET1 && !sh.chart && !Object.keys(sh.cells).length)) removed.unshift(...d.sheets.splice(i, 1).map(x => x.name));
      }
    }
    for (const m of made.sheets) {
      if (pick && !pick.includes(m.name)) continue;
      const sh = { ...JSON.parse(JSON.stringify(m)), built: 'in-sync' }, i = d.sheets.findIndex(x => x.name === m.name);
      if (sh.figure) delete sh.built;
      // One it adds goes before the object sheets that end the file, such as the builder's data.
      let at = d.sheets.length;
      while (at && d.sheets[at - 1].object) at--;
      if (i < 0) d.sheets.splice(at, 0, sh); else d.sheets[i] = sh;
    }
    return removed;
  }
  // The notice on a page of a diverged sheet, or of one that uses a diverged sheet's changed cells, at
  // its top right corner, whose right edge is at x and top at y.
  const DRIFT = 'Out of sync with its builder', USES = 'Uses data out of sync with its builder';
  function driftNotice(x, y, what) {
    const w = Math.round(tw(what, 11) * 1.1) + 12;
    return `<g class="ss-drift"><rect x="${x - w - 4.5}" y="${y + 4.5}" width="${w}" height="18" rx="3" fill="#fff" fill-opacity="0.92" stroke="#cf222e"/>` +
      `<text x="${x - w + 1.5}" y="${y + 17.5}" style="fill:#cf222e;font-size:11px;font-weight:bold">${what}</text></g>`;
  }

  // ---- text widths, and the builder's lib -------------------------------------------------------
  // The text widths the engine fits columns with and leaves the grid out from under spilled text by,
  // and the helpers a builder's lib holds besides the cell names. It is one function that uses
  // nothing outside it, so that the sandbox's worker gets the same code, as its argument.
  function builderLib() {
    // The advance widths of Arial, which Liberation Sans and Helvetica share, in thousandths of an
    // em, two base-36 digits a character: of U+0020 to U+007E, U+00A0 to U+00FF and then EXTRA, as
    // regular text and as bold. Italic text has the widths of upright text, monospace text is 0.6 em
    // a character, and any other character counts as 1 em.
    const EXTRA = '–—‘’“”…•−→←↑↓≤≥≠ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩαβγδεζηθικλμνξοπρςστυφχψω';
    const REGULAR = '7q7q9vfgfgopij5b9999atg87q997q7qfgfgfgfgfgfgfgfgfgfg7q7qg8g8g8fgs7ijijk2k2ijgzlmk27qdwijfgn5k2lmijlmk2ijgzk2ijq8ijijgz7q7q7qd1fg99fgfgdwfgfg7qfgfg6666dw66n5fgfgfgfg99dw7qfgdwk2dwdwdw9a789ag87q99fgfgfgfg78fg99khaafgg899khfcb4f9999999g0ex999999a5fgn6n6n6gzijijijijijijrsk2ijijijij7q7q7q7qk2k2lmlmlmlmlmg8lmk2k2k2k2ijijgzfgfgfgfgfgfgopdwfgfgfgfg7q7q7q7qfgfgfgfgfgfgfgf9gzfgfgfgfgdwfgdwfgrs66669999rs9qg8rsrsdwdwf9f9f9ijijfbikijgzk2lm7qijikn5k2i2lmk2ijh6gzijm6ijn7ksg2fzdwfhcec9fgfg66dwdwg0dwcgfgj6ftdeh5azf7i0eljtlp';
    const BOLD = '7q99d6fgfgopk26m9999atg87q997q7qfgfgfgfgfgfgfgfgfgfg9999g8g8g8gzr3k2k2k2k2ijgzlmk27qfgk2gzn5k2lmijlmk2ijgzk2ijq8ijijgz997q99g8fg99fggzfggzfg99gzgz7q7qfg7qopgzgzgzgzatfg99gzfglmfgfgdwat7satg87q99fgfgfgfg7sfg99khaafgg899khfcb4f9999999g0fg999999a5fgn6n6n6gzk2k2k2k2k2k2rsk2ijijijij7q7q7q7qk2k2lmlmlmlmlmg8lmk2k2k2k2ijijgzfgfgfgfgfgfgopfgfgfgfgfg7q7q7q7qgzgzgzgzgzgzgzf9gzgzgzgzgzfggzfgfgrs7q7qdwdwrs9qg8rsrsdwdwf9f9f9k2k2gpjzijgzk2lm7qk2ijn5k2hwlmk2ijgogzijmtijmhmah3gyfggud7csgzf17qfifgh0fgcdgzlah7egj0ceg6jvg0kxnh';
    const FONT = 13, chars = [];
    for (let i = 32; i < 256; i++) if (i < 127 || i >= 160) chars.push(String.fromCharCode(i));
    chars.push(...EXTRA);
    const advances = s => new Map(chars.map((ch, i) => [ch, parseInt(s.slice(2 * i, 2 * i + 2), 36)]));
    const ADV = [advances(REGULAR), advances(BOLD)];
    // A cell's font, from its style: its size in px, bold or not, and monospace or not. A class's
    // look isn't read, as for row heights.
    const decl = (s, prop) => new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]*?)\\s*(?:;|$)`, 'i').exec(s || '');
    const fontOf = style => {
      const size = /^([0-9.]+)px$/i.exec((decl(style, 'font-size') || [])[1] || ''), weight = (decl(style, 'font-weight') || [])[1] || '';
      return { size: size && +size[1] > 0 ? Math.min(+size[1], 400) : FONT, bold: /^(bold|bolder|[6-9]00)$/i.test(weight), mono: /monospace/i.test((decl(style, 'font-family') || [])[1] || '') };
    };
    // The width in px of the widest line of text, in the font o gives: {size, bold, mono}.
    function textWidth(text, o) {
      const f = o || {}, size = +f.size > 0 ? +f.size : FONT, adv = ADV[f.bold ? 1 : 0];
      let most = 0;
      for (const line of String(text).split('\n')) {
        let units = 0;
        for (const ch of line) units += f.mono ? 600 : adv.has(ch) ? adv.get(ch) : 1000;
        most = Math.max(most, units);
      }
      return most * size / 1000;
    }
    // text broken at spaces into lines no wider than width px. Its own line breaks stay, and a word
    // wider than width stays whole, on a line of its own.
    function wrap(text, width, o) {
      return String(text).split('\n').map(para => {
        const out = [];
        let line = '';
        for (const word of para.split(' ')) {
          const next = line ? line + ' ' + word : word;
          if (line && textWidth(next, o) > width) { out.push(line); line = word; } else line = next;
        }
        out.push(line);
        return out.join('\n');
      }).join('\n');
    }

    // lib.table: a sheet made row by row. Each kind of row has its look, in inline styles, and its
    // marks: a title, a note, a row of column heads and a band are each kept with the row below; a
    // note that ends the table is kept with the row above instead; a row of heads is marked as
    // column heads. A total has a line above it, unless the row above is a total too.
    const colName = i => i < 26 ? String.fromCharCode(65 + i) : String.fromCharCode(64 + Math.floor(i / 26), 65 + i % 26);
    const colIndex = s => s.length === 1 ? s.charCodeAt(0) - 65 : (s.charCodeAt(0) - 64) * 26 + s.charCodeAt(1) - 65;
    // Styles merged declaration by declaration, the later winning.
    const merged = (...styles) => {
      const m = new Map();
      for (const s of styles) for (const d of String(s || '').split(';')) { const i = d.indexOf(':'); if (i > 0) m.set(d.slice(0, i).trim().toLowerCase(), d.slice(i + 1).trim()); }
      return [...m].map(([k, v]) => k + ':' + v).join(';');
    };
    const LOOK = {
      title: { style: 'font-size:16px;font-weight:bold' },
      note: { style: 'font-size:12px;font-style:italic;fill:#6e7781' },
      heads: { style: 'font-weight:bold', bg: '#ddebf7', border: 'b' },
      band: { style: 'font-weight:bold', border: 't' },
      total: { border: 't' },
      strong: { style: 'font-weight:bold', bg: '#fff2cc', border: 't' },
    };
    const ONE = ['title', 'note'], TOTAL = ['total', 'strong'];
    function table(name, options) {
      const opts = options || {}, rows = [], cols = {};
      for (const [k, v] of Object.entries(opts.columns || {})) cols[colIndex(k)] = v || {};
      const add = (kind, cells, o) => { rows.push({ kind, cells: Array.isArray(cells) ? cells : [cells], o: o || {} }); return rows.length; };
      const t = {
        get next() { return rows.length + 1; },
        get rows() { return rows.length; },
        title: text => add('title', [text]),
        note: text => add('note', [text]),
        heads: (cells, o) => add('heads', cells, o),
        band: (text, o) => add('band', [text], o),
        row: (cells, o) => add('row', cells, o),
        total: (cells, o) => add(o && o.strong ? 'strong' : 'total', cells, o),
        gap: () => add('gap', []),
        // The sheet, as a builder returns it, with its columns and pages left to fit.
        sheet() {
          const n = Math.max(1, ...rows.map(x => x.cells.length)), cells = {};
          rows.forEach((x, i) => {
            const r = i + 1, one = ONE.includes(x.kind), look = LOOK[x.kind] || {}, under = TOTAL.includes(x.kind) && i > 0 && TOTAL.includes(rows[i - 1].kind);
            const span = x.kind === 'gap' ? 0 : one ? 1 : n;
            for (let c = 0; c < span; c++) {
              const v = x.cells[c], given = v !== null && v !== undefined && v !== '';
              const own = v !== null && typeof v === 'object' ? v : { input: given ? v : '' }, col = one || x.kind === 'band' ? {} : cols[c] || {};
              const cell = { input: own.input === undefined || own.input === null ? '' : own.input };
              const style = merged(look.style, x.o.style, own.style);
              if (style) cell.style = style;
              const bg = own.bg !== undefined ? own.bg : x.o.bg !== undefined ? x.o.bg : look.bg;
              const border = own.border !== undefined ? own.border : x.o.border !== undefined ? x.o.border : under ? '' : look.border;
              if (bg) cell.bg = bg;
              if (border) cell.border = border;
              const align = own.align || x.o.align || col.align, fmt = own.fmt || col.fmt;
              if (align && cell.input !== '') cell.align = align;
              if (fmt && cell.input !== '') cell.fmt = fmt;
              if (own.cls) cell.cls = own.cls;
              if ((one || x.kind === 'band') && c === 0) cell.spill = true;
              if (col.wrap && typeof cell.input === 'string' && cell.input[0] !== '=') cell.input = wrap(cell.input, col.wrap - 10, fontOf(cell.style));
              if (cell.input !== '' || Object.keys(cell).length > 1) cells[colName(c) + r] = cell;
            }
          });
          rows.forEach((x, i) => {
            const r = i + 1, last = i === rows.length - 1;
            const kept = !last && (['title', 'heads', 'band'].includes(x.kind) || x.kind === 'note' || x.o.keep || rows[i + 1].kind === 'note' && i + 1 === rows.length - 1);
            if (!kept && x.kind !== 'heads') return;
            const a = cells['A' + r] || (cells['A' + r] = { input: '' });
            if (kept) a.keep = 'next';
            if (x.kind === 'heads') a.heads = true;
          });
          return { name, rows: rows.length, widths: 'fit', cells };
        },
      };
      if (opts.title) t.title(opts.title);
      if (opts.note) t.note(opts.note);
      return t;
    }

    // Markup for figures. esc escapes text for an attribute or an element; num writes a number with
    // at most one decimal and no trailing zero; el writes an element, with its attributes in the order
    // given (null, undefined and false left out) and its children, which are markup already; text
    // writes a <text>, a line of the text, or of a list, to a <tspan>, spaced as a cell's lines are.
    const esc = s => String(s).replace(/[&<>"]/g, c => c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;');
    const num = v => { const n = Math.round(+v * 10) / 10; return String(n === 0 ? 0 : n); };
    function el(name, attrs, ...children) {
      let s = '<' + name;
      for (const [k, v] of Object.entries(attrs || {})) if (v !== null && v !== undefined && v !== false) s += ' ' + k + '="' + (typeof v === 'number' ? num(v) : esc(v)) + '"';
      const body = children.flat(Infinity).filter(c => c !== null && c !== undefined && c !== false).join('');
      return s + (body ? '>' + body + '</' + name + '>' : '/>');
    }
    function text(x, y, t, attrs) {
      const a = attrs || {}, lines = Array.isArray(t) ? t.map(String) : String(t).split('\n');
      if (lines.length === 1) return el('text', { x, y, ...a }, esc(lines[0]));
      const size = parseFloat(a['font-size']) > 0 ? parseFloat(a['font-size']) : FONT, pitch = Math.max(15, Math.round(size * 15 / FONT));
      let down = 0;
      const parts = lines.map((line, i) => {
        if (i) down += pitch;
        if (!line) return '';
        const part = el('tspan', { x, dy: down || null }, esc(line));
        down = 0;
        return part;
      });
      return el('text', { x, y, ...a }, ...parts);
    }

    // lib.stepLoop: a figure as a loop of steps, each a window [start, end] of seconds, back to back
    // from 0, with SMIL alone. group(steps, body) shows body during those steps, fading it in and out
    // with the loop; stepBar draws the steps' names, and controls a pause and play button and a
    // progress bar. Pause holds the step shown, play goes on from it, and a step's name holds that
    // step. Animations that aren't tied to a step keep running while one is held. The controls are
    // links to SMIL triggers, which work where the file is opened as a page of its own; through <img>
    // the loop plays and the controls do nothing. styles is their hover rules, for the file's styles.
    function stepLoop(name, phases, options) {
      const o = options || {}, P = phases.map(([a, b]) => [+a, +b]), T = P.length ? P[P.length - 1][1] : 0, F = o.fade === undefined ? 0.45 : +o.fade;
      if (!P.length || P[0][0] !== 0 || P.some(([a, b], k) => !(b > a) || k && P[k - 1][1] !== a)) throw new Error('a loop\'s steps run back to back from 0 s');
      const steps = P.map((p, k) => k), hold = steps.map(k => name + '_hold' + k + '.begin'), play = steps.map(k => name + '_play' + k + '.begin').join('; ');
      // A loop signal, as [t, v] points over the loop: its value just after, or just before, s.
      const value = (pts, s, after, discrete) => {
        if (discrete) return pts.filter(([t]) => after ? t <= s : t < s).pop()[1];
        for (let i = 0; i + 1 < pts.length; i++) {
          const [t0, v0] = pts[i], [t1, v1] = pts[i + 1];
          if (after ? t0 <= s && s < t1 : t0 < s && s <= t1) return v0 + (v1 - v0) * (s - t0) / (t1 - t0);
        }
        return pts[pts.length - 1][1];
      };
      // The same signal started s seconds in.
      const rotate = (pts, s, discrete) => s === 0 ? pts : [[0, value(pts, s, true, discrete)], ...pts.filter(([t]) => t > s).map(([t, v]) => [t - s, v]),
        ...pts.filter(([t]) => t < s).map(([t, v]) => [t + T - s, v]), [T, value(pts, s, false, discrete)]];
      // attr animated along the signal. Play can't seek SMIL's clock, so there is a copy started at
      // each step, which that step's play begins; the copy begun last wins.
      const looped = (attr, pts, discrete) => steps.map(k => {
        const q = rotate(pts, P[k][0], discrete);
        return el('animate', { attributeName: attr, begin: k ? name + '_play' + k + '.begin' : '0s; ' + name + '_play0.begin', dur: num(T) + 's', repeatCount: 'indefinite',
          calcMode: discrete ? 'discrete' : null, values: q.map(([, v]) => discrete ? v : num(v)).join(';'), keyTimes: q.map(([t]) => (t / T).toFixed(4)).join(';') });
      }).join('');
      // Sets that pin attr at valueOf(k) while step k is held, until another step is held or play is
      // clicked. Without indefinite in the end list, Chrome won't begin a set again once a trigger
      // has ended it.
      const held = (attr, valueOf) => [...new Set(steps.map(valueOf))].map(v => el('set', { attributeName: attr, to: v,
        begin: steps.filter(k => valueOf(k) === v).map(k => hold[k]).join('; '), end: [...steps.filter(k => valueOf(k) !== v).map(k => hold[k]), play, 'indefinite'].join('; ') })).join('');
      const fade = windows => {
        let pts = [[0, 0]];
        for (const [t0, t1] of windows) {
          if (t0 === 0) pts = [[0, 1]]; else pts.push([t0, 0], [t0 + F, 1]);
          if (t1 === T) pts.push([T, 1]); else pts.push([t1 - F, 1], [t1, 0]);
        }
        if (pts[pts.length - 1][0] !== T) pts.push([T, 0]);
        return pts;
      };
      // body during the given steps, counted from 0, and while one of them is held.
      const group = (list, body) => {
        const on = [...new Set(list)].sort((a, b) => a - b), windows = [];
        for (const k of on) { const w = windows[windows.length - 1]; if (w && w[1] === P[k][0]) w[1] = P[k][1]; else windows.push([...P[k]]); }
        return '<g opacity="' + (windows[0][0] === 0 ? 1 : 0) + '">' + looped('opacity', fade(windows)) + held('opacity', k => on.includes(k) ? '1' : '0') + '\n' + body + '\n</g>';
      };
      const ink = o.ink || '#1f2328', muted = o.muted || '#8c959f', color = o.color || '#257de0';
      // The steps' names in a row from x, width wide, on baseline y: the current one bold and
      // underlined. Draw it after the content, so that the names' targets are on top.
      const stepBar = (labels, x, width, y, size = 12) => {
        const slot = width / P.length, out = [];
        labels.forEach((label, k) => {
          const cx = x + slot * (k + 0.5);
          out.push(text(cx, y, label, { 'font-size': size, fill: muted, 'text-anchor': 'middle' }));
          out.push(group([k], el('rect', { x: cx - slot / 2 + 2, y: y - 1.25 * size, width: slot - 4, height: 1.75 * size, fill: '#fff' }) +
            text(cx, y, label, { 'font-size': size, fill: ink, 'text-anchor': 'middle', 'font-weight': 'bold' }) +
            el('rect', { x: cx - slot / 2 + 6, y: y + 0.75 * size, width: slot - 12, height: 4, rx: 2, fill: color })));
        });
        steps.forEach(k => out.push(el('a', { href: '#' + name + '_hold' + k }, el('rect', { class: 'loop-hit', x: x + slot * k + 2, y: y - 1.4 * size, width: slot - 4, height: 2.8 * size, rx: 4, fill: '#000', 'fill-opacity': 0 }))));
        return out.join('\n');
      };
      // The pause and play button centred at (x, y), a progress bar from trackX, trackWidth long, and
      // the triggers that every control links to: a figure needs it once.
      const controls = (x, y, trackX, trackWidth) => {
        const triggers = ['hold', 'play'].flatMap(t => steps.map(k => el('set', { id: name + '_' + t + k, attributeName: 'x', to: 0, dur: '0.01s', begin: 'indefinite' }))).join('');
        const out = [el('rect', { width: 0, height: 0 }, triggers), el('rect', { x: trackX, y: y - 1.5, width: trackWidth, height: 3, rx: 1.5, fill: '#eee' }),
          el('rect', { x: trackX, y: y - 1.5, width: 0, height: 3, rx: 1.5, fill: '#bbb' }, looped('width', [[0, 0], [T, trackWidth]]), held('width', k => num(trackWidth * P[k][0] / T)))];
        const pause = `M${num(x - 5)} ${num(y - 6)}h3.5v12h-3.5zM${num(x + 1.5)} ${num(y - 6)}h3.5v12h-3.5z`, playIcon = `M${num(x - 3.5)} ${num(y - 7)}L${num(x + 7)} ${num(y)}L${num(x - 3.5)} ${num(y + 7)}z`;
        // The icon is inside the link, so that it takes the click too.
        const button = (trigger, icon, anims) => el('a', { href: '#' + name + '_' + trigger }, el('g', { class: 'loop-btn', visibility: 'hidden' },
          el('circle', { cx: x, cy: y, r: 13, fill: '#f2f2f2', stroke: '#c8c8c8' }), el('path', { d: icon, fill: '#555555' }), anims));
        // One pause button for each step, so that a click knows which step to hold.
        steps.forEach(k => {
          const [t0, t1] = P[k], shown = [...(t0 ? [[0, 'hidden']] : []), [t0, 'visible'], ...(t1 < T ? [[t1, 'hidden']] : [])];
          out.push(button('hold' + k, pause, looped('visibility', shown, true) + held('visibility', () => 'hidden')));
        });
        steps.forEach(k => out.push(button('play' + k, playIcon, held('visibility', j => j === k ? 'visible' : 'hidden'))));
        return out.join('\n');
      };
      return { group, stepBar, controls, styles: '.loop-btn:hover circle{fill:#e2e2e2}.loop-hit:hover{fill-opacity:.06}' };
    }
    return { textWidth, wrap, fontOf, merged, table, esc, num, el, text, stepLoop };
  }
  const LIB = builderLib();
  // The declarations of the file's styles for each class, from its rules whose selector is a class,
  // as .note or text.note, the later winning; and a cell's font for its width: its classes'
  // declarations, then its style's. Row heights read only the style (fontSize).
  const classRules = new Map();
  function classesOf(css) {
    if (!classRules.has(css)) {
      const m = new Map();
      for (const [, sel, body] of String(css || '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        for (const one of sel.split(',')) { const k = /^\s*(?:text)?\.([A-Za-z_][A-Za-z0-9_-]*)\s*$/.exec(one); if (k) m.set(k[1], LIB.merged(m.get(k[1]), body)); }
      }
      classRules.set(css, m);
    }
    return classRules.get(css);
  }
  const fontFor = (css, c) => { const m = classesOf(css); return LIB.fontOf(LIB.merged(...String(c.cls || '').split(/\s+/).map(n => m.get(n)), c.style)); };

  // ---- the sandbox ------------------------------------------------------------------------------
  // Formulas run in a worker, started by a sandboxed iframe (opaque origin) whose policy forbids
  // every fetch, so a formula cannot reach the network, the page or the file system. The worker is
  // replaced if a recalculation takes longer than LIMIT_MS.

  function frameMain() {
    let src = null, worker = null, job = null;
    const queue = [];
    const start = () => { worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))); };
    const done = r => { parent.postMessage(r, '*'); job = null; next(); };
    const next = () => {
      if (job || !queue.length) return;
      const j = job = queue.shift();
      const timer = setTimeout(() => { worker.terminate(); start(); done({ id: j.id, timeout: true }); }, j.limit);
      worker.onmessage = e => { if (job === j) { clearTimeout(timer); done({ id: j.id, vals: e.data }); } };
      worker.postMessage(j.sheets);
    };
    onmessage = e => {
      if (e.source !== parent) return;
      if (!src) { src = e.data.src; start(); }
      queue.push(e.data);
      next();
    };
  }

  function workerMain(builderLib) {
    const REF = /^\$?([A-Z]{1,2})\$?([1-9][0-9]{0,4})$/;
    const RANGE = /^\$?([A-Z]{1,2})\$?([1-9][0-9]{0,4})_\$?([A-Z]{1,2})\$?([1-9][0-9]{0,4})$/;
    const NUM = /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i;
    const colIndex = s => s.length === 1 ? s.charCodeAt(0) - 65 : (s.charCodeAt(0) - 64) * 26 + s.charCodeAt(1) - 65;
    const colName = i => i < 26 ? String.fromCharCode(65 + i) : String.fromCharCode(64 + Math.floor(i / 26), 65 + i % 26);
    class Err { constructor(e) { this.e = e; } }
    const nums = a => a.flat(Infinity).filter(v => typeof v === 'number');
    const sum = a => nums(a).reduce((s, v) => s + v, 0);
    const scaled = (x, d, f, k) => Math.sign(x) * f(Math.abs(x) * 10 ** d * k) / 10 ** d;
    const F = {
      SUM: (...a) => sum(a),
      MIN: (...a) => Math.min(...nums(a)),
      MAX: (...a) => Math.max(...nums(a)),
      COUNT: (...a) => nums(a).length,
      AVERAGE: (...a) => sum(a) / nums(a).length,
      ROUND: (x, d = 0) => scaled(x, d, Math.round, 1 + Number.EPSILON),
      ROUNDUP: (x, d = 0) => scaled(x, d, Math.ceil, 1 - Number.EPSILON),
      ROUNDDOWN: (x, d = 0) => scaled(x, d, Math.floor, 1 + Number.EPSILON),
      CEILING: (x, s = 1) => Math.ceil(x / s - 1e-12) * s,
      FLOOR: (x, s = 1) => Math.floor(x / s + 1e-12) * s,
      ABS: x => Math.abs(x),
      SQRT: x => Math.sqrt(x),
      IF: (c, a, b) => c ? a : b,
      AND: (...a) => a.flat(Infinity).every(Boolean),
      OR: (...a) => a.flat(Infinity).some(Boolean),
      NOT: x => !x,
    };
    // Each sheet is {name, named, chart, inputs, object}: named says whether formulas can name it, as in
    // Costs.B4, and chart that it has no cells. An object sheet's object is {text}, its JSON, or {bad:
    // true} when that isn't valid; a formula reads it by its name, as Cafe.orders[0], frozen, and one
    // that isn't valid gives #ERR.
    // Every sheet is calculated in the one job, so a formula on one sheet can use another's cells.
    // A job that is {builder, version, data} runs a file's builder instead: the body of a function of
    // lib, whose lib.data is the JSON data, the object of the sheet the builder reads, frozen. With
    // draw, {figure's name: its data}, it calls each of those figures' draw instead, and gives their
    // drawings. With check, the text of other JSON, it calls the result's validate with its object,
    // frozen, and gives its answer: null, or a message, which a throw's message is too. An error's line
    // is its line in the builder, from the stack of the function Chrome made of it, whose first two
    // lines are its own.
    const freeze = v => { if (v && typeof v === 'object') { Object.values(v).forEach(freeze); Object.freeze(v); } return v; };
    onmessage = e => {
      if (!Array.isArray(e.data)) {
        const job = e.data, L = builderLib();
        let r, parsed = false;
        try {
          const data = job.data === null || job.data === undefined ? null : freeze(JSON.parse(job.data));
          parsed = true;
          const lib = Object.freeze({ version: job.version, colName, colIndex, cellId: (r, c) => colName(c) + r, textWidth: L.textWidth, wrap: L.wrap, table: L.table,
            el: L.el, text: L.text, esc: L.esc, num: L.num, stepLoop: L.stepLoop, data });
          const out = new Function('lib', job.builder)(lib), figs = out && Array.isArray(out.sheets) ? out.sheets.filter(s => s && s.figure && typeof s.figure === 'object') : [];
          if (typeof job.check === 'string') {
            if (!out || typeof out.validate !== 'function') throw new TypeError('its result has no validate function');
            let why;
            try { why = out.validate(freeze(JSON.parse(job.check))); } catch (x) { why = x && x.message ? x.message : String(x); }
            r = { why: why === null || why === undefined ? null : String(why) };
          } else if (job.draw) {
            const drawings = {};
            for (const s of figs) {
              if (!Object.hasOwn(job.draw, s.name) || typeof s.figure.draw !== 'function') continue;
              const svg = s.figure.draw(job.draw[s.name].map(x => x && Object.hasOwn(x, 'object') ? freeze(x.object) : x));
              if (typeof svg !== 'string') throw new TypeError(`figure ${s.name}: draw returns the drawing as text, not ${typeof svg}`);
              drawings[s.name] = svg;
            }
            r = { drawings };
          } else {
            for (const s of figs) if (typeof s.figure.draw === 'function') s.figure = { ...s.figure, draw: true };
            r = { out: out && typeof out.validate === 'function' ? { ...out, validate: true } : out };
          }
        } catch (x) {
          const m = /<anonymous>:(\d+):\d+/.exec(x && x.stack || '');
          r = !parsed ? { error: 'its data is not JSON: ' + x.message, line: 0 } : { error: x && x.message ? x.name + ': ' + x.message : String(x), line: m ? m[1] - 2 : 0 };
        }
        try { postMessage(r); } catch (x) { postMessage({ error: 'it returned something that is not plain data: ' + x.message, line: 0 }); }
        return;
      }
      // reads holds, for each formula, the cells it read as it was calculated, as [sheet, id] pairs
      // run together: what the status that follows the data follows (markUses).
      const sheets = e.data, each = () => sheets.map(() => Object.create(null));
      const vals = each(), state = each(), compiled = each(), reads = each(), named = Object.create(null), calculating = [];
      const result = v => {
        if (typeof v === 'number') { if (isFinite(v)) return v; throw new Err('#NUM'); }
        if (typeof v === 'string' || typeof v === 'boolean') return v;
        if (v === null || v === undefined) return null;
        throw new Err('#VALUE');
      };
      // Cell id of sheet i.
      const get = (i, id) => {
        const st = state[i], vs = vals[i], by = calculating[calculating.length - 1];
        if (by) (reads[by[0]][by[1]] || (reads[by[0]][by[1]] = [])).push(i, id);
        if (st[id] === 1) throw new Err('#CYCLE');
        if (st[id] !== 2) {
          st[id] = 1;
          let v;
          try {
            const s = sheets[i].inputs[id];
            if (!s) v = null;
            else if (s[0] === '=') {
              const f = compiled[i][id] || (compiled[i][id] = new Function('$s', 'with($s){return(' + s.slice(1) + '\n)}'));
              calculating.push([i, id]);
              try { v = result(f(scopes[i])); } finally { calculating.pop(); }
            } else v = NUM.test(s) ? Number(s) : s[0] === "'" ? s.slice(1) : s;
          } catch (x) { v = x instanceof Err ? x : new Err('#ERR'); }
          st[id] = 2;
          vs[id] = v;
        }
        if (vs[id] instanceof Err) throw vs[id];
        return vs[id];
      };
      const range = (i, m) => {
        const c0 = colIndex(m[1]), c1 = colIndex(m[3]), r0 = +m[2], r1 = +m[4], out = [];
        if ((Math.abs(c1 - c0) + 1) * (Math.abs(r1 - r0) + 1) > 100000) throw new Err('#REF');
        for (let r = Math.min(r0, r1); r <= Math.max(r0, r1); r++) {
          for (let c = Math.min(c0, c1); c <= Math.max(c0, c1); c++) out.push(get(i, colName(c) + r));
        }
        return out;
      };
      // A cell or a range of sheet i; any other name, REF_ERROR among them, is #REF, and so is every
      // name on a chart sheet, which has no cells.
      const cells = (i, k) => {
        if (sheets[i].chart) throw new Err('#REF');
        let m = RANGE.exec(k);
        if (m) return range(i, m);
        m = REF.exec(k);
        if (m) return get(i, m[1] + m[2]);
        throw new Err('#REF');
      };
      // A sheet by its name, as in Costs.B4: its properties are its cells and ranges. An object sheet's
      // name is its object.
      const objects = Object.create(null);
      const object = i => {
        const o = sheets[i].object;
        if (o.bad) throw new Err('#ERR');
        if (!Object.hasOwn(o, 'value')) o.value = freeze(JSON.parse(o.text));
        return o.value;
      };
      sheets.forEach((sh, i) => {
        if (!sh.named) return;
        if (sh.object) objects[sh.name] = i;
        else named[sh.name] = new Proxy(Object.create(null), { get: (t, k) => typeof k === 'string' ? cells(i, k) : undefined });
      });
      const scopes = sheets.map((sh, i) => new Proxy(Object.create(null), {
        has: (t, k) => typeof k === 'string' && (Object.hasOwn(F, k) || k in named || k in objects || k === 'REF_ERROR' || REF.test(k) || RANGE.test(k)),
        get: (t, k) => {
          if (typeof k !== 'string') return undefined;
          if (Object.hasOwn(F, k)) return F[k];
          if (k in named) return named[k];
          if (k in objects) return object(objects[k]);
          return k === 'REF_ERROR' || REF.test(k) || RANGE.test(k) ? cells(i, k) : undefined;
        },
      }));
      postMessage({ vals: sheets.map((sh, i) => {
        const out = {};
        for (const id of Object.keys(sh.inputs)) {
          try { get(i, id); } catch (x) {}
          out[id] = vals[i][id] instanceof Err ? { e: vals[i][id].e } : vals[i][id];
        }
        return out;
      }), reads });
    };
  }

  function sandbox(container) {
    const frame = document.createElementNS(XH, 'iframe');
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.setAttribute('style', 'width:1px;height:1px;border:0;opacity:0');
    frame.setAttribute('srcdoc', `<!doctype html><meta http-equiv="Content-Security-Policy" content="${CSP}"><script>(${frameMain})()</` + 'script>');
    const ready = new Promise(ok => frame.addEventListener('load', ok));
    const waiting = new Map();
    let n = 0;
    addEventListener('message', e => {
      if (e.source !== frame.contentWindow || !e.data) return;
      const w = waiting.get(e.data.id);
      if (w) { waiting.delete(e.data.id); w(e.data); }
    });
    container.appendChild(frame);
    const src = `(${workerMain})(${builderLib})`;
    const post = (payload) => new Promise(ok => {
      waiting.set(++n, ok);
      frame.contentWindow.postMessage({ id: n, src, sheets: payload, limit: LIMIT_MS }, '*');
    });
    // Recalculate every cell of a document's sheets, all in one job, since a formula can use another
    // sheet's cells; resolves to {id: value} for each sheet.
    const run = async sheets => {
      await ready;
      const job = sheets.map(sh => {
        const inputs = {};
        for (const [id, c] of Object.entries(sh.cells)) if (c.input) inputs[id] = c.input;
        return { name: sh.name, named: namable(sh.name), chart: cellless(sh), inputs, object: sh.object ? (objectOf(sh).why ? { bad: true } : { text: sh.object.text }) : null };
      });
      const r = await post(job), got = r.timeout ? { vals: [], reads: [] } : r.vals;
      const out = job.map(({ inputs }, i) => {
        const vals = {};
        for (const [id, s] of Object.entries(inputs)) {
          vals[id] = r.timeout ? (s[0] === '=' ? { e: '#TIMEOUT' } : constant(s)) : clean((got.vals[i] || {})[id]);
        }
        return vals;
      });
      // What each formula read, for markUses: for each sheet, {id: [sheet, id, ...]}.
      out.reads = got.reads;
      return out;
    };
    // Run a builder once, with its data's text: resolves to {out} or {error, line}; with draw, to
    // {drawings}; with check, to {why}.
    run.build = async (code, data, draw, check) => {
      await ready;
      const r = await post({ builder: code, version: VERSION, data: data == null ? null : data, draw: draw || null, check: check == null ? null : check });
      return r.timeout ? { error: `it ran longer than ${LIMIT_MS / 1000} s`, line: 0 } : r.vals;
    };
    return run;
  }
  // Runs a document's builder twice and gives its sheets as the model has them; throws an Error whose
  // message starts "builder:N:", N being the line in the builder where it went wrong, or 0.
  async function runBuilder(calc, code, data) {
    const a = await calc.build(code, data);
    if (a.error) throw new Error(`builder:${a.line || 0}: ${a.error}`);
    const b = await calc.build(code, data);
    if (b.error || JSON.stringify(a.out) !== JSON.stringify(b.out)) throw new Error('builder:0: it gave a different result each time it ran; a builder may not use the clock or random numbers');
    const made = builtModel(a.out);
    if (made.why) throw new Error(`builder:0: ${made.why}`);
    return made;
  }
  // The validator's answer for the JSON text, from the builder run with data: null, or why it refuses
  // it. It runs twice, and must give the same answer both times.
  async function runCheck(calc, code, data, text) {
    const a = await calc.build(code, data, null, text);
    if (a.error) throw new Error(`builder:${a.line || 0}: ${a.error}`);
    const b = await calc.build(code, data, null, text);
    if (b.error || a.why !== b.why) throw new Error('builder:0: its validate gave a different answer each time it ran; it may not use the clock or random numbers');
    return a.why;
  }
  // The text of the JSON that d's builder reads as lib.data, or null when it reads none. A builder that
  // names a sheet that isn't an object sheet whose JSON is valid fails.
  function dataText(d) {
    if (!d.reads) return null;
    const sh = d.sheets.find(x => x.name === d.reads);
    if (!sh || !sh.object) throw new Error(`builder:0: it reads ${d.reads}, which is not an object sheet`);
    const why = objectOf(sh).why;
    if (why) throw new Error(`builder:0: the JSON of the object sheet it reads, ${d.reads}, isn't valid: ${why}`);
    return sh.object.text;
  }
  // What a builder may not make, and what it must give: no sheet of the name of an object sheet, and a
  // validator when it reads one that isn't read-only, which must take that sheet's data. Throws as
  // runBuilder does; with lenient, as in the editor, a missing validator only makes the sheet read-only
  // there.
  async function checkMade(calc, d, made, lenient) {
    const own = made.sheets.find(m => d.sheets.some(sh => sh.name === m.name && sh.object));
    if (own) throw new Error(`builder:0: it makes ${own.name}, which is an object sheet`);
    const data = dataText(d), sh = d.reads && d.sheets.find(x => x.name === d.reads);
    if (sh && !sh.object.readonly && !made.validate) {
      if (lenient) return;
      throw new Error(`builder:0: it reads the object sheet ${d.reads}, which isn't read-only, so it gives validate, a function that returns null for data it can use, or a message`);
    }
    const why = made.validate && data !== null ? await runCheck(calc, d.builder, data, data) : null;
    if (why) throw new Error(`builder:0: its validate refuses the data in ${d.reads}: ${why}`);
  }
  // The drawings of the figures drawn from sheets: runs the builder twice more, calling each draw in
  // jobs ({name: data}), which must give the same drawing both times.
  async function runDraws(calc, code, data, jobs) {
    const a = await calc.build(code, data, jobs);
    if (a.error) throw new Error(`builder:${a.line || 0}: ${a.error}`);
    const b = await calc.build(code, data, jobs);
    if (b.error || JSON.stringify(a.drawings) !== JSON.stringify(b.drawings)) throw new Error('builder:0: a figure\'s draw gave a different drawing each time it ran; it may not use the clock or random numbers');
    return a.drawings;
  }

  const api = { version: VERSION, parse, serialize, table, display, moveRefs, shiftRefs, renameRefs };
  window.SvgSheet = api;

  // ---- on the command line: an HTML page that only computes -------------------------------------

  if (document.documentElement.localName !== 'svg') {
    let calc = null;
    // Errors name their sheet and cell, as in Costs.B4.
    const errorsOf = (d, vals) => [...d.sheets.flatMap((sh, i) => Object.keys(vals[i]).filter(id => vals[i][id] && typeof vals[i][id] === 'object')
      .map(id => [sh.name + '.' + id, vals[i][id].e])), ...chartErrors(d, vals)];
    const recalc = async text => {
      calc = calc || sandbox(document.body);
      const d = parse(text), vals = await calc(d.sheets);
      settle(d, vals);
      return { d, vals };
    };
    const warningsOf = (d, vals) => [...overflows(d, vals), ...unnamable(d), ...chartWarnings(d, vals)];
    // The builder's sheets, and its figures' drawings. An error names a line of the file: line N of
    // the builder is N lines below the line its block starts on.
    const fromBuilder = async (text, work) => {
      try { return await work(); } catch (x) {
        const m = /^builder:(\d+): ([\s\S]*)$/.exec(x.message), start = text.split('\n').findIndex(l => /^<metadata class="ss-builder"[ >]/.test(l));
        if (!m) throw x;
        throw new Error(+m[1] && start >= 0 ? `the builder, line ${start + 1 + +m[1]}: ${m[2]}` : `the builder: ${m[2]}`);
      }
    };
    const build = (d, text) => fromBuilder(text, async () => { const made = await runBuilder(calc, d.builder, dataText(d)); await checkMade(calc, d, made); return made; });
    const draw = (d, vals, made, text) => fromBuilder(text, () => drawFigures(d, vals, made, jobs => runDraws(calc, d.builder, dataText(d), jobs)));
    const driftLines = drift => [...Object.entries(drift.sheets).map(([name, lines]) => `${drift.figures.includes(name) ? 'figure' : 'sheet'} ${name} differs from its builder: ${lines.join('; ')}`),
      ...drift.file.map(line => `the file differs from its builder: ${line}`),
      ...drift.missing.map(name => drift.figures.includes(name) ? `the builder draws figure ${name}, which the file lacks` : `the builder makes sheet ${name}, which the file lacks`)];
    // Each page that uses diverged data, once, in the order of the tabs, with the first diverged
    // sheet whose changed cells it uses.
    const usesLines = (d, uses) => {
      const first = new Map();
      for (const x of Object.values(uses).flat()) if (!first.has(x.page)) first.set(x.page, x.line);
      return d.sheets.filter(sh => first.has(sh.name)).map(sh => first.get(sh.name));
    };
    // The sheet named name, or the first.
    const pick = (d, name) => {
      const i = name ? d.sheets.findIndex(sh => sh.name === name) : 0;
      if (i < 0) throw new Error(`no sheet is named ${name}; the sheets are ${d.sheets.map(sh => sh.name).join(', ')}`);
      return i;
    };
    // drift lists the built sheets that differ from what the builder makes, uses the pages that use
    // their changed cells, and stale the figures whose drawing in the file isn't what the builder draws.
    api.recalcText = async (text, engineLine) => {
      const { d, vals } = await recalc(text);
      let drift = [], uses = [], stale = [];
      if (d.builder) {
        const made = await build(d, text), marks = markBuilt(d, vals, made);
        stale = await draw(d, vals, made, text);
        drift = driftLines(marks);
        uses = usesLines(d, markUses(d, vals, made));
      }
      return { text: serialize(d, vals, engineLine), errors: [...errorsOf(d, vals), ...figureErrors(d)], warnings: warningsOf(d, vals), drift, uses, stale, broken: objectErrors(d) };
    };
    // Rebuild every built sheet and figure from the builder; changed says which were rebuilt or added.
    // With inSync, only the sheets that were in sync are rebuilt, as upgrade does, and the page, the
    // styles and the grid too when one was: they were in sync with it. With data, the text of a JSON
    // file, the object sheet that the builder reads holds that text first, kept as it is. A builder that
    // reads none then reads a new read-only one (addData).
    api.buildText = async (text, engineLine, opts) => {
      calc = calc || sandbox(document.body);
      const d = parse(text), o = opts || {};
      if (!d.builder) throw new Error('the file has no builder');
      if (typeof o.data === 'string') {
        const data = o.data.replace(/\r\n?/g, '\n').replace(/\n+$/, ''), why = readJson(data).why, sh = d.reads && d.sheets.find(x => x.name === d.reads && x.object);
        if (why) throw new Error(`the data is not JSON: ${why}`);
        if (sh) sh.object.text = data; else addData(d, data);
      }
      const made = await build(d, text), before = new Map(d.sheets.map(sh => [sh.name, shape(sh)]));
      const only = o.inSync ? d.sheets.filter(sh => sh.built === 'in-sync').map(sh => sh.name) : null;
      const removed = applyBuild(d, made, only);
      if (only && only.length) applySettings(d, made);
      const vals = await calc(d.sheets);
      settle(d, vals);
      const fitted = fitBuilt(d, vals);
      if (fitted && fitted.max && fitted.widest !== null && fitted.w > fitted.max) throw new Error(`builder:0: the page would be ${fitted.w} px wide, more than its maxWidth, ${fitted.max} px, since ${fitted.widest} is that wide`);
      const marks = markBuilt(d, vals, made);
      await draw(d, vals, made, text);
      const uses = usesLines(d, markUses(d, vals, made));
      const changed = made.sheets.map(m => m.name).filter(name => d.sheets.some(x => x.name === name) && before.get(name) !== shape(d.sheets.find(x => x.name === name))).map(name => (before.has(name) ? 'rebuilt ' : 'added ') + name);
      return { text: serialize(d, vals, engineLine), changed, removed, errors: [...errorsOf(d, vals), ...figureErrors(d)], warnings: warningsOf(d, vals), drift: driftLines(marks), uses, broken: objectErrors(d) };
    };
    // A chart sheet shows what it plots, or with inputs its settings; a figure its size and alt text;
    // and an object sheet its JSON, as its block holds it.
    api.tableText = async (text, inputs, name) => {
      const { d, vals } = await recalc(text), i = pick(d, name), sh = d.sheets[i];
      if (sh.object) return { object: { name: sh.name, text: sh.object.text } };
      return sh.figure ? { figure: { name: sh.name, w: sh.figure.w, h: sh.figure.h, alt: sh.figure.alt } } : sh.chart ? chartGrid(d, vals, i, inputs) : table(sh, vals[i], inputs);
    };
    api.csvText = async (text, name) => {
      const { d, vals } = await recalc(text), i = pick(d, name), sh = d.sheets[i];
      if (sh.figure) throw new Error(`sheet ${sh.name} is a figure, which has no values`);
      if (sh.object) throw new Error(`sheet ${sh.name} is an object sheet, whose JSON has no one table to print; show prints its JSON`);
      return sh.chart ? csvOf(chartGrid(d, vals, i, false)) : csv(sh, vals[i]);
    };
    return;
  }

  // ---- in a browser: the editing layer ----------------------------------------------------------

  const root = document.documentElement, me = document.currentScript;
  const engineLine = `<script data-engine="${me.getAttribute('data-engine')}" data-sha256="${me.getAttribute('data-sha256')}"><![CDATA[` +
    me.textContent + ']]' + '></' + 'script>';
  // The document, and the sheet being edited, model, whose values are vals. allVals holds every
  // sheet's values, in the document's order.
  const doc = parseDoc(root);
  let model = doc.sheets[0], allVals = [];
  let vals = {}, sel = { r: 1, c: 0, r2: 1, c2: 0 }, editing = null, active = null, pending = Promise.resolve(), drag = null, menuOpen = false, handle = null;
  // Whether the formula bar is expanded, and the most lines any cell's input has (render).
  let expanded = false, most = 1;
  // Ctrl+Z goes back through undo, and Ctrl+Y forward through redo, until the next change.
  const undo = [], redo = [];

  const el = (name, attrs, parent, ns) => {
    const e = document.createElementNS(ns || NS, name);
    for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v);
    if (parent) parent.appendChild(e);
    return e;
  };
  const ui = el('g', { id: 'ss-ui' });
  // No box in the editor's HTML is positioned: WebKit draws a positioned box in a foreignObject, and
  // takes its clicks there, as if the root's viewBox began at 0 0, away from where it lays it out.
  el('style', {}, ui).textContent = 'svg{user-select:none;-webkit-user-select:none}#ss-ui .sel{fill:rgba(9,105,218,.08);stroke:#0969da;stroke-width:2;pointer-events:none}' +
    '.bar{display:flex;align-items:center;gap:8px;height:100%;box-sizing:border-box;padding:0 6px;background:#f6f8fa;border-bottom:1px solid #d5d9de;font:13px Arial,Helvetica,sans-serif;color:#1f2328}' +
    // The formula box keeps 200 px however long the status line's message, which is cut off with an
    // ellipsis to make room. While the box holds an edit, the bar is .edit: the box shows it, and the
    // status line gives up its place to it. :focus would do in a window that is active, and not in
    // one that isn't (claim).
    '.name{min-width:44px;font-weight:bold}.f{flex:1;min-width:200px;box-sizing:border-box;height:24px;margin:0;padding:1px 6px;border:1px solid #d5d9de;border-radius:4px;background:#fff;color:inherit;font:13px/20px monospace;outline:none;resize:none;overflow:hidden;white-space:pre}.edit .f{border:2px solid #0969da;padding:0 5px}.st{min-width:0;overflow:hidden;text-overflow:ellipsis;color:#6e7781;white-space:nowrap}.edit .st{display:none}' +
    '.bar.x{align-items:flex-start;padding-top:3.5px}.bar.x>span{line-height:24px}.bar.x>button{margin-top:1.5px}' +
    'button,select{font:inherit;padding:2px 8px;border:1px solid #d5d9de;border-radius:4px;background:#fff;color:inherit;cursor:pointer}button:hover{background:#eaeef2}' +
    '.ed{display:block;box-sizing:border-box;width:100%;height:100%;margin:0;border:2px solid #0969da;font:13px/15px Arial,Helvetica,sans-serif;padding:1px 3px 0;outline:none;resize:none;overflow:hidden;white-space:pre}' +
    '.menus{display:inline-flex;align-items:flex-start;padding:0 6px 6px;font:13px Arial,Helvetica,sans-serif;color:#1f2328}' +
    '.menu{pointer-events:auto;box-sizing:border-box;min-width:140px;padding:4px 0;background:#fff;border:1px solid #d5d9de;border-radius:6px;box-shadow:0 4px 14px rgba(0,0,0,.18)}.menu+.menu{margin-left:-2px}' +
    '.mi{display:flex;align-items:center;width:100%;box-sizing:border-box;margin:0;padding:3px 12px 3px 0;border:0;border-radius:0;background:none;text-align:left;white-space:nowrap}' +
    '.mi::before{content:"";flex:none;width:22px;text-align:center}.mi[aria-checked=true]::before{content:"✓"}' +
    '.mi[data-key]::after,.mi.sub::after{margin-left:auto;padding-left:24px;color:#6e7781;font-size:11px}.mi[data-key]::after{content:attr(data-key)}.mi.sub::after{content:"▸"}' +
    '.mi:hover,.mi:focus-visible,.mi.on{background:#eaeef2;outline:none}.mi:disabled{color:#8c959f;background:none;cursor:default}' +
    '.menu .sep{height:1px;margin:4px 0;background:#d5d9de}.menu .cap{padding:2px 12px 4px 22px;color:#6e7781;font-size:11px;white-space:nowrap}' +
    '.menu .sws{display:grid;gap:4px;padding:4px 12px 4px 22px}.menu .sw{width:22px;height:22px;padding:0}' +
    '.menu .other{display:flex;align-items:center;gap:8px;padding:3px 12px 3px 22px;cursor:pointer}.menu input[type=color]{width:30px;height:22px;padding:0 2px;border:1px solid #d5d9de;border-radius:4px}' +
    '.bgrid{display:block;margin:4px 12px 2px 22px}.bgrid .vis{stroke:#afb8c1;stroke-width:1;stroke-dasharray:3 3}.bgrid .on .vis{stroke:#1f2328;stroke-width:2;stroke-dasharray:none}' +
    '.bgrid .heavy .vis{stroke:#1f2328;stroke-width:5;stroke-dasharray:none}.bgrid .mixed .vis{stroke:#8c959f;stroke-width:2.5;stroke-dasharray:4 2}.bgrid .na .vis{stroke:#eaeef2;stroke-dasharray:none}.bgrid .hit{stroke:transparent;stroke-width:12;cursor:pointer}' +
    '.bgrid .na .hit{pointer-events:none}.bgrid g:not(.na):hover .vis{stroke:#0969da}.menu .radios{display:flex;gap:14px;padding:2px 12px 6px 22px}.radios label{display:flex;align-items:center;gap:4px;cursor:pointer}' +
    '#ss-ui .fh{fill:#0969da;stroke:#fff;stroke-width:1;cursor:crosshair}#ss-ui .ft{fill:none;stroke:#0969da;stroke-width:1.5;stroke-dasharray:4 3;pointer-events:none}' +
    '#ss-ui .pg{fill:none;stroke:#8250df;stroke-width:1;stroke-dasharray:6 4;pointer-events:none}#ss-ui .km{fill:none;stroke:#8250df;stroke-width:1.5;pointer-events:none}' +
    '.tabs{display:flex;align-items:flex-end;gap:2px;height:100%;box-sizing:border-box;padding:0 6px;background:#f6f8fa;border-bottom:1px solid #d5d9de;font:12px Arial,Helvetica,sans-serif}' +
    // The tabs' strip hides what overflows it rather than scrolling it, since WebKit paints nothing in
    // a box that scrolls inside a foreignObject; the buttons and the wheel move it.
    '.strip{display:flex;align-items:flex-end;gap:2px;min-width:0;height:100%;overflow:hidden}' +
    '.pager{align-self:center;margin:0;padding:0 5px;font-size:11px;line-height:16px;color:#57606a}.pager:disabled{color:#afb8c1;background:#fff;cursor:default}' +
    '.tab{margin:0;padding:3px 10px;border:1px solid #d5d9de;border-bottom:0;border-radius:4px 4px 0 0;background:#eaeef2;color:#57606a;white-space:nowrap}.tab.on{background:#fff;color:#1f2328;font-weight:bold}' +
    '.tab.drift{color:#cf222e}.tab.drift::after{content:" \\2260"}.tab.uses{color:#9a6700}.tab.uses::after{content:" \\2260"}' +
    '.obj{display:block;box-sizing:border-box;width:100%;height:100%;margin:0;padding:6px 8px;border:0;background:#fff;color:#1f2328;font:13px/18px monospace;outline:none;resize:none;overflow:hidden;white-space:pre;tab-size:2}.obj[readonly]{background:#f6f8fa}' +
    // A read-only object sheet has a padlock before its name, in its tab's colour.
    '.tab.ro::before{content:"";display:inline-block;width:10px;height:11px;margin-right:5px;vertical-align:-1px;background:currentColor;' +
    'mask:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 14 16%27%3E%3Cpath d=%27M4 7V5a3 3 0 0 1 6 0v2%27 fill=%27none%27 stroke=%27%23000%27 stroke-width=%271.8%27/%3E%3Crect x=%271%27 y=%277%27 width=%2712%27 height=%279%27 rx=%271.5%27/%3E%3C/svg%3E") center/contain no-repeat}' +
    // A sheet that the builder makes has a screwdriver and a wrench before its name, in its tab's colour.
    '.tab.built::before{content:"";display:inline-block;width:11px;height:11px;margin-right:5px;vertical-align:-1px;background:currentColor;' +
    'mask:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 16 16%27%3E%3Cg fill=%27none%27 stroke=%27%23000%27 stroke-linecap=%27round%27%3E%3Cpath d=%27M3.2 3.2 9 9%27 stroke-width=%271.5%27/%3E%3Cpath d=%27M10 10l3 3%27 stroke-width=%273.2%27/%3E%3Cpath d=%27M3 13l6.2-6.2%27 stroke-width=%272.2%27/%3E%3Cpath d=%27M13.41 4.35A2.5 2.5 0 1 1 11.65 2.59%27 stroke-width=%272%27/%3E%3C/g%3E%3C/svg%3E") center/contain no-repeat}' +
    '.dlg{box-sizing:border-box;width:100%;height:100%;display:flex;align-items:flex-start;justify-content:center;padding:48px 16px;background:rgba(31,35,40,.25);font:13px Arial,Helvetica,sans-serif;color:#1f2328}' +
    '.dlg .box{box-sizing:border-box;max-width:600px;background:#fff;border:1px solid #d5d9de;border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.2);padding:12px 18px}' +
    '.dlg h3{margin:4px 0 8px;font-size:15px}.dlg h4{margin:12px 0 4px;font-size:13px}.dlg p{margin:0 0 8px;line-height:18px}.dlg ul{margin:0;padding-left:20px;line-height:18px}.dlg .btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}' +
    '.tabname{width:120px;margin:0;padding:2px 6px;border:2px solid #0969da;border-radius:4px 4px 0 0;font:12px Arial,Helvetica,sans-serif;outline:none}' +
    '.menu .pagef{display:grid;grid-template-columns:auto 64px auto;align-items:center;gap:4px 6px;padding:4px 12px 6px 22px;white-space:nowrap}.menu .pagef input{width:64px;font:inherit;padding:2px 4px;border:1px solid #d5d9de;border-radius:4px}.menu .pagef .apply{grid-column:1/-1;justify-self:start}' +
    '.chartf{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;width:100%;box-sizing:border-box;padding:6px;background:#f6f8fa;border-bottom:1px solid #d5d9de;font:12px Arial,Helvetica,sans-serif;color:#1f2328}' +
    '.chartf label{display:flex;align-items:center;gap:4px;white-space:nowrap}.chartf .brk{flex-basis:100%;height:0}.chartf select,.chartf button{font:inherit;padding:1px 6px}' +
    '.chartf input[type=text]{width:120px;font:inherit;padding:2px 4px;border:1px solid #d5d9de;border-radius:4px}.chartf input.n{width:56px}.chartf input.w{width:180px}';
  // The edge of the sheet's pages, which its pictures show and cut off at, and a line at each break
  // between two of its pages.
  const pageRect = el('rect', { class: 'pg', visibility: 'hidden' }, ui);
  const pageBreaks = el('path', { class: 'pg', d: '' }, ui);
  // A small mark in the heading of each row kept with the next, and an H in that of each row of
  // column heads, which only the editor draws.
  const keepMarks = el('path', { class: 'km', d: '' }, ui);
  const headsMarks = el('path', { class: 'km hm', d: '' }, ui);
  const selRect = el('rect', { class: 'sel' }, ui);
  // The fill handle at the selection's corner, and the outline of a fill being dragged.
  const fillRect = el('rect', { class: 'ft', visibility: 'hidden' }, ui);
  const handleRect = el('rect', { class: 'fh', width: 7, height: 7 }, ui);
  const barFo = el('foreignObject', { x: 0, y: -BAR, height: BAR }, ui);
  const bar = el('div', { class: 'bar' }, barFo, XH);
  const menuBtn = el('button', { type: 'button', title: 'Menu', class: 'mb' }, bar, XH);
  menuBtn.textContent = '☰';
  const nameBox = el('span', { class: 'name' }, bar, XH);
  // The formula bar edits the selected cell, as in other spreadsheets. Both editors are textareas,
  // since an <input> drops line breaks. The bar shows one line at a time until it is expanded
  // (layout), as Excel's can be, with the button after it or Ctrl+Shift+U.
  const formula = el('textarea', { rows: 1, wrap: 'off', spellcheck: 'false', class: 'f', title: 'The selected cell\'s input: click to edit it' }, bar, XH);
  const expandBtn = el('button', { type: 'button', class: 'xb' }, bar, XH);
  const status = el('span', { class: 'st' }, bar, XH);
  // The sheets' tabs, between the toolbar and the column letters. They sit in a strip as wide as the
  // row leaves it, with + after it, and the strip hides what doesn't fit. Then two buttons before it
  // each move it by half its width.
  const tabFo = el('foreignObject', { x: 0, y: -TABS, height: TABS }, ui);
  const tabs = el('div', { class: 'tabs' }, tabFo, XH);
  const pagers = [-1, 1].map(dir => {
    const b = el('button', { type: 'button', class: 'pager', title: dir < 0 ? 'Earlier sheets' : 'Later sheets' }, tabs, XH);
    b.style.display = 'none';
    b.textContent = dir < 0 ? '◂' : '▸';
    b.addEventListener('click', () => { tabStrip.scrollLeft += dir * Math.max(1, Math.round(tabStrip.clientWidth / 2)); pagersOn(); focusGrid(); });
    return b;
  });
  const tabStrip = el('div', { class: 'strip' }, tabs, XH);
  const addTab = el('button', { type: 'button', class: 'tab add', title: 'Insert sheet' }, tabs, XH);
  addTab.textContent = '+';
  // As a click on a tab does, + leaves the keyboard with the grid, so Ctrl+Z undoes the insert.
  addTab.addEventListener('click', () => { const r = insertSheet(); if (r) r.then(focusGrid); else focusGrid(); });
  // A chart sheet's form, between the tabs and its chart.
  const formFo = el('foreignObject', { x: 0, y: 0, width: 1, height: 0, visibility: 'hidden' }, ui);
  const form = el('div', { class: 'chartf' }, formFo, XH);
  const edFo = el('foreignObject', { visibility: 'hidden' }, ui);
  const input = el('textarea', { rows: 1, wrap: 'off', spellcheck: 'false', class: 'ed' }, edFo, XH);
  // An object sheet's JSON, in a box over its page (the object sheets section, in the editor).
  const objFo = el('foreignObject', { x: 0, y: 0, width: 1, height: 1, visibility: 'hidden' }, ui);
  const objBox = el('textarea', { wrap: 'off', spellcheck: 'false', class: 'obj', 'aria-label': 'JSON' }, objFo, XH);
  // While the menu is open, a transparent backdrop under it covers the sheet and the toolbar, so
  // that a click outside the menu's lists only closes it, as in a desktop program, and a click that
  // misses an item can't reach the sheet. The space between the lists is the backdrop's too.
  const backdrop = el('rect', { fill: 'transparent', visibility: 'hidden' }, ui);
  const menuFo = el('foreignObject', { x: 0, y: 0, width: 1, height: 1, visibility: 'hidden', 'pointer-events': 'none' }, ui);
  const menus = el('div', { class: 'menus' }, menuFo, XH);
  const boxFo = el('foreignObject', { x: 0, y: -BAR, width: 1, height: 1 }, ui);
  // Keyboard focus lives in this hidden textarea while the grid is active, so that the browser's
  // own copy and paste fire: an SVG document has nothing else they can act on.
  const clip = el('textarea', { tabindex: '-1', 'aria-hidden': 'true', style: 'opacity:0;width:1px;height:1px;padding:0;border:0;resize:none' },
    el('foreignObject', { x: 0, y: -BAR, width: 1, height: 1 }, ui), XH);
  const focusGrid = () => { if (!editing) (model.object ? objBox : clip).focus({ preventScroll: true }); };
  // The builder's dialog, over everything else.
  const dlgFo = el('foreignObject', { x: 0, y: 0, width: 1, height: 1, visibility: 'hidden' }, ui);
  const dlg = el('div', { class: 'dlg' }, dlgFo, XH);
  root.appendChild(ui);
  const calc = sandbox(boxFo);
  // The whole message is the status line's tooltip, for when it is cut off.
  const say = s => { status.textContent = status.title = s; };
  const sayReady = () => say(builderNote || (model.object && locked(model) ? `${model.name} is read-only here, since the builder that reads it gives no validate function` : `svg-sheet ${VERSION} · formulas sandboxed`));

  const geom = () => laidOut(doc, model, vals);
  const span = axis => axis === 'r' ? [Math.min(sel.r, sel.r2), Math.max(sel.r, sel.r2)] : [Math.min(sel.c, sel.c2), Math.max(sel.c, sel.c2)];
  const clampSel = () => {
    const g = geom();
    for (const k of ['r', 'r2']) sel[k] = Math.min(Math.max(sel[k], 1), g.rows);
    for (const k of ['c', 'c2']) sel[k] = Math.min(Math.max(sel[k], 0), g.cols - 1);
  };
  // A block's place on the sheet. Columns past the last one count at the default width.
  const box = (r, c, r2, c2) => {
    const g = geom(), c0 = Math.min(c, c2), c1 = Math.max(c, c2), r0 = Math.min(r, r2), r1 = Math.max(r, r2);
    const left = i => i < g.cols ? g.lefts[i] : g.W + (i - g.cols) * WIDTH, right = i => left(i) + (i < g.cols ? g.widths[i] : WIDTH);
    return { x: left(c0), y: topOf(g, r0), w: right(c1) - left(c0), h: topOf(g, r1 + 1) - topOf(g, r0) };
  };

  // Whether layout is fitting the editor once more to the window (below).
  let refitting = false;
  function layout() {
    // A margin of 4 keeps the whole fill handle on screen at the last row and column.
    const g = geom(), page = pageFor(doc), [x0, y0] = origin(doc), chart = !!model.chart, none = cellless(model), n = pagesOf(model);
    // An open dialog needs room for its box, and the window's height.
    // An object sheet's box fills the window below the tabs, or its page when that is larger.
    // The editor is as wide as the window at least, less its scrollbar, so that the bar has room
    // for a cell's input however few columns the sheet has.
    const obj = !!model.object, room = () => document.documentElement.clientWidth || innerWidth, vw = room();
    const W = Math.max(g.W + 4, chart ? 720 : 480, menuOpen ? +menuFo.getAttribute('width') : 0, page ? x0 + page.w + 4 : 0, dialogOpen ? Math.min(innerWidth, 680) : 0, vw);
    const H = Math.max(g.H + 4, menuOpen ? +menuFo.getAttribute('height') : 0, page ? y0 + n * page.h + 4 : 0, dialogOpen ? Math.max(innerHeight - BAR - TABS, dialogBottom) : 0, obj ? innerHeight - BAR - TABS : 0);
    for (const [k, v] of Object.entries({ width: W, height: H, visibility: obj ? 'visible' : 'hidden' })) objFo.setAttribute(k, v);
    objBox.readOnly = obj && (model.object.readonly || locked(model));
    // A chart sheet's form wraps to the width, and takes the height it then needs.
    formFo.setAttribute('width', W);
    formFo.setAttribute('height', chart ? 1000 : 0);
    const fh = chart ? form.offsetHeight : 0;
    for (const [k, v] of Object.entries({ y: -fh, height: fh, visibility: chart ? 'visible' : 'hidden' })) formFo.setAttribute(k, v);
    // The bar sits above the sheet, at negative y, so it grows upwards and the sheet keeps its
    // coordinates. Expanded, it is as many lines tall as the input with the most lines in the
    // sheet, from 3 to 10, and scrolls past that. It follows the sheet, not the selected cell, so
    // the grid doesn't move under the pointer as the selection moves.
    const bh = BAR + BAR_LINE * (expanded && !none ? Math.min(Math.max(most, 3), 10) - 1 : 0), top = bh + TABS + fh;
    root.setAttribute('width', W);
    root.setAttribute('height', H + top);
    root.setAttribute('viewBox', `0 ${-top} ${W} ${H + top}`);
    barFo.setAttribute('width', W);
    barFo.setAttribute('y', -top);
    barFo.setAttribute('height', bh);
    tabFo.setAttribute('width', W);
    tabFo.setAttribute('y', -TABS - fh);
    // A chart sheet and a figure have no cells to select or edit.
    for (const n of [selRect, handleRect]) n.setAttribute('visibility', none ? 'hidden' : 'visible');
    for (const n of [formula, expandBtn]) n.style.display = none ? 'none' : '';
    for (const [k, v] of Object.entries(page ? { x: x0 + 0.5, y: y0 + 0.5, width: page.w - 1, height: n * page.h - 1, visibility: 'visible' } : { visibility: 'hidden' })) pageRect.setAttribute(k, v);
    pageBreaks.setAttribute('d', page ? Array.from({ length: n - 1 }, (_, k) => 'M' + x0 + ' ' + (y0 + (k + 1) * page.h + 0.5) + 'h' + page.w).join('') : '');
    keepMarks.setAttribute('d', none ? '' : Array.from({ length: g.rows }, (_, i) => i + 1).filter(keptRow).map(r => 'M3 ' + (g.tops[r + 1] - 8) + 'l3 3l3-3').join(''));
    headsMarks.setAttribute('d', none ? '' : Array.from({ length: g.rows }, (_, i) => i + 1).filter(headsRow).map(r => 'M25 ' + (g.tops[r + 1] - 10) + 'v6m4-6v6m-4-3h4').join(''));
    bar.classList.toggle('x', expanded);
    formula.style.height = bh - 8 + 'px';
    expandBtn.textContent = expanded ? '▴' : '▾';
    expandBtn.title = `${expanded ? 'Collapse' : 'Expand'} the formula bar (Ctrl+Shift+U)`;
    clampSel();
    const b = box(sel.r, sel.c, sel.r2, sel.c2);
    for (const [k, v] of Object.entries({ x: b.x, y: b.y, width: b.w, height: b.h })) selRect.setAttribute(k, v);
    for (const [k, v] of Object.entries({ x: 0, y: -top, width: W, height: H + top, visibility: menuOpen ? 'visible' : 'hidden' })) backdrop.setAttribute(k, v);
    handleRect.setAttribute('x', b.x + b.w - 4);
    handleRect.setAttribute('y', b.y + b.h - 4);
    const id = cellId(sel.r, sel.c);
    nameBox.textContent = none ? model.name : id;
    // A textarea keeps its scroll position when its value is set, so show the input from its start.
    if (!editing) { formula.value = model.cells[id] ? model.cells[id].input : ''; formula.scrollTop = formula.scrollLeft = 0; }
    fitTabs();
    // A scrollbar that comes or goes with the new height changes the window's room, with no resize:
    // fit the editor to it once more.
    if (!refitting && W === vw && room() !== vw) { refitting = true; layout(); refitting = false; }
  }

  // Draw the sheet from text, with the lines that Save writes for its cells, except that the headings
  // and the grid always show here: editing needs them, whatever the picture shows. Only the sheet
  // being edited is drawn, at the root, with ids that don't start with its name (soleSheet).
  // A chart sheet is drawn as Save writes it, on its page, with its form above it, and a figure as
  // Save writes it.
  function render() {
    const view = { ...doc, headings: true, grid: true, page: null, paging: paging(doc, model), builder: null, sheets: [{ ...model, name: SHEET1, pages: 1 }] };
    const css = doc.css ? `<style class="ss-user">${escText(doc.css)}</style>` : '';
    const own = model.chart ? drawChart(doc, allVals, doc.sheets.indexOf(model), '') : model.figure ? figureLines(doc, model) : model.object ? objectLines(doc, model) : null;
    const svg = own ? `<svg xmlns="${NS}"><style class="ss-base">${BASE_CSS}</style>${css}${own.join('')}</svg>` : soleSheet(view, view.sheets[0], vals);
    const fresh = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
    for (const n of [...root.childNodes]) if (n !== me && n !== ui) n.remove();
    for (const n of [...fresh.childNodes]) root.insertBefore(document.importNode(n, true), me);
    if (model.chart) fillForm(); else if (!cellless(model)) root.setAttribute('data-rows', fresh.getAttribute('data-rows'));
    loadBox();
    if (menuOpen) refreshMenu();
    renderTabs();
    most = Object.values(model.cells).reduce((n, c) => Math.max(n, c.input.split('\n').length), 1);
    layout();
    // A box that no longer shows can't keep the keyboard.
    if (!model.object && document.activeElement === objBox) focusGrid();
  }

  // Every sheet is recalculated, all together, since a formula can use another sheet's cells. Then
  // the figures are drawn again, a figure drawn from sheets with its ranges' new values, and the
  // pages that use a diverged sheet's changed cells are marked.
  function recalc() {
    pending = pending.then(async () => {
      try {
        if (doc.builder && dataNow() !== ranWith) await startBuilder();
        allVals = await calc(doc.sheets);
        settle(doc, allVals);
        fitBuilt(doc, allVals);
        if (made) {
          drift = markBuilt(doc, allVals, made);
          await drawFigures(doc, allVals, made, draws);
          drift.uses = markUses(doc, allVals, made);
        }
        sayReady();
      } catch (x) { say(/^builder:/.test(x.message) ? failure(x) : `recalculation failed: ${x.message}`); }
      vals = allVals[doc.sheets.indexOf(model)] || {};
      render();
    });
    return pending;
  }

  // The document as undo keeps it, with which sheet was being edited.
  const snapshot = () => JSON.stringify({ page: doc.page, headings: doc.headings, grid: doc.grid, reads: doc.reads, sheets: doc.sheets, active: doc.sheets.indexOf(model) });
  // Every change goes through here, so Ctrl+Z can put back the model as it was.
  const remember = s => { undo.push(s); if (undo.length > 100) undo.shift(); redo.length = 0; };
  function change(fn) {
    remember(snapshot());
    fn();
    for (const [id, c] of Object.entries(model.cells)) if (!c.input && ATTRS.every(([, k]) => c[k] === undefined)) delete model.cells[id];
    return recalc();
  }
  // Undo and redo each keep the model as it is on the other's list.
  function travel(from, to, word) {
    if (!from.length) return say(`nothing to ${word}`);
    to.push(snapshot());
    const { active, ...back } = JSON.parse(from.pop());
    Object.assign(doc, back);
    model = doc.sheets[active] || doc.sheets[0];
    return recalc();
  }
  const undoLast = () => leaving(() => travel(undo, redo, 'undo')), redoLast = () => leaving(() => travel(redo, undo, 'redo'));
  const cell = id => model.cells[id] || (model.cells[id] = { input: '' });
  const commit = changes => change(() => { for (const [id, s] of changes) cell(id).input = s; });

  // ---- an object sheet's box ----------------------------------------------------------------------
  // The box shows the JSON of the object sheet shown, and keeps what is typed until it takes effect:
  // when the tab is left, as by showing another sheet, inserting one, or Undo from the menu, and
  // when the file is saved. It can't while the text isn't valid JSON, which the status line then says
  // as the browser's JSON parser gives it; Escape puts back the text as it last took effect. The box
  // hides what doesn't fit rather than scrolling it, since WebKit misplaces a box that scrolls inside
  // a foreignObject: the wheel moves it, and the caret keeps itself in view.

  // The sheet whose text the box last took, and that text.
  let boxOf = null, boxText = '';
  function loadBox() {
    if (!model.object) { boxOf = null; return; }
    if (boxOf === model && boxText === model.object.text) return;
    boxOf = model;
    boxText = objBox.value = model.object.text;
    objBox.setSelectionRange(0, 0);
    objBox.scrollTop = objBox.scrollLeft = 0;
  }
  // Whether the sheet shown may be left: true when its text needs nothing, or has taken effect, and
  // false, saying why, when it can't. The builder's data is checked by its validator and then by the
  // builder itself, in the sandbox, so for it this is a promise of the answer; as it takes effect, the
  // built sheets that matched the builder are rebuilt from it.
  // A check of the builder's data that is running, which a second request to leave waits for.
  let checking = null;
  function settleBox() {
    if (checking) return checking;
    if (!model.object || objBox.readOnly || objBox.value === model.object.text) return true;
    const sh = model, v = objBox.value, why = readJson(v).why;
    const refuse = w => { say(w); if (model === sh) objBox.focus({ preventScroll: true }); return false; };
    if (why) return refuse(why);
    if (!doc.builder || doc.reads !== sh.name) { boxText = v; change(() => { sh.object.text = v; }); return true; }
    say('checking the data with the builder…');
    return checking = checkData(v).then(r => {
      if (r.why) return refuse(r.why);
      const keep = doc.sheets.filter(x => x.built === 'in-sync').map(x => x.name);
      boxText = v;
      made = r.made;
      ranWith = v;
      builderNote = '';
      change(() => { sh.object.text = v; applyBuild(doc, made, keep); if (keep.length) applySettings(doc, made); });
      return true;
    }).finally(() => { checking = null; });
  }
  // Runs fn once the sheet shown may be left, and gives what it gives, or false.
  const leaving = fn => { const s = settleBox(); return s === true ? fn() : s === false ? false : s.then(ok => ok ? fn() : false); };
  // Whether the builder takes text as its data: {why} when its validator, from the builder as it ran
  // with its data, or with text when it failed then, refuses it, or when the builder fails with it; or
  // what the builder makes of it.
  async function checkData(text) {
    try {
      const why = await runCheck(calc, doc.builder, made ? ranWith : text, text);
      if (why) return { why };
      const m = await runBuilder(calc, doc.builder, text), own = m.sheets.find(x => doc.sheets.some(sh => sh.name === x.name && sh.object));
      return own ? { why: `the builder makes ${own.name}, which is an object sheet` } : { made: m };
    } catch (x) { return { why: failure(x) }; }
  }
  objBox.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !objBox.readOnly) { e.preventDefault(); objBox.value = model.object.text; sayReady(); }
  });
  objBox.addEventListener('wheel', e => {
    const k = e.deltaMode === 1 ? 18 : 1, top = objBox.scrollTop, left = objBox.scrollLeft;
    objBox.scrollTop += e.deltaY * k;
    objBox.scrollLeft += e.deltaX * k;
    if (objBox.scrollTop !== top || objBox.scrollLeft !== left) e.preventDefault();
  }, { passive: false });
  // The editor, and an object sheet's box, follow the window's size.
  addEventListener('resize', () => layout());

  // ---- sheets ---------------------------------------------------------------------------------------
  // A tab per sheet, and + to insert one. A click on a tab shows its sheet, and a double click
  // renames it in place. Each sheet keeps its selection while another is shown.

  const sels = new WeakMap(), A1 = () => ({ r: 1, c: 0, r2: 1, c2: 0 });
  // The selection last left on a sheet of cells, as Data.A1_C13, which a chart's Use selection takes.
  let renaming = null, picked = null;
  const rangeOf = (name, s) => { const b = norm(s); return name + '.' + cellId(b.r0, b.c0) + '_' + cellId(b.r1, b.c1); };
  function showSheet(sh) {
    if (sh === model) return;
    const name = sh.name;
    return leaving(() => {
      // The edit that took effect may have rebuilt the sheet.
      sh = doc.sheets.find(x => x.name === name) || sh;
      if (editing) endEdit(true, 0, 0);
      if (!cellless(model)) picked = rangeOf(model.name, sel);
      sels.set(model, { ...sel });
      model = sh;
      vals = allVals[doc.sheets.indexOf(sh)] || {};
      sel = sels.get(sh) || A1();
      render();
      if (model.object) sayReady();
      focusGrid();
    });
  }
  // Sheet1, Sheet2 and so on, or Chart1, Chart2: the first such name no sheet has.
  const freeName = (base = 'Sheet') => { let n = 1; while (doc.sheets.some(sh => sh.name === base + n)) n++; return base + n; };
  // A new sheet goes after the one being edited, with 10 columns and 20 rows, which fill the default
  // page. A document's second sheet gives it a page, if it had none, since every sheet then needs one.
  function insertSheet() {
    return leaving(() => {
      if (editing) endEdit(true, 0, 0);
      const sh = { name: freeName(), rows: 20, widths: Array(10).fill(WIDTH), cells: {} }, at = doc.sheets.indexOf(model) + 1;
      sels.set(model, { ...sel });
      return change(() => { doc.sheets.splice(at, 0, sh); if (!doc.page) doc.page = defaultPage(doc); model = sh; sel = A1(); });
    });
  }
  // Insert > Object sheet: an object sheet after the sheet shown, holding {}.
  function insertObject() {
    return leaving(() => {
      if (editing) endEdit(true, 0, 0);
      const sh = { name: freeName('Object'), rows: 0, widths: [], cells: {}, object: { text: '{}', readonly: false } }, at = doc.sheets.indexOf(model) + 1;
      sels.set(model, { ...sel });
      return change(() => { doc.sheets.splice(at, 0, sh); if (!doc.page) doc.page = defaultPage(doc); model = sh; }).then(focusGrid);
    });
  }
  // Insert > Chart: a chart of the selection, on a chart sheet after the sheet shown, whose
  // settings are what guess works out.
  function insertChart() {
    if (cellless(model)) return say('select the data on a sheet of cells, then choose Insert > Chart');
    const why = nameRule(model.name);
    if (why) return say(`no chart: a chart names the sheet of its data, and ${why}`);
    if (editing) endEdit(true, 0, 0);
    const data = rangeOf(model.name, sel), at = doc.sheets.indexOf(model) + 1;
    const sh = { name: freeName('Chart'), rows: 0, widths: [], cells: {}, chart: { type: 'column', data, ...guess(doc, allVals, data) } };
    picked = data;
    sels.set(model, { ...sel });
    return change(() => { doc.sheets.splice(at, 0, sh); if (!doc.page) doc.page = defaultPage(doc); model = sh; });
  }
  function deleteSheet() {
    if (doc.sheets.length < 2) return say('a document keeps at least one sheet');
    if (doc.builder && doc.reads === model.name) return say(`the builder reads ${model.name} as its data, so it stays`);
    if (editing) endEdit(true, 0, 0);
    const at = doc.sheets.indexOf(model);
    return change(() => { doc.sheets.splice(at, 1); renameAll(model.name, 'REF_ERROR'); model = doc.sheets[Math.min(at, doc.sheets.length - 1)]; sel = sels.get(model) || A1(); });
  }
  function moveSheet(dir) {
    const at = doc.sheets.indexOf(model), to = at + dir;
    if (to < 0 || to >= doc.sheets.length) return;
    return change(() => { doc.sheets.splice(to, 0, ...doc.sheets.splice(at, 1)); });
  }
  // A sheet's name is its view's name in an image's URL, as in report.sheet.svg#Costs, and what a
  // formula names it by, as in Costs.B4, so it is kept to what a URL, an SVG id and a formula all
  // take as they are (nameRule).
  const nameProblem = (v, sh) => nameRule(v) || (doc.sheets.some(x => x !== sh && x.name === v) ? `another sheet is already named ${v}` : '');
  // Each formula and chart that names a sheet by its name changes with it: renamed, or REF_ERROR
  // when deleted.
  const renameAll = (from, to) => {
    if (!namable(from)) return;
    for (const sh of doc.sheets) {
      if (sh.chart && sh.chart.data) sh.chart.data = renameRefs(sh.chart.data, from, to);
      for (const c of Object.values(sh.cells)) if (c.input[0] === '=') c.input = '=' + renameRefs(c.input.slice(1), from, to);
    }
    if (picked) picked = renameRefs(picked, from, to);
  };
  function renameSheet(sh, v) {
    if (v === sh.name) return;
    const problem = nameProblem(v, sh);
    if (problem) return say(`not renamed: ${problem}`);
    return change(() => { renameAll(sh.name, v); if (doc.reads === sh.name) doc.reads = v; sh.name = v; });
  }
  function startRename(sh) {
    if (sh.figure) return say('a figure keeps the name its builder gives it');
    const b = [...tabs.querySelectorAll('.tab')].find(x => x.getAttribute('data-sheet') === sh.name);
    if (!b || renaming) return;
    if (editing) endEdit(true, 0, 0);
    const box = el('input', { class: 'tabname', value: sh.name, spellcheck: 'false', maxlength: '31', 'aria-label': 'Sheet name' }, null, XH);
    b.replaceWith(box);
    renaming = box;
    box.focus();
    box.select();
    const done = keep => {
      if (renaming !== box) return;
      renaming = null;
      if (keep) renameSheet(sh, box.value.trim());
      renderTabs(true);
      focusGrid();
    };
    box.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); done(true); } else if (e.key === 'Escape') { e.preventDefault(); done(false); }
      e.stopPropagation();
    });
    box.addEventListener('blur', () => done(true));
  }
  // The tabs are rebuilt only when the sheets or their names change, so that the second click of a
  // double click lands on the tab the first one did.
  function renderTabs(rebuild) {
    if (renaming) return;
    const names = doc.sheets.map(sh => sh.name).join('/');
    if (rebuild || tabStrip.getAttribute('data-names') !== names) {
      const left = tabStrip.scrollLeft;
      tabStrip.textContent = '';
      tabStrip.setAttribute('data-names', names);
      for (const sh of doc.sheets) {
        const b = el('button', { type: 'button', class: 'tab', 'data-sheet': sh.name, title: 'Double-click to rename' }, tabStrip, XH);
        b.textContent = sh.name;
        b.addEventListener('click', () => showSheet(doc.sheets.find(x => x.name === b.getAttribute('data-sheet'))));
        b.addEventListener('dblclick', () => startRename(doc.sheets.find(x => x.name === b.getAttribute('data-sheet'))));
      }
      tabStrip.scrollLeft = left;
    }
    // A figure has the builder's tools too, as only the builder draws it; a sheet that uses a diverged
    // sheet's changed cells is marked as a diverged one is, in another colour.
    for (const b of tabs.querySelectorAll('.tab[data-sheet]')) {
      b.classList.toggle('on', b.getAttribute('data-sheet') === model.name);
      const sh = doc.sheets.find(x => x.name === b.getAttribute('data-sheet')) || {}, built = sh.built, uses = !!(sh.uses && sh.uses.length) && built !== 'diverged';
      b.classList.toggle('built', !!built || !!sh.figure);
      b.classList.toggle('ro', !!(sh.object && (sh.object.readonly || locked(sh))));
      b.classList.toggle('drift', built === 'diverged');
      b.classList.toggle('uses', uses);
      b.title = (sh.figure ? 'Drawn by the file\'s builder. ' : built ? `Made by the file's builder${built === 'diverged' ? ', and out of sync with it' : ''}. ` : '') +
        (sh.object && doc.builder && doc.reads === sh.name ? 'The builder\'s data. ' : '') +
        (sh.object && sh.object.readonly ? 'Read-only: its JSON is shown, not edited. ' : sh.object && locked(sh) ? 'Read-only here, since the builder that reads it gives no validate function. ' : '') +
        (uses ? 'Uses data out of sync with its builder. ' : '') + (sh.figure ? '' : 'Double-click to rename');
    }
  }
  // The page buttons show only when the tabs don't all fit, and each is off at its end of the strip.
  // A sheet newly shown has its tab scrolled into view; paging leaves it until another is shown.
  let tabShown = null;
  const pagersOn = () => {
    pagers[0].disabled = tabStrip.scrollLeft <= 0;
    pagers[1].disabled = tabStrip.scrollLeft + tabStrip.clientWidth >= tabStrip.scrollWidth - 1;
  };
  tabStrip.addEventListener('scroll', pagersOn);
  // The strip is measured without the buttons, which take some of its width when they show.
  function fitTabs() {
    if (pagers[0].style.display !== 'none') for (const b of pagers) b.style.display = 'none';
    if (tabStrip.scrollWidth > tabStrip.clientWidth) for (const b of pagers) b.style.display = '';
    const on = tabStrip.querySelector('.tab.on');
    if (on && model !== tabShown) {
      // Rounded outwards, since WebKit keeps whole pixels and would leave the tab a fraction short.
      const s = tabStrip.getBoundingClientRect(), t = on.getBoundingClientRect();
      if (t.left < s.left) tabStrip.scrollLeft = Math.floor(tabStrip.scrollLeft - (s.left - t.left));
      else if (t.right > s.right) tabStrip.scrollLeft = Math.ceil(tabStrip.scrollLeft + t.right - s.right);
      tabShown = model;
    }
    pagersOn();
  }
  // A sideways swipe, or Shift and the wheel, moves the strip when the tabs don't all fit.
  tabStrip.addEventListener('wheel', e => {
    const d = (e.deltaX || (e.shiftKey ? e.deltaY : 0)) * (e.deltaMode === 1 ? 16 : 1), was = tabStrip.scrollLeft;
    tabStrip.scrollLeft += d;
    if (tabStrip.scrollLeft !== was) { e.preventDefault(); pagersOn(); }
  }, { passive: false });

  // ---- a chart sheet's form ----------------------------------------------------------------------
  // The fields set the chart's settings, each change one step that Ctrl+Z undoes. A text field sets
  // its setting when it loses the focus or on Enter, and Escape puts it back. Use selection sets the
  // data to the selection last left on a sheet of cells (picked).

  const fields = {};
  // A field for setting k: a select of [value, name] choices, a checkbox, or a text box of class cls.
  function field(label, k, kind, choices, cls) {
    const l = el('label', {}, form, XH), f = el(kind === 'select' ? 'select' : 'input', { 'data-chart': k }, null, XH);
    if (kind === 'check') { f.type = 'checkbox'; l.appendChild(f); el('span', {}, l, XH).textContent = label; }
    else { el('span', {}, l, XH).textContent = label; l.appendChild(f); }
    if (kind === 'select') for (const [v, name] of choices) el('option', { value: v }, f, XH).textContent = name;
    if (kind === 'text') { f.type = 'text'; f.spellcheck = false; if (cls) f.className = cls; }
    f.addEventListener('change', () => setChart(k, kind === 'check' ? (k === 'lines' ? (f.checked ? 'on' : 'off') : labelsNow()) : f.value.trim()));
    f.addEventListener('keydown', e => { if (e.key === 'Enter') f.blur(); else if (e.key === 'Escape') { fillForm(true); f.blur(); } });
    fields[k] = f;
    return l;
  }
  const brk = () => el('div', { class: 'brk' }, form, XH);
  const labelsNow = () => [fields['label-row'].checked && 'row', fields['label-column'].checked && 'column'].filter(Boolean).join(' ') || 'none';
  field('Type', 'type', 'select', [['column', 'Column'], ['line', 'Line'], ['scatter', 'Scatter']]);
  field('Data', 'data', 'text', null, 'w');
  const useBtn = el('button', { type: 'button', class: 'use' }, form, XH);
  useBtn.addEventListener('click', () => { if (picked) setChart('data', picked); });
  field('Series in', 'series', 'select', [['columns', 'Columns'], ['rows', 'Rows']]);
  field('First row is labels', 'label-row', 'check');
  field('First column is labels', 'label-column', 'check');
  brk();
  field('Title', 'title', 'text', null, 'w');
  field('X axis title', 'x-title', 'text');
  field('Y axis title', 'y-title', 'text');
  brk();
  field('Y axis from', 'y-from', 'text', null, 'n');
  field('to', 'y-to', 'text', null, 'n');
  const xOnly = [field('X axis from', 'x-from', 'text', null, 'n'), field('to', 'x-to', 'text', null, 'n'), field('Lines', 'lines', 'check')];
  field('Legend', 'legend', 'select', [['off', 'Off'], ['right', 'Right'], ['bottom', 'Bottom']]);
  // The fields show the chart's settings; the one being typed in keeps what it has, unless all is set.
  function fillForm(all) {
    const c = model.chart, lab = (c.labels || 'none').split(' ');
    for (const [k, f] of Object.entries(fields)) {
      if (f === document.activeElement && !all) continue;
      if (k === 'label-row' || k === 'label-column') f.checked = lab.includes(k.slice(6));
      else if (k === 'lines') f.checked = c.lines === 'on';
      else f.value = c[k] || '';
    }
    for (const l of xOnly) l.style.display = c.type === 'scatter' ? '' : 'none';
    useBtn.textContent = picked ? 'Use ' + picked : 'Use selection';
    useBtn.disabled = !picked || picked.startsWith('REF_ERROR');
  }
  function setChart(k, v) {
    const c = model.chart;
    if (k === 'label-row' || k === 'label-column') k = 'labels';
    if (v === (c[k] || '')) return;
    if (v && !okSetting(k, v)) { fillForm(true); return say(`${v} is not a number`); }
    return change(() => { if (v) c[k] = v; else delete c[k]; });
  }

  // ---- rows and columns ---------------------------------------------------------------------------

  function restructure(axis, at, n) {
    return change(() => {
      const g = geom(), cells = {};
      for (const [id, c] of Object.entries(model.cells)) {
        const p = where(id), i = p[axis];
        if (n < 0 && i >= at && i < at - n) continue;
        if (i >= at) p[axis] = i + n;
        if (p.r <= 99999 && p.c <= 701) cells[cellId(p.r, p.c)] = c;
      }
      for (const sh of doc.sheets) {
        if (sh.chart && sh.chart.data) sh.chart.data = moveRefs(sh.chart.data, axis, at, n, model.name, false);
        for (const c of Object.values(sh === model ? cells : sh.cells)) if (c.input[0] === '=') c.input = '=' + moveRefs(c.input.slice(1), axis, at, n, model.name, sh === model);
      }
      model.cells = cells;
      if (axis === 'r') model.rows = Math.max(1, g.rows + n);
      else {
        model.widths = g.widths;
        if (n > 0) model.widths.splice(at, 0, ...Array(n).fill(WIDTH)); else model.widths.splice(at, -n);
        if (!model.widths.length) model.widths = [WIDTH];
      }
    });
  }
  function insert(axis, after) {
    const [a, b] = span(axis), n = b - a + 1;
    if (after && axis === 'r') { sel.r += n; sel.r2 += n; }
    if (after && axis === 'c') { sel.c += n; sel.c2 += n; }
    return restructure(axis, after ? b + 1 : a, n);
  }
  const remove = axis => { const [a, b] = span(axis); return restructure(axis, a, a - b - 1); };

  // ---- column widths --------------------------------------------------------------------------------

  // A width change applies to every selected column when whole columns are selected and c is one
  // of them, as in Excel; otherwise to column c alone.
  function widthCols(c) {
    const g = geom(), [c0, c1] = span('c'), [r0, r1] = span('r');
    if (r0 === 1 && r1 === g.rows && c >= c0 && c <= c1) return Array.from({ length: c1 - c0 + 1 }, (x, i) => c0 + i);
    return [c];
  }
  function setWidths(cols, w) {
    model.widths = geom().widths;
    for (const c of cols) model.widths[c] = clampW(w);
  }
  // Fit each column to its widest text, as drawn. Text that spills into empty neighbours counts.
  function fitColumns(cols) {
    return change(() => {
      model.widths = geom().widths;
      // Measured with the engine's text widths, so that every machine gives the same width.
      for (const c of cols) {
        let w = 0;
        for (const id of Object.keys(model.cells)) if (where(id).c === c && model.cells[id].input) w = Math.max(w, needs(doc.css, model, vals, id));
        if (w) model.widths[c] = clampW(Math.ceil(w));
      }
    });
  }
  const fitSelected = () => { const [c0, c1] = span('c'); return fitColumns(Array.from({ length: c1 - c0 + 1 }, (x, i) => c0 + i)); };

  // ---- fill -----------------------------------------------------------------------------------------
  // Copies the block src over the rest of dst, which contains it, repeating src as often as needed.
  // A copied formula's references move as shiftRefs says, styles are copied, and an empty source
  // cell empties its copies, as in Excel; a row's marks, to keep it with the next and as column
  // heads, stay as they were.
  // Blocks are {r0, r1, c0, c1}.

  const ROW_MARKS = ['keep', 'heads'];
  const norm = s => ({ r0: Math.min(s.r, s.r2), r1: Math.max(s.r, s.r2), c0: Math.min(s.c, s.c2), c1: Math.max(s.c, s.c2) });
  const wrap = (x, n) => (x % n + n) % n;
  function fillCells(src, dst) {
    return change(() => {
      const h = src.r1 - src.r0 + 1, w = src.c1 - src.c0 + 1, names = namedSheets(doc);
      for (let r = dst.r0; r <= dst.r1; r++) {
        for (let c = dst.c0; c <= dst.c1; c++) {
          if (r >= src.r0 && r <= src.r1 && c >= src.c0 && c <= src.c1) continue;
          const sr = src.r0 + wrap(r - src.r0, h), sc = src.c0 + wrap(c - src.c0, w), from = model.cells[cellId(sr, sc)];
          // A row's marks, to keep it with the next and as column heads, belong to the row, so fill
          // neither copies them nor clears them.
          const old = model.cells[cellId(r, c)], marks = {};
          for (const k of ROW_MARKS) if (old && old[k]) marks[k] = old[k];
          if (!from) { if (Object.keys(marks).length) model.cells[cellId(r, c)] = { input: '', ...marks }; else delete model.cells[cellId(r, c)]; continue; }
          const copy = { ...from };
          for (const k of ROW_MARKS) delete copy[k];
          Object.assign(copy, marks);
          if (copy.input[0] === '=') copy.input = '=' + shiftRefs(copy.input.slice(1), r - sr, c - sc, names);
          model.cells[cellId(r, c)] = copy;
        }
      }
    });
  }
  // Fill down copies the selection's top row into the rows below it; with one row selected, it
  // copies the row above into it. Fill right does the same with the left column.
  function fillDown() {
    const d = norm(sel);
    if (d.r0 === d.r1) { if (d.r0 === 1) return; d.r0--; }
    return fillCells({ ...d, r1: d.r0 }, d);
  }
  function fillRight() {
    const d = norm(sel);
    if (d.c0 === d.c1) { if (d.c0 === 0) return; d.c0--; }
    return fillCells({ ...d, c1: d.c0 }, d);
  }

  // ---- cell styles --------------------------------------------------------------------------------

  function selected() {
    const ids = [];
    for (let r = Math.min(sel.r, sel.r2); r <= Math.max(sel.r, sel.r2); r++) {
      for (let c = Math.min(sel.c, sel.c2); c <= Math.max(sel.c, sel.c2); c++) ids.push(cellId(r, c));
    }
    return ids;
  }
  const styleCells = fn => change(() => { for (const id of selected()) fn(cell(id), where(id)); });
  const setDecl = (style, prop, value) => {
    const d = (style || '').split(';').map(s => s.trim()).filter(s => s && s.split(':')[0].trim().toLowerCase() !== prop);
    if (value) d.push(prop + ':' + value);
    return d.length ? d.join(';') : undefined;
  };
  // Bold and italic are declarations in the style, as are the font size and the text colour (fill).
  const isBold = c => /(^|;)\s*font-weight\s*:\s*(bold|[6-9]00)/.test(c.style || '');
  const isItalic = c => /(^|;)\s*font-style\s*:\s*(italic|oblique)/.test(c.style || '');
  const allSelected = test => selected().every(id => model.cells[id] && test(model.cells[id]));
  // Turns a declaration on in every selected cell, or off in all of them if every one has it.
  const toggle = (test, prop, value) => { const on = !allSelected(test); return styleCells(c => { c.style = setDecl(c.style, prop, on ? value : null); }); };
  const toggleBold = () => toggle(isBold, 'font-weight', 'bold'), toggleItalic = () => toggle(isItalic, 'font-style', 'italic');
  const declare = (prop, value) => styleCells(c => { c.style = setDecl(c.style, prop, value); });
  // Clear formatting leaves only the input, as Excel's Clear Formats does.
  const clearFormat = () => styleCells(c => { for (const [, k] of ATTRS) delete c[k]; });
  // Keep with next row and Column heads row: the mark on each selected row's cell in column A, set
  // on every row of the selection, or cleared from every row when they all have it.
  const marked = k => r => !!(model.cells[cellId(r, 0)] && model.cells[cellId(r, 0)][k]);
  const allMarked = k => () => { const d = norm(sel); for (let r = d.r0; r <= d.r1; r++) if (!marked(k)(r)) return false; return true; };
  const toggleMark = (k, v) => () => {
    const d = norm(sel), on = !allMarked(k)();
    return change(() => { for (let r = d.r0; r <= d.r1; r++) if (on) cell(cellId(r, 0))[k] = v; else if (model.cells[cellId(r, 0)]) delete model.cells[cellId(r, 0)][k]; });
  };
  const keptRow = marked('keep'), allKept = allMarked('keep'), toggleKeep = toggleMark('keep', 'next');
  const headsRow = marked('heads'), allHeads = allMarked('heads'), toggleHeads = toggleMark('heads', 'on');

  // Borders. An edge of the selection is one line, whichever cell draws it: a cell's top border and
  // the bottom border of the cell above it are the same line. along(k) lists the line's pieces on
  // edge k: [the cell in the selection that draws it, with which side; the cell across it, which
  // draws it with the opposite side; and whether that cell is in the selection too]. The edges are
  // the outline's top, bottom, left and right, and h and v, the lines between its rows and between
  // its columns; one row has no h and one column no v.
  const EDGES = ['t', 'b', 'l', 'r', 'h', 'v'], OPP = { t: 'b', b: 't', l: 'r', r: 'l' };
  function along(k) {
    const s = norm(sel), out = [];
    const add = (r, c, side, r2, c2, inner) => out.push([cellId(r, c), side, r2 >= 1 && c2 >= 0 ? cellId(r2, c2) : null, inner]);
    for (let r = s.r0; r <= s.r1; r++) {
      for (let c = s.c0; c <= s.c1; c++) {
        if (k === 't' && r === s.r0) add(r, c, 't', r - 1, c, false);
        if (k === 'b' && r === s.r1) add(r, c, 'b', r + 1, c, false);
        if (k === 'l' && c === s.c0) add(r, c, 'l', r, c - 1, false);
        if (k === 'r' && c === s.c1) add(r, c, 'r', r, c + 1, false);
        if (k === 'h' && r < s.r1) add(r, c, 'b', r + 1, c, true);
        if (k === 'v' && c < s.c1) add(r, c, 'r', r, c + 1, true);
      }
    }
    return out;
  }
  // How a cell draws one side: 0 not at all, 1 a regular border, 2 a heavy one. A piece of a line
  // weighs what the heavier of its two cells draws.
  const weight = (id, side) => { const s = id && model.cells[id] && model.cells[id].border || ''; return s.includes(side.toUpperCase()) ? 2 : s.includes(side) ? 1 : 0; };
  const withSide = (s, side, w) => sides((s || '').replace(side, '').replace(side.toUpperCase(), '') + ['', side, side.toUpperCase()][w]);
  const STATES = ['off', 'on', 'heavy'];
  // Each edge is off, on or heavy when all of its line is, mixed otherwise, and na when the
  // selection has no such edge.
  function edgeState() {
    const st = {};
    for (const k of EDGES) {
      const ws = along(k).map(([a, side, b]) => Math.max(weight(a, side), weight(b, OPP[side])));
      st[k] = !ws.length ? 'na' : ws.every(w => w === ws[0]) ? STATES[ws[0]] : 'mixed';
    }
    return st;
  }
  // Gives edges the weight w, 0 taking them off. The cells in the selection get it, on both sides
  // of an inner line, as Borders All always has; a cell outside that draws the line too gets it
  // as well, so that the line has the one weight whichever cell draws it.
  function setEdges(keys, w) {
    const parts = keys.flatMap(along);
    return change(() => {
      for (const [a, side, b, inner] of parts) {
        if (w || model.cells[a]) cell(a).border = withSide(cell(a).border, side, w);
        if (b && (inner ? w || model.cells[b] : weight(b, OPP[side]))) cell(b).border = withSide(cell(b).border, OPP[side], w);
      }
    });
  }

  // ---- saving and exporting -----------------------------------------------------------------------

  const fileName = () => decodeURIComponent(location.pathname.split('/').pop() || '') || 'sheet.svg';
  const text = () => serialize(doc, allVals, engineLine);
  function download(body, name, type) {
    const a = el('a', { download: name }, bar, XH);
    a.href = URL.createObjectURL(new Blob([body], { type }));
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  // The engine writes the guide for agents back as the file carried it, so a file without one can't
  // be saved: upgrade puts it in.
  const NO_GUIDE = 'not saved: the file has no guide for agents; run node sheet.mjs upgrade on it';
  async function downloadCopy() {
    if (!await settleBox()) return;
    await pending;
    if (!doc.guide) return say(NO_GUIDE);
    if (!await confirmDrift()) return say('not saved');
    download(text(), fileName(), 'image/svg+xml');
    say(`downloaded ${fileName()}`);
  }
  async function exportCsv() {
    await pending;
    if (model.figure) return say('a figure has no values to export');
    // budget.sheet.svg gives budget.csv, and the sheet Costs of report.sheet.svg report-Costs.csv.
    const name = fileName().replace(/(\.sheet)?\.svg$/i, '') + (multi(doc) ? '-' + model.name : '') + '.csv';
    download(model.chart ? csvOf(chartGrid(doc, allVals, doc.sheets.indexOf(model), false)) : csv(model, vals), name, 'text/csv');
    say(`exported ${name}`);
  }
  // The File System Access API (Chrome and Edge): pick a file once, then Save writes to it.
  async function saveTo(pick) {
    if (!await settleBox()) return;
    await pending;
    if (!window.showSaveFilePicker) return say('saving to a file needs Chrome or Edge; use Download a copy');
    if (!doc.guide) return say(NO_GUIDE);
    if (!await confirmDrift()) return say('not saved');
    try {
      if (pick || !handle) {
        handle = await window.showSaveFilePicker({ suggestedName: fileName(), types: [{ description: 'SVG sheet', accept: { 'image/svg+xml': ['.svg'] } }] });
      }
      const w = await handle.createWritable();
      await w.write(text());
      await w.close();
      say(`saved to ${handle.name}`);
    } catch (x) { if (x.name !== 'AbortError') say(`not saved: ${x.message}`); }
  }
  const save = () => window.showSaveFilePicker ? saveTo(false) : downloadCopy();

  // ---- the Edit group ---------------------------------------------------------------------------
  // The keys use the browser's own cut, copy and paste events. The menu can't: an SVG document has
  // no execCommand, so it uses the async Clipboard API, and the browser may ask the user before a
  // paste. A refusal leaves the keys.
  const clear = () => commit(selected().map(id => [id, '']));
  async function copyNow(cut) {
    if (!navigator.clipboard || !navigator.clipboard.writeText) return say(`use ${MOD}${cut ? 'X' : 'C'} here`);
    try { await navigator.clipboard.writeText(copyText()); }
    catch (x) { return say(`the browser did not allow writing the clipboard; use ${MOD}${cut ? 'X' : 'C'}`); }
    if (cut) await clear();
  }
  async function pasteNow() {
    if (!navigator.clipboard || !navigator.clipboard.readText) return say(`use ${MOD}V to paste here`);
    try { await pasteText(await navigator.clipboard.readText()); }
    catch (x) { say(`the browser did not allow reading the clipboard; use ${MOD}V`); }
  }

  // ---- the menu -----------------------------------------------------------------------------------
  // ☰ opens a list of menus, File to Format, as a desktop spreadsheet has. Each opens a list to its
  // right, and an item marked ▸ opens another list to the right of that one. Pointing at an item
  // opens its list after a short pause; a click, or the right arrow key, opens it at once. An action
  // closes the menu. The border grid doesn't, so that several edges can be set in turn.

  const MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? '\u2318' : 'Ctrl+';
  const FORMATS = ['', '0', '0.0', '0.00', '0.000', '#,##0', '#,##0.00', '0%', '0.0%', '0.00%'];
  const SIZES = [9, 10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 36];
  // Fills: nine soft colours, white, and two highlighters, in two rows of six. Text: black and six
  // darker colours, in one row.
  const FILLS = [['#f8d7da', 'Red'], ['#fce4d6', 'Orange'], ['#fff2cc', 'Yellow'], ['#e2efda', 'Green'], ['#daeef3', 'Teal'], ['#ddebf7', 'Blue'],
    ['#e4dfec', 'Purple'], ['#fce4ec', 'Pink'], ['#ededed', 'Grey'], ['#ffffff', 'White'], ['#ffff00', 'Highlight yellow'], ['#00ff00', 'Highlight green']];
  const INKS = [['#000000', 'Black'], ['#6e7781', 'Grey'], ['#cf222e', 'Red'], ['#bc4c00', 'Orange'], ['#1a7f37', 'Green'], ['#0969da', 'Blue'], ['#8250df', 'Purple']];
  // The lists shown, from the list of menus outwards: each {list, from}, from being the item that
  // opened it.
  let lists = [], pause = 0;
  const current = () => model.cells[cellId(sel.r, sel.c)] || {};
  // The selected cell's font size as drawn, which a class may set too.
  const drawnSize = () => { const t = document.getElementById(cellId(sel.r, sel.c)); return t ? parseFloat(getComputedStyle(t).fontSize) : FONT; };

  function closeFrom(level) {
    for (const o of lists.splice(level)) { o.list.remove(); if (o.from) o.from.classList.remove('on'); }
  }
  // Shows the list that build fills at depth level, its first item level with from.
  function openList(level, build, from) {
    clearTimeout(pause);
    if (from && lists[level] && lists[level].from === from) return lists[level].list;
    closeFrom(level);
    const list = el('div', { class: 'menu', role: 'menu' }, menus, XH);
    list.level = level;
    if (from) {
      from.classList.add('on');
      // The item's top in its list, inside the border: no box is positioned, so both are measured
      // from the same place.
      const up = lists[level - 1].list;
      list.style.marginTop = (parseFloat(up.style.marginTop) || 0) + from.offsetTop - up.offsetTop - up.clientTop - 4 + 'px';
    }
    build(list);
    lists.push({ list, from });
    refreshMenu();
    sizeMenu();
    return list;
  }
  // The foreignObject is made large, so that nothing wraps, then fitted to the lists.
  function sizeMenu() {
    menuFo.setAttribute('width', 3000);
    menuFo.setAttribute('height', 3000);
    menuFo.setAttribute('width', menus.offsetWidth);
    menuFo.setAttribute('height', menus.offsetHeight);
    layout();
  }
  // Ticks, and the border grid, follow the sheet while the menu is open.
  function refreshMenu() {
    for (const { list } of lists) {
      for (const b of list.querySelectorAll('.mi')) if (b.ticked) b.setAttribute('aria-checked', b.ticked() ? 'true' : 'false');
      if (list.update) list.update();
    }
  }
  // An item runs act, or, with o.sub, opens the list o.sub builds. o.key shows its key, o.ticked
  // says when it shows a tick, and o.attrs are more attributes.
  function item(list, name, act, o) {
    o = o || {};
    const b = el('button', { type: 'button', class: o.sub ? 'mi sub' : 'mi', role: o.ticked ? 'menuitemcheckbox' : 'menuitem', ...o.attrs }, list, XH);
    b.textContent = name;
    if (o.key) b.dataset.key = o.key;
    if (o.ticked) b.ticked = o.ticked;
    if (o.disabled) b.disabled = true;
    const level = list.level;
    const go = () => o.sub ? openList(level + 1, o.sub, b) : (closeFrom(level + 1), sizeMenu());
    b.addEventListener('click', () => { if (o.sub) go(); else { showMenu(false); act(); } });
    b.addEventListener('mouseenter', () => { clearTimeout(pause); pause = setTimeout(go, 150); });
    return b;
  }
  const rule = list => el('div', { class: 'sep' }, list, XH);
  // A list of choices, one of which is ticked: [name, value, key].
  const choices = (list, all, now, set) => { for (const [name, v, key] of all) item(list, name, () => set(v), { key, ticked: () => now() === v }); };
  // Swatches in rows of cols, a choice for none, and the browser's colour picker.
  function colours(list, none, swatches, cols, set, other) {
    item(list, none, () => set(undefined));
    const g = el('div', { class: 'sws', style: `grid-template-columns:repeat(${cols},22px)` }, list, XH);
    for (const [color, name] of swatches) {
      el('button', { type: 'button', class: 'sw', title: name, style: 'background:' + color }, g, XH).addEventListener('click', () => { showMenu(false); set(color); });
    }
    const l = el('label', { class: 'other' }, list, XH);
    el('span', {}, l, XH).textContent = 'Other colour';
    const p = el('input', { type: 'color', value: other, title: 'Other colour' }, l, XH);
    p.addEventListener('change', () => { const v = p.value.toLowerCase(); showMenu(false); set(v); });
  }
  // The border grid: the selection drawn as 2 × 2 cells, whose six lines each set one edge of it
  // (along). A click takes an edge from off to regular, to heavy and back to off; an edge that is
  // partly drawn goes to regular. A line is thin and dashed when its edge is off, solid when it is
  // regular, thick when it is heavy, grey and dashed when it is mixed, and pale when the selection
  // has no such edge. Each line is drawn in two halves, one per cell it borders, and either half
  // sets the whole edge. All and None are a radio pair, ticked when every edge is regular or off;
  // either sets every edge.
  function borderGrid(list) {
    const g = el('svg', { class: 'bgrid', width: 88, height: 88, viewBox: '0 0 88 88' }, list);
    el('rect', { x: 8, y: 8, width: 72, height: 72, fill: '#fff' }, g);
    const halves = { t: [8, 8, 1, 0], h: [8, 44, 1, 0], b: [8, 80, 1, 0], l: [8, 8, 0, 1], v: [44, 8, 0, 1], r: [80, 8, 0, 1] };
    for (const [k, [x, y, dx, dy]] of Object.entries(halves)) {
      const e = el('g', { 'data-edge': k }, g);
      for (const n of [0, 1]) {
        const x1 = x + 36 * n * dx, y1 = y + 36 * n * dy, x2 = x1 + 36 * dx, y2 = y1 + 36 * dy;
        el('line', { class: 'vis', x1, y1, x2, y2 }, e);
        // A wider line takes the clicks, stopping short of the corners so that each finds one edge.
        el('line', { class: 'hit', x1: x1 + 6 * dx, y1: y1 + 6 * dy, x2: x2 - 6 * dx, y2: y2 - 6 * dy }, e);
      }
      e.addEventListener('click', () => { const st = edgeState()[k]; if (st !== 'na') setEdges([k], { off: 1, on: 2, heavy: 0, mixed: 1 }[st]); });
    }
    const row = el('div', { class: 'radios' }, list, XH);
    for (const [name, w] of [['All', 1], ['None', 0]]) {
      const l = el('label', {}, row, XH);
      el('input', { type: 'radio', name: 'ss-borders', 'data-borders': name.toLowerCase() }, l, XH).addEventListener('click', () => setEdges(EDGES, w));
      el('span', {}, l, XH).textContent = name;
    }
    list.update = () => {
      const st = edgeState(), real = EDGES.filter(k => st[k] !== 'na');
      for (const e of g.querySelectorAll('[data-edge]')) e.setAttribute('class', st[e.getAttribute('data-edge')]);
      for (const r of row.querySelectorAll('input')) r.checked = real.every(k => st[k] === (r.getAttribute('data-borders') === 'all' ? 'on' : 'off'));
    };
  }
  // Page setup: the size of every page, its width in px and its height in rows of the standard
  // height, and how many pages the sheet shown spans. A height that isn't a whole number of rows, as
  // Set page to selection and older files give, stays until the rows are changed, or until a sheet
  // spans several pages, whose rows then fill each page exactly. A document with one sheet on one
  // page can instead fit its picture to the sheet, as it does by default, and the fields then show
  // the picture's size.
  function pageSetup(list) {
    const f = el('div', { class: 'pagef' }, list, XH), g = geom(), [x0, y0] = origin(doc);
    const p = doc.page || (!multi(doc) ? pageOf((g.W - x0) + 'x' + (g.H - y0)) : defaultPage(doc)), rows = Math.min(Math.max(Math.round(p.h / ROW), 3), 181);
    const num = (label, v, unit) => {
      el('span', {}, f, XH).textContent = label;
      const x = el('input', { type: 'number', min: 1, max: 4000, value: v, 'data-page': label.toLowerCase() }, f, XH);
      el('span', {}, f, XH).textContent = unit;
      return x;
    };
    const w = num('Width', p.w, 'px'), h = num('Height', rows, 'rows'), n = num('Pages', pagesOf(model), 'for ' + model.name);
    const apply = () => {
      const W = Math.round(+w.value), R = Math.round(+h.value), N = Math.round(+n.value);
      if (!(W >= 100 && W <= 4000 && R >= 3 && R <= 181)) return say('a page is 100 to 4000 px wide and 3 to 181 rows tall');
      if (!(N >= 1 && N <= MAX_PAGES)) return say(`a sheet spans 1 to ${MAX_PAGES} pages`);
      if (model.figure && N !== 1) return say('a figure is one page');
      if (model.object && N !== 1) return say('an object sheet is one page');
      const several = N > 1 || doc.sheets.some(sh => sh !== model && pagesOf(sh) > 1), H = R === rows && !(several && p.h % ROW) ? p.h : R * ROW;
      showMenu(false);
      if (doc.page && doc.page.w === W && doc.page.h === H && N === pagesOf(model)) return;
      change(() => { doc.page = { w: W, h: H }; setPages(model, N); });
    };
    const b = el('button', { type: 'button', class: 'apply' }, f, XH);
    b.textContent = 'Apply';
    b.addEventListener('click', apply);
    for (const x of [w, h, n]) x.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); apply(); } });
    item(list, 'Set page to selection', pageToSelection, { disabled: cellless(model) });
    item(list, 'Fit pages to sheet', fitPages, { disabled: cellless(model) });
    if (doc.sheets.length === 1) item(list, 'Fit to content', () => { if (doc.page || pagesOf(model) > 1) change(() => { doc.page = null; setPages(model, 1); }); }, { ticked: () => !doc.page });
  }
  const setPages = (sh, n) => { if (n > 1) sh.pages = n; else delete sh.pages; };
  // Fit pages to sheet: as many pages as the sheet's rows need, as its pages lay them out. Pages that
  // follow one another are a whole number of rows tall, so a height that isn't is rounded to one.
  function fitPages() {
    const old = doc.page || defaultPage(doc), y0 = origin(doc)[1], h = old.h % ROW ? Math.max(3, Math.round(old.h / ROW)) * ROW : old.h;
    let n = 1;
    while (n < MAX_PAGES && extent(model, vals, { y0, h, n }).H - 1 - y0 > n * h) n++;
    const page = n > 1 ? { w: old.w, h } : old, done = () => say(`sheet ${model.name} spans ${n} page${n > 1 ? 's' : ''}`);
    if (doc.page && doc.page.h === page.h && n === pagesOf(model)) return done();
    change(() => { doc.page = page; setPages(model, n); }).then(done);
  }
  // The headings add a band above the sheet and one left of it, so turning them on or off grows or
  // shrinks a page by as much, and the picture keeps showing the same cells. When a sheet spans
  // several pages, a page is a whole number of rows tall, and the band of letters takes one.
  function keepCells() {
    if (!doc.page) return;
    const s = doc.headings ? 1 : -1, whole = doc.sheets.some(sh => pagesOf(sh) > 1) && doc.page.h % ROW === 0;
    doc.page = pageOf((doc.page.w + s * (GUTTER - 1)) + 'x' + (doc.page.h + s * (whole ? ROW : ROW - 1)));
  }
  // A page starts where the picture does, at A1 or at the headings, so the selection sets where it
  // ends: at the selection's bottom-right corner, within a page's limits. When a sheet spans several
  // pages, the height is rounded down to whole rows.
  function pageToSelection() {
    const [x0, y0] = origin(doc), b = box(sel.r, sel.c, sel.r2, sel.c2), W = b.x + b.w - x0, whole = doc.sheets.some(sh => pagesOf(sh) > 1);
    const H = whole ? Math.floor((b.y + b.h - y0) / ROW) * ROW : b.y + b.h - y0;
    const p = pageOf(W + 'x' + H), note = p.w === W && p.h === H ? '' : ', since a page is 100 to 4000 px wide and 50 to 4000 px tall';
    const done = () => say(`the page is ${p.w} × ${p.h} px${note}`);
    if (doc.page && doc.page.w === p.w && doc.page.h === p.h) return done();
    change(() => { doc.page = p; }).then(done);
  }
  const MENUS = [
    ['File', l => {
      item(l, 'Save', save, { key: MOD + 'S' });
      item(l, 'Save as…', () => saveTo(true));
      item(l, 'Download a copy', downloadCopy);
      item(l, 'Export CSV', exportCsv, { disabled: !!model.figure || !!model.object });
      rule(l);
      item(l, 'Page setup…', null, { sub: pageSetup });
      item(l, 'Builder', null, { sub: m => {
        item(m, 'Rebuild sheet', () => rebuild(model.name), { disabled: !made || !made.sheets.some(x => x.name === model.name) });
        item(m, 'Rebuild all', () => rebuild(null), { disabled: !made });
        item(m, 'Show differences', () => openDialog('show'), { disabled: !made });
      }, disabled: !doc.builder });
    }],
    ['Edit', l => {
      item(l, 'Undo', undoLast, { key: MOD + 'Z', disabled: !undo.length });
      item(l, 'Redo', redoLast, { key: MOD === 'Ctrl+' ? 'Ctrl+Y' : '\u21e7\u2318Z', disabled: !redo.length });
      rule(l);
      // A chart sheet, a figure and an object sheet have no cells, so the items for cells are off there.
      const off = cellless(model);
      item(l, 'Cut', () => copyNow(true), { key: MOD + 'X', disabled: off });
      item(l, 'Copy', () => copyNow(false), { key: MOD + 'C', disabled: off });
      item(l, 'Paste', pasteNow, { key: MOD + 'V', disabled: off });
      rule(l);
      item(l, 'Fill', null, { sub: m => { item(m, 'Down', fillDown, { key: MOD + 'D' }); item(m, 'Right', fillRight, { key: MOD + 'R' }); }, disabled: off });
      item(l, 'Clear contents', clear, { key: 'Del', disabled: off });
      item(l, 'Delete rows', () => remove('r'), { disabled: off });
      item(l, 'Delete columns', () => remove('c'), { disabled: off });
    }],
    ['View', l => {
      item(l, expanded ? 'Collapse formula bar' : 'Expand formula bar', toggleBar, { key: MOD + 'Shift+U' });
      // How the file looks where no script runs: in a document, an <img> or a converter.
      item(l, 'Image view', null, { sub: m => {
        el('div', { class: 'cap' }, m, XH).textContent = 'How the saved file looks as a picture';
        for (const [name, k] of [['Show cell row/column headings', 'headings'], ['Show cell grid', 'grid']]) {
          item(m, name, () => change(() => { doc[k] = !doc[k]; if (k === 'headings') keepCells(); }), { ticked: () => doc[k], attrs: { 'data-opt': k } });
        }
      } });
    }],
    ['Insert', l => {
      const off = cellless(model);
      item(l, 'Rows above', () => insert('r', false), { disabled: off });
      item(l, 'Rows below', () => insert('r', true), { disabled: off });
      item(l, 'Columns left', () => insert('c', false), { disabled: off });
      item(l, 'Columns right', () => insert('c', true), { disabled: off });
      rule(l);
      item(l, 'Chart', insertChart, { disabled: off });
      item(l, 'Object sheet', insertObject);
    }],
    ['Format', l => {
      if (cellless(model)) { el('div', { class: 'cap' }, l, XH).textContent = model.figure ? 'A figure has no cells' : model.object ? 'An object sheet has no cells' : 'A chart sheet has no cells'; return; }
      item(l, 'Bold', toggleBold, { key: MOD + 'B', ticked: () => allSelected(isBold) });
      item(l, 'Italic', toggleItalic, { key: MOD + 'I', ticked: () => allSelected(isItalic) });
      item(l, 'Font size', null, { sub: m => choices(m, SIZES.map(f => [String(f), f, f === FONT ? 'default' : '']), drawnSize, f => declare('font-size', f + 'px')) });
      item(l, 'Text colour', null, { sub: m => colours(m, 'Automatic', INKS, 7, v => declare('fill', v), '#cf222e') });
      item(l, 'Fill colour', null, { sub: m => colours(m, 'No fill', FILLS, 6, v => styleCells(c => { c.bg = v; }), '#ffff99') });
      rule(l);
      item(l, 'Alignment', null, { sub: m => choices(m, [['General', undefined], ['Left', 'l'], ['Centre', 'c'], ['Right', 'r']], () => current().align, a => styleCells(c => { c.align = a; })) });
      item(l, 'Number', null, { sub: m => choices(m, FORMATS.map(f => [f || 'General', f, fmtNum(f.includes('%') ? 0.1234 : 1234.5678, f)]), () => current().fmt || '', f => styleCells(c => { c.fmt = f || undefined; })) });
      item(l, 'Borders', null, { sub: borderGrid });
      rule(l);
      item(l, 'Fit column width', fitSelected);
      item(l, 'Keep with next row', toggleKeep, { ticked: allKept });
      item(l, 'Column heads row', toggleHeads, { ticked: allHeads });
      item(l, 'Clear formatting', clearFormat, { key: MOD + '\\' });
    }],
    ['Sheet', l => {
      item(l, 'Insert sheet', insertSheet);
      item(l, 'Rename sheet…', () => startRename(model), { disabled: !!model.figure });
      item(l, 'Delete sheet', deleteSheet, { disabled: doc.sheets.length < 2 });
      rule(l);
      item(l, 'Move sheet left', () => moveSheet(-1), { disabled: !doc.sheets.indexOf(model) });
      item(l, 'Move sheet right', () => moveSheet(1), { disabled: doc.sheets.indexOf(model) === doc.sheets.length - 1 });
    }],
  ];

  function showMenu(on) {
    menuOpen = on;
    clearTimeout(pause);
    closeFrom(0);
    menuFo.setAttribute('visibility', on ? 'visible' : 'hidden');
    if (on) openList(0, l => { for (const [name, build] of MENUS) item(l, name, null, { sub: build }); }).firstChild.focus({ preventScroll: true });
    else { focusGrid(); layout(); }
  }
  // Up and down move through a list, right opens an item's list and left closes it again.
  menus.addEventListener('keydown', e => {
    const b = e.target.closest('.mi');
    if (!b) return;
    const list = b.parentNode, items = [...list.querySelectorAll('.mi:not(:disabled)')], i = items.indexOf(b);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
    else if (e.key === 'ArrowRight' && b.classList.contains('sub')) { b.click(); const n = lists[list.level + 1].list.querySelector('.mi'); if (n) n.focus(); }
    else if (e.key === 'ArrowLeft' && list.level) { const from = lists[list.level].from; closeFrom(list.level); sizeMenu(); from.focus(); }
    else return;
    e.preventDefault();
  });
  menus.addEventListener('mouseenter', () => clearTimeout(pause), true);
  menuBtn.addEventListener('click', () => showMenu(!menuOpen));

  // ---- editing ------------------------------------------------------------------------------------

  // A cell is edited in one of two places: a box over the cell, or the formula bar. active is the
  // one in use. The box mirrors what is typed into the bar, and a click on the bar carries an edit
  // over from the box.
  let edH = ROW, edLine = LINE;
  // The box covers the cell, and grows downwards when what is typed has more lines than the row.
  const fitBox = () => edFo.setAttribute('height', Math.max(edH, ROW - LINE + edLine * input.value.split('\n').length));
  function startEdit(s) {
    const b = box(sel.r, sel.c, sel.r, sel.c);
    // The box takes the cell's font size, weight and slant, as drawn, and spaces its lines as the cell does.
    const t = document.getElementById(cellId(sel.r, sel.c)), cs = t && getComputedStyle(t), f = cs ? parseFloat(cs.fontSize) : FONT;
    edLine = pitch(f);
    Object.assign(input.style, { fontSize: f + 'px', lineHeight: edLine + 'px', fontWeight: cs ? cs.fontWeight : '', fontStyle: cs ? cs.fontStyle : '' });
    for (const [k, v] of Object.entries({ x: b.x, y: b.y, width: Math.max(b.w, 160) })) edFo.setAttribute(k, v);
    edH = b.h;
    edFo.setAttribute('visibility', 'visible');
    editing = cellId(sel.r, sel.c);
    active = input;
    input.value = formula.value = s;
    fitBox();
    input.focus();
    input.setSelectionRange(s.length, s.length);
  }
  function endEdit(keep, dr, dc) {
    if (!editing) return;
    const id = editing, was = active, value = was.value;
    editing = active = null;
    bar.classList.remove('edit');
    was.blur();
    focusGrid();
    edFo.setAttribute('visibility', 'hidden');
    if (keep && value !== (model.cells[id] ? model.cells[id].input : '')) commit([[id, value]]);
    move(dr, dc, false);
  }
  function move(dr, dc, extend) {
    if (extend) { sel.r2 += dr; sel.c2 += dc; } else { sel.r += dr; sel.c += dc; sel.r2 = sel.r; sel.c2 = sel.c; }
    layout();
  }

  // The bar takes over the edit when it gets focus, or at its first key or input: a browser whose
  // window is not active may focus the bar without firing focus, and carry no blur from the box.
  const claim = () => {
    if (!editing) editing = cellId(sel.r, sel.c);
    if (active !== formula) { active = formula; edFo.setAttribute('visibility', 'hidden'); }
    bar.classList.add('edit');
  };
  formula.addEventListener('focus', claim);
  formula.addEventListener('input', claim);
  // Ctrl+Shift+U, as in Excel. On Linux the input method takes it to start typing a character by
  // its Unicode number, and the page sees the key as Process, by its code alone. On the grid,
  // where nothing is typed, that still counts, and the focus goes off the grid and back to end
  // the input method's entry. While editing it doesn't count, so the key types a character there.
  const imeKey = e => (e.key === 'Process' || e.keyCode === 229) && e.code === 'KeyU';
  const isExpandKey = (e, grid) => (e.ctrlKey || e.metaKey) && e.shiftKey && (e.key.toLowerCase() === 'u' || grid && imeKey(e));
  const toggleBar = () => { expanded = !expanded; layout(); };
  // Expanded, the bar hides what doesn't fit rather than scrolling it, since WebKit paints nothing in
  // a box that scrolls inside a foreignObject. The wheel moves it, and the caret keeps itself in view.
  formula.addEventListener('wheel', e => {
    if (!expanded) return;
    const was = formula.scrollTop;
    formula.scrollTop += e.deltaY * (e.deltaMode === 1 ? BAR_LINE : 1);
    if (formula.scrollTop !== was) e.preventDefault();
  }, { passive: false });
  // A click on the button leaves the focus where it was, so an edit goes on, in the cell or in
  // the bar, and the arrow keys still move the selection.
  expandBtn.addEventListener('mousedown', e => e.preventDefault());
  expandBtn.addEventListener('click', toggleBar);
  const typed = () => { formula.value = input.value; fitBox(); };
  input.addEventListener('input', typed);
  for (const ed of [input, formula]) {
    ed.addEventListener('keydown', e => {
      if (ed === formula) claim();
      // Alt+Enter (Option+Enter on a Mac) starts a new line in the cell, as in Excel.
      if (e.key === 'Enter' && e.altKey) { e.preventDefault(); ed.setRangeText('\n', ed.selectionStart, ed.selectionEnd, 'end'); if (ed === input) typed(); }
      else if (e.key === 'Enter') { e.preventDefault(); endEdit(true, e.shiftKey ? -1 : 1, 0); }
      else if (e.key === 'Tab') { e.preventDefault(); endEdit(true, 0, e.shiftKey ? -1 : 1); }
      else if (e.key === 'Escape') { e.preventDefault(); endEdit(false, 0, 0); }
      else if (isExpandKey(e)) { e.preventDefault(); toggleBar(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); endEdit(true, 0, 0); save(); }
      e.stopPropagation();
    });
    ed.addEventListener('blur', e => {
      if (active !== ed) return;
      if (ed === input && e.relatedTarget === formula) { active = formula; edFo.setAttribute('visibility', 'hidden'); return; }
      endEdit(true, 0, 0);
    });
  }

  document.addEventListener('keydown', e => {
    const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
    if (dialogOpen) { if (k === 'escape') { e.preventDefault(); dialogOpen(mode0()); } return; }
    if (editing) return;
    if (mod && k === 's') { e.preventDefault(); save(); return; }
    if (isExpandKey(e, true)) {
      e.preventDefault();
      toggleBar();
      if (imeKey(e)) setTimeout(() => { clip.blur(); focusGrid(); });
      return;
    }
    if (menuOpen && e.key === 'Escape') { showMenu(false); return; }
    // With the focus in the menu, which the border grid leaves open, Ctrl+Z and the other Ctrl
    // letter keys still work; the menu takes the rest, such as the arrow keys.
    if (barFo.contains(e.target) || tabFo.contains(e.target) || formFo.contains(e.target) || objFo.contains(e.target) || menuFo.contains(e.target) && (!mod || e.key.length > 1)) return;
    // A chart sheet and a figure take only undo and redo; they have no cells.
    if (cellless(model) && !(mod && (k === 'z' || k === 'y'))) return;
    const arrows = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (arrows[e.key]) { e.preventDefault(); move(...arrows[e.key], e.shiftKey); }
    else if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); const c = model.cells[cellId(sel.r, sel.c)]; startEdit(c ? c.input : ''); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); clear(); }
    else if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) redoLast(); else undoLast(); }
    else if (mod && k === 'y') { e.preventDefault(); redoLast(); }
    else if (mod && k === 'b') { e.preventDefault(); toggleBold(); }
    else if (mod && k === 'i') { e.preventDefault(); toggleItalic(); }
    else if (mod && k === '\\') { e.preventDefault(); clearFormat(); }
    else if (mod && k === 'd') { e.preventDefault(); fillDown(); }
    else if (mod && k === 'r') { e.preventDefault(); fillRight(); }
    else if (mod && (k === 'c' || k === 'x')) { clip.value = copyText(); clip.focus(); clip.select(); }
    else if (mod && k === 'v') { clip.value = ''; clip.focus(); }
    else if (e.key.length === 1 && !mod && !e.altKey) { e.preventDefault(); startEdit(e.key); }
  });

  // Where a pointer is: r 0 is the column letters, gutter is the row numbers. cellOf keeps counting
  // past the last row and column, since a fill may run off the edge; hit stops at the edge.
  // The point is found from the root's box in the window, not from getScreenCTM, which in Firefox
  // leaves out how far the window is scrolled: there a click on a sheet taller than the window,
  // scrolled down, chose the cell that far above the pointer.
  const point = e => {
    const r = root.getBoundingClientRect(), v = root.viewBox.baseVal;
    return { x: v.x + (e.clientX - r.left) * v.width / r.width, y: v.y + (e.clientY - r.top) * v.height / r.height };
  };
  // Whether a pointer event is on the toolbar, the edit box or the menu, which the sheet's own
  // handlers leave alone: a click, a double click or a hover there never acts on the cells under it.
  const onUi = e => [barFo, tabFo, formFo, edFo, objFo, menuFo, backdrop].some(n => n.contains(e.target));
  const cellOf = p => {
    const g = geom(), k = g.lefts.findIndex((x, i) => p.x < x + g.widths[i]);
    const r = p.y < 0 ? Math.floor(p.y / ROW) : p.y < g.H ? g.tops.findIndex(y => y > p.y) - 1 : g.rows + 1 + Math.floor((p.y - g.H) / ROW);
    return { r, c: k >= 0 ? k : g.cols + Math.floor((p.x - g.W) / WIDTH), gutter: p.x < GUTTER };
  };
  const hit = e => {
    const p = point(e), g = geom();
    return p.x < 0 || p.y < 0 || p.x >= g.W || p.y >= g.H ? null : cellOf(p);
  };
  // The column whose right edge is under the pointer, among the column letters; -1 if none.
  const edgeAt = e => {
    const p = point(e), g = geom();
    return p.y < 0 || p.y >= ROW ? -1 : g.lefts.findIndex((x, i) => Math.abs(x + g.widths[i] - p.x) <= 3);
  };
  let sizing = null, filling = null;

  root.addEventListener('mousedown', e => {
    if (e.target === backdrop) { e.preventDefault(); showMenu(false); return; }
    if (onUi(e)) return;
    if (menuOpen) showMenu(false);
    if (cellless(model)) return;
    if (e.target === handleRect) {
      if (editing) endEdit(true, 0, 0);
      e.preventDefault();
      filling = { src: norm(sel), dst: norm(sel) };
      drag = 'fill';
      focusGrid();
      return;
    }
    const edge = edgeAt(e);
    if (edge >= 0) {
      if (editing) endEdit(true, 0, 0);
      e.preventDefault();
      sizing = { cols: widthCols(edge), x: point(e).x, w: geom().widths[edge], before: snapshot(), moved: false };
      drag = 'width';
      focusGrid();
      return;
    }
    const h = hit(e);
    if (!h) return;
    if (editing) endEdit(true, 0, 0);
    e.preventDefault();
    const g = geom();
    drag = h.r === 0 && h.gutter ? 'all' : h.r === 0 ? 'col' : h.gutter ? 'row' : 'cell';
    if (drag === 'all') sel = { r: 1, c: 0, r2: g.rows, c2: g.cols - 1 };
    else if (drag === 'col') sel = { r: 1, c: e.shiftKey ? sel.c : h.c, r2: g.rows, c2: h.c };
    else if (drag === 'row') sel = { r: e.shiftKey ? sel.r : h.r, c: 0, r2: h.r, c2: g.cols - 1 };
    else if (e.shiftKey) { sel.r2 = h.r; sel.c2 = h.c; } else sel = { r: h.r, c: h.c, r2: h.r, c2: h.c };
    focusGrid();
    layout();
  });
  root.addEventListener('mousemove', e => {
    if (drag === 'width') {
      sizing.moved = true;
      setWidths(sizing.cols, sizing.w + point(e).x - sizing.x);
      render();
      return;
    }
    if (drag === 'fill') {
      // The fill runs along whichever way the pointer has gone further past the selection.
      const s = filling.src, h = cellOf(point(e)), d = { ...s };
      const down = h.r - s.r1, up = s.r0 - h.r, right = h.c - s.c1, left = s.c0 - h.c;
      if (Math.max(down, up) > 0 && Math.max(down, up) >= Math.max(right, left)) { if (down > 0) d.r1 = Math.min(h.r, 99999); else d.r0 = Math.max(1, h.r); }
      else if (Math.max(right, left) > 0) { if (right > 0) d.c1 = Math.min(h.c, 701); else d.c0 = Math.max(0, h.c); }
      filling.dst = d;
      const b = box(d.r0, d.c0, d.r1, d.c1);
      for (const [k, v] of Object.entries({ x: b.x, y: b.y, width: b.w, height: b.h, visibility: 'visible' })) fillRect.setAttribute(k, v);
      return;
    }
    if (!drag) { root.style.cursor = !onUi(e) && !cellless(model) && edgeAt(e) >= 0 ? 'col-resize' : ''; return; }
    const h = hit(e);
    if (!h) return;
    if (drag === 'col' || drag === 'cell') sel.c2 = h.c;
    if (drag === 'row' || drag === 'cell') sel.r2 = Math.max(1, h.r);
    layout();
  });
  addEventListener('mouseup', () => {
    if (drag === 'width' && sizing.moved) remember(sizing.before);
    if (drag === 'fill') {
      fillRect.setAttribute('visibility', 'hidden');
      const { src, dst } = filling;
      if (JSON.stringify(src) !== JSON.stringify(dst)) { sel = { r: dst.r0, c: dst.c0, r2: dst.r1, c2: dst.c1 }; fillCells(src, dst); }
    }
    drag = sizing = filling = null;
  });
  root.addEventListener('dblclick', e => {
    if (onUi(e) || cellless(model)) return;
    const edge = edgeAt(e);
    if (edge >= 0) { fitColumns(widthCols(edge)); return; }
    const h = hit(e);
    if (h && h.r > 0 && !h.gutter) { sel = { r: h.r, c: h.c, r2: h.r, c2: h.c }; const c = model.cells[cellId(h.r, h.c)]; startEdit(c ? c.input : ''); }
  });

  // ---- copy and paste, as tab-separated values (what Excel puts on the clipboard) ---------------

  const quote = s => /[\t\n\r"]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  function copyText() {
    const rows = [];
    for (let r = Math.min(sel.r, sel.r2); r <= Math.max(sel.r, sel.r2); r++) {
      const row = [];
      for (let c = Math.min(sel.c, sel.c2); c <= Math.max(sel.c, sel.c2); c++) {
        const id = cellId(r, c), x = model.cells[id];
        row.push(quote(x ? display(vals[id], x.fmt) : ''));
      }
      rows.push(row.join('\t'));
    }
    return rows.join('\n');
  }
  function parseTsv(s) {
    s = s.replace(/\r\n?/g, '\n').replace(/\n$/, '');
    const rows = [[]];
    let f = '', q = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (q) { if (ch !== '"') f += ch; else if (s[i + 1] === '"') { f += '"'; i++; } else q = false; }
      else if (ch === '"' && f === '') q = true;
      else if (ch === '\t' || ch === '\n') { rows[rows.length - 1].push(f); f = ''; if (ch === '\n') rows.push([]); }
      else f += ch;
    }
    rows[rows.length - 1].push(f);
    return rows;
  }
  // Excel copies what it shows: "1,234.5" and "12%" become numbers again.
  function pasted(s) {
    const t = s.trim();
    if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) return t.replace(/,/g, '');
    if (/^-?(\d+\.?\d*|\.\d+)%$/.test(t)) return String(Number(t.slice(0, -1)) / 100);
    return s;
  }
  for (const type of ['copy', 'cut']) {
    document.addEventListener(type, e => {
      if (editing || cellless(model) || menuFo.contains(e.target) || tabFo.contains(e.target) || formFo.contains(e.target)) return;
      e.preventDefault();
      e.clipboardData.setData('text/plain', copyText());
      if (type === 'cut') clear();
    });
  }
  function pasteText(s) {
    const r0 = Math.min(sel.r, sel.r2), c0 = Math.min(sel.c, sel.c2), changes = [];
    const rows = parseTsv(s);
    rows.forEach((row, i) => row.forEach((t, j) => changes.push([cellId(r0 + i, c0 + j), pasted(t)])));
    sel = { r: r0, c: c0, r2: r0 + rows.length - 1, c2: c0 + Math.max(...rows.map(row => row.length)) - 1 };
    return commit(changes);
  }
  document.addEventListener('paste', e => {
    if (editing || cellless(model) || menuFo.contains(e.target) || tabFo.contains(e.target) || formFo.contains(e.target)) return;
    e.preventDefault();
    pasteText(e.clipboardData.getData('text/plain'));
  });

  // ---- the builder, in the editor ----------------------------------------------------------------
  // The builder runs once, when the file opens: the editor doesn't change it. Each recalculation then
  // marks the built sheets, and drift says what differs. A dialog says so when the file opens with
  // sheets that differ, before such a file is saved, and on File > Builder > Show differences.
  let made = null, builderNote = '', drift = { sheets: {}, missing: [], figures: [], file: [], uses: {} }, dialogOpen = null, dialogMode = 'show';
  const mode0 = () => dialogMode === 'save' ? 'cancel' : 'keep';
  const diverged = () => Object.keys(drift.sheets).length + drift.missing.length + drift.file.length > 0;
  const failure = x => 'the builder failed' + x.message.replace(/^builder:(\d+):/, (all, n) => +n ? ` at its line ${n}:` : ':');
  // The builder's draws, run again only when the values they draw change.
  let drawn = '', drawings = null;
  const draws = async jobs => {
    const key = JSON.stringify([ranWith, jobs]);
    if (key !== drawn) { drawings = await runDraws(calc, doc.builder, ranWith, jobs); drawn = key; }
    return drawings;
  };
  const confirmDrift = async () => !diverged() || await openDialog('save') === 'save';
  function rebuild(name) {
    if (!made) return;
    const keep = model.name;
    return change(() => { applyBuild(doc, made, name); model = doc.sheets.find(x => x.name === keep) || doc.sheets[0]; });
  }
  // The dialog covers the part of the page in the window, and when its box is taller, it runs on
  // below the window, as far as the box's foot, 16 below it. The page grows to hold it, so the window
  // scrolls to the rest of the box. The box itself never scrolls, since WebKit misplaces a box that
  // scrolls inside a foreignObject.
  let dialogBottom = 0;
  function placeDialog() {
    const vb = (root.getAttribute('viewBox') || '0 0 1 1').split(' ').map(Number), y = vb[1] + scrollY;
    dlgFo.setAttribute('width', Math.max(1, Math.min(innerWidth, vb[2] - scrollX)));
    const box = { x: scrollX, y, height: Math.max(1, Math.min(innerHeight, vb[3] - scrollY), 48 + dlg.firstChild.offsetHeight + 16) };
    for (const [k, v] of Object.entries(box)) dlgFo.setAttribute(k, v);
    dialogBottom = y + box.height;
  }
  function openDialog(mode) {
    if (dialogOpen) dialogOpen(mode0());
    dialogMode = mode;
    return new Promise(done => {
      dlg.textContent = '';
      const box = el('div', { class: 'box', role: 'dialog' }, dlg, XH), para = t => { el('p', {}, box, XH).textContent = t; };
      el('h3', {}, box, XH).textContent = mode === 'save' ? 'Save sheets that differ from the builder?' : 'Sheets out of sync with the builder';
      para(mode === 'save' ? 'These sheets differ from what the file\'s builder makes. Saving keeps your edits, and each page of these sheets then carries a notice. Change the builder to make what the sheets now hold, then run build.'
        : 'These sheets differ from what the file\'s builder makes. Your edits stay, but each page of these sheets carries a notice, and check fails the file. Change the builder to make what the sheets hold, or rebuild them from it.');
      if (!diverged()) para('Every sheet the builder makes matches it.');
      for (const line of drift.file) para(`The file differs from its builder: ${line}.`);
      // Under each diverged sheet, what differs, then the pages that use its changed cells.
      const list = lines => { const ul = el('ul', {}, box, XH); for (const line of lines) el('li', {}, ul, XH).textContent = line; };
      for (const [name, lines] of Object.entries(drift.sheets)) {
        el('h4', {}, box, XH).textContent = name;
        list(lines);
        const users = (drift.uses || {})[name] || [];
        if (users.length) { para('These pages use its changed cells:'); list(users.map(x => x.line)); }
      }
      for (const name of drift.missing) para(drift.figures.includes(name) ? `The builder draws figure ${name}, which the file lacks.` : `The builder makes sheet ${name}, which the file lacks.`);
      const row = el('div', { class: 'btns' }, box, XH);
      const close = v => { dialogOpen = null; dlgFo.setAttribute('visibility', 'hidden'); layout(); focusGrid(); done(v); };
      const button = (label, v, then) => {
        const b = el('button', { type: 'button', 'data-act': v }, row, XH);
        b.textContent = label;
        b.addEventListener('click', () => { close(v); if (then) then(); });
      };
      if (mode === 'save') { button('Save with the notice', 'save'); button('Cancel', 'cancel'); } else {
        if (made) for (const name of Object.keys(drift.sheets)) if (made.sheets.some(m => m.name === name)) button(`Rebuild ${name}`, 'rebuild', () => rebuild(name));
        if (made && diverged()) button('Rebuild all', 'rebuild-all', () => rebuild(null));
        button('Keep editing', 'keep');
      }
      dialogOpen = close;
      layout();
      placeDialog();
      layout();
      dlgFo.setAttribute('visibility', 'visible');
      row.lastChild.focus({ preventScroll: true });
    });
  }
  // Run the builder, and say why if it fails; the sheets then keep the status they were saved with.
  // It runs again when the data it reads changes, as by Undo: ranWith is the text it last ran with.
  let ranWith;
  const dataNow = () => { const sh = doc.reads && doc.sheets.find(x => x.name === doc.reads); return sh && sh.object ? sh.object.text : null; };
  const startBuilder = async () => {
    if (!doc.builder) return;
    ranWith = dataNow();
    try {
      const m = await runBuilder(calc, doc.builder, dataText(doc));
      await checkMade(calc, doc, m, true);
      made = m;
      builderNote = '';
    } catch (x) { made = null; builderNote = failure(x); }
  };
  // The builder's data sheet is read-only here when the builder gives no validator for it.
  const locked = sh => !!(doc.builder && doc.reads === sh.name && made && !made.validate && !sh.object.readonly);

  Object.assign(api, {
    doc, commit, copyText, save, saveTo, text, openDialog, drift: () => drift, values: () => vals, idle: () => pending, selection: () => ({ ...sel }),
    csv: () => csv(model, vals), menu: showMenu, sheet: name => { const sh = doc.sheets.find(x => x.name === name); if (sh) showSheet(sh); },
  });
  // The sheet being edited.
  Object.defineProperty(api, 'model', { get: () => model });
  api.ready = startBuilder().then(recalc).then(() => { if (diverged()) openDialog('open'); }).then(focusGrid);
})();
