import { Envelope, Page } from '@/types/api';

export class ApiErrorObject extends Error {
  constructor(
    public code: string,
    public messageKey: string,
    message: string,
    public details?: { field: string; messageKey: string; message: string }[],
    public status?: number,
  ) {
    super(message);
  }
}

export function unwrap<T>(env: Envelope<T>): T {
  if (env.success && env.data !== null) return env.data;
  if (env.error) {
    throw new ApiErrorObject(env.error.code, env.error.messageKey,
      env.error.message, env.error.details);
  }
  return env.data as T;
}

export function unwrapPage<T>(env: Envelope<T[]>): Page<T> {
  if (!env.success || env.data === null || !env.meta) {
    throw new ApiErrorObject(env.error?.code || 'UNKNOWN',
      env.error?.messageKey || '', env.error?.message || 'Unknown');
  }
  return { items: env.data, meta: env.meta };
}
