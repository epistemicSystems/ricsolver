import * as React from "react";
import { TransformComponent, TransformWrapper, type ReactZoomPanPinchRef } from "react-zoom-pan-pinch";
import { Crosshair, Minus, Plus, RotateCcw } from "lucide-react";
import { Button } from "./Button";
import { cn } from "../lib/utils";

export type DiagramItemState = "applicable" | "undetermined" | "failed" | "inactive";

export interface DiagramProps {
  /**
   * Inline SVG markup for the family's exploded view. Contract (TDD §3.4): every callout is an
   * element with `data-item="<itemNo>"`; discriminator anchors have `id="anchor-<name>"`.
   */
  svg: string | null | undefined;
  /** Item numbers whose BOM lines apply. */
  activeItems?: string[];
  /** Item numbers whose BOM lines are still undetermined. */
  undeterminedItems?: string[];
  /** Item numbers marked failed. */
  failedItems?: string[];
  selectedItem?: string | null;
  /** SVG element id to zoom to (e.g. "anchor-shaft"). Changing it re-zooms. */
  anchor?: string | null;
  onItemClick?: (itemNo: string) => void;
  /** Dim callouts that are neither applicable nor undetermined. Default true. */
  dimInactive?: boolean;
  showControls?: boolean;
  showLegend?: boolean;
  /** CSS height of the viewport. Default 420. */
  height?: number | string;
  title?: string;
  emptyText?: string;
  className?: string;
}

const ANCHOR_ZOOM = 2.2;

/**
 * The exploded view (PRD §5.3): a pan/zoom viewport over the family SVG, with callout state
 * driven by data attributes so the stylesheet owns the look. Zooms to `anchor` for discriminators.
 */
export function Diagram({
  svg,
  activeItems = [],
  undeterminedItems = [],
  failedItems = [],
  selectedItem = null,
  anchor = null,
  onItemClick,
  dimInactive = true,
  showControls = true,
  showLegend = true,
  height = 420,
  title,
  emptyText = "No exploded view for this family yet.",
  className,
}: DiagramProps) {
  const contentRef = React.useRef<HTMLDivElement>(null);
  const zoomRef = React.useRef<ReactZoomPanPinchRef>(null);

  React.useEffect(() => {
    const root = contentRef.current;
    if (!root) return;
    const active = new Set(activeItems);
    const undet = new Set(undeterminedItems);
    const failed = new Set(failedItems);
    root.querySelectorAll<Element>("[data-item]").forEach((el) => {
      const item = el.getAttribute("data-item") ?? "";
      const state: DiagramItemState | null = failed.has(item)
        ? "failed"
        : active.has(item)
          ? "applicable"
          : undet.has(item)
            ? "undetermined"
            : dimInactive
              ? "inactive"
              : null;
      if (state) el.setAttribute("data-state", state);
      else el.removeAttribute("data-state");
      if (selectedItem === item) el.setAttribute("data-selected", "true");
      else el.removeAttribute("data-selected");
    });
  }, [svg, activeItems, undeterminedItems, failedItems, selectedItem, dimInactive]);

  const zoomToAnchor = React.useCallback(() => {
    const api = zoomRef.current;
    const root = contentRef.current;
    if (!api || !root) return;
    root.querySelectorAll("[data-anchor-active]").forEach((el) => el.removeAttribute("data-anchor-active"));
    if (!anchor) return;
    const target = Array.from(root.querySelectorAll<Element>("[id]")).find((el) => el.id === anchor);
    if (!target) return;
    target.setAttribute("data-anchor-active", "true");
    const wrapper = api.instance.wrapperComponent;
    const content = api.instance.contentComponent;
    if (!wrapper || !content) return;
    const tb = target.getBoundingClientRect();
    const cb = content.getBoundingClientRect();
    const wb = wrapper.getBoundingClientRect();
    if (tb.width === 0 && tb.height === 0) return;
    // Rects are in screen space under the current transform; undo the scale to get content coordinates.
    const { scale } = api.instance.transformState;
    const cx = (tb.left + tb.width / 2 - cb.left) / scale;
    const cy = (tb.top + tb.height / 2 - cb.top) / scale;
    api.setTransform(wb.width / 2 - cx * ANCHOR_ZOOM, wb.height / 2 - cy * ANCHOR_ZOOM, ANCHOR_ZOOM, 300);
  }, [anchor]);

  React.useEffect(() => {
    zoomToAnchor();
  }, [zoomToAnchor, svg]);

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!onItemClick) return;
    const el = (e.target as Element).closest?.("[data-item]");
    const item = el?.getAttribute("data-item");
    if (item) onItemClick(item);
  };

  if (!svg) {
    return (
      <div className={cn("flex items-center justify-center rounded-lg border border-dashed bg-muted/40 text-sm text-muted-foreground", className)} style={{ height }}>
        {emptyText}
      </div>
    );
  }

  return (
    <div className={cn("rs-diagram relative overflow-hidden rounded-lg border bg-card", className)} style={{ height }}>
      {title && <div className="absolute left-3 top-2 z-10 text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</div>}
      <TransformWrapper
        ref={zoomRef}
        minScale={0.5}
        maxScale={8}
        centerOnInit
        limitToBounds={false}
        wheel={{ step: 0.15 }}
        doubleClick={{ mode: "reset" }}
        onInit={() => zoomToAnchor()}
      >
        <TransformComponent wrapperStyle={{ width: "100%", height: "100%" }} contentStyle={{ width: "100%" }}>
          <div ref={contentRef} className="w-full select-none p-4" onClick={handleClick} dangerouslySetInnerHTML={{ __html: svg }} />
        </TransformComponent>
      </TransformWrapper>
      {showControls && (
        <div className="absolute bottom-2 right-2 z-10 flex gap-1 rounded-md border bg-background/90 p-1 shadow-sm backdrop-blur">
          <Button variant="ghost" size="icon" className="size-8" aria-label="Zoom in" onClick={() => zoomRef.current?.zoomIn()}>
            <Plus />
          </Button>
          <Button variant="ghost" size="icon" className="size-8" aria-label="Zoom out" onClick={() => zoomRef.current?.zoomOut()}>
            <Minus />
          </Button>
          <Button variant="ghost" size="icon" className="size-8" aria-label="Reset view" onClick={() => zoomRef.current?.resetTransform()}>
            <RotateCcw />
          </Button>
          {anchor && (
            <Button variant="ghost" size="icon" className="size-8" aria-label="Locate observation" onClick={zoomToAnchor}>
              <Crosshair />
            </Button>
          )}
        </div>
      )}
      {showLegend && (
        <div className="absolute bottom-2 left-2 z-10 flex items-center gap-3 rounded-md border bg-background/90 px-2 py-1 text-[11px] text-muted-foreground shadow-sm backdrop-blur">
          <span className="flex items-center gap-1">
            <span className="inline-block size-2.5 rounded-full border-2 border-primary" /> applicable
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block size-2.5 rounded-full border-2 border-dashed border-hole" /> undetermined
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block size-2.5 rounded-full bg-destructive" /> failed
          </span>
        </div>
      )}
    </div>
  );
}
