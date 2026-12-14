# Builder tables

Status: a design for engine 0.15, for review. It builds on [builders](builders.md),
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
  engine holds them for regular and bold text, for U+0020 to U+00FF and the characters listed under
  [open points](#open-points). Italic text has the same widths as upright text. Monospace text is
  0.6 em a character. Any other character counts as 1 em.
- **A text's width** is the sum of its characters' advances, times the font size, of its widest
  line. It comes out the same on every machine, whatever fonts the machine has. A browser that
  draws with another font can differ by a pixel or two.
- **A cell's font comes from its style attribute:** its `font-size` in px, `font-weight:bold` or a
  weight of 600 or more, and a `font-family` that names `monospace`. A class's look isn't read,
  as for row heights today ([the file format](file-format.md)).
- **The widths take about 1.5 KB of the engine.**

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
| `total(cells, { strong })` | A total | A line above; `strong`: bold, a yellow fill | None |
| `gap()` | An empty row | None | None |

- **A table's options** are a `title` and a `note`, which make its first rows, and `columns`: for
  each column, an `align`, a `fmt` and a `wrap`. They apply to every cell of the column, in every
  row but a title, a note or a band. A cell's own value wins. `wrap` is a width in px: text wider
  than that breaks onto more lines, by `lib.wrap`.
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
  it is.
- **An engine before 0.15** has no `lib.table`, so a builder that uses it fails there, saying what
  the error is, and the sheets keep the status they were saved with
  ([editing](editing.md)).

## What stays in a builder

The builder's data and its checks, its sheets' rows, and the rules of its own documents. Examples
are a limit on the page's width for the host that shows it, the number formats it wants, and the
styles of its own classes.

## An example

`examples/camping-kit.sheet.svg` will be added: a builder whose `lib.table` lists a kit's items
under the bands Shelter, Kitchen and Clothes, with their weights, a total for each band and a strong
total. A second sheet sums the weights by band with formulas that name the first. Its rows span two
pages, so page 2's alt text starts with the column heads.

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

None yet: this design is for review.

## Open points

- **Open:** which characters the widths cover beyond U+0020 to U+00FF. Proposed: – — ‘ ’ “ ” … •
  − × ÷ ± ≤ ≥ ≠ → ← ↑ ↓ ⌈ ⌉ ⌊ ⌋ ✓ and the Greek letters. Any other counts as 1 em, which is wide
  for most.
