// Where an Analyst answer's time goes (overnight speed work, Dec 23). Each answer saves one row
// to api_request_log (provider "analyst-timing", endpoint "gemini-chat"): duration_ms is the
// whole answer and error_message holds the parts as JSON, in milliseconds from the start:
//   auth (signed in), limits (daily counts), data (MGP data ready), first (first answer text
//   sent, streamed answers only), model (model done), total; plus searches, model_calls,
//   stream, effort, system_chars and the token counts.

export class Timings {
  private start = performance.now();
  readonly marks: Record<string, number> = {};
  /** Milliseconds since the request started, saved under `name` the first time only */
  mark(name: string): number {
    const ms = Math.round(performance.now() - this.start);
    if (!(name in this.marks)) this.marks[name] = ms;
    return ms;
  }
}
