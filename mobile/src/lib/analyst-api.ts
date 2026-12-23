/**
 * One call to The Analyst (`gemini-chat`, D-080), made with a plain fetch so every step
 * reports what went wrong (D-090). A failed call is logged to `api_request_log`
 * (provider `mgp-app`, the person's own row) so it can be looked into without a screenshot.
 * A 429 is the 10 a minute burst limit (`busy`), the 50 a day cap (`daily`, body
 * { error: "Daily limit reached" }, resets at midnight Eastern; D-099), or the overall
 * daily ceiling for everyone together (`paused`, body { error: "Analyst paused for today" }; D-109).
 *
 * Speed (Dec 23): with `onUpdate`, the answer streams in as it's written (server-sent events:
 * delta, status, done, error; supabase/functions/gemini-chat/stream.ts) and `onUpdate` gets the
 * text so far. The finished answer is still the `done` event's, tidied by the server. A server
 * that answers with plain JSON is read the old way.
 */
import { fetch as streamFetch } from 'expo/fetch';

import { PUBLISHABLE_KEY, SUPABASE_URL, supabase } from '@/lib/supabase';

export type Source = { title: string; url: string };
export type AnalystReply =
  | { ok: true; content: string; sources: Source[] }
  | { ok: false; busy: boolean; daily: boolean; paused?: boolean; reason: string };

const TIMEOUT_MS = 120_000; // a web search answer can take a while

async function logFailure(userId: string | undefined, status: number | null, ms: number, reason: string) {
  if (!userId) return;
  await supabase.from('api_request_log').insert({
    user_id: userId, provider: 'mgp-app', endpoint: 'gemini-chat', status_code: status, duration_ms: ms, error_message: reason.slice(0, 300),
  }).then(() => undefined, () => undefined);
}

export type OutMsg = { role: 'user' | 'assistant'; content: string; images?: { mediaType: string; data: string }[] };

export type LiveUpdate = { text: string; searching: boolean };

/** Splits server-sent events out of text as it arrives */
export function sseEvents(state: { buf: string }, chunk: string): { event: string; data: string }[] {
  state.buf += chunk.replace(/\r\n/g, '\n');
  const out: { event: string; data: string }[] = [];
  let i: number;
  while ((i = state.buf.indexOf('\n\n')) !== -1) {
    const raw = state.buf.slice(0, i);
    state.buf = state.buf.slice(i + 2);
    let event = 'message';
    const data: string[] = [];
    for (const line of raw.split('\n')) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
    }
    if (data.length) out.push({ event, data: data.join('\n') });
  }
  return out;
}

export async function askAnalyst(messages: OutMsg[], onUpdate?: (u: LiveUpdate) => void): Promise<AnalystReply> {
  const started = Date.now();
  let status: number | null = null;
  let userId: string | undefined;
  const fail = async (reason: string, busy = false, daily = false): Promise<AnalystReply> => {
    await logFailure(userId, status, Date.now() - started, reason);
    return { ok: false, busy, daily, reason };
  };
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    userId = data.session?.user.id;
    if (!token) return fail('no session');
    // Guests (anonymous sessions) sign in first; the screen never sends for them
    if (data.session?.user.is_anonymous) return fail('guest session');
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    let raw = '';
    try {
      const headers = { Authorization: `Bearer ${token}`, apikey: PUBLISHABLE_KEY, 'Content-Type': 'application/json' };
      if (onUpdate) {
        const res = await streamFetch(`${SUPABASE_URL}/functions/v1/gemini-chat`, {
          method: 'POST',
          headers: { ...headers, Accept: 'text/event-stream' },
          body: JSON.stringify({ messages, stream: true }),
          signal: ctrl.signal,
        });
        status = res.status;
        if (res.ok && (res.headers.get('content-type') ?? '').includes('text/event-stream') && res.body) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          const state = { buf: '' };
          let text = '';
          let searching = false;
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            for (const ev of sseEvents(state, decoder.decode(value, { stream: true }))) {
              let data: { t?: unknown; s?: unknown; content?: unknown; sources?: unknown; status?: unknown; error?: unknown };
              try {
                data = JSON.parse(ev.data);
              } catch {
                continue;
              }
              if (ev.event === 'delta' && typeof data.t === 'string') {
                text += data.t;
                onUpdate({ text, searching });
              } else if (ev.event === 'status') {
                searching = data.s === 'searching';
                onUpdate({ text, searching });
              } else if (ev.event === 'error') {
                status = typeof data.status === 'number' ? data.status : 500;
                if (status === 429) return fail('rate limited', true);
                return fail(`stream error ${status}`);
              } else if (ev.event === 'done') {
                if (typeof data.content !== 'string' || !data.content.trim()) return fail('empty reply');
                const sources = Array.isArray(data.sources) ? (data.sources as Source[]).filter((s) => s && typeof s.url === 'string') : [];
                return { ok: true, content: data.content, sources };
              }
            }
          }
          return fail('stream ended early');
        }
        raw = await res.text();
      } else {
        const res = await fetch(`${SUPABASE_URL}/functions/v1/gemini-chat`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ messages }),
          signal: ctrl.signal,
        });
        status = res.status;
        raw = await res.text();
      }
    } finally {
      clearTimeout(timer);
    }
    if (status === 429) {
      let error = '';
      try {
        const body = JSON.parse(raw) as { error?: unknown };
        error = typeof body.error === 'string' ? body.error : '';
      } catch {
        // Not JSON: treat it as the burst limit
      }
      if (/paused/i.test(error)) {
        await logFailure(userId, status, Date.now() - started, 'paused for today');
        return { ok: false, busy: false, daily: false, paused: true, reason: 'paused for today' };
      }
      return /daily limit/i.test(error) ? fail('daily limit', false, true) : fail('rate limited', true);
    }
    if (status === null || status < 200 || status >= 300) return fail(`http ${status}`);
    let body: { content?: unknown; sources?: unknown };
    try {
      body = JSON.parse(raw);
    } catch {
      return fail(`unreadable reply (${raw.length} chars)`);
    }
    if (typeof body.content !== 'string' || !body.content.trim()) return fail('empty reply');
    const sources = Array.isArray(body.sources) ? (body.sources as Source[]).filter((s) => s && typeof s.url === 'string') : [];
    return { ok: true, content: body.content, sources };
  } catch (e) {
    const name = e instanceof Error ? e.name : 'Error';
    const msg = e instanceof Error ? e.message : String(e);
    return fail(name === 'AbortError' ? 'timed out' : `${name}: ${msg}`);
  }
}
