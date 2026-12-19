import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { MdClose, MdRefresh } from "react-icons/md";
import {
  aFechaApi,
  mostrarFecha,
  recorrido,
  tramos,
  transmitiendo,
  trenes,
} from "../api/api";
import { useAuth } from "../context/AuthContext";
import Layout from "../components/Layout";
import FiltrosRango from "../components/FiltrosRango";
import MapaRecorrido from "../components/MapaRecorrido";
import ModalAlerta from "../components/ModalAlerta";
import { analizarPosiciones } from "../utils/analisisPosiciones";
import { horaCortaCDMX, rangoAtajo, validarRango } from "../utils/fechas";

const estiloTooltip = {
  backgroundColor: "rgba(0,0,0,0.9)",
  border: "1px solid rgba(255,255,255,0.18)",
  borderRadius: "6px",
  color: "#fff",
};

const INTERVALO_POLLING_MS = 15_000; // Mínimo permitido por GUIA-FRONTEND.md
const LIMITE_AUTO_ANALISIS_MS = 24 * 60 * 60 * 1000; // 24 h
const COLORES_DONA = ["#00e6ac", "#ff5252"];

function agruparBloquesSenal(lineaTiempo = [], maxBloques = 60) {
  const activos = lineaTiempo.filter((g) => g.validas + g.sinSenal > 0).length;
  if (activos === 0) return [];

  const tamGrupo = Math.max(1, Math.ceil(activos / maxBloques));
  const resultado = [];
  let grupo = [];

  const cerrarGrupo = () => {
    if (grupo.length === 0) return;
    const validas = grupo.reduce((acc, g) => acc + g.validas, 0);
    const sinSenal = grupo.reduce((acc, g) => acc + g.sinSenal, 0);
    const total = validas + sinSenal;
    const inicio = grupo[0].rangoLabel.split(" – ")[0];
    const fin = grupo.at(-1).rangoLabel.split(" – ")[1];

    resultado.push({
      horaCorta: grupo[0].horaCorta,
      rangoLabel: fin ? `${inicio} – ${fin}` : grupo[0].rangoLabel,
      validas,
      sinSenal,
      porcentajeOk: Number(((validas / total) * 100).toFixed(1)),
      tipo: sinSenal > 0 ? "perdida" : "ok",
    });
    grupo = [];
  };

  for (const punto of lineaTiempo) {
    if (punto.validas + punto.sinSenal === 0) {
      cerrarGrupo();
      continue;
    }
    grupo.push(punto);
    if (grupo.length === tamGrupo) cerrarGrupo();
  }
  cerrarGrupo();

  return resultado;
}

export default function Dashboard() {
  const { manejarError401 } = useAuth();
  const ctrlTrenesRef = useRef(null);
  const ctrlRecorridoRef = useRef(null);
  const ctrlAnalisisRef = useRef(null);
  const yaCargoInicialRef = useRef(false);

  const [listaTrenes, setListaTrenes] = useState([]);
  const [cargandoTrenes, setCargandoTrenes] = useState(true);
  const [errorTrenes, setErrorTrenes] = useState("");

  const [filtros, setFiltros] = useState(() => ({
    tren: "",
    ...rangoAtajo("hoy"),
  }));
  const filtrosRef = useRef(filtros);
  filtrosRef.current = filtros;

  const [rangoConsultado, setRangoConsultado] = useState(null);

  const [datosRecorrido, setDatosRecorrido] = useState(null);
  const [cargandoRecorrido, setCargandoRecorrido] = useState(false);
  const [errorRecorrido, setErrorRecorrido] = useState("");

  const [analisis, setAnalisis] = useState(null);
  const [cargandoAnalisis, setCargandoAnalisis] = useState(false);
  const [progresoAnalisis, setProgresoAnalisis] = useState({ paginas: 0, filas: 0 });
  const [errorAnalisis, setErrorAnalisis] = useState("");
  const [analisisOmitidoPorRango, setAnalisisOmitidoPorRango] = useState(false);

  const [alerta, setAlerta] = useState({ visible: false, mensaje: "", tipo: "error" });

  const ejecutarAnalisis = (parametros) => {
    ctrlAnalisisRef.current?.abort();
    const ctrl = new AbortController();
    ctrlAnalisisRef.current = ctrl;

    setCargandoAnalisis(true);
    setErrorAnalisis("");
    setAnalisisOmitidoPorRango(false);
    setProgresoAnalisis({ paginas: 0, filas: 0 });

    analizarPosiciones(parametros, {
      signal: ctrl.signal,
      onProgreso: setProgresoAnalisis,
      maxPaginas: 15,
    })
      .then((res) => setAnalisis(res))
      .catch((error) => {
        if (error.name === "AbortError") return;
        if (manejarError401(error)) return;
        setErrorAnalisis(error.message);
        setAnalisis(null);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setCargandoAnalisis(false);
      });
  };

  const ejecutarConsulta = (trenId, desdeLocal, hastaLocal) => {
    if (!trenId) {
      setAlerta({
        visible: true,
        mensaje: "Selecciona un tren para consultar su información.",
        tipo: "error",
      });
      return;
    }
    const errValidacion = validarRango(desdeLocal, hastaLocal);
    if (errValidacion) {
      setAlerta({ visible: true, mensaje: errValidacion, tipo: "error" });
      return;
    }

    const desde = aFechaApi(desdeLocal);
    const hasta = aFechaApi(hastaLocal);
    const parametros = { tren: trenId, desde, hasta };
    setRangoConsultado(parametros);

    // 1) Recorrido (mapa + velocidad)
    ctrlRecorridoRef.current?.abort();
    const ctrlRec = new AbortController();
    ctrlRecorridoRef.current = ctrlRec;

    setCargandoRecorrido(true);
    setErrorRecorrido("");

    recorrido(parametros, ctrlRec.signal)
      .then((res) => setDatosRecorrido(res))
      .catch((error) => {
        if (error.name === "AbortError") return;
        if (manejarError401(error)) return;
        setErrorRecorrido(error.message);
        setDatosRecorrido(null);
      })
      .finally(() => {
        if (!ctrlRec.signal.aborted) setCargandoRecorrido(false);
      });

    // 2) Análisis de "Sin señal" (válidas vs sin señal, puntos rojos, disponibilidad)
    const duracionMs = new Date(hasta).getTime() - new Date(desde).getTime();
    if (duracionMs <= LIMITE_AUTO_ANALISIS_MS) {
      ejecutarAnalisis(parametros);
    } else {
      ctrlAnalisisRef.current?.abort();
      setCargandoAnalisis(false);
      setAnalisis(null);
      setErrorAnalisis("");
      setAnalisisOmitidoPorRango(true);
    }
  };

  const cargarTrenes = () => {
    ctrlTrenesRef.current?.abort();
    const ctrl = new AbortController();
    ctrlTrenesRef.current = ctrl;

    trenes(ctrl.signal)
      .then((lista) => {
        const ordenada = [...lista].sort((a, b) => a.tren - b.tren);
        setListaTrenes(ordenada);
        setErrorTrenes("");

        if (!yaCargoInicialRef.current && ordenada.length > 0) {
          yaCargoInicialRef.current = true;
          const trenInicial = String(ordenada[0].tren);
          const { desde, hasta } = filtrosRef.current;
          setFiltros((prev) => ({ ...prev, tren: trenInicial }));
          ejecutarConsulta(trenInicial, desde, hasta);
        }
      })
      .catch((error) => {
        if (error.name === "AbortError") return;
        if (manejarError401(error)) return;
        setErrorTrenes(error.message);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setCargandoTrenes(false);
      });
  };

  useEffect(() => {
    cargarTrenes();
    const id = setInterval(() => {
      if (!document.hidden) cargarTrenes();
    }, INTERVALO_POLLING_MS);

    const alCambiarVisibilidad = () => {
      if (!document.hidden) cargarTrenes();
    };
    document.addEventListener("visibilitychange", alCambiarVisibilidad);

    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", alCambiarVisibilidad);
      ctrlTrenesRef.current?.abort();
      ctrlRecorridoRef.current?.abort();
      ctrlAnalisisRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manejarError401]);

  const activos = listaTrenes.filter((t) => transmitiendo(t, 3)).length;

  const puntosGrafica = useMemo(() => {
    if (!datosRecorrido?.puntos?.length) return [];
    return datosRecorrido.puntos.map((p) => ({
      horaCorta: horaCortaCDMX(p.hora),
      horaCompleta: mostrarFecha(p.hora),
      velocidadMedia: p.velocidadMedia,
      velocidadMaxima: p.velocidadMaxima,
    }));
  }, [datosRecorrido]);

  const segmentosMapa = useMemo(() => {
    if (!datosRecorrido?.puntos?.length) return [];
    return tramos(datosRecorrido);
  }, [datosRecorrido]);

  const primerPunto = datosRecorrido?.puntos?.[0] ?? null;
  const ultimoPunto = datosRecorrido?.puntos?.at(-1) ?? null;

  const datosDona = useMemo(() => {
    if (!analisis || analisis.total === 0) return [];
    return [
      { name: "GPS válido", value: analisis.validas },
      { name: "Sin señal", value: analisis.sinSenal },
    ];
  }, [analisis]);

  const porcentajeValidas =
    analisis && analisis.total > 0
      ? Math.round((analisis.validas / analisis.total) * 100)
      : 0;

  const bloquesSenal = useMemo(
    () => agruparBloquesSenal(analisis?.lineaTiempo, 60),
    [analisis]
  );

  const ventanasConFallo = useMemo(
    () => bloquesSenal.filter((b) => b.sinSenal > 0).length,
    [bloquesSenal]
  );

  const renderEstadoAnalisis = (descripcion) => {
    if (cargandoAnalisis) {
      return (
        <div className="estado-centro" style={{ padding: "2rem 1rem" }}>
          <div className="loader-cristal" />
          <small className="ayuda-texto">
            Analizando posiciones… página {progresoAnalisis.paginas} (
            {progresoAnalisis.filas.toLocaleString("es-MX")} filas)
          </small>
          <button
            type="button"
            className="btn-estilo-cristal"
            onClick={() => ctrlAnalisisRef.current?.abort()}
          >
            <MdClose size={16} style={{ marginRight: "6px" }} /> Cancelar
          </button>
        </div>
      );
    }
    if (errorAnalisis) {
      return (
        <div className="mensaje-error-linea" style={{ padding: "1.5rem 0" }}>
          <span>{errorAnalisis}</span>
          {rangoConsultado && (
            <button
              type="button"
              className="btn-estilo-cristal"
              onClick={() => ejecutarAnalisis(rangoConsultado)}
            >
              Reintentar
            </button>
          )}
        </div>
      );
    }
    if (analisisOmitidoPorRango) {
      return (
        <div className="estado-centro" style={{ padding: "1.8rem 1rem" }}>
          <p className="ayuda-texto" style={{ margin: 0 }}>
            El rango supera 24 h (~50 mil filas por día). Para cuidar la cuota de la API,{" "}
            {descripcion} no se analiza automáticamente.
          </p>
          {rangoConsultado && (
            <button
              type="button"
              className="btn-estilo-cristal"
              onClick={() => ejecutarAnalisis(rangoConsultado)}
            >
              Analizar (máx. 15 páginas / ~75 mil filas)
            </button>
          )}
        </div>
      );
    }
    return null;
  };

  const estadoBloqueAnalisis = renderEstadoAnalisis("el detalle de 'Sin señal'");

  return (
    <Layout titulo="DASHBOARD">
      <div className="contenedor-seccion-gps">
        <section className="dashboard-grid">
          <div className="tarjeta-cristal span-2">
            <h4>Trenes reportando (últimos 31 días)</h4>
            <p className="dato-grande">{cargandoTrenes ? "—" : listaTrenes.length}</p>
          </div>

          <div className="tarjeta-cristal span-2">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h4>Transmitiendo ahora (&lt; 3 min)</h4>
              <button
                type="button"
                className="btn-icono-cristal"
                onClick={cargarTrenes}
                title="Actualizar estado (auto cada 15 s)"
              >
                <MdRefresh size={18} />
              </button>
            </div>
            <p className="dato-grande" style={{ color: activos > 0 ? "#00e6ac" : "#ff5252" }}>
              {cargandoTrenes ? "—" : `${activos} / ${listaTrenes.length}`}
            </p>
          </div>

          <div className="tarjeta-cristal span-4">
            <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem" }}>
              <h4>Último estado por tren</h4>
              <small className="ayuda-texto">Actualización automática cada 15 s</small>
            </div>
            {errorTrenes ? (
              <div className="mensaje-error-linea">
                <span>{errorTrenes}</span>
                <button type="button" className="btn-estilo-cristal" onClick={cargarTrenes}>
                  Reintentar
                </button>
              </div>
            ) : cargandoTrenes ? (
              <p className="ayuda-texto">Consultando trenes...</p>
            ) : listaTrenes.length === 0 ? (
              <p className="ayuda-texto">No hay trenes con reportes en los últimos 31 días.</p>
            ) : (
              <div className="grid-estado-trenes">
                {listaTrenes.map((t) => {
                  const enLinea = transmitiendo(t, 3);
                  return (
                    <div key={t.tren} className="tarjeta-tren-mini">
                      <div className="cabecera-tren-mini">
                        <strong>Tren {t.tren}</strong>
                        <span className={`badge-severidad ${enLinea ? "badge-info" : "badge-fatal"}`}>
                          {enLinea ? "Transmitiendo" : "Sin transmitir"}
                        </span>
                      </div>
                      <small className="dato-secundario">{mostrarFecha(t.recibidoEn)}</small>
                      <small className="dato-secundario">
                        GPS:{" "}
                        {t.gpsValido && t.latitud !== null && t.longitud !== null
                          ? `${t.latitud.toFixed(5)}, ${t.longitud.toFixed(5)}`
                          : "Sin señal"}
                      </small>
                      <small className="dato-secundario">
                        Velocidad:{" "}
                        {t.velocidad !== null && t.velocidad !== undefined
                          ? `${t.velocidad} km/h*`
                          : "—"}
                      </small>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <FiltrosRango
          trenes={listaTrenes}
          filtros={filtros}
          onChange={setFiltros}
          onTrenChange={(nuevoTren, nuevosFiltros) =>
            ejecutarConsulta(nuevoTren, nuevosFiltros.desde, nuevosFiltros.hasta)
          }
          onBuscar={() => ejecutarConsulta(filtros.tren, filtros.desde, filtros.hasta)}
          cargando={cargandoRecorrido || cargandoAnalisis}
        />

        {/* Cuadrícula 2×2 con las 4 gráficas */}
        <section className="grid-graficas-2x2">
          {/* 1. Velocidad */}
          <div className="tarjeta-cristal tarjeta-grafica-gps">
            <div className="cabecera-card-grafica">
              <h4>Velocidad media y máxima (km/h*)</h4>
              {rangoConsultado && (
                <small className="ayuda-texto">Tren {rangoConsultado.tren}</small>
              )}
            </div>

            {cargandoRecorrido ? (
              <div className="estado-centro"><div className="loader-cristal" /></div>
            ) : errorRecorrido ? (
              <div className="mensaje-error-linea">
                <span>{errorRecorrido}</span>
                <button
                  type="button"
                  className="btn-estilo-cristal"
                  onClick={() => ejecutarConsulta(filtros.tren, filtros.desde, filtros.hasta)}
                >
                  Reintentar
                </button>
              </div>
            ) : puntosGrafica.length === 0 ? (
              <div className="estado-centro">
                <p className="ayuda-texto">Sin puntos con GPS válido en este rango.</p>
              </div>
            ) : (
              <div style={{ width: "100%", height: 300, minWidth: 0 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={puntosGrafica} margin={{ top: 10, right: 16, left: -8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="horaCorta" stroke="#aaaaaa" fontSize={12} />
                    <YAxis stroke="#aaaaaa" fontSize={12} />
                    <Tooltip
                      contentStyle={estiloTooltip}
                      labelFormatter={(_, payload) => payload?.[0]?.payload?.horaCompleta ?? ""}
                    />
                    <Legend verticalAlign="top" height={30} wrapperStyle={{ fontSize: "0.85rem" }} />
                    <Line
                      type="monotone"
                      dataKey="velocidadMedia"
                      stroke="#64b5f6"
                      strokeWidth={2}
                      dot={false}
                      name="Media (km/h*)"
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="velocidadMaxima"
                      stroke="#00e6ac"
                      strokeWidth={2}
                      dot={false}
                      name="Máxima (km/h*)"
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
            <small className="aviso-unidad-gps">*Unidad por confirmar con el responsable de la API.</small>
          </div>

          {/* 2. Correctas vs Sin señal */}
          <div className="tarjeta-cristal tarjeta-grafica-gps">
            <div className="cabecera-card-grafica">
              <h4>Peticiones válidas vs Sin señal</h4>
              {analisis?.truncado && (
                <small style={{ color: "#ffb74d" }}>Parcial ({analisis.paginas} págs.)</small>
              )}
            </div>

            {estadoBloqueAnalisis ? (
              estadoBloqueAnalisis
            ) : !analisis || analisis.total === 0 ? (
              <div className="estado-centro">
                <p className="ayuda-texto">Sin registros en este rango.</p>
              </div>
            ) : (
              <>
                <div className="leyenda-grafico" style={{ justifyContent: "center" }}>
                  <span>
                    <span style={{ color: "#00e6ac" }}>●</span> GPS válido:{" "}
                    {analisis.validas.toLocaleString("es-MX")}
                  </span>
                  <span>
                    <span style={{ color: "#ff5252" }}>●</span> Sin señal:{" "}
                    {analisis.sinSenal.toLocaleString("es-MX")}
                  </span>
                </div>
                <div className="contenedor-recharts" style={{ height: 240, minWidth: 0 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={datosDona}
                        cx="50%"
                        cy="50%"
                        innerRadius={62}
                        outerRadius={92}
                        dataKey="value"
                        stroke="none"
                        isAnimationActive={false}
                      >
                        {datosDona.map((entry, idx) => (
                          <Cell key={entry.name} fill={COLORES_DONA[idx % COLORES_DONA.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={estiloTooltip}
                        itemStyle={{ color: "#ffffff", fontWeight: "bold" }}
                        formatter={(value) => Number(value).toLocaleString("es-MX")}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div
                    className="porcentaje-centro"
                    style={{ bottom: "50%", transform: "translate(-50%, 50%)", margin: 0 }}
                  >
                    {porcentajeValidas}%
                  </div>
                </div>
                <small className="aviso-unidad-gps">
                  Total analizado: {analisis.total.toLocaleString("es-MX")} registros (válidos:{" "}
                  {porcentajeValidas}%).
                </small>
              </>
            )}
          </div>

          {/* 3. Mapa con ruta y puntos rojos de Sin señal */}
          <div className="tarjeta-cristal tarjeta-grafica-gps">
            <div className="cabecera-card-grafica">
              <h4>Mapa del recorrido y puntos Sin señal</h4>
              {analisis && (
                <small className="ayuda-texto">
                  {analisis.fallosMapa.length} evento(s) marcados
                </small>
              )}
            </div>

            {cargandoRecorrido ? (
              <div className="estado-centro"><div className="loader-cristal" /></div>
            ) : errorRecorrido ? (
              <div className="mensaje-error-linea"><span>{errorRecorrido}</span></div>
            ) : segmentosMapa.length === 0 && !primerPunto && !(analisis?.fallosMapa?.length) ? (
              <div className="estado-centro">
                <p className="ayuda-texto">Sin coordenadas válidas para trazar en este rango.</p>
              </div>
            ) : (
              <MapaRecorrido
                segmentos={segmentosMapa}
                primerPunto={primerPunto}
                ultimoPunto={ultimoPunto}
                fallosMapa={analisis?.fallosMapa ?? []}
              />
            )}

            {analisis?.fallosSinCoordenada > 0 && (
              <small className="aviso-unidad-gps" style={{ color: "#ffb74d" }}>
                {analisis.fallosSinCoordenada.toLocaleString("es-MX")} reporte(s) sin señal ocurrieron antes de la primera posición válida del rango.
              </small>
            )}
          </div>

          {/* 4. Disponibilidad y pérdidas de señal */}
          <div className="tarjeta-cristal tarjeta-grafica-gps">
            <div className="cabecera-card-grafica">
              <h4>Disponibilidad y pérdidas de señal</h4>
              {analisis && analisis.total > 0 && (
                <small style={{ color: analisis.sinSenal > 0 ? "#ffb74d" : "#00e6ac" }}>
                  {analisis.sinSenal > 0
                    ? `${analisis.sinSenal.toLocaleString("es-MX")} sin señal en ${ventanasConFallo} ventana(s)`
                    : "Sin pérdidas en este rango"}
                </small>
              )}
            </div>

            {estadoBloqueAnalisis ? (
              estadoBloqueAnalisis
            ) : bloquesSenal.length === 0 ? (
              <div className="estado-centro">
                <p className="ayuda-texto">Sin registros para evaluar la señal.</p>
              </div>
            ) : (
              <>
                <div className="franja-estado-gps" role="img" aria-label="Franja de disponibilidad GPS">
                  {bloquesSenal.map((b, idx) => (
                    <div
                      key={`seg-${idx}`}
                      className={`bloque-estado-gps ${b.tipo === "perdida" ? "parcial" : "ok"}`}
                      title={`${b.rangoLabel} · ${b.porcentajeOk}% válido (${b.validas} válidas, ${b.sinSenal} sin señal)`}
                    />
                  ))}
                </div>

                <div className="leyenda-franja-gps">
                  <span><span style={{ color: "#00e6ac" }}>■</span> Con señal</span>
                  <span><span style={{ color: "#ffb74d" }}>■</span> Pérdida</span>
                </div>

                <div style={{ width: "100%", height: 225, minWidth: 0 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={bloquesSenal} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                      <XAxis dataKey="horaCorta" stroke="#aaaaaa" fontSize={11} minTickGap={24} />
                      <YAxis
                        stroke="#aaaaaa"
                        fontSize={11}
                        allowDecimals={false}
                        domain={[0, (max) => Math.max(max, 1)]}
                      />
                      <Tooltip
                        contentStyle={estiloTooltip}
                        cursor={{ fill: "rgba(255,255,255,0.06)" }}
                        labelFormatter={(_, payload) => payload?.[0]?.payload?.rangoLabel ?? ""}
                        formatter={(value, _name, item) => {
                          const b = item?.payload;
                          if (!b) return [value, "Ventana"];
                          return [
                            `${value} sin señal · ${b.validas} válidas (${b.porcentajeOk}% ok)`,
                            "Ventana",
                          ];
                        }}
                      />
                      <Bar
                        dataKey="sinSenal"
                        name="Reportes Sin señal"
                        fill="#ffb74d"
                        radius={[3, 3, 0, 0]}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <small className="aviso-unidad-gps">
                  Solo se muestran ventanas con datos recibidos; pasa el cursor para ver el conteo exacto.
                </small>
              </>
            )}
          </div>
        </section>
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