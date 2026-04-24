// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @title  IdentityVerifier
/// @notice Stores document hashes submitted by users.
///         A designated verifier role marks them as verified or rejected off-chain.
///
/// Workflow:
///   1. User calls submitDocument(docHash)          → status: Pending
///   2. Verifier calls verifyDocument(user)         → status: Verified
///      OR rejectDocument(user, reason)             → status: Rejected
///   3. KYCGatedAuction calls isVerified(user)      → bool
contract IdentityVerifier {

    // ── Roles ────────────────────────────────────────────────────
    address public owner;

    mapping(address => bool) public isVerifier;

    // ── Data structures ─────────────────────────────────────────
    enum Status { None, Pending, Verified, Rejected }

    struct Identity {
        bytes32 docHash;     // keccak256 of the document (computed frontend)
        Status  status;
        uint256 submittedAt;
        uint256 updatedAt;
        string  rejectionReason; // only set on Rejected
    }

    mapping(address => Identity) public identities;

    // ── Events ───────────────────────────────────────────────────
    event DocumentSubmitted(address indexed user,    bytes32 docHash, uint256 timestamp);
    event DocumentVerified (address indexed user,    bytes32 docHash, address verifier);
    event DocumentRejected (address indexed user,    bytes32 docHash, address verifier, string reason);
    event VerifierAdded    (address indexed verifier, address addedBy);
    event VerifierRemoved  (address indexed verifier, address removedBy);

    // ── Modifiers ────────────────────────────────────────────────
    modifier onlyOwner() {
        require(msg.sender == owner, "Not owner");
        _;
    }

    modifier onlyVerifier() {
        require(isVerifier[msg.sender], "Not a verifier");
        _;
    }

    // ── Constructor ──────────────────────────────────────────────
    constructor() {
        owner = msg.sender;
        // Owner is also a verifier by default
        isVerifier[msg.sender] = true;
        emit VerifierAdded(msg.sender, msg.sender);
    }

    // ── Owner: manage verifiers ──────────────────────────────────

    function addVerifier(address _verifier) external onlyOwner {
        require(_verifier != address(0), "Zero address");
        require(!isVerifier[_verifier],  "Already a verifier");
        isVerifier[_verifier] = true;
        emit VerifierAdded(_verifier, msg.sender);
    }

    function removeVerifier(address _verifier) external onlyOwner {
        require(isVerifier[_verifier], "Not a verifier");
        isVerifier[_verifier] = false;
        emit VerifierRemoved(_verifier, msg.sender);
    }

    // ── User: submit document hash ───────────────────────────────

    /// @param _docHash  keccak256 hash of the document, computed in the browser
    function submitDocument(bytes32 _docHash) external {
        require(_docHash != bytes32(0), "Empty hash");

        Status current = identities[msg.sender].status;

        // Allow resubmission only if not already Verified
        require(current != Status.Verified, "Already verified");

        identities[msg.sender] = Identity({
            docHash:         _docHash,
            status:          Status.Pending,
            submittedAt:     block.timestamp,
            updatedAt:       block.timestamp,
            rejectionReason: ""
        });

        emit DocumentSubmitted(msg.sender, _docHash, block.timestamp);
    }

    // ── Verifier: approve or reject ──────────────────────────────

    function verifyDocument(address _user) external onlyVerifier {
        Identity storage id = identities[_user];
        require(id.status == Status.Pending, "No pending document");

        id.status    = Status.Verified;
        id.updatedAt = block.timestamp;

        emit DocumentVerified(_user, id.docHash, msg.sender);
    }

    function rejectDocument(address _user, string calldata _reason) external onlyVerifier {
        Identity storage id = identities[_user];
        require(id.status == Status.Pending, "No pending document");

        id.status          = Status.Rejected;
        id.updatedAt       = block.timestamp;
        id.rejectionReason = _reason;

        emit DocumentRejected(_user, id.docHash, msg.sender, _reason);
    }

    // ── View functions ───────────────────────────────────────────

    /// @notice Called by KYCGatedAuction to gate access
    function isVerified(address _user) external view returns (bool) {
        return identities[_user].status == Status.Verified;
    }

    function getStatus(address _user) external view returns (Status) {
        return identities[_user].status;
    }

    function getIdentity(address _user) external view returns (
        bytes32 docHash,
        Status  status,
        uint256 submittedAt,
        uint256 updatedAt,
        string memory rejectionReason
    ) {
        Identity storage id = identities[_user];
        return (id.docHash, id.status, id.submittedAt, id.updatedAt, id.rejectionReason);
    }
}
