# svg-sheet documentation

The [README](../README.md) says what svg-sheet is and how to use it. These documents hold the
detail:

| Document | What it covers |
| --- | --- |
| [The file format](file-format.md) | What a sheet's file holds, line by line, and how a diff of it reads. |
| [Formulas](formulas.md) | References, ranges, references to other sheets, paths into an object sheet's data, functions, errors, and how references move. |
| [Editing in a browser](editing.md) | Every menu item and key of the editor. |
| [How formulas run](security.md) | The sandbox, the command line's browser, and what opening a sheet can do. |
| [Documents with several sheets](multi-sheet-documents.md) | The design of multi-sheet documents, and why every page has one size. |
| [Chart sheets](chart-sheets.md) | Charts, each a sheet of its own: making them, their settings, how they are drawn, and why. |
| [Pages per sheet](pages-per-sheet.md) | A sheet that spans several pages, where its rows break, and embedding it in markdown as a stack of images. |
| [Keep with next](keep-with-next.md) | Marking a row, such as a group's label, to stay on the same page as the row below it. |
| [Column heads](column-heads.md) | Marking a table's row of column heads, which a later page's alt text reads out again. |
| [Builders](builders.md) | A script inside the file that makes some of its sheets, and how the engine keeps track of whether they still match it. |
| [Builder tables](builder-tables.md) | Text widths, columns that fit their values, the grid under spilled text, and `lib.table`, which makes a table row by row. |
| [Figures](figures.md) | Figures that the builder draws, each a sheet: what a drawing may hold, figures drawn from sheets, files of figures only, data from outside the file, animated figures, and the status that follows a sheet's data to every page that uses it. |
| [An AGENTS.md section](agents-md-section.md) | A section to copy into the `AGENTS.md` of a repository that embeds svg-sheet files in its markdown documents, telling AI coding agents how to read, change, check and embed them. |
| [A guide for agents](agent-guide.md) | The guide and the map on the first lines of every file, which tell an agent where the data is, and the alt text that points to them. |
| [Compressing the engine line](engine-compression.md) | A proposal, not built yet: carrying the engine compressed, at about half its size, with a loader that decompresses it in the browser. |
| [Object sheets](object-sheets.md) | JSON data as a sheet of its own, edited as text and read by formulas, figures and the builder by its path, built in 0.21; and a proposal, not built yet, to lay it out in rows from a schema that a sheet of cells holds. |
| [What was verified](verification.md) | What the tests check, in which browsers, and what isn't verified. |
| [Open items](open-items.md) | What is missing or could be better. |

## Files

![How a release of the engine reaches a file. build.mjs minifies engine.js, keeping its licence notice, and copies guide.txt, into releases/<v>.min.js and releases/<v>.guide.txt, and pins the sha256 of both in releases.json, where a pin never changes once it is in main. sheet.mjs runs the pinned release in headless Chrome for recalc, build and check. upgrade writes the engine and the guide into a .sheet.svg file, whose line 4 holds the guide and whose engine line names its version and sha256. check compares the file's engine line with the pins, and accepts only a pinned one. A picture of the figure Release in an svg-sheet spreadsheet file. For agents: the file is text, though served as an image; if a fetch tool fails on it, download it, with curl for example, and read its first 16 KB, whose line 4 is a one-line guide to its data.](sheets/files.sheet.svg#Release)

| File | What it is |
| --- | --- |
| `engine.js` | The engine's source: the parser, the sandboxed evaluator, the canonical writer and the editing layer with its menu. |
| `build.mjs` | The build step. It minifies `engine.js` to one line in `releases/<version>.min.js`, keeping the licence notice, and pins its sha256 in `releases.json`. Given sheets, it also puts the new engine into them. |
| `releases.json`, `releases/` | The pinned engine releases, and from 0.20 each one's guide for agents. `check` accepts only these. |
| `guide.txt` | The guide for agents, one line, that every file carries on its line 4 ([a guide for agents](agent-guide.md)). `build.mjs` pins it with the engine. |
| `sheet.mjs` | The command line: `recalc`, `check`, `new`, `build`, `upgrade`, `show`, `csv` and `embeds` ([commands](../README.md#commands)). |
| `chrome.mjs` | A small driver for headless Chrome over the DevTools protocol, with no dependencies. The command line and the tests use it. |
| `firefox.mjs` | A small driver for headless Firefox over WebDriver BiDi, with no dependencies. The tests use it. |
| `test.mjs` | The tests ([verification](verification.md)). They use Chrome, and Firefox, librsvg and Playwright's WebKit where they are installed. |
| `examples/` | The example sheets ([Examples](../README.md#examples)), with a table of which examples use which features in `examples/README.md`, and in `examples/markdown-embed/`, markdown documents that embed them. |
| `docs/` | These documents. |
| `docs/sheets/` | The figures, charts and tables these documents and the README show, as svg-sheet files, each made by its builder. This repository keeps them as [an AGENTS.md section](agents-md-section.md) tells any repository to keep its sheets ([AGENTS.md](../AGENTS.md#sheets-in-the-documents)). |
| `.gitattributes` | Keeps every `*.sheet.svg` in LF line endings, which `check` needs. |
| `tools/render-librsvg.py` | Renders a sheet to PNG and PDF with librsvg, to check the static view outside a browser. |
| `AGENTS.md` | How to build, test and send a change, for AI coding agents and the people who run them. |
| `scripts/check-dco.sh`, `.github/workflows/dco.yml` | The check that every commit in a pull request is signed off ([CONTRIBUTING.md](../CONTRIBUTING.md)). |

The command line needs Node 22 or later and Chrome or Chromium. The tests also use Firefox if it is
installed. Nothing needs `npm install`. The two development dependencies are optional. With acorn,
`build.mjs` checks that minifying left the token stream unchanged. With Playwright, after
`npx playwright install webkit`, the tests also check the pictures in WebKit, Safari's engine.

**Changing the engine.** `build.mjs` refuses to pin a version that is already pinned to other
bytes. Raise `VERSION` in `engine.js` for every engine change once a version has been published.
`--repin` overwrites a pin, and is only for a version nobody else has yet. Every sheet then needs
`upgrade`, which changes its engine line, and its root line and base style line when the new
version changes them. From 0.20 it also puts in the guide for agents, which `build.mjs` copies
from `guide.txt` to `releases/<version>.guide.txt` and pins beside the engine. A file of figures
only from 0.17 to 0.19 has no engine line, and `upgrade` gives it one.
