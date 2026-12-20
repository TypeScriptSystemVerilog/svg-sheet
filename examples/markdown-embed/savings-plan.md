# A savings plan

This page is a markdown document built from one file, [savings-plan.sheet.svg](../savings-plan.sheet.svg).
The file holds two sheets on pages of 801 × 440 px, 20 rows each:

- **Summary** has the inputs and the totals.
- **Plan** lists 48 months of deposits, interest and balance, and spans three pages.

Open the file in a browser to change the inputs. Then run `node sheet.mjs embeds` on this page to
check that its stack of images still lists every page of Plan.

## Summary

Summary fits on one page, so one image shows it, through its view `#Summary`.

![The savings plan's inputs and totals: a starting balance of 1,000, a monthly deposit of 200 raised to 250 from month 25, and 4.0% annual interest give deposits of 10,800, interest of 1,012.26 and a final balance of 12,812.26.](../savings-plan.sheet.svg#Summary)

## Month by month

Plan spans three pages, so it is embedded as a stack: an image for each page, through the views
`#Plan`, `#Plan.2` and `#Plan.3`. Each image is on a line of its own with `align="left"`, and a
`<br clear="all">` follows the last one, so that the pages read as one table.

In month 25 the note takes two lines, so its row is taller than the others. Month 39 then no longer
fits on page 2, so the row above it, month 38, grows to fill the page, and month 39 starts page 3.

<img align="left" src="../savings-plan.sheet.svg#Plan" alt="Plan, page 1 of 3: months 1 to 19, with a deposit of 200 a month and the balance rising from 1,203.33 to 5,198.06.">
<img align="left" src="../savings-plan.sheet.svg#Plan.2" alt="Plan, page 2 of 3: months 20 to 38. The deposit rises to 250 in month 25, and the balance reaches 9,938.14.">
<img align="left" src="../savings-plan.sheet.svg#Plan.3" alt="Plan, page 3 of 3: months 39 to 48, then the totals: deposits of 10,800, interest of 1,012.26 and a final balance of 12,812.26.">
<br clear="all">

The last page ends below the totals. Its unused part is transparent, as any page's is.
