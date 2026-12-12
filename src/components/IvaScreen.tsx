"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { IvaEvent } from "@/lib/events";
import { ChatBar, canAsk } from "./chat/ChatBar";
import { Examples } from "./chat/Examples";
import { IvaMessage, PersonMessage } from "./chat/Message";
import { readEvents } from "./chat/stream";
import type { Turn } from "./chat/types";
import { Header, type HeaderPerson } from "./Header";
import { LiveOrb } from "./orb/LiveOrb";
import { useOrbState } from "./orb/useOrbState";
import { WorkingIn } from "./WorkingIn";

export type ScreenProps = {
  userId: string;
  person: HeaderPerson;
  today: string;
  scripted: boolean;
  choices: string[];
  defaultWorkingIn: string;
  businessBranchCount: number;
};

const CONNECTION = "Iva could not be reached. Check the internet connection and try again.";

export function IvaScreen({ userId, person, today, scripted, choices, defaultWorkingIn, businessBranchCount }: ScreenProps) {
  const key = `iva.workingIn.${userId}`;
  const [workingIn, setWorkingIn] = useState(defaultWorkingIn);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const orb = useOrbState({ listening: false, voiceBusy: false });
  const end = useRef<HTMLDivElement>(null);
  const busy = turns.some((t) => t.streaming);

  useEffect(() => {
    const saved = localStorage.getItem(key);
    // localStorage exists only after hydration, so the saved choice can only be applied in an effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved && choices.includes(saved)) setWorkingIn(saved);
  }, [key, choices]);

  useEffect(() => {
    // A block body: newer browsers return a Promise from scrollIntoView, which React would take as a cleanup.
    end.current?.scrollIntoView({ block: "end" });
  }, [turns]);

  function choose(value: string) {
    setWorkingIn(value);
    localStorage.setItem(key, value);
  }

  const ask = useCallback(
    async (question: string) => {
      if (busy || !canAsk(question)) return;
      const id = Date.now();
      const update = (change: (t: Turn) => Partial<Turn>) => setTurns((all) => all.map((t) => (t.id === id ? { ...t, ...change(t) } : t)));
      const history = turns.filter((t) => t.status === "answered").slice(-3).map((t) => ({ question: t.question, answer: t.answer }));
      setTurns((all) => [...all, { id, question: question.trim(), answer: "", streaming: true, sources: [], refusals: [] }]);
      setDraft("");
      orb.begin();

      const fail = (text: string) => {
        update(() => ({ notice: text, streaming: false, status: "error" }));
        setStatus(null);
        orb.fail();
      };
      let res: Response;
      try {
        res = await fetch("/api/iva", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ question: question.trim(), history, workingIn }),
        });
      } catch {
        return fail(CONNECTION);
      }
      if (!res.ok || !res.body) {
        const body: { error?: string } = await res.json().catch(() => ({}));
        return fail(body.error ?? CONNECTION);
      }
      const seen = { done: false };
      const apply = (event: IvaEvent) => {
        switch (event.type) {
          case "tool":
            setStatus(`Reading the ${event.label}`);
            break;
          case "text":
            setStatus(null);
            update((t) => ({ answer: t.answer + event.delta }));
            break;
          case "refusal":
            update((t) => ({ refusals: [...t.refusals, event.text] }));
            break;
          case "notice":
            update(() => ({ notice: event.text }));
            break;
          case "sources":
            update(() => ({ sources: event.sources }));
            break;
          case "done":
            seen.done = true;
            setStatus(null);
            update(() => ({ streaming: false, status: event.status }));
            break;
        }
      };
      try {
        for await (const event of readEvents(res.body)) {
          orb.onEvent(event);
          apply(event);
        }
      } catch {
        // the stream broke; handled below
      }
      if (!seen.done) fail(CONNECTION);
    },
    [busy, turns, workingIn, orb],
  );

  const empty = turns.length === 0;
  return (
    <div className="flex min-h-screen flex-col">
      <Header
        person={person}
        today={today}
        scripted={scripted}
        workingIn={<WorkingIn choices={choices} value={workingIn} onChange={choose} businessBranchCount={businessBranchCount} />}
        orb={empty ? undefined : <LiveOrb state={orb.state} size={56} />}
      />
      {!empty && (
        <p role="status" className="sticky top-16 z-10 h-6 bg-canvas text-center text-caption text-tertiary">
          {status}
        </p>
      )}
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-4">
        {empty ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3">
            <LiveOrb state={orb.state} size={160} />
            <h1 className="font-display text-display">Hey Iva</h1>
            <p className="text-center text-small text-secondary">Ask about your sales, stock, money or who owes you.</p>
            {scripted && (
              <span className="flex h-control-sm items-center rounded-full bg-raised px-3 text-caption text-secondary sm:hidden">
                Scripted test mode
              </span>
            )}
            <Examples onAsk={ask} oneBranch={businessBranchCount === 1} disabled={busy} />
          </div>
        ) : (
          <div role="log" aria-live="polite" className="flex flex-col gap-4">
            {turns.map((t) => (
              <div key={t.id} className="flex flex-col gap-3">
                <PersonMessage text={t.question} />
                <IvaMessage turn={t} />
              </div>
            ))}
            <div ref={end} />
          </div>
        )}
        <p className="sr-only" aria-live="polite">
          {orb.state === "thinking" ? "Iva is thinking" : orb.state === "done" ? "Iva answered" : ""}
        </p>
      </main>
      <ChatBar value={draft} onChange={setDraft} onSend={() => ask(draft)} busy={busy} />
    </div>
  );
}
