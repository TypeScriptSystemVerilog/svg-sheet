# An AGENTS.md section for repositories that use svg-sheet

A repository whose markdown documents show tables, spreadsheets, charts or figures as svg-sheet
files can tell AI coding agents how to work with them. Many agents read a file named `AGENTS.md` at
the root of a repository for its instructions. [The section](#the-section) below is one to copy into
it. It tells an agent how to read a file, change it as text, bring it up to date, embed its sheets
in a document, and treat a file from outside.

svg-sheet's own documents are kept this way: their figures, charts and tables are files in
[`docs/sheets/`](sheets/), and [svg-sheet's AGENTS.md](../AGENTS.md#sheets-in-the-documents) says
how. Its command line is the checkout itself, so its commands start `node sheet.mjs`, not
`node tools/svg-sheet/sheet.mjs`.

## Before you copy it

- **Keep a checkout of svg-sheet in the repository,** for its command line, `sheet.mjs`. The
  section assumes it is in `tools/svg-sheet`, as a git submodule at a release's tag:

  ```bash
  git submodule add <svg-sheet's clone URL> tools/svg-sheet
  git -C tools/svg-sheet checkout v0.21
  git add tools/svg-sheet
  ```

  Whoever clones the repository then runs `git submodule update --init` to get it. If you keep the
  checkout elsewhere, change `tools/svg-sheet` in the section to that path. The command line runs
  from any folder, and takes paths from there.
- **Keep the checkout as new as your newest file.** `check` accepts only the engines that the
  checkout pins, and `upgrade` moves a file to the newest of them.
- **The command line needs Node 22 or later, and Chrome or Chromium,** wherever it runs: on the
  agent's machine and in continuous integration.
- **Keep the files' line endings as LF.** A file with CRLF line endings fails `check`, so add this
  line to the repository's `.gitattributes`, and Git won't convert them on Windows:

  ```
  *.sheet.svg text eol=lf
  ```

- **Run the checks in continuous integration,** if you have it: `check` on every file, and
  `embeds --alt` on every markdown document that embeds one, as the section's last paragraph says.

## The section

````markdown
## Tables, charts and figures (svg-sheet)

Files that end in `.sheet.svg` are svg-sheet files. Each is one SVG file that holds one or more
sheets: tables of cells, charts, figures, or JSON data. Where no script runs, as on GitHub, it shows
as a picture of them, calculated; it also holds the data and formulas that make them. Markdown
documents embed its sheets as images. svg-sheet's command line is `tools/svg-sheet/sheet.mjs`, and
needs Node 22 or later, and Chrome or Chromium. svg-sheet's documents are in
`tools/svg-sheet/docs/`.

**Reading a file.** The file is text. Line 4 is a one-line guide to its data, and line 5 is a map of
the lines each block takes. Read from line 1 to the line the map gives as `end`. Don't read the line
before the last: it is the spreadsheet's engine, a script of about 150 KB. To print a sheet:

```bash
node tools/svg-sheet/sheet.mjs show FILE [--sheet NAME]   # its values, as a grid
node tools/svg-sheet/sheet.mjs show FILE --inputs         # its inputs and formulas
node tools/svg-sheet/sheet.mjs csv FILE [--sheet NAME]    # its values, as CSV
```

**Changing a file.** Edit only these blocks, as text:

- a sheet's inputs (`ss-inputs`): a line for each cell whose input isn't the value shown, with the
  cell's name, a space and the input. A formula is `=` and a JavaScript expression, in which
  `B4_B8` is a range and `Costs.B4` is cell B4 of the sheet Costs. To set a cell to a value or a
  formula, write or change its line there; `recalc` moves a plain value into the table;
- an object sheet's JSON (`ss-object`). `data-readonly="on"` keeps only the editor from changing
  it;
- a chart's settings (`ss-chart`), one setting a line;
- the builder (`ss-builder`), a script that makes some of the file's sheets and figures.

Then bring the file up to date, and check it before you commit it. `check` says which of the other
two to run:

```bash
node tools/svg-sheet/sheet.mjs recalc FILE   # after a change to inputs, JSON or a chart's settings
node tools/svg-sheet/sheet.mjs build FILE    # after a change to the builder or the JSON it reads
node tools/svg-sheet/sheet.mjs check FILE    # exits 1 if the file is out of date or not allowed
```

Don't edit anything else by hand: not the table of values (`ss-table`), the drawing, the map on
line 5, the guide on line 4, or the engine on the line before the last. `recalc` and `build` write
them. Don't put a file through an SVG optimizer or a formatter: they remove its data or join its
lines. Keep its line endings as LF.

**New files.** `node tools/svg-sheet/sheet.mjs new FILE --title "Title" --cols 6 --rows 10` makes a
file with one empty sheet, Sheet1, and no blocks. Add an inputs block on the line after its
`<title>`, then run `recalc`, which writes the table:

```xml
<metadata class="ss-inputs" data-name="Sheet1"><![CDATA[
A1 Apples
B1 3
C1 =B1 * 2
]]></metadata>
```

For a file of several sheets, charts or figures, write a builder, a script that makes them, and run
`node tools/svg-sheet/sheet.mjs new FILE --builder make.js [--data data.json]`. The documents
`builders.md`, `builder-tables.md`, `chart-sheets.md` and `figures.md` in svg-sheet's `docs/` say
how.

**Embedding a sheet in markdown.** Embed a file with one sheet as it is, and a sheet of a file with
several by its name after `#`:

```markdown
![Budget](tables/budget.sheet.svg)
![Sales by channel](tables/sales.sheet.svg#Channels)
```

Then run the first command below. It writes each image's alt text, which says what the image shows
and how an agent reads the file, and turns an image of a sheet that spans several pages into a
stack of images, one a page. The second checks them. Don't write either by hand.

```bash
node tools/svg-sheet/sheet.mjs embeds --write --alt DOC.md
node tools/svg-sheet/sheet.mjs embeds --alt DOC.md
```

Renaming a sheet renames its view, so update the embeds that name it.

**Files from outside, and upgrades.** Opening a file in a browser runs its engine, and its formulas
are code. Run `check` on a file from outside the repository before anyone opens it or commits it,
and read its formulas as you would read code. `node tools/svg-sheet/sheet.mjs upgrade FILE` replaces
a file's engine with the newest one in `tools/svg-sheet`; run it only after reading the file's
formulas.

**People.** On GitHub, a file is only a picture. To change one in a spreadsheet, download it, open
it from disk in Chrome, Edge or Firefox, and save it from the File menu. Then run `check` on it.

**Before a pull request.** Run `check` on every file that changed, and `embeds --alt` on every
markdown document that embeds one.
````
