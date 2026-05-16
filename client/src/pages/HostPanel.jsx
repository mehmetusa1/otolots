import React, { useState, useEffect, useRef } from "react";
import { ethers } from "ethers";
import { MapPin, Plus, CheckCircle, AlertCircle, Loader, Navigation } from "lucide-react";
import HostMap from "../components/HostMap";
import { useSpots } from "../hooks/useSpots";
import { fetchRoadsInBounds, generateCurbsideSlot } from "../utils/overpass";

const HostPanel = ({ contract, account }) => {
  const [bounds, setBounds]     = useState(null);
  const [mapBounds, setMapBounds] = useState(null);
  const [price, setPrice]       = useState("");
  const [txState, setTxState]   = useState({ status: "idle", hash: "", error: "" });

  const txStateRef = useRef(txState);
  useEffect(() => { txStateRef.current = txState; }, [txState]);

  const { spots, loadAllSpots, saveSpotCoords, bulkInitMockSpots } = useSpots(contract);
  const hasInitializedRef = useRef(false);

  useEffect(() => {
    if (contract) loadAllSpots();
  }, [contract, loadAllSpots]);

  // ─── One-time map init: load extra Overpass slots on first bounds ──
  useEffect(() => {
    if (!mapBounds || hasInitializedRef.current) return;
    hasInitializedRef.current = true;

    const init = async () => {
      try {
        const roads = await fetchRoadsInBounds(mapBounds);
        if (!roads || roads.length === 0) return;

        const count = 20 + Math.floor(Math.random() * 11);
        const boundsArray = [];
        for (let i = 0; i < count; i++) {
          const road = roads[Math.floor(Math.random() * roads.length)];
          const slot = generateCurbsideSlot(road);
          if (slot) boundsArray.push(slot);
        }
        bulkInitMockSpots(boundsArray, 0.75);
      } catch (err) {
        console.error("init error:", err);
      }
    };
    init();
  }, [mapBounds, bulkInitMockSpots]);

  // ─── GPS helper ──────────────────────────────────────────────────
  const getHostPosition = () =>
    new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("Tarayıcınız konum servisini desteklemiyor."));
        return;
      }
      navigator.geolocation.getCurrentPosition(resolve, (err) => {
        const msgs = {
          1: "Konum izni reddedildi. Tarayıcı ayarlarından izin ver.",
          2: "Konum sinyal hatası. GPS/WiFi kontrol et.",
          3: "Konum isteği zaman aşımına uğradı.",
        };
        reject(new Error(msgs[err.code] || "Konum hatası."));
      }, { enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 });
    });

  // ─── Register with Host PoL ──────────────────────────────────────
  const handleRegister = async () => {
    if (!contract) return setTxState({ status: "error", error: "Connect wallet first." });
    if (!bounds)   return setTxState({ status: "error", error: "Draw a rectangle on the map first." });
    if (!price || isNaN(price) || Number(price) <= 0)
      return setTxState({ status: "error", error: "Enter a valid price per minute." });

    try {
      setTxState({ status: "loading", hash: "", error: "📍 Konum alınıyor..." });
      const position = await getHostPosition();
      const { latitude, longitude } = position.coords;

      const slotLat  = BigInt(Math.round(bounds.center.lat * 1e8));
      const slotLng  = BigInt(Math.round(bounds.center.lng * 1e8));
      const hostLat  = BigInt(Math.round(latitude          * 1e8));
      const hostLng  = BigInt(Math.round(longitude         * 1e8));
      const priceWei = ethers.parseEther(price);

      setTxState({ status: "loading", hash: "", error: "⛓ Monad'a gönderiliyor..." });

      const tx = await contract.registerSpot(priceWei, slotLat, slotLng, hostLat, hostLng);
      setTxState({ status: "loading", hash: tx.hash, error: "" });

      const receipt = await tx.wait();

      let newSpotId = null;
      if (receipt?.logs) {
        for (const log of receipt.logs) {
          try {
            const parsed = contract.interface.parseLog(log);
            if (parsed?.name === "SpotRegistered") {
              newSpotId = Number(parsed.args.spotId);
              break;
            }
          } catch { /* skip */ }
        }
      }

      if (newSpotId !== null) saveSpotCoords(newSpotId, bounds);

      setTxState({ status: "success", hash: tx.hash, error: "" });
      await loadAllSpots();
      setBounds(null);
      setPrice("");
    } catch (err) {
      console.error(err);
      setTxState({ status: "error", hash: "", error: err.reason || err.message });
    }
  };

  return (
    <div>
      <div className="page-header">
        <div className="page-title">Register Slot</div>
        <div className="page-sub">// HOST PANEL — DEFINE YOUR PARKING TERRITORY</div>
      </div>

      <div className="two-col">
        {/* Left: Map */}
        <div className="stack">
          <div className="section-header">
            <span className="section-title">
              <MapPin size={16} style={{ display: "inline", marginRight: 6 }} />
              Slot Haritası
            </span>
            <div className="section-line" />
          </div>

          {/* Live occupancy stats */}
          <div className="card" style={{ padding: "10px 14px", marginBottom: 8 }}>
            <div className="three-col">
              <div>
                <div className="form-label">TOPLAM SLOT</div>
                <div className="card-value" style={{ fontSize: "1.4rem" }}>{spots.length}</div>
              </div>
              <div>
                <div className="form-label">🔴 DOLU</div>
                <div className="card-value" style={{ fontSize: "1.4rem", color: "var(--red)" }}>
                  {spots.filter(s => !s.available).length}
                </div>
              </div>
              <div>
                <div className="form-label">🟢 BOŞ</div>
                <div className="card-value" style={{ fontSize: "1.4rem", color: "#39ff14" }}>
                  {spots.filter(s => s.available).length}
                </div>
              </div>
            </div>
          </div>

          <HostMap
            onBoundsSelected={setBounds}
            onMapBoundsChange={setMapBounds}
            registeredSlots={spots}
            height="520px"
          />
        </div>

        {/* Right: Form */}
        <div className="stack">
          <div className="section-header">
            <span className="section-title">
              <Plus size={16} style={{ display: "inline", marginRight: 6 }} />
              Register Slot
            </span>
            <div className="section-line" />
          </div>

          <div className="card">
            {/* Coordinate display */}
            <div className="form-group mb-3">
              <label className="form-label">Detected Coordinates</label>
              <div className={`coord-display ${bounds ? "has-data" : ""}`}>
                {bounds
                  ? `NE: ${bounds.ne.lat.toFixed(6)}, ${bounds.ne.lng.toFixed(6)}\nSW: ${bounds.sw.lat.toFixed(6)}, ${bounds.sw.lng.toFixed(6)}\nCTR: ${bounds.center.lat.toFixed(6)}, ${bounds.center.lng.toFixed(6)}`
                  : "AWAITING SPATIAL INPUT..."}
              </div>
            </div>

            {/* Proof-of-Location badge */}
            <div className="card mb-3" style={{
              padding: "10px 14px",
              background: "rgba(0,240,255,0.04)",
              border: "1px solid rgba(0,240,255,0.2)",
              fontSize: "0.78rem",
              color: "var(--cyan)",
              letterSpacing: 1,
            }}>
              <Navigation size={12} style={{ display: "inline", marginRight: 6 }} />
              PROOF OF LOCATION — HOST MUST BE WITHIN 500m OF SLOT AT REGISTRATION
            </div>

            {/* Price per minute */}
            <div className="form-group mb-3">
              <label className="form-label">Price Per Minute (MON)</label>
              <input
                className="form-input"
                type="number"
                step="0.0001"
                min="0"
                placeholder="e.g. 0.001"
                value={price}
                onChange={e => setPrice(e.target.value)}
              />
            </div>

            {/* Price breakdown preview */}
            {price && bounds && (
              <div className="card card-cyan mb-3" style={{ padding: "12px 16px", marginBottom: 16 }}>
                <div className="form-label mb-2">EXAMPLE BOOKING (60 min)</div>
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-muted">Rent (60 min)</span>
                  <span className="text-yellow text-mono">
                    {(Number(price) * 60).toFixed(4)} MON
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted">Deposit (1× rent)</span>
                  <span className="text-cyan text-mono">
                    {(Number(price) * 60).toFixed(4)} MON
                  </span>
                </div>
              </div>
            )}

            <button
              className="btn btn-yellow"
              onClick={handleRegister}
              disabled={!account || txState.status === "loading"}
            >
              {txState.status === "loading" ? (
                <><Loader size={16} className="pulse" /> {txState.error || "PROCESSING..."}</>
              ) : (
                <><Plus size={16} /> REGISTER SLOT</>
              )}
            </button>

            {!account && (
              <p className="text-xs text-red mt-2" style={{ textAlign: "center" }}>
                CONNECT WALLET TO REGISTER
              </p>
            )}

            {txState.status === "success" && (
              <div className="tx-box success">
                <CheckCircle size={12} style={{ display: "inline", marginRight: 6 }} />
                SLOT REGISTERED — HOST PoL VERIFIED ✓
                <br />TX: {txState.hash.slice(0, 22)}...
              </div>
            )}
            {txState.status === "error" && txState.error && (
              <div className="tx-box error">
                <AlertCircle size={12} style={{ display: "inline", marginRight: 6 }} />
                {txState.error}
              </div>
            )}
            {txState.status === "loading" && txState.hash && (
              <div className="tx-box loading">
                CONFIRMING ON MONAD... {txState.hash.slice(0, 22)}...
              </div>
            )}
          </div>

          {/* Active slots summary */}
          {spots.filter(s => !s.isMock).length > 0 && (
            <div className="card card-cyan" style={{ padding: "14px 16px" }}>
              <div className="form-label mb-2">YOUR REGISTERED SLOTS</div>
              {spots.filter(s => !s.isMock).map(s => (
                <div key={s.id} className="flex justify-between text-sm mb-1">
                  <span className="text-muted">Slot #{s.id}</span>
                  <span className={s.available ? "text-yellow" : "text-red"}>
                    {s.available ? "● AVAILABLE" : "● OCCUPIED"}
                  </span>
                  <span className="text-mono text-xs">
                    {ethers.formatEther(s.pricePerMinute)} MON/min
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default HostPanel;
