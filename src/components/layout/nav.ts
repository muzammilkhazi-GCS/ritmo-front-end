import {
  LayoutDashboard, BookOpen, Clock, Plane, Truck, BarChart2, GitBranch, Building2,
  Car, Users, Handshake, Hotel, ClipboardList, Route, Settings, UserCog,
  Bus, Layers, SlidersHorizontal, Inbox, ScrollText, Radio,
  type LucideIcon,
} from 'lucide-react';

/** `key` is the route path without the slash and doubles as the permission key (see PAGE_GRANTS in the proxy). */
export interface NavItem { key: string; name: string; href: string; icon: LucideIcon; keywords?: string }
export interface NavGroup { title: string; items: NavItem[] }

const item = (key: string, name: string, icon: LucideIcon, keywords?: string): NavItem =>
  ({ key, name, href: `/${key}`, icon, keywords });

/** Every grantable page, grouped. Keep keys in step with app/core/console_pages.py in the backend. */
export const ALL_PAGES: NavGroup[] = [
  {
    title: 'Operations',
    items: [
      item('dashboard',       'Dashboard',        LayoutDashboard, 'home overview'),
      item('bookings',        'Bookings',         BookOpen,        'trips transfers rides'),
      item('analytics',       'Analytics',        BarChart2,       'charts volume'),
      item('schedulers',      'Schedulers',       Clock,           'jobs cron background'),
      item('callback-outbox', 'Callback Outbox',  Inbox,           'delivery dead retry'),
    ],
  },
  {
    title: 'Routing',
    items: [
      item('priorities',       'Priority Rules',           GitBranch, 'vendor routing airline'),
      item('vendors',          'Vendors',                  Building2, 'cm channel manager'),
      item('source-systems',   'Source Systems',           Radio,     'airline irrops booking source'),
      item('transport-config', 'Transport Config (Legacy iWay)', Truck, 'vehicle allocation iway'),
      item('airports',         'Airports',                 Plane,     'iata master data'),
    ],
  },
  {
    title: 'Auto Planner',
    items: [
      item('auto-vehicles',    'Vehicles',         Bus,              'auto transport seats cost cm mapping'),
      item('auto-cabin-rules', 'Cabin Rules',      Layers,           'cabin group class'),
      item('auto-settings',    'Settings',         SlidersHorizontal,'planner config'),
    ],
  },
  {
    title: 'Fleet',
    items: [
      item('fleet',          'Vehicles',       Car),
      item('drivers',        'Drivers',        Users),
      item('partners',       'Partners',       Handshake),
      item('hotels',         'Hotels',         Hotel),
      item('fleet-requests', 'Fleet Requests', ClipboardList),
      item('journeys',       'Journeys',       Route),
    ],
  },
  {
    title: 'Account',
    items: [item('settings', 'Settings', Settings, 'account profile')],
  },
];

/** Administrators only; never grantable, so it is not part of ALL_PAGES. */
export const USERS_ITEM: NavItem = item('users', 'Users & Access', UserCog, 'accounts permissions roles');
export const AUDIT_LOG_ITEM: NavItem = item('audit-log', 'Audit Log', ScrollText, 'changes history who did what');

/**
 * What an account sees when no access list has been set for it: administrators, and accounts
 * created before per-user access existed. Edit here to change the default menu.
 */
export const DEFAULT_PAGES = ['priorities', 'vendors', 'airports'];

export interface Access { isAdmin: boolean; allowedPages: string[] | null }

/** Pages the account may open (the Users page is handled separately: administrators only). */
export function allowedKeys(access: Access): Set<string> {
  return new Set(access.allowedPages ?? DEFAULT_PAGES);
}

/** Sidebar / command-palette content for this account. */
export function navigationFor(access: Access): NavGroup[] {
  if (access.isAdmin) {
    return [...ALL_PAGES, { title: 'Administration', items: [USERS_ITEM, AUDIT_LOG_ITEM] }];
  }
  const keys = allowedKeys(access);
  return ALL_PAGES
    .map((g) => ({ ...g, items: g.items.filter((i) => keys.has(i.key)) }))
    .filter((g) => g.items.length > 0);
}

const pageKeyOf = (pathname: string) => pathname.split('/').filter(Boolean)[0] ?? '';

/** Unknown paths are left to the 404 page; known pages must be permitted. */
export function canOpen(access: Access, pathname: string): boolean {
  const key = pageKeyOf(pathname);
  if (key === 'users') return access.isAdmin;
  if (!ALL_PAGES.some((g) => g.items.some((i) => i.key === key))) return true;
  // Administrators can open any page by URL (it just isn't in their menu); everyone else only what they were given.
  return access.isAdmin || allowedKeys(access).has(key);
}

export function firstPage(access: Access): string | null {
  const first = navigationFor(access)[0]?.items[0];
  return first ? first.href : null;
}

export const isActivePath = (href: string, pathname: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

const catalogue = [...ALL_PAGES, { title: 'Administration', items: [USERS_ITEM, AUDIT_LOG_ITEM] }]
  .flatMap((g) => g.items.map((i) => ({ ...i, group: g.title })));

/** Breadcrumb trail ("Routing" / "Vendors") for the current URL. */
export function crumbsFor(pathname: string): { group: string; name: string } | null {
  const hit = catalogue.find((i) => isActivePath(i.href, pathname));
  return hit ? { group: hit.group, name: hit.name } : null;
}
