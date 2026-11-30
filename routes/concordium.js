const express = require('express');
const { getAgentCard, verifyAgentBadge } = require('../services/concordium/agentRegistry');
const { createZkpAttestation, verifyComplianceAndMandate } = require('../services/concordium/zkpVerifier');
const {
  build402Challenge,
  executeSponsoredSettlement,
  verifyX402Payment
} = require('../services/concordium/x402Sponsor');

const router = express.Router();

function hasRequiredInvoiceFields(body) {
  return body &&
    typeof body.invoiceId === 'string' && body.invoiceId.trim() &&
    typeof body.counterpartyId === 'string' && body.counterpartyId.trim() &&
    typeof body.amountUsd === 'number' && Number.isFinite(body.amountUsd);
}

function logAuditRecord(record) {
  console.info('[Concordium Audit]', JSON.stringify({
    timestamp: new Date().toISOString(),
    ...record
  }));
}

router.get('/agent-card', (req, res) => {
  try {
    return res.status(200).json({
      ...getAgentCard(),
      badgeStatus: verifyAgentBadge()
    });
  } catch (error) {
    console.error('[Concordium Agent Card Error]', error.message);
    return res.status(500).json({ error: 'Unable to load the Concordium Agent Card.' });
  }
});

router.post('/attest', (req, res) => {
  if (!hasRequiredInvoiceFields(req.body)) {
    return res.status(400).json({
      error: 'invoiceId, counterpartyId, and numeric amountUsd are required.'
    });
  }

  try {
    const zkpProofPayload = createZkpAttestation({
      invoiceId: req.body.invoiceId,
      amountUsd: req.body.amountUsd,
      counterpartyId: req.body.counterpartyId,
      walletAddress: req.body.walletAddress || null
    });
    return res.status(200).json({ zkpProofPayload });
  } catch (error) {
    console.error('[Concordium Attestation Error]', error.message);
    return res.status(500).json({ error: 'Unable to generate ZKP attestation.' });
  }
});
router.post('/verify', async (req, res) => {
  if (!hasRequiredInvoiceFields(req.body)) {
    return res.status(400).json({
      verified: false,
      code: 'INVALID_INPUT',
      reason: 'invoiceId, counterpartyId, and numeric amountUsd are required.',
      piiExposedBytes: 0
    });
  }

  const result = await verifyComplianceAndMandate({
    invoiceId: req.body.invoiceId,
    amountUsd: req.body.amountUsd,
    counterpartyId: req.body.counterpartyId,
    zkpProofPayload: req.body.zkpProofPayload
  });
  if (!result.verified) {
    const status = result.code === 'INVALID_INPUT' ? 400 : 403;
    logAuditRecord({
      invoiceId: req.body.invoiceId,
      amountUsd: req.body.amountUsd,
      code: result.code
    });
    return res.status(status).json(result);
  }

  logAuditRecord({
    invoiceId: req.body.invoiceId,
    amountUsd: req.body.amountUsd,
    code: result.code,
    proofHash: result.proofHash,
    piiExposedBytes: result.piiExposedBytes
  });
  return res.status(200).json(result);
});

router.post('/settle', async (req, res) => {
  if (!req.get('X-PAYMENT')) {
    const challenge = build402Challenge(req.body || {});
    res.set('WWW-Authenticate', 'X-PAYMENT');
    return res.status(402).json(challenge);
  }

  if (!hasRequiredInvoiceFields(req.body)) {
    return res.status(400).json({ error: 'invoiceId, counterpartyId, and numeric amountUsd are required.' });
  }

  const paymentStatus = verifyX402Payment(req.get('X-PAYMENT'), req.body);
  if (paymentStatus.required && !paymentStatus.verified) {
    return res.status(403).json({
      error: 'X-PAYMENT could not be verified for this invoice and amount.',
      code: 'X402_PAYMENT_INVALID'
    });
  }

  const zkpResult = await verifyComplianceAndMandate({
    invoiceId: req.body.invoiceId,
    amountUsd: req.body.amountUsd,
    counterpartyId: req.body.counterpartyId,
    zkpProofPayload: req.body.zkpProofPayload
  });
  if (!zkpResult.verified) {
    logAuditRecord({
      invoiceId: req.body.invoiceId,
      amountUsd: req.body.amountUsd,
      code: zkpResult.code
    });
    const status = zkpResult.code === 'INVALID_INPUT' ? 400 : 403;
    return res.status(status).json(zkpResult);
  }

  try {
    const agentId = getAgentCard().id;
    const receipt = await executeSponsoredSettlement({
      invoiceId: req.body.invoiceId,
      amountUsd: req.body.amountUsd,
      agentId,
      zkpResult
    });
    const paymentResponse = {
      status: 'settled',
      txHash: receipt.txHash,
      broadcastMode: receipt.broadcastMode
    };

    res.set('X-PAYMENT-RESPONSE', Buffer.from(JSON.stringify(paymentResponse)).toString('base64'));
    logAuditRecord({
      invoiceId: req.body.invoiceId,
      amountUsd: req.body.amountUsd,
      code: zkpResult.code,
      proofHash: zkpResult.proofHash,
      txHash: receipt.txHash,
      broadcastMode: receipt.broadcastMode,
      railFeeUsd: receipt.railFeeUsd,
      agentCommissionUsd: receipt.agentCommissionUsd,
      settlexNetUsd: receipt.settlexNetUsd,
      piiExposedBytes: 0
    });

    return res.status(200).json({
      success: true,
      compliance: zkpResult,
      receipt
    });
  } catch (error) {
    console.error('[Concordium Settlement Error]', error.message);
    return res.status(502).json({ error: 'Sponsored testnet settlement could not be completed.' });
  }
});

module.exports = router;
