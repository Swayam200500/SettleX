const crypto = require('crypto');

const LOCAL_TESTNET_ADDRESS = '2wkBET2rRgE8pahuaczxKbmv7ciehqsne57F9gtzf1PVdr2VP3';
const DEFAULT_AGENT_DID = `did:ccd:testnet:${LOCAL_TESTNET_ADDRESS}`;

function getAgentDid() {
  const did = process.env.CONCORDIUM_AGENT_DID || DEFAULT_AGENT_DID;
  const match = /^did:ccd:testnet:(.+)$/.exec(did);

  if (!match) {
    throw new Error('CONCORDIUM_AGENT_DID must be a Concordium testnet DID.');
  }

  if (process.env.CONCORDIUM_AGENT_DID) {
    const { AccountAddress } = require('@concordium/web-sdk');
    AccountAddress.fromBase58(match[1]);
  }

  return did;
}

function verifyAgentBadge() {
  const did = getAgentDid();
  const publicKey = (process.env.CONCORDIUM_AGENT_BADGE_PUBLIC_KEY || '').replace(/\\n/g, '\n');
  const signature = process.env.CONCORDIUM_AGENT_BADGE_SIGNATURE;
  let verified = false;

  if (publicKey && signature) {
    verified = crypto.verify(
      null,
      Buffer.from(did),
      publicKey,
      Buffer.from(signature, 'base64')
    );
  }

  return {
    label: 'Verified by Concordium Keys',
    issuer: 'Concordium Keys',
    did,
    verified,
    status: verified ? 'verified' : 'unverified',
    ...(!verified ? {
      reason: 'A valid Concordium Keys signature is not configured for this Agent DID.'
    } : {})
  };
}

function getAgentCard() {
  const did = getAgentDid();

  return {
    standard: 'CIS-8004',
    version: '1.0.0',
    id: did,
    name: 'SettleX Treasury Agent',
    description: 'Treasury settlement agent with privacy-preserving compliance checks and a strict 1.00% all-in fee.',
    url: '/api/concordium',
    supportedRails: ['x402', 'ZKP-Verify-Access'],
    services: [
      { id: 'x402', name: 'x402 Sponsored Settlement', endpoint: '/settle' },
      { id: 'ZKP-Verify-Access', name: 'ZKP Verify & Access', endpoint: '/verify' }
    ],
    feePolicy: {
      allInPercent: 1.00,
      components: [
        { name: 'Settlement rail', percent: 0.35 },
        { name: 'Indian 1099 referral agent', percent: 0.25 },
        { name: 'SettleX net margin', percent: 0.40 }
      ]
    },
    badge: verifyAgentBadge()
  };
}

module.exports = { getAgentCard, verifyAgentBadge };
