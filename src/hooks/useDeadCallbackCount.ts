import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';

/** Polls dead-callback count every 60 s. Returns 0 on any error (e.g. insufficient access). */
export function useDeadCallbackCount(enabled: boolean) {
  const { data } = useQuery({
    queryKey: ['dead-callback-count'],
    queryFn: () =>
      api
        .get<{ total: number }>('/admin/callback-outbox', { params: { status: 'dead', limit: 1 } })
        .then((r) => r.data.total)
        .catch(() => 0),
    enabled,
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
  return data ?? 0;
}
