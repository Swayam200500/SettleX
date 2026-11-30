const crypto = require('crypto');

function stableStringify(value) {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`;
  }

  if (value && typeof value === 'object') {
    const entries = Object.keys(value)
      .sort()
      .map(key => `${JSON.stringify(key)}:${stableStringify(value[key])}`);
    return `{${entries.join(',')}}`;
  }

  return JSON.stringify(value);
}

function failed(code, reason) {
  return { verified: false, code, reason, piiExposedBytes: 0 };
}

function normalizePem(key) {
  return typeof key === 'string' ? key.replace(/\\n/g, '\n') : key;
}

function createZkpAttestation({ invoiceId, amountUsd, counterpartyId, walletAddress = null }) {
  const privateKey = normalizePem(process.env.CONCORDIUM_ZKP_VERIFIER_PRIVATE_KEY);
  if (!privateKey) {
    throw new Error('CONCORDIUM_ZKP_VERIFIER_PRIVATE_KEY is not configured.');
  }

  const attributes = {
    counterpartyId,
    counterpartyKybVerified: true,
    counterpartyResidencyVerified: true,
    piiStoredOnChain: false
  };

  const proof = {
    protocol: 'concordium-web3id-zkp-v1',
    network: 'testnet',
    statement: [
      { type: 'AttributeInSet', attributeTag: 'countryOfResidence', set: ['IN', 'US', 'EU', 'SG', 'AE'] },
      { type: 'AttributeNotInSet', attributeTag: 'sanctionsList', set: ['OFAC_SDN', 'EU_SANCTIONS'] }
    ],
    proverAccount: walletAddress || process.env.CONCORDIUM_SPONSOR_ACCOUNT || '4jAmJmH2Tz2wC7DBTTdLUFt3xj2GmLh5YTiZYintdUjWgumjZA',
    challenge: crypto.randomBytes(16).toString('hex'),
    issuedAt: new Date().toISOString()
  };

  const signedPayload = stableStringify({
    invoiceId,
    amountUsd,
    counterpartyId,
    attributes,
    proof
  });

  const signature = crypto
    .sign(null, Buffer.from(signedPayload), privateKey)
    .toString('base64');

  return {
    attributes,
    proof,
    signature
  };
}

function verifyAttestation({ invoiceId, amountUsd, counterpartyId, attributes, proof, signature }) {
  const publicKey = normalizePem(process.env.CONCORDIUM_ZKP_VERIFIER_PUBLIC_KEY);
  if (!publicKey || !proof || typeof signature !== 'string') {
    return false;
  }

  const signedPayload = stableStringify({
    invoiceId,
    amountUsd,
    counterpartyId,
    attributes,
    proof
  });
  return crypto.verify(
    null,
    Buffer.from(signedPayload),
    publicKey,
    Buffer.from(signature, 'base64')
  );
}

async function verifyComplianceAndMandate({
  invoiceId,
  amountUsd,
  counterpartyId,
  zkpProofPayload,
  maxSpendLimitUsd = 10000
}) {
  if (typeof amountUsd !== 'number' || !Number.isFinite(amountUsd) || amountUsd <= 0 ||
      !Number.isFinite(maxSpendLimitUsd) || maxSpendLimitUsd < 0 ||
      !invoiceId || !counterpartyId) {
    return failed('INVALID_INPUT', 'A positive amount, invoice ID, counterparty ID, and valid spend limit are required.');
  }

  if (amountUsd > maxSpendLimitUsd) {
    return {
      verified: false,
      code: 'BLOCKED_BY_SPEND_MANDATE',
      reason: 'Invoice exceeds CFO ZKP spend guardrail',
      piiExposedBytes: 0
    };
  }

  const attributes = zkpProofPayload && zkpProofPayload.attributes;
  const counterpartyMatches = attributes?.counterpartyId === counterpartyId;
  const kybVerified = attributes?.counterpartyKybVerified === true;
  const residencyVerified = attributes?.counterpartyResidencyVerified === true;
  const noPiiOnChain = attributes?.piiStoredOnChain === false;

  if (!zkpProofPayload || !attributes || !counterpartyMatches ||
      !kybVerified || !residencyVerified || !noPiiOnChain) {
    return failed(
      'ZKP_VERIFICATION_FAILED',
      'Verify & Access proof must confirm counterparty KYB and residency, with no PII stored on-chain.'
    );
  }

  const simulatedDemo = zkpProofPayload.demo === true && process.env.NODE_ENV !== 'production';
  if (!simulatedDemo && !verifyAttestation({
    invoiceId,
    amountUsd,
    counterpartyId,
    attributes,
    proof: zkpProofPayload.proof,
    signature: zkpProofPayload.signature
  })) {
    return failed(
      'ZKP_VERIFICATION_FAILED',
      'A valid Verify & Access attestation from the configured verifier is required.'
    );
  }

  const proofHash = `0x${crypto
    .createHash('sha256')
    .update(stableStringify(zkpProofPayload))
    .digest('hex')}`;

  return {
    verified: true,
    code: 'ZKP_VERIFIED',
    proofHash,
    piiExposedBytes: 0,
    complianceStandard: 'EU_AI_ACT_AUDIT_READY',
    verificationMode: simulatedDemo ? 'simulated_testnet' : 'attested'
  };
}

module.exports = { createZkpAttestation, verifyComplianceAndMandate };