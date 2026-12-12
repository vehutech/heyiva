"use client";

import { Volume2, VolumeX } from "lucide-react";

export function VoiceToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  const label = on ? "Iva speaks her answers" : "Iva's voice is off";
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      aria-label={label}
      title={label}
      className="flex h-control-sm w-control-sm shrink-0 items-center justify-center rounded-full text-secondary hover:text-primary"
    >
      {on ? <Volume2 aria-hidden size={18} /> : <VolumeX aria-hidden size={18} />}
    </button>
  );
}
