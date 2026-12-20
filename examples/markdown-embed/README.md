# Markdown documents that embed sheets

Each document here embeds pages of the example sheets in the folder above as images, as
[pages per sheet](../../docs/pages-per-sheet.md) describes. A page is embedded through its view,
after the `#`, and a sheet of several pages as a stack of images, one for each page, followed by
`<br clear="all">`.

| Document | What it embeds |
| --- | --- |
| [catering-quote.md](catering-quote.md) | One sheet of one page, as a markdown image. Its file holds two rules that only its formulas show, for trying an agent ([a guide for agents](../../docs/agent-guide.md#trying-it-on-an-agent)). |
| [sales-review.md](sales-review.md) | A table and two charts from one file of three sheets, each through its own view. |
| [packing-list.md](packing-list.md) | A sheet of two pages as a stack of images, and a figure that the file's builder draws. |
| [savings-plan.md](savings-plan.md) | A sheet of three pages as a stack, and a second sheet of one page. |

## Alt text

The first three documents use the alt text that `node sheet.mjs embeds --write --alt` writes: the
image's title, what it is a picture of, and a sentence that tells an agent that the file is text
and that its first 16 KB hold a guide to its data
([the alt text](../../docs/agent-guide.md#the-alt-text)). The savings plan's alt texts are written
by hand for people instead, and say what each page shows.

## Checking them

`embeds` checks that every stack lists every page of its sheet, in order, and `--alt` that each
alt text is the one it writes. `test.mjs` runs both.

```bash
node sheet.mjs embeds examples/markdown-embed/*.md
node sheet.mjs embeds --alt examples/markdown-embed/catering-quote.md examples/markdown-embed/sales-review.md examples/markdown-embed/packing-list.md
```
