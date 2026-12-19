// src/components/RutaProtegida.jsx
import { Navigate, Outlet } from "react-router-dom";
import { sesion } from "../api/api";
import { useAuth } from "../context/AuthContext";

export default function RutaProtegida() {
  const { usuario } = useAuth();
  if (!usuario || !sesion()) {
    return <Navigate to="/login" replace />;
  }
  return <Outlet />;
}