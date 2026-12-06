"use client";

import { Input, Label } from "@/components/ui/input";

export type NumberSuggestion =
  | { state: "loading" }
  | { state: "ready"; number: string }
  | { state: "error"; message: string };

// The account number input shared by the new-account and edit-account
// modals: the organisation's range for the category, the next free number
// when one is suggested, and why the number typed can't be used (outside
// the range, not four digits, already taken) before the form is sent.
export function AccountNumberField({
  id,
  value,
  onChange,
  range,
  problem,
  suggestion,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  range: { from: number; to: number };
  problem: string | null;
  suggestion?: NumberSuggestion | null;
}) {
  const helpId = `${id}-help`;
  return (
    <div>
      <Label htmlFor={id}>Account Number</Label>
      <Input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        inputMode="numeric"
        maxLength={4}
        placeholder={suggestion?.state === "ready" ? suggestion.number : String(range.from)}
        aria-invalid={problem ? true : undefined}
        aria-describedby={helpId}
        className={problem ? "border-bad" : ""}
      />
      <div id={helpId} className="mt-1 flex flex-col gap-0.5 text-[11px]">
        {problem ? (
          <p role="alert" className="font-bold text-bad-ink">
            {problem}
          </p>
        ) : (
          <p className="text-ink-soft">
            Any free number from {range.from} to {range.to}.
          </p>
        )}
        {suggestion?.state === "loading" ? <p className="text-ink-soft">Finding the next free number…</p> : null}
        {suggestion?.state === "ready" ? (
          value.trim() === suggestion.number ? (
            <p className="text-ink-soft">This is the next free number.</p>
          ) : (
            <p className="text-ink-soft">
              Next free number: <span className="font-mono font-bold text-ink">{suggestion.number}</span>{" "}
              <button
                type="button"
                className="font-bold text-primary underline"
                onClick={() => onChange(suggestion.number)}
              >
                Use {suggestion.number}
              </button>
            </p>
          )
        ) : null}
        {suggestion?.state === "error" ? (
          <p className="text-ink-soft">
            Couldn&apos;t suggest a number ({suggestion.message}). Enter one, or leave it blank to use the next free
            number.
          </p>
        ) : null}
      </div>
    </div>
  );
}
