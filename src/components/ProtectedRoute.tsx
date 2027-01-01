import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { isAdminRole, isOwnerRole, type UserRole } from '@/types/domain';

interface ProtectedRouteProps {
  allowedRoles: UserRole[];
  ownerOnly?: boolean;
  children: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  allowedRoles,
  ownerOnly = false,
  children,
}) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="page-container">
        <div className="card">Verifying session...</div>
      </div>
    );
  }

  if (!user) {
    const adminRoute = allowedRoles.some((r) => isAdminRole(r)) && !allowedRoles.includes('student');
    return <Navigate to={adminRoute ? '/admin/login' : '/login'} state={{ from: location.pathname }} replace />;
  }

  if (ownerOnly && !isOwnerRole(user.role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  const hasRole =
    allowedRoles.includes(user.role) ||
    (allowedRoles.includes('admin') && isAdminRole(user.role)) ||
    (allowedRoles.includes('owner_admin') && isOwnerRole(user.role));

  if (!hasRole) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <>{children}</>;
};
