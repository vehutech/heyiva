"use client";

import { Mic, Square } from "lucide-react";

export function MicButton({ listening, disabled, onPress }: { listening: boolean; disabled: boolean; onPress: () => void }) {
  return (
    <button
      type="button"
      onClick={onPress}
      disabled={disabled}
      aria-label={listening ? "Stop listening" : "Speak to Iva"}
      aria-pressed={listening}
      className={`flex h-control-lg w-control-lg shrink-0 items-center justify-center rounded-full text-on-brand transition-colors disabled:opacity-40 ${
        listening ? "bg-accent" : "bg-brand hover:bg-brand-hover"
      }`}
    >
      {listening ? <Square aria-hidden size={20} fill="currentColor" /> : <Mic aria-hidden size={24} />}
    </button>
  );
}
