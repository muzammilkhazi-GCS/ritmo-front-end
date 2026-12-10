import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  RefreshCw, ChevronUp, ChevronDown, Trash2, Plus, Layers,
} from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { auditApi, autoCabinRuleApi, autoVehicleApi, errorMessage } from '@/lib/api';
import { useSourceSystems } from '@/lib/queries';
import { useAccess } from '@/lib/access';
import type { AutoCabinRule, AutoVehicle } from '@/types';

type VehicleRow = { code: string; max: string; min: string };

interface GroupState {
  id: number;
  group_name: string;
  priority: number;
  max_fill: number;
  share: boolean;
  by_priority: boolean;
  classes: string;
  vehicles: VehicleRow[];
  dirty: boolean;
  error: string;
}

function parseJson(text: string | null): Record<string, number> {
  try {
    return text && text.trim() ? JSON.parse(text) : {};
  } catch {
    return {};
  }
}

function toCodes(s: string) {
  return s.split(',').map((c) => c.trim()).filter(Boolean);
}

function ruleToState(r: AutoCabinRule): GroupState {
  const mx = parseJson(r.pax_per_vehicle);
  const mn = parseJson(r.min_pax_per_vehicle);
  return {
    id: r.id,
    group_name: r.group_name,
    priority: r.priority,
    max_fill: r.max_fill,
    share: r.share,
    by_priority: r.by_priority,
    classes: r.classes,
    vehicles: toCodes(r.vehicles).map((code) => ({
      code,
      max: mx[code] != null ? String(mx[code]) : '',
      min: mn[code] != null ? String(mn[code]) : '',
    })),
    dirty: false,
    error: '',
  };
}

function stateToPayload(g: GroupState, source_system: string) {
  const paxMax: Record<string, number> = {};
  const paxMin: Record<string, number> = {};
  g.vehicles.forEach(({ code, max, min }) => {
    if (max !== '') paxMax[code] = Number(max);
    if (min !== '') paxMin[code] = Number(min);
  });
  return {
    source_system,
    group_name: g.group_name,
    priority: g.priority,
    max_fill: g.max_fill,
    share: g.share,
    by_priority: g.by_priority,
    classes: g.classes,
    vehicles: g.vehicles.map((v) => v.code).join(','),
    pax_per_vehicle: Object.keys(paxMax).length ? JSON.stringify(paxMax) : null,
    min_pax_per_vehicle: Object.keys(paxMin).length ? JSON.stringify(paxMin) : null,
  };
}

// ── Per-group card ────────────────────────────────────────────────

interface GroupCardProps {
  g: GroupState;
  vehicles: AutoVehicle[];
  source_system: string;
  onChange: (patch: Partial<GroupState>) => void;
  onMoveVehicle: (vIdx: number, dir: 'up' | 'down') => void;
  onRemoveVehicle: (code: string) => void;
  onAddVehicle: (code: string) => void;
  onVehicleLimit: (vIdx: number, field: 'max' | 'min', value: string) => void;
  onDelete: () => void;
  onSave: () => void;
  saving: boolean;
}

function GroupCard({
  g, vehicles, onChange, onMoveVehicle, onRemoveVehicle, onAddVehicle, onVehicleLimit,
  onDelete, onSave, saving,
}: GroupCardProps) {
  const [addCode, setAddCode] = useState('');
  const availableToAdd = vehicles.filter((v) => !g.vehicles.some((vr) => vr.code === v.code));

  const miniInput = 'w-16 h-7 px-2 rounded-lg border border-border bg-ops-card text-sm text-text-primary ' +
    'focus:outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue ' +
    'transition-all duration-150 placeholder-text-tertiary';

  return (
    <Card className={g.dirty ? 'ring-2 ring-accent-gold/30' : ''}>
      {/* Card header */}
      <div className="flex items-start justify-between mb-5">
        <div>
          <div className="flex items-center gap-2 mb-0.5">
            <h3 className="font-serif text-base font-medium text-text-primary">{g.group_name}</h3>
            <Badge variant="navy" size="sm">P{g.priority}</Badge>
            {g.dirty && <Badge variant="gold" size="sm">Unsaved</Badge>}
          </div>
          <p className="text-xs text-text-secondary">
            {g.vehicles.length} vehicle{g.vehicles.length !== 1 ? 's' : ''} · classes: {g.classes || 'none'}
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="text-danger hover:bg-danger-soft"
          onClick={onDelete}
          aria-label="Delete group"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      {/* Config fields */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-4">
        <Input
          label="Max fill (0–1)"
          type="number"
          step="0.05"
          value={String(g.max_fill)}
          onChange={(e) => onChange({ max_fill: parseFloat(e.target.value) || 1 })}
          helperText="1 = every seat"
        />
        <Input
          label="Priority"
          type="number"
          value={String(g.priority)}
          onChange={(e) => onChange({ priority: parseInt(e.target.value) || 100 })}
          helperText="Lower boards first"
        />
        <Input
          label="Classes (comma list)"
          value={g.classes}
          onChange={(e) => onChange({ classes: e.target.value })}
          placeholder="e.g. y,b,m"
          helperText="Cabin class codes from IRROPS"
        />
      </div>

      {/* Checkboxes */}
      <div className="flex flex-wrap gap-5 mb-5">
        <label className="flex items-center gap-2 text-sm text-text-primary cursor-pointer">
          <input
            type="checkbox"
            checked={g.by_priority}
            onChange={(e) => onChange({ by_priority: e.target.checked })}
            className="h-4 w-4 rounded border-border accent-brand-blue cursor-pointer"
          />
          Use in this order (1st choice, else 2nd…)
        </label>
        <label className="flex items-center gap-2 text-sm text-text-primary cursor-pointer">
          <input
            type="checkbox"
            checked={g.share}
            onChange={(e) => onChange({ share: e.target.checked })}
            className="h-4 w-4 rounded border-border accent-brand-blue cursor-pointer"
          />
          Different bookings may share a vehicle
        </label>
      </div>

      {/* Vehicle table */}
      <div className="rounded-xl border border-ops-line overflow-hidden mb-4">
        <table className="w-full text-sm">
          <thead className="bg-ops-card2/90 border-b border-ops-line">
            <tr>
              <th className="px-3 py-2.5 text-left text-[10px] font-semibold uppercase tracking-[0.12em] font-mono text-text-tertiary">Vehicle</th>
              <th className="px-3 py-2.5 text-left text-[10px] font-semibold uppercase tracking-[0.12em] font-mono text-text-tertiary">Seats</th>
              <th className="px-3 py-2.5 text-left text-[10px] font-semibold uppercase tracking-[0.12em] font-mono text-text-tertiary">Max pax</th>
              <th className="px-3 py-2.5 text-left text-[10px] font-semibold uppercase tracking-[0.12em] font-mono text-text-tertiary">Min pax</th>
              <th className="px-3 py-2.5 text-left text-[10px] font-semibold uppercase tracking-[0.12em] font-mono text-text-tertiary">Order</th>
              <th className="px-3 py-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-ops-line/70 bg-ops-card">
            {g.vehicles.map((vr, vIdx) => {
              const vInfo = vehicles.find((v) => v.code === vr.code);
              return (
                <tr key={vr.code} className="hover:bg-navy-soft/30 transition-colors duration-100">
                  <td className="px-3 py-2.5">
                    <span className="font-mono text-xs text-text-primary">{vr.code}</span>
                    {vInfo && <span className="ml-1.5 text-xs text-text-secondary">{vInfo.name}</span>}
                    {!vInfo && <Badge variant="danger" size="sm" className="ml-1.5">missing</Badge>}
                  </td>
                  <td className="px-3 py-2.5 text-text-secondary text-sm">{vInfo?.seats ?? '—'}</td>
                  <td className="px-3 py-2.5">
                    <input
                      type="number"
                      className={miniInput}
                      value={vr.max}
                      placeholder="—"
                      onChange={(e) => onVehicleLimit(vIdx, 'max', e.target.value)}
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <input
                      type="number"
                      className={miniInput}
                      value={vr.min}
                      placeholder="—"
                      onChange={(e) => onVehicleLimit(vIdx, 'min', e.target.value)}
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex gap-0.5">
                      <button
                        type="button"
                        disabled={vIdx === 0}
                        onClick={() => onMoveVehicle(vIdx, 'up')}
                        className="p-1 rounded-lg text-text-tertiary hover:text-text-primary hover:bg-ops-card2 disabled:opacity-25 transition-colors"
                        aria-label="Move up"
                      >
                        <ChevronUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={vIdx === g.vehicles.length - 1}
                        onClick={() => onMoveVehicle(vIdx, 'down')}
                        className="p-1 rounded-lg text-text-tertiary hover:text-text-primary hover:bg-ops-card2 disabled:opacity-25 transition-colors"
                        aria-label="Move down"
                      >
                        <ChevronDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => onRemoveVehicle(vr.code)}
                      className="p-1 rounded-lg text-danger hover:bg-danger-soft transition-colors"
                      aria-label="Remove vehicle"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
            {g.vehicles.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-xs text-text-tertiary">
                  No vehicles assigned — add at least one before saving.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Add vehicle */}
      {availableToAdd.length > 0 && (
        <div className="flex gap-2 items-end mb-4">
          <div className="flex-1 max-w-xs">
            <Select
              value={addCode}
              onChange={(e) => setAddCode(e.target.value)}
              options={availableToAdd.map((v) => ({ value: v.code, label: `${v.name} (${v.code}) · ${v.seats} seats` }))}
              placeholder="Add a vehicle…"
            />
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => { onAddVehicle(addCode); setAddCode(''); }}
            disabled={!addCode}
          >
            <Plus className="h-3.5 w-3.5 mr-1" />
            Add
          </Button>
        </div>
      )}

      {/* Error + save footer */}
      {g.error && (
        <p className="text-sm text-danger mb-3 bg-danger-soft px-3 py-2 rounded-lg border border-danger/20" role="alert">
          {g.error}
        </p>
      )}

      <div className="flex items-center justify-end pt-3 border-t border-ops-line">
        <Button size="sm" disabled={!g.dirty} loading={saving} onClick={onSave}>
          Save changes
        </Button>
      </div>
    </Card>
  );
}

// ── Main page ─────────────────────────────────────────────────────

export default function AutoCabinRulesPage() {
  const { addToast } = useToast();
  const queryClient = useQueryClient();
  const { data: sourceSystems } = useSourceSystems();
  const { me } = useAccess();
  const [source, setSource] = useState('');

  const effectiveSource = source || (sourceSystems?.[0]?.value ?? '');

  const rulesKey = ['auto-cabin-rules', effectiveSource];
  const vehiclesQuery = useQuery({
    queryKey: ['auto-vehicles'],
    queryFn: () => autoVehicleApi.list({ active_only: true }).then((r) => r.data),
    staleTime: 60_000,
  });
  const rulesQuery = useQuery({
    queryKey: rulesKey,
    queryFn: () => autoCabinRuleApi.list(effectiveSource).then((r) => r.data),
    enabled: !!effectiveSource,
  });

  const [groups, setGroups] = useState<GroupState[]>([]);
  const [initialized, setInitialized] = useState('');

  const serverRules = rulesQuery.data;
  if (serverRules && initialized !== effectiveSource) {
    setGroups(serverRules.map(ruleToState));
    setInitialized(effectiveSource);
  }

  const allowedVehicleCodes = me?.allowed_vehicle_codes ?? null;
  const vehicles: AutoVehicle[] = (vehiclesQuery.data ?? []).filter(
    (v) => allowedVehicleCodes === null || allowedVehicleCodes.includes(v.code),
  );

  const refresh = () => {
    setInitialized('');
    queryClient.invalidateQueries({ queryKey: rulesKey });
  };

  const updateGroup = (idx: number, patch: Partial<GroupState>) => {
    setGroups((gs) => gs.map((g, i) => (i === idx ? { ...g, ...patch, dirty: true, error: '' } : g)));
  };

  const moveVehicle = (gIdx: number, vIdx: number, dir: 'up' | 'down') => {
    setGroups((gs) =>
      gs.map((g, i) => {
        if (i !== gIdx) return g;
        const vs = [...g.vehicles];
        const j = dir === 'up' ? vIdx - 1 : vIdx + 1;
        if (j < 0 || j >= vs.length) return g;
        [vs[vIdx], vs[j]] = [vs[j], vs[vIdx]];
        return { ...g, vehicles: vs, dirty: true };
      })
    );
  };

  const removeVehicle = (gIdx: number, code: string) => {
    setGroups((gs) =>
      gs.map((g, i) => {
        if (i !== gIdx) return g;
        return { ...g, vehicles: g.vehicles.filter((v) => v.code !== code), dirty: true, error: '' };
      })
    );
  };

  const addVehicle = (gIdx: number, code: string) => {
    if (!code) return;
    setGroups((gs) =>
      gs.map((g, i) => {
        if (i !== gIdx) return g;
        if (g.vehicles.some((v) => v.code === code)) return g;
        return { ...g, vehicles: [...g.vehicles, { code, max: '', min: '' }], dirty: true, error: '' };
      })
    );
  };

  const setVehicleLimit = (gIdx: number, vIdx: number, field: 'max' | 'min', value: string) => {
    setGroups((gs) =>
      gs.map((g, gi) =>
        gi !== gIdx
          ? g
          : {
              ...g,
              dirty: true,
              vehicles: g.vehicles.map((v, vi) => (vi !== vIdx ? v : { ...v, [field]: value })),
            }
      )
    );
  };

  const [savingIdx, setSavingIdx] = useState<number | null>(null);
  const saveMutation = useMutation({
    mutationFn: ({ g, idx }: { g: GroupState; idx: number }) => {
      setSavingIdx(idx);
      return autoCabinRuleApi.update(g.id, stateToPayload(g, effectiveSource) as Parameters<typeof autoCabinRuleApi.update>[1]).then((r) => r.data);
    },
    onSuccess: (_data, { g, idx }) => {
      addToast({ type: 'success', title: 'Cabin rule saved' });
      setGroups((gs) => gs.map((gx, i) => (i === idx ? { ...gx, dirty: false, error: '' } : gx)));
      setSavingIdx(null);
      auditApi.log({ action: 'update', resource_type: 'auto_cabin_rule', resource_id: g.id, description: `Saved cabin rule group "${g.group_name}" for ${effectiveSource}` });
    },
    onError: (err, { idx }) => {
      const msg = errorMessage(err, 'Save failed');
      setGroups((gs) => gs.map((g, i) => (i === idx ? { ...g, error: msg } : g)));
      setSavingIdx(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => autoCabinRuleApi.delete(id),
    onSuccess: (_d, id) => {
      addToast({ type: 'success', title: 'Group deleted' });
      refresh();
      auditApi.log({ action: 'delete', resource_type: 'auto_cabin_rule', resource_id: id, description: `Deleted cabin rule group ${id} from ${effectiveSource}` });
    },
    onError: (err) =>
      addToast({ type: 'error', title: 'Delete failed', message: errorMessage(err) }),
  });

  const initMutation = useMutation({
    mutationFn: () => autoCabinRuleApi.init(effectiveSource),
    onSuccess: () => {
      addToast({ type: 'success', title: `${effectiveSource} configured` });
      refresh();
    },
    onError: (err) =>
      addToast({ type: 'error', title: 'Init failed', message: errorMessage(err) }),
  });

  const isConfigured = groups.length > 0;

  return (
    <div className="space-y-6 animate-rise-in">
      <PageHeader
        eyebrow="Auto Planner"
        title="Cabin Rules"
        description="Vehicle allocation per cabin group and flight class — per source system"
        actions={
          <Button
            variant="secondary"
            onClick={refresh}
            loading={rulesQuery.isFetching && !rulesQuery.isLoading}
            aria-label="Refresh"
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
        }
      />

      <Card>
        <div className="flex flex-wrap gap-4 items-center">
          <Select
            label="Source system"
            value={source || effectiveSource}
            onChange={(e) => { setSource(e.target.value); setInitialized(''); }}
            options={(sourceSystems ?? []).map((s) => ({ value: s.value, label: s.value }))}
          />
          {effectiveSource && !isConfigured && !rulesQuery.isLoading && (
            <div className="mt-4 w-full rounded-xl border border-dashed border-ops-line bg-ops-card2/50 px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex-1">
                <p className="text-sm font-medium text-text-primary">Not configured</p>
                <p className="text-xs text-text-secondary mt-0.5">
                  <span className="font-mono">{effectiveSource}</span> has no cabin rule configuration — the planner will refuse every plan from this source.
                </p>
              </div>
              <Button size="sm" onClick={() => initMutation.mutate()} loading={initMutation.isPending}>
                Initialize from defaults
              </Button>
            </div>
          )}
        </div>
      </Card>

      {rulesQuery.isError && (
        <div className="p-3 rounded-lg bg-danger-soft border border-danger/20 text-sm text-danger" role="alert">
          {errorMessage(rulesQuery.error, 'Failed to load cabin rules')}
        </div>
      )}

      {!effectiveSource && (
        <Card className="border-dashed">
          <div className="flex flex-col items-center py-10 gap-3 text-center">
            <div className="w-12 h-12 rounded-xl bg-ops-card2 flex items-center justify-center">
              <Layers className="h-5 w-5 text-text-tertiary" />
            </div>
            <p className="text-sm text-text-secondary">Select a source system above to view its cabin rules.</p>
          </div>
        </Card>
      )}

      {groups.map((g, gIdx) => (
        <GroupCard
          key={g.id}
          g={g}
          vehicles={vehicles}
          source_system={effectiveSource}
          onChange={(patch) => updateGroup(gIdx, patch)}
          onMoveVehicle={(vIdx, dir) => moveVehicle(gIdx, vIdx, dir)}
          onRemoveVehicle={(code) => removeVehicle(gIdx, code)}
          onAddVehicle={(code) => addVehicle(gIdx, code)}
          onVehicleLimit={(vIdx, field, value) => setVehicleLimit(gIdx, vIdx, field, value)}
          onDelete={() => deleteMutation.mutate(g.id)}
          onSave={() => saveMutation.mutate({ g, idx: gIdx })}
          saving={savingIdx === gIdx && saveMutation.isPending}
        />
      ))}

    </div>
  );
}
