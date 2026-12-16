import { Navigate, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useAuth } from '../auth/AuthContext';

type Props = {
  children: ReactNode;
  requireAdmin?: boolean;
};

// Redirects unauthenticated visitors to /login and non-admins away from /admin.
export function ProtectedRoute({ children, requireAdmin = false }: Props) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <p className="muted">Загрузка…</p>;

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (requireAdmin && user.role !== 'ADMIN') {
    return <Navigate to="/account" replace />;
  }

  return <>{children}</>;
}