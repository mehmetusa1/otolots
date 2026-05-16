/**
 * Overpass API Helper
 * Fetches highway geometry from OpenStreetMap for a given bounding box.
 */

export async function fetchRoadsInBounds(bounds) {
  if (!bounds) return [];

  // Only drivable roads — exclude footways, paths, service alleys
  const query = `
    [out:json][timeout:10];
    (
      way["highway"~"^(motorway|trunk|primary|secondary|tertiary|residential|living_street|unclassified)$"](${bounds.south},${bounds.west},${bounds.north},${bounds.east});
    );
    out geom;
  `;

  try {
    const res = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      body: query,
    });
    if (!res.ok) throw new Error("Overpass API failed");
    
    const data = await res.json();
    const roads = [];

    if (data && data.elements) {
      data.elements.forEach(el => {
        if (el.type === "way" && el.geometry && el.geometry.length > 1) {
          // Convert to [[lat, lng], [lat, lng]]
          const coords = el.geometry.map(pt => [pt.lat, pt.lon]);
          roads.push(coords);
        }
      });
    }

    return roads;
  } catch (err) {
    console.error("fetchRoadsInBounds error:", err);
    return [];
  }
}

/**
 * Calculates a curbside offset slot given a road polyline.
 * The slot is placed ~8m from the road center line (at the curb),
 * and oriented along the road direction (rotated rectangle approximated via bounds).
 *
 * @param {Array} coords - [[lat, lng], ...]
 * @returns {Object} { center, sw, ne, shape }
 */
export function generateCurbsideSlot(coords) {
  if (!coords || coords.length < 2) return null;

  // Pick a random segment — avoid the first/last 20% to stay clear of intersections
  const minIdx = Math.floor(coords.length * 0.2);
  const maxIdx = Math.max(minIdx + 1, Math.floor(coords.length * 0.8));
  const segIdx = minIdx + Math.floor(Math.random() * (maxIdx - minIdx));
  
  const p1 = coords[segIdx];
  const p2 = coords[Math.min(segIdx + 1, coords.length - 1)];

  // Random point along the segment
  const t = 0.1 + Math.random() * 0.8;
  const centerLat = p1[0] + t * (p2[0] - p1[0]);
  const centerLng = p1[1] + t * (p2[1] - p1[1]);

  // Road direction vector (normalised)
  const dx = p2[1] - p1[1]; // longitude diff = x
  const dy = p2[0] - p1[0]; // latitude diff  = y
  const roadLen = Math.sqrt(dx * dx + dy * dy);
  if (roadLen === 0) return null;

  const ux = dx / roadLen; // unit along road
  const uy = dy / roadLen;

  // Perpendicular (normal) pointing away from road center — this is the curbside direction
  const nx = -uy;
  const ny =  ux;

  // Offset: ~8 meters from the road center line (half lane + curb gap)
  // 1 degree lat ≈ 111 000 m → 8m ≈ 0.000072 deg
  const curbOffset = 0.000072;
  const side = Math.random() > 0.5 ? 1 : -1; // left or right kerb

  // Slot center on the curb
  const slotLat = centerLat + nx * curbOffset * side;
  const slotLng = centerLng + ny * curbOffset * side;

  // Slot dimensions — exactly one car (4.4 m long × 2.0 m wide)
  // At 41°N: 1° lat ≈ 111 000 m, 1° lng ≈ 83 800 m
  // car length 4.4 m → half = 2.2 m → 2.2/111000 = 0.0000198 ≈ 0.000020 lat
  // car width  2.0 m → half = 1.0 m → 1.0/83800  = 0.0000119 ≈ 0.000012 lng
  const hw = 0.000012; // half car-width  (perpendicular to road, in lng-degrees)
  const hl = 0.000020; // half car-length (along road, in lat-degrees)

  // Four corners rotated along road direction
  const c1Lat = slotLat + nx * hw + uy * hl;
  const c1Lng = slotLng + ny * hw + ux * hl;
  const c2Lat = slotLat - nx * hw + uy * hl;
  const c2Lng = slotLng - ny * hw + ux * hl;
  const c3Lat = slotLat + nx * hw - uy * hl;
  const c3Lng = slotLng + ny * hw - ux * hl;
  const c4Lat = slotLat - nx * hw - uy * hl;
  const c4Lng = slotLng - ny * hw - ux * hl;

  const swLat = Math.min(c1Lat, c2Lat, c3Lat, c4Lat);
  const swLng = Math.min(c1Lng, c2Lng, c3Lng, c4Lng);
  const neLat = Math.max(c1Lat, c2Lat, c3Lat, c4Lat);
  const neLng = Math.max(c1Lng, c2Lng, c3Lng, c4Lng);

  return {
    center: { lat: slotLat, lng: slotLng },
    sw: { lat: swLat, lng: swLng },
    ne: { lat: neLat, lng: neLng },
    shape: "Rectangle"
  };
}
