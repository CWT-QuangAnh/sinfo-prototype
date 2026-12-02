import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../client';
import { Envelope } from '@/types/api';
import { unwrap } from '../envelope';
import { Component } from '../master/components';

/**
 * Components on the IQC whitelist (iqc_component_registry), for the "Mã linh kiện" filter on the IQC
 * detail screens. Unlike the master `useComponentsOptions` (ALL active components, incl. those the OQC
 * ETL auto-provisioned), this returns only components whose normalized code matches an ACTIVE registry
 * entry. Rows keep the full Component shape and the option value stays `id`, so the panes' existing
 * `componentId` filter round-trip is unchanged.
 */
export const iqcComponentOptionsKey = ['iqc', 'component-options'] as const;

export const useIqcComponentOptions = () =>
  useQuery({
    queryKey: iqcComponentOptionsKey,
    queryFn: () =>
      apiClient
        .get<Envelope<Component[]>>('/iqc/component-options')
        .then((r) => unwrap(r.data)),
  });
