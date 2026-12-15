'use client';

import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';

/**
 * State hook initialized from `?search=` query param and automatically
 * synced when `?search=` changes externally (e.g. from Header global search).
 */
export function useSyncedUrlSearch(initialFallback = '') {
  const searchParams = useSearchParams();
  const urlSearch = searchParams.get('search') ?? initialFallback;
  const [search, setSearch] = useState(urlSearch);
  const prevUrlSearchRef = useRef(urlSearch);

  useEffect(() => {
    if (prevUrlSearchRef.current !== urlSearch) {
      prevUrlSearchRef.current = urlSearch;
      setSearch(urlSearch);
    }
  }, [urlSearch]);

  return [search, setSearch] as const;
}

/**
 * Notifies a callback when `?search=` changes (used by multi-tab pages).
 */
export function useUrlSearchListener(onUrlSearch: (query: string) => void) {
  const searchParams = useSearchParams();
  const urlSearch = searchParams.get('search') ?? '';
  const prevUrlSearchRef = useRef<string | null>(null);

  useEffect(() => {
    if (prevUrlSearchRef.current === null) {
      prevUrlSearchRef.current = urlSearch;
      if (urlSearch) onUrlSearch(urlSearch);
      return;
    }
    if (prevUrlSearchRef.current !== urlSearch) {
      prevUrlSearchRef.current = urlSearch;
      onUrlSearch(urlSearch);
    }
  }, [urlSearch, onUrlSearch]);

  return urlSearch;
}
