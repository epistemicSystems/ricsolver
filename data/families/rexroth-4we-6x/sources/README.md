# Sources — Bosch Rexroth WE 6, series 6X (3WE 6 / 4WE 6)

| sourceId | Document | Used for |
|---|---|---|
| RE23178-2019-01 | Data sheet **RE 23178, edition 2019-01** "Directional spool valves, direct operated, with solenoid actuation — Type WE, size 6, component series 6X" (replaces 2013-06, 23183, 23208 and 23178-00), Bosch Rexroth AG, 28 pp. Retrieved by the owner 2026-08-26; media-ID URL on boschrexroth.com: https://www.boschrexroth.com/media/2ef9f5e4-8434-4aac-9ffc-ca7c8617844a (verified 2026-08-26 — the file it serves is byte-identical to the copy curated from, sha256 965d60ff…, 28 pp.) | ordering code (pp. 2–4, 21 boxes), electrical connections and voltages (pp. 5–8), symbols (p. 9), function (p. 10), technical data (pp. 11–13), electrical connection assignment (pp. 24–26), accessories with material numbers (p. 27), project planning / further information (p. 28) |

| RX-CATALOG-2026-08-26 | **Bosch Rexroth online product catalogue** — product pages on boschrexroth.com, read 2026-08-26. A live site, so the retrieval date is the only edition it has | `grammar.examples[]`: eleven complete ordering codes, each quoted verbatim from its own product page, material numbers in the notes |

The PDF is not committed (`sources/*.pdf` is gitignored); it lives here as `RE23178-2019-01.pdf`.
The source audit (`docs/sources.md`) recorded edition 2013-06; this directory is curated from 2019-01,
which folds in the former data sheets 23183 (smooth-shift ".73…A12") and 23208.

Layers (docs/sources.md): grammar **public** (this document); parts list **gated** — p. 28 points spare
parts at www.boschrexroth.com/spc. What the data sheet itself prints with material numbers is the
accessories table on p. 27 (mating connectors, PWM connector amplifiers) and the manual-override
special tool (p. 2, footnote 1): those are the only part numbers this family carries as values.
The detachable solenoid coil (p. 2, box 07) is a real service part with no public number and is
entered as `placeholder` with the spc locator; no seal kit is entered because the document never
names one.

**Adjacent family, not this one:** `RE 23178-VE1` (edition 2022-03, replaces 03.15) covers **type WE…VE1**,
the explosion-protected version — same size 6 and series 6X, 70 l/min. A `…VE1` name plate will not decode
against this grammar and needs its own directory; it is not a variant of these tables.

## Findings while curating

- **The data sheet prints no complete type code.** The only designations are the box header
  (`WE 6 6X / E /`, pp. 2–4) and `Type .WE 6 E6X/.E...` (p. 10), so there is no *data-sheet* golden and
  none was composed from the tables. The goldens come instead from Rexroth's own product catalogue
  (RX-CATALOG-2026-08-26): eleven complete ordering codes, each quoted verbatim from its product page.
  They are recorded in the data sheet's printed spacing (p. 10), because that is what `print` emits and a
  golden must round-trip; the catalogue prints most of them unspaced and each note says so. A bench
  nameplate is still worth adding when one is read — it is the only golden that proves a *unit* rather
  than a catalogue entry.
- **Printed form follows p. 10:** a space after `WE` and after the size (`4WE 6 D6X/…`), everything
  else contiguous; the parser also accepts the unspaced nameplate form `4WE6D6X/…`.
- **Group separators.** The header row prints one `/` before box 06 (spring return) and one before
  box 13 (switching time increase) — five cells sit between `E` and the second `/`, so spool position
  monitoring (box 12) attaches straight after the connector, `…K4QMAG24` — and boxes 06 and 09–20 all
  have a "no code" row. So `/` is printed before whichever box of the run prints first (`…6X/EG24…`,
  `…K4/V`), and a token that
  carries its own separator (`/62`, `=UR`, ` SO407`) replaces it. `print` in `packages/core` carries an
  absent token's separator forward for this reason (test: "a separator before a run of no-code
  boxes…" in `tests/core.test.ts`).
- **Box 21 (`*`, "further details in the plain text") is not a position:** it is free text, not a code.
- **The symbol table (p. 9) is notation, not a list.** `.A` / `.B` (and `.73A` / `.73B`) are suffixes on any
  three-position symbol (footnote 1: symbol E with spool position "a" is ordered `..EA..`); `…/O..` and
  `…/OF..` are box 06 variants drawn next to the two-position symbols. The extraction hints say how to
  read that notation; the review adjudicates which symbols the suffixes were applied to.

- **`E1-` has no `.A`/`.B` version here.** The suffix rule was applied to every other three-position
  symbol (`EA`, `E73B`, `W73A`, …); `E1-A`/`E1-B` are not attested and were left out (run 3 proposed them,
  run 2 did not). Add them if a nameplate ever shows one.
- **Solenoid count is not a symbol attribute for A, C, D:** the standard drawing has one solenoid and a
  spring, the …/O.. and …/OF.. drawings two. The `solenoids` discriminator and the coil/plug BOM
  predicates branch on `symbol × spring`; only `C46`/`D46` (OF only) carry `solenoids: 2`.
- **The BOM is what the sheet prints:** mating connectors and PWM amplifiers (p. 27), mounting screws and
  the locking pin (p. 23), the manual-override tool (p. 2, footnote 1), and three `placeholder` lines —
  coil a, coil b, seal rings — attested by box 07 and the p. 23 legend but numbered only on the spc portal.

## Boundaries found by checking the grammar against the catalogue

Eleven of thirteen catalogue codes decode clean, with no violations and one candidate each. The two that do
not are both informative, and neither was "fixed" by editing the data:

- **`4WE 6 J6X/EG24N9K40 SO859` (R900774087) — a special version this data sheet does not document.** All 20
  boxes decode, including `K40` (2-pole DT04-2PA connector), which longest-match correctly prefers over `K4`;
  only `SO859` is unknown, because p. 2 documents `SO407` and no other. The parser reports
  `trailing text "SO859"` and stops — the designed behaviour, not a silent wrong answer. Add the token if the
  special version's own documentation ever surfaces.
- **`4WE6EB6X/OFEG24N9K4QS0BG24W` (R901267065) — the catalogue contradicts p. 10.** `spring-OF-requires-symbol`
  quotes p. 10 verbatim: *"Without spring return with 'OF' detent (only possible with symbols A, C and D)"*.
  Yet Rexroth sells this valve, and `EB` is by our own token meaning a **two-position** version (symbol E,
  spool position "b") — the same two-position shape that paragraph describes. So either this is a build
  outside the standard tables, or p. 10's list is narrower than practice. The constraint stays as the
  document states it: the resolver reports the violation and refuses `resolved`, which is the right answer
  for a valve that contradicts its own data sheet. Settle it with Rexroth or the special-version sheet —
  not by loosening a constraint that has a verbatim locator.

## Curation log

| When (local) | Step |
|---|---|
| 2026-08-26 00:35 | RE 23178/2019-01 on disk; sprint 5.1 starts |
| 00:45 | Family scaffold, hints, discriminators, procedures, diagram authored; `print` group-separator change in the engine |
| 00:56 | Grammar runs 1 and 2 launched (`claude -p`, hermetic, pp. 1–11) |
| 01:14 | Run 2 valid on attempt 2: 20 positions, 204 tokens, 53 constraints. Run 1 timed out at the 30-minute cap; run 3 launched 01:18 with the corrected box-13 separator |
| 01:23 | BOM run valid on attempt 1: 29 lines (pp. 2, 23, 27), 0 kits; three predicates adjudicated (rectifier plugs, M12 plug, PWM item) |
| 01:24 | `pnpm validate` green for the family; engine tests (12 code shapes, constraints, safety) and bench tests green |
| 01:39 | Run 3 valid on attempt 1; vs run 2: 16 blocking, 228 prose, no value/separator/availability disagreement; adjudicated (`docs/pipeline-acceptance.md`, third family); run 2 + C46/D46 attr promoted |
| 04:42 | **Review pass confirmed by the owner:** 300 draft rows accepted through `pnpm review:apply` (reviewer `tlva.minato@gmail.com`); the three gated lines stay `placeholder` — `applyReview` refuses to validate a row with no real value. `pnpm validate`: 0 drafts, 12 placeholder facts |
| 05:0x | Media-ID URL verified (byte-identical to the curated copy). Grammar checked against 13 on-domain catalogue codes: 11 clean → `grammar.examples`, 2 recorded as boundaries above. The grammar **document** row is back to `draft` (a structural edit drops it) and awaits one accept |
| 06:0x | Grammar document row re-accepted by the owner after the goldens were added: the family is 300 validated / 3 placeholder / 0 draft again |
| 07:0x | Two defects found by the new `apps/web/src/diagram-anchors.test.tsx`, both pre-existing: the `connector` question named `anchor-connector`, which never renders because the connector rides on `solenoid-a` (which carries its own anchor and folds it in) — repointed to `anchor-solenoid-a`; and the callouts for items 1 and 10 sat 23 px apart, so one tap target hid the other — callout offsets re-solved against the rendered SVG. Both rows are back to `draft` and need one accept each |
| — | **Open:** the connector-discriminator and diagram rows' accept; a bench nameplate as a golden; one real valve resolved on the bench (plan 5.1 exit) |
