import { useEffect, useRef } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { mostrarFecha } from "../api/api";

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN;

const aGeoJsonRuta = (segmentos) => ({
  type: "Feature",
  properties: {},
  geometry: {
    type: "MultiLineString",
    coordinates: (segmentos ?? []).filter((t) => t.length > 1),
  },
});

const aGeoJsonExtremos = (primerPunto, ultimoPunto) => {
  const features = [];
  if (primerPunto) {
    features.push({
      type: "Feature",
      properties: {
        titulo: "Inicio del recorrido",
        hora: mostrarFecha(primerPunto.hora),
        color: "#00e6ac",
      },
      geometry: {
        type: "Point",
        coordinates: [primerPunto.longitud, primerPunto.latitud],
      },
    });
  }
  if (ultimoPunto) {
    features.push({
      type: "Feature",
      properties: {
        titulo: "Fin del recorrido",
        hora: mostrarFecha(ultimoPunto.hora),
        color: "#ffffff",
      },
      geometry: {
        type: "Point",
        coordinates: [ultimoPunto.longitud, ultimoPunto.latitud],
      },
    });
  }
  return { type: "FeatureCollection", features };
};

const aGeoJsonFallos = (fallosMapa) => ({
  type: "FeatureCollection",
  features: (fallosMapa ?? []).map((f) => ({
    type: "Feature",
    properties: {
      inicio: f.inicio,
      fin: f.fin,
      cantidad: f.cantidad,
    },
    geometry: {
      type: "Point",
      coordinates: [f.longitud, f.latitud],
    },
  })),
});

export default function MapaRecorrido({
  segmentos = [],
  primerPunto = null,
  ultimoPunto = null,
  fallosMapa = [],
}) {
  const contenedorRef = useRef(null);
  const mapRef = useRef(null);
  const listoRef = useRef(false);
  const datosRef = useRef({ segmentos, primerPunto, ultimoPunto, fallosMapa });
  datosRef.current = { segmentos, primerPunto, ultimoPunto, fallosMapa };

  const sincronizarCapas = (map) => {
    const {
      segmentos: segs,
      primerPunto: ini,
      ultimoPunto: fin,
      fallosMapa: fallos,
    } = datosRef.current;

    map.getSource("recorrido-src")?.setData(aGeoJsonRuta(segs));
    map.getSource("extremos-src")?.setData(aGeoJsonExtremos(ini, fin));
    map.getSource("fallos-src")?.setData(aGeoJsonFallos(fallos));

    const bounds = new mapboxgl.LngLatBounds();
    let cantidadCoords = 0;

    for (const tramo of segs) {
      for (const coord of tramo) {
        bounds.extend(coord);
        cantidadCoords += 1;
      }
    }
    if (ini) {
      bounds.extend([ini.longitud, ini.latitud]);
      cantidadCoords += 1;
    }
    if (fin) {
      bounds.extend([fin.longitud, fin.latitud]);
      cantidadCoords += 1;
    }
    for (const f of fallos) {
      bounds.extend([f.longitud, f.latitud]);
      cantidadCoords += 1;
    }

    if (cantidadCoords === 1 && ini) {
      map.easeTo({ center: [ini.longitud, ini.latitud], zoom: 14, duration: 400 });
    } else if (cantidadCoords > 1 && !bounds.isEmpty()) {
      map.fitBounds(bounds, { padding: 44, maxZoom: 15, duration: 450 });
    }
  };

  useEffect(() => {
    if (!MAPBOX_TOKEN || !contenedorRef.current) return;

    mapboxgl.accessToken = MAPBOX_TOKEN;
    const map = new mapboxgl.Map({
      container: contenedorRef.current,
      style: "mapbox://styles/mapbox/dark-v11",
      center: [-99.14, 19.3],
      zoom: 11,
      attributionControl: true,
    });

    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), "top-right");
    mapRef.current = map;

    map.on("load", () => {
      map.addSource("recorrido-src", { type: "geojson", data: aGeoJsonRuta([]) });
      map.addSource("extremos-src", {
        type: "geojson",
        data: aGeoJsonExtremos(null, null),
      });
      map.addSource("fallos-src", { type: "geojson", data: aGeoJsonFallos([]) });

      map.addLayer({
        id: "recorrido-layer",
        type: "line",
        source: "recorrido-src",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": "#64b5f6",
          "line-width": 3.5,
          "line-opacity": 0.92,
        },
      });

      map.addLayer({
        id: "extremos-layer",
        type: "circle",
        source: "extremos-src",
        paint: {
          "circle-radius": 6.5,
          "circle-color": ["get", "color"],
          "circle-stroke-width": 2,
          "circle-stroke-color": "#111116",
        },
      });

      map.addLayer({
        id: "fallos-layer",
        type: "circle",
        source: "fallos-src",
        paint: {
          "circle-radius": 6,
          "circle-color": "#ff5252",
          "circle-stroke-width": 1.5,
          "circle-stroke-color": "#ffffff",
          "circle-opacity": 0.95,
        },
      });

      map.on("click", "fallos-layer", (e) => {
        const f = e.features?.[0];
        if (!f) return;
        const { inicio, fin, cantidad } = f.properties;
        new mapboxgl.Popup({ closeButton: true, maxWidth: "260px" })
          .setLngLat(f.geometry.coordinates.slice())
          .setHTML(
            `<div class="popup-mapbox">
              <strong style="color:#c62828">Sin señal (${cantidad} reporte${cantidad > 1 ? "s" : ""})</strong>
              <div>Inicio: ${inicio}</div>
              <div>Fin: ${fin}</div>
              <small style="color:#555">Ubicación estimada: último GPS válido</small>
            </div>`
          )
          .addTo(map);
      });

      map.on("click", "extremos-layer", (e) => {
        const f = e.features?.[0];
        if (!f) return;
        const { titulo, hora } = f.properties;
        new mapboxgl.Popup({ closeButton: true, maxWidth: "240px" })
          .setLngLat(f.geometry.coordinates.slice())
          .setHTML(
            `<div class="popup-mapbox">
              <strong>${titulo}</strong>
              <div>${hora}</div>
            </div>`
          )
          .addTo(map);
      });

      for (const capa of ["fallos-layer", "extremos-layer"]) {
        map.on("mouseenter", capa, () => {
          map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", capa, () => {
          map.getCanvas().style.cursor = "";
        });
      }

      listoRef.current = true;
      sincronizarCapas(map);
    });

    const observador = new ResizeObserver(() => map.resize());
    observador.observe(contenedorRef.current);

    return () => {
      observador.disconnect();
      listoRef.current = false;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (mapRef.current && listoRef.current) {
      sincronizarCapas(mapRef.current);
    }
  }, [segmentos, primerPunto, ultimoPunto, fallosMapa]);

  if (!MAPBOX_TOKEN) {
    return (
      <div className="placeholder-mapa-gps">
        <p style={{ margin: 0, fontWeight: 600 }}>Falta VITE_MAPBOX_TOKEN en tu .env</p>
        <small className="ayuda-texto">
          Agrega tu token público de Mapbox (<code>pk.*</code>) en <code>.env</code> y reinicia{" "}
          <code>npm run dev</code>.
        </small>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem", flex: 1 }}>
      <div ref={contenedorRef} className="mapa-mapbox-contenedor" />
      <div className="leyenda-mapa-gps">
        <span><span style={{ color: "#64b5f6" }}>━</span> Ruta válida</span>
        <span><span style={{ color: "#00e6ac" }}>●</span> Inicio</span>
        <span><span style={{ color: "#ffffff" }}>●</span> Fin</span>
        <span><span style={{ color: "#ff5252" }}>●</span> Sin señal (último GPS válido)</span>
      </div>
    </div>
  );
}