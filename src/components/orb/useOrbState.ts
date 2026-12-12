"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { IvaEvent } from "@/lib/events";
import type { OrbState } from "./params";

type Phase = "idle" | "thinking" | "responding" | "done" | "refusing";

const DONE_MS = 1200;
const REFUSING_MS = 2000;

/**
 * What the orb shows (feature 05). `begin` on send, `onEvent` for each stream event. `listening` is the mic;
 * `voiceBusy` is true while Iva's voice is loading or speaking, which keeps her `responding` and holds back idle.
 */
export function useOrbState({ listening, voiceBusy }: { listening: boolean; voiceBusy: boolean }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [finished, setFinished] = useState(false);
  const refused = useRef(false); // a refusal wins over later text, until the next question

  const begin = useCallback(() => {
    refused.current = false;
    setFinished(false);
    setPhase("thinking");
  }, []);

  const onEvent = useCallback((event: IvaEvent) => {
    switch (event.type) {
      case "state":
        if (!refused.current) setPhase(event.state);
        break;
      case "text":
        if (!refused.current) setPhase("responding");
        break;
      case "refusal":
      case "notice":
        refused.current = true;
        setPhase("refusing");
        break;
      case "done":
        if (event.status !== "answered") refused.current = true;
        setPhase(refused.current ? "refusing" : "done");
        setFinished(true);
        break;
    }
  }, []);

  /** The stream failed in the browser (network, cut before done): calm, like a notice. */
  const fail = useCallback(() => {
    refused.current = true;
    setPhase("refusing");
    setFinished(true);
  }, []);

  useEffect(() => {
    if (!finished || voiceBusy) return;
    const timer = setTimeout(
      () => {
        setPhase("idle");
        setFinished(false);
      },
      refused.current ? REFUSING_MS : DONE_MS,
    );
    return () => clearTimeout(timer);
  }, [finished, voiceBusy]);

  const state: OrbState = listening
    ? "listening"
    : phase === "refusing"
      ? "refusing"
      : voiceBusy && (phase === "done" || phase === "responding")
        ? "responding"
        : phase;
  return { state, begin, onEvent, fail };
}
