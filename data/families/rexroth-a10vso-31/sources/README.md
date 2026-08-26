# Sources — Bosch Rexroth A10VSO series 31

| sourceId | Document | Used for |
|---|---|---|
| RE92711-2026-03-02 | Data sheet **RE 92711/2026-03-02** "Axial piston variable pump A10VSO series 31" (replaces 2025-11-14), Bosch Rexroth AG, 48 pp. Official copy from the Rexroth Media Directory (boschrexroth.com); media-ID URL: _to be recorded_ | type code (pp. 2–3), technical data / displacement (p. 7), combination-pump example codes (p. 41), procedure references (installation instructions p. 43, project planning notes p. 46, safety instructions p. 47) |

The PDF is not committed (`sources/*.pdf` is gitignored); download it into this directory to
validate the data against the original. Note the edition: the source audit (docs/sources.md)
recorded RE 92711/2021-05-17; this directory is curated from the 2026-03-02 edition, which no
longer covers size 140 (referred to RE 92714).

Layers (docs/sources.md): grammar **public** (this document); parts list **gated** (Rexroth
Spare Parts Catalog / distributor) — `bom.json` and `kits.json` stay empty rather than carry
invented rows; a placeholder row needs a document to cite, and none is public.

Regional editions RE-A / RE-E / RE-P may differ (ports, units); this grammar is the base RE
edition. A later diff against RE-A 92711 belongs in a note here.

## Findings while curating

- **Printed form is contiguous.** The order example (p. 41) prints `A10VSO45DFR/31R-VSA12N00`: the only
  separators are the "/" before the series and the "-" before the sealing material. The grammar prints
  that form; spaced nameplate transcriptions (`A10VSO 45 DFR/31R-…`) still parse.
- **The PRD's example code `A10VSO 71 DFR1/31R-PPA12N00` is illegal under this edition:** working port 12
  is available on sizes 18/28/45/100 only (size 71 takes 42), and sealing material P (NBR) is available only
  with the HF-fluid version E (p. 2, box 08). Both surface as constraint violations rather than being
  accepted. The code is most likely from the Americas edition (RE-A 92711), whose port and seal codes
  differ — one more reason the regional edition is part of the sourceId.
- **Absence is a value.** Boxes 01 (Version) and 13 (Connector) each have a "(without code)" row; they are
  tokens with `value: ""` on optional positions (data/families/CLAUDE.md), so a standard pump decodes to one
  candidate, not four.
