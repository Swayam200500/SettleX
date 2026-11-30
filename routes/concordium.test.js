process.env.ENABLE_CONCORDIUM = 'true';
[
  'CONCORDIUM_AGENT_DID',
  'CONCORDIUM_AGENT_BADGE_PUBLIC_KEY',
  'CONCORDIUM_AGENT_BADGE_SIGNATURE',
  'CONCORDIUM_ZKP_VERIFIER_PUBLIC_KEY',
  'CONCORDIUM_X402_VERIFIER_PUBLIC_KEY',
  'CONCORDIUM_SPONSOR_PRIVATE_KEY',
  'CONCORDIUM_SPONSOR_ADDRESS',
  'CONCORDIUM_TESTNET_NODE_URL',
  'CONCORDIUM_SPONSORED_TRANSACTION_JSON',
  'CONCORDIUM_RECEIVER_ADDRESS'
].forEach(name => {
  process.env[name] = '';
});

const request = require('supertest');
const app = require('../server');
const crypto = require('crypto');
const { verifyX402Payment } = require('../services/concordium/x402Sponsor');

const compliantInvoice = {
  invoiceId: 'concordium-test-invoice',
  amountUsd: 2500,
  counterpartyId: 'test-counterparty',
  zkpProofPayload: {
    attributes: {
      counterpartyId: 'test-counterparty',
      counterpartyKybVerified: true,
      counterpartyResidencyVerified: true,
      piiStoredOnChain: false
    },
    demo: true
  }
};

describe('Concordium Trusted Agent routes', () => {
  test('allows demo x402 without a verifier key and strictly verifies when configured', () => {
    const envNames = [
      'CONCORDIUM_SPONSOR_PRIVATE_KEY',
      'CONCORDIUM_SPONSOR_ADDRESS',
      'CONCORDIUM_TESTNET_NODE_URL',
      'CONCORDIUM_X402_VERIFIER_PUBLIC_KEY'
    ];
    const previousEnv = Object.fromEntries(envNames.map(name => [name, process.env[name]]));

    try {
      process.env.CONCORDIUM_SPONSOR_PRIVATE_KEY = 'test-private-key';
      process.env.CONCORDIUM_SPONSOR_ADDRESS = 'test-address';
      process.env.CONCORDIUM_TESTNET_NODE_URL = 'testnet-node.example:20000';
      process.env.CONCORDIUM_X402_VERIFIER_PUBLIC_KEY = '';

      expect(verifyX402Payment('demo-test-payment', {
        invoiceId: 'invoice-1',
        amountUsd: 2500
      })).toEqual({ required: false, verified: false });

      const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
      process.env.CONCORDIUM_X402_VERIFIER_PUBLIC_KEY =
        publicKey.export({ type: 'spki', format: 'pem' });
      const claims = {
        invoiceId: 'invoice-1',
        amountUsd: 2500,
        network: 'concordium-testnet'
      };
      const signature = crypto.sign(
        null,
        Buffer.from(JSON.stringify(claims)),
        privateKey
      ).toString('base64');
      const paymentHeader = Buffer.from(JSON.stringify({ ...claims, signature })).toString('base64');

      expect(verifyX402Payment(paymentHeader, claims)).toEqual({ required: true, verified: true });
      expect(verifyX402Payment(paymentHeader, { ...claims, amountUsd: 2501 }))
        .toEqual({ required: true, verified: false });
    } finally {
      envNames.forEach(name => {
        process.env[name] = previousEnv[name];
      });
    }
  });

  test('serves an Agent Card and badge status', async () => {
    const response = await request(app).get('/api/concordium/agent-card');

    expect(response.status).toBe(200);
    expect(response.body.standard).toBe('CIS-8004');
    expect(response.body.name).toBe('SettleX Treasury Agent');
    expect(response.body.id).toMatch(/^did:ccd:testnet:/);
    expect(response.body.feePolicy.components.map(component => component.percent))
      .toEqual([0.35, 0.25, 0.4]);
    expect(response.body.badgeStatus).toHaveProperty('verified');
  });

  test('verifies a demo proof and blocks an over-limit invoice regardless of request limit', async () => {
    const verified = await request(app)
      .post('/api/concordium/verify')
      .send(compliantInvoice);
    const blocked = await request(app)
      .post('/api/concordium/verify')
      .send({ ...compliantInvoice, amountUsd: 25000, maxSpendLimitUsd: 50000 });

    expect(verified.status).toBe(200);
    expect(verified.body).toMatchObject({
      verified: true,
      code: 'ZKP_VERIFIED',
      piiExposedBytes: 0,
      complianceStandard: 'EU_AI_ACT_AUDIT_READY',
      verificationMode: 'simulated_testnet'
    });
    expect(blocked.status).toBe(403);
    expect(blocked.body).toMatchObject({
      verified: false,
      code: 'BLOCKED_BY_SPEND_MANDATE',
      reason: 'Invoice exceeds CFO ZKP spend guardrail',
      piiExposedBytes: 0
    });
  });

  test('returns an x402 challenge and a fee-split settlement receipt', async () => {
    const challenge = await request(app)
      .post('/api/concordium/settle')
      .send(compliantInvoice);
    const settled = await request(app)
      .post('/api/concordium/settle')
      .set('X-PAYMENT', 'local-test-payment')
      .send(compliantInvoice);

    expect(challenge.status).toBe(402);
    expect(challenge.body.protocol).toBe('x402');
    expect(settled.status).toBe(200);
    expect(settled.headers['x-payment-response']).toBeTruthy();
    expect(settled.body.receipt).toMatchObject({
      railFeeUsd: 8.75,
      agentCommissionUsd: 6.25,
      settlexNetUsd: 10,
      allInFeeUsd: 25,
      userGasFeeUsd: 0,
      broadcastMode: 'simulated_testnet'
    });
   expect(settled.body.receipt.explorerUrl)
      .toBe(`https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=${settled.body.receipt.txHash}`);
  });
});
