import { memo, useEffect, useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";

const ALTURA_FILA = 44;

const TablaPosiciones = memo(function TablaPosiciones({ filas }) {
  const scrollRef = useRef(null);

  const rowVirtualizer = useVirtualizer({
    count: filas.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ALTURA_FILA,
    overscan: 8,
    useFlushSync: false,
  });

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [filas]);

  const virtualRows = rowVirtualizer.getVirtualItems();
  const totalSize = rowVirtualizer.getTotalSize();
  const paddingTop = virtualRows.length > 0 ? virtualRows[0].start : 0;
  const paddingBottom =
    virtualRows.length > 0
      ? totalSize - virtualRows[virtualRows.length - 1].end
      : 0;

  return (
    <div ref={scrollRef} className="scroll-tabla-virtual">
      <table className="tabla-gps">
        <thead>
          <tr>
            <th>Fecha (CDMX)</th>
            <th>Tren</th>
            <th>Estado GPS</th>
            <th>Latitud</th>
            <th>Longitud</th>
            <th>Velocidad</th>
          </tr>
        </thead>
        <tbody>
          {filas.length === 0 ? (
            <tr>
              <td colSpan="6" className="celda-vacia-gps">
                No hay registros en este rango con los filtros seleccionados.
              </td>
            </tr>
          ) : (
            <>
              {paddingTop > 0 && (
                <tr className="fila-espaciadora">
                  <td colSpan="6" style={{ height: `${paddingTop}px` }} />
                </tr>
              )}

              {virtualRows.map((virtualRow) => {
                const p = filas[virtualRow.index];
                return (
                  <tr key={virtualRow.key}>
                    <td style={{ whiteSpace: "nowrap" }}>{p.fecha}</td>
                    <td>{p.tren}</td>
                    <td>
                      <span
                        className={`badge-severidad ${
                          p.gpsValido ? "badge-info" : "badge-warn"
                        }`}
                      >
                        {p.gpsValido ? "Válido" : "Sin señal"}
                      </span>
                    </td>
                    <td className="celda-mono">{p.latitud}</td>
                    <td className="celda-mono">{p.longitud}</td>
                    <td>{p.velocidad}</td>
                  </tr>
                );
              })}

              {paddingBottom > 0 && (
                <tr className="fila-espaciadora">
                  <td colSpan="6" style={{ height: `${paddingBottom}px` }} />
                </tr>
              )}
            </>
          )}
        </tbody>
      </table>
    </div>
  );
});

export default TablaPosiciones;