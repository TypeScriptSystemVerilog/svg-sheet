# Pages of one sheet, stacked: a scratch experiment

Not for merging. `pages.sheet.svg` is one sheet of 50 rows on three pages of 801 × 440 px. Each
page has a view the size of the root: `#Costs`, `#Costs.2` and `#Costs.3`. The edge between pages
1 and 2 falls on the line under a row. The edge between pages 2 and 3 cuts through the first line
of text in the yellow row.

## 1. The stack

Each page is an `<img align="left">` on its own line, and a `<br clear="all">` follows the last
one. The three pages should read as one picture, with no gap and no line at either edge, and each
page should be 801 × 440 px when the column is wide enough.

<img align="left" src="pages.sheet.svg#Costs" alt="1: Costs, page 1 of 3">
<img align="left" src="pages.sheet.svg#Costs.2" alt="1: Costs, page 2 of 3">
<img align="left" src="pages.sheet.svg#Costs.3" alt="1: Costs, page 3 of 3">
<br clear="all">

This sentence should start below the stack.

## 2. The same sheet as one picture, for comparison

`pages-whole.svg` draws all three pages as one picture of 801 × 1320 px. The stack above should
look the same.

<img src="pages-whole.svg" alt="2: the whole sheet">

## 3. Control: markdown images on consecutive lines

A gap of about 6 px is expected between the two pages.

![3: Costs, page 1](pages.sheet.svg#Costs)
![3: Costs, page 2](pages.sheet.svg#Costs.2)

## 4. Control: `<img>` tags without `align`

A gap is expected here too.

<img src="pages.sheet.svg#Costs" alt="4: Costs, page 1">
<img src="pages.sheet.svg#Costs.2" alt="4: Costs, page 2">

## 5. The stack straight after a line of text

No blank line separates the stack from the line of text before it, so the images and the `<br>`
fall into that line's paragraph. Expected: the stack is the same, but WebKit may start the next
sentence beside pages 2 and 3.
<img align="left" src="pages.sheet.svg#Costs" alt="5: Costs, page 1 of 3">
<img align="left" src="pages.sheet.svg#Costs.2" alt="5: Costs, page 2 of 3">
<img align="left" src="pages.sheet.svg#Costs.3" alt="5: Costs, page 3 of 3">
<br clear="all">

This sentence should start below the second stack.
