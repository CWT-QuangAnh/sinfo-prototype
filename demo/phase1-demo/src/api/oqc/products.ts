import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrap } from '../envelope';
import { useQuery } from '@tanstack/react-query';

/** One option of the lots-list "Mã linh kiện" filter, sourced from the oqc_products registry (the
 *  curated whitelist) — every ACTIVE product, not just components that have lots. `customerPartCode`
 *  is the stable, unique value the dropdown filters by (→ GET /oqc/lots?partNo=), matched to the
 *  lot's part_no dash-/case-insensitively on the backend. */
export type OqcProductOption = {
  componentCode: string | null; // registry Mã linh kiện (e.g. "D23A13097013")
  customerPartCode: string; // registry Mã phía KH (e.g. "D02PYJ001") — the filter value/key
  model: string | null;
};

/**
 * ACTIVE oqc_products registry rows for the lots-list "Mã linh kiện" filter. Distinct from
 * `useOqcComponentOptions` (which is scoped to components with lots and drives the SPC selector) —
 * this lists the whole whitelist and never renders a code==code duplicate.
 */
export const useOqcProductOptions = () =>
  useQuery({
    queryKey: ['oqc', 'products', 'options'],
    queryFn: () =>
      apiClient
        .get<Envelope<OqcProductOption[]>>('/oqc/products')
        .then((r) => unwrap(r.data)),
  });
