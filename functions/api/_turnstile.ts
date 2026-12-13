import { jsonResponse } from './_email';

export async function verifyTurnstile(request: Request, secret: string | undefined, token: unknown, action: string): Promise<Response | null> {
  if (!secret) return jsonResponse({ error: 'Security verification is temporarily unavailable.' }, 503);
  if (typeof token !== 'string' || !token || token.length > 2048) return jsonResponse({ error: 'Please complete the security verification.' }, 400);
  try {
    const body = new URLSearchParams({ secret, response: token });
    const ip = request.headers.get('CF-Connecting-IP');
    if (ip) body.set('remoteip', ip);
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body, signal: AbortSignal.timeout(10000) });
    if (!response.ok) return jsonResponse({ error: 'Security verification is temporarily unavailable.' }, 503);
    const result = await response.json() as { success?: boolean; hostname?: string; action?: string };
    if (result.success !== true || result.hostname !== new URL(request.url).hostname || result.action !== action) {
      return jsonResponse({ error: 'Security verification failed. Please try again.' }, 400);
    }
    return null;
  } catch {
    return jsonResponse({ error: 'Security verification is temporarily unavailable.' }, 503);
  }
}

/** Preview submissions are intentionally simulated, never emailed. Production hostnames are excluded. */
export function isPreview(request: Request): boolean {
  return /^[a-z0-9-]+\.littlewondersfinal\.pages\.dev$/.test(new URL(request.url).hostname);
}

export function isEmail(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

const MAX_JSON_BYTES = 128 * 1024;
export async function readFormJson(request: Request): Promise<Record<string, unknown> | Response> {
  if (!(request.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) {
    return jsonResponse({ error: 'Invalid submission format.' }, 415);
  }
  if (Number(request.headers.get('content-length') || 0) > MAX_JSON_BYTES) {
    return jsonResponse({ error: 'Submission is too large.' }, 413);
  }
  try {
    const reader = request.body?.getReader();
    if (!reader) return jsonResponse({ error: 'Invalid submission.' }, 400);
    const decoder = new TextDecoder();
    let raw = '', size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_JSON_BYTES) {
        await reader.cancel();
        return jsonResponse({ error: 'Submission is too large.' }, 413);
      }
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).length > 250 ||
        Object.entries(data).some(([key, v]) => key.length > 120 ||
          !(typeof v === 'string' && v.length <= 12000 ||
            Array.isArray(v) && v.length <= 100 && v.every(x => typeof x === 'string' && x.length <= 12000)))) {
      return jsonResponse({ error: 'Invalid submission data.' }, 400);
    }
    return data;
  } catch {
    return jsonResponse({ error: 'Invalid submission.' }, 400);
  }
}
