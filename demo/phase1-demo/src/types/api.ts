export type PageMeta = {
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
  numberOfElements: number;
};

export type ApiError = {
  code: string;
  messageKey: string;
  message: string;
  details?: { field: string; messageKey: string; message: string }[];
};

export type Envelope<T> = {
  success: boolean;
  data: T | null;
  error: ApiError | null;
  meta: PageMeta | null;
  timestamp: string;
  traceId: string;
};

export type Page<T> = { items: T[]; meta: PageMeta };
