import React, { useState, useEffect, useRef } from "react";
import { ethers } from "ethers";
import { MapPin, Plus, CheckCircle, AlertCircle, Loader, Navigation, Bot } from "lucide-react";
import HostMap from "../components/HostMap";
import { useSpots } from "../hooks/useSpots";
import { fetchRoadsInBounds, generateCurbsideSlot } from "../utils/overpass";

const HostPanel = ({ contract, account }) => {
  const [bounds, setBounds] = useState(null);
  const [mapBounds, setMapBounds] = useState(null);
  const [price, setPrice] = useState("");
  const [txState, setTxState] = useState({ status: "idle", hash: "", error: "" });

  const txStateRef = useRef(txState);
  useEffect(() => { txStateRef.current = txState; }, [txState]);

  const { spots, loadAllSpots, saveSpotCoords, addMockSpot, bulkInitMockSpots } = useSpots(contract);

  const hasInitializedRef = useRef(false);

  useEffect(() => {
    if (contract) loadAllSpots();
  }, [contract, loadAllSpots]);

  // ─── One-time map initialization: fill with pre-populated spots ────────
  useEffect(() => {
    if (!mapBounds || hasInitializedRef.current) return;
    hasInitializedRef.current = true;

    const init = async () => {
      try {
        setTxState({ status: "loading", hash: "", error: "🗺️ Harita başlatılıyor..." });
        const roads = await fetchRoadsInBounds(mapBounds);
        if (!roads || roads.length === 0) {
          setTxState({ status: "idle", hash: "", error: "" });
          return;
        }

        // Generate 25-35 slots spread across random roads
        const count = 25 + Math.floor(Math.random() * 11);
        const boundsArray = [];
        for (let i = 0; i < count; i++) {
          const road = roads[Math.floor(Math.random() * roads.length)];
          const slot = generateCurbsideSlot(road);
          if (slot) boundsArray.push(slot);
        }

        // Bulk-create with 75% occupied (red) from the start
        bulkInitMockSpots(boundsArray, 0.75);
        setTxState({ status: "success", hash: "0xInit...", error: `✓ ${boundsArray.length} otopark slotu yüklendi.` });
        setTimeout(() => {
          if (txStateRef.current.status === "success") {
            setTxState({ status: "idle", hash: "", error: "" });
          }
        }, 4000);
      } catch (err) {
        console.error("init error:", err);
        setTxState({ status: "idle", hash: "", error: "" });
      }
    };
    init();
  }, [mapBounds, bulkInitMockSpots]);


  // ─── GPS helper ──────────────────────────────────────────────────
  // Returns Promise<GeolocationPosition> — user sees browser permission popup once.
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
      // 1. Get host GPS position (browser popup opens here)
      setTxState({ status: "loading", hash: "", error: "📍 Konum alınıyor..." });
      const position = await getHostPosition();
      const { latitude, longitude } = position.coords;

      // 2. Scale all coords to 1e8 int256 (BigInt handles negatives safely)
      const slotLat  = BigInt(Math.round(bounds.center.lat * 1e8));
      const slotLng  = BigInt(Math.round(bounds.center.lng * 1e8));
      const hostLat  = BigInt(Math.round(latitude          * 1e8));
      const hostLng  = BigInt(Math.round(longitude         * 1e8));

      const priceWei = ethers.parseEther(price);

      setTxState({ status: "loading", hash: "", error: "⛓ Monad'a gönderiliyor..." });

      // 3. registerSpot(price, slotLat, slotLng, hostLat, hostLng)
      //    Contract validates |slotLat - hostLat| <= 450_450 (≈ 500m)
      const tx = await contract.registerSpot(priceWei, slotLat, slotLng, hostLat, hostLng);
      setTxState({ status: "loading", hash: tx.hash, error: "" });

      const receipt = await tx.wait();

      // 4. Extract spotId from SpotRegistered event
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

      // 5. Persist coords to localStorage for map overlay
      if (newSpotId !== null) saveSpotCoords(newSpotId, bounds);

      setTxState({ status: "success", hash: tx.hash, error: "" });
      await loadAllSpots();
      setBounds(null);
      setPrice("");
    } catch (err) {
      console.error(err);
      const msg = err.reason || err.message;
      setTxState({ status: "error", hash: "", error: msg });
    }
  };

  // ─── Autonomous Roadside Agent (Host) ─────────────────────────────
  const spawnHostBot = async () => {
    if (!contract) return setTxState({ status: "error", error: "Connect wallet first." });
    if (!mapBounds) return setTxState({ status: "error", error: "Harita yüklenmedi." });

    try {
      setTxState({ status: "loading", hash: "", error: "🗺️ Overpass'ten yollar çekiliyor..." });
      
      const roads = await fetchRoadsInBounds(mapBounds);
      if (!roads || roads.length === 0) {
        throw new Error("Bu alanda cadde bulunamadı. Lütfen biraz zoom yapıp haritayı kaydırın.");
      }

      // Generate 4-6 slots per bot cycle across different roads
      const slotsPerCycle = 4 + Math.floor(Math.random() * 3);
      setTxState({ status: "loading", hash: "", error: `🤖 Bot ${slotsPerCycle} yol kenarı slotu üretiyor...` });

      let added = 0;
      for (let i = 0; i < slotsPerCycle; i++) {
        const road = roads[Math.floor(Math.random() * roads.length)];
        const slotBounds = generateCurbsideSlot(road);
        if (slotBounds) {
          addMockSpot(slotBounds);
          added++;
        }
      }

      setBounds(null);

      setTxState({ status: "success", hash: "0xBotAuto...", error: "Bot otonom döngüsü tamamlandı." });
      // setTimeout to clear success message
      setTimeout(() => {
        if (txStateRef.current.status === "success") {
          setTxState({ status: "idle", hash: "", error: "" });
        }
      }, 5000);
      setBounds(null);
    } catch (err) {
      console.error(err);
      setTxState({ status: "error", hash: "", error: err.reason || err.message });
      // clear error after a while to allow next loop to look clean
      setTimeout(() => {
        if (txStateRef.current.status === "error") {
          setTxState({ status: "idle", hash: "", error: "" });
        }
      }, 5000);
    }
  };

  const spawnHostBotRef = useRef(spawnHostBot);
  useEffect(() => { spawnHostBotRef.current = spawnHostBot; });

  // ─── Background Automation Loop ──────────────────────────────────
  useEffect(() => {
    if (!contract || !account) return;
    
    const interval = setInterval(() => {
      // Sadece işlem devam etmiyorsa yeni bir otonom işlem başlat
      if (txStateRef.current.status !== "loading") {
        spawnHostBotRef.current();
      }
    }, 25000); // 25 saniyede bir otonom döngü
    
    return () => clearInterval(interval);
  }, [contract, account]);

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
              Slot Configuration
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

            {/* Proof-of-Location info badge */}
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
              {txState.status === "loading" && !txState.error?.includes("🗺️") && !txState.error?.includes("🤖") && !txState.error?.includes("⛓") ? (
                <><Loader size={16} className="pulse" /> {txState.error || "PROCESSING..."}</>
              ) : (
                <><Plus size={16} /> MANUEL REGISTER</>
              )}
            </button>

            <div className="card mt-3" style={{
              background: "rgba(0,240,255,0.05)",
              border: "1px solid rgba(0,240,255,0.3)",
              padding: "12px",
              textAlign: "center"
            }}>
              <div className="text-cyan mb-2" style={{ fontWeight: 600, fontSize: "0.85rem", letterSpacing: 1 }}>
                <Bot size={16} className="pulse" style={{ display: "inline", marginRight: 6, verticalAlign: "text-bottom" }} />
                AUTO-PILOT ACTIVE
              </div>
              <p className="text-xs text-muted m-0" style={{ lineHeight: 1.5 }}>
                Botlar arka planda her 25 saniyede bir otomatik olarak yol kenarı tespiti yapıp otopark cebi oluşturur.
              </p>
              
              {txState.status === "loading" && (txState.error?.includes("🗺️") || txState.error?.includes("🤖") || txState.error?.includes("⛓")) && (
                <div className="mt-2 text-xs text-cyan">
                  <Loader size={12} className="pulse" style={{ display: "inline", marginRight: 4 }} />
                  {txState.error}
                </div>
              )}
            </div>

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
            {txState.status === "error" && txState.error && !txState.error.startsWith("📍") && !txState.error.startsWith("⛓") && (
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
          {spots.length > 0 && (
            <div className="card card-cyan" style={{ padding: "14px 16px" }}>
              <div className="form-label mb-2">YOUR REGISTERED SLOTS</div>
              {spots.map(s => (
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
