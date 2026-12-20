# AGENTS.md

This file is for AI coding agents, and the people who run them, working on svg-sheet itself. It
says how the repository is built and tested, and which rules a change must keep. The
[README](README.md) says what svg-sheet is and how to use it, and [docs/](docs/README.md) holds
the detail; read both before you change anything.

If you only need to read or edit a sheet, not change svg-sheet, you don't need this file. The
README's [Commands](README.md#commands) section says how an agent edits a sheet as text, and
[the file format](docs/file-format.md) says what each line holds. To give the agents in another
repository instructions for its sheets, copy [an AGENTS.md section](docs/agents-md-section.md) into
that repository's `AGENTS.md`.

This repository is public, and everything in it is published under the Apache License 2.0
([CONTRIBUTING.md](CONTRIBUTING.md)). Write every file, commit message, issue and pull request
for a reader you don't know.

## What the repository is

A sheet is one SVG file. It is a static picture of the calculated table wherever no script runs,
and an editable spreadsheet when it is opened from disk in a browser. It also has a command line
that recalculates and checks it without a browser window. Three parts make that work:

- `engine.js` is the engine. Each sheet carries it, minified, in its engine line. It parses the
  file, runs formulas in a sandbox, writes the file back in canonical form, and in a browser adds
  the editor.
- `sheet.mjs` is the command line. It runs a pinned engine release in headless Chrome, never in
  Node.
- `build.mjs` minifies `engine.js` into `releases/<version>.min.js`, copies `guide.txt`, the guide
  for agents that every file carries on its line 4, to `releases/<version>.guide.txt`, and pins
  both sha256s in `releases.json`.

[docs/README.md](docs/README.md#files) lists every file, and draws how a release of the engine
reaches a sheet.

## Setup

- Node 22 or later, and Chrome or Chromium. Nothing needs `npm install`.
- Optional, but the tests use them when present: Firefox; librsvg and cairo for
  `tools/render-librsvg.py`, which runs under `python3`; and Playwright's WebKit
  (`npm install`, then `npx playwright install webkit`). acorn, also from `npm install`, lets
  `build.mjs` check that minifying left the tokens unchanged.

## Commands

```bash
node test.mjs                                       # every test; several minutes
node sheet.mjs check examples/*.sheet.svg           # every example is current and allowed
node sheet.mjs check docs/sheets/*.sheet.svg        # and every sheet the documents show
node sheet.mjs embeds README.md docs/*.md           # every stack of pages in the docs is whole
node sheet.mjs embeds examples/markdown-embed/*.md  # and in the example documents
npm run check:dco                                   # every commit on the branch is signed off
node build.mjs examples/*.sheet.svg                 # build and pin the engine, then upgrade the examples
```

`test.mjs` prints `ok` or `FAIL` for each check and ends with a count. It prints `skip` for a
browser or tool it can't find. A skipped browser has tested nothing, so if your change affects that
browser, install it or say in the pull request that it wasn't tested there.

Let `build.mjs` and `sheet.mjs` run to the end. Don't pipe them into `head` or anything else that
stops reading early: the process dies when the pipe closes, which can leave a file half upgraded.
After `build.mjs`, run `check` on the examples.

## Rules for the engine

- **The minifier is simple.** End every statement with a semicolon, keep each template literal on
  one line and unnested, and never write the CDATA end marker in a literal. The header of
  `engine.js` says so too.
- **The licence notice stays.** The `/*!` comment at the top of `engine.js` names the version, and
  `build.mjs` refuses one that doesn't.
- **Formulas and builders run only in the sandbox.** Nothing in Node evaluates a formula or a
  builder: no `eval`, `new Function` or `node:vm`. Parsing their text, as with acorn, is fine. The
  sandbox, its content security policy and what a sheet may load are described in
  [docs/security.md](docs/security.md). A change that loosens any of them needs a reason in that
  document, written for the people who open other people's sheets.
- **Drawings are checked against allowlists.** A figure's drawing may use only the elements and
  attributes [docs/figures.md](docs/figures.md) lists. Widen those lists only when a test shows the
  new element can't load anything or run code.
- **Every sheet carries the engine, so its size matters.** [Open items](docs/open-items.md), item
  10, tracks it. Measure the bytes of `releases/<version>.min.js`, for example with `wc -c`.
- **The editor runs inside an SVG `<foreignObject>`, where browsers differ.**
  - WebKit draws an element inside a `<foreignObject>` in the wrong place, or not at all, when it
    gives the element a layer of its own (WebKit bug 23113, open since 2009). It does so for a box
    that scrolls, a positioned box, an opacity below 1, a transform, a filter, a mask, `will-change`,
    a `<canvas>` and a `<video>`. It draws such a layer as if the root's viewBox began at 0 0, and
    takes its clicks there. Give the editor's HTML none of these. Hide the overflow and move the
    content with buttons or a wheel handler, as the sheets' tabs do, and leave every box
    unpositioned. The one exception is the textarea that holds the focus for copy and paste, whose
    opacity is 0: it is never seen.
  - The static view must look the same in librsvg as in browsers. librsvg drops a rule it doesn't
    understand, such as one with `:where()`, so keep the base style's selectors plain.
  - SMIL `begin` and `end` read a `-` or a `.` in an id as part of the timing, so a figure's ids
    use `_`.

## Versions

An engine change that changes the minified bytes needs a new version, once the current one is in
`main`, and so does a change to `guide.txt`.

1. Raise `VERSION` in `engine.js`, and the version in the licence notice.
2. Run `node build.mjs examples/*.sheet.svg`. `--repin` overwrites a pin, and is only for a version
   that isn't in `main` yet, as while its pull request is open.
3. Upgrade the documents' sheets as any repository that uses svg-sheet would, with
   `node sheet.mjs upgrade docs/sheets/*.sheet.svg`, and again after each `--repin`. Then add the
   new release's line to the builder of `docs/sheets/engine-size.sheet.svg`, with the bytes of
   `releases/<version>.min.js`, and run `node sheet.mjs build docs/sheets/engine-size.sheet.svg`
   ([Sheets in the documents](#sheets-in-the-documents)).
4. Update the documents that name the version:
   - the README's version line;
   - [docs/file-format.md](docs/file-format.md): `data-sheet` in its first paragraph, the
     engine-line example, and a sentence at the start of **Older versions** saying what changed
     and what `upgrade` changes;
   - [docs/verification.md](docs/verification.md): a sentence in its first paragraph saying what
     was checked, the new checks among its lists, and the count of checks;
   - [docs/open-items.md](docs/open-items.md), item 10, with the engine's new size.
5. Add the previous version to the loop in `test.mjs` that upgrades a sheet from every older
   version.

Once a version is in `main`, its pins and its files in `releases/` never change. Maintainers tag each version as `v0.N`, on the merge commit that brings it into `main`.

## Tests

- Every change in behaviour gets a check in `test.mjs`, and a line in
  [docs/verification.md](docs/verification.md) saying what it shows. Anything you couldn't test
  goes in that document's **Not verified** list.
- Check the editor in Chrome, Firefox and WebKit when you change it. Where the browsers draw
  differently, check pixels in a screenshot, not just the layout: a box can measure right and still
  be drawn in the wrong place.
- Check the static view in librsvg when you change what the file draws.
- Run the whole of `test.mjs` before you open a pull request. If a check fails that your change
  can't reach, run it again, and say in the pull request what failed and how often.

## Documents

- Every change a user can see goes into the document that covers it. [docs/README.md](docs/README.md)
  says which one that is.
- Write whole sentences in plain words, and say what a term means before you use it.
- A document describes the design as it is. What changed between versions goes in the **Older
  versions** paragraph of the file format. What is missing goes in the open items.
- Examples and test data are invented: no real people, companies, private projects, or data from
  outside the repository.

## Examples

The files in `examples/` are generated, and `check` fails one that isn't current. Change an
example's inputs as text, then run `node sheet.mjs recalc`. Change the builder in a file with one,
then run `node sheet.mjs build` ([builders](docs/builders.md)). Run `node build.mjs examples/*.sheet.svg`
after an engine change. Don't edit the static values, the table or the engine line by hand.

## Sheets in the documents

The figures, charts and tables that the README and `docs/` show are svg-sheet files in
`docs/sheets/`. They are this repository's own use of svg-sheet, kept as
[an AGENTS.md section](docs/agents-md-section.md) tells any repository to keep its sheets. So they
also show what each new version asks of the repositories that use svg-sheet: when one of them fails
after an engine change, theirs may too.

- **Each file is made by its builder,** which holds its figures' drawings and its tables' data. To
  change a figure, a chart or a table, change the builder as text, then run
  `node sheet.mjs build` on the file, and `check`. Don't edit what the builder makes.
- **A document embeds a sheet by its name,** as `sheets/architecture.sheet.svg#Sandbox`. Give each
  such image the alt text that `embeds --alt` writes, and `test.mjs` checks it. The README's other
  images have alt texts written for people, so don't run `embeds --write --alt` on a whole document:
  run it on a scratch document that holds only the new images, and copy their alt texts.
- **At each version, `upgrade` them,** as step 3 of [Versions](#versions) says, rather than with
  `build.mjs`, which upgrades the examples. `test.mjs` checks that they are at the current version,
  and that the engine-size table has a row for every pinned release.

## Pull requests

- Branch from `main`, with one topic per pull request. Name an engine change after its version,
  as in "Engine 0.19: boxes that would scroll, in WebKit".
- In the description, say what changes, the decisions you made and why, and what the tests show.
  Close the issue it fixes, as in `Closes #24`.
- Sign off every commit with `git commit -s`, under the identity of the person running the agent,
  never the agent's own ([CONTRIBUTING.md](CONTRIBUTING.md#commits-an-ai-agent-writes)). The `dco`
  check fails a pull request with a commit that isn't signed off.
- Maintainers merge pull requests, with a merge commit, and push tags. An agent doesn't merge, push
  to `main`, or push a tag unless a maintainer asks it to.
- Don't add a runtime dependency. The command line must run with Node and a browser alone.
- Don't commit secrets, tokens, personal data, host names, or anything taken from a private
  source.
