# Source audit (Spike 0.2)

Status: **audit complete (model, pass 2, Aug 2026); owner confirmed the source-verification pass 2026-08-25** — per-row
confirmations are recorded in the last column as each family is curated.
Full audit text: `source-audit-pass2.md`. Rules: only manufacturer domains count as official; IDs verbatim;
"not verified" where no on-domain copy resolved. A row is usable for curation only when a human has
opened the on-domain document and filled the last column.

Layer tags — G: ordering-code grammar · P: procedure · L: parts list with part numbers · X: cross-refs.
Values: `public` (on manufacturer domain) · `id-only` (ID confirmed, on-domain PDF not verified) · `gated` · `self` (we curate) · `—`.

| familyId | Family | Grammar doc (edition) | G | P | L | X | Paradigm | Human verified |
|---|---|---|---|---|---|---|---|---|
| rexroth-a10vso-31 | Bosch Rexroth A10VSO series 31 | **RE 92711 / 2026-03-02** (replaces 2025-11-14; sizes 18–100, size 140 moved to RE 92714). RE-A 92711 (Americas) still to be diffed | **public** (owner retrieved the on-domain PDF from the Rexroth Media Directory, 2026-08-25) | id-only (RE 92701-01-B install only; no public teardown) | gated (spc portal) → self | self | piecePart | **validated 2026-08-26** — grammar curated from the 2026-03-02 edition via `pipeline:extract-grammar` (five-run self-consistency protocol, `docs/pipeline-acceptance.md`); all 72 rows accepted through the review flow (`pnpm review:apply`); BOM empty (gated) |
| rexroth-4we-6x | Bosch Rexroth 4WE 6, series 6X | **RE 23178 / 2019-01** (replaces 2013-06, 23183, 23208, 23178-00; older RA 23178/04.04) | **public** — https://www.boschrexroth.com/media/2ef9f5e4-8434-4aac-9ffc-ca7c8617844a (owner retrieved the 2019-01 edition 2026-08-26; the URL was verified 2026-08-26 to serve a byte-identical copy) | — (serviced by replacement; function p. 10, assignment pp. 24–26) | gated (spc, p. 28) → what the data sheet prints: mating connectors and PWM amplifiers p. 27, mounting screws and locking pin p. 23, special tool p. 2; coil and seal rings as `placeholder` | self | valveService | **validated 2026-08-26** — curated from the 2019-01 edition via `pipeline:extract-grammar` (three-run self-consistency, `docs/pipeline-acceptance.md` §"Third family"); all 300 rows accepted through the review flow (`pnpm review:apply`); 11 goldens were then added from the on-domain product catalogue, since the data sheet prints no complete code, and the grammar document row re-accepted 2026-08-26; 3 BOM lines stay `placeholder` — solenoid coils a/b and the port seal rings, attested by p. 2 box 07 and the p. 23 legend but numbered only on the spc portal |
| danfoss-charlynn-2000-{003,004,005} | Char-Lynn 2000 series Geroler motors | BC453983407117en-000104 (LSHT guide) | public | public (in parts list) | **public** AX456267232683en-000101, design codes 003/004/005 | — | piecePart | **validated 2026-08-25** — sources confirmed and every row accepted through the review flow; curated from both on-domain PDFs by `pnpm pipeline:charlynn-2000` (regeneration keeps validation on unchanged rows) |
| danfoss-charlynn-4000 | Char-Lynn 4000 series | same guide | public | public | **public** AX439462038017en-000101 | — | piecePart | |
| danfoss-series-90 | Danfoss Series 90 pumps | BC152886483413en-000912 (Jan 2026) | **public** | public | public (parts/service on assets.danfoss.com) | — | piecePart | |
| vickers-v10-v20 | Vickers V10/V20 (Danfoss-hosted) | BC443078226453en-000101 (legacy Doc 698) | **public** | id-only (M-2005-S, M-2004-S) | id-only (in service data; PDFs off-domain) | — | cartridgeKit | |
| vickers-vq-20 | Vickers VQ vane pumps, 25/26/30/31 series, design 20 | **AX438768117869en-000101 (I-3165-S, rev 07-01-97)** — the parts manual carries its own model code (p. 4); BC440576379238en-000102 (design guide) covers the *current* 25/26/35/36/45VQ range and is **not** a source for this family | **public** | **public** (same doc) | **public** (same doc) | — | cartridgeKit | **validated 2026-08-26** — curated through `pipeline:extract-grammar` + `pipeline:extract-bom` (three concurrent runs each); all 136 rows accepted through the review flow; **zero placeholders** — the first family that can issue a fully-validated packet with nothing gated |
| vickers-v-series | Vickers 20V–45V | BC443076030451en-000101 (legacy #560) | **public** | id-only (I-3157-S, I-3195…3199-S) | id-only | — | cartridgeKit | |
| vickers-pvb | Vickers PVB/PFB | BC448665407170en-000101 | **public** | id-only | public (catalog) | — | piecePart | |
| vickers-pvq | Vickers PVQ | GB-C-2132 (legacy) | id-only | id-only (I-3230/3233/3234-S) | **public** AX444071091971en-000101 (PVQ40/45) | — | piecePart | |
| vickers-pvh | Vickers PVH | GB-C-2010 (legacy) | id-only | id-only (M-2210-S, M-2206…2209-S) | not found on-domain | — | piecePart | |
| rexroth-a10vo-31 | Bosch Rexroth A10VO series 31 | RE 92701 / 2023-04-24 | id-only | id-only (RE 92701-01-B) | gated → self | self | piecePart | |
| rexroth-a4vg-32 | Bosch Rexroth A4VG series 32 | RE 92003 (RE-E 2021-08-11; RE-A 06.2018; RE-P 2023-10-30) | id-only | id-only (RE 92003-01-B) | gated → self | self | piecePart | |
| parker-pvplus | Parker PV016–PV270 (PVplus, design 46/45) | not verified on-domain (MSG30-3245-INST/UK install only) | id-only | public (PMDE service library) | gated | — | piecePart | |
| parker-d1vw | Parker D1VW | HY14-2500/US, HY14-2502/US, HY14-2536/US (91-design) | **public** | public | public (in HY14-2502) | — | valveService | |
| parker-d3w | Parker D3W (32-design) | HY14-2543-M10/US, -M11/US | **public** | **public** | **public** (parts data in bulletins) | — | valveService | |
| danfoss-series-20 | Danfoss Series 20 (Sundstrand) | motors AX152886482371en-000201; pumps TI not verified | id-only/public | id-only (520L0006) | legacy | — | piecePart | |
| sun-cartridge | Sun Hydraulics cartridges | sunhydraulics.com/cartridge-model-codes (live pages) | **public** | bulletin | — (units; no discontinued models; legacy→current cross-ref) | public | replaceUnit | |

## What the audit settles

- **Rexroth gates parts.** Every Rexroth family: grammar ID confirmed, parts behind spc/distributor. A10VSO stays family one, but its BOM will be `placeholder` until curated from a catalog on the bench (`self`, validated by a human with a catalog locator). Datasheet "Replaces:" lines are the only public change record → store them as facts.
- **Danfoss publishes.** Series 90, Char-Lynn 2000/4000, VQ, PVQ40/45: grammar *and* parts on assets.danfoss.com. These are the families that can produce fully-`validated` packets with no placeholders. **Confirmed on VQ 2026-08-26:** 136 rows, 51 BOM lines, 33 kits, no placeholder.
- **Parker D3W** is the cleanest valve family end to end (parts data in on-domain bulletins).
- **No standalone interchange bulletins exist** for any family; revision history lives in design codes, "Replaces" lines, and TI revision tables. `supersedes` + revision facts is the right model.
- **Regional datasheet variants** (RE / RE-A / RE-E / RE-P) may differ (ports, units). Grammar provenance must record which one; the A10VSO prototype was built from RE-A.

## Open items (human, ~1 hour)

1. ~~Retrieve RE 92711 from the Rexroth Media Directory~~ (2026-03-02 edition in hand 2026-08-25; media-ID URL still to be recorded in `data/families/rexroth-a10vso-31/sources/README.md`). Still open: RE-A 92711; diff the two ordering-code tables — the PRD's example code is legal only under RE-A (port 12 on size 71, P seals without E).
2. ~~Confirm on-domain copy of RE 23178. Record its media-ID URL in the family README.~~ Both done 2026-08-26; the media URL serves a byte-identical file.
3. ~~Open each `public` URL above once and fill "Human verified".~~ Owner confirmed the pass 2026-08-25; the Char-Lynn row is filled, the remaining rows get their column entry when their family is curated.
4. The audit's TL;DR associates RE 92714 with both "A10VSO series 32" and "A4VG"; the table says A10VSO series 32. Resolve by opening RE 92714.
