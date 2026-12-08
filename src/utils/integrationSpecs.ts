export type IntegrationEnvironment = 'sandbox' | 'production';

export interface IntegrationConfigField {
  key: string;
  label: string;
  placeholder: string;
  type: 'text' | 'number' | 'select';
  options?: { value: string; label: string }[];
  helper?: string;
}

export interface IntegrationSpecMeta {
  id: string;
  docsUrl: string;
  authScheme: string;
  sandboxEndpoint: string;
  productionEndpoint: string;
  webhookPath?: string;
  requiredEnvVars: string[];
  configFields: IntegrationConfigField[];
  defaultConfig: Record<string, string | number | boolean>;
}

export const INTEGRATION_SPEC_REGISTRY: Record<string, IntegrationSpecMeta> = {
  'int-firebase': {
    id: 'int-firebase',
    docsUrl: 'https://firebase.google.com/docs/firestore',
    authScheme: 'Firebase Web SDK + Admin verifyIdToken (No IAM required)',
    sandboxEndpoint: 'firestore.googleapis.com (Enterprise DB)',
    productionEndpoint: 'firestore.googleapis.com (Enterprise DB)',
    requiredEnvVars: [],
    configFields: [
      {
        key: 'firestore_mode',
        label: 'Transport mode',
        placeholder: 'auto',
        type: 'select',
        options: [
          { value: 'auto', label: 'Auto (Stream + REST fallback)' },
          { value: 'rest', label: 'REST lite primary' },
        ],
      },
      {
        key: 'heartbeat_timeout_ms',
        label: 'Probe timeout (ms)',
        placeholder: '3500',
        type: 'number',
      },
    ],
    defaultConfig: {
      firestore_mode: 'auto',
      heartbeat_timeout_ms: 3500,
    },
  },
  'int-africas-talking': {
    id: 'int-africas-talking',
    docsUrl: 'https://developers.africastalking.com/docs/sms/overview',
    authScheme: 'Header apiKey + application/x-www-form-urlencoded',
    sandboxEndpoint: 'https://api.sandbox.africastalking.com/version1/messaging',
    productionEndpoint: 'https://api.africastalking.com/version1/messaging',
    webhookPath: '/api/webhooks/ussd',
    requiredEnvVars: ['AFRICASTALKING_API_KEY', 'AFRICASTALKING_USERNAME'],
    configFields: [
      {
        key: 'sender_id',
        label: 'Approved Sender ID',
        placeholder: 'MODOKALINKA',
        type: 'text',
        helper: 'Optional alphanumeric sender ID approved by Africa\'s Talking.',
      },
      {
        key: 'ussd_service_code',
        label: 'USSD short code',
        placeholder: '*134#',
        type: 'text',
      },
      {
        key: 'default_language',
        label: 'Default dispatch SMS language',
        placeholder: 'RW',
        type: 'select',
        options: [
          { value: 'RW', label: 'Kinyarwanda (RW)' },
          { value: 'EN', label: 'English (EN)' },
        ],
      },
    ],
    defaultConfig: {
      sender_id: 'MODOKALINKA',
      ussd_service_code: '*134#',
      default_language: 'RW',
    },
  },
  'int-mtn-momo': {
    id: 'int-mtn-momo',
    docsUrl: 'https://momodeveloper.mtn.com/api-documentation/collection/',
    authScheme: 'OAuth Basic (API User:Key -> Bearer) + Ocp-Apim-Subscription-Key',
    sandboxEndpoint: 'https://sandbox.momodeveloper.mtn.com/collection/v1_0/requesttopay',
    productionEndpoint: 'https://proxy.momoapi.mtn.com/collection/v1_0/requesttopay',
    webhookPath: '/api/webhooks/momo',
    requiredEnvVars: [
      'MTN_MOMO_SUBSCRIPTION_KEY',
      'MTN_MOMO_API_USER',
      'MTN_MOMO_API_KEY',
    ],
    configFields: [
      {
        key: 'target_environment',
        label: 'X-Target-Environment header',
        placeholder: 'sandbox',
        type: 'select',
        options: [
          { value: 'sandbox', label: 'sandbox (EUR test wallet)' },
          { value: 'mtnrwanda', label: 'mtnrwanda (Live RWF)' },
        ],
      },
      {
        key: 'currency',
        label: 'Settlement currency',
        placeholder: 'EUR',
        type: 'select',
        options: [
          { value: 'EUR', label: 'EUR (MTN Sandbox default)' },
          { value: 'RWF', label: 'RWF (Production Rwanda)' },
        ],
      },
      {
        key: 'merchant_code',
        label: 'Merchant display code',
        placeholder: '*182*8*1*049281#',
        type: 'text',
      },
    ],
    defaultConfig: {
      target_environment: 'sandbox',
      currency: 'EUR',
      merchant_code: '*182*8*1*049281#',
    },
  },
  'int-flutterwave': {
    id: 'int-flutterwave',
    docsUrl: 'https://developer.flutterwave.com/docs/collecting-payments/mobile-money/rwanda',
    authScheme: 'Authorization: Bearer <FLW_SECRET_KEY> + verif-hash webhook check',
    sandboxEndpoint: 'https://api.flutterwave.com/v3/charges?type=mobile_money_rwanda',
    productionEndpoint: 'https://api.flutterwave.com/v3/charges?type=mobile_money_rwanda',
    webhookPath: '/api/webhooks/flutterwave',
    requiredEnvVars: ['FLW_SECRET_KEY', 'FLW_SECRET_HASH'],
    configFields: [
      {
        key: 'currency',
        label: 'Charge currency',
        placeholder: 'RWF',
        type: 'select',
        options: [
          { value: 'RWF', label: 'RWF (Rwandan Franc)' },
          { value: 'USD', label: 'USD (US Dollar)' },
        ],
      },
      {
        key: 'default_network',
        label: 'Default mobile network',
        placeholder: 'MTN',
        type: 'select',
        options: [
          { value: 'MTN', label: 'MTN Rwanda' },
          { value: 'AIRTEL', label: 'Airtel Rwanda' },
        ],
      },
    ],
    defaultConfig: {
      currency: 'RWF',
      default_network: 'MTN',
    },
  },
  'int-airtel-money': {
    id: 'int-airtel-money',
    docsUrl: 'https://developers.airtel.africa/documentation',
    authScheme: 'OAuth2 client_credentials + X-Country: RW + X-Currency: RWF',
    sandboxEndpoint: 'https://openapiuat.airtel.africa/merchant/v1/payments/',
    productionEndpoint: 'https://openapi.airtel.africa/merchant/v1/payments/',
    webhookPath: '/api/webhooks/momo',
    requiredEnvVars: ['AIRTEL_CLIENT_ID', 'AIRTEL_CLIENT_SECRET'],
    configFields: [
      {
        key: 'country_code',
        label: 'X-Country',
        placeholder: 'RW',
        type: 'text',
      },
      {
        key: 'currency',
        label: 'X-Currency',
        placeholder: 'RWF',
        type: 'text',
      },
    ],
    defaultConfig: {
      country_code: 'RW',
      currency: 'RWF',
    },
  },
  'int-rra-ebm': {
    id: 'int-rra-ebm',
    docsUrl: 'https://www.rra.gov.rw/en/ebm-electronic-billing-machine',
    authScheme: 'VSDC Local/Cloud Server + TIN / Branch ID / CMC Key JSON POST',
    sandboxEndpoint: 'http://localhost:8080/vsdc/trnsSales/saveSales',
    productionEndpoint: 'https://ebm.rra.gov.rw/vsdc/trnsSales/saveSales',
    requiredEnvVars: ['RRA_VSDC_URL', 'RRA_TIN', 'RRA_BHF_ID', 'RRA_CMC_KEY'],
    configFields: [
      {
        key: 'tin',
        label: 'Default Company TIN (9 digits)',
        placeholder: '109845231',
        type: 'text',
      },
      {
        key: 'bhf_id',
        label: 'Branch ID (bhfId)',
        placeholder: '00',
        type: 'text',
      },
      {
        key: 'dvc_srl_no',
        label: 'VSDC Device Serial',
        placeholder: 'KGF-VSDC-001',
        type: 'text',
      },
      {
        key: 'vat_rate_pct',
        label: 'VAT Band B Rate (%)',
        placeholder: '18',
        type: 'number',
      },
    ],
    defaultConfig: {
      tin: '109845231',
      bhf_id: '00',
      dvc_srl_no: 'KGF-VSDC-001',
      vat_rate_pct: 18,
    },
  },
  'int-kia-radar': {
    id: 'int-kia-radar',
    docsUrl: 'https://aviationstack.com/documentation',
    authScheme: 'Query parameter access_key=<AVIATIONSTACK_API_KEY>',
    sandboxEndpoint: 'https://api.aviationstack.com/v1/flights?arr_iata=KGL',
    productionEndpoint: 'https://api.aviationstack.com/v1/flights?arr_iata=KGL',
    requiredEnvVars: ['AVIATIONSTACK_API_KEY'],
    configFields: [
      {
        key: 'arr_iata',
        label: 'Destination Airport IATA',
        placeholder: 'KGL',
        type: 'text',
        helper: 'Kigali International Airport IATA code is KGL (ICAO: HRYR).',
      },
      {
        key: 'delay_threshold_min',
        label: 'Delay SMS alert threshold (min)',
        placeholder: '20',
        type: 'number',
      },
    ],
    defaultConfig: {
      arr_iata: 'KGL',
      delay_threshold_min: 20,
    },
  },
  'int-email-engine': {
    id: 'int-email-engine',
    docsUrl: 'https://resend.com/docs/api-reference/emails/send-email',
    authScheme: 'Authorization: Bearer <EMAIL_PROVIDER_API_KEY> + Verified Platform Sender',
    sandboxEndpoint: 'https://api.resend.com/emails',
    productionEndpoint: 'https://api.resend.com/emails',
    requiredEnvVars: ['EMAIL_PROVIDER_API_KEY', 'EMAIL_FROM_ADDRESS'],
    configFields: [
      {
        key: 'default_sender_address',
        label: 'Central Verified Sender Address',
        placeholder: 'notifications@modokalinka.rw',
        type: 'text',
        helper: 'Used as the envelope From address for unverified company domains to prevent spoofing.',
      },
      {
        key: 'default_monthly_quota',
        label: 'Default Monthly Emails per Tenant',
        placeholder: '2000',
        type: 'number',
      },
    ],
    defaultConfig: {
      default_sender_address: 'notifications@modokalinka.rw',
      default_monthly_quota: 2000,
    },
  },
};

export function normalizeRwandaMsisdn(phone: string, withPlus = true): string {
  const digits = String(phone || '').replace(/\D/g, '');
  let normalized = '';
  if (digits.startsWith('250') && digits.length >= 12) {
    normalized = digits.slice(0, 12);
  } else if (digits.startsWith('07') && digits.length >= 10) {
    normalized = `250${digits.slice(1, 10)}`;
  } else if (digits.startsWith('7') && digits.length === 9) {
    normalized = `250${digits}`;
  } else {
    normalized = digits;
  }
  if (!normalized) return '';
  return withPlus ? `+${normalized}` : normalized;
}

export function calculateEbmVatBreakdown(totalRwf: number, vatRatePct = 18) {
  const safeTotal = Math.max(0, Math.round(Number(totalRwf) || 0));
  const safeRate = Math.max(0, Number(vatRatePct) || 0);
  if (safeRate === 0) {
    return { totAmt: safeTotal, taxblAmtB: safeTotal, taxAmtB: 0, vatRatePct: 0 };
  }
  const taxAmtB = Math.round((safeTotal * safeRate) / (100 + safeRate));
  const taxblAmtB = safeTotal - taxAmtB;
  return {
    totAmt: safeTotal,
    taxblAmtB,
    taxAmtB,
    vatRatePct: safeRate,
  };
}

export function buildMtnMomoRequestToPayPayload(params: {
  amountRwf: number;
  currency?: string;
  externalId: string;
  payerPhone: string;
  payerMessage?: string;
  payeeNote?: string;
}) {
  const currency = (params.currency || 'EUR').toUpperCase();
  const amount = Math.max(1, Math.round(Number(params.amountRwf) || 0));
  return {
    amount: String(amount),
    currency,
    externalId: String(params.externalId || `KGF-${Date.now()}`).slice(0, 64),
    payer: {
      partyIdType: 'MSISDN' as const,
      partyId: normalizeRwandaMsisdn(params.payerPhone, false),
    },
    payerMessage: (params.payerMessage || 'ModokaLinka car rental payment').slice(0, 160),
    payeeNote: (params.payeeNote || 'Fleet booking settlement').slice(0, 160),
  };
}

export function buildFlutterwaveRwandaMomoPayload(params: {
  txRef: string;
  amountRwf: number;
  currency?: string;
  email: string;
  phoneNumber: string;
  fullname: string;
  network?: 'MTN' | 'AIRTEL';
  redirectUrl?: string;
}) {
  return {
    tx_ref: params.txRef,
    amount: Math.max(100, Math.round(Number(params.amountRwf) || 0)),
    currency: (params.currency || 'RWF').toUpperCase(),
    email: params.email || 'guest@modokalinka.rw',
    phone_number: normalizeRwandaMsisdn(params.phoneNumber, true),
    fullname: params.fullname || 'ModokaLinka Guest',
    network: params.network || 'MTN',
    ...(params.redirectUrl ? { redirect_url: params.redirectUrl } : {}),
  };
}

export function buildAfricasTalkingFormParams(params: {
  username: string;
  to: string | string[];
  message: string;
  senderId?: string;
}): URLSearchParams {
  const recipients = (Array.isArray(params.to) ? params.to : [params.to])
    .map((p) => normalizeRwandaMsisdn(p, true))
    .filter(Boolean)
    .join(',');

  const body = new URLSearchParams();
  body.set('username', params.username || 'sandbox');
  body.set('to', recipients);
  body.set('message', String(params.message || '').trim());
  if (params.senderId && params.senderId.trim() && params.username !== 'sandbox') {
    body.set('from', params.senderId.trim());
  }
  return body;
}

export function buildRraEbmSaveSalesPayload(params: {
  tin: string;
  bhfId: string;
  cmcKey: string;
  invcNo: number;
  custTin?: string;
  custNm: string;
  itemName: string;
  totalRwf: number;
  paymentMethodCode?: '01' | '02' | '05' | '06';
  vatRatePct?: number;
  nowIso?: string;
}) {
  const now = params.nowIso ? new Date(params.nowIso) : new Date();
  const ymd = now.toISOString().slice(0, 10).replace(/-/g, '');
  const ymdhms = `${ymd}${now.toISOString().slice(11, 19).replace(/:/g, '')}`;
  const breakdown = calculateEbmVatBreakdown(params.totalRwf, params.vatRatePct ?? 18);

  return {
    tin: params.tin,
    bhfId: params.bhfId || '00',
    cmcKey: params.cmcKey,
    invcNo: Math.max(1, Math.round(params.invcNo)),
    orgInvcNo: 0,
    custTin: params.custTin || null,
    custNm: params.custNm || 'Walk-in Guest',
    salesTyCd: 'N',
    rcptTyCd: 'S',
    pmtTyCd: params.paymentMethodCode || '06',
    salesSttsCd: '02',
    cfmDt: ymdhms,
    salesDt: ymd,
    stockRlsDt: ymdhms,
    totItemCnt: 1,
    taxblAmtA: 0,
    taxblAmtB: breakdown.taxblAmtB,
    taxblAmtC: 0,
    taxblAmtD: 0,
    taxRtA: 0,
    taxRtB: breakdown.vatRatePct,
    taxRtC: 0,
    taxRtD: 0,
    taxAmtA: 0,
    taxAmtB: breakdown.taxAmtB,
    taxAmtC: 0,
    taxAmtD: 0,
    totTaxblAmt: breakdown.taxblAmtB,
    totTaxAmt: breakdown.taxAmtB,
    totAmt: breakdown.totAmt,
    prchrAcptcYn: 'N',
    remark: 'ModokaLinka Chauffeur & Car Rental',
    regrId: 'MLK-SAAS',
    regrNm: 'ModokaLinka SaaS',
    modrId: 'MLK-SAAS',
    modrNm: 'ModokaLinka SaaS',
    itemList: [
      {
        itemSeq: 1,
        itemCd: 'RW1NTXU0000001',
        itemClsCd: '78111808',
        itemNm: params.itemName || 'Car Rental Service',
        pkgUnitCd: 'NT',
        pkg: 1,
        qtyUnitCd: 'U',
        qty: 1,
        prc: breakdown.totAmt,
        splyAmt: breakdown.totAmt,
        dcRt: 0,
        dcAmt: 0,
        taxTyCd: 'B',
        taxblAmt: breakdown.taxblAmtB,
        taxAmt: breakdown.taxAmtB,
        totAmt: breakdown.totAmt,
      },
    ],
  };
}

export function parseUssdStepMenu(textInput: string, driverName = 'Mushoferi', bookingRef = 'BK-101') {
  const input = String(textInput || '').trim();
  const segments = input ? input.split('*').filter(Boolean) : [];
  const lastChoice = segments[segments.length - 1] || '';

  if (segments.length === 0) {
    return {
      responseText: `CON Muraho ${driverName} - ModokaLinka #${bookingRef}\n1. Emeza Urugendo (Accept)\n2. Nageze ku Kibuga (At Airport)\n3. Umukiriya Yinjiyemo (Onboard)\n4. Rangiza Urugendo (Finish)`,
      nextStage: null as null | 'Acknowledged by Driver' | 'Driver at Terminal' | 'Client Onboard' | 'Completed',
    };
  }

  if (lastChoice === '1') {
    return {
      responseText: `END Murakoze ${driverName}. Urugendo #${bookingRef} rwemejwe neza.`,
      nextStage: 'Acknowledged by Driver' as const,
    };
  }
  if (lastChoice === '2') {
    return {
      responseText: `END Twabimenyesheje umukiriya ko mugeze ku Kibuga (KIA Terminal).`,
      nextStage: 'Driver at Terminal' as const,
    };
  }
  if (lastChoice === '3') {
    return {
      responseText: `END Umukiriya ari mu modoka (#${bookingRef}). Urugendo ruratangiye!`,
      nextStage: 'Client Onboard' as const,
    };
  }
  if (lastChoice === '4') {
    return {
      responseText: `END Urugendo #${bookingRef} rurangiye neza. Murakoze cyane!`,
      nextStage: 'Completed' as const,
    };
  }

  return {
    responseText: `END Hitamo umubare uri hagati ya 1 na 4. Ongera ukande *134#.`,
    nextStage: null,
  };
}
