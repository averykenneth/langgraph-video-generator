import { getWriter } from "@langchain/langgraph";
import type { StatusEvent } from "./state.js";

// Emit a status event from inside a node. Sent over the LangGraph "custom"
// stream channel; the CLI renderer in renderToConsole picks it up and prints
// a ChatGPT-style line. The event is also returned so the node can include
// it in its state update for the final summary.
export function emit(event: StatusEvent): StatusEvent {
  const writer = getWriter();
  writer?.(event);
  return event;
}

const NODE_GLYPH: Record<StatusEvent["level"], string> = {
  info: "◇",       // ◇
  thinking: "✨",   // ✨
  warn: "⚠",       // ⚠
};

function padNode(node: string): string {
  return node.padEnd(18, " ");
}

// Consume a LangGraph stream and print messages as they arrive. Handles both
// "custom" payloads (our status events) and "updates" events (logged as
// debug lines only when DEBUG_AGENT_UPDATES=1). The stream yields tuples of
// [mode, chunk] when multiple streamModes are requested.
export async function renderToConsole(
  stream: AsyncIterable<unknown>,
): Promise<StatusEvent[]> {
  const seen: StatusEvent[] = [];
  const debug = process.env.DEBUG_AGENT_UPDATES === "1";

  for await (const chunk of stream) {
    if (!Array.isArray(chunk) || chunk.length !== 2) continue;
    const [mode, payload] = chunk as [string, unknown];

    if (mode === "custom" && isStatusEvent(payload)) {
      const glyph = NODE_GLYPH[payload.level];
      process.stdout.write(
        `${glyph} ${padNode(payload.node)} ${payload.message}\n`,
      );
      seen.push(payload);
    } else if (mode === "updates" && debug) {
      process.stdout.write(`[agent:updates] ${JSON.stringify(payload).slice(0, 200)}\n`);
    }
  }
  return seen;
}

function isStatusEvent(x: unknown): x is StatusEvent {
  return (
    typeof x === "object" &&
    x !== null &&
    typeof (x as StatusEvent).node === "string" &&
    typeof (x as StatusEvent).message === "string" &&
    typeof (x as StatusEvent).level === "string"
  );
}
