# Sources — Char-Lynn 2000 series Geroler motors

Both documents are on the manufacturer domain (assets.danfoss.com) and were verified there in the
source audit (docs/sources.md). The PDFs are not committed (`sources/*.pdf` is gitignored); download
them into this directory to validate the data against the originals.

| sourceId | Document | Used for |
|---|---|---|
| AX456267232683en-000101 | Parts Manual, "Danfoss Char-Lynn 2000 series Geroler motors 003, 004, 005", November 2023, rev 0101 — https://assets.danfoss.com/documents/latest/355955/AX456267232683en-000101.pdf | product numbers (p. 7), part numbers by design code (pp. 5–6), seal kits (p. 6), exploded view (p. 4), ordering (p. 8) |
| BC453983407117en-000104 | Low Speed High Torque Motors — Char-Lynn selection guide/catalogue — https://assets.danfoss.com/documents/latest/354556/BC453983407117en-000104.pdf | mounting types (p. 138), shafts (pp. 130–131), ports (pp. 134–135), displacement in cm³ (p. 138 model-code table); product-number chart (p. 137) used to confirm the 106-1009 misprint |

Transcription notes (all data is `status: "draft"`, `extractedBy: "model"` until a human validates it):

- The parts list prints `106-109` for the bearingless 100 [6.2] staggered-port motor; the catalogue chart (p. 137) gives 106-1009, which is what the token carries. The token's provenance records both.
- The 180°-port table prints "11-1/4 in tapered" for two rows; read as 1-1/4 in tapered (the staggered table's label), recorded on those tokens.
- The check-plug O-ring is printed `250003-903` in the 003/004 columns and `25000-903` in the 005 column; each directory carries what its column prints, with a note.
- Displacement in cm³ (`displacementCc`) comes from the catalogue, not the parts list; in³ and the displacement code come from the parts list column headers.
- Product numbers outside the parts list's tables (SAE B flange, 4-bolt, G 1/2 BSP ports, 41/90/490 displacements on catalogue p. 137) are not modelled: they have no parts list.
- Seal-kit contents are not enumerated by the parts list, so `includes` is empty; the kit names carry the printed description.
- Regenerate with `pnpm pipeline:charlynn-2000` (packages/pipeline/src/charlynn-2000.ts holds the transcribed tables).
