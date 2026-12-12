"use client";

import { SendHorizontal } from "lucide-react";
import type { ReactNode } from "react";

export const MAX_QUESTION = 1000;

/** A question the server will accept: 1 to 1,000 characters after trimming (the client mirrors the server). */
export const canAsk = (text: string) => text.trim().length > 0 && text.trim().length <= MAX_QUESTION;

type Props = {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  busy: boolean;
  mic?: ReactNode;
  hint?: string | null;
};

export function ChatBar({ value, onChange, onSend, busy, mic, hint }: Props) {
  const sendable = !busy && canAsk(value);
  return (
    <div className="sticky bottom-0 z-10 bg-linear-to-t from-canvas via-canvas/90 to-transparent px-4 pb-4 pt-6">
      <form
        className="mx-auto flex max-w-3xl items-end gap-2 rounded-xl border border-line bg-surface/80 p-2 shadow-raised backdrop-blur-xl transition-shadow focus-within:shadow-focus"
        onSubmit={(e) => {
          e.preventDefault();
          if (sendable) onSend();
        }}
      >
        {mic}
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              if (sendable) onSend();
            }
          }}
          rows={1}
          placeholder="Ask Iva about your business…"
          aria-label="Ask Iva about your business"
          className="max-h-32 min-h-control-md flex-1 resize-none bg-transparent px-2 py-2.5 text-body text-primary placeholder:text-tertiary focus-visible:shadow-none field-sizing-content"
        />
        <button
          type="submit"
          disabled={!sendable}
          aria-label="Send"
          className="flex h-control-md w-control-md shrink-0 items-center justify-center rounded-full bg-brand text-on-brand transition-colors hover:bg-brand-hover disabled:opacity-40"
        >
          <SendHorizontal aria-hidden size={20} />
        </button>
      </form>
      {hint && (
        <p role="status" className="mx-auto mt-2 max-w-3xl px-2 text-small text-secondary">
          {hint}
        </p>
      )}
    </div>
  );
}
