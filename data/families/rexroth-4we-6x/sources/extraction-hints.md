# Extraction hints — Bosch Rexroth WE 6, series 6X

Authoring conventions for the model-assisted pipeline (naming and how to read the document's
notation only — every value still comes from the document; see packages/pipeline/src/prompts.ts
for why hints must never carry data).

## Grammar

The ordering code (pp. 2–4) is a row of 21 numbered boxes; one position per box, in box order,
except box 21 (`*`, "further details in the plain text"), which is free text and is **not** a
position. Boxes 08 (electrical voltage) and 11 (electrical connection) take their tokens from the
four tables on pp. 5–8; box 04 (symbol) takes its tokens from p. 9.

`separatorBefore` is the literal printed between the boxes in the header row, and the type
designation on p. 10 (`.WE 6 E6X/.E...`) gives the spacing of the printed form:

| Box | id | separatorBefore | flags |
|---|---|---|---|
| 01 Main ports | `ports` | `""` | |
| 02 Directional valve | `type` | `""` | |
| 03 Size | `size` | `" "` | |
| 04 Symbol | `symbol` | `" "` | `safetyCritical: true` |
| 05 Component series | `series` | `""` | |
| 06 Spring return | `spring` | `"/"` | `optional: true`; the "no code" row is the token `""` |
| 07 Solenoid | `solenoid` | `""` | |
| 08 Electrical voltage | `voltage` | `""` | tokens from pp. 5–8 |
| 09 Manual override | `override` | `""` | `optional: true`; "no code" row is `""` |
| 10 Corrosion resistance | `corrosion` | `""` | `optional: true`; "no code" row is `""` |
| 11 Electrical connection | `connection` | `""` | tokens from pp. 5–8 |
| 12 Spool position monitoring | `monitoring` | `""` | `optional: true`; "no code" row is `""` |
| 13 Switching time increase | `switching` | `"/"` | `optional: true`; "no code" row is `""` |
| 14 Throttle insert | `throttle` | `""` | `optional: true`; "no code" row is `""` |
| 15 Clamping length | `clamping` | `""` | `optional: true`; "no code" row is `""` |
| 16 Control spool play | `play` | `""` | `optional: true`; "no code" row is `""` |
| 17 Seal material | `seals` | `""` | `optional: true`; "no code" row is `""` |
| 18 Approval / porting pattern | `approval` | `"="` | `optional: true`; "no code" row is `""`; the printed codes `= UR`, `= CSA`, `= AN` are the separator `=` plus the values `UR`, `CSA`, `AN` |
| 19 Locating hole | `locating` | `"/"` | `optional: true`; "no code" row is `""`; the printed code `/62` is the separator `/` plus the value `62` |
| 20 Special version | `special` | `" "` | `optional: true`; "no code" row is `""` |

Every position: `matching: "longest"`; grammar `normalize: { "uppercase": true, "collapseWhitespace": true }`.
Token `value` is the code printed in the right-hand column of the box's table, exactly (for boxes
18 and 19 without the separator glyph, as above). A "no code" row's `meaning` is that row's text.

### Reading the symbol page (p. 9) for box 04

- Every code printed to the right of a symbol drawing is a token (`A`, `A73`, `C`, `C46`, … `W73`, `E1-`
  with its trailing hyphen). The labels `…/O..` and `…/OF..` next to the two-position drawings are
  box 06 variants, not symbols.
- `.A` / `.73A` and `.B` / `.73B` are notation: the dot stands for any three-position (4/3) symbol
  code, and the suffix orders the two-position, single-solenoid version that energizes solenoid "a"
  (rest position 0 and position a) or "b". Footnote 1 gives the examples `..EA..` and `..E73A..`.
  Emit those derived tokens for every three-position symbol (and its `73` variant), each with a
  locator naming the base symbol and footnote 1.
- A footnote that names a symbol family ("symbols A, C and D", "symbols C, D, E, J, G, L and M")
  covers that symbol's printed variants (`A73`, `C46`, `D46`, `D73`, …); say so in the constraint's
  description. (Footnote 3 on p. 9 makes this necessary: `C46`/`D46` exist only with "OF".)

### Attr names and value spellings (JSON numbers where numeric)

Carry an attr only when the token's row or table prints the property; never add a negative default
for a row that is silent about it — a predicate tests presence, and silence is not a printed fact.

- `ports`: `mainPorts` (3 | 4).
- `type`: `valveType` (`directional`).
- `size`: `nominalSize` (6).
- `symbol`: `spoolPositions` (2 | 3), `solenoids` (1 | 2), `energized` (`a` | `b`, on the `.A`/`.B`
  derived tokens only), `smoothSwitching` (true on the `73` variants — p. 10, "Version .73…A12"),
  `preOpening` (true on `E1-` — p. 9, footnote 2).
- `series`: `series` (as printed, e.g. `6X`).
- `spring`: `springReturn` (true | false), `detent` (true, on the row that prints it).
- `solenoid`: `solenoid` (`wet-pin`), `detachableCoil` (true).
- `voltage`: `current` (`dc` | `ac`), `nominalV` (number; for AC codes the supply voltage the
  column heads), `frequencyHz` (`50/60` | `60` | `50`, as the column head prints), `ratedA`
  (number; the rated current I_Nom row of the same column — for AC give the 50 Hz value where
  printed, else the 60 Hz value), `rectifier` (true, where the column is marked "Rectifier required"
  or the code ends in `R`).
- `override`: `manualOverride` (true | false), `lockable` (true, where the row says so),
  `concealed` (true, on the "concealed" row), `button` (`mushroom-small` | `mushroom-large` | `nut`).
- `corrosion`: `saltSprayH` (number, hours from the row text).
- `connection`: `connection` (`individual` | `central`), `connector` (the connector column text
  as printed, e.g. `3-pole (2 + PE) according to DIN EN 175301-803`), `poles` (number, where
  printed), `indicatorLight` (true), `interferenceProtection` (true), `ipClass` (`IP65` | `IP66` |
  `IP69K`), `protectionClass` (`I` | `III`).
- `monitoring`: `switchType` (`QM` | `QR` | `QS`), `monitored` (the monitored position(s) as the row
  prints them, e.g. `a`, `b`, `0`, `a and b`, `0 and a`), `spoolPositions` (2 for QM, 3 for QR, from
  the table's own headings).
- `switching`: `switchingTimeIncrease` (true).
- `throttle`: `port` (`P` | `A` | `B` | `A and B` | `T`), `throttleMm` (number).
- `clamping`: `clampingMm` (number).
- `play`: `spoolPlay` (`standard` | `minimum` | `increased`).
- `seals`: `sealMaterial` (`NBR` | `FKM` | `HFC` | `low-temperature`), as the row names it.
- `approval`: `approval` (`UR` | `CSA`), `portingPattern` (`ANSI B93.9`, on the `AN` row).
- `locating`: `locatingHole` (true), `lockingPin` (as printed).
- `special`: `reducedPower` (true), `maxPressureBar` (from p. 11, "Version SO407").

`canonical`: `{ "size": "nominalSize", "seals": "sealMaterial", "voltage": "nominalV", "connection": "connection" }`.

## Constraints

Encode every availability matrix and footnote as a constraint with a locator naming the table or
footnote:

- The connection × voltage tables (pp. 5–8): for each connection token, `id` =
  `connection-<token>-voltages`, `when` = `{ "eq": ["connection", <token>] }`, `require` =
  `{ "in": ["voltage", [<every voltage whose cell is ✓ in any of the four tables>]] }`. The same
  code appears in more than one table (`K4` on p. 5 and p. 7, `DL` on p. 6 and p. 8): one constraint
  per connection token, the union of its ✓ columns.
- The corrosion-resistance table (p. 2): `id` = `corrosion-<token>-availability`, `when` on the
  corrosion token, `require` an `or` of `and`s over `connection` and `voltage` for its ✓ cells,
  `and` the manual-override columns as an `in` over `override`.
- A footnote or row text that restricts a token ("only direct voltage", "not for version …",
  "only with version …", "only possible with symbols …"): `id` = `<positionId>-<tokenValue>-requires-<otherPositionId>`
  (or `-excludes-`), `when` on the restricted token, `require` the condition as `eq` / `in` / `not` /
  `and` over the other positions' tokens. "Direct voltage" means the `voltage` tokens whose
  `current` is `dc`. Where the footnote names a code that is not a token as printed (e.g. "DKL"),
  carry the footnote text verbatim in the description and choose the tokens it evidently
  abbreviates, saying so in the locator.
- The spool-position-monitoring rows (p. 3, box 12) are restricted to two- or three-position
  valves: `require` `{ "attr": ["symbol", "spoolPositions", "eq", 2] }` (or 3).

## Examples

`examples[]` may only carry codes the document itself prints. This document prints none in full
(`Type .WE 6 E6X/.E...` on p. 10 is a pattern, not a code): leave `examples` empty rather than
compose one from the tables.

## Provenance

`sourceId` is exactly the document id given on the command line. Locators name the page and the
box or table: "p. 2, ordering code, box 09 Manual override, row N9"; "p. 5, DC voltage – individual
connection, row K4K, columns G12 … G26"; "p. 9, Symbols, footnote 1 applied to symbol J".
