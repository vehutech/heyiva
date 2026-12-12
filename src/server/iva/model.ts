import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { IvaClient } from "./client";
import { createScriptedClient } from "./scripted";

export const isScripted = () => process.env.IVA_MODEL === "scripted";

/** The scripted model (IVA_MODEL=scripted), Claude when there is a key, or null (run() sends the no-key notice). */
export function ivaClient(): IvaClient | null {
  if (isScripted()) return createScriptedClient({ delayMs: 40 });
  return process.env.ANTHROPIC_API_KEY ? new Anthropic() : null;
}
