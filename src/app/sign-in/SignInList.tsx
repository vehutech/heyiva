"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Card = { id: string; name: string; business: string; role: string; places: string };

export function SignInList({ people }: { people: Card[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function choose(id: string) {
    setBusy(id);
    setError(null);
    try {
      const res = await fetch("/api/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userId: id }),
      });
      if (!res.ok) {
        const body: { error?: string } = await res.json().catch(() => ({}));
        setError(body.error ?? "Signing in did not work. Try again.");
        return;
      }
      router.replace("/");
      router.refresh();
    } catch {
      setError("Iva could not be reached. Check the internet connection and try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <ul className="grid gap-3 sm:grid-cols-2">
        {people.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => choose(p.id)}
              disabled={busy !== null}
              className="flex w-full flex-col items-start gap-1 rounded-xl border border-line bg-surface p-4 text-left hover:bg-raised disabled:opacity-60"
            >
              <span className="text-body text-primary">{p.name}</span>
              <span className="text-small text-secondary">
                {p.business} · {p.role}
              </span>
              <span className="text-caption text-tertiary">{p.places}</span>
            </button>
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="rounded-lg border border-line bg-surface p-3 text-small text-secondary">
          {error}
        </p>
      )}
    </div>
  );
}
