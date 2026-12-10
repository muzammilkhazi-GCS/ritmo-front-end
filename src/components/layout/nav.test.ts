import { describe, expect, it } from 'vitest';
import { ALL_PAGES, DEFAULT_PAGES, canOpen, crumbsFor, firstPage, navigationFor } from './nav';

const admin = { isAdmin: true, allowedPages: null };
const legacy = { isAdmin: false, allowedPages: null };
const ops = (pages: string[]) => ({ isAdmin: false, allowedPages: pages });
const hrefs = (a: Parameters<typeof navigationFor>[0]) => navigationFor(a).flatMap((g) => g.items.map((i) => i.href));

describe('navigationFor', () => {
  it('shows an operator exactly the pages they were given, in catalogue order', () => {
    expect(hrefs(ops(['vendors', 'bookings']))).toEqual(['/bookings', '/vendors']);
  });
  it('hides groups with nothing selected', () => {
    expect(navigationFor(ops(['airports'])).map((g) => g.title)).toEqual(['Routing']);
  });
  it('never shows the Users page to an operator, whatever the list says', () => {
    expect(hrefs(ops(['users', 'vendors']))).toEqual(['/vendors']);
  });
  it('gives administrators every page in the catalogue plus Users and Audit Log', () => {
    const allHrefs = ALL_PAGES.flatMap((g) => g.items.map((i) => i.href));
    expect(hrefs(admin)).toEqual([...allHrefs, '/users', '/audit-log']);
  });
  it('gives unconfigured accounts the default menu without Users', () => {
    expect(hrefs(legacy).sort()).toEqual(DEFAULT_PAGES.map((k) => `/${k}`).sort());
  });
  it('shows nothing for an empty list', () => {
    expect(navigationFor(ops([]))).toEqual([]);
    expect(firstPage(ops([]))).toBeNull();
  });
});

describe('canOpen', () => {
  it('allows only granted pages (and their sub-routes) for operators', () => {
    expect(canOpen(ops(['vendors']), '/vendors')).toBe(true);
    expect(canOpen(ops(['vendors']), '/vendors/12')).toBe(true);
    expect(canOpen(ops(['vendors']), '/airports')).toBe(false);
    expect(canOpen(ops(['vendors']), '/bookings')).toBe(false);
  });
  it('keeps /users for administrators', () => {
    expect(canOpen(admin, '/users')).toBe(true);
    expect(canOpen(ops(['vendors']), '/users')).toBe(false);
    expect(canOpen(legacy, '/users')).toBe(false);
  });
  it('lets unknown paths fall through to the 404 page', () => {
    expect(canOpen(ops(['vendors']), '/does-not-exist')).toBe(true);
  });
  it('lets administrators open any page by URL', () => {
    expect(canOpen(admin, '/bookings')).toBe(true);
  });
});

describe('catalogue', () => {
  it('uses unique keys and matching hrefs', () => {
    const items = ALL_PAGES.flatMap((g) => g.items);
    expect(new Set(items.map((i) => i.key)).size).toBe(items.length);
    items.forEach((i) => expect(i.href).toBe(`/${i.key}`));
  });
  it('builds breadcrumbs for known pages only', () => {
    expect(crumbsFor('/vendors')).toEqual({ group: 'Routing', name: 'Vendors' });
    expect(crumbsFor('/users')).toEqual({ group: 'Administration', name: 'Users & Access' });
    expect(crumbsFor('/nope')).toBeNull();
  });
});
