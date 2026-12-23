// Streaming answers (overnight speed work, Dec 23). Pure: no Deno or Supabase imports, so
// src/test/analystStream.test.ts pins it.
//
// The model's reply streams in as server-sent events. `SseParser` splits the bytes into events,
// `ReplyAssembler` rebuilds the reply's content blocks from them (text, citations, the web
// searches) so the finished reply reads exactly like a non-streamed one: same text, same sources,
// and a paused turn can be sent back to finish.

export type SseEvent = { event: string; data: string };

/** Splits a server-sent event stream into events; feed it text as it arrives */
export class SseParser {
  private buf = "";
  push(text: string): SseEvent[] {
    this.buf += text.replace(/\r\n/g, "\n");
    const out: SseEvent[] = [];
    let i: number;
    while ((i = this.buf.indexOf("\n\n")) !== -1) {
      const raw = this.buf.slice(0, i);
      this.buf = this.buf.slice(i + 2);
      let event = "message";
      const data: string[] = [];
      for (const line of raw.split("\n")) {
        if (line.startsWith(":")) continue;
        const colon = line.indexOf(":");
        const field = colon === -1 ? line : line.slice(0, colon);
        const value = colon === -1 ? "" : line.slice(colon + 1).replace(/^ /, "");
        if (field === "event") event = value;
        else if (field === "data") data.push(value);
      }
      if (data.length) out.push({ event, data: data.join("\n") });
    }
    return out;
  }
}

type Citation = { type: string; url?: string; title?: string; [k: string]: unknown };
export type Block = {
  type: string;
  text?: string;
  name?: string;
  input?: unknown;
  citations?: Citation[];
  [k: string]: unknown;
};

/** What a finished (or paused) model turn came back with */
export type Reply = {
  content: Block[];
  stop_reason: string | null;
  usage: { input_tokens?: number; output_tokens?: number; [k: string]: unknown };
};

/**
 * Rebuilds a streamed reply. `apply` takes each parsed event's JSON and returns the text it added
 * to the answer (for passing straight to the app), or "" when it added none.
 */
export class ReplyAssembler {
  private blocks: Block[] = [];
  private json: string[] = [];
  stopReason: string | null = null;
  usage: Reply["usage"] = {};
  error: string | null = null;

  apply(ev: Record<string, unknown>): string {
    switch (ev.type) {
      case "message_start": {
        const msg = ev.message as { usage?: Reply["usage"] } | undefined;
        if (msg?.usage) this.usage = { ...msg.usage };
        return "";
      }
      case "content_block_start": {
        const i = ev.index as number;
        const block = { ...(ev.content_block as Block) };
        // A tool call's input streams in as JSON text; it starts empty
        if (block.type === "server_tool_use" || block.type === "tool_use") this.json[i] = "";
        if (block.type === "text") {
          block.text = block.text ?? "";
          if (block.citations) block.citations = [...block.citations];
        }
        this.blocks[i] = block;
        return block.type === "text" ? block.text ?? "" : "";
      }
      case "content_block_delta": {
        const i = ev.index as number;
        const d = ev.delta as { type: string; text?: string; partial_json?: string; citation?: Citation; thinking?: string; signature?: string };
        const block = this.blocks[i];
        if (!block) return "";
        if (d.type === "text_delta" && typeof d.text === "string") {
          block.text = (block.text ?? "") + d.text;
          return d.text;
        }
        if (d.type === "input_json_delta" && typeof d.partial_json === "string") {
          this.json[i] = (this.json[i] ?? "") + d.partial_json;
          return "";
        }
        if (d.type === "citations_delta" && d.citation) {
          block.citations = [...(block.citations ?? []), d.citation];
          return "";
        }
        if (d.type === "thinking_delta" && typeof d.thinking === "string") {
          block.thinking = String(block.thinking ?? "") + d.thinking;
          return "";
        }
        if (d.type === "signature_delta" && typeof d.signature === "string") {
          block.signature = d.signature;
          return "";
        }
        return "";
      }
      case "content_block_stop": {
        const i = ev.index as number;
        const block = this.blocks[i];
        if (block && this.json[i] !== undefined) {
          try {
            block.input = this.json[i] ? JSON.parse(this.json[i]) : {};
          } catch {
            block.input = {};
          }
        }
        return "";
      }
      case "message_delta": {
        const d = ev.delta as { stop_reason?: string | null } | undefined;
        if (d && "stop_reason" in d) this.stopReason = d.stop_reason ?? null;
        const u = ev.usage as Reply["usage"] | undefined;
        if (u) this.usage = { ...this.usage, ...u };
        return "";
      }
      case "error": {
        const e = ev.error as { message?: string; type?: string } | undefined;
        this.error = e?.message ?? e?.type ?? "stream error";
        return "";
      }
      default:
        return "";
    }
  }

  reply(): Reply {
    return { content: this.blocks.filter(Boolean), stop_reason: this.stopReason, usage: this.usage };
  }
}

/** The answer's text and its web sources, the same way for a streamed or a plain reply */
export function readReply(content: Block[]): { text: string; sources: { title: string; url: string }[]; searches: number } {
  const sources: { title: string; url: string }[] = [];
  let searches = 0;
  let text = "";
  for (const block of content) {
    if (block.type === "server_tool_use" && block.name === "web_search") searches++;
    if (block.type === "text") {
      text += block.text ?? "";
      for (const c of block.citations ?? []) {
        if (c.url && !sources.some((s) => s.url === c.url)) sources.push({ title: c.title || c.url, url: c.url });
      }
    }
  }
  return { text, sources, searches };
}

/** One event to the app: `delta` (answer text so far grows by `t`), `status`, `done` or `error` */
export function sseLine(event: "delta" | "status" | "done" | "error", data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}
