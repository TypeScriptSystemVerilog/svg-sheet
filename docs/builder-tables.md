# Builder tables

Status: built in engine 0.15; pages that fit came in 0.16. It builds on [builders](builders.md),
[keep with next](keep-with-next.md) and [column heads](column-heads.md).

## Goal

A builder reads nothing but its own file. So builders that make the same kind of table each carry
the same helpers. Such a table has a title, a note, a row of column heads, group labels and totals,
and its columns are as wide as their text. One file of such tables starts with about 190 lines of
helpers before its own data, and each copy drifts from the others:

- the advance widths of the engine's font, so that column widths come out the same on every
  machine, and a function that breaks text into lines no wider than a column;
- column widths worked out from the text, with titles and notes running into the empty cells to
  their right;
- rows of a title, a note, column heads, group labels and totals, each with its look, and the
  marks to keep a row with the next and to mark column heads;
- for each formula cell, the value the builder expects it to show, only to size its column.

Such builders also set two things in the file by hand after `new`: the styles of the classes their
cells use, and the grid turned off. The grid goes off because its lines run through the titles and
notes where their text runs over a column's line.

[Builders](builders.md) says that helpers many builders need are added to `lib` and versioned with
the engine. With this design, `lib` gains text widths and a table, the engine fits columns to their
values, the grid no longer runs through text that runs over it, and a builder can set the file's
styles and grid.

## Text widths

- **The engine carries the advance widths of its font.** Its font is
  `Arial, Helvetica, "Liberation Sans", sans-serif`, and the three have the same advance widths. The
  engine holds them for regular and bold text, for U+0020 to U+007E, U+00A0 to U+00FF, the dashes,
  quotes, ellipsis and bullet – — ‘ ’ “ ” … •, the signs − → ← ↑ ↓ ≤ ≥ ≠, and the Greek letters:
  256 characters. Italic text has the same widths as upright text. Monospace text is 0.6 em a
  character. Any other character counts as 1 em, which is wide for most; ⌈ ⌉ ⌊ ⌋ and ✓, which the
  font lacks, are among them.
- **A text's width** is the sum of its characters' advances, times the font size, of its widest
  line. It comes out the same on every machine, whatever fonts the machine has. The widths leave out
  kerning, so text that a browser kerns is drawn up to about 2% narrower; a browser that draws with
  another font can differ more.
- **A cell's font comes from its style attribute and its classes:** its `font-size` in px,
  `font-weight:bold` or a weight of 600 or more, and a `font-family` that names `monospace`. A
  class's rule in the file's styles counts, when its selector is the class alone, as `.note`, and
  the style attribute wins over it. Row heights still read only the style attribute
  ([the file format](file-format.md)).
- **The widths take 1.1 KB of the engine.** `lib` as a whole, the widths, `lib.textWidth`,
  `lib.wrap` and `lib.table`, takes 5.5 KB, since the build doesn't shorten names.

## In `lib`

- **`lib.textWidth(text, { size, bold, mono })`** is a text's width in px. The size is 13 unless
  given.
- **`lib.wrap(text, width, { size, bold, mono })`** breaks text at spaces into lines no wider than
  `width` px, and keeps the line breaks it has. A word wider than `width` stays whole, on a line of
  its own.
- **`lib.table(name, options)`** makes a table row by row ([below](#libtable)).

## Columns that fit

- **A builder's sheet can give `widths: 'fit'`,** or `'fit'` for some columns, as
  `widths: { A: 'fit', B: 120 }`. With `'fit'` for the sheet, every column up to the last one with
  a cell is fitted. A column a builder doesn't name keeps the default width, 80 px, as today.
- **The engine fits the columns once it has the values,** as it does with `pages: 'fit'`. A fitted
  column is as wide as the widest line of any of its cells, as shown, with its number format, plus
  the same padding as Format > Fit column width. A formula cell is measured by its value, so a
  builder no longer works out the value only to size the column.
- **A cell that a builder marks `spill: true` doesn't widen its column.** Its text runs into the
  empty cells to its right instead, as a title or a note does. When they are too narrow for it, the
  last of them grows. `spill` belongs to the builder's result only, and isn't stored in the file.
- **A fitted column with no text in it** keeps the default width.
- **Format > Fit column width** measures with the same widths, so on every machine it gives a
  column what `'fit'` gives it, spilled text aside.
- **In sync:** the comparison uses the widths that `'fit'` works out, so a column widened by hand
  differs from its builder, as it does today.

## No grid lines under spilled text

- **Today the grid's lines run the full height of each column,** under text that runs over a
  column's line into the empty cells beside it.
- **As in Excel, a column's line is no longer drawn across a row whose text runs over it.** How far
  the text runs comes from the same widths. Borders are drawn as before.
- **This holds for every sheet,** built or made by hand. Upgrading a sheet whose text runs over a
  column's line changes its grid path, and its picture loses those pieces of line.

## `lib.table`

A table is made row by row, and gives back a sheet for the builder's result:

```js
const t = lib.table('Wires', {
  title: 'Wires on one edge',
  note: 'Blue numbers are widths, and the rest are formulas.',
  columns: { B: { align: 'c', fmt: '#,##0' }, C: { wrap: 330 } },
});
t.heads(['Signal', 'Bits', 'Meaning']);
t.band('Driven by the source');
const first = t.row(['valid', { input: 1, cls: 'in' }, 'The flit is valid this cycle.']);
const last = t.row(['data', { input: 1024, cls: 'in' }, 'The payload.']);
t.total(['Wires in all', `=SUM(B${first}_B${last})`], { strong: true });
return { styles: '.in{fill:#0550ae}', sheets: [t.sheet()] };
```

| Method | Row | Look | Marks |
| --- | --- | --- | --- |
| `title(text)` | One cell, whose text runs to the right | Bold, 16 px | Kept with the next row |
| `note(text)` | One cell, whose text runs to the right | Italic, 12 px, grey | Kept with the next row; as the last row, the row above it is kept with it |
| `heads(cells)` | Column heads | Bold, a blue fill, a line below | Kept with the next row; column heads |
| `band(text)` | A label over the rows below it, whose text runs to the right | Bold, a line above | Kept with the next row |
| `row(cells, options)` | Values | As given | Kept with the next row when `options.keep` is true |
| `total(cells, { strong })` | A total | A line above, unless the row above is a total; `strong`: bold, a yellow fill | None |
| `gap()` | An empty row | None | None |

- **A table's options** are a `title` and a `note`, which make its first rows, and `columns`: for
  each column, an `align`, a `fmt` and a `wrap`. They apply to every cell of the column, in every
  row but a title, a note or a band. A cell's own value wins. `wrap` is the column's greatest width
  in px: text that would need more breaks onto more lines, by `lib.wrap`.
- **A cell** is what a builder's cell is: its input, or an object of its input and its attributes.
  `null` leaves a cell empty. A row's options `style`, `bg`, `border` and `align` apply to each of
  its cells.
- **Each method returns its row's number,** and `t.next` is the number of the row the next call
  makes, for a formula that names a row before it exists.
- **`t.sheet()`** returns `{ name, rows, widths: 'fit', cells }`. Its pages are left out, so they
  fit. The builder can change anything in it before returning it.
- **The look is inline styles,** so the table needs no styles block, and the row heights see its
  font sizes. A builder that wants another look passes its own `style`, `bg` and `border` in a row's
  options.
- **The marks follow from the rows:** each title, note, row of heads and band is kept with the row
  below it, and each row of heads is marked as column heads.

## Pages that fit

A builder that fits its columns can't know how wide they come out, and a row whose font is larger
is taller than 22 px, so a builder that sized its page itself had to copy the engine's rules for
both. Since engine 0.16 the engine sizes the page instead.

- **`page: 'fit'`** makes every page as wide as the widest sheet of cells, its columns and the line
  at their right, and the fewest whole rows of 22 px tall that hold the tallest sheet on one page.
  The engine works the height out with its own row heights and page breaks, a title in 16 px, the
  row of column letters when the headings show, and the last row giving up a pixel when the rows
  fill the page exactly, so that each sheet whose pages are left to fit gets one page.
- **`page: { width, rows, maxWidth }`** fits one of the two and sets the other: `width` is `'fit'`
  or px, from 100 to 4000, and `rows` is `'fit'` or a number of 22 px rows, from 3 to 181, as Page
  setup takes them. Left out, each is `'fit'`. `{ width: 'fit', rows: 14 }` suits sheets that span
  several pages.
- **`maxWidth`** is the widest a fitted page may be, such as the width of the column a markdown
  host shows images in. `build` fails, naming the widest sheet, when the page would be wider.
- **Every sheet of cells counts,** built or made by hand, since a page that cuts a sheet off is
  never wanted. A chart sheet takes the page it gets.
- **The engine fits the columns first,** then the page, then each sheet's page count.
- **In sync:** the page is compared with the page the fit gives now, from the built sheets as the
  builder makes them and the other sheets as they are. A sheet made by hand and widened past the
  page makes the built sheets differ, naming the page, until `build` fits the page again. When the
  fitted page would be wider than `maxWidth`, the built sheets differ, saying so.
- **The file stores the page as a size,** as `data-page="328x440"`, as before, so its format
  doesn't change.

## The file's settings from a builder

- **`styles`** in the builder's result is the text of the file's `<style class="ss-user">`: the
  styles of the classes its cells use. The rules for styles written by hand apply: the engine
  refuses a result whose styles could load a file, as `check` refuses such a file.
- **`grid: false`** turns the grid off, as `data-grid="off"`, and `grid: true` turns it on.
- **Left out, the file keeps what it has,** and nothing is compared.
- **Given, each is compared like the page:** an edit by hand makes every built sheet differ from
  its builder, naming the styles or the grid.

## Upgrades

- **`lib` is part of the engine,** and a newer engine's `lib.table` may make a table that looks
  different. So `upgrade` runs a file's builder and rebuilds each sheet that was in sync, and a
  sheet doesn't fall out of sync because its engine changed. A sheet that had diverged is left as
  it is. When a sheet was in sync, so were the page, the styles and the grid, and `upgrade` takes
  them from the builder too (engine 0.16).
- **An engine before 0.15** has no `lib.table`, so a builder that uses it fails there, saying what
  the error is, and the sheets keep the status they were saved with
  ([editing](editing.md)). An engine before 0.16 refuses a page of `'fit'` or `{ width, rows }`.

## What stays in a builder

The builder's data and its checks, its sheets' rows, and the rules of its own documents. Examples
are the number formats it wants and the styles of its own classes. A limit on the page's width for
the host that shows it is `maxWidth` since engine 0.16.

## An example

[camping-kit.sheet.svg](../examples/camping-kit.sheet.svg) is made by a builder that uses
`lib.table`. Kit lists a camping kit's items under the bands Shelter, Sleeping, Kitchen and
Clothes, with their counts and weights, a total for each band and a strong total for the whole kit.
Summary sums the weight by band, with formulas that name Kit, and ends with a note. The builder
gives the styles of its class `in`, which makes the inputs blue, leaves the widths and the page
counts to fit, and asks for `page: { width: 'fit', rows: 20 }`: pages as wide as Kit, 20 rows tall. The note under Kit's title runs over columns B to D, so no grid line crosses it, and
column D grows to hold it.

Kit spans two pages, so the map gives page 2 row 3, the column heads, to repeat:
`"pages":[[1,19],[20,28,3]]`. The alt texts below are the ones `embeds --write --alt` wrote:

<img align="left" src="../examples/camping-kit.sheet.svg#Kit" alt="Camping kit, page 1 of 2: a picture of the sheet Kit in an svg-sheet spreadsheet file. For agents: the file is text, though served as an image; if a fetch tool fails on it, download it, with curl for example, and read its first 16 KB, whose line 4 is a one-line guide to its data.">
<img align="left" src="../examples/camping-kit.sheet.svg#Kit.2" alt="Camping kit, page 2 of 2: a picture of the sheet Kit in an svg-sheet spreadsheet file. For agents: the file is text, though served as an image; if a fetch tool fails on it, download it, with curl for example, and read its first 16 KB, whose line 4 is a one-line guide to its data.">
<br clear="all">

<img src="../examples/camping-kit.sheet.svg#Summary" alt="Weight by group: a picture of the sheet Summary in an svg-sheet spreadsheet file. For agents: the file is text, though served as an image; if a fetch tool fails on it, download it, with curl for example, and read its first 16 KB, whose line 4 is a one-line guide to its data.">

## Tests

- `lib.textWidth` of a few strings, regular, bold and monospace, at 13 and 16 px, gives the widths
  of the font's tables, the same in the browser and on the command line.
- `lib.wrap` breaks at spaces, keeps line breaks, and leaves a long word whole.
- `widths: 'fit'` gives each column its widest value, formula values included; a `spill` cell
  doesn't widen its column, and the last empty column it runs into grows; a column widened by hand
  differs from its builder.
- Format > Fit column width gives the widths that `'fit'` gives.
- The grid has no line across a row where text runs over a column's line, and has it where the
  text stops short of it. Each example changes only in its root line, its engine line and, where
  text runs over a line, its grid path.
- `lib.table` makes the example's sheets, with the looks and marks of the table above; `t.next` and
  the numbers the methods return name the right rows.
- `styles` and `grid` are written to the file, an edit of either by hand makes the built sheets
  differ, and styles that could load a file are refused.
- `upgrade` rebuilds the sheets that were in sync and leaves a diverged sheet as it was.
- In the editor in Chrome, the example opens in sync, and Rebuild leaves the file byte for byte.

## Dropped options

- **Letting a builder read helpers from another file.** A file would no longer be complete on its
  own, and the editor, which opens one file, couldn't run its builder.
- **Measuring text with the browser's fonts, in the builder or the engine.** Widths would differ
  between machines, and a built sheet would be in sync on one and diverged on another.
- **Turning the grid off to keep its lines out of titles.** It turns off the whole grid.
- **Classes for the table's look in the base style.** Every file's base style would change, and a
  look that lives in inline styles stays with its cells.
- **A table helper that also sets number formats and quoting of its own,** such as a thousands
  separator on every integer, or a leading `'` on text that reads as a number. These are a
  document's choices, so `columns` and the cells carry them.

## Decisions

- The engine carries Arial's advance widths, regular and bold, for 256 characters; widths read a
  cell's style and its classes' rules, and leave out kerning.
- `lib` gains `textWidth`, `wrap` and `table`, versioned with the engine.
- A builder's sheet can give `widths: 'fit'`, or `'fit'` for a column, and a cell `spill: true`;
  Format > Fit column width measures the same way.
- A column's grid line leaves out the rows whose text runs over it, on every sheet.
- A builder's result can give `styles` and `grid`, compared like the page.
- `upgrade` rebuilds the built sheets that were in sync.
- A builder's page can be `'fit'`, or `{ width, rows, maxWidth }` with either part `'fit'`; every
  sheet of cells counts toward it (engine 0.16).

## Open points

- None yet.
