"use client";

import { useState } from "react";
import type { DraftView } from "@/lib/events";

type State = { kind: "pending" } | { kind: "sending" } | { kind: "done"; text: "Recorded" | "Discarded" } | { kind: "error"; text: string };

const CONNECTION = "Iva could not reach the server. Check your connection and try again.";

/** A stock-in draft (feature 04): nothing is recorded until Confirm. The server checks everything again. */
export function DraftCard({ draft }: { draft: DraftView }) {
  const [state, setState] = useState<State>({ kind: "pending" });
  const finished = state.kind === "done";

  async function decide(action: "confirm" | "discard") {
    setState({ kind: "sending" });
    try {
      const res = await fetch(`/api/drafts/${encodeURIComponent(draft.draftId)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const body: { error?: string } = await res.json().catch(() => ({}));
      if (res.ok) setState({ kind: "done", text: action === "confirm" ? "Recorded" : "Discarded" });
      else setState({ kind: "error", text: body.error ?? CONNECTION });
    } catch {
      setState({ kind: "error", text: CONNECTION });
    }
  }

  return (
    <section data-testid="draft-card" aria-label={`Stock in: ${draft.branch}`} className="w-full max-w-xl rounded-xl border border-line bg-surface p-4">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-body font-semibold text-primary">Stock in: {draft.branch}</h2>
        {finished && (
          <span role="status" className="text-small text-secondary">
            {state.text}
          </span>
        )}
      </div>
      <p className="text-small text-secondary">From {draft.supplier}</p>
      <table className="mt-3 w-full text-small">
        <tbody>
          {draft.lines.map((l) => (
            <tr key={l.product} className="border-t border-line">
              <td className="py-1 pr-2 text-primary">{l.product}</td>
              <td className="py-1 pr-2 font-mono text-secondary">
                {l.quantity} {l.unit}
                {l.quantity === 1 ? "" : "s"} × {l.unitCost.naira}
              </td>
              <td className="py-1 text-right font-mono text-primary">{l.lineTotal.naira}</td>
            </tr>
          ))}
          <tr className="border-t border-line">
            <td className="py-1 pr-2 font-semibold text-primary" colSpan={2}>
              Total
            </td>
            <td className="py-1 text-right font-mono font-semibold text-primary">{draft.total.naira}</td>
          </tr>
        </tbody>
      </table>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-small">
        {draft.lines.map((l) => (
          <div key={l.product} className="contents">
            <dt className="text-secondary">Stock after</dt>
            <dd className="font-mono text-primary">
              {l.product}: {l.stockNow} → {l.stockAfter}
            </dd>
          </div>
        ))}
        <dt className="text-secondary">Owed to {draft.supplier} after</dt>
        <dd className="font-mono text-primary">
          {draft.owedToSupplierNow.naira} → {draft.owedToSupplierAfter.naira}
        </dd>
      </dl>
      {!finished && (
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            disabled={state.kind === "sending"}
            onClick={() => void decide("confirm")}
            className="h-control-md rounded-full bg-brand px-6 text-small text-on-brand hover:bg-brand-hover disabled:opacity-60"
          >
            Confirm
          </button>
          <button
            type="button"
            disabled={state.kind === "sending"}
            onClick={() => void decide("discard")}
            className="h-control-md rounded-full border border-line px-6 text-small text-secondary hover:bg-raised disabled:opacity-60"
          >
            Discard
          </button>
        </div>
      )}
      {state.kind === "error" && (
        <p role="status" className="mt-2 text-small text-secondary">
          {state.text}
        </p>
      )}
      <p className="mt-3 text-caption text-secondary">Demo business: every figure here is made up.</p>
    </section>
  );
}
