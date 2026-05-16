import React, { useState, useEffect, useCallback, useRef } from "react";
import { ethers } from "ethers";
import { ParkingCircle, RefreshCw, LogOut, CheckCircle, AlertCircle, Loader } from "lucide-react";
import DriverMap from "../components/DriverMap";
import SlotModal from "../components/SlotModal";
import { useSpots } from "../hooks/useSpots";

const DriverPanel = ({ contract, account }) => {
  const { spots, loading, loadAllSpots, mockReserveSpot } = useSpots(contract);
  const [selectedSpot, setSelectedSpot] = useState(null);
  const [mapBounds, setMapBounds]       = useState(null);

  const [checkoutSpotId, setCheckoutSpotId] = useState("");
  const [checkoutTx, setCheckoutTx] = useState({ status: "idle", hash: "", error: "" });

  // Load spots when contract ready
  useEffect(() => {
    if (contract) loadAllSpots();
  }, [contract, loadAllSpots]);

  // When a spot is reserved, reload map
  const handleReserved = useCallback((spotId) => {
    setSelectedSpot(null);
    setTimeout(() => loadAllSpots(), 1500);
  }, [loadAllSpots]);

  // ─── Simple checkout ─────────────────────────────────────────────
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

        {/* Right: Checkout */}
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
            <ol style={{ paddingLeft: 18, fontSize: "0.85rem", lineHeight: 2, marginBottom: 0 }}>
              <li>Click a <span className="text-yellow">GREEN</span> slot on the map</li>
              <li>Set your parking duration in minutes</li>
              <li>Review payment (rent + 2× deposit) and confirm</li>
              <li>Slot turns <span className="text-red">RED</span> instantly</li>
            </ol>
          </div>
        </div>
      </div>

      {/* Slot Modal */}
      {selectedSpot && (
        <SlotModal
          spot={selectedSpot}
          account={account}
          contract={contract}
          onClose={() => setSelectedSpot(null)}
          onReserved={handleReserved}
          onMockReserve={mockReserveSpot}
        />
      )}
    </div>
  );
};

export default DriverPanel;
