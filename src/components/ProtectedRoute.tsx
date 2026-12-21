import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { Spin } from "antd";
import { BrandMark } from "./ui";

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredRole?: "admin" | "staff";
  isAuthenticate?: boolean;
}

export const FullScreenLoader: React.FC<{ label?: string }> = ({ label = "Loading…" }) => (
  <div className="soft-canvas flex min-h-screen flex-col items-center justify-center gap-5">
    <BrandMark size={48} className="animate-pulse" />
    <div className="flex items-center gap-3 text-sm text-slate-500">
      <Spin size="small" /> {label}
    </div>
  </div>
);

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  requiredRole,
  isAuthenticate = true,
}) => {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <FullScreenLoader />;

  if (isAuthenticate) {
    if (!user) {
      return <Navigate to="/login" state={{ from: location }} replace />;
    }
    if (requiredRole && user.role !== requiredRole) {
      return <Navigate to="/dashboard" replace />;
    }
  } else if (user && location.pathname === "/login") {
    return <Navigate to="/dashboard" state={{ from: location }} replace />;
  }

  return <>{children}</>;
};
