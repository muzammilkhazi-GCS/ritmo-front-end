interface Env {
  BACKEND_URL: string;
  EXTERNAL_API_KEY: string;
  API_KEY: string;
}

function backendHeaders(env: Env, token?: string): Record<string, string> {
  const h: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (env.EXTERNAL_API_KEY) h['X-Api-Key'] = env.EXTERNAL_API_KEY;
  if (env.API_KEY) h['API-Key'] = env.API_KEY;
  if (token) h['Authorization'] = `Bearer ${token}`;
  return h;
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  let body: any;
  try {
    body = await request.json();
  } catch {
    return Response.json({ detail: 'Invalid request body' }, { status: 422 });
  }

  const { username, password } = body ?? {};
  if (!username || !password) {
    return Response.json({ detail: 'Username and password are required' }, { status: 422 });
  }

  // const backendUrl = (env.BACKEND_URL || '').replace(/\/$/, '');
  const backendUrl = "https://ritmoadmin.fl8.in";


  let upstream: Response;
  try {
    upstream = await fetch(`${backendUrl}/auth/login`, {
      method: 'POST',
      headers: backendHeaders(env),
      body: JSON.stringify({ username, password }),
    });
  } catch {
    return Response.json({ detail: 'Backend is unreachable' }, { status: 502 });
  }

  const data: any = await upstream.json().catch(() => ({}));
  if (!upstream.ok || !data.access_token) {
    const status = upstream.status === 401 ? 401 : upstream.ok ? 502 : upstream.status;
    return Response.json(
      { detail: typeof data.detail === 'string' ? data.detail : 'Login failed' },
      { status }
    );
  }

  const maxAge = 60 * 60 * 8; // 8 hours
  const cookie = `ritmo_token=${data.access_token}; HttpOnly; SameSite=Lax; Path=/; Secure; Max-Age=${maxAge}`;
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Set-Cookie': cookie,
    },
  });
};
