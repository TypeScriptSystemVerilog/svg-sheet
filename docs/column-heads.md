# Column heads

Status: built in engine 0.14. It builds on [pages per sheet](pages-per-sheet.md) and
[keep with next](keep-with-next.md).

## Goal

A table's column heads are the row that names its columns, such as "Item, Monthly, Yearly". With
`--alt`, `sheet.mjs embeds` writes each page's alt text from the page's rows, so that a screen reader
can read the table. A page after the first goes on with a table that started on an earlier page, so
its alt text starts with that table's column heads, and a listener hears what each value is.

In engine 0.13, `--alt` always took row 1 as the column heads. Many sheets start with a title and a
note, with the column heads in row 3, and some hold a second table further down, with heads of its
own. The alt text of each later page then started with the title again and never named the columns.

With this design, the author marks the row of column heads, and `--alt` reads that row out again
at the top of each later page.

## An example

[weekday-trains.sheet.svg](../examples/weekday-trains.sheet.svg) lists weekday trains to a city,
then their fares, on pages of 361 × 176 px, 8 rows each. Row 1 is the title, row 2 a note, and
row 3 the timetable's column heads. Row 17 is the title of the fares, and row 18 their column heads.
Rows 3 and 18 are marked as column heads. The titles, the note and both rows of heads are also kept
with the next row.

`embeds --write --alt` wrote the alt texts of the stack below:

- **Page 1** starts with the note. Row 1 reads the same as the title of the alt text, so it is left
  out.
- **Page 2** goes on with the timetable, so it starts with row 3, the timetable's column heads.
- **Page 3** starts the fares, which have column heads of their own, so no row is repeated.

<img align="left" src="../examples/weekday-trains.sheet.svg#Trains" alt="Weekday trains to the city, page 1 of 3: Monday to Friday. Platforms can change.; Train, Arrives, Platform; 06:05 stopping, 06:52, 2; 06:20 fast, 06:44, 1; 06:35 stopping, 07:22, 2; 06:50 fast, 07:14, 1; 07:05 stopping, 07:52, 2">
<img align="left" src="../examples/weekday-trains.sheet.svg#Trains.2" alt="Weekday trains to the city, page 2 of 3: Train, Arrives, Platform; 07:15 fast, 07:39, 1; 07:30 stopping, 08:17, 2; 07:45 fast, 08:09, 1; 08:00 stopping, 08:47, 2; 08:15 fast, 08:39, 3; 08:30 stopping, 09:17, 2; 08:50 fast, 09:14, 1">
<img align="left" src="../examples/weekday-trains.sheet.svg#Trains.3" alt="Weekday trains to the city, page 3 of 3: Fares; Ticket, Price; Single, 4.20; Return, 7.56; Off-peak return, 5.67; Weekly season, 30.24">
<br clear="all">

## The rule

- **A marked row holds column heads.** The author marks it; `--alt` doesn't guess which row is
  which.
- **On a page after the first, the nearest marked row above the page comes first,** then the rows
  of the page itself.
- **A page that starts a table of its own repeats no row.** Such a page's first rows lead to a
  marked row, through rows kept with the next and empty rows. Page 3 of the example starts with the
  title Fares, kept with the next row, and then the fares' heads.
- **A sheet with no marked row** repeats row 1 on each later page, as 0.13 did.
- **Row 1 is left out when it reads the same as the title** of the alt text, whether on page 1 or
  as the row repeated on a later page.
- **The pictures don't change.** Each page's picture shows only its own rows. Only the alt texts
  repeat the heads.

## In the file

- **The mark is on the row's cell in column A:** `data-heads="on"` on that cell's `<text>`, beside
  its other formatting such as `data-keep`. A cell's attribute moves with its row when rows are
  inserted or deleted above it, as the mark to keep a row with the next does.
- **The engine drops `data-heads`** with any other value, or on a cell in another column.
- **`embeds --alt` reads the mark** from the sheet's drawing, as it reads where each row falls, so
  it still runs no engine.
- **An older engine** drops the attribute when it rewrites the file. `embeds --alt` then repeats
  row 1, as 0.13 did.

## In a builder

A builder marks a row with `heads: true` on the row's cell in column A, as `keep: 'next'` marks a
row to keep with the next ([builders](builders.md)). `heads: 'on'`, the value in the file, does the
same.

## In the editor

- **Format > Column heads row** marks every row of the selection, or clears the mark when every
  row of the selection has it. The item is ticked when every row of the selection is marked.
  Ctrl+Z undoes it.
- **A marked row's heading** shows a small H beside its number, on the right. The mark is drawn by
  the editor only, and is not part of the picture.
- **Fill doesn't copy the mark,** and leaves the mark of a row it fills, as it does with the mark
  to keep a row with the next.
- **Format > Clear formatting** clears the mark of each row whose column-A cell it clears.

## Tests

- The example's alt texts, written by `embeds --write --alt`, pass `embeds --alt`: page 1 leaves out
  the title, page 2 starts with row 3, and page 3 repeats nothing.
- With the marks taken out, each later page would repeat row 1, but row 1 reads the same as the
  title, so no row is repeated. With row 1 changed, it is repeated.
- `data-heads` on a cell outside column A, or with another value, is dropped. A builder's
  `heads: true` writes the mark, and a mark added by hand makes the built sheet differ from its
  builder.
- In the editor, the example opens with an H in the heading of rows 3 and 18. Format > Column heads
  row is ticked on row 3 and not on row 4. It marks a row and clears a mark. Fill neither copies
  the mark nor clears it, and Clear formatting clears it. Ctrl+Z gives back the file byte for byte.

## Dropped options

- **Taking the heads from the marks to keep rows with the next:** the last row of a run of marked
  rows that starts at row 1. It needs no new attribute. But it picks the wrong row when a marked
  row of heads is followed by a marked group label, as in
  [grouped-expenses.sheet.svg](../examples/grouped-expenses.sheet.svg) with a title added. And the
  marks at the top of a sheet have no effect on where the page breaks fall, so an author has no
  other reason to set them.
- **Repeating the title and the note with the heads.** It makes each alt text longer, and adds
  little after the title that starts every alt text.
- **A list of rows of heads on the sheet's element,** such as `data-heads="3 18"`. Every row
  inserted or deleted above one would have to renumber the list, as with
  [keep with next](keep-with-next.md).

## Decisions

- The mark is `data-heads="on"` on the row's cell in column A, set with Format > Column heads row
  or a builder's `heads: true`.
- On a page after the first, `--alt` reads out the nearest marked row above the page first, unless
  the page starts a table of its own. A sheet with no mark repeats row 1.
- Row 1 is left out of an alt text when it reads the same as the alt text's title.

## Open points

- **Open:** the pictures of later pages don't show the column heads. Drawing them again at the top
  of each later page, as Excel's print titles do, would take room on every page and change where
  the page breaks fall. Nothing in this design rules it out.
