import React, { useState } from "react";
import { Wallet, Unlink } from "lucide-react";
import WalletPicker from "./WalletPicker";

// ─────────────────────────────────────────────────────────────
//  Navbar — Connect Wallet now opens WalletPicker modal
//  onConnect(provider, walletName) is called with the chosen
//  EIP-6963 provider so MetaMask vs Phantom doesn't conflict.
// ─────────────────────────────────────────────────────────────
const Navbar = ({ account, onConnect, onDisconnect, loading, walletName }) => {
  const [pickerOpen, setPickerOpen] = useState(false);

  const shortAddr = account
    ? `${account.slice(0, 6)}...${account.slice(-4)}`
    : "";

  const handleSelect = (provider, name) => {
    setPickerOpen(false);
    onConnect(provider, name); // passes selected provider up to App/useWallet
  };

  return (
    <>
      <nav className="navbar">
        <div className="navbar-logo">OTOLOTS</div>

        <div className="navbar-right">
          <span className="nav-badge">
            <span className="dot dot-yellow" style={{ display: "inline-block" }} />
            Monad Testnet
          </span>

          {account ? (
            <div className="flex items-center gap-3">
              {walletName && (
                <span style={{ fontSize: "0.72rem", color: "var(--yellow)", letterSpacing: 1 }}>
                  {walletName.toUpperCase()}
                </span>
              )}
              <span style={{ fontFamily: "var(--mono)", fontSize: "0.8rem", color: "var(--cyan)" }}>
                {shortAddr}
              </span>
              <button
                className="btn btn-ghost btn-sm"
                onClick={onDisconnect}
                style={{ width: "auto" }}
              >
                <Unlink size={14} />
                Disconnect
              </button>
            </div>
          ) : (
            <button
              className="btn btn-yellow btn-sm"
              onClick={() => setPickerOpen(true)}
              disabled={loading}
              style={{ width: "auto" }}
            >
              <Wallet size={16} />
              {loading ? "Connecting..." : "Connect Wallet"}
            </button>
          )}
        </div>
      </nav>

      {/* Wallet selector modal — only rendered when open */}
      {pickerOpen && (
        <WalletPicker
          onSelect={handleSelect}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </>
  );
};

export default Navbar;
