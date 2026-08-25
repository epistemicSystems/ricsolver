import { CircleAlert, CircleCheck, TriangleAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "./Alert";

export interface PacketStatusProps {
  status: "resolved" | "partial";
  candidateCount?: number;
  /** Labels of positions still open that the repair needs. */
  requiredOpen?: string[];
  /** Constraint ids that evaluated false. Any violation withholds the packet. */
  violations?: string[];
  /** Grammar revision the packet was resolved against (F16). */
  revision?: string;
  className?: string;
}

/** The packet's headline state: resolved, partial, or withheld by a constraint violation (F3, F8, F13). */
export function PacketStatus({ status, candidateCount, requiredOpen = [], violations = [], revision, className }: PacketStatusProps) {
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
