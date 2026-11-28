import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { LoadingSpinner } from '../common/LoadingSpinner';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: string[];
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, allowedRoles }) => {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center">
        <LoadingSpinner />
        <p className="mt-3 text-sm text-slate-400">Verifying session...</p>
      </div>
    );
  }

  // Not authenticated
  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Role authorization check
  if (allowedRoles && allowedRoles.length > 0) {
    const userRole = user.role;
    const isAuthorized = allowedRoles.some((r) => {
      if (r === 'TRAINING_CENTRE') {
        return userRole === 'TRAINING_CENTRE' || userRole === 'TRAINING_CENTRE_ADMIN';
      }
      return userRole === r;
    });

    if (!isAuthorized) {
      return <Navigate to="/unauthorized" replace />;
    }
  }

  return <>{children}</>;
};

