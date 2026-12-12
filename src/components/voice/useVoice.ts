"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const KEY = "iva.speak";
const VOICE_DOWN = "Iva's voice is not available right now. The answer is on screen.";

/** Iva's voice: on by default, kept in localStorage; plays the WAV from /api/speak for a signed speech event. */
export function useVoice() {
  const [on, setOn] = useState(true);
  const [busy, setBusy] = useState(false); // loading or speaking
  const [error, setError] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    // localStorage exists only after hydration, so the saved choice can only be applied in an effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (localStorage.getItem(KEY) === "off") setOn(false);
  }, []);

  const stop = useCallback(() => {
    request.current?.abort();
    request.current = null;
    if (audio.current) {
      audio.current.pause();
      URL.revokeObjectURL(audio.current.src);
      audio.current = null;
    }
    setBusy(false);
  }, []);

  const speak = useCallback(
    async (speech: { text: string; signature: string }) => {
      if (!on) return;
      stop();
      setError(null);
      setBusy(true);
      const controller = new AbortController();
      request.current = controller;
      try {
        const res = await fetch("/api/speak", {
          method: "POST",
          headers: { "content-type": "application/json" },
          // Exactly { text, signature }: the server rejects any other key, and the speech event also carries `type`.
          body: JSON.stringify({ text: speech.text, signature: speech.signature }),
          signal: controller.signal,
        });
        if (!res.ok) {
          const body: { error?: string } = await res.json().catch(() => ({}));
          setError(body.error ?? VOICE_DOWN);
          setBusy(false);
          return;
        }
        const url = URL.createObjectURL(await res.blob());
        if (controller.signal.aborted) return URL.revokeObjectURL(url);
        const el = new Audio(url);
        audio.current = el;
        el.onended = stop;
        el.onerror = () => {
          setError(VOICE_DOWN);
          stop();
        };
        await el.play();
      } catch {
        if (controller.signal.aborted) return;
        setError(VOICE_DOWN);
        stop();
      }
    },
    [on, stop],
  );

  const toggle = useCallback(() => {
    const next = !on;
    setOn(next);
    localStorage.setItem(KEY, next ? "on" : "off");
    if (!next) stop();
  }, [on, stop]);

  return { on, busy, error, speak, stop, toggle, clearError: () => setError(null) };
}
