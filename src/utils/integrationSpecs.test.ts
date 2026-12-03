import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INTEGRATION_SPEC_REGISTRY,
  normalizeRwandaMsisdn,
  calculateEbmVatBreakdown,
  buildMtnMomoRequestToPayPayload,
  buildFlutterwaveRwandaMomoPayload,
  buildAfricasTalkingFormParams,
  buildRraEbmSaveSalesPayload,
  parseUssdStepMenu,
} from './integrationSpecs';

describe('integrationSpecs registry and payload builders', () => {
  it('defines metadata and defaults for all 7 documented platform integrations', () => {
    const expectedIds = [
      'int-firebase',
      'int-africas-talking',
      'int-mtn-momo',
      'int-flutterwave',
      'int-airtel-money',
      'int-rra-ebm',
      'int-kia-radar',
    ];
    for (const id of expectedIds) {
      const spec = INTEGRATION_SPEC_REGISTRY[id];
      assert.ok(spec, `Expected spec for ${id}`);
      assert.ok(spec.docsUrl.startsWith('https://'));
      assert.ok(spec.sandboxEndpoint.length > 0);
      assert.ok(spec.productionEndpoint.length > 0);
      assert.ok(Array.isArray(spec.configFields) && spec.configFields.length > 0);
    }
  });

  it('normalizes Rwanda MSISDN phone numbers with or without leading plus', () => {
    assert.equal(normalizeRwandaMsisdn('0788 123 456', true), '+250788123456');
    assert.equal(normalizeRwandaMsisdn('0788-123-456', false), '250788123456');
    assert.equal(normalizeRwandaMsisdn('+250 788 123 456', false), '250788123456');
    assert.equal(normalizeRwandaMsisdn('788123456', true), '+250788123456');
    assert.equal(normalizeRwandaMsisdn('', true), '');
  });

  it('calculates RRA EBM VAT Band B 18% breakdown cleanly', () => {
    const std = calculateEbmVatBreakdown(118000, 18);
    assert.equal(std.totAmt, 118000);
    assert.equal(std.taxblAmtB, 100000);
    assert.equal(std.taxAmtB, 18000);
    assert.equal(std.taxblAmtB + std.taxAmtB, std.totAmt);

    const zeroTax = calculateEbmVatBreakdown(50000, 0);
    assert.equal(zeroTax.totAmt, 50000);
    assert.equal(zeroTax.taxblAmtB, 50000);
    assert.equal(zeroTax.taxAmtB, 0);
  });

  it('builds MTN MoMo RequestToPay payloads with unprefixed MSISDN and uppercase currency', () => {
    const payload = buildMtnMomoRequestToPayPayload({
      amountRwf: 180000.4,
      currency: 'rwf',
      externalId: 'BK-204',
      payerPhone: '0788 111 222',
      payerMessage: 'Land Cruiser Trip',
    });
    assert.equal(payload.amount, '180000');
    assert.equal(payload.currency, 'RWF');
    assert.equal(payload.externalId, 'BK-204');
    assert.equal(payload.payer.partyIdType, 'MSISDN');
    assert.equal(payload.payer.partyId, '250788111222');
    assert.equal(payload.payerMessage, 'Land Cruiser Trip');
  });

  it('builds Flutterwave Rwanda MoMo charge payloads', () => {
    const payload = buildFlutterwaveRwandaMomoPayload({
      txRef: 'KGF-101',
      amountRwf: 95000,
      email: 'guest@example.com',
      phoneNumber: '0738112233',
      fullname: 'Aline Mukamana',
      network: 'AIRTEL',
    });
    assert.equal(payload.tx_ref, 'KGF-101');
    assert.equal(payload.amount, 95000);
    assert.equal(payload.currency, 'RWF');
    assert.equal(payload.phone_number, '+250738112233');
    assert.equal(payload.network, 'AIRTEL');
  });

  it('builds Africa’s Talking form params respecting sandbox sender_id rules', () => {
    const sandboxParams = buildAfricasTalkingFormParams({
      username: 'sandbox',
      to: '0788 123 456',
      message: 'Muraho',
      senderId: 'MODOKALINKA',
    });
    assert.equal(sandboxParams.get('username'), 'sandbox');
    assert.equal(sandboxParams.get('to'), '+250788123456');
    assert.equal(sandboxParams.get('from'), null);

    const prodParams = buildAfricasTalkingFormParams({
      username: 'modokalinka',
      to: ['0788 123 456', '0722 334 455'],
      message: 'Trip ready',
      senderId: 'MODOKALINKA',
    });
    assert.equal(prodParams.get('to'), '+250788123456,+250722334455');
    assert.equal(prodParams.get('from'), 'MODOKALINKA');
  });

  it('builds RRA EBM saveSales payload with itemList and timestamps', () => {
    const vsdc = buildRraEbmSaveSalesPayload({
      tin: '109845231',
      bhfId: '00',
      cmcKey: 'DEMO-CMC',
      invcNo: 42,
      custNm: 'RDB Summit',
      itemName: 'Coaster Bus (#BK-901)',
      totalRwf: 236000,
      nowIso: '2026-11-19T08:30:15.000Z',
    });
    assert.equal(vsdc.tin, '109845231');
    assert.equal(vsdc.salesDt, '20261119');
    assert.equal(vsdc.cfmDt, '20261119083015');
    assert.equal(vsdc.taxblAmtB, 200000);
    assert.equal(vsdc.taxAmtB, 36000);
    assert.equal(vsdc.totAmt, 236000);
    assert.equal(vsdc.itemList.length, 1);
    assert.equal(vsdc.itemList[0].itemNm, 'Coaster Bus (#BK-901)');
  });

  it('parses Africa’s Talking *134# USSD menus accurately', () => {
    const root = parseUssdStepMenu('', 'Jean', 'BK-101');
    assert.ok(root.responseText.startsWith('CON Muraho Jean'));
    assert.equal(root.nextStage, null);

    const opt1 = parseUssdStepMenu('1', 'Jean', 'BK-101');
    assert.ok(opt1.responseText.startsWith('END '));
    assert.equal(opt1.nextStage, 'Acknowledged by Driver');

    const opt2 = parseUssdStepMenu('1*2', 'Jean', 'BK-101');
    assert.equal(opt2.nextStage, 'Driver at Terminal');

    const opt3 = parseUssdStepMenu('3', 'Jean', 'BK-101');
    assert.equal(opt3.nextStage, 'Client Onboard');

    const opt4 = parseUssdStepMenu('4', 'Jean', 'BK-101');
    assert.equal(opt4.nextStage, 'Completed');

    const invalid = parseUssdStepMenu('9', 'Jean', 'BK-101');
    assert.equal(invalid.nextStage, null);
  });
});
