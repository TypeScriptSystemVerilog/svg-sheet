# Figures

Status: built in engine 0.17. The examples are
[wash-cycle.sheet.svg](../examples/wash-cycle.sheet.svg),
[rail-line.sheet.svg](../examples/rail-line.sheet.svg) and the Packing figure of
[camping-kit.sheet.svg](../examples/camping-kit.sheet.svg). It builds on [builders](builders.md),
[builder tables](builder-tables.md) and [chart sheets](chart-sheets.md).

## Goal

Documents hold figures as well as tables and charts: block diagrams, sequences, timing diagrams,
layouts, the steps of a process. Many of them are drawn by a program, often one an agent wrote,
which writes the figure's SVG. Today that program lives in a file of its own beside the figure,
often in another language, and keeping the two in step is up to whoever runs it, as it was for
tables before [builders](builders.md).

With this design, a figure is a sheet of a `.sheet.svg` file, as a chart is, and the file's builder
draws it. A figure has no cells and no settings: the builder writes its drawing, and nothing else
changes it. The editor shows a figure but has no tools to draw one.

A figure then gets what a builder already gives a table:

- its program is kept in the file and runs in the formula sandbox, and `check` fails a figure that
  no longer matches its program;
- `build`, `upgrade` and pinned engines work on it as on any sheet;
- it has a view, so a markdown document embeds it on its own, as `report.sheet.svg#Flow`, and
  `embeds` checks the embed;
- it takes part in pages that fit, and its builder has the engine's text widths, so boxes are sized
  to their labels the same way on every machine.

A figure is often a picture of data that a sheet of the file holds. So a figure may be drawn from
the values of ranges on the file's sheets, as a chart is, and its status follows that data. When a
person edits a built sheet by hand, every page whose values use the changed cells says so: sheets
and charts whose formulas or data read another sheet, as well as figures
([out of sync through data](#out-of-sync-through-data)).

A file whose sheets are all figures carries the engine, as every file does from 0.20, so it opens
in the editor with its tabs ([files of figures only](#files-of-figures-only)). A figure drawn by
hand in a drawing tool stays a plain SVG: this design is for figures that a program draws.

## A figure sheet

- **The builder returns a figure in place of cells.** This builder draws a wash cycle as four
  boxes:

  ```js
  const steps = ['Fill', 'Wash', 'Rinse', 'Spin'];
  const parts = steps.map((s, i) =>
    lib.el('rect', { x: 10 + i * 130, y: 20, width: 110, height: 40, rx: 6, class: 'box' }) +
    lib.text(65 + i * 130, 45, s, { 'text-anchor': 'middle' }));
  return {
    page: 'fit',
    styles: '.box{fill:#ddebf7;stroke:#1f2328}',
    sheets: [{ name: 'Cycle', figure: {
      width: 520, height: 80,
      alt: 'A wash cycle in four steps: fill, wash, rinse and spin.',
      svg: parts.join('\n'),
    } }],
  };
  ```

- **`width` and `height`** are the figure's size in px, each from 20 to 4000. The builder works out
  its own layout, so it knows the size, and the engine doesn't measure the drawing.
- **`alt`** says what the figure shows, in a sentence or a few. A figure must have one, since
  nothing else describes it: a table's alt text comes from its cells, but a drawing has none.
- **`svg`** is the drawing of a figure drawn from the builder's own data, as this one is: SVG
  elements as text, in the figure's own coordinates, with (0, 0) at its top left. This is what a
  figure program writes today between its `<svg>` tags, so such a program moves into a builder
  with few changes. The engine checks the drawing
  ([what a figure may hold](#what-a-figure-may-hold)) and writes it in its own form
  ([in the file](#in-the-file)). A figure drawn from the values of the file's sheets gives `data`
  and `draw` in place of `svg` ([figures drawn from sheets](#figures-drawn-from-sheets)).
- **A figure is drawn at its page's top left,** on a white background of its own size, as a chart
  is, and the rest of the page is transparent. Whatever the drawing puts outside its size is cut
  off.
- **Its name follows the rule for every sheet's name.** A formula that names a figure's cell, as
  `Cycle.B4`, gets `#REF`, as it does for a chart.
- **Nothing but its builder draws a figure,** so a figure has no `data-built` status and never
  diverges. The engine draws it again each time it writes the file, on `recalc`, Save and `build`,
  since it runs the builder then anyway. When the builder fails, the engine keeps the drawing it
  read, and `recalc` and `check` report the error, as they do now. `check` fails a file whose stored
  drawing isn't what its builder draws, as it fails a stale value, and says to run `build`. A
  figure drawn from sheets can still use a diverged sheet's data, and then says so
  ([out of sync through data](#out-of-sync-through-data)).
- **Building** adds, replaces and removes figures as it does built sheets.

## Figures drawn from sheets

A figure often shows what a sheet of the file holds, such as a table's totals. Such a figure is
drawn from the sheet's values, after the formulas, so that it shows what the sheet shows, and an
edit to the sheet reaches it. In the camping kit, this figure draws the kit's weight by group
from the Summary sheet, whose formulas read the Kit sheet:

```js
const packing = { name: 'Packing', figure: {
  width: 320, height: 110,
  alt: 'The weight of the kit by group: a bar for each group, as long as its share of the whole kit.',
  data: 'Summary.A3_C6',
  draw: ([groups]) => {
    const most = Math.max(...groups.values.map(row => row[2]));
    return groups.values.map(([name, grams, share], i) => {
      const y = 12 + i * 24, w = Math.max(1, share / most * 140);
      return lib.text(4, y + 14, name) + lib.el('rect', { x: 84, y: y + 2, width: w, height: 16, rx: 2, class: 'ss-s' + (i + 1) }) +
        lib.text(90 + w, y + 14, groups.shown[i][1] + ' g, ' + groups.shown[i][2], { class: 'grams' });
    }).join('\n');
  },
} };
```

- **`data`** is a range on a sheet of the file, or a list of them, written as in a formula, such as
  `Summary.A3_C6`. It may name any sheet of cells, built or made by hand, but not a chart or a
  figure. It may also name an object sheet, by its name alone, as `'Cafe'` or
  `['Cafe', 'Summary.A3_C6']` ([object sheets](object-sheets.md#figures)).
- **`draw(data)`** returns the drawing, as `svg` would give it. Its `data` holds an entry for
  each range, in order. Each entry holds the range's `values`, row by row, and the same cells as
  the sheet shows them, with their number formats, in `shown`. An empty cell's value is `null`, and
  an error's is `{ error: '#REF' }` with its code. An object sheet's entry is its object itself,
  frozen. A figure gives either `svg`, or `data` and `draw`.
- **The engine draws it after the formulas.** Each time it writes the file, it runs the builder
  again in the sandbox and calls `draw` with the ranges' values. In the editor, it does so each time
  a value in the ranges, or an object it names, changes, as it redraws a chart. `draw` runs in the same sandbox, under the
  same 3 s limit, and must give the same drawing twice, as the builder must.
- **The ranges are all that a figure reads from the sheets,** so they are exactly what it depends
  on ([out of sync through data](#out-of-sync-through-data)).
- **A range that names no sheet of cells** draws the reason in place of the drawing, as
  `#REF: no sheet is named Nope`, as a chart does, and `recalc` and `check` name the figure in
  their list of errors. So does a name alone that names no object sheet, as
  `#REF: Summary is not an object sheet`, and an object sheet whose JSON isn't valid.
- **When a figure shows what a sheet shows,** draw it from that sheet's cells, not from the data
  the builder made the sheet from. Then an edit to the sheet reaches the figure, and the figure's
  status says so. A figure drawn with `svg` doesn't change when a sheet is edited.
- **A figure drawn from sheets needs sheets of cells** in its file.

## Out of sync through data

A sheet, a chart or a figure may show values that come from other sheets: a formula reads another
sheet's cells, a chart's data is a range on another sheet, and a figure's data is ranges on the
file's sheets. Today a built sheet's status compares only its own inputs with what the builder
makes. When a person edits a built sheet by hand, that sheet diverges and its pages carry the
notice. A sheet, chart or figure that uses its values goes on showing the edited values with no
notice, though it no longer shows what the builder makes. With this design, the status follows the
data, through every sheet it passes, to every page that shows it.

- **A changed cell** is a cell of a diverged sheet whose input or number format differs from what
  the builder makes, or that one of them has and the other lacks. A number format counts, since a
  chart's labels and a figure's `shown` values use it. A changed column width, style, border or
  mark changes no value, so it reaches no other page.
- **A value uses a changed cell** when it reads that cell, or reads a value that uses it, through
  any number of steps:
  - a formula uses each cell that its calculation reads;
  - a chart uses each cell of its data range;
  - a figure uses each cell of its data ranges.
- **The worker records which cells each formula reads** as it calculates it. A formula is
  JavaScript, and can name a cell by a name it computes, as `Kit['D' + n]`, so its text doesn't
  show every cell it reads. The record does: it holds the cells that the value was calculated from,
  and no others. The engine follows the records from the changed cells to every value that uses
  them. A chart's and a figure's ranges are written out, so they need no record.
- **A page uses diverged data** when one of its values uses a changed cell of another sheet. Its
  `<svg class="ss-sheet">` then carries `data-uses-diverged`, naming those diverged sheets in the
  order of the tabs:

  ```xml
  <svg class="ss-sheet" data-name="Summary" data-rows="8" data-built="in-sync" data-uses-diverged="Kit" y="…" width="…" height="…">
  ```

  `data-built` still says only whether the sheet's own inputs match what the builder makes. A
  sheet whose inputs match but which uses diverged data doesn't show what the builder makes either,
  and `data-uses-diverged` says so.
- **Every kind of page is marked:** built sheets, charts and figures, and sheets and charts made by
  hand. A hand-made summary of a diverged table shows numbers that the builder doesn't make, as
  much as a built one does.
- **Each page of such a sheet, chart or figure carries a notice,** "Uses data out of sync with its
  builder", where a diverged sheet's pages carry theirs, so a reader of the markdown document sees
  it on every image that shows such numbers. A diverged sheet that also uses another diverged
  sheet's data carries only its own notice.
- **Data typed into a hand-made sheet is the document's own data.** A built sheet, chart or figure
  that uses it follows it and keeps its status, as now. Only a diverged sheet's changed cells mark
  other pages.
- **A built sheet deleted by hand** is a sheet that the builder makes and the file lacks, which
  `recalc` and `check` already report. A formula that named it shows `#REF`, and a figure whose
  data names it draws the reason, so neither needs a notice.
- **On the command line,** `recalc` warns of each page that uses diverged data. `check`, which
  already fails a file with a diverged sheet, names each such page with the first of its values
  that uses a changed cell and the steps between them, as
  `Notes.B2 uses Kit.D8 through Summary.B7 and Summary.B3`. `check` also fails a
  `data-uses-diverged` that is no longer true. Rebuilding the diverged sheet clears every page that
  used it.
- **In the editor,** the dialog that lists a diverged sheet's differing cells also lists, under
  each diverged sheet, the pages that use them, in the same words. Their tabs are marked too.
- **This changes [builders](builders.md#in-sync-or-diverged)** in one way: a diverged sheet's
  changed cells now mark the pages that use them. What makes a sheet diverge stays as it is.

## What a figure may hold

A figure's drawing goes into the page the editor runs in, and into the file that every reader
opens. So the engine accepts only what draws. It parses `svg` as XML in an inert document, checks
every element and attribute, and only then writes the drawing to the file or the page. It refuses a
result that breaks a rule, naming the figure and what broke it, as
`figure Cycle: <image> is not allowed`.

- **Elements.** A figure may use the shapes and text `path`, `rect`, `circle`, `ellipse`, `line`,
  `polyline`, `polygon`, `text`, `tspan` and `textPath`; the structure `g`, `defs`, `symbol`, `use`,
  `marker`, `clipPath`, `mask`, `pattern`, `linearGradient`, `radialGradient`, `stop`, `title` and
  `desc`; `filter` and every filter primitive except `feImage`; the animation elements `animate`,
  `animateTransform`, `animateMotion`, `mpath` and `set`; and `a`, which the controls of an
  animated figure need ([animated figures](#animated-figures)). Anything else is refused, among them
  `script`, `foreignObject`, `image`, `style`, `iframe`, `audio` and `video`, and any element
  outside the SVG namespace.
- **Links stay inside the figure.** An `href` or `xlink:href` names an element of the same figure,
  as `#Cycle_arrow`, and so does every `url(…)` in an attribute, as
  `marker-end="url(#Cycle_arrow)"`. A link to anything else is refused.
- **Nothing reacts to events with code.** An attribute whose name starts with `on` is refused, and
  so is an animation of `href`, `xlink:href`, `style` or such an attribute.
- **A `style` attribute** follows the rule for every style in the file: nothing that could load a
  file, so no `url(…)` at all. A figure's classes go in the file's styles, which a builder sets with
  `styles`. A figure may also use the chart colours' classes, `ss-s1` to `ss-s8`.
- **Every id starts with the figure's name and an underscore,** as `Cycle_arrow`, and is unique in
  the file, the views' ids included. Cells' ids start with their sheet's name and a dot, as
  `Costs.A1`, but SMIL names an element in a timing value by its id and a dot, as
  `begin="Cycle_hold2.begin"`, and misreads a dot or a hyphen in that id: Chrome drops such a timing
  value, even with a backslash before the hyphen, and Firefox needs the backslash. So the engine
  refuses a timing value that names an id with a hyphen or a dot, and a figure whose loop names its
  steps by ids needs a name without a hyphen. The engine gives the figure's background and frame no
  id.

## Text in a figure

- **A figure's text takes the engine's font,** at 13 px in the sheets' text colour, unless the
  figure says otherwise. `lib.textWidth` and `lib.wrap` measure that font, so a builder sizes a box
  to its label as it sizes a column to its values.
- **The figure's own attributes win.** Today the base style gives every `text` element its font,
  size and colour in a rule, and a rule beats an attribute such as `fill="#c00"` or
  `font-size="11"`, so a figure's own attributes would be ignored. In 0.17 that rule leaves out the
  text inside a figure. The figure's frame, `<svg class="ss-fig">`, gets the same font, size and
  colour from the base style, and its elements inherit them unless their own attributes say
  otherwise. This changes the base style, so `upgrade` changes every file's base style line
  ([upgrades](#upgrades-and-older-engines)).
- **How the rule leaves figures out.** Every `<text>` that the engine writes for a sheet or a chart
  is a child of an `<svg>`: a column, the row numbers, or a chart's page. So the rule is
  `svg>text`, and the frame holds the drawing in a `<g>`, so that no figure's text is a child of an
  `<svg>`. The rule has only type selectors, so a cell's class, such as `.in`, still beats it, as it
  beat 0.16's `text`. A selector such as `text:where(:not(.ss-fig text))` would say the same, but
  librsvg doesn't read `:where()` and drops the whole rule, so its pictures lose the engine's font.
  The notice on a page has a rule of its own, `.ss-drift text`.

## In the file

These would be the lines of the wash cycle, in a file of that figure alone:

```xml
<svg xmlns="http://www.w3.org/2000/svg" data-sheet="svg-sheet/0.20" data-page="520x80" width="520" height="80" viewBox="31 21 520 80">
…
<view id="Cycle" viewBox="31 21 520 80"/>
<svg class="ss-sheet" data-name="Cycle" data-figure="520x80" width="551" height="101">
<rect class="ss-bg" x="31" y="21" width="520" height="80"/>
<svg class="ss-fig" x="31" y="21" width="520" height="80">
<desc>A wash cycle in four steps: fill, wash, rinse and spin.</desc>
<g>
<rect x="10" y="20" width="110" height="40" rx="6" class="box"/>
<text x="65" y="45" text-anchor="middle">Fill</text>
…
</g>
</svg>
</svg>
```

- **A figure's page** is an `<svg class="ss-sheet">` with `data-figure`, its size, in place of
  `data-rows`, and a view, as any sheet's page is. It holds the white background, then the figure's
  frame, `<svg class="ss-fig">`, at the page's top left, the figure's size, and cutting off what
  lies outside it. The frame holds the alt text as its `<desc>`, then a `<g>` with no attributes,
  which holds the drawing ([text in a figure](#text-in-a-figure)).
- **A figure has no table and no inputs block.** Its drawing is its only record, and the reader
  takes a sheet as a figure by its `data-figure`. The map on the file's line 5 gives the lines of
  its frame, from `<svg class="ss-fig">` to its end, as `"Cycle":{"figure":[…]}`
  ([the map](agent-guide.md#the-map)).
- **The engine writes the drawing in one form,** whatever form the builder gave it:
  - each element is a line, in the builder's order, with its attributes in the builder's order;
  - a `<text>` and everything in it are one line, as a cell's text is;
  - any other element that holds elements has an opening line, a line for each element it holds,
    and a closing line;
  - whitespace between elements outside text, comments and CDATA markup are dropped, a CDATA
    section's text is kept as text, text inside a `<text>` is kept as it was, and text is escaped
    as the engine escapes a cell's text;
  - `xlink:href` is written `href`, which every browser reads;
  - every number in the attributes that place and size shapes (`x`, `y`, `x1`, `y1`, `x2`, `y2`,
    `cx`, `cy`, `r`, `rx`, `ry`, `dx`, `dy`, `width`, `height`, `d`, `points` and `transform`) is
    written with at most 2 decimals. Animation timing is kept as written.

  So a change to one part of a figure changes the lines of that part, and what the file holds is
  exactly what the engine checked. The rounding also hides the last digit of `Math.sin` and the
  like, which may differ between browsers, so a file saved from the editor in Firefox passes
  `check` in Chrome.
- **On the command line,** `show --sheet Cycle` prints the figure's size and alt text, and `csv`
  refuses a figure, as it has no values. `embeds` treats a figure as a stack of one page, and
  `embeds --alt` writes the figure's alt text, then a sentence that tells an agent how to get the
  file and where the guide to its data is ([a guide for agents](agent-guide.md#the-alt-text)).

## Pages

A file has one page size, since Safari draws every view of a file at the root's shape
([documents with several sheets](multi-sheet-documents.md#why-every-page-has-the-same-size)). A
figure is one page.

- **A builder's page of `'fit'` counts figures** as it counts sheets of cells: the page is as wide
  as the widest, and as tall as the tallest figure and the sheets' rows need. In a file of figures
  only, the page is the largest figure's width and height exactly. With sheets of cells, its height
  is in whole rows of 22 px, as now, and is at least the tallest figure's height. `maxWidth` applies
  to figures too, and its error names the figure.
- **A figure larger than its page** is cut off at the page's edge, and `recalc` and `check` warn,
  as they do of a sheet wider than its page.
- **Figures of one size share a file,** such as the steps of a sequence drawn one figure a step. A
  figure of a size of its own goes in a file of its own. A small figure on a large page shows the
  page's empty space around it, in the markdown document too. Each file carries the engine
  ([files of figures only](#files-of-figures-only)), so a file for each figure costs about 140 KB
  more than its drawing, builder and data.
- **A builder that gives a figure `pages`** other than 1 is refused.

## Files of figures only

- **A file whose sheets are all figures carries the engine,** as every file does from 0.20, with
  its licence notice. Opened from disk in a browser, it starts the editor, which shows each figure
  under its tab, so a file of several figures can be browsed by its tabs. Only the builder changes
  a figure, so the editor's items for cells are off ([editing](editing.md#figures)).
- **Opened where no script runs,** as an image or in GitHub's Raw view, it shows its first figure,
  as any SVG does.
- **Opening it from disk runs its script,** as opening any sheet does, so run `check` on a file
  from outside before you open it ([how formulas run](security.md)).
- **From 0.17 to 0.19, such a file had no engine line.** Its root's `data-sheet` named its version,
  and the command line ran that release from `releases/`. The engine came and went with the other
  sheets: a build that made a sheet of cells or a chart added it, and one that removed the last of
  them removed it. `check` still accepts such a file when its root names 0.17, 0.18 or 0.19, and
  `upgrade` gives it the engine.

## Data from outside the file

Many figures, and many tables, are drawn from the output of a model or a simulation: a program too
large, too slow or too tied to other files to live in a builder. A builder reads nothing but its
own file, so that output has to be in the file.

- **The data is an object sheet,** read-only, which the builder block names in `data-reads`
  ([the builder's data](builders.md#the-builders-data)).
- **`lib.data`** is its JSON, parsed, or `null` when the builder block names none. It is frozen, so
  the builder can't change it.
- **`build <file> --data <data.json>`** reads the JSON once, keeps it in that sheet and builds.
  `new <file> --builder <script.js> --data <data.json>` does the same for a new file. The JSON is
  kept as it was written, once the engine has checked that it parses, so a program that writes its
  output the same way each time changes only the lines whose values changed.
- **The model, and running it, stay outside.** The file records the model's output, not how to make
  it. The file's description is the place to say which program wrote the data.
- **What a builder reads** becomes its own block and its data sheet. The rest holds: no network, no
  clock, no random numbers, and the same result twice.
- **The editor shows the data sheet,** and doesn't edit it while it is read-only. A builder whose
  data a person edits gives a validator ([the builder's data](builders.md#the-builders-data)).
- **A table and a figure of the same data** are best made as a sheet, from `lib.data` with
  `lib.table`, and a figure drawn from that sheet
  ([figures drawn from sheets](#figures-drawn-from-sheets)), so that the two show the same numbers
  and a hand edit to the table reaches the figure's status.

## Animated figures

A figure may animate with SMIL, which plays inside an `<img>`, as in a markdown document on GitHub,
where no script runs.

- **`lib.stepLoop`** draws a figure as a loop of steps, each a window of seconds, with controls: a
  pause and play button, a progress bar, and the steps' names, each of which holds its step when
  clicked. Animations not tied to a step, such as dots moving along a path, keep running while a
  step is held.

  ```js
  const loop = lib.stepLoop('Cycle', [[0, 3], [3, 6], [6, 9], [9, 12]]);
  // loop.group([1], body) shows body during step 1, fading in and out with the loop;
  // loop.stepBar(['Fill', 'Wash', 'Rinse', 'Spin'], x, width, y) draws the steps' names;
  // loop.controls(x, y, trackX, trackWidth) draws the buttons and the progress bar;
  // loop.styles is the hover rules, which the builder adds to its styles.
  ```

  Its ids start with the figure's name, as every id in a figure does, so there is one loop to a
  figure.
- **The controls are links to SMIL triggers,** as `<a href="#Cycle_hold2">`, with no script and no
  SMIL click events. They respond only where the file is opened as a page of its own, such as
  GitHub's Raw view of the file or the editor, in Chrome and Firefox. Inside an `<img>` the loop
  plays and the controls do nothing.
- **A figure with controls is its file's only sheet.** Where the controls work, the file shows its
  root's frame, which is its first sheet, and a control's link replaces the fragment that would
  name a view. `recalc` and `check` warn of a figure with controls in a file of several sheets.

## In `lib`

Beside `lib.textWidth`, `lib.wrap` and `lib.table`, 0.17 adds:

- **`lib.el(name, attrs, ...children)`** writes an element, with its attributes in the order
  given, their values escaped and their numbers written as `lib.num` writes them. Each child is
  text that is already markup, such as another `lib.el`.
- **`lib.text(x, y, text, attrs)`** writes a `<text>`, escaped. A list of lines, or text with line
  breaks, becomes one `<tspan>` a line, spaced as a cell's lines are.
- **`lib.esc(s)`** escapes text for markup, and **`lib.num(v)`** writes a number with at most one
  decimal and no trailing zero: 12.0 gives `12`, and 12.25 gives `12.3`.
- **`lib.data`** and **`lib.stepLoop`**, above.

Helpers that many figures need, such as arrows or boxes with wrapped labels, are added to `lib` as
builders show the need, and versioned with the engine.

## In the editor

In a file that has sheets of cells or charts, and so the engine, a figure has a tab with the
builder's icon, and shows its drawing where a sheet shows its grid. A figure drawn from sheets is
drawn again each time a value in its ranges changes. The menu items that act on cells are off, as
they are on a chart sheet. File > Builder rebuilds figures as it rebuilds sheets. Nothing in the
editor draws, moves or deletes a part of a figure. The dialog for diverged sheets lists the pages
that use their changed cells ([out of sync through data](#out-of-sync-through-data)).

## Size

- **The engine.** The 0.17 engine is 138.2 KB, 25.1 KB more than 0.16's 113.1 KB, about twice the
  12 KB this design first estimated. The check and the writer for drawings, with the lists of
  elements and attributes a figure may use, take 9.3 KB; the helpers in `lib`, with the step loop,
  5.2 KB; and the record of what each formula reads, with the marks it drives, 2.5 KB. The rest is
  figures in the builder's result, the worker, the command line's results and the editor. Every
  file pays for it, and from 0.20 a file of figures only too.
- **A file of figures** is its drawing, its builder and its data, and from 0.20 the engine and the
  guide for agents. The rail line is 149 KB, and the wash cycle 175 KB; under 0.19, without the
  engine, they were 5.6 KB and 31.5 KB, most of the wash cycle the SMIL of its loop. A figure
  program of 300 to 500 lines makes a builder of about 10 to 20 KB, beside a drawing of 10 to 60 KB.

## Upgrades and older engines

- **0.17 changes the base style,** so `upgrade` changes a 0.16 file's root line, base style line
  and engine line. In a file with a builder, it rebuilds the sheets that were in sync, as now.
- **`data-uses-diverged` is new in 0.17.** In a file with a diverged sheet, `upgrade` also adds it
  and its notice to each page that uses the diverged sheet's changed cells. An engine before 0.17
  drops both when it writes the file.
- **An engine before 0.17** reads a figure as an empty sheet, drops its drawing when it writes the
  file, and refuses a builder that returns a figure. A file of figures only has no engine to run
  before 0.17, and `check` fails one whose `data-sheet` names an earlier version.
- **0.20 puts the engine in a file of figures only,** and `upgrade` adds it to one from 0.17 to
  0.19, with the guide for agents.

## Examples

- **`examples/wash-cycle.sheet.svg`** is one animated figure with step controls.
- **`examples/rail-line.sheet.svg`** is a figure of a rail line's stations and running times,
  drawn from the read-only object sheet Data as a model's output would be.
- **`examples/camping-kit.sheet.svg`** gains a figure, Packing, drawn from the values of its
  Summary sheet, whose formulas read its Kit sheet: a figure in a file with sheets of cells, and so
  with the engine. It is also the example of a status that follows the data, two steps from Kit.

## Tests

- Each rule of [what a figure may hold](#what-a-figure-may-hold) refuses its case, naming the figure
  and what broke the rule: a `script`, a `foreignObject`, an `image`, a `style` element, an
  `onload`, an `href` and a `url(…)` that leave the figure, an animation of `href`, an id without
  the figure's name, a duplicate id, and a drawing that doesn't parse.
- The writer puts one element on a line, a `<text>` and its `<tspan>`s on one line, and numbers in
  the listed attributes at 2 decimals. A builder that places shapes with `Math.sin` makes the same
  file in Chrome, Firefox and WebKit.
- In Chrome, a figure's text drawn with its own `fill` and `font-size` shows that colour and size,
  and text without them shows the engine's font, size and colour.
- `check` fails a file whose stored drawing was edited by hand, and one whose builder changed
  without a `build`. `build` makes both pass. A builder that throws leaves the drawing as it was,
  and `recalc` reports the error.
- A file of figures only carries the engine and passes `check`, and a build that removes a file's
  last sheet of cells keeps the engine. `check` fails a file without the engine, and accepts a
  file of figures only from 0.19 without one, which `upgrade` gives the engine and the guide.
- Opened from disk in Chrome and Firefox, the wash cycle starts the editor, with its tab, and in the
  editor's view pause holds the step, a step's name holds that step, and play goes on.
- A page of `'fit'` takes the largest figure's exact size in a file of figures only, and whole rows
  in a file with sheets of cells. A figure wider than `maxWidth` is refused, naming the figure.
- `embeds` and `embeds --alt` check a document that embeds the examples' figures, and
  `--write --alt` writes each figure's alt text, then the sentence for agents.
- `build --data` keeps the JSON as written and the builder reads it as `lib.data`. JSON that
  doesn't parse is refused, and a builder can't change `lib.data`. Since 0.21 the JSON is in a
  read-only object sheet ([object sheets](object-sheets.md)).
- The wash cycle's loop plays through an `<img>` in Chrome, Firefox and WebKit. Opened as a page
  under GitHub's policy for Raw files, `default-src 'none'; style-src 'unsafe-inline'; sandbox`,
  pause holds the step, play resumes the loop, and a step's name holds that step, in Chrome and
  Firefox.
- In Chrome, Firefox and WebKit, each figure's view comes out at the page's size.
- `upgrade` of a 0.16 file without figures or diverged sheets changes its root line, base style
  line and engine line and nothing else.

Figures drawn from sheets:

- The Packing figure draws the values of Summary.A3_C6, with `shown` as Summary shows them. A
  weight typed into Kit in the editor redraws it, through Summary's formulas. A range that names a
  missing sheet draws the reason, and `recalc` and `check` name the figure.
- A figure that gives both `svg` and `data`, or `data` that names a chart or a figure, is refused.

Out of sync through data, on a copy of the camping kit with a hand-made sheet, Notes, whose B2 reads
Summary.B7, and a hand-made chart of Summary:

- A value typed by hand over Kit.D8, the shelter's total, makes Kit diverged. Summary, Packing,
  Notes and the chart each carry `data-uses-diverged="Kit"` and the notice on each page, and Kit
  carries only its own.
  `check` fails, naming each with its first value and the steps, as
  `Notes.B2 uses Kit.D8 through Summary.B7 and Summary.B3`. The editor's dialog lists the same,
  and Rebuild of Kit clears them all.
- A changed Kit cell that no value reads makes Kit diverged and marks no other page. So does a
  changed column width, style, border or keep mark on a cell that values read.
- A changed number format on a Kit cell that a chart's or a figure's range holds marks that chart or
  figure.
- A formula that reads a Kit cell by a computed name, as `Kit['D' + 8]`, marks its page when that
  cell changes.
- A value typed into a hand-made sheet that a built sheet reads leaves the built sheet as it was.
- `check` fails a file whose `data-uses-diverged` was added, changed or removed by hand.
- In Chrome, Firefox and WebKit, a page that uses diverged data shows its notice, and one that
  doesn't shows none.

## Dropped options

- **A format of its own for figures.** It would need the builder block, the sandbox, pinned
  releases, `check`, `build`, `upgrade`, views, `embeds`, page fit and the text widths, all of
  which svg-sheet has, so it would copy them or depend on svg-sheet anyway. A document's tables,
  charts and figures would then follow two sets of rules. Its one advantage, a file without a
  spreadsheet's engine, came from files of figures only carrying none, from 0.17 to 0.19.
- **A drawing editor.** Figures are drawn by programs. An edit by hand would only make a figure
  differ from its program, which would then have to be changed anyway, as with a diverged sheet.
  An editor that draws is also a large program of its own.
- **Figures drawn only from the builder's own data.** A figure would then not change when a
  person edits the table it pictures, and a status could never follow the data to it, though a
  figure is most often a picture of a sheet's data.
- **Finding the cells a formula reads from its text.** A formula is JavaScript and can compute a
  cell's name, so its text can miss cells that it reads. The record of what it read can't.
- **Comparing every value with a copy of the file as the builder makes it.** It would mark the same
  pages, but for one that reads a changed cell and happens to come out the same, which the record
  marks and this wouldn't. It needs a second calculation of every sheet each time the file is
  written, and it can say only that a value differs, not which changed cell it comes from.
- **Marking every page that reads a diverged sheet at all,** or that a changed width, style or
  mark would reach. Such a page shows exactly what the builder makes.
- **Marking only built pages.** A hand-made sheet or chart that uses a diverged sheet's values
  shows numbers that the builder doesn't make, as much as a built one does, and would carry no
  notice.

- **Keeping the drawing as the builder wrote it.** Comments, CDATA sections and the builder's own
  line breaks would then reach the file unchecked, a diff would follow the builder's layout, and
  numbers from `Math.sin` could differ between browsers.
- **Ids that start with the sheet's name and a dot,** as cells' ids do, **or with a hyphen,** as
  this design first had it. SMIL misreads both in timing values, Chrome even with a backslash.
- **Pictures in `<image>`.** A link to a picture loads a file, and a picture held in the file as
  data can't be read or diffed. A figure is a drawing.
- **Figures in one file each at a size of its own, or a figure over several pages.** Safari draws
  every view at the root's shape, and a figure has no rows at which to break it into pages.
- **Builders in other languages, such as Python,** for the reasons in [builders](builders.md).

## Decisions

- A figure is a sheet that the builder draws: `figure: { width, height, alt, svg }` in place of
  cells, or `data` and `draw` in place of `svg` for a figure drawn from ranges of the file's sheets
  after the formulas. It has no status of its own, never diverges, and is drawn again each time
  the file is written.
- The status follows the data. A diverged sheet's changed cells, those whose input or number
  format differ from what the builder makes, mark every page whose values use them, through any
  number of steps: built sheets, charts and figures, and sheets and charts made by hand. The
  worker records which cells each formula reads, and a value that reads a changed cell is marked
  even when it comes out the same. Such a page carries `data-uses-diverged` and a notice; `recalc`
  warns, `check` fails, and the editor lists each page with the steps.
- The engine checks a drawing against a list of allowed elements and attributes, with links only
  inside the figure, and writes it one element a line, with numbers that place shapes at 2
  decimals.
- A figure's text takes the engine's font, and its own attributes win, so the base style's text
  rule leaves out figures.
- A figure is one page, on the file's one page size. Figures of different sizes go in different
  files.
- A figure always has a white background of its own size, so it reads the same in GitHub's dark
  mode as in its light mode. A figure doesn't follow the reader's theme.
- From 0.20 every file carries the engine, a file of figures only too, so that it opens with its
  tabs, and the guide's "on the last line, the spreadsheet's program" holds for every file
  ([a guide for agents](agent-guide.md#every-file-carries-the-engine)). From 0.17 to 0.19 a file of
  figures only had none, which saved the engine's size in each such file but left it without tabs;
  the command line ran the release its root named.
- A file may hold JSON data, which the builder reads as `lib.data`, and `build --data` writes it.
  From 0.21 it is a read-only object sheet, which the builder block names, in place of the data
  block that 0.17 to 0.20 kept after the builder.
- `lib` gains `el`, `text`, `esc`, `num` and `stepLoop`. A figure with step controls is its file's
  only sheet.

## Open points

- None.
