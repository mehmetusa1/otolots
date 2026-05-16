import React from "react";
import { X, Wallet } from "lucide-react";
import { useWalletProviders } from "../hooks/useWalletProviders";

// Wallet icon fallbacks (SVG data URIs) for when EIP-6963 doesn't provide icons
const WALLET_ICONS = {
  "io.metamask": (
    <svg viewBox="0 0 40 40" width="32" height="32">
      <path d="M33.3 3.3L22.2 11.4l2-4.7 9.1-3.4z" fill="#E17726"/>
      <path d="M6.7 3.3l11 8.2-1.9-4.8-9.1-3.4z" fill="#E27625"/>
      <path d="M29 27.4l-3 4.6 6.4 1.8 1.8-6.2-5.2-.2z" fill="#E27625"/>
      <path d="M3.8 27.6l1.8 6.2 6.4-1.8-3-4.6-5.2.2z" fill="#E27625"/>
      <path d="M11.6 18.2l-1.8 2.7 6.4.3-.2-6.9-4.4 3.9z" fill="#E27625"/>
      <path d="M28.4 18.2l-4.5-4-1.5 7 6.4-.3-0.4-2.7z" fill="#E27625"/>
      <path d="M12 32l3.8-1.8-3.3-2.6-.5 4.4z" fill="#E27625"/>
      <path d="M24.2 30.2l3.8 1.8-.5-4.4-3.3 2.6z" fill="#E27625"/>
    </svg>
  ),
  "app.phantom": (
    <svg viewBox="0 0 40 40" width="32" height="32">
      <rect width="40" height="40" rx="8" fill="#AB9FF2"/>
      <path d="M8 20c0-6.6 5.4-12 12-12s12 5.4 12 12c0 4.4-2.4 8.3-6 10.4v-4.4c2.4-1.6 4-4.3 4-7.3 0-4.8-3.9-8.7-8.7-8.7s-8.7 3.9-8.7 8.7c0 3 1.6 5.7 4 7.3v4.4C12.4 28.3 10 24.4 10 20h-2z" fill="white"/>
      <circle cx="16" cy="20" r="2" fill="white"/>
      <circle cx="24" cy="20" r="2" fill="white"/>
    </svg>
  ),
};

const getWalletIcon = (info) => {
  if (info.icon) {
    return <img src={info.icon} alt={info.name} width={32} height={32} style={{ borderRadius: 6 }} />;
  }
  return WALLET_ICONS[info.rdns] || <Wallet size={32} color="var(--yellow)" />;
};

// ─────────────────────────────────────────────────────────────
//  WalletPicker — Modal shown when user clicks Connect Wallet
// ─────────────────────────────────────────────────────────────
const WalletPicker = ({ onSelect, onClose }) => {
  const providers = useWalletProviders();

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed", inset: 0, zIndex: 2000,
        background: "rgba(5,5,8,0.9)", backdropFilter: "blur(6px)",
        display: "flex", alignItems: "center", justifyContent: "center",
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: "var(--gray2)",
          border: "1px solid var(--yellow)",
          width: 380,
          maxWidth: "92vw",
          clipPath: "polygon(0 0, calc(100% - 20px) 0, 100% 20px, 100% 100%, 20px 100%, 0 calc(100% - 20px))",
        }}
      >
        {/* Header */}
        <div style={{
          background: "var(--yellow)", color: "var(--dark)",
          padding: "12px 20px",
          display: "flex", justifyContent: "space-between", alignItems: "center",
        }}>
          <span style={{ fontWeight: 700, letterSpacing: 3, fontSize: "1rem" }}>
            SELECT WALLET
          </span>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer" }}>
            <X size={18} />
          </button>
        </div>

        <div style={{ padding: "20px" }}>
          <p className="text-muted text-xs mb-3" style={{ letterSpacing: 1 }}>
            DETECTED WALLETS IN YOUR BROWSER:
          </p>

          {providers.length === 0 ? (
            <div style={{ textAlign: "center", padding: "30px 0" }}>
              <p className="text-red">NO WALLET DETECTED</p>
              <p className="text-muted text-xs mt-2">
                Install MetaMask or Phantom to continue.
              </p>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {providers.map((p) => (
                <button
                  key={p.info.rdns}
                  onClick={() => onSelect(p.provider, p.info.name)}
                  style={{
                    background: "var(--gray3)",
                    border: "1px solid var(--gray3)",
                    color: "var(--light)",
                    padding: "14px 18px",
                    display: "flex", alignItems: "center", gap: 14,
                    cursor: "pointer",
                    fontFamily: "var(--sans)", fontSize: "1.1rem",
                    fontWeight: 600, letterSpacing: 1,
                    transition: "all 200ms",
                    width: "100%",
                    textAlign: "left",
                  }}
                  onMouseEnter={e => {
                    e.currentTarget.style.borderColor = "var(--yellow)";
                    e.currentTarget.style.background = "rgba(252,238,10,0.06)";
                    e.currentTarget.style.color = "var(--yellow)";
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.borderColor = "var(--gray3)";
                    e.currentTarget.style.background = "var(--gray3)";
                    e.currentTarget.style.color = "var(--light)";
                  }}
                >
                  {getWalletIcon(p.info)}
                  <span>{p.info.name}</span>
                </button>
              ))}
            </div>
          )}

          <p className="text-muted text-xs mt-3" style={{ textAlign: "center" }}>
            Network will be switched to Monad Testnet automatically.
          </p>
        </div>
      </div>
    </div>
  );
};

export default WalletPicker;
