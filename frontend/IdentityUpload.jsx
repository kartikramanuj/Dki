// frontend/src/components/IdentityUpload.jsx
// Handles: file selection → browser-side SHA-256 hash → submit to contract

import React, { useState } from "react";
import { ethers } from "ethers";
import IDENTITY_VERIFIER_ABI from "../abis/IdentityVerifier.json";

const CONTRACT_ADDRESS = process.env.REACT_APP_IDENTITY_VERIFIER;

// Status labels matching the contract enum
const STATUS_MAP = {
  0: { label: "Not Submitted", color: "#6b7280" },
  1: { label: "Pending Review", color: "#f59e0b" },
  2: { label: "Verified ✓",    color: "#10b981" },
  3: { label: "Rejected ✗",    color: "#ef4444" },
};

export default function IdentityUpload() {
  const [file,      setFile]      = useState(null);
  const [docHash,   setDocHash]   = useState("");
  const [status,    setStatus]    = useState(null);   // on-chain status
  const [txLoading, setTxLoading] = useState(false);
  const [txHash,    setTxHash]    = useState("");
  const [error,     setError]     = useState("");
  const [account,   setAccount]   = useState("");

  // ── Connect wallet ──────────────────────────────────────────
  const connectWallet = async () => {
    try {
      if (!window.ethereum) throw new Error("MetaMask not found");
      const [addr] = await window.ethereum.request({ method: "eth_requestAccounts" });
      setAccount(addr);
      await fetchStatus(addr);
    } catch (e) {
      setError(e.message);
    }
  };

  // ── Hash document in browser (no upload to server) ──────────
  const handleFileChange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    setFile(f);
    setError("");

    try {
      // Read file as ArrayBuffer
      const buffer = await f.arrayBuffer();
      // SHA-256 via Web Crypto API
      const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
      // Convert to hex bytes32 (keccak256 equivalent for frontend use)
      const hashArray  = Array.from(new Uint8Array(hashBuffer));
      const hashHex    = "0x" + hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
      setDocHash(hashHex);
    } catch (e) {
      setError("Could not hash file: " + e.message);
    }
  };

  // ── Fetch current on-chain status ───────────────────────────
  const fetchStatus = async (addr) => {
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const contract = new ethers.Contract(CONTRACT_ADDRESS, IDENTITY_VERIFIER_ABI, provider);
      const s = await contract.getStatus(addr || account);
      setStatus(Number(s));
    } catch (e) {
      console.warn("Could not fetch status:", e.message);
    }
  };

  // ── Submit hash to contract ──────────────────────────────────
  const submitToChain = async () => {
    setError(""); setTxHash("");
    if (!docHash)  return setError("Please select a document first.");
    if (!account)  return setError("Please connect your wallet.");

    try {
      setTxLoading(true);
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer   = await provider.getSigner();
      const contract = new ethers.Contract(CONTRACT_ADDRESS, IDENTITY_VERIFIER_ABI, signer);

      const tx = await contract.submitDocument(docHash);
      setTxHash(tx.hash);
      await tx.wait();
      await fetchStatus(account);
    } catch (e) {
      setError(e.reason || e.message || "Transaction failed");
    } finally {
      setTxLoading(false);
    }
  };

  const st = STATUS_MAP[status] || STATUS_MAP[0];

  return (
    <div style={styles.card}>
      <h2 style={styles.title}>Identity Verification</h2>
      <p style={styles.sub}>
        Your document never leaves your browser — only its hash is stored on-chain.
      </p>

      {/* Wallet connection */}
      {!account ? (
        <button style={styles.btn} onClick={connectWallet}>
          Connect Wallet
        </button>
      ) : (
        <div style={styles.accountRow}>
          <span style={styles.dot} />
          <span style={styles.accountText}>
            {account.slice(0,6)}…{account.slice(-4)}
          </span>
          {status !== null && (
            <span style={{ ...styles.statusBadge, background: st.color + "22", color: st.color, borderColor: st.color + "44" }}>
              {st.label}
            </span>
          )}
        </div>
      )}

      {/* File picker */}
      <div style={styles.dropzone}>
        <input
          type="file"
          id="doc-upload"
          style={{ display: "none" }}
          onChange={handleFileChange}
          accept=".pdf,.jpg,.jpeg,.png"
        />
        <label htmlFor="doc-upload" style={styles.dropLabel}>
          {file ? `📄 ${file.name}` : "Click to select document (PDF / Image)"}
        </label>
      </div>

      {/* Hash preview */}
      {docHash && (
        <div style={styles.hashBox}>
          <div style={styles.hashLabel}>SHA-256 Hash (stored on-chain)</div>
          <div style={styles.hashValue}>{docHash.slice(0, 20)}…{docHash.slice(-8)}</div>
        </div>
      )}

      {/* Submit button */}
      {account && (
        <button
          style={{ ...styles.btn, opacity: txLoading ? 0.6 : 1 }}
          onClick={submitToChain}
          disabled={txLoading || !docHash}
        >
          {txLoading ? "Submitting…" : "Submit to Blockchain"}
        </button>
      )}

      {/* TX hash */}
      {txHash && (
        <div style={styles.txBox}>
          ✓ Transaction submitted:{" "}
          <a
            href={`https://sepolia.etherscan.io/tx/${txHash}`}
            target="_blank" rel="noreferrer"
            style={{ color: "#818cf8" }}
          >
            {txHash.slice(0,14)}…
          </a>
        </div>
      )}

      {/* Error */}
      {error && <div style={styles.errorBox}>{error}</div>}
    </div>
  );
}

// ── Inline styles ─────────────────────────────────────────────
const styles = {
  card: {
    maxWidth: 480, margin: "60px auto", padding: "36px 32px",
    background: "#0d0f1c", border: "1px solid rgba(255,255,255,0.1)",
    borderRadius: 16, fontFamily: "sans-serif", color: "#dde1f5",
  },
  title: { fontSize: 22, fontWeight: 700, marginBottom: 8 },
  sub:   { fontSize: 13, color: "rgba(221,225,245,0.45)", marginBottom: 24, lineHeight: 1.6 },
  btn: {
    width: "100%", padding: "13px", background: "#818cf8",
    border: "none", borderRadius: 10, color: "#07080f",
    fontSize: 15, fontWeight: 600, cursor: "pointer", marginTop: 16,
  },
  accountRow: {
    display: "flex", alignItems: "center", gap: 10,
    padding: "10px 14px", background: "rgba(255,255,255,0.04)",
    borderRadius: 8, marginBottom: 16, border: "1px solid rgba(255,255,255,0.08)",
  },
  dot: { width: 8, height: 8, borderRadius: "50%", background: "#10b981" },
  accountText: { fontSize: 13, fontFamily: "monospace" },
  statusBadge: {
    marginLeft: "auto", fontSize: 11, fontWeight: 600,
    padding: "3px 10px", borderRadius: 6, border: "1px solid",
  },
  dropzone: {
    border: "1.5px dashed rgba(255,255,255,0.15)", borderRadius: 10,
    padding: "28px 20px", textAlign: "center", cursor: "pointer",
    marginBottom: 16, transition: "border-color 0.2s",
  },
  dropLabel: { fontSize: 14, color: "rgba(221,225,245,0.5)", cursor: "pointer" },
  hashBox: {
    background: "rgba(129,140,248,0.08)", border: "1px solid rgba(129,140,248,0.2)",
    borderRadius: 8, padding: "10px 14px", marginBottom: 4,
  },
  hashLabel: { fontSize: 10, color: "#818cf8", letterSpacing: "0.5px", textTransform: "uppercase", marginBottom: 4 },
  hashValue: { fontSize: 12, fontFamily: "monospace", color: "#dde1f5", wordBreak: "break-all" },
  txBox: {
    marginTop: 14, padding: "10px 14px", background: "rgba(16,185,129,0.08)",
    border: "1px solid rgba(16,185,129,0.2)", borderRadius: 8, fontSize: 12,
  },
  errorBox: {
    marginTop: 14, padding: "10px 14px", background: "rgba(239,68,68,0.08)",
    border: "1px solid rgba(239,68,68,0.22)", borderRadius: 8,
    fontSize: 13, color: "#f87171",
  },
};
