import { type Env, getBackendUrl, missingBackendUrl, parseCookieToken, backendHeaders } from '../../../_lib/backend';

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

export const onRequest: PagesFunction<Env> = async ({ request, env, params }) => {
  const backendUrl = getBackendUrl(env);
  if (!backendUrl) return missingBackendUrl();

  const token = parseCookieToken(request.headers.get('Cookie'));
  if (!token) {
    return Response.json({ detail: 'Not authenticated' }, { status: 401 });
  }

  let meRes: Response;
  try {
    meRes = await fetch(`${backendUrl}/admin/me/access`, { headers: backendHeaders(token) });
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
  const headers = backendHeaders(token);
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

  if (upstream.status === 204) return new Response(null, { status: 204, headers: responseHeaders });

  return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
};
