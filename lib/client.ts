'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export class ApiClientError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function api<T>(url: string, options: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = options;
  const init: RequestInit = {
    ...rest,
    headers: {
      ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(headers || {}),
    },
    cache: 'no-store',
  };
  if (json !== undefined) init.body = JSON.stringify(json);

  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    throw new ApiClientError(0, 'Cannot reach the server. Check your connection and try again.');
  }

  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json') ? await response.json().catch(() => null) : null;

  if (!response.ok) {
    const message =
      (payload && typeof payload === 'object' && 'error' in payload && String(payload.error)) ||
      `Request failed (${response.status}). Please try again.`;
    if (response.status === 401 && typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
      window.location.href = '/login';
    }
    throw new ApiClientError(response.status, message);
  }
  return payload as T;
}

export function useApi<T>(url: string | null, options: { refreshInterval?: number } = {}) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(url));
  const urlRef = useRef(url);
  urlRef.current = url;

  const refresh = useCallback(
    async (quiet = false) => {
      const target = urlRef.current;
      if (!target) return;
      if (!quiet) setLoading(true);
      try {
        const next = await api<T>(target);
        if (urlRef.current === target) {
          setData(next);
          setError(null);
        }
      } catch (err) {
        if (urlRef.current === target) setError(err instanceof Error ? err.message : 'Could not load data.');
      } finally {
        if (urlRef.current === target) setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!url) {
      setData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    setData(null);
    void refresh(false);
    const timer = options.refreshInterval ? window.setInterval(() => void refresh(true), options.refreshInterval) : null;
    const onFocus = () => {
      if (document.visibilityState === 'visible') void refresh(true);
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      if (timer) window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, options.refreshInterval, refresh]);

  return { data, error, loading, refresh, setData };
}
