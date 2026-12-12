import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { IvaClient } from "./client";
import { createScriptedClient } from "./scripted";

/** IVA_MODEL=scripted, or `pnpm dev` with no ANTHROPIC_API_KEY and no IVA_MODEL (a fresh clone, no setup). */
export const isScripted = () =>
  process.env.IVA_MODEL === "scripted" ||
  (!process.env.IVA_MODEL && !process.env.ANTHROPIC_API_KEY && process.env.NODE_ENV === "development");

/** The scripted model (IVA_MODEL=scripted), Claude when there is a key, or null (run() sends the no-key notice). */
export function ivaClient(): IvaClient | null {
  if (isScripted()) return createScriptedClient({ delayMs: 40 });
  return process.env.ANTHROPIC_API_KEY ? new Anthropic() : null;
}
