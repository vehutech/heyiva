"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

export type HeaderPerson = { name: string; roleLabel: string; businessName: string };

type Props = { person: HeaderPerson; today: string; scripted: boolean; workingIn: ReactNode; voiceToggle: ReactNode; orb?: ReactNode };

export function Header({ person, today, scripted, workingIn, voiceToggle, orb }: Props) {
  const router = useRouter();

  async function signOut() {
    await fetch("/api/session", { method: "DELETE" }).catch(() => undefined);
    router.replace("/sign-in");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-10 flex h-16 items-center gap-3 border-b border-line bg-surface px-4">
      <Image src="/brand/ivahi-logo-white.svg" alt="ivahi" width={86} height={24} className="hidden h-6 w-auto sm:block" priority />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-body text-primary">{person.businessName}</span>
        <span className="hidden text-caption text-tertiary sm:block">{today}</span>
      </div>
      {scripted && (
        <span className="hidden h-control-sm items-center rounded-full bg-raised px-3 text-caption text-secondary sm:flex">
          Scripted test mode
        </span>
      )}
      {workingIn}
      <span className="hidden text-small text-secondary sm:block">
        {person.name} · {person.roleLabel}
      </span>
      {orb}
      {voiceToggle}
      <button
        type="button"
        onClick={signOut}
        className="h-control-sm rounded-full border border-line px-3 text-small text-secondary hover:bg-raised"
      >
        Sign out
      </button>
    </header>
  );
}
