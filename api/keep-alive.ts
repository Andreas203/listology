// Vercel Function: GET /api/keep-alive
//
// Supabase pauses free-tier projects after ~7 days without activity. A daily
// Vercel cron (see vercel.json) calls this endpoint, which calls the
// `public.ping()` RPC so the database registers activity.
//
// Uses the Web-standard handler signature Vercel supports for non-Next.js
// projects (named HTTP-method export taking a `Request`). No dependencies and
// no @types/node needed: env vars are read via globalThis.

type Env = Record<string, string | undefined>;

const env: Env =
  (globalThis as unknown as { process?: { env?: Env } }).process?.env ?? {};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

// Constant-time string comparison (avoids leaking the secret via timing).
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function GET(request: Request): Promise<Response> {
  // If CRON_SECRET is set, Vercel cron sends `Authorization: Bearer <CRON_SECRET>`.
  const cronSecret = env.CRON_SECRET?.trim();
  if (cronSecret) {
    const auth = request.headers.get('authorization') ?? '';
    if (!safeEqual(auth, `Bearer ${cronSecret}`)) {
      return json({ ok: false, error: 'Unauthorized' }, 401);
    }
  }

  const url = (env.VITE_SUPABASE_URL ?? env.SUPABASE_URL)?.trim().replace(/\/+$/, '');
  const key = (env.VITE_SUPABASE_ANON_KEY ?? env.SUPABASE_ANON_KEY)?.trim();
  if (!url || !key) {
    return json(
      { ok: false, error: 'VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY not set in Vercel env' },
      500,
    );
  }

  // New publishable keys (sb_publishable_...) are not JWTs and belong only in
  // the `apikey` header. Legacy anon keys are JWTs (start with "eyJ") and are
  // also sent as a Bearer token, as supabase-js does.
  const headers: Record<string, string> = {
    apikey: key,
    'content-type': 'application/json',
  };
  if (key.startsWith('eyJ')) headers.authorization = `Bearer ${key}`;

  try {
    // POST works for any function volatility (GET only works for STABLE/IMMUTABLE).
    const res = await fetch(`${url}/rest/v1/rpc/ping`, {
      method: 'POST',
      headers,
      body: '{}',
      signal: AbortSignal.timeout(15_000),
    });
    const text = await res.text();
    if (!res.ok) {
      return json(
        { ok: false, error: `Supabase responded ${res.status}: ${text.slice(0, 500)}` },
        500,
      );
    }
    let at: unknown = text;
    try {
      at = JSON.parse(text);
    } catch {
      // keep raw text
    }
    return json({ ok: true, at });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return json({ ok: false, error: `Request to Supabase failed: ${message}` }, 500);
  }
}
