import { useEffect, useState } from "react";

export default function useBloqMayus() {
  const [activo, setActivo] = useState(false);

  useEffect(() => {
    const actualizar = (e) => {
      if (typeof e.getModifierState === "function") {
        setActivo(e.getModifierState("CapsLock"));
      }
    };
    window.addEventListener("keydown", actualizar);
    window.addEventListener("keyup", actualizar);
    return () => {
      window.removeEventListener("keydown", actualizar);
      window.removeEventListener("keyup", actualizar);
    };
  }, []);

  return activo;
}