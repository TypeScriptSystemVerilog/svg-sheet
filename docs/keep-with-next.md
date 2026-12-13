# Keep with next: design draft

Status: draft for review, for engine 0.11. It builds on [pages per sheet](pages-per-sheet.md).

## Goal

Many tables group their rows under label rows: a bold label, such as "Travel", alone on a row above
the rows it names. In 0.10, a page break can fall right after such a label. The label is then left
at the bottom of its page, and the rows it names start on the next page. When the row after the
label doesn't fit on the page, the label row also grows to fill the page, which leaves blank space
under it.

With this design, an author marks a row to stay on the same page as the row below it. A marked row
is never the last row on a page, unless the rows it is kept with can't fit on one page.

## An example

A list of expenses grouped by category, on pages of 10 rows. Row 1 holds the column heads, and rows
2, 6 and 10 the labels Home, Travel and Food.

| Row | 0.10 | With row 10 marked |
| --- | --- | --- |
| 1 to 9 | Page 1 | Page 1. Row 9 grows by one row's height, to fill the page. |
| 10, "Food" | Last row of page 1 | First row of page 2 |
| 11 to 14, the food items | Page 2 | Page 2 |

## The rule

- **A marked row is kept with the next row.** At a page break, when a marked row would be the last
  row on its page, it moves to the next page with the row below it. The row above the marked one
  becomes the page's last row and grows to fill the page, by 0.10's rule.
- **Marked rows chain.** A run of marked rows moves with the first unmarked row after them. This
  covers a label right above another label, or above a row of column heads.
- **To keep a row with the one above it,** such as a note under its group, mark the row above.
- **The fallback.** The mark gives way at a break when keeping it can't work: when the marked rows
  and the row after them don't fit on one page, or when moving them would leave their page with no
  rows. The break then falls as in 0.10, and `recalc` and `check` warn, naming the row.
- **Nothing is stored but the mark.** As with 0.10's breaks, the engine works out where each break
  falls each time it writes the file, and the file stores no breaks. An edit above a break can
  move it.
- **No row is marked unless the author marks it.** A row of column heads, or a bold row, is not
  taken as marked.

## In the file

- **The mark is on the row's cell in column A:** `data-keep="next"` on that cell's `<text>`,
  beside its other formatting such as `data-bg`. A row whose column A is empty gets an empty cell
  for the mark, as `<text id="A10" data-keep="next"></text>`, as a cell with only a fill does
  today. The file has no element for a row, and a cell's attribute moves with its row when rows are
  inserted or deleted above it.
- **A program that writes a sheet** marks a row by writing the attribute and running `recalc`.
- **An older engine** drops the attribute when it rewrites the file, and breaks the pages as 0.10
  does.

## In the editor

- **Format > Keep with next row** marks every row of the selection, or clears the mark when every
  row of the selection has it. The item is ticked when every row of the selection is marked.
  Ctrl+Z undoes it.
- **A marked row's heading** shows a small mark beside its number. The mark is drawn by the editor
  only, and is not part of the picture.
- **Fill doesn't copy the mark,** though it copies the rest of a cell's formatting. The mark
  belongs to its row, and filling down from a marked row would otherwise mark every row it filled.
- **Format > Clear formatting** clears the mark of each row whose column-A cell it clears.
- **Inserting or deleting rows** moves the marks with their rows.

## Tests

- In a generic example of grouped rows, a break that would fall after a marked label moves the label
  to the next page, and the row above it grows to fill the page. A chain of two marked rows moves
  with the row after them.
- When the marked rows and the row after them can't fit on one page, or would leave a page empty,
  the break falls as in 0.10, and `recalc` warns.
- An unmarked file lays out exactly as it does in 0.10.
- In the editor, Format > Keep with next row marks and clears the selected rows, Ctrl+Z undoes it,
  fill doesn't copy the mark, and inserting a row above a marked row moves the mark.
- In Chrome, Firefox and WebKit, each page of the example comes out pixel for pixel as that part of
  the sheet drawn as one picture, as the 0.10 tests check.

## Dropped options

- **Manual page breaks,** as in Excel's Insert Page Break. A break placed by hand stays where it is
  when rows are added above it, so it goes stale. A program that generates a sheet would have to
  work out the breaks itself, which the engine does today so that no writer has to.
- **Taking label rows or column heads as marked without a mark.** The engine would have to guess
  which rows are labels, and a guess would sometimes be wrong.
- **A list of marked rows on the sheet's element,** such as `data-keep="2 6 10"`. Every row inserted
  or deleted above a mark would have to renumber the list. A cell's attribute moves with its row
  without that.

## Decisions

- A row marked "keep with next" is never the last row on a page, unless the fallback applies.
- Marked rows chain, and move with the first unmarked row after them.
- The mark is `data-keep="next"` on the row's cell in column A.
- The editor marks rows with Format > Keep with next row, and fill doesn't copy the mark.

## Open points

- None yet.
