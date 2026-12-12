// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC1155} from "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";
import {ERC1155Supply} from "@openzeppelin/contracts/token/ERC1155/extensions/ERC1155Supply.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/// @notice Hook the token calls before any balance change, so revenue is
/// settled for both sides of a transfer before shares move.
interface ITransferHook {
    function beforeBalanceChange(address from, address to, uint256[] calldata ids) external;
}

/**
 * @title PropertyToken
 * @notice ERC-1155 token where each id is one property and each unit is one share.
 *         Total supply of an id can never exceed the property's maxShares.
 */
contract PropertyToken is ERC1155, ERC1155Supply, AccessControl {
    bytes32 public constant PROPERTY_ADMIN_ROLE = keccak256("PROPERTY_ADMIN_ROLE");
    bytes32 public constant MINTER_ROLE = keccak256("MINTER_ROLE");

    struct Property {
        string name;
        string location;
        string metadataURI;
        uint256 maxShares;
        uint256 valuationWei; // appraised value of 100% of the property, for display
        bool exists;
    }

    uint256 public propertyCount;
    mapping(uint256 => Property) private _properties;

    /// @notice Revenue contract notified before every balance change (may be unset).
    ITransferHook public transferHook;

    event PropertyCreated(uint256 indexed id, string name, uint256 maxShares, uint256 valuationWei);
    event TransferHookSet(address hook);

    error PropertyNotFound(uint256 id);
    error ExceedsMaxShares(uint256 id, uint256 requested, uint256 available);
    error InvalidShares();

    constructor(string memory baseURI, address admin) ERC1155(baseURI) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(PROPERTY_ADMIN_ROLE, admin);
    }

    function setTransferHook(address hook) external onlyRole(DEFAULT_ADMIN_ROLE) {
        transferHook = ITransferHook(hook);
        emit TransferHookSet(hook);
    }

    /// @notice Register a property. Ids start at 1 and increase by one.
    function createProperty(
        string calldata name,
        string calldata location,
        string calldata metadataURI,
        uint256 maxShares,
        uint256 valuationWei
    ) external onlyRole(PROPERTY_ADMIN_ROLE) returns (uint256 id) {
        if (maxShares == 0) revert InvalidShares();
        id = ++propertyCount;
        _properties[id] = Property(name, location, metadataURI, maxShares, valuationWei, true);
        emit PropertyCreated(id, name, maxShares, valuationWei);
    }

    function mint(address to, uint256 id, uint256 amount) external onlyRole(MINTER_ROLE) {
        Property storage p = _properties[id];
        if (!p.exists) revert PropertyNotFound(id);
        uint256 available = p.maxShares - totalSupply(id);
        if (amount > available) revert ExceedsMaxShares(id, amount, available);
        _mint(to, id, amount, "");
    }

    function getProperty(uint256 id) external view returns (Property memory) {
        if (!_properties[id].exists) revert PropertyNotFound(id);
        return _properties[id];
    }

    function sharesAvailable(uint256 id) external view returns (uint256) {
        Property storage p = _properties[id];
        if (!p.exists) revert PropertyNotFound(id);
        return p.maxShares - totalSupply(id);
    }

    function uri(uint256 id) public view override returns (string memory) {
        string memory u = _properties[id].metadataURI;
        return bytes(u).length > 0 ? u : super.uri(id);
    }

    function _update(
        address from,
        address to,
        uint256[] memory ids,
        uint256[] memory values
    ) internal override(ERC1155, ERC1155Supply) {
        if (address(transferHook) != address(0)) {
            transferHook.beforeBalanceChange(from, to, ids);
        }
        super._update(from, to, ids, values);
    }

    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(ERC1155, AccessControl)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }
}
