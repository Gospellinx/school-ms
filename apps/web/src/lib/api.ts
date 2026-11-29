'use client';

import { useCallback, useEffect, useState } from 'react';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: unknown,
  ) {
    super(message);
  }
}

function messageFrom(body: unknown, fallback: string): string {
  if (body && typeof body === 'object') {
    const b = body as { message?: unknown; issues?: { path: string; message: string }[]; problems?: { message: string }[] };
    if (b.issues?.length) return b.issues.map((i) => (i.path ? `${i.path}: ${i.message}` : i.message)).join('; ');
    if (b.problems?.length) return b.problems.map((p) => p.message).join('; ');
    if (typeof b.message === 'string') return b.message;
  }
  return fallback;
}

let ending = false;

/**
 * The session has ended (expired, or the account is gone after a reseed). Clears the cookie
 * before going to sign in, otherwise the middleware sends the browser straight back to the
 * portal and the page loops on "Loading...".
 */
async function endSession() {
  if (typeof window === 'undefined' || ending) return;
  ending = true;
  await fetch('/session/logout', { method: 'POST' }).catch(() => undefined);
  window.location.href = '/';
}

/** Calls the API through this app's /bff proxy. Redirects to login when the session has ended. */
export async function api<T = unknown>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(`/bff/${path.replace(/^\//, '')}`, {
    method: init?.method ?? 'GET',
    headers: { 'content-type': 'application/json' },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (res.status === 401) await endSession();
  if (!res.ok) throw new ApiError(messageFrom(body, `Request failed (${res.status})`), res.status, body);
  return body as T;
}

/** Sends a file as the raw request body (no base64), with its details in the query string. */
export async function apiUpload<T = unknown>(path: string, file: Blob, query: Record<string, string | number | boolean | undefined | null>): Promise<T> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  const res = await fetch(`/bff/${path.replace(/^\//, '')}?${qs}`, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: file });
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (res.status === 401) await endSession();
  if (!res.ok) throw new ApiError(messageFrom(body, `Upload failed (${res.status})`), res.status, body);
  return body as T;
}

/** Loads `path` (skipped while null) and exposes the data, error and a reload function. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const reload = useCallback(async () => {
    if (!path) {
      setData(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setData(await api<T>(path));
    } catch (e) {
      setError((e as Error).message);
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, error, loading, reload };
}
