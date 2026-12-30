import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import {
  INTEGRATION_SPEC_REGISTRY,
  buildAfricasTalkingFormParams,
  buildFlutterwaveRwandaMomoPayload,
  buildMtnMomoRequestToPayPayload,
  buildRraEbmSaveSalesPayload,
  parseUssdStepMenu,
} from './src/utils/integrationSpecs.ts';
import {
  SlidingWindowRateLimiter,
  decodeFirestoreRestDocument,
  isAllowedCorsOrigin,
  isValidPositiveAmount,
  stripCrlf,
  timingSafeSecretEqual,
} from './src/utils/serverSecurity.ts';
import {
  injectSocialMetaIntoHtml,
  resolveSocialPreviewMeta,
} from './src/utils/socialPreview.ts';
import { INITIAL_COMPANY, INITIAL_VEHICLES } from './src/data/seedData.ts';

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
  apiKey?: string;
}

interface CallerProfile {
  uid: string;
  email: string;
  companyId: string | null;
  role: string;
  status: string;
  isSuperAdmin: boolean;
  cachedAt: number;
}

interface AuthedRequest extends Request {
  authUser?: DecodedIdToken;
  rawIdToken?: string;
  callerProfile?: CallerProfile;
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
  {
    referenceId: string;
    companyId?: string | null;
    bookingId?: string;
    status: string;
    amount: string;
    currency: string;
    updatedAt: string;
  }
>();

const recentWebhookEvents: { provider: string; receivedAt: string; summary: string }[] = [];

let adminDbUnavailableReason: string | null = null;

function getOptionalAdminDb() {
  if (process.env.ENABLE_ADMIN_FIRESTORE !== 'true') return null;
  if (!firebaseAdminApp || adminDbUnavailableReason) return null;
  try {
    return firebaseConfig.firestoreDatabaseId && firebaseConfig.firestoreDatabaseId !== '(default)'
      ? getAdminFirestore(firebaseAdminApp, firebaseConfig.firestoreDatabaseId)
      : getAdminFirestore(firebaseAdminApp);
  } catch (err: any) {
    adminDbUnavailableReason = err?.message || 'Admin Firestore unavailable';
    return null;
  }
}

async function verifyBookingOwnershipForCaller(
  req: AuthedRequest,
  bookingId: string
): Promise<{ allowed: boolean; status?: number; error?: string; companyId?: string | null }> {
  const profile = await resolveCallerProfile(req);
  if (profile?.isSuperAdmin) return { allowed: true, companyId: null };
  if (!req.rawIdToken || !bookingId || bookingId.startsWith('saas-')) {
    return { allowed: true, companyId: profile?.companyId || null };
  }
  const bookingDoc = await fetchFirestoreDocAsCaller('bookings', bookingId, req.rawIdToken);
  if (!bookingDoc) {
    return { allowed: true, companyId: profile?.companyId || null };
  }
  const bookingCompanyId = typeof bookingDoc.company_id === 'string' ? bookingDoc.company_id.trim() : '';
  if (profile?.companyId && bookingCompanyId && profile.companyId !== bookingCompanyId) {
    return {
      allowed: false,
      status: 403,
      error: 'Cross-company payment request blocked: booking belongs to another company.',
    };
  }
  return { allowed: true, companyId: bookingCompanyId || profile?.companyId || null };
}

async function persistPaymentWebhookToFirestore(params: {
  provider: 'MTN-MoMo' | 'Flutterwave-v3';
  reference: string;
  externalId?: string;
  providerStatus: string;
  amount?: number | string | null;
  currency?: string | null;
  rawPayload?: Record<string, unknown>;
}): Promise<{ persisted: boolean; alreadyProcessed?: boolean; updatedPayments?: number; updatedSaasPayments?: number; reason?: string }> {
  const adminDb = getOptionalAdminDb();
  if (!adminDb) {
    return {
      persisted: false,
      reason: adminDbUnavailableReason || 'ENABLE_ADMIN_FIRESTORE is not enabled (in-memory fallback active).',
    };
  }

  const normalizedRef = stripCrlf(String(params.reference || '')).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 100);
  if (!normalizedRef) {
    return { persisted: false, reason: 'Missing valid payment reference.' };
  }

  const upperStatus = String(params.providerStatus || '').trim().toUpperCase();
  const isSuccess = upperStatus === 'SUCCESSFUL' || upperStatus === 'SUCCESS' || upperStatus === 'COMPLETED';
  const isFailed = upperStatus === 'FAILED' || upperStatus === 'REJECTED' || upperStatus === 'TIMEOUT' || upperStatus === 'CANCELLED';
  const nextPaymentStatus = isSuccess ? 'Paid' : isFailed ? 'Failed' : 'Pending';
  const nowIso = new Date().toISOString();
  const webhookDocRef = adminDb.collection('payment_webhooks').doc(`${params.provider}_${normalizedRef}`);

  try {
    return await adminDb.runTransaction(async (tx) => {
      const existingHook = await tx.get(webhookDocRef);
      if (existingHook.exists && existingHook.data()?.provider_status === upperStatus && (isSuccess || isFailed)) {
        return { persisted: true, alreadyProcessed: true, updatedPayments: 0, updatedSaasPayments: 0 };
      }

      const [byProviderRefSnap, byMomoTxSnap, bySaasRefSnap] = await Promise.all([
        tx.get(adminDb.collection('payments').where('provider_ref', '==', normalizedRef).limit(5)),
        tx.get(adminDb.collection('payments').where('momo_tx_id', '==', normalizedRef).limit(5)),
        tx.get(adminDb.collection('saas_payments').where('transaction_ref', '==', normalizedRef).limit(5)),
      ]);

      const matchedPaymentDocs = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>();
      byProviderRefSnap.forEach((d) => matchedPaymentDocs.set(d.id, d));
      byMomoTxSnap.forEach((d) => matchedPaymentDocs.set(d.id, d));

      let updatedPayments = 0;
      const bookingIdsToUpdate = new Set<string>();
      matchedPaymentDocs.forEach((docSnap) => {
        const current = docSnap.data() || {};
        if (current.status === 'Refunded') return;
        tx.update(docSnap.ref, {
          status: nextPaymentStatus,
          momo_tx_id: current.momo_tx_id || normalizedRef,
          provider_ref: current.provider_ref || normalizedRef,
          verified_at: nowIso,
          provider_status: upperStatus,
        });
        updatedPayments += 1;
        if (isSuccess && typeof current.booking_id === 'string' && current.booking_id.trim()) {
          bookingIdsToUpdate.add(current.booking_id.trim());
        }
      });

      bookingIdsToUpdate.forEach((bkId) => {
        tx.update(adminDb.collection('bookings').doc(bkId), {
          payment_status: 'Paid',
          updated_at: nowIso,
        });
      });

      let updatedSaasPayments = 0;
      bySaasRefSnap.forEach((docSnap) => {
        const current = docSnap.data() || {};
        if (current.status === 'Refunded') return;
        tx.update(docSnap.ref, {
          status: isSuccess ? 'Paid' : isFailed ? 'Failed' : current.status || 'Pending',
          paid_at: isSuccess ? nowIso.slice(0, 10) : current.paid_at || '',
          provider_status: upperStatus,
        });
        updatedSaasPayments += 1;
      });

      tx.set(webhookDocRef, {
        provider: params.provider,
        reference: normalizedRef,
        external_id: params.externalId || null,
        provider_status: upperStatus,
        mapped_status: nextPaymentStatus,
        amount: params.amount ?? null,
        currency: params.currency || 'RWF',
        updated_payments: updatedPayments,
        updated_saas_payments: updatedSaasPayments,
        processed_at: nowIso,
      }, { merge: true });

      return {
        persisted: true,
        alreadyProcessed: false,
        updatedPayments,
        updatedSaasPayments,
      };
    });
  } catch (err: any) {
    const msg = String(err?.message || 'Firestore webhook persistence failed');
    if (msg.includes('PERMISSION_DENIED') || msg.includes('7 PERMISSION_DENIED')) {
      adminDbUnavailableReason = 'Grant roles/datastore.user to the server service account to persist webhooks to Firestore.';
    }
    return { persisted: false, reason: adminDbUnavailableReason || msg };
  }
}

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

const apiRateLimiter = new SlidingWindowRateLimiter();
const callerProfileCache = new Map<string, CallerProfile>();
const CALLER_CACHE_TTL_MS = 15_000;

function getClientIp(req: Request): string {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || req.ip || req.socket?.remoteAddress || 'unknown';
}

function checkRateLimit(
  req: Request,
  res: Response,
  bucket: string,
  maxRequests: number,
  windowMs: number,
  actorKey?: string
): boolean {
  const key = actorKey ? `${bucket}:${actorKey}` : `${bucket}:ip:${getClientIp(req)}`;
  const verdict = apiRateLimiter.check(key, maxRequests, windowMs);
  if (!verdict.allowed) {
    res.setHeader('Retry-After', String(verdict.retryAfterSeconds));
    res.status(429).json({
      ok: false,
      error: `Rate limit exceeded. Retry in ${verdict.retryAfterSeconds}s.`,
    });
    return false;
  }
  return true;
}

async function fetchFirestoreDocAsCaller(
  collectionPath: string,
  docId: string,
  rawIdToken: string
): Promise<Record<string, any> | null> {
  if (!firebaseConfig.projectId || !firebaseConfig.firestoreDatabaseId || !rawIdToken) {
    return null;
  }
  const safePath = `${encodeURIComponent(collectionPath)}/${encodeURIComponent(docId)}`;
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}/documents/${safePath}`;
  const res = await fetchJsonSafe(
    url,
    {
      method: 'GET',
      headers: { Authorization: `Bearer ${rawIdToken}` },
    },
    4000
  );
  if (!res.ok || !res.json?.fields) return null;
  return decodeFirestoreRestDocument(res.json.fields);
}

async function resolveCallerProfile(req: AuthedRequest): Promise<CallerProfile | null> {
  if (req.callerProfile) return req.callerProfile;
  const uid = req.authUser?.uid;
  if (!uid) return null;

  const email = String(req.authUser?.email || '').toLowerCase().trim();
  const isVerifiedMaster = Boolean(req.authUser?.email_verified && MASTER_OWNER_EMAILS.has(email));
  const hasAdminClaim = req.authUser?.role === 'superadmin';
  if (isVerifiedMaster || hasAdminClaim) {
    const profile: CallerProfile = {
      uid,
      email,
      companyId: null,
      role: 'superadmin',
      status: 'Active',
      isSuperAdmin: true,
      cachedAt: Date.now(),
    };
    req.callerProfile = profile;
    return profile;
  }

  const cached = callerProfileCache.get(uid);
  if (cached && Date.now() - cached.cachedAt < CALLER_CACHE_TTL_MS) {
    req.callerProfile = cached;
    return cached;
  }

  const userDoc = req.rawIdToken ? await fetchFirestoreDocAsCaller('users', uid, req.rawIdToken) : null;
  if (!userDoc) return null;

  const profile: CallerProfile = {
    uid,
    email,
    companyId: typeof userDoc.company_id === 'string' && userDoc.company_id.trim() ? userDoc.company_id.trim() : null,
    role: String(userDoc.role || ''),
    status: String(userDoc.status || 'Active'),
    isSuperAdmin: userDoc.role === 'superadmin',
    cachedAt: Date.now(),
  };
  callerProfileCache.set(uid, profile);
  if (callerProfileCache.size > 2000) callerProfileCache.clear();
  req.callerProfile = profile;
  return profile;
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
    req.rawIdToken = token;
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

function requireActiveSignedInUser() {
  return async (req: AuthedRequest, res: Response, next: NextFunction) => {
    const profile = await resolveCallerProfile(req);
    if (profile && (profile.status === 'Suspended' || profile.status === 'Deactivated')) {
      res.status(403).json({ ok: false, error: 'Account is suspended or deactivated.' });
      return;
    }
    const requestedCompanyId =
      typeof req.body?.companyId === 'string' && req.body.companyId.trim()
        ? req.body.companyId.trim()
        : null;
    if (
      profile &&
      !profile.isSuperAdmin &&
      requestedCompanyId &&
      profile.companyId &&
      profile.companyId !== requestedCompanyId
    ) {
      res.status(403).json({ ok: false, error: 'Cross-tenant access denied.' });
      return;
    }
    next();
  };
}

function requireStaffRole(allowedRoles: string[]) {
  return async (req: AuthedRequest, res: Response, next: NextFunction) => {
    const profile = await resolveCallerProfile(req);
    if (!profile) {
      res.status(403).json({
        ok: false,
        error: 'Verified company staff profile required to access this endpoint.',
      });
      return;
    }
    if (profile.status === 'Suspended' || profile.status === 'Deactivated') {
      res.status(403).json({ ok: false, error: 'Account is suspended or deactivated.' });
      return;
    }
    if (!profile.isSuperAdmin && !allowedRoles.includes(profile.role)) {
      res.status(403).json({
        ok: false,
        error: `Role "${profile.role || 'unknown'}" is not authorized for this action.`,
      });
      return;
    }
    const requestedCompanyId =
      typeof req.body?.companyId === 'string' && req.body.companyId.trim()
        ? req.body.companyId.trim()
        : null;
    if (!profile.isSuperAdmin && requestedCompanyId && profile.companyId !== requestedCompanyId) {
      res.status(403).json({ ok: false, error: 'Cross-tenant access denied.' });
      return;
    }
    next();
  };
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
  app.set('trust proxy', true);
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Scoped CORS & Baseline API Rate Limiting (skip origin block on server-to-server webhooks)
  app.use('/api', (req, res, next) => {
    const isWebhook = req.path.startsWith('/webhooks/');
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    if (!isWebhook && origin) {
      const requestHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
      const allowed = isAllowedCorsOrigin({
        origin,
        requestHost,
        appUrl: process.env.APP_URL,
        allowedOriginsEnv: process.env.ALLOWED_CORS_ORIGINS,
        isProduction: process.env.NODE_ENV === 'production',
      });
      if (!allowed) {
        res.status(403).json({ ok: false, error: 'Origin not allowed by CORS policy.' });
        return;
      }
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }

    if (!checkRateLimit(req, res, isWebhook ? 'webhook' : 'api-global', isWebhook ? 300 : 180, 60_000)) {
      return;
    }
    next();
  });

  // Public Health Endpoint
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'modokalinka-api-gateway',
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

      if (integrationId === 'int-email-engine') {
        const apiKey = String(process.env.EMAIL_PROVIDER_API_KEY || '').trim();
        const providerUrl = String(process.env.EMAIL_PROVIDER_URL || 'https://api.resend.com/emails').trim();
        const fromAddr = String(process.env.EMAIL_FROM_ADDRESS || 'notifications@modokalinka.rw').trim();
        if (!apiKey) {
          res.json({
            ok: false,
            status: 'Disconnected',
            latencyMs: 0,
            missingEnvVars: ['EMAIL_PROVIDER_API_KEY'],
            endpointTested: providerUrl,
            message: 'Set EMAIL_PROVIDER_API_KEY to activate live Resend/SMTP delivery.',
          });
          return;
        }
        const checkUrl = providerUrl.includes('resend.com')
          ? 'https://api.resend.com/domains'
          : providerUrl;
        const result = await fetchJsonSafe(checkUrl, {
          method: 'GET',
          headers: { Authorization: `Bearer ${apiKey}` },
        });
        res.json({
          ok: result.ok,
          status: result.ok ? 'Connected' : 'Degraded',
          latencyMs: result.latencyMs,
          httpStatus: result.status,
          endpointTested: checkUrl,
          missingEnvVars: [],
          message: result.ok
            ? `Email gateway verified (From: ${fromAddr}, ${result.latencyMs}ms).`
            : `Email gateway returned HTTP ${result.status}: ${result.rawText.slice(0, 120)}`,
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
  app.post(
    '/api/sms/send',
    requireAuth,
    requireStaffRole([
      'owner',
      'general_manager',
      'operations_manager',
      'manager',
      'branch_manager',
      'dispatcher',
    ]),
    async (req: AuthedRequest, res) => {
      if (!checkRateLimit(req, res, 'sms', 60, 60_000, `uid:${req.authUser?.uid || 'anon'}`)) return;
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
  app.post(
    '/api/payments/momo/request-to-pay',
    requireAuth,
    requireActiveSignedInUser(),
    async (req: AuthedRequest, res) => {
    if (!checkRateLimit(req, res, 'payments', 30, 60_000, `uid:${req.authUser?.uid || 'anon'}`)) return;
    const { amountRwf, phone, bookingId, currency, targetEnvironment, environment, payerMessage } = req.body || {};
    const validAmount = isValidPositiveAmount(amountRwf);
    if (!validAmount || !phone || !bookingId) {
      res.status(400).json({ ok: false, error: 'Valid positive amountRwf, phone, and bookingId are required.' });
      return;
    }

    const ownership = await verifyBookingOwnershipForCaller(req, String(bookingId));
    if (!ownership.allowed) {
      res.status(ownership.status || 403).json({ ok: false, error: ownership.error });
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
        payerMessage: payerMessage || `ModokaLinka booking #${bookingId}`,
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
        companyId: ownership.companyId || null,
        bookingId: String(bookingId),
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
  app.get(
    '/api/payments/momo/status/:referenceId',
    requireAuth,
    requireActiveSignedInUser(),
    async (req: AuthedRequest, res) => {
    const referenceId = String(req.params.referenceId || '').trim();
    if (!referenceId) {
      res.status(400).json({ ok: false, error: 'Missing referenceId.' });
      return;
    }

    const cached = inMemoryMomoTransactions.get(referenceId);
    const profile = await resolveCallerProfile(req);
    if (cached?.companyId && profile?.companyId && !profile.isSuperAdmin && cached.companyId !== profile.companyId) {
      res.status(403).json({ ok: false, error: 'Cross-company payment status lookup blocked.' });
      return;
    }

    const { envConfigured } = getEnvVarStatus([
      'MTN_MOMO_SUBSCRIPTION_KEY',
      'MTN_MOMO_API_USER',
      'MTN_MOMO_API_KEY',
    ]);
    if (!envConfigured) {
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
  app.post(
    '/api/payments/flutterwave/rwanda-momo',
    requireAuth,
    requireActiveSignedInUser(),
    async (req: AuthedRequest, res) => {
    if (!checkRateLimit(req, res, 'payments', 30, 60_000, `uid:${req.authUser?.uid || 'anon'}`)) return;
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

    const { txRef, bookingId, amountRwf, email, phone, fullname, network, currency } = req.body || {};
    const validAmount = isValidPositiveAmount(amountRwf);
    if (!validAmount || !phone) {
      res.status(400).json({ ok: false, error: 'Valid positive amountRwf and phone are required.' });
      return;
    }
    if (bookingId) {
      const ownership = await verifyBookingOwnershipForCaller(req, String(bookingId));
      if (!ownership.allowed) {
        res.status(ownership.status || 403).json({ ok: false, error: ownership.error });
        return;
      }
    }
    const resolvedTxRef = txRef || `KGF-FLW-${crypto.randomUUID().slice(0, 8)}`;
    const payload = buildFlutterwaveRwandaMomoPayload({
      txRef: resolvedTxRef,
      amountRwf: validAmount,
      currency: currency || 'RWF',
      email: email || 'guest@modokalinka.rw',
      phoneNumber: phone || '',
      fullname: fullname || 'ModokaLinka Guest',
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

  // Flutterwave v3 Transaction Verification by tx_ref
  app.get(
    '/api/payments/flutterwave/status/:txRef',
    requireAuth,
    requireActiveSignedInUser(),
    async (req: AuthedRequest, res) => {
      if (!checkRateLimit(req, res, 'payments-status', 60, 60_000, `uid:${req.authUser?.uid || 'anon'}`)) return;
      const txRef = stripCrlf(String(req.params.txRef || ''));
      if (!txRef || !/^[A-Za-z0-9_-]{3,80}$/.test(txRef)) {
        res.status(400).json({ ok: false, error: 'Valid txRef parameter is required.' });
        return;
      }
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
      try {
        const verifyUrl = `https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(txRef)}`;
        const result = await fetchJsonSafe(verifyUrl, {
          headers: { Authorization: `Bearer ${secretKey}` },
        });
        const status = String(result.json?.data?.status || 'pending').toLowerCase();
        res.status(result.ok ? 200 : 502).json({
          ok: result.ok,
          txRef,
          status: status === 'successful' ? 'SUCCESSFUL' : status.toUpperCase(),
          amount: result.json?.data?.amount || null,
          currency: result.json?.data?.currency || null,
          flwRef: result.json?.data?.flw_ref || null,
          message: result.json?.message || null,
        });
      } catch (err: any) {
        res.status(502).json({ ok: false, error: err?.message || 'Flutterwave verification failed.' });
      }
    }
  );

  interface StorefrontTrackingRecord {
    id: string;
    booking_ref?: string;
    company_id: string;
    client_name: string;
    phone_digits: string;
    start_date: string;
    end_date: string;
    destination: string;
    status: string;
    dispatch_status: string;
    payment_status: string;
    payment_method: string;
    total_rwf: number;
    updated_at: string;
  }

  const storefrontTrackingIndex = new Map<string, StorefrontTrackingRecord>();
  const ALLOWED_TRACK_STATUSES = new Set([
    'Confirmed',
    'Pending Dispatch',
    'In Progress',
    'Completed',
    'Cancelled',
  ]);

  function normalizePhoneDigits(raw: string): string {
    return String(raw || '').replace(/\D+/g, '');
  }

  function maskPhoneForGuest(digits: string): string {
    if (digits.length <= 4) return '***';
    return `***${digits.slice(-4)}`;
  }

  // Register sanitized storefront receipt for guest status tracking (no PII beyond first/display name & last 4 digits)
  app.post('/api/storefront/track-booking/index', (req, res) => {
    if (!checkRateLimit(req, res, 'storefront-track-index', 20, 60_000)) return;
    const rawId = stripCrlf(String(req.body?.id || '')).trim();
    const rawBookingRef = stripCrlf(String(req.body?.booking_ref || '')).trim();
    const companyId = stripCrlf(String(req.body?.companyId || req.body?.company_id || '')).trim();
    const phoneDigits = normalizePhoneDigits(String(req.body?.client_phone || ''));
    const clientName = stripCrlf(String(req.body?.client_name || 'Guest')).trim().slice(0, 100) || 'Guest';
    const startDate = stripCrlf(String(req.body?.start_date || '')).trim().slice(0, 20);
    const endDate = stripCrlf(String(req.body?.end_date || '')).trim().slice(0, 20);
    const destination = stripCrlf(String(req.body?.destination || '')).trim().slice(0, 140);
    const status = stripCrlf(String(req.body?.status || 'Confirmed')).trim();
    const dispatchStatus = stripCrlf(String(req.body?.dispatch_status || 'Unassigned')).trim().slice(0, 40);
    const paymentStatus = stripCrlf(String(req.body?.payment_status || 'Pending Payment')).trim().slice(0, 40);
    const paymentMethod = stripCrlf(String(req.body?.payment_method || 'MTN Mobile Money')).trim().slice(0, 40);
    const totalRwf = Math.max(0, Number(req.body?.total_rwf || 0));

    if (!rawId || !/^[A-Za-z0-9_-]{3,80}$/.test(rawId) || phoneDigits.length < 6) {
      res.status(400).json({ ok: false, error: 'Valid booking id and phone number are required.' });
      return;
    }

    const existing = storefrontTrackingIndex.get(rawId.toLowerCase());
    if (existing && existing.phone_digits !== phoneDigits) {
      res.status(409).json({ ok: false, error: 'Booking reference already registered.' });
      return;
    }

    if (storefrontTrackingIndex.size >= 5000) {
      const oldestKey = storefrontTrackingIndex.keys().next().value;
      if (oldestKey) storefrontTrackingIndex.delete(oldestKey);
    }

    const record: StorefrontTrackingRecord = {
      id: rawId,
      booking_ref: rawBookingRef && /^[A-Za-z0-9_-]{3,80}$/.test(rawBookingRef) ? rawBookingRef : undefined,
      company_id: companyId,
      client_name: clientName,
      phone_digits: phoneDigits,
      start_date: startDate,
      end_date: endDate,
      destination,
      status: ALLOWED_TRACK_STATUSES.has(status) ? status : 'Confirmed',
      dispatch_status: dispatchStatus,
      payment_status: paymentStatus,
      payment_method: paymentMethod,
      total_rwf: Number.isFinite(totalRwf) ? totalRwf : 0,
      updated_at: new Date().toISOString(),
    };
    storefrontTrackingIndex.set(rawId.toLowerCase(), record);
    if (record.booking_ref) {
      storefrontTrackingIndex.set(record.booking_ref.toLowerCase(), record);
    }
    res.json({ ok: true });
  });

  // Storefront Safe Booking Status Lookup (Scoped + Rate-Limited)
  app.get('/api/storefront/track-booking', async (req, res) => {
    if (!checkRateLimit(req, res, 'storefront-track', 30, 60_000)) return;
    const rawRef = stripCrlf(String(req.query.ref || '')).trim();
    const rawPhone = stripCrlf(String(req.query.phone || '')).replace(/\s+/g, '');
    const rawPhoneDigits = normalizePhoneDigits(rawPhone);
    const companyId = stripCrlf(String(req.query.companyId || '')).trim();

    if (!rawRef || !/^[A-Za-z0-9_-]{3,80}$/.test(rawRef)) {
      res.status(400).json({ ok: false, error: 'Valid booking reference is required.' });
      return;
    }

    const authHeader = req.headers.authorization || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (bearer && firebaseConfig.projectId && firebaseConfig.firestoreDatabaseId) {
      try {
        const docData = await fetchFirestoreDocAsCaller('bookings', rawRef, bearer);
        if (docData) {
          if (companyId && docData.company_id && docData.company_id !== companyId) {
            res.status(404).json({ ok: false, error: 'Booking not found.' });
            return;
          }
          const docPhone = String(docData.client_phone || '').replace(/\s+/g, '');
          if (rawPhone && !docPhone.includes(rawPhone)) {
            res.status(404).json({ ok: false, error: 'Booking not found.' });
            return;
          }
          res.json({
            ok: true,
            booking: {
              id: rawRef,
              booking_ref: docData.booking_ref || rawRef,
              client_name: docData.client_name || 'Guest',
              client_phone: docData.client_phone || '',
              start_date: docData.start_date || '',
              end_date: docData.end_date || '',
              destination: docData.destination || '',
              status: docData.status || 'Confirmed',
              dispatch_status: docData.dispatch_status || 'Unassigned',
              payment_status: docData.payment_status || 'Pending Payment',
              payment_method: docData.payment_method || 'MTN Mobile Money',
              total_rwf: Number(docData.total_rwf || 0),
            },
          });
          return;
        }
      } catch {
        // Fall through to phone-verified storefront cache
      }
    }

    // Unauthenticated guest lookup strictly requires at least 6 phone digits for verification
    if (rawPhoneDigits.length < 6) {
      res.status(404).json({ ok: false, error: 'Booking not found.' });
      return;
    }

    const cached = storefrontTrackingIndex.get(rawRef.toLowerCase());
    if (!cached) {
      res.status(404).json({ ok: false, error: 'Booking not found.' });
      return;
    }
    if (companyId && cached.company_id && cached.company_id !== companyId) {
      res.status(404).json({ ok: false, error: 'Booking not found.' });
      return;
    }
    const phoneMatch =
      cached.phone_digits === rawPhoneDigits ||
      cached.phone_digits.endsWith(rawPhoneDigits.slice(-8)) ||
      rawPhoneDigits.endsWith(cached.phone_digits.slice(-8));
    if (!phoneMatch) {
      res.status(404).json({ ok: false, error: 'Booking not found.' });
      return;
    }

    res.json({
      ok: true,
      booking: {
        id: cached.id,
        booking_ref: cached.booking_ref || cached.id,
        client_name: cached.client_name,
        client_phone: maskPhoneForGuest(cached.phone_digits),
        start_date: cached.start_date,
        end_date: cached.end_date,
        destination: cached.destination,
        status: cached.status,
        dispatch_status: cached.dispatch_status,
        payment_status: cached.payment_status,
        payment_method: cached.payment_method,
        total_rwf: cached.total_rwf,
      },
    });
  });

  // AviationStack Flight Arrival Status (KGL)
  app.get(
    '/api/flights/status',
    requireAuth,
    requireActiveSignedInUser(),
    async (req, res) => {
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
  app.post(
    '/api/ebm/submit-sale',
    requireAuth,
    requireStaffRole([
      'owner',
      'general_manager',
      'finance_manager',
      'manager',
      'accountant',
    ]),
    async (req: AuthedRequest, res) => {
      if (!checkRateLimit(req, res, 'ebm', 30, 60_000, `uid:${req.authUser?.uid || 'anon'}`)) return;
      const { paymentId, bookingId, customerName, customerTin, totalRwf, vatRatePct } = req.body || {};
      const validTotal = isValidPositiveAmount(totalRwf);
      if (!validTotal || !bookingId) {
        res.status(400).json({ ok: false, error: 'Valid positive totalRwf and bookingId are required.' });
        return;
      }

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

      const vsdcBase = String(process.env.RRA_VSDC_URL || '').replace(/\/+$/, '');
      const invcNo = Number(String(paymentId || Date.now()).replace(/\D/g, '').slice(-6)) || 1001;

      const payload = buildRraEbmSaveSalesPayload({
        tin: String(process.env.RRA_TIN || ''),
        bhfId: String(process.env.RRA_BHF_ID || '00'),
        cmcKey: String(process.env.RRA_CMC_KEY || ''),
        invcNo,
        custTin: customerTin || undefined,
        custNm: customerName || 'ModokaLinka Guest',
        itemName: `Car Rental #${bookingId || 'TRIP'}`,
        totalRwf: validTotal,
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

  // Centralized ModokaLinka Email Engine Proxy (Resend-compatible HTTP relay)
  async function handleEmailDispatch(req: AuthedRequest, res: Response, isTest = false) {
    if (!checkRateLimit(req, res, 'email', 60, 60_000, `uid:${req.authUser?.uid || 'anon'}`)) return;

    const {
      to,
      subject,
      html,
      text,
      senderDisplay,
      replyTo,
      verifiedDomainSender,
    } = req.body || {};

    const recipient = stripCrlf(String(to || ''));
    if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
      res.status(400).json({ ok: false, error: 'Valid recipient email address is required.' });
      return;
    }

    const safeSubject = stripCrlf(String(subject || (isTest ? 'ModokaLinka Test Notification' : '')));
    if (!safeSubject || (!html && !text)) {
      res.status(400).json({ ok: false, error: 'Subject and email body (html or text) are required.' });
      return;
    }

    // Anti-spoofing & quota enforcement against company_settings and verified server domains
    const centralSender = String(process.env.EMAIL_FROM_ADDRESS || 'notifications@modokalinka.rw').trim();
    const verifiedServerDomains = new Set(
      String(process.env.VERIFIED_SENDER_DOMAINS || 'modokalinka.rw')
        .split(',')
        .map((d) => d.trim().toLowerCase())
        .filter(Boolean)
    );

    const profile = req.callerProfile;
    let chosenSender = centralSender;

    if (profile?.companyId && req.rawIdToken) {
      const settingsDoc = await fetchFirestoreDocAsCaller('company_settings', profile.companyId, req.rawIdToken);
      const emailCfg = settingsDoc?.company_email_config;
      if (
        !isTest &&
        emailCfg &&
        typeof emailCfg.monthly_email_limit === 'number' &&
        emailCfg.monthly_email_limit > 0 &&
        Number(emailCfg.monthly_emails_sent || 0) >= emailCfg.monthly_email_limit
      ) {
        res.status(429).json({
          ok: false,
          status: 'Queued',
          error: 'Monthly company email quota reached. Upgrade plan or wait for monthly reset.',
        });
        return;
      }

      if (
        typeof verifiedDomainSender === 'string' &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(verifiedDomainSender.trim())
      ) {
        const candidateSender = stripCrlf(verifiedDomainSender).toLowerCase();
        const candidateDomain = candidateSender.split('@')[1] || '';
        const companyDomainVerified =
          emailCfg?.domain_verification_status === 'Verified' &&
          typeof emailCfg?.verified_sender_address === 'string' &&
          emailCfg.verified_sender_address.trim().toLowerCase() === candidateSender &&
          verifiedServerDomains.has(candidateDomain);
        if (companyDomainVerified || (profile.isSuperAdmin && verifiedServerDomains.has(candidateDomain))) {
          chosenSender = candidateSender;
        }
      }
    } else if (
      profile?.isSuperAdmin &&
      typeof verifiedDomainSender === 'string' &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(verifiedDomainSender.trim())
    ) {
      const candidateSender = stripCrlf(verifiedDomainSender).toLowerCase();
      const candidateDomain = candidateSender.split('@')[1] || '';
      if (verifiedServerDomains.has(candidateDomain)) {
        chosenSender = candidateSender;
      }
    }

    const cleanDisplay = stripCrlf(String(senderDisplay || 'ModokaLinka Dispatch'))
      .replace(/[<>"]/g, '')
      .slice(0, 80);
    const fromHeader = `${cleanDisplay} <${chosenSender}>`;
    const cleanReplyTo =
      typeof replyTo === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(stripCrlf(replyTo))
        ? stripCrlf(replyTo)
        : undefined;

    // Strip any accidental secret/PIN leaks before outbound relay
    const scrub = (val: string) =>
      val
        .replace(/\b(pin|passcode|otp|password|secret|token|cvv|cvc)\s*[:=]\s*[^\s,;]+/gi, '$1: [REDACTED]')
        .replace(/\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]');

    const apiKey = String(process.env.EMAIL_PROVIDER_API_KEY || '').trim();
    const providerUrl = String(process.env.EMAIL_PROVIDER_URL || 'https://api.resend.com/emails').trim();

    if (!apiKey || apiKey.startsWith('MY_')) {
      res.status(503).json({
        ok: false,
        fallbackAllowed: true,
        missingEnvVars: ['EMAIL_PROVIDER_API_KEY'],
        senderUsed: chosenSender,
        error: 'EMAIL_PROVIDER_API_KEY not configured on server; queued in local delivery log.',
      });
      return;
    }

    try {
      const result = await fetchJsonSafe(providerUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromHeader,
          to: [recipient],
          ...(cleanReplyTo ? { reply_to: cleanReplyTo } : {}),
          subject: scrub(safeSubject).slice(0, 200),
          ...(html ? { html: scrub(String(html)) } : {}),
          ...(text ? { text: scrub(String(text)) } : {}),
        }),
      });

      recordWebhookEvent(
        'EmailEngine',
        `${isTest ? 'TEST ' : ''}to=${recipient} status=${result.ok ? 'Sent' : `HTTP ${result.status}`}`
      );

      res.status(result.ok ? 200 : 502).json({
        ok: result.ok,
        provider: 'Resend API',
        providerMessageId: result.json?.id || null,
        senderUsed: chosenSender,
        status: result.ok ? 'Sent' : 'Failed',
        error: result.ok ? undefined : result.json?.message || result.rawText.slice(0, 160),
      });
    } catch (err: any) {
      res.status(502).json({
        ok: false,
        status: 'Failed',
        error: err?.message || 'Outbound email relay failed.',
      });
    }
  }

  const emailDispatchRoles = [
    'owner',
    'general_manager',
    'operations_manager',
    'finance_manager',
    'manager',
    'branch_manager',
    'fleet_manager',
    'dispatcher',
    'accountant',
    'receptionist',
    'driver',
  ];
  const emailAdminRoles = [
    'owner',
    'general_manager',
    'operations_manager',
    'finance_manager',
    'manager',
    'branch_manager',
    'dispatcher',
    'accountant',
    'receptionist',
  ];

  app.post('/api/email/send', requireAuth, requireStaffRole(emailDispatchRoles), (req, res) => {
    void handleEmailDispatch(req as AuthedRequest, res, false);
  });

  app.post('/api/email/test', requireAuth, requireStaffRole(emailAdminRoles), (req, res) => {
    void handleEmailDispatch(req as AuthedRequest, res, true);
  });

  const requireSignedWebhooksInProd =
    process.env.NODE_ENV === 'production' && process.env.ALLOW_UNSIGNED_WEBHOOKS !== 'true';

  // Webhooks: Africa's Talking USSD (*134#) Callback
  app.post('/api/webhooks/ussd', (req, res) => {
    const expectedSecret = String(process.env.AT_WEBHOOK_SECRET || '').trim();
    const providedSecret = String(req.headers['x-at-webhook-secret'] || req.query.secret || '').trim();
    if (expectedSecret) {
      if (!timingSafeSecretEqual(providedSecret, expectedSecret)) {
        res.status(401).json({ ok: false, error: 'Invalid USSD webhook signature.' });
        return;
      }
    } else if (requireSignedWebhooksInProd) {
      res.status(503).json({ ok: false, error: 'AT_WEBHOOK_SECRET must be configured in production.' });
      return;
    }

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
  app.post('/api/webhooks/momo', async (req, res) => {
    const expectedSecret = String(process.env.MTN_MOMO_WEBHOOK_SECRET || '').trim();
    const providedSecret = String(req.headers['x-momo-webhook-secret'] || req.query.secret || '').trim();
    if (expectedSecret) {
      if (!timingSafeSecretEqual(providedSecret, expectedSecret)) {
        res.status(401).json({ ok: false, error: 'Invalid MoMo webhook signature.' });
        return;
      }
    } else if (requireSignedWebhooksInProd) {
      res.status(503).json({ ok: false, error: 'MTN_MOMO_WEBHOOK_SECRET must be configured in production.' });
      return;
    }

    const referenceId = String(req.body?.externalId || req.body?.referenceId || req.headers['x-reference-id'] || '').trim();
    const status = String(req.body?.status || 'PENDING').trim().toUpperCase();
    const amount = req.body?.amount ?? '';
    const currency = String(req.body?.currency || 'RWF');
    if (referenceId) {
      inMemoryMomoTransactions.set(referenceId, {
        referenceId,
        status,
        amount: String(amount),
        currency,
        updatedAt: new Date().toISOString(),
      });
    }
    const persistResult = await persistPaymentWebhookToFirestore({
      provider: 'MTN-MoMo',
      reference: referenceId,
      externalId: req.body?.externalId ? String(req.body.externalId) : undefined,
      providerStatus: status,
      amount: amount ? String(amount) : null,
      currency,
    });
    recordWebhookEvent(
      'MTN-MoMo',
      `Callback ref=${referenceId || 'n/a'} status=${status} persisted=${persistResult.persisted}`
    );
    res.json({
      ok: true,
      received: true,
      persistedToFirestore: persistResult.persisted,
      alreadyProcessed: Boolean(persistResult.alreadyProcessed),
      updatedPayments: persistResult.updatedPayments || 0,
      updatedSaasPayments: persistResult.updatedSaasPayments || 0,
      ...(persistResult.reason ? { persistenceNote: persistResult.reason } : {}),
    });
  });

  // Webhooks: Flutterwave v3 Verif-Hash Verified Callback
  app.post('/api/webhooks/flutterwave', async (req, res) => {
    const configuredHash = (process.env.FLW_SECRET_HASH || '').trim();
    const signature = String(req.headers['verif-hash'] || '').trim();
    if (configuredHash) {
      if (!timingSafeSecretEqual(signature, configuredHash)) {
        res.status(401).json({ ok: false, error: 'Invalid verif-hash webhook signature.' });
        return;
      }
    } else if (requireSignedWebhooksInProd) {
      res.status(503).json({ ok: false, error: 'FLW_SECRET_HASH must be configured in production.' });
      return;
    }
    const txRef = String(req.body?.data?.tx_ref || '').trim();
    const status = String(req.body?.data?.status || 'pending').trim().toUpperCase();
    const amount = req.body?.data?.amount ?? null;
    const currency = String(req.body?.data?.currency || 'RWF');
    const persistResult = await persistPaymentWebhookToFirestore({
      provider: 'Flutterwave-v3',
      reference: txRef,
      providerStatus: status,
      amount,
      currency,
    });
    recordWebhookEvent(
      'Flutterwave-v3',
      `tx_ref=${txRef || 'unknown'} status=${status} persisted=${persistResult.persisted}`
    );
    res.json({
      ok: true,
      received: true,
      persistedToFirestore: persistResult.persisted,
      alreadyProcessed: Boolean(persistResult.alreadyProcessed),
      updatedPayments: persistResult.updatedPayments || 0,
      updatedSaasPayments: persistResult.updatedSaasPayments || 0,
      ...(persistResult.reason ? { persistenceNote: persistResult.reason } : {}),
    });
  });

  // Helper to resolve dynamic OpenGraph preview metadata for shared storefront/car links
  async function buildDynamicShareHtml(rawHtml: string, req: Request): Promise<string> {
    const tab = String(req.query.tab || '').trim();
    const companyParam = String(req.query.company || '').trim();
    const carParam = String(req.query.car || '').trim();
    const categoryParam = String(req.query.category || '').trim();
    if (tab !== 'storefront' && !companyParam && !carParam) {
      return rawHtml;
    }

    const host = req.get('x-forwarded-host') || req.get('host') || `localhost:${PORT}`;
    const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
    const origin = process.env.APP_URL || `${proto}://${host}`;

    let companyName: string | undefined;
    let companyCity: string | undefined;
    let matchedVehicle: {
      model_name?: string;
      year?: number;
      daily_rate_rwf?: number;
      seating_capacity?: number;
      transmission?: string;
      fuel_type?: string;
      location?: string;
      plate_number?: string;
      image_url?: string;
    } | null = null;

    const isShowcase =
      !companyParam ||
      companyParam === INITIAL_COMPANY.id ||
      companyParam === INITIAL_COMPANY.slug ||
      companyParam === 'kigali-safari-express';

    if (isShowcase) {
      companyName = INITIAL_COMPANY.name;
      companyCity = INITIAL_COMPANY.city;
      if (carParam) {
        const found = INITIAL_VEHICLES.find((v) => v.id === carParam || v.plate_number === carParam);
        if (found) matchedVehicle = found;
      }
    } else if (firebaseConfig.projectId && firebaseConfig.firestoreDatabaseId && firebaseConfig.apiKey) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2200);
      try {
        const dbBase = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
          firebaseConfig.projectId
        )}/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}/documents`;
        const compRes = await fetch(
          `${dbBase}/companies/${encodeURIComponent(companyParam)}?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
          { signal: controller.signal }
        );
        if (compRes.ok) {
          const json = (await compRes.json()) as { fields?: Record<string, unknown> };
          if (json.fields) {
            const docData = decodeFirestoreRestDocument(json.fields as never) as Record<string, unknown>;
            if (typeof docData.name === 'string') companyName = docData.name;
            if (typeof docData.city === 'string') companyCity = docData.city;
          }
        }
        if (carParam) {
          const carRes = await fetch(
            `${dbBase}/vehicles/${encodeURIComponent(carParam)}?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
            { signal: controller.signal }
          );
          if (carRes.ok) {
            const json = (await carRes.json()) as { fields?: Record<string, unknown> };
            if (json.fields) {
              const carData = decodeFirestoreRestDocument(json.fields as never) as Record<string, unknown>;
              matchedVehicle = {
                model_name: typeof carData.model_name === 'string' ? carData.model_name : undefined,
                year: typeof carData.year === 'number' ? carData.year : undefined,
                daily_rate_rwf: typeof carData.daily_rate_rwf === 'number' ? carData.daily_rate_rwf : undefined,
                seating_capacity: typeof carData.seating_capacity === 'number' ? carData.seating_capacity : undefined,
                transmission: typeof carData.transmission === 'string' ? carData.transmission : undefined,
                fuel_type: typeof carData.fuel_type === 'string' ? carData.fuel_type : undefined,
                location: typeof carData.location === 'string' ? carData.location : undefined,
                plate_number: typeof carData.plate_number === 'string' ? carData.plate_number : undefined,
                image_url: typeof carData.image_url === 'string' ? carData.image_url : undefined,
              };
            }
          }
        }
      } catch {
        // Fallback smoothly to branded default metadata on timeout or restricted rule
      } finally {
        clearTimeout(timeout);
      }
    }

    const meta = resolveSocialPreviewMeta({
      origin,
      requestUrl: req.originalUrl || '/',
      companyName,
      companyCity,
      category: categoryParam || undefined,
      vehicle: matchedVehicle,
    });
    return injectSocialMetaIntoHtml(rawHtml, meta);
  }

  // Mount Vite Dev Middleware in Development or Dist Static Files in Production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    app.get('/', async (req, res, next) => {
      try {
        if (req.query.tab === 'storefront' || req.query.company || req.query.car) {
          const templatePath = path.join(process.cwd(), 'index.html');
          const rawTemplate = fs.readFileSync(templatePath, 'utf8');
          const transformed = await vite.transformIndexHtml(req.originalUrl, rawTemplate);
          const withMeta = await buildDynamicShareHtml(transformed, req);
          res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(withMeta);
          return;
        }
        next();
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.join(process.cwd(), 'dist');
    const indexPath = path.join(distDir, 'index.html');
    app.use(express.static(distDir, { index: false }));
    app.get('*', async (req, res) => {
      try {
        const rawHtml = fs.readFileSync(indexPath, 'utf8');
        const withMeta = await buildDynamicShareHtml(rawHtml, req);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(withMeta);
      } catch {
        res.sendFile(indexPath);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ModokaLinka server listening on http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start ModokaLinka server:', err);
  process.exit(1);
});
