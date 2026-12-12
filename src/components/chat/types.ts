import type { IvaEvent, Source } from "@/lib/events";

export type Turn = {
  id: number;
  question: string;
  answer: string;
  streaming: boolean;
  sources: Source[];
  refusals: string[];
  notice?: string;
  status?: Extract<IvaEvent, { type: "done" }>["status"];
};
