import { ResourcePage, FieldDef } from '@/components/resource/ResourcePage';
import { Badge } from '@/components/ui/Badge';
import type { SourceSystemInfo } from '@/types';
import { CM_PROVIDER_OPTIONS } from '@/lib/providers';
import { getCMProviderLabel } from '@/lib/utils';

const fields: FieldDef[] = [
  {
    key: 'value',
    label: 'Key',
    required: true,
    placeholder: 'e.g. 7e_irrops',
    help: 'Lower-case letters, digits, underscores and hyphens only. Must also be registered in the backend routing config for dispatch to work.',
  },
  {
    key: 'label',
    label: 'Display name',
    placeholder: 'e.g. 7E IRROPS',
    help: 'Optional friendly name shown in dropdowns',
  },
  {
    key: 'cm_provider',
    label: 'Default CM provider',
    type: 'select',
    required: true,
    options: CM_PROVIDER_OPTIONS,
    help: 'Which channel manager handles bookings from this source system by default',
  },
  {
    key: 'sync_dispatch',
    label: 'Synchronous dispatch',
    type: 'checkbox',
    defaultValue: false,
    help: 'If enabled, dispatch waits for the CM response in the same request (instead of scheduling a background job)',
  },
];

export default function SourceSystemsPage() {
  return (
    <ResourcePage<SourceSystemInfo>
      eyebrow="Routing"
      title="Source Systems"
      description="Systems that send bookings to RITMO — determines the default CM and dispatch mode"
      noun="Source system"
      endpoint="/admin/source-systems"
      updateMethod="patch"
      emptyHint="Register each system that sends bookings (e.g. AI IRROPS, EY Class). After adding one here, also register it in the backend routing configuration so dispatch works end-to-end."
      fields={fields}
      columns={[
        {
          key: 'value',
          header: 'Key',
          render: (r) => (
            <div>
              <span className="font-mono font-medium">{r.value}</span>
              {r.label && <div className="text-xs text-text-secondary">{r.label}</div>}
            </div>
          ),
        },
        { key: 'cm_provider', header: 'Default CM', render: (r) => getCMProviderLabel(r.cm_provider) },
        {
          key: 'sync_dispatch',
          header: 'Dispatch',
          render: (r) => (
            <Badge variant={r.sync_dispatch ? 'info' : 'secondary'}>
              {r.sync_dispatch ? 'Sync' : 'Scheduled'}
            </Badge>
          ),
        },
      ]}
    />
  );
}
