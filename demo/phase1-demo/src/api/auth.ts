import { apiClient } from './client';
import { Envelope } from '@/types/api';
import { unwrap } from './envelope';
import type { UserProfile } from '@/store/auth';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export type LoginResponse = {
  accessToken: string;
  accessTokenExpiresIn: number;
  user: UserProfile;
};

const login = (req: { username: string; password: string }) =>
  apiClient.post<Envelope<LoginResponse>>('/auth/login', req)
    .then((r) => unwrap(r.data));

const logout = () =>
  apiClient.post<Envelope<void>>('/auth/logout').then((r) => r.data);

const fetchMe = () =>
  apiClient.get<Envelope<UserProfile>>('/auth/me').then((r) => unwrap(r.data));

const changePassword = (req: {
  oldPassword: string; newPassword: string; confirmPassword: string;
}) => apiClient.post<Envelope<void>>('/auth/change-password', req).then((r) => r.data);

export const useLoginMutation = () => useMutation({ mutationFn: login });

export const useLogoutMutation = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: logout,
    onSuccess: () => qc.clear(),
  });
};

export const useMe = (enabled: boolean) =>
  useQuery({
    queryKey: ['auth', 'me'],
    queryFn: fetchMe,
    enabled,
    retry: false,
  });

export const useChangePasswordMutation = () =>
  useMutation({ mutationFn: changePassword });
