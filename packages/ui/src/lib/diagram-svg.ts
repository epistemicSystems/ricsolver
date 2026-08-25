/**
 * Renders an exploded-view SVG string from diagram data. The output honours the Diagram
 * component's contract: every callout is `<g id="item-<n>" data-item="<n>">`, every anchor is
 * `<g id="anchor-<name>" class="rs-anchor">`, and every visual class is an `rs-*` rule in
 * styles.css, so the stylesheet (and the theme) owns the look.
 *
 * Two treatments share one geometry: `flat` is the side elevation of a printed spare-parts sheet,
 * `isometric` projects the axis at 30° so assembly order reads as depth. Fills are Bayer-style
 * halftone patterns, bottom-weighted like ink.
 */
import type { DiagramModel, DiagramPart, DiagramPrimitive } from "./diagram-model";

export type DiagramSvgMode = "flat" | "isometric";

export interface DiagramSvgOptions {
  /** Default `isometric`. */
  mode?: DiagramSvgMode;
  /** Text cast into the housing, e.g. the series mark `"FX"`. Defaults to the model's `stamp`. Drawn once, on the largest part. */
  stamp?: string;
  /** Namespaces the `<defs>` ids so several diagrams can share a page. Default `"fx"`. */
  idPrefix?: string;
  /** Emit the flow particles and the rotation dot (`rs-anim`; hidden under prefers-reduced-motion). Default true. */
  animate?: boolean;
}

const AXIS_SCALE = 170; // axis units → px
const RADIAL_SCALE = 200; // radius units → px
const EXPLODE = 0.6; // parts sit this far along x → ex
export const DIAGRAM_SVG_VIEWBOX = { width: 800, height: 560 } as const;

interface Placed {
  part: DiagramPart;
  /** Position along the axis, exploded. */
  pos: number;
  len: number;
  rad: number;
}

function extent(pr: DiagramPrimitive): { len: number; rad: number } {
  switch (pr.shape) {
    case "box":
      return { len: pr.w, rad: pr.h / 2 };
    case "ring":
      return { len: pr.tube * 2, rad: pr.r + pr.tube };
    default:
      return { len: pr.len, rad: pr.r };
  }
}

const esc = (s: string | number): string =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const n = (v: number): string => v.toFixed(0);

export function buildDiagramSvg(diagram: DiagramModel, options: DiagramSvgOptions = {}): string {
  const mode = options.mode ?? "isometric";
  const stamp = options.stamp ?? diagram.stamp ?? "";
  const id = options.idPrefix ?? "fx";
  const animate = options.animate ?? true;
  const iso = mode === "isometric";
  const angle = iso ? 30 : 0;
  const rxFactor = iso ? 0.3 : 0.12; // ellipse squash of a face seen along the axis
  const rad = (angle * Math.PI) / 180;
  const cosA = Math.cos(rad);
  const sinA = Math.sin(rad);

  const byId = new Map(diagram.parts.map((p) => [p.id, p]));
  const placed = new Map<string, Placed>();
  for (const part of diagram.parts) {
    const parent = part.attachedTo ? byId.get(part.attachedTo) : undefined;
    const pos = parent
      ? parent.x + (parent.ex - parent.x) * EXPLODE + (part.offset?.[0] ?? 0)
      : part.x + (part.ex - part.x) * EXPLODE;
    placed.set(part.id, { part, pos, ...extent(part.primitive) });
  }
  const all = [...placed.values()];
  const stampedId = all.filter((p) => p.part.primitive.shape === "box").sort((a, b) => b.rad - a.rad)[0]?.part.id;

  let minU = Infinity;
  let maxU = -Infinity;
  let maxR = 0;
  for (const p of all) {
    if (p.part.attachedTo && p.part.offset?.[2]) continue; // out-of-plane fittings don't widen the axis
    minU = Math.min(minU, p.pos - p.len / 2);
    maxU = Math.max(maxU, p.pos + p.len / 2);
    maxR = Math.max(maxR, p.rad);
  }
  if (!Number.isFinite(minU)) {
    minU = 0;
    maxU = 0;
  }
  const X = (u: number): number => (u - minU) * AXIS_SCALE;
  const spanX = (maxU - minU) * AXIS_SCALE;
  const tx = iso ? 110 : 30;
  const ty = iso ? 70 : 280;
  /** Local (axis, radial) → screen. */
  const screen = (lx: number, ly: number): [number, number] => [tx + lx * cosA - ly * sinA, ty + lx * sinA + ly * cosA];

  const out: string[] = [];
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${DIAGRAM_SVG_VIEWBOX.width} ${DIAGRAM_SVG_VIEWBOX.height}" role="img" aria-label="${esc(diagram.familyId)} exploded view — ${mode}">`,
  );
  out.push(
    `<defs><marker id="${id}-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" class="rs-arrow"/></marker>` +
      `<pattern id="${id}-d1" width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="0.55" class="rs-dither"/></pattern>` +
      `<pattern id="${id}-d2" width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="0.7" class="rs-dither"/><circle cx="3" cy="3" r="0.7" class="rs-dither"/></pattern>` +
      `<pattern id="${id}-d3" width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="0.8" class="rs-dither"/><circle cx="3" cy="3" r="0.8" class="rs-dither"/><circle cx="3" cy="1" r="0.5" class="rs-dither"/><circle cx="1" cy="3" r="0.5" class="rs-dither"/></pattern></defs>`,
  );
  const d1 = `url(#${id}-d1)`;
  const d2 = `url(#${id}-d2)`;
  const d3 = `url(#${id}-d3)`;

  // Ground shadow.
  const mid = screen(spanX / 2, maxR * RADIAL_SCALE + 40);
  out.push(`<ellipse cx="${n(mid[0])}" cy="${n(Math.min(mid[1] + 40, 505))}" rx="330" ry="16" fill="${d1}" opacity="0.7"/>`);

  out.push(`<g transform="translate(${tx},${ty}) rotate(${angle})">`);
  out.push(`<line x1="-30" y1="0" x2="${n(spanX + 30)}" y2="0" class="rs-centreline"/>`);
  if (animate) {
    out.push(
      `<line x1="-30" y1="0" x2="${n(spanX + 30)}" y2="0" class="rs-wave rs-anim" fill="none" stroke-width="1.5" opacity="0.3" stroke-dasharray="10 14"><animate attributeName="stroke-dashoffset" from="0" to="-24" dur="1.6s" repeatCount="indefinite"/></line>`,
    );
  }

  const body = (p: Placed): string => {
    const { part } = p;
    const pr = part.primitive;
    const o: string[] = [];
    const isSeal = /seal/.test(part.id);

    if (part.safety && pr.shape === "ring") {
      // Rotation arc: the safety cue, drawn around the parent (the shaft).
      const parent = part.attachedTo ? placed.get(part.attachedTo) : undefined;
      const px = X((parent ? parent.pos : p.pos) + (parent ? (part.offset?.[0] ?? 0) : 0));
      const rr = pr.r * RADIAL_SCALE * 0.85;
      const path = `M ${n(px)} ${n(-rr - 14)} a ${n(rr * 0.35)} ${n(rr)} 0 0 1 0 ${n(2 * rr + 14)}`;
      o.push(`<path d="${path}" class="rs-rotation" marker-end="url(#${id}-arrow)"/>`);
      if (animate) {
        o.push(`<circle r="3" class="rs-flow rs-anim" opacity="0.9"><animateMotion path="${path}" dur="2.2s" repeatCount="indefinite"/></circle>`);
      }
      o.push(`<text transform="translate(${n(px + 14)},${n(-rr - 26)}) rotate(${-angle})" text-anchor="middle" class="rs-note">${esc(part.label.toLowerCase())}</text>`);
      return o.join("");
    }

    if (pr.shape === "ring") {
      const cx = X(p.pos);
      const ry = p.rad * RADIAL_SCALE;
      const rx = Math.max(8, pr.tube * RADIAL_SCALE * 1.3);
      const cls = "rs-part" + (isSeal ? " rs-seal" : "");
      o.push(`<ellipse cx="${n(cx)}" cy="0" rx="${n(rx)}" ry="${n(ry)}" class="${cls}"/>`);
      if (!isSeal) o.push(`<ellipse cx="${n(cx)}" cy="0" rx="${n(rx)}" ry="${n(ry)}" fill="${d2}" opacity="0.4"/>`);
      return o.join("");
    }

    if (part.attachedTo && part.offset?.[2]) {
      // Out-of-plane fitting (a port) on the parent's far face.
      const parent = placed.get(part.attachedTo);
      if (!parent) return "";
      const cx = X(parent.pos + parent.len / 2);
      const cy = -(part.offset[1] ?? 0) * RADIAL_SCALE * 1.2;
      o.push(`<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(Math.max(4, p.rad * RADIAL_SCALE * 0.25))}" ry="${n(p.rad * RADIAL_SCALE * 0.6)}" class="rs-port"/>`);
      return o.join("");
    }

    const xs = X(p.pos - p.len / 2);
    const xe = X(p.pos + p.len / 2);
    const ry = p.rad * RADIAL_SCALE;
    const rx = Math.max(6, p.rad * RADIAL_SCALE * rxFactor);
    const big = p.rad > 0.4;
    const cls = "rs-part" + (big ? " rs-housing" : "");
    if (pr.shape === "box") {
      o.push(`<ellipse cx="${n(xs)}" cy="0" rx="${n(rx)}" ry="${n(ry)}" class="${cls}"/>`);
      o.push(`<rect x="${n(xs)}" y="${n(-ry)}" width="${n(xe - xs)}" height="${n(2 * ry)}" class="${cls}"/>`);
      o.push(`<rect x="${n(xs)}" y="0" width="${n(xe - xs)}" height="${n(ry)}" fill="${big ? d2 : d3}" opacity="${big ? "0.5" : "0.4"}"/>`);
      o.push(`<ellipse cx="${n(xe)}" cy="0" rx="${n(rx)}" ry="${n(ry)}" class="${cls}"/>`);
      o.push(`<ellipse cx="${n(xe)}" cy="0" rx="${n(rx)}" ry="${n(ry)}" fill="${d2}" opacity="0.35"/>`);
      if (big && stamp && part.id === stampedId) {
        o.push(`<text transform="translate(${n((xs + xe) / 2)},14) rotate(${-angle})" text-anchor="middle" class="rs-stamp">${esc(stamp)}</text>`);
      }
    } else {
      o.push(`<ellipse cx="${n(xs)}" cy="0" rx="${n(rx)}" ry="${n(ry)}" class="rs-part"/>`);
      o.push(`<rect x="${n(xs)}" y="${n(-ry)}" width="${n(xe - xs)}" height="${n(2 * ry)}" fill="${d1}"/>`);
      o.push(`<line x1="${n(xs)}" y1="${n(-ry)}" x2="${n(xe)}" y2="${n(-ry)}" class="rs-part" fill="none"/>`);
      o.push(`<line x1="${n(xs)}" y1="${n(ry)}" x2="${n(xe)}" y2="${n(ry)}" class="rs-part" fill="none"/>`);
      o.push(`<ellipse cx="${n(xe)}" cy="0" rx="${n(rx)}" ry="${n(ry)}" class="rs-part"/>`);
      if (pr.shape === "spline") {
        for (let i = 1; i <= 3; i++) {
          const y = -ry + i * ((2 * ry) / 4);
          o.push(`<line x1="${n(xs + 8)}" y1="${n(y)}" x2="${n(xs + 30)}" y2="${n(y)}" class="rs-detail"/>`);
        }
      }
    }
    return o.join("");
  };

  // Anchored parts group with whatever rides on them, so `#anchor-<name>` highlights the whole thing.
  const drawn = new Set<string>();
  for (const p of all) {
    if (drawn.has(p.part.id)) continue;
    if (p.part.anchor) {
      const members = [p, ...all.filter((c) => c.part.attachedTo === p.part.id)];
      out.push(`<g id="anchor-${esc(p.part.anchor)}" class="rs-anchor">`);
      for (const m of members) {
        out.push(body(m));
        drawn.add(m.part.id);
      }
      out.push("</g>");
    } else if (!p.part.attachedTo || !byId.get(p.part.attachedTo)?.anchor) {
      out.push(body(p));
      drawn.add(p.part.id);
    }
  }

  if (animate) {
    // Flow particles along the axis.
    const fp = `M -10 0 q40 -18 80 0 ${"t80 0 ".repeat(Math.max(2, Math.ceil(spanX / 80)))}`;
    const fp2 = fp.replace("-18", "18");
    out.push(
      `<g class="rs-anim" opacity="0.85"><circle r="3" class="rs-flow"><animateMotion path="${fp}" dur="6s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.08;0.9;1" dur="6s" repeatCount="indefinite"/></circle><circle r="2.4" class="rs-flow"><animateMotion path="${fp2}" dur="6s" begin="-3s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.08;0.9;1" dur="6s" begin="-3s" repeatCount="indefinite"/></circle></g>`,
    );
  }
  out.push("</g>");

  // Callouts in screen space: one bubble per itemNo, a leader from every part that shares it.
  const items = new Map<string, Placed[]>();
  for (const p of all) {
    if (!p.part.itemNo) continue;
    const group = items.get(p.part.itemNo) ?? [];
    group.push(p);
    items.set(p.part.itemNo, group);
  }
  // Integer item numbers ascend, anything else follows in data order (the order a JS object would give).
  const isIndex = (k: string) => /^(0|[1-9]\d*)$/.test(k);
  const itemOrder = [...items.keys()].sort((a, b) => (isIndex(a) && isIndex(b) ? Number(a) - Number(b) : isIndex(a) ? -1 : isIndex(b) ? 1 : 0));
  for (const itemNo of itemOrder) {
    const group = items.get(itemNo)!;
    const cp = group.find((p) => p.part.callout) ?? group[0]!;
    const c = screen(X(cp.pos), 0);
    const co = cp.part.callout ?? { dx: 0, dy: -0.7 };
    const bx = Math.max(30, Math.min(770, c[0] + co.dx * RADIAL_SCALE));
    const by = Math.max(30, Math.min(530, c[1] + co.dy * RADIAL_SCALE));
    const leaders: string[] = [];
    for (const p of group) {
      const ps = screen(X(p.pos), 0);
      const dx = bx - ps[0];
      const dy = by - ps[1];
      const d = Math.hypot(dx, dy) || 1;
      const reach = p.rad * RADIAL_SCALE * 0.55;
      leaders.push(
        `<line x1="${n(ps[0] + (dx / d) * reach)}" y1="${n(ps[1] + (dy / d) * reach)}" x2="${n(bx - (dx / d) * 20)}" y2="${n(by - (dy / d) * 20)}" class="rs-leader"/>`,
      );
    }
    out.push(
      `<g id="item-${esc(itemNo)}" data-item="${esc(itemNo)}">${leaders.join("")}<circle cx="${n(bx)}" cy="${n(by)}" r="28" fill="transparent"/><circle cx="${n(bx)}" cy="${n(by)}" r="18" class="rs-callout"/><text x="${n(bx)}" y="${n(by + 5)}" text-anchor="middle" class="rs-callout-label">${esc(itemNo)}</text></g>`,
    );
  }
  out.push("</svg>");
  return out.join("\n");
}
