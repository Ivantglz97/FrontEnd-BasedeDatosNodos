import { mostrarFecha, posiciones } from "../api/api";
import { horaCortaCDMX } from "./fechas";

const cerrarEpisodio = (ep) => ({
  latitud: ep.latitud,
  longitud: ep.longitud,
  inicio: mostrarFecha(ep.inicio),
  fin: mostrarFecha(ep.fin),
  cantidad: ep.cantidad,
});

/**
 * Analiza GET /posiciones en streaming por páginas (máx. 5000 filas por petición)
 * para no guardar decenas de miles de registros en memoria reactiva.
 */
export async function analizarPosiciones(
  { tren, desde, hasta },
  { signal, onProgreso, maxPaginas = 15 } = {}
) {
  const inicioMs = new Date(desde).getTime();
  const finSolicitadoMs = new Date(hasta).getTime();
  const finEfectivoMs = Math.min(finSolicitadoMs, Date.now());
  const duracionMs = Math.max(0, finEfectivoMs - inicioMs);

  const pasoMs =
    duracionMs <= 2 * 3600_000
      ? 30_000
      : duracionMs <= 12 * 3600_000
        ? 60_000
        : duracionMs <= 24 * 3600_000
          ? 120_000
          : Math.ceil(duracionMs / 720);

  const numCubetas = duracionMs > 0 ? Math.ceil(duracionMs / pasoMs) : 0;
  const cubetas = Array.from({ length: numCubetas }, () => ({
    validas: 0,
    sinSenal: 0,
  }));

  let total = 0;
  let validas = 0;
  let sinSenal = 0;
  let fallosSinCoordenada = 0;
  let ultimoValido = null;
  let episodioActual = null;
  const fallosMapa = [];

  let cursor;
  let paginas = 0;
  let truncado = false;

  do {
    const res = await posiciones(
      { tren, desde, hasta, limite: 5000, cursor },
      signal
    );
    paginas += 1;

    for (const p of res.posiciones) {
      total += 1;
      const horaMs = new Date(p.recibidoEn).getTime();

      if (numCubetas > 0 && horaMs >= inicioMs && horaMs < finEfectivoMs) {
        const idx = Math.floor((horaMs - inicioMs) / pasoMs);
        if (idx >= 0 && idx < numCubetas) {
          if (p.gpsValido) cubetas[idx].validas += 1;
          else cubetas[idx].sinSenal += 1;
        }
      }

      if (p.gpsValido) {
        validas += 1;
        if (p.latitud !== null && p.longitud !== null) {
          ultimoValido = { latitud: p.latitud, longitud: p.longitud };
          if (episodioActual) {
            fallosMapa.push(cerrarEpisodio(episodioActual));
            episodioActual = null;
          }
        }
      } else {
        sinSenal += 1;
        if (ultimoValido) {
          const mismoCorte =
            episodioActual && horaMs - episodioActual.finMs <= 60_000;
          if (mismoCorte) {
            episodioActual.fin = p.recibidoEn;
            episodioActual.finMs = horaMs;
            episodioActual.cantidad += 1;
          } else {
            if (episodioActual) fallosMapa.push(cerrarEpisodio(episodioActual));
            episodioActual = {
              latitud: ultimoValido.latitud,
              longitud: ultimoValido.longitud,
              inicio: p.recibidoEn,
              fin: p.recibidoEn,
              finMs: horaMs,
              cantidad: 1,
            };
          }
        } else {
          fallosSinCoordenada += 1;
        }
      }
    }

    cursor = res.siguiente;
    if (onProgreso) onProgreso({ paginas, filas: total });
    if (cursor && paginas >= maxPaginas) {
      truncado = true;
      break;
    }
  } while (cursor);

  if (episodioActual) fallosMapa.push(cerrarEpisodio(episodioActual));

  const lineaTiempo =
    total === 0
      ? []
      : cubetas.map((c, idx) => {
          const tInicio = new Date(inicioMs + idx * pasoMs).toISOString();
          const tFin = new Date(
            Math.min(inicioMs + (idx + 1) * pasoMs, finEfectivoMs)
          ).toISOString();
          const estado = c.sinSenal > 0 ? 0 : c.validas > 0 ? 1 : null;
          return {
            horaCorta: horaCortaCDMX(tInicio),
            rangoLabel: `${mostrarFecha(tInicio)} – ${horaCortaCDMX(tFin)}`,
            estado,
            validas: c.validas,
            sinSenal: c.sinSenal,
          };
        });

  return {
    total,
    validas,
    sinSenal,
    fallosMapa,
    fallosSinCoordenada,
    lineaTiempo,
    truncado,
    paginas,
    pasoSegundos: Math.round(pasoMs / 1000),
  };
}