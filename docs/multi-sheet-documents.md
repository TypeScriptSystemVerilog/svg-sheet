# Documents with several sheets

Status: built in engine 0.7, formulas that name another sheet's cells in engine 0.8, chart sheets
in engine 0.9, and sheets that span several pages in engine 0.10 ([pages per sheet](pages-per-sheet.md)).
[The file format](file-format.md#several-sheets) describes the lines, [editing](editing.md#sheets)
the tabs and menus, and [formulas](formulas.md) the references between sheets. This document says
why it works as it does.

## Goal

A markdown document often holds several tables, and later charts. Today each is its own
`.sheet.svg`, and each file carries its own copy of the engine. This design lets one file hold
several sheets, shown as tabs in the editor, while markdown still embeds each sheet as its own
image. The engine and the data are then in the file once.

A file with one sheet keeps a picture that fits its table, and a plain markdown image shows it at
its exact size. Self-contained single-sheet files remain the baseline. A file with several sheets
is an option for sheets that share a size, such as a table and the chart drawn from it.

## How an embed picks a sheet

Each sheet has a named view, an SVG `<view>` element whose `viewBox` frames that sheet. An image
URL ending in `#` and the view's name shows that view, and the plain URL shows the root's own
`viewBox`, which frames the first sheet:

```html
<img src="report.sheet.svg#costs" alt="…">
<img src="report.sheet.svg#totals" alt="…">
```

No script runs, so this works wherever the file is shown as an image.

## One page size per document

Every sheet of a document is drawn on a page of the same size, as pages are in a word processor:

- **The page size** is set in the editor under File > Page setup…, as a width in px and a height
  in rows, or by Set page to selection, which ends the page at the selection's bottom-right corner.
  It is written as the root's `data-page`. The default, set when a document gets its second sheet,
  holds 10 columns of the default width and 20 rows: 801 × 440 px without headings (801 × 441
  before 0.10). GitHub's markdown column measured 814 to 915 px wide in a 1280 px window, and
  GitHub shrinks a wider image to fit, so 801 px shows at its exact size. 440 px is about half a
  window's height.
- **The root** keeps a fixed `width` and `height` equal to the page size, and its `viewBox` frames
  the first sheet's page. Every other sheet's page is drawn outside that frame, and each sheet's
  view frames its page exactly.
- **A sheet is drawn at its page's top left.** The rest of the page is transparent, and only the
  part a sheet uses gets the white background, so a small sheet doesn't show as a white block in
  GitHub's dark mode.
- **A sheet spans one page or several** (engine 0.10). Each page has a view, `#Costs` for the
  first and `#Costs.2` and so on for the others, and a markdown document embeds the pages as a
  stack of images ([pages per sheet](pages-per-sheet.md)).
- **Content larger than a sheet's pages is cut off in the picture**, as print cuts at the page's
  edge. Each sheet is drawn in an `<svg class="ss-sheet">` the size of its pages, which does the
  cutting. The editor marks the pages' edges with a dashed outline, and `recalc` and `check` warn.
- **Every id in a sheet starts with its name and a dot**, as in `Costs.A1`. Every sheet has an A1,
  and a cell's clip is found by its id, so without the prefix a cell would use another sheet's clip.

In a markdown document the images want the same width anyway, to line up in the column, so a
fixed page width costs nothing. The height differs from table to table, and from chart to chart: a
sheet shorter than the page shows blank space below it. Since 0.10 a long sheet spans several
pages instead of needing a document with a taller page.

## The rule for embeds

Every embed names its sheet, the first one included: `#costs`, not the plain URL. The plain URL is
for places where the file is the only picture, such as GitHub's page for the file and converters,
and there it shows the first sheet.

## Why every page has the same size

Chrome and Firefox could give each view its own size, but Safari can't, and GitHub's markdown
gives an embed no way around that. These were measured on github.com in December 2026, in
headless Chrome, Firefox and WebKit (Playwright 27.2), and checked by eye in Safari and Chrome on
macOS and in Firefox and Chrome on Linux:

| What was tried | Chrome, Firefox | Safari (WebKit) |
| --- | --- | --- |
| Views of different sizes, root with only a `viewBox`, `<img width>` | Each view at its own size | The image keeps the root's shape and draws the view smaller inside it. Drawing a view changes the shape for every image of the same file, so sizes vary from load to load |
| The same, root with a fixed `width` and `height` | Every view at the root's size, with other content showing around it | The same |
| `<img width height>` | Correct | Correct outside GitHub. GitHub turns `height` into `height: auto; max-height: …`, so it doesn't fix the shape |
| A query string per view, such as `?s=2#…`, to give each view its own URL | Correct | Wrong unless WebKit happens to redraw |
| One page size for every view, and every embed naming its view | Correct | Correct |
| One page size, with the plain URL beside named views | Correct | Sometimes shows another sheet: WebKit draws a plain image with whichever view it used last |
| One page size, a sheet of several pages as a stack of `<img align="left">`, one for each page's view, then `<br clear="all">` (engine 0.10) | Correct, with no gap between pages | Correct, with no gap between pages |
| The same pages as markdown images on consecutive lines, or `<img>` tags without `align` | A gap of 6 px, or of 22 px, between pages | Cut off partway down the second page |

VS Code's markdown preview, which runs on Chromium on every platform, showed every form as Chrome
does, checked by eye in December 2026.

Engine 0.7 was measured the same way once it was built: on github.com, the README's three embeds of
the conversions example came out at the page's size and pixel for pixel as the same views drawn
locally, on every load in all three browsers ([verification](verification.md)).

Cropping the image in markdown, with `<div style="overflow: hidden">`, isn't possible on GitHub,
which removes `style` attributes from `<div>` and `<td>`.

## Other viewers

Converters, such as librsvg, ignore fragments and show the plain view, the first sheet. They can
export any other sheet by the `id` of the group that draws it, as `rsvg-convert -i` does.

## Decisions

- **A view's name is its sheet's name**, as in `#Costs`, which reads well in markdown. Renaming a
  sheet therefore changes the URL that embeds it, as renaming a file would. Names are a letter,
  then up to 30 letters, digits, `-` or `_`, so that they need no escaping in a URL or an SVG id.
- **Every file is written in this form,** a file of one sheet too, from 0.20. From 0.7 to 0.19, a
  file of one sheet named Sheet1, on one page, kept a form of its own, drawn at the root with ids
  such as `A1`, so that the files written before 0.7 didn't change. Then the guide for agents
  would have needed a rule for each form, and its map a shape for each, so the form went
  ([a guide for agents](agent-guide.md#every-sheet-has-a-name)). Such a file keeps its picture.
- **`check` warns, and doesn't fail,** when content is larger than its pages: cutting it off may be
  what the author wants.
- **A long sheet spans pages of the file's one size** (engine 0.10), rather than having a page
  height of its own. A page height for each sheet would have left the root with no size, which
  WebKit draws at the wrong scale ([pages per sheet](pages-per-sheet.md#dropped-options)).
- **The tabs sit between the toolbar and the column letters,** and the Sheet menu follows
  LibreOffice's: insert, rename, delete and move.
- **A formula names another sheet's cells as `Costs.B4`,** and a range as `Costs.B4_B8` (engine
  0.8). Excel's `Costs!B4` isn't JavaScript, so it would need rewriting before a formula runs. In
  `Costs.B4` the sheet's name is a plain name in the formula, as `D4_D8` is. The cost is that a
  sheet's name must mean nothing else in a formula: no `-`, and no cell, function or JavaScript
  word. The editor refuses those names. A file that has one still opens, but no formula can name
  that sheet, and `check` warns of it.
- **A chart is a sheet of its own,** drawn on a page as a sheet is, with its own view (engine
  0.9, [chart sheets](chart-sheets.md)). A chart is never drawn over a sheet of cells.
- **Every sheet of a file is calculated in one job,** so a loop through several sheets is
  `#CYCLE`, and the 3 s limit covers the whole file. References to a sheet move when its rows and
  columns do, follow it when it is renamed, and become `#REF` when it is deleted, as in Excel.

## Open points

- **Relaxing the rule** if WebKit ever sizes each view by its own frame. The scratch branch
  `scratch/fragment-views` holds a small file that shows the problem, for a WebKit bug report.
