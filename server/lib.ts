// Pure helpers for the BFF in index.ts (kept separate so they can be unit-tested).

// Only these backend areas are reachable through the proxy. Webhooks, /auth/register,
// /auth/users etc. are deliberately not exposed to the browser.
export const ALLOWED_PREFIXES = [
  'admin', 'airports', 'transport-config', 'iway', 'vendors', 'fleet', 'drivers',
  'partners', 'hotels', 'fleet_requests', 'journeys', 'auth/me',
  // Auto Planner + callback outbox are under admin/* which is already covered,
  // but kept explicit here for documentation clarity.
];

export const isAllowedPath = (p: string) =>
  !p.split('/').includes('..') && ALLOWED_PREFIXES.some((x) => p === x || p.startsWith(`${x}/`));

/** exp (seconds since epoch) from a JWT, without verifying it. */
export function jwtExpiry(token: string): number | null {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
    return typeof payload.exp === 'number' ? payload.exp : null;
  } catch {
    return null;
  }
}

export function parseCookie(header: string | undefined, name: string): string | undefined {
  for (const part of (header || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim());
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

export type UpstreamFailure = { status: number; detail: string; endSession: boolean };

/**
 * Decide how to surface a backend error that is about *credentials* rather than the
 * request itself. The backend uses 401 both for a bad/expired user JWT and for a wrong
 * API key, and 422 when the X-Api-Key header is missing. Only the first one means the
 * user's session is over; the others are a server misconfiguration and must not log the
 * user out (which is what made a bad EXTERNAL_API_KEY look like a broken login).
 */
export function classifyAuthFailure(status: number, body: unknown): UpstreamFailure | null {
  const detail = (body as any)?.detail;
  const text = typeof detail === 'string' ? detail : JSON.stringify(detail ?? '');

  // FastAPI's default 422 body is { detail: [{ loc: [...] }] }; this backend's own handler
  // (main.py) returns { detail: "Invalid request data.", errors: { "header.x-api-key": "..." } }.
  const errors = (body as any)?.errors;
  const missingKeyHeader =
    status === 422 &&
    ((Array.isArray(detail) && detail.some((d: any) => Array.isArray(d?.loc) && d.loc.includes('x-api-key'))) ||
      (errors && typeof errors === 'object' && Object.keys(errors).some((k) => /x-api-key/i.test(k))));
  if (missingKeyHeader) {
    return { status: 502, detail: 'The backend requires an API key. Set EXTERNAL_API_KEY in .env.local.', endSession: false };
  }
  if (status === 401 && /api[\s-]?key/i.test(text)) {
    return { status: 502, detail: 'The backend rejected the API key. Check EXTERNAL_API_KEY in .env.local.', endSession: false };
  }
  if (status === 401) return { status: 401, detail: typeof detail === 'string' ? detail : 'Not authenticated', endSession: true };
  return null;
}

// ── Per-user page access ────────────────────────────────────────
// A page key (route path without the slash) grants the API areas that page needs.
// `write: false` means read-only access (e.g. Priority Rules may list vendors for its dropdown,
// but may not create them). The same keys are validated by the backend (console_pages.py).
type Grant = { prefix: string; write?: boolean };

export const PAGE_GRANTS: Record<string, Grant[]> = {
  dashboard:            [{ prefix: 'admin/dashboard', write: false }, { prefix: 'admin/bookings', write: false }, { prefix: 'admin/source-systems', write: false }],
  bookings:             [{ prefix: 'admin/bookings', write: false }, { prefix: 'admin/source-systems', write: false }],
  analytics:            [{ prefix: 'admin/dashboard', write: false }],
  schedulers:           [{ prefix: 'iway/schedulers' }],
  priorities:           [{ prefix: 'admin/priority-rules' }, { prefix: 'admin/source-systems', write: false }, { prefix: 'vendors', write: false }],
  'source-systems':     [{ prefix: 'admin/source-systems' }],
  vendors:              [{ prefix: 'vendors' }],
  'transport-config':   [{ prefix: 'transport-config' }],
  airports:             [{ prefix: 'airports' }],
  fleet:                [{ prefix: 'fleet' }, { prefix: 'partners', write: false }],
  drivers:              [{ prefix: 'drivers' }, { prefix: 'partners', write: false }],
  partners:             [{ prefix: 'partners' }],
  hotels:               [{ prefix: 'hotels' }],
  'fleet-requests':     [{ prefix: 'fleet_requests' }, { prefix: 'partners', write: false }],
  journeys:             [{ prefix: 'journeys' }, { prefix: 'fleet_requests', write: false }, { prefix: 'fleet', write: false }, { prefix: 'drivers', write: false }],
  settings:             [{ prefix: 'admin/priority-rules', write: false }, { prefix: 'admin/vehicle-type-mappings', write: false }, { prefix: 'admin/source-systems', write: false }],
  // Auto Planner group
  'auto-vehicles':      [{ prefix: 'admin/auto-planner/vehicles' }, { prefix: 'admin/vehicle-type-mappings' }],
  'auto-cabin-rules':   [{ prefix: 'admin/auto-planner/cabin-rules' }, { prefix: 'admin/auto-planner/vehicles', write: false }, { prefix: 'admin/source-systems', write: false }],
  'auto-settings':      [{ prefix: 'admin/auto-planner/settings' }],
  // Operations
  'callback-outbox':    [{ prefix: 'admin/callback-outbox' }],
  // Audit log is admin-only in the UI (not in ALL_PAGES), but every page needs write
  // access to POST /admin/audit-log after mutations.
  'audit-log':          [{ prefix: 'admin/audit-log' }],
};

export type Access = { isAdmin: boolean; allowedPages: string[] | null; username?: string };

const under = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

/**
 * May this user call `method path` through the proxy?
 *  - the caller's own identity is always available;
 *  - user management is administrators only;
 *  - administrators and unrestricted legacy accounts (allowedPages === null) get the normal allow-list;
 *  - everyone else only gets what their pages grant.
 */
export function canCall(access: Access, method: string, path: string): boolean {
  if (!isAllowedPath(path)) return false;
  if (path === 'auth/me' || path === 'admin/me/access') return true;
  if (under(path, 'admin/audit-log') && method.toUpperCase() === 'POST') return true; // any logged-in user may write audit entries
  if (under(path, 'admin/users') || under(path, 'admin/pages')) return access.isAdmin;
  if (under(path, 'admin/audit-log')) return access.isAdmin; // only admins may read the full log
  if (access.isAdmin || access.allowedPages === null) return true;

  const readOnly = ['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase());
  return access.allowedPages.some((page) =>
    (PAGE_GRANTS[page] ?? []).some((g) => under(path, g.prefix) && (readOnly || g.write !== false))
  );
}
