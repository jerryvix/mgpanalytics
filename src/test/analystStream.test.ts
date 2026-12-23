import { describe, expect, it } from "vitest";
import { readReply, ReplyAssembler, SseParser, sseLine } from "../../supabase/functions/gemini-chat/stream";

// A streamed reply the way the model sends it: a line of answer text, a web search, its result,
// more text with a citation, then the end
const EVENTS = [
  { type: "message_start", message: { usage: { input_tokens: 4100, cache_read_input_tokens: 3300 } } },
  { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
  { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "The Bills are 8-2 ATS " } },
  { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "this season" } },
  { type: "content_block_stop", index: 0 },
  { type: "content_block_start", index: 1, content_block: { type: "server_tool_use", id: "srv_1", name: "web_search", input: {} } },
  { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: '{"query":"Bills inj' } },
  { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: 'ury report"}' } },
  { type: "content_block_stop", index: 1 },
  { type: "content_block_start", index: 2, content_block: { type: "web_search_tool_result", tool_use_id: "srv_1", content: [{ type: "web_search_result", url: "https://example.com/a", title: "A" }] } },
  { type: "content_block_stop", index: 2 },
  { type: "content_block_start", index: 3, content_block: { type: "text", text: "" } },
  { type: "content_block_delta", index: 3, delta: { type: "text_delta", text: "\n\n- Out: one starter¹" } },
  { type: "content_block_delta", index: 3, delta: { type: "citations_delta", citation: { type: "web_search_result_location", url: "https://example.com/a", title: "Injury Report" } } },
  { type: "content_block_stop", index: 3 },
  { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 120 } },
  { type: "message_stop" },
];

const wire = EVENTS.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join("");

function run(chunks: string[]) {
  const parser = new SseParser();
  const assembler = new ReplyAssembler();
  let streamed = "";
  for (const c of chunks) {
    for (const ev of parser.push(c)) streamed += assembler.apply(JSON.parse(ev.data));
  }
  return { streamed, reply: assembler.reply() };
}

describe("streamed Analyst answers", () => {
  it("rebuilds the same reply however the bytes are split", () => {
    const whole = run([wire]);
    for (const size of [1, 7, 64, 333]) {
      const parts: string[] = [];
      for (let i = 0; i < wire.length; i += size) parts.push(wire.slice(i, i + size));
      const split = run(parts);
      expect(split.streamed).toBe(whole.streamed);
      expect(split.reply).toEqual(whole.reply);
    }
  });

  it("passes on every bit of answer text, in order, as it arrives", () => {
    const { streamed, reply } = run([wire]);
    expect(streamed).toBe("The Bills are 8-2 ATS this season\n\n- Out: one starter¹");
    expect(readReply(reply.content).text).toBe(streamed);
  });

  it("keeps the search, its input and the sources for the finished answer", () => {
    const { reply } = run([wire]);
    expect(reply.stop_reason).toBe("end_turn");
    expect(reply.usage).toMatchObject({ input_tokens: 4100, cache_read_input_tokens: 3300, output_tokens: 120 });
    expect(reply.content[1]).toMatchObject({ type: "server_tool_use", input: { query: "Bills injury report" } });
    const read = readReply(reply.content);
    expect(read.searches).toBe(1);
    expect(read.sources).toEqual([{ title: "Injury Report", url: "https://example.com/a" }]);
  });

  it("reads a plain reply's blocks the same way", () => {
    const plain = [
      { type: "text", text: "Answer" },
      { type: "server_tool_use", name: "web_search", input: { query: "x" } },
      { type: "text", text: " more", citations: [{ type: "c", url: "https://b.example", title: "" }, { type: "c", url: "https://b.example", title: "dup" }] },
    ];
    expect(readReply(plain)).toEqual({ text: "Answer more", searches: 1, sources: [{ title: "https://b.example", url: "https://b.example" }] });
  });

  it("notes a paused turn so it can be sent back, and stream errors", () => {
    const a = new ReplyAssembler();
    a.apply({ type: "message_delta", delta: { stop_reason: "pause_turn" } });
    expect(a.reply().stop_reason).toBe("pause_turn");
    a.apply({ type: "error", error: { type: "overloaded_error", message: "Overloaded" } });
    expect(a.error).toBe("Overloaded");
  });

  it("writes events the app can read back", () => {
    const line = sseLine("delta", { t: "Hi\nthere" });
    const [ev] = new SseParser().push(line);
    expect(ev.event).toBe("delta");
    expect(JSON.parse(ev.data)).toEqual({ t: "Hi\nthere" });
  });
});
