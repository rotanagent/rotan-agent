import { config } from '../config.js';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** `target` = provider + satu key dari pool-nya (lihat withFallback). */
async function request(target, body, signal) {
  const res = await fetch(`${target.baseURL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${target.key.value}`,
      ...(target.name === 'openrouter' && { 'X-Title': config.appName }),
    },
    body: JSON.stringify(body),
    signal,
  });
  target.pool.report(target.key, res.ok ? 200 : res.status);
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    // Detail error hanya ke log server — bisa berisi potongan API key, jangan dikirim ke pengunjung
    throw new HttpError(res.status, `${target.name} key …${target.key.value.slice(-4)} → ${res.status}: ${text.slice(0, 200)}`);
  }
  return res;
}

const KEY_LEVEL_ERRORS = new Set([401, 403, 429]);

/**
 * Fallback 2 tingkat: untuk tiap provider, coba key-nya bergiliran (limit/ditolak → key berikutnya);
 * error lain (model tidak ada, server down) → langsung pindah provider berikutnya.
 */
async function withFallback(fn) {
  const candidates = config.providers;
  if (!candidates.length) {
    throw new HttpError(503, 'No AI provider is configured yet (set at least GROQ_API_KEY in .env).');
  }
  let limited = false;
  for (const provider of candidates) {
    for (const key of provider.pool.order()) {
      try {
        return await fn({ ...provider, key });
      } catch (err) {
        if (err.name === 'AbortError') throw err;
        console.warn(`[llm] ${err.message}`);
        if (err.status === 429) limited = true;
        if (!KEY_LEVEL_ERRORS.has(err.status)) break; // masalah provider, bukan key → provider berikutnya
      }
    }
  }
  throw new HttpError(limited ? 429 : 502, limited
    ? 'All free AI quotas are busy right now. Please try again in a moment.'
    : 'The AI service is unavailable right now. Please try again in a moment.');
}

/** Reasoning models (gpt-oss) accept a thinking budget: low = fast, high = most careful. Others ignore it. */
const reasoningParam = (model, effort) => (effort && /gpt-oss/i.test(model) ? { reasoning_effort: effort } : {});

/** Panggilan non-streaming. Mengembalikan { message, provider, model }. */
export function chatOnce({ messages, tools, temperature = 0.7, maxTokens, reasoning, signal }) {
  return withFallback(async (provider) => {
    const model = provider.model;
    const res = await request(
      provider,
      {
        model,
        messages,
        temperature,
        ...(maxTokens && { max_tokens: maxTokens }),
        ...(tools?.length && { tools, tool_choice: 'auto' }),
        ...reasoningParam(model, reasoning),
      },
      signal,
    );
    const json = await res.json();
    return { message: json.choices?.[0]?.message ?? { content: '' }, provider: provider.name, model };
  });
}

/**
 * Streaming. Fallback hanya terjadi sebelum stream dimulai.
 * Yield event: {type:'meta'} | {type:'delta', content} | {type:'tool_calls', calls}
 */
export async function* chatStream({ messages, tools, temperature = 0.7, reasoning, signal }) {
  const { res, provider, model } = await withFallback(async (p) => {
    const model = p.model;
    const res = await request(
      p,
      {
        model,
        messages,
        temperature,
        stream: true,
        ...(tools?.length && { tools, tool_choice: 'auto' }),
        ...reasoningParam(model, reasoning),
      },
      signal,
    );
    return { res, provider: p.name, model };
  });

  yield { type: 'meta', provider, model };

  const calls = [];
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  outer: while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') break outer;
      let json;
      try {
        json = JSON.parse(data);
      } catch {
        continue;
      }
      if (json.error) {
        console.error(`[llm] ${provider} stream error:`, json.error.message || json.error);
        throw new HttpError(502, 'The answer was cut off. Please try again.');
      }
      const delta = json.choices?.[0]?.delta;
      if (!delta) continue;
      if (delta.content) yield { type: 'delta', content: delta.content };
      for (const tc of delta.tool_calls ?? []) {
        const i = tc.index ?? (tc.id ? calls.length : Math.max(calls.length - 1, 0));
        calls[i] ??= { id: tc.id || `call_${i}_${Date.now()}`, type: 'function', function: { name: '', arguments: '' } };
        if (tc.id) calls[i].id = tc.id;
        if (tc.function?.name) calls[i].function.name += tc.function.name;
        if (tc.function?.arguments) calls[i].function.arguments += tc.function.arguments;
      }
    }
  }

  const finished = calls.filter(Boolean);
  if (finished.length) yield { type: 'tool_calls', calls: finished };
}
