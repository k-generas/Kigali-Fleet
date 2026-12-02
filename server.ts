import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import type { DecodedIdToken } from 'firebase-admin/auth';
import {
  INTEGRATION_SPEC_REGISTRY,
  buildAfricasTalkingFormParams,
  buildFlutterwaveRwandaMomoPayload,
  buildMtnMomoRequestToPayPayload,
  buildRraEbmSaveSalesPayload,
  parseUssdStepMenu,
} from './src/utils/integrationSpecs.ts';

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
  apiKey?: string;
}

interface AuthedRequest extends Request {
  authUser?: DecodedIdToken;
}

const PORT = Number(process.env.PORT) || 3000;
const MASTER_OWNER_EMAILS = new Set([
  'generaskagiraneza@gmail.com',
  'generaskagiraneza9@gmail.com',
]);

function readFirebaseConfig(): FirebaseAppletConfig {
  try {
    const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return {};
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as FirebaseAppletConfig;
    if (!parsed.projectId || parsed.projectId === 'remixed-project-id') return {};
    return parsed;
  } catch {
    return {};
  }
}

const firebaseConfig = readFirebaseConfig();
const firebaseAdminApp = firebaseConfig.projectId
  ? getApps().length > 0
    ? getApp()
    : initializeApp({ projectId: firebaseConfig.projectId })
  : null;

const inMemoryMomoTransactions = new Map<
  string,
  { referenceId: string; status: string; amount: string; currency: string; updatedAt: string }
>();

const recentWebhookEvents: { provider: string; receivedAt: string; summary: string }[] = [];

function recordWebhookEvent(provider: string, summary: string) {
  recentWebhookEvents.unshift({
    provider,
    receivedAt: new Date().toISOString(),
    summary,
  });
  if (recentWebhookEvents.length > 25) recentWebhookEvents.length = 25;
}

function getEnvVarStatus(names: string[]) {
  const vars = names.map((name) => {
    const raw = (process.env[name] || '').trim();
    const isSet = raw.length > 0 && !raw.startsWith('MY_');
    return { name, isSet };
  });
  return {
    envConfigured: vars.every((v) => v.isSet),
    vars,
  };
}

function buildAllEnvStatus() {
  return Object.values(INTEGRATION_SPEC_REGISTRY).map((spec) => {
    const { envConfigured, vars } = getEnvVarStatus(spec.requiredEnvVars);
    return {
      id: spec.id,
      envConfigured: spec.id === 'int-firebase' ? Boolean(firebaseConfig.projectId) : envConfigured,
      vars,
    };
  });
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ ok: false, error: 'Missing Authorization Bearer Firebase ID token.' });
    return;
  }
  if (!firebaseAdminApp) {
    res.status(503).json({ ok: false, error: 'Firebase project is not configured on this server.' });
    return;
  }
  try {
    // Needs zero IAM roles on any Firebase/AI Studio project
    const decoded = await getAuth(firebaseAdminApp).verifyIdToken(token);
    req.authUser = decoded;
    next();
  } catch (err: any) {
    res.status(401).json({
      ok: false,
      error: `Invalid or expired Firebase ID token (${err?.code || 'auth/invalid-token'}).`,
    });
  }
}

function requireSuperAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const email = (req.authUser?.email || '').toLowerCase().trim();
  const isVerifiedMaster = Boolean(req.authUser?.email_verified && MASTER_OWNER_EMAILS.has(email));
  const hasAdminClaim = req.authUser?.role === 'superadmin';
  if (!isVerifiedMaster && !hasAdminClaim) {
    res.status(403).json({ ok: false, error: 'Superadmin authorization required.' });
    return;
  }
  next();
}

async function fetchJsonSafe(url: string, init: RequestInit = {}, timeoutMs = 8000) {
  const start = Date.now();
  const res = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const latencyMs = Math.max(1, Date.now() - start);
  const rawText = await res.text();
  let json: any = null;
  try {
    json = rawText ? JSON.parse(rawText) : null;
  } catch {
    json = null;
  }
  return { ok: res.ok, status: res.status, latencyMs, rawText, json };
}

async function fetchMtnMomoToken(environment: 'sandbox' | 'production') {
  const subKey = (process.env.MTN_MOMO_SUBSCRIPTION_KEY || '').trim();
  const apiUser = (process.env.MTN_MOMO_API_USER || '').trim();
  const apiKey = (process.env.MTN_MOMO_API_KEY || '').trim();
  const baseUrl =
    environment === 'production'
      ? 'https://proxy.momoapi.mtn.com'
      : 'https://sandbox.momodeveloper.mtn.com';

  const basicAuth = Buffer.from(`${apiUser}:${apiKey}`).toString('base64');
  const res = await fetchJsonSafe(`${baseUrl}/collection/token/`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basicAuth}`,
      'Ocp-Apim-Subscription-Key': subKey,
    },
  });

  if (!res.ok || !res.json?.access_token) {
    throw new Error(
      `MTN MoMo token HTTP ${res.status}: ${res.json?.message || res.rawText.slice(0, 160) || 'Token failed'}`
    );
  }
  return {
    accessToken: String(res.json.access_token),
    baseUrl,
    subKey,
    latencyMs: res.latencyMs,
    httpStatus: res.status,
  };
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Public Health Endpoint
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'kigalifleet-api-gateway',
      timestamp: new Date().toISOString(),
      firebaseProjectId: firebaseConfig.projectId || null,
      nodeVersion: process.version,
    });
  });

  // Superadmin Env Readiness & Recent Webhooks (No secret values ever returned)
  app.get('/api/integrations/status', requireAuth, requireSuperAdmin, (_req, res) => {
    res.json({
      ok: true,
      integrations: buildAllEnvStatus(),
      recentWebhooks: recentWebhookEvents,
    });
  });

  // Live Outbound Connectivity Test per Integration
  app.post('/api/integrations/:id/test', requireAuth, requireSuperAdmin, async (req: AuthedRequest, res) => {
    const integrationId = String(req.params.id || '');
    const spec = INTEGRATION_SPEC_REGISTRY[integrationId];
    if (!spec) {
      res.status(404).json({ ok: false, error: `Unknown integration: ${integrationId}` });
      return;
    }

    const bodyEnv = req.body?.environment === 'production' ? 'production' : 'sandbox';
    const config = (req.body?.config && typeof req.body.config === 'object' ? req.body.config : {}) as Record<
      string,
      any
    >;
    const envCheck = getEnvVarStatus(spec.requiredEnvVars);
    const missingEnvVars = envCheck.vars.filter((v) => !v.isSet).map((v) => v.name);

    try {
      if (integrationId === 'int-firebase') {
        if (!firebaseConfig.projectId || !firebaseConfig.firestoreDatabaseId || !firebaseConfig.apiKey) {
          res.json({
            ok: false,
            status: 'Disconnected',
            latencyMs: 0,
            missingEnvVars: ['firebase-applet-config.json'],
            message: 'Firebase configuration missing.',
          });
          return;
        }
        const probeUrl = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/test/connection?key=${firebaseConfig.apiKey}`;
        const result = await fetchJsonSafe(probeUrl, { method: 'GET' }, 4500);
        const reachable = result.ok || result.status === 404 || result.status === 403;
        res.json({
          ok: reachable,
          status: reachable ? 'Connected' : 'Degraded',
          latencyMs: result.latencyMs,
          httpStatus: result.status,
          endpointTested: 'firestore.googleapis.com/v1/test/connection',
          missingEnvVars: [],
          message: reachable
            ? `Firestore Enterprise backend reachable (${result.latencyMs}ms).`
            : `Firestore probe returned HTTP ${result.status}.`,
        });
        return;
      }

      if (missingEnvVars.length > 0) {
        res.json({
          ok: false,
          status: 'Disconnected',
          latencyMs: 0,
          missingEnvVars,
          endpointTested: bodyEnv === 'production' ? spec.productionEndpoint : spec.sandboxEndpoint,
          message: `Missing server environment variable(s): ${missingEnvVars.join(', ')}`,
        });
        return;
      }

      if (integrationId === 'int-africas-talking') {
        const username = String(process.env.AFRICASTALKING_USERNAME || 'sandbox').trim();
        const apiKey = String(process.env.AFRICASTALKING_API_KEY || '').trim();
        const isSandbox = bodyEnv === 'sandbox' || username === 'sandbox';
        const url = isSandbox
          ? `https://api.sandbox.africastalking.com/version1/user?username=${encodeURIComponent(username)}`
          : `https://api.africastalking.com/version1/user?username=${encodeURIComponent(username)}`;
        const result = await fetchJsonSafe(url, {
          headers: { apiKey, Accept: 'application/json' },
        });
        res.json({
          ok: result.ok,
          status: result.ok ? 'Connected' : 'Degraded',
          latencyMs: result.latencyMs,
          httpStatus: result.status,
          endpointTested: url.split('?')[0],
          missingEnvVars: [],
          message: result.ok
            ? `Africa's Talking authenticated (${result.json?.UserData?.balance || 'OK'}).`
            : `Africa's Talking returned HTTP ${result.status}: ${result.rawText.slice(0, 120)}`,
        });
        return;
      }

      if (integrationId === 'int-mtn-momo') {
        const tokenRes = await fetchMtnMomoToken(bodyEnv);
        res.json({
          ok: true,
          status: 'Connected',
          latencyMs: tokenRes.latencyMs,
          httpStatus: tokenRes.httpStatus,
          endpointTested: `${tokenRes.baseUrl}/collection/token/`,
          missingEnvVars: [],
          message: `MTN MoMo OAuth token issued for ${bodyEnv} (${tokenRes.latencyMs}ms).`,
        });
        return;
      }

      if (integrationId === 'int-flutterwave') {
        const secretKey = String(process.env.FLW_SECRET_KEY || '').trim();
        const url = 'https://api.flutterwave.com/v3/balances';
        const result = await fetchJsonSafe(url, {
          headers: { Authorization: `Bearer ${secretKey}` },
        });
        res.json({
          ok: result.ok,
          status: result.ok ? 'Connected' : 'Degraded',
          latencyMs: result.latencyMs,
          httpStatus: result.status,
          endpointTested: url,
          missingEnvVars: [],
          message: result.ok
            ? `Flutterwave v3 key verified (${result.latencyMs}ms).`
            : `Flutterwave returned HTTP ${result.status}: ${result.json?.message || result.rawText.slice(0, 120)}`,
        });
        return;
      }

      if (integrationId === 'int-airtel-money') {
        const base =
          bodyEnv === 'production' ? 'https://openapi.airtel.africa' : 'https://openapiuat.airtel.africa';
        const url = `${base}/auth/oauth2/token`;
        const result = await fetchJsonSafe(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            client_id: process.env.AIRTEL_CLIENT_ID,
            client_secret: process.env.AIRTEL_CLIENT_SECRET,
            grant_type: 'client_credentials',
          }),
        });
        res.json({
          ok: result.ok,
          status: result.ok ? 'Connected' : 'Degraded',
          latencyMs: result.latencyMs,
          httpStatus: result.status,
          endpointTested: url,
          missingEnvVars: [],
          message: result.ok
            ? `Airtel Africa OAuth token acquired (${result.latencyMs}ms).`
            : `Airtel returned HTTP ${result.status}: ${result.rawText.slice(0, 120)}`,
        });
        return;
      }

      if (integrationId === 'int-kia-radar') {
        const accessKey = String(process.env.AVIATIONSTACK_API_KEY || '').trim();
        const arrIata = String(config.arr_iata || 'KGL').toUpperCase();
        const url = `https://api.aviationstack.com/v1/flights?access_key=${encodeURIComponent(accessKey)}&arr_iata=${encodeURIComponent(arrIata)}&limit=1`;
        const result = await fetchJsonSafe(url, { method: 'GET' });
        const hasApiError = Boolean(result.json?.error);
        const ok = result.ok && !hasApiError;
        res.json({
          ok,
          status: ok ? 'Connected' : 'Degraded',
          latencyMs: result.latencyMs,
          httpStatus: result.status,
          endpointTested: `https://api.aviationstack.com/v1/flights?arr_iata=${arrIata}`,
          missingEnvVars: [],
          message: ok
            ? `AviationStack KGL feed live (${result.json?.data?.length ?? 0} sample arrival fetched).`
            : `AviationStack error: ${result.json?.error?.message || result.rawText.slice(0, 120)}`,
        });
        return;
      }

      if (integrationId === 'int-rra-ebm') {
        const vsdcBase = String(process.env.RRA_VSDC_URL || '').replace(/\/+$/, '');
        const url = `${vsdcBase}/initializer/selectInitInfo`;
        const result = await fetchJsonSafe(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tin: String(process.env.RRA_TIN || config.tin || ''),
            bhfId: String(process.env.RRA_BHF_ID || config.bhf_id || '00'),
            dvcSrlNo: String(process.env.RRA_DVC_SRL_NO || config.dvc_srl_no || 'KGF-VSDC-001'),
          }),
        });
        const rraOk = result.ok && (result.json?.resultCd === '000' || result.json?.resultCd === '00');
        res.json({
          ok: rraOk,
          status: rraOk ? 'Connected' : 'Degraded',
          latencyMs: result.latencyMs,
          httpStatus: result.status,
          endpointTested: url,
          missingEnvVars: [],
          message: rraOk
            ? `RRA EBM VSDC initialized (${result.json?.resultMsg || '000'}).`
            : `VSDC response (${result.status}): ${result.json?.resultMsg || result.rawText.slice(0, 120)}`,
        });
        return;
      }

      res.json({
        ok: false,
        status: 'Disconnected',
        latencyMs: 0,
        missingEnvVars,
        message: 'No health probe defined for this integration.',
      });
    } catch (err: any) {
      res.json({
        ok: false,
        status: 'Degraded',
        latencyMs: 0,
        missingEnvVars,
        endpointTested: bodyEnv === 'production' ? spec.productionEndpoint : spec.sandboxEndpoint,
        message: err?.message || 'Upstream connectivity probe failed.',
      });
    }
  });

  // Africa's Talking Real SMS Dispatch Proxy
  app.post('/api/sms/send', requireAuth, async (req: AuthedRequest, res) => {
    const { to, message, environment, senderId } = req.body || {};
    if (!to || !message) {
      res.status(400).json({ ok: false, error: 'Missing "to" or "message" payload.' });
      return;
    }

    const { vars } = getEnvVarStatus(['AFRICASTALKING_API_KEY', 'AFRICASTALKING_USERNAME']);
    const missing = vars.filter((v) => !v.isSet).map((v) => v.name);
    if (missing.length > 0) {
      res.status(503).json({
        ok: false,
        fallbackAllowed: true,
        missingEnvVars: missing,
        error: `Africa's Talking not configured on server (${missing.join(', ')}).`,
      });
      return;
    }

    const username = String(process.env.AFRICASTALKING_USERNAME || 'sandbox').trim();
    const apiKey = String(process.env.AFRICASTALKING_API_KEY || '').trim();
    const useSandbox = environment === 'sandbox' || username === 'sandbox';
    const endpoint = useSandbox
      ? 'https://api.sandbox.africastalking.com/version1/messaging'
      : 'https://api.africastalking.com/version1/messaging';

    const formBody = buildAfricasTalkingFormParams({
      username,
      to,
      message,
      senderId: senderId || process.env.AFRICASTALKING_SENDER_ID,
    });

    try {
      const result = await fetchJsonSafe(endpoint, {
        method: 'POST',
        headers: {
          apiKey,
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: formBody.toString(),
      });

      const recipientEntry = result.json?.SMSMessageData?.Recipients?.[0];
      res.status(result.ok ? 200 : 502).json({
        ok: result.ok,
        provider: "Africa's Talking",
        environment: useSandbox ? 'sandbox' : 'production',
        messageId: recipientEntry?.messageId || null,
        status: recipientEntry?.status || result.status,
        cost: recipientEntry?.cost || null,
        raw: result.json || result.rawText.slice(0, 200),
      });
    } catch (err: any) {
      res.status(502).json({ ok: false, error: err?.message || "Failed calling Africa's Talking API." });
    }
  });

  // MTN MoMo Collection API - RequestToPay
  app.post('/api/payments/momo/request-to-pay', requireAuth, async (req: AuthedRequest, res) => {
    const { amountRwf, phone, bookingId, currency, targetEnvironment, environment, payerMessage } = req.body || {};
    if (!amountRwf || !phone || !bookingId) {
      res.status(400).json({ ok: false, error: 'Missing amountRwf, phone, or bookingId.' });
      return;
    }

    const { vars } = getEnvVarStatus(['MTN_MOMO_SUBSCRIPTION_KEY', 'MTN_MOMO_API_USER', 'MTN_MOMO_API_KEY']);
    const missing = vars.filter((v) => !v.isSet).map((v) => v.name);
    if (missing.length > 0) {
      res.status(503).json({
        ok: false,
        fallbackAllowed: true,
        missingEnvVars: missing,
        error: `MTN MoMo env vars missing (${missing.join(', ')}).`,
      });
      return;
    }

    const mode: 'sandbox' | 'production' = environment === 'production' ? 'production' : 'sandbox';
    const referenceId = crypto.randomUUID();
    const targetEnv =
      targetEnvironment ||
      process.env.MTN_MOMO_TARGET_ENV ||
      (mode === 'production' ? 'mtnrwanda' : 'sandbox');
    const resolvedCurrency = currency || (mode === 'production' ? 'RWF' : 'EUR');

    try {
      const token = await fetchMtnMomoToken(mode);
      const payload = buildMtnMomoRequestToPayPayload({
        amountRwf: Number(amountRwf),
        currency: resolvedCurrency,
        externalId: String(bookingId),
        payerPhone: String(phone),
        payerMessage: payerMessage || `KigaliFleet booking #${bookingId}`,
      });

      const headers: Record<string, string> = {
        Authorization: `Bearer ${token.accessToken}`,
        'X-Reference-Id': referenceId,
        'X-Target-Environment': targetEnv,
        'Ocp-Apim-Subscription-Key': token.subKey,
        'Content-Type': 'application/json',
      };
      if (process.env.MTN_MOMO_CALLBACK_URL) {
        headers['X-Callback-Url'] = process.env.MTN_MOMO_CALLBACK_URL;
      }

      const rtpRes = await fetchJsonSafe(`${token.baseUrl}/collection/v1_0/requesttopay`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });

      if (!rtpRes.ok) {
        res.status(502).json({
          ok: false,
          referenceId,
          error: `MTN RequestToPay HTTP ${rtpRes.status}: ${rtpRes.rawText.slice(0, 160)}`,
        });
        return;
      }

      inMemoryMomoTransactions.set(referenceId, {
        referenceId,
        status: 'PENDING',
        amount: payload.amount,
        currency: payload.currency,
        updatedAt: new Date().toISOString(),
      });

      res.status(202).json({
        ok: true,
        referenceId,
        status: 'PENDING',
        targetEnvironment: targetEnv,
        currency: resolvedCurrency,
      });
    } catch (err: any) {
      res.status(502).json({ ok: false, error: err?.message || 'MTN MoMo request failed.' });
    }
  });

  // MTN MoMo RequestToPay Status Polling
  app.get('/api/payments/momo/status/:referenceId', requireAuth, async (req, res) => {
    const referenceId = String(req.params.referenceId || '').trim();
    if (!referenceId) {
      res.status(400).json({ ok: false, error: 'Missing referenceId.' });
      return;
    }

    const { envConfigured } = getEnvVarStatus([
      'MTN_MOMO_SUBSCRIPTION_KEY',
      'MTN_MOMO_API_USER',
      'MTN_MOMO_API_KEY',
    ]);
    if (!envConfigured) {
      const cached = inMemoryMomoTransactions.get(referenceId);
      res.json({ ok: true, referenceId, status: cached?.status || 'UNKNOWN' });
      return;
    }

    const mode: 'sandbox' | 'production' =
      req.query.environment === 'production' ? 'production' : 'sandbox';
    const targetEnv =
      String(req.query.targetEnvironment || '') ||
      process.env.MTN_MOMO_TARGET_ENV ||
      (mode === 'production' ? 'mtnrwanda' : 'sandbox');

    try {
      const token = await fetchMtnMomoToken(mode);
      const pollRes = await fetchJsonSafe(
        `${token.baseUrl}/collection/v1_0/requesttopay/${encodeURIComponent(referenceId)}`,
        {
          headers: {
            Authorization: `Bearer ${token.accessToken}`,
            'X-Target-Environment': targetEnv,
            'Ocp-Apim-Subscription-Key': token.subKey,
          },
        }
      );

      if (!pollRes.ok) {
        res.status(502).json({ ok: false, error: `MTN status HTTP ${pollRes.status}` });
        return;
      }

      res.json({
        ok: true,
        referenceId,
        status: pollRes.json?.status || 'PENDING',
        financialTransactionId: pollRes.json?.financialTransactionId || null,
        amount: pollRes.json?.amount || null,
        currency: pollRes.json?.currency || null,
        reason: pollRes.json?.reason || null,
      });
    } catch (err: any) {
      res.status(502).json({ ok: false, error: err?.message || 'Failed polling MTN MoMo.' });
    }
  });

  // Flutterwave v3 Rwanda Mobile Money Charge
  app.post('/api/payments/flutterwave/rwanda-momo', requireAuth, async (req, res) => {
    const secretKey = String(process.env.FLW_SECRET_KEY || '').trim();
    if (!secretKey) {
      res.status(503).json({
        ok: false,
        fallbackAllowed: true,
        missingEnvVars: ['FLW_SECRET_KEY'],
        error: 'Flutterwave FLW_SECRET_KEY not configured on server.',
      });
      return;
    }

    const { txRef, amountRwf, email, phone, fullname, network, currency } = req.body || {};
    const resolvedTxRef = txRef || `KGF-FLW-${Date.now()}`;
    const payload = buildFlutterwaveRwandaMomoPayload({
      txRef: resolvedTxRef,
      amountRwf: Number(amountRwf || 0),
      currency: currency || 'RWF',
      email: email || 'guest@kigalifleet.rw',
      phoneNumber: phone || '',
      fullname: fullname || 'KigaliFleet Guest',
      network: network === 'AIRTEL' ? 'AIRTEL' : 'MTN',
      redirectUrl: process.env.APP_URL ? `${process.env.APP_URL}/?payment=verified` : undefined,
    });

    try {
      const flwRes = await fetchJsonSafe('https://api.flutterwave.com/v3/charges?type=mobile_money_rwanda', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      res.status(flwRes.ok ? 200 : 502).json({
        ok: flwRes.ok,
        txRef: resolvedTxRef,
        data: flwRes.json?.data || null,
        meta: flwRes.json?.meta || null,
        message: flwRes.json?.message || flwRes.rawText.slice(0, 160),
      });
    } catch (err: any) {
      res.status(502).json({ ok: false, error: err?.message || 'Flutterwave charge failed.' });
    }
  });

  // AviationStack Flight Arrival Status (KGL)
  app.get('/api/flights/status', requireAuth, async (req, res) => {
    const accessKey = String(process.env.AVIATIONSTACK_API_KEY || '').trim();
    const flightIata = String(req.query.flightIata || '').replace(/\s+/g, '').toUpperCase();
    const arrIata = String(req.query.arrIata || 'KGL').toUpperCase();

    if (!accessKey) {
      res.status(503).json({
        ok: false,
        fallbackAllowed: true,
        missingEnvVars: ['AVIATIONSTACK_API_KEY'],
        error: 'AVIATIONSTACK_API_KEY not configured on server.',
      });
      return;
    }

    if (!flightIata) {
      res.status(400).json({ ok: false, error: 'Missing query param flightIata (e.g. WB402).' });
      return;
    }

    try {
      const url = `https://api.aviationstack.com/v1/flights?access_key=${encodeURIComponent(accessKey)}&arr_iata=${encodeURIComponent(arrIata)}&flight_iata=${encodeURIComponent(flightIata)}&limit=1`;
      const result = await fetchJsonSafe(url, { method: 'GET' });
      const flight = result.json?.data?.[0];

      if (!result.ok || result.json?.error) {
        res.status(502).json({
          ok: false,
          error: result.json?.error?.message || `AviationStack HTTP ${result.status}`,
        });
        return;
      }

      if (!flight) {
        res.json({
          ok: true,
          found: false,
          flightIata,
          arrIata,
          mappedStatus: 'Scheduled',
          delayMinutes: 0,
        });
        return;
      }

      const rawStatus = String(flight.flight_status || '').toLowerCase();
      const delayMinutes = Number(flight.arrival?.delay || flight.departure?.delay || 0);
      const mappedStatus =
        rawStatus === 'landed'
          ? 'Landed'
          : delayMinutes > 15
          ? 'Delayed'
          : rawStatus === 'active'
          ? 'On Time'
          : 'Scheduled';

      res.json({
        ok: true,
        found: true,
        flightIata,
        arrIata,
        mappedStatus,
        delayMinutes,
        originAirport: flight.departure?.airport || null,
        scheduledArrival: flight.arrival?.scheduled || null,
        estimatedArrival: flight.arrival?.estimated || null,
      });
    } catch (err: any) {
      res.status(502).json({ ok: false, error: err?.message || 'Flight status lookup failed.' });
    }
  });

  // RRA EBM v2.1 VSDC Save Sales Tax Receipt Proxy
  app.post('/api/ebm/submit-sale', requireAuth, async (req, res) => {
    const { vars } = getEnvVarStatus(['RRA_VSDC_URL', 'RRA_TIN', 'RRA_BHF_ID', 'RRA_CMC_KEY']);
    const missing = vars.filter((v) => !v.isSet).map((v) => v.name);
    if (missing.length > 0) {
      res.status(503).json({
        ok: false,
        fallbackAllowed: true,
        missingEnvVars: missing,
        error: `RRA VSDC not configured on server (${missing.join(', ')}).`,
      });
      return;
    }

    const { paymentId, bookingId, customerName, customerTin, totalRwf, vatRatePct } = req.body || {};
    const vsdcBase = String(process.env.RRA_VSDC_URL || '').replace(/\/+$/, '');
    const invcNo = Number(String(paymentId || Date.now()).replace(/\D/g, '').slice(-6)) || 1001;

    const payload = buildRraEbmSaveSalesPayload({
      tin: String(process.env.RRA_TIN || ''),
      bhfId: String(process.env.RRA_BHF_ID || '00'),
      cmcKey: String(process.env.RRA_CMC_KEY || ''),
      invcNo,
      custTin: customerTin || undefined,
      custNm: customerName || 'KigaliFleet Guest',
      itemName: `Car Rental #${bookingId || 'TRIP'}`,
      totalRwf: Number(totalRwf || 0),
      vatRatePct: Number(vatRatePct || 18),
    });

    try {
      const result = await fetchJsonSafe(`${vsdcBase}/trnsSales/saveSales`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const ok = result.ok && (result.json?.resultCd === '000' || result.json?.resultCd === '00');
      const d = result.json?.data || {};
      res.status(ok ? 200 : 502).json({
        ok,
        receiptNumber: d.rcptNo ? `EBM-${d.rcptNo}` : null,
        sdcId: d.sdcId || null,
        rcptSign: d.rcptSign || null,
        intrlData: d.intrlData || null,
        message: result.json?.resultMsg || result.rawText.slice(0, 160),
      });
    } catch (err: any) {
      res.status(502).json({ ok: false, error: err?.message || 'RRA EBM saveSales failed.' });
    }
  });

  // Webhooks: Africa's Talking USSD (*134#) Callback
  app.post('/api/webhooks/ussd', (req, res) => {
    const { text = '', phoneNumber = '', sessionId = '' } = req.body || {};
    const parsed = parseUssdStepMenu(String(text));
    recordWebhookEvent(
      'AfricaTalking-USSD',
      `Session ${sessionId || 'local'} (${phoneNumber || 'driver'}) input="${text}" -> ${parsed.nextStage || 'MENU'}`
    );
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(parsed.responseText);
  });

  // Webhooks: MTN MoMo / Airtel Callback
  app.post('/api/webhooks/momo', (req, res) => {
    const referenceId = String(req.body?.externalId || req.body?.referenceId || req.headers['x-reference-id'] || '');
    const status = String(req.body?.status || 'SUCCESSFUL');
    if (referenceId) {
      inMemoryMomoTransactions.set(referenceId, {
        referenceId,
        status,
        amount: String(req.body?.amount || ''),
        currency: String(req.body?.currency || 'RWF'),
        updatedAt: new Date().toISOString(),
      });
    }
    recordWebhookEvent('MTN-MoMo', `Callback ref=${referenceId || 'n/a'} status=${status}`);
    res.json({ ok: true, received: true });
  });

  // Webhooks: Flutterwave v3 Verif-Hash Verified Callback
  app.post('/api/webhooks/flutterwave', (req, res) => {
    const configuredHash = (process.env.FLW_SECRET_HASH || '').trim();
    const signature = String(req.headers['verif-hash'] || '');
    if (configuredHash && signature !== configuredHash) {
      res.status(401).json({ ok: false, error: 'Invalid verif-hash webhook signature.' });
      return;
    }
    const txRef = String(req.body?.data?.tx_ref || 'unknown');
    const status = String(req.body?.data?.status || 'unknown');
    recordWebhookEvent('Flutterwave-v3', `tx_ref=${txRef} status=${status}`);
    res.json({ ok: true });
  });

  // Mount Vite Dev Middleware in Development or Dist Static Files in Production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KigaliFleet server listening on http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start KigaliFleet server:', err);
  process.exit(1);
});
