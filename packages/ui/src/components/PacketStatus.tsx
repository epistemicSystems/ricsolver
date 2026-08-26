import { CircleAlert, CircleCheck, TriangleAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "./Alert";

export interface PacketStatusProps {
  status: "resolved" | "partial";
  candidateCount?: number;
  /** Labels of positions still open that the repair needs. */
  requiredOpen?: string[];
  /** Constraint ids that evaluated false. Any violation withholds the packet. */
  violations?: string[];
  /**
   * Parts of the code the grammar has no box for — a special-version suffix, say. The unit
   * departs from the catalogue in a way nothing here can see, so the packet is withheld.
   */
  unaccounted?: string[];
  /** Grammar revision the packet was resolved against (F16). */
  revision?: string;
  className?: string;
}

/** The packet's headline state: resolved, partial, or withheld by a violation or an unread box (F3, F8, F13). */
export function PacketStatus({ status, candidateCount, requiredOpen = [], violations = [], unaccounted = [], revision, className }: PacketStatusProps) {
  if (unaccounted.length > 0) {
    return (
      <Alert variant="destructive" className={className}>
        <CircleAlert />
        <AlertTitle>Part of this code is not in the grammar — packet withheld</AlertTitle>
        <AlertDescription>
          <p>
            Nothing here has a box for{" "}
            {unaccounted.map((u, i) => (
              <span key={u}>
                {i > 0 ? ", " : ""}
                <span className="font-mono text-xs">{u}</span>
              </span>
            ))}
            . A suffix the catalogue does not print usually means the unit was built to a special order, which can change the parts it takes. Resolve
            this one against the manufacturer's records, not against this packet.
          </p>
        </AlertDescription>
      </Alert>
    );
  }
  if (violations.length > 0) {
    return (
      <Alert variant="destructive" className={className}>
        <CircleAlert />
        <AlertTitle>Illegal combination — packet withheld</AlertTitle>
        <AlertDescription>
          <ul className="list-disc pl-4">
            {violations.map((v) => (
              <li key={v} className="font-mono text-xs">
                {v}
              </li>
            ))}
          </ul>
        </AlertDescription>
      </Alert>
    );
  }
  if (status === "resolved") {
    return (
      <Alert variant="success" className={className}>
        <CircleCheck />
        <AlertTitle>Repair-resolved{revision ? ` · grammar ${revision}` : ""}</AlertTitle>
        <AlertDescription>Every position this repair depends on is determined. Nothing below is a guess.</AlertDescription>
      </Alert>
    );
  }
  return (
    <Alert variant="warning" className={className}>
      <TriangleAlert />
      <AlertTitle>Partial packet{candidateCount != null ? ` · ${candidateCount.toLocaleString()} candidates` : ""}</AlertTitle>
      <AlertDescription>
        {requiredOpen.length > 0 ? (
          <>
            Still needed: <span className="font-medium">{requiredOpen.join(", ")}</span>. Undetermined lines are withheld, never guessed.
          </>
        ) : (
          "Evidence is insufficient; undetermined lines are withheld."
        )}
      </AlertDescription>
    </Alert>
  );
}
