import type { IvaEvent } from "@/lib/events";

/** The NDJSON events of a /api/iva response, one per line. */
export async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<IvaEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) if (line.trim()) yield JSON.parse(line) as IvaEvent;
  }
  if (buffer.trim()) yield JSON.parse(buffer) as IvaEvent;
}
