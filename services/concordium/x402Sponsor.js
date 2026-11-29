const crypto = require('crypto');
const { getAgentCard } = require('./agentRegistry');

const RAIL_FEE_RATE = 0.0035;
const AGENT_COMMISSION_RATE = 0.0025;

function roundUsd(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function calculateFeeSplit(amountUsd) {
  const allInFeeUsd = roundUsd(amountUsd * 0.01);
  const railFeeUsd = roundUsd(amountUsd * RAIL_FEE_RATE);
  const agentCommissionUsd = roundUsd(amountUsd * AGENT_COMMISSION_RATE);
  const settlexNetUsd = roundUsd(allInFeeUsd - railFeeUsd - agentCommissionUsd);

  return { railFeeUsd, agentCommissionUsd, settlexNetUsd, allInFeeUsd };
}

function build402Challenge(invoice = {}) {
  const amountUsd = Number(invoice.amountUsd ?? invoice.amount);
  const agentDid = getAgentCard().id;

  return {
    status: 402,
    error: 'Payment Required',
    protocol: 'x402',
    invoice: {
      invoiceId: invoice.invoiceId || invoice.id || null,
      amountUsd: Number.isFinite(amountUsd) && amountUsd > 0 ? amountUsd : null,
      currency: 'USD'
    },
    accepts: [{
      scheme: 'exact',
      network: 'concordium-testnet',
      asset: 'CCD',
      amountUsd: Number.isFinite(amountUsd) && amountUsd > 0 ? amountUsd : null,
      payTo: agentDid
    }],
    message: 'Provide an X-PAYMENT header to continue.'
  };
}

function getSponsoredTransactionConfig() {
  const serializedTransaction = process.env.CONCORDIUM_SPONSORED_TRANSACTION_JSON;
  const privateKey = process.env.CONCORDIUM_SPONSOR_PRIVATE_KEY;
  const sponsorAddress = process.env.CONCORDIUM_SPONSOR_ADDRESS;
  const nodeAddress = process.env.CONCORDIUM_TESTNET_NODE_URL;

  if (!serializedTransaction || !privateKey || !sponsorAddress || !nodeAddress) {
    return null;
  }

  return { serializedTransaction, privateKey, sponsorAddress, nodeAddress };
}

function verifyX402Payment(paymentHeader, { invoiceId, amountUsd }) {
  if (!getSponsoredTransactionConfig()) {
    return { required: false, verified: false };
  }

  const publicKey = process.env.CONCORDIUM_X402_VERIFIER_PUBLIC_KEY;
  if (!publicKey || typeof paymentHeader !== 'string') {
    return { required: true, verified: false };
  }

  let payment;
  try {
    payment = JSON.parse(Buffer.from(paymentHeader, 'base64').toString('utf8'));
  } catch (error) {
    return { required: true, verified: false };
  }

  if (payment.invoiceId !== invoiceId ||
      payment.amountUsd !== amountUsd ||
      payment.network !== 'concordium-testnet' ||
      typeof payment.signature !== 'string') {
    return { required: true, verified: false };
  }

  const signedReceipt = JSON.stringify({
    invoiceId,
    amountUsd,
    network: 'concordium-testnet'
  });
  const verified = crypto.verify(
    null,
    Buffer.from(signedReceipt),
    publicKey,
    Buffer.from(payment.signature, 'base64')
  );
  return { required: true, verified };
}

async function broadcastSponsoredTransaction(config, { invoiceId, amountUsd }) {
  const { AccountAddress, Transaction, buildBasicAccountSigner } = require('@concordium/web-sdk');
  const nodeSdk = require('@concordium/web-sdk/nodejs');
  const parsedNode = new URL(config.nodeAddress.includes('://')
    ? config.nodeAddress
    : `http://${config.nodeAddress}`);
  if (!parsedNode.hostname.includes('testnet') &&
      parsedNode.hostname !== 'localhost' &&
      parsedNode.hostname !== '127.0.0.1') {
    throw new Error('CONCORDIUM_TESTNET_NODE_URL must point to a testnet node.');
  }
  const port = Number(parsedNode.port || (parsedNode.protocol === 'https:' ? 443 : 20000));
  const credentials = parsedNode.protocol === 'https:'
    ? nodeSdk.credentials.createSsl()
    : nodeSdk.credentials.createInsecure();
  const client = new nodeSdk.ConcordiumGRPCNodeClient(parsedNode.hostname, port, credentials);

  const transactionEnvelope = JSON.parse(config.serializedTransaction);
  if (transactionEnvelope.invoiceId !== invoiceId ||
      transactionEnvelope.amountUsd !== amountUsd ||
      !transactionEnvelope.transaction) {
    throw new Error('Configured sponsored transaction must be explicitly bound to this invoice ID and USD amount.');
  }

  const signable = Transaction.signableFromJSON(transactionEnvelope.transaction);
  if (signable.version !== 1 || !signable.header.sponsor) {
    throw new Error('CONCORDIUM_SPONSORED_TRANSACTION_JSON must be a sponsor-enabled V1 transaction.');
  }

  if (!AccountAddress.equals(signable.header.sponsor.account, AccountAddress.fromBase58(config.sponsorAddress))) {
    throw new Error('CONCORDIUM_SPONSOR_ADDRESS must match the sponsor on the configured transaction.');
  }

  const signer = buildBasicAccountSigner(config.privateKey);
  const sponsored = await Transaction.sponsor(signable, signer);
  const finalized = Transaction.finalize(sponsored);
  return client.sendTransaction(finalized);
}

async function executeSponsoredSettlement({ invoiceId, amountUsd, agentId, zkpResult }) {
  if (typeof amountUsd !== 'number' || !Number.isFinite(amountUsd) || amountUsd <= 0) {
    throw new Error('amountUsd must be a positive finite number.');
  }
  if (!zkpResult || zkpResult.verified !== true) {
    throw new Error('A verified compliance result is required before settlement.');
  }

  const fees = calculateFeeSplit(amountUsd);
  const config = getSponsoredTransactionConfig();
  let txHash;
  let broadcastMode = 'simulated_testnet';
  let simulationReason = 'No complete sponsored transaction, sponsor key, and testnet node are configured.';

  if (config) {
    if (zkpResult.verificationMode !== 'attested') {
      throw new Error('Live broadcast requires a cryptographically attested Verify & Access proof.');
    }
    txHash = await broadcastSponsoredTransaction(config, { invoiceId, amountUsd });
    broadcastMode = 'live_testnet';
    simulationReason = null;
  } else {
    txHash = crypto
      .createHash('sha256')
      .update(JSON.stringify({
        network: 'concordium-testnet',
        invoiceId: invoiceId || null,
        amountUsd,
        agentId: agentId || null,
        proofHash: zkpResult?.proofHash || null
      }))
      .digest('hex');
  }

  console.info('[Concordium Settlement]', JSON.stringify({
    invoiceId,
    amountUsd,
    ...fees,
    broadcastMode
  }));

  return {
    invoiceId,
    amountUsd,
    ...fees,
    txHash,
    explorerUrl: `https://testnet.ccdexplorer.io/transaction/${txHash}`,
    userGasFeeUsd: 0,
    broadcastMode,
    simulated: broadcastMode === 'simulated_testnet',
    ...(simulationReason ? { simulationReason } : {})
  };
}

module.exports = { build402Challenge, executeSponsoredSettlement, verifyX402Payment };
