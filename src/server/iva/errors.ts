import "server-only";
import Anthropic from "@anthropic-ai/sdk";

// The notice sentences of specs/features/02-conversation.md, word for word.
export const NOTICES = {
  noKey: "Iva is not connected yet: the server has no ANTHROPIC_API_KEY. Add it and restart.",
  auth: "Iva could not sign in to Claude. Check the ANTHROPIC_API_KEY.",
  rateLimit: "Iva is busy right now. Try again in a minute.",
  connection: "Iva could not be reached. Check the internet connection and try again.",
  api: "Iva could not answer just now. Try again in a minute. Nothing in your records was changed.",
  refused: "Iva cannot answer that question. Try asking about your sales, stock, money or who owes you.",
  cutOff: "The answer was too long and was cut off. Ask a narrower question, for example one branch or one month.",
  tooManySteps: "Iva needed too many steps for that question. Ask it in smaller parts.",
  other: "Iva could not answer just now because of a problem reading your records. Try again.",
} as const;

/** The sentence for an error thrown while talking to Claude. Subclasses are checked before APIError. */
export function errorNotice(error: unknown): string {
  if (error instanceof Anthropic.AuthenticationError) return NOTICES.auth;
  if (error instanceof Anthropic.RateLimitError) return NOTICES.rateLimit;
  if (error instanceof Anthropic.APIConnectionError) return NOTICES.connection;
  if (error instanceof Anthropic.APIError) return NOTICES.api;
  return NOTICES.other;
}
