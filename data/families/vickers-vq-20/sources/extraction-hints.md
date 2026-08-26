# Extraction hints — Vickers by Danfoss VQ single vane pump, 25/26/30/31, design 20

Authoring conventions for the model-assisted pipeline (naming and how to read the document's
notation only — every value still comes from the document; see packages/pipeline/src/prompts.ts
for why hints must never carry data).

**One document only.** The grammar and the BOM both come from the Service and Parts Manual
I-3165-S (`AX438768117869en-000101`). The Vane Pump & Motor Design Guide
(`BC440576379238en-000102`) is in this directory for reference but is **not** a source for this
family: its single-pump model code (p. 15) is the current 25/26/35/36/45VQ range, whose series
list and capacity codes differ from this manual's 25/26/30/31 and design 20. Mixing them would
put tokens in the grammar that this family's parts list has never covered.

## Grammar

The model code on p. 4 is ten numbered boxes. Boxes 4, 7 and 8 say "See Table Inside" / "See
Chart Below": their tokens come from the tables on pp. 2–3 and from the inlet-cover-position
chart at the bottom of p. 4, not from p. 4's own text.

| Box | id | separatorBefore | flags |
|---|---|---|---|
| 1 Viton seals | `viton` | `""` | `optional: true`; the "omit if not required" row is the token `""` |
| 2 Series | `series` | `""` | |
| 3 Vane type | `vaneType` | `""` | |
| 4 SAE rated capacity | `capacity` | `""` | tokens from the capacity column of the p. 2 parts table |
| 5 Port connections | `ports` | `""` | |
| 6 Mounting & shaft seal assembly | `mounting` | `""` | `optional: true`; the "Omitted" row is the token `""` |
| 7 Shafts | `shaft` | `"-"` | tokens from the SHAFTS table on p. 3 (the shaft **number**, not the part number) |
| 8 Port positions | `portPosition` | `""` | tokens from the inlet-cover-position chart on p. 4 |
| 9 Design | `design` | `"-"` | |
| 10 Rotation | `rot` | `""` | `optional: true`, **`safetyCritical: true`**; the "Omitted – Right Hand Rotation" row is the token `""` |

Every position: `matching: "longest"`; grammar `normalize: { "uppercase": true, "collapseWhitespace": true }`.

### Notation

- The model designations printed in the tables (`2*VQ*A/C-(*)***-20(*)`, `**VQ***F-**-20(L)`,
  `**VQ**A-***A-20(L)`) are **patterns**, not codes: `*` stands for any character of that box,
  `(x)` for an optional box, and `A/C` for "either A or C". Read them to learn the printed shape
  and which box sits where — never emit one as a token or an example.
- A box that is omitted when not required is `optional: true` with an empty-valued token whose
  `meaning` is that row's text ("Omitted – Right Hand Rotation"). Absence is a determined value.
- If omitting a box also removes a separator the code prints (box 1 `F3` is printed ahead of a
  hyphen), carry that glyph in the token's own `value` so the printed form round-trips, the way a
  code that carries its own glyph does. Say so in the token's `meaning`.

### Attr names and value spellings (JSON numbers where numeric)

Carry an attr only when the token's row or table prints the property; never add a negative default
for a row that is silent about it.

- `viton`: `sealMaterial` (`FKM` on the F3 row, `NBR` on the omitted row — the manual's own words decide).
- `series`: `frameSize` (number as printed), `duty` (`standard` | `heavy duty`, from the TYPE DUTY
  column on p. 3), `bearing` (the bearing part number that column gives).
- `vaneType`: `vaneType` (as printed).
- `capacity`: `ratedFlowUsgpm` (number — the code *is* the SAE rated capacity at 1200 r/min, 100 psi).
- `ports`: `inlet` and `outlet` (the two column texts as printed, e.g. `SAE 4-Bolt`, `SAE Str. Thd.`).
- `mounting`: `mounting` (`foot` | `flange`), `shaftSeals` (`single` | `double`).
- `shaft`: `shaftType` (the TYPE column text as printed, e.g. `STRAIGHT, KEYED`), `heavyDuty` (true
  only where the TYPE column says so), `splined` (true only on the spline row).
- `portPosition`: `outletPosition` (the chart's description as printed).
- `design`: `design` (number as printed).
- `rot`: `rotation` (`left` | `right`), viewed from the shaft end — the manual says so; repeat it in
  the `meaning`, because this is the safety-critical box.

`canonical`: `{ "capacity": "ratedFlowUsgpm", "rot": "rotation", "viton": "sealMaterial" }`.

## Constraints

Encode only what the manual prints, each with a locator:

- The p. 2 cover table keys the cover part number on the series digit and the port-connection code
  (`2*VQ*A/C`, `2*VQ*B/D`, `3*VQ*A/C`, `3*VQ*B/D`): that is a BOM predicate, not a constraint — do
  not turn it into one.
- The p. 3 body table pairs each series with a duty, a bearing and a body sub-assembly, and pairs
  the body S/A with a port-connection group (`2*VQA/D`, `2*VQB/C`, …): again BOM predicates.
- The shaft table's "SINGLE SEAL MODELS" / "DOUBLE SEAL MODELS" columns restrict which shafts go
  with which mounting: that **is** a constraint (`shaft-<value>-requires-mounting`).
- The p. 2 capacity table lists which capacity codes exist for the `2*` series and which for the
  `3*` series: a constraint per capacity code (`capacity-<value>-requires-series`).

## Examples

`examples[]` may only carry codes the document itself prints in full. The p. 4 template and the
table designations are patterns with `*` wildcards, not codes. If nothing complete is printed,
leave `examples` empty (`--allow-no-examples`) rather than compose one from the boxes.

## Provenance

`sourceId` is exactly the document id given on the command line. Locators name the page and the
box or table: "p. 4, model code, box 5 Port Connections, row A"; "p. 3, SHAFTS table, row 11";
"p. 2, capacity table, row 2*VQ21A".
