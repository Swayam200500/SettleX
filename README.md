# SettleX — Verifiable B2B Cross-Border FX & Treasury Engine on Concordium

> **Concordium Trusted Agents Hackathon Submission**  
> Cryptographically verified autonomous B2B settlement engine combining **CIS-8004 Agent Identity**, **Web3 ID Zero-Knowledge Proofs (0 Bytes PII on-chain)**, **CFO Spend Mandate Guardrails**, and **x402 Sponsored Testnet Settlement**.

---

## Live Proof & Artifacts

| Artifact | Value / Link |
| :--- | :--- |
| **Agent DID (CIS-8004)** | `did:ccd:testnet:4jAmJmH2Tz2wC7DBTTdLUFt3xj2GmLh5YTiZYintdUjWgumjZA` |
| **Live Testnet Tx #1** | [`1b2660...` (Block `51499799`)](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=1b2660) |
| **Live Testnet Tx #2 (Wallet + Ed25519 ZKP)** | [`81312eff21093c72a98229836fedd7e41f435919ecb366990958e379218587ad`](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=81312eff21093c72a98229836fedd7e41f435919ecb366990958e379218587ad) |
| **Live Testnet Tx #3 (Hosted Render Proof)** | [`b827309ac4e140f21b7be7cdcce99c23092f494af01ce3548e047eb5f5566a6d`](https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=b827309ac4e140f21b7be7cdcce99c23092f494af01ce3548e047eb5f5566a6d) |
| **Live Hosted Console** | [https://settlex-1.onrender.com/console.html](https://settlex-1.onrender.com/console.html) |
| **Agent Card Endpoint** | `GET /api/concordium/agent-card` |

---

## Why SettleX + Concordium?

Enterprise CFOs cannot adopt autonomous B2B payment agents on standard public blockchains due to three blockers:
1. **Unverified AI Identity:** Counterparties need cryptographic proof of who operates an autonomous treasury agent before accepting settlement instructions.
2. **GDPR & EU AI Act Privacy Conflicts:** Publishing supplier KYB documents, tax IDs, or bank metadata on-chain violates GDPR, while off-chain opaque logs fail **EU AI Act Article 12** auditability requirements.
3. **Unbounded Agent Spend Risk:** An agent with unrestricted wallet access can drain treasury reserves on erroneous or malicious invoices.

**SettleX solves all three natively on Concordium:**
* **CIS-8004 Agent Registry & Ed25519 Verified Badge:** Every agent capability card (`/api/concordium/agent-card`) is cryptographically signed with Ed25519 keys tied to `did:ccd:testnet:4jAmJmH2Tz2wC7DBTTdLUFt3xj2GmLh5YTiZYintdUjWgumjZA`.
* **Privacy-Preserving Web3 ID ZKP Attestations (`attested` mode):** `POST /api/concordium/attest` generates signed `concordium-web3id-zkp-v1` proofs asserting supplier KYB status and jurisdiction compliance with **`piiStoredOnChain: false` (0 bytes PII)**.
* **Hard CFO Spend Guardrails:** `POST /api/concordium/verify` & `POST /api/concordium/settle` enforce per-invoice and policy caps (`BLOCKED_BY_SPEND_MANDATE`) before any settlement executes.
* **x402 Sponsored Settlement & Transparent 1.00% FX Economics:** Agents settle via x402 payment headers without managing native gas balances, while SettleX routes a transparent 1.00% B2B FX spread:
  * **0.35%** Payment Rail Fee
  * **0.25%** Independent 1099 Agent Commission
  * **0.40%** SettleX Net Protocol Revenue

---

## System Architecture

```text
+-----------------------------------------------------------------------+
|                     SettleX B2B Console (console.html)                |
|  - Concordium Browser Wallet Connect (window.concordium)              |
|  - CIS-8004 Verified Badge & Live ZKP Audit JSON Inspector            |
+-----------------------------------+-----------------------------------+
                                    |
        +---------------------------+---------------------------+
        | 1. GET /agent-card        | 2. POST /attest           | 3. POST /settle (X-PAYMENT)
        v                           v                           v
+-------------------+   +-----------------------+   +-------------------------------+
| CIS-8004 Registry |   | Web3 ID ZKP Attester  |   | Compliance & x402 Settler     |
| - Ed25519 Signer  |   | - KYB / Residency ZKP |   | - CFO Spend Mandate Check     |
| - DID Resolution  |   | - 0 Bytes PII Payload |   | - 0.35% / 0.25% / 0.40% Split |
+-------------------+   +-----------------------+   +---------------+---------------+
                                                                    |
                        +-------------------------------------------+
                        |                                           |
                        v                                           v
        +-------------------------------+           +-------------------------------+
        |   Concordium Testnet Node     |           | Double-Entry Treasury Ledger  |
        | - Sponsored On-Chain Receipt  |           | - USD / EUR / INR Balances    |
        | - Verifiable on CCDScan       |           | - Idempotent Audit Trail      |
        +-------------------------------+           +-------------------------------+