import { todasLasPosiciones } from "../api/api";

const FORMATO_PARTES_CDMX = new Intl.DateTimeFormat("en-GB", {
  timeZone: "America/Mexico_City",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function separarFechaHoraCDMX(iso) {
  const partes = {};
  for (const p of FORMATO_PARTES_CDMX.formatToParts(new Date(iso))) {
    partes[p.type] = p.value;
  }
  return {
    fecha: `${partes.day}/${partes.month}/${partes.year}`,
    hora: `${partes.hour}:${partes.minute}:${partes.second}`,
  };
}

const escaparCelda = (valor) => {
  if (valor === null || valor === undefined) return "";
  const texto = String(valor);
  return /[",\n\r]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
};

export async function exportarPosicionesCSV(filtros, { signal, onProgreso } = {}) {
  const encabezados = [
    "Fecha",
    "Hora",
    "longitude",
    "latitude",
    "velocidad",
    "idTren",
  ];
  const lineas = [encabezados.join(",")];
  let filas = 0;

  for await (const p of todasLasPosiciones(filtros, signal)) {
    const { fecha, hora } = separarFechaHoraCDMX(p.recibidoEn);
    const conGps = p.gpsValido && p.latitud != null && p.longitud != null;

    lineas.push(
      [
        escaparCelda(fecha),
        escaparCelda(hora),
        escaparCelda(conGps ? p.longitud : "nan"),
        escaparCelda(conGps ? p.latitud : "nan"),
        escaparCelda(p.velocidad ?? ""),
        escaparCelda(p.tren),
      ].join(",")
    );

    filas += 1;
    if (filas % 5000 === 0 && onProgreso) onProgreso(filas);
  }

  if (onProgreso) onProgreso(filas);
  if (filas === 0) return 0;

  const blob = new Blob([lineas.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const etiquetaTren = filtros.tren ? `tren_${filtros.tren}` : "todos";
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = `historico_gps_${etiquetaTren}_${filtros.desde.slice(0, 10)}.csv`;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  URL.revokeObjectURL(url);
  return filas;
}