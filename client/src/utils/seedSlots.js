/**
 * Pre-computed curbside slot seeds for Istanbul streets.
 * Loaded INSTANTLY on app start — no API call needed.
 *
 * Slot dimensions (one car exactly):
 *   Latitude  extent: 0.000040° ≈ 4.4 m  (car length)
 *   Longitude extent: 0.000024° ≈ 2.0 m  (car width, corrected for 41°N)
 *   → sw = center − half, ne = center + half
 *
 *   lat  half = 0.000020
 *   lng  half = 0.000012
 */

const CAR_LAT = 0.000020; // half car-length in latitude
const CAR_LNG = 0.000012; // half car-width in longitude (at 41°N)

const spot = (lat, lng) => ({
  center: { lat, lng },
  sw: { lat: lat - CAR_LAT, lng: lng - CAR_LNG },
  ne: { lat: lat + CAR_LAT, lng: lng + CAR_LNG },
  shape: "Rectangle",
});

export const ISTANBUL_SEED_SLOTS = [
  // Vatan Caddesi (D100) – Fatih
  spot(41.01592, 28.94810),
  spot(41.01612, 28.94756),
  spot(41.01573, 28.94873),
  spot(41.01648, 28.94701),
  spot(41.01537, 28.94940),

  // Millet Caddesi – Fatih
  spot(41.01420, 28.94520),
  spot(41.01401, 28.94562),
  spot(41.01438, 28.94481),

  // Ordu Caddesi – Beyazıt
  spot(41.01250, 28.95680),
  spot(41.01272, 28.95612),
  spot(41.01231, 28.95748),

  // Kennedy Caddesi – Bakırköy
  spot(40.97540, 28.87320),
  spot(40.97562, 28.87265),
  spot(40.97518, 28.87375),

  // Fevzi Çakmak Caddesi – Bağcılar
  spot(41.03620, 28.85490),
  spot(41.03643, 28.85432),
  spot(41.03598, 28.85551),

  // Büyükdere Caddesi – Levent
  spot(41.08120, 29.01040),
  spot(41.08142, 29.00985),
  spot(41.08098, 29.01097),

  // Bağdat Caddesi – Kadıköy
  spot(40.97890, 29.07230),
  spot(40.97912, 29.07162),
  spot(40.97868, 29.07298),

  // Barbaros Bulvarı – Beşiktaş
  spot(41.04320, 29.00810),
  spot(41.04342, 29.00752),

  // Bağlarbaşı Caddesi – Üsküdar
  spot(41.02360, 29.02480),
  spot(41.02382, 29.02415),

  // Halaskargazi Caddesi – Şişli
  spot(41.05620, 28.98740),
  spot(41.05642, 28.98681),
  spot(41.05598, 28.98801),

  // Atatürk Bulvarı – Ataşehir
  spot(40.99710, 29.12350),
  spot(40.99732, 29.12285),
];
