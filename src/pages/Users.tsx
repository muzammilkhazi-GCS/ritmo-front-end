import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Eye, EyeOff, KeyRound, Pencil, Plus, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import api, { autoVehicleApi, errorMessage } from '@/lib/api';
import { accessKey, useAccess } from '@/lib/access';
import { ALL_PAGES } from '@/components/layout/nav';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Table } from '@/components/ui/Table';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';
import { formatDate } from '@/lib/utils';
import type { AutoVehicle } from '@/types';

interface ConsoleUser {
  id: number;
  username: string;
  email: string;
  is_admin: boolean;
  is_active: boolean;
  created_at: string | null;
  /** null = unrestricted (administrators, or accounts nobody has configured yet). */
  allowed_pages: string[] | null;
  allowed_vehicle_codes: string[] | null;
  allowed_vendor_ids: number[] | null;
}

interface VendorOption { id: number; name: string; code: string; cm_provider: string; }

interface FormState {
  username: string;
  email: string;
  password: string;
  is_admin: boolean;
  is_active: boolean;
  pages: string[];
  vehicle_codes: string[] | null;
  vendor_ids: number[] | null;
}

const EMPTY: FormState = {
  username: '', email: '', password: '', is_admin: false, is_active: true,
  pages: [], vehicle_codes: null, vendor_ids: null,
};
const PAGE_LABEL: Record<string, string> = Object.fromEntries(ALL_PAGES.flatMap((g) => g.items.map((i) => [i.key, i.name])));
const ALL_KEYS = ALL_PAGES.flatMap((g) => g.items.map((i) => i.key));
const USERS_KEY = ['console-users'] as const;

/** 14 chars, no look-alike characters, from the browser's CSPRNG. */
function generatePassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#$%';
  const bytes = new Uint32Array(14);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

function AccessSummary({ user }: { user: ConsoleUser }) {
  if (user.is_admin) return <Badge variant="gold">Full access</Badge>;
  if (user.allowed_pages === null) return <Badge variant="warning" title="No access list has been set, so this account uses the default menu. Edit it to choose pages.">Not configured</Badge>;
  const names = user.allowed_pages.map((k) => PAGE_LABEL[k] ?? k);
  return (
    <div className="flex flex-wrap gap-1 max-w-sm">
      {names.slice(0, 3).map((n) => <Badge key={n} variant="navy" size="sm">{n}</Badge>)}
      {names.length > 3 && <Badge variant="secondary" size="sm" title={names.slice(3).join(', ')}>+{names.length - 3} more</Badge>}
    </div>
  );
}

function AccessPicker({ value, onChange }: { value: string[]; onChange: (pages: string[]) => void }) {
  const set = useMemo(() => new Set(value), [value]);
  const toggle = (keys: string[], on: boolean) => {
    const next = new Set(value);
    keys.forEach((k) => (on ? next.add(k) : next.delete(k)));
    onChange(ALL_KEYS.filter((k) => next.has(k)));
  };

  return (
    <fieldset>
      <div className="flex items-center justify-between mb-2">
        <legend className="text-xs font-semibold text-text-primary">Pages this user can open</legend>
        <div className="flex gap-3 text-xs">
          <button type="button" className="text-brand-blue hover:underline" onClick={() => toggle(ALL_KEYS, true)}>Select all</button>
          <button type="button" className="text-text-tertiary hover:underline" onClick={() => onChange([])}>Clear</button>
        </div>
      </div>
      <div className="space-y-3 rounded-xl border border-border bg-ops-bg/60 p-3">
        {ALL_PAGES.map((group) => {
          const keys = group.items.map((i) => i.key);
          const selected = keys.filter((k) => set.has(k)).length;
          return (
            <div key={group.title}>
              <label className="flex items-center gap-2 mb-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  className="h-3.5 w-3.5 rounded border-border accent-[#072D62]"
                  checked={selected === keys.length}
                  ref={(el) => { if (el) el.indeterminate = selected > 0 && selected < keys.length; }}
                  onChange={(e) => toggle(keys, e.target.checked)}
                />
                <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-text-tertiary">{group.title}</span>
              </label>
              <div className="grid grid-cols-2 gap-1.5 pl-5">
                {group.items.map((i) => (
                  <label key={i.key} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-text-primary cursor-pointer hover:bg-ops-card">
                    <input
                      type="checkbox"
                      className="h-3.5 w-3.5 rounded border-border accent-[#072D62]"
                      checked={set.has(i.key)}
                      onChange={(e) => toggle([i.key], e.target.checked)}
                    />
                    <i.icon className="h-3.5 w-3.5 text-text-tertiary" aria-hidden="true" />
                    {i.name}
                  </label>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-1.5 text-xs text-text-tertiary">{value.length} of {ALL_KEYS.length} selected. They only see these pages after signing in.</p>
    </fieldset>
  );
}

function VehicleCodePicker({ value, onChange, vehicles }: {
  value: string[] | null;
  onChange: (codes: string[] | null) => void;
  vehicles: AutoVehicle[];
}) {
  const restricted = value !== null;
  const set = useMemo(() => new Set(value ?? []), [value]);

  return (
    <fieldset>
      <div className="flex items-center justify-between mb-2">
        <legend className="text-xs font-semibold text-text-primary">Vehicle code access</legend>
      </div>
      <label className="flex items-center gap-2 mb-2 cursor-pointer">
        <input
          type="checkbox"
          className="h-3.5 w-3.5 rounded border-border accent-[#072D62]"
          checked={!restricted}
          onChange={(e) => onChange(e.target.checked ? null : [])}
        />
        <span className="text-sm text-text-primary">Unrestricted — can use all vehicle codes</span>
      </label>
      {restricted && (
        <>
          <div className="flex justify-end gap-3 text-xs mb-1.5">
            <button type="button" className="text-brand-blue hover:underline" onClick={() => onChange(vehicles.map((v) => v.code))}>Select all</button>
            <button type="button" className="text-text-tertiary hover:underline" onClick={() => onChange([])}>Clear</button>
          </div>
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-border bg-ops-bg/60 p-3">
            {vehicles.map((v) => (
              <label key={v.code} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-text-primary cursor-pointer hover:bg-ops-card">
                <input
                  type="checkbox"
                  className="h-3.5 w-3.5 rounded border-border accent-[#072D62]"
                  checked={set.has(v.code)}
                  onChange={(e) => {
                    const next = new Set(set);
                    if (e.target.checked) next.add(v.code); else next.delete(v.code);
                    onChange(Array.from(next));
                  }}
                />
                <span className="font-mono text-xs">{v.code}</span>
                <span className="text-text-tertiary truncate">{v.name}</span>
              </label>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-text-tertiary">{value?.length ?? 0} of {vehicles.length} codes selected.</p>
        </>
      )}
    </fieldset>
  );
}

function VendorPicker({ value, onChange, vendors }: {
  value: number[] | null;
  onChange: (ids: number[] | null) => void;
  vendors: VendorOption[];
}) {
  const restricted = value !== null;
  const set = useMemo(() => new Set(value ?? []), [value]);

  return (
    <fieldset>
      <div className="flex items-center justify-between mb-2">
        <legend className="text-xs font-semibold text-text-primary">Vendor access</legend>
      </div>
      <label className="flex items-center gap-2 mb-2 cursor-pointer">
        <input
          type="checkbox"
          className="h-3.5 w-3.5 rounded border-border accent-[#072D62]"
          checked={!restricted}
          onChange={(e) => onChange(e.target.checked ? null : [])}
        />
        <span className="text-sm text-text-primary">Unrestricted — can use all vendors</span>
      </label>
      {restricted && (
        <>
          <div className="flex justify-end gap-3 text-xs mb-1.5">
            <button type="button" className="text-brand-blue hover:underline" onClick={() => onChange(vendors.map((v) => v.id))}>Select all</button>
            <button type="button" className="text-text-tertiary hover:underline" onClick={() => onChange([])}>Clear</button>
          </div>
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-border bg-ops-bg/60 p-3">
            {vendors.map((v) => (
              <label key={v.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-text-primary cursor-pointer hover:bg-ops-card">
                <input
                  type="checkbox"
                  className="h-3.5 w-3.5 rounded border-border accent-[#072D62]"
                  checked={set.has(v.id)}
                  onChange={(e) => {
                    const next = new Set(set);
                    if (e.target.checked) next.add(v.id); else next.delete(v.id);
                    onChange(Array.from(next));
                  }}
                />
                <span className="truncate font-medium">{v.name}</span>
                <span className="font-mono text-xs text-text-tertiary">{v.code}</span>
              </label>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-text-tertiary">{value?.length ?? 0} of {vendors.length} vendors selected.</p>
        </>
      )}
    </fieldset>
  );
}

export default function UsersPage() {
  const qc = useQueryClient();
  const { addToast } = useToast();
  const { me } = useAccess();

  const list = useQuery({ queryKey: USERS_KEY, queryFn: () => api.get<ConsoleUser[]>('/admin/users').then((r) => r.data) });
  const vehiclesQuery = useQuery({ queryKey: ['auto-vehicles-all'], queryFn: () => autoVehicleApi.list({}).then((r) => r.data), staleTime: 60_000 });
  const vendorsQuery = useQuery({ queryKey: ['vendors-all'], queryFn: () => api.get<VendorOption[]>('/vendors').then((r) => r.data), staleTime: 60_000 });
  const allVehicles: AutoVehicle[] = vehiclesQuery.data ?? [];
  const allVendors: VendorOption[] = vendorsQuery.data ?? [];

  const [editing, setEditing] = useState<ConsoleUser | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [formError, setFormError] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [copied, setCopied] = useState(false);
  const [removing, setRemoving] = useState<ConsoleUser | null>(null);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY);
    setFormError('');
    setShowPw(false);
    setOpen(true);
  };
  const openEdit = (u: ConsoleUser) => {
    setEditing(u);
    setForm({
      username: u.username,
      email: u.email,
      password: '',
      is_admin: u.is_admin,
      is_active: u.is_active,
      pages: u.allowed_pages ?? [],
      vehicle_codes: u.allowed_vehicle_codes,
      vendor_ids: u.allowed_vendor_ids,
    });
    setFormError('');
    setShowPw(false);
    setOpen(true);
  };

  const refresh = () => {
    qc.invalidateQueries({ queryKey: USERS_KEY });
    qc.invalidateQueries({ queryKey: accessKey });
  };

  const save = useMutation({
    mutationFn: async () => {
      if (editing) {
        const body: Record<string, unknown> = { email: form.email.trim(), is_active: form.is_active, is_admin: form.is_admin };
        if (form.password) body.password = form.password;
        if (!form.is_admin) {
          body.allowed_pages = form.pages;
          body.allowed_vehicle_codes = form.vehicle_codes;
          body.allowed_vendor_ids = form.vendor_ids;
        }
        return api.patch(`/admin/users/${editing.id}`, body);
      }
      return api.post('/admin/users', {
        username: form.username.trim(),
        email: form.email.trim(),
        password: form.password,
        is_admin: form.is_admin,
        is_active: form.is_active,
        allowed_pages: form.is_admin ? null : form.pages,
        allowed_vehicle_codes: form.is_admin ? null : form.vehicle_codes,
        allowed_vendor_ids: form.is_admin ? null : form.vendor_ids,
      });
    },
    onSuccess: () => {
      addToast({ type: 'success', title: editing ? 'User updated' : 'User created', message: editing ? 'Changes apply within a minute.' : `${form.username.trim()} can now sign in.` });
      setOpen(false);
      refresh();
    },
    onError: (err) => setFormError(errorMessage(err, 'Failed to save user')),
  });

  const remove = useMutation({
    mutationFn: (u: ConsoleUser) => api.delete(`/admin/users/${u.id}`),
    onSuccess: (_d, u) => {
      addToast({ type: 'success', title: 'User deleted', message: u.username });
      setRemoving(null);
      refresh();
    },
    onError: (err) => {
      addToast({ type: 'error', title: 'Could not delete user', message: errorMessage(err) });
      setRemoving(null);
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing && !form.username.trim()) return setFormError('Username is required');
    if (!form.email.trim()) return setFormError('Email is required');
    if (!editing && form.password.length < 8) return setFormError('Password must be at least 8 characters');
    if (editing && form.password && form.password.length < 8) return setFormError('Password must be at least 8 characters');
    if (!form.is_admin && form.pages.length === 0) return setFormError('Choose at least one page for this user');
    setFormError('');
    save.mutate();
  };

  const copyPw = async () => {
    try {
      await navigator.clipboard.writeText(form.password);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* clipboard blocked: the password is visible anyway */ }
  };

  const users = list.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Users & Access"
        description="Create accounts and choose exactly which pages each person can open"
        actions={<Button onClick={openCreate}><UserPlus className="h-4 w-4 mr-2" />Add user</Button>}
      />

      {list.isError && (
        <div className="p-3 rounded-lg bg-danger-soft border border-danger/20 text-sm text-danger" role="alert">
          {errorMessage(list.error, 'Failed to load users')}
        </div>
      )}

      <Card padding="none">
        <Table
          columns={[
            { key: 'username', header: 'User', render: (u: ConsoleUser) => (
              <div>
                <p className="font-medium text-text-primary">{u.username}{me?.username === u.username && <span className="ml-2 text-[10px] font-mono uppercase text-text-tertiary">you</span>}</p>
                <p className="text-xs text-text-tertiary">{u.email}</p>
              </div>
            ) },
            { key: 'role', header: 'Role', render: (u: ConsoleUser) => (u.is_admin ? <Badge variant="gold"><ShieldCheck className="h-3 w-3" />Administrator</Badge> : <Badge variant="secondary">Operator</Badge>) },
            { key: 'access', header: 'Access', render: (u: ConsoleUser) => <AccessSummary user={u} /> },
            { key: 'is_active', header: 'Status', render: (u: ConsoleUser) => <StatusBadge status={u.is_active ? 'active' : 'inactive'} /> },
            { key: 'created_at', header: 'Created', render: (u: ConsoleUser) => (u.created_at ? <span className="font-mono text-xs">{formatDate(u.created_at)}</span> : '—') },
            { key: 'actions', header: '', className: 'text-right', render: (u: ConsoleUser) => (
              <div className="flex justify-end gap-1">
                <Button variant="ghost" size="sm" onClick={() => openEdit(u)} aria-label={`Edit ${u.username}`}><Pencil className="h-3.5 w-3.5" /></Button>
                <Button variant="ghost" size="sm" onClick={() => setRemoving(u)} disabled={me?.username === u.username} aria-label={`Delete ${u.username}`}><Trash2 className="h-3.5 w-3.5 text-danger" /></Button>
              </div>
            ) },
          ]}
          data={users}
          isLoading={list.isLoading}
          keyExtractor={(u) => String(u.id)}
          emptyContent={
            <div className="flex flex-col items-center gap-3 py-14 text-center">
              <div className="w-12 h-12 rounded-xl bg-ops-card2 flex items-center justify-center"><Plus className="h-5 w-5 text-text-tertiary" /></div>
              <p className="text-sm font-medium text-text-secondary">No users yet</p>
              <Button onClick={openCreate}>Add the first user</Button>
            </div>
          }
        />
      </Card>

      <Modal isOpen={open} onClose={() => !save.isPending && setOpen(false)} title={editing ? `Edit ${editing.username}` : 'Add user'} description={editing ? 'Changes apply the next time their access is checked (within a minute).' : 'They sign in with these credentials and see only the pages you tick.'} size="lg">
        <form onSubmit={submit} className="space-y-4" noValidate>
          {formError && <div className="p-3 rounded-lg bg-danger-soft border border-danger/20 text-sm text-danger" role="alert">{formError}</div>}

          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Username" value={form.username} onChange={(e) => set('username', e.target.value)} disabled={!!editing} autoComplete="off" placeholder="e.g. priya.sharma" />
            <Input label="Email" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} autoComplete="off" placeholder="name@company.com" />
          </div>

          <div>
            <div className="relative">
              <Input
                label={editing ? 'New password (leave blank to keep)' : 'Password'}
                type={showPw ? 'text' : 'password'}
                value={form.password}
                onChange={(e) => set('password', e.target.value)}
                autoComplete="new-password"
                placeholder="At least 8 characters"
                className="pr-[5.5rem]"
              />
              <div className="absolute right-0 bottom-0 h-10 flex items-center">
                <button type="button" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? 'Hide password' : 'Show password'} className="h-10 w-9 flex items-center justify-center text-text-tertiary hover:text-text-primary">
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
                <button type="button" onClick={copyPw} disabled={!form.password} aria-label="Copy password" className="h-10 w-9 flex items-center justify-center text-text-tertiary hover:text-text-primary disabled:opacity-40">
                  {copied ? <Check className="h-4 w-4 text-success" /> : <Copy className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <button type="button" onClick={() => { set('password', generatePassword()); setShowPw(true); }} className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-brand-blue hover:underline">
              <KeyRound className="h-3 w-3" />Generate a strong password
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex items-start gap-2.5 rounded-xl border border-border p-3 cursor-pointer">
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#072D62]" checked={form.is_admin} onChange={(e) => set('is_admin', e.target.checked)} disabled={!!editing && me?.username === editing.username} />
              <span><span className="block text-sm font-medium text-text-primary">Administrator</span><span className="block text-xs text-text-tertiary">Full access, and can manage users.</span></span>
            </label>
            <label className="flex items-start gap-2.5 rounded-xl border border-border p-3 cursor-pointer">
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#072D62]" checked={form.is_active} onChange={(e) => set('is_active', e.target.checked)} disabled={!!editing && me?.username === editing.username} />
              <span><span className="block text-sm font-medium text-text-primary">Active</span><span className="block text-xs text-text-tertiary">Inactive users cannot sign in.</span></span>
            </label>
          </div>

          {form.is_admin ? (
            <p className="rounded-xl bg-gold-soft px-3 py-2.5 text-sm text-text-primary">Administrators have unrestricted access to all pages, vehicles and vendors.</p>
          ) : (
            <div className="space-y-5">
              <AccessPicker value={form.pages} onChange={(p) => set('pages', p)} />
              <VehicleCodePicker
                value={form.vehicle_codes}
                onChange={(v) => set('vehicle_codes', v)}
                vehicles={allVehicles}
              />
              <VendorPicker
                value={form.vendor_ids}
                onChange={(v) => set('vendor_ids', v)}
                vendors={allVendors}
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)} disabled={save.isPending}>Cancel</Button>
            <Button type="submit" loading={save.isPending}>{editing ? 'Save changes' : 'Create user'}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={!!removing}
        title="Delete user?"
        message={<>This permanently deletes <strong>{removing?.username}</strong>. They will no longer be able to sign in. To keep the account but block sign-in, set it to inactive instead.</>}
        confirmLabel="Delete user"
        danger
        loading={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing)}
        onCancel={() => setRemoving(null)}
      />
    </div>
  );
}
