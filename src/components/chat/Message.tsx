import { DraftCard } from "./DraftCard";
import type { Turn } from "./types";

export function PersonMessage({ text }: { text: string }) {
  return (
    <div className="flex justify-end animate-rise">
      <p className="max-w-xl whitespace-pre-wrap rounded-lg rounded-tr-sm bg-brand px-4 py-2 text-body text-on-brand">{text}</p>
    </div>
  );
}

/** Iva's side of a turn: the streamed answer with its caret, refusals not already in it, a notice card, source chips. */
export function IvaMessage({ turn }: { turn: Turn }) {
  const extraRefusals = turn.refusals.filter((r) => !turn.answer.includes(r));
  return (
    <div className="flex flex-col items-start gap-2 animate-rise">
      {(turn.answer || (turn.streaming && !turn.notice)) && (
        <p className="max-w-xl whitespace-pre-wrap rounded-lg rounded-tl-sm bg-raised px-4 py-2 text-body text-primary" data-testid="iva-answer">
          {turn.answer}
          {turn.streaming && <span aria-hidden className="ml-px inline-block animate-caret">▍</span>}
        </p>
      )}
      {extraRefusals.map((r) => (
        <p key={r} className="max-w-xl text-small text-secondary">
          {r}
        </p>
      ))}
      {turn.notice && (
        <p role="status" className="max-w-xl rounded-lg border border-line bg-surface px-4 py-2 text-small text-secondary">
          {turn.notice}
        </p>
      )}
      {turn.drafts.map((d) => (
        <DraftCard key={d.draftId} draft={d} />
      ))}
      {turn.sources.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Reports used">
          {turn.sources.map((s) => (
            <li key={`${s.label}|${s.covers}`} className="flex min-h-control-sm items-center rounded-full bg-brand-deep px-3 py-1 text-caption text-brand-soft">
              {s.label} · {s.covers}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
