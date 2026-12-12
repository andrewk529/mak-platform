// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {PropertyToken} from "./PropertyToken.sol";

/**
 * @title PropertyMarketplace
 * @notice Two ways to get shares:
 *   1. Primary offering: buy new shares of a property straight from the platform.
 *      Payment goes to the treasury and shares are minted to the buyer.
 *   2. Secondary listings: holders list shares at a price; buyers purchase from them.
 *      Shares stay in the seller's wallet until sold (the seller approves this
 *      contract once), so sellers keep earning rent while listed.
 */
contract PropertyMarketplace is AccessControl, ReentrancyGuard, Pausable {
    bytes32 public constant OFFERING_MANAGER_ROLE = keccak256("OFFERING_MANAGER_ROLE");
    uint256 public constant BPS = 10_000;
    uint256 public constant MAX_FEE_BPS = 1_000; // 10%

    PropertyToken public immutable token;
    address payable public treasury;
    uint256 public feeBps = 50; // 0.5% on secondary sales

    struct Offering {
        uint256 pricePerShare; // wei
        bool open;
    }

    struct Listing {
        address seller;
        uint256 propertyId;
        uint256 remaining;
        uint256 pricePerShare; // wei
        bool active;
    }

    mapping(uint256 => Offering) public offerings; // property id => offering
    uint256 public listingCount;
    mapping(uint256 => Listing) public listings; // listing id => listing

    event OfferingOpened(uint256 indexed propertyId, uint256 pricePerShare);
    event OfferingClosed(uint256 indexed propertyId);
    event SharesPurchased(uint256 indexed propertyId, address indexed buyer, uint256 amount, uint256 paid);
    event Listed(uint256 indexed listingId, address indexed seller, uint256 indexed propertyId, uint256 amount, uint256 pricePerShare);
    event ListingFilled(uint256 indexed listingId, address indexed buyer, uint256 amount, uint256 paid, uint256 fee);
    event ListingCancelled(uint256 indexed listingId);
    event FeeUpdated(uint256 feeBps);
    event TreasuryUpdated(address treasury);

    error OfferingNotOpen(uint256 propertyId);
    error WrongPayment(uint256 expected, uint256 sent);
    error InvalidAmount();
    error InvalidPrice();
    error NotSeller();
    error ListingInactive(uint256 listingId);
    error InsufficientShares();
    error NotApproved();
    error FeeTooHigh();
    error ZeroAddress();
    error TransferFailed();

    constructor(address token_, address payable treasury_, address admin) {
        if (token_ == address(0) || treasury_ == address(0) || admin == address(0)) revert ZeroAddress();
        token = PropertyToken(token_);
        treasury = treasury_;
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(OFFERING_MANAGER_ROLE, admin);
    }

    // ---------------- Primary offering ----------------

    function openOffering(uint256 propertyId, uint256 pricePerShare) external onlyRole(OFFERING_MANAGER_ROLE) {
        if (pricePerShare == 0) revert InvalidPrice();
        token.getProperty(propertyId); // reverts if unknown
        offerings[propertyId] = Offering(pricePerShare, true);
        emit OfferingOpened(propertyId, pricePerShare);
    }

    function closeOffering(uint256 propertyId) external onlyRole(OFFERING_MANAGER_ROLE) {
        offerings[propertyId].open = false;
        emit OfferingClosed(propertyId);
    }

    function buyShares(uint256 propertyId, uint256 amount) external payable whenNotPaused nonReentrant {
        Offering memory o = offerings[propertyId];
        if (!o.open) revert OfferingNotOpen(propertyId);
        if (amount == 0) revert InvalidAmount();
        uint256 cost = o.pricePerShare * amount;
        if (msg.value != cost) revert WrongPayment(cost, msg.value);

        token.mint(msg.sender, propertyId, amount); // reverts past max shares
        _pay(treasury, cost);
        emit SharesPurchased(propertyId, msg.sender, amount, cost);
    }

    // ---------------- Secondary listings ----------------

    function list(uint256 propertyId, uint256 amount, uint256 pricePerShare)
        external
        whenNotPaused
        returns (uint256 listingId)
    {
        if (amount == 0) revert InvalidAmount();
        if (pricePerShare == 0) revert InvalidPrice();
        if (token.balanceOf(msg.sender, propertyId) < amount) revert InsufficientShares();
        if (!token.isApprovedForAll(msg.sender, address(this))) revert NotApproved();

        listingId = ++listingCount;
        listings[listingId] = Listing(msg.sender, propertyId, amount, pricePerShare, true);
        emit Listed(listingId, msg.sender, propertyId, amount, pricePerShare);
    }

    function cancelListing(uint256 listingId) external {
        Listing storage l = listings[listingId];
        if (l.seller != msg.sender) revert NotSeller();
        if (!l.active) revert ListingInactive(listingId);
        l.active = false;
        emit ListingCancelled(listingId);
    }

    function buyListing(uint256 listingId, uint256 amount) external payable whenNotPaused nonReentrant {
        Listing storage l = listings[listingId];
        if (!l.active) revert ListingInactive(listingId);
        if (amount == 0 || amount > l.remaining) revert InvalidAmount();
        uint256 cost = l.pricePerShare * amount;
        if (msg.value != cost) revert WrongPayment(cost, msg.value);

        l.remaining -= amount;
        if (l.remaining == 0) l.active = false;

        uint256 fee = (cost * feeBps) / BPS;
        // Reverts if the seller no longer holds the shares or revoked approval.
        token.safeTransferFrom(l.seller, msg.sender, l.propertyId, amount, "");
        _pay(payable(l.seller), cost - fee);
        if (fee > 0) _pay(treasury, fee);
        emit ListingFilled(listingId, msg.sender, amount, cost, fee);
    }

    // ---------------- Admin ----------------

    function setFee(uint256 newFeeBps) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (newFeeBps > MAX_FEE_BPS) revert FeeTooHigh();
        feeBps = newFeeBps;
        emit FeeUpdated(newFeeBps);
    }

    function setTreasury(address payable newTreasury) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (newTreasury == address(0)) revert ZeroAddress();
        treasury = newTreasury;
        emit TreasuryUpdated(newTreasury);
    }

    function pause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _unpause();
    }

    function _pay(address payable to, uint256 amount) private {
        (bool ok, ) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }
}
