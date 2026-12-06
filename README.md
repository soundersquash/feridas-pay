# Folio

Folio lets a merchant issue a fixed-price tUSD8 invoice on QDay Aevum. A buyer can compare the receiving wallet with an address obtained independently, settle the invoice and share a receipt that anyone can read from the chain.

## Run locally

Use Node.js 22.12 or newer and npm. From this directory run:

```sh
npm install
npm run dev
```

Open the local address printed by Vite. Use an injected EVM wallet for transactions. The first invoice on a new browser profile prompts the merchant to deploy a book. Later invoices reuse its address from local storage. Local storage also keeps the last 30 invoice links opened on this device. Save the invoice URL to use it on another device.

## Demo

1. Claim tQDAY for the merchant and buyer, and tUSD8 for the buyer, from the [Aevum faucet](https://faucet.qday.info).
2. Enter a public reference, price and expiry. The merchant signs the deployment on first use and then signs invoice issuance. The issuing address becomes the fixed payee.
3. Copy the invoice link. Send the buyer the expected merchant address through a separate trusted channel. A matching address proves consistency with that channel. Folio does not certify a business identity.
4. Open the link using the buyer wallet. Confirm the payee address and approve the invoice amount if needed. Confirm the separate payment transaction.
5. Open the same link in another browser. The receipt shows the payer, payee, amount and settlement time. See the book on the explorer for its Paid event.

## Architecture

The static client in `src/app.js` uses ethers and an EIP-1193 wallet. Read-only checkout uses the public Aevum RPC. Each invoice URL contains the book address and invoice ID. The client checks the deployed runtime bytecode before reading or requesting any approval. Keep the compiler version, source bytes and settings consistent for the same runtime fingerprint.

`contracts/InvoiceBook.sol` binds each invoice to its issuing wallet, amount in six-decimal units, expiry and reference (up to 31 UTF-8 bytes). Payment sets the receipt and transfers tUSD8 directly from buyer to merchant in one transaction. A failed transfer rolls back the receipt. The contract rejects expired, already-paid and unknown invoices. Anyone can issue an invoice. Public references, amounts and addresses are visible on-chain. A standalone token approval remains until spent or revoked if a payment is abandoned.

Network: Aevum testnet, chain 44005. Settlement token: `0x456569838f1d43009A91ebA4263147Afd7233483`. [Official network parameters](https://wiki.qday.info/Knowledge/reference/chains) · [Challenge requirements](https://qday.io/builder-challenge).

## Verify and package

```sh
npm test
npm run build
```

The test runs the production invoice contract on an isolated local EVM with a test ERC-20 at the Aevum token address. It checks expiry, repeated payment, insufficient allowance, exact transfer and stored receipts. The production build writes static assets to `dist/`. Serve that directory over HTTPS. All invoice participants need a reachable shared app origin.

## License and dependencies

The WhatsApp and Telegram glyphs come from [Font Awesome Free 6.7.2](https://fontawesome.com/) by Fonticons, Inc., licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The original paths are rendered in Folio's colors. The brand marks belong to their respective owners.

Project code uses the MIT license. Direct dependencies are ethers (MIT), Vite (MIT), solc-js (MIT, bundled Solidity compiler GPL-3.0) and Ganache (MIT). Dependency packages retain their upstream license notices. No Solidity library is linked into InvoiceBook.

