// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "./IdentityVerifier.sol";

/// @title  KYCGatedAuction
/// @notice A simple English auction where only KYC-verified users can bid.
///         Anyone can create an auction. Only verified bidders can participate.
///
/// Workflow:
///   1. Seller calls createAuction(title, startingBid, durationSeconds)
///   2. Verified users call bid{value: amount}(auctionId)
///   3. After deadline, anyone calls finalizeAuction(auctionId)
///   4. Losing bidders call withdrawRefund(auctionId)
contract KYCGatedAuction {

    // ── Reference to verifier contract ──────────────────────────
    IdentityVerifier public immutable verifier;

    // ── Data structures ─────────────────────────────────────────
    struct Auction {
        uint256 id;
        address seller;
        string  title;
        uint256 startingBid;   // in wei
        uint256 highestBid;
        address highestBidder;
        uint256 deadline;      // block.timestamp + duration
        bool    finalized;
    }

    uint256 public auctionCount;

    mapping(uint256 => Auction)                    public auctions;
    // auctionId → bidder → amount deposited (for refunds)
    mapping(uint256 => mapping(address => uint256)) public deposits;

    // ── Events ───────────────────────────────────────────────────
    event AuctionCreated(uint256 indexed auctionId, address indexed seller, string title, uint256 startingBid, uint256 deadline);
    event BidPlaced     (uint256 indexed auctionId, address indexed bidder, uint256 amount);
    event AuctionEnded  (uint256 indexed auctionId, address winner, uint256 winningBid);
    event RefundIssued  (uint256 indexed auctionId, address indexed bidder, uint256 amount);

    // ── Modifier: KYC gate ───────────────────────────────────────
    modifier onlyVerified() {
        require(verifier.isVerified(msg.sender), "KYC not verified");
        _;
    }

    // ── Constructor ──────────────────────────────────────────────
    constructor(address _verifierAddress) {
        require(_verifierAddress != address(0), "Zero address");
        verifier = IdentityVerifier(_verifierAddress);
    }

    // ── Create auction (anyone) ──────────────────────────────────
    function createAuction(
        string  calldata _title,
        uint256 _startingBid,
        uint256 _durationSeconds
    ) external returns (uint256 auctionId) {
        require(bytes(_title).length > 0,    "Empty title");
        require(_startingBid > 0,            "Zero starting bid");
        require(_durationSeconds >= 60,      "Min 60s duration");

        auctionId = ++auctionCount;
        auctions[auctionId] = Auction({
            id:            auctionId,
            seller:        msg.sender,
            title:         _title,
            startingBid:   _startingBid,
            highestBid:    0,
            highestBidder: address(0),
            deadline:      block.timestamp + _durationSeconds,
            finalized:     false
        });

        emit AuctionCreated(auctionId, msg.sender, _title, _startingBid, block.timestamp + _durationSeconds);
    }

    // ── Bid (only KYC-verified users) ────────────────────────────
    function bid(uint256 _auctionId) external payable onlyVerified {
        Auction storage a = auctions[_auctionId];

        require(a.id != 0,                     "Auction does not exist");
        require(block.timestamp < a.deadline,  "Auction ended");
        require(!a.finalized,                  "Already finalized");
        require(msg.sender != a.seller,        "Seller cannot bid");

        // Total effective bid = new deposit + existing deposit
        uint256 totalBid = deposits[_auctionId][msg.sender] + msg.value;

        require(totalBid >= a.startingBid,  "Below starting bid");
        require(totalBid >  a.highestBid,   "Bid too low");

        deposits[_auctionId][msg.sender] = totalBid;
        a.highestBid     = totalBid;
        a.highestBidder  = msg.sender;

        emit BidPlaced(_auctionId, msg.sender, totalBid);
    }

    // ── Finalize auction (anyone can call after deadline) ────────
    function finalizeAuction(uint256 _auctionId) external {
        Auction storage a = auctions[_auctionId];

        require(a.id != 0,                     "Auction does not exist");
        require(block.timestamp >= a.deadline, "Auction still running");
        require(!a.finalized,                  "Already finalized");

        a.finalized = true;

        if (a.highestBidder != address(0)) {
            // Transfer winning bid to seller
            (bool ok, ) = payable(a.seller).call{value: a.highestBid}("");
            require(ok, "Transfer to seller failed");

            // Zero out winner's deposit so they can't withdraw it
            deposits[_auctionId][a.highestBidder] = 0;
        }

        emit AuctionEnded(_auctionId, a.highestBidder, a.highestBid);
    }

    // ── Refund (losing bidders withdraw their deposits) ──────────
    function withdrawRefund(uint256 _auctionId) external {
        Auction storage a = auctions[_auctionId];
        require(a.finalized, "Auction not finalized yet");

        uint256 amount = deposits[_auctionId][msg.sender];
        require(amount > 0, "Nothing to withdraw");

        deposits[_auctionId][msg.sender] = 0; // CEI pattern
        (bool ok, ) = payable(msg.sender).call{value: amount}("");
        require(ok, "Refund failed");

        emit RefundIssued(_auctionId, msg.sender, amount);
    }

    // ── View helpers ─────────────────────────────────────────────
    function getAuction(uint256 _auctionId) external view returns (Auction memory) {
        return auctions[_auctionId];
    }

    function isAuctionLive(uint256 _auctionId) external view returns (bool) {
        Auction storage a = auctions[_auctionId];
        return a.id != 0 && !a.finalized && block.timestamp < a.deadline;
    }
}
