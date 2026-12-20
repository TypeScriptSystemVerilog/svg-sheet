# Examples

Each `.sheet.svg` file here is a sheet file. It shows as a picture wherever no script runs, and as
an editable spreadsheet when you open it from disk in a browser. The README's
[Examples](../README.md#examples) section shows each one and says what it is.

The table below says which of svg-sheet's main features each example uses. Use it to find an example
to start from, or one to test a change with. A blank cell means the example doesn't use that feature.

| Example | Sheets | Cells | Chart | Figure | Object | Pages | Other sheets | Builder | Keep with next | Column heads | Headings | Markdown |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| [home-office-budget](home-office-budget.sheet.svg) | 1 | ✓ | | | | | | | | | | |
| [loan-schedule](loan-schedule.sheet.svg) | 1 | ✓ | | | | | | | | | on, no grid | |
| [test-scores](test-scores.sheet.svg) | 1 | ✓ | | | | | | | | | | |
| [formula-tour](formula-tour.sheet.svg) | 1 | ✓ | | | | | | | | | on | |
| [conversions](conversions.sheet.svg) | 3 | ✓ | | | | | | | | | | |
| [trip-budget](trip-budget.sheet.svg) | 3 | ✓ | | | | | ✓ | | | | | |
| [monthly-sales](monthly-sales.sheet.svg) | 3 | ✓ | column, line | | | | | | | | | [sales-review](markdown-embed/sales-review.md) |
| [stopping-distance](stopping-distance.sheet.svg) | 2 | ✓ | scatter | | | | | | | | | |
| [savings-plan](savings-plan.sheet.svg) | 2 | ✓ | | | | Plan: 3 | ✓ | | | | | [savings-plan](markdown-embed/savings-plan.md) |
| [grouped-expenses](grouped-expenses.sheet.svg) | 1 | ✓ | | | | Expenses: 3 | | | ✓ | | | |
| [weekday-trains](weekday-trains.sheet.svg) | 1 | ✓ | | | | Trains: 3 | | | ✓ | ✓ | | |
| [pantry-stock](pantry-stock.sheet.svg) | 5 | ✓ | | | | | ✓ | ✓ | | | | |
| [camping-kit](camping-kit.sheet.svg) | 3 | ✓ | | ✓ | | Kit: 2 | ✓ | `lib.table` | ✓ | ✓ | | [packing-list](markdown-embed/packing-list.md) |
| [wash-cycle](wash-cycle.sheet.svg) | 1 | | | animated | | | | ✓ | | | | |
| [rail-line](rail-line.sheet.svg) | 2 | | | from Data | read-only | | | reads Data | | | | |
| [cafe-orders](cafe-orders.sheet.svg) | 2 | ✓ | | | ✓ | | paths | | | | | |
| [catering-quote](catering-quote.sheet.svg) | 1 | ✓ | | | | | | | | ✓ | | [catering-quote](markdown-embed/catering-quote.md) |
| [blank](blank.sheet.svg) | 1 | empty | | | | | | | | | | |

What the columns mean:

- **Sheets:** how many sheets the file holds
  ([documents with several sheets](../docs/multi-sheet-documents.md)).
- **Cells:** a sheet of cells, with inputs and formulas ([formulas](../docs/formulas.md)).
- **Chart:** a chart sheet, and its type ([chart sheets](../docs/chart-sheets.md)).
- **Figure:** a figure, which the file's builder draws ([figures](../docs/figures.md)). *Animated*
  means that it plays. *From Data* means that it is drawn from the builder's data.
- **Object:** an object sheet, which holds JSON ([object sheets](../docs/object-sheets.md)).
  *Read-only* means that the editor doesn't let you change it.
- **Pages:** a sheet that spans more than one page, and how many pages it has
  ([pages per sheet](../docs/pages-per-sheet.md)).
- **Other sheets:** formulas that name another sheet's cells, as `=Travel.D5` does. *Paths* means
  formulas that read an object sheet's JSON by its path, as `=Cafe.orders.length` does
  ([formulas](../docs/formulas.md)).
- **Builder:** a script in the file that makes some of its sheets ([builders](../docs/builders.md)).
  `lib.table` makes a table row by row ([builder tables](../docs/builder-tables.md)). *Reads Data*
  means that it reads its data from the object sheet Data.
- **Keep with next:** rows marked to stay on the same page as the row below them
  ([keep with next](../docs/keep-with-next.md)).
- **Column heads:** a row marked as a table's column heads ([column heads](../docs/column-heads.md)).
- **Headings:** the picture shows the row numbers and column letters. *No grid* means that it shows
  no grid lines between the cells ([the image view](../docs/editing.md#copy-and-paste-undo-the-image-view-and-saving)).
- **Markdown:** a document in [markdown-embed/](markdown-embed/README.md) that embeds the example's
  pictures.

## Tests

`test.mjs` checks every example: `recalc` leaves each one exactly as it is, byte for byte, and
`check` passes it. Many checks also open an example to test a feature it shows.
[What was verified](../docs/verification.md) says what each check shows.

## Changing an example

The files are generated. Don't edit a file's static values, its table or its engine line by hand.
[AGENTS.md](../AGENTS.md#examples) says how to change an example's inputs or its builder, and then
bring it up to date with `sheet.mjs`.
