import { Navigate, Outlet } from 'react-router-dom';
import { useAuthStore, UserProfile } from '@/store/auth';
import { useMe } from '@/api/auth';
import { useEffect } from 'react';

type Props = { roles?: UserProfile['role'][] };

export default function ProtectedRoute({ roles }: Props) {
  const { accessToken, user, setUser } = useAuthStore();
  const { data, isLoading, isError } = useMe(!!accessToken && !user);

  useEffect(() => { if (data) setUser(data); }, [data, setUser]);

  if (!accessToken) return <Navigate to="/login" replace />;
  if (isLoading) return <div className="p-8">Loading...</div>;
  if (isError) return <Navigate to="/login" replace />;
  if (roles && user && !roles.includes(user.role)) return <Navigate to="/" replace />;

  return <Outlet />;
}
