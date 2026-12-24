# Open items

Each item keeps its number. A closed item stays in the list with the date it was closed and the
engine version that closed it, and a new item goes at the end.

1. **Open:** Continuing a series when filling, such as 1, 2, 3 or Jan, Feb, Mar. Today fill copies.
2. **Open:** Copying and pasting formulas inside a sheet, with their references moved. Today Copy
   puts values on the clipboard, as Excel's text format does, and Fill copies formulas.
3. **Closed (2026-12-10, engine 0.4):** Text that ran past its column covered the cell to its
   right even when that cell wasn't empty. Engine 0.4 cuts it off there, as Excel does
   ([the file format](file-format.md)).
4. **Closed (2026-12-10, engine 0.5):** The formula bar showed one line of a cell with line
   breaks at a time. Engine 0.5 can expand it to show them all, as Excel can
   ([editing](editing.md)).
5. **Open:** A preview of the image view while editing. The editor always shows the headings and
   the grid, so to see the picture, open the saved file through `<img>` or render it.
6. **Open:** Named cells. Version 0.8 has only A1 references, on a formula's own sheet or another.
7. **Open:** Whether to accept Excel's `D4:D8` for ranges by rewriting it before evaluation. It
   clashes with JavaScript's `? :`, which is why ranges are written `D4_D8`.
8. **Closed (2026-12-11, engine 0.6):** Italic, font size, text colour and alignment were a
   `style` or `data-align` edited as text. Engine 0.6 sets them from the Format menu, and a larger
   font size makes its row taller, as in Excel ([editing](editing.md)).
9. **Open:** A per-cell timeout. Today one slow formula sets every formula to `#TIMEOUT`.
10. **Open:** The engine adds 153.6 KB to every file. The chart shows its size in each release,
    and the table under it what each release added. Each example is 159 to 186 KB in all, and the
    savings plan, with 50 rows of formulas, 199 KB. A minifier that renames identifiers and
    rewrites code, terser, makes the engine 18% smaller; compressing it would make it 53% smaller
    (item 37). A file with several sheets carries the engine once for all of them. From 0.20 a file
    of figures only carries it too, so that it opens with its tabs: the rail line, 5.6 KB under
    0.19, is 161 KB.

    ![The engine's size in KB in each release: a picture of the chart Growth in an svg-sheet spreadsheet file. For agents: the file is text, though served as an image; if a fetch tool fails on it, download it, with curl for example, and read its first 16 KB, whose line 4 is a one-line guide to its data.](sheets/engine-size.sheet.svg#Growth)

    ![The engine's size in bytes in each release, and what each release added: a picture of the sheet Releases in an svg-sheet spreadsheet file. For agents: the file is text, though served as an image; if a fetch tool fails on it, download it, with curl for example, and read its first 16 KB, whose line 4 is a one-line guide to its data.](sheets/engine-size.sheet.svg#Releases)

11. **Open:** A save from Firefox may, rarely, differ from `recalc` in Chrome. Number formatting is
    exact in both, but `Math` functions may differ in the last bit. `check` would flag such a file.
12. **Open:** A formula that uses `Date.now()` or `Math.random()` makes `check` fail every time.
    Nothing warns about it yet.
13. **Open:** Running `check` and the tests in CI.
14. **Open:** A number too wide for its column runs over the cells beside it, even ones that aren't
    empty. Excel shows `####` instead. Cutting it off, as text is, would show another number.
15. **Open:** Text that runs on over an empty cell with a fill is hidden under the fill when the
    cell is to its right, since columns are drawn left to right. Excel draws the text over the
    fill.
16. **Open:** Setting the expanded formula bar's height by dragging its bottom edge, as in Excel.
    Today the height follows the input with the most lines in the sheet, from 3 to 10 lines.
17. **Open:** A line too long for the formula bar runs past its right edge, even when the bar is
    expanded. Excel wraps it, so its expanded bar shows a long formula whole.
18. **Open:** A font size set by a class, such as the examples' 16 px `.title`, doesn't make its row
    taller; only a font size in the cell's `style` does. The engine would have to read the sheet's
    CSS to know it.
19. **Open:** Text sits at the top of a row that is taller than it needs, beside a larger font or a
    value with more lines. Excel puts it at the bottom by default, and can set it to the top or
    the middle.
20. **Open:** A fill covers the grid lines on its cell's right and bottom, but not on its top and
    left, so a block of white cells is open on two sides. Excel's fill hides all four. Covering
    them would mean drawing every fill before any border, or a fill would hide the border that
    the cell above or to the left draws.
21. **Closed (2026-12-12, engine 0.7):** Export CSV named its file `budget.sheet.csv` for
    `budget.sheet.svg`. Engine 0.7 names it `budget.csv`, and `report-Costs.csv` for the sheet
    Costs of a file with several ([editing](editing.md)).
22. **Closed (2026-12-13, engine 0.8):** Formulas that refer to another sheet's cells. A formula
    names them as `Costs.B4` and `Costs.B4_B8`, which are JavaScript, where Excel writes
    `Costs!B4` ([formulas](formulas.md)).
23. **Open:** Keys to move between sheets, as Excel's Ctrl+Page Up and Ctrl+Page Down, which
    browsers keep for their own tabs.
24. **Closed (2026-12-13, engine 0.9):** Charts. Each chart is a sheet of its own, with its own
    view, which the engine draws: column, line and scatter ([chart sheets](chart-sheets.md)).
25. **Open:** Charts in dark mode, labels on a chart's points or columns, and a tooltip in the
    editor ([chart sheets](chart-sheets.md#open-points)).
26. **Closed (2026-12-13, engine 0.10):** A sheet longer than its page was cut off, so tables of
    very different heights needed a file each. A sheet now spans as many pages as it needs, each
    with its own view, and a markdown document embeds it as a stack of images, which
    `sheet.mjs embeds` checks ([pages per sheet](pages-per-sheet.md)).
27. **Open:** In Safari, images of a sheet's pages that are not floats come out cut off partway down
    the second page ([pages per sheet](pages-per-sheet.md#open-points)). A stack doesn't use them.
28. **Closed (2026-12-13, engine 0.11):** A page could end on a group's label row, with the rows
    it names on the next page. A row can now be kept with the next
    ([keep with next](keep-with-next.md)).
29. **Closed (2026-12-13, engine 0.12):** A sheet made by a script needed the script kept beside it,
    in step with it by hand. The script can now live in the file as its builder, and the engine
    marks each built sheet in sync with it or not ([builders](builders.md)).
30. **Closed (2026-12-13, engine 0.14):** `embeds --alt` read row 1 out again at the top of each
    later page, as the column heads, though many sheets start with a title. A row can now be
    marked as column heads, and `--alt` reads out the nearest marked row above each later page
    ([column heads](column-heads.md)).
31. **Open:** The pictures of a sheet's later pages don't show its column heads
    ([column heads](column-heads.md#open-points)).
32. **Closed (2026-12-14, engine 0.15):** Builders that made tables each carried their own copy of
    the same helpers: text widths, columns fitted to their text, and rows of titles, notes, heads,
    bands and totals with their marks. `lib` now has them, a builder can leave its columns to fit
    and set the file's styles and grid, and the grid no longer runs through text that runs over a
    column's line ([builder tables](builder-tables.md)).
33. **Closed (2026-12-14, engine 0.16):** A builder that fitted its columns sized its page with
    copies of the engine's rules for column widths and row heights. A builder can now leave the
    page to fit, with a widest width it allows ([builder tables](builder-tables.md#pages-that-fit)).
34. **Closed (2026-12-14, engine 0.17):** A figure that a program drew lived in a file of its own
    beside its program, often in another language, kept in step by hand. A figure is now a sheet
    that the file's builder draws, checked and written by the engine ([figures](figures.md)).
35. **Closed (2026-12-14, engine 0.17):** A sheet, chart or figure that used a diverged sheet's
    values showed them with no notice. The status now follows the data to every page whose values
    use a changed cell ([out of sync through data](figures.md#out-of-sync-through-data)).
36. **Open:** A figure's numbers are written with 2 decimals so that browsers agree, as item 11
    needs, but no test saves a figure from the editor in Firefox and checks it in Chrome; the
    command line draws every figure in Chrome.
37. **Open:** The engine line could carry the engine compressed, with a small loader that
    decompresses it in the browser. The line would hold 65.9 KB instead of 140.2 KB, and each
    example file would be about half its size. The editor would then need Firefox 113 and Safari
    16.4 or later, and would start a moment after the page loads. [Compressing the engine
    line](engine-compression.md) proposes the design.
38. **Closed (2026-12-19, engine 0.20):** `embeds --alt` wrote a page's values into its alt text,
    where an agent couldn't always tell one cell or row from the next, or an input from a formula,
    and a screen reader read the whole table out. Every file now carries a guide for agents and a
    map of its lines on its first lines, and the alt text points to them
    ([a guide for agents](agent-guide.md)).
39. **Open:** `embeds` and `check` don't say when a file's data runs past its first 16 KB, which
    the alt text tells an agent to read. In the examples it ends by 14.5 KB.
40. **Open:** The map gives lines, not characters. A tool that reads a file in pieces from a
    character offset can't go straight to a block, though it can still search for the block's
    opening line.
41. **Open:** An agent whose only way onto the web is a fetch tool may not reach a sheet that a
    document embeds. Anthropic's web fetch tool refuses a URL that the model wrote, and on GitHub a
    document's links to the repository's files are paths without the host, which it didn't count as
    seen. A web server also serves a sheet as an image, a type that the tool's documentation doesn't
    list. The alt text says to download the file instead, which needs a shell; in one try, it led an
    agent whose fetch tool had failed to do that. Full URLs in the document would meet the tool's
    rule, but would send an agent on another branch to the wrong file. A reader can paste the raw
    file's URL, which the rule allows ([a guide for
    agents](agent-guide.md#what-the-design-relies-on)).
42. **Open:** An object sheet holds JSON data, which formulas, figures and the builder read by its
    path, but the editor shows it only as text. Phase 1 of [object sheets](object-sheets.md), built
    in 0.21, made JSON a sheet of its own, edited as text in the browser, and the builder's data one
    such sheet. Phase 2, a proposal, would lay out JSON that has a schema, which a sheet of cells
    holds, in rows, and edit it through that layout.
43. **Open:** WebKit draws HTML inside a `<foreignObject>` in the wrong place, or not at all, when
    it gives an element a layer of its own, as it does for a box that scrolls or a positioned box
    (WebKit bug 23113, open since 2009). So none of the editor's boxes scrolls itself. The tabs move
    with buttons and the wheel. The object sheet's box and the expanded formula bar move with the
    wheel and the caret, and show nothing to say they hold more (item 44). The menu's lists are
    unpositioned for the same reason. WebKit's layer-based SVG engine draws these cases right, but
    it is behind a setting. Once a Safari release turns it on, these workarounds can be looked at
    again, though older Safari keeps the bug.
44. **Open:** The object sheet's box and the expanded formula bar show nothing to say they hold
    more than fits, only text cut off at an edge, and a cut that falls between two lines hides even
    that. They could show a thin scrollbar drawn in SVG over the box, since WebKit draws SVG in the
    right place even where it misplaces HTML (item 43): at the right edge, and at the bottom edge
    for the object sheet's long lines. It would show only when there is more, its size and place
    would say how much there is and where the box is in it, and it would drag. It might add 0.5 to
    1 KB to the engine. A fade at the edge where more lies, or a count of lines in the status line,
    would cost less, but say less.
45. **Open:** The guide on line 4 says that the engine is "on the last line", and
    [a guide for agents](agent-guide.md#every-file-carries-the-engine) and [figures](figures.md)
    say that this holds for every file. The engine is on the line before the last; the last line is
    the root's `</svg>`. An agent that drops a file's last line to leave out the engine still reads
    it. The next version that changes `guide.txt` should say "on the line before the last", and
    those two documents should follow.
