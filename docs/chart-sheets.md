# Chart sheets

Status: built in engine 0.9. It builds on [documents with several sheets](multi-sheet-documents.md),
engine 0.7, and on [references to other sheets](formulas.md), engine 0.8.
[The file format](file-format.md#chart-sheets) describes the lines, and
[editing](editing.md#charts) the menu item and the form. This document says why charts work as
they do.

## Goal

The product is a markdown document, published and shared as it is. A `.sheet.svg` file is a
component of that document: it holds tables and figures, and each of them is its own view,
embedded in the markdown on its own. A chart is a sheet of the file, with its own tab, the file's
page and its own view, so `report.sheet.svg#Sales` embeds the chart and `report.sheet.svg#Data`
embeds the table it is drawn from.

A chart is never drawn over a sheet of cells, as Excel's floating charts are. A table and a chart
are separate images in the document, so the file keeps them on separate pages.

## A chart sheet

A chart sheet has a name, a tab and a view, as any sheet does, and it shares the file's page
size. It has no cells. In place of cells it has a chart: a type, a range of data on another sheet
of the file, and a few settings, listed under [the chart block](#the-chart-block).

- **The chart fills its page,** or its pages when its sheet spans several
  ([pages per sheet](pages-per-sheet.md)), with a white background. On a small page the chart leaves out the
  parts that don't fit, in this order, until its plot is at least 60 × 40 px: the x axis title,
  the y axis title, the legend and then the title. The plot is always drawn.
- **Its name follows the rule for every sheet's name** ([formulas](formulas.md)), since it is a
  view's name and a name in formulas. A formula that names a chart sheet's cell, as `Sales.B4`,
  gets `#REF`, since a chart sheet has no cells.
- **The chart reads the values that the data sheet's formulas have already calculated.** It runs
  no formula of its own, so nothing new runs outside [the sandbox](security.md).

## Making and editing a chart

- **Insert > Chart** makes a chart from the selection. Select the data on its sheet, with its row
  and column labels, and choose Insert > Chart. A chart sheet named Chart1, Chart2 and so on is
  added after the sheet shown, and shown. Its data is the selection, such as `Data.A1_C13`, and
  its type is a column chart. The editor works out the rest once, as Excel does, and writes it
  into the file, where the form below can change it:
  - **Series run down the columns** if the range has more rows than columns, and across the rows
    otherwise.
  - **The first row and the first column are labels** when they hold text and no number, or when
    the corner cell is empty. When series run down the columns, the first row's labels name the
    series, and the first column's labels are the categories along the x axis. When series run
    across the rows, the two swap. In a scatter chart, the first column, or row, always holds the
    x values.
  - **A legend shows** when there are two or more series.
- **A chart sheet shows its chart, and a form above it,** where a sheet shows its grid and its
  formula bar. The form has these fields:
  - **Type** is column, line or scatter.
  - **Data** is the range, typed as in a formula, such as `Data.A1_C13`.
  - **Use selection** is a button that sets Data to the selection you last made on another
    sheet. Its label shows that range, as in Use `Data.A1_C13`. The editor already keeps each
    sheet's selection, so you select the data on its sheet, click the chart's tab and press the
    button.
  - **Series in** is columns or rows.
  - **First row is labels** and **First column is labels** are checkboxes.
  - **Title**, **X axis title** and **Y axis title** are text.
  - **Y axis from** and **to** are numbers, or empty for automatic. A scatter chart also has
    **X axis from** and **to**, and **Lines**, a checkbox that joins each series' points.
  - **Legend** is off, right or bottom.

  Each change redraws the chart, and Ctrl+Z undoes it. A text field takes its value on Enter or
  when it loses the focus, and Escape puts back the value it had. The menu items that act on
  cells, such as Insert > Rows above and the Format list, are off on a chart sheet.
- **Picking a range while switching tabs,** as Excel does in its range boxes, isn't part of this
  design. It needs a mode of its own, and Use selection does the same job with two clicks.

## The data

- **The data is one rectangular range on another sheet,** with series in its columns or in its
  rows. A chart with series from separate ranges isn't part of this design.
- **The range is a reference, written and kept as in a formula.** Inserting rows or columns on the
  data sheet moves it, renaming the sheet renames it, and deleting the sheet turns it into
  `REF_ERROR.A1_C13`, as engine 0.8 does for formulas. A chart whose range is `REF_ERROR`, or
  names a sheet that doesn't exist, draws its title with the reason in place of the plot, as
  `#REF: no sheet is named Nope`, and `recalc` and `check` name the chart in their error list, as
  in `Sales #REF`.
- **A value that isn't a number is a gap.** An empty cell, text or an error draws no point and no
  column, and a line breaks there, as in Excel.
- **Labels are the cells' values as shown**, with their number formats, so a category of dates or
  percentages reads as the sheet shows it.
- **The numbers on an axis** take the number format of the first value, or of the first x value,
  with as many decimals as the axis's step needs: a share shows as `5%`, and distances shown as
  `20.0` give an axis of `0`, `20`, `40`.

## How a chart is drawn

- **The picture is plain SVG in the file,** written by `recalc` and by Save, as the cells are.
  GitHub runs no script, so the chart has to be in the file already.
- **The layout comes from the numbers alone.** No text is measured: a label's width is estimated
  from its number of characters, at 0.6 of the font size each. Only `+`, `-`, `*` and `/` place
  anything, never `Math.log10` or the like, whose last digit may differ between browsers, so a
  file saved in Firefox passes `check` in Chrome. Each position is written to one decimal place.
  A label that would overlap its neighbours is left out: the x axis shows every second, third or
  further label as needed.
- **The axes.** The y axis runs between round numbers, 1, 2 or 5 times a power of 10, with about
  one step every 40 px of the plot's height; a scatter chart's x axis has about one every 80 px. A
  column chart's axis always includes 0. A line or scatter chart's axis spans the data. Y axis
  from and to replace either end.
- **The marks.** Columns are at most 24 px wide, 2 px apart, and rounded by 4 px at the end away
  from the axis. Lines are 2 px. Markers are 8 px across, with a 2 px white ring, so they stay
  clear where they cross a line; a line chart leaves them out when its points are closer than
  12 px. The grid lines are 1 px, in a light grey, and the axis a darker one.
- **One line in the file for each part.** The grid lines are one path, and each tick label is a
  line. Each series is one path for its line or its columns and one path for its markers, and
  each legend entry is a line. A changed value changes the lines of its series and the labels it
  moves, as a changed cell does.
- **Colours.** The series take eight colours in this order: blue `#257de0`, orange `#f47230`, aqua
  `#00b894`, yellow `#f2a600`, magenta `#ee7fac`, green `#008a17`, violet `#6a4ce2` and red
  `#ec4647`. Neighbours in the order stay apart for people with the common forms of colour
  blindness. The colours are never cycled: a chart draws its first eight series, and `recalc` and
  `check` warn of the rest. Four of the colours are lighter than 3:1 against white, so the legend
  names every series, and the data's table is a view of its own. The colours are rules in the base
  style, `ss-s1` to `ss-s8`, so the file's own style can change them.
- **Text is grey or black, never a series' colour.** A legend entry is a coloured square beside
  the series' name.

## The chart block

A chart sheet stores its settings in a block of its own, one setting a line, in the place a sheet
has its table and inputs block. A person or an agent can write a chart by hand, and `recalc`
draws it:

```xml
<metadata class="ss-chart" data-name="Sales"><![CDATA[
type line
data Data.A1_C13
series columns
labels row column
title Monthly sales
x-title Month
y-title Sales (k$)
y-from 0
legend bottom
]]></metadata>
```

| Setting | Values | When it is left out |
| --- | --- | --- |
| `type` | `column`, `line` or `scatter` | `column` |
| `data` | A range on another sheet, as in a formula | The chart shows `#REF: the chart has no data` |
| `series` | `columns` or `rows` | What Insert > Chart would choose |
| `labels` | Which of the first `row` and the first `column` are labels, or `none` | What Insert > Chart would choose |
| `title`, `x-title`, `y-title` | Text | No title |
| `y-from`, `y-to`, and for a scatter chart `x-from`, `x-to` | Numbers | Automatic |
| `lines` | `on` or `off`, for a scatter chart | `off` |
| `legend` | `off`, `right` or `bottom` | What Insert > Chart would choose |

The reader takes the lines in any order, and drops a line whose value isn't one the setting takes.
The writer puts them in the order of this table. It always writes `type`, `series`, `labels` and
`legend`, filling in what was left out once, so the chart doesn't change when its data does. It
writes the others when they are set, and `lines` only when it is `on`. A chart block with no page
adds a chart sheet after the others. A chart sheet has no table block: the data sheet's table
already holds the values.

On the command line, `show --sheet Sales` prints what the chart plots, as a grid of categories
and series, `show --sheet Sales --inputs` prints its settings, and `csv --sheet Sales` prints the
grid as CSV, so that an agent can check what a chart shows without drawing it.

## Chart types

| Type | What it draws |
| --- | --- |
| Column | Vertical columns, the series side by side in each category. |
| Line | A line for each series, with a marker on each point, the categories evenly spaced. |
| Scatter | A marker for each point, at its x and y values. A setting, `lines on`, joins each series' points in their order in the data. |

The three share one set of axes, ticks and legend. A scatter chart is the one for data whose x
values are numbers, such as measured curves: a line chart spaces its categories evenly, whatever
their values. Later versions could add, in rough order, horizontal bars, stacked columns,
logarithmic axes, area, pie, and charts that show columns and a line on one axis. No chart has a
second y axis: two measures of different scales belong in two charts.

## Why not an existing chart library

Every file carries the engine, so a library would be in every file, charts or not. These are the
minified sizes from Apache ECharts' npm package, version 6.1.0, checked on 2026-12-13, beside the
engine's:

| Code | Minified size |
| --- | --- |
| ECharts, full | 1.12 MB |
| ECharts, its smallest build (line, bar and pie) | 500 KB |
| The svg-sheet engine 0.8, before charts | 63.6 KB |
| The svg-sheet engine 0.9, with charts | 81.6 KB |

Charts added 17.9 KB to the engine: the settings, the layout and drawing, the form, Insert >
Chart, and the base style's rules. The design estimated 6 to 10 KB; the minifier keeps every
name, which a renaming minifier would shorten ([open items](open-items.md)). With ECharts every
file would have grown about eightfold. In a browser, ECharts also lays out its labels by measuring
their text, which can differ between browsers and would make `check` fail on files saved in
another browser, and it decides the structure of its SVG, so a small change could rewrite much of
the picture.

## Decisions

- **A chart is always a sheet of its own, with its own view.** The markdown document is the
  product, and each table and figure in it is a separate image, so no chart is drawn over a sheet
  of cells, now or later.
- **The engine draws charts itself,** for the sizes and reasons above.
- **The data is one rectangular range,** set from a selection, typed, or set with Use selection.
- **A chart's settings are lines of text in the file,** which a person or an agent can read and
  write without the editor.
- **The layout doesn't measure text,** so every browser writes the same file.
- **A chart has eight colours, never cycled, and never a second y axis.**

## Open points

- **Dark mode.** A chart has a white background, as a sheet does, so it reads the same in GitHub's
  dark mode. Whether charts should instead follow the reader's theme is open; that would need its
  own colours for a dark background, not the light ones inverted.
- **Labels on the points or columns,** and a tooltip in the editor, aren't part of this version.
