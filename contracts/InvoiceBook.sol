// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

interface IStablecoin {
    function transferFrom(address payer, address recipient, uint256 amount) external returns (bool);
}

contract InvoiceBook {
    IStablecoin public constant TOKEN = IStablecoin(0x456569838f1d43009A91ebA4263147Afd7233483);

    struct Invoice {
        address merchant;
        uint96 amount;
        uint64 deadline;
        uint64 paidAt;
        address payer;
        bytes32 memo;
    }

    mapping(bytes32 => Invoice) public invoices;
    event Issued(bytes32 indexed id, address indexed merchant);
    event Paid(bytes32 indexed id, address indexed payer, address indexed merchant, uint96 amount);

    function issue(bytes32 salt, uint96 amount, uint64 deadline, bytes32 memo) external returns (bytes32 id) {
        require(amount > 0 && deadline > block.timestamp && memo != bytes32(0), "Invalid invoice");
        id = keccak256(abi.encode(msg.sender, salt));
        require(invoices[id].merchant == address(0), "Already issued");
        invoices[id] = Invoice(msg.sender, amount, deadline, 0, address(0), memo);
        emit Issued(id, msg.sender);
    }

    function pay(bytes32 id) external {
        Invoice storage invoice = invoices[id];
        require(invoice.merchant != address(0), "Unknown invoice");
        require(invoice.payer == address(0), "Already paid");
        require(block.timestamp < invoice.deadline, "Expired");
        require(msg.sender != invoice.merchant, "Use a buyer wallet");
        invoice.payer = msg.sender;
        invoice.paidAt = uint64(block.timestamp);
        require(TOKEN.transferFrom(msg.sender, invoice.merchant, invoice.amount), "Transfer failed");
        emit Paid(id, msg.sender, invoice.merchant, invoice.amount);
    }
}
