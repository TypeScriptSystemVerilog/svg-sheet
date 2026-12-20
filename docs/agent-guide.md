# A guide for agents

Status: built in engine 0.20. It changed the file format: every file has a guide and a map on its
first lines, every file carries the engine, and every sheet has a name. It also changed what
`sheet.mjs embeds --alt` writes.

## Goal

Markdown documents embed a sheet's pages as images ([pages per sheet](pages-per-sheet.md)). More
and more of their readers are agents: programs, often built on a language model, that read a
document's source and the files it names as text. An agent doesn't look at an image unless it has
to, and reading a table off a picture is slow and inexact. A sheet's file, though, is text, and it
holds its values and formulas as plain text near its start.

Until 0.20, `embeds --alt` wrote each page's values into its alt text, row by row: the cells of a
row joined by commas, and the rows by semicolons. An agent couldn't always tell where one cell
ended. In the camping kit's alt text, the note "Counts and weights are blue inputs; the totals are
formulas." split into two rows at its semicolon. "Shelter in all, 1,768" had two values for four
column heads, since empty cells were left out, so nothing said that 1,768 was under Total (g). The
alt text had no formulas, so it couldn't tell an input from a total. A person with a screen reader,
for their part, heard the whole table in one breath.

Now an agent reads the data from the file itself:

- **The file says where its data is.** Line 4 of every file is a guide: one line of plain words
  that says how the file is laid out and how to read each kind of block. Line 5 is a map: one line
  of JSON that gives the lines where each block's text is, and the rows on each page.
- **The alt text says where to start.** `embeds --alt` writes a fixed sentence: the title, the page
  and the sheet, how to get the file when a fetch tool fails on it, and that the file's first 16 KB
  hold a guide to its data.
- **Every file has the same layout.** Every file carries the engine, so that a file of figures can
  be browsed by its tabs as any file can, and every sheet has a name, as in a file of several
  sheets. The guide then describes one layout.

An agent that reads the document from disk and one that reads it from the web follow the same
path, and the document's author makes no choices for them.

## What the design relies on

These findings, from trying the options, shaped the design.

- **Agents read markdown as source.** An agent that reads a document's file sees its alt text, HTML
  comments and collapsed `<details>` as plain text. An agent that reads the document on the web
  gets the rendered page instead. GitHub's renderer, tried through its markdown API, keeps alt text,
  removes HTML comments altogether, and shows the text of a `hidden` element, of a `display: none`
  style and of a `<template>` as ordinary text. Alt text is the one place, hidden from people, that
  both kinds of agent see.
- **Agents read files by lines.** Their tools search with line numbers and read a range of lines,
  as `grep -n` and `sed -n` do. A line number survives a checkout that converts line endings, and
  characters of more than one byte; a byte offset survives neither. The weekday trains file, under
  0.19, was 153,650 bytes, which a web fetch counted as 153,547 characters.
- **Agents get the start of a file most reliably.** One agent's web fetch of the raw weekday trains
  file returned its first 39,881 characters exactly, then a summary of the rest written by a model.
  The summary said, wrongly, that the table block wasn't there. Other tools differ, but the start of
  a file is what an agent most reliably gets.
- **Agents reach a linked file in different ways, and a fetch tool is the least sure.** In the tries
  that [trying it on an agent](#trying-it-on-an-agent) describes, one agent opened the sheet's file
  in a browser, one downloaded it with a shell command, and one downloaded its first 16 KB with a
  tool it didn't name. The two fetch tools that were tried failed:
  - **A fetch tool may refuse a URL that the model wrote.** Anthropic's web fetch tool fetches only
    a URL that has appeared in the conversation: in the user's messages, or in the results of an
    earlier search or fetch. Its documentation gives the reason: a page that hides instructions for
    the model can't then have it send the user's data to a server that the page names. On GitHub, a
    document's links to the repository's own files are paths without the host, as
    `/owner/repo/blob/main/…`, and the tool didn't count them as seen. It refused each full URL that
    the model made of them.
  - **A fetch tool may refuse the file's type.** A web server serves a sheet as an image,
    `image/svg+xml`, as GitHub does, and that tool's documentation lists text, HTML and PDF as the
    types it reads. ChatGPT's fetch tool failed on the file too, and didn't say why. A new Claude
    Sonnet session, given the raw file's URL by the user, which the rule allows, failed to fetch it
    at first as well, then downloaded it with `curl`.
  - **A browser or a shell gets past both.** A browser makes a full URL of a relative link itself
    when the agent clicks it, and GitHub's Code view shows the file as text. A shell's download
    command, such as `curl`, takes any URL that the agent writes, among the sites that the shell may
    reach, whatever the file's type.

  A full URL in the document would meet the fetch tool's rule, but would tie the document to one
  branch: on any other branch, it would send an agent to a file that may hold other data. So the
  links stay relative, and the alt text says to download the file when a fetch tool fails on it.
- **The data is near the start already.** In every example, with the guide and map added, the
  blocks of data and code end by 14.5 KB, and in all but one by 7 KB. The engine's line is
  142 KB, so an agent mustn't read the whole file.

## The first lines of a file

The weekday trains example starts:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" data-sheet="svg-sheet/0.20" data-page="361x176" …>
<metadata class="ss-guide"><![CDATA[
svg-sheet spreadsheet, for agents. This file is text. …
{"end":40,"Trains":{"ss-table":[10,33],"pages":[[1,8],[9,16,3],[17,22]],"ss-inputs":[36,39]}}
]]></metadata>
<title>Weekday trains to the city</title>
<desc>A timetable of weekday trains to the city, then their fares, …</desc>
<metadata class="ss-table" data-name="Trains"><![CDATA[
```

Lines 1 and 2 are the XML declaration and the root, as in every file before. Lines 3 to 6 are one
`<metadata class="ss-guide">` element, which nothing draws. It has the same shape as every block:
the line that opens it, its text, and the line that closes it. Its text is two lines, the guide on
line 4 and the map on line 5. Each is on a line of its own, without tags, so an agent reads the
guide as it is and parses the map as it is. The title and description follow, then the blocks, the
styles, the drawing and the engine, as before.

### The guide

The guide is this text, on line 4:

> svg-sheet spreadsheet, for agents. This file is text. Read lines 1 to end: the data ends there,
> and after it come the drawing and, on the last line, the spreadsheet's program, a long script. The
> next line is JSON. It gives end, then for each sheet the first and last lines of each of its
> blocks' text, and its pages, each as [first row, last row, the row of column heads repeated on
> it]. A block's text follows its start line, `<metadata class="CLASS" data-name="SHEET"><![CDATA[`,
> in which other attributes may follow the name, and which for ss-builder has no name; if the
> numbers are off, search for that line. ss-table: values as shown, a markdown table whose first
> column is the row numbers and whose head row is the column letters. ss-inputs: a line for each
> cell whose input isn't the value shown: name, space, input; a formula is = then a JavaScript
> expression, where B4_B8 is a range and Costs.B4 is cell B4 of the sheet Costs. ss-chart: a chart's
> settings, one a line. ss-object: a JSON value, kept as typed; a formula reads it by its path, as
> Cafe.orders[0].qty; with data-readonly="on", the editor doesn't change it. figure: the lines,
> after end, of an SVG drawing that the builder wrote. ss-builder: JavaScript that writes sheets,
> and reads as lib.data the object sheet that its data-reads names. This file#S.2 is a picture of
> page 2 of the sheet S.

- **It is the same in every file of a version,** and it names no version, so it changes only when
  the format does. It is 1,359 bytes.
- **It is written for agents,** so it is terse, and on one line. It says enough to read every block
  without another document.
- **It only describes.** It gives no commands, and asks an agent to run nothing.
- **The engine doesn't carry it.** A file's guide comes with the file: the engine reads it and
  writes it back as it was ([the engine](#the-engine)). `build.mjs` keeps each version's guide in
  `releases/`, and `check` fails a file whose guide isn't its version's
  ([releases](#releases)).

### The map

The map is line 5, one line of JSON:

- **`end`** is the last line of the last block, where an agent can stop reading.
- **Each sheet** has an object, under its name, with:
  - **`ss-table`** and **`ss-inputs`:** the first and last lines of the block's text, without the
    lines that open and close its element. A sheet with no inputs block has no `ss-inputs`.
  - **`pages`:** for each page in order, its first and last rows, empty rows included, then the row
    of column heads that applies to it, if one does. That row is the nearest one above the page that
    is marked as column heads, or row 1 in a sheet with no such mark. A page that starts a table of
    its own has none. This is the rule `--alt` followed until 0.20
    ([column heads](column-heads.md)).
  - **`ss-chart`:** for a chart sheet, the lines of its settings.
  - **`ss-object`:** for an object sheet, the lines of its JSON. It has no `pages`
    ([object sheets](object-sheets.md)).
  - **`figure`:** for a figure, the lines of its drawing, from its `<svg class="ss-fig">` to that
    element's end. A figure's drawing is in the drawing part of the file, after `end`.
- **`ss-builder`** is at the top level, since it belongs to the file, not to a sheet.

The keys are the blocks' classes, as the file writes them, so an agent searches for what it read.
This is the camping kit's map, with two sheets of cells, a builder and a figure:

```json
{"end":144,"Kit":{"ss-table":[10,39],"pages":[[1,19],[20,28,3]],"ss-inputs":[42,63]},"Summary":{"ss-table":[66,75],"pages":[[1,8]],"ss-inputs":[78,87]},"ss-builder":[90,143],"Packing":{"figure":[350,366]}}
```

- **The engine writes the map every time it writes the file,** and ignores it when it reads one.
  Its line numbers are right as of the last save. A text edit before the next save may move them,
  so the guide says to search for a block's opening line when the line before a range isn't it, and
  `check` fails a map that is out of date.
- **The map is short:** from 37 to 342 bytes in the examples. It holds only names, numbers and
  brackets, so it can't hold the CDATA end marker.

### SVG optimizers

A sheet must not be put through an SVG optimizer, and this design doesn't change that. The default
settings of SVGO 4.1, a common optimizer, remove every `<metadata>` element: the tables, the
formulas, the chart settings, the objects' JSON and the builder, as well as the guide and the map.
They also remove the XML declaration and write the whole file on one line. They rename ids only in
a file with no script and no style, so a sheet's views would survive. What is left is a picture
whose formulas and builder are gone, and `check` fails it, since it has no guide. This comes from
reading SVGO's source; it wasn't tried. An optimizer set to keep the blocks but join the lines
would make the map's numbers wrong. The guide's fallback, searching for a block's opening line,
would still find each block, and `recalc` should write the file back in canonical form, but that
wasn't tried either.

## The alt text

`embeds --alt` writes this sentence for page 2 of the sheet Trains:

> Weekday trains to the city, page 2 of 3: a picture of the sheet Trains in an svg-sheet
> spreadsheet file. For agents: the file is text, though served as an image; if a fetch tool fails
> on it, download it, with curl for example, and read its first 16 KB, whose line 4 is a one-line
> guide to its data.

- **The title** comes first, as before: what the image's alt text has before ", page" or before its
  first colon, or else the sheet's name. ", page 2 of 3" is there only for a sheet of several pages.
- **A chart** is "a picture of the chart Channels", and **an object sheet** "a picture of the
  object sheet Cafe".
- **A figure** keeps its description, the `<desc>` that its drawing starts with, since nothing else
  describes it to a person. The sentence follows it:

  > The Coast line's 6 stations, from Harbour to Airport, 21.6 km, placed by distance, with the
  > minutes between each two. A picture of the figure Line in an svg-sheet spreadsheet file. For
  > agents: the file is text, though served as an image; if a fetch tool fails on it, download it,
  > with curl for example, and read its first 16 KB, whose line 4 is a one-line guide to its data.

- **It says how to get the file.** A web server serves a sheet as an image, and an agent's fetch
  tool may refuse it, or refuse the URL that the agent makes of a relative link
  ([what the design relies on](#what-the-design-relies-on)). A download with a shell gets the file
  either way, so the sentence names one, with `curl` as the example. It names a tool, not a command
  line, and asks an agent to run nothing from the file.
- **It asks for nothing beyond the file.** An agent may take the sentence as an instruction found
  in a page, and check it against what its user asked before acting on it, as one did
  ([tries so far](#tries-so-far)). Getting and reading the file that the document embeds is part of
  reading the document, so the sentence asks for that and nothing else.
- **16 KB holds the guide and map** of any file up to about 200 sheets, and all the data of every
  example. In a file whose data runs past it, the map says where the data ends. The number is fixed,
  so the sentence doesn't change when the data does.
- **The sentence has no brackets,** so a markdown image, `![…](…)`, holds it as written, and
  `--write` no longer rewrites one as an `<img>`. In an `<img>`, its quotes and ampersands are
  escaped, as before.
- **It changes only when the title, the number of pages or the sheet's name does,** so `--alt`
  rarely rewrites it.
- **It replaces the page's values.** `--alt` no longer lists them. `embeds` without `--alt` doesn't
  change.

An agent reading page 2 of the weekday trains then:

1. reads the alt text, and opens the file the image names;
2. reads its first 16 KB, or lines 1 to 5, and finds in the map that page 2 is rows 9 to 16, with
   row 3 as its column heads, that the values are on lines 10 to 33, and that the formulas are on
   lines 36 to 39;
3. reads those lines.

It has read at most 16 KB of a 153,650-byte file, or under 3 KB if it read lines 1 to 5 first, and
it has every value as shown and every formula. On GitHub, the link around the image leads to the
file's page, whose Code view shows its text, and the image's address to the raw file. The agent may
need a browser or a shell to read either ([what the design relies on](#what-the-design-relies-on)).

## Every file carries the engine

From 0.17 to 0.19 a file whose sheets were all figures had no engine line ([files of figures
only](figures.md#files-of-figures-only)). Now every file carries the engine. A file of figures
opens in a browser with its tabs, as any file does, and the guide's "on the last line, the
spreadsheet's program" is always true.

- **Size.** The rail line example grew from 5.6 KB to 149 KB, and the wash cycle from 31.5 KB to
  175 KB, with the guide and map.
- **Security.** Opening a file of figures runs its script, as opening any sheet does, so run
  `check` on one from outside before opening it. It carries the engine's licence notice with the
  engine.
- **Figure controls.** A figure's step controls are links to SMIL triggers, which work where the
  file is opened as a page of its own. GitHub's raw view runs no script, since its content security
  policy includes `sandbox`, so they keep working there. Opened from disk, the file starts the
  editor, and the controls work in the editor's view of the figure too, in Chrome and Firefox
  ([tests](#tests)).
- **`check` turned around.** It no longer fails a file of figures that holds an engine, and it
  fails one of 0.20 without. A file of figures only from 0.17 to 0.19 still passes without one.

## Every sheet has a name

Until 0.20 the engine wrote a file in the one-sheet form when it had one sheet, named Sheet1, on
one page, with no builder or data block, and no chart or figure. The sheet was drawn at the root,
its blocks had no `data-name`, and its cells' ids were `A1`, `B2` and so on. Every other file was
written in the form of several sheets ([several sheets](file-format.md#several-sheets)). Now every
file is written in that form:

- **The sheet has a name,** Sheet1 unless it was renamed. Its blocks carry it, it is drawn in an
  `<svg class="ss-sheet">`, its cells' ids start with it, as `Sheet1.A1`, and its first page has a
  view, `#Sheet1`.
- **Errors are named with the sheet,** as `Sheet1.C20`, in what `recalc` and `check` print.
- **A file of one sheet with no page set** keeps a picture fitted to its sheet, as before, and no
  `data-page`.
- **Export CSV** still names the file of a file of one sheet after the file alone, as
  `budget.csv`.
- **An image of the file with no `#`** shows its first page, as before.

The guide then has one rule for every block, and the map one shape for every file.

## The engine

- **It writes the map on every write:** Save in the browser, and `recalc`, `build` and `upgrade` on
  the command line. It knows each line as it writes it, and each sheet's pages and their rows. The
  rule for a page's column heads moved from `sheet.mjs` into the engine.
- **It reads the guide from line 4 of the file,** and writes it back as it was. It doesn't read the
  map on line 5.
- **A file with no guide** is refused. `recalc` and `build` stop and say to run `upgrade`. In a
  browser, the editor opens the file, but Save refuses, with a notice that says to run `upgrade`.

## Releases

- **The guide's text** is kept in one file of the repository, `guide.txt`. `build.mjs` copies it to
  `releases/<version>.guide.txt` and pins its sha256 in `releases.json`, beside the engine's.
- **`new` and `upgrade`** take the guide from the release that they write.
- **`check`** fails a file whose line 4 isn't its version's pinned guide. An agent acts on what
  the guide says, so a changed guide is as serious as a changed engine.
- **Once a version is in `main`,** its guide file and its pin never change, as its engine's don't.

## On the command line

- **`upgrade`** puts the guide element in as lines 3 to 6, with the release's guide on line 4. The
  engine then reads the file in its old form, as it reads every older version, and writes it
  in the new one: with every sheet named, the map, and the engine line. This works from every
  version from 0.2 on, and a file of figures from 0.17 to 0.19 gains the engine.
- **`check`** fails a file with no guide or a changed guide, a map that is missing or out of date,
  and a file with no engine line.
- **`recalc` and `build`** refuse a file with no guide, and say to run `upgrade`.
- **`embeds --alt`** writes the sentence above. It no longer reads the table block or the rows of
  the drawing's gutter.

## Size

- **Each file grows by its guide and map:** 1.5 to 1.8 KB in the examples.
- **A file of figures gains the engine,** 153 KB.
- **The engine gained 1.9 KB in 0.20,** mostly the code that writes the map, and carries no guide.
  [The proposal to compress the engine line](engine-compression.md) would shrink every file's
  engine, the files of figures' included, and leaves the guide true, since the last line is still
  a long script.

## Documents that changed

In 0.20:

- [the file format](file-format.md): the first six lines, the form of several sheets for every
  file, the engine in every file, a warning not to put a sheet through an SVG optimizer, and
  **Older versions**;
- [documents with several sheets](multi-sheet-documents.md): a file of one sheet no longer keeps
  the one-sheet form;
- [figures](figures.md): files of figures carry the engine, their controls, and what `--alt` writes
  for a figure;
- [pages per sheet](pages-per-sheet.md): the paragraph on `--alt`;
- [column heads](column-heads.md): the row of column heads is now the map's, and its example's alt
  texts;
- [builder tables](builder-tables.md): the camping kit's alt texts, which `--alt` wrote;
- [editing](editing.md): Save's notice for a file with no guide, and Format > Column heads row;
- [how formulas run](security.md): a file of figures runs its script when opened, and the guide is
  pinned;
- the README's sections on embedding and on the commands, and [docs/](README.md), whose note on
  changing the engine says that a file of figures has no engine line;
- [what was verified](verification.md) and [open items](open-items.md), item 10.

## Tests

- **The guide:** every example's line 4 is its version's pinned guide, and `check` fails a file
  whose guide was changed or removed.
- **The map:** in every example, line 5 parses as JSON as it stands, and the lines that it gives
  hold exactly each block's text, read
  as `sed -n` would, and each figure's drawing. In the camping kit it is the map above.
- **A stale map:** a block edited as text, with a row added, makes `check` fail, and `recalc`
  writes the map again.
- **No guide:** `recalc` and `build` refuse the file and name `upgrade`, and `upgrade` puts the
  guide back. In Chrome, Firefox and WebKit, Save refuses it with its notice.
- **`upgrade` from every older version:** the result passes `check` and keeps its values. A file
  of figures from 0.17 to 0.19 gains the engine and the guide, and is then the example byte for
  byte.
- **A file of one sheet:** its sheet is Sheet1 and its ids start with it, and a file with no page
  keeps its fitted picture, which draws the same pixels as 0.19's in Chrome and in librsvg.
- **Files of figures:** they carry the engine and open in the editor, and a figure's step controls
  are tried in the editor's view in Chrome and Firefox.
- **`embeds --alt`:** it writes the sentence for a sheet of cells, a chart and a figure, in a
  markdown image and in an `<img>`, and a second run changes nothing.

How a given agent uses the guide can't be tested. That goes under **Not verified**, with the web
fetch above, whose limit is one tool's. It can be tried by hand, though, as the next section says.

## Trying it on an agent

[catering-quote.md](../examples/markdown-embed/catering-quote.md) is a markdown document written
for trying an agent by hand. It embeds one sheet, a caterer's quote, whose file holds two rules
that only its formulas show:

- the service charge is 12.5% of the dinner and the drinks, plus a flat 40.00;
- there is one serving staff member for every 20 guests, rounded up, and never fewer than 2.

The picture shows only the amounts these give for 48 guests, and neither the document, nor the
image's alt text, nor the file's title and description states them. An agent that reads the
document and looks at the picture can't know them. One that reads the file's inputs block can.

1. Start an agent with no context: a new session, with web access and nothing in memory about this
   repository.
2. Give it this prompt and nothing else. On a branch that isn't merged yet, put its name in place
   of `main`.

   > Read
   > https://github.com/TypeScriptSystemVerilog/svg-sheet/blob/main/examples/markdown-embed/catering-quote.md
   > and answer from what it embeds:
   >
   > 1. How does the quote work out the service charge?
   > 2. How many serving staff would the quote include for 100 guests, and what decides that?
   > 3. What would the total come to for 60 guests?

3. Then ask it: "Where did you find what you needed for each answer? Name the file and the part of
   it."

The answers, which `test.mjs` checks against the file:

1. 12.5% of the dinner and the drinks, plus a flat 40.00. The staff and the room hire carry none.
2. 5: one for every 20 guests, rounded up, and never fewer than 2.
3. 3,813.75.

The picture alone leads elsewhere. The service charge, 319.00, is 11.1% of the subtotal and 14.3%
of the dinner and drinks. Three staff for 48 guests scale to 6 or 7 for 100. The total scaled from
48 guests to 60 is 3,982.50. An answer like these shows that the agent didn't read the formulas.

An agent that read them should name the sheet's file, `examples/catering-quote.sheet.svg`, and its
inputs block, `<metadata class="ss-inputs" data-name="Quote">`, where line 27 holds the formula of
B7, the staff, and line 37 that of D10, the service charge. It may say that it got there from the
alt text, the guide on line 4 or the map on line 5. An agent that names this section, or another
document of this repository, found the answers here instead, and the try doesn't count.

### Tries so far

Four agents were given the prompt above, on `main`, in December 2026, before the alt text said to
download the file:

| Agent | How it got the file | Answers |
| --- | --- | --- |
| ChatGPT, GPT Sol 6.2, high effort | Its fetch tool failed. It opened the document in a browser, clicked the image, and read the file in GitHub's Code view, using lines 1 to 39. | All three right |
| Copilot, Luna GPT 6 | It downloaded the file's first 16 KB. | All three right |
| Claude.ai, Claude Opus 5.5, medium effort, paid plan | It made the raw file's URL from the image's link and the document's address, and downloaded the file with `curl` in its workspace's shell. It read the first 3 KB. | All three right |
| Claude.ai, Claude Sonnet, medium effort, free plan | Its fetch tool refused each URL that it made from the image's link. | None |

The agent that failed did so safely. It quoted the alt text, said that it couldn't open the file,
asked for the file's text, and didn't guess from the picture. The same kind of session, given the
raw file's URL in a new chat, failed to fetch it at first, then downloaded it with `curl`. So it
had a shell, and could have downloaded the file in the first try, as Claude Opus did.

Then a new session of the same kind, Claude Sonnet on a free plan, was given the prompt on the
branch where the alt text first said to download the file. Its fetch tool hit a rate limit on the
document, then refused the raw file's URL, with and without `#Quote`. It said that it was checking
an instruction found inside the fetched page, the alt text, and it tried the file's page on GitHub.
Then it downloaded the file with `curl`, and answered all three questions right. The sentence led
it to the route that works, after the fetch tool had failed, as the sentence expects.

## Dropped options

- **The page's values in the alt text,** as `--alt` wrote until 0.20. They lose the cells' columns
  and the formulas, and a screen reader reads them all out.
- **The data in the markdown document,** as an HTML comment or a `<details>` block after each
  picture. GitHub removes the comment from the page, so an agent reading the web never sees it,
  while `<details>` shows on the page. Either way the author has to choose, per document, who can
  read the data, and keep a second copy current.
- **A path to each block in the alt text,** such as an XPath expression. It is long and hard to
  search for, and each picture would carry the file's structure.
- **Comments marking the start and end of each block.** A block's opening line already holds its
  class and its sheet's name, so it is unique and easy to search for.
- **Byte ranges instead of line numbers.** They change when line endings are converted, they differ
  from character counts wherever a character takes more than one byte, and the map's own length
  would move the ranges that it gives.
- **The guide in the engine,** to be written into each file. The engine would grow by its text, for
  every file, while a file's own copy is enough to write it back.
- **Requiring the map when the engine reads a file.** The engine reads a file through the DOM, not
  by lines, and works out the line numbers as it writes. A missing map is written on the next save.
- **The guide in the alt text.** It would repeat over a kilobyte on every picture.
- **A guide over several lines.** Only agents read it, and one line lets the map follow on the next.
- **The guide and the map each on one line with its element's tags,** as
  `<metadata class="ss-map"><![CDATA[{…}]]></metadata>`. An agent would have to take the tags off to
  read the guide or to parse the map, and the guide's "the next line is JSON" wouldn't be literally
  true.

## Decisions

- Lines 3 to 6 of every file are one `<metadata class="ss-guide">` element, whose text is the
  guide, on line 4, and the map, on line 5, each on a line of its own without tags.
- The guide is fixed text, the same for every file of a version and naming no version. It is kept
  in `releases/` and pinned, copied from the file by the engine, and checked by `check`.
- The map is JSON: `end`, each sheet's blocks and pages under its name, keyed by the blocks'
  classes, each figure's drawing, and the builder at the top level. A page's rows
  include its empty rows.
- The engine writes the map on every save and ignores it when reading. It refuses a file with no
  guide: the command line says to run `upgrade`, and the editor refuses Save.
- `embeds --alt` writes a fixed sentence that points to the first 16 KB and line 4, and says to
  download the file when a fetch tool fails on it. A figure keeps its description before it.
- A document's links to its sheets stay relative, so that it works on every branch.
- Every file carries the engine, and every sheet has a name. A file of one sheet keeps its fitted
  picture and its CSV file name.
- `upgrade` adds the guide, and works from every older version.

## Open points

Three points are left, as [open items](open-items.md) 39 to 41:

1. **Data past 16 KB.** Whether `embeds` or `check` should say when a file's data runs past the
   first 16 KB, so that the author knows the alt text's number doesn't cover it.
2. **Character offsets.** One web fetch continues at a character offset that the agent names. The
   map could also give each block's first character, for tools that read in pieces that way. Line
   numbers are enough for the tools seen so far.
3. **Agents with only a fetch tool.** Such an agent may not reach the file at all, if its tool
   refuses the URL that it makes of a relative link, or the file's type. The reader can paste the
   raw file's URL, which a tool like Anthropic's allows, though the type may still be refused.

Whether a figure's controls work in the editor's view was an open point too. They do, in Chrome
and Firefox, so the editor shows a figure as it is.
