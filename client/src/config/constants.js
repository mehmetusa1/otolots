// ============================================================
// OTOLOTS - Contract Config & ABI
// Monad Testnet (Chain ID: 10143)
// ⚠️  DO NOT replace the contents of this file with raw JSON.
//    This file must remain a valid ES module with exports.
// ============================================================

// ⚠️  This is the SMART CONTRACT address, NOT your wallet address.
//    Your wallet: 0x6650F3F0F0Ea49e8E1a62FD280114A2C9dFe74ED
//    Replace below with address from Remix after deploying updated Otolots.sol
export const CONTRACT_ADDRESS = "0x4e576DE6478e3fF46255a259cE74EDc4C39268A6";

export const MONAD_TESTNET = {
  chainId: "0x279F", // 10143 in hex
  chainName: "Monad Testnet",
  nativeCurrency: { name: "MON", symbol: "MON", decimals: 18 },
  rpcUrls: ["https://testnet-rpc.monad.xyz"],
  blockExplorerUrls: ["https://testnet.monadexplorer.com"],
};

// ─── ABI — v3: Host Proof-of-Location + Multi-Agent ─────────────────
//
//  registerSpot(uint256, int256, int256, int256, int256)
//    _pricePerMinute, _slotLat, _slotLng, _hostLat, _hostLng
//    → PoL: host must be within 500m of the slot at registration
//
//  checkOut(uint256)  — back to simple, no location params
//
//  reserveSpot / checkOut: no tx.origin → contract-to-contract safe
// ─────────────────────────────────────────────────────────────────────
export const ABI = [
  // ── Events ──────────────────────────────────────────────────────
  {
    anonymous: false,
    inputs: [
      { indexed: true, internalType: "uint256", name: "spotId", type: "uint256" },
      { indexed: true, internalType: "address", name: "driver", type: "address" },
      { indexed: false, internalType: "uint256", name: "refundedDeposit", type: "uint256" },
    ],
    name: "CheckedOutClean",
    type: "event",
  },
  {
    anonymous: false,
    inputs: [
      { indexed: true, internalType: "uint256", name: "spotId", type: "uint256" },
      { indexed: true, internalType: "address", name: "driver", type: "address" },
      { indexed: false, internalType: "uint256", name: "penaltyPaid", type: "uint256" },
      { indexed: false, internalType: "uint256", name: "refundedLeft", type: "uint256" },
    ],
    name: "CheckedOutWithPenalty",
    type: "event",
  },
  {
    anonymous: false,
    inputs: [
      { indexed: true, internalType: "uint256", name: "spotId", type: "uint256" },
      { indexed: true, internalType: "address", name: "provider", type: "address" },
      { indexed: false, internalType: "uint256", name: "pricePerMinute", type: "uint256" },
      { indexed: false, internalType: "int256", name: "lat", type: "int256" },
      { indexed: false, internalType: "int256", name: "lng", type: "int256" },
    ],
    name: "SpotRegistered",
    type: "event",
  },
  {
    anonymous: false,
    inputs: [
      { indexed: true, internalType: "uint256", name: "spotId", type: "uint256" },
      { indexed: true, internalType: "address", name: "driver", type: "address" },
      { indexed: false, internalType: "uint256", name: "endTime", type: "uint256" },
      { indexed: false, internalType: "uint256", name: "deposit", type: "uint256" },
    ],
    name: "SpotReserved",
    type: "event",
  },

  // ── Write functions ──────────────────────────────────────────────
  {
    // Simple checkout — no location params (PoL removed from checkout)
    inputs: [
      { internalType: "uint256", name: "_spotId", type: "uint256" },
    ],
    name: "checkOut",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    // Host PoL: 5 params — slotLat/slotLng from map, hostLat/hostLng from GPS
    inputs: [
      { internalType: "uint256", name: "_pricePerMinute", type: "uint256" },
      { internalType: "int256", name: "_slotLat", type: "int256" },
      { internalType: "int256", name: "_slotLng", type: "int256" },
      { internalType: "int256", name: "_hostLat", type: "int256" },
      { internalType: "int256", name: "_hostLng", type: "int256" },
    ],
    name: "registerSpot",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [
      { internalType: "uint256", name: "_spotId", type: "uint256" },
      { internalType: "uint256", name: "_durationMinutes", type: "uint256" },
      { internalType: "address", name: "_targetDriver", type: "address" },
    ],
    name: "reserveSpot",
    outputs: [],
    stateMutability: "payable",
    type: "function",
  },

  // ── View functions ───────────────────────────────────────────────
  {
    inputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    name: "activeReservations",
    outputs: [
      { internalType: "address", name: "driver", type: "address" },
      { internalType: "uint256", name: "startTime", type: "uint256" },
      { internalType: "uint256", name: "endTime", type: "uint256" },
      { internalType: "uint256", name: "depositAmount", type: "uint256" },
      { internalType: "bool", name: "isOccupied", type: "bool" },
    ],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [{ internalType: "uint256", name: "_spotId", type: "uint256" }],
    name: "isSpotAvailable",
    outputs: [{ internalType: "bool", name: "", type: "bool" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    name: "parkingSpots",
    outputs: [
      { internalType: "uint256", name: "id", type: "uint256" },
      { internalType: "address payable", name: "provider", type: "address" },
      { internalType: "uint256", name: "pricePerMinute", type: "uint256" },
      { internalType: "bool", name: "isActive", type: "bool" },
      { internalType: "int256", name: "lat", type: "int256" },
      { internalType: "int256", name: "lng", type: "int256" },
    ],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "spotCounter",
    outputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "MAX_LAT_DIFF",
    outputs: [{ internalType: "int256", name: "", type: "int256" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "MAX_LNG_DIFF",
    outputs: [{ internalType: "int256", name: "", type: "int256" }],
    stateMutability: "view",
    type: "function",
  },
];