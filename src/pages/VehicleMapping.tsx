import { ResourcePage, FieldDef } from '@/components/resource/ResourcePage';
import type { VehicleTypeMapping } from '@/types';
import { CM_PROVIDER_OPTIONS } from '@/lib/providers';

const fields: FieldDef[] = [
  { key: 'source_vehicle_type', label: 'RITMO vehicle code', required: true, placeholder: 'e.g. sedan', help: 'The vehicle code as RITMO uses it internally' },
  {
    key: 'cm_provider',
    label: 'CM provider',
    type: 'select',
    required: true,
    options: CM_PROVIDER_OPTIONS,
  },
  { key: 'cm_vehicle_code', label: 'CM vehicle code', required: true, placeholder: 'e.g. Sedan', help: 'The vehicle type name or code as this CM expects it' },
];

export default function VehicleMappingPage() {
  return (
    <ResourcePage<VehicleTypeMapping>
      eyebrow="Auto Planner"
      title="Vehicle Mapping"
      description="Translates RITMO vehicle codes into each channel manager's own vocabulary"
      noun="Mapping"
      endpoint="/admin/vehicle-type-mappings"
      updateMethod="patch"
      emptyHint="Without mappings, RITMO cannot book vehicles with a channel manager. Add one row per RITMO vehicle code per CM provider."
      fields={fields}
      columns={[
        { key: 'source_vehicle_type', header: 'RITMO code', render: (m) => <span className="font-mono">{m.source_vehicle_type}</span> },
        { key: 'cm_provider', header: 'CM', render: (m) => m.cm_provider },
        { key: 'cm_vehicle_code', header: 'CM code', render: (m) => <span className="font-mono">{m.cm_vehicle_code}</span> },
      ]}
    />
  );
}
