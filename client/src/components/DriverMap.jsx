import React, { useEffect, useRef, useCallback } from "react";
import { MapContainer, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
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
//  DriverMapInner — renders all spots as colored rectangles
// ─────────────────────────────────────────────────────────────
const DriverMapInner = ({ spots, onSpotClick, onMapBoundsChange }) => {
  const map = useMap();
  const layersRef = useRef([]);
  const onSpotClickRef = useRef(onSpotClick);

  useEffect(() => { onSpotClickRef.current = onSpotClick; });

  // Send bounds when map is ready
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

  useEffect(() => {
    // Clear previous layers
    layersRef.current.forEach(l => l.remove());
    layersRef.current = [];

    spots.forEach(spot => {
      if (!spot.bounds) return;
      const { ne, sw } = spot.bounds;

      const isAvailable = spot.available;
      const color = isAvailable ? "#39ff14" : "#FF003C";
      const fillColor = isAvailable
        ? "rgba(57,255,20,0.15)"
        : "rgba(255,0,60,0.15)";

      const rect = L.rectangle(
        [[sw.lat, sw.lng], [ne.lat, ne.lng]],
        {
          color,
          fillColor,
          weight: 2,
          fillOpacity: 1,
          interactive: true,
          bubblingMouseEvents: false,
        }
      ).addTo(map);

      // Tooltip on hover
      rect.bindTooltip(
        `<b>Slot #${spot.id}</b><br/>${isAvailable ? "✅ AVAILABLE" : "🔴 OCCUPIED"}`,
        { sticky: true, className: "cp-tooltip" }
      );

      // Click only on available spots
      if (isAvailable) {
        rect.on("click", () => onSpotClickRef.current(spot));
        rect.on("mouseover", () => rect.setStyle({ weight: 3, color: "#FCEE0A" }));
        rect.on("mouseout", () => rect.setStyle({ weight: 2, color }));
      }

      layersRef.current.push(rect);
    });
  }, [map, spots]);

  return null;
};

// ─────────────────────────────────────────────────────────────
//  DriverMap — public component
// ─────────────────────────────────────────────────────────────
const DriverMap = ({ spots, onSpotClick, height = "500px", onMapBoundsChange }) => {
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
        <DriverMapInner spots={spots} onSpotClick={onSpotClick} onMapBoundsChange={onMapBoundsChange} />
      </MapContainer>
      <div className="map-overlay-label">
        <span className="dot dot-green" style={{ display: "inline-block" }} />&nbsp;
        GREEN = AVAILABLE // RED = OCCUPIED // CLICK TO RESERVE
      </div>
    </div>
  );
};

export default DriverMap;
