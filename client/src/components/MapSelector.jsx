import React, { useEffect, useRef } from "react";
import { MapContainer, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import "@geoman-io/leaflet-geoman-free";
import "@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css";
import "leaflet/dist/leaflet.css";

// Fix leaflet default icon — run once at module level, never inside a component
import icon from "leaflet/dist/images/marker-icon.png";
import iconShadow from "leaflet/dist/images/marker-shadow.png";
L.Marker.prototype.options.icon = L.icon({
  iconUrl: icon,
  shadowUrl: iconShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

const CARTO_DARK = "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";

// ─────────────────────────────────────────────────────────────
//  DrawingControls
//  FIX: onBoundsSelected stored in a ref so the useEffect
//  does NOT re-run every time the parent re-renders (which
//  would cause Geoman controls to be added multiple times).
// ─────────────────────────────────────────────────────────────
const DrawingControls = ({ onBoundsSelected }) => {
  const map = useMap();

  // Store the latest callback in a ref — stable reference, no stale closure
  const callbackRef = useRef(onBoundsSelected);
  useEffect(() => {
    callbackRef.current = onBoundsSelected;
  }); // no deps — always keep ref up to date, but never triggers re-run of the setup effect

  useEffect(() => {
    if (!map) return;

    // Guard: don't add controls if already added (React StrictMode double-invoke)
    if (map.pm.controlsVisible()) return;

    map.pm.addControls({
      position: "topleft",
      drawMarker: false,
      drawCircleMarker: false,
      drawPolyline: false,
      drawPolygon: false,
      drawCircle: false,
      drawRectangle: true,
      editMode: true,
      dragMode: false,
      cutPolygon: false,
      removalMode: true,
    });

    map.pm.setGlobalOptions({
      templineStyle: { color: "#FCEE0A", weight: 2, dashArray: "6 4" },
      hintlineStyle: { color: "#00F0FF", weight: 1, dashArray: "4 4" },
      pathOptions: {
        color: "#FCEE0A",
        fillColor: "rgba(252,238,10,0.12)",
        weight: 2,
      },
    });

    // Event handler reads from ref — always fresh, never causes re-registration
    const handleCreate = (e) => {
      if (e.shape !== "Rectangle") return;
      const bounds = e.layer.getBounds();
      callbackRef.current({
        ne: bounds.getNorthEast(),
        sw: bounds.getSouthWest(),
        center: bounds.getCenter(),
      });
    };

    map.on("pm:create", handleCreate);

    // Cleanup only the event listener — controls stay (removing them causes issues)
    return () => {
      map.off("pm:create", handleCreate);
    };
  }, [map]); // ← ONLY map as dep. onBoundsSelected handled via ref above.

  return null;
};

// ─────────────────────────────────────────────────────────────
//  MapSelector
// ─────────────────────────────────────────────────────────────
const MapSelector = ({ onBoundsSelected, height = "480px" }) => {
  return (
    <div className="map-wrapper" style={{ height }}>
      <MapContainer
        center={[41.015, 28.979]}
        zoom={15}
        style={{ height: "100%", width: "100%" }}
        zoomControl={true}
      >
        <TileLayer
          url={CARTO_DARK}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
        />
        <DrawingControls onBoundsSelected={onBoundsSelected} />
      </MapContainer>
      <div className="map-overlay-label">
        <span className="dot dot-yellow" style={{ display: "inline-block" }}></span>
        &nbsp;SELECT RECTANGLE TOOL → DRAW SLOT BOUNDARY
      </div>
    </div>
  );
};

export default MapSelector;
