# Builders

Status: built in engine 0.12; page counts that the engine works out came in 0.13, `heads` in 0.14,
the helpers for tables in 0.15, pages that fit in 0.16 ([builder tables](builder-tables.md)), and
figures, the data block and the status that follows the data in 0.17 ([figures](figures.md)). The
example is [pantry-stock.sheet.svg](../examples/pantry-stock.sheet.svg).

## Goal

Some sheets are written by a program rather than typed: a script reads a data set and writes the
tables of a document from it. Today that script lives in a file of its own beside the `.sheet.svg`,
and keeping the two in step is up to whoever runs it.

With this design, the script, called the builder, lives inside the `.sheet.svg` it writes. The
engine can rebuild the sheets from it, and it knows, sheet by sheet, whether the sheets still match
what the builder makes. The sheets stay editable. A sheet that no longer matches its builder says
so: in its pictures, when the file is opened in a browser, and when it is saved.

## The builder

- **It is a block in the file:** `<metadata class="ss-builder">`, holding JavaScript as text in
  CDATA. It comes after the sheets' tables, inputs blocks, chart blocks and object blocks, so that
  the file still opens with the tables.
- **It is the body of a function of `lib`,** which returns the sheets it makes as data:

  ```js
  const rows = [['Rent', 1200], ['Power', 85], ['Water', 30]];
  const cells = { A1: { input: 'Item', style: 'font-weight:bold' }, B1: { input: 'Monthly', style: 'font-weight:bold' } };
  rows.forEach(([item, monthly], i) => { cells['A' + (i + 2)] = item; cells['B' + (i + 2)] = { input: monthly, fmt: '#,##0' }; });
  cells['B' + (rows.length + 2)] = { input: `=SUM(B2_B${rows.length + 1})`, fmt: '#,##0' };
  return { page: '801x440', sheets: [{ name: 'Costs', widths: { A: 200 }, cells }] };
  ```

- **What it returns** is what `recalc` reads from a file, and nothing more. A sheet has a name, and
  may give its column widths, its number of rows, its pages and its cells. A cell is
  its input, as typed, as a string or a number, with any of `cls`, `style`, `fmt`, `align`, `bg`,
  `border`, `keep` and `heads`, the cell attributes of [the file format](file-format.md). `heads` is
  `true` on the cell in column A of a row of [column heads](column-heads.md). A number or a string
  on its own is a cell's input. A cell may also give `spill: true`, which the file doesn't keep: its
  text runs over the empty cells to its right rather than widen a fitted column. A chart sheet
  gives `chart` in place of cells: its settings, as in its chart block
  ([chart sheets](chart-sheets.md)). A figure gives `figure` in place of cells: its size, its alt
  text and its drawing, or the ranges it is drawn from and a function that draws them
  ([figures](figures.md)). The result may also give `page`, the size of every page, as
  `'801x440'`, or `'fit'`, or `{ width, rows, maxWidth }` with either part `'fit'`, for the engine
  to fit ([pages that fit](builder-tables.md#pages-that-fit)); `styles`, the text of the file's
  `<style class="ss-user">`; `grid`, `true` or `false`; and `validate`, a function that checks an
  edit to the builder's data ([the builder's data](#the-builders-data)). Left out, the file keeps its
  own page, styles and grid, and they aren't compared.
- **A sheet's pages** are a number, or `'fit'`, which is what leaving them out means. With `'fit'`
  the sheet gets as many pages as its rows need, as Fit pages to sheet gives them
  ([pages per sheet](pages-per-sheet.md)): the engine works the count out from the sheet's values,
  their line breaks and font sizes, and its keep marks, so that a builder needs no copy of the
  engine's rules for page breaks (engine 0.13). A chart sheet left to fit has one page.
- **A sheet's widths** are px for each column, as `{ A: 200 }`, or `'fit'` for the whole sheet or
  for some columns, as `{ A: 'fit', B: 120 }`. A fitted column is as wide as its widest value needs,
  as Format > Fit column width makes it, once the engine has the values, so a formula cell needs no
  value from the builder (engine 0.15). A column the builder doesn't name has the default width.
- **The engine does the rest as always.** It calculates the values and draws the pictures from what
  the builder returned. A builder can make nothing that the editor can't, and the file's tables and
  inputs blocks still read without running anything.
- **`lib`** holds the engine's version, `lib.version`, and helpers: `lib.colName(2)` gives `C`,
  `lib.colIndex('C')` gives 2, and `lib.cellId(4, 2)` gives `C4`. Since 0.15, `lib.textWidth` and
  `lib.wrap` measure and break text with the engine's text widths, and `lib.table` makes a table
  row by row ([builder tables](builder-tables.md)). Since 0.17, `lib.el`, `lib.text`, `lib.esc`,
  `lib.num` and `lib.stepLoop` write figures, and `lib.data` is the builder's data
  ([figures](figures.md#in-lib)). Helpers that many builders need are added there, and versioned
  with the engine.
- **It reads nothing but itself and its data,** the JSON, such as a model's output, of the object
  sheet that its block names, which it reads as `lib.data`
  ([the builder's data](#the-builders-data)). It sees no other file, no network, no clock and no random numbers, so it makes the same sheets every
  time it runs. `build` and `check` run it twice and
  refuse a builder whose two results differ.
- **It runs in the formula sandbox,** in the browser and on the command line alike, with the same
  3 s limit ([how formulas run](security.md)). It can do nothing that a formula can't.
- **Errors name a line of the file.** `sheet.mjs` finds a syntax error before the builder runs, by
  parsing it with acorn when that is installed (`npm install`); it never runs the builder in Node.
  An error at run time comes back from the sandbox with its line in the block. Both are reported as
  a line of the file, as `report.sheet.svg:212`.

## Built sheets and hand-made sheets

- **A file has one builder at most,** and the builder may make any number of sheets. The sheets it
  returns are built sheets. A file may also hold hand-made sheets, which the builder doesn't return.
  They are left alone, and have no status. A figure is always the builder's, and has no status
  either, since nothing else changes it ([figures](figures.md)).
- **In the editor, a built sheet's tab** starts with a small screwdriver and wrench, and its
  tooltip says that the builder makes it, so that built sheets and sheets made by hand can be told
  apart. The icon is the engine's own drawing.
- **A built sheet carries `data-built`** on its `<svg class="ss-sheet">`: `in-sync` or `diverged`.
  Every sheet has that element ([the file format](file-format.md#several-sheets)).
- **Building** replaces each built sheet with what the builder returns, adds a sheet it returns that
  the file lacks, after the others, and removes a sheet marked built that it no longer returns. When
  the builder gives a page, the file takes it. The order of the tabs is left as it is. A file made by
  `new --builder` starts with an empty Sheet1, which its first build removes.

## In sync or diverged

- **The engine works the status out each time it writes the file:** on `recalc`, on Save and on
  `build`. It runs the builder, and compares each built sheet with what the builder returns, as the
  engine would write each of them.
- **What is compared** is everything that `recalc` reads from a sheet: its rows, column widths and
  pages, each cell's input and attributes, and a chart's settings, after the engine has filled in
  those that the builder left out. The page counts for every built sheet. A sheet whose pages the
  builder leaves to fit is compared with the count the engine works out for it. Values are not
  compared, since they follow from the inputs.
- **A sheet diverges** when anything compared differs, or when it is marked built and the builder no
  longer returns it. Otherwise it is in sync.
- **Nothing is stored but the result.** The status and the notice below are part of the file's
  canonical form, so `check` catches a status that is no longer true, whether a sheet was edited or
  the builder was changed without a rebuild.
- **A diverged sheet's changed cells mark the pages that use them** (0.17). A changed cell is one
  whose input or number format differs from what the builder makes. A page whose values read one,
  directly or through other values, on any sheet, chart or figure, built or made by hand, carries
  `data-uses-diverged`, naming the diverged sheets, and a notice of its own. The worker records
  which cells each formula reads as it calculates it, so a formula that computes a cell's name is
  followed too. [Out of sync through data](figures.md#out-of-sync-through-data) has the rules. What
  makes a sheet diverge stays as above.

## What a diverged sheet shows

- **In its pictures,** each page of the sheet carries a notice in its top right corner: "Out of sync
  with its builder", in red on a white label. Every page carries it, since a markdown document
  embeds each page on its own. It is drawn over the cells, so it moves no row and no page break, and
  it covers only that corner of the page. Each page that uses a diverged sheet's changed cells
  carries "Uses data out of sync with its builder" in the same place.
- **In the editor,** a dialog opens with the file when a sheet has diverged. It lists each such
  sheet and the cells that differ, with what the builder makes and what the sheet holds, and under
  each sheet the pages that use its changed cells. It offers Keep editing, and Rebuild for each
  sheet. A diverged sheet's tab is marked while the file is open, and so, in another colour, is the
  tab of each page that uses its changed cells.
- **On Save,** when a sheet has diverged, the same dialog asks first. Save keeps the edits, and the
  pictures then carry the notice. The dialog says that the builder should be changed to make what
  the sheet now holds.
- **File > Builder** has Rebuild sheet, Rebuild all and Show differences. They are off in a file
  without a builder. Ctrl+Z undoes a rebuild.
- **The editor doesn't edit the builder.** It is code, and is changed in a text editor, where it sits
  in its block; `build` then rebuilds the sheets. The editor does edit the builder's data, when its
  sheet isn't read-only.

## The builder's data

- **`data-reads` on the builder block names an object sheet,** as
  `<metadata class="ss-builder" data-reads="Data">`, whose JSON the builder reads as `lib.data`,
  frozen ([object sheets](object-sheets.md#the-builders-data)). Without it, `lib.data` is `null`.
  Renaming the sheet renames it there, and the sheet can't be deleted while the block names it.
- **`new --data` and `build --data` put the JSON in that sheet,** as it was written, and when the
  block names none, make it: a read-only object sheet, named `Data`, after the file's other sheets.
  `upgrade` turns the data block of a file from before 0.21 into such a sheet.
- **A read-only data sheet** is shown in the editor, and not edited, so its JSON changes only as
  text or with `build --data`.
- **A builder that reads an editable data sheet gives `validate`,** a function of an object that an
  edit would give the sheet. It returns `null`, or nothing, when the builder can use the object, and
  otherwise a message that says what is wrong; a validator that throws refuses the object with the
  error's message. It runs in the sandbox, and must give the same answer each time, as the builder
  must:

  ```js
  return { sheets, validate: d => Array.isArray(d.stations) ? null : 'stations must be a list of names' };
  ```

- **In the editor, an edit to the data takes effect when you leave its tab,** once it is valid JSON,
  its validator takes it, and the builder runs with it. Then each built sheet that matched the
  builder is rebuilt, and one that differed keeps its cells. Until all three pass, the tab can't be
  left, and the status line says why. Ctrl+Z undoes the edit and the rebuild together.
- **On the command line,** `build`, `build --data` and `check` run the validator on the data, and
  refuse data that it refuses. A builder that reads an editable sheet and gives no validator is
  refused by `build` and fails `check`, and the editor shows its data as read-only.

## On the command line

- **`sheet.mjs build <file>`** runs the builder and rebuilds the sheets, then recalculates. It lists
  the sheets that changed, were added or were removed.
- **`sheet.mjs new <file> --builder <script.js>`** makes a file from a builder, which it reads once.
  From then on the builder lives in the file. With `--data <data.json>`, the file also keeps that
  JSON, in a read-only object sheet, Data, which the builder reads as `lib.data`; `build --data`
  replaces it ([the builder's data](#the-builders-data)).
- **`recalc`** writes the status and warns of each diverged sheet, and of each page that uses its
  changed cells.
- **`upgrade`** runs the builder and rebuilds each sheet that was in sync, so that a change in what
  the new engine's `lib` makes doesn't leave it out of sync, and takes the page, the styles and the
  grid from the builder when one was. A sheet that had diverged is left as it is.
- **`check` fails a file with a diverged sheet,** naming the sheet and its first differing cells,
  and saying to change the builder and run `build`. It also names each page that uses the sheet's
  changed cells, with the first of its values that does and the steps between them, as
  `Notes.B2 uses Kit.D8 through Summary.B7 and Summary.B3`. A diverged file can still be saved and
  committed, but `check` keeps flagging it until the builder and the sheets agree again.

## Older engines

A file carries its own engine. An engine before 0.12 would drop the builder block, the status and
the notices when it rewrote the file, so a file with a builder should never be given an older engine
by hand. An engine before 0.15 refuses a builder's `styles`, `grid`, `spill` and widths of `'fit'`,
and has no `lib.table`, `lib.textWidth` or `lib.wrap`. An engine before 0.16 refuses a page of
`'fit'` or `{ width, rows }`. An engine before 0.17 refuses a builder that returns a figure, has no
`lib.data`, and drops the data block, a figure's drawing and `data-uses-diverged` when it rewrites a
file. An engine before 0.21 reads an object sheet as an empty sheet, and gives a builder that reads
one `null` as `lib.data`, so a file whose builder reads its data fails to build.

## Tests

- The pantry example keeps its builder in its file; its four built sheets are in sync, and Notes,
  made by hand, has no status.
- `new --builder` makes a file of a builder and the sheets it makes, and it passes `check`. A value
  of a built sheet that changes with a sheet made by hand leaves the built sheet in sync.
- A count changed by hand makes its sheet diverged, with the notice on its page, and `check` fails,
  naming the cell and what the builder makes. A column widened, a keep mark added and the page
  changed each make the sheets they touch diverged.
- A builder changed without a rebuild fails `check`. `build` then adds the sheet it now makes,
  rebuilds the one that changed, removes the one it no longer makes, and leaves the sheet made by
  hand alone.
- A builder with a syntax error, and one that throws, are refused with their line of the file; one
  that gives two results, one that runs longer than 3 s and one that returns what isn't a sheet
  are refused, saying why. `check` fails a file whose builder throws.
- A builder can't reach the network by fetch, importScripts or XHR, and sees no document.
- In Chrome, Firefox and WebKit, a diverged sheet's page shows the notice, and an in-sync sheet's
  page doesn't.
- In the editor, the dialog lists a diverged sheet's cell when the file opens; Keep editing, Show
  differences and Escape open and close it; Rebuild makes the sheet in sync and Ctrl+Z gives the edit
  back; Download a copy asks first, Cancel saves nothing, and Save with the notice saves the file. In
  a file in sync, no dialog opens, moving a sheet leaves it in sync, and a typed count marks it
  diverged.

## Dropped options

- **A builder for each sheet.** One script often makes many tables from one data set, so it would
  have to be split, and the builders kept apart. A status for each sheet gives the detail that is
  needed, with one builder.
- **Storing a hash of the builder's last output, and never running the builder in the browser.**
  The editor could then tell that a sheet had changed, but not which cells, and couldn't rebuild it.
  A builder changed without a rebuild still needs the builder run to be caught.
- **A builder that writes the SVG.** It would have to know how the engine draws, and could write
  what the editor can't make and `recalc` can't read.
- **Builders in other languages, such as Python.** A browser runs only JavaScript. A Python runtime
  in the page, such as Pyodide, is megabytes, and one more large program to trust.
- **Refusing to save a diverged sheet.** The sheets stay editable, as they are meant to. The notice in
  the pictures tells every reader, and `check` tells whoever commits the file.

## Decisions

- One builder per file, as `<metadata class="ss-builder">`: the body of a function of `lib`, in
  JavaScript, returning sheets as data.
- It runs in the formula sandbox, reads nothing, and must give the same result every time.
- A status for each built sheet, `data-built="in-sync"` or `"diverged"`, worked out each time the
  file is written.
- A diverged sheet's pages carry a notice; the editor shows the differences when the file opens and
  before Save, and can rebuild; `check` fails the file.

## Open points

- None yet.
