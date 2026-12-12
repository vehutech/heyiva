"use client";

import { useEffect, useState } from "react";
import { Header, type HeaderPerson } from "./Header";
import { LiveOrb } from "./orb/LiveOrb";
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

export function IvaScreen({ userId, person, today, scripted, choices, defaultWorkingIn, businessBranchCount }: ScreenProps) {
  const key = `iva.workingIn.${userId}`;
  const [workingIn, setWorkingIn] = useState(defaultWorkingIn);

  useEffect(() => {
    const saved = localStorage.getItem(key);
    // localStorage exists only after hydration, so the saved choice can only be applied in an effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved && choices.includes(saved)) setWorkingIn(saved);
  }, [key, choices]);

  function choose(value: string) {
    setWorkingIn(value);
    localStorage.setItem(key, value);
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header
        person={person}
        today={today}
        scripted={scripted}
        workingIn={<WorkingIn choices={choices} value={workingIn} onChange={choose} businessBranchCount={businessBranchCount} />}
      />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-3 p-4">
        <LiveOrb state="idle" size={160} />
        <h1 className="font-display text-display">Hey Iva</h1>
        <p className="text-center text-small text-secondary">Ask about your sales, stock, money or who owes you.</p>
        {scripted && (
          <span className="flex h-control-sm items-center rounded-full bg-raised px-3 text-caption text-secondary sm:hidden">
            Scripted test mode
          </span>
        )}
      </main>
    </div>
  );
}
