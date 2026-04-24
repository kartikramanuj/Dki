// scripts/deploy.ts
import { ethers } from "hardhat";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("\n Deploying with account:", deployer.address);
  console.log(" Balance:", ethers.formatEther(await ethers.provider.getBalance(deployer.address)), "ETH\n");

  // ── 1. Deploy IdentityVerifier ──────────────────────────────
  console.log("1/ Deploying IdentityVerifier...");
  const IVFactory  = await ethers.getContractFactory("IdentityVerifier");
  const iv         = await IVFactory.deploy();
  await iv.waitForDeployment();
  const ivAddress  = await iv.getAddress();
  console.log("   ✓ IdentityVerifier deployed to:", ivAddress);

  // ── 2. Deploy KYCGatedAuction ───────────────────────────────
  console.log("\n2/ Deploying KYCGatedAuction...");
  const AucFactory = await ethers.getContractFactory("KYCGatedAuction");
  const auction    = await AucFactory.deploy(ivAddress);
  await auction.waitForDeployment();
  const aucAddress = await auction.getAddress();
  console.log("   ✓ KYCGatedAuction deployed to:", aucAddress);

  // ── Summary ─────────────────────────────────────────────────
  console.log("\n════════════════════════════════════════════════");
  console.log("  DEPLOYMENT COMPLETE");
  console.log("════════════════════════════════════════════════");
  console.log("  IdentityVerifier :", ivAddress);
  console.log("  KYCGatedAuction  :", aucAddress);
  console.log("  Network          :", (await ethers.provider.getNetwork()).name);
  console.log("════════════════════════════════════════════════\n");

  // Save addresses for frontend
  console.log("  Add these to your frontend .env:");
  console.log(`  REACT_APP_IDENTITY_VERIFIER=${ivAddress}`);
  console.log(`  REACT_APP_KYC_AUCTION=${aucAddress}\n`);
}

main()
  .then(() => process.exit(0))
  .catch(err => { console.error(err); process.exit(1); });
