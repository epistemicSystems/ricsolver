/**
 * Exploded-view diagram data: "one data file, many renderers" (TDD Spike 4.1, revised).
 *
 * An axial assembly is a list of primitives placed along one axis. The flat SVG, the isometric
 * SVG (`buildDiagramSvg`) and the three.js scene (`DiagramThreeView`) all read this shape; none
 * of them owns the geometry. Callouts key by `itemNo` (joins to the BOM), anchors by name
 * (rendered as `id="anchor-<name>"`). This is the plain-data mirror of the `Diagram` schema in
 * `@resolver/schemas`; extra fields such as `provenance` are ignored.
 */
export type DiagramPrimitive =
  | { shape: "cylinder"; r: number; len: number }
  | { shape: "ring"; r: number; tube: number }
  | { shape: "plate"; r: number; len: number }
  | { shape: "box"; w: number; h: number; d: number }
  | { shape: "spline"; r: number; len: number; teeth: number };

export interface DiagramPart {
  /** Stable id, e.g. `"valve-plate"`. */
  id: string;
  /** Callout number; joins to `BomRow.itemNo`. Omit for non-BOM geometry such as a rotation arc. */
  itemNo?: string;
  label: string;
  primitive: DiagramPrimitive;
  /** Assembled position along the axis (unitless; the axis is ~2 long). */
  x: number;
  /** Exploded position along the axis. */
  ex: number;
  /** Discriminator anchor name: `"shaft"` renders as `id="anchor-shaft"`. */
  anchor?: string;
  /** Drawn with the safety token (the rotation arc). */
  safety?: boolean;
  /** Id of a parent part this one rides on (ports on an end cap, the arc on the shaft). */
  attachedTo?: string;
  /** Local offset from the parent when attached: along the axis, up, and out of plane. */
  offset?: [number, number, number];
  /** Where the callout bubble sits, relative to the part, in axis units. */
  callout?: { dx: number; dy: number };
}

export interface DiagramModel {
  familyId: string;
  axis?: "x";
  /** Text cast into the housing, drawn once on the largest part; `buildDiagramSvg`'s `stamp` option overrides it. */
  stamp?: string;
  parts: DiagramPart[];
}
