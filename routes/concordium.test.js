process.env.ENABLE_CONCORDIUM = 'true';

const request = require('supertest');
const app = require('../server');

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
      .toBe(`https://testnet.ccdexplorer.io/transaction/${settled.body.receipt.txHash}`);
  });
});
