import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { autoVehicleApi, vehicleMappingApi, errorMessage } from '@/lib/api';
import { CM_PROVIDER_OPTIONS } from '@/lib/providers';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input, Select } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';
import type { AutoVehicle, VehicleTypeMapping } from '@/types';

// ── Vehicle form ──────────────────────────────────────────────────────────────

interface VehicleForm {
  code: string; name: string; seats: string;
  cost: string; tie_break: string; luggage: string; is_active: boolean;
}
const EMPTY_V: VehicleForm = { code: '', name: '', seats: '', cost: '', tie_break: '100', luggage: '0', is_active: true };

function toVehiclePayload(f: VehicleForm) {
  return { code: f.code.trim(), name: f.name.trim(), seats: Number(f.seats), cost: Number(f.cost), tie_break: Number(f.tie_break), luggage: Number(f.luggage), is_active: f.is_active };
}

// ── Mapping form ─────────────────────────────────────────────────────────────

interface MappingForm { cm_provider: string; cm_vehicle_code: string; }
const EMPTY_M: MappingForm = { cm_provider: 'ride', cm_vehicle_code: '' };

// ── Inline mappings panel ─────────────────────────────────────────────────────

function MappingsPanel({
  vehicleCode, mappings, isLoading,
  onAdd, onDelete,
}: {
  vehicleCode: string;
  mappings: VehicleTypeMapping[];
  isLoading: boolean;
  onAdd: (vehicleCode: string) => void;
  onDelete: (m: VehicleTypeMapping) => void;
}) {
  const mine = mappings.filter((m) => m.source_vehicle_type === vehicleCode);
  const cmLabel = (v: string) => CM_PROVIDER_OPTIONS.find((o) => o.value === v)?.label ?? v;

  return (
    <div className="bg-ops-bg border-t border-border px-6 py-3">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-semibold text-text-tertiary uppercase tracking-wide">CM Mappings</span>
        <Button size="sm" variant="secondary" onClick={() => onAdd(vehicleCode)}>
          <Plus className="h-3 w-3 mr-1" />Add mapping
        </Button>
      </div>
      {isLoading ? (
        <p className="text-xs text-text-tertiary py-2">Loading…</p>
      ) : mine.length === 0 ? (
        <p className="text-xs text-text-tertiary py-2">
          No mappings yet — add one for each CM provider that uses this vehicle type.
        </p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-text-tertiary border-b border-border">
              <th className="pb-1 font-medium w-32">CM Provider</th>
              <th className="pb-1 font-medium">CM Vehicle Code</th>
              <th className="pb-1 w-10" />
            </tr>
          </thead>
          <tbody>
            {mine.map((m) => (
              <tr key={m.id} className="border-b border-border/50 last:border-0 hover:bg-ops-card/40 transition-colors">
                <td className="py-1.5 pr-4">
                  <Badge variant="info" size="sm">{cmLabel(m.cm_provider)}</Badge>
                </td>
                <td className="py-1.5 font-mono text-xs text-text-primary">{m.cm_vehicle_code}</td>
                <td className="py-1.5 text-right">
                  <button
                    onClick={() => onDelete(m)}
                    className="p-1 rounded hover:bg-danger-soft text-text-tertiary hover:text-danger transition-colors"
                    aria-label="Delete mapping"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function AutoVehiclesPage() {
  const qc = useQueryClient();
  const { addToast } = useToast();

  const vehiclesQ = useQuery({ queryKey: ['auto-vehicles'], queryFn: () => autoVehicleApi.list({}).then((r) => r.data), staleTime: 30_000 });
  const mappingsQ = useQuery({ queryKey: ['vehicle-mappings'], queryFn: () => vehicleMappingApi.list().then((r) => r.data), staleTime: 30_000 });

  const vehicles: AutoVehicle[] = vehiclesQ.data ?? [];
  const mappings: VehicleTypeMapping[] = mappingsQ.data ?? [];

  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const toggleExpand = (code: string) => setExpanded((s) => { const n = new Set(s); n.has(code) ? n.delete(code) : n.add(code); return n; });

  // Vehicle modal
  const [vOpen, setVOpen] = useState(false);
  const [vEditing, setVEditing] = useState<AutoVehicle | null>(null);
  const [vForm, setVForm] = useState<VehicleForm>(EMPTY_V);
  const [vError, setVError] = useState('');
  const setV = <K extends keyof VehicleForm>(k: K, v: VehicleForm[K]) => setVForm((f) => ({ ...f, [k]: v }));

  const openCreateV = () => { setVEditing(null); setVForm(EMPTY_V); setVError(''); setVOpen(true); };
  const openEditV = (v: AutoVehicle) => { setVEditing(v); setVForm({ code: v.code, name: v.name, seats: String(v.seats), cost: String(v.cost), tie_break: String(v.tie_break), luggage: String(v.luggage), is_active: v.is_active }); setVError(''); setVOpen(true); };

  const saveV = useMutation({
    mutationFn: () => vEditing
      ? autoVehicleApi.update(vEditing.id, toVehiclePayload(vForm))
      : autoVehicleApi.create(toVehiclePayload(vForm)),
    onSuccess: () => {
      addToast({ type: 'success', title: vEditing ? 'Vehicle updated' : 'Vehicle created' });
      setVOpen(false);
      qc.invalidateQueries({ queryKey: ['auto-vehicles'] });
    },
    onError: (err) => setVError(errorMessage(err, 'Failed to save vehicle')),
  });

  const submitV = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vForm.code.trim()) return setVError('Code is required');
    if (!vForm.name.trim()) return setVError('Name is required');
    if (!vForm.seats) return setVError('Seats is required');
    if (!vForm.cost) return setVError('Cost is required');
    setVError('');
    saveV.mutate();
  };

  // Vehicle delete
  const [vRemoving, setVRemoving] = useState<AutoVehicle | null>(null);
  const deleteV = useMutation({
    mutationFn: (v: AutoVehicle) => autoVehicleApi.delete(v.id),
    onSuccess: (_d, v) => { addToast({ type: 'success', title: 'Vehicle deleted', message: v.code }); setVRemoving(null); qc.invalidateQueries({ queryKey: ['auto-vehicles'] }); },
    onError: (err) => { addToast({ type: 'error', title: 'Could not delete', message: errorMessage(err) }); setVRemoving(null); },
  });

  // Mapping modal
  const [mOpen, setMOpen] = useState(false);
  const [mVehicleCode, setMVehicleCode] = useState('');
  const [mForm, setMForm] = useState<MappingForm>(EMPTY_M);
  const [mError, setMError] = useState('');
  const setM = <K extends keyof MappingForm>(k: K, v: MappingForm[K]) => setMForm((f) => ({ ...f, [k]: v }));

  const openAddMapping = (code: string) => { setMVehicleCode(code); setMForm(EMPTY_M); setMError(''); setMOpen(true); };

  const saveM = useMutation({
    mutationFn: () => vehicleMappingApi.create({ source_vehicle_type: mVehicleCode, cm_provider: mForm.cm_provider, cm_vehicle_code: mForm.cm_vehicle_code.trim() }),
    onSuccess: () => {
      addToast({ type: 'success', title: 'Mapping added' });
      setMOpen(false);
      qc.invalidateQueries({ queryKey: ['vehicle-mappings'] });
    },
    onError: (err) => setMError(errorMessage(err, 'Failed to save mapping')),
  });

  const submitM = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mForm.cm_vehicle_code.trim()) return setMError('CM vehicle code is required');
    setMError('');
    saveM.mutate();
  };

  // Mapping delete
  const [mRemoving, setMRemoving] = useState<VehicleTypeMapping | null>(null);
  const deleteM = useMutation({
    mutationFn: (m: VehicleTypeMapping) => vehicleMappingApi.delete(m.id),
    onSuccess: (_d, m) => { addToast({ type: 'success', title: 'Mapping deleted', message: m.cm_vehicle_code }); setMRemoving(null); qc.invalidateQueries({ queryKey: ['vehicle-mappings'] }); },
    onError: (err) => { addToast({ type: 'error', title: 'Could not delete', message: errorMessage(err) }); setMRemoving(null); },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Auto Planner"
        title="Vehicles"
        description="Vehicle catalogue and CM code mappings"
        actions={<Button onClick={openCreateV}><Plus className="h-4 w-4 mr-2" />Add vehicle</Button>}
      />

      {(vehiclesQ.isError || mappingsQ.isError) && (
        <div className="p-3 rounded-lg bg-danger-soft border border-danger/20 text-sm text-danger">
          {errorMessage(vehiclesQ.error ?? mappingsQ.error, 'Failed to load data')}
        </div>
      )}

      <Card padding="none">
        {vehiclesQ.isLoading ? (
          <div className="py-16 text-center text-sm text-text-tertiary">Loading…</div>
        ) : vehicles.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-14 text-center">
            <p className="text-sm font-medium text-text-secondary">No vehicles yet</p>
            <p className="text-xs text-text-tertiary max-w-xs">Without vehicles, the planner uses its built-in defaults. Add vehicles here to control which types are offered.</p>
            <Button onClick={openCreateV}>Add the first vehicle</Button>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-ops-bg">
              <tr className="text-left text-xs text-text-tertiary">
                <th className="px-4 py-3 font-medium w-8" />
                <th className="px-4 py-3 font-medium">Code</th>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Seats</th>
                <th className="px-4 py-3 font-medium">Cost</th>
                <th className="px-4 py-3 font-medium">Tie-break</th>
                <th className="px-4 py-3 font-medium">Luggage</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Mappings</th>
                <th className="px-4 py-3 w-20" />
              </tr>
            </thead>
            <tbody>
              {vehicles.map((v) => {
                const isOpen = expanded.has(v.code);
                const mapCount = mappings.filter((m) => m.source_vehicle_type === v.code).length;
                return (
                  <>
                    <tr
                      key={v.id}
                      className={`border-b border-border hover:bg-ops-card/40 transition-colors${isOpen ? ' bg-ops-card/20' : ''}`}
                    >
                      <td className="px-4 py-3">
                        <button
                          onClick={() => toggleExpand(v.code)}
                          className="p-0.5 rounded text-text-tertiary hover:text-text-primary transition-colors"
                          aria-label={isOpen ? 'Collapse' : 'Expand'}
                        >
                          {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                        </button>
                      </td>
                      <td className="px-4 py-3 font-mono font-medium text-text-primary">{v.code}</td>
                      <td className="px-4 py-3 text-text-primary">{v.name}</td>
                      <td className="px-4 py-3 text-text-secondary">{v.seats}</td>
                      <td className="px-4 py-3 text-text-secondary">{v.cost}</td>
                      <td className="px-4 py-3 text-text-secondary">{v.tie_break}</td>
                      <td className="px-4 py-3 text-text-secondary">{v.luggage}</td>
                      <td className="px-4 py-3">
                        <Badge variant={v.is_active ? 'success' : 'secondary'}>{v.is_active ? 'Active' : 'Inactive'}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => toggleExpand(v.code)}
                          className="text-xs text-text-tertiary hover:text-brand-blue transition-colors"
                        >
                          {mapCount} mapping{mapCount !== 1 ? 's' : ''}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="sm" onClick={() => openEditV(v)} aria-label={`Edit ${v.code}`}><Pencil className="h-3.5 w-3.5" /></Button>
                          <Button variant="ghost" size="sm" onClick={() => setVRemoving(v)} aria-label={`Delete ${v.code}`}><Trash2 className="h-3.5 w-3.5 text-danger" /></Button>
                        </div>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr key={`${v.id}-mappings`} className="border-b border-border">
                        <td colSpan={10} className="p-0">
                          <MappingsPanel
                            vehicleCode={v.code}
                            mappings={mappings}
                            isLoading={mappingsQ.isLoading}
                            onAdd={openAddMapping}
                            onDelete={setMRemoving}
                          />
                        </td>
                      </tr>
                    )}
                  </>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>

      {/* Vehicle modal */}
      <Modal isOpen={vOpen} onClose={() => !saveV.isPending && setVOpen(false)} title={vEditing ? `Edit ${vEditing.code}` : 'Add vehicle'} size="md">
        <form onSubmit={submitV} className="space-y-4" noValidate>
          {vError && <div className="p-3 rounded-lg bg-danger-soft border border-danger/20 text-sm text-danger">{vError}</div>}
          <Input label="Code" value={vForm.code} onChange={(e) => setV('code', e.target.value)} disabled={!!vEditing} placeholder="e.g. sedan" helperText="Lower-case letters, digits and _ only. Cannot be changed after creation." />
          <Input label="Name" value={vForm.name} onChange={(e) => setV('name', e.target.value)} placeholder="e.g. Sedan" />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Seats" type="number" value={vForm.seats} onChange={(e) => setV('seats', e.target.value)} />
            <Input label="Cost weight" type="number" step="0.01" value={vForm.cost} onChange={(e) => setV('cost', e.target.value)} helperText="Relative weight; higher = more expensive" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Tie-break order" type="number" value={vForm.tie_break} onChange={(e) => setV('tie_break', e.target.value)} helperText="Lower wins a tie" />
            <Input label="Luggage capacity" type="number" value={vForm.luggage} onChange={(e) => setV('luggage', e.target.value)} />
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" className="h-4 w-4 accent-[#072D62]" checked={vForm.is_active} onChange={(e) => setV('is_active', e.target.checked)} />
            <span className="text-sm text-text-primary">Active</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setVOpen(false)} disabled={saveV.isPending}>Cancel</Button>
            <Button type="submit" loading={saveV.isPending}>{vEditing ? 'Save changes' : 'Create vehicle'}</Button>
          </div>
        </form>
      </Modal>

      {/* Mapping modal */}
      <Modal isOpen={mOpen} onClose={() => !saveM.isPending && setMOpen(false)} title={`Add CM mapping — ${mVehicleCode}`} description="Map this vehicle code to the name each channel manager uses for it." size="sm">
        <form onSubmit={submitM} className="space-y-4" noValidate>
          {mError && <div className="p-3 rounded-lg bg-danger-soft border border-danger/20 text-sm text-danger">{mError}</div>}
          <Select
            label="CM provider"
            value={mForm.cm_provider}
            onChange={(e) => setM('cm_provider', e.target.value)}
            options={CM_PROVIDER_OPTIONS}
          />
          <Input label="CM vehicle code" value={mForm.cm_vehicle_code} onChange={(e) => setM('cm_vehicle_code', e.target.value)} placeholder="e.g. Sedan" helperText="Exactly what this CM expects in the vehicle type field" />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setMOpen(false)} disabled={saveM.isPending}>Cancel</Button>
            <Button type="submit" loading={saveM.isPending}>Add mapping</Button>
          </div>
        </form>
      </Modal>

      {/* Vehicle delete confirm */}
      <ConfirmDialog
        isOpen={!!vRemoving}
        title="Delete vehicle?"
        message={<>Delete <strong>{vRemoving?.code}</strong>? This also removes all its CM mappings. Priority rules referencing this vehicle type will need to be updated.</>}
        confirmLabel="Delete vehicle"
        danger
        loading={deleteV.isPending}
        onConfirm={() => vRemoving && deleteV.mutate(vRemoving)}
        onCancel={() => setVRemoving(null)}
      />

      {/* Mapping delete confirm */}
      <ConfirmDialog
        isOpen={!!mRemoving}
        title="Delete mapping?"
        message={<>Remove the <strong>{mRemoving?.cm_provider}</strong> mapping for <strong>{mRemoving?.source_vehicle_type}</strong>?</>}
        confirmLabel="Delete"
        danger
        loading={deleteM.isPending}
        onConfirm={() => mRemoving && deleteM.mutate(mRemoving)}
        onCancel={() => setMRemoving(null)}
      />
    </div>
  );
}
