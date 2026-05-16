import React, { useState, useEffect, useCallback, useRef } from "react";
import { ethers } from "ethers";
import { ParkingCircle, RefreshCw, LogOut, CheckCircle, AlertCircle, Loader, Bot } from "lucide-react";
import DriverMap from "../components/DriverMap";
import SlotModal from "../components/SlotModal";
import { useSpots } from "../hooks/useSpots";

const DriverPanel = ({ contract, account }) => {
  const { spots, loading, loadAllSpots, mockReserveSpot, mockReleaseSpot } = useSpots(contract);
  const [selectedSpot, setSelectedSpot] = useState(null); // slot clicked on map
  const [mapBounds, setMapBounds] = useState(null);
  
  const [checkoutSpotId, setCheckoutSpotId] = useState("");
  const [checkoutTx, setCheckoutTx] = useState({ status: "idle", hash: "", error: "" });
  
  const [botTx, setBotTx] = useState({ status: "idle", hash: "", error: "" });
  
  const botTxRef = useRef(botTx);
  useEffect(() => { botTxRef.current = botTx; }, [botTx]);

  // Load spots when contract ready
  useEffect(() => {
    if (contract) loadAllSpots();
  }, [contract, loadAllSpots]);

  // When a spot is reserved, update map immediately
  const handleReserved = useCallback((spotId) => {
    // Optimistic update: mark this spot as occupied locally before re-fetch
    setSelectedSpot(null);
    // Short delay then reload from contract
    setTimeout(() => loadAllSpots(), 2000);
  }, [loadAllSpots]);

  // ─── Simple checkout — no GPS required from driver ───────────────
  const handleCheckout = async () => {
    if (!contract || !checkoutSpotId)
      return setCheckoutTx({ status: "error", hash: "", error: "Spot ID gir." });
    try {
      setCheckoutTx({ status: "loading", hash: "", error: "" });
      const tx = await contract.checkOut(checkoutSpotId);
      setCheckoutTx({ status: "loading", hash: tx.hash, error: "" });
      await tx.wait();
      setCheckoutTx({ status: "success", hash: tx.hash, error: "" });
      setCheckoutSpotId("");
      await loadAllSpots();
    } catch (err) {
      setCheckoutTx({ status: "error", hash: "", error: err.reason || err.message });
    }
  };

  // ─── Autonomous Agent (Driver / Circulation) ──────────────────────
  const spawnDriverBot = async () => {
    const mockSpots = spots.filter(s => s.isMock);
    if (mockSpots.length === 0) return;

    try {
      // 50% chance: reserve an available spot / 50%: release an occupied spot (checkout sim)
      const doRelease = Math.random() > 0.5;

      if (doRelease) {
        const occupied = mockSpots.filter(s => !s.available);
        if (occupied.length === 0) return;
        const target = occupied[Math.floor(Math.random() * occupied.length)];
        setBotTx({ status: "loading", hash: "", error: `🚗 Araç ayrılıyor: Slot #${target.id} boşalıyor...` });
        mockReleaseSpot(target.id);
        setBotTx({ status: "success", hash: "0xRelease...", error: `Slot #${target.id} müsait hale geldi (yeşil).` });
      } else {
        const available = mockSpots.filter(s => s.available);
        if (available.length === 0) return;
        const inBounds = mapBounds
          ? available.filter(s => {
              if (!s.bounds) return false;
              const { lat, lng } = s.bounds.center;
              return lat >= mapBounds.south && lat <= mapBounds.north
                  && lng >= mapBounds.west  && lng <= mapBounds.east;
            })
          : [];
        const pool   = inBounds.length > 0 ? inBounds : available;
        const target = pool[Math.floor(Math.random() * pool.length)];
        setBotTx({ status: "loading", hash: "", error: `⛓ Bot Slot #${target.id} rezerve ediyor...` });
        mockReserveSpot(target.id);
        setBotTx({ status: "success", hash: "0xBotAuto...", error: `Bot Slot #${target.id} kiraladı (kırmızı).` });
      }

      setSelectedSpot(null);
      setTimeout(() => {
        if (botTxRef.current.status === "success") {
          setBotTx({ status: "idle", hash: "", error: "" });
        }
      }, 4000);
    } catch (err) {
      console.error(err);
      setBotTx({ status: "error", hash: "", error: err.message });
      setTimeout(() => {
        if (botTxRef.current.status === "error") {
          setBotTx({ status: "idle", hash: "", error: "" });
        }
      }, 4000);
    }
  };

  const spawnDriverBotRef = useRef(spawnDriverBot);
  useEffect(() => { spawnDriverBotRef.current = spawnDriverBot; });

  // ─── Background Circulation Loop (every 8 seconds) ────────────────
  useEffect(() => {
    const interval = setInterval(() => {
      if (botTxRef.current.status !== "loading") {
        spawnDriverBotRef.current();
      }
    }, 8000); // 8 saniyede bir canlı sirkülasyon
    return () => clearInterval(interval);
  }, []); // contract/account bağımsız — pure local simulation


  return (
    <div>
      <div className="page-header">
        <div className="page-title">Find & Reserve</div>
        <div className="page-sub">// DRIVER PANEL — CLICK GREEN SLOT TO RESERVE</div>
      </div>

      <div className="two-col">
        {/* Left: Map */}
        <div className="stack">
          <div className="section-header">
            <span className="section-title">
              <ParkingCircle size={16} style={{ display: "inline", marginRight: 6 }} />
              Live Slot Map
            </span>
            <button
              className="btn btn-ghost btn-sm"
              onClick={loadAllSpots}
              disabled={loading}
              style={{ width: "auto" }}
            >
              {loading ? <Loader size={14} className="pulse" /> : <RefreshCw size={14} />}
              Refresh
            </button>
          </div>

          <DriverMap
            spots={spots}
            onSpotClick={setSelectedSpot}
            onMapBoundsChange={setMapBounds}
            height="520px"
          />

          <div className="card" style={{ padding: "12px 16px" }}>
            <div className="three-col">
              <div>
                <div className="form-label">TOTAL SLOTS</div>
                <div className="card-value" style={{ fontSize: "1.5rem" }}>{spots.length}</div>
              </div>
              <div>
                <div className="form-label">AVAILABLE</div>
                <div className="card-value" style={{ fontSize: "1.5rem", color: "#39ff14" }}>
                  {spots.filter(s => s.available).length}
                </div>
              </div>
              <div>
                <div className="form-label">OCCUPIED</div>
                <div className="card-value" style={{ fontSize: "1.5rem", color: "var(--red)" }}>
                  {spots.filter(s => !s.available).length}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Checkout + Instructions */}
        <div className="stack">
          <div className="section-header">
            <span className="section-title">
              <LogOut size={16} style={{ display: "inline", marginRight: 6 }} />
              Check Out
            </span>
            <div className="section-line" />
          </div>

          <div className="card card-pink">
            <p className="text-sm text-muted mb-3">
              Check out before your time expires for a <span className="text-cyan">full deposit refund</span>.
              Overstay penalty: <span className="text-pink">3× rate/min → host</span>.
            </p>

            <div className="form-group mb-3">
              <label className="form-label">Your Active Spot ID</label>
              <input
                className="form-input"
                type="number"
                min="1"
                placeholder="e.g. 1"
                value={checkoutSpotId}
                onChange={e => setCheckoutSpotId(e.target.value)}
              />
            </div>

            <div className="card mb-3" style={{
              padding: "12px 16px", marginBottom: 16,
              background: "rgba(255,45,120,0.05)",
              border: "1px solid rgba(255,45,120,0.2)",
            }}>
              <div className="form-label mb-2">SLASHING RULES</div>
              <div className="flex justify-between text-sm mb-1">
                <span className="text-muted">On-time exit</span>
                <span className="text-cyan">Full deposit returned ✓</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted">Each minute overstay</span>
                <span className="text-pink">3× price → host</span>
              </div>
            </div>

            <button
              className="btn btn-pink"
              onClick={handleCheckout}
              disabled={!account || checkoutTx.status === "loading"}
            >
              {checkoutTx.status === "loading" ? (
                <><Loader size={16} className="pulse" /> PROCESSING...</>
              ) : (
                <><LogOut size={16} /> CHECK OUT NOW</>
              )}
            </button>

            {checkoutTx.status === "success" && (
              <div className="tx-box success">
                <CheckCircle size={12} style={{ display: "inline", marginRight: 6 }} />
                CHECKED OUT — DEPOSIT RETURNED
                <br />TX: {checkoutTx.hash.slice(0, 22)}...
              </div>
            )}
            {checkoutTx.status === "error" && (
              <div className="tx-box error">
                <AlertCircle size={12} style={{ display: "inline", marginRight: 6 }} />
                {checkoutTx.error}
              </div>
            )}
          </div>

          {/* Instructions */}
          <div className="card" style={{ padding: "14px 16px" }}>
            <div className="form-label mb-2">HOW TO RESERVE</div>
            <ol style={{ paddingLeft: 18, fontSize: "0.85rem", lineHeight: 2, marginBottom: 16 }}>
              <li>Click a <span className="text-yellow">GREEN</span> slot on the map</li>
              <li>Set your parking duration in minutes</li>
              <li>Review payment (rent + 2× deposit) and confirm</li>
              <li>Slot turns <span className="text-red">RED</span> instantly</li>
            </ol>

            <div className="section-line mb-3" />
            
            <div className="card" style={{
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
                Botlar arka planda her 30 saniyede bir otonom olarak müsait slotları bulup rezerve eder.
              </p>
              
              {botTx.status === "loading" && (
                <div className="mt-2 text-xs text-cyan">
                  <Loader size={12} className="pulse" style={{ display: "inline", marginRight: 4 }} />
                  {botTx.error}
                </div>
              )}
            </div>

            {botTx.status === "success" && (
              <div className="tx-box success mt-3">
                <CheckCircle size={12} style={{ display: "inline", marginRight: 6 }} />
                {botTx.error}
                <br />TX: {botTx.hash.slice(0, 22)}...
              </div>
            )}
            {botTx.status === "error" && (
              <div className="tx-box error mt-3">
                <AlertCircle size={12} style={{ display: "inline", marginRight: 6 }} />
                {botTx.error}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Slot Modal — appears when user clicks a map slot */}
      {selectedSpot && (
        <SlotModal
          spot={selectedSpot}
          account={account}
          contract={contract}
          onClose={() => setSelectedSpot(null)}
          onReserved={handleReserved}
        />
      )}
    </div>
  );
};

export default DriverPanel;
