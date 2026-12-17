const BACKEND_URL = "https://ritmoadmin.rezolv.app";

function backendHeaders(token?: string): Record<string, string> {
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) h['Authorization'] = `Bearer ${token}`;
  return h;
}

export const onRequestPost: PagesFunction = async ({ request }) => {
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

  let upstream: Response;
  try {
    upstream = await fetch(`${BACKEND_URL}/auth/login`, {
      method: 'POST',
      headers: backendHeaders(),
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

  const maxAge = 60 * 60 * 8;
  const cookie = `ritmo_token=${data.access_token}; HttpOnly; SameSite=Lax; Path=/; Secure; Max-Age=${maxAge}`;
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Set-Cookie': cookie,
    },
  });
};
