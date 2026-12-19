import { useEffect, useRef, useState } from "react";
import { MdClose, MdDownload } from "react-icons/md";
import { aFechaApi, mostrarFecha, posiciones, trenes } from "../api/api";
import { useAuth } from "../context/AuthContext";
import Layout from "../components/Layout";
import FiltrosRango from "../components/FiltrosRango";
import ModalAlerta from "../components/ModalAlerta";
import TablaPosiciones from "../components/TablaPosiciones";
import { rangoAtajo, validarRango } from "../utils/fechas";
import { exportarPosicionesCSV } from "../utils/csv";

export default function ConsultaDatos() {
  const { manejarError401 } = useAuth();
  const ctrlConsultaRef = useRef(null);
  const ctrlExportRef = useRef(null);
  const ultimoIntentoRef = useRef(null);

  const [listaTrenes, setListaTrenes] = useState([]);
  const [filtros, setFiltros] = useState(() => ({
    tren: "",
    ...rangoAtajo("hoy"),
    soloConGps: false,
    limite: 100,
  }));

  const [filtrosActivos, setFiltrosActivos] = useState(null);
  const [cursores, setCursores] = useState([undefined]);
  const [indicePagina, setIndicePagina] = useState(0);
  const [filas, setFilas] = useState([]);
  const [siguiente, setSiguiente] = useState(null);

  const [cargando, setCargando] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [exportando, setExportando] = useState(false);
  const [filasExportadas, setFilasExportadas] = useState(0);
  const [alerta, setAlerta] = useState({ visible: false, mensaje: "", tipo: "info" });

  useEffect(() => {
    const ctrl = new AbortController();
    trenes(ctrl.signal)
      .then((lista) => setListaTrenes([...lista].sort((a, b) => a.tren - b.tren)))
      .catch((error) => {
        if (error.name === "AbortError") return;
        manejarError401(error);
      });
    return () => {
      ctrl.abort();
      ctrlConsultaRef.current?.abort();
      ctrlExportRef.current?.abort();
    };
  }, [manejarError401]);

  const cargarPagina = (parametrosBase, cursor, nuevoIndice, reiniciarCursores) => {
    ultimoIntentoRef.current = { parametrosBase, cursor, nuevoIndice, reiniciarCursores };

    ctrlConsultaRef.current?.abort();
    const ctrl = new AbortController();
    ctrlConsultaRef.current = ctrl;

    setCargando(true);
    setErrorMsg("");

    posiciones(
      {
        desde: parametrosBase.desde,
        hasta: parametrosBase.hasta,
        tren: parametrosBase.tren || undefined,
        soloConGps: parametrosBase.soloConGps ? "true" : undefined,
        limite: parametrosBase.limite,
        cursor,
      },
      ctrl.signal
    )
      .then((res) => {
        const formateadas = res.posiciones.map((p) => ({
          fecha: mostrarFecha(p.recibidoEn),
          tren: `Tren ${p.tren}`,
          gpsValido: Boolean(p.gpsValido),
          latitud:
            p.gpsValido && p.latitud != null ? p.latitud.toFixed(6) : "Sin señal",
          longitud:
            p.gpsValido && p.longitud != null ? p.longitud.toFixed(6) : "Sin señal",
          velocidad: p.velocidad ?? "—",
        }));

        setFilas(formateadas);
        setSiguiente(res.siguiente);
        setIndicePagina(nuevoIndice);
        setCursores((prev) => {
          const base = reiniciarCursores ? [undefined] : prev.slice(0, nuevoIndice + 1);
          if (res.siguiente) base[nuevoIndice + 1] = res.siguiente;
          return base;
        });
      })
      .catch((error) => {
        if (error.name === "AbortError") return;
        if (manejarError401(error)) return;
        setErrorMsg(error.message);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setCargando(false);
      });
  };

  const buscar = () => {
    const errValidacion = validarRango(filtros.desde, filtros.hasta);
    if (errValidacion) {
      setAlerta({ visible: true, mensaje: errValidacion, tipo: "error" });
      return;
    }

    const base = {
      desde: aFechaApi(filtros.desde),
      hasta: aFechaApi(filtros.hasta),
      tren: filtros.tren,
      soloConGps: filtros.soloConGps,
      limite: filtros.limite,
    };
    setFiltrosActivos(base);
    cargarPagina(base, undefined, 0, true);
  };

  const reintentar = () => {
    const intento = ultimoIntentoRef.current;
    if (!intento) return;
    cargarPagina(
      intento.parametrosBase,
      intento.cursor,
      intento.nuevoIndice,
      intento.reiniciarCursores
    );
  };

  const irAnterior = () => {
    if (!filtrosActivos || indicePagina <= 0) return;
    const destino = indicePagina - 1;
    cargarPagina(filtrosActivos, cursores[destino], destino, false);
  };

  const irSiguiente = () => {
    if (!filtrosActivos || !siguiente) return;
    const destino = indicePagina + 1;
    cargarPagina(filtrosActivos, cursores[destino] ?? siguiente, destino, false);
  };

  const exportar = async () => {
    const errValidacion = validarRango(filtros.desde, filtros.hasta);
    if (errValidacion) {
      setAlerta({ visible: true, mensaje: errValidacion, tipo: "error" });
      return;
    }

    const base = {
      desde: aFechaApi(filtros.desde),
      hasta: aFechaApi(filtros.hasta),
      tren: filtros.tren || undefined,
      soloConGps: filtros.soloConGps ? "true" : undefined,
    };

    ctrlExportRef.current?.abort();
    const ctrl = new AbortController();
    ctrlExportRef.current = ctrl;

    setExportando(true);
    setFilasExportadas(0);

    try {
      const total = await exportarPosicionesCSV(base, {
        signal: ctrl.signal,
        onProgreso: setFilasExportadas,
      });
      if (total === 0) {
        setAlerta({
          visible: true,
          mensaje: "No hay registros para exportar en ese rango.",
          tipo: "info",
        });
      } else {
        setAlerta({
          visible: true,
          mensaje: `Se exportaron ${total.toLocaleString("es-MX")} registros a CSV.`,
          tipo: "exito",
        });
      }
    } catch (error) {
      if (error.name === "AbortError") return;
      if (manejarError401(error)) return;
      setAlerta({ visible: true, mensaje: error.message, tipo: "error" });
    } finally {
      if (!ctrl.signal.aborted) setExportando(false);
    }
  };

  return (
    <Layout titulo="CONSULTA DE DATOS">
      <div className="contenedor-seccion-gps">
        <FiltrosRango
          trenes={listaTrenes}
          filtros={filtros}
          onChange={setFiltros}
          onBuscar={buscar}
          cargando={cargando}
          permitirTodos
          mostrarOpcionesTabla
        />

        <div className="tarjeta-cristal contenedor-tabla tarjeta-tabla-ligera">
          <div className="controles-tabla">
            <div className="titulos-tabla">
              <h3>Registros históricos de posiciones</h3>
              <span className="subtitulo-verde">
                Ordenados de la más antigua a la más reciente · Hora del centro de México
              </span>
            </div>

            <div className="acciones-tabla">
              {exportando ? (
                <>
                  <span className="texto-admin" style={{ alignSelf: "center" }}>
                    Exportando {filasExportadas.toLocaleString("es-MX")} filas...
                  </span>
                  <button
                    type="button"
                    className="btn-estilo-cristal"
                    onClick={() => ctrlExportRef.current?.abort()}
                  >
                    <MdClose size={16} style={{ marginRight: "6px" }} /> Cancelar
                  </button>
                </>
              ) : (
                <button type="button" className="btn-estilo-cristal" onClick={exportar}>
                  <MdDownload size={16} style={{ marginRight: "6px" }} /> Exportar CSV
                </button>
              )}
            </div>
          </div>

          {errorMsg ? (
            <div className="mensaje-error-linea">
              <span>{errorMsg}</span>
              <button type="button" className="btn-estilo-cristal" onClick={reintentar}>
                Reintentar
              </button>
            </div>
          ) : cargando ? (
            <div className="estado-centro">
              <div className="loader-cristal" />
              <p>Consultando posiciones...</p>
            </div>
          ) : !filtrosActivos ? (
            <p className="ayuda-texto" style={{ textAlign: "center", padding: "2rem 0" }}>
              Configura tus filtros y pulsa <strong>Buscar</strong> para cargar la tabla.
            </p>
          ) : (
            <>
              <TablaPosiciones filas={filas} />

              <div className="paginacion-cristal">
                <span className="texto-mostrando">
                  Página {indicePagina + 1} · {filas.length.toLocaleString("es-MX")} registros en
                  esta página
                  {!siguiente && filas.length > 0 ? " (última página)" : ""}
                </span>

                <div className="botones-paginacion">
                  <button
                    type="button"
                    className="btn-estilo-cristal"
                    onClick={irAnterior}
                    disabled={indicePagina === 0}
                    style={{
                      opacity: indicePagina === 0 ? 0.5 : 1,
                      cursor: indicePagina === 0 ? "not-allowed" : "pointer",
                    }}
                  >
                    Anterior
                  </button>
                  <button
                    type="button"
                    className="btn-estilo-cristal"
                    onClick={irSiguiente}
                    disabled={!siguiente}
                    style={{
                      opacity: !siguiente ? 0.5 : 1,
                      cursor: !siguiente ? "not-allowed" : "pointer",
                    }}
                  >
                    Siguiente
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <ModalAlerta
        visible={alerta.visible}
        mensaje={alerta.mensaje}
        tipo={alerta.tipo}
        onClose={() => setAlerta((prev) => ({ ...prev, visible: false }))}
      />
    </Layout>
  );
}