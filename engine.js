// svg-sheet engine: reads a sheet from its SVG, recalculates it in a sandbox, writes it back
// canonically, and, opened in a browser, adds editing, a menu, copy and paste, and saving.
// README.md describes the format. build.mjs minifies this file to one line and pins its sha256.
// Style rules, so that build.mjs's minifier stays simple: end every statement with a semicolon,
// keep template literals on one line and unnested, and never write the CDATA end marker in a literal.
// The /*! comment below is the licence notice. The minifier keeps it, so every sheet carries it;
// build.mjs refuses a notice that doesn't name VERSION.
/*! svg-sheet engine 0.8 | Licensed under the Apache License 2.0, distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND | https://github.com/TypeScriptSystemVerilog/svg-sheet */
(function () {
  'use strict';
  const VERSION = '0.8';
  const NS = 'http://www.w3.org/2000/svg';
  const XH = 'http://www.w3.org/1999/xhtml';
  const ROW = 22, LINE = 15, FONT = 13, GUTTER = 32, PAD = 4, WIDTH = 80, BASELINE = 15, BAR = 32, BAR_LINE = 20, TABS = 26, LIMIT_MS = 3000;
  const CELL = /^([A-Z]{1,2})([1-9][0-9]{0,4})$/;
  const REF_WORD = /^(\$?)([A-Z]{1,2})(\$?)([1-9][0-9]{0,4})$/;
  const NUM = /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i;
  const COLOR = /^#[0-9a-f]{3}([0-9a-f]{3})?$/;
  const BASE_CSS = 'text{font-family:Arial,Helvetica,"Liberation Sans",sans-serif;font-size:13px;fill:#1f2328;font-variant-numeric:tabular-nums}' +
    'svg svg{overflow:visible}.ss-bg{fill:#fff}.ss-head{fill:#f0f2f5}.ss-line{stroke:#d5d9de;stroke-width:1;fill:none}' +
    '.ss-hd{fill:#6e7781;font-size:11px;text-anchor:middle}.ss-bd{stroke:#1f2328;stroke-width:1}.ss-hv{stroke-width:2}svg.ss-sheet{overflow:hidden}';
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
  // grid lines (on unless data-grid="off"). page is the size of every sheet's picture, {w, h} in px,
  // or null for a picture that fits its one sheet. Each sheet is {name, rows, widths: [px per column],
  // cells: {A1: {input, cls, style, fmt, align, bg, border}}}. A cell's input is what was typed:
  // "=expression", a number, or text ("'" forces text).
  // A document with one sheet named Sheet1 is written as one sheet always was. Any other document
  // is written in its multi-sheet form: each sheet on a page of its own, with a view named after it.

  const ATTRS = [['class', 'cls'], ['style', 'style'], ['data-fmt', 'fmt'], ['data-align', 'align'], ['data-bg', 'bg'], ['data-border', 'border']];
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
  const multi = d => d.sheets.length > 1 || d.sheets[0].name !== SHEET1;
  // A page is 100 to 4000 px wide and 50 to 4000 px tall.
  const pageOf = s => { const m = /^(\d+)x(\d+)$/.exec(s || ''); return m ? { w: Math.min(Math.max(+m[1], 100), 4000), h: Math.min(Math.max(+m[2], 50), 4000) } : null; };
  // Where the picture starts within a sheet: 1 px above and left of A1 without headings.
  const origin = d => d.headings ? [0, 0] : [GUTTER - 1, ROW - 1];
  // The default page holds 10 columns of the default width and 20 rows: 801 x 441 px without
  // headings, and 832 x 462 with them.
  const defaultPage = d => { const [x0, y0] = origin(d); return { w: GUTTER + 10 * WIDTH - x0, h: ROW * 21 - y0 }; };

  function parseDoc(root) {
    const d = { title: '', desc: '', css: '', headings: root.getAttribute('data-headings') === 'on', grid: root.getAttribute('data-grid') !== 'off',
      page: pageOf(root.getAttribute('data-page')), sheets: [] };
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
    const pages = [...root.children].filter(el => el.localName === 'svg' && el.getAttribute('class') === 'ss-sheet');
    for (const el of pages) {
      const name = el.getAttribute('data-name') || '';
      if (NAME.test(name) && !d.sheets.some(x => x.name === name)) d.sheets.push(readSheet(el, name, name + '.', inputsOf(name), 0));
    }
    // Version 0.1 inset each column's <svg> by PAD on both sides.
    if (!pages.length) d.sheets.push(readSheet(root, SHEET1, '', inputsOf(SHEET1), root.getAttribute('data-sheet') === 'svg-sheet/0.1' ? 2 * PAD : 0));
    if (!d.sheets.length) d.sheets.push({ name: SHEET1, rows: 0, widths: [], cells: {} });
    return d;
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
  function extent(m, vals) {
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
    const tops = [0, ROW];
    for (let r = 1; r <= rows; r++) tops.push(tops[r] + (tall[r] || ROW));
    return { rows, cols, widths, lefts, tops, W: GUTTER + widths.reduce((a, b) => a + b, 0), H: tops[rows + 1] };
  }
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

  // The multi-sheet form puts each sheet in an <svg class="ss-sheet"> of its page's size, which cuts
  // off whatever runs past the page, and stacks the pages down the file. Each sheet has a <view>
  // named after it that frames its page, and the root frames the first page, so the plain file shows
  // the first sheet and "file.sheet.svg#Costs" the sheet Costs. Every view is the root's size: Safari
  // gives every image of a file the root's shape, so views of other sizes come out at the wrong scale.
  // vals holds the values of each sheet in turn.

  function serialize(d, vals, engineLine) {
    const heads = !!d.headings, grid = d.grid !== false, [x0, y0] = origin(d), out = ['<?xml version="1.0" encoding="UTF-8"?>'];
    const flags = `${heads ? ' data-headings="on"' : ''}${grid ? '' : ' data-grid="off"'}`;
    const top = () => {
      if (d.title) out.push(`<title>${escText(d.title)}</title>`);
      if (d.desc) out.push(`<desc>${escText(d.desc)}</desc>`);
    };
    const styles = () => {
      out.push(`<style class="ss-base">${BASE_CSS}</style>`);
      if (d.css) out.push(`<style class="ss-user">`, escText(d.css).replace(/&#10;/g, '\n'), '</style>');
    };
    const blocks = (sh, v, name) => out.push(...tableBlock(sh, v, name), ...inputsBlock(sortedIds(sh).map(id => [id, sh.cells[id].input]).filter(([id, t]) => t !== display(v[id], sh.cells[id].fmt)), name));
    if (!multi(d)) {
      const sh = d.sheets[0], v = vals[0], g = extent(sh, v), page = d.page;
      const w = page ? page.w : g.W - x0, h = page ? page.h : g.H - y0;
      out.push(`<svg xmlns="${NS}" data-sheet="svg-sheet/${VERSION}" data-rows="${g.rows}"${page ? ` data-page="${page.w}x${page.h}"` : ''}${flags} width="${w}" height="${h}" viewBox="${x0} ${y0} ${w} ${h}">`);
      top();
      blocks(sh, v, '');
      styles();
      out.push(...drawSheet(d, sh, v, '', !!page));
    } else {
      const page = d.page || defaultPage(d), slot = y0 + page.h;
      out.push(`<svg xmlns="${NS}" data-sheet="svg-sheet/${VERSION}" data-page="${page.w}x${page.h}"${flags} width="${page.w}" height="${page.h}" viewBox="${x0} ${y0} ${page.w} ${page.h}">`);
      top();
      d.sheets.forEach((sh, i) => blocks(sh, vals[i], sh.name));
      styles();
      d.sheets.forEach((sh, i) => out.push(`<view id="${sh.name}" viewBox="${x0} ${i * slot + y0} ${page.w} ${page.h}"/>`));
      d.sheets.forEach((sh, i) => {
        out.push(`<svg class="ss-sheet" data-name="${sh.name}" data-rows="${extent(sh, vals[i]).rows}"${i ? ` y="${i * slot}"` : ''} width="${x0 + page.w}" height="${y0 + page.h}">`);
        out.push(...drawSheet(d, sh, vals[i], sh.name + '.', true), '</svg>');
      });
    }
    if (engineLine) out.push(engineLine);
    out.push('</svg>', '');
    return out.join('\n');
  }
  // A sheet's cells, column by column, as they are written.
  const sortedIds = sh => Object.keys(sh.cells).sort((a, b) => { const p = where(a), q = where(b); return p.c - q.c || p.r - q.r; });

  // The shapes and cells of one sheet. prefix starts every id, in the multi-sheet form. On a page,
  // the background and the heading bands cover only the part of the page the sheet uses, and the
  // rest of the page is transparent.
  function drawSheet(d, sh, v, prefix, paged) {
    const g = extent(sh, v), out = [], heads = !!d.headings, grid = d.grid !== false, [x0, y0] = origin(d), ids = sortedIds(sh);
    if (paged) out.push(`<rect class="ss-bg" x="${x0}" y="${y0}" width="${g.W - x0}" height="${g.H - y0}"/>`);
    else out.push(`<rect class="ss-bg"${heads ? '' : ` x="${x0}" y="${y0}"`} width="100%" height="100%"/>`);
    if (heads) {
      out.push(`<rect class="ss-head" width="${paged ? g.W : '100%'}" height="${ROW}"/>`, `<rect class="ss-head" width="${GUTTER}" height="${paged ? g.H : '100%'}"/>`);
    }
    if (grid) {
      // One path: the line under each row, then the line right of the row numbers and of each column.
      const across = g.tops.slice(1).map(y => 'M0 ' + (y - 0.5) + 'H' + g.W);
      const down = [GUTTER, ...g.lefts.map((x, c) => x + g.widths[c])].map(x => 'M' + (x - 0.5) + ' 0V' + g.H);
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
  // The sheets whose content is larger than the page, which the picture cuts off.
  function overflows(d, vals) {
    const [x0, y0] = origin(d), page = d.page || (multi(d) ? defaultPage(d) : null);
    if (!page) return [];
    return d.sheets.filter((sh, i) => { const g = extent(sh, vals[i]); return g.W - x0 > page.w || g.H - y0 > page.h; })
      .map(sh => `sheet ${sh.name} is larger than its ${page.w} x ${page.h} page, so its picture is cut off`);
  }
  // The sheets of a document with several whose names no formula can use.
  const unnamable = d => multi(d) ? d.sheets.filter(sh => !namable(sh.name)).map(sh => `no formula can name sheet ${sh.name}, since ${nameRule(sh.name)}`) : [];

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
    const q = s => /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    return table(m, vals, false).slice(0, rows).map(row => row.slice(0, cols).map(q).join(',') + '\r\n').join('');
  }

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

  function workerMain() {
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
    // Each sheet is {name, named, inputs}: named says whether formulas can name it, as in Costs.B4.
    // Every sheet is calculated in the one job, so a formula on one sheet can use another's cells.
    onmessage = e => {
      const sheets = e.data, each = () => sheets.map(() => Object.create(null));
      const vals = each(), state = each(), compiled = each(), named = Object.create(null);
      const result = v => {
        if (typeof v === 'number') { if (isFinite(v)) return v; throw new Err('#NUM'); }
        if (typeof v === 'string' || typeof v === 'boolean') return v;
        if (v === null || v === undefined) return null;
        throw new Err('#VALUE');
      };
      // Cell id of sheet i.
      const get = (i, id) => {
        const st = state[i], vs = vals[i];
        if (st[id] === 1) throw new Err('#CYCLE');
        if (st[id] !== 2) {
          st[id] = 1;
          let v;
          try {
            const s = sheets[i].inputs[id];
            if (!s) v = null;
            else if (s[0] === '=') {
              const f = compiled[i][id] || (compiled[i][id] = new Function('$s', 'with($s){return(' + s.slice(1) + '\n)}'));
              v = result(f(scopes[i]));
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
      // A cell or a range of sheet i; any other name, REF_ERROR among them, is #REF.
      const cells = (i, k) => {
        let m = RANGE.exec(k);
        if (m) return range(i, m);
        m = REF.exec(k);
        if (m) return get(i, m[1] + m[2]);
        throw new Err('#REF');
      };
      // A sheet by its name, as in Costs.B4: its properties are its cells and ranges.
      sheets.forEach((sh, i) => { if (sh.named) named[sh.name] = new Proxy(Object.create(null), { get: (t, k) => typeof k === 'string' ? cells(i, k) : undefined }); });
      const scopes = sheets.map((sh, i) => new Proxy(Object.create(null), {
        has: (t, k) => typeof k === 'string' && (Object.hasOwn(F, k) || k in named || k === 'REF_ERROR' || REF.test(k) || RANGE.test(k)),
        get: (t, k) => {
          if (typeof k !== 'string') return undefined;
          if (Object.hasOwn(F, k)) return F[k];
          if (k in named) return named[k];
          return k === 'REF_ERROR' || REF.test(k) || RANGE.test(k) ? cells(i, k) : undefined;
        },
      }));
      postMessage(sheets.map((sh, i) => {
        const out = {};
        for (const id of Object.keys(sh.inputs)) {
          try { get(i, id); } catch (x) {}
          out[id] = vals[i][id] instanceof Err ? { e: vals[i][id].e } : vals[i][id];
        }
        return out;
      }));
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
    const src = `(${workerMain})()`;
    // Recalculate every cell of a document's sheets, all in one job, since a formula can use another
    // sheet's cells; resolves to {id: value} for each sheet.
    return async sheets => {
      await ready;
      const job = sheets.map(sh => {
        const inputs = {};
        for (const [id, c] of Object.entries(sh.cells)) if (c.input) inputs[id] = c.input;
        return { name: sh.name, named: namable(sh.name), inputs };
      });
      const r = await new Promise(ok => {
        waiting.set(++n, ok);
        frame.contentWindow.postMessage({ id: n, src, sheets: job, limit: LIMIT_MS }, '*');
      });
      return job.map(({ inputs }, i) => {
        const vals = {};
        for (const [id, s] of Object.entries(inputs)) {
          vals[id] = r.timeout ? (s[0] === '=' ? { e: '#TIMEOUT' } : constant(s)) : clean((r.vals[i] || {})[id]);
        }
        return vals;
      });
    };
  }

  const api = { version: VERSION, parse, serialize, table, display, moveRefs, shiftRefs, renameRefs };
  window.SvgSheet = api;

  // ---- on the command line: an HTML page that only computes -------------------------------------

  if (document.documentElement.localName !== 'svg') {
    let calc = null;
    // Errors name their cell, and in the multi-sheet form its sheet too, as in Costs.B4.
    const recalc = async text => {
      calc = calc || sandbox(document.body);
      const d = parse(text), vals = await calc(d.sheets);
      const errors = d.sheets.flatMap((sh, i) => Object.keys(vals[i]).filter(id => vals[i][id] && typeof vals[i][id] === 'object')
        .map(id => [(multi(d) ? sh.name + '.' : '') + id, vals[i][id].e]));
      return { d, vals, errors };
    };
    // The sheet named name, or the first.
    const pick = (d, name) => {
      const i = name ? d.sheets.findIndex(sh => sh.name === name) : 0;
      if (i < 0) throw new Error(`no sheet is named ${name}; the sheets are ${d.sheets.map(sh => sh.name).join(', ')}`);
      return i;
    };
    api.recalcText = async (text, engineLine) => {
      const { d, vals, errors } = await recalc(text);
      return { text: serialize(d, vals, engineLine), errors, warnings: [...overflows(d, vals), ...unnamable(d)] };
    };
    api.tableText = async (text, inputs, name) => { const { d, vals } = await recalc(text), i = pick(d, name); return table(d.sheets[i], vals[i], inputs); };
    api.csvText = async (text, name) => { const { d, vals } = await recalc(text), i = pick(d, name); return csv(d.sheets[i], vals[i]); };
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
  el('style', {}, ui).textContent = 'svg{user-select:none;-webkit-user-select:none}#ss-ui .sel{fill:rgba(9,105,218,.08);stroke:#0969da;stroke-width:2;pointer-events:none}' +
    '.bar{display:flex;align-items:center;gap:8px;height:100%;box-sizing:border-box;padding:0 6px;background:#f6f8fa;border-bottom:1px solid #d5d9de;font:13px Arial,Helvetica,sans-serif;color:#1f2328}' +
    '.name{min-width:44px;font-weight:bold}.f{flex:1;min-width:0;box-sizing:border-box;height:24px;margin:0;padding:1px 6px;border:1px solid #d5d9de;border-radius:4px;background:#fff;color:inherit;font:13px/20px monospace;outline:none;resize:none;overflow:hidden;white-space:pre}.f:focus{border:2px solid #0969da;padding:0 5px}.st{color:#6e7781;white-space:nowrap}' +
    '.bar.x{align-items:flex-start;padding-top:3.5px}.bar.x>span{line-height:24px}.bar.x>button{margin-top:1.5px}.bar.x .f{overflow-y:auto}' +
    'button,select{font:inherit;padding:2px 8px;border:1px solid #d5d9de;border-radius:4px;background:#fff;color:inherit;cursor:pointer}button:hover{background:#eaeef2}' +
    '.ed{display:block;box-sizing:border-box;width:100%;height:100%;margin:0;border:2px solid #0969da;font:13px/15px Arial,Helvetica,sans-serif;padding:1px 3px 0;outline:none;resize:none;overflow:hidden;white-space:pre}' +
    '.menus{display:inline-flex;align-items:flex-start;padding:0 6px 6px;font:13px Arial,Helvetica,sans-serif;color:#1f2328}' +
    '.menu{pointer-events:auto;position:relative;box-sizing:border-box;min-width:140px;padding:4px 0;background:#fff;border:1px solid #d5d9de;border-radius:6px;box-shadow:0 4px 14px rgba(0,0,0,.18)}.menu+.menu{margin-left:-2px}' +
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
    '#ss-ui .pg{fill:none;stroke:#8250df;stroke-width:1;stroke-dasharray:6 4;pointer-events:none}' +
    '.tabs{display:flex;align-items:flex-end;gap:2px;height:100%;box-sizing:border-box;padding:0 6px;background:#f6f8fa;border-bottom:1px solid #d5d9de;font:12px Arial,Helvetica,sans-serif}' +
    '.tab{margin:0;padding:3px 10px;border:1px solid #d5d9de;border-bottom:0;border-radius:4px 4px 0 0;background:#eaeef2;color:#57606a;white-space:nowrap}.tab.on{background:#fff;color:#1f2328;font-weight:bold}' +
    '.tabname{width:120px;margin:0;padding:2px 6px;border:2px solid #0969da;border-radius:4px 4px 0 0;font:12px Arial,Helvetica,sans-serif;outline:none}' +
    '.menu .pagef{display:flex;align-items:center;gap:6px;padding:4px 12px 6px 22px;white-space:nowrap}.menu .pagef input{width:64px;font:inherit;padding:2px 4px;border:1px solid #d5d9de;border-radius:4px}';
  // The edge of the page, which the picture of each sheet shows and cuts off at.
  const pageRect = el('rect', { class: 'pg', visibility: 'hidden' }, ui);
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
  // The sheets' tabs, between the toolbar and the column letters.
  const tabFo = el('foreignObject', { x: 0, y: -TABS, height: TABS }, ui);
  const tabs = el('div', { class: 'tabs' }, tabFo, XH);
  const edFo = el('foreignObject', { visibility: 'hidden' }, ui);
  const input = el('textarea', { rows: 1, wrap: 'off', spellcheck: 'false', class: 'ed' }, edFo, XH);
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
  const focusGrid = () => { if (!editing) clip.focus({ preventScroll: true }); };
  root.appendChild(ui);
  const calc = sandbox(boxFo);
  const say = s => { status.textContent = s; };

  const geom = () => extent(model, vals);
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

  function layout() {
    // A margin of 4 keeps the whole fill handle on screen at the last row and column.
    const g = geom(), page = doc.page || (multi(doc) ? defaultPage(doc) : null), [x0, y0] = origin(doc);
    const W = Math.max(g.W + 4, 480, menuOpen ? +menuFo.getAttribute('width') : 0, page ? x0 + page.w + 4 : 0);
    const H = Math.max(g.H + 4, menuOpen ? +menuFo.getAttribute('height') : 0, page ? y0 + page.h + 4 : 0);
    // The bar sits above the sheet, at negative y, so it grows upwards and the sheet keeps its
    // coordinates. Expanded, it is as many lines tall as the input with the most lines in the
    // sheet, from 3 to 10, and scrolls past that. It follows the sheet, not the selected cell, so
    // the grid doesn't move under the pointer as the selection moves.
    const bh = BAR + BAR_LINE * (expanded ? Math.min(Math.max(most, 3), 10) - 1 : 0), top = bh + TABS;
    root.setAttribute('width', W);
    root.setAttribute('height', H + top);
    root.setAttribute('viewBox', `0 ${-top} ${W} ${H + top}`);
    barFo.setAttribute('width', W);
    barFo.setAttribute('y', -top);
    barFo.setAttribute('height', bh);
    tabFo.setAttribute('width', W);
    for (const [k, v] of Object.entries(page ? { x: x0 + 0.5, y: y0 + 0.5, width: page.w - 1, height: page.h - 1, visibility: 'visible' } : { visibility: 'hidden' })) pageRect.setAttribute(k, v);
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
    nameBox.textContent = id;
    // A textarea keeps its scroll position when its value is set, so show the input from its start.
    if (!editing) { formula.value = model.cells[id] ? model.cells[id].input : ''; formula.scrollTop = formula.scrollLeft = 0; }
  }

  // Draw the sheet from its canonical text, so what is shown is what Save writes, except that the
  // headings and the grid always show here: editing needs them, whatever the picture shows.
  // Only the sheet being edited is drawn, as a document of that one sheet would draw it.
  function render() {
    const view = { ...doc, headings: true, grid: true, page: null, sheets: [{ ...model, name: SHEET1 }] };
    const fresh = new DOMParser().parseFromString(serialize(view, [vals], ''), 'image/svg+xml').documentElement;
    for (const n of [...root.childNodes]) if (n !== me && n !== ui) n.remove();
    for (const n of [...fresh.childNodes]) root.insertBefore(document.importNode(n, true), me);
    root.setAttribute('data-rows', fresh.getAttribute('data-rows'));
    if (menuOpen) refreshMenu();
    renderTabs();
    most = Object.values(model.cells).reduce((n, c) => Math.max(n, c.input.split('\n').length), 1);
    layout();
  }

  // Every sheet is recalculated, all together, since a formula can use another sheet's cells.
  function recalc() {
    pending = pending.then(async () => {
      try {
        allVals = await calc(doc.sheets);
        say(`svg-sheet ${VERSION} · formulas sandboxed`);
      } catch (x) { say(`recalculation failed: ${x.message}`); }
      vals = allVals[doc.sheets.indexOf(model)] || {};
      render();
    });
    return pending;
  }

  // The document as undo keeps it, with which sheet was being edited.
  const snapshot = () => JSON.stringify({ page: doc.page, headings: doc.headings, grid: doc.grid, sheets: doc.sheets, active: doc.sheets.indexOf(model) });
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
  const undoLast = () => travel(undo, redo, 'undo'), redoLast = () => travel(redo, undo, 'redo');
  const cell = id => model.cells[id] || (model.cells[id] = { input: '' });
  const commit = changes => change(() => { for (const [id, s] of changes) cell(id).input = s; });

  // ---- sheets ---------------------------------------------------------------------------------------
  // A tab per sheet, and + to insert one. A click on a tab shows its sheet, and a double click
  // renames it in place. Each sheet keeps its selection while another is shown.

  const sels = new WeakMap(), A1 = () => ({ r: 1, c: 0, r2: 1, c2: 0 });
  let renaming = null;
  function showSheet(sh) {
    if (sh === model) return;
    if (editing) endEdit(true, 0, 0);
    sels.set(model, { ...sel });
    model = sh;
    vals = allVals[doc.sheets.indexOf(sh)] || {};
    sel = sels.get(sh) || A1();
    render();
    focusGrid();
  }
  // Sheet1, Sheet2 and so on: the first such name no sheet has.
  const freeName = () => { let n = 1; while (doc.sheets.some(sh => sh.name === 'Sheet' + n)) n++; return 'Sheet' + n; };
  // A new sheet goes after the one being edited, with 10 columns and 20 rows, which fill the default
  // page. A document's second sheet gives it a page, if it had none, since every sheet then needs one.
  function insertSheet() {
    if (editing) endEdit(true, 0, 0);
    const sh = { name: freeName(), rows: 20, widths: Array(10).fill(WIDTH), cells: {} }, at = doc.sheets.indexOf(model) + 1;
    sels.set(model, { ...sel });
    return change(() => { doc.sheets.splice(at, 0, sh); if (!doc.page) doc.page = defaultPage(doc); model = sh; sel = A1(); });
  }
  function deleteSheet() {
    if (doc.sheets.length < 2) return say('a document keeps at least one sheet');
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
  // Each formula that names a sheet by its name changes with it: renamed, or REF_ERROR when deleted.
  const renameAll = (from, to) => {
    if (!namable(from)) return;
    for (const sh of doc.sheets) for (const c of Object.values(sh.cells)) if (c.input[0] === '=') c.input = '=' + renameRefs(c.input.slice(1), from, to);
  };
  function renameSheet(sh, v) {
    if (v === sh.name) return;
    const problem = nameProblem(v, sh);
    if (problem) return say(`not renamed: ${problem}`);
    return change(() => { renameAll(sh.name, v); sh.name = v; });
  }
  function startRename(sh) {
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
    if (rebuild || tabs.getAttribute('data-names') !== names) {
      tabs.textContent = '';
      tabs.setAttribute('data-names', names);
      for (const sh of doc.sheets) {
        const b = el('button', { type: 'button', class: 'tab', 'data-sheet': sh.name, title: 'Double-click to rename' }, tabs, XH);
        b.textContent = sh.name;
        b.addEventListener('click', () => showSheet(doc.sheets.find(x => x.name === b.getAttribute('data-sheet'))));
        b.addEventListener('dblclick', () => startRename(doc.sheets.find(x => x.name === b.getAttribute('data-sheet'))));
      }
      const add = el('button', { type: 'button', class: 'tab add', title: 'Insert sheet' }, tabs, XH);
      add.textContent = '+';
      add.addEventListener('click', insertSheet);
    }
    for (const b of tabs.querySelectorAll('.tab[data-sheet]')) b.classList.toggle('on', b.getAttribute('data-sheet') === model.name);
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

  const MIN_W = 16, MAX_W = 2000;
  const clampW = w => Math.max(MIN_W, Math.min(MAX_W, Math.round(w)));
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
      for (const c of cols) {
        let w = 0;
        for (const t of document.querySelectorAll(`#col-${colName(c)} text[id]`)) if (t.textContent) w = Math.max(w, ...lineLengths(t));
        if (w) model.widths[c] = clampW(Math.ceil(w) + 2 * PAD + 2);
      }
    });
  }
  // The length of each line of a cell, as drawn: the first line is what the other lines leave.
  function lineLengths(t) {
    const rest = [...t.querySelectorAll('tspan[dy]')].map(s => s.getComputedTextLength());
    return [t.getComputedTextLength() - rest.reduce((a, b) => a + b, 0), ...rest];
  }
  const fitSelected = () => { const [c0, c1] = span('c'); return fitColumns(Array.from({ length: c1 - c0 + 1 }, (x, i) => c0 + i)); };

  // ---- fill -----------------------------------------------------------------------------------------
  // Copies the block src over the rest of dst, which contains it, repeating src as often as needed.
  // A copied formula's references move as shiftRefs says, styles are copied, and an empty source
  // cell empties its copies, as in Excel. Blocks are {r0, r1, c0, c1}.

  const norm = s => ({ r0: Math.min(s.r, s.r2), r1: Math.max(s.r, s.r2), c0: Math.min(s.c, s.c2), c1: Math.max(s.c, s.c2) });
  const wrap = (x, n) => (x % n + n) % n;
  function fillCells(src, dst) {
    return change(() => {
      const h = src.r1 - src.r0 + 1, w = src.c1 - src.c0 + 1, names = namedSheets(doc);
      for (let r = dst.r0; r <= dst.r1; r++) {
        for (let c = dst.c0; c <= dst.c1; c++) {
          if (r >= src.r0 && r <= src.r1 && c >= src.c0 && c <= src.c1) continue;
          const sr = src.r0 + wrap(r - src.r0, h), sc = src.c0 + wrap(c - src.c0, w), from = model.cells[cellId(sr, sc)];
          if (!from) { delete model.cells[cellId(r, c)]; continue; }
          const copy = { ...from };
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
  async function downloadCopy() { await pending; download(text(), fileName(), 'image/svg+xml'); say(`downloaded ${fileName()}`); }
  async function exportCsv() {
    await pending;
    // budget.sheet.svg gives budget.csv, and the sheet Costs of report.sheet.svg report-Costs.csv.
    const name = fileName().replace(/(\.sheet)?\.svg$/i, '') + (multi(doc) ? '-' + model.name : '') + '.csv';
    download(csv(model, vals), name, 'text/csv');
    say(`exported ${name}`);
  }
  // The File System Access API (Chrome and Edge): pick a file once, then Save writes to it.
  async function saveTo(pick) {
    await pending;
    if (!window.showSaveFilePicker) return say('saving to a file needs Chrome or Edge; use Download a copy');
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
      list.style.marginTop = (parseFloat(lists[level - 1].list.style.marginTop) || 0) + from.offsetTop - 4 + 'px';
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
  // Page setup: the size of every sheet's picture, in px. A document with one sheet can instead fit
  // its picture to the sheet, as it does by default, and the fields then show the picture's size.
  function pageSetup(list) {
    const f = el('div', { class: 'pagef' }, list, XH), g = geom(), [x0, y0] = origin(doc);
    const p = doc.page || (doc.sheets.length === 1 ? pageOf((g.W - x0) + 'x' + (g.H - y0)) : defaultPage(doc));
    const num = (label, v) => {
      el('span', {}, f, XH).textContent = label;
      return el('input', { type: 'number', min: label === 'Width' ? 100 : 50, max: 4000, value: v, 'data-page': label.toLowerCase() }, f, XH);
    };
    const w = num('Width', p.w), h = num('Height', p.h);
    el('span', {}, f, XH).textContent = 'px';
    const apply = () => {
      const W = Math.round(+w.value), H = Math.round(+h.value);
      if (!(W >= 100 && W <= 4000 && H >= 50 && H <= 4000)) return say('a page is 100 to 4000 px wide and 50 to 4000 px tall');
      showMenu(false);
      if (!doc.page || doc.page.w !== W || doc.page.h !== H) change(() => { doc.page = { w: W, h: H }; });
    };
    const b = el('button', { type: 'button', class: 'apply' }, f, XH);
    b.textContent = 'Apply';
    b.addEventListener('click', apply);
    for (const x of [w, h]) x.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); apply(); } });
    item(list, 'Set page to selection', pageToSelection);
    if (doc.sheets.length === 1) item(list, 'Fit to content', () => { if (doc.page) change(() => { doc.page = null; }); }, { ticked: () => !doc.page });
  }
  // The headings add a band above the sheet and one left of it, so turning them on or off grows or
  // shrinks a page by as much, and the picture keeps showing the same cells.
  function keepCells() {
    if (!doc.page) return;
    const s = doc.headings ? 1 : -1;
    doc.page = pageOf((doc.page.w + s * (GUTTER - 1)) + 'x' + (doc.page.h + s * (ROW - 1)));
  }
  // A page starts where the picture does, at A1 or at the headings, so the selection sets where it
  // ends: at the selection's bottom-right corner, within a page's limits.
  function pageToSelection() {
    const [x0, y0] = origin(doc), b = box(sel.r, sel.c, sel.r2, sel.c2), W = b.x + b.w - x0, H = b.y + b.h - y0;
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
      item(l, 'Export CSV', exportCsv);
      rule(l);
      item(l, 'Page setup…', null, { sub: pageSetup });
    }],
    ['Edit', l => {
      item(l, 'Undo', undoLast, { key: MOD + 'Z', disabled: !undo.length });
      item(l, 'Redo', redoLast, { key: MOD === 'Ctrl+' ? 'Ctrl+Y' : '\u21e7\u2318Z', disabled: !redo.length });
      rule(l);
      item(l, 'Cut', () => copyNow(true), { key: MOD + 'X' });
      item(l, 'Copy', () => copyNow(false), { key: MOD + 'C' });
      item(l, 'Paste', pasteNow, { key: MOD + 'V' });
      rule(l);
      item(l, 'Fill', null, { sub: m => { item(m, 'Down', fillDown, { key: MOD + 'D' }); item(m, 'Right', fillRight, { key: MOD + 'R' }); } });
      item(l, 'Clear contents', clear, { key: 'Del' });
      item(l, 'Delete rows', () => remove('r'));
      item(l, 'Delete columns', () => remove('c'));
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
      item(l, 'Rows above', () => insert('r', false));
      item(l, 'Rows below', () => insert('r', true));
      item(l, 'Columns left', () => insert('c', false));
      item(l, 'Columns right', () => insert('c', true));
    }],
    ['Format', l => {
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
      item(l, 'Clear formatting', clearFormat, { key: MOD + '\\' });
    }],
    ['Sheet', l => {
      item(l, 'Insert sheet', insertSheet);
      item(l, 'Rename sheet…', () => startRename(model));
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
    if (barFo.contains(e.target) || tabFo.contains(e.target) || menuFo.contains(e.target) && (!mod || e.key.length > 1)) return;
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
  const point = e => new DOMPoint(e.clientX, e.clientY).matrixTransform(root.getScreenCTM().inverse());
  // Whether a pointer event is on the toolbar, the edit box or the menu, which the sheet's own
  // handlers leave alone: a click, a double click or a hover there never acts on the cells under it.
  const onUi = e => [barFo, tabFo, edFo, menuFo, backdrop].some(n => n.contains(e.target));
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
    if (!drag) { root.style.cursor = !onUi(e) && edgeAt(e) >= 0 ? 'col-resize' : ''; return; }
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
    if (onUi(e)) return;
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
      if (editing || menuFo.contains(e.target) || tabFo.contains(e.target)) return;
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
    if (editing || menuFo.contains(e.target) || tabFo.contains(e.target)) return;
    e.preventDefault();
    pasteText(e.clipboardData.getData('text/plain'));
  });

  Object.assign(api, {
    doc, commit, copyText, save, saveTo, text, values: () => vals, idle: () => pending, selection: () => ({ ...sel }),
    csv: () => csv(model, vals), menu: showMenu, sheet: name => { const sh = doc.sheets.find(x => x.name === name); if (sh) showSheet(sh); },
  });
  // The sheet being edited.
  Object.defineProperty(api, 'model', { get: () => model });
  api.ready = recalc().then(focusGrid);
})();
