import React, { useEffect, useRef } from "react";
import { MapContainer, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import "@geoman-io/leaflet-geoman-free";
import "@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css";
import "leaflet/dist/leaflet.css";

import icon from "leaflet/dist/images/marker-icon.png";
import iconShadow from "leaflet/dist/images/marker-shadow.png";
if (!L.Icon.Default.prototype._iconUrl) {
  L.Marker.prototype.options.icon = L.icon({
    iconUrl: icon, shadowUrl: iconShadow,
    iconSize: [25, 41], iconAnchor: [12, 41],
  });
}

const CARTO_DARK = "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";

// ─────────────────────────────────────────────────────────────
//  HostMapInner
//
//  ROOT CAUSE OF THE BUG:
//  The previous `map._geomanSetup = true` guard caused React
//  StrictMode to skip event listener registration on the 2nd
//  (real) mount: effect runs → sets flag → cleanup → runs again
//  → sees flag → returns early → pm:create NEVER fires → state
//  never updates → "AWAITING SPATIAL INPUT..." forever.
//
//  FIX: Remove the guard. Instead, always re-register the
//  pm:create listener and remove it on cleanup. Geoman controls
//  are idempotent (addControls is safe to call multiple times).
// ─────────────────────────────────────────────────────────────
const HostMapInner = ({ onBoundsSelected, registeredSlots, onMapBoundsChange }) => {
  const map = useMap();

  // Send initial bounds when map is ready
  useEffect(() => {
    if (map && onMapBoundsChange) {
      const b = map.getBounds();
      onMapBoundsChange({
        south: b.getSouth(),
        west: b.getWest(),
        north: b.getNorth(),
        east: b.getEast(),
        center: b.getCenter()
      });
    }
  }, [map, onMapBoundsChange]);

  // Ref stores latest callback — stable identity, no stale closure
  const callbackRef = useRef(onBoundsSelected);
  useEffect(() => { callbackRef.current = onBoundsSelected; });

  // Ref for the single active drawn layer
  const activeLayerRef = useRef(null);
  // Ref for persisted green registered-slot layers
  const registeredLayersRef = useRef([]);

  // ── Green overlays for already-registered slots ──
  useEffect(() => {
    registeredLayersRef.current.forEach(l => { try { l.remove(); } catch {} });
    registeredLayersRef.current = [];

    (registeredSlots || []).forEach(slot => {
      if (!slot.bounds) return;
      const { ne, sw } = slot.bounds;
      const occupied  = !slot.available;
      const color     = occupied ? "#FF003C" : "#39ff14";
      const fillAlpha = occupied ? "0.25"    : "0.12";

      const rect = L.rectangle(
        [[sw.lat, sw.lng], [ne.lat, ne.lng]],
        {
          color,
          fillColor: color,
          fillOpacity: parseFloat(fillAlpha),
          weight: 2,
          interactive: true,
        }
      ).addTo(map);

      const providerShort = slot.provider
        ? `${slot.provider.slice(0, 6)}…${slot.provider.slice(-4)}`
        : "Bot";

      rect.bindTooltip(
        `<b>Slot #${slot.id}</b><br/>` +
        `${occupied ? "🔴 DOLU" : "🟢 BOŞ"}<br/>` +
        `Host: ${providerShort}`,
        { permanent: false, className: "cp-tooltip", direction: "top" }
      );
      registeredLayersRef.current.push(rect);
    });
  }, [map, registeredSlots]);


  // ── Geoman drawing tool setup ──
  useEffect(() => {
    if (!map) return;

    // addControls is idempotent — safe to call on every mount
    map.pm.addControls({
      position: "topleft",
      drawMarker: false,
      drawCircleMarker: false,
      drawPolyline: false,
      drawPolygon: true,   // freeform polygon for angled road slots
      drawCircle: false,
      drawRectangle: true, // axis-aligned rectangle (quick)
      editMode: true,      // drag vertices after drawing
      dragMode: false,
      cutPolygon: false,
      removalMode: false,
      rotateMode: true,    // rotate drawn shape to align with road angle
    });

    map.pm.setGlobalOptions({
      templineStyle: { color: "#FCEE0A", weight: 2, dashArray: "6 4" },
      hintlineStyle: { color: "#00F0FF", weight: 1, dashArray: "3 3" },
      pathOptions: {
        color: "#FCEE0A",
        fillColor: "rgba(252,238,10,0.12)",
        weight: 2,
      },
    });

    // ── THE FIX: pm:create handler always registered ──
    const handleCreate = (e) => {
      // Accept both Rectangle and Polygon (freeform road-aligned slot)
      if (e.shape !== "Rectangle" && e.shape !== "Polygon") return;

      // Enforce single drawn layer — remove previous
      if (activeLayerRef.current) {
        try { activeLayerRef.current.remove(); } catch {}
        activeLayerRef.current = null;
      }

      activeLayerRef.current = e.layer;

      const bounds = e.layer.getBounds();
      const payload = {
        ne: bounds.getNorthEast(),
        sw: bounds.getSouthWest(),
        center: bounds.getCenter(),
        // Also store the raw latlngs for polygon rotation support
        latlngs: e.layer.getLatLngs ? e.layer.getLatLngs() : null,
        shape: e.shape,
      };

      callbackRef.current(payload);
    };

    map.on("pm:create", handleCreate);

    // Cleanup: only the listener — controls stay mounted
    return () => {
      map.off("pm:create", handleCreate);
    };
  }, [map]); // only re-run if the map instance changes

  // Hook into map movements
  useEffect(() => {
    if (!map || !onMapBoundsChange) return;
    const handleMoveEnd = () => {
      const b = map.getBounds();
      onMapBoundsChange({
        south: b.getSouth(),
        west: b.getWest(),
        north: b.getNorth(),
        east: b.getEast(),
        center: b.getCenter()
      });
    };
    map.on("moveend", handleMoveEnd);
    return () => map.off("moveend", handleMoveEnd);
  }, [map, onMapBoundsChange]);

  return null;
};

// ─────────────────────────────────────────────────────────────
//  HostMap — public component
// ─────────────────────────────────────────────────────────────
const HostMap = ({ onBoundsSelected, registeredSlots = [], height = "500px", onMapBoundsChange }) => {
  return (
    <div className="map-wrapper" style={{ height }}>
      <MapContainer
        center={[41.015, 28.979]}
        zoom={15}
        maxZoom={22}
        style={{ height: "100%", width: "100%" }}
      >
        <TileLayer
          url={CARTO_DARK}
          attribution='&copy; OSM &copy; CARTO'
          maxZoom={22}
          maxNativeZoom={19}
        />
        <HostMapInner
          onBoundsSelected={onBoundsSelected}
          registeredSlots={registeredSlots}
          onMapBoundsChange={onMapBoundsChange}
        />
      </MapContainer>
      <div className="map-overlay-label">
        <span className="dot dot-yellow" style={{ display: "inline-block" }} />&nbsp;
        RECTANGLE TOOL (TOP LEFT) → DRAW SLOT // GREEN = REGISTERED
      </div>
    </div>
  );
};

export default HostMap;
