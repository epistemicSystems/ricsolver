# Extraction hints — Bosch Rexroth A10VSO series 31

Authoring conventions for the model-assisted pipeline (naming only — every value still
comes from the document; see packages/pipeline/src/prompts.ts for why hints must never
carry data).

## Grammar

The type code (p. 2–3) is a row of 13 numbered boxes; one position per box, in box order.
Position ids, labels, and structure (`separatorBefore` is the literal printed between the
boxes; `""` where the boxes touch — the order example on p. 41 prints the code contiguous,
with only the "/" and "-" boxes as separators):

| Box | id | separatorBefore | flags |
|---|---|---|---|
| 01 Version | `version` | `""` | `optional: true`; the "(without code)" row is the token `""` (its meaning and attrs come from that row) |
| 02 Axial piston unit | `unit` | `""` | |
| 03 Operating mode | `mode` | `""` | |
| 04 Size (NG) | `size` | `""` | |
| 05 Control device | `control` | `""` | |
| 06 Series | `series` | `"/"` | |
| 07 Direction of rotation | `rot` | `""` | `safetyCritical: true` |
| 08 Sealing material | `seals` | `"-"` (print the hyphen-minus, not the typographic dash) | |
| 09 Drive shaft | `shaft` | `""` | |
| 10 Mounting flange | `flange` | `""` | |
| 11 Working port | `ports` | `""` | |
| 12 Through drive | `throughdrive` | `""` | |
| 13 Connector for solenoids | `connector` | `""` | `optional: true`; the "(no code)" row is the token `""` |

Every position: `matching: "longest"`; grammar `normalize: { "uppercase": true, "collapseWhitespace": true }`.
Token `value` is the code printed in the right-hand column of the box's table, exactly.

Attr names and value spellings (JSON numbers where numeric). Carry an attr only when the token's
row prints the property; never add a negative default (`remote: false`, `highSpeed: false`) for a row
that is silent about it — a predicate tests presence, and silence is not a printed fact.

- `version`: `fluid` (`mineral` on the standard row, `hf` on the HFA/HFB/HFC row), `highSpeed`
  (true on the high-speed row).
- `unit`: `design` (`swashplate`), `nominalPressureBar`, `maxPressureBar`.
- `mode`: `function` (`pump`), `circuit` (`open`).
- `size`: `displacementCc` — the Vg max value from the technical data table (p. 7), as a number.
- `control`: `controlType` (`two-point` | `pressure` | `pressure-flow` | `pressure-flow-power`) on
  every token; then only what the row prints: `directOperated` (true), `actuation` (`hydraulic` |
  `electric`), `pressureCutOff` (true, for rows under "with pressure cut-off"), `remote` (true, for
  "remote controlled"), `xt` (`open` | `plugged`), `flushing` (true), `polarity` (`negative` |
  `positive`), `solenoidVoltage` (number).
- `series`: `series` and `index` as numbers.
- `rot`: `rotation` (`cw` | `ccw`, viewed on the drive shaft).
- `seals`: `sealMaterial` (`FKM` | `NBR`).
- `shaft`: `shaftType` (`splined` | `keyed`), `standard` (the standard named in the row, as printed),
  `highTorque` (boolean, where the row says so).
- `flange`: `standard` (as printed), `holes` (number).
- `ports`: `standard` (as printed), `thread` (`metric`), `layout` (`lateral-opposite`).
- `throughdrive`: `hasThroughDrive` (boolean, on every token), `flangeStandard` (as printed, where the
  section heading gives one), `flange` (the flange designation cell as printed), `hub` (the hub cell as
  printed), `teeth` (number, where printed). Transcribe the diameter sign exactly as the PDF text layer
  prints it: `⌀` (U+2300 DIAMETER SIGN), e.g. `⌀63`, `⌀25`.
- `connector`: `connector` (`none` | `hirschmann`), `suppressorDiode` (false, where the row says
  "without suppressor diode").

`canonical`: `{ "size": "displacementCc", "rot": "rotation", "seals": "sealMaterial", "shaft": "shaftType" }`.

## Constraints

The type-code tables carry a per-size availability matrix (columns 18 … 100; ● available,
○ on request — treat as available, – not available). Encode every row that has at least one
"–" as a constraint: `id` = `<positionId>-<tokenValue>-sizes`, `when` = `{ "eq": [<positionId>, <tokenValue>] }`,
`require` = `{ "in": ["size", [<the sizes whose cell is ● or ○>]] }`, `description` quoting the row,
provenance locating the row. Rows that are ● in every column need no constraint.

A printed cross-reference between positions ("only with …", "order code …") is also a
constraint: `id` = `<positionId>-<tokenValue>-requires-<otherPositionId>`, `when` on the
restricted token, `require` `{ "eq": [<otherPositionId>, <the required token>] }`.

## Examples

`examples[]` may only carry codes the document itself prints. The combination-pump page
joins two complete codes with "+": each half is its own example (without the "+"), noted
as such. Do not compose codes from the table.

## Provenance

`sourceId` is exactly the document id given on the command line. Locators name the page and
the box: "p. 2, type code, box 05 Control device, row DFR1".
