import { describe, expect, it } from 'vitest';
import { classifyAuthFailure, isAllowedPath, jwtExpiry, parseCookie } from './lib';

describe('isAllowedPath', () => {
  it.each(['admin/bookings', 'vendors', 'fleet/12', 'auth/me', 'iway/schedulers/status', 'fleet_requests'])('allows %s', (p) => {
    expect(isAllowedPath(p)).toBe(true);
  });

  it.each(['auth/users', 'auth/register', 'ritmo/dispatch', 'ritmo/cm/webhook', 'fleetx', 'admin/../auth/users', '', 'authme'])(
    'blocks %s',
    (p) => {
      expect(isAllowedPath(p)).toBe(false);
    }
  );
});

describe('jwtExpiry', () => {
  const token = (payload: object) => `h.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.s`;

  it('reads exp', () => expect(jwtExpiry(token({ exp: 1792408693 }))).toBe(1792408693));
  it('returns null without exp', () => expect(jwtExpiry(token({ sub: 'a' }))).toBeNull());
  it('returns null for garbage', () => expect(jwtExpiry('not-a-jwt')).toBeNull());
});

describe('parseCookie', () => {
  it('finds a cookie among several', () => {
    expect(parseCookie('a=1; ritmo_token=abc.def; b=2', 'ritmo_token')).toBe('abc.def');
  });
  it('does not match a name suffix', () => expect(parseCookie('x_ritmo_token=1', 'ritmo_token')).toBeUndefined());
  it('handles a missing header', () => expect(parseCookie(undefined, 'ritmo_token')).toBeUndefined());
  it('survives malformed encoding', () => expect(parseCookie('ritmo_token=%E0%A4%A', 'ritmo_token')).toBeUndefined());
});

describe('classifyAuthFailure', () => {
  it('ends the session on an expired/invalid user token', () => {
    expect(classifyAuthFailure(401, { detail: 'Invalid token' })).toMatchObject({ status: 401, endSession: true });
  });

  it('does NOT end the session when the API key is wrong', () => {
    const r = classifyAuthFailure(401, { detail: 'Invalid API key' });
    expect(r).toMatchObject({ status: 502, endSession: false });
    expect(r?.detail).toMatch(/EXTERNAL_API_KEY/);
  });

  it('explains a missing X-Api-Key header instead of a bare 422', () => {
    const body = { detail: [{ type: 'missing', loc: ['header', 'x-api-key'], msg: 'Field required' }] };
    expect(classifyAuthFailure(422, body)).toMatchObject({ status: 502, endSession: false });
  });

  it("recognises this backend's own 422 shape for a missing key", () => {
    const body = { detail: 'Invalid request data.', errors: { 'header.x-api-key': 'This field is required.' } };
    expect(classifyAuthFailure(422, body)).toMatchObject({ status: 502, endSession: false });
  });

  it("leaves the backend's own 422 for other fields alone", () => {
    expect(classifyAuthFailure(422, { detail: 'Invalid request data.', errors: { 'body.name': 'required' } })).toBeNull();
  });

  it('leaves ordinary validation errors alone', () => {
    const body = { detail: [{ type: 'missing', loc: ['body', 'name'], msg: 'Field required' }] };
    expect(classifyAuthFailure(422, body)).toBeNull();
  });

  it('ignores non-credential statuses', () => {
    expect(classifyAuthFailure(404, { detail: 'Not found' })).toBeNull();
    expect(classifyAuthFailure(500, null)).toBeNull();
  });
});

import { canCall, PAGE_GRANTS } from './lib';

describe('canCall (per-user page access)', () => {
  const admin = { isAdmin: true, allowedPages: null };
  const legacy = { isAdmin: false, allowedPages: null };
  const ops = (pages: string[]) => ({ isAdmin: false, allowedPages: pages });

  it('lets everyone read their own identity', () => {
    expect(canCall(ops([]), 'GET', 'admin/me/access')).toBe(true);
    expect(canCall(ops([]), 'GET', 'auth/me')).toBe(true);
  });

  it('keeps user management administrator-only', () => {
    expect(canCall(admin, 'POST', 'admin/users')).toBe(true);
    expect(canCall(legacy, 'GET', 'admin/users')).toBe(false);
    expect(canCall(ops(['vendors']), 'GET', 'admin/users/3')).toBe(false);
    expect(canCall(ops(['vendors']), 'GET', 'admin/pages')).toBe(false);
  });

  it('gives unrestricted accounts the normal allow-list only', () => {
    expect(canCall(legacy, 'DELETE', 'vendors/1')).toBe(true);
    expect(canCall(legacy, 'GET', 'auth/users')).toBe(false);
  });

  it('grants only the areas of the selected pages', () => {
    const u = ops(['vendors']);
    expect(canCall(u, 'POST', 'vendors')).toBe(true);
    expect(canCall(u, 'PATCH', 'vendors/7')).toBe(true);
    expect(canCall(u, 'GET', 'airports')).toBe(false);
    expect(canCall(u, 'GET', 'admin/bookings')).toBe(false);
    expect(canCall(u, 'GET', 'fleet')).toBe(false);
  });

  it('makes dropdown data read-only', () => {
    const u = ops(['priorities']);
    expect(canCall(u, 'GET', 'vendors')).toBe(true);
    expect(canCall(u, 'POST', 'vendors')).toBe(false);
    expect(canCall(u, 'DELETE', 'vendors/1')).toBe(false);
    expect(canCall(u, 'POST', 'admin/priority-rules')).toBe(true);
    expect(canCall(u, 'POST', 'admin/source-systems')).toBe(false);
  });

  it('does not match on a shared name prefix', () => {
    expect(canCall(ops(['fleet']), 'GET', 'fleet_requests')).toBe(false);
    expect(canCall(ops(['fleet-requests']), 'GET', 'fleet')).toBe(false);
  });

  it('denies unknown page keys and traversal', () => {
    expect(canCall(ops(['nope']), 'GET', 'vendors')).toBe(false);
    expect(canCall(admin, 'GET', 'vendors/../auth/users')).toBe(false);
  });

  it('has a grant list for every console page', () => {
    expect(Object.keys(PAGE_GRANTS).sort()).toEqual([
      'airports', 'analytics', 'audit-log', 'auto-cabin-rules', 'auto-settings', 'auto-vehicles',
      'bookings', 'callback-outbox', 'dashboard', 'drivers', 'fleet', 'fleet-requests', 'hotels',
      'journeys', 'partners', 'priorities', 'schedulers', 'settings', 'source-systems',
      'transport-config', 'vendors',
    ]);
  });

  it('allows any authenticated user to POST audit log entries', () => {
    expect(canCall(ops([]), 'POST', 'admin/audit-log')).toBe(true);
    expect(canCall(ops(['vendors']), 'POST', 'admin/audit-log')).toBe(true);
  });

  it('restricts reading the audit log to administrators', () => {
    expect(canCall(admin, 'GET', 'admin/audit-log')).toBe(true);
    expect(canCall(ops(['vendors']), 'GET', 'admin/audit-log')).toBe(false);
    expect(canCall(legacy, 'GET', 'admin/audit-log')).toBe(false);
  });
});
