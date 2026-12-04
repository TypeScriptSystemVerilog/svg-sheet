# svg-sheet: a spreadsheet stored as one SVG file

An svg-sheet is a small spreadsheet, one sheet per file, stored as an SVG. Where no script can run,
the file is a plain picture of the fully calculated table: in a repository's file view, in a
markdown `<img>`, behind a strict content security policy, and in converters such as librsvg. When
you open the file from disk in Chrome, Edge or Firefox, an engine embedded in the file recalculates
it and lets you edit it. You can type into cells, insert and delete rows and columns, set
backgrounds, bold, number formats and borders, copy and paste with Excel, save, and export CSV.
Formulas are plain JavaScript expressions. The file keeps one cell per line, so a diff shows the
cells that changed, and tools and AI agents can read and edit a sheet as text.

[![A home office budget. Rows 3 to 12 list five items with quantity, unit price, line total and share of the subtotal, then a subtotal of 1,246.48, a 10% discount, 8.25% sales tax and a total of 1,214.38. Rows 14 to 19 spread the total over 12 months at 6.0%: 104.52 a month, 1,254.21 in all, 39.83 of it interest.](examples/home-office-budget.svg)](examples/home-office-budget.svg)

Blue numbers are inputs, and every other number is a formula. To edit the example, download
[examples/home-office-budget.svg](examples/home-office-budget.svg) and open it from disk in a
browser.

This is version 0.2. It is young: the file format may still change between versions, but every
version's engine stays pinned in this repository, and `upgrade` moves a sheet to the latest one.

## Contents

1. [Files](#1-files)
2. [The file format](#2-the-file-format)
3. [Formulas](#3-formulas)
4. [Editing in a browser](#4-editing-in-a-browser)
5. [Commands](#5-commands)
6. [How formulas run, and what opening a sheet can do](#6-how-formulas-run-and-what-opening-a-sheet-can-do)
7. [What was verified](#7-what-was-verified)
8. [Open items](#8-open-items)

## 1. Files

| File | What it is |
| --- | --- |
| `engine.js` | The engine's source: the parser, the sandboxed evaluator, the canonical writer and the editing layer with its menu. |
| `build.mjs` | The build step. It minifies `engine.js` to one line in `releases/<version>.min.js` and pins its sha256 in `releases.json`. Given sheets, it also puts the new engine into them. |
| `releases.json`, `releases/` | The pinned engine releases. `check` accepts only these. |
| `sheet.mjs` | The command line: `recalc`, `check`, `new`, `upgrade`, `show` and `csv` ([§5](#5-commands)). |
| `chrome.mjs` | A small driver for headless Chrome over the DevTools protocol, with no dependencies. The command line and the tests use it. |
| `firefox.mjs` | A small driver for headless Firefox over WebDriver BiDi, with no dependencies. The tests use it. |
| `test.mjs` | The tests ([§7](#7-what-was-verified)). |
| `examples/` | Example sheets. |
| `tools/render-librsvg.py` | Renders a sheet to PNG and PDF with librsvg, to check the static view outside a browser. |

The command line needs Node 22 or later and Chrome or Chromium. The tests also use Firefox if it is
installed. Nothing needs `npm install`. The one development dependency, acorn, is optional: when it
is present, `build.mjs` checks that minifying left the token stream unchanged.

## 2. The file format

A sheet is an `<svg>` whose root carries `data-sheet="svg-sheet/0.2"` and `data-rows`. Each cell is
one `<text>` element on its own line:

```xml
<text id="D17" x="100%" dx="-4" y="389" text-anchor="end" style="font-weight:bold" data-fmt="#,##0.00" data-f="=D12 * (B16 / 12) / (1 - (1 + B16 / 12) ** -B15)">104.52</text>
```

- **`id`** is the cell's coordinate, `D17`, in A1 notation.
- **The content** is the calculated value, formatted.
- **`data-f`** is the cell's input: a formula starting with `=`, a number, or text. It is left out
  when it equals the content, as for the label `Desk` or the input `12`. Text that would otherwise
  read as a number or a formula starts with `'`.
- **`data-fmt`** is the number format: `0`, `0.00`, `#,##0.00`, `0%`, `0.0%` and the like. Without
  one, a number shows up to 10 significant digits.
- **`class` and `style`** are ordinary SVG styling. The file's `<style class="ss-user">` block holds
  the sheet's own classes, such as `.in` for inputs in the example.
- **`data-align`** (`l`, `c` or `r`) overrides the alignment: numbers align right and text left.
- **`data-bg`** is the cell's background, a `#rgb` or `#rrggbb` colour.
- **`data-border`** lists the cell's borders, from `t`, `r`, `b` and `l` (top, right, bottom, left).

A `<text>` can't draw a background or a border, so the engine writes them as a `<rect>` and
`<line>` elements at the start of the cell's own line, before its `<text>`. The `data-` attributes
are what the engine reads back; the shapes only draw them.

Attributes always come in the same order, and numbers are formatted by rules that give the same
text every time. Recalculating an unchanged sheet gives a byte-identical file.

**Layout.** Each column is a nested `<svg class="ss-col" id="col-D" x="…" width="…">` that holds
that column's cells. A cell carries only its row's `y`. Its `x` is `4` (aligned left), `50%`
(centred) or `100%` with `dx="-4"` (aligned right), so a cell's line never depends on any column's
width. All the vertical grid lines are one `<path>`, the row lines are one pattern fill, and both
are drawn before the cells, so a long label spills over them into empty neighbours, as in Excel.

A diff then reads like this:

| Change | Lines that change |
| --- | --- |
| A value changes | The cell, and each cell that depends on it. |
| A cell's style changes | The cell. |
| A column is widened | The root line, the grid path, and the `<svg>` line of that column and of each column to its right. No cell changes. |
| A row is added at the end | The root line, the grid path, and one row number. |
| A row is inserted in the middle | Also every cell below it, whose `y` changes, and every formula whose references move. |
| The engine is upgraded | The one engine line, plus whatever the new engine writes differently. |

**The engine line.** The last element is the engine, minified to one line, with its version and
the sha256 of its code:

```xml
<script data-engine="svg-sheet/0.2" data-sha256="3e59…0598"><![CDATA[(function(){…})();]]></script>
```

**Canonical form.** The engine writes the whole file from what it read: the title, the
description, the user styles, the column widths and the cells. Anything else is dropped. The reader
is lenient, so a tool can add a line such as `<text id="D7" data-f="=B7 * C7"/>` anywhere in the
file, or widen a column by editing its `width`, and `recalc` puts the file in canonical form.

**Older versions.** The engine reads a version 0.1 sheet too, whose column widths left out a 4 px
inset on each side, and `upgrade` rewrites it as version 0.2 at the same widths.

## 3. Formulas

A formula is `=` followed by one JavaScript expression.

- **References.** `B3` is the value of cell B3, and `$B$3` means the same. An empty cell is `null`,
  which counts as 0 in arithmetic. The `$` matters only to your reading for now; inserting and
  deleting rows and columns moves every reference alike.
- **Ranges.** `D4_D8` is the array of D4 to D8, row by row. A range can't be written `D4:D8`,
  because that isn't JavaScript; `D4_D8` is an identifier, so no rewriting is needed.
- **Functions.** `SUM`, `MIN`, `MAX`, `COUNT`, `AVERAGE`, `ROUND`, `ROUNDUP`, `ROUNDDOWN`,
  `CEILING`, `FLOOR`, `ABS`, `SQRT`, `IF`, `AND`, `OR` and `NOT` work as in Excel. Everything else
  in JavaScript is there as well, such as the `? :` in the example's discount,
  `=D9 > 1000 ? -B10 * D9 : 0`, and the `**` in its monthly payment.
- **Errors.** A cell shows `#ERR` when its formula throws, `#CYCLE` on a circular reference, `#NUM`
  for an infinite or not-a-number result, `#VALUE` for a result that is not a number, text or
  true/false, `#REF` for a reference to a deleted row or column, and `#TIMEOUT`
  ([§6](#6-how-formulas-run-and-what-opening-a-sheet-can-do)). An error flows on to the cells that
  use it.

When you delete a row or column, a formula that referred to a cell in it gets `REF_ERROR` in that
reference's place, so it shows `#REF` until you fix it. A range that loses some of its cells
shrinks; a range that loses all of them becomes `REF_ERROR`.

## 4. Editing in a browser

Open the file from disk in Chrome, Edge or Firefox. A toolbar above the grid holds the menu button
(☰), the selected cell's name, the formula bar, a status line and a Save button.

**Selecting.** Click a cell to select it, and drag or shift-click to select a range. Click a column
letter or a row number to select the whole column or row, and drag or shift-click across letters or
numbers to select several. Click the corner above the row numbers to select everything. The arrow
keys move the selection, and with shift they extend it.

**Typing.** Type to replace a cell. To change a formula or value, click in the formula bar, or
press Enter or F2, or double-click the cell; each opens the cell's input for editing. Enter and Tab
save the edit and move down or right, Shift+Enter and Shift+Tab move up or left, Escape drops the
edit, and Ctrl+S saves it and then the file. An edit started in the cell shows in the formula bar
as you type, and a click on the bar carries it on there.

**The menu** acts on the selection:

| Group | Items |
| --- | --- |
| Edit | Undo (Ctrl+Z), Cut (Ctrl+X), Copy (Ctrl+C), Paste (Ctrl+V), Clear (Delete). |
| Rows and columns | Insert rows above or below, Delete rows, Insert columns left or right, Delete columns. Each inserts or deletes as many rows or columns as are selected, and moves the references in every formula to match. |
| Cell style | Bold, which toggles; Number format; Background, from six swatches, no fill or a colour picker; Borders: All, Outline, Top, Bottom, Left, Right or None. |
| File | Save to file…, Download a copy, Export CSV. |

On a Mac, the keys use ⌘ in place of Ctrl.

**Copy and paste.** Copy puts the selection's values on the clipboard as tab-separated text, which
is what Excel puts there. Paste reads tab-separated text into the sheet from the selected cell
onwards, grows the sheet if needed, and selects what it pasted. Values such as `1,234.5` and `12.5%`
become numbers again. The keys always work. The menu's Paste uses the browser's Clipboard API, so
the browser may ask you first; Firefox shows a small Paste button to click.

**Undo** keeps the last 100 changes.

**Saving.** A page opened from disk can't write its own file, so there are three ways out:

- **Save to file…** (Chrome and Edge) asks where to save, using the File System Access API. After
  that, Save and Ctrl+S write to the same file without asking. Pick the file you opened to save in
  place.
- **Download a copy** downloads the updated sheet under its own name. In Firefox, which has no File
  System Access API, Save and Ctrl+S do this.
- **Export CSV** downloads the values as shown, with standard CSV quoting.

Run `check` ([§5](#5-commands)) on a saved sheet before you commit it.

## 5. Commands

Run these from the repository's folder.

```bash
node sheet.mjs recalc sheet.svg       # recompute every cell and rewrite the static values
node sheet.mjs check sheet.svg        # exit 1 if anything is stale or not allowed
node sheet.mjs new sheet.svg --title "Title" --cols 8 --rows 20
node sheet.mjs upgrade sheet.svg      # replace the engine with the latest pinned release
node sheet.mjs show sheet.svg [--inputs]   # print the values, or the inputs, as a grid
node sheet.mjs csv sheet.svg          # print the values as shown, as CSV
node build.mjs [sheet.svg ...]        # rebuild and pin the engine, then upgrade the sheets
node test.mjs                         # the tests
```

`check` reads a sheet without running its script. It fails when one of these is true:

- the engine line is missing, or is not a pinned release;
- there is another script element;
- a static value is stale, or the file is not in canonical form, which also catches event
  attributes and extra elements; the message names the cell;
- a style could load a file (`url(`, `@import`, `image-set` and the like);
- a `data-bg` is not a colour.

`recalc` refuses a sheet whose engine is not pinned. `upgrade` replaces that engine, so run it only
after reading the sheet's formulas.

**For a tool or an agent.** Edit the `data-f` attributes as text. You can't run the embedded
script, so run `recalc` to bring the static values up to date, and `check` before you commit a
sheet. For a sheet from outside, run `check` before anyone opens it in a browser.

**Changing the engine.** `build.mjs` refuses to pin a version that is already pinned to other
bytes. Raise `VERSION` in `engine.js` for every engine change once a version has been published.
`--repin` overwrites a pin, and is only for a version nobody else has yet. Every sheet then needs
`upgrade`, which changes one line in each.

## 6. How formulas run, and what opening a sheet can do

**In a browser.** Formulas never run in the page itself. The engine starts a sandboxed iframe
(`sandbox="allow-scripts"`, so it has an opaque origin) whose content carries this policy:

```text
default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; worker-src blob:
```

The iframe starts a worker, which inherits that policy, and the formulas run in the worker. There
they have no DOM and can't navigate. A worker has no WebRTC or `sendBeacon`, and the policy refuses
fetch, XHR, WebSocket, EventSource and `importScripts`. If a recalculation takes longer than 3 s,
the iframe replaces the worker, and every formula shows `#TIMEOUT` until the slow one is fixed.

**On the command line.** Nothing evaluates a formula in Node: no `eval`, `new Function` or
`node:vm`. `sheet.mjs` starts headless Chrome with no network. A dead proxy takes every request,
every host name fails to resolve, and every request the page makes is answered from memory or
refused. It loads a blank page that holds the pinned release from `releases/` and hands it the
sheet's text. The engine reads the text with `DOMParser`, so the file's own script never runs, and
then computes in the same iframe and worker as in a browser. The command line therefore runs
exactly the browser's engine, inside the browser's sandbox.

**What opening a sheet can do.** Opening a sheet runs its script. From `file://`, Chrome and
Firefox give the page an opaque origin, so it can't read other files. A tampered engine could still:

- send out whatever is typed or pasted into it;
- send a beacon saying when it was opened;
- draw a fake login box;
- offer downloads;
- write itself into every file saved from it.

That is why the engine is pinned by its hash, and why `check` should run before a sheet from
outside is opened or committed. It is also why the sheet is meant to be opened from disk, not from
a local web server: a sheet served from one shares an origin with everything that server serves,
and could read all of it.

With a pinned engine, formulas are the remaining risk, and the sandbox keeps them off the network.
Formulas are still code, though. A formula can make other cells show values that their own
formulas don't give, for example by replacing a built-in function inside the worker. Read the
`data-f` lines of a sheet from outside as you would read code.

## 7. What was verified

This was checked on 2026-12-04, with Chrome 158, Firefox 161, librsvg 2.61.3 and Node 24.

**The static view.** In each browser, `test.mjs` opens the example on its own, behind the policy
`default-src 'none'; style-src 'unsafe-inline'; sandbox`, and through `<img>`. It then reads twelve
pixels from a screenshot: the header band, grid lines, the header and total fills, four borders and
an empty cell. The grid would sit 32 px lower if the script had run. librsvg rendered the example
correctly to PNG and, through cairo, to a PDF whose text can be selected. The screenshots and the
renders were also inspected by eye.

**`test.mjs`** passes all 77 of its checks:

- **The command line.** `recalc` leaves the example byte-identical, twice. `check` passes it, and
  `csv` prints its values. `check` names the cell when a static value is stale or a formula was
  edited without `recalc`. It fails a changed engine line (and one whose `data-sha256` was changed
  to match), a second script element, an `onload` attribute, a background that is not a colour, and
  a style with `url(`. `recalc` refuses a changed engine, and `upgrade` restores it. `new` makes a
  sheet that passes `check`. A version 0.1 sheet recalculates with the 0.1 engine, and `upgrade`
  moves it to 0.2 at the same column widths.
- **Editing in Chrome, from `file://`,** with real mouse and key events:
  - the engine's first recalculation gives the file byte for byte;
  - typing into a quantity recalculates every total;
  - the formula bar shows a cell's formula, and a formula typed there commits on Enter; Escape
    drops an edit there, and an edit started in the cell carries over to the bar;
  - column letters, row numbers, shift-clicks and the corner select columns, rows and everything;
  - inserting a row moves the rows below and every reference to them, a row typed into the gap
    joins the subtotal's range, and deleting it moves everything back;
  - inserting and then deleting a column gives the file back byte for byte;
  - deleting a row that a formula uses gives `#REF`, and Ctrl+Z puts it back;
  - a background swatch, Bold on and off, Outline and None borders, and a number format;
  - Ctrl+C, Ctrl+V and the menu's Cut, Paste, Copy, Clear and Undo, through the real clipboard;
  - pasting Excel-style text (a quoted tab, `1,234.5`, `12.5%`) fills cells and grows the sheet;
  - Export CSV downloads what `csv` prints;
  - Download a copy saves what the engine writes, the copy passes `check`, and its diff touches
    only cell lines and the sheet's size;
  - Save to file… asks for a file once, and Save then writes to it again. A stand-in for the file
    picker recorded what was written, because the real picker needs a person.
- **Editing in Firefox,** over WebDriver BiDi, with real events. The first recalculation gives the
  file byte for byte, and an edit recalculates. A formula typed into the formula bar commits on
  Enter. The menu inserts a row, and Ctrl+Z takes it out.
  Ctrl+C, Ctrl+V and Ctrl+X work, and so do the menu's Copy and Paste. Save to file… says it needs
  Chrome or Edge.
- **The sandbox, in Chrome and Firefox,** with the network on and a canary server. The page itself
  reaches the canary. No formula does, whether by fetch, `importScripts`, XHR, WebSocket,
  EventSource or (in Chrome) setting `location`. A formula sees no `document`, no
  `RTCPeerConnection` and no `sendBeacon`. An endless loop shows `#TIMEOUT` after about 3.5 s, and
  the sheet recovers once it is removed.

**Not verified:** how a code host such as GitHub shows the file, Edge and Safari, Excel itself
(only the text format Excel uses), the real file picker, Firefox's Paste prompt (the tests turn it
off with a testing preference), and a real desktop clipboard (the tests used each headless
browser's own).

## 8. Open items

- **Open:** Resizing columns from the browser. Today you edit a column's `width` and run `recalc`.
- **Open:** Filling a formula down or across with its references shifted, and `$` that pins a
  reference when you do.
- **Open:** Named cells. Version 0.2 has only A1 references.
- **Open:** Whether to accept Excel's `D4:D8` for ranges by rewriting it before evaluation. It
  clashes with JavaScript's `? :`, which is why ranges are written `D4_D8`.
- **Open:** Italic, font size, text colour and alignment from the menu. Today they are a `style` or
  `data-align` edited as text.
- **Open:** A per-cell timeout. Today one slow formula sets every formula to `#TIMEOUT`.
- **Open:** Whether the static view should show the column letters and row numbers. They help
  when talking about cells, but a table in a document may read better without them.
- **Open:** The engine adds 31.8 KB to every file; the example is 42 KB in all. A minifier that
  renames identifiers would roughly halve that.
- **Open:** A save from Firefox may, rarely, differ from `recalc` in Chrome. Number formatting is
  exact in both, but `Math` functions may differ in the last bit. `check` would flag such a file.
- **Open:** A formula that uses `Date.now()` or `Math.random()` makes `check` fail every time.
  Nothing warns about it yet.
- **Open:** Running `check` and the tests in CI.

## License

MIT; see [LICENSE](LICENSE).
