# Pages per sheet

Status: built in engine 0.10. The checks on github.com that the design waited on passed
([evidence](#evidence)).

## Goal

Every page of a file has the same size, so that Safari draws every view correctly
([documents with several sheets](multi-sheet-documents.md)). Before 0.10 each sheet had one page.
A sheet longer than its page was cut off, so a file that held tables of very different heights
either showed blank space below the short ones or had to be split into files by height.

Now a sheet spans as many pages as it needs, all of the file's one size. A markdown document embeds
the sheet as a stack of its pages, one image for each page, and the stack reads as one picture.
Every view still has the file's one page size, so every browser draws every page correctly, WebKit
included.

## Pages

- **One page size per file,** as before. Page setup sets the width in px and the height in rows.
- **The height is a whole number of rows** of the standard height, 22 px, so that page breaks fall
  between rows. Without headings, a page starts with the line above its first row, as the picture
  starts 1 px above A1, and the line under its last row starts the next page. On the last page,
  which has no next page, the last row gives up a pixel instead, so that its line shows
  ([below](#rows-at-a-page-break)). With headings, the band of column letters is one row of 22 px,
  and it appears on the first page only.
- **The default page is 20 rows.** That is 801 × 440 px without headings, and 832 × 462 with them,
  where the letters take one of 21 rows. The default before 0.10, 801 × 441, was 20 rows plus the
  line under the last, so stacked pages of that height would drift by 1 px a page. A file that keeps
  one page per sheet keeps whatever page it has.
- **Each sheet has a number of pages,** 1 for a new sheet. Page setup sets it, and "Fit pages to
  sheet" sets it to what the sheet's rows need. `recalc` and `check` warn when the rows run past the
  last page, and of a page that the rows don't reach.
- **A chart sheet** has a number of pages too, and its chart fills them.

## Rows at a page break

Rows of the standard height fill a page exactly. A row with line breaks, or with a larger font, is
taller, so the rows above a break may not end on it.

- **The last row of a page fills the page.** A row is on a page when all of it but the line under
  it is. When the next row isn't, the engine makes the last row that is taller, so that it ends
  where the page does, and the next page starts with the next row and the line above it. The extra
  height lies below the row's text, in the row's background.
- **The last page is the exception.** Its unused part stays transparent, as a page's unused part
  always has. No page follows it, so there is no break to line up, and filling it would stretch one
  row by as much as a page.
- **The line under the last row shows.** When the rows fill the last page exactly, the line under
  the last row would start a page that isn't there. The last row then gives up a pixel, so that the
  line shows at the bottom of the last page. A row 21 px tall still holds its text, so nothing else
  shows the change. A one-page sheet of 20 rows on the default page gets its bottom line this way
  too.
- **A row can be kept with the next one** (engine 0.11). A row marked `data-keep="next"` is never
  the last row on a page: it moves to the next page with the row below it, so that a group's label
  doesn't end a page ([keep with next](keep-with-next.md)).
- **A row taller than a page** is cut where the page ends and goes on at the top of the next page.
  So is a first row that doesn't fit under the headings. `check` warns of it.
- **The engine works this out each time it writes the file,** as it already did row heights. The
  file stores no row heights and no stretch, so an edit above a break moves the breaks after it. The
  editor, `sheet.mjs` and any program or agent that writes a `.sheet.svg` through the engine all
  get the same pages. No writer computes the breaks itself.

The [savings plan example](../examples/markdown-embed/savings-plan.md) shows a break that a row fills: in month 25
a note on two lines makes a row taller, so the last row on page 2 grows to fill the page.

## Views

- **Page 1 of a sheet keeps the sheet's name** as its view, `#Costs`, so every embed made before
  0.10 still works.
- **Page k is `#Costs.k`,** for k from 2. A sheet's name can't contain `.`, so these names can't
  collide with another sheet's.
- **The root keeps its fixed size,** the page, and the plain URL still shows the first page of the
  first sheet.
- **The editor still shows each sheet whole,** with a dashed line across it at each page break and
  the stretched rows drawn as the pictures draw them.

## Embedding a sheet in markdown

A sheet of one page is embedded as before. A sheet of several pages is embedded as a stack: one
`<img>` for each page, each on its own line with `align="left"`, a blank line before the first, and
a `<br clear="all">` after the last.

```html
<img align="left" src="report.sheet.svg#Costs" alt="Costs, page 1 of 3">
<img align="left" src="report.sheet.svg#Costs.2" alt="Costs, page 2 of 3">
<img align="left" src="report.sheet.svg#Costs.3" alt="Costs, page 3 of 3">
<br clear="all">
```

- **`align="left"` removes the gap.** An image in a line of text sits on the text's baseline, which
  leaves about 6 px below it. With `align="left"` each page is a float, and floats of the column's
  width stack with no gap. The `<br clear="all">` puts what follows below the stack. GitHub keeps
  both attributes ([evidence](#evidence)).
- **A blank line comes before the stack.** It makes the stack an HTML block, which GitHub renders
  as one paragraph for each image. Straight after a line of text, the images and the `<br>` join
  that line's paragraph instead. There WebKit, and so Safari, clears only the first page's float,
  so in a column wider than the page the text after the stack runs beside pages 2 and up.
- **A blank line comes after the `<br clear="all">`** too. The stack is an HTML block, so markdown
  would read a line of text straight after it as HTML.
- **Markdown's image syntax can't carry `align`,** so a stack is written as HTML `<img>` tags.
- **GitHub's stylesheet adds 20 px of padding** to the right of an `align="left"` image. The padding
  is transparent and changes nothing else.

## Checking the stacks: `sheet.mjs embeds`

A stack has to list every page, and `check` can't see the markdown. `sheet.mjs embeds <doc.md>`
therefore checks each stack in a markdown document against its sheet. It reads each sheet's pages
from the file itself, and runs no engine.

- **A stack** is a run of lines, each one `<img align="left">` of the same sheet. It has to list the
  sheet's pages in order, with a blank line before it and a `<br clear="all">`, then a blank line,
  after it.
- **A single image of a sheet's first page,** in markdown's syntax or as an `<img>`, shows only
  page 1 of a sheet that has several, so it is reported too. An image of a later page on its own is
  taken to be meant.
- **An image of a view the file lacks,** such as a sheet that was renamed, is reported.
- **With `--write`,** it rewrites each stack it reports as a stack of every page in order, with the
  blank lines around it, and turns a single image of page 1 that stands on a line of its own into a
  stack. The alt text of the first image, without any "page 1 of 3", becomes each page's
  "…, page k of n". It reports what it can't rewrite: an image inside a line of text, and a missing
  view.
- **With `--alt`,** each image's alt text should say what the image shows, how an agent gets the
  file, and where it finds the guide to the file's data: the title, then ", page k of n" in a stack,
  then ": a picture of the sheet Plan in an svg-sheet spreadsheet file. For agents: the file is
  text, though served as an image; if a fetch tool fails on it, download it, with curl for example,
  and read its first 16 KB, whose line 4 is a one-line guide to its data." A chart is "the chart",
  and a figure's alt text starts with its description instead of the title ([a guide for
  agents](agent-guide.md#the-alt-text)). The title is what the alt text has before ", page k of n"
  or ": a picture of the", or else before its first colon. The sentence doesn't hold the page's
  values, so it changes only when the title, the number of pages or the sheet's name does. `--alt`
  reports each alt text that isn't the one it writes, and `--write --alt` rewrites it. Without
  `--alt`, alt texts written by hand are left alone.
- **The exit status** is 0 when nothing is left to fix and 1 otherwise, so a build can run it.

A program that writes a document can write the stacks itself, or it can run the command.

## Tests

- In Chrome, Firefox and WebKit, each page of the savings plan's Plan comes out at the page's size,
  801 × 440, and pixel for pixel as that part of the sheet drawn as one picture. WebKit runs three
  rounds, since its mistakes with views depend on timing.
- In all three, the pages as a stack, under the rules GitHub's stylesheet has for images, follow one
  another with no gap, and the text after the stack starts below it.
- With rows of the standard height, every break falls between rows, and when the rows fill the last
  page exactly, the line under the last one shows. With taller rows, each page's last row fills it, an edit above a break moves the breaks after it, and the last page's unused
  part stays transparent. With headings, the letters take a row of page 1.
- `recalc` and `check` warn of rows past the last page, of an empty page and of a row taller than a
  page. A chart sheet of two pages fills both.
- `sheet.mjs embeds` finds a stack with too few pages, one in the wrong order, one straight after
  text, one without its `<br clear="all">`, one with text straight after it, a single image of page
  1 and a missing view, and `--write` fixes each that it can.
- In the editor, page setup shows and sets the height in rows and the sheet's pages, "Fit pages to
  sheet" sets the pages the rows need, and the dashed lines mark the breaks.

## Evidence

The stack was checked on github.com on 2026-12-13, on the scratch branch `scratch/fragment-views`
(`scratch/pages.md`), with a sheet of three 801 × 440 pages. The edge between pages 1 and 2 fell on
a row line, and the edge between pages 2 and 3 cut through a line of text in a row with a fill.

| Browser | Result |
| --- | --- |
| Chrome 158, headless | No gap at either seam. Each page 801 × 440 in a wide column. |
| Firefox 161, headless | The same. |
| WebKit 27.2, Playwright, three loads of each setting | The same, on every load. |
| Safari on macOS, and on an iPad, by eye | The stack looked right. |

- **The settings.** Each headless browser ran in light and dark mode, at pixel ratios 1, 2 and 3,
  in columns from 309 to 1012 px wide. In a column narrower than the page, the pages scale down and
  still stack with no gap.
- **The comparison.** At full size, the stack matched the same sheet drawn as one picture, pixel for
  pixel. Scaled down, the rows next to a seam differed from the one picture no more than rows
  elsewhere did, which comes from thin lines being anti-aliased slightly differently. Enlarged four
  times, the text that a page edge cut through looked whole.
- **GitHub's file view** kept `align="left"` on the images and `clear="all"` on the `<br>`, and put
  each image of the stack in a paragraph of its own.
- **The forms with a gap.** Markdown images on consecutive lines left 6 px between pages, and
  `<img>` tags without `align` left 22 px, one paragraph margin. In Safari both came out cut off
  partway down the second page instead. A stack uses neither form.
- **A stack straight after text** joined that text's paragraph. In WebKit and in Safari the text
  after it then started beside pages 2 and 3 when the column was wider than the page. That is why a
  stack needs a blank line before it.

## Dropped options

- **A page height for each sheet.** The root then had no size, and WebKit draws views of different
  sizes at the wrong scale, which can change from one load to the next. It would have needed a
  disclaimer on every file that used it, and a PDF of each document for WebKit readers.
- **A PDF of each document,** made by a separate tool. With pages per sheet, WebKit needs no PDF.
  GitHub's `/markdown` API, the tool's planned renderer, can't reproduce GitHub's view of a file
  either: its `gfm` mode turns each line break within a paragraph into a `<br>`, and its `markdown`
  mode leaves task lists and alerts as plain text.

## Decisions

- One page size per file. A sheet spans a whole number of pages, 1 for a new sheet.
- The page height is a whole number of standard rows, and the default page is 20 rows.
- The last row of each page but the last fills its page, and the last row of a sheet that fills its
  last page exactly gives up a pixel, so that the line under it shows. The engine works this out
  each time it writes the file, and it stores nothing.
- Page 1 keeps the sheet's name as its view, and page k is `Name.k`.
- A sheet of several pages is embedded as a stack of `<img align="left">` tags, after a blank line,
  with a `<br clear="all">` after it, and `sheet.mjs embeds` checks and writes the stacks.

## Open points

- **Open:** in Safari, images of a sheet's pages that are not floats came out cut off partway down
  the second page, as noted above. The cause isn't known yet. A stack doesn't use such images, so
  nothing waits on this.
