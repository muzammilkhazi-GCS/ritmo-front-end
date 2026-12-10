import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw, RotateCcw } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Input';
import { Table, Column, Pagination } from '@/components/ui/Table';
import { Badge } from '@/components/ui/Badge';
import { useToast } from '@/components/ui/Toast';
import { auditApi, callbackOutboxApi, errorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/utils';
import type { CallbackOutbox } from '@/types';

const LIMIT = 50;

const STATUS_VARIANT: Record<string, 'success' | 'warning' | 'danger' | 'secondary'> = {
  pending: 'warning',
  sent: 'success',
  dead: 'danger',
};

export default function CallbackOutboxPage() {
  const { addToast } = useToast();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);

  const listKey = ['callback-outbox', status, page];
  const list = useQuery({
    queryKey: listKey,
    queryFn: () =>
      callbackOutboxApi.list({ status: status || undefined, page, limit: LIMIT }).then((r) => r.data),
  });
  const rows = list.data?.items ?? [];
  const total = list.data?.total ?? 0;

  const retryMutation = useMutation({
    mutationFn: (id: number) => callbackOutboxApi.retry(id).then((r) => r.data),
    onSuccess: (_d, id) => {
      addToast({ type: 'success', title: 'Callback queued for retry' });
      queryClient.invalidateQueries({ queryKey: ['callback-outbox'] });
      auditApi.log({ action: 'retry', resource_type: 'callback_outbox', resource_id: id, description: `Retried dead callback outbox entry ${id}` });
    },
    onError: (err) =>
      addToast({ type: 'error', title: 'Retry failed', message: errorMessage(err) }),
  });

  const columns: Column<CallbackOutbox>[] = [
    { key: 'id', header: 'ID', render: (r) => r.id },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <Badge variant={STATUS_VARIANT[r.status] ?? 'secondary'}>{r.status}</Badge>
      ),
    },
    { key: 'request_ref', header: 'Request ref', render: (r) => <span className="font-mono text-xs">{r.request_ref}</span> },
    { key: 'source_system', header: 'Source', render: (r) => r.source_system ?? '—' },
    { key: 'attempts', header: 'Tries', render: (r) => r.attempts },
    {
      key: 'next_attempt_at',
      header: 'Next try',
      render: (r) => (r.next_attempt_at ? formatDateTime(r.next_attempt_at) : '—'),
    },
    {
      key: 'last_error',
      header: 'Last error',
      render: (r) =>
        r.last_error ? (
          <span className="text-xs text-red-600 truncate max-w-xs block" title={r.last_error}>
            {r.last_error.slice(0, 80)}{r.last_error.length > 80 ? '…' : ''}
          </span>
        ) : (
          '—'
        ),
    },
    { key: 'created_at', header: 'Created', render: (r) => formatDateTime(r.created_at) },
    {
      key: '_actions',
      header: '',
      className: 'text-right',
      render: (r) =>
        r.status === 'dead' ? (
          <Button
            variant="secondary"
            size="sm"
            loading={retryMutation.isPending}
            onClick={() => retryMutation.mutate(r.id)}
          >
            <RotateCcw className="h-3 w-3 mr-1" />
            Retry
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-6 animate-rise-in">
      <PageHeader
        eyebrow="Operations"
        title="Callback Outbox"
        description="CM updates waiting to be delivered to IRROPS instances"
        actions={
          <Button
            variant="secondary"
            onClick={() => list.refetch()}
            loading={list.isFetching && !list.isLoading}
            aria-label="Refresh"
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
        }
      />

      <Card>
        <div className="flex gap-4 items-end">
          <Select
            label="Status filter"
            value={status}
            onChange={(e) => { setStatus(e.target.value); setPage(1); }}
            options={[
              { value: '', label: 'All statuses' },
              { value: 'pending', label: 'Pending' },
              { value: 'sent', label: 'Sent' },
              { value: 'dead', label: 'Dead' },
            ]}
          />
          <div className="flex gap-3 pb-1 text-sm text-text-secondary">
            {(['pending', 'sent', 'dead'] as const).map((s) => (
              <span key={s}>
                <Badge variant={STATUS_VARIANT[s]}>{s}</Badge>
              </span>
            ))}
          </div>
        </div>
      </Card>

      {list.isError && (
        <div className="p-3 rounded-lg bg-danger-soft border border-danger/20 text-sm text-danger" role="alert">
          {errorMessage(list.error, 'Failed to load callback outbox')}
        </div>
      )}

      <Card padding="none">
        <Table
          columns={columns}
          data={rows}
          isLoading={list.isLoading}
          keyExtractor={(r) => String(r.id)}
          emptyMessage="No callbacks match this filter"
        />
      </Card>
      <Pagination
        currentPage={page}
        totalPages={Math.max(1, Math.ceil(total / LIMIT))}
        onPageChange={setPage}
      />

      <p className="text-xs text-text-tertiary">
        Dead = failed {'>'}= max delivery attempts. Use Retry to reset to pending and attempt again.
        Without rows, IRROPS instances receive updates immediately (no queuing needed).
      </p>
    </div>
  );
}
