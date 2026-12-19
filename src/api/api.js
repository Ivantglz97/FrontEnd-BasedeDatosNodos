const API = (
  import.meta.env.VITE_API_URL || "https://d2fzcrhrnp40pk.cloudfront.net"
).replace(/\/+$/, "");
const CLAVE = "sesion";

export class ErrorApi extends Error {
  constructor(estado, mensaje) {
    super(mensaje);
    this.estado = estado;
  }
}

export function sesion() {
  const s = JSON.parse(sessionStorage.getItem(CLAVE) ?? "null");
  return s && new Date(s.expiraEn) > new Date() ? s : null;
}

export const cerrarSesion = () => sessionStorage.removeItem(CLAVE);

async function pedir(ruta, opciones = {}) {
  let respuesta;
  try {
    respuesta = await fetch(API + ruta, opciones);
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new ErrorApi(0, "No se pudo conectar con el servidor");
  }
  const cuerpo = await respuesta.json().catch(() => null);
  if (!respuesta.ok || !cuerpo) {
    throw new ErrorApi(
      respuesta.status,
      cuerpo?.error ?? "El servicio no está disponible"
    );
  }
  return cuerpo;
}

export async function iniciarSesion(usuario, contrasena) {
  const datos = await pedir("/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ usuario, contrasena }),
  });
  sessionStorage.setItem(CLAVE, JSON.stringify(datos));
  return datos.usuario;
}

/** Consulta con sesión. Un ErrorApi con estado 401 significa que hay que volver al login. */
async function consultar(ruta, parametros = {}, signal) {
  const limpios = Object.entries(parametros).filter(
    ([, v]) => v !== undefined && v !== null && v !== ""
  );
  const query = new URLSearchParams(limpios).toString();
  try {
    return await pedir(query ? `${ruta}?${query}` : ruta, {
      headers: { Authorization: `Bearer ${sesion()?.token ?? ""}` },
      signal,
    });
  } catch (error) {
    if (error.estado === 401) cerrarSesion();
    throw error;
  }
}

export const trenes = (signal) =>
  consultar("/trenes", {}, signal).then((r) => r.trenes);
export const recorrido = (filtros, signal) =>
  consultar("/recorrido", filtros, signal);
export const posiciones = (filtros, signal) =>
  consultar("/posiciones", filtros, signal);

/** Recorre todas las páginas, por ejemplo para exportar a CSV. */
export async function* todasLasPosiciones(filtros, signal) {
  let cursor;
  do {
    const pagina = await posiciones({ ...filtros, limite: 5000, cursor }, signal);
    yield* pagina.posiciones;
    cursor = pagina.siguiente;
  } while (cursor);
}

/** "2026-12-20T06:00" (de un input datetime-local) -> fecha con zona del centro de México */
export const aFechaApi = (local) => `${local.slice(0, 16)}:00-06:00`;

/** Fecha UTC de la API -> texto en hora del centro de México */
const FORMATO_FECHA_CDMX = new Intl.DateTimeFormat("es-MX", {
  timeZone: "America/Mexico_City",
  dateStyle: "short",
  timeStyle: "medium",
  hourCycle: "h23",
});

export const mostrarFecha = (iso) => FORMATO_FECHA_CDMX.format(new Date(iso));

export const transmitiendo = (tren, minutos = 3) =>
  Date.now() - new Date(tren.recibidoEn) < minutos * 60_000;

/** Separa el recorrido en tramos para no unir los huecos. Coordenadas [longitud, latitud]. */
export function tramos({ puntos, intervalo }) {
  const maximo = Math.max(intervalo * 3, 60) * 1000;
  const resultado = [];
  let anterior = null;
  for (const p of puntos) {
    const hora = new Date(p.hora).getTime();
    if (anterior === null || hora - anterior > maximo) resultado.push([]);
    resultado.at(-1).push([p.longitud, p.latitud]);
    anterior = hora;
  }
  return resultado;
}