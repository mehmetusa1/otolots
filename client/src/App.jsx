import React, { useState } from "react";
import Navbar from "./components/Navbar";
import HostPanel from "./pages/HostPanel";
import DriverPanel from "./pages/DriverPanel";
import { useWallet } from "./hooks/useOtolots";
import { MapPin, Car } from "lucide-react";
import "./App.css";

const TABS = [
  { id: "host",   label: "Host Panel",   icon: <MapPin size={16} /> },
  { id: "driver", label: "Driver Panel", icon: <Car size={16} /> },
];

function App() {
  const [activeTab, setActiveTab] = useState("host");
  const [walletName, setWalletName] = useState("");

  const { account, loading, error, contract, connect, disconnect } = useWallet();

  const handleConnect = (provider, name) => {
    setWalletName(name || "");
    connect(provider);
  };

  const handleDisconnect = () => {
    setWalletName("");
    disconnect();
  };

  return (
    <div className="min-h-screen">
      <Navbar
        account={account}
        onConnect={handleConnect}
        onDisconnect={handleDisconnect}
        loading={loading}
        walletName={walletName}
      />

      {/* Tab Bar */}
      <div className="tab-bar">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            className={`tab-btn ${activeTab === tab.id ? "active" : ""}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* Error Banner */}
      {error && (
        <div style={{
          background: "rgba(255, 0, 60, 0.08)",
          border: "1px solid rgba(255, 0, 60, 0.4)",
          padding: "10px 40px",
          fontFamily: "var(--mono)",
          fontSize: "0.75rem",
          color: "var(--red)",
          letterSpacing: "1px",
        }}>
          ⚠ {error}
        </div>
      )}

      {/* Page Content */}
      <div className="main-content">
        {activeTab === "host" && (
          <HostPanel contract={contract} account={account} />
        )}
        {activeTab === "driver" && (
          <DriverPanel contract={contract} account={account} />
        )}
      </div>
    </div>
  );
}

export default App;
