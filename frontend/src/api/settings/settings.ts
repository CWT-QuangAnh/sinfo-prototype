import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../client';
import { unwrap } from '../envelope';
import { wallQuerySlow } from '../wallQuery';
import { claimKeys } from '@/api/claim/summary';
import { phKeys } from '@/api/ph/summary';
import { Envelope } from '@/types/api';
import type { AlertConfig, DkmtThresholds, IpqcDisplay, MoldDisplay, PhThresholds, QcTarget } from './types';

export const settingsKeys = {
  targets: ['settings', 'targets'] as const,
  alerts: ['settings', 'alerts'] as const,
  phThresholds: ['settings', 'ph-thresholds'] as const,
  moldDisplay: ['settings', 'mold-display'] as const,
  ipqcDisplay: ['settings', 'ipqc-display'] as const,
};

const fetchTargets = () =>
  apiClient.get<Envelope<QcTarget>>('/settings/targets').then((r) => unwrap(r.data));

const saveTargets = (body: QcTarget) =>
  apiClient.put<Envelope<QcTarget>>('/settings/targets', body).then((r) => unwrap(r.data));

const fetchAlerts = () =>
  apiClient.get<Envelope<AlertConfig>>('/settings/alerts').then((r) => unwrap(r.data));

const saveAlerts = (body: AlertConfig) =>
  apiClient.put<Envelope<AlertConfig>>('/settings/alerts', body).then((r) => unwrap(r.data));

export const useTargets = () =>
  useQuery({ queryKey: settingsKeys.targets, queryFn: fetchTargets });

/**
 * Wall-facing read of the same QC targets. Shares {@link settingsKeys.targets} with {@link useTargets}
 * (one cache entry) but polls on the slow wall cadence so the unattended kiosk picks up "Mục tiêu"
 * changes without a page reload. The Settings editor keeps {@link useTargets} (no polling) so an
 * auto-refetch can't clobber an admin's in-progress edits.
 */
export const useWallTargets = () =>
  wallQuerySlow<QcTarget>(settingsKeys.targets, '/settings/targets');

export const useUpdateTargets = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: saveTargets,
    onSuccess: (data) => {
      qc.setQueryData(settingsKeys.targets, data);
      // The claim summary embeds each claim target's operator + value server-side (computed from
      // qc_target), so a saved change must invalidate it — otherwise the wall/claim "Mục tiêu"
      // caption stays stale until that query's slow (60s) poll or a full reload.
      qc.invalidateQueries({ queryKey: claimKeys.summary });
    },
  });
};

export const useAlerts = () =>
  useQuery({ queryKey: settingsKeys.alerts, queryFn: fetchAlerts });

export const useUpdateAlerts = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: saveAlerts,
    onSuccess: (data) => qc.setQueryData(settingsKeys.alerts, data),
  });
};

const fetchDkmtThresholds = () =>
  apiClient.get<Envelope<DkmtThresholds>>('/settings/dkmt-thresholds').then((r) => unwrap(r.data));

const saveDkmtThresholds = (body: DkmtThresholds) =>
  apiClient.put<Envelope<DkmtThresholds>>('/settings/dkmt-thresholds', body).then((r) => unwrap(r.data));

export const useDkmtThresholds = () =>
  useQuery({ queryKey: [...settingsKeys.targets, 'dkmt'] as const, queryFn: fetchDkmtThresholds });

export const useUpdateDkmtThresholds = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: saveDkmtThresholds,
    onSuccess: (data) => qc.setQueryData([...settingsKeys.targets, 'dkmt'], data),
  });
};

const fetchPhThresholds = () =>
  apiClient.get<Envelope<PhThresholds>>('/settings/ph-thresholds').then((r) => unwrap(r.data));

const savePhThresholds = (body: PhThresholds) =>
  apiClient.put<Envelope<PhThresholds>>('/settings/ph-thresholds', body).then((r) => unwrap(r.data));

export const usePhThresholds = () =>
  useQuery({ queryKey: settingsKeys.phThresholds, queryFn: fetchPhThresholds });

export const useUpdatePhThresholds = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: savePhThresholds,
    onSuccess: (data) => {
      qc.setQueryData(settingsKeys.phThresholds, data);
      // The wall readout gets its "(5-9PH)" label AND its red/cyan flag from the PH summary, which
      // the server recomputes from these bounds — stale until its slow poll unless invalidated.
      qc.invalidateQueries({ queryKey: phKeys.summary() });
    },
  });
};

const fetchMoldDisplay = () =>
  apiClient.get<Envelope<MoldDisplay>>('/settings/mold-display').then((r) => unwrap(r.data));

const saveMoldDisplay = (body: MoldDisplay) =>
  apiClient.put<Envelope<MoldDisplay>>('/settings/mold-display', body).then((r) => unwrap(r.data));

export const useMoldDisplay = () =>
  useQuery({ queryKey: settingsKeys.moldDisplay, queryFn: fetchMoldDisplay });

/**
 * Wall-facing read of the same preference. Same cache key as {@link useMoldDisplay} but on the slow
 * wall cadence, so an unattended kiosk picks up a change without a reload — while the Settings
 * editor stays un-polled and cannot have an admin's in-progress choice clobbered.
 */
export const useWallMoldDisplay = () =>
  wallQuerySlow<MoldDisplay>(settingsKeys.moldDisplay, '/settings/mold-display');

export const useUpdateMoldDisplay = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: saveMoldDisplay,
    onSuccess: (data) => qc.setQueryData(settingsKeys.moldDisplay, data),
  });
};

const fetchIpqcDisplay = () =>
  apiClient.get<Envelope<IpqcDisplay>>('/settings/ipqc-display').then((r) => unwrap(r.data));

const saveIpqcDisplay = (body: IpqcDisplay) =>
  apiClient.put<Envelope<IpqcDisplay>>('/settings/ipqc-display', body).then((r) => unwrap(r.data));

/** Settings editor + the /ipqc list read this (no polling, so an in-progress edit is never clobbered). */
export const useIpqcDisplay = () =>
  useQuery({ queryKey: settingsKeys.ipqcDisplay, queryFn: fetchIpqcDisplay });

/** Wall-facing read — same cache key, slow wall cadence, so the kiosk picks up a change unattended. */
export const useWallIpqcDisplay = () =>
  wallQuerySlow<IpqcDisplay>(settingsKeys.ipqcDisplay, '/settings/ipqc-display');

export const useUpdateIpqcDisplay = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: saveIpqcDisplay,
    onSuccess: (data) => qc.setQueryData(settingsKeys.ipqcDisplay, data),
  });
};
