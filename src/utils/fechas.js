const OFFSET_CDMX_MS = 6 * 60 * 60 * 1000; // UTC-6 todo el año
const DIA_MS = 24 * 60 * 60 * 1000;

export const INICIO_HISTORICO_TEXTO = "16/12/2026 23:26 (centro de México)";

/** Date ms -> "YYYY-MM-DDTHH:mm" en hora del centro de México */
export function aInputCDMX(fechaMs) {
  return new Date(fechaMs - OFFSET_CDMX_MS).toISOString().slice(0, 16);
}

/** Atajos listos para <input type="datetime-local"> (hasta exclusivo) */
export function rangoAtajo(tipo) {
  const ahoraMs = Date.now();
  const hoyCDMX = aInputCDMX(ahoraMs).slice(0, 10);

  if (tipo === "ultima_hora") {
    return {
      desde: aInputCDMX(ahoraMs - 60 * 60 * 1000),
      hasta: aInputCDMX(ahoraMs + 60 * 1000), // +1 min porque `hasta` no se incluye
    };
  }

  const medianocheHoyMs = new Date(`${hoyCDMX}T00:00:00-06:00`).getTime();

  if (tipo === "hoy") {
    return {
      desde: aInputCDMX(medianocheHoyMs),
      hasta: aInputCDMX(medianocheHoyMs + DIA_MS),
    };
  }

  if (tipo === "ayer") {
    return {
      desde: aInputCDMX(medianocheHoyMs - DIA_MS),
      hasta: aInputCDMX(medianocheHoyMs),
    };
  }

  return { desde: "", hasta: "" };
}

/** Valida orden y máximo de 31 días */
export function validarRango(desdeLocal, hastaLocal) {
  if (!desdeLocal || !hastaLocal) {
    return "Selecciona la fecha y hora de inicio y de fin.";
  }
  const inicio = new Date(`${desdeLocal.slice(0, 16)}:00-06:00`).getTime();
  const fin = new Date(`${hastaLocal.slice(0, 16)}:00-06:00`).getTime();
  if (Number.isNaN(inicio) || Number.isNaN(fin)) {
    return "Las fechas ingresadas no son válidas.";
  }
  if (inicio >= fin) {
    return "La fecha 'Desde' debe ser anterior a la fecha 'Hasta'.";
  }
  if (fin - inicio > 31 * DIA_MS) {
    return "El rango máximo permitido por consulta es de 31 días.";
  }
  return null;
}

/** Fecha ISO UTC -> "HH:mm" en hora del centro de México para ejes de gráfica */
export const horaCortaCDMX = (iso) =>
  new Date(iso).toLocaleTimeString("es-MX", {
    timeZone: "America/Mexico_City",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });