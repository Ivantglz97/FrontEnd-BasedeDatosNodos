// src/context/AuthContext.jsx
import { createContext, useCallback, useContext, useState } from "react";
import {
  ErrorApi,
  cerrarSesion as limpiarSesionApi,
  iniciarSesion,
  sesion,
} from "../api/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(() => sesion()?.usuario ?? null);
  const [avisoSesion, setAvisoSesion] = useState("");

  const entrar = useCallback(async (nombreUsuario, contrasena) => {
    const nombre = await iniciarSesion(nombreUsuario, contrasena);
    setAvisoSesion("");
    setUsuario(nombre);
    return nombre;
  }, []);

  const salir = useCallback((mensaje = "") => {
    limpiarSesionApi();
    setAvisoSesion(mensaje);
    setUsuario(null);
  }, []);

  const manejarError401 = useCallback(
    (error) => {
      if (error instanceof ErrorApi && error.estado === 401) {
        salir("Tu sesión venció o dejó de ser válida. Inicia sesión de nuevo.");
        return true;
      }
      return false;
    },
    [salir]
  );

  return (
    <AuthContext.Provider value={{ usuario, avisoSesion, entrar, salir, manejarError401 }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);