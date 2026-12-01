import { useEffect, useState } from 'react';
import { AxiosError } from 'axios';
import { apiClient } from '@/api/client';
import { ApiErrorObject } from '@/api/envelope';
import { useAuthStore } from '@/store/auth';
import { Envelope } from '@/types/api';

/**
 * Rehydrate the in-memory session once on app boot.
 *
 * WHY: the access token lives only in zustand (no localStorage — see store/auth.ts),
 * so a reload, a bookmarked URL, or typing a route directly starts with
 * accessToken=null. ProtectedRoute would then bounce to /login immediately, before
 * any protected API call could trigger the interceptor's 401-refresh path.
 *
 * The refresh token lives in an httpOnly cookie that DOES survive a reload, so we
 * POST /auth/refresh at startup: on success we seed the access token (the session is
 * restored); on a 401/403 we stay logged out and let ProtectedRoute redirect. A token
 * already in memory (e.g. just logged in) needs no rehydrate.
 *
 * UNREACHABLE != LOGGED OUT: reloading during a backend restart (the jar swap in
 * docs/deploy-windows.md §10, or `nssm restart`) makes nginx answer /auth/refresh with
 * 502 for the 20-60s Spring Boot + Flyway take to come up. Treating that like an
 * expired session bounced a still-valid session to /login and made operators retype
 * their password after every deploy — the session was never gone, the app just gave up
 * on the first failure. So only an explicit 401/403 (the server saying the cookie is no
 * good) ends the session; a transport failure or 5xx is retried until BOOT_GRACE_MS.
 *
 * Returns false until the attempt settles — callers gate route rendering on it so
 * ProtectedRoute never decides against a not-yet-rehydrated session. During a retry we
 * stay not-ready, so the app holds its loading state instead of flashing /login.
 *
 * SINGLE-FLIGHT: React 18 StrictMode double-invokes this effect on mount in dev,
 * and the `cancelled` flag below only suppresses the stale state write — it does
 * NOT abort the in-flight request. Two concurrent POST /auth/refresh would then go
 * out carrying the SAME cookie (the rotated one hasn't been received yet). The
 * backend rotates refresh tokens single-use and treats a concurrent reuse as token
 * theft, revoking the entire family — which kills the freshly-issued cookie and
 * bounces the NEXT reload to /login. Sharing one module-level in-flight promise
 * across all callers guarantees exactly one rotation per boot.
 */
let inFlightRefresh: Promise<string | null> | null = null;

/** Longest backend restart we ride out before giving up and showing /login. */
const BOOT_GRACE_MS = 90_000;
const MAX_RETRY_DELAY_MS = 8_000;

/**
 * The status the server actually answered with, or undefined when the request never got
 * one (backend down, DNS/socket failure). A failing /auth/refresh surfaces two shapes:
 * an enveloped error becomes ApiErrorObject (client.ts maps it), while nginx's plain-HTML
 * 502 has no envelope and rejects as a raw AxiosError.
 */
function httpStatus(err: unknown): number | undefined {
  if (err instanceof ApiErrorObject) return err.status;
  return (err as AxiosError)?.response?.status;
}

/** Only the server rejecting the cookie ends the session. Everything else is transport. */
function isSessionRejected(err: unknown): boolean {
  const status = httpStatus(err);
  return status === 401 || status === 403;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function refreshWithBootGrace(): Promise<string | null> {
  const deadline = Date.now() + BOOT_GRACE_MS;
  for (let attempt = 0; ; attempt++) {
    try {
      const resp = await apiClient.post<Envelope<{ accessToken: string }>>('/auth/refresh');
      return resp.data.data?.accessToken ?? null;
    } catch (err) {
      if (isSessionRejected(err)) return null;
      const delay = Math.min(1_000 * 2 ** attempt, MAX_RETRY_DELAY_MS);
      if (Date.now() + delay >= deadline) return null;
      await sleep(delay);
    }
  }
}

function bootstrapRefresh(): Promise<string | null> {
  if (!inFlightRefresh) {
    inFlightRefresh = refreshWithBootGrace().finally(() => {
      inFlightRefresh = null;
    });
  }
  return inFlightRefresh;
}

export function useBootstrapAuth(): boolean {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    if (useAuthStore.getState().accessToken) {
      setReady(true);
      return;
    }

    bootstrapRefresh().then((token) => {
      if (cancelled) return;
      if (token) useAuthStore.getState().setAccessToken(token);
      setReady(true);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  return ready;
}
