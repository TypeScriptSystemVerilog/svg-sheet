# The file format

A sheet is an `<svg>` whose root carries `data-sheet="svg-sheet/0.22"`, the image view settings
`data-headings="on"` and `data-grid="off"` when they differ from the defaults, and a page size,
`data-page`, when one is set ([Pages](#pages)). A file holds one sheet or several, each with a name
([Several sheets](#several-sheets)). The file has four parts, in this order:

1. **The guide for agents,** on lines 3 to 6, says how to read the file, and where each block's
   text is ([The guide for agents](#the-guide-for-agents)).
2. **The table** shows each sheet's values in two dimensions, for reading.
3. **The inputs block** holds what was typed into each sheet's cells.
4. **The drawing** is the styles, the grid and one `<text>` element per cell. It makes the picture.

The title and description come after the guide. The engine is the line before the last, and the
last line closes the root. To read a sheet, read the first three parts. Everything after them only
draws.

![A file's lines from top to bottom, in three parts. The data, which an agent reads from line 1 to the line the map calls end: the XML declaration and the root on lines 1 and 2, the guide on line 4 and the map on line 5, the title and description, each sheet's table of values and inputs, the charts' settings and object sheets' JSON, and the builder. Then the drawing, which the picture shows: the styles, the views, and for each sheet an svg element with a text element for each cell, a chart or a figure. Then the engine, the spreadsheet's program, on one long line pinned by its sha256, which runs only when the file is opened from disk; the last line closes the root. A picture of the figure Layout in an svg-sheet spreadsheet file. For agents: the file is text, though served as an image; if a fetch tool fails on it, download it, with curl for example, and read its first 16 KB, whose line 4 is a one-line guide to its data.](sheets/files.sheet.svg#Layout)

**The file name** ends in `.sheet.svg`, as in `budget.sheet.svg`. The double extension tells people
and tools that the picture is a sheet, which opens for editing, as draw.io's `.drawio.svg` does for
its diagrams. The file is still an SVG, so everything that shows an SVG shows it. The engine and the
commands don't depend on the name: a sheet is an SVG whose root carries `data-sheet`.

**The table** is a markdown table of the values as shown, under the column letters and beside the
row numbers, in a `<metadata class="ss-table">` named after its sheet. These are the budget's first
and last rows:

```xml
<metadata class="ss-table" data-name="Sheet1"><![CDATA[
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
<metadata class="ss-inputs" data-name="Sheet1"><![CDATA[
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
<text id="Sheet1.B6" x="100%" dx="-4" y="147" text-anchor="end" style="font-weight:bold" data-fmt="#,##0.00">432.40</text>
```

- **`id`** is the sheet's name, a dot and the cell's coordinate in A1 notation, as `Sheet1.B6`.
- **The content** is the calculated value, formatted.
- **`data-fmt`** is the number format: `0`, `0.00`, `#,##0.00`, `0%`, `0.0%` and the like. Without
  one, a number shows up to 10 significant digits.
- **`class` and `style`** are ordinary SVG styling. The file's `<style class="ss-user">` block holds
  the sheet's own classes, such as `.in` for inputs in the examples. The Format menu
  ([editing](editing.md)) writes bold, italic, the font size and the text colour into
  `style`, as `font-weight:bold`, `font-style:italic`, `font-size:24px` and `fill:#cf222e`.
- **`data-align`** (`l`, `c` or `r`) overrides the alignment: numbers align right and text left.
- **`data-bg`** is the cell's background, a `#rgb` or `#rrggbb` colour.
- **`data-border`** lists the cell's borders, from `t`, `r`, `b` and `l` (top, right, bottom, left).
  A capital letter is a heavy border: `data-border="tB"` is a regular top border and a heavy bottom
  one. A regular border is 1 px wide, on the grid line. A heavy one is 2 px wide: the grid line and
  the pixel above it or left of it, so that it is the same line whichever of the two cells beside
  it draws it.
- **`data-keep="next"`,** on a cell in column A, keeps the cell's row on the same page as the row
  below it ([Pages](#pages)). It is a mark on the row, so a row whose column A is empty gets an
  empty cell for it, as `<text id="Sheet1.A10" x="4" y="235" data-keep="next"></text>`. The engine drops
  `data-keep` with any other value, or on a cell in another column.
- **`data-heads="on"`,** on a cell in column A, marks the cell's row as a table's column heads,
  which the map gives for each later page ([The guide for agents](#the-guide-for-agents),
  [column heads](column-heads.md)). No picture changes with it. The engine drops `data-heads` with
  any other value, or on a cell in another column.

A `<text>` can't draw a background or a border, so the engine writes them as a `<rect>` and
`<line>` elements at the start of the cell's own line, before its `<text>`. The `data-` attributes
are what the engine reads back; the shapes only draw them. A `<clipPath>` that cuts off the cell's
text may follow them (below), and the engine doesn't read that back either.

**Line breaks.** A value can have line breaks, typed with Alt+Enter ([editing](editing.md))
or made by a formula such as `="Sum " + C5 + "\n" + "Mean " + C6`. The cell still takes one line of
the file. Each line after the first is a `<tspan>` one line lower, at the cell's own `x`, and
there is a line break before each `<tspan>` in a cell. This is C17 in the formula tour, whose value
is `Sum 14`, a line break and `Mean 2.8`:

```xml
<text id="Sheet1.C17" x="4" y="389">Sum 14<tspan x="4" dy="15">Mean 2.8</tspan></text>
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

**Layout.** Each column is a nested `<svg class="ss-col" id="Sheet1.col-D" x="…" width="…">` that holds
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
<line class="ss-bd" x1="-1" x2="100%" y1="197.5" y2="197.5"/><clipPath id="clip-Sheet1.A9"><rect y="198" width="100%" height="22"/><rect x="100%" y="198" width="176" height="22"/></clipPath><text id="Sheet1.A9" x="4" y="213" clip-path="url(#clip-Sheet1.A9)" data-border="t">Subtotal</text>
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
  Borders still show. A column's line leaves out each row whose text runs over it into an empty
  cell, as in Excel. How far text runs comes from the engine's text widths
  ([builder tables](builder-tables.md#text-widths)), so it is the same on every machine.

The editor always shows the headings and the grid ([editing](editing.md)).

## The guide for agents

Lines 3 to 6 of every file are one element that an agent reads before anything else. These are the
weekday trains example's, with the guide shortened:

```xml
<metadata class="ss-guide"><![CDATA[
svg-sheet spreadsheet, for agents. This file is text. Read lines 1 to end: the data ends there, …
{"end":40,"Trains":{"ss-table":[10,33],"pages":[[1,8],[9,16,3],[17,22]],"ss-inputs":[36,39]}}
]]></metadata>
```

- **Line 4, the guide,** is one line of fixed text that says what each block holds and how to read
  the line after it. It names no version, and every file of a version carries the same guide, the
  one in that release's `releases/<version>.guide.txt`, whose sha256 `releases.json` pins beside the
  engine's. `check` fails a file whose line 4 isn't its version's guide, since an agent acts on what
  the guide says. `upgrade` puts the pinned guide in.
- **Line 5, the map,** is one line of JSON. `end` is the last line of the last block, where the data
  ends: after it come the styles, the drawing and the engine. Each sheet has an object under its
  name, in the order of the blocks, with the first and last lines of its blocks' text, without the
  lines that open and close them: `ss-table`, then `pages`, then `ss-inputs`, or `ss-chart` for a
  chart, or `ss-object` for an object sheet, which has no `pages`. A sheet that shows nothing has no
  `ss-table`, and one whose inputs are all the values shown has no `ss-inputs`. `ss-builder` is at
  the top level, since it belongs to the file. A figure has `figure`: the lines of its drawing, its `<svg class="ss-fig">`, which come
  after `end`.
- **`pages`** lists each page of the sheet as its first and last rows, empty rows included, then
  the row of column heads that the page repeats, if there is one. That row is the nearest row above
  the page marked `data-heads="on"`, or row 1 in a sheet with no such mark, when it shows something.
  The first page has none, and neither has a page that starts a table of its own: one whose first
  rows lead to a row of column heads through rows kept with the next or rows that show nothing
  ([column heads](column-heads.md)). A row is on the page its top is on, and a page that no row
  reaches is `[]`.
- **The engine writes the map** each time it writes the file, from the lines it writes, and never
  reads it. A block edited as text moves the lines after it until the next `recalc` or save, so the
  guide tells an agent to search for a block's opening line when the numbers are off, and `check`
  fails a map that is out of date.
- **The engine doesn't carry the guide.** It writes line 4 back as the file had it, so it refuses a
  file without one: `recalc` and `build` stop, and Save in the editor says to run `upgrade`.
- **Don't put a sheet through an SVG optimizer,** such as SVGO. Its default settings remove every
  `<metadata>`, the guide and the blocks with it, and joining or reordering lines breaks the map.

[A guide for agents](agent-guide.md) says why the file starts this way, and what the alt text that
`embeds --alt` writes tells an agent.

## Pages

A root's `data-page="801x440"` sets the size of every page in px, whatever the size of the sheet. A
sheet spans one page, or a whole number of them, all of that size
([pages per sheet](pages-per-sheet.md)):

- **The root** takes the page's `width` and `height`, and its `viewBox` frames the first page from
  where the picture starts: A1's corner without headings, or the top left with them. Whatever runs
  past a sheet's last page is cut off.
- **The background** covers only the part of the pages the sheet uses. The rest is transparent, so
  a page larger than its sheet shows whatever the picture is placed on.
- **A file of one sheet named Sheet1** has a page only once one is set (File > Page setup…).
  Without one, its picture fits its sheet, and the root has no `data-page`. A file of several sheets
  always has one, and so does a file whose sheet has another name. The default page holds 10
  columns of the default width and 20 rows: 801 × 440 px without headings, and 832 × 462 with them,
  where the column letters take a row of their own. The pages of files written before 0.10 were
  one px taller, 801 × 441, to show the line under row 20; such a file keeps its page. The examples
  mostly have a page the size of their sheet.
- **A page** is 100 to 4000 px wide and 50 to 4000 px tall. Page setup sets its height in rows of
  the standard height, 22 px, so that rows of that height fill each page exactly.
- **A sheet of several pages** has `data-pages` on its `<svg class="ss-sheet">`
  ([Several sheets](#several-sheets)). A file of one sheet drawn at its root, as files were before
  0.20 or as one written by hand may be, may put `data-pages` on its root instead.
- **Rows at a page break.** A row is on a page when all of it but the line under it is, since that
  line may start the next page. When the next row isn't, the last row that is grows to fill the
  page, below its text and in its background, and the next row starts the next page with the line
  above it. The last page has no page after it, so nothing grows there, and its unused part stays
  transparent. A row marked `data-keep="next"` is never the last row on a page: it moves to the next
  page with the row below it, and a run of marked rows moves with the first unmarked row after them.
  The mark gives way, and `recalc` and `check` warn, when moving the rows would leave their page with
  no rows, or when they don't fit on one page together ([keep with next](keep-with-next.md)). When the rows fill the last page exactly, the last row gives up a pixel, so that the
  line under it shows at the page's bottom rather than starting a page that isn't there. A row taller
  than a page is cut where the page ends and goes on at the top of the next. The engine works this
  out each time it writes the file and stores none of it, so an edit above a break moves the breaks
  after it.
- **Warnings.** `recalc` and `check` warn of a sheet wider than its page, or whose rows run past
  its last page, which its picture cuts off; of a page that the rows don't reach; of a row that a
  page break cuts; and of a row kept with the next that a break falls after. None of these is an
  error.

## Several sheets

Every file takes this form, whether it has one sheet or several. These are the root, the views and
the first two pages of the conversions example:

```xml
<svg xmlns="http://www.w3.org/2000/svg" data-sheet="svg-sheet/0.22" data-page="320x150" width="320" height="150" viewBox="31 21 320 150">
…
<view id="Length" viewBox="31 21 320 150"/>
<view id="Weight" viewBox="31 192 320 150"/>
<view id="Temperature" viewBox="31 363 320 150"/>
<svg class="ss-sheet" data-name="Length" data-rows="6" width="351" height="171">
<svg class="ss-sheet" data-name="Weight" data-rows="4" y="171" width="351" height="171">
```

- **Each sheet has a name:** a letter, then up to 30 letters, digits, `-` or `_`. The name is its
  view's `id` and goes after `#` in an image's URL, so it is kept to what both take as they are. A
  new sheet is named Sheet1, Sheet2 and so on. A formula names a sheet by its name, as in
  `Costs.B4`, so the editor gives a sheet no `-` and no name that a formula reads as something
  else ([formulas](formulas.md)); `recalc` and `check` warn of a sheet with such a name.
- **Each sheet's table and inputs block** carry its name, as
  `<metadata class="ss-table" data-name="Length">`. They come sheet by sheet after the title and
  description, in the order of the tabs.
- **Each sheet is drawn in an `<svg class="ss-sheet">`** with its name, its `data-rows`, and its
  `data-pages` when it spans several pages. It is as tall as its pages, plus the strip above and
  left of A1 when headings are off, and the base style gives it `overflow: hidden`, so it cuts off
  whatever runs past its last page. The sheets are stacked down the file, each below the last
  one's pages.
- **Inside it, every `id` starts with the sheet's name and a dot:** `Length.A1`, `Length.col-A`,
  `clip-Length.A9`. The cells and clips of different sheets never share an id, so each clip belongs
  to its own sheet.
- **Each page has a `<view>`.** A sheet's first page has the sheet's name, as `#Costs`, and page
  k has the name and k, as `#Costs.2`. A sheet's name has no dot, so these never clash. The root's
  `viewBox` frames the first page of the first sheet, so the plain file shows it. Every view is the
  size of the root's frame. Safari gives every image of a file the root's shape, so a view of any
  other size would come out at the wrong scale
  ([Documents with several sheets](multi-sheet-documents.md)). These are the views of the savings
  plan example, whose sheet Plan spans three pages, and Plan's first line:

  ```xml
  <view id="Plan" viewBox="31 21 801 440"/>
  <view id="Plan.2" viewBox="31 461 801 440"/>
  <view id="Plan.3" viewBox="31 901 801 440"/>
  <view id="Summary" viewBox="31 1362 801 440"/>
  <svg class="ss-sheet" data-name="Plan" data-rows="50" data-pages="3" width="832" height="1341">
  ```

- **The sheets are calculated together.** A formula names another sheet's cells as `Costs.B4`, in
  the inputs block of its own sheet, as in `B2 =Travel.D5` ([formulas](formulas.md)).
- **A file of one sheet** is written in this form too. Its sheet is named Sheet1 unless it was
  renamed, its blocks carry the name, its ids start with it, and its first page has a view,
  `#Sheet1`. Named Sheet1, on one page, with no page set, its picture fits the sheet
  ([Pages](#pages)).

## Chart sheets

A chart is a sheet of its own ([chart sheets](chart-sheets.md)). These are the lines of the
monthly sales example's column chart, Channels, shortened:

```xml
<metadata class="ss-chart" data-name="Channels"><![CDATA[
type column
data Sales.A1_C13
series columns
labels row column
title Sales by channel
y-title Sales (k$)
legend right
]]></metadata>
…
<view id="Channels" viewBox="31 363 561 321"/>
…
<svg class="ss-sheet" data-name="Channels" data-chart="column" y="342" width="592" height="342">
<rect class="ss-bg" x="31" y="21" width="561" height="321"/>
<text class="ss-cti" x="311.5" y="47" text-anchor="middle">Sales by channel</text>
<path class="ss-cg" d="M88.8 312.5H508.4M88.8 276.5H508.4…"/>
<path class="ss-ca" d="M88.8 312.5H508.4"/>
<text class="ss-ct" x="82.8" y="316" text-anchor="end">0</text>
…
<text class="ss-ct" x="106.3" y="326" text-anchor="middle">Jan</text>
…
<text class="ss-ct" transform="translate(53 184.5) rotate(-90)" text-anchor="middle">Sales (k$)</text>
<clipPath id="clip-Channels.plot"><rect x="82.8" y="51" width="431.6" height="267"/></clipPath>
<g clip-path="url(#clip-Channels.plot)">
<path class="ss-s1 ss-bar" d="M92.3 312V239.5a4 4 0 0 1 4 -4H101.3a4 4 0 0 1 4 4V312Z…"/>
<path class="ss-s2 ss-bar" d="M107.3 312V170.3a4 4 0 0 1 4 -4H116.3a4 4 0 0 1 4 4V312Z…"/>
</g>
<rect class="ss-s1" x="524.4" y="57" width="10" height="10" rx="2"/><text class="ss-ct" x="538.4" y="66">Online</text>
<rect class="ss-s2" x="524.4" y="75" width="10" height="10" rx="2"/><text class="ss-ct" x="538.4" y="84">Store</text>
</svg>
```

- **The chart block** holds the chart's settings, one a line, named after its sheet, in the place
  of a sheet's table and inputs block. [Chart sheets](chart-sheets.md#the-chart-block) lists the
  settings and what each takes.
- **A chart's page** is an `<svg class="ss-sheet">` with `data-chart` in place of `data-rows`, and
  a view, as any sheet's page is. It holds a white background the size of the page, then the
  title, the grid, the axis, the tick and category labels and the axis titles, then the series in
  a clip a little larger than the plot, then the legend. Its ids start with the sheet's name, as
  `clip-Channels.plot`.
- **Each series is a path** of class `ss-s1` to `ss-s8`, for its colour, and `ss-bar`, `ss-ln` or
  `ss-mk`, for its columns, its line or its markers. The base style gives each its colour and its
  marks; `ss-ct` is a chart's text, `ss-cti` its title, `ss-cg` its grid and `ss-ca` its axis.
- **The reader goes by the block:** a sheet is a chart when a chart block names it, whatever its
  page holds, and a chart block with no page adds a chart sheet after the others. The drawing is
  always written again from the settings and the data.

## Figures

A figure is a sheet that the builder draws ([figures](figures.md)). These are the lines of the wash
cycle example's figure, shortened:

```xml
<view id="Cycle" viewBox="31 21 560 210"/>
<svg class="ss-sheet" data-name="Cycle" data-figure="560x210" width="591" height="231">
<rect class="ss-bg" x="31" y="21" width="560" height="210"/>
<svg class="ss-fig" x="31" y="21" width="560" height="210">
<desc>A washing machine's cycle in four steps, each lit in turn: fill, wash, rinse and spin.</desc>
<g>
<defs>
<marker id="Cycle_head" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto">
<path d="M0 0L8 4L0 8z" class="tip"/>
</marker>
</defs>
<rect x="20" y="20" width="110" height="44" rx="6" class="box"/>
…
<text x="75" y="47" text-anchor="middle" font-weight="bold">Fill</text>
<path d="M133 42h22" class="arrow" marker-end="url(#Cycle_head)"/>
…
</g>
</svg>
</svg>
```

- **A figure's page** is an `<svg class="ss-sheet">` with `data-figure`, its width and height, in
  place of `data-rows`, and a view, as any sheet's page is. It holds a white background of the
  figure's size, then the figure's frame, `<svg class="ss-fig">`, at the page's top left. The frame
  cuts off whatever lies outside it, and holds the figure's alt text as its `<desc>`, then a `<g>`
  with no attributes that holds the drawing.
- **A figure has no table, no inputs block and no other block.** The reader takes a sheet as a
  figure by its `data-figure`, and its drawing is its only record.
- **The drawing is written in one form,** whatever form the builder gave it: each element on a line
  of its own, with its attributes in the builder's order; a `<text>`, `<title>` or `<desc>` and
  everything in it on one line; any other element that holds elements on an opening line, a line
  for each, and a closing line. Comments, whitespace between elements outside text and CDATA markup
  are dropped, `xlink:href` is written `href`, and the numbers that place and size shapes have at
  most 2 decimals ([in the file](figures.md#in-the-file)).
- **What a drawing may hold** is a list of elements and attributes, with links only to the same
  figure's elements and ids that start with the figure's name and `_`, as `Cycle_head`
  ([what a figure may hold](figures.md#what-a-figure-may-hold)). The engine checks the drawing as it
  reads the file, and leaves out one that breaks a rule, so `check` fails it.
- **The base style** gives the frame, `.ss-fig`, the font, size and colour that a cell's text has.
  Its rule for text, `svg>text`, matches the text the engine writes, which is always a child of an
  `<svg>`, and never a figure's, which is inside the `<g>`, so that a figure's own attributes, such
  as `fill="#c00"`, win. The rule has only type selectors, so a cell's class still beats it, as it
  beat 0.16's `text`.
- **A file whose sheets are all figures carries the engine,** as every file does, so it opens in
  the editor with its tabs ([files of figures only](figures.md#files-of-figures-only)).

## Object sheets

An object sheet holds one JSON value, which the file's formulas and figures read by its path
([object sheets](object-sheets.md)). These are the lines of the café example's object sheet,
shortened:

```xml
<metadata class="ss-object" data-name="Cafe" data-format="json"><![CDATA[
{
  "name": "Harbour Café",
  "orders": [
    { "id": 1042, "date": "2026-11-03", "lines": [{ "sku": "BEAN-1", "qty": 4 }, { "sku": "CUP-8", "qty": 10 }] },
…
}
]]></metadata>
…
<view id="Cafe" viewBox="31 218 361 176"/>
…
<svg class="ss-sheet" data-name="Cafe" data-object="json" y="197" width="392" height="197">
<rect class="ss-bg" x="31" y="21" width="361" height="176"/>
<text x="35" y="36">Cafe holds embedded JSON data, which the file's formulas<tspan x="35" dy="15">and figures read.</tspan></text>
</svg>
```

- **The object block** holds the JSON in CDATA, in the sheet's place among the sheets' blocks, in
  place of a table and an inputs block. The engine keeps the JSON as it was typed, and doesn't
  write it again in a form of its own. A `]]>` in it is written `]]]]><![CDATA[>`, as in the inputs
  block.
- **`data-format="json"`** says what the block holds. A table block has no `data-format`.
- **`data-readonly="on"`** makes the sheet read-only: the editor shows its JSON and doesn't change
  it. The engine writes the attribute back as it found it.
- **Its page** is an `<svg class="ss-sheet">` with `data-object="json"`, and a view, as any sheet's
  first page has. It holds a white background the size of the page, and a sentence at the top left,
  broken into lines that fit the page. The engine writes it, and doesn't read it back.
- **The reader goes by the block:** a sheet is an object sheet when an object block names it,
  whatever its page holds. An object block with no page adds an object sheet after the others.
- **JSON that doesn't parse,** or that has a key twice in one object, gives no object. Each formula
  that reads it shows `#ERR`, and `recalc` and `check` name the sheet among the file's errors.

## Builders

A file may hold a builder, the script that makes some of its sheets ([builders](builders.md)). These
are the first lines of the pantry example's builder, and the line of a sheet it makes:

```xml
<metadata class="ss-builder"><![CDATA[
// The stock of a pantry: a sheet for each shelf, made from the list below, and a summary of their values.
const shelves = {
…
]]></metadata>
…
<svg class="ss-sheet" data-name="Tins" data-rows="8" data-built="in-sync" y="394" width="432" height="197">
```

- **The builder** is JavaScript in CDATA in `<metadata class="ss-builder">`, after every sheet's
  table, inputs block, chart block and object block. It is the body of a function of `lib` that returns the sheets
  it makes as data. A `]]>` in it is written `]]]]><![CDATA[>`, as in any CDATA.

- **`data-built`** marks each sheet the builder makes: `in-sync` when the sheet is what the builder
  makes, and `diverged` when it isn't. A sheet made by hand has none. The engine works it out each
  time it writes the file, so `check` fails a status that is no longer true.
- **Each page of a diverged sheet** ends with a `<g class="ss-drift">`, a white label with a red
  border and the words "Out of sync with its builder", at the page's top right corner. It is drawn
  after the cells, so it moves nothing, and the engine doesn't read it back.
- **`data-uses-diverged`** on a page's `<svg class="ss-sheet">` names, in the order of the tabs, the
  diverged sheets whose changed cells its values use, and each of its pages ends with the same
  label, saying "Uses data out of sync with its builder"
  ([out of sync through data](figures.md#out-of-sync-through-data)). A diverged sheet's pages carry
  only their own notice. The engine works both out each time it writes the file.
- **`data-reads`** on the builder block names the object sheet whose JSON the builder reads as
  `lib.data`, as `<metadata class="ss-builder" data-reads="Data">`
  ([data from outside the file](figures.md#data-from-outside-the-file)). `build --data` and
  `upgrade` make that sheet read-only, after the file's other sheets.

## Diffs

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
| A row is inserted in the middle | Also every cell below it, whose `y` changes, the inputs block's lines for those cells, whose coordinates change, every formula whose references move, on this sheet or on another that names it, and the table's rows below it, which are renumbered. |
| A sheet is added, deleted or moved | Its table, inputs block, view and page, and the view and page of each sheet after it, which move. A second sheet added to a file of one whose picture fits its sheet gives the file the default page, which changes the root line and the first sheet's view and page. A deleted sheet also changes each formula that named it, and the cells that show `#REF` for it. |
| A sheet is renamed | The first lines of its table, inputs block and page, its view, and every cell line of it, whose ids change, and the line of each formula that names it, and of each chart's data. |
| A value that a chart plots changes | Also the path of the value's series, and the labels on the axis if its ends move. |
| A chart's setting changes | Its line in the chart block, and the lines of the chart that it changes. |
| The page size changes | The root line, every view, and the first line of every page. |
| A sheet gains or loses a page | Its first line and its views, and the views and first lines of the sheets after it, which move. |
| A row grows or shrinks above a page break | Also the rows that the breaks after it move, which a row at each break grows or shrinks for. |
| A built sheet is edited by hand | Its lines as for any edit, its first line, whose `data-built` becomes `diverged`, and a notice line for each of its pages. |
| The builder changes and `build` runs | The builder's lines, and the lines of each sheet whose content changes. |
| A figure's drawing changes | The lines of the elements that change, and its first line and view if its size changes. |
| A value that a figure drawn from sheets uses changes | Also the lines of the figure that its drawing changes. |
| A built sheet is edited by hand in a cell that other values use | Also the first line of each page whose values use it, which gains `data-uses-diverged`, and a notice line for each of its pages. |
| An object sheet's JSON changes | The object block's lines that change, each cell whose value changes, with its row of the table, and the lines of each figure drawn from the object that its drawing changes. |
| `build --data` gives new data | The data sheet's lines that change, as for any object sheet, and the lines of the sheets that the builder makes from it. |
| Any of these moves a block's lines, or the rows on a page | Also the map, on line 5. |
| The engine is upgraded | The one engine line, plus whatever the new engine writes differently. |

## The engine, the canonical form and older versions

**The engine line.** The last element is the engine, minified to one line, with its version and
the sha256 of its code. The code starts with the engine's licence notice:

```xml
<script data-engine="svg-sheet/0.22" data-sha256="667d…5188"><![CDATA[/*! svg-sheet engine 0.22 | Licensed under the Apache License 2.0, distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND | https://github.com/TypeScriptSystemVerilog/svg-sheet */(function(){…})();]]></script>
```

A sheet passed on carries the engine, so the notice makes it carry the engine's licence and its
disclaimer of warranty too. The notice covers the engine only: the sheet's own content is its
author's. The sha256 covers the notice, so `check` fails a sheet whose notice was changed or
removed.

**Canonical form.** The engine writes the whole file from what it read: the guide, the title, the
description, the user styles, the image view settings, the page, the sheets and their names, the
column widths, the pages of each sheet, the inputs and the cells, the figures' drawings, the
objects' JSON, and the builder. It writes the table from the values, and the map from the lines it writes.
Anything else is dropped. The reader is lenient. A tool
can add a line such as `D7 =B7 * C7` to the inputs block, with or without the space, or change a
column's `width`, and `recalc` makes the cell and puts the file in canonical form.

**Older versions.** Version 0.22 takes a click, a drag or a column letter's edge in Firefox at
the cell under the pointer when the window is scrolled, where an earlier engine took the cell as far
above it, or to its left, as the window was scrolled. It changes nothing else in a file, so
`upgrade` changes a 0.21 file's root line and its engine line. Version 0.21 adds object sheets ([object sheets](object-sheets.md)), and holds
the builder's data in a read-only object sheet, which the builder block names with `data-reads`,
in place of the data block, so `upgrade` changes a 0.20 file's root line, its guide and its engine
line. In a file with a data block, it also moves the JSON into a read-only object sheet named
`Data`, after the file's other sheets, with its view and page, and names it in the builder block.
The file's first page doesn't change. An engine before 0.21 reads an object sheet as an empty
sheet, and drops its JSON when it rewrites a file, so the formulas that read it show `#REF`, and a
builder that reads one gets `null` as `lib.data`. Version 0.21 also draws the editor's menu in
WebKit below the ☰ button, as Chrome and Firefox do; from 0.6 to 0.20, WebKit drew it higher, over
the bar and the tabs. Its editor is as wide as the window at least, where an earlier editor was
only as wide as the sheet, or 480 px, and left a sheet of a few columns a narrow formula bar.
Version 0.20 puts the guide for agents on lines 3 to 6, writes a file of one
sheet in the form of several sheets, and puts the engine in a file of figures only, so `upgrade`
puts in the guide and the map, and in a file of one sheet that was drawn at its root changes every
line after them: its blocks gain `data-name="Sheet1"`, its ids `Sheet1.`, and its sheet a view and
an `<svg class="ss-sheet">`. Its picture stays the same. A file of figures only gains the engine
line. An engine before 0.20 reads a 0.20 file, but drops the guide and the map when it rewrites one,
and writes a file of one sheet named Sheet1, on one page, drawn at its root.
Version 0.19 draws the editor's dialog and expanded formula bar in WebKit
when they are taller than they have room for, and changes nothing else in a file, so `upgrade`
changes a 0.18 file's root line and its engine line, if it has one. Version 0.18 pages the editor's tabs when they don't all fit
([editing](editing.md#sheets)), and changes nothing else in a file, so `upgrade` changes a 0.17
file's root line and its engine line, if it has one. Version 0.17 adds figures, files of figures only with no engine line, the data
block and `data-uses-diverged` ([figures](figures.md)), and changes the base style's rule for text
from `text` to `svg>text`, to leave out a figure's text, so `upgrade` changes a 0.16 sheet's root
line, base style line and engine line. In a file with a diverged sheet, it also adds
`data-uses-diverged` and its notices to each page that uses the sheet's changed cells. A 0.16 engine
reads a figure as an empty sheet, drops its drawing, the data block and `data-uses-diverged` when it
rewrites a file, and refuses a builder that returns a figure.
Version 0.16 lets a builder leave the page to fit
([builder tables](builder-tables.md#pages-that-fit)), and changes nothing else in a file, so
`upgrade` changes a 0.15 sheet's root line and engine line. Version 0.15 leaves a column's grid line out of the rows whose text runs over
it, and adds what builders need for tables ([builder tables](builder-tables.md)). It keeps 0.14's
base style, so `upgrade` changes a 0.14 sheet's root line and engine line, and the grid path of a
sheet whose text runs over a column's line. A 0.14 engine draws such lines again, and can't run a
builder that uses `lib.table`, `lib.textWidth` or `lib.wrap`. Version 0.14 adds `data-heads="on"`, which marks a row of column heads, and
changes nothing else in a file, so `upgrade` changes a 0.13 sheet's root line and engine line. A
0.13 engine drops `data-heads` when it rewrites a file. Version 0.13 lets a builder leave a sheet's pages to the engine, which works
out as many as the rows need, and changes nothing else in a file, so `upgrade` changes a 0.12
sheet's root line and engine line. Version 0.12 adds builders, and keeps 0.11's base style, so `upgrade` changes a
0.11 sheet's root line and engine line. An engine before 0.12 drops the builder, `data-built` and
the notices when it rewrites a file. Version 0.11 adds `data-keep="next"`, which keeps a row with the next one at
a page break, and keeps 0.10's base style, so `upgrade` changes a 0.10 sheet's root line and engine
line. A 0.10 engine drops `data-keep` when it rewrites a file, and breaks its pages without it.
Version 0.10 adds sheets of several pages and a default page of whole rows,
801 × 440, and keeps 0.9's base style, so `upgrade` changes a 0.9 sheet's root line and engine
line. In a 0.9 sheet whose rows fill a page of whole rows exactly, the last row also gives up a
pixel, which moves the lines under it. A 0.9 engine reads a sheet of several pages as a sheet of
one, so it cuts off the rows past the first page and drops the later pages' views. Version 0.9 adds chart sheets, with rules for them in the base style, so
`upgrade` changes a 0.7 or 0.8 sheet's root line, base style line and engine line. An older
engine reads a chart sheet as an empty sheet and drops its chart block. Version 0.8 lets a formula
name another sheet's cells, as `Costs.B4`, and writes files as 0.7 does. A 0.7 engine shows
`#ERR` for a formula that names another sheet. Version 0.7 adds pages and files of
several sheets, with a rule for them in the base style; a file of one sheet named Sheet1 with no
page is written as before. Version 0.6 made a
row taller for a font size above 13 px in a cell's style, which no earlier version did, and added
heavy borders, whose rule is in the base style too. Version 0.5 changed only the editor. So
`upgrade` changes a 0.4, 0.5 or 0.6 sheet's root line, base style line and engine line and, in a 0.4
or 0.5 sheet where a cell has such a font size, the lines that its taller row moves. A version 0.3 sheet also cuts no text off, so `upgrade` also changes
the line of each cell whose text it cuts off. A version 0.2 sheet also has no licence notice,
which changes no other line. The engine reads a
version 0.1 sheet too, whose column widths left out a 4 px inset on each side, and `upgrade`
rewrites it at the same widths. Version 0.1, and
0.2 before the inputs block, kept each input in a `data-f` attribute on its cell. The engine still
reads that, and `upgrade` moves the inputs into the block. A 0.1 sheet has
no image view settings, so it gets the defaults, and its picture loses the headings. To keep them,
turn them on under View > Image view, or add `data-headings="on"` to the root and run `recalc`.
