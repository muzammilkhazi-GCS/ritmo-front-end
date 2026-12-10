import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { RefreshCw, ScrollText } from 'lucide-react';
import { auditApi } from '@/lib/api';
import { formatDateTime } from '@/lib/utils';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input, Select } from '@/components/ui/Input';
import { Table, Column, Pagination } from '@/components/ui/Table';
import type { AuditEntry } from '@/types';

const ACTION_OPTIONS = [
  { value: '', label: 'All actions' },
  { value: 'create',  label: 'Create' },
  { value: 'update',  label: 'Update' },
  { value: 'delete',  label: 'Delete' },
  { value: 'retry',   label: 'Retry' },
  { value: 'action',  label: 'Action' },
];

const ACTION_VARIANT: Record<string, 'success' | 'navy' | 'danger' | 'warning' | 'gold' | 'secondary'> = {
  create: 'success',
  update: 'navy',
  delete: 'danger',
  retry:  'warning',
  action: 'gold',
};

const LIMIT = 50;

export default function AuditLog() {
  const [username, setUsername]       = useState('');
  const [resourceType, setResourceType] = useState('');
  const [action, setAction]           = useState('');
  const [fromDate, setFromDate]       = useState('');
  const [toDate, setToDate]           = useState('');
  const [page, setPage]               = useState(1);

  const hasFilters = !!(username || resourceType || action || fromDate || toDate);

  const params = {
    ...(username      && { username }),
    ...(resourceType  && { resource_type: resourceType }),
    ...(action        && { action }),
    ...(fromDate      && { from_date: new Date(fromDate).toISOString() }),
    ...(toDate        && { to_date:   new Date(toDate).toISOString() }),
    page,
    limit: LIMIT,
  };

  const q = useQuery({
    queryKey: ['audit-log', params],
    queryFn: () => auditApi.list(params).then((r) => r!.data),
    placeholderData: (prev) => prev,
  });

  const rows: AuditEntry[] = q.data?.items ?? [];
  const total = q.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / LIMIT));

  const reset = () => {
    setUsername(''); setResourceType(''); setAction('');
    setFromDate(''); setToDate(''); setPage(1);
  };

  const columns: Column<AuditEntry>[] = [
    {
      key: 'created_at',
      header: 'Time',
      render: (r) => (
        <span className="font-mono text-xs text-text-secondary whitespace-nowrap">
          {formatDateTime(r.created_at)}
        </span>
      ),
    },
    {
      key: 'username',
      header: 'User',
      render: (r) => <span className="font-semibold text-text-primary">{r.username}</span>,
    },
    {
      key: 'action',
      header: 'Action',
      render: (r) => (
        <Badge variant={ACTION_VARIANT[r.action] ?? 'secondary'} size="sm">
          {r.action}
        </Badge>
      ),
    },
    {
      key: 'resource_type',
      header: 'Resource',
      render: (r) => (
        <span className="font-mono text-xs text-text-secondary">{r.resource_type}</span>
      ),
    },
    {
      key: 'resource_id',
      header: 'ID',
      render: (r) => (
        <span className="font-mono text-xs text-text-tertiary">{r.resource_id ?? '—'}</span>
      ),
    },
    {
      key: 'description',
      header: 'Description',
      render: (r) => (
        <span className="text-text-secondary">{r.description ?? '—'}</span>
      ),
    },
  ];

  return (
    <div className="space-y-6 animate-rise-in">
      <PageHeader
        eyebrow="Administration"
        title="Audit Log"
        description="Every config change made through the console — who changed what and when."
        actions={
          <Button
            variant="secondary"
            onClick={() => q.refetch()}
            loading={q.isFetching && !q.isLoading}
            aria-label="Refresh"
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
        }
      />

      <Card>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <Input
            label="Username"
            placeholder="Search by user…"
            value={username}
            onChange={(e) => { setUsername(e.target.value); setPage(1); }}
          />
          <Input
            label="Resource type"
            placeholder="e.g. auto_vehicle"
            value={resourceType}
            onChange={(e) => { setResourceType(e.target.value); setPage(1); }}
          />
          <Select
            label="Action"
            value={action}
            onChange={(e) => { setAction(e.target.value); setPage(1); }}
            options={ACTION_OPTIONS}
          />
          <Input
            label="From"
            type="datetime-local"
            value={fromDate}
            onChange={(e) => { setFromDate(e.target.value); setPage(1); }}
          />
          <Input
            label="To"
            type="datetime-local"
            value={toDate}
            onChange={(e) => { setToDate(e.target.value); setPage(1); }}
          />
        </div>
        {hasFilters && (
          <div className="mt-3 flex justify-end">
            <Button variant="ghost" size="sm" onClick={reset}>Clear filters</Button>
          </div>
        )}
      </Card>

      {q.isError && (
        <div className="p-3 rounded-lg bg-danger-soft border border-danger/20 text-sm text-danger" role="alert">
          Failed to load audit log entries. Please try again.
        </div>
      )}

      <Card padding="none">
        <Table
          columns={columns}
          data={rows}
          isLoading={q.isLoading}
          keyExtractor={(r) => String(r.id)}
          emptyContent={
            <div className="flex flex-col items-center justify-center py-16 gap-3">
              <div className="w-12 h-12 rounded-xl bg-ops-card2 flex items-center justify-center">
                <ScrollText className="h-5 w-5 text-text-tertiary" />
              </div>
              <div className="text-center">
                <p className="text-sm font-medium text-text-secondary">
                  {hasFilters ? 'No entries match your filters' : 'No log entries yet'}
                </p>
                {!hasFilters && (
                  <p className="text-xs text-text-tertiary mt-1 max-w-xs">
                    Entries appear here as users create, update or delete config records.
                  </p>
                )}
              </div>
              {hasFilters && (
                <Button variant="ghost" size="sm" onClick={reset}>Clear filters</Button>
              )}
            </div>
          }
        />
      </Card>

      <div className="flex items-center justify-between">
        <p className="text-xs text-text-tertiary">
          {total > 0 ? `${total.toLocaleString()} entr${total === 1 ? 'y' : 'ies'} total` : ''}
        </p>
        <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
      </div>
    </div>
  );
}
