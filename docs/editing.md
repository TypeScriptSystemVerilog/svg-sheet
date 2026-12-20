# Editing in a browser

Open the file from disk in Chrome, Edge or Firefox. A toolbar above the grid holds the menu button
(☰), the selected cell's name, the formula bar, the button that expands it (▾) and a status line.
Below it, a tab for each of the file's sheets sits above the column letters ([Sheets](#sheets)).
Save is in the File menu.

The editor is as wide as the window at least, so the formula bar has room however few columns the
sheet has. The formula bar keeps at least 200 px. A message too long for the room left in the
status line is cut off, and pointing at it shows all of it. While the formula bar has the focus, it
takes the status line's room too, and the status line comes back when the edit ends.

**Selecting.** Click a cell to select it, and drag or shift-click to select a range. Click a column
letter or a row number to select the whole column or row, and drag or shift-click across letters or
numbers to select several. Click the corner above the row numbers to select everything. The arrow
keys move the selection, and with shift they extend it.

**Typing.** Type to replace a cell. To change a formula or value, click in the formula bar, or
press Enter or F2, or double-click the cell; each opens the cell's input for editing. Enter and Tab
save the edit and move down or right, Shift+Enter and Shift+Tab move up or left, Escape drops the
edit, and Ctrl+S saves it and then the file. An edit started in the cell shows in the formula bar
as you type, and a click on the bar carries it on there.

**Line breaks.** Alt+Enter (Option+Enter on a Mac) starts a new line in the cell, as in Excel, in
the edit box or in the formula bar. The edit box grows a line at a time as you type, and the row
grows to fit when you save the edit. The formula bar shows one line at a time, and the arrow keys
move between its lines, until you expand it.

**Expanding the formula bar.** To see every line of a cell, click ▾ at the right end of the
formula bar, or press Ctrl+Shift+U, as in Excel. The bar becomes as tall as the input with the
most lines in the sheet: at least 3 lines and at most 10. Past 10, the wheel moves through the
input, and so does the caret as you type or move it. The grid moves down to
make room. The height follows the sheet, not the selected cell, so the grid stays put as the
selection moves; only an edit that changes the most lines moves it. ▴ or Ctrl+Shift+U collapses the
bar again. Either way, an edit in progress goes on. The file doesn't record the bar, so a sheet
always opens with it collapsed.

On Linux, the input method usually takes Ctrl+Shift+U to start typing a character by its Unicode
number. On the grid, the key still expands and collapses the bar. While you edit a cell, it types
a character as it does elsewhere, so use the button there.

**Column widths.** Drag the edge between two column letters to change the width of the column to
its left. If whole columns are selected and the column is one of them, they all take the new
width. Double-click the edge to fit the column to its widest line of text, counting text that is
cut off in full; Format > Fit column width does the same for the selected columns. Both measure
with the engine's text widths, from each cell's style and its class's rules in the file's styles,
so they give the same width on every machine, the width a builder's `widths: 'fit'` gives
([builder tables](builder-tables.md)). The widths leave out kerning, so a column can come out a
pixel or two wider than its text needs.
Row heights follow the values ([the file format](file-format.md)); they can't be set by hand.

**Fill.** Fill copies cells, with their styles, and moves the references in their formulas
([formulas](formulas.md)):

- **Fill down** (Ctrl+D) copies the top row of the selection into the rows below it. With one row
  selected, it copies the row above into it.
- **Fill right** (Ctrl+R) does the same with the left column.
- **The fill handle,** the small square at the selection's bottom-right corner, copies the
  selection over the cells you drag it across, down, up, left or right, repeating it as often as
  it fits.

Fill copies; it doesn't continue a series such as 1, 2, 3.

**The menu.** ☰ opens a list of menus: File, Edit, View, Insert, Format and Sheet. Pointing at one, or
clicking it, opens its items in a list to its right, and an item marked ▸ opens another list to
the right of that one. An item acts on the selection, then closes the menu. The arrow keys move
through the lists: up and down within one, right into an item's list and left back out of it.
Enter runs the item, and Escape closes the menu.

While the menu is open, a click anywhere outside its lists only closes it, as in a desktop
program: it doesn't select a cell, so a click that misses an item never changes the selection. A
click or double click inside a list never reaches the sheet under it either; a quick double click
on a border edge counts as two clicks on the edge.

| Menu | Items |
| --- | --- |
| File | Save (Ctrl+S), Save as…, Download a copy, Export CSV, Page setup… ([Sheets](#sheets)), Builder ▸ ([Builders](#builders)). |
| Edit | Undo (Ctrl+Z), Redo (Ctrl+Y), Cut (Ctrl+X), Copy (Ctrl+C), Paste (Ctrl+V), Fill ▸ Down (Ctrl+D) or Right (Ctrl+R), Clear contents (Delete), Delete rows, Delete columns. |
| View | Expand formula bar (Ctrl+Shift+U), and Image view ▸ Show cell row/column headings and Show cell grid (below). |
| Insert | Rows above, Rows below, Columns left, Columns right, Chart ([Charts](#charts)), Object sheet ([Object sheets](#object-sheets)). |
| Format | Bold (Ctrl+B) and Italic (Ctrl+I), which toggle; Font size ▸, from 9 to 36 px; Text colour ▸, from seven swatches with black first, Automatic or a colour picker; Fill colour ▸, from twelve swatches in two rows (nine soft colours, white, and yellow and green for highlighting), No fill or a colour picker; Alignment ▸ General, Left, Centre or Right; Number ▸ the number formats; Borders ▸ (below); Fit column width; Keep with next row; Column heads row; Clear formatting (Ctrl+\\). |
| Sheet | Insert sheet, Rename sheet…, Delete sheet, Move sheet left, Move sheet right ([Sheets](#sheets)). |

- **Inserting or deleting** acts on as many rows or columns as are selected, and moves the
  references in every formula to match, including those on other sheets that name this one, as
  `Costs.B4`.
- **A tick** marks Bold or Italic when every selected cell has it, and the selected cell's font
  size, alignment and number format. Each item shows its key, if it has one.
- **A font size** above 13 px makes the row taller ([the file format](file-format.md)). **General**
  alignment puts numbers on the right and text on the left.
- **Clear formatting** takes off a cell's class, style, number format, alignment, fill and
  borders, and a row's marks to keep it with the next and as column heads, and leaves its input.
- **Keep with next row** marks each row of the selection to stay on the same page as the row below
  it, or clears the mark when every row of the selection has it, and is ticked then. A marked row
  has a small mark beside its number, which the picture doesn't show. At a page break a marked row
  moves to the next page with the row below it ([keep with next](keep-with-next.md)). Fill doesn't
  copy the mark, and inserting or deleting rows moves it with its row.
- **Column heads row** marks each row of the selection as a table's column heads, or clears the
  mark when every row of the selection has it, and is ticked then. A marked row has a small H
  beside its number, which the picture doesn't show. The file's map gives a marked row for each
  later page, as the row of column heads it repeats ([column heads](column-heads.md)). Fill doesn't
  copy the mark, and inserting or deleting rows moves it with its row.
- **On a Mac,** the keys use ⌘ in place of Ctrl, and Redo is ⇧⌘Z. Ctrl+Shift+Z is Redo too.

**Borders.** Format > Borders draws the selection as 2 × 2 cells, and each of the six lines of
that grid sets one edge of the selection: the top, bottom, left and right of its outline, the
lines between its rows, and the lines between its columns. A border is regular, 1 px wide, or
heavy, 2 px wide. A heavy border usually goes on one side of a selection, as a separator, such as
the line under the loan schedule's header.

- **Each click** moves an edge on from off to regular, then to heavy, then back to off. An edge
  that is only partly drawn, or drawn at both weights, goes to regular.
- **A line in the grid** is thin and dashed when its edge is off, solid when it is regular, thick
  when it is heavy, and grey and dashed when it is partly drawn.
- **One row** has no lines between rows, so that line of the grid is pale and does nothing. So
  does the line between columns for one column, and both for one cell.
- **All and None** are a radio pair. All makes every edge regular, and None takes every edge off.
  Each shows ticked when every edge is as it would make it.
- **The list stays open,** so you can set several edges in turn. Ctrl+Z works while it is open.

An edge is one line, whichever cell draws it: a cell's top border is the same line as the bottom
border of the cell above it. So the grid shows the edge above the selection as the cells above
draw it, and setting that edge sets their bottom border too, if they have one: turning it off
takes it off, and making it heavy makes theirs heavy. A border that is set goes to the cells in
the selection; a line between selected cells goes to the cells on both sides of it.

## Sheets

A file can hold several sheets. Each has a tab above the column letters, and the sheet shown is the
one its tab marks. Each sheet has its own cells, columns and rows. A formula can name another
sheet's cells, as `Costs.B4` ([formulas](formulas.md)), so the sheets are calculated
together.

- **A click on a tab** shows that sheet. Each sheet keeps its selection while another is shown.
- **When the tabs don't all fit** in their row, ◂ and ▸ show before them, and each moves the tabs by
  half the width they have. A sideways swipe, or Shift and the mouse wheel, moves them too. + stays
  in view after the tabs, and the tab of a sheet newly shown, or just inserted, is scrolled into
  view. Moving the tabs leaves the sheet shown as it is.
- **+ or Sheet > Insert sheet** adds a sheet after the one shown, named Sheet1, Sheet2 and so on,
  and shows it. The new sheet has 10 columns of the default width and 20 rows, which fill the
  default page, 801 × 440 px. A file's second sheet gives it the default page if it had none.
- **A double click on a tab, or Sheet > Rename sheet…,** turns the tab into a box for its name.
  Enter keeps the new name and Escape drops it. A name is a letter, then up to 30 letters, digits
  or `_`, that means nothing else in a formula: not a cell such as `Q1`, a function such as `SUM`,
  or a JavaScript word such as `Math` ([formulas](formulas.md)). No two sheets share
  one, and the status line says why a name is refused. Every formula that names the sheet follows
  the new name, as `Costs.B4` becomes `Budget.B4`. The name is also the sheet's view in an image's
  URL, as in `report.sheet.svg#Costs`, so renaming a sheet means updating the embeds that use it.
- **Sheet > Delete sheet** deletes the sheet shown, and shows the next. A file keeps at least one.
  A formula on another sheet that named it gets `REF_ERROR` in its name's place, as in
  `REF_ERROR.B4`, so it shows `#REF`.
- **Sheet > Move sheet left and right** move the sheet shown among the tabs, which is also the order
  of the sheets in the file.

Ctrl+Z undoes each of these.

**Pages.** Every page of a file has the same size, and a sheet spans one page or several
([the file format](file-format.md#pages), [pages per sheet](pages-per-sheet.md)). Each page is
what one picture of the sheet shows. A dashed outline marks the sheet's pages, and a dashed line
each break between two of them.

- **File > Page setup…** sets the page's width in px, from 100 to 4000, and its height in rows of
  the standard height, 22 px, from 3 to 181, so that such rows fill each page exactly. It also sets
  how many pages the sheet shown spans, from 1 to 999. Apply or Enter sets them. A height that
  isn't a whole number of rows, such as 441 px in a file from before 0.10, is kept until the rows
  are changed, or until a sheet spans several pages.
- **At a break,** the last row of a page grows to fill it when the next row doesn't fit, and the
  editor draws it as the picture does. An edit above a break can move the breaks after it.
- **Page setup… > Fit pages to sheet** gives the sheet shown as many pages as its rows need.
- **Page setup… > Set page to selection** sizes the page to end at the selection's bottom-right
  corner. A page always starts where the picture does, at A1 or at the headings, so select from A1
  to the last cell the picture should show. When a sheet spans several pages, the height is rounded
  down to whole rows.
- **A file of one sheet** can instead fit its picture to the sheet, as it does by default: Page
  setup… > Fit to content, which also takes it back to one page. Its fields then show the picture's
  size.

## Charts

A chart is a sheet of its own, with a tab and a view, whose chart is drawn from a range on another
sheet ([chart sheets](chart-sheets.md)).

- **Insert > Chart** makes a column chart of the selection, on a sheet after the one shown, named
  Chart1, Chart2 and so on, and shows it. Select the data with its row and column labels first.
  The editor works out whether the series run down the columns or across the rows, which of the
  first row and column are labels, and whether a legend shows, as Excel does, and the form can
  change each. A file's first chart gives it the default page if it had none.
- **A chart sheet shows its chart, and a form above it,** in place of the grid and the formula bar.
  The form sets the type (column, line or scatter), the data, as `Data.A1_C13`, whether the series
  are in columns or rows, which of the first row and column are labels, the title, the two axis
  titles, where each axis starts and ends, and the legend. A scatter chart's form also has its x
  axis's ends and Lines, which joins each series' points. A text field takes its value on Enter or
  when you leave it, and Escape puts back what it had. Each change redraws the chart, and Ctrl+Z
  undoes it.
- **Use selection** sets the data to the selection you last made on a sheet of cells, and its
  label says which, as Use `Data.A1_C13`. Select the data on its sheet, click the chart's tab and
  press the button.
- **The chart's data follows its sheet:** rows or columns inserted or deleted there move it, and a
  rename renames it. Deleting the data's sheet leaves the chart showing why it has nothing to
  plot.
- **On a chart sheet, the items for cells are off:** Cut, Copy, Paste, Fill, Clear contents,
  Delete rows and columns, the Insert items and the Format list. Keys that act on cells do nothing
  there; Ctrl+Z and Ctrl+Y still work. Export CSV exports what the chart plots, a column for each
  series.

## Builders

A file may hold a builder, the script that makes some of its sheets ([builders](builders.md)). The
editor runs it once, when the file opens, and from then on knows which built sheets still match it.

- **A built sheet's tab** starts with a small screwdriver and wrench, and its tooltip says that
  the builder makes it. A sheet made by hand has neither.
- **A built sheet stays editable.** Once it differs from what the builder makes, its tab and icon
  turn red and are marked ≠, and each page of its picture carries a notice when the file is saved.
- **When the file opens** with sheets that differ, a dialog lists each one and the cells that
  differ, with what the builder makes and what the sheet holds. Keep editing closes it. Rebuild
  makes a sheet what the builder makes again, and Rebuild all does so for every built sheet.
  Escape closes the dialog too. A dialog taller than the window runs on below it, and the window
  scrolls to the rest.
- **Save, Save as… and Download a copy** ask first when a sheet differs. Save with the notice saves
  the file as it is, and Cancel saves nothing. Change the builder to make what the sheets hold, then
  run `build` ([the command line](../README.md#commands)).
- **File > Builder** has Rebuild sheet, Rebuild all and Show differences, which opens the dialog.
  They are off in a file with no builder. Ctrl+Z undoes a rebuild.
- **A sheet whose values use a diverged sheet's changed cells**, through its formulas, a chart's data
  or a figure's, has its tab marked ≠ in amber, and the dialog lists it under that diverged sheet,
  with the first of its values that does and the steps between them
  ([out of sync through data](figures.md#out-of-sync-through-data)). Each page of its picture then
  carries a notice of its own. Rebuilding the diverged sheet clears them.
- **The editor doesn't edit the builder.** It is code, and is changed in a text editor, where it
  sits in its block. If the builder fails, the status line says why, and the sheets keep the status
  they were saved with.
- **The builder's data** is an object sheet ([object sheets](#object-sheets)). When it isn't
  read-only, an edit to it is checked by the builder's validator, then by the builder itself, when
  you leave its tab, and then rebuilds each built sheet that matched the builder. A sheet that
  differed keeps its cells. Until the edit passes, the tab can't be left, and the status line says
  why. The data sheet can't be deleted, and when the builder gives no validator, it is shown
  read-only ([the builder's data](builders.md#the-builders-data)).

## Figures

A figure is a sheet that the builder draws ([figures](figures.md)). The editor shows it, and has no
tools to draw one.

- **A figure's tab** starts with the builder's screwdriver and wrench, as a built sheet's does, and
  its tooltip says that the builder draws it. The tab shows the figure where a sheet shows its grid.
- **A figure drawn from sheets is drawn again** each time a value in its ranges changes, as a chart
  is. One drawn by the builder alone changes only when the builder does.
- **The items for cells are off,** as on a chart sheet, and so are Export CSV and Rename sheet: a
  figure's name is the builder's, and its ids start with it. Delete sheet removes a figure, and the
  builder's next build puts it back. File > Builder rebuilds a figure as it rebuilds a sheet.
- **A file of figures only** opens in the editor as any file does, with a tab for each figure
  ([files of figures only](figures.md#files-of-figures-only)). A figure's step controls work in the
  editor's view too.

## Object sheets

An object sheet holds JSON data, which the file's formulas and figures read by its path, as
`Cafe.orders[0].qty` ([object sheets](object-sheets.md)).

- **Its tab shows the JSON in a text box,** where a sheet shows its grid, as it was typed. The box
  doesn't scroll: the wheel and the cursor move what doesn't fit.
- **An edit takes effect when you leave the tab:** when you show another sheet, undo or redo,
  insert a sheet, or save. Every formula is then calculated again, and each figure drawn from the
  object is drawn again. Ctrl+Z on another sheet undoes the edit and shows the object sheet again.
- **The tab can't be left while its text isn't valid JSON,** or has a key twice in one object.
  Showing another sheet and saving are refused, and the status line says why, with the browser's
  message for JSON that doesn't parse. Escape puts the text back as it last took effect.
- **Insert > Object sheet** adds one after the sheet shown, named Object1, Object2 and so on,
  holding `{}`, and puts the cursor in its box. It is renamed, moved and deleted as any sheet is,
  and renaming it renames the paths that read it, as `Cafe.name` becomes `Shop.name`.
- **A read-only object sheet,** marked `data-readonly="on"` in the file, shows its JSON, which can
  be selected and copied but not typed over. Its tab starts with a padlock, and its tooltip says
  that it is read-only.
- **The items for cells are off,** as on a chart sheet, and so are Insert > Chart and Export CSV.
  An object sheet is one page.

## Copy and paste, undo, the image view and saving

**Copy and paste.** Copy puts the selection's values on the clipboard as tab-separated text, which
is what Excel puts there, so a formula is copied as its value; use Fill to copy formulas. Paste reads tab-separated text into the sheet from the selected cell
onwards, grows the sheet if needed, and selects what it pasted. Values such as `1,234.5` and `12.5%`
become numbers again. The keys always work. Edit > Paste uses the browser's Clipboard API, so
the browser may ask you first; Firefox shows a small Paste button to click.

**Undo** keeps the last 100 changes. **Redo** makes the changes undone again, until the next change.

**Image view.** Two settings under View > Image view decide how the saved file looks where no script runs: in
a document, through `<img>`, or in a converter ([the file format](file-format.md)).

- **Show cell row/column headings** shows the column letters and row numbers. It is off in a new
  sheet. On a file with a page, it grows the page by the heading bands, 31 px across and 21 px
  down, so that the picture shows the same cells; turning it off shrinks the page again. When a
  sheet spans several pages, the page grows by a whole row, 22 px, and the letters take that row
  of the first page.
- **Show cell grid** shows the lines between cells. It is on in a new sheet.

While you edit, the headings and the grid always show, because selecting and resizing need them.
The settings are saved in the file, and Ctrl+Z undoes a change to them.

**Saving.** A page opened from disk can't write its own file, so every save goes through the
browser:

- **Save** (Ctrl+S), in Chrome and Edge, asks where to save the first time, using the File System
  Access API. After that, it writes to the same file without asking. Pick the file you opened to
  save in place. In Firefox, which has no File System Access API, Save downloads a copy.
- **Save as…** (Chrome and Edge) asks where to save again.
- **Download a copy** downloads the updated sheet under its own name.
- **Export CSV** downloads the values of the sheet shown, as shown, with standard CSV quoting. It
  names the file after the sheet's: `budget.sheet.svg` gives `budget.csv`, and the sheet Costs of
  `report.sheet.svg` gives `report-Costs.csv`. A file of one sheet named Sheet1 is named after the
  file alone.
- **A file with no guide for agents** on its line 4 opens, and can be edited, but Save, Save as…
  and Download a copy refuse it, with the notice "not saved: the file has no guide for agents; run
  node sheet.mjs upgrade on it". The engine writes the guide back as the file had it, and doesn't
  carry it, so `upgrade` puts it in ([the guide for agents](file-format.md#the-guide-for-agents)).

Run `check` ([commands](../README.md#commands)) on a saved sheet before you commit it.
