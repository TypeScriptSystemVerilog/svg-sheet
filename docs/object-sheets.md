# Object sheets

Status: a proposal in two phases, neither built yet, and not planned for an engine version yet.
[Open item 42](open-items.md) tracks it. It extends the guide and the map of
[a guide for agents](agent-guide.md), built in engine 0.20, to object sheets, and builds on
[documents with several sheets](multi-sheet-documents.md), [figures](figures.md),
[chart sheets](chart-sheets.md), [builders](builders.md) and [builder tables](builder-tables.md).

## Goal

A spreadsheet holds a table: rows and columns of values. Much of the data people keep isn't shaped
like that. A shop has orders, each order has lines, and its stock is a list of items looked up by a
code. Such data is usually kept as JSON, in which a value can be a record of named fields, a list of
values, or a dictionary from keys to values, nested to any depth. Spreadsheets that read JSON do it
through a connector: a query, set up once and run again to refresh, that flattens the data into a
table. The table can't be edited back into the JSON.

With this design, a file holds JSON as a sheet of its own, an object sheet, which the file's other
sheets and figures read. It comes in two phases:

- **Phase 1 holds the JSON as text** ([phase 1](#phase-1-json-as-text)). The sheet's tab in the
  editor shows the JSON in a text box, and an edit takes effect when you leave the tab. Its picture
  says only that it holds JSON data. An object sheet may be read-only, and the builder's data
  block becomes one.
- **Phase 2 lays out JSON that has a schema** ([phase 2](#phase-2-a-schema-and-a-layout)). A schema
  sheet, an ordinary sheet of cells, lists the file's types and their fields, one field a row. An
  object sheet whose JSON has a schema is laid out from it in rows of cells, with pages, and edited
  cell by cell. One without a schema keeps the text box of phase 1.

In both:

- **A formula reads the data by its path,** as `Cafe.orders[0].lines.length`. A formula is already
  JavaScript, and JSON is JavaScript's own notation for data, so there is nothing new to learn and
  nothing to set up.
- **The JSON is the sheet's text.** The file holds the object as JSON, not as a markdown table. A
  diff shows the lines that changed, an agent reads and edits the JSON as it is, and the guide at
  the start of the file says where that JSON is ([a guide for agents](agent-guide.md)).

Phase 1 is small, so that the data, and the formulas and figures that read it, can be used before
the layout is built. [Left for later](#left-for-later) lists what neither phase covers.

## Terms

- A **record** is a JSON object whose keys are the fields of a type, as
  `{ "sku": "BEAN-1", "qty": 4 }`.
- An **array** is a JSON array whose values all have one type.
- A **dictionary** is a JSON object whose keys are data, such as product codes, and whose values
  all have one type, as `{ "BEAN-1": { "qty": 40 }, "CUP-8": { "qty": 500 } }`.
- A **container** is an array or a dictionary, and its values are its **elements**.
- A **plain value** is text, a number, true or false, or a date, and a **plain type** is the type
  of one: `text`, `number`, `integer`, `boolean` or `date`.
- A **type** is a named kind of record: its name, and its fields in order. A **schema** is a list
  of types.

## Phase 1: JSON as text

### The object sheet

An object sheet holds one JSON value, its object: usually a JSON object or an array, but any value
that JSON can write. Insert > Object sheet makes one after the sheet shown, named Object1, Object2
and so on, holding `{}`.

- **It is a sheet like any other** in its name, its tab and its place among the tabs: it is
  renamed, moved and deleted as any sheet is ([editing](editing.md#sheets)). A builder never makes
  one.
- **Its picture says only that it holds JSON data.** It has one page, of the file's size, which
  shows a line in the cells' font at its top left: "Cafe holds embedded JSON data, which the
  file's formulas and figures read." People see the data itself through the sheets and figures that
  read it, and [code views](#code-views) would put the JSON in a markdown document.

### Editing its text

The sheet's tab shows its JSON in a text box, in the space where a sheet's grid would be. The box
of a [read-only object sheet](#read-only-object-sheets) can't be typed in.

- **An edit takes effect when you leave the tab:** when you show another sheet, and when you save
  with Save, Save as… or Download a copy. Each formula that reads the object is then calculated
  again, and each figure drawn from it is drawn again. Nothing that reads the object is on screen
  while its tab is, so nothing needs the edit sooner, and half-typed JSON never reaches a formula.
- **The tab can't be left while its text isn't valid JSON.** Showing another sheet and saving are
  refused, and the status line shows the error as the browser's JSON parser gives it. Escape puts
  the text back as it was when an edit last took effect.
- **A key twice in one object is refused as well.** JSON's standard says that the keys of an object
  should be unique, but `JSON.parse` accepts a key twice and keeps the last, so the text would show
  a value that no formula reads. The engine looks for a repeated key itself, and the status line
  names it, as `The key "qty" is twice in one object`.
- **Ctrl+Z** undoes typing in the box, as in any text box. An edit that took effect is one change
  to the file, which Undo undoes from another sheet, as it undoes a cell's edit.
- **The box never scrolls.** WebKit misplaces a box that scrolls inside the editor's
  `<foreignObject>`, so the box hides what doesn't fit, and the wheel and the cursor move the text,
  as they do in the expanded formula bar ([editing](editing.md)).
- **The items that act on cells, rows, columns or pages are off** on an object sheet, and so is
  File > Export CSV.

### Read-only object sheets

- **An object sheet may be read-only,** with `data-readonly="on"` on its block. It is for data that
  a program writes, such as a model's output, or that a builder reads and can't check
  ([the builder's data](#the-builders-data)).
- **In the editor, it is shown, not edited.** Its text can be selected and copied in its box, but
  not typed over. Its tab starts with a padlock, and its tooltip says that the sheet is read-only.
  It is renamed, moved and deleted as any object sheet is.
- **The attribute is set and removed as text,** in the block, as an agent or a person edits any
  block. The editor has no item for it.
- **Formulas and figures read it** as they read any object sheet.

### Formulas

- **An object sheet's name is its object.** A formula on any sheet reads the object by its path, in
  JavaScript: `Cafe.name`, `Cafe.orders[0].lines.length`, `Cafe.stock['BEAN-1'].qty`, or
  `SUM(Cafe.orders.flatMap(o => o.lines).map(l => l.qty * l.price))`. A dictionary's key is data,
  which can be any text, so it is written in brackets.
- **The object is frozen,** so a formula can't change it.
- **A path names data, not a cell.** An object sheet has no cells of its own, so `Cafe.B4` reads
  the key `B4` of the object. And an edit that adds an element moves no reference:
  `Cafe.orders[0]` is whichever order comes first.
- **What a formula gives** follows the rules for every formula ([formulas](formulas.md)). A record
  or an array shows `#VALUE`, as a sheet on its own does. A key that the object lacks gives nothing,
  which shows as an empty cell, and reading on past it, as `Cafe.nope.qty`, throws and shows `#ERR`.
- **Every formula that read the object is calculated again** when an edit to it takes effect. The
  worker records that a formula read the object sheet, as it records the cells a formula reads.
- **An object sheet's name** follows the rules for every sheet's name. Renaming it renames every
  reference to it, and deleting it turns them into `REF_ERROR`, which shows `#REF`.
- **A block that isn't valid JSON,** or that has a key twice in one object, as one written by hand
  may, gives no object. Each formula that reads it shows `#ERR`, and `recalc` and `check` name the
  sheet, with the parser's message.

### Figures

- **A figure's `data` may name an object sheet,** by its name alone, as `data: 'Cafe'`, or among
  the ranges of a list, as `data: ['Cafe', 'Summary.A3_C6']`. Its entry in what `draw` receives is
  the object itself, frozen, where a range's entry holds `values` and `shown`
  ([figures drawn from sheets](figures.md#figures-drawn-from-sheets)).
- **The figure is drawn again** when an edit to the object takes effect, as it is when a value in
  its ranges changes.
- **An object sheet is never built,** so a figure drawn from one never goes out of sync through it
  ([out of sync through data](figures.md#out-of-sync-through-data)).
- **A name with no range that names no object sheet,** or a block that isn't valid JSON, draws the
  reason in place of the drawing, as `#REF: Summary is not an object sheet`, as a range that names
  no sheet does.

### The builder's data

The data block that a builder reads ([figures](figures.md#data-from-outside-the-file)) becomes an
object sheet. A file then holds JSON in one way only, which the builder, formulas and figures all
read.

- **`lib.data` is the object of the sheet that the builder block names,** in its `data-reads`
  attribute, as `<metadata class="ss-builder" data-reads="Data">`, or `null` when it names none.
  Renaming the sheet renames it there too, and deleting it is refused while the builder block names
  it.
- **`upgrade`** turns a file's data block into a read-only object sheet named `Data`, or the first
  of `Data2`, `Data3` and so on that no sheet has, after the file's other sheets. It keeps the JSON
  as it was, and names the sheet in the builder block. The editor didn't edit the data block, and it
  doesn't edit this sheet, so the file works as it did. Its first page doesn't change, so neither
  does its picture.
- **`build --data <data.json>`** writes the JSON, as it was written, into that sheet, read-only or
  not. When the builder block names none, it makes a read-only object sheet, named as `upgrade`
  names one, and names it there. `new --builder --data` does the same.
- **A builder that reads an editable object sheet gives a validator,** `validate`, beside its
  sheets, as `return { sheets, validate: data => … }`. It receives an object that an edit would give
  the sheet, frozen, and returns `null` when the builder can use it, or a message that says what is
  wrong, as `'stations must be a list of names'`. A validator that throws refuses the object, with
  the error's message. It runs in the sandbox, under the builder's limit, and must give the same
  answer twice, as the builder must.
- **An edit to an editable data sheet is checked when it would take effect:** that it is valid JSON,
  then by the validator, then by running the builder with it. When any of them refuses it, the tab
  can't be left, as with JSON that isn't valid, and the status line shows the validator's message or
  the builder's error. When all pass, each built sheet that matched the builder before the edit is
  rebuilt. One that already differed keeps its cells, and stays marked
  ([editing](editing.md#builders)). Ctrl+Z undoes the edit and the rebuild together.
- **A builder that reads an editable sheet and gives no validator** is refused by `build`, and
  `check` fails its file. The editor shows the sheet as read-only, and the status line says why,
  until the builder gives one.
- **On the command line,** `build` and `build --data` run the validator on the data, and refuse
  data that it refuses, and `check` fails a file whose data the validator refuses. After editing the
  data sheet's block as text, run `build`, as after editing the builder. Until then, the built
  sheets differ from what the builder makes, and `check` fails them.
- **The editor still doesn't edit the builder,** only its data, when that is editable.

### The object block

These are the lines of an object sheet named Cafe, shortened:

```xml
<metadata class="ss-object" data-name="Cafe" data-format="json"><![CDATA[
{
  "name": "Harbour Café",
  "orders": [
    { "id": 1042, "date": "2026-11-03", "lines": [{ "sku": "BEAN-1", "qty": 4, "price": 12.5 }] },
    …
  ],
  "stock": {
    "BEAN-1": { "qty": 40, "price": 12.5 },
    "CUP-8": { "qty": 500, "price": 0.4 }
  }
}
]]></metadata>
```

- **The object block is the sheet's text.** An object sheet has no table block and no inputs
  block. The block's JSON is what the engine reads, and what a person or an agent reads.
- **Its page** is an `<svg class="ss-sheet" data-name="Cafe" data-object="json">` that draws its
  line, with a view, `#Cafe`, as any sheet's first page has. The reader never reads it back.
- **The JSON is kept as it was typed,** once it parses, as the builder's data block has been until
  now ([figures](figures.md#data-from-outside-the-file)). The engine doesn't write it again in a
  form of its own, so a diff shows exactly the lines that someone changed, and an agent's layout of
  the JSON stays as it wrote it. The one exception is `]]>`, which would end the block, and which is
  split as in the inputs block ([the file format](file-format.md)).
- **`data-format` says what a sheet's text block holds,** so that a tool such as `embeds` reads the
  block by its format, not by the kind of sheet. `json` is the only value in this design. A table
  block has no `data-format` and holds a markdown table, as now, so no file changes when it is
  upgraded. A later kind of sheet whose text is neither would give a value of its own.
- **`data-readonly="on"`** makes the sheet [read-only](#read-only-object-sheets). Left out, the
  sheet is editable. The engine writes the attribute back as it found it.
- **The reader goes by the block:** a sheet is an object sheet when an object block names it, and
  its place among the tabs is its block's place among the sheets' blocks. So an agent makes an
  object sheet by writing its block.

### For agents and documents

- **The map gives the object block's lines,** under the sheet's name, as
  `"Cafe":{"ss-object":[12,40]}`, with no pages, since its page shows no rows.
- **The guide gains a sentence for object blocks,** in the version that brings phase 1: "ss-object:
  a JSON value, kept as typed; a formula reads it by its path, as Cafe.orders[0].qty; with
  data-readonly="on", the editor doesn't change it." An agent then needs no other document to read
  the object, or to edit it as text. A changed guide makes phase 1 an engine version of its own
  ([a guide for agents](agent-guide.md#releases)).
- **A markdown document can embed an object sheet's page,** as `cafe.sheet.svg#Cafe`, which shows
  its line. `embeds --alt` calls it "a picture of the object sheet Cafe", and ends with the sentence
  for agents, which leads an agent to the JSON ([a guide for agents](agent-guide.md#the-alt-text)).

### Phase 1 on the command line

- **`recalc`** calculates the formulas that read each object, and lists a block that isn't valid
  JSON, or that has a key twice in one object, among its errors, naming the sheet.
- **`check`** fails a file with such a block, as it fails a file with any error.
- **`show --sheet Cafe`** prints the JSON as the block holds it. **`csv`** refuses an object sheet,
  as it refuses a figure, since nested data has no one table to print.
- **`build --data`** writes the builder's data sheet, and **`upgrade`** turns a data block into a
  read-only one. `build` and `check` run the validator of a builder that reads an editable sheet,
  and refuse a builder that reads one without a validator
  ([the builder's data](#the-builders-data)).
- **For an agent:** edit the object block as text, as you would an inputs block, then run `recalc`
  and `check`, or `build` for the builder's data sheet.

## Phase 2: a schema and a layout

Phase 2 adds schema sheets, and lays out the object of an object sheet whose block names a schema.
An object sheet whose block names none keeps the text box of phase 1, so an object of any shape can
still be kept, edited and read. A read-only object sheet with a schema is laid out as any other,
and its cells can't be typed over.

### The schema sheet

A schema sheet is a sheet of cells that the engine also reads as a schema. Insert > Schema sheet
makes one after the sheet shown, named Schema1, Schema2 and so on, with its column heads in row 1.
This one, named Types, holds the types of a small café's data:

| | A | B | C | D | E | F |
|---|---|---|---|---|---|---|
| 1 | Type | Field | Type | Default | Format | Label |
| 2 | Shop | | | | | |
| 3 | | name | text | | | Shop |
| 4 | | orders | Order[] | | | Orders |
| 5 | | stock | Item{} | | | Stock |
| 6 | Order | | | | | |
| 7 | | id | integer | | | Order |
| 8 | | date | date | 2026-01-01 | | Date |
| 9 | | lines | Line[] | | | Lines |
| 10 | Line | | | | | |
| 11 | | sku | text | | | SKU |
| 12 | | qty | integer | 1 | #,##0 | Qty |
| 13 | | price | number | | 0.00 | Unit price |
| 14 | Item | | | | | |
| 15 | | qty | integer | | #,##0 | Qty |
| 16 | | price | number | | 0.00 | Unit price |

- **Rows.** Row 1 holds the heads, which the engine doesn't read. From row 2 down, a row with a name
  in column A starts a type, and each row below it with column A empty is one of its fields, up to
  the next type. A row empty from A to F is skipped. The engine doesn't read the columns after F, so
  they are free for notes.
- **The columns of a field:**
  - **Field** is its name, which is its key in the JSON.
  - **Type** is what its value holds ([types](#types)).
  - **Default** is the value a new record starts with. Blank means its type's own default
    ([defaults](#defaults)).
  - **Format** is the number format its cells show, for a field of `number` or `integer`, as a
    sheet's cells take one: `0`, `0.00`, `#,##0`, `0%` and the like.
  - **Label** is the text the layout shows for the field, as its column head or its label. Blank
    means the field's name.
- **Names.** A type's name and a field's name are each a letter or `_`, then letters, digits or
  `_`, so that a formula names a field without brackets, as `Cafe.orders[0].date`. A type's name
  is unique in its sheet and isn't a plain type's name. A field's name is unique in its type.
- **Values, not formulas.** The engine reads what was typed in columns A to F. A formula there
  shows `#ERR`, so that a schema never depends on values the engine calculates.
- **The sheet stays a sheet.** It is edited, formatted, saved and embedded as any sheet is, and
  formulas on other sheets can read its cells.

#### Types

| Type | What the value is |
| --- | --- |
| `text` | Text. |
| `number` | A number. |
| `integer` | A whole number. |
| `boolean` | True or false, shown as TRUE or FALSE. |
| `date` | A date, kept in the JSON as text of the form `2026-11-03`. |
| `Order` | A record of the type Order: any type's name. |
| `B?` | A value of `B`, or null. |
| `B[]` | An array of values of `B`. |
| `B{}` | A dictionary of values of `B`. |

`B` is a plain type or a type's name. A type holds at most one `[]`, `{}` or `?`, so `B{}{}`,
`B[]{}`, `B?[]` and `B[]?` are refused. To put one container in another, give the inner one a type
of its own: a `Shop` holds `orders: Order[]`, and an `Order` holds `lines: Line[]`.

#### Defaults

Every field has a default, which a new record takes, and which fills a key that a record lacks
([values that don't fit](#values-that-dont-fit)):

| Type | Default when Default is blank |
| --- | --- |
| `text` | `""` |
| `number`, `integer` | `0` |
| `boolean` | `false` |
| `date` | None: a `date` field needs a Default, or the type `date?`. |
| `B?` | `null` |
| `B[]` | `[]` |
| `B{}` | `{}` |
| A type's name | A record of that type's defaults. |

- **A Default is read from what was typed,** as a value of its field is typed
  ([editing values](#editing-values)): `1`, `EUR`, `true`, `2026-01-01`. A `text` field's Default
  of `007` is the text `007`.
- **A container's and a record's Default** must be blank.
- **A `date` has no default of its own** because nothing in a file reads a clock: `check` and a
  builder must give the same result every time.

#### Errors in the schema

A schema cell that breaks a rule shows `#ERR`, and the formula bar still shows what was typed in
it, as it does for a formula whose value is an error. `recalc` and `check` list the cell among
their errors. These break a rule:

- a name that isn't a letter or `_` followed by letters, digits or `_`, a type named twice or with a
  plain type's name, and a field named twice in its type;
- a field's row above the first type, a row with a field's cells but no name in column B, and a
  type's row with anything in columns B to F;
- a Type that isn't one of the forms above, or that names no type of the sheet;
- a type that contains itself, through any number of fields and whatever containers or `?` stand
  between, as a `Task` with `subtasks: Task[]`: the Type of the field that closes the loop shows
  `#ERR`;
- an array of a type with no plain fields, whose elements would have no row of their own
  ([the layout](#the-layout));
- a Default that its field's type doesn't take, a Default for a container or a record, and a
  `date` field with neither a Default nor `?`;
- a Format on a field that isn't `number` or `integer`, or a Format that isn't a number format;
- a formula.

### An object with a schema

An object sheet whose block names a schema shows its object as rows of cells, laid out from the
schema, and is edited through them. Insert > Object sheet asks for two things, which stay with the
sheet, or for neither, which makes an object sheet of text, as in phase 1:

- **its schema,** a schema sheet of the file;
- **its root,** the type of the whole value: `T`, `T[]` or `T{}`, where `T` is a type of the
  schema.

The object starts as a record of the root type's defaults, as `[]`, or as `{}`. The schema and the
root can't be changed in the editor. To change them, or to give an object sheet of text a schema,
edit the object block's attributes as text ([the schema in the file](#the-schema-in-the-file)).

#### The layout

The engine lays the object out from its schema, in rows from column A down. Nothing in the layout is
set by hand. This is an object sheet named Cafe, whose root is `Shop`:

| | A | B | C | D | E |
|---|---|---|---|---|---|
| 1 | Shop | Harbour Café | | | |
| 2 | Orders | | | | |
| 3 | | Order | Date | | |
| 4 | | 1042 | 2026-11-03 | | |
| 5 | | Lines | | | |
| 6 | | | SKU | Qty | Unit price |
| 7 | | | BEAN-1 | 4 | 12.50 |
| 8 | | | CUP-8 | 24 | 0.40 |
| 9 | | 1043 | 2026-11-04 | | |
| 10 | | Lines | | | |
| 11 | | | SKU | Qty | Unit price |
| 12 | | | MILK-2 | 6 | 1.10 |
| 13 | Stock | | | | |
| 14 | | Key | Qty | Unit price | |
| 15 | | BEAN-1 | 40 | 12.50 | |
| 16 | | CUP-8 | 500 | 0.40 | |

- **A record is a card.** A card at a column has a row for each field, in the type's order. A plain
  field's row holds its label in that column and its value in the next. A record or container
  field's row is a band: its label alone, as Orders in row 2, with the record or container below it,
  one column to the right.
- **A container is a table.** A table at a column has a row of heads, then a row for each element.
  A dictionary's first column holds its keys, headed Key, as in rows 14 to 16. Then there is a
  column for each plain field of the elements' type, in order, headed with its label. A container of
  plain values has one column instead, headed with the container field's label.
- **An element's other fields follow its row.** Each record or container field of an element is a
  band in the table's first column, with its record or container one column to the right, as in a
  card at that column: Lines in row 5 belongs to order 1042, and its table starts in column C.
- **The root** is a card at column A when it is a record, and a table at column A when it is a
  container.
- **The look is `lib.table`'s** ([builder tables](builder-tables.md#libtable)). A band is bold, with
  a line above, and its label runs over the empty cells to its right. A row of heads is bold, with a
  blue fill and a line below. A card's labels are bold. Values align as on any sheet, and a number
  shows its field's Format.
- **The marks follow from the rows.** Each band and each row of heads is kept with the row below it
  ([keep with next](keep-with-next.md)), so no page ends on a label.
- **Columns fit their values,** as a builder's `widths: 'fit'` fits them, and the sheet has as many
  pages as its rows need, as Fit pages to sheet gives them ([pages per sheet](pages-per-sheet.md)).
  Widths can't be set by hand, and the Format menu is off.

#### Editing values

- **Typing over a value** sets it in the JSON. What is typed must be what the field's type takes,
  or nothing changes and the status line says why:
  - `text`: anything. It is text, even when it reads as a number or starts with `=`, since an
    object holds data, not formulas.
  - `number`: a number, as a sheet's cell takes one.
  - `integer`: a whole number.
  - `boolean`: `true` or `false`, in either case.
  - `date`: a date that exists, written as `2026-11-03`.
  - `B?`: what `B` takes.
- **Delete,** Clear contents, sets each selected value to its field's default, or to null in a `B?`
  field.
- **A dictionary's key** is typed over as a value is, which renames its element. A key is any text
  but the empty text, kept as typed, and case matters. An empty key, or one the dictionary already
  has, is refused, and the status line says why.
- **Labels, heads and bands** come from the schema and can't be typed over.
- **Insert > Rows above and Rows below,** on an element's row, add as many elements there as rows
  are selected. Rows below on a table's row of heads adds them at the start, which is how an empty
  container gets its first element. A new element is its type's defaults. A new dictionary element's
  key is the first of `key1`, `key2` and so on that the dictionary lacks, which you then type over.
- **Edit > Delete rows** deletes each element whose row is selected, with every row it holds. A
  selection that holds any other row, such as a card's field, or a band or a row of heads that no
  deleted element holds, is refused: a record keeps all its fields.
- **Order.** Elements are shown and written in the order their container holds them, and an
  inserted element goes where it is inserted. Nothing sorts them. Keys that look like whole
  numbers are an exception ([open points](#open-points)).
- **Insert and Delete columns, Fill, Cut, Paste and File > Export CSV are off** on an object sheet.
  Copy works, as on any sheet. Ctrl+Z undoes each change.
- **The name box shows the path** of the selected value, as `Cafe.orders[0].lines[1].qty`, which is
  what a formula writes to read it ([formulas](#formulas)).

#### Values that don't fit

A value fits its type when it is the kind of value the type says, when a record has exactly its
type's fields, and when each value it holds fits in turn. What doesn't fit stays in the JSON as it
is, except a missing key:

- **A key that a record lacks** is filled with its field's default whenever the engine writes the
  file. So a field added to the schema reaches every record, and an agent can leave out a field it
  doesn't know. Every field is required: there is no field that a record may lack.
- **A value of the wrong kind** shows `#ERR` where its value would be: in its cell, or, for a record
  or container field, in the cell after its band's label, with nothing below the band. The formula
  bar shows the value as JSON.
- **A key that its type doesn't have** has no cell, so only the notice and the dialog below show it.

When anything in its object doesn't fit, an object sheet doesn't fit its schema. Its pages and the
editor say so as they do for a sheet that has diverged from its builder
([builders](builders.md#what-a-diverged-sheet-shows)):

- **Each of its pages** carries a notice in its top right corner, "Doesn't fit its schema", in red
  on a white label, and its `<svg class="ss-sheet">` carries `data-fits="no"`.
- **In the editor,** a dialog opens with the file, and before Save, listing each path that doesn't
  fit and why, as `Cafe.orders[1].note: Order has no field note`. It offers Keep editing, and Apply
  schema for each such sheet ([changing the schema](#changing-the-schema)).
- **`recalc` warns,** naming the first paths, and **`check` fails** the file, as it fails a
  diverged sheet.

**A schema that can't be read** lays nothing out. When the schema sheet has `#ERR` in any cell of
columns A to F, when it is missing, or when the root names no type of it, each object sheet that
uses it keeps its JSON as it is and draws the reason in place of its rows, as a chart does for a
range it can't read: `#ERR: the schema Types has errors`, `#REF: no sheet is named Types`.
`recalc` and `check` name the sheet in their list of errors. Its values can't be edited until the
schema is fixed, and Apply schema is off, so that a half-typed schema never drops data.

#### Changing the schema

A change to the schema that can't lose data reaches the objects by itself. A change that could
lose data leaves the data as it is, and shows where it no longer fits. Values are never converted:
a value fits its type or it doesn't.

| Change to the schema | What the objects get |
| --- | --- |
| Add a field | Every record of the type gets the field's default. |
| Move a field | Their keys are written in the new order. |
| Change a Default | Nothing: a default is for new records. |
| Change a Format or a Label | A new layout, with the same data. |
| Widen a type, as `integer` to `number`, or `B` to `B?` | Nothing: every value still fits. |
| Narrow or change a type | Each value that no longer fits shows `#ERR`. |
| Delete a field | Each record keeps the key, which doesn't fit. |
| Type over a field's name | As deleting the field and adding one: each record keeps the old key, which doesn't fit, and gets the new one with its default. |
| Rename a type | Each Type that names the old name shows `#ERR` until it is changed. The JSON doesn't name types, so it doesn't change. |

Two actions make the objects fit again:

- **Sheet > Rename field…,** on a field's name in a schema sheet, asks for the new name, then
  renames the field, and its key in every record of its type, in every object sheet that uses the
  schema. A name the type already has, or that isn't a name, is refused. One Ctrl+Z undoes it all.
  Typing over a field's name doesn't rename its key, since a typed name can't say whether it
  replaces the field or renames it.
- **Sheet > Apply schema,** on an object sheet that doesn't fit, lists what it will remove and what
  it will reset, and asks first. It then removes each key that its type doesn't have, and sets each
  value that doesn't fit to its field's default. One Ctrl+Z undoes it.

### The schema in the file

The café's object block names its schema sheet and its root, and the sheet has pages:

```xml
<metadata class="ss-object" data-name="Cafe" data-format="json" data-schema="Types" data-root="Shop"><![CDATA[
{
  "name": "Harbour Café",
  "orders": [
    {
      "id": 1042,
      "date": "2026-11-03",
      "lines": [
        { "sku": "BEAN-1", "qty": 4, "price": 12.5 },
        { "sku": "CUP-8", "qty": 24, "price": 0.4 }
      ]
    },
    …
  ],
  …
}
]]></metadata>
…
<svg class="ss-sheet" data-name="Cafe" data-object="json" data-rows="16" y="…" width="…" height="…">
```

- **`data-schema` and `data-root`** name the schema sheet and the root. A block without them
  holds an object sheet of text.
- **The engine writes the JSON in one form** whenever it changes the object itself: an edit
  through the layout, a missing key that it fills, Rename field and Apply schema. Until then,
  the JSON stays as it was typed, as in phase 1. The form:
  - two spaces of indent for each level;
  - a record's keys in its type's order, then any keys its type doesn't have, in the order they
    came, and a dictionary's keys in the order it holds them;
  - a record or container whose members are all plain values on one line, as
    `{ "sku": "BEAN-1", "qty": 4, "price": 12.5 }`, when that line with its indent is at most 100
    characters long, and otherwise one member a line;
  - numbers as JavaScript writes them, so a price typed as `12.50` is written `12.5`, and its
    Format shows it as `12.50`;
  - text as `JSON.stringify` writes it, with `]]>` split as in the inputs block
    ([the file format](file-format.md)).

  So a changed value changes one line, and an array of records reads as one record a line, as a
  CSV file does.
- **The pages** of the layout take the place of phase 1's one page. Each is an
  `<svg class="ss-sheet">` with `data-object="json"`, as in phase 1, beside its `data-rows`, and
  `data-fits="no"` when the object doesn't fit its schema. It is drawn as a sheet of cells is, and
  the reader never reads it back.
- **A schema sheet** is a sheet of cells whose `<svg class="ss-sheet">` carries
  `data-role="schema"`. Everything else in it is a sheet of cells' own form.

### Pages in a markdown document

An object sheet with a schema has pages, which are embedded as any sheet's are, as
`cafe.sheet.svg#Cafe` and `cafe.sheet.svg#Cafe.2`, and `embeds` checks their stacks
([pages per sheet](pages-per-sheet.md)).

- **`embeds --alt` writes the same sentence as for any sheet** ([a guide for
  agents](agent-guide.md)):

  > Harbour Café, page 1 of 2: a picture of the sheet Cafe in an svg-sheet spreadsheet file. For
  > agents: the file is text, though served as an image; if a fetch tool fails on it, download it,
  > with curl for example, and read its first 16 KB, whose line 4 is a one-line guide to its data.

- **The map gives the object's schema** beside its block: the name of its schema sheet, as
  `schema`. It gives no pages, since the layout's rows are in no block: every page shows part of the
  one object.
- **The guide's sentence for object blocks gains the schema,** in the version that brings phase 2:
  "ss-object: a JSON value, kept as typed; a formula reads it by its path, as Cafe.orders[0].qty.
  If the map names its schema, that sheet lists types: a row with a name under Type starts a type,
  and the rows below it are its fields, with their Field, Type, Default, Format and Label; a field's
  type is text, number, integer, boolean, date or a type's name, T[] is an array of T, T{} a
  dictionary of T, and T? a T or null." An agent then needs no other document to read the object's
  shape.
- **The map's `schema` comes from the block's `data-schema`,** and the guide's "JSON" from its
  `data-format`.
- **The data is in the document only when its author asks,** with a code view
  ([code views](#code-views)). The guide and the map name the file's block either way.

### Phase 2 on the command line

- **`recalc`** lays out each object sheet with a schema, fills each missing key, and warns of each
  object sheet that doesn't fit its schema, naming its first paths.
- **`check`** fails a file with an object sheet that doesn't fit its schema, as it fails one with a
  diverged sheet, and lists the schema cells that show `#ERR` among its errors. Like any file,
  one that `recalc` would change fails as not current, so a missing key fails until `recalc` fills
  it.
- **For an agent:** edit the object block as text, as in phase 1, then run `recalc`, and `check`
  names each path that doesn't fit.

## Code views

Neither phase needs code views. They are part of `sheet.mjs` alone, so they could come with either
phase, or after both. An object sheet of text has a page that says only that it holds JSON data,
so a code view is the only way to show the data itself in a markdown document.

An author who wants the data where the document's readers read it asks for a code view: a copy of
an object block's JSON, as a code block in the document. `code` writes one, in the form the author
chooses, and `embeds` keeps it up to date.

- **`node sheet.mjs code <doc.md> <src> [--collapsed | --hidden] [--title TEXT]`** prints a code
  view for the document `doc.md`, to paste where it belongs. `<src>` names the object sheet as the
  document's images name its first page, from the document's folder, as `cafe.sheet.svg#Cafe`.
- **A code view has one of three forms:**
  - **Shown,** the default: a code block, as the reader sees any.
  - **`--collapsed`:** the code block in a `<details>` element, closed until the reader opens it.
    Its summary is the title and `, as JSON`, where the title is `--title`, or the sheet's name.
  - **`--hidden`:** the JSON in an HTML comment, which no rendered page shows, for agents and others
    who read the markdown as text. A screen reader doesn't reach it either.

  ````markdown
  ```json cafe.sheet.svg#Cafe
  {
    "name": "Harbour Café",
    …
  }
  ```

  <details>
  <summary>Harbour Café, as JSON</summary>

  ```json cafe.sheet.svg#Cafe
  {
    "name": "Harbour Café",
    …
  }
  ```

  </details>

  <!-- json cafe.sheet.svg#Cafe
  {
    "name": "Harbour Café",
    …
  }
  -->
  ````

  The blank lines around the code block in `<details>` let GitHub, and other readers of CommonMark,
  read the fence inside the HTML element.
- **A code view names its source.** A code block's info string is `json`, then the source. GitHub
  highlights by the first word of the info string and doesn't show the rest. A hidden view's
  comment starts with the same two words.
- **Its JSON is the object block's text, line for line,** so a diff of the document shows the same
  lines as a diff of the file. In a hidden view, each `-->` inside a text value is written
  `--\u003e`, which JSON reads as the same text, so that the comment doesn't end early. A `-->` can
  only be in a text value, since nothing else in JSON holds a `>`.
- **`embeds` keeps code views up to date.** It fails a document with a code view whose JSON isn't
  the object block's text as the file holds it now, and `embeds --write` rewrites that view's JSON,
  keeping its form, its summary and its place. So after the data changes, `embeds --write` brings
  every code view up to date, as it brings a stack of pages up to date. A view whose source names no
  object block, as after a rename, fails, and `--write` leaves it for the author to fix.
- **`code` and these checks are part of `sheet.mjs`,** and read the file as text, so they add
  nothing to the engine and need no browser.

## Builders and the data block

Phase 1 turns the data block into a read-only object sheet, which the builder reads as `lib.data`
([the builder's data](#the-builders-data)), and lets a figure's `data` name an object sheet
([figures](#figures)). A builder that reads an editable object sheet gives a validator. Otherwise
this design leaves [builders](builders.md) as they are. A builder makes no schema sheet and no
object sheet, and reads only the one object sheet that its block names. A formula of a built sheet
can read an object sheet, as any formula can.

## Size

Phase 1 adds to the engine the reading and writing of object blocks, their page, the text box and
its checks of the JSON, the binding of objects to formulas, figures' data from objects, read-only
sheets, and the builder's data as an object sheet, with its validator, which replaces the code of
the data block. It reuses the formula bar's box and the figures' code, and should be small. Phase 2
adds the schema's reader and its checks, the layout, the JSON writer, editing through the layout,
the two actions, and the notice and dialog, which reuse the builder's, and is the larger part. Every
file with an engine pays for both ([open items](open-items.md), item 10), so each will be measured
when it is built. The guide's sentences and the map's entries are in the file, not the engine, and
code views add nothing to the engine.

## Tests

**Phase 1:**

- An object block is read, and kept as typed, byte for byte, through `recalc` and Save. A `]]>` in
  a text value is split, and reads back as the same text.
- The object block carries `data-format="json"`, the sheet has no table block or inputs block, and
  a table block still has no `data-format`, so `upgrade` changes none.
- An object sheet's page draws its line, the same in Chrome and in librsvg, and has its view.
- The map gives the object block's lines, which hold exactly its JSON, and the guide has the
  sentence for object blocks.
- Formulas read the object by its path, are calculated again when an edit takes effect, and show
  `#VALUE` for a record and `#ERR` for a path past a missing key. Renaming the sheet renames the
  references, and deleting it gives `#REF`.
- In Chrome, Firefox and WebKit, the tab shows the JSON in its box. An edit takes effect on showing
  another sheet and on Save. With JSON that isn't valid, both are refused, the status line shows the
  parser's message, and Escape puts the text back. A key twice in one object is refused the same
  way, and the status line names it. The wheel and the cursor move text that doesn't fit, checked
  in a screenshot in WebKit.
- A figure whose `data` names an object sheet is drawn from it, and drawn again after an edit. A
  name of no object sheet draws the reason.
- A block that isn't valid JSON, or that has a key twice in one object, makes the formulas that
  read it show `#ERR`, and `recalc` and `check` name its sheet.
- `show --sheet` prints the JSON as kept, `csv` refuses an object sheet, and `embeds --write --alt`
  writes "a picture of the object sheet" for an image of one.
- In Chrome, Firefox and WebKit, a read-only object sheet's text can be selected and copied but not
  typed over, and its tab shows the padlock. Formulas and figures read it.
- `upgrade` turns the rail line's data block into the read-only object sheet Data, which the builder
  block names, and its picture doesn't change. `build --data` writes the JSON into that sheet as
  written, and makes the sheet, read-only, in a file with none. Renaming the sheet renames it in the
  builder block, and deleting it is refused.
- A builder that reads an editable object sheet and gives no validator is refused by `build`, fails
  `check`, and the editor shows its data sheet as read-only.
- With a validator, an edit that it refuses can't leave the tab, and the status line shows its
  message; so does an edit with which the builder throws. An edit that passes runs the builder
  again, rebuilds each built sheet that matched it, and leaves one that differed as it was. Ctrl+Z
  undoes both. `build --data` refuses data that the validator refuses.
- An object block written by hand gives an object sheet after `recalc`.

**Phase 2:**

- An object sheet whose block names no schema keeps the text box of phase 1, and one whose block
  names a schema is laid out from it.
- Each rule of [errors in the schema](#errors-in-the-schema) shows `#ERR` in its cell, the formula
  bar shows what was typed, and `recalc` and `check` list the cell.
- The café example lays out as above, and its bands and heads are kept with the next row.
- `embeds --write --alt` writes the sentence on each page of an object sheet, and `embeds --alt`
  passes after the object changes.
- The JSON writer puts a record of plain values on one line up to 100 characters, and a changed
  value changes one line of the block.
- Typing a value of each type sets it; typing what a type doesn't take is refused and changes
  nothing; Delete sets the default, or null in a `B?` field; text that starts with `=` stays text.
- Typing over a key renames its element; an empty key and a key the dictionary has are refused.
- Insert adds elements of defaults where they are inserted, and the first element of an empty
  container from its row of heads; a new dictionary element takes the first free `keyN`.
- Delete rows deletes an element with all it holds, and refuses a selection with a card's field.
- Each row of [changing the schema](#changing-the-schema) gives what it says. Rename field renames
  the key in every object sheet that uses the schema, and Ctrl+Z gives it back. Apply schema lists
  what it will remove and reset, does it, and Ctrl+Z gives it back. Apply schema is off while the
  schema has errors.
- A key its type doesn't have and a value of the wrong kind make the sheet not fit: `data-fits="no"`
  and the notice in Chrome, Firefox and WebKit, the dialog in the editor, a warning from `recalc`,
  and a failing `check` that names the paths.
- A schema with `#ERR`, a missing schema sheet, and a root that names no type each draw the reason,
  leave the JSON as it was, and are named in the list of errors.
- The editor works on an object sheet in Chrome, Firefox and WebKit, and its pictures match in
  librsvg.
- The map gives the schema sheet's name, and the guide has the sentence for schemas.
- `recalc` fills a missing key in an object block written by hand, and writes the JSON in its
  form.

**Code views:**

- `code` prints a code view in each form, with its source in the info string or the comment, the
  block's text line for line, a summary from `--title` or the sheet's name, and `-->` in a text
  value written `--\u003e` in a hidden view.
- `embeds` fails a document with a code view whose JSON is no longer the block's text, and
  `--write` rewrites it in its own form and place; a view whose source names no object block
  fails, and `--write` leaves it.
- On GitHub, a code view shows its JSON highlighted and not the rest of its info string, a
  collapsed one shows closed, and a hidden one doesn't show. No test can render GitHub's markdown,
  so this is checked by hand and listed as not verified.

## Example

`examples/harbour-cafe.sheet.svg` would hold, in phase 1, the object sheet Cafe; a sheet Summary
whose formulas read it: the takings of each order, and the stock's value; and a figure drawn from
Cafe. A document in `examples/markdown-embed/` could embed Summary and the figure, and ask an agent
what only the JSON holds, as the catering quote does for formulas
([a guide for agents](agent-guide.md#trying-it-on-an-agent)). Phase 2 would add the schema sheet
Types, and lay Cafe out as [the layout](#the-layout) shows. The rail line's data block becomes its
read-only object sheet Data in phase 1.

## Left for later

- Types that contain themselves, shown as an outline whose rows indent and fold.
- Other layouts and views: a crosstab of a dictionary of dictionaries of numbers, with a choice of
  which keys go across and which down; a flat table with a row for each record of a nested array and
  its parents' fields repeated; a diagram of the schema's types; the schema as TypeScript or JSON
  Schema.
- Containers in containers, as `B{}{}` and `B[]{}`.
- A `json` type for a value of any shape, shown as JSON text in one cell.
- Enums: a field whose value is one of a list.
- Fields that a record may lack, told apart from null and from the default.
- Computed fields: a formula for each record of a type.
- Sort, Fill, Paste and column widths on an object sheet.
- Charts drawn from an object sheet.
- A status that follows the data path by path, as the builder's follows it cell by cell.
- Renaming a type with an action, and changing an object sheet's schema or root in the editor.
- Turning an array of records into a dictionary keyed by one of their fields, and back.
- Builders that make object sheets, or read more than the one that their block names.
- A picture of an object sheet's JSON.

## Dropped options

- **Laying out an object with no schema, by guessing its shape from the data.** An empty array has
  no shape to guess, and a field that is a number in one record and text in the next has two. The
  layout would change as the data changed, and a new record would have no fields to start with. A
  chart works its settings out once and writes them into the file ([chart sheets](chart-sheets.md));
  a schema does that for data, and lets the person change them.
- **One row a type, with each field's name, type and default in three columns across.** A small
  type reads on one line. But adding a field between two others shifts three cells, which no
  command does, and adding a property of a field, such as its Format, turns every three columns
  into four and moves every field after it. A column means a different thing in each row, so
  sorting, filtering and formulas over the schema mean nothing, and a type of 15 fields takes 46
  columns, though pages break between rows. One field a row gives each field a row and each
  property a column.
- **A markdown table of the layout as the sheet's text.** It would flatten nested data into a grid
  that only the layout explains, drop the keys, and hold every value twice in the file. The JSON
  already reads as text, to a person and to an agent.
- **The JSON in the alt text itself.** An alt text is one attribute on one line, so the JSON would
  lose its lines and its indent. Each page of a stack would also need its own part of the object,
  keyed by paths that every row of the page would have to carry. The sentence of [a guide for
  agents](agent-guide.md) points to the file's guide instead, is the same on every page, and doesn't
  change when the data does.
- **A code view after every picture, unasked.** Most documents don't need the data twice, and
  each copy is one more thing to keep up to date. An author who wants one asks for it with `code`.
- **`code` writing into the document itself.** It would have to guess where the view belongs. The
  author pastes it there once, and `embeds --write` keeps it up to date from then on.
- **The data in sentences,** as `--alt` once gave a table's rows: "name, Harbour Café; orders:
  order 1042, …". It would read more smoothly aloud, but it would be a second form of the data, with
  rules of its own. The JSON is exact, and can be read back as data.
- **`data-type` for the attribute.** In this design a type is a schema's type, so the attribute
  that names a block's form is its format.
- **JSON Schema as the schema.** It is text, not a grid, and a large language, most of which no
  layout could show. The types here are a small part of it, which an export could write.
- **A connector to a JSON file or a URL.** A sheet can't read other files or the network
  ([how formulas run](security.md)), and a file that holds its data is complete on its own.
- **A schema in another file,** for the same reason that a builder can't read helpers from another
  file ([builder tables](builder-tables.md#dropped-options)). To share a schema, copy its sheet.
- **Nested heads, with a record's cells spanning the rows of the array it holds.** The engine has
  no merged cells, and a page break inside a spanning cell needs rules of its own. Bands give the
  same reading with rows alone.
- **Formulas in the schema.** A type whose fields a formula works out could change with the data
  it shapes.
- **Converting values when a type changes,** as the text `"4"` to the number `4`. Every rule for
  converting loses something somewhere. A value that doesn't fit shows `#ERR`, and Apply schema
  says what it will reset before it does.
- **Dropping the keys that a type lacks, unasked.** A field deleted from the schema by mistake
  would take its values with it.
- **Refusing a missing key.** Adding a field to the schema would then leave every record not
  fitting until Apply schema ran. Filling a missing key with its default loses nothing.
- **Edits that take effect as you type.** Half-typed JSON isn't valid most of the time, so the
  formulas and figures that read it would flicker between values and errors. Nothing that reads the
  object is on screen while its tab is, so the edit is needed only when you leave.
- **Leaving the tab with JSON that isn't valid,** and keeping the last object that was. The text
  shown and the object read would differ, and a save would keep the one or the other without a word.
- **A picture of the JSON in phase 1,** as text drawn on pages. It would need pages and a text
  layout of its own, for what a code view shows better, and a laid-out picture is what phase 2
  gives.
- **Writing the JSON in the engine's own form in phase 1.** The first save would rewrite a person's
  or an agent's layout of the JSON, and a diff would show lines that no one changed.
- **No page for an object sheet.** A file of object sheets alone would have nothing to draw, and no
  image in a markdown document could point an agent to the JSON.
- **Keeping the data block beside object sheets.** A file would hold JSON in two ways: one that only
  the builder reads and the editor doesn't edit, and one that formulas and figures read and the
  editor edits.
- **Every builder's data sheet editable, checked only by running the builder.** A builder given
  data of the wrong shape may make wrong sheets without an error. A validator says what shape the
  builder needs, in a message the status line can show, and a read-only sheet needs none.
- **Leaving a key twice to `JSON.parse`,** which keeps the last without a word, so the text and the
  object read would differ.

## Decisions

**Phase 1:**

- An object sheet holds one JSON value in its object block, which is the sheet's text, with
  `data-format="json"`, and which is kept as typed once it parses. It has no table block and no
  inputs block, and one page, which says only that it holds JSON data.
- Its tab shows the JSON in a text box. An edit takes effect when you leave the tab or save, and
  neither is allowed while the text isn't valid JSON or has a key twice in one object. The status
  line shows the parser's message. Escape puts back the text as it last took effect.
- An object sheet may be read-only, with `data-readonly="on"`: the editor shows it, and doesn't
  edit it.
- The builder's data block becomes a read-only object sheet, which the builder block names and the
  builder reads as `lib.data`. A builder that reads an editable object sheet gives a validator,
  which, with the builder itself, checks each edit before it takes effect. An edit that passes runs
  the builder again, and rebuilds each built sheet that matched.
- A formula reads an object by its path, in JavaScript, and a figure's `data` may name an object
  sheet. Both follow each edit that takes effect.
- A sheet's text block says what it holds with `data-format`, `json` here, and tools read it by
  that. A table block has none, and holds a markdown table, as now.
- The map gives an object block's lines, and the guide gains a sentence for object blocks. An
  image of an object sheet shows its page, and `--alt` calls it a picture of the object sheet.

**Phase 2:**

- An object sheet whose block names a schema and a root is laid out from the schema, and edited
  through the layout. One whose block names none keeps the text box.
- A schema sheet is a sheet of cells that the engine also reads: a type a row, and its fields in
  the rows below, under the heads Type, Field, Type, Default, Format and Label. It holds values,
  not formulas, and a cell that breaks a rule shows `#ERR`.
- A type is a plain type, a type's name, or one of them with `?`, `[]` or `{}`. No type contains
  itself.
- Every field has a default and is required. A new record takes the defaults, and a missing key is
  filled with its default.
- The layout is in rows: a record as a card, a container as a table, and a record or container
  field as a band over it.
- Values are typed over and must fit their type; elements are inserted and deleted as rows; a
  dictionary's key is typed over to rename its element.
- A change to the schema that can't lose data reaches the objects by itself. Any other leaves the
  data as it is, shows `#ERR` where it can and the notice "Doesn't fit its schema", and fails
  `check`. Rename field and Apply schema make the objects fit again.
- The engine writes an object's JSON in one form, one record a line where it fits, whenever it
  changes the object itself, and keeps it as typed until then.
- In a markdown document, `embeds --alt` gives each picture of an object sheet the same sentence
  as any sheet's ([a guide for agents](agent-guide.md)), and the file's map names its schema sheet.

**Code views:**

- An author who wants the data in the document runs `code`, which prints a code view: the object
  block's JSON as a code block, shown, collapsed in `<details>`, or hidden in an HTML comment. Its
  info string names its source, and `embeds` keeps it up to date.

## Open points

**Phase 1:**

1. **Rebuilding on leaving the tab.** A builder may run for up to its 3 s limit, so leaving the tab
   of an editable data sheet could pause that long, and longer with its validator.
2. **What an object sheet's page says.** It could say more than that it holds JSON data, as the
   shape of the value: an object of 3 keys, or an array of 12 values.

**Phase 2:**

3. **A schema or a validator.** A builder's data sheet with a schema could be checked by its schema,
   and need no validator, or a validator could check what a schema can't say.
4. **Keys that look like whole numbers.** In every JavaScript object, keys such as `"7"` and `"42"`
   come first, in numeric order, whatever order they were added in. So a dictionary keyed by such
   numbers can't keep its order in the layout, or once the engine writes its JSON. Nothing sorts or
   moves elements either, and whether the file should write a dictionary's keys sorted, for
   steadier diffs, is open.
5. **A new dictionary element's key.** Today a placeholder, `key1`, which is then typed over. The
   editor could ask for the key instead.
6. **The head of a dictionary's keys.** Always Key today. A dictionary field could name it, as SKU.
7. **Keys that differ only in spaces or case** are different keys, so `"BEAN-1"` and `"BEAN-1 "`
   are two elements.
8. **One error stops every object.** A schema with `#ERR` in any cell lays out no object that uses
   it, even one whose types the error doesn't touch. This could be narrowed to the types that each
   root reaches.
9. **When the JSON takes the engine's form.** The first edit through the layout writes the whole
   block in the engine's form, which can change many lines at once. Whether to do that as soon as
   a block names a schema, or to keep each line as typed where it can, is open.

**Code views:**

10. **Code views of tables.** `code` could print a sheet of cells' markdown table too, for an
   author who wants a table's values in the document as well as in its pictures.
11. **A code view of part of the object,** as only the café's stock, named by a path after the
    sheet's name.
