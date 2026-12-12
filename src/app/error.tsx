"use client";

// Shown when a page cannot be built, most often because the records could not be read.
export default function PageError({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-4 p-4 text-center">
      <h1 className="font-display text-title">Iva could not open your records just now.</h1>
      <p className="text-small text-secondary">Try again in a minute. Nothing in your records was changed.</p>
      <button
        type="button"
        onClick={reset}
        className="h-control-md rounded-full bg-brand px-6 text-small text-on-brand hover:bg-brand-hover"
      >
        Try again
      </button>
    </main>
  );
}
