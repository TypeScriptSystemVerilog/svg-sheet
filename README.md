# svg-sheet: a spreadsheet stored as one SVG file

An svg-sheet is a small spreadsheet, one sheet per file, stored as an SVG. Where no script can run,
the file is a plain picture of the fully calculated table: in a repository's file view, in a
markdown `<img>`, behind a strict content security policy, and in converters such as librsvg. When
you open the file from disk in Chrome, Edge or Firefox, an engine embedded in the file recalculates
it and lets you edit it. You can type into cells, insert and delete rows and columns, resize
columns, fill formulas down and across, set backgrounds, bold, number formats and borders, copy and
paste with Excel, save, and export CSV.
Formulas are plain JavaScript expressions. Read as text, the file opens with a markdown table of
the values as shown and then the formulas, so a person or an AI agent can read the sheet without the
markup that draws it. The file keeps one cell per line, so a diff shows the cells that changed, and
tools and agents can edit a sheet as text.

[![A home office budget. Rows 3 to 12 list five items with quantity, unit price, line total and share of the subtotal, then a subtotal of 1,246.48, a 10% discount, 8.25% sales tax and a total of 1,214.38.](examples/home-office-budget.sheet.svg)](examples/home-office-budget.sheet.svg)

Blue numbers are inputs, and every other number is a formula. The [examples](#examples) below show
the rest of what a sheet can do.

> [!IMPORTANT]
> **On GitHub, a sheet is only a picture and text.** GitHub never runs a sheet's script, so nothing
> on its website opens a sheet as a spreadsheet: not this page, not the file's page, and not its Raw
> link. To use a sheet as a spreadsheet, download it and open it from disk in Chrome, Edge or
> Firefox. [Three views of one file](#three-views-of-one-file) says how, and why a sheet is built
> this way.

This is version 0.6. It is young: the file format may still change between versions, but every
version's engine stays pinned in this repository, and `upgrade` moves a sheet to the latest one.

## Contents

[Three views of one file](#three-views-of-one-file) and [Examples](#examples) come first, then:

1. [Files](#1-files)
2. [The file format](#2-the-file-format)
3. [Formulas](#3-formulas)
4. [Editing in a browser](#4-editing-in-a-browser)
5. [Commands](#5-commands)
6. [How formulas run, and what opening a sheet can do](#6-how-formulas-run-and-what-opening-a-sheet-can-do)
7. [What was verified](#7-what-was-verified)
8. [Open items](#8-open-items)

## Three views of one file

A sheet is one file, but what you see depends on where you open it. The file is the same
everywhere; what differs is whether its script can run.

| View | What you see | Where you see it |
| --- | --- | --- |
| **Picture** | The calculated table, drawn. | A markdown image, on GitHub or anywhere else. A file's page on GitHub, and its Raw link. librsvg and other converters. |
| **Text** | The markdown table of the values, the inputs block, then the markup that draws the picture. | The file's Code view and diffs on GitHub. An editor, a terminal, an AI agent. |
| **Spreadsheet** | The sheet, recalculated, ready to edit. | The file opened from disk in Chrome, Edge or Firefox. |

**The picture needs no script.** The file stores every value as calculated, as well as the formula
that gives it, so drawing the table needs nothing to run. That is what lets a sheet be an image in a
markdown document: it shows the right numbers wherever images show, and it is safe wherever images
are, because nothing in it runs. It is also why `check` fails a sheet whose stored values are
stale: its picture would be wrong. Two settings choose whether the picture shows the headings and
the grid ([§4](#4-editing-in-a-browser)).

**The text is for reading and for tools.** The file opens with a markdown table of the values as
shown and then the inputs, so a person or an AI agent can read the sheet without the markup, and a
diff shows the cells that changed ([§2](#2-the-file-format)).

**The spreadsheet needs the engine,** the script at the end of the file. The engine recalculates
the sheet, draws the editor and saves. A browser runs it only when it opens the file as a page
and nothing forbids scripts there. A sheet is meant to be opened from disk, where the page can't
read other files ([§6](#6-how-formulas-run-and-what-opening-a-sheet-can-do)).

**GitHub never shows the spreadsheet.** Every way GitHub serves a sheet stops its script
([§7](#7-what-was-verified)):

- In a README or another markdown file, a sheet is an `<img>`, and a browser never runs the script
  of an image.
- The file's page shows it as an `<img>` too, under Preview, and as text under Code.
- The Raw link serves it from raw.githubusercontent.com with the policy
  `default-src 'none'; style-src 'unsafe-inline'; sandbox`, which stops every script. Opened
  there, a sheet is a picture as well.

GitHub treats every SVG this way, and svg-sheet is built for it. A repository needs the picture
and the text, and both work there. The spreadsheet is a step you take on purpose, on a copy on your
own disk.

**To open a sheet from GitHub as a spreadsheet:**

1. Go to the file's page. In this README, click a sheet's picture: each links to its file.
2. Click **Download raw file**, the download button next to **Raw** above the file. Or clone the
   repository and use the file in your working tree, where Save can write it in place.
3. For a sheet from outside, run `node sheet.mjs check` on it, from a clone of this repository,
   before you open it. It fails a sheet whose engine isn't a pinned release, or that holds another
   script, an event attribute or a style that loads a file ([§5](#5-commands)).
4. Open the file in Chrome, Edge or Firefox: drag it onto a browser window, or press Ctrl+O (⌘O on
   a Mac) in the browser and pick it. Double-clicking the file opens it in whatever your system
   uses for SVG, which may be an image viewer that shows only the picture.

Don't open it from a local web server instead: a page served from one can read everything that
server serves ([§6](#6-how-formulas-run-and-what-opening-a-sheet-can-do)).

To keep your changes, save the sheet ([§4](#4-editing-in-a-browser)), run `check`, and commit
the file. Saving writes the new values into the file, so GitHub's picture shows them too.

## Examples

Each example shows a few things, so none has to show everything. On GitHub each is a picture; to
use one as a spreadsheet, [download it](#three-views-of-one-file) and open it from disk.

| Example | What it shows |
| --- | --- |
| [home-office-budget.sheet.svg](examples/home-office-budget.sheet.svg) | Inputs and formulas, `SUM` over a range, a share of a total with `$D$9`, a discount written with `? :`, number formats, a header fill, a total row with a fill and borders. Its picture has the default image view: the grid, and no headings. |
| [loan-schedule.sheet.svg](examples/loan-schedule.sheet.svg) | A monthly payment with `**`, and a schedule whose rows 10 to 20 are row 9 filled down: references to the row above move, and `$B$4` and `$B$6` stay put. A heavy border separates the header from the schedule. Its picture shows the headings and no grid. |
| [test-scores.sheet.svg](examples/test-scores.sheet.svg) | A row filled down and a column filled right, `AVERAGE`, `MAX` and `MIN`, a grade picked with a chain of `? :`, a range used as a JavaScript array (`.filter`, `.indexOf`, `.map`), and a text result that spills into empty cells. |
| [formula-tour.sheet.svg](examples/formula-tour.sheet.svg) | One row per thing a formula can do: ranges, Excel-style functions, arrays, `Math`, `IF` and `? :`, template literals, string methods, rounding, powers, `$`, text that looks like a number, line breaks in text and in a formula's value, and each error value. Its picture shows the headings, so you can find the cells its formulas name. |

[![A loan of 5,000 at 6.9% over 12 months: a monthly payment of 432.40, then twelve rows of opening balance, interest, principal and closing balance, ending at 0.00, with 188.84 of interest in all.](examples/loan-schedule.sheet.svg)](examples/loan-schedule.sheet.svg)

[![Eight students' marks in three tests, with each student's average and grade, then the class average, highest, lowest and number of passes for each test, the top student, Ada, and the count of each grade.](examples/test-scores.sheet.svg)](examples/test-scores.sheet.svg)

[![A tour of formulas: column A says what each row shows, column B shows the formula as text and column C its result, from =SUM(D4_H4) giving 14, through a two-line row, to the error values #ERR, #CYCLE, #NUM, #VALUE and #REF.](examples/formula-tour.sheet.svg)](examples/formula-tour.sheet.svg)

## 1. Files

| File | What it is |
| --- | --- |
| `engine.js` | The engine's source: the parser, the sandboxed evaluator, the canonical writer and the editing layer with its menu. |
| `build.mjs` | The build step. It minifies `engine.js` to one line in `releases/<version>.min.js`, keeping the licence notice, and pins its sha256 in `releases.json`. Given sheets, it also puts the new engine into them. |
| `releases.json`, `releases/` | The pinned engine releases. `check` accepts only these. |
| `sheet.mjs` | The command line: `recalc`, `check`, `new`, `upgrade`, `show` and `csv` ([§5](#5-commands)). |
| `chrome.mjs` | A small driver for headless Chrome over the DevTools protocol, with no dependencies. The command line and the tests use it. |
| `firefox.mjs` | A small driver for headless Firefox over WebDriver BiDi, with no dependencies. The tests use it. |
| `test.mjs` | The tests ([§7](#7-what-was-verified)). |
| `examples/` | The example sheets ([Examples](#examples)). |
| `design/` | Designs proposed but not built, such as [documents with several sheets](design/multi-sheet-documents.md). |
| `tools/render-librsvg.py` | Renders a sheet to PNG and PDF with librsvg, to check the static view outside a browser. |
| `scripts/check-dco.sh`, `.github/workflows/dco.yml` | The check that every commit in a pull request is signed off ([CONTRIBUTING.md](CONTRIBUTING.md)). |

The command line needs Node 22 or later and Chrome or Chromium. The tests also use Firefox if it is
installed. Nothing needs `npm install`. The one development dependency, acorn, is optional: when it
is present, `build.mjs` checks that minifying left the token stream unchanged.

## 2. The file format

A sheet is an `<svg>` whose root carries `data-sheet="svg-sheet/0.6"` and `data-rows`, and the image
view settings `data-headings="on"` and `data-grid="off"` when they differ from the defaults. The
file has three parts, in this order, after the title and description:

1. **The table** shows the values in two dimensions, for reading.
2. **The inputs block** holds what was typed into the cells.
3. **The drawing** is the styles, the grid and one `<text>` element per cell. It makes the picture.

To read a sheet, read the first two. Everything after them only draws.

**The file name** ends in `.sheet.svg`, as in `budget.sheet.svg`. The double extension tells people
and tools that the picture is a sheet, which opens for editing, as draw.io's `.drawio.svg` does for
its diagrams. The file is still an SVG, so everything that shows an SVG shows it. The engine and the
commands don't depend on the name: a sheet is an SVG whose root carries `data-sheet`.

**The table** is a markdown table of the values as shown, under the column letters and beside the
row numbers, in a `<metadata class="ss-table">`. These are the budget's first and last rows:

```xml
<metadata class="ss-table"><![CDATA[
| | A | B | C | D | E |
|---|---|---|---|---|---|
| 1 | Home office budget | | | | |
…
| 11 | Sales tax | 8.25% | | 92.55 | |
| 12 | Total | | | 1,214.38 | |
]]></metadata>
```

- **It is output only.** `recalc` writes it from the values, and the engine never reads it. To
  change a sheet, change its inputs; `check` fails a table that doesn't match the values.
- **It ends at the last row and column that show anything.** Empty rows in between stay, so row
  numbers match the sheet's.
- **Columns are not padded,** so a changed value changes one row of the table in a diff.
- **Three things are escaped.** A `|` in a value is `\|`, a line break is `<br>`, as in GitHub's
  tables, and `]]>` is split as in the inputs block. Styles are left out.

**The inputs block** comes after the table. It has one line for each cell whose input differs
from what the cell shows: every formula, and every constant that a number format changes. These are
the first lines of the loan example's:

```xml
<metadata class="ss-inputs"><![CDATA[
A9 =A8 + 1
…
B3 5000
B4 0.069
B6 =B3 * (B4 / 12) / (1 - (1 + B4 / 12) ** -B5)
…
]]></metadata>
```

- **A line** is the cell's coordinate, one space, and the input as typed: a formula starting with
  `=`, a number, or text. Text that would otherwise read as a number or a formula starts with `'`.
- **Nothing is escaped.** The block is a CDATA section, so `<`, `&` and quotes appear as they are,
  as in `=IF(C5 > 10, "more than 10", "10 or less")`. Two rare cases have a rule. A line break in an
  input continues on the next line, after a tab. A `]]>` in an input is written `]]]]><![CDATA[>`,
  which an XML reader reads back as `]]>`.
- **Order.** The lines come column by column, as the cells do, so a column filled down reads as a
  run of lines.
- **No line** means the input is the cell's content, as for the label `Months` or the input `12`.

**A cell** is one `<text>` element on its own line. This is the monthly payment, B6:

```xml
<text id="B6" x="100%" dx="-4" y="147" text-anchor="end" style="font-weight:bold" data-fmt="#,##0.00">432.40</text>
```

- **`id`** is the cell's coordinate, `B6`, in A1 notation.
- **The content** is the calculated value, formatted.
- **`data-fmt`** is the number format: `0`, `0.00`, `#,##0.00`, `0%`, `0.0%` and the like. Without
  one, a number shows up to 10 significant digits.
- **`class` and `style`** are ordinary SVG styling. The file's `<style class="ss-user">` block holds
  the sheet's own classes, such as `.in` for inputs in the examples. The Format menu
  ([§4](#4-editing-in-a-browser)) writes bold, italic, the font size and the text colour into
  `style`, as `font-weight:bold`, `font-style:italic`, `font-size:24px` and `fill:#cf222e`.
- **`data-align`** (`l`, `c` or `r`) overrides the alignment: numbers align right and text left.
- **`data-bg`** is the cell's background, a `#rgb` or `#rrggbb` colour.
- **`data-border`** lists the cell's borders, from `t`, `r`, `b` and `l` (top, right, bottom, left).
  A capital letter is a heavy border: `data-border="tB"` is a regular top border and a heavy bottom
  one. A regular border is 1 px wide, on the grid line. A heavy one is 2 px wide: the grid line and
  the pixel above it or left of it, so that it is the same line whichever of the two cells beside
  it draws it.

A `<text>` can't draw a background or a border, so the engine writes them as a `<rect>` and
`<line>` elements at the start of the cell's own line, before its `<text>`. The `data-` attributes
are what the engine reads back; the shapes only draw them. A `<clipPath>` that cuts off the cell's
text may follow them (below), and the engine doesn't read that back either.

**Line breaks.** A value can have line breaks, typed with Alt+Enter ([§4](#4-editing-in-a-browser))
or made by a formula such as `="Sum " + C5 + "\n" + "Mean " + C6`. The cell still takes one line of
the file. Each line after the first is a `<tspan>` one line lower, at the cell's own `x`, and
there is a line break before each `<tspan>` in a cell. This is C17 in the formula tour, whose value
is `Sum 14`, a line break and `Mean 2.8`:

```xml
<text id="C17" x="4" y="389">Sum 14<tspan x="4" dy="15">Mean 2.8</tspan></text>
```

A blank line is an empty `<tspan/>`. An empty `<tspan>` can't move anything, since it has no
characters, so the next line's `dy` covers the blank line as well: `a`, a blank line and `b` is
`a<tspan/><tspan x="4" dy="30">b</tspan>`. A line break at the end of a value is an empty
`<tspan/>` at the end.

The `<tspan>`s are needed because SVG text has no line break of its own. With `white-space: pre`,
Firefox draws `&#10;` as a new line, but Chrome draws it as a space and librsvg doesn't draw it at
all. A reader that takes a cell's text without its markup gets the lines run together, as in
`Sum 14Mean 2.8`.

Attributes always come in the same order, and numbers are formatted by rules that give the same
text every time. Recalculating an unchanged sheet gives a byte-identical file.

**Layout.** Each column is a nested `<svg class="ss-col" id="col-D" x="…" width="…">` that holds
that column's cells. A cell carries only its row's `y`. Its `x` is `4` (aligned left), `50%`
(centred) or `100%` with `dx="-4"` (aligned right), so a cell's line never depends on its own
column's width, and depends on another column's only when its text is cut off past that column
(below). All the grid lines are one `<path>`, the line under each row and then the line right of
each column, drawn before the cells, so a long label spills over them into empty neighbours, as in
Excel.

**Cut-off text.** Text runs on over empty cells and is cut off at the first cell that isn't empty,
as in Excel:

- **Text aligned left** runs right, **text aligned right** runs left, and **centred text** runs
  both ways. Centred text is cut off at the same distance on both sides, set by the nearer cell
  that isn't empty.
- **A cell isn't empty** when it has an input, even a formula whose value shows nothing, as in
  Excel. A fill or a border alone leaves a cell empty.
- **Numbers are never cut off,** because a number with its first or last digits cut off would look
  like another number.

A cell whose text could run into a cell that isn't empty carries a clip, before its `<text>`. This
is A9 in the budget. `Subtotal` may run over the empty B9 and C9, 64 and 112 px wide, but stops
where D9 starts:

```xml
<line class="ss-bd" x1="-1" x2="100%" y1="197.5" y2="197.5"/><clipPath id="clip-A9"><rect y="198" width="100%" height="22"/><rect x="100%" y="198" width="176" height="22"/></clipPath><text id="A9" x="4" y="213" clip-path="url(#clip-A9)" data-border="t">Subtotal</text>
```

- **The clip spans the cell's row,** across its own column, written `100%`, and the empty cells
  the text may cross, written in px. Widening the cell's own column leaves its line alone;
  widening a column its text may cross changes it.
- **The clip is there whether or not the text reaches that far.** How wide text is depends on the
  fonts a machine has, and the file must be the same on every machine.
- **The engine works the clips out** each time it writes the file, from which cells have inputs,
  and ignores them when it reads the file.
- **The `<text>` keeps the whole value,** and the table, `check` and the engine read it from
  there. A PDF that librsvg makes from the picture leaves out most of the text past the clip, so
  the cut-off part can't be copied from it.

**Row heights** follow the values and their font sizes. At the base size, 13 px, a row is 22 px
tall, plus 15 px for each line break in the value with the most of them in that row. As in Excel,
a larger font spaces a cell's lines further apart and makes its row taller:

- **The pitch,** the distance from one line of a cell to the next, is 15 px × the font size / 13,
  rounded, and never less than 15 px. At 24 px it is 28 px.
- **A cell needs** 7 px plus one pitch for each of its lines, and its row is as tall as the cell in
  it that needs the most, and at least 22 px. One line at 24 px makes a row 35 px tall.
- **The first baseline** is 15 px below the top of the row, plus four fifths of what the pitch adds
  to 15 px, rounded: 25 px at 24 px. Each `<tspan>` after it is one pitch lower.

The font size is the `font-size` in px in the cell's `style`. A font size set by a class, such as
the examples' 16 px `.title`, is drawn, but it doesn't change the row: the engine reads only the
`style`. There is no row height in the file to keep in step: the engine works the heights out each
time it writes the file, from the values it shows and their font sizes.

**The image view.** Where no script runs, the file shows what its root's `width`, `height` and
`viewBox` frame, with or without the column letters, row numbers and grid lines:

- **Headings** are off unless the root has `data-headings="on"`. Without them, the `viewBox`
  starts at (31, 21), 1 px above and left of A1, so the line under the letters and the line beside
  the numbers frame the table. The letters and numbers stay in the file, outside the picture, and
  the two grey heading bands are left out.
- **The grid** is on unless the root has `data-grid="off"`. Without it, the grid path is left out.
  Borders still show.

The editor always shows the headings and the grid ([§4](#4-editing-in-a-browser)).

A diff then reads like this:

| Change | Lines that change |
| --- | --- |
| A value changes | The cell and its row of the table, and each cell that depends on it, with its row. |
| An empty cell gets an input, or a cell is cleared | Also each cell in that row whose text is now cut off at it, or no longer is. |
| A formula changes | Its line in the inputs block, and each cell whose value changes, with its row of the table. |
| A cell's style changes | The cell. |
| A column is widened | The root line, the grid path, and the `<svg>` line of that column and of each column to its right. No cell changes, except one whose text crosses that column and is cut off past it. |
| A row is added at the end | The root line, the grid path, and one row number. The table gains a row once something in the new row shows. |
| A value shows in a column past the table's last | The table's every line, which each gain a cell. |
| An image view setting changes | The root line, and the shapes behind the cells: the background, and the heading bands or the grid path, added or removed. No cell changes. |
| A row gets taller or shorter, because a value gains or loses a line break, or a cell's font size changes | The cell, the root line, the grid path, and every row number and cell below it, whose `y` changes. |
| A row is inserted in the middle | Also every cell below it, whose `y` changes, the inputs block's lines for those cells, whose coordinates change, every formula whose references move, and the table's rows below it, which are renumbered. |
| The engine is upgraded | The one engine line, plus whatever the new engine writes differently. |

**The engine line.** The last element is the engine, minified to one line, with its version and
the sha256 of its code. The code starts with the engine's licence notice:

```xml
<script data-engine="svg-sheet/0.6" data-sha256="74be…604d"><![CDATA[/*! svg-sheet engine 0.6 | Licensed under the Apache License 2.0, distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND | https://github.com/TypeScriptSystemVerilog/svg-sheet */(function(){…})();]]></script>
```

A sheet passed on carries the engine, so the notice makes it carry the engine's licence and its
disclaimer of warranty too. The notice covers the engine only: the sheet's own content is its
author's. The sha256 covers the notice, so `check` fails a sheet whose notice was changed or
removed.

**Canonical form.** The engine writes the whole file from what it read: the title, the
description, the user styles, the image view settings, the column widths, the inputs and the
cells. It writes the table from the values. Anything else is dropped. The reader is lenient. A tool can add a line such as
`D7 =B7 * C7` to the inputs block, with or without the space, or change a column's `width`, and
`recalc` makes the cell and puts the file in canonical form.

**Older versions.** Version 0.6 makes a row taller for a font size above 13 px in a cell's style,
which no earlier version did, and adds heavy borders, whose rule is in the base style. Version 0.5
changed only the editor. So `upgrade` changes a 0.4 or 0.5 sheet's root line, base style line and
engine line and, if a cell has such a font size, the lines that its taller row moves. A version 0.3 sheet also cuts no text off, so `upgrade` also changes
the line of each cell whose text it cuts off. A version 0.2 sheet also has no licence notice,
which changes no other line. The engine reads a
version 0.1 sheet too, whose column widths left out a 4 px inset on each side, and `upgrade`
rewrites it at the same widths. Version 0.1, and
0.2 before the inputs block, kept each input in a `data-f` attribute on its cell. The engine still
reads that, and `upgrade` moves the inputs into the block. A 0.1 sheet has
no image view settings, so it gets the defaults, and its picture loses the headings. To keep them,
turn them on under View > Image view, or add `data-headings="on"` to the root and run `recalc`.

## 3. Formulas

A formula is `=` followed by one JavaScript expression.

- **References.** `B3` is the value of cell B3, and `$B$3` means the same. An empty cell is `null`,
  which counts as 0 in arithmetic. A `$` matters when a formula is filled ([§4](#4-editing-in-a-browser)):
  `$B` keeps the column B and `$3` keeps the row 3, as in Excel.
- **Ranges.** `D4_D8` is the array of D4 to D8, row by row. A range can't be written `D4:D8`,
  because that isn't JavaScript; `D4_D8` is an identifier, so no rewriting is needed.
- **Functions.** `SUM`, `MIN`, `MAX`, `COUNT`, `AVERAGE`, `ROUND`, `ROUNDUP`, `ROUNDDOWN`,
  `CEILING`, `FLOOR`, `ABS`, `SQRT`, `IF`, `AND`, `OR` and `NOT` work as in Excel. Everything else
  in JavaScript is there as well, such as the `? :` in the budget's discount,
  `=D9 > 1000 ? -B10 * D9 : 0`, and the `**` in the loan's monthly payment.
  [formula-tour.sheet.svg](examples/formula-tour.sheet.svg) shows more.
- **Errors.** A cell shows `#ERR` when its formula throws, `#CYCLE` on a circular reference, `#NUM`
  for an infinite or not-a-number result, `#VALUE` for a result that is not a number, text or
  true/false, `#REF` for a reference to a deleted row or column, and `#TIMEOUT`
  ([§6](#6-how-formulas-run-and-what-opening-a-sheet-can-do)). An error flows on to the cells that
  use it.

**When references move.** Inserting or deleting rows and columns moves every reference to the
cells that moved, with or without `$`, as in Excel. When you delete a row or column, a formula that
referred to a cell in it gets `REF_ERROR` in that reference's place, so it shows `#REF` until you fix
it. A range that loses some of its cells shrinks; a range that loses all of them becomes
`REF_ERROR`. Filling a formula moves its references by as many rows and columns as the copy is from
the original, except where a `$` pins them. Each end of a range moves on its own, so
`=SUM($B$4_B4)` filled down gives a running total. A reference that a fill would move off the sheet
becomes `REF_ERROR`.

## 4. Editing in a browser

Open the file from disk in Chrome, Edge or Firefox. A toolbar above the grid holds the menu button
(☰), the selected cell's name, the formula bar, the button that expands it (▾) and a status line.
Save is in the File menu.

**Selecting.** Click a cell to select it, and drag or shift-click to select a range. Click a column
letter or a row number to select the whole column or row, and drag or shift-click across letters or
numbers to select several. Click the corner above the row numbers to select everything. The arrow
keys move the selection, and with shift they extend it.

**Typing.** Type to replace a cell. To change a formula or value, click in the formula bar, or
press Enter or F2, or double-click the cell; each opens the cell's input for editing. Enter and Tab
save the edit and move down or right, Shift+Enter and Shift+Tab move up or left, Escape drops the
edit, and Ctrl+S saves it and then the file. An edit started in the cell shows in the formula bar
as you type, and a click on the bar carries it on there.

**Line breaks.** Alt+Enter (Option+Enter on a Mac) starts a new line in the cell, as in Excel, in
the edit box or in the formula bar. The edit box grows a line at a time as you type, and the row
grows to fit when you save the edit. The formula bar shows one line at a time, and the arrow keys
move between its lines, until you expand it.

**Expanding the formula bar.** To see every line of a cell, click ▾ at the right end of the
formula bar, or press Ctrl+Shift+U, as in Excel. The bar becomes as tall as the input with the
most lines in the sheet: at least 3 lines and at most 10, scrolling past 10. The grid moves down to
make room. The height follows the sheet, not the selected cell, so the grid stays put as the
selection moves; only an edit that changes the most lines moves it. ▴ or Ctrl+Shift+U collapses the
bar again. Either way, an edit in progress goes on. The file doesn't record the bar, so a sheet
always opens with it collapsed.

On Linux, the input method usually takes Ctrl+Shift+U to start typing a character by its Unicode
number. On the grid, the key still expands and collapses the bar. While you edit a cell, it types
a character as it does elsewhere, so use the button there.

**Column widths.** Drag the edge between two column letters to change the width of the column to
its left. If whole columns are selected and the column is one of them, they all take the new
width. Double-click the edge to fit the column to its widest line of text, as drawn, counting
text that is cut off in full; Format > Fit column width does the same for the selected columns.
Row heights follow the values ([§2](#2-the-file-format)); they can't be set by hand.

**Fill.** Fill copies cells, with their styles, and moves the references in their formulas
([§3](#3-formulas)):

- **Fill down** (Ctrl+D) copies the top row of the selection into the rows below it. With one row
  selected, it copies the row above into it.
- **Fill right** (Ctrl+R) does the same with the left column.
- **The fill handle,** the small square at the selection's bottom-right corner, copies the
  selection over the cells you drag it across, down, up, left or right, repeating it as often as
  it fits.

Fill copies; it doesn't continue a series such as 1, 2, 3.

**The menu.** ☰ opens a list of menus: File, Edit, View, Insert and Format. Pointing at one, or
clicking it, opens its items in a list to its right, and an item marked ▸ opens another list to
the right of that one. An item acts on the selection, then closes the menu. The arrow keys move
through the lists: up and down within one, right into an item's list and left back out of it.
Enter runs the item, and Escape closes the menu.

While the menu is open, a click anywhere outside its lists only closes it, as in a desktop
program: it doesn't select a cell, so a click that misses an item never changes the selection. A
click or double click inside a list never reaches the sheet under it either; a quick double click
on a border edge counts as two clicks on the edge.

| Menu | Items |
| --- | --- |
| File | Save (Ctrl+S), Save as…, Download a copy, Export CSV. |
| Edit | Undo (Ctrl+Z), Redo (Ctrl+Y), Cut (Ctrl+X), Copy (Ctrl+C), Paste (Ctrl+V), Fill ▸ Down (Ctrl+D) or Right (Ctrl+R), Clear contents (Delete), Delete rows, Delete columns. |
| View | Expand formula bar (Ctrl+Shift+U), and Image view ▸ Show cell row/column headings and Show cell grid (below). |
| Insert | Rows above, Rows below, Columns left, Columns right. |
| Format | Bold (Ctrl+B) and Italic (Ctrl+I), which toggle; Font size ▸, from 9 to 36 px; Text colour ▸, from seven swatches with black first, Automatic or a colour picker; Fill colour ▸, from twelve swatches in two rows (nine soft colours, white, and yellow and green for highlighting), No fill or a colour picker; Alignment ▸ General, Left, Centre or Right; Number ▸ the number formats; Borders ▸ (below); Fit column width; Clear formatting (Ctrl+\\). |

- **Inserting or deleting** acts on as many rows or columns as are selected, and moves the
  references in every formula to match.
- **A tick** marks Bold or Italic when every selected cell has it, and the selected cell's font
  size, alignment and number format. Each item shows its key, if it has one.
- **A font size** above 13 px makes the row taller ([§2](#2-the-file-format)). **General**
  alignment puts numbers on the right and text on the left.
- **Clear formatting** takes off a cell's class, style, number format, alignment, fill and
  borders, and leaves its input.
- **On a Mac,** the keys use ⌘ in place of Ctrl, and Redo is ⇧⌘Z. Ctrl+Shift+Z is Redo too.

**Borders.** Format > Borders draws the selection as 2 × 2 cells, and each of the six lines of
that grid sets one edge of the selection: the top, bottom, left and right of its outline, the
lines between its rows, and the lines between its columns. A border is regular, 1 px wide, or
heavy, 2 px wide. A heavy border usually goes on one side of a selection, as a separator, such as
the line under the loan schedule's header.

- **Each click** moves an edge on from off to regular, then to heavy, then back to off. An edge
  that is only partly drawn, or drawn at both weights, goes to regular.
- **A line in the grid** is thin and dashed when its edge is off, solid when it is regular, thick
  when it is heavy, and grey and dashed when it is partly drawn.
- **One row** has no lines between rows, so that line of the grid is pale and does nothing. So
  does the line between columns for one column, and both for one cell.
- **All and None** are a radio pair. All makes every edge regular, and None takes every edge off.
  Each shows ticked when every edge is as it would make it.
- **The list stays open,** so you can set several edges in turn. Ctrl+Z works while it is open.

An edge is one line, whichever cell draws it: a cell's top border is the same line as the bottom
border of the cell above it. So the grid shows the edge above the selection as the cells above
draw it, and setting that edge sets their bottom border too, if they have one: turning it off
takes it off, and making it heavy makes theirs heavy. A border that is set goes to the cells in
the selection; a line between selected cells goes to the cells on both sides of it.

**Copy and paste.** Copy puts the selection's values on the clipboard as tab-separated text, which
is what Excel puts there, so a formula is copied as its value; use Fill to copy formulas. Paste reads tab-separated text into the sheet from the selected cell
onwards, grows the sheet if needed, and selects what it pasted. Values such as `1,234.5` and `12.5%`
become numbers again. The keys always work. Edit > Paste uses the browser's Clipboard API, so
the browser may ask you first; Firefox shows a small Paste button to click.

**Undo** keeps the last 100 changes. **Redo** makes the changes undone again, until the next change.

**Image view.** Two settings under View > Image view decide how the saved file looks where no script runs: in
a document, through `<img>`, or in a converter ([§2](#2-the-file-format)).

- **Show cell row/column headings** shows the column letters and row numbers. It is off in a new
  sheet.
- **Show cell grid** shows the lines between cells. It is on in a new sheet.

While you edit, the headings and the grid always show, because selecting and resizing need them.
The settings are saved in the file, and Ctrl+Z undoes a change to them.

**Saving.** A page opened from disk can't write its own file, so every save goes through the
browser:

- **Save** (Ctrl+S), in Chrome and Edge, asks where to save the first time, using the File System
  Access API. After that, it writes to the same file without asking. Pick the file you opened to
  save in place. In Firefox, which has no File System Access API, Save downloads a copy.
- **Save as…** (Chrome and Edge) asks where to save again.
- **Download a copy** downloads the updated sheet under its own name.
- **Export CSV** downloads the values as shown, with standard CSV quoting.

Run `check` ([§5](#5-commands)) on a saved sheet before you commit it.

## 5. Commands

Run these from the repository's folder.

```bash
node sheet.mjs recalc budget.sheet.svg       # recompute every cell and rewrite the static values
node sheet.mjs check budget.sheet.svg        # exit 1 if anything is stale or not allowed
node sheet.mjs new budget.sheet.svg --title "Title" --cols 8 --rows 20
node sheet.mjs upgrade budget.sheet.svg      # replace the engine with the latest pinned release
node sheet.mjs show budget.sheet.svg [--inputs]   # print the values, or the inputs, as a grid; a cell with line breaks takes several lines
node sheet.mjs csv budget.sheet.svg          # print the values as shown, as CSV
node build.mjs [budget.sheet.svg ...]        # rebuild and pin the engine, then upgrade the sheets
node test.mjs                         # the tests
```

`check` reads a sheet without running its script. It fails when one of these is true:

- the engine line is missing, or is not a pinned release;
- there is another script element. Text in a well-formed table or inputs block, such as `<script`
  inside a formula's string or a value, is not an element and doesn't count;
- a static value is stale, or the file is not in canonical form, which also catches event
  attributes and extra elements; the message names the cell;
- a style could load a file (`url(`, `@import`, `image-set` and the like);
- a `data-bg` is not a colour.

`recalc` refuses a sheet whose engine is not pinned. `upgrade` replaces that engine, so run it only
after reading the sheet's formulas.

**For a tool or an agent.** Edit the inputs block as text. You can't run the embedded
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
inputs block of a sheet from outside as you would read code.

## 7. What was verified

This was checked on 2026-12-09, with Chrome 158, Firefox 161, librsvg 2.61.3 and Node 24, and on
GitHub on 2026-12-10. Version 0.4, which cuts text off, and version 0.5, which expands the formula
bar, were checked on 2026-12-10 with Chrome 131, Firefox 162, librsvg 2.58.0 and Node 24, where
`test.mjs` passed every check below. In Chrome and in librsvg, each example's picture under 0.4 is
identical, pixel for pixel, to its picture under 0.3, and so is its picture under 0.5. Version 0.6,
which puts the menu into lists and adds the Format items, was checked on 2026-12-11 with Chrome
158, Firefox 161, librsvg 2.61.3 and Node 24, where `test.mjs` passed every check below. Each
example's file under 0.6 differs from its file under 0.5 only in its root line, its base style
line, which gains the rule for heavy borders, and its engine line, except that the loan schedule's
line under its header is now heavy.

**The static view.** In each browser, `test.mjs` opens the budget example on its own, behind the policy
`default-src 'none'; style-src 'unsafe-inline'; sandbox`, and through `<img>`. It then reads eleven
pixels from a screenshot: the frame lines above and left of the table, grid lines, the header and
total fills, four borders and an empty cell. The grid would sit 32 px lower if the script had run.
It also opens the loan example, which shows the headings and no grid. There it reads eleven
pixels: the heading bands, the header's fill, both pixels of the heavy line under the header and
one pixel on each side of it, a regular border, and two places where a grid line would be. librsvg
rendered every example correctly to PNG and, through cairo, to a PDF whose text can be selected,
and the tests read the same eleven pixels from its picture of the loan.
It also rendered the tests' sheet of line breaks, below, with every line in place, and their
sheet of cut-off text, cutting off each text where the browsers do. With that sheet's clips taken
out, 8 of the 15 boxes its tests read come out wrong, in Chrome and in librsvg, so the tests catch
text that isn't cut off. The screenshots and the renders were also inspected by eye.

**On GitHub.** Headless Chrome loaded this repository's pages on github.com. The README's four
pictures are `<img>` elements whose source is the file's Raw link, and each links to the file's
page. The file's page shows the budget in an iframe from viewscreen.githubusercontent.com, which
draws it with an `<img>`. The Raw link redirects to raw.githubusercontent.com, which serves the
file as `image/svg+xml` with the policy `default-src 'none'; style-src 'unsafe-inline'; sandbox`,
the same one the static-view tests use; opened there, the engine didn't run. **Download raw file**
saved a file identical, byte for byte, to the one on main. Opened from disk, its engine ran and
recalculated it.

**`test.mjs`** passes all 207 of its checks:

- **The command line.** `recalc` leaves every example byte-identical, twice, and `check` passes
  each. `csv` prints the budget's values. `check` names the cell when a static value is stale or a formula was
  edited without `recalc`. It fails a changed engine line (and one whose `data-sha256` was changed
  to match), a second script element, an `onload` attribute, a background that is not a colour, and
  a style with `url(`. `recalc` refuses a changed engine, and `upgrade` restores it. `new` makes a
  sheet that passes `check`. A version 0.1 sheet recalculates with the 0.1 engine, and `upgrade`
  moves it to 0.6 at the same column widths, with its `data-f` inputs in the block. Every
  example's engine starts with the licence notice. A 0.2 sheet, which has no notice, and a 0.3
  sheet each recalculate with their own engine, cut no text off, and pass `check`. `upgrade`
  moves each to 0.6, changing only its root line, its base style line, its engine line and the lines of the cells
  whose text it cuts off. A 0.4 sheet and a 0.5 sheet each recalculate with their own engine and
  pass `check`, and `upgrade` changes only their root line, base style line and engine line. The budget's
  0.2, 0.3, 0.4 and 0.5 forms upgrade to today's budget byte for byte.
- **The table.** The budget opens with a markdown table of its values under the column letters
  and beside the row numbers. In every example, the table comes straight after the title and
  description, then the inputs block, then the styles. `check` fails a table row that doesn't match
  the values, and names the row, and `recalc` writes it back. `check` also fails a table whose CDATA
  ends early, followed by a script. A new sheet with nothing in it has no table. In Chrome, values
  holding `]]>`, `<script>`, line breaks and `|` show in the table split, as text, as `<br>` and as
  `\|`; the line-break sheet below shows its breaks as `<br>`.
- **The inputs block.** No example has a `data-f`, and the tour's block holds its formulas
  unescaped. `recalc` makes cells of lines a tool added to the block, with or without the space,
  and `check` passes the result. `check` fails a block whose CDATA ends early, followed by a
  script. In Chrome and Firefox, inputs holding `]]>`, `<script>`, `&&`, quotes, tabs and line
  breaks come back from the block as typed, with their values, and the page still has one script
  element. In Chrome, the block holds them with no escaping, `check` passes the file, and `recalc`
  leaves it byte-identical.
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
  - ☰ opens File, Edit, View, Insert and Format, and Format opens its list to its right, with its
    first item level with Format. Pointing at an item, with no click, opens its list after a short
    pause, and pointing at another item closes it;
  - a fill colour swatch; Bold from the menu and off with Ctrl+B; Italic with Ctrl+I and off from
    the menu; a font size of 24 px, which makes the row 35 px tall, puts the text 25 px below the
    top of the row, and shows ticked in its list; a text colour, and Automatic; Centre alignment,
    and General; and a number format;
  - the Fill colour list has twelve swatches in two rows of six, and Text colour has seven in a
    row, Black first. Black and Highlight green apply;
  - the border grid, over two rows and two columns. It shows the bottom edge on, where the row
    below draws that line as its top border. A click turns the top edge on, and the grid stays
    open. All draws every edge and shows ticked. A second click on the line between the columns
    makes it heavy on the cells on both sides, and All no longer shows ticked; a third takes it
    off them. Making the bottom edge heavy makes the row below's top border heavy too. None takes
    every edge off, the row below's top border included, and Ctrl+Z works with the grid open;
  - a quick double click on an edge counts as two clicks, making it heavy, and doesn't reach the
    cell under it. A click between the lists, on a cell or on ☰ only closes the menu, and leaves
    the selection as it was. Over the menu, a column edge under it shows no resize cursor;
  - a double click in the edit box selects a word and keeps the edit going. Before 0.6 it started
    the edit again, losing what had been typed;
  - the grid for one cell has no inner lines, and a click on one does nothing. For one row it has
    no line between rows; there, an edge on in two of the three cells shows partly on, and a
    click turns it on in all three. For one column it has no line between columns;
  - Ctrl+\ clears a cell's formatting and its row shrinks back; Ctrl+Z puts it back, and Ctrl+Y
    and Edit > Redo clear it again;
  - the arrow keys move through the menu, into a list and back out of it, and Enter runs an item
    and closes the menu;
  - Ctrl+C, Ctrl+V and the menu's Cut, Paste, Copy, Clear contents and Undo, through the real
    clipboard;
  - pasting Excel-style text (a quoted tab, `1,234.5`, `12.5%`) fills cells and grows the sheet;
  - Export CSV downloads what `csv` prints;
  - Download a copy saves what the engine writes, the copy passes `check`, and its diff touches
    only cell lines, inputs block lines, the table and the lines that size the sheet;
  - the menu shows the keys for its items;
  - the toolbar has no Save button; Save as… asks for a file once, and the menu's Save and Ctrl+S
    then write to it again. A stand-in for the file picker recorded what was written, because the
    real picker needs a person.
- **The image view in Chrome.** View > Image view ticks the budget's settings. Turning headings on
  writes `data-headings="on"` and the full `viewBox`, and changes only the root line and the shapes
  behind the cells. Turning the grid off removes the grid lines from the file. The menu closes
  after each setting, as after any item; opened again, it ticks both. The editor still shows the
  headings and the grid. The result passes
  `check`, `recalc` keeps it, and two Ctrl+Z give back the file byte for byte.
- **Font sizes.** A sheet holds a cell at 24 px, a two-line cell at 18 px and a cell at 10 px, each
  in its own row. `recalc` makes those rows 35, 49 and 22 px tall. It puts each first baseline
  where [§2](#2-the-file-format) says, and the second line at 18 px one 21 px pitch lower. `check` passes the file, and a
  second `recalc` leaves it byte-identical. Under 0.5, the same sheet's rows are 22 px, plus 15 px
  for its line break, and `upgrade` gives the 0.6 sheet byte for byte.
- **Line breaks.** A sheet holds two-line cells aligned left, right and centred, and a formula
  whose value has a blank line. `recalc` makes each row 15 px taller for each line break in its
  tallest value, moves the rows below, and sizes the fills, borders, grid path and picture to
  match. It writes each line after the first as a `<tspan>` one line lower, and a blank line as
  an empty `<tspan/>`. The inputs block keeps only the formula, since typed text with line
  breaks reads back from its cell. `check` passes the file, a second `recalc` leaves it
  byte-identical, and `show` prints each line of a cell on its own line. In the static view in
  Chrome, and in the editor in Chrome and Firefox, every line starts where the same text does on
  its own in that column. In the editor in Chrome:
  - a click low in a tall row selects that row, and a click below it the next row;
  - Alt+Enter starts a new line, the edit box grows a line, and Enter saves both lines and grows
    the row;
  - F2 then Enter leaves a cell with a line break as it was;
  - Alt+Enter works in the formula bar too;
  - fitting a column measures a cell's longest line, not its lines end to end;
  - a line break at the start or end of a value, a value that is only a line break, and a run of
    blank lines all read back from the cell exactly;
  - ▾ expands the formula bar to show every line of the input with the most lines, and moves the
    grid down to make room; the focus stays on the grid, and the file doesn't change;
  - the expanded bar keeps its height as the selection moves, by key or by a click, to cells with
    fewer lines. Past 10 lines it stops growing and scrolls, the next cell selected shows from its
    first line, and the bar shrinks again when the long inputs are cleared;
  - Ctrl+Shift+U collapses the bar, and the grid moves back;
  - Ctrl+Shift+U and the button work while editing in the cell or in the bar, and the edit goes on;
  - on the grid, Ctrl+Shift+U taken by an input method, which the page sees as `Process`, also
    expands and collapses the bar, and the focus comes back to the grid. While editing, the
    input method keeps it.

  By hand, on 2026-12-10, in Firefox 162 on a Linux desktop (COSMIC on Wayland, with IBus as the
  input method), Ctrl+Shift+U on the grid expanded and collapsed the bar, and typing afterwards
  started an edit. While editing, it started typing a character by its Unicode number.

  In Firefox, Alt+Enter starts a new line in the cell, the button expands the formula bar while
  the arrow keys still move the selection, and Ctrl+Shift+U collapses it.
- **Cut-off text.** A sheet holds long text aligned left, right and centred, beside cells that
  are empty and cells that aren't. `recalc` gives each cell whose text could run into a cell with
  an input a clip of its own column, as `100%`, and of the empty cells between, in px. Text with
  no such cell on the side it runs to has no clip, and neither do numbers. `check` passes the file,
  and a second `recalc` leaves it byte-identical. Widening a column changes only the cells whose
  text may cross it to reach a cell with an input; widening a column whose own cells are cut off
  changes none. In librsvg, in the static view in Chrome and Firefox, and in the editor in
  Chrome, the tests read 15 boxes of the picture (librsvg is skipped where it isn't installed): text runs on over empty cells and stops at the first cell
  with an input, centred text stops as far out on both sides as the nearer one allows, a formula
  that shows nothing stops text, a fill with no input doesn't, and a number runs on uncut. In the
  editor in Chrome:
  - typing into the empty cell beside text that runs on cuts it off, clearing the cell lets it
    run on again, and Ctrl+Z cuts it off again;
  - fitting a column measures text that is cut off by its whole length.
- **Column widths and fill in Chrome:**
  - moving references for a fill: `$` on a column, a row or both, ranges with one end pinned,
    strings, template literals and properties left alone, and references moved off the sheet;
  - the resize cursor on a column edge; dragging an edge, alone and with two columns selected;
    double-clicking an edge and Fit column width, each fitting the widest text; Ctrl+Z after each;
  - Ctrl+D, the fill handle and Ctrl+D on one cell each refill cells emptied from the budget, giving
    the file back byte for byte; Fill right copies a formula and its format across.
- **The examples are what fill makes.** In the loan schedule, emptying rows 10 to 20 and filling
  row 9 down gives the file back byte for byte. In the test scores, the same holds for row 4 filled
  down and column B filled right.
- **Editing in Firefox,** over WebDriver BiDi, with real events. The first recalculation gives the
  file byte for byte, and an edit recalculates. A formula typed into the formula bar commits on
  Enter. Dragging a column edge resizes it, and the fill handle and Ctrl+D refill emptied cells. The
  menu inserts a row, and Ctrl+Z takes it out.
  Ctrl+C, Ctrl+V and Ctrl+X work, and so do the menu's Copy and Paste. Save as… says it needs
  Chrome or Edge. View > Image view changes the file, and the editor still shows the headings
  and the grid. In the border grid, a click turns an edge on, All draws every edge, and a click on
  an edge that is on makes it heavy. A double click on an edge doesn't reach the cell under it,
  and a click between the lists, on a cell or on ☰ only closes the menu. Font size 24 makes a row
  35 px tall.
- **The sandbox, in Chrome and Firefox,** with the network on and a canary server. The page itself
  reaches the canary. No formula does, whether by fetch, `importScripts`, XHR, WebSocket,
  EventSource or (in Chrome) setting `location`. A formula sees no `document`, no
  `RTCPeerConnection` and no `sendBeacon`. An endless loop shows `#TIMEOUT` after about 3.5 s, and
  the sheet recovers once it is removed.

**Not verified:**

1. How GitLab and other code hosts show the file.
2. Edge and Safari.
3. Excel itself. Only the text format Excel uses was checked.
4. The real file picker.
5. Firefox's Paste prompt. The tests turn it off with a testing preference.
6. The fill handle dragged up or to the left. Only down is tested.
7. A real desktop clipboard. The tests used each headless browser's own.
8. Ctrl+Shift+U through a Linux input method in Chrome and Edge. It was checked by hand in
   Firefox only; the tests can't run an input method.

## 8. Open items

Each item keeps its number. A closed item stays in the list with the date it was closed and the
engine version that closed it, and a new item goes at the end.

1. **Open:** Continuing a series when filling, such as 1, 2, 3 or Jan, Feb, Mar. Today fill copies.
2. **Open:** Copying and pasting formulas inside a sheet, with their references moved. Today Copy
   puts values on the clipboard, as Excel's text format does, and Fill copies formulas.
3. **Closed (2026-12-10, engine 0.4):** Text that ran past its column covered the cell to its
   right even when that cell wasn't empty. Engine 0.4 cuts it off there, as Excel does
   ([§2](#2-the-file-format)).
4. **Closed (2026-12-10, engine 0.5):** The formula bar showed one line of a cell with line
   breaks at a time. Engine 0.5 can expand it to show them all, as Excel can
   ([§4](#4-editing-in-a-browser)).
5. **Open:** A preview of the image view while editing. The editor always shows the headings and
   the grid, so to see the picture, open the saved file through `<img>` or render it.
6. **Open:** Named cells. Version 0.6 has only A1 references.
7. **Open:** Whether to accept Excel's `D4:D8` for ranges by rewriting it before evaluation. It
   clashes with JavaScript's `? :`, which is why ranges are written `D4_D8`.
8. **Closed (2026-12-11, engine 0.6):** Italic, font size, text colour and alignment were a
   `style` or `data-align` edited as text. Engine 0.6 sets them from the Format menu, and a larger
   font size makes its row taller, as in Excel ([§4](#4-editing-in-a-browser)).
9. **Open:** A per-cell timeout. Today one slow formula sets every formula to `#TIMEOUT`.
10. **Open:** The engine adds 50.8 KB to every file; each example is 62 to 68 KB in all. A
    minifier that renames identifiers would roughly halve that.
11. **Open:** A save from Firefox may, rarely, differ from `recalc` in Chrome. Number formatting is
    exact in both, but `Math` functions may differ in the last bit. `check` would flag such a file.
12. **Open:** A formula that uses `Date.now()` or `Math.random()` makes `check` fail every time.
    Nothing warns about it yet.
13. **Open:** Running `check` and the tests in CI.
14. **Open:** A number too wide for its column runs over the cells beside it, even ones that aren't
    empty. Excel shows `####` instead. Cutting it off, as text is, would show another number.
15. **Open:** Text that runs on over an empty cell with a fill is hidden under the fill when the
    cell is to its right, since columns are drawn left to right. Excel draws the text over the
    fill.
16. **Open:** Setting the expanded formula bar's height by dragging its bottom edge, as in Excel.
    Today the height follows the input with the most lines in the sheet, from 3 to 10 lines.
17. **Open:** A line too long for the formula bar runs past its right edge, even when the bar is
    expanded. Excel wraps it, so its expanded bar shows a long formula whole.
18. **Open:** A font size set by a class, such as the examples' 16 px `.title`, doesn't make its row
    taller; only a font size in the cell's `style` does. The engine would have to read the sheet's
    CSS to know it.
19. **Open:** Text sits at the top of a row that is taller than it needs, beside a larger font or a
    value with more lines. Excel puts it at the bottom by default, and can set it to the top or
    the middle.
20. **Open:** A fill covers the grid lines on its cell's right and bottom, but not on its top and
    left, so a block of white cells is open on two sides. Excel's fill hides all four. Covering
    them would mean drawing every fill before any border, or a fill would hide the border that
    the cell above or to the left draws.
21. **Open:** Export CSV names its file after the sheet, with `.svg` changed to `.csv`, so
    `budget.sheet.svg` gives `budget.sheet.csv`. The next engine version should give `budget.csv`.
22. **Open:** Documents with several sheets, as tabs, each embedded in markdown as its own image
    through a named view. [design/multi-sheet-documents.md](design/multi-sheet-documents.md)
    proposes one page size per document, because Safari can't give each view its own size.

## License

[Apache License 2.0](LICENSE). To contribute, see [CONTRIBUTING.md](CONTRIBUTING.md): every commit
needs a Developer Certificate of Origin sign-off.
