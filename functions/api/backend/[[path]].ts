interface Env {
  BACKEND_URL: string;
  EXTERNAL_API_KEY: string;
  API_KEY: string;
}

function parseCookieToken(cookieHeader: string | null): string | undefined {
  if (!cookieHeader) return undefined;
  const match = cookieHeader.match(/(?:^|;\s*)ritmo_token=([^;]+)/);
  return match?.[1];
}

function backendHeaders(env: Env, token?: string): Record<string, string> {
  const h: Record<string, string> = {};
  if (env.EXTERNAL_API_KEY) h['X-Api-Key'] = env.EXTERNAL_API_KEY;
  if (env.API_KEY) h['API-Key'] = env.API_KEY;
  if (token) h['Authorization'] = `Bearer ${token}`;
  return h;
}

const ALLOWED_PREFIXES = [
  'admin/',
  'vendors',
  'airports',
  'transport-config',
  'ritmo/',
  'fleet/',
  'drivers/',
  'partners/',
  'hotels/',
  'fleet_requests/',
  'journeys/',
  'iway/',
];

function isAllowedPath(p: string): boolean {
  return ALLOWED_PREFIXES.some((prefix) => p === prefix.replace(/\/$/, '') || p.startsWith(prefix));
}

export const onRequestAll: PagesFunction<Env> = async ({ request, env, params }) => {
  const token = parseCookieToken(request.headers.get('Cookie'));
  if (!token) {
    return Response.json({ detail: 'Not authenticated' }, { status: 401 });
  }

  const backendUrl = (env.BACKEND_URL || '').replace(/\/$/, '');

  // Verify session
  let meRes: Response;
  try {
    meRes = await fetch(`${backendUrl}/admin/me/access`, {
      headers: backendHeaders(env, token),
    });
  } catch {
    return Response.json({ detail: 'Backend is unreachable' }, { status: 502 });
  }

  if (meRes.status === 401 || meRes.status === 403) {
    return new Response(JSON.stringify({ detail: 'Not authenticated' }), {
      status: 401,
      headers: {
        'Content-Type': 'application/json',
        'Set-Cookie': 'ritmo_token=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0',
      },
    });
  }
  if (!meRes.ok) {
    return Response.json({ detail: 'Backend is unreachable' }, { status: 502 });
  }

  const pathSegments = params.path as string[];
  const backendPath = Array.isArray(pathSegments) ? pathSegments.join('/') : String(pathSegments);

  if (!isAllowedPath(backendPath)) {
    return Response.json({ detail: 'Not found' }, { status: 404 });
  }

  const url = new URL(request.url);
  const targetUrl = `${backendUrl}/${backendPath}${url.search}`;

  const headers = backendHeaders(env, token);
  const contentType = request.headers.get('Content-Type');
  if (contentType) headers['Content-Type'] = contentType;

  const hasBody = !['GET', 'HEAD'].includes(request.method);

  let upstream: Response;
  try {
    upstream = await fetch(targetUrl, {
      method: request.method,
      headers,
      body: hasBody ? request.body : undefined,
    });
  } catch {
    return Response.json({ detail: 'Backend is unreachable' }, { status: 502 });
  }

  const responseHeaders = new Headers();
  const upstreamContentType = upstream.headers.get('Content-Type');
  if (upstreamContentType) responseHeaders.set('Content-Type', upstreamContentType);
  const disposition = upstream.headers.get('Content-Disposition');
  if (disposition) responseHeaders.set('Content-Disposition', disposition);

  if (upstream.status === 204) {
    return new Response(null, { status: 204, headers: responseHeaders });
  }

  return new Response(upstream.body, {
    status: upstream.status,
    headers: responseHeaders,
  });
};
