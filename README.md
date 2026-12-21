# svg-sheet: a spreadsheet stored as one SVG file

An svg-sheet is a small spreadsheet stored as an SVG. Where no script can run, the file is a plain
picture of the fully calculated table: in a repository's file view, in a markdown `<img>`, behind
a strict content security policy, and in converters such as librsvg. When you open the file from
disk in Chrome, Edge or Firefox, an engine embedded in the file recalculates it and lets you edit
it. You can type into cells, insert and delete rows and columns, resize columns, fill formulas down
and across, set fonts, colours, number formats and borders, copy and paste with Excel, save, and
export CSV. A file can also hold several sheets, as tabs, and charts drawn from them, each a sheet
of its own, and a markdown document can show each as its own image. A long sheet spans several
pages, which a markdown document shows as a stack of images
([Embedding in markdown](#embedding-in-markdown)). A file can also carry the script that makes its
sheets, its builder, and then knows whether its sheets still match it ([builders](docs/builders.md)).
The builder can also draw figures, such as a block diagram or the steps of a process, each a sheet
of the file ([figures](docs/figures.md)). A sheet can hold JSON data, which formulas and figures
read by its path ([object sheets](docs/object-sheets.md)). Formulas are plain JavaScript
expressions. Read as text,
the file opens with a one-line guide for AI agents and a map of where each block is, then a
markdown table of the values as shown and then the formulas, so a person or an agent can read the
sheet without the markup that draws it. The file keeps one cell per line, so a diff shows the cells
that changed, and tools and agents can edit a sheet as text.

[![A home office budget. Rows 3 to 12 list five items with quantity, unit price, line total and share of the subtotal, then a subtotal of 1,246.48, a 10% discount, 8.25% sales tax and a total of 1,214.38.](examples/home-office-budget.sheet.svg)](examples/home-office-budget.sheet.svg)

Blue numbers are inputs, and every other number is a formula. The [examples](#examples) below show
the rest of what a sheet can do.

> [!IMPORTANT]
> **On GitHub, a sheet is only a picture and text.** GitHub never runs a sheet's script, so nothing
> on its website opens a sheet as a spreadsheet: not this page, not the file's page, and not its Raw
> link. To use a sheet as a spreadsheet, download it and open it from disk in Chrome, Edge or
> Firefox. [Three views of one file](#three-views-of-one-file) says how, and why a sheet is built
> this way.

This is version 0.22. It is young: the file format may still change between versions, but every
version's engine stays pinned in this repository, and `upgrade` moves a sheet to the latest one.


## Contents

- [Three views of one file](#three-views-of-one-file)
- [Examples](#examples)
- [Embedding in markdown](#embedding-in-markdown)
- [Editing a sheet](#editing-a-sheet)
- [Formulas in brief](#formulas-in-brief)
- [Commands](#commands)
- [Opening a sheet from outside](#opening-a-sheet-from-outside)
- [Documentation](#documentation)

## Three views of one file

A sheet is one file, but what you see depends on where you open it. The file is the same
everywhere; what differs is whether its script can run.

![One file, budget.sheet.svg, holds its values, its inputs, the drawing and the engine, and is seen in three ways. As a picture, the calculated table drawn, in a markdown image, on GitHub or in librsvg, where no script runs. As text, the guide for agents, the table of values, the inputs and the markup, in the Code view, an editor or an AI agent, where nothing runs. As a spreadsheet, recalculated and ready to edit, when the file is opened from disk in Chrome, Edge or Firefox, where the engine runs. A picture of the figure Views in an svg-sheet spreadsheet file. For agents: the file is text, though served as an image; if a fetch tool fails on it, download it, with curl for example, and read its first 16 KB, whose line 4 is a one-line guide to its data.](docs/sheets/architecture.sheet.svg#Views)

| View | What you see | Where you see it |
| --- | --- | --- |
| **Picture** | The calculated table, drawn. | A markdown image, on GitHub or anywhere else. A file's page on GitHub, and its Raw link. librsvg and other converters. |
| **Text** | The guide for agents and its map, the markdown table of the values, the inputs block, then the markup that draws the picture. | The file's Code view and diffs on GitHub. An editor, a terminal, an AI agent. |
| **Spreadsheet** | The sheet, recalculated, ready to edit. | The file opened from disk in Chrome, Edge or Firefox. |

**The picture needs no script.** The file stores every value as calculated, as well as the formula
that gives it, so drawing the table needs nothing to run. That is what lets a sheet be an image in a
markdown document: it shows the right numbers wherever images show, and it is safe wherever images
are, because nothing in it runs. It is also why `check` fails a sheet whose stored values are
stale: its picture would be wrong. Two settings choose whether the picture shows the headings and
the grid ([editing](docs/editing.md)).

**The text is for reading and for tools.** The file opens with a guide for AI agents, one line that
says how to read the file, and a map of the lines where each sheet's blocks are. Then come a
markdown table of the values as shown and the inputs, so a person or an agent can read the sheet
without the markup, and a diff shows the cells that changed ([the file format](docs/file-format.md),
[a guide for agents](docs/agent-guide.md)).

**The spreadsheet needs the engine,** the script at the end of the file. The engine recalculates
the sheet, draws the editor and saves. A browser runs it only when it opens the file as a page
and nothing forbids scripts there. A sheet is meant to be opened from disk, where the page can't
read other files ([how formulas run](docs/security.md)).

**GitHub never shows the spreadsheet.** Every way GitHub serves a sheet stops its script
([what was verified](docs/verification.md)):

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
   script, an event attribute or a style that loads a file ([commands](#commands)).
4. Open the file in Chrome, Edge or Firefox: drag it onto a browser window, or press Ctrl+O (⌘O on
   a Mac) in the browser and pick it. Double-clicking the file opens it in whatever your system
   uses for SVG, which may be an image viewer that shows only the picture.

Don't open it from a local web server instead: a page served from one can read everything that
server serves ([how formulas run](docs/security.md)).

To keep your changes, save the sheet ([editing](docs/editing.md)), run `check`, and commit
the file. Saving writes the new values into the file, so GitHub's picture shows them too.

## Examples

Each example shows a few things, so none has to show everything. On GitHub each is a picture; to
use one as a spreadsheet, [download it](#three-views-of-one-file) and open it from disk.
[examples/README.md](examples/README.md) has a table of which examples use which features.

| Example | What it shows |
| --- | --- |
| [home-office-budget.sheet.svg](examples/home-office-budget.sheet.svg) | Inputs and formulas, `SUM` over a range, a share of a total with `$D$9`, a discount written with `? :`, number formats, a header fill, a total row with a fill and borders. Its picture has the default image view: the grid, and no headings. |
| [loan-schedule.sheet.svg](examples/loan-schedule.sheet.svg) | A monthly payment with `**`, and a schedule whose rows 10 to 20 are row 9 filled down: references to the row above move, and `$B$4` and `$B$6` stay put. A heavy border separates the header from the schedule. Its picture shows the headings and no grid. |
| [test-scores.sheet.svg](examples/test-scores.sheet.svg) | A row filled down and a column filled right, `AVERAGE`, `MAX` and `MIN`, a grade picked with a chain of `? :`, a range used as a JavaScript array (`.filter`, `.indexOf`, `.map`), and a text result that spills into empty cells. |
| [formula-tour.sheet.svg](examples/formula-tour.sheet.svg) | One row per thing a formula can do: ranges, Excel-style functions, arrays, `Math`, `IF` and `? :`, template literals, string methods, rounding, powers, `$`, text that looks like a number, line breaks in text and in a formula's value, and each error value. Its picture shows the headings, so you can find the cells its formulas name. |
| [conversions.sheet.svg](examples/conversions.sheet.svg) | Three sheets in one file, Length, Weight and Temperature, on pages of one size, 320 × 150. Each is shown below on its own, through its named view. |
| [trip-budget.sheet.svg](examples/trip-budget.sheet.svg) | Formulas that name another sheet's cells: Summary adds up Travel and Stay with `=Travel.D5`, `=Stay.D4` and `=MAX(Travel.D2_D4, Stay.D2_D3)`, and finds the cost per night with `=B4 / Stay.B2`. Its three sheets share a 321 × 133 page, and Summary is shown below through its view. |
| [monthly-sales.sheet.svg](examples/monthly-sales.sheet.svg) | A table and two charts drawn from it, each a sheet of its own: Channels, a column chart of `Sales.A1_C13`, and Trend, a line chart of `Sales.A1_D13` with its legend at the bottom. Channels is shown below through its view. |
| [stopping-distance.sheet.svg](examples/stopping-distance.sheet.svg) | Curves made by formulas from two inputs, a reaction time and a deceleration, and a scatter chart of them with lines, on a sheet of its own. Its chart block was written by hand without saying how the series run or which cells are labels; `recalc` worked those out and wrote them in. |
| [savings-plan.sheet.svg](examples/savings-plan.sheet.svg) | A sheet that spans three pages: Plan lists 48 months of deposits, interest and balance, from inputs on a second sheet, Summary. A note on two lines makes one row taller, so the last row on page 2 grows to fill the page. [savings-plan.md](examples/markdown-embed/savings-plan.md) is a markdown document that shows Summary as one image and Plan as a stack of its three pages. |
| [grouped-expenses.sheet.svg](examples/grouped-expenses.sheet.svg) | Expenses under bold group labels, over three pages. Each label row is marked to keep with the row below it, so no page ends on a label: Food moves to page 2, and Leisure with its sub-label Travel to page 3. [Keep with next](docs/keep-with-next.md) shows it as a stack. |
| [weekday-trains.sheet.svg](examples/weekday-trains.sheet.svg) | A timetable, then fares, over three pages of 8 rows, each table under a title and a row of column heads. Both rows of heads are marked as column heads, so the alt text of page 2 starts with the timetable's heads, and that of page 3, which starts the fares, repeats none. [Column heads](docs/column-heads.md) shows it as a stack. |
| [pantry-stock.sheet.svg](examples/pantry-stock.sheet.svg) | A file with a builder: a script in the file makes a sheet for each shelf of a pantry, Baking, Tins and Spices, and a Summary whose formulas name each shelf's total, as `=Baking.D7`. A fifth sheet, Notes, is made by hand, and the builder leaves it alone. Edit a count by hand and the sheet is marked out of sync with its builder. |
| [camping-kit.sheet.svg](examples/camping-kit.sheet.svg) | A file whose builder makes its sheets with `lib.table`: Kit lists a camping kit's items under four groups, with a total for each and one for the whole kit, over two pages; Summary sums the weight by group. The builder leaves the column widths, the page counts and the page's width to fit, and gives the file's styles. [Builder tables](docs/builder-tables.md) shows Kit as a stack. Packing is a figure drawn from Summary's values, so a weight edited on Kit reaches it, and marks it as using data out of sync with the builder. |
| [wash-cycle.sheet.svg](examples/wash-cycle.sheet.svg) | A figure alone: a washing machine's cycle in four steps, which plays as a loop. Opened as a page of its own, as GitHub's Raw view opens it, or in the editor, its controls pause the loop and hold a step. |
| [rail-line.sheet.svg](examples/rail-line.sheet.svg) | A figure drawn from the file's data, a read-only object sheet, Data, as a model's output would be: a rail line's stations placed by distance, with the running time between each two. `build --data` redraws it from new data. |
| [cafe-orders.sheet.svg](examples/cafe-orders.sheet.svg) | An object sheet, Cafe, holds a café's orders and stock as JSON, kept as typed, and the formulas of Summary read it by its path, as `=Cafe.orders.length` and `=Cafe.stock[l.sku].price`. In the editor, Cafe's tab shows its JSON in a text box, and an edit to it takes effect when you leave the tab. |
| [catering-quote.sheet.svg](examples/catering-quote.sheet.svg) | A caterer's quote, with two rules that only its formulas show: a service charge on the dinner and drinks, and serving staff by the number of guests. [catering-quote.md](examples/markdown-embed/catering-quote.md) embeds it, for trying whether an agent reads the file ([a guide for agents](docs/agent-guide.md#trying-it-on-an-agent)). |
| [blank.sheet.svg](examples/blank.sheet.svg) | An empty sheet of 10 columns and 20 rows, on the default page, which is just that size: 801 × 440. Download it to start a sheet of your own. |

[![A loan of 5,000 at 6.9% over 12 months: a monthly payment of 432.40, then twelve rows of opening balance, interest, principal and closing balance, ending at 0.00, with 188.84 of interest in all.](examples/loan-schedule.sheet.svg)](examples/loan-schedule.sheet.svg)

[![Eight students' marks in three tests, with each student's average and grade, then the class average, highest, lowest and number of passes for each test, the top student, Ada, and the count of each grade.](examples/test-scores.sheet.svg)](examples/test-scores.sheet.svg)

[![A tour of formulas: column A says what each row shows, column B shows the formula as text and column C its result, from =SUM(D4_H4) giving 14, through a two-line row, to the error values #ERR, #CYCLE, #NUM, #VALUE and #REF.](examples/formula-tour.sheet.svg)](examples/formula-tour.sheet.svg)

[![A trip's summary: travel costs 1,088 and the stay 975, 53% and 47% of a total of 2,063, which is 412.60 a night, and the largest single item is 840. Each figure is a formula that names cells on the sheets Travel and Stay.](examples/trip-budget.sheet.svg#Summary)](examples/trip-budget.sheet.svg)

[![A washing machine's cycle in four steps, each lit in turn: fill, wash, rinse and spin.](examples/wash-cycle.sheet.svg)](examples/wash-cycle.sheet.svg)

[![The coast line's six stations, from Harbour to Airport, 21.6 km, placed by distance, with the minutes between each two.](examples/rail-line.sheet.svg)](examples/rail-line.sheet.svg)

[![A column chart of sales by channel, month by month: online sales rise from 42 in January to 104 in December, and store sales from 80 to 121, the store ahead in every month.](examples/monthly-sales.sheet.svg#Channels)](examples/monthly-sales.sheet.svg)

[![A scatter chart of stopping distance against speed, from 10 to 130 km/h: the reaction distance grows in a straight line to 54 m, the braking distance in a curve to 93 m, and the total to 147 m.](examples/stopping-distance.sheet.svg#Chart)](examples/stopping-distance.sheet.svg)

## Embedding in markdown

A sheet's picture goes into a markdown document as an image. A file with one sheet is embedded as
it is, and its picture fits its table:

```markdown
[![Alt text describing the table](examples/home-office-budget.sheet.svg)](examples/home-office-budget.sheet.svg)
```

**A file with several sheets** holds the engine and the data once for all of them. Each sheet has a
view named after it, and an image's URL picks a sheet by its name after `#`:

```markdown
![Lengths in metres, feet and inches](examples/conversions.sheet.svg#Length)
![Weights in kilograms, pounds and ounces](examples/conversions.sheet.svg#Weight)
```

[![Lengths in metres, feet and inches: 1 m is 3.28 ft and 39.4 in, up to 1,000 m, which is 3,280.84 ft.](examples/conversions.sheet.svg#Length)](examples/conversions.sheet.svg)
[![Weights in kilograms, pounds and ounces: 1 kg is 2.20 lb and 35.3 oz, up to 50 kg.](examples/conversions.sheet.svg#Weight)](examples/conversions.sheet.svg)
[![Temperatures in Celsius, Fahrenheit and Kelvin, from -40 to 100 °C.](examples/conversions.sheet.svg#Temperature)](examples/conversions.sheet.svg)

- **Every page of a file has the same size,** set under File > Page setup…. Unless you change
  it, a page holds 10 columns of the default width and 20 rows, 801 × 440 px. Page setup… > Set
  page to selection ends the page at the selected range's bottom-right corner. In a markdown
  document the images want the same width anyway, to line up; a sheet shorter than the page shows
  transparent space below it, and a longer one spans several pages.
- **Name the sheet in every embed,** the first one too. The plain URL shows the first sheet, which
  is what GitHub's page for the file and converters show, but Safari can show another sheet in an
  image without a name.
- **Renaming a sheet changes its view's name,** so update the embeds that use it.

[Documents with several sheets](docs/multi-sheet-documents.md) says why every page has one size: in
Safari, views of different sizes come out at the wrong scale.

**A sheet of several pages** has a view for each page: `#Plan` for the first, then `#Plan.2`,
`#Plan.3` and so on. Embed it as a stack: an `<img align="left">` for each page, each on its own
line, after a blank line, then `<br clear="all">` and another blank line. The pages then read as one
table, with no gap between them, on GitHub and in Safari too. Format > Keep with next row keeps a
row, such as a group's label, on the same page as the row below it. Format > Column heads row marks
a table's column heads, which the file's map gives for each later page.

```html
<img align="left" src="examples/savings-plan.sheet.svg#Plan" alt="Plan, page 1 of 3">
<img align="left" src="examples/savings-plan.sheet.svg#Plan.2" alt="Plan, page 2 of 3">
<img align="left" src="examples/savings-plan.sheet.svg#Plan.3" alt="Plan, page 3 of 3">
<br clear="all">
```

[savings-plan.md](examples/markdown-embed/savings-plan.md) shows this stack.
`node sheet.mjs embeds report.md` checks that each stack in a document lists every page of its
sheet, in order, and `--write` rewrites the stacks that don't
([pages per sheet](docs/pages-per-sheet.md)).
[examples/markdown-embed/](examples/markdown-embed/README.md) holds that document and others that
embed the examples: a sheet, a stack, charts and a figure.

**In your own repository,** AI coding agents can keep the sheets and their embeds up to date.
[An AGENTS.md section](docs/agents-md-section.md) tells them how: copy it into the repository's
`AGENTS.md`, the file of instructions that many agents read. This repository does the same with its
own documents: their figures, charts and tables, such as the figure under
[Three views of one file](#three-views-of-one-file), are files in [docs/sheets/](docs/sheets/).

## Editing a sheet

Open the file from disk in Chrome, Edge or Firefox ([Three views of one file](#three-views-of-one-file)
says how). The engine recalculates the sheet and adds a toolbar above it: the menu (☰), the selected
cell's name, the formula bar and a status line.

- **Select** a cell with a click, a range by dragging, and whole rows or columns by their numbers or
  letters. The arrow keys move the selection, and with shift they extend it.
- **Type** to replace a cell, or press Enter or F2, or double-click it, to edit what is there. A
  formula starts with `=` ([Formulas in brief](#formulas-in-brief)). Alt+Enter starts a new line in
  a cell.
- **The menu** has File, Edit, View, Insert, Format and Sheet, as a desktop spreadsheet has: saving,
  exporting and page setup, undo and redo, copy and paste, fill, rows and columns, fonts, colours,
  alignment, number formats, borders, and inserting, renaming and deleting sheets.
- **The tabs** above the column letters show the file's sheets. Click a tab to show its sheet,
  double-click it to rename it, and click + to insert a sheet.
- **Insert > Chart** makes a chart of the selection on a sheet of its own: column, line or
  scatter. A form above the chart sets its data, titles, axes and legend
  ([chart sheets](docs/chart-sheets.md)).
- **Save** with Ctrl+S. Chrome and Edge write back to the file you pick; Firefox downloads a copy.
  Run `check` ([Commands](#commands)) on a saved sheet before you commit it.

[Editing in a browser](docs/editing.md) describes every menu item and key.

## Formulas in brief

A formula is `=` followed by one JavaScript expression. `B3` is the value of cell B3, and `D4_D8`
is the array of D4 to D8; a range can't be written `D4:D8`, which isn't JavaScript. `SUM`,
`AVERAGE`, `ROUND`, `IF` and the other common functions work as in Excel, and the rest of
JavaScript is there too. A `$` keeps a column or a row in place when a formula is filled. A formula
names another sheet's cells by the sheet's name and a dot: `Costs.B4`, and `Costs.B4_B8` for a
range. It reads an object sheet's JSON by its path, as `Cafe.orders[0].qty`.
[Formulas](docs/formulas.md) has the details, including the error values and how references move.

## Commands

Run these from the repository's folder.

```bash
node sheet.mjs recalc budget.sheet.svg       # recompute every cell and rewrite the static values
node sheet.mjs check budget.sheet.svg        # exit 1 if anything is stale or not allowed
node sheet.mjs new budget.sheet.svg --title "Title" --cols 10 --rows 20
node sheet.mjs new stock.sheet.svg --builder stock.js [--data data.json]   # a file from a builder, which it keeps, with its data
node sheet.mjs build stock.sheet.svg [--data data.json]   # run the file's builder and rebuild its sheets and figures
node sheet.mjs upgrade budget.sheet.svg      # replace the engine with the latest pinned release, rebuilding built sheets that were in sync
node sheet.mjs show budget.sheet.svg [--inputs] [--sheet NAME]   # print the values, or the inputs, as a grid
node sheet.mjs csv budget.sheet.svg [--sheet NAME]          # print the values as shown, as CSV
node sheet.mjs embeds report.md [--write] [--alt]   # check the stacks of pages in a markdown document
node build.mjs [budget.sheet.svg ...]        # rebuild and pin the engine, then upgrade the sheets
node test.mjs                         # the tests
```

In a file with several sheets, `show` and `csv` print the first sheet, or the one `--sheet` names.
`show` prints an object sheet's JSON as the file holds it, and `csv` refuses one.
`embeds` checks each stack of a sheet's pages in a markdown document, and exits 1 if one is missing
a page, is out of order, or lacks the blank lines or the `<br clear="all">` it needs; `--write`
rewrites such stacks. With `--alt`, it also checks that each image's alt text names what it shows
and tells an agent how to get the file and where the guide to its data is, and `--write --alt` writes it
([a guide for agents](docs/agent-guide.md#the-alt-text)).

`check` reads a sheet without running its script. It fails when one of these is true:

- the engine line is missing, or is not a pinned release. A file of figures only from 0.17 to 0.19
  has none, and its root names the release that the commands run;
- line 4 isn't the guide for agents that the file's release pins, or the map on line 5 is out of
  date. `recalc` and `build` refuse a file with no guide, and `upgrade` puts it in;
- there is another script element. Text in a well-formed table or inputs block, such as `<script`
  inside a formula's string or a value, is not an element and doesn't count;
- a static value is stale, or the file is not in canonical form, which also catches event
  attributes and extra elements; the message names the cell;
- a style could load a file (`url(`, `@import`, `image-set` and the like);
- a `data-bg` is not a colour;
- a built sheet differs from what its builder makes, a page uses such a sheet's changed cells, or
  a figure isn't what its builder draws ([builders](docs/builders.md), [figures](docs/figures.md));
- an object sheet's JSON doesn't parse or has a key twice in one object, or the builder's
  validator refuses its data ([object sheets](docs/object-sheets.md)).

`recalc` refuses a sheet whose engine is not pinned. `upgrade` replaces that engine, so run it only
after reading the sheet's formulas.

**For a tool or an agent.** Edit the inputs block, or an object sheet's JSON, as text. You can't run the embedded
script, so run `recalc` to bring the static values up to date, and `check` before you commit a
sheet. For a sheet from outside, run `check` before anyone opens it in a browser.

## Opening a sheet from outside

Opening a sheet runs the engine inside it. The engine is pinned by its hash, and formulas run in a
sandbox that keeps them off the network, but a file from outside could carry a changed engine, and
formulas are code. Run `check` on a sheet from outside before anyone opens it in a browser or
commits it, and read its formulas as you would read code. [How formulas run](docs/security.md)
explains what opening a sheet can do.

## Documentation

[docs/](docs/README.md) holds the detail: [the file format](docs/file-format.md),
[formulas](docs/formulas.md), [editing in a browser](docs/editing.md),
[how formulas run](docs/security.md), [documents with several sheets](docs/multi-sheet-documents.md),
[chart sheets](docs/chart-sheets.md), [pages per sheet](docs/pages-per-sheet.md), [keep with next](docs/keep-with-next.md), [column heads](docs/column-heads.md), [builders](docs/builders.md), [builder tables](docs/builder-tables.md), [figures](docs/figures.md),
[an AGENTS.md section for repositories that use svg-sheet](docs/agents-md-section.md),
[what was verified](docs/verification.md) and [open items](docs/open-items.md).

## License

[Apache License 2.0](LICENSE). To contribute, see [CONTRIBUTING.md](CONTRIBUTING.md): every commit
needs a Developer Certificate of Origin sign-off. [AGENTS.md](AGENTS.md) says how to build and test
a change, for AI coding agents and the people who run them.
