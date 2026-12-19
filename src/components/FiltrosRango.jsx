import { useState } from "react";
import { MdOutlineSearch } from "react-icons/md";
import { INICIO_HISTORICO_TEXTO, rangoAtajo } from "../utils/fechas";

const ATAJOS = [
  { id: "ultima_hora", etiqueta: "Última hora" },
  { id: "hoy", etiqueta: "Hoy" },
  { id: "ayer", etiqueta: "Ayer" },
];

export default function FiltrosRango({
  trenes,
  filtros,
  onChange,
  onTrenChange,
  onBuscar,
  cargando = false,
  permitirTodos = false,
  mostrarOpcionesTabla = false,
}) {
  const [atajoActivo, setAtajoActivo] = useState(null);

  const actualizar = (campo, valor) => {
    if (
      campo === "desde" ||
      campo === "hasta" ||
      (campo === "tren" && onTrenChange)
    ) {
      setAtajoActivo(null);
    }

    const nuevo = { ...filtros, [campo]: valor };
    onChange(nuevo);

    if (campo === "tren" && onTrenChange) {
      onTrenChange(valor, nuevo);
    }
  };

  const aplicarAtajo = (tipo) => {
    const { desde, hasta } = rangoAtajo(tipo);
    setAtajoActivo(tipo);
    onChange({ ...filtros, desde, hasta });
  };

  const manejarSubmit = (e) => {
    e.preventDefault();
    setAtajoActivo(null);
    onBuscar();
  };

  return (
    <form className="tarjeta-cristal panel-filtros-gps" onSubmit={manejarSubmit}>
      <div className="fila-controles-gps">
        <div className="grupo-form">
          <label htmlFor="filtro-tren">Tren</label>
          <select
            id="filtro-tren"
            className="select-cristal-fijo"
            value={filtros.tren}
            onChange={(e) => actualizar("tren", e.target.value)}
          >
            {permitirTodos && <option value="">Todos los trenes</option>}
            {!permitirTodos && trenes.length === 0 && (
              <option value="">Sin trenes disponibles</option>
            )}
            {trenes.map((t) => (
              <option key={t.tren} value={String(t.tren)}>
                Tren {t.tren}
              </option>
            ))}
          </select>
        </div>

        <div className="grupo-form">
          <label htmlFor="filtro-desde">Desde (CDMX)</label>
          <input
            id="filtro-desde"
            type="datetime-local"
            className="input-cristal-fijo input-datetime-dark"
            value={filtros.desde}
            onChange={(e) => actualizar("desde", e.target.value)}
            required
          />
        </div>

        <div className="grupo-form">
          <label htmlFor="filtro-hasta">Hasta (CDMX, exclusivo)</label>
          <input
            id="filtro-hasta"
            type="datetime-local"
            className="input-cristal-fijo input-datetime-dark"
            value={filtros.hasta}
            onChange={(e) => actualizar("hasta", e.target.value)}
            required
          />
        </div>

        {mostrarOpcionesTabla && (
          <div className="grupo-form">
            <label htmlFor="filtro-limite">Filas por página</label>
            <select
              id="filtro-limite"
              className="select-cristal-fijo"
              value={String(filtros.limite)}
              onChange={(e) => actualizar("limite", Number(e.target.value))}
            >
              <option value="100">100</option>
              <option value="500">500</option>
              <option value="1000">1,000</option>
              <option value="5000">5,000</option>
            </select>
          </div>
        )}

        <div className="grupo-form grupo-boton-buscar">
          <button
            type="submit"
            className="btn-blanco-cristal btn-buscar-gps"
            disabled={cargando}
          >
            <MdOutlineSearch size={18} />
            {cargando ? "Buscando..." : "Buscar"}
          </button>
        </div>
      </div>

      <div className="fila-atajos-gps">
        <div className="atajos-grupo">
          <span className="ayuda-texto">Atajos:</span>
          {ATAJOS.map(({ id, etiqueta }) => (
            <button
              key={id}
              type="button"
              className={`btn-atajo ${atajoActivo === id ? "activo" : ""}`}
              aria-pressed={atajoActivo === id}
              onClick={() => aplicarAtajo(id)}
            >
              {etiqueta}
            </button>
          ))}
          {atajoActivo && (
            <span className="aviso-atajo-pendiente">
              Pulsa Buscar para aplicar
            </span>
          )}
        </div>

        {mostrarOpcionesTabla && (
          <label className="checkbox-recuerdame">
            <input
              type="checkbox"
              checked={filtros.soloConGps}
              onChange={(e) => actualizar("soloConGps", e.target.checked)}
            />
            Solo registros con GPS válido
          </label>
        )}

        <span className="ayuda-texto">
          Histórico desde: {INICIO_HISTORICO_TEXTO} · Máx. 31 días
        </span>
      </div>
    </form>
  );
}