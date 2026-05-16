import React, { useState } from "react";
import { ethers } from "ethers";
import { X, ParkingCircle, User, CheckCircle, AlertCircle, Loader } from "lucide-react";

// ─────────────────────────────────────────────────────────────
//  SlotModal — shown when driver clicks an available spot
// ─────────────────────────────────────────────────────────────
const SlotModal = ({ spot, account, contract, onClose, onReserved, onMockReserve }) => {
  const [duration, setDuration] = useState("60");
  const [selfMode, setSelfMode] = useState(true);
  const [targetDriver, setTargetDriver] = useState("");
  const [txState, setTxState] = useState({ status: "idle", hash: "", error: "" });

  if (!spot) return null;

  const priceWei    = BigInt(spot.pricePerMinute ?? "0"); // string OR BigInt → BigInt
  const durationBig = BigInt(Number(duration) || 0);
  const rent        = priceWei * durationBig;
  const deposit     = rent * 2n;
  const total       = rent + deposit;

  const handleReserve = async () => {
    if (!duration || Number(duration) <= 0)
      return setTxState({ status: "error", error: "Enter a valid duration." });

    // ── Mock spot: reserve locally, no MetaMask ──────────────────────
    if (spot.isMock) {
      setTxState({ status: "loading", hash: "", error: "" });
      await new Promise(r => setTimeout(r, 600)); // brief animation
      onMockReserve && onMockReserve(spot.id);
      setTxState({ status: "success", hash: "0xMockLocal...", error: "" });
      onReserved && onReserved(spot.id);
      return;
    }

    // ── Real on-chain spot ───────────────────────────────────────────
    if (!contract) return setTxState({ status: "error", error: "Connect wallet first." });
    const rawDriver = selfMode ? account : targetDriver.trim();
    let driver;
    try {
      driver = ethers.getAddress(rawDriver);
    } catch {
      return setTxState({ status: "error", error: "Invalid Ethereum address." });
    }

    try {
      setTxState({ status: "loading", hash: "", error: "" });
      const tx = await contract.reserveSpot(spot.id, duration, driver, { value: total });
      setTxState({ status: "loading", hash: tx.hash, error: "" });
      await tx.wait();
      setTxState({ status: "success", hash: tx.hash, error: "" });
      onReserved(spot.id);
    } catch (err) {
      setTxState({ status: "error", hash: "", error: err.reason || err.message });
    }
  };

  return (
    // Backdrop
    <div
      onClick={onClose}
      style={{
        position: "fixed", inset: 0, zIndex: 1000,
        background: "rgba(5,5,8,0.85)", backdropFilter: "blur(4px)",
        display: "flex", alignItems: "center", justifyContent: "center",
      }}
    >
      {/* Modal box — stopPropagation prevents backdrop close on inner click */}
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: "var(--gray2)",
          border: "1px solid var(--yellow)",
          width: "460px",
          maxWidth: "95vw",
          clipPath: "polygon(0 0, calc(100% - 20px) 0, 100% 20px, 100% 100%, 20px 100%, 0 calc(100% - 20px))",
        }}
      >
        {/* Header */}
        <div style={{
          background: "var(--yellow)", color: "var(--dark)",
          padding: "12px 20px", display: "flex", justifyContent: "space-between", alignItems: "center",
        }}>
          <span style={{ fontWeight: 700, letterSpacing: 3, fontSize: "1rem" }}>
            SLOT #{spot.id} — RESERVE
          </span>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer" }}>
            <X size={18} />
          </button>
        </div>

        <div style={{ padding: "20px" }}>
          {/* Spot Details */}
          <div className="card card-cyan mb-3" style={{ padding: "12px 16px", marginBottom: 16 }}>
            <div className="flex justify-between mb-2">
              <span className="form-label">PROVIDER</span>
              <span className="text-mono text-xs text-cyan">
                {spot.provider.slice(0, 8)}...{spot.provider.slice(-6)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="form-label">PRICE / MIN</span>
              <span className="text-yellow" style={{ fontWeight: 700 }}>
                {ethers.formatEther(priceWei)} MON
              </span>
            </div>
          </div>

          {/* Duration */}
          <div className="form-group mb-3">
            <label className="form-label">Duration (minutes)</label>
            <input
              className="form-input"
              type="number"
              min="1"
              value={duration}
              onChange={e => setDuration(e.target.value)}
              style={{ fontSize: "1.2rem" }}
            />
          </div>

          {/* Reserve For */}
          <div className="form-group mb-3">
            <label className="form-label">Reserve For</label>
            <div className="flex gap-2 mb-2">
              <button
                className={`btn btn-sm ${selfMode ? "btn-yellow" : "btn-ghost"}`}
                onClick={() => setSelfMode(true)}
                style={{ width: "auto" }}
              >
                <User size={14} /> Myself
              </button>
              <button
                className={`btn btn-sm ${!selfMode ? "btn-cyan" : "btn-ghost"}`}
                onClick={() => setSelfMode(false)}
                style={{ width: "auto" }}
              >
                <User size={14} /> Someone Else
              </button>
            </div>
            {!selfMode && (
              <input
                className="form-input"
                type="text"
                placeholder="0x... driver address"
                value={targetDriver}
                onChange={e => setTargetDriver(e.target.value)}
              />
            )}
          </div>

          {/* Payment Breakdown */}
          {durationBig > 0n && (
            <div className="card mb-3" style={{ padding: "12px 16px", marginBottom: 16 }}>
              <div className="form-label mb-2">PAYMENT BREAKDOWN</div>
              <div className="flex justify-between text-sm mb-1">
                <span className="text-muted">Rent ({duration} min)</span>
                <span className="text-yellow text-mono">{ethers.formatEther(rent)} MON</span>
              </div>
              <div className="flex justify-between text-sm mb-1">
                <span className="text-muted">Deposit (2× rent)</span>
                <span className="text-cyan text-mono">{ethers.formatEther(deposit)} MON</span>
              </div>
              <div className="divider"></div>
              <div className="flex justify-between">
                <span className="text-muted">TOTAL DUE</span>
                <span className="text-yellow" style={{ fontSize: "1.2rem", fontWeight: 700 }}>
                  {ethers.formatEther(total)} MON
                </span>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          {txState.status !== "success" ? (
            <button
              className="btn btn-yellow"
              onClick={handleReserve}
              disabled={!account || txState.status === "loading"}
            >
              {txState.status === "loading" ? (
                <><Loader size={16} className="pulse" /> PROCESSING...</>
              ) : (
                <><ParkingCircle size={16} /> RESERVE & PAY</>
              )}
            </button>
          ) : (
            <button className="btn btn-ghost" onClick={onClose}>
              CLOSE — SLOT RESERVED ✓
            </button>
          )}

          {/* TX status */}
          {txState.status === "success" && (
            <div className="tx-box success mt-3">
              <CheckCircle size={12} style={{ display: "inline", marginRight: 6 }} />
              RESERVED! Rent sent to host. Deposit locked.
              <br />TX: {txState.hash.slice(0, 24)}...
            </div>
          )}
          {txState.status === "error" && (
            <div className="tx-box error mt-3">
              <AlertCircle size={12} style={{ display: "inline", marginRight: 6 }} />
              {txState.error}
            </div>
          )}
          {txState.status === "loading" && txState.hash && (
            <div className="tx-box loading mt-3">
              CONFIRMING ON MONAD... TX: {txState.hash.slice(0, 24)}...
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default SlotModal;
