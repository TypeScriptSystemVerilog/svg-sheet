# Formulas

A formula is `=` followed by one JavaScript expression. It sees only the cells of its own sheet: in a
file with several sheets, each sheet calculates on its own.

- **References.** `B3` is the value of cell B3, and `$B$3` means the same. An empty cell is `null`,
  which counts as 0 in arithmetic. A `$` matters when a formula is filled ([editing](editing.md)):
  `$B` keeps the column B and `$3` keeps the row 3, as in Excel.
- **Ranges.** `D4_D8` is the array of D4 to D8, row by row. A range can't be written `D4:D8`,
  because that isn't JavaScript; `D4_D8` is an identifier, so no rewriting is needed.
- **Functions.** `SUM`, `MIN`, `MAX`, `COUNT`, `AVERAGE`, `ROUND`, `ROUNDUP`, `ROUNDDOWN`,
  `CEILING`, `FLOOR`, `ABS`, `SQRT`, `IF`, `AND`, `OR` and `NOT` work as in Excel. Everything else
  in JavaScript is there as well, such as the `? :` in the budget's discount,
  `=D9 > 1000 ? -B10 * D9 : 0`, and the `**` in the loan's monthly payment.
  [formula-tour.sheet.svg](../examples/formula-tour.sheet.svg) shows more.
- **Errors.** A cell shows `#ERR` when its formula throws, `#CYCLE` on a circular reference, `#NUM`
  for an infinite or not-a-number result, `#VALUE` for a result that is not a number, text or
  true/false, `#REF` for a reference to a deleted row or column, and `#TIMEOUT`
  ([security](security.md)). An error flows on to the cells that
  use it.

**When references move.** Inserting or deleting rows and columns moves every reference to the
cells that moved, with or without `$`, as in Excel. When you delete a row or column, a formula that
referred to a cell in it gets `REF_ERROR` in that reference's place, so it shows `#REF` until you fix
it. A range that loses some of its cells shrinks; a range that loses all of them becomes
`REF_ERROR`. Filling a formula moves its references by as many rows and columns as the copy is from
the original, except where a `$` pins them. Each end of a range moves on its own, so
`=SUM($B$4_B4)` filled down gives a running total. A reference that a fill would move off the sheet
becomes `REF_ERROR`.
