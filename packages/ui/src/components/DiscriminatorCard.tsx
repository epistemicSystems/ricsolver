import { Crosshair, ShieldAlert } from "lucide-react";
import { Badge } from "./Badge";
import { Button } from "./Button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "./Card";
import { cn } from "../lib/utils";

export interface DiscriminatorCardProps {
  /** The observation to take, phrased as a question. */
  question: string;
  /** Bench instruction: how to take the observation. */
  howTo: string;
  /** Answer labels; each becomes evidence when chosen. */
  answers: string[];
  /** Labels of the positions this observation determines. */
  targets?: string[];
  /** True when the observation determines a safety-critical position. Asked first, always. */
  safetyCritical?: boolean;
  onAnswer?: (label: string) => void;
  /** Called when the user asks to see where on the diagram to look. */
  onLocate?: () => void;
  className?: string;
}

/**
 * The next discriminator (PRD §5.2): the one observation that best splits the
 * remaining candidates, with the instruction for taking it.
 */
export function DiscriminatorCard({ question, howTo, answers, targets = [], safetyCritical, onAnswer, onLocate, className }: DiscriminatorCardProps) {
  return (
    <Card className={cn(safetyCritical && "border-safety/60", className)}>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Next observation</span>
          {safetyCritical && (
            <Badge variant="safety">
              <ShieldAlert aria-hidden /> safety-critical
            </Badge>
          )}
          {targets.length > 0 && <span className="text-xs text-muted-foreground">determines {targets.join(", ")}</span>}
        </div>
        <CardTitle className="text-lg leading-snug">{question}</CardTitle>
        <CardDescription>{howTo}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-2" role="group" aria-label="answers">
          {answers.map((label) => (
            <Button key={label} variant="outline" onClick={() => onAnswer?.(label)}>
              {label}
            </Button>
          ))}
        </div>
      </CardContent>
      {onLocate && (
        <CardFooter>
          <Button variant="ghost" size="sm" onClick={onLocate}>
            <Crosshair /> Show me where to look
          </Button>
        </CardFooter>
      )}
    </Card>
  );
}
