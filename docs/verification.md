# What was verified

This was checked on 2026-12-09, with Chrome 158, Firefox 161, librsvg 2.61.3 and Node 24, and on
GitHub on 2026-12-10. Version 0.4, which cuts text off, and version 0.5, which expands the formula
bar, were checked on 2026-12-10 with Chrome 131, Firefox 162, librsvg 2.58.0 and Node 24, where
`test.mjs` passed every check below. In Chrome and in librsvg, each example's picture under 0.4 is
identical, pixel for pixel, to its picture under 0.3, and so is its picture under 0.5. Version 0.6,
which puts the menu into lists and adds the Format items, was checked on 2026-12-11 with Chrome
158, Firefox 161, librsvg 2.61.3 and Node 24, where `test.mjs` passed every check below. Each
example's file under 0.6 differs from its file under 0.5 only in its root line, its base style
line, which gains the rule for heavy borders, and its engine line, except that the loan schedule's
line under its header is now heavy. Version 0.7, which adds pages and files of several sheets, was
checked on 2026-12-12 with Chrome 158, Firefox 161, WebKit 27.2 (Playwright 1.66), librsvg 2.61.3
and Node 24, where `test.mjs` passed every check below. Under 0.7 each example has a page the size
of its sheet, so its picture is the same size as under 0.6. Its file differs from its file under
0.6 only in its root line, its base style line, which gains the rule for pages, its engine line,
and the shapes behind its cells, which now name their size instead of `100%`. Version 0.8, which
lets a formula name another sheet's cells, was checked on 2026-12-13 with Chrome 158, Firefox 161,
WebKit 27.2 (Playwright 1.66), librsvg 2.61.3 and Node 24, where `test.mjs` passed every check
below. Each example's file under 0.8 differs from its file under 0.7 only in its root line and its
engine line. Version 0.9, which adds chart sheets, was checked on 2026-12-13 with the same browsers
and tools, where `test.mjs` passed every check below. Each earlier example's file under 0.9 differs
from its file under 0.8 only in its root line, its base style line, which gains the rules for
charts, and its engine line. The two chart examples were also inspected by eye, in Chrome, through
`<img>` and in the editor. Version 0.10, which lets a sheet span several pages, was checked on
2026-12-13 with the same browsers and tools, where `test.mjs` passed every check below. Each earlier
example's file under 0.10 differs from its file under 0.9 only in its root line and its engine line;
the blank sheet also takes the new default page, 801 × 440, which its 20 rows fill exactly, so its
last row gives up a pixel and its last grid line moves up one. The savings plan example
was also inspected by eye, in Chrome, through `<img>` and in the editor. Version 0.11, which keeps a
marked row with the next at a page break, was checked on 2026-12-13 with the same browsers and
tools, where `test.mjs` passed every check below. Each earlier example's file under 0.11 differs from
its file under 0.10 only in its root line and its engine line. The grouped expenses example was also
inspected by eye, in Chrome, through `<img>`. Version 0.12, which adds builders, was checked on
2026-12-13 with the same browsers and tools, where `test.mjs` passed every check below. Each earlier
example's file under 0.12 differs from its file under 0.11 only in its root line and its engine line.
The pantry example, and a copy of it with a count changed by hand, were also inspected by eye, in
Chrome, through `<img>`. Version 0.13, which lets a builder leave a sheet's pages to the engine, was
checked on 2026-12-13 with the same browsers and tools, where `test.mjs` passed every check below,
and `embeds --alt` with it. Each example's file under 0.13 differs from its file under 0.12 only in its
root line and its engine line. Version 0.14, which marks a row of column heads for `embeds --alt`, was
checked on 2026-12-13 with the same browsers and tools, where `test.mjs` passed every check below.
Each earlier example's file under 0.14 differs from its file under 0.13 only in its root line and its
engine line. The weekday trains example was also inspected by eye, in Chrome, through `<img>` and in
the editor. Version 0.15, which adds what builders need for tables and leaves the grid out from
under spilled text, was checked on 2026-12-14 with the same browsers and tools, where `test.mjs`
passed every check below. Each earlier example's file under 0.15 differs from its file under 0.14
only in its root line and its engine line, and, in the four whose text runs over a column's line,
its grid path. The camping kit example, and those four before and after, were also inspected by
eye, in Chrome, through `<img>`. Version 0.16, which lets a builder leave the page to fit, was
checked on 2026-12-14 with the same browsers and tools, where `test.mjs` passed every check below.
Each earlier example's file under 0.16 differs from its file under 0.15 only in its root line and
its engine line, and the camping kit's also in its page, now as wide as Kit. Version 0.17, which
adds figures, the data block and the status that follows the data, was checked on 2026-12-14 with
the same browsers and tools, where `test.mjs` passed every check below. Each earlier example's file
under 0.17 differs from its file under 0.16 only in its root line, its base style line, whose rule
for text is now `svg>text`, and its engine line; the camping kit also gains its Packing figure. In
librsvg, the budget's picture under 0.17 is identical, pixel for pixel, to its picture under 0.16.
The two figure examples and the camping kit's Packing were also inspected by eye, in Chrome and in
librsvg. Version 0.18, which pages the editor's tabs when they don't all fit, was checked on
2026-12-18 with the same browsers and tools, where `test.mjs` passed every check below. Each
example's file under 0.18 differs from its file under 0.17 only in its root line and its engine
line, if it has one. In Chrome, the conversions example's row of tabs, which fit, is identical,
pixel for pixel, under 0.17 and 0.18. The tabs were also inspected by eye, in Chrome and WebKit.
Version 0.19, which draws the editor's dialog and expanded formula bar in WebKit when they are
taller than they have room for, was checked on 2026-12-18 with the same browsers and tools, where
`test.mjs` passed every check below. Each example's file under 0.19 differs from its file under
0.18 only in its root line and its engine line, if it has one. Both were also inspected by eye, in
WebKit. Version 0.20, which puts a guide for agents and a map of the file's lines on lines 3 to 6
of every file, gives every file the engine and every sheet a name, and changes what `embeds --alt`
writes, was checked on 2026-12-19 with Chrome 153, Firefox 157, librsvg 2.61.3 and Node 22, where
`test.mjs` passed every check below, the one that needs acorn run on its own once acorn was
installed, and skipped WebKit, as Playwright wasn't installed. Each example's file under 0.20
differs from its file under 0.19 only in its root line, the guide element and its engine line. The
two examples of figures only gain the engine, and the five of one sheet name it Sheet1: their
blocks carry the name, the sheet gains a view and an `<svg class="ss-sheet">`, and every id in it
starts with `Sheet1.`. In Chrome and in librsvg, a file of one sheet with no page draws the same
pixels under 0.20 as under 0.19. Version 0.21, which adds object sheets, holds the builder's data in
one, draws the menu in place in WebKit and makes the editor as wide as the window, was checked on
2026-12-20 with Chrome 153, Firefox 157, WebKit 27.2 (Playwright 1.66), librsvg 2.61.3 and Node 22,
where `test.mjs` passed every check below. Each earlier example's file under 0.21 differs from its
file under 0.20 only in its root line, its guide and its engine line, except the rail line's, whose
data block is now the read-only object sheet Data, with its view and page, named in the builder
block. The café example, its object sheet's page and the box that edits it were also inspected by
eye, in Chrome, and the box, the menu and the bar in WebKit. Version 0.22, which in Firefox takes a
click at the cell under the pointer when the window is scrolled, was checked on 2026-12-21 with
Chrome 159, Firefox 162, WebKit 27.2 (Playwright 1.66.1), librsvg 2.58.0 and Node 24, where
`test.mjs` passed every check below. Each example's file under 0.22 differs from its
file under 0.21 only in its root line and its engine line.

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

**The views of a file with several sheets.** In Chrome, Firefox and WebKit, `test.mjs` shows the
conversions example through `<img>` four times on a magenta page: the plain file, then `#Length`,
`#Weight` and `#Temperature`. Each image is 320 × 150, the page's size. In each it reads the
header's fill, a body cell, the transparent padding right of the table and below it, and a point
that is padding only in Weight, the shortest sheet. The plain file's image is identical, pixel for
pixel, to `#Length`'s, and `#Weight`'s and `#Temperature`'s differ from it. WebKit loads the page
three times, since its mistakes depend on timing. librsvg renders the plain file at 320 × 150, the
first sheet with transparent padding.

**Charts through `<img>`.** In Chrome and Firefox, `test.mjs` shows the monthly sales example's
column chart, `#Channels`, and its line chart, `#Trend`, each through `<img>` on a magenta page.
It reads the points from the file: the middle of the first column of each series, and the middle
of the first marker of each line, which must be the series' colour, and the page's white above the
plot. WebKit shows `#Channels` on each of its three loads, with the same points.

**A builder's notice through `<img>`.** In Chrome, Firefox and WebKit, `test.mjs` shows the pantry
with a count on Tins changed by hand: Tins's page carries the notice's white label over its header,
and Baking's, in sync, shows the header's fill there.

**Figures through `<img>`.** In Chrome, Firefox and WebKit, `test.mjs` shows the wash cycle and the
camping kit's Packing and Kit through `<img>`, each by its view: each comes out at its file's page
size, and the wash cycle's loop plays, lighting step 1's box 1.5 s in and step 2's 4.5 s in.

**An animated figure's controls.** In Chrome and Firefox, `test.mjs` opens the wash cycle as GitHub's
Raw view opens it, under its content security policy: pause in step 2 holds it a step later, the
name of step 4 holds that step, and play goes on from it and wraps round to step 1. Opened from
disk, it starts the editor, which shows the figure under its tab, and the controls do the same
there.

**Pages of a sheet through `<img>`.** In Chrome, Firefox and WebKit, `test.mjs` shows each page of
the savings plan's Plan, and of the grouped expenses, through `<img>`, by its view, `#Plan`, `#Plan.2` and `#Plan.3`, on a magenta
page. Each is 801 × 440 and identical, pixel for pixel, to the same part of the sheet drawn as one
picture of all three pages. As a markdown stack, under the rules GitHub's stylesheet has for
images, the three follow one another with no gap, and the text after them starts below them.
WebKit does all this three times.

**On GitHub.** Headless Chrome loaded this repository's pages on github.com. The README's four
pictures are `<img>` elements whose source is the file's Raw link, and each links to the file's
page. The file's page shows the budget in an iframe from viewscreen.githubusercontent.com, which
draws it with an `<img>`. The Raw link redirects to raw.githubusercontent.com, which serves the
file as `image/svg+xml` with the policy `default-src 'none'; style-src 'unsafe-inline'; sandbox`,
the same one the static-view tests use; opened there, the engine didn't run. **Download raw file**
saved a file identical, byte for byte, to the one on main. Opened from disk, its engine ran and
recalculated it.

**Several sheets on GitHub.** On 2026-12-12, with the branch that adds 0.7 pushed to github.com,
headless Chrome 158, Firefox 161 and WebKit 27.2 loaded the README, both on its own page and on
the branch's front page. GitHub kept each image's `#Length`, `#Weight` or `#Temperature` in its
source. Each browser was started three times: twice for three loads of the README's page, and once
for two loads of the front page. On every load each of the three images was 320 × 150, and, with
magenta behind it, identical pixel for pixel to the same view drawn from a local copy of the file
by the same browser. Firefox drew the Temperature image one pixel lower than its box reports, so it
matches only with that offset. GitHub's page for the file showed the first sheet, Length, at
320 × 150 with transparent padding, in Chrome and in WebKit.

**Pages per sheet on GitHub.** On 2026-12-13, before 0.10 was built, a sheet of three 801 × 440
pages and a markdown file with its stack were pushed to the scratch branch `scratch/fragment-views`.
Headless Chrome 158, Firefox 161 and WebKit 27.2 loaded the markdown file's page in light and dark
mode, at pixel ratios 1, 2 and 3, in columns from 309 to 1012 px wide; WebKit loaded each setting
three times. GitHub kept `align="left"` and `clear="all"`. There was no gap at either seam, each page
was 801 × 440 in a wide column, and at full size the stack matched the same sheet drawn as one
picture, pixel for pixel. Safari on macOS and on an iPad showed the stack correctly, checked by eye.
A stack straight after a line of text put the text after it beside the later pages in WebKit and
Safari, which is why a stack needs a blank line before it
([pages per sheet](pages-per-sheet.md#evidence)).

**`test.mjs`** passes all 526 of its checks, with acorn installed, and skips none. The checks:

- **The command line.** `recalc` leaves every example byte-identical, twice, and `check` passes
  each. `csv` prints the budget's values. `check` names the cell when a static value is stale or a formula was
  edited without `recalc`. It fails a changed engine line (and one whose `data-sha256` was changed
  to match), a second script element, an `onload` attribute, a background that is not a colour, and
  a style with `url(`. `recalc` refuses a changed engine, and `upgrade` restores it. `new` makes a
  sheet that passes `check`. A version 0.1 sheet recalculates with the 0.1 engine, and `upgrade`
  moves it to 0.22 at the same column widths, with its `data-f` inputs in the block. Every
  example's engine starts with the licence notice, the example of figures only included. A
  0.2 sheet, which has no notice, and a 0.3 sheet each recalculate with their own engine, cut no
  text off, and pass `check`. `upgrade` moves each to 0.22. Besides the guide, and the sheet's
  name, view and page, it changes only the root line, the background's line, the base style line,
  the engine line, the grid path, which leaves the note's row out, and the lines of the cells whose
  text it cuts off. A 0.4 to a 0.19 sheet each recalculate with their own engine and pass `check`,
  and `upgrade` changes only the same lines but the cells, and the grid path only up to 0.14 and
  the base style line up to 0.16. The budget's 0.2 to 0.19 forms upgrade to today's budget,
  without its page, byte for byte. The budget as 0.20 wrote it, with 0.20's engine and guide,
  recalculates with 0.20 and passes `check`, and `upgrade` changes only its root line, its guide and
  its engine line, giving the example byte for byte. The rail line as 0.20 wrote it, with its data
  in a data block, passes `check` with 0.20, and `upgrade` turns the block into the read-only
  object sheet Data, named in the builder block, leaving the first page as it was and giving the
  example byte for byte. The budget as 0.21 wrote it recalculates with 0.21 and passes `check`, and
  `upgrade` changes only its root line and its engine line, giving the example byte for byte.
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
    only cell lines, inputs block lines, the table, the map and the lines that size the sheet;
  - the menu shows the keys for its items;
  - the toolbar has no Save button; Save as… asks for a file once, and the menu's Save and Ctrl+S
    then write to it again. A stand-in for the file picker recorded what was written, because the
    real picker needs a person.
- **The image view in Chrome.** View > Image view ticks the budget's settings. Turning headings on
  writes `data-headings="on"`, grows the budget's 585 × 265 page to 616 × 286 so that the picture
  shows the whole sheet with its headings, and changes only the root line, the sheet's view and the
  shapes
  behind the cells. Turning the grid off removes the grid lines from the file. The menu closes
  after each setting, as after any item; opened again, it ticks both. The editor still shows the
  headings and the grid. The result passes
  `check`, `recalc` keeps it, and two Ctrl+Z give back the file byte for byte.
- **Font sizes.** A sheet holds a cell at 24 px, a two-line cell at 18 px and a cell at 10 px, each
  in its own row. `recalc` makes those rows 35, 49 and 22 px tall. It puts each first baseline
  where [the file format](file-format.md) says, and the second line at 18 px one 21 px pitch lower. `check` passes the file, and a
  second `recalc` leaves it byte-identical. Under 0.5, the same sheet's rows are 22 px, plus 15 px
  for its line break, and `upgrade` gives the 0.9 sheet byte for byte.
- **Several sheets, on the command line.** The conversions example has a view for each sheet, each
  the size of the root's frame, and the root frames the first. Each sheet is drawn in an
  `<svg class="ss-sheet">` the size of its page, the pages stacked down the file. Every id in a
  sheet starts with its name, no id repeats, and each cell's clip is its own. Each sheet has a
  table and an inputs block of its own, named after it. `show --sheet` and `csv --sheet` print the
  sheet they name, without it they print the first, and a sheet that isn't there is named in the
  error with the sheets that are. With the page made smaller, `recalc` names an error's sheet with
  its cell, as `Weight.B3 #ERR`, and warns of each sheet larger than its page; `check` passes with
  the same warnings. A file of one sheet with a page takes the page's size, its background covers
  only what the sheet uses, it passes `check`, and a second `recalc` leaves it byte-identical.
- **Formulas that name another sheet, on the command line.** In the trip budget, Summary shows
  what `=Travel.D5`, `=Stay.D4`, `=B4 / Stay.B2` and `=MAX(Travel.D2_D4, Stay.D2_D3)` give. An
  error on Travel flows on to Summary's cells that use it, and Stay's cells stay clear of it.
  `Travel.constructor`, a name on a sheet that isn't a cell or a range, is `#REF`; `Travel` on its
  own is `#VALUE`; and a sheet that doesn't exist is `#ERR`. A loop from Stay to Summary and back is
  `#CYCLE` on both. A file whose sheets are named `Q1` and `Stay-2` recalculates and passes `check`,
  with a warning for each that no formula can name it, and why. The list of names a sheet can't
  take holds every function a formula has.
- **Several sheets, in the editor in Chrome:**
  - the conversions example opens byte for byte, with a tab for each sheet and +, and a dashed
    outline of the page from the corner of A1;
  - a click on a tab shows its sheet; typing into Weight recalculates it, Length is as it was, and
    the file changes only in Weight's cells and its table's row;
  - Sheet > Insert sheet adds Sheet1 after the sheet shown, with its view and page in the file, and
    the later views move down;
  - a double click on a tab renames it in place, and the file's view and ids follow; a name that
    doesn't start with a letter, or that another sheet has, is refused with the reason in the
    status line;
  - Move sheet right and Delete sheet work, Ctrl+Z puts a deleted sheet back, and undoing every
    change gives back the file byte for byte;
  - File > Page setup… sets every sheet's page, its width in px and its height in rows, 8 rows
    giving 176 px, and a file of several sheets can't fit to content;
  - Page setup… > Set page to selection ends the page at the selection's bottom-right corner, 201 ×
    67 px for A1:B3, and keeps a page's limits, 101 × 50 px for A1 alone, saying why;
  - Export CSV exports the sheet shown as `units-Weight.csv` for `units.sheet.svg`;
  - with no page set, Page setup… shows the size of the picture, 585 px and 12 rows for the budget;
  - inserting a sheet into a file of one with no page turns it into a file of two on default
    pages, 801 × 440, which the new sheet's 10 columns and 20 rows fill, and which passes `check`; deleting it, then Page setup… > Fit to content, gives back the file byte for
    byte; renaming the only sheet writes it in the multi-sheet form, with its view.
- **Tabs that don't all fit, in the editor in Chrome, Firefox and WebKit.** The conversions example's
  three tabs fit, with no page buttons. Sheets inserted with + then show the page buttons once the
  tabs don't fit, at about ten, since a new sheet gives the file the default page, 801 px wide; the
  inserts go on until the strip is more than two steps short. After each insert the new sheet's tab
  and + are in view. ▸ moves the tabs on by half the strip's width each time, to the end, where it
  is off and Temperature's tab is in view; ◂ moves them back by half, to the start, where it is off
  and Length's tab is in view; + stays in view throughout. In Chrome also:
  - paged to the start, the tab of the sheet shown stays out of view as the sheet is edited, and a
    sheet then inserted at the end has its tab scrolled into view;
  - a sideways wheel over the tabs moves them by its distance, and an upright one doesn't;
  - + leaves the keyboard with the grid, so Ctrl+Z undoes the inserts and the edit, giving back the
    file byte for byte, and the page buttons hide;
  - the row of tabs that fit is identical, pixel for pixel, under 0.17 and now, in its first 480 px,
    as wide as the editor was under 0.17.
- **Boxes taller than their room, in the editor in Chrome, Firefox and WebKit,** in a window 900 ×
  260. WebKit draws a box that scrolls inside a `<foreignObject>` in the wrong place, or not at all,
  so neither of these boxes scrolls:
  - the pantry with Tins changed by hand opens with its dialog drawn from its box's top edge, 48 px
    down, a light pixel just inside it and a shaded one just above; the box runs on below the
    window, and the window scrolls to its foot;
  - in the blank sheet, an input of 15 lines fills the expanded bar's 10 lines with text; the wheel
    moves it 3 lines on, 60 px, and Ctrl+End in the bar brings its last line into view, with text still drawn.
- **Formulas that name another sheet, in the editor in Chrome,** in the trip budget:
  - typing into Travel recalculates Summary;
  - a row inserted in Travel moves Summary's references to it, `Travel.D5` to `Travel.D6` and
    `Travel.D2_D4` to `Travel.D2_D5`, and leaves `Stay.D2_D3` alone; deleting Travel's total row
    turns the reference to it into `Travel.REF_ERROR`, which shows `#REF`;
  - a row inserted in Summary moves Summary's own references and not those it names on Travel or
    Stay;
  - `=Travel.D3` filled down gives `=Travel.D4`;
  - renaming Travel to Trips renames every reference to it; the names `Q1`, `A1_B2`, `Math`, `SUM`,
    `if` and `Q1-costs` are refused, each with its reason in the status line;
  - deleting Stay turns each reference to it into `REF_ERROR.D4` and the like, which show `#REF`,
    and undoing every change gives back the file byte for byte.
- **Charts, on the command line.** In the monthly sales example, Channels and Trend are sheets of
  their own, with their own pages and views, and each keeps its settings as lines in its chart
  block, with what the example's hand-written blocks left out filled in. `show --sheet` prints
  what a chart plots, `show --inputs` its settings, and `csv --sheet` the series as CSV. The
  stopping-distance chart plots each series against the x values in its first column, with lines
  and markers, on an axis of 0 to 160 in steps of 20, though the distances show one decimal. Both
  examples pass `check`, and a second `recalc` leaves them byte for byte. A chart block written
  by hand with only its data, and no page, gains a page and a view and the settings Insert > Chart
  would choose. A chart whose data names no sheet, or deleted cells, draws the reason in place of
  its plot and is `#REF` in the error list, and so is a formula that names a chart's cell. A chart
  of nine series draws the first eight, and `recalc` warns. A check makes sure that the chart
  image checks below found their points in the file.
- **Charts, in the editor in Chrome,** in the monthly sales example:
  - the example opens byte for byte, with a tab for each sheet and chart;
  - a chart sheet shows its chart and a form of its settings in place of the formula bar;
  - the form changes the type to line and the title, refuses an axis end that isn't a number,
    saying why, and keeps one that is;
  - typing and Delete do nothing on a chart sheet, and the Insert items for cells, and Chart, are
    off there;
  - a row inserted in Sales moves the charts' data, and renaming Sales renames it;
  - Insert > Chart makes a column chart of the selection, with one labelled series and no legend;
  - Use selection takes the selection last made on Data, and its label says which;
  - deleting the data's sheet turns the charts' data into `REF_ERROR.A1_C13` and the like, and
    each chart says why in place of its plot;
  - Ctrl+Z, on a chart sheet too, undoes every change, giving back the file byte for byte.
- **Pages per sheet, on the command line.** In the savings plan, Plan spans three pages, each with a
  view of the root's size, and Summary's view follows Plan's pages. Rows of the standard height fill
  page 1 exactly. A note on two lines in month 25 makes its row 37 px tall, so the last row on page
  2 grows by 7 px and the next row starts page 3; nothing grows on the last page, whose unused part
  stays transparent. When the rows fill the last page exactly, in the blank sheet and in a sheet of 40
  rows on 2 pages, the last row gives up a pixel so that the line under it shows. With the deposit raised from month 10, the note moves up, the breaks after it
  move, and page 2 ends on a row again. With 2 pages, `recalc` warns that the rows run past the
  last page, and with 5 that pages 4 and 5 are empty. A file of one sheet with `data-pages` at its
  root has a view for each page, a row of 30 lines is cut at the break and warned of, and
  `check` passes. With the headings, the letters take a row of page 1, and each later page holds 21
  rows. A chart sheet of two pages has a view for each, and its chart fills both.
- **Keep with next, on the command line.** In the grouped expenses, Food starts page 2 and the row
  above it grows to fill page 1, and Leisure and Travel, two marked rows in a run, start page 3 with
  the row after them. Without the marks the rows fall as in 0.10. When every row of a page is marked,
  or rows 5 to 20 are marked above a row of 10 lines, the mark gives way and `recalc` warns, and
  `check` passes. `data-keep` outside column A, or with another value, is dropped.
- **Keep with next, in the editor in Chrome,** in the grouped expenses: the example opens byte for
  byte with a mark beside each label row's number; Format > Keep with next row is ticked on a label
  and not on an item, marks an item, which then moves with the label, and clears a label's mark; fill
  copies a label but not its mark and leaves the mark of a row it fills; a row inserted above a
  label moves its mark, Clear formatting clears it, and Ctrl+Z gives back the file byte for byte.
- **Builders, on the command line.** The pantry keeps its builder in its file, with its four built
  sheets in sync and Notes, made by hand, with no status. `new --builder` makes a file from a builder
  that passes `check`, and a value that changes with a sheet made by hand leaves a built sheet in
  sync. A count changed by hand makes Tins diverged, with the notice on its page, and Summary,
  whose formula reads its total, carries the notice that it uses data out of sync; `check` fails,
  naming the cell, and Summary with the steps from Tins.B2; a column widened, a keep mark and a changed page each make their sheets diverged.
  A builder changed without a rebuild fails `check`, and `build` then adds, rebuilds and removes
  sheets and leaves Notes alone. Builders with a syntax error, or that throw, are refused with their
  line of the file; ones that give two results, run longer than 3 s or return what isn't a sheet are
  refused, saying why.
- **Page counts that the engine works out.** A builder that leaves a sheet's pages out, or gives
  `'fit'`, gets as many as its rows need: 45 rows of 20 to a page take 3, and 40 rows with row 20
  kept with the next take 3 too. A number is that many pages, with a warning when rows are cut off,
  and pages that are neither are refused. A page count changed by hand makes the sheet differ from
  its builder.
- **Builders, in the editor in Chrome.** The pantry with Tins changed opens byte for byte with a
  dialog listing Tins's cell and, under it, Summary, which uses that cell; Tins's tab is marked, and
  Summary's as using it; each built sheet's tab starts with the builder's
  icon and says so in its tooltip, and Notes's has neither; Keep editing, Show differences and Escape open and
  close the dialog; Rebuild Tins makes it in sync and Ctrl+Z gives the edit back; Download a copy
  asks first, Cancel saves nothing, and Save with the notice saves the file as it is. The pantry in
  sync opens with no dialog, moving a sheet leaves it in sync, a typed count marks it diverged, and
  Ctrl+Z gives back the file.
- **Builder tables, on the command line.** `lib.textWidth` gives the font's widths, regular, bold
  and monospace, of the widest line, and 1 em for a character the tables lack; `lib.wrap` breaks
  at spaces, keeps line breaks and leaves a long word whole. `widths: 'fit'` fits each column to
  its widest value, a formula's included; a column given in px keeps it; a spilled title widens
  nothing while the empty cells beside it hold it, and else the last of them grows. In the camping
  kit, `lib.table` gives the title, the note, the heads, the bands and the totals their looks and
  marks, a note that ends a table is kept with the row above, and the formulas name the right rows.
  The weekday trains' grid leaves column A's line out of the rows of the title and the note, and
  draws column B's the whole height. A fitted column widened by hand, styles changed by hand and
  the grid turned on by hand each make the built sheets differ; styles that could load a file and a
  result's unknown key are refused. `upgrade` from 0.14 rebuilds the pantry's Baking, in sync, and
  leaves Tins, diverged, as it was.
- **Pages that fit.** `page: 'fit'` makes a page as wide as the widest sheet and 17 rows tall for
  16 rows under a 25 px title; 16 rows of 22 px take exactly 16. `{ width: 'fit', rows: 6 }` fits
  the width and spreads the taller sheet over 3 pages. A fitted page wider than `maxWidth` fails
  the build, naming the sheet, and bad widths, rows and keys are refused. A sheet made by hand
  widened past the page makes the built sheets differ, and `build` fits the page to it. `upgrade`
  from 0.15 takes the builder's page when a built sheet was in sync. The camping kit's page is as
  wide as Kit and 20 rows tall.
- **Builder tables, in the editor in Chrome.** The camping kit opens byte for byte with no dialog
  and every tab built, Packing's too; Rebuild all leaves the file byte for byte, and Fit column
  width gives column C the width that `'fit'` gave it. A weight typed into Kit redraws Packing
  through Summary's formulas and marks Summary and Packing, in the file too, and Rebuild sheet
  clears them. Packing's tab shows the figure, with no formula bar.
- **Figures, on the command line.** The wash cycle is a file of one figure, with the engine line
  that every file has, its page the white background and the frame with the alt text, and it
  passes `check`. A figure is refused, naming it and what broke the rule, for a script, a
  `foreignObject`, an image, a style element, an `onload`, a link and a `url()` that leave the
  figure, an animation of `href`, an id without the figure's name, a duplicate id, a drawing that
  doesn't parse, a style with `url()`, an element of another namespace, an attribute not on the
  list, and a hyphen in an id that a timing value names. The writer puts each element on a line,
  a `<text>` and its `<tspan>`s on one, drops comments, whitespace and CDATA markup, writes
  `xlink:href` as `href`, and numbers at 2 decimals, path data and an arc's flags included.
  `check` fails a drawing edited by hand and one whose builder changed without a build, and `build`
  makes both pass; a builder that throws leaves the drawing as it was. A build that removes the
  last sheet of cells keeps the engine. `check` fails a file of figures only without the engine, a
  file of cells without it, and one whose root names 0.16. A file of figures only from 0.19 with no
  engine line passes `check`, and `upgrade` gives it the engine and the guide, which makes it the
  example byte for byte. A page
  of `'fit'` takes the largest figure's size in a file of figures only, and whole rows in one with
  cells; `maxWidth` refuses a figure, naming it; a figure larger than its page warns, and one given
  2 pages is refused. `show` prints a figure's size and alt text, and `csv` refuses one. `embeds`
  takes a figure as a stack of one page, and `--write --alt` writes its alt text, then the sentence
  for agents. `new --data`
  keeps the JSON as written, in a read-only object sheet, Data, after the sheets the builder makes,
  which the builder block names; the builder reads it as `lib.data` and can't change it,
  `build --data` replaces it, and JSON that doesn't parse is refused. The rail line, drawn from its
  read-only object sheet Data, passes `check`. `lib.num`, `lib.esc`, `lib.el` and `lib.text` write what they should.
- **Figures drawn from sheets.** The camping kit's Packing shows each value of `Summary.A3_C6` as
  Summary shows it. A range that names no sheet draws the reason, and `recalc` and `check` name
  the figure among the errors. A figure that gives both `svg` and `data`, data on a chart, no alt
  text, or a `draw` that gives two drawings is refused.
- **Out of sync through data,** on a copy of the camping kit with a hand-made sheet, Notes, and a
  hand-made chart of Summary, Weights. A value typed over `Kit.D8` marks Summary, Packing, Notes
  and Weights with `data-uses-diverged="Kit"` and the notice on each page, and Kit with only its
  own; `recalc` warns of each and `check` fails each, as `Notes.B2 uses Kit.D8 through Summary.B7
  and Summary.B3`; `build` clears them all. A changed cell that no value reads, a column widened,
  and a style and a keep mark on cells that values read mark no other page. A changed number
  format on a cell in a chart's range marks the chart. A formula that names `Kit['D' + 13]` marks
  its page when `Kit.D13` changes. `check` fails `data-uses-diverged` added or removed by hand, and
  a value typed into a hand-made sheet leaves the built sheet that reads it unmarked.
- **Figures in browsers.** In Chrome, a figure's text with its own `fill` and `font-size` shows
  them, text without them the engine's font, size and colour, and a cell's class still beats the
  base style. In librsvg, a figure's text without attributes draws as text with the engine's font,
  size and colour as attributes, pixel for pixel, and the budget's picture is the same under 0.16
  and 0.17. The paragraphs on figures through `<img>` and on an animated figure's controls, above,
  say what was checked there.
- **Object sheets, on the command line.** In the café example, Summary's formulas read the object
  sheet Cafe by its path, and `check` passes. Its object block holds the JSON as typed, among the
  sheets' blocks; its page draws the background and its sentence, broken into lines that fit the
  page, with a view; and the map gives the block's lines and no pages. `show --sheet Cafe` prints
  the JSON as the block holds it, and `csv` refuses it. In a file an agent might write, an object
  block with no page, holding the CDATA end marker, a key that looks like a cell and escaped
  quotes: a formula reads a key that looks like a cell as a key, a list shows `#VALUE`, a missing
  key nothing, and reading past it `#ERR`; the object is frozen; `recalc` gives the block a page
  after the other sheets and `data-format="json"`, and keeps the JSON as written. A key twice in
  one object is refused, naming the key, as JSON that doesn't parse is, with the parser's message:
  each formula that reads the object shows `#ERR`, and `check` fails the file. The same key in two
  objects, a value that matches a key, a string twice in a list and escaped quotes are not a key
  twice. `data-readonly="on"` stays as written. `embeds --write --alt` calls an image of an object
  sheet "a picture of the object sheet Cafe". A figure whose `data` names Cafe gets the object,
  frozen, beside a range's values, and the figure the builder adds goes before Cafe, which stays
  last; one whose data names a sheet that isn't an object sheet, or an object sheet whose JSON
  doesn't parse, draws the reason. A builder that reads an editable object sheet passes `check`
  with a validator; `build --data` refuses data that the validator refuses or that makes it throw,
  with its message, and `check` fails such data written by hand. A builder with no validator is
  refused by `build` and fails `check`, unless its data sheet is read-only. A builder that makes a
  sheet with an object sheet's name, or whose `validate` isn't a function, is refused.
- **Object sheets, in the editor in Chrome, Firefox and WebKit,** in a window 900 × 400:
  - on the café's Summary the box is hidden; a click on Cafe's tab shows the JSON as typed, in a
    box that fills the window under the bar and has the focus, and dark pixels show its text;
  - with the JSON on more lines than fit, the wheel moves the text 3 lines on, and it still shows;
  - with JSON that doesn't parse, a click on Summary's tab and Download a copy are refused, and the
    status line gives the parser's message; Escape puts the JSON back;
  - an edit takes effect when Summary's tab is clicked, and its formulas read it; Ctrl+Z there
    shows Cafe again, with its JSON as it was;
  - a key twice in one object is refused, and the status line names it;
  - Insert > Object sheet adds Object1 after Cafe, holding `{}`, with the focus in its box, and the
    file gets its block; on it, Export CSV is off, and Format says the sheet has no cells;
  - renaming Cafe to Shop renames the formulas' paths, and deleting it makes them show `#REF`;
  - a figure drawn from Cafe is drawn again when an edit to Cafe takes effect;
  - in a file whose builder reads an editable data sheet with a validator, an edit to the data
    rebuilds the sheet in sync with it; one the validator refuses is refused, with its message;
    once the built sheet is changed by hand, an edit to the data leaves it as it is, and Ctrl+Z
    shows the data again as it was; the data sheet can't be deleted, and renaming it renames what
    the builder block reads;
  - a data sheet whose builder gives no validator, and the rail line's read-only Data, are
    read-only, with the padlock on their tab, and typing changes nothing.
- **An object sheet's page in librsvg.** With Cafe made the café's first sheet, the dark pixels of
  its sentence lie in the same box in librsvg as in Chrome's static view, in two lines that fit its
  361 px page.
- **The guide for agents, on the command line.** `guide.txt` is one line, and is 0.22's guide,
  pinned in `releases.json` beside its engine. Every example holds the guide element on lines 3 to
  6, the pinned guide on line 4 and the map on line 5. In every example the map parses as it
  stands, and the lines it gives hold exactly each block's text, read as `sed -n` reads them, and
  each figure's drawing; it lists every sheet, and its pages and column heads are those that
  `--alt` worked out under 0.19. The camping kit's map is the one
  [the design](agent-guide.md#the-map) gives, and every example's data ends within its first
  16 KB. A map made out of date makes `check` fail, naming line 5, and `recalc` writes it again; so
  does a formula added to the inputs block as text, which also adds a column to the table. A file
  with no guide is refused by `recalc` and `build`, which say to run `upgrade`; `check` fails it;
  and `upgrade` puts the guide back, giving the example byte for byte. A changed guide fails
  `check`, `recalc` writes it back as it was, and `upgrade` puts the pinned guide back. `new`
  writes the guide and the map, and its sheet is Sheet1, with its view, its blocks named and its
  ids starting with its name.
- **A file with no guide, in the editor.** In Chrome it opens and recalculates, but Download a copy
  and Save as… refuse it, saying to run `upgrade`. In Firefox and WebKit, Download a copy refuses
  it.
- **The menu in WebKit.** With File's list open, the bar and the tabs above the menu's lists look,
  pixel for pixel, as they did with the menu closed, and a click at each item's place in the
  layout takes that item. With the lists positioned, as from 0.6 to 0.20, 3,703 of those pixels
  change, as WebKit draws the lists 58 px higher, and a click at File's place opens Insert.
- **The bar's room, in the editor in Chrome, Firefox and WebKit.** In a window 1280 × 500:
  - the café's Summary, of 2 columns, is as wide as the window, with no scrollbar across, and its
    formula box is more than 600 px wide; the file keeps its own width;
  - a click in the formula box and a character typed there hide the status line, and the box grows
    by at least the status line's width, with its blue border drawn at its new right edge; Escape
    ends the edit, shows the status line again, and the box is as wide as before. The character is
    there because headless Firefox, like a window that isn't active, focuses the box without a
    focus event, so the box takes over the edit at its first key;
  - the savings plan, taller than the window, is as wide as the room its scrollbar leaves, with no
    scrollbar across, and its short Summary as wide as the window again.

  In a window 420 × 600, the editor is 480 px wide and the formula box 200 px. A name refused for
  a tab, whose message is longer than the room left, keeps the formula box at 200 px, and the
  status line is cut off, with the whole message as its tooltip. The file is unchanged.
- **Clicks with the window scrolled, in the editor in Chrome, Firefox and WebKit.** The savings
  plan, 836 × 1403 px in a window 600 × 360, scrolls both ways. Each point the test clicks is found
  with the window at its top and moved by the scroll, so the test doesn't find it as the engine
  does. Scrolled 500 px down, a click on B30 selects B30, with its box drawn under the pointer, and
  a drag from B30 to C33 selects B30:C33. Scrolled 200 px across, dragging the right edge of D's
  letter 20 px to the right widens D by 20 px. Under 0.21 the same checks pass in Chrome and WebKit,
  but in Firefox the click selected B8, 22 rows higher, the drag B8:C11, and the edge didn't move.
- **`sheet.mjs embeds --alt`.** On a copy of the savings plan's page, with images of the monthly
  sales' chart and the wash cycle added, it finds the alt texts that aren't the ones it writes: the
  stack of Plan, the image of Summary, one of Plan's page 2 alone, two of the chart and two of the
  figure. `--write --alt` writes the title, the page, what the image is a picture of, how an agent
  gets the file when a fetch tool fails on it, and where it finds the guide; a figure's starts with
  its description. A second run changes nothing, and
  then `embeds` passes with and without `--alt`. A changed value leaves every alt text as it was.
  `embeds` passes every markdown document in the repository.
- **The documents' own sheets,** in `docs/sheets/`. `check` passes each at the current version, and
  in each the data ends within the first 16 KB. The engine-size table has a row for every pinned
  release, in the order of `releases.json`, and each row's bytes are those of its
  `releases/<version>.min.js`. Each image of these files in the README and in `docs/` has the alt
  text that `embeds --alt` writes.
- **The documents in `examples/markdown-embed/`.** `embeds` passes each, and `embeds --alt` the
  catering quote's, the sales review's and the packing list's, whose alt texts it wrote. The
  catering quote's file holds the formula of its serving staff, B7, on line 27 and that of its
  service charge, D10, on line 37, inside its inputs block; with its guests set to 100 it gives 5
  staff, and with 60 a total of 3,813.75, the answers that
  [trying it on an agent](agent-guide.md#trying-it-on-an-agent) gives. Neither its document nor its
  title and description gives either rule.
- **Column heads, on the command line.** The weekday trains' alt texts, written by
  `embeds --write --alt`, still pass `embeds --alt`. The map gives page 1 no row of column heads;
  page 2 row 3, the timetable's heads; and page 3, which starts the fares with heads of their own,
  none. With the marks taken out, each later page repeats row 1, as `--alt` did in 0.13. With only
  the timetable's heads marked, page 3 repeats them too. `data-heads` outside column A, or with
  another value, is dropped. A builder's `heads: true` marks its row, and a mark added by hand makes
  the sheet differ from its builder.
- **Column heads, in the editor in Chrome,** in the weekday trains: the example opens byte for byte
  with an H beside the numbers of rows 3 and 18; Format > Column heads row is ticked on row 3 and not
  on row 4, marks row 4 and clears row 3's mark; fill copies the heads but not the mark, and leaves
  the mark of a row it fills; Clear formatting clears it, and Ctrl+Z gives back the file byte for
  byte.
- **`sheet.mjs embeds`.** It passes the savings plan's page. In a document of its own it finds a
  stack with too few pages and no `<br clear="all">`, one out of order straight after text, a single
  image of page 1, one inside a line of text, and a view the file lacks, and nothing else: a later
  page alone, a sheet of one page and a stack inside a code block pass. `--write` rewrites the three
  it can, and lists the two it can't; with those gone, the document passes. A stack with text
  straight after its `<br clear="all">` gets a blank line after it.
- **Pages, in the editor in Chrome,** in the savings plan:
  - the example opens byte for byte, with a dashed outline round Plan's three pages, a dashed line
    at each break, and its rows where the picture has them;
  - File > Page setup… shows 801 px, 20 rows and 3 pages; 4 pages gives Plan a fourth view and
    moves Summary's, and Fit pages to sheet gives back the 3 pages and the file byte for byte;
  - typing 10 into Summary's B5 moves Plan's breaks, in the editor as in the file;
  - 21 rows gives every page 462 px, and the headings make the page 832 × 462;
  - a file of one sheet given 2 pages is written on pages of whole rows, with a view for each, and
    Fit to content gives it back byte for byte.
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
  - moving references to another sheet, as `Costs.B4`, for a fill, for rows inserted or deleted
    on that sheet or on the formula's own, and for a rename or a deleted sheet; `Math.LN2`, a
    property after a name that isn't a sheet's, stays as it is;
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
  35 px tall. In the conversions example, a click on a tab shows its sheet, and + inserts a sheet
  after it, with its view in the file. In the trip budget, typing into Travel recalculates
  Summary's `=Travel.D5`. Firefox writes both chart examples byte for byte as Chrome's command line
  did, and the form changes a chart's type.
- **A builder, in the sandbox,** opened in Chrome with the network on, reaches the canary neither by
  fetch, importScripts nor XHR, and sees no document.
- **The sandbox, in Chrome and Firefox,** with the network on and a canary server. The page itself
  reaches the canary. No formula does, whether by fetch, `importScripts`, XHR, WebSocket,
  EventSource or (in Chrome) setting `location`. A formula sees no `document`, no
  `RTCPeerConnection` and no `sendBeacon`. An endless loop shows `#TIMEOUT` after about 3.5 s, and
  the sheet recovers once it is removed.

**Not verified:**

1. How GitLab and other code hosts show the file.
2. Edge. Safari only as Playwright's build of WebKit on Linux in the tests, and by eye on macOS.
3. Excel itself. Only the text format Excel uses was checked.
4. The real file picker.
5. Firefox's Paste prompt. The tests turn it off with a testing preference.
6. The fill handle dragged up or to the left. Only down is tested.
7. A real desktop clipboard. The tests used each headless browser's own.
8. Ctrl+Shift+U through a Linux input method in Chrome and Edge. It was checked by hand in
   Firefox only; the tests can't run an input method.
9. A figure saved from the editor in Firefox and checked in Chrome ([open items](open-items.md), 36).
10. An animated figure's controls in Safari or WebKit, through GitHub's Raw view or in the editor.
    Only its loop through `<img>` is tested there.
11. A real trackpad's sideways swipe, or Shift and a mouse wheel, over the editor's tabs. The tests
    send a sideways wheel event, in Chrome only.
12. How a given agent uses the guide for agents and the map. The tests check what the file holds,
    not what an agent does with it. [Trying it on an agent](agent-guide.md#trying-it-on-an-agent)
    says how to try one by hand, with the catering quote. Four agents were tried that way, in
    December 2026, and three answered from the file; that section gives the results. With the alt
    text that says to download the file when a fetch tool fails on it, the agent that had failed, a
    free Claude Sonnet session, downloaded it with `curl` and answered right. That is one try.
13. How much of a file each agent's tools read, and which tools reach it. One tool's web fetch was
    tried ([a guide for agents](agent-guide.md#what-the-design-relies-on)), and the agents tried by
    hand read 3 KB, 16 KB, and lines 1 to 39; the 16 KB in the alt text comes from these and from
    the examples. A fetch tool failed on the file each time one was tried: once because of the
    rule that [a guide for agents](agent-guide.md#what-the-design-relies-on) describes, and
    otherwise for reasons that weren't found out.
