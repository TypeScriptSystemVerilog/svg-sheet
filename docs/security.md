# How formulas run, and what opening a sheet can do

**In a browser.** Formulas never run in the page itself. The engine starts a sandboxed iframe
(`sandbox="allow-scripts"`, so it has an opaque origin) whose content carries this policy:

```text
default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; worker-src blob:
```

The iframe starts a worker, which inherits that policy, and the formulas run in the worker. There
they have no DOM and can't navigate. A worker has no WebRTC or `sendBeacon`, and the policy refuses
fetch, XHR, WebSocket, EventSource and `importScripts`. Every sheet of a file is recalculated in
one job, since a formula can use another sheet's cells. If that takes longer than 3 s, the iframe
replaces the worker, and every formula on every sheet shows `#TIMEOUT` until the slow one is fixed.
A chart runs no formula of its own: the engine draws it from the values the sandbox returned.

**On the command line.** Nothing evaluates a formula in Node: no `eval`, `new Function` or
`node:vm`. `sheet.mjs` starts headless Chrome with no network. A dead proxy takes every request,
every host name fails to resolve, and every request the page makes is answered from memory or
refused. It loads a blank page that holds the pinned release from `releases/` and hands it the
sheet's text. The engine reads the text with `DOMParser`, so the file's own script never runs, and
then computes in the same iframe and worker as in a browser. The command line therefore runs
exactly the browser's engine, inside the browser's sandbox. `sheet.mjs embeds` starts no browser
and runs no engine: it reads a markdown document and the sheets it names as text.

**A file's builder** ([builders](builders.md)) is code too. It runs only in the same sandbox as
formulas, in a browser when the file is opened and in headless Chrome on the command line, with the
same 3 s limit, and it can do nothing that a formula can't. `sheet.mjs` never runs it in Node: it
only parses it, with acorn when that is installed, to point at a syntax error's line.

**A figure's drawing** ([figures](figures.md)) is markup that the builder writes, or that a `draw`
function writes from a sheet's values, so it is checked before it reaches the file or the page. The
engine parses it as XML in an inert document, with `DOMParser`, and accepts only a list of drawing
elements and attributes: no script, `foreignObject`, `image`, `style` element or event attribute; no
link, `href` or `url(…)`, to anything outside the figure; no style that could load a file; and no
animation of a link, a style or a handler. It refuses anything else, naming the figure and what
broke the rule, and writes what it checked, element by element, so the file holds exactly that. It
checks a drawing it reads from a file the same way, and leaves out one that breaks a rule, so the
editor never draws it and `check` fails it.

**A file of figures only** carries no engine ([files of figures
only](figures.md#files-of-figures-only)). Opened in a browser, it is a picture, and runs no script.
Its builder still runs only in the command line's sandbox, which runs the pinned release that the
file's root names.

**What opening a sheet can do.** Opening a sheet runs its script. From `file://`, Chrome and
Firefox give the page an opaque origin, so it can't read other files. A tampered engine could still:

- send out whatever is typed or pasted into it;
- send a beacon saying when it was opened;
- draw a fake login box;
- offer downloads;
- write itself into every file saved from it.

That is why the engine is pinned by its hash, and why `check` should run before a sheet from
outside is opened or committed. It is also why the sheet is meant to be opened from disk, not from
a local web server: a sheet served from one shares an origin with everything that server serves,
and could read all of it.

With a pinned engine, formulas are the remaining risk, and the sandbox keeps them off the network.
Formulas are still code, though. A formula can make other cells show values that their own
formulas don't give, for example by replacing a built-in function inside the worker. Read the
inputs block of a sheet from outside as you would read code.
