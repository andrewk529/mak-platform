// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {PropertyToken, ITransferHook} from "./PropertyToken.sol";

/**
 * @title RevenueDistribution
 * @notice Pays rental income (in ETH) to share holders, pro rata.
 *
 * Uses a cumulative "revenue per share" index per property. Before any share
 * balance changes, the token calls {beforeBalanceChange}, which settles what
 * each side has earned so far. That way a buyer never collects income that
 * was earned before they owned the shares, and a seller keeps what they earned.
 */
contract RevenueDistribution is AccessControl, ReentrancyGuard, ITransferHook {
    bytes32 public constant REVENUE_MANAGER_ROLE = keccak256("REVENUE_MANAGER_ROLE");
    uint256 private constant PRECISION = 1e18;

    PropertyToken public immutable token;

    /// property id => cumulative revenue per share, scaled by 1e18
    mapping(uint256 => uint256) public revenuePerShare;
    /// property id => total ETH ever deposited
    mapping(uint256 => uint256) public totalDeposited;
    /// property id => holder => index at last settlement
    mapping(uint256 => mapping(address => uint256)) public holderIndex;
    /// property id => holder => settled but unclaimed ETH
    mapping(uint256 => mapping(address => uint256)) public owed;

    event RevenueDeposited(uint256 indexed id, uint256 amount, uint256 newIndex);
    event RevenueClaimed(uint256 indexed id, address indexed holder, uint256 amount);

    error OnlyToken();
    error NothingToDistribute();
    error NoShareholders(uint256 id);
    error NothingToClaim();
    error TransferFailed();

    constructor(address token_, address admin) {
        token = PropertyToken(token_);
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(REVENUE_MANAGER_ROLE, admin);
    }

    /// @notice Deposit rent for a property; it is split across current holders.
    function depositRevenue(uint256 id) external payable onlyRole(REVENUE_MANAGER_ROLE) {
        if (msg.value == 0) revert NothingToDistribute();
        uint256 supply = token.totalSupply(id);
        if (supply == 0) revert NoShareholders(id);
        revenuePerShare[id] += (msg.value * PRECISION) / supply;
        totalDeposited[id] += msg.value;
        emit RevenueDeposited(id, msg.value, revenuePerShare[id]);
    }

    function claim(uint256 id) public nonReentrant {
        _settle(id, msg.sender);
        uint256 amount = owed[id][msg.sender];
        if (amount == 0) revert NothingToClaim();
        owed[id][msg.sender] = 0;
        (bool ok, ) = payable(msg.sender).call{value: amount}("");
        if (!ok) revert TransferFailed();
        emit RevenueClaimed(id, msg.sender, amount);
    }

    function claimable(uint256 id, address holder) external view returns (uint256) {
        return owed[id][holder] + _pending(id, holder);
    }

    /// @inheritdoc ITransferHook
    function beforeBalanceChange(address from, address to, uint256[] calldata ids) external {
        if (msg.sender != address(token)) revert OnlyToken();
        for (uint256 i = 0; i < ids.length; i++) {
            if (from != address(0)) _settle(ids[i], from);
            if (to != address(0)) _settle(ids[i], to);
        }
    }

    function _pending(uint256 id, address holder) private view returns (uint256) {
        uint256 delta = revenuePerShare[id] - holderIndex[id][holder];
        if (delta == 0) return 0;
        return (token.balanceOf(holder, id) * delta) / PRECISION;
    }

    function _settle(uint256 id, address holder) private {
        uint256 pending = _pending(id, holder);
        if (pending > 0) owed[id][holder] += pending;
        holderIndex[id][holder] = revenuePerShare[id];
    }
}
