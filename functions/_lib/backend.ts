export interface Env {
  BACKEND_URL: string;
}

export function getBackendUrl(env: Env): string | null {
  const url = (env.BACKEND_URL || '').replace(/\/$/, '');
  return url || null;
}

export function missingBackendUrl(): Response {
  return Response.json({ detail: 'BACKEND_URL not configured' }, { status: 500 });
}

export function parseCookieToken(cookieHeader: string | null): string | undefined {
  if (!cookieHeader) return undefined;
  const match = cookieHeader.match(/(?:^|;\s*)ritmo_token=([^;]+)/);
  return match?.[1];
}

export function backendHeaders(token?: string): Record<string, string> {
  const h: Record<string, string> = {};
  if (token) h['Authorization'] = `Bearer ${token}`;
  return h;
}
