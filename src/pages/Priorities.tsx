import { useMemo, useState } from 'react';
import { ResourcePage, FieldDef, RowAction } from '@/components/resource/ResourcePage';
import { Badge } from '@/components/ui/Badge';
import { PriorityRule, PriorityRuleCheck } from '@/types';
import { getCMProviderLabel, getSourceSystemLabel } from '@/lib/utils';
import { CM_PROVIDER_OPTIONS } from '@/lib/providers';
import { priorityApi, errorMessage } from '@/lib/api';
import { useSourceSystems } from '@/lib/queries';
import { useAccess } from '@/lib/access';

export default function PrioritiesPage() {
  const [checkResults, setCheckResults] = useState<Record<number, PriorityRuleCheck | 'loading' | string>>({});
  const { data: sourceSystems } = useSourceSystems();
  const { me } = useAccess();
  const allowedVendorIds = me?.allowed_vendor_ids ?? null;

  const fields = useMemo<FieldDef[]>(() => [
    {
      key: 'source_system',
      label: 'Source system',
      type: 'select',
      required: true,
      optionsFrom: { endpoint: '/admin/source-systems', value: 'value', label: (s) => s.label || getSourceSystemLabel(s.value) },
    },
    { key: 'airline', label: 'Airline code', required: true, placeholder: 'e.g. AI' },
    { key: 'airport_code', label: 'Airport (IATA)', placeholder: 'Blank = any airport', help: 'An airport-specific rule wins over a blank one at the same tier' },
    { key: 'vehicle_type', label: 'Vehicle type', placeholder: 'Blank = any vehicle type', help: 'A vehicle-type-specific rule wins over a blank one at the same tier' },
    { key: 'priority_order', label: 'Priority tier', type: 'number', required: true, help: '1 is tried first; later tiers are failover' },
    {
      key: 'cm_provider',
      label: 'CM provider',
      type: 'select',
      required: true,
      options: CM_PROVIDER_OPTIONS,
      resetOnChange: ['vendor_id'],
    },
    {
      key: 'vendor_id',
      label: 'Vendor',
      type: 'select',
      help: allowedVendorIds !== null
        ? `Showing ${allowedVendorIds.length} vendor(s) you have been granted access to`
        : 'Only active vendors of the selected CM are listed',
      optionsFrom: {
        endpoint: '/vendors',
        value: 'id',
        label: (v) => `${v.name} (${v.code})`,
        filter: (v, form) =>
          v.is_active &&
          (v.cm_provider ?? '').toLowerCase() === (form.cm_provider ?? '').toLowerCase() &&
          (allowedVendorIds === null || allowedVendorIds.includes(v.id)),
      },
    },
    { key: 'waiting_time_seconds', label: 'Wait before failover (s)', type: 'number', required: true },
    { key: 'modify_cutoff_seconds', label: 'Modify cut-off (s)', type: 'number', required: true },
  ], [allowedVendorIds]);
  const ssLabel = (key: string | null | undefined) => {
    if (!key) return '—';
    const found = sourceSystems?.find((s) => s.value === key.toLowerCase());
    return found?.label || getSourceSystemLabel(key.toLowerCase());
  };

  const checkAction: RowAction<PriorityRule> = {
    label: 'Check',
    run: async (rule) => {
      setCheckResults((prev) => ({ ...prev, [rule.id]: 'loading' }));
      try {
        const res = await priorityApi.check(rule.id);
        setCheckResults((prev) => ({ ...prev, [rule.id]: res.data }));
      } catch (err) {
        setCheckResults((prev) => ({ ...prev, [rule.id]: errorMessage(err) }));
      }
      return undefined;
    },
  };

  function CheckResult({ id }: { id: number }) {
    const result = checkResults[id];
    if (!result) return null;
    if (result === 'loading') return <span className="text-xs text-text-secondary animate-pulse">Checking…</span>;
    if (typeof result === 'string') return <span className="text-xs text-red-600">{result}</span>;
    return (
      <span className="text-xs space-x-1">
        {result.tenant_code && <span className="font-mono">{result.tenant_code}</span>}
        {result.is_ride && result.free_count !== null && (
          <Badge variant={result.free_count > 0 ? 'success' : 'danger'}>
            {result.free_count} free
          </Badge>
        )}
        {result.is_ride && result.free_count === null && result.error && (
          <span className="text-red-600">{result.error.slice(0, 60)}</span>
        )}
        {!result.is_ride && result.tenant_code && (
          <span className="text-text-secondary">(not RIDE)</span>
        )}
        {!result.tenant_code && <span className="text-text-secondary">no vendor</span>}
      </span>
    );
  }

  return (
    <ResourcePage<PriorityRule>
      title="Priority Rules"
      description="Which channel manager to try, in what order, per source system, airline and airport"
      noun="Rule"
      endpoint="/admin/priority-rules"
      emptyHint="A rule says which channel manager to try first (and which to fail over to) for a source system, airline and airport. Without one, dispatch lookups return 404."
      updateMethod="patch"
      rowActions={[checkAction]}
      fields={fields}
      columns={[
        { key: 'source_system', header: 'Source', render: (r) => ssLabel(r.source_system) },
        { key: 'airline', header: 'Airline', render: (r) => <span className="font-mono">{r.airline}</span> },
        { key: 'airport_code', header: 'Airport', render: (r) => (r.airport_code ? <span className="font-mono">{r.airport_code}</span> : <Badge variant="secondary">Any</Badge>) },
        { key: 'vehicle_type', header: 'Vehicle', render: (r) => (r.vehicle_type ? <span className="font-mono">{r.vehicle_type}</span> : <Badge variant="secondary">Any</Badge>) },
        { key: 'priority_order', header: 'Tier', render: (r) => <Badge variant="info">#{r.priority_order}</Badge> },
        { key: 'cm_provider', header: 'CM', render: (r) => getCMProviderLabel(r.cm_provider) },
        { key: 'vendor', header: 'Vendor', render: (r) => (r.vendor_name ? `${r.vendor_name} (${r.vendor_code})` : '—') },
        {
          key: 'check',
          header: 'Check result',
          render: (r) => <CheckResult id={r.id} />,
        },
        { key: 'waiting_time_seconds', header: 'Wait', render: (r) => `${r.waiting_time_seconds}s` },
        { key: 'modify_cutoff_seconds', header: 'Modify cut-off', render: (r) => `${r.modify_cutoff_seconds}s` },
      ]}
    />
  );
}
