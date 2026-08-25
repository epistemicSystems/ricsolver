import * as React from "react";
import { Search } from "lucide-react";
import { Button } from "./Button";
import { Input } from "./Input";
import { Label } from "./Label";
import { cn } from "../lib/utils";

export interface CodeInputProps {
  value: string;
  onChange: (value: string) => void;
  /** Called with the trimmed code on submit (Enter, the button, or an example chip). */
  onSubmit?: (value: string) => void;
  label?: string;
  placeholder?: string;
  /** Example codes rendered as chips; clicking one fills and submits. */
  examples?: string[];
  submitLabel?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  className?: string;
}

/** Entry-screen code field (PRD §5.1): type or paste a model code. The submitted text becomes `codeText` evidence. */
export function CodeInput({
  value,
  onChange,
  onSubmit,
  label = "Model code",
  placeholder = "e.g. A10VSO 71 DFR1/31R-PPA12N00",
  examples = [],
  submitLabel = "Decode",
  disabled,
  autoFocus,
  className,
}: CodeInputProps) {
  const id = React.useId();
  const submit = (v: string) => {
    const t = v.trim();
    if (t) onSubmit?.(t);
  };
  return (
    <form
      className={cn("flex flex-col gap-3", className)}
      onSubmit={(e) => {
        e.preventDefault();
        submit(value);
      }}
    >
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">
        <Input
          id={id}
          mono
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          disabled={disabled}
          autoFocus={autoFocus}
          autoComplete="off"
          spellCheck={false}
          className="h-11 text-lg"
        />
        <Button type="submit" size="lg" className="h-11" disabled={disabled || !value.trim()}>
          <Search />
          {submitLabel}
        </Button>
      </div>
      {examples.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <span>Try:</span>
          {examples.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => {
                onChange(ex);
                submit(ex);
              }}
              className="rounded-md border bg-muted/60 px-2 py-0.5 font-mono text-xs text-foreground hover:bg-accent"
            >
              {ex}
            </button>
          ))}
        </div>
      )}
    </form>
  );
}
