import { useQuery } from '@tanstack/react-query';
import { ResourcePage, FieldDef } from '@/components/resource/ResourcePage';
import type { AutoSetting, AutoSettingKey } from '@/types';
import { autoSettingApi } from '@/lib/api';

const STATIC_FIELDS: FieldDef[] = [
  {
    key: 'key',
    label: 'Key',
    type: 'select',
    required: true,
    createOnly: true,
    options: [], // filled dynamically below
  },
  { key: 'value', label: 'Value', required: true, placeholder: 'e.g. 30 or true' },
  { key: 'description', label: 'Description', placeholder: '(optional note)' },
];

export default function AutoSettingsPage() {
  const { data: keys } = useQuery({
    queryKey: ['auto-setting-keys'],
    queryFn: () => autoSettingApi.listKeys().then((r) => r.data),
    staleTime: 10 * 60_000,
  });

  const fields: FieldDef[] = STATIC_FIELDS.map((f) => {
    if (f.key !== 'key') return f;
    return {
      ...f,
      options: (keys ?? []).map((k: AutoSettingKey) => ({
        value: k.key,
        label: `${k.key} — ${k.description}`,
      })),
    };
  });

  return (
    <ResourcePage<AutoSetting>
      eyebrow="Auto Planner"
      title="Settings"
      description="Planner scalars that override the server defaults (PLAN_CONFIG)"
      noun="Setting"
      endpoint="/admin/auto-planner/settings"
      updateMethod="patch"
      emptyHint="Without settings, the planner uses the server's built-in defaults. Add a row here to override a specific scalar for all source systems."
      fields={fields}
      columns={[
        { key: 'key', header: 'Key', render: (s) => <span className="font-mono">{s.key}</span> },
        { key: 'value', header: 'Value', render: (s) => <span className="font-mono">{s.value}</span> },
        {
          key: 'description',
          header: 'Description',
          render: (s) => {
            const known = (keys ?? []).find((k: AutoSettingKey) => k.key === s.key);
            return s.description || known?.description || '—';
          },
        },
      ]}
    />
  );
}
