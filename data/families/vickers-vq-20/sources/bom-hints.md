# BOM hints — Vickers by Danfoss VQ single vane pump, 25/26/30/31, design 20

Naming and how to read the tables. Every value comes from I-3165-S
(`AX438768117869en-000101`); the design guide is not a source for this family.

## Item numbers are ours, not the manual's

The manual prints part numbers as callouts on the exploded views and as columns in the p. 2
table, but **no item numbers**. Assign `itemNo` as sequential integers in the order the p. 2
table's columns run (screw, pin, inlet support plate, seal pack, flex-side plate kit, rotor,
vane kit, ring, outlet support plate), then the p. 3 parts (body S/A, bearing, shaft, shaft
seals, snap rings, back-up ring, O-rings, ring sealing, cover, mounting bracket, mounting
screw), then the cover from the p. 2 cover table. Keep them stable: they are the join key the
diagram and the kits use.

## The p. 2 capacity table

One row per capacity code (`2*VQ12A` … `3*VQ28A`); the row label's leading `2*`/`3*` is the
series group, and `A` is the port-connection code the row was printed under, not a restriction.
**Cells are merged down a run of rows and printed once**: the screw, pin, inlet support plate,
seal pack, flex-side plate kit, rotor and vane-kit columns each carry one value for a run of
capacity codes and are blank on the rows that continue it. A blank cell there means "same as the
row above", *not* "no part" — the opposite of the Char-Lynn rule, where a blank trailing quantity
cell was deliberate. Read the vertical extent of each printed value before writing predicates.

`appliesWhen` for a row that spans a run of capacity codes is `{ "in": ["capacity", [...]] }` over
exactly the codes it spans; for a single row, `{ "eq": ["capacity", "<code>"] }`. Where a value
spans every row of a series group, key it on `series` instead and say so in the locator.

The band header "THESE PARTS ARE INCLUDED IN CARTRIDGE KIT" tells you which columns the cartridge
kit's `includes` lists — it does not change those parts' own BOM lines.

## Kits

- **Cartridge kit** — the `CART. KIT` column is the standard (NBR) kit, the `F3 CART. KIT` column
  the Viton one. `appliesWhen` keys on `capacity` **and** `viton`.
- **Rotation is a suffix on the kit number, not a different kit.** p. 4, PARTS ORDERING: *"PARTS ARE
  THE SAME FOR BOTH RIGHT AND LEFT HAND ROTATION… KITS ARE ASSEMBLED AND TESTED FOR EITHER RIGHT OR
  LEFT HAND ROTATION. IF LEFT HAND ROTATION IS REQUIRED, IT SHOULD BE SPECIFIED ON PARTS ORDER BY
  ADDING SUFFIX ''L'' TO KIT NUMBER. FOR EXAMPLE, 416439-L."* So emit **two** kit rows per printed
  kit number: the number as printed with `rot` right-hand, and the number plus `-L` with `rot`
  left-hand. Both carry the same `includes`. Quote the sentence in the left-hand kit's provenance
  locator — the suffix is a printed rule, not a guess.
- **Shaft seal kits** — p. 2 names the single-shaft-seal kit and its F3 equivalent, and the
  double-shaft-seal kit and its F3 equivalent. These key on `mounting` (which decides single vs
  double shaft seal) and `viton`.
- **Mounting kit** — p. 3 names one for the foot-mount assembly; key it on `mounting`.

## Predicates from the p. 2 / p. 3 tables

- Cover: the p. 2 cover table's rows are model **patterns** (`2*VQ*A/C-(*)***-20(*)`). Read them as
  a predicate over `series` (the leading digit group) and `ports` (the `A/C` or `B/D` choice), not
  as codes.
- Body sub-assembly and bearing: the p. 3 table pairs each series with a duty, a bearing and a body
  S/A, and the body column's own model patterns (`2*VQA/D`, `2*VQB/C`, …) restrict it by `ports`.
- Shafts: the p. 3 SHAFTS table keys the shaft part number on the shaft code (grammar position
  `shaft`). Where the KEY and NUT columns print a number, they are separate BOM lines with the same
  predicate. A column that is blank for a row means that row has no such part.

## Quantities

The manual distinguishes two kinds of parenthetical, and only one is a quantity:

- **"(n REQ'D)"** is how many of that part the pump takes — "SCREW (2 REQ'D)", "SEAL PACK (4 REQ'D)",
  "SCREW (4 REQ'D)" on the cover table. That number is `qty`.
- **Anything else in parentheses describes the part**, and `qty` is 1. "VANE KIT (10 VANES & 10
  INSERTS)" is *one* kit whose contents are ten vanes and ten inserts — ordering qty 10 would be a
  hundred vanes. Keep the description in `desc` or `notes`; never let it become the quantity.

Where no parenthetical is printed, `qty` is 1.

## Provenance

`sourceId` is exactly the document id given on the command line. Locators name the page, the table
and the row or column: "p. 2, capacity table, row 2*VQ21A, column RING"; "p. 3, SHAFTS table, row
11"; "p. 4, PARTS ORDERING". No part number without a locator; nothing here is gated, so there
should be no `placeholder` rows at all.
