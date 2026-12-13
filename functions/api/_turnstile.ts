import { jsonResponse } from './_email';

export async function verifyTurnstile(request: Request, secret: string | undefined, token: unknown, action: string): Promise<Response | null> {
  if (!secret) return jsonResponse({ error: 'Security verification is temporarily unavailable.' }, 503);
  if (typeof token !== 'string' || !token || token.length > 2048) return jsonResponse({ error: 'Please complete the security verification.' }, 400);
  try {
    const body = new URLSearchParams({ secret, response: token });
    const ip = request.headers.get('CF-Connecting-IP');
    if (ip) body.set('remoteip', ip);
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
    if (!response.ok) return jsonResponse({ error: 'Security verification is temporarily unavailable.' }, 503);
    const result = await response.json() as { success?: boolean; hostname?: string; action?: string };
    if (!result.success || result.hostname !== new URL(request.url).hostname || result.action !== action) {
      return jsonResponse({ error: 'Security verification failed. Please try again.' }, 400);
    }
    return null;
  } catch {
    return jsonResponse({ error: 'Security verification is temporarily unavailable.' }, 503);
  }
}
