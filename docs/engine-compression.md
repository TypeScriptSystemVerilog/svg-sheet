# Compressing the engine line

Status: a proposal, not built yet, and not planned for an engine version yet. [Open
item 37](open-items.md) tracks it. Nothing in it has been built or run. The sizes were measured on
the 0.19 release with Node's zlib, and the loader below was written only to measure its length.

## Goal

Every file with sheets of cells or charts carries the engine on the line before its last, and from
0.20 every file does
([the engine line](file-format.md#the-engine-the-canonical-form-and-older-versions)). In 0.19 that
line holds 140,236 bytes of minified code. In the weekday trains example, which is
153,650 bytes in all, that is 91% of the file: its data and its picture take 13,276 bytes.

This proposal carries the engine compressed. Compressing here means deflate, the method that zip
and gzip use. Its output is bytes, so the line holds it in base64, a way of writing any bytes as
text with 64 characters, 4 characters for every 3 bytes. The line keeps the licence notice as text,
then holds a small loader and the compressed engine. When the file is opened in a browser, the
loader decompresses the engine and runs it. The line would hold 65,887 bytes, 53% less than today,
and each example file would be about half its size.

Two more things follow:

- Base64 uses only letters, digits, `+`, `/` and `=`. The compressed engine can't hold the CDATA end
  marker `]]>`, `</script` or `<!--`, which the minified code must avoid today.
- Words in the engine's code, such as `ss-table`, no longer appear in the file as text. A search of
  a sheet's text for one of them, by a person or by an agent reading the file, finds only the
  sheet's own blocks.

## The engine line

```xml
<script data-engine="svg-sheet/0.N" data-sha256="…"><![CDATA[/*! svg-sheet engine 0.N | Licensed under the Apache License 2.0, … */(async()=>{…atob("eNq8vWl7…")…})();]]></script>
```

The line holds three parts, in this order:

1. **The licence notice,** as text, as today. A sheet passed on still carries the engine's licence
   and its disclaimer of warranty where anyone can read them.
2. **The loader,** about 300 bytes of JavaScript.
3. **The compressed engine,** as one string inside the loader. It is the minified engine after its
   notice, compressed with deflate at level 9, then written in base64. The compressed bytes are in
   the zlib format, which puts a 2-byte header before them and a 4-byte checksum after them.

The `data-engine` and `data-sha256` attributes keep their meaning: the version, and the sha256 of
the text between `<![CDATA[` and `]]>`. That text is now the notice, the loader and the compressed
engine, so the sha256 still covers the notice.

### The loader

A draft, 293 bytes, with `PAYLOAD` in place of the compressed engine:

```js
(async()=>{const me=document.currentScript,b=Uint8Array.from(atob("PAYLOAD"),c=>c.charCodeAt(0)),code=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("deflate"))).text(),s=document.createElementNS(me.namespaceURI,"script");s.textContent=code;me.after(s);s.remove();})();
```

It takes four steps:

1. It notes its own script element. `document.currentScript` gives that only while the script
   starts, so the loader reads it before it waits for anything.
2. It decodes the base64 into bytes, with `atob`.
3. It decompresses the bytes with `DecompressionStream`, which browsers have built in, so nothing
   is loaded.
4. It runs the engine by adding a script element that holds the engine just after its own, then
   removes that element. The new element is in the loader's namespace: SVG in a sheet opened from
   disk, and HTML in the command line's page. The engine runs as the file's own script runs today,
   with no `eval` or `new Function`.

## What changes in the engine

- **Finding its own line.** The engine writes a saved file's engine line from its own script
  element: its `data-engine` and `data-sha256` attributes, and its text. Today it finds that element
  as `document.currentScript`. Run by the loader, that would be the added element, which holds the
  decompressed engine and has no attributes. The engine would find the element that has
  `data-engine` instead, so that a saved file carries the same compressed line it was opened with.
- **Starting a moment later.** Decompressing is asynchronous, so the engine starts just after the
  page has loaded, not while it loads. In a browser, the editor appears a moment later. The
  command line and the tests use the engine's `SvgSheet` object as soon as the page has loaded, so
  they would wait for it to exist first.
- **The minifier stays as it is,** with its rules. Its check that the minified code holds no `]]>`,
  `</script` or `<!--` then matters only for the notice and the loader, since base64 can't hold
  them.

## Building and pinning

`build.mjs` would:

1. minify `engine.js` to `releases/<version>.min.js`, as today;
2. compress the code after the notice with `node:zlib`, which is part of Node, and write the line's
   whole text, the notice, the loader and the compressed engine, to `releases/<version>.packed.js`;
3. check that decompressing the packed engine gives the code in `releases/<version>.min.js`, byte
   for byte;
4. pin the packed text's sha256 in `releases.json`, since that is the text a file carries and its
   `data-sha256` states.

A later version of zlib may compress the same code to other bytes, so a packed release can't
always be rebuilt byte for byte. It doesn't need to be. As today, a release's files never change
once its version is in `main`. To check a release, decompress it and compare it with the code that
`build.mjs` makes from `engine.js` at the version's tag.

The build needs nothing beyond Node: no `npm install` and no new development dependency.

## On the command line

`sheet.mjs` would run a packed release as a file carries it, loader and all, in its headless
Chrome, and wait for the engine to start before it hands it a sheet. The command line would then
still run exactly the browser's engine, as [How formulas run](security.md) says, and every command
would exercise the loader. Releases before the first packed one keep their lines, and `sheet.mjs`
runs each one as it is. `check` compares a file's engine line with its pinned line, as today, and
`upgrade` replaces a file's engine line with the pinned packed one.

## Browsers

According to MDN's browser compatibility data, `DecompressionStream` with deflate's zlib format
arrived in Chrome 80, Firefox 113 and Safari 16.4. The engine already uses `Object.hasOwn` in the
formula sandbox, which needs Chrome 93, Firefox 92 and Safari 15.4. So the loader would raise the
version the editor needs in Firefox, from 92 to 113, and in Safari, from 15.4 to 16.4. Both of those
were released in the spring of 2023. Chrome's stays where it is.

| Feature | Chrome | Firefox | Safari |
| --- | --- | --- | --- |
| `Object.hasOwn`, which the engine uses today | 93 | 92 | 15.4 |
| `DecompressionStream` with deflate or gzip | 80 | 113 | 16.4 |
| `DecompressionStream` with deflate-raw | 103 | 113 | 16.4 |
| `DecompressionStream` with brotli | none | 147 | 18.4 |

In an older browser, the loader fails before the engine starts, and the sheet stays a picture that
can't be edited. The static view needs no script, so it doesn't change: librsvg, a markdown
document's image, and a browser that blocks scripts all draw the file as they do today.

## Security

The sandbox, its policy and what a sheet may load don't change ([How formulas run](security.md)).
The loader calls no `eval` or `new Function`: it runs the engine with a script element, as the
file's own script runs, and it loads nothing from outside the file.

What changes is that the engine line is no longer code that a person can read. The minified code is
hard to read already, and the protection has always been the pin: `check` accepts only a pinned
line, and that stays. For each packed release, `releases/` would hold the minified code beside the
packed line, and a test would check that one decompresses to the other. The code that a pinned line
runs can then always be read. [How formulas run](security.md) would say so, for the people who open
other people's sheets.

## Size

The packed line would hold 65,887 bytes in place of 140,236: 202 for the notice, 293 for the loader
and 65,392 for the compressed engine. That saves 74,349 bytes in every file, and makes each example
40% to 52% smaller. The table works these out from what was measured on 0.19, in blue.

![The engine line packed, measured on 0.19: 140,236 bytes today, 65,887 packed, and five examples 40% to 52% smaller: a picture of the sheet Size in an svg-sheet spreadsheet file. For agents: the file is text, though served as an image; if a fetch tool fails on it, download it, with curl for example, and read its first 16 KB, whose line 4 is a one-line guide to its data.](sheets/compression.sheet.svg#Size)

In 0.19 the two files of figures only carry no engine, so they don't change; from 0.20 they carry
it, and would shrink by as much as the others.

## Upgrades

The first packed engine would be a new version. If it changes nothing else, `upgrade` changes a
file's root line, which names the version, and its engine line. From 0.20 every file has an engine
line, a file of figures only included.

## Tests

These tests would show that it works:

- each packed release decompresses to the code in its `releases/<version>.min.js`, byte for byte;
- a sheet with a packed engine opens and edits in Chrome, Firefox and WebKit, as every editor test
  would then show;
- a save writes back the engine line that the file was opened with;
- the command line runs the packed line, and waits for the engine to start;
- `check` fails a file whose compressed engine was changed, as it fails any changed engine line;
- `upgrade` moves a sheet from every older version to the packed engine.

A browser too old for `DecompressionStream` would not be tested, so that case would go under **Not
verified** in [What was verified](verification.md).

## Dropped options

- **A minifier that renames identifiers and rewrites code.** The terser minifier, version 5.46,
  makes the minified engine 115,487 bytes, 18% smaller than today. Compressed, it saves only about
  8 KB more, since deflate already stores each repeat of a long name as a short reference back to
  an earlier one. It would add a build tool beyond Node and give the names in error stacks single
  letters. It would also change the minifier's rules, its token check, and a test that finds a name
  in the engine's text.
- **Brotli,** which makes the engine about 12% smaller than deflate does. Chrome's
  `DecompressionStream` doesn't take it.
- **Deflate-raw,** which leaves out the zlib format's 6 bytes of header and checksum. Chrome takes
  it only from version 103.
- **A denser text form than base64,** such as base85, which would be about 6% smaller. It needs
  decoding code in the loader, where base64 has `atob` built in.
- **Running the engine with `eval` or `new Function`.** Either would work. A script element runs the
  engine the way the file's own script runs, with the same global scope, and keeps `eval` out of
  starting the engine.
- **Compressing the rest of the file.** The data blocks are what people, tools and agents read as
  text, and the drawing is the static view, which must draw without a script. Both stay as they are.

## Open points

1. **A decompressor of its own.** The loader could carry its own deflate decompressor, written in
   JavaScript, instead of using `DecompressionStream`. It would work in every browser that runs the
   engine today, and it would start the engine at once, as now. It would add an estimated 1 to 3 KB,
   not measured, and code to maintain and test. It is worth it only if starting a moment later, or
   the newer browser versions, cause trouble.
2. **Reading a file's engine.** Whether `sheet.mjs` should get a command that prints a file's engine
   decompressed, for someone who wants to read what a sheet from outside would run, as well as
   checking its pin.
3. **The release files.** The name of the packed release file, and whether `releases.json` should
   pin the minified code as well as the packed line.
