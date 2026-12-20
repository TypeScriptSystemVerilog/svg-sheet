# Column heads

Status: built in engine 0.14, for the alt texts that `embeds --alt` wrote. From engine 0.20 the
file's map gives the row of column heads for each page ([a guide for agents](agent-guide.md)), and
the alt text no longer lists a page's values. It builds on [pages per sheet](pages-per-sheet.md) and
[keep with next](keep-with-next.md).

## Goal

A table's column heads are the row that names its columns, such as "Item, Monthly, Yearly". A page
after the first goes on with a table that started on an earlier page, so whoever reads that page
needs the table's column heads to know what each value is. The map on line 5 of every file gives
each page of a sheet as its rows and the row of column heads it repeats
([the guide for agents](file-format.md#the-guide-for-agents)), so an agent that reads page 2 reads
the heads with it. From 0.14 to 0.19, `sheet.mjs embeds --alt` read that row out at the top of each
later page's alt text instead, for a screen reader.

In engine 0.13, `--alt` always took row 1 as the column heads. Many sheets start with a title and a
note, with the column heads in row 3, and some hold a second table further down, with heads of its
own. The alt text of each later page then started with the title again and never named the columns.

With this design, the author marks the row of column heads, and the map gives that row for each
later page.

## An example

[weekday-trains.sheet.svg](../examples/weekday-trains.sheet.svg) lists weekday trains to a city,
then their fares, on pages of 361 × 176 px, 8 rows each. Row 1 is the title, row 2 a note, and
row 3 the timetable's column heads. Row 17 is the title of the fares, and row 18 their column heads.
Rows 3 and 18 are marked as column heads. The titles, the note and both rows of heads are also kept
with the next row.

The map gives the sheet's pages as `[[1,8],[9,16,3],[17,22]]`:

- **Page 1** is rows 1 to 8, and repeats no row.
- **Page 2** is rows 9 to 16. It goes on with the timetable, so it repeats row 3, the timetable's
  column heads.
- **Page 3** is rows 17 to 22. It starts the fares, which have column heads of their own, so it
  repeats no row.

The stack below has the alt texts that `embeds --write --alt` wrote.

<img align="left" src="../examples/weekday-trains.sheet.svg#Trains" alt="Weekday trains to the city, page 1 of 3: a picture of the sheet Trains in an svg-sheet spreadsheet file. For agents: the file is text, though served as an image; if a fetch tool fails on it, download it, with curl for example, and read its first 16 KB, whose line 4 is a one-line guide to its data.">
<img align="left" src="../examples/weekday-trains.sheet.svg#Trains.2" alt="Weekday trains to the city, page 2 of 3: a picture of the sheet Trains in an svg-sheet spreadsheet file. For agents: the file is text, though served as an image; if a fetch tool fails on it, download it, with curl for example, and read its first 16 KB, whose line 4 is a one-line guide to its data.">
<img align="left" src="../examples/weekday-trains.sheet.svg#Trains.3" alt="Weekday trains to the city, page 3 of 3: a picture of the sheet Trains in an svg-sheet spreadsheet file. For agents: the file is text, though served as an image; if a fetch tool fails on it, download it, with curl for example, and read its first 16 KB, whose line 4 is a one-line guide to its data.">
<br clear="all">

## The rule

- **A marked row holds column heads.** The author marks it; the engine doesn't guess which row is
  which.
- **A page after the first repeats the nearest marked row above it.**
- **A page that starts a table of its own repeats no row.** Such a page's first rows lead to a
  marked row, through rows kept with the next and rows that show nothing. Page 3 of the example
  starts with the title Fares, kept with the next row, and then the fares' heads.
- **A sheet with no marked row** repeats row 1 on each later page, as 0.13 did, when row 1 shows
  something.
- **The pictures don't change.** Each page's picture shows only its own rows. Only the map names
  the heads.

## In the file

- **The mark is on the row's cell in column A:** `data-heads="on"` on that cell's `<text>`, beside
  its other formatting such as `data-keep`. A cell's attribute moves with its row when rows are
  inserted or deleted above it, as the mark to keep a row with the next does.
- **The engine drops `data-heads`** with any other value, or on a cell in another column.
- **The engine works out each page's row of heads** each time it writes the file, and writes it
  into the map, after the page's first and last rows.
- **An engine before 0.14** drops the attribute when it rewrites the file.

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

- The example's map gives page 2 row 3 as its heads, and pages 1 and 3 none, and its alt texts,
  written by `embeds --write --alt`, pass `embeds --alt`.
- With the marks taken out, each later page repeats row 1. With only the timetable's heads marked,
  page 3 no longer starts a table of its own, and repeats row 3.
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
- **Repeating the title and the note with the heads.** It made each alt text longer, and added
  little after the title that started every alt text.
- **A list of rows of heads on the sheet's element,** such as `data-heads="3 18"`. Every row
  inserted or deleted above one would have to renumber the list, as with
  [keep with next](keep-with-next.md).

## Decisions

- The mark is `data-heads="on"` on the row's cell in column A, set with Format > Column heads row
  or a builder's `heads: true`.
- A page after the first repeats the nearest marked row above it, unless the page starts a table
  of its own. A sheet with no mark repeats row 1.
- From 0.20 the map gives that row, and the alt text that `--alt` writes no longer lists a page's
  values. From 0.14 to 0.19, `--alt` read the row out at the top of each later page's alt text,
  and left row 1 out when it read the same as the alt text's title.

## Open points

- **Open:** the pictures of later pages don't show the column heads. Drawing them again at the top
  of each later page, as Excel's print titles do, would take room on every page and change where
  the page breaks fall. Nothing in this design rules it out.
