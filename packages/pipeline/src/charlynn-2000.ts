/**
 * Char-Lynn 2000 series Geroler motors, design codes 003 / 004 / 005 — family generator.
 *
 * Transcribes two official Danfoss documents (assets.danfoss.com, verified on-domain in the
 * source audit) into data/families/danfoss-charlynn-2000-{003,004,005}/ and validates every
 * directory with the schemas before writing:
 *
 *   AX456267232683en-000101  Parts Manual, "Danfoss Char-Lynn 2000 series Geroler motors 003, 004, 005",
 *                            November 2023, rev 0101 — product numbers (p. 7), part numbers by design
 *                            code (pp. 5–6), exploded view (p. 4), ordering (p. 8).
 *   BC453983407117en-000104  Low Speed High Torque Motors catalogue — 2000 Series mounting types
 *                            (p. 138), shafts (pp. 130–131), ports (pp. 134–135), displacement cm³ (p. 138).
 *
 * The nameplate carries the product number XXX-XXXX-XXX: a catalogue-assigned prefix + model
 * (mounting, shaft, ports, displacement) and a 3-digit design code. That is the grammar: one
 * `product` position whose tokens carry the physical attributes, one `design` position. Each
 * design code is its own family directory (parts differ), linked by `supersedes`.
 *
 * Everything emitted is `extractedBy: "model"`, `status: "draft"`: a human validates against the
 * on-domain documents (data/families/CLAUDE.md). Values are transcribed verbatim; the two places
 * the parts list misprints are flagged in provenance rather than silently corrected.
 *
 *   pnpm pipeline:charlynn-2000
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { carryArrayValidations, carryGrammarValidations, carryObjectValidation } from "@resolver/schemas/review";
import {
  Diagram,
  FamilyBundle,
  checkBundle,
  checkDiagram,
  type BomLine,
  type Discriminator,
  type Expr,
  type Family,
  type Grammar,
  type Kit,
  type Procedure,
  type Provenance,
  type Token,
} from "@resolver/schemas";

const PARTS = "AX456267232683en-000101";
const CATALOG = "BC453983407117en-000104";
const SERIES = "danfoss-charlynn-2000";
const DESIGNS = ["003", "004", "005"] as const;
type Design = (typeof DESIGNS)[number];

const draft = (sourceId: string, locator: string): Provenance => ({ sourceId, locator, extractedBy: "model", status: "draft" });
const parts = (locator: string) => draft(PARTS, locator);
const catalog = (locator: string) => draft(CATALOG, locator);

// ---------------------------------------------------------------------------
// Vocabulary. Displacement codes and in³ values are the parts list's column headers (p. 7);
// cm³ values are the catalogue's model-code displacement table (p. 138).
// ---------------------------------------------------------------------------
const DISPLACEMENTS = [
  { code: 80, in3: 4.9, cc: 80.6 },
  { code: 100, in3: 6.2, cc: 101.6 },
  { code: 130, in3: 8.0, cc: 130.6 },
  { code: 160, in3: 9.6, cc: 158.1 },
  { code: 195, in3: 11.9, cc: 194.8 },
  { code: 245, in3: 14.9, cc: 244.3 },
  { code: 306, in3: 18.7, cc: 306.6 },
  { code: 395, in3: 24.0, cc: 393.8 },
] as const;

const MOUNTINGS = {
  flange: "2-bolt SAE A flange",
  wheel: "Wheel motor",
  bearingless: "Bearingless",
} as const;
type Mounting = keyof typeof MOUNTINGS;

const SHAFTS = {
  "1in-straight": "1 in straight",
  "1in-straight-crosshole": "1 in straight with crosshole",
  "1in-sae6b-splined": "1 in SAE 6B splined",
  "1-1/4in-straight": "1-1/4 in straight",
  "1-1/4in-14t-splined": "1-1/4 in 14T splined",
  "1-1/4in-tapered": "1-1/4 in tapered",
  none: "no shaft (bearingless)",
} as const;
type Shaft = keyof typeof SHAFTS;

const PORTS = {
  staggered: "7/8-14 O-ring staggered ports",
  "180": "1-1/16-12 O-ring ports 180° apart",
} as const;
type Ports = keyof typeof PORTS;

// ---------------------------------------------------------------------------
// Product numbers — parts list p. 7, transcribed row by row (8 columns = the 8 displacements).
// ---------------------------------------------------------------------------
interface ProductRow {
  ports: Ports;
  mounting: Mounting;
  shaft: Shaft;
  numbers: readonly [string, string, string, string, string, string, string, string];
  /** What the row label literally says when it differs from the shaft vocabulary. */
  printedShaft?: string;
}

const PRODUCT_ROWS: ProductRow[] = [
  // "7/8-14 O-ring staggered ports" table
  { ports: "staggered", mounting: "flange", shaft: "1in-straight", numbers: ["104-1001", "104-1002", "104-1003", "104-1004", "104-1005", "104-1006", "104-1007", "104-1143"] },
  { ports: "staggered", mounting: "flange", shaft: "1in-sae6b-splined", numbers: ["104-1015", "104-1016", "104-1017", "104-1018", "104-1019", "104-1020", "104-1021", "104-1227"] },
  { ports: "staggered", mounting: "flange", shaft: "1-1/4in-straight", numbers: ["104-1022", "104-1023", "104-1024", "104-1025", "104-1026", "104-1027", "104-1028", "104-1228"] },
  { ports: "staggered", mounting: "flange", shaft: "1-1/4in-14t-splined", numbers: ["104-1029", "104-1030", "104-1031", "104-1032", "104-1033", "104-1034", "104-1035", "104-1229"] },
  { ports: "staggered", mounting: "flange", shaft: "1-1/4in-tapered", numbers: ["104-1008", "104-1009", "104-1010", "104-1011", "104-1012", "104-1013", "104-1014", "104-1226"] },
  { ports: "staggered", mounting: "wheel", shaft: "1in-straight", numbers: ["105-1008", "105-1009", "105-1010", "105-1011", "105-1012", "105-1013", "105-1014", "105-1061"] },
  { ports: "staggered", mounting: "wheel", shaft: "1in-sae6b-splined", numbers: ["105-1015", "105-1016", "105-1017", "105-1018", "105-1019", "105-1020", "105-1021", "105-1062"] },
  { ports: "staggered", mounting: "wheel", shaft: "1-1/4in-straight", numbers: ["105-1022", "105-1023", "105-1024", "105-1025", "105-1026", "105-1027", "105-1028", "105-1063"] },
  { ports: "staggered", mounting: "wheel", shaft: "1-1/4in-14t-splined", numbers: ["105-1029", "105-1030", "105-1031", "105-1032", "105-1033", "105-1034", "105-1035", "105-1096"] },
  { ports: "staggered", mounting: "wheel", shaft: "1-1/4in-tapered", numbers: ["105-1001", "105-1002", "105-1003", "105-1004", "105-1005", "105-1006", "105-1007", "105-1060"] },
  { ports: "staggered", mounting: "bearingless", shaft: "none", numbers: ["106-1008", "106-1009", "106-1010", "106-1011", "106-1012", "106-1013", "106-1014", "106-1015"] },
  // "1-1/16 - 12 O-ring 180° apart" table
  { ports: "180", mounting: "flange", shaft: "1in-straight", numbers: ["104-1037", "104-1038", "104-1039", "104-1040", "104-1041", "104-1042", "104-1043", "104-1044"] },
  { ports: "180", mounting: "flange", shaft: "1in-straight-crosshole", numbers: ["104-1045", "104-1046", "104-1047", "104-1048", "104-1049", "104-1050", "104-1051", "104-1052"] },
  { ports: "180", mounting: "flange", shaft: "1in-sae6b-splined", numbers: ["104-1053", "104-1054", "104-1055", "104-1056", "104-1057", "104-1058", "104-1059", "104-1060"] },
  { ports: "180", mounting: "flange", shaft: "1-1/4in-straight", numbers: ["104-1061", "104-1062", "104-1063", "104-1064", "104-1065", "104-1066", "104-1067", "104-1068"] },
  { ports: "180", mounting: "flange", shaft: "1-1/4in-14t-splined", numbers: ["104-1087", "104-1088", "104-1089", "104-1090", "104-1091", "104-1092", "104-1093", "104-1094"] },
  { ports: "180", mounting: "flange", shaft: "1-1/4in-tapered", printedShaft: "11-1/4 in tapered", numbers: ["104-1095", "104-1096", "104-1097", "104-1098", "104-1099", "104-1100", "104-1101", "104-1102"] },
  { ports: "180", mounting: "wheel", shaft: "1in-straight", numbers: ["105-1036", "105-1037", "105-1038", "105-1039", "105-1040", "105-1041", "105-1042", "105-1043"] },
  { ports: "180", mounting: "wheel", shaft: "1in-sae6b-splined", numbers: ["105-1044", "105-1045", "105-1046", "105-1047", "105-1048", "105-1049", "105-1050", "105-1051"] },
  { ports: "180", mounting: "wheel", shaft: "1-1/4in-straight", numbers: ["105-1052", "105-1053", "105-1054", "105-1055", "105-1056", "105-1057", "105-1058", "105-1059"] },
  { ports: "180", mounting: "wheel", shaft: "1-1/4in-14t-splined", numbers: ["105-1079", "105-1080", "105-1081", "105-1082", "105-1083", "105-1084", "105-1085", "105-1086"] },
  { ports: "180", mounting: "wheel", shaft: "1-1/4in-tapered", printedShaft: "11-1/4 in tapered", numbers: ["105-1071", "105-1072", "105-1073", "105-1074", "105-1075", "105-1076", "105-1077", "105-1078"] },
  { ports: "180", mounting: "bearingless", shaft: "none", numbers: ["106-1030", "106-1031", "106-1032", "106-1033", "106-1034", "106-1035", "106-1036", "106-1037"] },
];

/** Misprints in the parts list, kept out of the data but recorded on the token. */
const PRINTED_AS: Record<string, string> = {
  "106-1009": 'printed "106-109" on p. 7 (a digit is missing); 106-1009 per the catalogue product-number chart, ' + CATALOG + " p. 137, Bearingless row",
};

function productTokens(): Token[] {
  const tokens: Token[] = [];
  for (const row of PRODUCT_ROWS) {
    row.numbers.forEach((value, i) => {
      const d = DISPLACEMENTS[i]!;
      const table = row.ports === "staggered" ? '"7/8-14 O-ring staggered ports"' : '"1-1/16 - 12 O-ring 180° apart"';
      const rowLabel = row.printedShaft ? `${MOUNTINGS[row.mounting]} / ${row.printedShaft} (read as ${SHAFTS[row.shaft]})` : `${MOUNTINGS[row.mounting]} / ${row.shaft === "none" ? "-" : SHAFTS[row.shaft]}`;
      let locator = `p. 7, ${table} table, row ${rowLabel}, column ${d.code} [${d.in3}]`;
      if (PRINTED_AS[value]) locator += `; ${PRINTED_AS[value]}`;
      tokens.push({
        value,
        meaning: `${MOUNTINGS[row.mounting]} · ${row.shaft === "none" ? "bearingless" : SHAFTS[row.shaft] + " shaft"} · ${PORTS[row.ports]} · displacement ${d.code} (${d.in3} in³/rev)`,
        attrs: {
          mounting: row.mounting,
          shaft: row.shaft,
          ports: row.ports,
          displacementCode: d.code,
          displacementIn3: d.in3,
          displacementCc: d.cc,
        },
        provenance: parts(locator),
      });
    });
  }
  const seen = new Set<string>();
  for (const t of tokens) {
    if (seen.has(t.value)) throw new Error(`duplicate product number ${t.value}`);
    seen.add(t.value);
  }
  return tokens;
}

// ---------------------------------------------------------------------------
// Part numbers by design code — parts list pp. 5–6.
// ---------------------------------------------------------------------------
const attr = (name: string, value: string | number, op: "eq" | "neq" = "eq"): Expr => ({ attr: ["product", name, op, value] });
const mounting = (m: Mounting) => attr("mounting", m);
const notBearingless = attr("mounting", "bearingless", "neq");
const shaft = (s: Shaft) => attr("shaft", s);
const ports = (p: Ports) => attr("ports", p);
const disp = (in3: number) => attr("displacementIn3", in3);
const and = (...xs: Expr[]): Expr => ({ and: xs });
const ALWAYS: Expr = { always: true };

/** Drive (no. 22): part number by displacement and design code; "-" = not offered in that design. */
const DRIVE: Record<Design, Partial<Record<number, string>>> = {
  "003": { 9.6: "8289", 11.9: "8359", 14.9: "8360", 18.7: "8361" },
  "004": { 9.6: "21371-4", 11.9: "21371-5", 14.9: "21371-6", 18.7: "21371-7", 24.0: "21371-8" },
  "005": { 4.9: "21371-9", 6.2: "21371-10", 8.0: "21371-4", 9.6: "21371-4", 11.9: "21371-5", 14.9: "21371-6", 18.7: "21371-7", 24.0: "21371-8" },
};
/** Geroler (no. 24): part number and length by displacement, all designs. */
const GEROLER: Record<number, { partNo: string; length: number }> = {
  4.9: { partNo: "8789-1", length: 0.701 }, 6.2: { partNo: "8789-2", length: 0.884 }, 8.0: { partNo: "8789-3", length: 1.137 }, 9.6: { partNo: "8789-4", length: 1.137 },
  11.9: { partNo: "8789-5", length: 1.402 }, 14.9: { partNo: "8789-6", length: 1.758 }, 18.7: { partNo: "8789-7", length: 2.206 }, 24.0: { partNo: "8789-8", length: 2.833 },
};
/** Bolt (no. 34): by displacement, standard/wheel vs bearingless. */
const BOLT: Record<number, { std: [string, number]; bearingless: [string, number] }> = {
  4.9: { std: ["14384-7", 5.45], bearingless: ["14384-2", 4.26] },
  6.2: { std: ["14384-7", 5.45], bearingless: ["14384-2", 4.26] },
  8.0: { std: ["14384-9", 5.95], bearingless: ["14384-3", 4.77] },
  9.6: { std: ["14384-9", 5.95], bearingless: ["14384-3", 4.77] },
  11.9: { std: ["14384-9", 5.95], bearingless: ["14384-4", 5.01] },
  14.9: { std: ["14384-11", 6.41], bearingless: ["14384-7", 5.45] },
  18.7: { std: ["14384-13", 6.97], bearingless: ["14384-9", 5.95] },
  24.0: { std: ["14384-15", 7.54], bearingless: ["14384-11", 6.41] },
};

const FOOTNOTE_2 = "Order 61203 bearing spacer kit when replacing the shaft and bearing kit. (footnote 2, p. 6)";
const FOOTNOTE_3 = "When replacing the bearing housing on the 003 and 004 versions, remove the bearing spacer. (footnote 3, p. 6)";

function bom(design: Design): BomLine[] {
  const early = design !== "005";
  const lines: BomLine[] = [];
  const line = (itemNo: string, partNo: string, desc: string, qty: number, appliesWhen: Expr, page: 5 | 6, notes?: string) => {
    const l: BomLine = { itemNo, partNo, desc, qty, appliesWhen, provenance: parts(`p. ${page}, item ${itemNo}, design ${design} column`) };
    if (notes) l.notes = notes;
    lines.push(l);
  };

  line("1", "9121-1", "Dust seal", 1, notBearingless, 5);
  line("2", "8537", "Bearing housing", 1, mounting("flange"), 5, early ? FOOTNOTE_3 : undefined);
  line("3", "8536", "Bearing housing", 1, mounting("wheel"), 5, early ? FOOTNOTE_3 : undefined);
  line("4", "9022-6", "Seal, 3in ID", 3, notBearingless, 5);
  line("4", "9022-6", "Seal, 3in ID", 2, mounting("bearingless"), 5);
  line("5", "7382", "Back-up washer", 1, notBearingless, 5);
  line("6", "9057-9", "Shaft seal", 1, notBearingless, 5);
  line("6a", "9117-4", "Shaft seal, Viton", 1, notBearingless, 5, "Viton option — alternative to item 6; the seal material is not encoded in the product number.");
  const kits: [string, string, Shaft, string][] = [
    ["7", "7404-1", "1in-straight", "1in straight"],
    ["8", "7404-6", "1in-straight-crosshole", "1in w/crosshole"],
    ["9", "7404-2", "1in-sae6b-splined", "1in splined"],
    ["10", "7404-3", "1-1/4in-straight", "1-1/4in straight"],
    ["11", "7404-4", "1-1/4in-14t-splined", "1-1/4in splined"],
    ["12", "7404-5", "1-1/4in-tapered", "1-1/4in tapered"],
  ];
  for (const [itemNo, partNo, s, label] of kits) line(itemNo, partNo, `Shaft and bearing kit (${label})`, 1, shaft(s), 5, FOOTNOTE_2);
  line("13", "14392-8", "Key (for straight shaft no. 10)", 1, shaft("1-1/4in-straight"), 5);
  line("14", "14193", "Key (for straight shaft no. 7)", 1, shaft("1in-straight"), 5);
  line("15", "14392-6", "Key (for tapered shaft no. 12)", 1, shaft("1-1/4in-tapered"), 5);
  line("16", "14163", "Hex nut (for tapered shaft no. 12)", 1, shaft("1-1/4in-tapered"), 5);
  if (early) line("17", "61203", "Spacer bearing kit", 1, notBearingless, 5, "DNA (does not apply) on design 005.");
  line("18", "9050", "Shaft face seal", 1, notBearingless, 5);
  line("19", "7390", "Wear plate", 1, notBearingless, 5);
  line("20", "15127", "O-ring seal, 1-1/2in ID", 1, mounting("bearingless"), 5);
  line("21", "8055", "Mounting flange", 1, mounting("bearingless"), 5);
  for (const [in3, partNo] of Object.entries(DRIVE[design])) {
    lines.push({ itemNo: "22", partNo: partNo!, desc: "Drive", qty: 1, appliesWhen: disp(Number(in3)), provenance: parts(`p. 5, Drive (no. 22) table, design ${design} column, displacement ${in3} in³/rev`) });
  }
  line("23", "15006", "O-ring seal, 5/16in ID", 3, ALWAYS, 5);
  for (const [in3, g] of Object.entries(GEROLER)) {
    lines.push({ itemNo: "24", partNo: g.partNo, desc: "Geroler", qty: 1, appliesWhen: disp(Number(in3)), notes: `Length ${g.length} in`, provenance: parts(`p. 5, Geroler (no. 24) table, displacement ${in3} in³/rev`) });
  }
  line("25", design === "003" ? "8038" : "8433", "Valve drive", 1, ALWAYS, 5);
  line("26", design === "003" ? "7370-2" : "8432", "Valve plate", 1, ALWAYS, 5);
  line("27", "9022-2", "Seal, 2-5/8in ID", 1, ALWAYS, 5);
  line("28", design === "003" ? "21466" : "8435", "Valve", 1, ALWAYS, 5);
  line("29", "8915", "Balance ring", 1, ALWAYS, 6);
  line("30", "9049-1", "Inner face seal", 1, ALWAYS, 6);
  line("31", "9048-1", "Outer face seal", 1, ALWAYS, 6);
  line("32", "14351", "Pin", 2, ALWAYS, 6);
  line("33", "7383", "Spring", 2, ALWAYS, 6);
  for (const [in3, b] of Object.entries(BOLT)) {
    lines.push({ itemNo: "34", partNo: b.std[0], desc: "Bolt", qty: 4, appliesWhen: and(disp(Number(in3)), notBearingless), notes: `Length ${b.std[1]} in`, provenance: parts(`p. 5, Bolt (no. 34) table, standard and wheel motors, displacement ${in3} in³/rev`) });
    lines.push({ itemNo: "34", partNo: b.bearingless[0], desc: "Bolt", qty: 4, appliesWhen: and(disp(Number(in3)), mounting("bearingless")), notes: `Length ${b.bearingless[1]} in`, provenance: parts(`p. 5, Bolt (no. 34) table, bearingless motors, displacement ${in3} in³/rev`) });
  }
  if (design !== "003") line("35", "8159-2", "Valve housing (1-1/16in-12 180° ports)", 1, ports("180"), 6);
  line("36", "8355", "Valve housing (7/8in-14 staggered ports)", 1, ports("staggered"), 6);
  line("37", "9072-3", "Plug assembly", 1, ALWAYS, 6);
  line("37", "25000-904", "O-ring (plug assembly)", 1, ALWAYS, 6);
  line("38", "8350", "Check plug assembly", 2, ALWAYS, 6);
  line("38", early ? "250003-903" : "25000-903", "O-ring (check plug assembly)", 2, ALWAYS, 6, early ? 'Printed "250003-903" in the 003 and 004 columns; the 005 column prints 25000-903.' : undefined);
  line("39", "6464", "Spring", 2, ALWAYS, 6);
  line("40", "18026", "Steel ball", 2, ALWAYS, 6);
  return lines;
}

function kits(): Kit[] {
  // One provenance object per kit: rows are validated one at a time, so they never share one.
  const p = () => parts("p. 6, seal kits");
  return [
    { kitId: "seal-kit", partNo: "61252", name: "Seal kit — contains all seals for standard and wheel motors", includes: [], appliesWhen: notBearingless, provenance: p() },
    { kitId: "seal-kit-bearingless", partNo: "61202", name: "Bearingless motor seal kit — all seals except shaft seal and dust seal", includes: [], appliesWhen: mounting("bearingless"), provenance: p() },
    { kitId: "seal-kit-viton", partNo: "61247", name: "Viton seal kit — all seals for standard and wheel motors (Viton option; not encoded in the product number)", includes: [], appliesWhen: notBearingless, provenance: p() },
  ];
}

function procedures(): Procedure[] {
  return [
    {
      id: "ordering-replacement-parts",
      title: "Ordering replacement parts for Char-Lynn motors (product number, date code, part name, part number, quantity)",
      sourceId: PARTS,
      locator: "p. 8",
      appliesWhen: ALWAYS,
      provenance: parts("p. 8"),
    },
  ];
}

function discriminators(): Discriminator[] {
  return [
    {
      id: "mounting",
      targets: ["product"],
      question: "How does the motor mount?",
      howTo:
        "Look at the front flange. 2-bolt SAE A: two bolt holes on a 106.4 mm [4.19 in] bolt circle around an 82.6 mm [3.25 in] pilot. Wheel motor: four bolt holes on a 147.6 mm [5.81 in] bolt circle, 108.0 mm [4.25 in] pilot, with a rear mount pilot. Bearingless: no bearing housing — the motor bolts to a separate mounting flange (item 21).",
      diagramAnchor: "anchor-mount",
      answers: [
        { label: "2-bolt SAE A flange", implies: mounting("flange") },
        { label: "Wheel motor (4-bolt)", implies: mounting("wheel") },
        { label: "Bearingless", implies: mounting("bearingless") },
      ],
      provenance: catalog("p. 138, Mounting type codes AC (standard 2 bolt, SAE A), AB (wheel), AD (bearingless)"),
    },
    {
      id: "shaft",
      targets: ["product"],
      question: "Which output shaft does it have?",
      howTo:
        "Measure the shaft diameter and look at the end. 1 in [25.4 mm] straight with a woodruff key (code 01); 1 in SAE 6B splined per SAE J499 (code 05); 1-1/4 in [31.75 mm] straight with a 5/16 in square key (code 02); 1-1/4 in 14-tooth 12/24 DP splined (code 04); 1-1/4 in tapered per SAE J501 with a slotted hex nut (code 03). A 1 in straight shaft with a cross-drilled hole is the crosshole variant.",
      diagramAnchor: "anchor-shaft",
      answers: [
        { label: "1 in straight (woodruff key)", implies: shaft("1in-straight") },
        { label: "1 in straight with crosshole", implies: shaft("1in-straight-crosshole") },
        { label: "1 in SAE 6B splined", implies: shaft("1in-sae6b-splined") },
        { label: "1-1/4 in straight (square key)", implies: shaft("1-1/4in-straight") },
        { label: "1-1/4 in 14-tooth splined", implies: shaft("1-1/4in-14t-splined") },
        { label: "1-1/4 in tapered (slotted hex nut)", implies: shaft("1-1/4in-tapered") },
      ],
      provenance: catalog("pp. 130–131, Shafts (codes 01, 02, 03, 04, 05)"),
    },
    {
      id: "ports",
      targets: ["product"],
      question: "Which ports are on the valve housing?",
      howTo:
        "Staggered: two 7/8-14 UNF-2B SAE O-ring ports offset from each other on the same face (code AA). 180° apart: two 1-1/16-12 UN-2B SAE O-ring ports on opposite faces of the housing (code AF).",
      diagramAnchor: "anchor-ports",
      answers: [
        { label: "7/8-14 O-ring, staggered", implies: ports("staggered") },
        { label: "1-1/16-12 O-ring, 180° apart", implies: ports("180") },
      ],
      provenance: catalog("pp. 134–135, Ports (codes AA, AF)"),
    },
    {
      id: "displacement",
      targets: ["product"],
      question: "What is the displacement?",
      howTo:
        "Read the displacement from the product number if the digits are legible. Otherwise measure the Geroler (item 24) width: 0.701 in for 80 [4.9 in³/rev], 0.884 in for 100, 1.137 in for 130 or 160, 1.402 in for 195, 1.758 in for 245, 2.206 in for 306, 2.833 in for 395.",
      diagramAnchor: "anchor-geroler",
      answers: DISPLACEMENTS.map((d) => ({ label: `${d.code} (${d.in3} in³/rev)`, implies: attr("displacementCode", d.code) })),
      provenance: parts("p. 5, Geroler (no. 24) table, length column"),
    },
  ];
}

// ---------------------------------------------------------------------------
// Diagram — a schematic re-model of the exploded view (p. 4) along the shaft axis.
// Callouts carry the item numbers every design shares; shaft, housing, and valve-housing
// variants carry anchors for the discriminators instead of a single item number.
// ---------------------------------------------------------------------------
function diagram(familyId: string) {
  return {
    familyId,
    axis: "x",
    stamp: "2000",
    provenance: parts("p. 4, 2000 series exploded view — schematic re-model along the shaft axis, geometry not to scale"),
    parts: [
      { id: "shaft", label: "Output shaft (items 7–12 by type)", primitive: { shape: "cylinder", r: 0.12, len: 0.8 }, x: -1.1, ex: -1.75, anchor: "shaft" },
      { id: "dust-seal", itemNo: "1", label: "Dust seal", primitive: { shape: "ring", r: 0.2, tube: 0.02 }, x: -0.66, ex: -1.15, callout: { dx: -0.25, dy: -0.7 } },
      { id: "bearing-housing", label: "Bearing housing (item 2 flange / 3 wheel)", primitive: { shape: "box", w: 0.55, h: 0.9, d: 0.9 }, x: -0.35, ex: -0.75, anchor: "mount" },
      { id: "shaft-seal", itemNo: "6", label: "Shaft seal", primitive: { shape: "ring", r: 0.19, tube: 0.03 }, x: -0.04, ex: -0.3, callout: { dx: 0, dy: -0.75 } },
      { id: "wear-plate", itemNo: "19", label: "Wear plate", primitive: { shape: "plate", r: 0.36, len: 0.05 }, x: 0.06, ex: -0.08, callout: { dx: 0.05, dy: 0.8 } },
      { id: "drive", itemNo: "22", label: "Drive", primitive: { shape: "spline", r: 0.09, len: 0.5, teeth: 12 }, x: 0.32, ex: 0.22, callout: { dx: -0.1, dy: -0.85 } },
      { id: "geroler", itemNo: "24", label: "Geroler", primitive: { shape: "ring", r: 0.38, tube: 0.12 }, x: 0.4, ex: 0.62, anchor: "geroler", callout: { dx: 0.15, dy: 0.85 } },
      { id: "valve-drive", itemNo: "25", label: "Valve drive", primitive: { shape: "spline", r: 0.08, len: 0.35, teeth: 12 }, x: 0.66, ex: 1.05, callout: { dx: 0, dy: -0.8 } },
      { id: "valve-plate", itemNo: "26", label: "Valve plate", primitive: { shape: "plate", r: 0.32, len: 0.05, }, x: 0.76, ex: 1.3, callout: { dx: 0.1, dy: 0.8 } },
      { id: "valve", itemNo: "28", label: "Valve", primitive: { shape: "plate", r: 0.3, len: 0.14 }, x: 0.9, ex: 1.6, callout: { dx: 0.1, dy: -0.85 } },
      { id: "balance-ring", itemNo: "29", label: "Balance ring", primitive: { shape: "ring", r: 0.24, tube: 0.04 }, x: 1.02, ex: 1.85, callout: { dx: 0.15, dy: 0.8 } },
      { id: "valve-housing", label: "Valve housing (item 35 or 36 by ports)", primitive: { shape: "box", w: 0.55, h: 0.85, d: 0.85 }, x: 1.35, ex: 2.35, anchor: "ports" },
      { id: "port-a", label: "Port A", primitive: { shape: "cylinder", r: 0.1, len: 0.16 }, x: 1.35, ex: 2.35, attachedTo: "valve-housing", offset: [0.06, 0.2, 0.45] },
      { id: "port-b", label: "Port B", primitive: { shape: "cylinder", r: 0.1, len: 0.16 }, x: 1.35, ex: 2.35, attachedTo: "valve-housing", offset: [-0.06, -0.2, 0.45] },
      { id: "plug", itemNo: "37", label: "Plug assembly", primitive: { shape: "cylinder", r: 0.06, len: 0.14 }, x: 1.35, ex: 2.35, attachedTo: "valve-housing", offset: [0.15, -0.42, 0.1], callout: { dx: 0.3, dy: 0.7 } },
      { id: "bolt", itemNo: "34", label: "Bolt (4)", primitive: { shape: "cylinder", r: 0.03, len: 1.3 }, x: 1.5, ex: 2.9, attachedTo: "valve-housing", offset: [0.9, 0.36, 0.36], callout: { dx: 0.35, dy: -0.75 } },
    ],
  };
}

// ---------------------------------------------------------------------------
// Assemble and write.
// ---------------------------------------------------------------------------
const SOURCES_README = `# Sources — Char-Lynn 2000 series Geroler motors

Both documents are on the manufacturer domain (assets.danfoss.com) and were verified there in the
source audit (docs/sources.md). The PDFs are not committed (\`sources/*.pdf\` is gitignored); download
them into this directory to validate the data against the originals.

| sourceId | Document | Used for |
|---|---|---|
| AX456267232683en-000101 | Parts Manual, "Danfoss Char-Lynn 2000 series Geroler motors 003, 004, 005", November 2023, rev 0101 — https://assets.danfoss.com/documents/latest/355955/AX456267232683en-000101.pdf | product numbers (p. 7), part numbers by design code (pp. 5–6), seal kits (p. 6), exploded view (p. 4), ordering (p. 8) |
| BC453983407117en-000104 | Low Speed High Torque Motors — Char-Lynn selection guide/catalogue — https://assets.danfoss.com/documents/latest/354556/BC453983407117en-000104.pdf | mounting types (p. 138), shafts (pp. 130–131), ports (pp. 134–135), displacement in cm³ (p. 138 model-code table); product-number chart (p. 137) used to confirm the 106-1009 misprint |

Transcription notes (all data is \`status: "draft"\`, \`extractedBy: "model"\` until a human validates it):

- The parts list prints \`106-109\` for the bearingless 100 [6.2] staggered-port motor; the catalogue chart (p. 137) gives 106-1009, which is what the token carries. The token's provenance records both.
- The 180°-port table prints "11-1/4 in tapered" for two rows; read as 1-1/4 in tapered (the staggered table's label), recorded on those tokens.
- The check-plug O-ring is printed \`250003-903\` in the 003/004 columns and \`25000-903\` in the 005 column; each directory carries what its column prints, with a note.
- Displacement in cm³ (\`displacementCc\`) comes from the catalogue, not the parts list; in³ and the displacement code come from the parts list column headers.
- Product numbers outside the parts list's tables (SAE B flange, 4-bolt, G 1/2 BSP ports, 41/90/490 displacements on catalogue p. 137) are not modelled: they have no parts list.
- Seal-kit contents are not enumerated by the parts list, so \`includes\` is empty; the kit names carry the printed description.
- Regenerate with \`pnpm pipeline:charlynn-2000\` (packages/pipeline/src/charlynn-2000.ts holds the transcribed tables).
`;

function examples(design: Design) {
  const withDrive = (n: string) => Object.keys(DRIVE[design]).includes(String(displacementOf(n)));
  const candidates = ["104-1001", "104-1004", "104-1143", "104-1044", "104-1098", "105-1001", "105-1004", "105-1063", "106-1008", "106-1011", "106-1033"];
  return candidates.filter(withDrive).map((n) => {
    const t = PRODUCTS.find((p) => p.value === n)!;
    return { code: `${n}-${design}`, note: `${t.meaning}; product number p. 7, design code p. 5` };
  });
}
const PRODUCTS = productTokens();
const displacementOf = (n: string) => PRODUCTS.find((p) => p.value === n)!.attrs["displacementIn3"] as number;

const root = join(process.cwd(), "data", "families");
for (const design of DESIGNS) {
  const familyId = `${SERIES}-${design}`;
  const prev = DESIGNS[DESIGNS.indexOf(design) - 1];
  const family: Family = {
    familyId,
    manufacturer: "Danfoss",
    series: "Char-Lynn 2000",
    revision: design,
    displayName: `Char-Lynn 2000 series Geroler motor, design ${design}${design === "005" ? " (current)" : ""}`,
    repairParadigm: "piecePart",
    provenance: parts('p. 5, "This parts list covers versions 003, 004, and 005 … The current design code is 005. Not all parts are interchangeable."'),
    ...(prev ? { supersedes: `${SERIES}-${prev}` } : {}),
  };
  const grammar: Grammar = {
    familyId,
    version: "1",
    provenance: parts("p. 7 (product numbers) and p. 5 (design code = last 3 digits of the product number); nameplate layout p. 8"),
    // The plate stamps the product number in spaced groups ("104 1044 005") where the parts
    // list prints hyphens; on a nameplate that punctuation is the stamping machine's, not the
    // catalogue's. See the whitespace finding in docs/ocr-accuracy.md.
    normalize: { uppercase: true, collapseWhitespace: true, punctuationOptional: true },
    positions: [
      { id: "product", label: "Product number", separatorBefore: "", optional: false, safetyCritical: false, matching: "longest", tokens: PRODUCTS },
      {
        id: "design",
        label: "Design code",
        separatorBefore: "-",
        optional: false,
        safetyCritical: false,
        matching: "longest",
        tokens: [{ value: design, meaning: `Design code ${design}${design === "005" ? " — current" : ""}`, attrs: { designCode: Number(design) }, provenance: parts("p. 5, note above the part-number table") }],
      },
    ],
    constraints: [],
    examples: examples(design),
    canonical: {},
  };
  const bundle = { family, grammar, bom: bom(design), kits: kits(), procedures: procedures(), discriminators: discriminators() };
  const parsed = FamilyBundle.safeParse(bundle);
  if (!parsed.success) throw new Error(`${familyId}: ` + parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("\n"));
  const errors = checkBundle(parsed.data);
  if (errors.length) throw new Error(`${familyId}: ${errors.join("; ")}`);
  const dg = Diagram.safeParse(diagram(familyId));
  if (!dg.success) throw new Error(`${familyId} diagram: ` + dg.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("\n"));
  const dgErrors = checkDiagram(parsed.data, dg.data);
  if (dgErrors.length) throw new Error(`${familyId} diagram: ${dgErrors.join("; ")}`);

  const dir = join(root, familyId);
  mkdirSync(join(dir, "sources"), { recursive: true });
  const write = (name: string, value: unknown) => writeFileSync(join(dir, name), JSON.stringify(value, null, 2) + "\n");
  // Regenerating must not lose a human's validation: rows whose content is unchanged keep
  // their validated provenance; changed rows come back as the draft the tables produce.
  const prevFile = (name: string): unknown => (existsSync(join(dir, name)) ? JSON.parse(readFileSync(join(dir, name), "utf8")) : undefined);
  write("family.json", carryObjectValidation(prevFile("family.json"), family));
  write("grammar.json", carryGrammarValidations(prevFile("grammar.json"), grammar));
  write("bom.json", carryArrayValidations(prevFile("bom.json"), bundle.bom));
  write("kits.json", carryArrayValidations(prevFile("kits.json"), bundle.kits));
  write("procedures.json", carryArrayValidations(prevFile("procedures.json"), bundle.procedures));
  write("discriminators.json", carryArrayValidations(prevFile("discriminators.json"), bundle.discriminators));
  write("diagram.json", carryObjectValidation(prevFile("diagram.json"), diagram(familyId)));
  writeFileSync(join(dir, "sources", "README.md"), SOURCES_README);
  console.log(`✓ ${familyId}: ${PRODUCTS.length} product tokens, ${bundle.bom.length} BOM lines, ${grammar.examples.length} examples`);
}
