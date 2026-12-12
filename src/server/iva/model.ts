import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { IvaClient } from "./client";

/** Claude when there is a key, or null (run() then sends the no-key notice). IVA_MODEL=scripted is added in t17. */
export function ivaClient(): IvaClient | null {
  return process.env.ANTHROPIC_API_KEY ? new Anthropic() : null;
}
