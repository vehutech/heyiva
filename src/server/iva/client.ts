import "server-only";
import type Anthropic from "@anthropic-ai/sdk";

// SDK 0.133.0 exports no named params type for beta.messages.stream.
export type StreamParams = Parameters<Anthropic["beta"]["messages"]["stream"]>[0];

export type StepMessage = {
  content: Anthropic.Beta.BetaContentBlock[];
  stop_reason: string | null;
  usage: { input_tokens: number; output_tokens: number };
};

/** The one method the loop uses. The real Anthropic client and the scripted client both satisfy it. */
export type IvaClient = {
  beta: {
    messages: {
      stream(
        params: StreamParams,
        options?: { signal?: AbortSignal },
      ): { on(event: "text", listener: (delta: string) => void): unknown; finalMessage(): Promise<StepMessage> };
    };
  };
};
