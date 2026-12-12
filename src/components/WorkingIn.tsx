"use client";

import { ALL_BRANCHES } from "@/lib/people";

type Props = { choices: string[]; value: string; onChange: (value: string) => void; businessBranchCount: number };

/** The Working in choice (feature 01): a select when there is a choice, plain text for one branch, nothing for a one-branch business. */
export function WorkingIn({ choices, value, onChange, businessBranchCount }: Props) {
  if (businessBranchCount === 1) return null;
  const label = (c: string) => (c === "all" ? ALL_BRANCHES : c);
  if (choices.length === 1) return <span className="text-small text-secondary">Working in {label(choices[0])}</span>;
  return (
    <label className="flex items-center gap-2 text-small text-secondary">
      <span className="sr-only sm:not-sr-only">Working in</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-control-sm rounded-full border border-line bg-raised px-3 text-small text-primary"
      >
        {choices.map((c) => (
          <option key={c} value={c}>
            {label(c)}
          </option>
        ))}
      </select>
    </label>
  );
}
