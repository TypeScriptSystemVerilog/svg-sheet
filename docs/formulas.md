# Formulas

A formula is `=` followed by one JavaScript expression. It names the cells of its own sheet as
`B3`, and those of another sheet in its file by that sheet's name and a dot, as `Costs.B3`. Every
sheet of a file is calculated together.

- **References.** `B3` is the value of cell B3, and `$B$3` means the same. An empty cell is `null`,
  which counts as 0 in arithmetic. A `$` matters when a formula is filled ([editing](editing.md)):
  `$B` keeps the column B and `$3` keeps the row 3, as in Excel.
- **Ranges.** `D4_D8` is the array of D4 to D8, row by row. A range can't be written `D4:D8`,
  because that isn't JavaScript; `D4_D8` is an identifier, so no rewriting is needed.
- **Other sheets.** `Costs.B4` is the value of cell B4 on the sheet Costs, and `Costs.B4_B8` is the
  array of its B4 to B8, so `=SUM(Costs.B4_B8)` adds them up. A `$` works as it does on the
  formula's own sheet, as in `Costs.$B$4`. Like `D4_D8`, this is plain JavaScript: the sheet's name
  is a name in the formula, and its cells are its properties. Excel writes `Costs!B4`, which isn't
  JavaScript. [trip-budget.sheet.svg](../examples/trip-budget.sheet.svg) adds up two sheets on a
  third, as in `=Travel.D5` and `=MAX(Travel.D2_D4, Stay.D2_D3)`.
- **Object sheets.** An object sheet's name is its JSON data, which a formula reads by its path, in
  JavaScript: `=Cafe.name`, `=Cafe.orders.length`, `=Cafe.stock['BEAN-1'].qty`, or
  `=SUM(Cafe.orders.flatMap(o => o.lines).map(l => l.qty))`. A path names data, not a cell, so
  `Cafe.B4` is the key `B4`. The data is frozen, so a formula can't change it. A record or a list
  shows `#VALUE`, a key the data lacks shows nothing, and reading on past it, as `Cafe.nope.qty`,
  shows `#ERR` ([object sheets](object-sheets.md#formulas)).
  [cafe-orders.sheet.svg](../examples/cafe-orders.sheet.svg) sums a café's orders this way.
- **Functions.** `SUM`, `MIN`, `MAX`, `COUNT`, `AVERAGE`, `ROUND`, `ROUNDUP`, `ROUNDDOWN`,
  `CEILING`, `FLOOR`, `ABS`, `SQRT`, `IF`, `AND`, `OR` and `NOT` work as in Excel. Everything else
  in JavaScript is there as well, such as the `? :` in the budget's discount,
  `=D9 > 1000 ? -B10 * D9 : 0`, and the `**` in the loan's monthly payment.
  [formula-tour.sheet.svg](../examples/formula-tour.sheet.svg) shows more.
- **Errors.** A cell shows `#ERR` when its formula throws, as it does for a sheet that doesn't
  exist, and `#CYCLE` on a circular reference, even one through other sheets. It shows `#NUM` for
  an infinite or not-a-number result, and `#VALUE` for a result that is not a number, text or
  true/false, such as a sheet on its own. `#REF` is a reference to a deleted row, column or sheet,
  a name after a sheet's name that isn't a cell or a range, such as `Costs.total`, or a cell of a
  [chart sheet](chart-sheets.md), which has none. `#TIMEOUT`
  is a recalculation that took too long ([security](security.md)). An error flows on to the cells
  that use it, on any sheet.

**Sheet names in formulas.** A formula can name a sheet whose name is a JavaScript name that means
nothing else in a formula. The editor gives a sheet only such a name, and refuses any other,
saying why:

- a name with a `-`, such as `Q1-costs`, which a formula reads as a subtraction;
- a cell or a range, such as `Q1`, `FY2026` or `A1_B2`;
- a function, such as `SUM`, or `REF_ERROR`;
- one of JavaScript's reserved words or standard built-ins, such as `if`, `Math` or `Date`.

A file written by hand, or by engine 0.7, can still have such a name. That sheet reads and draws as
before, but no formula can name it, and `recalc` and `check` warn of it.

**When references move.** Inserting or deleting rows and columns moves every reference to the
cells that moved, with or without `$`, as in Excel. When you delete a row or column, a formula that
referred to a cell in it gets `REF_ERROR` in that reference's place, so it shows `#REF` until you fix
it. A range that loses some of its cells shrinks; a range that loses all of them becomes
`REF_ERROR`. Filling a formula moves its references by as many rows and columns as the copy is from
the original, except where a `$` pins them. Each end of a range moves on its own, so
`=SUM($B$4_B4)` filled down gives a running total. A reference that a fill would move off the sheet
becomes `REF_ERROR`.

**When another sheet's references move.** A reference to another sheet moves with that sheet's
rows and columns, from whichever sheet names it: inserting a row above row 3 of Costs turns
`Costs.B4` into `Costs.B5` on every sheet, and deleting row 4 of Costs turns it into
`Costs.REF_ERROR`, which shows `#REF`. Rows inserted on the formula's own sheet move its own
references, and not those it names on other sheets. Filling a formula moves `Costs.B4` as it moves
`B4`. Renaming a sheet renames every reference to it, and deleting a sheet turns each reference to
it into `REF_ERROR.B4` and the like, which show `#REF`. Ctrl+Z puts back the sheet and its
references.
