# Design: documents with several sheets

Status: proposed, not built. Nothing here changes the file format yet.

## Goal

A markdown document often holds several tables, and later charts. Today each is its own
`.sheet.svg`, and each file carries its own copy of the engine. This design lets one file hold
several sheets, shown as tabs in the editor, while markdown still embeds each sheet as its own
image. The engine and the data are then in the file once.

A file with one sheet stays as it is today: its picture fits its table, and a plain markdown
image shows it at its exact size. Self-contained single-sheet files remain the baseline. A file
with several sheets is an option for sheets that share a size, such as a table and the chart drawn
from it.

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

- **The page size** is set in the editor under File > Page setup…, as a width and a height in px.
  The default, set when a document gets its second sheet, is 800 × 450. GitHub's markdown column
  measured 814 to 915 px wide in a 1280 px window, and GitHub shrinks a wider image to fit, so 800
  is about the widest page that shows at its exact size. 450 is about half a window's height.
- **The root** keeps a fixed `width` and `height` equal to the page size, and its `viewBox` frames
  the first sheet's page. Every other sheet's page is drawn outside that frame, and each sheet's
  view frames its page exactly.
- **A sheet is drawn at its page's top left.** The rest of the page is transparent, and only the
  part a sheet uses gets the white background, so a small sheet doesn't show as a white block in
  GitHub's dark mode.
- **Content larger than the page is cut off in the picture**, as print cuts at the page's edge. The
  editor marks the page's edge, and `check` warns.

In a markdown document the images want the same width anyway, to line up in the column, so a
fixed page width costs nothing. The height differs from table to table, and later from chart to
chart: a sheet shorter than the page shows blank space below it. Sheets of very different heights
belong in different documents, each with its own page size.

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

Cropping the image in markdown, with `<div style="overflow: hidden">`, isn't possible on GitHub,
which removes `style` attributes from `<div>` and `<td>`.

## Other viewers

Converters, such as librsvg, ignore fragments and show the plain view, the first sheet. They can
export any other sheet by the `id` of the group that draws it, as `rsvg-convert -i` does.

## Open points

- **Sheet names and view names.** A view's name could come from the tab's name, such as `#costs`,
  which reads well in markdown, but renaming a tab would then break every embed of it.
- **The editor's tabs**: where they go, and how to add, rename, reorder and delete a sheet.
- **Charts on pages.** A chart would be drawn on a page as a sheet is.
- **Whether `check` fails or only warns** when content is larger than its page.
- **Relaxing the rule** if WebKit ever sizes each view by its own frame.
