# Feridas Pay

Feridas Pay turns a stablecoin invoice into a shareable link on **QDay Aevum Testnet**. A merchant enters an amount, reference, and due date. The buyer opens the invoice, checks the receiving wallet, and pays in tUSD8. After settlement, the same link shows the receipt.

The on-chain invoice keeps the amount, deadline, and receiving wallet together. The merchant and buyer can check the same record without exchanging screenshots of transactions. Feridas Pay was built for the invoice payments track of the [Aevum Builder Challenge](https://qday.io/builder-challenge).

[Create](#1-create-an-invoice) · [Preview](#2-preview-on-mobile) · [Issue](#3-issue-the-invoice) · [Share](#4-copy-or-share-the-link) · [Open](#5-open-the-letter) · [Pay](#6-connect-and-pay) · [Receipt](#7-view-the-receipt) · [History](#8-reopen-recent-invoices) · [Setup](#run-feridas-pay-locally) · [Architecture](#architecture)

The GIFs below show the actual Feridas Pay interface with disposable wallets and a local test chain. All captures use **UTC**. In the app, each browser displays deadlines in the viewer’s local time zone.

## 1. Create an invoice

Enter a positive tUSD8 amount and a short public reference. The amount fields accept digits and support up to six fractional digits. Choose a 7-, 14-, or 30-day term or enter a custom deadline. The desktop preview updates as you edit.

![Desktop invoice editor updating the amount, reference, and due date on the paper preview](docs/demo/create.gif)

## 2. Preview on mobile

Tap **Preview** to check the amount, reference, due date, and network as the recipient will see them. Tap **Edit invoice** to return to the same draft.

![Mobile editor switching between the invoice draft and paper preview while preserving entries](docs/demo/preview.gif)

## 3. Issue the invoice

Tap **Send invoice** and confirm issuance in your wallet. On first use, the wallet also prompts you to deploy an invoice book. The issuing wallet becomes the invoice’s receiving address. After the issue transaction confirms, the send animation reveals the shareable link.

![Wallet transaction status followed by the envelope animation and confirmed invoice link](docs/demo/issue.gif)

## 4. Copy or share the link

**Copy invoice link** is available immediately and confirms when the link is copied. On mobile, the icons open WhatsApp, Telegram, or email with the reference, amount, and link ready to share. **More apps** uses the device share menu where supported. The sender chooses the recipient and confirms sending in the chosen app.

![Mobile send confirmation with sharing icons and the Link copied message](docs/demo/share.gif)

## 5. Open the letter

When a recipient opens the link, Feridas Pay reads the invoice from Aevum. The seal lifts, the envelope opens, and the invoice glides into place. It plays once per invoice per tab. **Skip animation** and the browser’s reduced-motion preference let recipients go straight to the invoice.

![The recipient's sealed Feridas Pay letter unfolding into the invoice page](docs/demo/open.gif)

## 6. Connect and pay

The buyer can read the invoice before connecting a wallet. To pay, they enter the merchant address obtained through a separate trusted channel, then use **Connect wallet** and **Pay**. On phones, both buttons stay at the bottom of the screen.

If the invoice book needs an allowance, the wallet first asks the buyer to approve the invoice amount. A separate confirmation sends the payment. The contract transfers tUSD8 directly to the merchant and records the payment in the same transaction. The buyer uses tQDAY to pay network fees.

![Mobile checkout showing wallet connection, address confirmation, approval, and payment status](docs/demo/pay.gif)

## 7. View the receipt

After settlement, the same URL displays **Payment confirmed**, the amount, the payer and payee addresses, and the recorded time. Either party can reopen the link, copy the receipt URL, or inspect the contract through the block explorer.

![The paid invoice changing into a receipt showing payment details and the copy receipt control](docs/demo/receipt.gif)

## 8. Reopen recent invoices

**Recent invoices** lists the latest invoices this browser created or opened, with the amount and due date where available. Selecting an entry reads its current state from Aevum. The list stores up to 30 links on this device.

![The recent-invoices menu showing the saved invoice, due date, and amount](docs/demo/history.gif)

## Run Feridas Pay locally

Install Node.js 22.12 or newer and use an injected EVM wallet. Start Feridas Pay from the repository root.

~~~sh
npm ci
npm run dev
~~~

Open the localhost URL printed by Vite. Use two wallet accounts for a full walkthrough. Claim tQDAY for both accounts and tUSD8 for the buyer from the [Aevum faucet](https://faucet.qday.info). Create the invoice with the merchant wallet, then switch to the buyer wallet before paying.

| Network setting | Value |
| --- | --- |
| Network | QDay Aevum Testnet |
| Chain ID | 44005 |
| RPC | https://rpc-test.qday.info |
| Explorer | https://explorer-test.qday.info |
| Gas token | tQDAY |
| Payment token | tUSD8, six decimals |
| tUSD8 contract | `0x456569838f1d43009A91ebA4263147Afd7233483` |

[Official QDay chain parameters](https://wiki.qday.info/Knowledge/reference/chains) · [Official tUSD8 setup](https://qday.io/builder-challenge)

## Architecture

~~~mermaid
flowchart LR
    Merchant["Merchant wallet"] -->|Deploy book and issue invoice| Book["InvoiceBook on Aevum"]
    Merchant -->|Share invoice link| Buyer["Buyer browser and wallet"]
    Buyer -->|Read invoice via RPC| Book
    Buyer -->|Approve exact amount if needed| Token["tUSD8 contract"]
    Buyer -->|Submit payment| Book
    Book -->|Transfer buyer funds to merchant| Token
    Book -->|Return invoice and payment details| Buyer
~~~

| Component | Role |
| --- | --- |
| [Browser application](src/app.js) | Vite and ethers handle the editor, share links, on-chain reads, wallet prompts, and receipt display. |
| [InvoiceBook](contracts/InvoiceBook.sol) | Stores the issuer, amount, deadline, reference, payer, and settlement timestamp. Emits events for issuance and payment. |
| [Contract compiler](scripts/compile.mjs) | Compiles Solidity and provides the ABI, deployment bytecode, and runtime bytecode used by the browser. |
| [Settlement test](test/settlement.test.mjs) | Tests the production invoice contract with a local ERC-20 fixture and disposable accounts. |

The hash route carries the contract address and invoice ID. Feridas Pay checks the deployed runtime bytecode before it reads or requests an approval for that book. The ID derives from the issuer and a random salt. The contract uses the issuer’s address as the payee and stores amounts in the tUSD8 token’s smallest unit.

The contract rejects unknown, expired, and already-paid invoices. It also rejects payments from the issuing wallet. If the tUSD8 transfer fails, transaction rollback removes the receipt. The contract uses block time to enforce the deadline. The browser uses its local clock for the initial expiry display.

The independent payee check compares wallet addresses. Business identity verification remains with the buyer and merchant. Invoice references, addresses, amounts, and deadlines are public on-chain. If a buyer approves the allowance and then abandons payment, the allowance can remain until spent or revoked.

## Build, test, and host

~~~sh
npm test
npm run build
~~~

The tests cover exact transfer amounts, recorded receipts, rejected repeat payments, expired invoices, unknown invoices, and insufficient allowance. The production build writes static files to `dist/`.

Serve the contents of `dist/` at the root of a shared HTTPS origin. Recipients need to reach that same origin, so create links from the hosted copy for cross-device demos. The repository provides the source and build instructions. The animated walkthroughs use a local chain, and the public Aevum flow requires funded testnet wallets.

## License

Feridas Pay uses the [MIT License](LICENSE). The direct dependencies are ethers, Vite, solc-js, and Ganache. The Solidity compiler bundled with solc-js is GPL-3.0. No third-party Solidity library is linked into InvoiceBook.

The WhatsApp and Telegram glyphs come from [Font Awesome Free 6.7.2](https://fontawesome.com/) by Fonticons, Inc., under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Feridas Pay adapts the colors. The brand marks belong to their respective owners.
