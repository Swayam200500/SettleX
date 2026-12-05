## What is SettleX?

**SettleX is a non-custodial autonomous B2B treasury guard and compliance firewall that lets businesses safely delegate cross-border contractor and vendor payouts to AI agents.** Instead of giving an AI bot unrestricted access to a corporate bank account or crypto wallet, SettleX sits in front of regulated settlement rails—enforcing programmable CFO spend limits, verifying counterparty compliance via **Concordium Web3ID Zero-Knowledge Proofs (0 bytes of PII stored or exposed)**, and settling invoices with gas-sponsored **`x402`** receipts under a verified **`CIS-8004` / `ERC-8004`** Agent DID. Because SettleX never custodies user funds, it avoids money-transmitter licensing delays while earning a **0.40% net margin** on every transaction from Day 1.

# SettleX — Verifiable, Privacy-Preserving Autonomous B2B Treasury Guard

> **Autonomous cross-border B2B settlements powered by Concordium CIS-8004/ERC-8004 Agent Identity, Web3ID Zero-Knowledge Proofs, and Gas-Sponsored `x402` Execution.**

- **Live B2B Console (1-Click Demo):** https://settlex-5qfu.onrender.com/console.html?v=3
- **Live Landing Page:** https://settlex-5qfu.onrender.com
-- **Demo Video:** https://youtu.be/E66WITl18Lg
- **Verified Agent DID (Concordium Testnet):** `did:ccd:testnet:4jAmJmH2Tz2wC7DBTTdLUFt3xj2GmLh5YTiZYintdUjWgumjZA`
- - **Live Explorer Verification:** [Concordium Testnet Transaction Receipt (`501 NRG` sponsored `x402` tx)](https://ccdexplorer.io/testnet/transaction/9c92f775d4656aa21dc8931a55cc5515d5ccf9e230e98ef383f8ced27b7b15c7)

---

## 1. The Problem: Why AI Agents Cannot Hold Company Bank Accounts

Businesses want autonomous AI agents to pay global contractors, APIs, and suppliers—but giving an AI agent direct treasury access introduces four critical failure modes:

1. **Unbounded Financial Hallucinations:** A single prompt injection or decimal error can cause an AI bot to wire **$25,000 instead of $2,500**.
2. **GDPR & Public Ledger Privacy Violations:** Posting counterparty names, tax IDs, or wallet-to-identity mappings on public blockchains violates global privacy regulations.
3. **Crypto & Gas UX Friction:** Enterprise finance teams and contractors refuse to hold volatile tokens or manage gas fees just to settle an invoice.
4. **Regulatory & Headcount Overhead:** Holding customer funds triggers multi-million-dollar money-transmitter licensing and manual compliance staffing.

---

## 2. The SettleX Solution: Non-Custodial Guardrail + Day-1 Unit Economics

**SettleX** acts as an autonomous, non-custodial compliance and policy firewall between a company's AI agent and regulated fiat/stablecoin settlement rails. Because SettleX **never custodies user funds**, it requires **zero banking licenses** and **zero compliance headcount**, generating immediate positive unit economics from Transaction #1:

| Fee Component | Rate | Example ($2,500 Invoice) | Purpose |
| :--- | :---: | :---: | :--- |
| **Total Platform Fee** | **1.00%** | **$25.00** | All-in B2B cross-border settlement fee |
| Licensed Settlement Rail | `0.35%` | `$8.75` | Regulated fiat/stablecoin payout execution |
| Automated Compliance Agent | `0.25%` | `$6.25` | Autonomous ZKP & sanctions attestation |
| **SettleX Net Profit** | **`0.40%`** | **`$10.00`** | **Pure Day-1 protocol margin** |

---

## 3. Deep Concordium Integration (Testnet)

SettleX cannot be built on standard transparent blockchains that lack native protocol-level identity and privacy. It combines three Concordium primitives on **Concordium Testnet**:

1. **Verifiable Bot Identity (`CIS-8004` / `ERC-8004` & Agent Registry):**
   - Every SettleX payment agent is bound to a cryptographic Concordium Testnet DID (`did:ccd:testnet:4jAmJmH2Tz2wC7DBTTdLUFt3xj2GmLh5YTiZYintdUjWgumjZA`) backed by accountable ownership—preventing spoofed or unauthorized bots from initiating payouts.
2. **Zero-Knowledge Compliance (`Concordium Web3ID ZKP`):**
   - Before releasing funds, SettleX verifies a **Web3ID Zero-Knowledge Proof** confirming that the recipient meets jurisdictional, entity, and non-sanctioned criteria—without ever transmitting or storing Personally Identifiable Information (PII).
   - **Result:** **0 bytes of PII** stored in SettleX databases or written on-chain, providing EU AI Act Article 12 / GDPR-aligned cryptographic auditability.
3. **Gas-Sponsored Autonomous Settlement (`x402`):**
   - Using Concordium's `x402` flow, SettleX's sponsor account covers the network energy fee (`~501 NRG`), recording an immutable, instant settlement receipt on Concordium Testnet while enterprise users operate purely in USD.

---

## 4. Architecture & Policy Flow

```text
┌──────────────────────┐     1. Invoice ($2,500 or $25,000)      ┌───────────────────────────────┐
│  Enterprise AI Agent │ ──────────────────────────────────────▶ │     SettleX Policy Engine     │
└──────────────────────┘                                         │  • CIS-8004 Agent Identity    │
                                                                 │  • CFO Spend Cap ($10,000)    │
                                                                 └───────────────┬───────────────┘
                                                                                 │
                              ┌──────────────────────────────────────────────────┴──────────────┐
                              ▼ (Amount > $10,000)                                              ▼ (Amount ≤ $10,000)
               ┌─────────────────────────────┐                                   ┌─────────────────────────────┐
               │  BLOCKED_BY_SPEND_MANDATE   │                                   │   Concordium Web3ID ZKP     │
               │   ($0 moved, audit logged)  │                                   │  (0 Bytes PII Verification) │
               └─────────────────────────────┘                                   └──────────────┬──────────────┘
                                                                                                │
                                                                                 ┌──────────────▼──────────────┐
                                                                                 │  x402 Gas-Sponsored Tx      │
                                                                                 │  • Fee Split: 0.35/0.25/0.40│
                                                                                 │  • Finalized on CCDExplorer │
                                                                                 └─────────────────────────────┘
