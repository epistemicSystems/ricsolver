import * as React from "react";
import type { RepairPacket } from "@resolver/core/browser";
import { Button, Diagram, DiagramThreeView, buildDiagramSvg } from "@resolver/ui";
import type { LoadedFamily } from "../../data/families";
import { features } from "../../lib/features";
import { diagramItems, itemsForPositions, kitLed, optionalDiscriminator, partLabel, positionLabel, unitLed, type BenchState } from "../../lib/view";

export interface DiagramPaneProps {
  family: LoadedFamily;
  packet: RepairPacket;
  state: BenchState;
  failedItems: string[];
  selectedItem: string | null;
  onSelect: (itemNo: string | null) => void;
  markMode: boolean;
  onToggleMarkMode: () => void;
  onToggleFailed: (itemNo: string) => void;
  /** `#anchor-<name>` of the observation in question; null clears the zoom. */
  anchor: string | null;
}

const DIAGRAM_HEIGHT = "calc(100vh - 320px)";

/**
 * The left pane while resolving and resolved: the exploded view with callout state from the packet,
 * the 2D/3D toggle (3D behind `features.threeView`), and the mark-failed bar on a resolved piece-part packet.
 */
export function DiagramPane({ family, packet, state, failedItems, selectedItem, onSelect, markMode, onToggleMarkMode, onToggleFailed, anchor }: DiagramPaneProps) {
  const { bundle, diagram } = family;
  const svg = React.useMemo(
    () => (diagram ? buildDiagramSvg(diagram, { mode: "isometric" }) : family.diagramSvg),
    [diagram, family.diagramSvg],
  );
  const [viewMode, setViewMode] = React.useState<"2d" | "3d">("2d");
  const threeAvailable = features.threeView && diagram !== null;
  const showThree = threeAvailable && viewMode === "3d";

  const items = diagramItems(packet);
  // Marking failed parts needs a parts list: a kit-led packet orders the whole cartridge, and a
  // replace-unit packet orders the whole unit.
  const markBar = state === "resolved" && !kitLed(bundle.family.repairParadigm) && !unitLed(bundle.family.repairParadigm);
  const question = state === "resolving" ? (packet.next ?? optionalDiscriminator(bundle, packet)) : null;

  // 3D: the question's parts first, then the selected callout — as the prototype does.
  const threeHighlight = question ? itemsForPositions(bundle, question.targets) : selectedItem ? [selectedItem] : [];
  const threeLabel = question
    ? `${question.targets.map((t) => positionLabel(bundle, t)).join(", ")} — in question`
    : selectedItem
      ? `${selectedItem} · ${partLabel(diagram, selectedItem)} — selected`
      : undefined;

  const failedSummary = failedItems.length
    ? `${failedItems.length} part${failedItems.length > 1 ? "s" : ""} marked failed`
    : markMode
      ? "tap callouts or BOM rows to mark"
      : "";

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        {markBar ? (
          <div className="flex items-center gap-2">
            <Button variant={markMode ? "default" : "outline"} onClick={onToggleMarkMode}>
              {markMode ? "Done marking" : "Mark failed parts"}
            </Button>
            <span className="font-mono text-xs text-muted-foreground">{failedSummary}</span>
          </div>
        ) : (
          <span />
        )}
        {threeAvailable && (
          <Button variant="outline" onClick={() => setViewMode((m) => (m === "3d" ? "2d" : "3d"))}>
            {showThree ? "2D diagram" : "3D view"}
          </Button>
        )}
      </div>
      {showThree && diagram ? (
        <>
          <DiagramThreeView diagram={diagram} exploded={threeHighlight.length > 0} highlightItems={threeHighlight} label={threeLabel} anchor={question?.diagramAnchor ?? null} height={DIAGRAM_HEIGHT} />
          <p className="text-xs text-muted-foreground">
            Instructional view — one-finger drag to rotate; the part in question is highlighted and the assembly explodes along the shaft axis. Callout
            taps and failed-part marking live in the 2D view.
          </p>
        </>
      ) : (
        <>
          <Diagram
            svg={svg}
            title={`${bundle.family.displayName} — exploded view`}
            activeItems={items.active}
            undeterminedItems={items.undetermined}
            failedItems={failedItems}
            selectedItem={selectedItem}
            anchor={anchor}
            onItemClick={(item) => (markMode ? onToggleFailed(item) : onSelect(selectedItem === item ? null : item))}
            height={DIAGRAM_HEIGHT}
          />
          <p className="text-xs text-muted-foreground">Callouts are tappable — tap to see the part number and its source. Tap again to clear.</p>
        </>
      )}
    </>
  );
}
