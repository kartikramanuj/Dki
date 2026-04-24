// frontend/src/components/VerifierDashboard.jsx
// Only accessible by accounts added as verifiers in IdentityVerifier contract

import React, { useState } from "react";
import { ethers } from "ethers";
import IDENTITY_VERIFIER_ABI from "../abis/IdentityVerifier.json";

const CONTRACT_ADDRESS = process.env.REACT_APP_IDENTITY_VERIFIER;

export default function VerifierDashboard() {
  const [account,      setAccount]      = useState("");
  const [isVerifier,   setIsVerifier]   = useState(false);
  const [userAddress,  setUserAddress]  = useState("");
  const [identity,     setIdentity]     = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [loading,      setLoading]      = useState(false);
  const [message,      setMessage]      = useState("");
  const [error,        setError]        = useState("");

  const STATUS_LABELS = ["None", "Pending", "Verified", "Rejected"];

  // ── Connect wallet & check verifier role ──────────────────
  const connect = async () => {
    try {
      if (!window.ethereum) throw new Error("MetaMask not found");
      const [addr] = await window.ethereum.request({ method: "eth_requestAccounts" });
      setAccount(addr);

      const provider = new ethers.BrowserProvider(window.ethereum);
      const contract = new ethers.Contract(CONTRACT_ADDRESS, IDENTITY_VERIFIER_ABI, provider);
      const isV = await contract.isVerifier(addr);
      setIsVerifier(isV);
      if (!isV) setError("This wallet is not a registered verifier.");
    } catch (e) {
      setError(e.message);
    }
  };

  // ── Look up a user's submitted identity ──────────────────
  const lookup = async () => {
    setMessage(""); setError(""); setIdentity(null);
    if (!ethers.isAddress(userAddress)) return setError("Invalid Ethereum address.");

    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const contract = new ethers.Contract(CONTRACT_ADDRESS, IDENTITY_VERIFIER_ABI, provider);
      const [docHash, status, submittedAt, updatedAt, rejectionReason]
        = await contract.getIdentity(userAddress);

      setIdentity({
        docHash,
        status:          Number(status),
        submittedAt:     new Date(Number(submittedAt) * 1000).toLocaleString(),
        updatedAt:       new Date(Number(updatedAt)   * 1000).toLocaleString(),
        rejectionReason,
      });
    } catch (e) {
      setError("Could not fetch identity: " + e.message);
    }
  };

  // ── Approve user ──────────────────────────────────────────
  const verify = async () => {
    setLoading(true); setMessage(""); setError("");
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer   = await provider.getSigner();
      const contract = new ethers.Contract(CONTRACT_ADDRESS, IDENTITY_VERIFIER_ABI, signer);
      const tx = await contract.verifyDocument(userAddress);
      await tx.wait();
      setMessage(`✓ ${userAddress} has been verified.`);
      await lookup();
    } catch (e) {
      setError(e.reason || e.message);
    } finally {
      setLoading(false);
    }
  };

  // ── Reject user ──────────────────────────────────────────
  const reject = async () => {
    if (!rejectReason.trim()) return setError("Please enter a rejection reason.");
    setLoading(true); setMessage(""); setError("");
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer   = await provider.getSigner();
      const contract = new ethers.Contract(CONTRACT_ADDRESS, IDENTITY_VERIFIER_ABI, signer);
      const tx = await contract.rejectDocument(userAddress, rejectReason);
      await tx.wait();
      setMessage(`✗ ${userAddress} has been rejected.`);
      await lookup();
    } catch (e) {
      setError(e.reason || e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.card}>
      <h2 style={styles.title}>Verifier Dashboard</h2>
      <p style={styles.sub}>Review pending document submissions and approve or reject.</p>

      {!account ? (
        <button style={styles.btn} onClick={connect}>Connect Wallet</button>
      ) : (
        <div style={styles.row}>
          <span style={{ fontSize: 12, fontFamily: "monospace", color: "#818cf8" }}>
            {account.slice(0,6)}…{account.slice(-4)}
          </span>
          <span style={{ fontSize: 11, color: isVerifier ? "#10b981" : "#ef4444" }}>
            {isVerifier ? "✓ Verifier" : "✗ Not a verifier"}
          </span>
        </div>
      )}

      {account && isVerifier && (
        <>
          {/* Lookup input */}
          <div style={{ marginTop: 20 }}>
            <label style={styles.label}>User Wallet Address</label>
            <input
              style={styles.input}
              placeholder="0x..."
              value={userAddress}
              onChange={e => setUserAddress(e.target.value)}
            />
            <button style={styles.btn} onClick={lookup}>Look Up</button>
          </div>

          {/* Identity details */}
          {identity && (
            <div style={styles.infoBox}>
              <div style={styles.infoRow}>
                <span style={styles.infoKey}>Status</span>
                <span style={{ ...styles.infoVal, color: ["#6b7280","#f59e0b","#10b981","#ef4444"][identity.status] }}>
                  {STATUS_LABELS[identity.status]}
                </span>
              </div>
              <div style={styles.infoRow}>
                <span style={styles.infoKey}>Doc Hash</span>
                <span style={{ ...styles.infoVal, fontFamily: "monospace", fontSize: 11 }}>
                  {identity.docHash.slice(0,18)}…
                </span>
              </div>
              <div style={styles.infoRow}>
                <span style={styles.infoKey}>Submitted</span>
                <span style={styles.infoVal}>{identity.submittedAt}</span>
              </div>
              {identity.rejectionReason && (
                <div style={styles.infoRow}>
                  <span style={styles.infoKey}>Rejection</span>
                  <span style={{ ...styles.infoVal, color: "#f87171" }}>{identity.rejectionReason}</span>
                </div>
              )}

              {/* Actions — only show for Pending */}
              {identity.status === 1 && (
                <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 10 }}>
                  <button
                    style={{ ...styles.btn, background: "#10b981" }}
                    onClick={verify} disabled={loading}
                  >
                    {loading ? "Processing…" : "✓ Approve"}
                  </button>

                  <input
                    style={styles.input}
                    placeholder="Rejection reason (required)"
                    value={rejectReason}
                    onChange={e => setRejectReason(e.target.value)}
                  />
                  <button
                    style={{ ...styles.btn, background: "#ef4444" }}
                    onClick={reject} disabled={loading}
                  >
                    {loading ? "Processing…" : "✗ Reject"}
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {message && <div style={styles.successBox}>{message}</div>}
      {error   && <div style={styles.errorBox}>{error}</div>}
    </div>
  );
}

const styles = {
  card: {
    maxWidth: 500, margin: "60px auto", padding: "36px 32px",
    background: "#0d0f1c", border: "1px solid rgba(255,255,255,0.1)",
    borderRadius: 16, fontFamily: "sans-serif", color: "#dde1f5",
  },
  title: { fontSize: 22, fontWeight: 700, marginBottom: 8 },
  sub:   { fontSize: 13, color: "rgba(221,225,245,0.45)", marginBottom: 24, lineHeight: 1.6 },
  row:   { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  label: { fontSize: 11, color: "rgba(221,225,245,0.4)", textTransform: "uppercase", letterSpacing: "0.5px", display: "block", marginBottom: 6 },
  input: {
    width: "100%", padding: "11px 14px", background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8,
    color: "#dde1f5", fontSize: 13, fontFamily: "monospace",
    outline: "none", marginBottom: 8,
  },
  btn: {
    width: "100%", padding: 12, background: "#818cf8",
    border: "none", borderRadius: 10, color: "#07080f",
    fontSize: 14, fontWeight: 600, cursor: "pointer",
  },
  infoBox: {
    marginTop: 16, background: "rgba(255,255,255,0.03)",
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: 10, padding: "14px 16px",
  },
  infoRow: { display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid rgba(255,255,255,0.05)" },
  infoKey: { fontSize: 11, color: "rgba(221,225,245,0.35)", textTransform: "uppercase", letterSpacing: "0.5px" },
  infoVal: { fontSize: 12, color: "#dde1f5" },
  successBox: { marginTop: 14, padding: "10px 14px", background: "rgba(16,185,129,0.08)", border: "1px solid rgba(16,185,129,0.2)", borderRadius: 8, fontSize: 13, color: "#34d399" },
  errorBox:   { marginTop: 14, padding: "10px 14px", background: "rgba(239,68,68,0.08)",   border: "1px solid rgba(239,68,68,0.2)",   borderRadius: 8, fontSize: 13, color: "#f87171" },
};
