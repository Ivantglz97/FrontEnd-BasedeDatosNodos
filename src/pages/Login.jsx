import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { MdVisibility, MdVisibilityOff, MdWarningAmber } from "react-icons/md";
import { useAuth } from "../context/AuthContext";
import { sesion } from "../api/api";
import useBloqMayus from "../hooks/useBloqMayus";
import logoTren from "../assets/logo_tren.svg";
import "../styles/Login.css";

export default function Login() {
  const navigate = useNavigate();
  const { usuario: sesionActiva, avisoSesion, entrar } = useAuth();
  const capsLock = useBloqMayus();

  const [mostrarPassword, setMostrarPassword] = useState(false);
  const [usuario, setUsuario] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [cargando, setCargando] = useState(false);
  const [errorMensaje, setErrorMensaje] = useState("");

  if (sesionActiva && sesion()) {
    return <Navigate to="/dashboard" replace />;
  }

  const manejarIngreso = async (e) => {
    e.preventDefault();
    setCargando(true);
    setErrorMensaje("");

    try {
      await entrar(usuario.trim(), contrasena);
      navigate("/dashboard", { replace: true });
    } catch (error) {
      setErrorMensaje(error.message || "No se pudo iniciar sesión.");
    } finally {
      setCargando(false);
    }
  };

  const mensajeVisible = errorMensaje || avisoSesion;

  return (
    <div className="pagina-login">
      <header className="login-top-bar">
        <div className="login-logo">
          <img src={logoTren} alt="Logo tren ligero" className="svg-logo" />
        </div>
      </header>

      <main className="contenedor-tarjeta">
        <div className="tarjeta-login">
          <div className="login-imagen" />

          <div className="login-formulario-contenedor">
            <div className="encabezado-login">
              <h2>Iniciar Sesión</h2>
              <p>Histórico de Nodos GPS — Tren Ligero</p>
            </div>

            <form className="formulario-cristal" onSubmit={manejarIngreso}>
              {mensajeVisible && (
                <div className="alerta-login-error" role="alert">
                  {mensajeVisible}
                </div>
              )}

              <div className="grupo-input">
                <label htmlFor="usuario">Usuario</label>
                <input
                  id="usuario"
                  type="text"
                  placeholder="Tu usuario"
                  value={usuario}
                  onChange={(e) => setUsuario(e.target.value)}
                  required
                  autoComplete="username"
                />
              </div>

              <div className="grupo-input">
                <label htmlFor="contrasena">Contraseña</label>
                <div className="input-password-contenedor">
                  <input
                    id="contrasena"
                    type={mostrarPassword ? "text" : "password"}
                    placeholder="Contraseña..."
                    value={contrasena}
                    onChange={(e) => setContrasena(e.target.value)}
                    required
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    className="boton-ojo"
                    onClick={() => setMostrarPassword((v) => !v)}
                    aria-label={mostrarPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                  >
                    {mostrarPassword ? <MdVisibilityOff size={20} /> : <MdVisibility size={20} />}
                  </button>
                </div>

                <div
                  aria-live="polite"
                  style={{
                    color: "#ffb74d",
                    fontSize: "0.8rem",
                    display: "flex",
                    alignItems: "center",
                    gap: "4px",
                    marginTop: "8px",
                    visibility: capsLock ? "visible" : "hidden",
                  }}
                >
                  <MdWarningAmber size={16} /> Bloq Mayús está activado
                </div>
              </div>

              <button
                type="submit"
                className="boton-enviar"
                disabled={cargando}
                style={{ opacity: cargando ? 0.7 : 1 }}
              >
                {cargando ? "Ingresando..." : "Ingresar"}
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}