import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';
import { canOpen, firstPage, navigationFor, type Access } from '@/components/layout/nav';

export interface MyAccess {
  username: string;
  email: string;
  is_admin: boolean;
  allowed_pages: string[] | null;
  /** null = all vehicle codes visible; [] = none; [...] = only listed codes */
  allowed_vehicle_codes: string[] | null;
  /** null = all vendors visible; [] = none; [...] = only listed vendor IDs */
  allowed_vendor_ids: number[] | null;
}

export const accessKey = ['my-access'] as const;

/** Who is signed in and which pages they were given. Re-checked periodically so changes made by an admin apply. */
export function useAccess() {
  const query = useQuery({
    queryKey: accessKey,
    queryFn: () => api.get<MyAccess>('/admin/me/access').then((r) => r.data),
    staleTime: 60_000,
    refetchInterval: 60_000,
  });

  const access = useMemo<Access | null>(
    () => (query.data ? { isAdmin: query.data.is_admin, allowedPages: query.data.allowed_pages } : null),
    [query.data]
  );

  return {
    me: query.data ?? null,
    access,
    isLoading: query.isLoading,
    isError: query.isError,
    groups: access ? navigationFor(access) : [],
    canOpen: (pathname: string) => (access ? canOpen(access, pathname) : false),
    home: access ? firstPage(access) : null,
  };
}
