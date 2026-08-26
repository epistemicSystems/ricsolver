# BOM extraction hints — Bosch Rexroth WE 6, series 6X

Naming conventions and how to read the document's notation (never values).

## What is a line

- Every row of the accessories table (p. 27, "Mating connectors and cable sets" and "Energy savings and
  fast switching") that prints a material number is a BOM line; `partNo` is the material number
  (`R9…`), `desc` the designation plus the version text, `itemNo` the table's own "Item" column
  (`10, 14` means the part serves both legend items: use `10`). The "a" / "b" versions of a mating
  connector are separate lines: "a" applies when solenoid "a" is present, "b" when solenoid "b" is
  (see below).
- The "Valve mounting screws (separate order)" table (p. 23) is a parts table: one line per row that
  prints a material number (`itemNo` = `screws`, qty as printed), predicate on `clamping`
  (42 mm is the no-code token `""`, 22 mm is `Z`); the "or" rows are alternatives for the same
  clamping length and get the same predicate. A row marked "Not included in the Rexroth delivery
  range" has no part number and is not a line.
- The locking pin for the locating hole (p. 23, legend item 25, material no. printed there) is a line
  with `itemNo` = `25`, predicate on `locating`.
- The manual-override special tool (p. 2, footnote 1, material no. printed there) is a line with
  `itemNo` = `tool`, predicate: any manual override fitted (`override` is not `""`), qty 1, `notes`
  carrying the footnote text.
- Two service parts are attested but gated (p. 28: "Information on available spare parts:
  www.boschrexroth.com/spc"): the detachable solenoid coil (p. 2, box 07; p. 23, legend items 1, 2
  and 23) and the seal rings for ports A, B, P, T (p. 23, legend item 19). Emit them as lines with
  `partNo` = `gated — boschrexroth.com/spc`, `provenance.status` = `placeholder`, and a locator that
  names both the attesting legend item and p. 28. Coil "a" is `itemNo` `1`, coil "b" is `2` (one
  line each, qty 1, predicate = the solenoid's presence, `desc` naming the voltage position); the
  seal rings are `itemNo` `19`, qty 4, `{"always": true}`, `desc` noting the material follows `seals`.
- No kit is printed anywhere in the document: `kits` is `[]`.

## Predicates

- Connector lines apply to the `connection` token the row names in quotes ("K4", "C4", "K40",
  "K72L", "DK6L"); a version restricted to a voltage ("24 V") adds `voltage`; "With rectifier"
  versions apply with the voltages whose column p. 7 marks "Rectifier required".
- The PWM amplifier rows (p. 27) carry three footnotes: symbols, voltage and connection — `and` them.
  Where a footnote names a symbol family ("symbols C, D, E, J, G, L and M"), it covers that symbol's
  printed variants (`C46`, `D46`, `D73`, `E73`, `G73`, `J73`, and the `.A`/`.B` two-position versions).
- Solenoid presence, from the symbol page (p. 9) and the `symbol` attrs of the grammar:
  solenoid "a" is present unless the symbol's `energized` attr is `b` or the symbol is one of the
  single-solenoid symbols drawn with the solenoid on side b (`B`, `B73`, `Y`, `Y73`); solenoid "b" is
  present when `solenoids` is 2, or `energized` is `b`, or the symbol is `B`/`B73`/`Y`/`Y73`, or the
  symbol is a two-position `A`/`C`/`D` symbol (`A`, `A73`, `C`, `C46`, `D`, `D46`, `D73`) ordered with
  spring return `O` or `OF` (p. 9: the …/O.. and …/OF.. drawings have two solenoids; the standard
  drawing has one solenoid and a spring).

## Provenance

`sourceId` is exactly the document id given on the command line. Locators name the page, table and
row: "p. 27, Accessories, Mating connectors and cable sets, item 10/14, row Z5L1"; "p. 23, Valve
mounting screws, clamping length 42 mm, row ISO 4762 - M5 x 50 - 10.9-flZn-240h-L".
