import { useState, useCallback, useEffect, useRef } from "react";
import { ethers } from "ethers";
import { CONTRACT_ADDRESS, ABI, MONAD_TESTNET } from "../config/constants";

// ─────────────────────────────────────────────────────────────
//  SAFE WALLET HOOK
//  Rules that prevent the MetaMask spam loop:
//
//  1. Page load  → ONLY "eth_accounts" (read-only, NEVER pops up)
//  2. User click → "eth_requestAccounts" (user-triggered only)
//  3. Network switch → ONLY on user-triggered connect, NEVER on restore
//  4. Event listeners → registered once, never re-registered
//  5. isConnecting guard  → prevents concurrent calls (map events etc.)
// ─────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────
//  ENS FIX — Nuclear approach for Ethers v6 on Monad
//
//  Ethers v6 runs ENS resolution inside populateTransaction()
//  even when the "to" field is already a checksummed hex address.
//  The only reliable way to disable it is to override resolveName
//  on the provider so it always returns the input as-is.
// ─────────────────────────────────────────────────────────────

const buildSession = async (ethereumProvider) => {
  const provider = new ethers.BrowserProvider(ethereumProvider, {
    chainId: 10143,
    name: "monad-testnet",
  });

  // noEns: intercepts ALL resolveName calls.
  // WHY try-catch instead of isAddress():
  //   ethers.isAddress() returns FALSE for hex addresses with wrong EIP-55
  //   checksum casing (e.g. "0xE7b52B...") → noEns returned null → UNCONFIGURED_NAME.
  //   ethers.getAddress() normalizes ANY valid hex address to correct checksum,
  //   regardless of input casing. If it throws, the input is truly not an address.
  const noEns = async (name) => {
    try {
      return ethers.getAddress(name); // normalizes + validates hex address
    } catch {
      return null; // genuinely not an address — no ENS on Monad anyway
    }
  };
  provider.resolveName = noEns;


  const signer = await provider.getSigner();

  // Patch signer — ethers v6 calls signer.resolveName() inside
  // JsonRpcSigner.populateTransaction() → checkAddress() independently.
  // This is the actual call site that was still throwing ENS errors.
  signer.resolveName = noEns;

  const account = ethers.getAddress(await signer.getAddress());
  const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);
  return { signer, account, contract };
};

export const useWallet = () => {
  const [account, setAccount] = useState("");
  const [contract, setContract] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Guard: prevents concurrent connect calls (e.g. from map drag events)
  const isConnecting = useRef(false);

  // ── STEP 1: Switch network on the CHOSEN provider (not window.ethereum) ──
  const switchToMonad = async (rawProvider) => {
    try {
      await rawProvider.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: MONAD_TESTNET.chainId }],
      });
    } catch (err) {
      if (
        err.code === 4902 ||
        err.code === -32603 ||
        err.message?.toLowerCase().includes("unrecognized chain") ||
        err.message?.toLowerCase().includes("unexpected")
      ) {
        await rawProvider.request({
          method: "wallet_addEthereumChain",
          params: [MONAD_TESTNET],
        });
        await rawProvider.request({
          method: "wallet_switchEthereumChain",
          params: [{ chainId: MONAD_TESTNET.chainId }],
        });
      } else {
        throw err;
      }
    }
  };

  // ── STEP 2: Silent session restore (NO popup, NO network switch) ──
  const restoreSession = useCallback(async () => {
    if (typeof window.ethereum === "undefined") return;
    if (isConnecting.current) return;
    try {
      isConnecting.current = true;
      const accounts = await window.ethereum.request({ method: "eth_accounts" });
      if (accounts.length === 0) return;
      // buildSession internally creates BrowserProvider(window.ethereum, MONAD_NETWORK)
      const { account, contract } = await buildSession(window.ethereum);
      setAccount(account);
      setContract(contract);
    } catch (err) {
      console.warn("Session restore failed:", err.message);
    } finally {
      isConnecting.current = false;
    }
  }, []);

  // ── STEP 3: User-triggered connect — receives the CHOSEN provider from WalletPicker ──
  const connect = useCallback(async (selectedProvider) => {
    // selectedProvider = the EIP-6963 or legacy provider the user clicked
    const rawProvider = selectedProvider || window.ethereum;
    if (!rawProvider) {
      setError("No wallet detected. Please install MetaMask.");
      return;
    }
    if (isConnecting.current) return;
    try {
      isConnecting.current = true;
      setLoading(true);
      setError("");

      // 1. Switch/add Monad on the chosen provider specifically
      await switchToMonad(rawProvider);

      // 2. Request accounts on the chosen provider
      await rawProvider.request({ method: "eth_requestAccounts" });

      // 3. Build session using the chosen provider
      const { account, contract } = await buildSession(rawProvider);

      setAccount(account);
      setContract(contract);
    } catch (err) {
      if (err.code === 4001) {
        setError("Connection rejected by user.");
      } else {
        setError(err.message || "Connection failed.");
      }
      console.error("connect() error:", err);
    } finally {
      setLoading(false);
      isConnecting.current = false;
    }
  }, []);

  const disconnect = useCallback(() => {
    setAccount("");
    setContract(null);
    setError("");
  }, []);

  // ── STEP 4: Register event listeners + silent restore — ONCE on mount ──
  useEffect(() => {
    // Silent session restore on mount (no popup)
    restoreSession();

    if (typeof window.ethereum === "undefined") return;

    const handleAccountsChanged = (accounts) => {
      if (accounts.length === 0) {
        disconnect();
      } else {
        // Account switched — re-init session silently (already unlocked)
        restoreSession();
      }
    };

    const handleChainChanged = (newChainId) => {
      // ⚠️  DO NOT call window.location.reload() here.
      // Vite HMR triggers chainChanged on every hot-reload → infinite loop.
      // Instead: just silently rebuild the session with the new chain.
      // If the new chain is NOT Monad, we clear the session so the user
      // sees the “Connect Wallet” button again and must reconnect manually.
      const monadHex = MONAD_TESTNET.chainId.toLowerCase();
      if (newChainId.toLowerCase() === monadHex) {
        restoreSession();
      } else {
        // Wrong network — drop session, show error
        disconnect();
      }
    };

    window.ethereum.on("accountsChanged", handleAccountsChanged);
    window.ethereum.on("chainChanged", handleChainChanged);

    return () => {
      window.ethereum.removeListener("accountsChanged", handleAccountsChanged);
      window.ethereum.removeListener("chainChanged", handleChainChanged);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // ← intentionally empty: restoreSession/disconnect are stable refs

  return { account, contract, loading, error, connect, disconnect };
};

// ─────────────────────────────────────────────────────────────
//  CONTRACT FUNCTIONS HOOK
// ─────────────────────────────────────────────────────────────
export const useOtolots = (contract) => {
  const [txLoading, setTxLoading] = useState(false);
  const [txHash, setTxHash] = useState("");
  const [txError, setTxError] = useState("");

  const resetTx = () => {
    setTxHash("");
    setTxError("");
  };

  const registerSpot = useCallback(async (priceWei) => {
    if (!contract) return;
    try {
      setTxLoading(true);
      resetTx();
      const tx = await contract.registerSpot(priceWei);
      setTxHash(tx.hash);
      await tx.wait();
      return tx.hash;
    } catch (err) {
      setTxError(err.reason || err.message);
    } finally {
      setTxLoading(false);
    }
  }, [contract]);

  const reserveSpot = useCallback(async (spotId, durationMinutes, targetDriver, totalValueWei) => {
    if (!contract) return;
    try {
      setTxLoading(true);
      resetTx();
      const tx = await contract.reserveSpot(spotId, durationMinutes, targetDriver, {
        value: totalValueWei,
      });
      setTxHash(tx.hash);
      await tx.wait();
      return tx.hash;
    } catch (err) {
      setTxError(err.reason || err.message);
    } finally {
      setTxLoading(false);
    }
  }, [contract]);

  const checkOut = useCallback(async (spotId) => {
    if (!contract) return;
    try {
      setTxLoading(true);
      resetTx();
      const tx = await contract.checkOut(spotId);
      setTxHash(tx.hash);
      await tx.wait();
      return tx.hash;
    } catch (err) {
      setTxError(err.reason || err.message);
    } finally {
      setTxLoading(false);
    }
  }, [contract]);

  const isSpotAvailable = useCallback(async (spotId) => {
    if (!contract) return false;
    try {
      return await contract.isSpotAvailable(spotId);
    } catch { return false; }
  }, [contract]);

  const getParkingSpot = useCallback(async (spotId) => {
    if (!contract) return null;
    try {
      const s = await contract.parkingSpots(spotId);
      return { id: Number(s.id), provider: s.provider, pricePerMinute: s.pricePerMinute, isActive: s.isActive };
    } catch { return null; }
  }, [contract]);

  const getActiveReservation = useCallback(async (spotId) => {
    if (!contract) return null;
    try {
      const r = await contract.activeReservations(spotId);
      return {
        driver: r.driver,
        startTime: Number(r.startTime),
        endTime: Number(r.endTime),
        depositAmount: r.depositAmount,
        isOccupied: r.isOccupied,
      };
    } catch { return null; }
  }, [contract]);

  const getSpotCounter = useCallback(async () => {
    if (!contract) return 0n;
    try { return await contract.spotCounter(); }
    catch { return 0n; }
  }, [contract]);

  return {
    txLoading, txHash, txError,
    registerSpot, reserveSpot, checkOut,
    isSpotAvailable, getParkingSpot, getActiveReservation, getSpotCounter,
  };
};
