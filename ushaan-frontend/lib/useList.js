'use client';

import { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import api from './api';
import { usePortalPage, useSession } from './session';

// Only these two lists can be reused across page visits. Project summaries include money.
const reusable = new Set(['/notices', '/users?view=directory']);

export function ListProvider({ children }) {
  const [client] = useState(() => new QueryClient());
  const user = useSession();
  const id = user?.id;
  const role = user?.role;

  useEffect(() => {
    // Also discard the old session's data when another tab signs out.
    return () => client.removeQueries({ queryKey: [id, role] });
  }, [client, id, role]);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

// Member edits can also change the author shown on a notice.
export function useInvalidateMemberLists() {
  const client = useQueryClient();
  const user = useSession();
  return () => client.invalidateQueries({
    queryKey: [user?.id, user?.role],
    predicate: query => reusable.has(query.queryKey[2]),
  });
}

export function useList(url, enabled = true) {
  const client = useQueryClient();
  const user = usePortalPage();
  const queryKey = [user?.id, user?.role, url];
  const lifetime = reusable.has(url) ? 60_000 : 0;
  const query = useQuery({
    queryKey,
    enabled: !!user && enabled,
    staleTime: lifetime,
    gcTime: lifetime,
    retry: false,
    refetchOnWindowFocus: lifetime > 0,
    refetchOnReconnect: false,
    networkMode: 'always',
    queryFn: async ({ signal }) => {
      const { data } = await api.get(url, { signal });
      const rows = Array.isArray(data) ? data : data?.data;
      if (!Array.isArray(rows)) throw new Error('Invalid list response');
      return rows;
    },
  });

  return {
    initialLoading: enabled && query.isPending,
    loading: enabled && (query.isPending || query.isFetching),
    rows: query.data ?? [],
    error: query.isError,
    retry: () => client.invalidateQueries({ queryKey }),
  };
}
