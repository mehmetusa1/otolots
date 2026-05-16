import { useState, useCallback, useRef } from "react";
import { ISTANBUL_SEED_SLOTS } from "../utils/seedSlots";

const STORAGE_KEY      = "otolots_spot_coords";
const MOCK_STORAGE_KEY = "otolots_mock_spots";

const loadCoordsFromStorage = () => {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}"); } catch { return {}; }
};
const saveCoordsToStorage = (coords) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(coords));
};

const loadMockSpots = () => {
  try { return JSON.parse(localStorage.getItem(MOCK_STORAGE_KEY) || "[]"); } catch { return []; }
};
const saveMockSpots = (mocks) => {
  localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(mocks));
};

// ── Instant seed on every app start ────────────────────────────────
// 30 pre-computed Istanbul roadside slots → 75% occupied (red) from frame 1
const OCCUPIED_RATIO = 0.75;
const seedMocks = ISTANBUL_SEED_SLOTS.map((bounds, i) => {
  const occupied = (i / ISTANBUL_SEED_SLOTS.length) < OCCUPIED_RATIO;
  return {
    id: 10000 + i + 1,
    provider: "0xBotAgent...",
    pricePerMinute: "1000000000000000", // 0.001 ETH as string (avoids BigInt serialisation issues)
    isActive: true,
    available: !occupied,
    reservation: { isOccupied: occupied },
    bounds,
    isMock: true,
  };
});
saveMockSpots(seedMocks);


export const useSpots = (contract) => {
  const [spots, setSpots]   = useState([]);
  const [loading, setLoading] = useState(false);
  const coordsRef = useRef(loadCoordsFromStorage());

  // ── Save on-chain spot coordinates ────────────────────────────────
  const saveSpotCoords = useCallback((spotId, bounds) => {
    coordsRef.current = { ...coordsRef.current, [String(spotId)]: bounds };
    saveCoordsToStorage(coordsRef.current);
  }, []);

  // ── Load chain spots + merge with local mocks ──────────────────────
  const loadAllSpots = useCallback(async () => {
    if (!contract) return;
    try {
      setLoading(true);
      const counter = await contract.spotCounter();
      const total   = Number(counter);

      let chainSpots = [];
      if (total > 0) {
        const promises = [];
        for (let i = 1; i <= total; i++) {
          promises.push(
            Promise.all([
              contract.parkingSpots(i),
              contract.isSpotAvailable(i),
              contract.activeReservations(i),
            ]).then(([spot, available, reservation]) => ({
              id: Number(spot.id),
              provider: spot.provider,
              pricePerMinute: spot.pricePerMinute.toString(), // string to avoid BigInt JSON error
              isActive: spot.isActive,
              available,
              reservation: {
                driver: reservation.driver,
                endTime: Number(reservation.endTime),
                depositAmount: reservation.depositAmount,
                isOccupied: reservation.isOccupied,
              },
              bounds: coordsRef.current[String(i)] || null,
            }))
          );
        }
        const loaded = await Promise.all(promises);
        chainSpots = loaded.filter(s => s.isActive);
      }

      const mocks = loadMockSpots();
      setSpots([...chainSpots, ...mocks]);
    } catch (err) {
      console.error("loadAllSpots error:", err);
    } finally {
      setLoading(false);
    }
  }, [contract]);

  // ── Push a fresh render with latest mocks (no contract call) ──────
  const refreshMocks = useCallback(() => {
    const mocks = loadMockSpots();
    setSpots(prev => {
      const chainSpots = prev.filter(s => !s.isMock);
      return [...chainSpots, ...mocks];
    });
  }, []);

  // ── Bulk-init: create many spots at once, some pre-occupied ───────
  //    occupiedRatio: 0.0–1.0  (default 0.75)
  const bulkInitMockSpots = useCallback((boundsArray, occupiedRatio = 0.75) => {
    const mocks = [];
    boundsArray.forEach((spotBounds, i) => {
      const occupied = Math.random() < occupiedRatio;
      mocks.push({
        id: 10000 + i + 1,
        provider: "0xBotAgent...",
        pricePerMinute: "1000000000000000", // 0.001 ETH as string — no BigInt
        isActive: true,
        available: !occupied,
        reservation: { isOccupied: occupied },
        bounds: spotBounds,
        isMock: true,
      });
    });
    saveMockSpots(mocks);
    refreshMocks();
  }, [refreshMocks]);

  // ── Add a single new available mock spot ──────────────────────────
  const addMockSpot = useCallback((spotBounds) => {
    const mocks  = loadMockSpots();
    const newId  = 10000 + mocks.length + 1;
    mocks.push({
      id: newId,
      provider: "0xBotAgent...",
      pricePerMinute: "1000000000000000", // 0.001 ETH as string — no BigInt
      isActive: true,
      available: true,
      reservation: { isOccupied: false },
      bounds: spotBounds,
      isMock: true,
    });
    saveMockSpots(mocks);
    refreshMocks();
  }, [refreshMocks]);

  // ── Reserve an available mock spot → occupied (red) ───────────────
  const mockReserveSpot = useCallback((spotId) => {
    const mocks = loadMockSpots();
    const idx   = mocks.findIndex(s => s.id === spotId);
    if (idx !== -1) {
      mocks[idx].available = false;
      mocks[idx].reservation = { isOccupied: true };
      saveMockSpots(mocks);
    }
    refreshMocks();
  }, [refreshMocks]);

  // ── Release an occupied mock spot → available again (green) ───────
  const mockReleaseSpot = useCallback((spotId) => {
    const mocks = loadMockSpots();
    const idx   = mocks.findIndex(s => s.id === spotId);
    if (idx !== -1) {
      mocks[idx].available = true;
      mocks[idx].reservation = { isOccupied: false };
      saveMockSpots(mocks);
    }
    refreshMocks();
  }, [refreshMocks]);

  return {
    spots,
    loading,
    loadAllSpots,
    saveSpotCoords,
    bulkInitMockSpots,
    addMockSpot,
    mockReserveSpot,
    mockReleaseSpot,
  };
};
