const QUESTIONS = [
  "How much did we sell today?",
  "Which branch sold the most this month?",
  "What is running low?",
  "Who owes us money?",
  "Compare this month's expenses with last month",
  "How much money dey for bank?",
];

/** Example questions (feature 02). A one-branch business does not get the branch question. */
export function Examples({ onAsk, oneBranch, disabled }: { onAsk: (q: string) => void; oneBranch: boolean; disabled: boolean }) {
  return (
    <ul className="materialize mt-4 flex max-w-2xl flex-wrap justify-center gap-2">
      {QUESTIONS.filter((q) => !(oneBranch && q.includes("branch"))).map((q) => (
        <li key={q}>
          <button
            type="button"
            onClick={() => onAsk(q)}
            disabled={disabled}
            className="h-control-sm rounded-full border border-line/60 bg-raised/60 px-4 text-small text-secondary backdrop-blur transition-colors duration-300 hover:border-line hover:text-primary disabled:opacity-60"
          >
            {q}
          </button>
        </li>
      ))}
    </ul>
  );
}
