import { useState, useEffect } from "react";

// ─────────────────────────────────────────────────────────────
//  useWalletProviders — EIP-6963 + legacy fallback
//
//  EIP-6963 is the modern multi-wallet standard. Each installed
//  wallet fires "eip6963:announceProvider" on the window and
//  exposes { info: { name, icon, rdns }, provider } objects.
//
//  Fallback: window.ethereum.providers[] (MetaMask legacy API)
//  Final fallback: single window.ethereum with flag detection.
// ─────────────────────────────────────────────────────────────

export const useWalletProviders = () => {
  const [providers, setProviders] = useState([]); // [{ info, provider }]

  useEffect(() => {
    const discovered = new Map(); // rdns → { info, provider }

    // ── EIP-6963 listener ──
    const handleAnnounce = (event) => {
      const { info, provider } = event.detail;
      discovered.set(info.rdns, { info, provider });
      setProviders([...discovered.values()]);
    };

    window.addEventListener("eip6963:announceProvider", handleAnnounce);

    // Trigger all installed wallets to announce themselves
    window.dispatchEvent(new Event("eip6963:requestProvider"));

    // ── Legacy fallback: window.ethereum.providers[] ──
    // (Used by older MetaMask / Coinbase wallet versions)
    if (discovered.size === 0) {
      const legacyProviders = window.ethereum?.providers;
      if (Array.isArray(legacyProviders) && legacyProviders.length > 0) {
        legacyProviders.forEach((p) => {
          const name = p.isMetaMask && !p.isPhantom
            ? "MetaMask"
            : p.isPhantom
            ? "Phantom"
            : p.isCoinbaseWallet
            ? "Coinbase Wallet"
            : "Unknown Wallet";
          const rdns = name.toLowerCase().replace(/\s/g, ".");
          discovered.set(rdns, {
            info: { name, rdns, icon: null },
            provider: p,
          });
        });
        setProviders([...discovered.values()]);
      }
    }

    // ── Single-provider fallback ──
    // Both wallets injected but didn't announce via EIP-6963
    if (discovered.size === 0 && window.ethereum) {
      // Try to find MetaMask in a Phantom-overridden environment
      const eth = window.ethereum;
      const single = {
        info: {
          name: eth.isPhantom ? "Phantom" : "MetaMask",
          rdns: eth.isPhantom ? "app.phantom" : "io.metamask",
          icon: null,
        },
        provider: eth,
      };
      setProviders([single]);

      // Also check if Phantom separately exposes its own provider
      if (window.phantom?.ethereum && !eth.isPhantom) {
        setProviders([
          single,
          {
            info: { name: "Phantom", rdns: "app.phantom", icon: null },
            provider: window.phantom.ethereum,
          },
        ]);
      }
    }

    // Give wallets 300ms to announce themselves before falling back
    const timer = setTimeout(() => {
      if (discovered.size === 0) {
        // Re-run legacy detection as last resort
        if (window.ethereum) {
          const opts = [];
          // Check if MetaMask is hidden behind Phantom
          if (window.ethereum.isPhantom && window.phantom?.ethereum !== window.ethereum) {
            // Phantom overrode window.ethereum — find MetaMask separately
          }
          if (window.phantom?.ethereum) {
            opts.push({
              info: { name: "Phantom", rdns: "app.phantom", icon: null },
              provider: window.phantom.ethereum,
            });
          }
          // Try to access MetaMask directly if it exists under a different key
          const metamask = window.ethereum?.isMetaMask && !window.ethereum?.isPhantom
            ? window.ethereum
            : null;
          if (metamask) {
            opts.unshift({
              info: { name: "MetaMask", rdns: "io.metamask", icon: null },
              provider: metamask,
            });
          }
          if (opts.length > 0) setProviders(opts);
        }
      }
    }, 300);

    return () => {
      window.removeEventListener("eip6963:announceProvider", handleAnnounce);
      clearTimeout(timer);
    };
  }, []);

  return providers;
};
