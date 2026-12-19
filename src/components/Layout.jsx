import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  MdLogout,
  MdOutlineSpaceDashboard,
  MdOutlineTableChart,
} from "react-icons/md";
import { useAuth } from "../context/AuthContext";
import logoTren from "../assets/logo_tren.svg";
import "../styles/Dashboard.css";
import "../styles/gps-extras.css";

export default function Layout({ titulo, children }) {
  const navigate = useNavigate();
  const { usuario, salir } = useAuth();
  const [menuAbierto, setMenuAbierto] = useState(window.innerWidth > 1024);

  const manejarSalida = () => {
    salir();
    navigate("/login", { replace: true });
  };

  return (
    <div className="layout-dashboard">
      <header className="topbar-global">
        <div className="topbar-izq">
          <button
            type="button"
            className="btn-menu"
            onClick={() => setMenuAbierto((v) => !v)}
            aria-label={menuAbierto ? "Ocultar menú" : "Mostrar menú"}
          >
            {menuAbierto ? "✕" : "≡"}
          </button>
          {!menuAbierto && (
            <div className="logo-topbar-flotante">
              <img
                src={logoTren}
                alt="Logo"
                style={{ width: "28px", height: "28px", borderRadius: "4px" }}
              />
              <span className="logo-topbar-texto">Histórico de Nodos GPS</span>
            </div>
          )}
        </div>

        <div className="topbar-centro">
          <span>{titulo}</span>
        </div>

        <div className="topbar-der">
          <span className="texto-admin" style={{ marginRight: "1rem" }}>
            {usuario}
          </span>
          <button
            type="button"
            onClick={manejarSalida}
            className="btn-estilo-cristal btn-cerrar-sesion"
          >
            <span className="texto-cerrar-sesion">CERRAR SESIÓN</span>
            <MdLogout size={20} className="icono-cerrar-sesion" />
          </button>
        </div>
      </header>

      <div className="contenedor-inferior">
        <aside className={`sidebar-cristal ${menuAbierto ? "abierta" : "cerrada"}`}>
          <div className="sidebar-logo">
            <img
              src={logoTren}
              alt="Logo tren ligero"
              className="svg-logo"
              style={{ width: "32px", height: "32px", borderRadius: "6px" }}
            />
            <h3 style={{ margin: 0, fontSize: "1rem" }}>Histórico de Nodos GPS</h3>
          </div>

          <nav className="sidebar-menu">
            <NavLink
              to="/dashboard"
              className={({ isActive }) => `menu-item ${isActive ? "activo" : ""}`}
            >
              <MdOutlineSpaceDashboard size={20} /> Dashboard
            </NavLink>
            <NavLink
              to="/datos"
              className={({ isActive }) => `menu-item ${isActive ? "activo" : ""}`}
            >
              <MdOutlineTableChart size={20} /> Histórico y Exportación
            </NavLink>
          </nav>
        </aside>

        <main className={`contenido-dashboard ${menuAbierto ? "con-menu" : "sin-menu"}`}>
          {children}
        </main>
      </div>
    </div>
  );
}