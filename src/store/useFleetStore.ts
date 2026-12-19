import { useState, useEffect, useRef, useMemo } from 'react';
import {
  Vehicle,
  Driver,
  Booking,
  ActivityLog,
  SubscriptionTier,
  BookingStatus,
  VehicleStatus,
  DriverStatus,
  User,
  Company,
  CompanyStatus,
  UserRole,
  Customer,
  PaymentRecord,
  PaymentRecordStatus,
  PaymentStatus,
  PaymentMethod,
  MaintenanceRecord,
  CompanySettings,
  VehicleHandoverInspection,
  ExpenseRecord,
  ExpenseStatus,
  OperationalTask,
  TaskStatus,
  PlatformAdmin,
  PlatformPlan,
  CompanySubscription,
  SaasPaymentRecord,
  SaasPaymentStatus,
  PlatformAuditLog,
  SupportTicket,
  SupportTicketStatus,
  NotificationTemplate,
  NotificationDeliveryLog,
  PlatformIntegration,
  ServerIntegrationEnvStatus,
  BackgroundJob,
  SystemErrorLog,
  SecurityIncident,
  PlatformContentItem,
  PlatformSettings,
  SuperAdminSubRole,
  StaffInvite,
  VehicleLock,
  Branch,
  DispatchAssignment,
  DispatchEventRecord,
  DriverInAppNotification,
  CompanyEmailTemplate,
  CompanyNotificationRule,
  EmailDeliveryRecord,
  CanonicalDispatchStatus,
  DriverShiftStatus,
  NotificationEventKey,
  NotificationChannel,
  RecipientEmailPreference,
  CompanyMembership,
  QuoteRequest,
} from '../types';
import {
  INITIAL_VEHICLES,
  AFRIKIE_CATALOG_VEHICLES,
  INITIAL_DRIVERS,
  INITIAL_BOOKINGS,
  INITIAL_LOGS,
  SUBSCRIPTION_TIERS,
  INITIAL_COMPANY,
  INITIAL_COMPANIES,
  INITIAL_USERS,
  INITIAL_CUSTOMERS,
  INITIAL_PAYMENTS,
  INITIAL_MAINTENANCE,
  DEFAULT_COMPANY_SETTINGS,
  INITIAL_HANDOVER_INSPECTIONS,
  INITIAL_EXPENSES,
  INITIAL_OPERATIONAL_TASKS,
  INITIAL_BRANCHES,
  INITIAL_DISPATCH_ASSIGNMENTS,
  INITIAL_DISPATCH_EVENTS,
  INITIAL_DRIVER_NOTIFICATIONS,
  INITIAL_EMAIL_LOGS,
} from '../data/seedData';
import {
  INITIAL_PLATFORM_ADMINS,
  INITIAL_PLATFORM_PLANS,
  INITIAL_COMPANY_SUBSCRIPTIONS,
  INITIAL_SAAS_PAYMENTS,
  INITIAL_SUPPORT_TICKETS,
  INITIAL_PLATFORM_AUDIT_LOGS,
  INITIAL_NOTIFICATION_TEMPLATES,
  INITIAL_NOTIFICATION_LOGS,
  INITIAL_PLATFORM_INTEGRATIONS,
  INITIAL_BACKGROUND_JOBS,
  INITIAL_SYSTEM_ERRORS,
  INITIAL_SECURITY_INCIDENTS,
  INITIAL_PLATFORM_CONTENT,
  DEFAULT_PLATFORM_SETTINGS,
} from '../data/superAdminSeedData';
import {
  calculateDays,
  checkBookingCollision,
  checkDriverCollision,
  generateDriverSMS,
  synthesizeBookingsFromVehicleLocks,
} from '../utils/collision';
import { getTodayIso } from '../utils/dates';
import {
  buildPendingMaintenanceAlertDispatches,
  evaluateMaintenanceDueAlerts,
  resolveMaintenanceAlertRecipients,
  type MaintenanceDueAlert,
} from '../utils/maintenanceAlerts';
import {
  isSelfDriveBookingMode,
  normalizeDocumentIdentifier,
  validateSelfDriveCredentials,
} from '../utils/selfDriveVerification';
import {
  buildDispatchEventRecord,
  evaluateDriverEligibility,
  evaluateVehicleEligibility,
  inferBookingServiceType,
  isValidDispatchTransition,
  normalizeDispatchStatus,
} from '../services/dispatchEngine';
import {
  QueuedBookingEntry,
  enqueueOfflineBooking,
  flushOfflineBookingQueue,
  getQueuedBookings,
  getQueuedBookingsSnapshot,
  isTransientOfflineError,
  mergeServerAndQueuedBookings,
  removeQueuedBookingEntry,
  subscribeOfflineBookingQueue,
  type FlushQueueSummary,
} from '../services/offlineBookingQueue';
import {
  buildEmailDeliveryRecord,
  createDefaultCompanyTemplates,
  createDefaultNotificationRules,
  renderBrandedTemplate,
  resolveNotificationDispatchPlan,
  validateSenderIdentity,
} from '../services/notificationEngine';
import { getThemeById, applyThemeCssVariables } from '../theme';
import {
  canAccessEmailEngine,
  canApproveExpenses,
  canManagePrivacyMode,
  canViewCustomersCollection,
  canViewExpensesCollection,
  canViewMaintenanceCollection,
  canViewPaymentsCollection,
} from '../utils/rbac';
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  limit,
  orderBy,
} from 'firebase/firestore';
import {
  collection as liteCollection,
  doc as liteDoc,
  getDoc as liteGetDoc,
  getDocs as liteGetDocs,
  query as liteQuery,
  where as liteWhere,
  limit as liteLimit,
} from 'firebase/firestore/lite';
import {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile,
  signOut as fbSignOut,
  onAuthStateChanged,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  db,
  liteDb,
  auth,
  googleProvider,
  handleFirestoreError,
  OperationType,
  ensureFirestoreStreaming,
  testFirestoreConnection,
  probeFirestoreRestReachable,
  onFirebaseReconnect,
  smartGetDoc,
  smartSetDoc as setDoc,
  smartUpdateDoc as updateDoc,
  smartDeleteDoc as deleteDoc,
  smartWriteBatch,
  type SmartBatchOperation,
  commitAtomicBooking,
  syncVehicleBookingLockSlot,
  diagnoseAuthNetworkError,
  withAuthRetry,
  getFirestoreTransportMode,
} from '../firebase';
import {
  canModifyPlatformAdmin,
  getDefaultRolePermissions,
  isSuperAdminEmail,
} from '../utils/auth';
import {
  CATEGORY_DEFAULT_IMAGES,
  getVehicleGalleryImages,
  normalizeVehicleGallery,
} from '../utils/vehicleImages';
import {
  AppCurrency,
  AppLanguage,
  setGlobalCurrency,
  setGlobalLanguage,
} from '../utils/i18n';
import { INTEGRATION_SPEC_REGISTRY } from '../utils/integrationSpecs';
import { generateUniqueId } from '../utils/id';

const STORAGE_KEY_PREFS = 'kigalifleet_prefs_v5';
const LEGACY_STORAGE_KEY = 'kigalifleet_state_v3';

function formatFirebaseAuthError(err: any): string {
  const code = err?.code || '';
  const msg = String(err?.message || '');
  if (code === 'auth/unauthorized-domain' || msg.includes('auth/unauthorized-domain')) {
    const host =
      typeof window !== 'undefined' && window.location?.hostname
        ? window.location.hostname
        : 'this domain';
    const projectId = auth?.app?.options?.projectId || 'gen-lang-client-0148235673';
    return `Domain "${host}" is not in Firebase Authorized Domains yet. Add "${host}" in Firebase Console → Authentication → Settings → Authorized domains (project: ${projectId}), open the app from the authorized AI Studio URL, or explore the Free Demo Sandbox.`;
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Email/Password sign-in is not enabled on this Firebase project yet. Please use "Continue with Google" or try the Free Demo Sandbox.';
  }
  if (
    code === 'auth/user-not-found' ||
    code === 'auth/wrong-password' ||
    code === 'auth/invalid-credential'
  ) {
    return 'Incorrect email or password. Please check your details or use Google Sign-In.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Please switch to Sign in.';
  }
  if (code === 'auth/weak-password') {
    return 'Password must be at least 6 characters.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a minute and try again.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Google sign-in popup was closed before completing.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Pop-up was blocked by your browser. Allow pop-ups for this site or sign in with email.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Could not reach Firebase Authentication from this browser. Check your internet connection, VPN, or browser ad/tracking blocker and try again — or use the Free Demo Sandbox.';
  }
  return err?.message || 'Sign-in could not be completed. Please try again.';
}

async function resolveFirebaseAuthError(err: any): Promise<string> {
  if (err?.code === 'auth/network-request-failed') {
    return diagnoseAuthNetworkError();
  }
  return formatFirebaseAuthError(err);
}

// Remove undefined fields to prevent Firestore serialization errors
function cleanForFirestore<T extends Record<string, any>>(obj: T): Partial<T> {
  const result: any = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      result[k] = v;
    }
  }
  return result;
}

function mergePlatformIntegrations(docs: PlatformIntegration[]): PlatformIntegration[] {
  const byId = new Map(docs.map((d) => [d.id, d]));
  const merged = INITIAL_PLATFORM_INTEGRATIONS.map((seed) => {
    const persisted = byId.get(seed.id);
    if (!persisted) return seed;
    return {
      ...seed,
      ...persisted,
      config: { ...(seed.config || {}), ...(persisted.config || {}) },
      required_env_vars:
        persisted.required_env_vars && persisted.required_env_vars.length > 0
          ? persisted.required_env_vars
          : seed.required_env_vars,
      recent_errors: Array.isArray(persisted.recent_errors) ? persisted.recent_errors : seed.recent_errors,
    };
  });
  const knownIds = new Set(merged.map((m) => m.id));
  for (const extra of docs) {
    if (extra?.id && !knownIds.has(extra.id)) {
      merged.push(extra);
    }
  }
  return merged;
}

interface StoredState {
  vehicles: Vehicle[];
  drivers: Driver[];
  bookings: Booking[];
  logs: ActivityLog[];
  activeTierId: 'starter' | 'growth' | 'enterprise';
  theme: 'dark' | 'light';
  accentColorId: string;
  currency: AppCurrency;
  language: AppLanguage;
  currentUser: User;
  currentCompany: Company;
  companies: Company[];
  users: User[];
  staffInvites: StaffInvite[];
  customers: Customer[];
  payments: PaymentRecord[];
  maintenance: MaintenanceRecord[];
  handovers: VehicleHandoverInspection[];
  expenses: ExpenseRecord[];
  tasks: OperationalTask[];
  branches: Branch[];
  dispatchAssignments: DispatchAssignment[];
  dispatchEvents: DispatchEventRecord[];
  driverNotifications: DriverInAppNotification[];
  companyEmailTemplates: CompanyEmailTemplate[];
  companyNotificationRules: CompanyNotificationRule[];
  emailLogs: EmailDeliveryRecord[];
  settings: CompanySettings;
  companyMemberships: CompanyMembership[];
  quoteRequests: QuoteRequest[];
  platformAdmins: PlatformAdmin[];
  platformPlans: PlatformPlan[];
  companySubscriptions: CompanySubscription[];
  saasPayments: SaasPaymentRecord[];
  supportTickets: SupportTicket[];
  platformAuditLogs: PlatformAuditLog[];
  notificationTemplates: NotificationTemplate[];
  notificationDeliveryLogs: NotificationDeliveryLog[];
  platformIntegrations: PlatformIntegration[];
  backgroundJobs: BackgroundJob[];
  systemErrorLogs: SystemErrorLog[];
  securityIncidents: SecurityIncident[];
  platformContent: PlatformContentItem[];
  platformSettings: PlatformSettings;
  isAuthenticated: boolean;
  isDemoMode: boolean;
  isFirebaseConnected: boolean;
}

interface LightweightPrefs {
  theme: 'dark' | 'light';
  accentColorId: string;
  currency: AppCurrency;
  language: AppLanguage;
  activeTierId: 'starter' | 'growth' | 'enterprise';
}

function loadPrefs(): LightweightPrefs {
  try {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(LEGACY_STORAGE_KEY);
      localStorage.removeItem('kigalifleet_prefs_v4');
      const raw = localStorage.getItem(STORAGE_KEY_PREFS);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          theme: parsed.theme === 'dark' ? 'dark' : 'light',
          accentColorId: parsed.accentColorId || 'emerald-kigali',
          currency: parsed.currency === 'USD' ? 'USD' : 'RWF',
          language: parsed.language === 'RW' || parsed.language === 'FR' ? parsed.language : 'EN',
          activeTierId:
            parsed.activeTierId === 'starter' || parsed.activeTierId === 'enterprise'
              ? parsed.activeTierId
              : 'growth',
        };
      }
    }
  } catch (err) {
    console.warn('Prefs load notice:', err);
  }
  return {
    theme: 'light',
    accentColorId: 'emerald-kigali',
    currency: 'RWF',
    language: 'EN',
    activeTierId: 'enterprise',
  };
}

function buildDemoState(prefs: LightweightPrefs): StoredState {
  return {
    vehicles: INITIAL_VEHICLES,
    drivers: INITIAL_DRIVERS,
    bookings: INITIAL_BOOKINGS,
    logs: INITIAL_LOGS,
    customers: INITIAL_CUSTOMERS,
    payments: INITIAL_PAYMENTS,
    maintenance: INITIAL_MAINTENANCE,
    handovers: INITIAL_HANDOVER_INSPECTIONS,
    expenses: INITIAL_EXPENSES,
    tasks: INITIAL_OPERATIONAL_TASKS,
    branches: INITIAL_BRANCHES,
    dispatchAssignments: INITIAL_DISPATCH_ASSIGNMENTS,
    dispatchEvents: INITIAL_DISPATCH_EVENTS,
    driverNotifications: INITIAL_DRIVER_NOTIFICATIONS,
    companyEmailTemplates: createDefaultCompanyTemplates(INITIAL_COMPANY.id, INITIAL_COMPANY.name),
    companyNotificationRules: createDefaultNotificationRules(INITIAL_COMPANY.id),
    emailLogs: INITIAL_EMAIL_LOGS,
    settings: DEFAULT_COMPANY_SETTINGS,
    platformAdmins: INITIAL_PLATFORM_ADMINS,
    platformPlans: INITIAL_PLATFORM_PLANS,
    companySubscriptions: INITIAL_COMPANY_SUBSCRIPTIONS,
    saasPayments: INITIAL_SAAS_PAYMENTS,
    supportTickets: INITIAL_SUPPORT_TICKETS,
    platformAuditLogs: INITIAL_PLATFORM_AUDIT_LOGS,
    notificationTemplates: INITIAL_NOTIFICATION_TEMPLATES,
    notificationDeliveryLogs: INITIAL_NOTIFICATION_LOGS,
    platformIntegrations: INITIAL_PLATFORM_INTEGRATIONS,
    backgroundJobs: INITIAL_BACKGROUND_JOBS,
    systemErrorLogs: INITIAL_SYSTEM_ERRORS,
    securityIncidents: INITIAL_SECURITY_INCIDENTS,
    platformContent: INITIAL_PLATFORM_CONTENT,
    platformSettings: DEFAULT_PLATFORM_SETTINGS,
    activeTierId: prefs.activeTierId,
    theme: prefs.theme,
    accentColorId: prefs.accentColorId,
    currency: prefs.currency,
    language: prefs.language,
    currentUser: INITIAL_USERS[0],
    currentCompany: INITIAL_COMPANY,
    companies: INITIAL_COMPANIES,
    users: INITIAL_USERS,
    staffInvites: [],
    companyMemberships: [
      {
        id: `${INITIAL_USERS[0].id}_${INITIAL_COMPANY.id}`,
        user_id: INITIAL_USERS[0].id,
        user_email: INITIAL_USERS[0].email.toLowerCase(),
        company_id: INITIAL_COMPANY.id,
        company_name: INITIAL_COMPANY.name,
        role: 'owner',
        status: 'Active',
        created_at: new Date().toISOString().slice(0, 10),
      },
    ],
    quoteRequests: [],
    isAuthenticated: false,
    isDemoMode: true,
    isFirebaseConnected: false,
  };
}

function getUrlSearchParam(name: string): string {
  if (typeof window === 'undefined') return '';
  try {
    return new URLSearchParams(window.location.search).get(name)?.trim() || '';
  } catch {
    return '';
  }
}

function isSampleShowcaseCompanyParam(param?: string | null): boolean {
  const normalized = (param || '').trim();
  return (
    !normalized ||
    normalized === INITIAL_COMPANY.id ||
    normalized === INITIAL_COMPANY.slug ||
    normalized === 'kigali-safari-express'
  );
}

function loadInitialState(): StoredState {
  const prefs = loadPrefs();
  const base = buildDemoState(prefs);
  const companyParam = getUrlSearchParam('company');
  if (companyParam && !isSampleShowcaseCompanyParam(companyParam)) {
    return {
      ...base,
      vehicles: [],
      drivers: [],
      bookings: [],
    };
  }
  return base;
}

export function useFleetStore() {
  const [state, setState] = useState<StoredState>(() => {
    const initial = loadInitialState();
    setGlobalCurrency(initial.currency);
    setGlobalLanguage(initial.language);
    return initial;
  });
  const pendingRegistrationRef = useRef<{ company: Company; owner: User } | null>(null);
  const activeAuthSetupPromiseRef = useRef<Promise<void> | null>(null);
  const pendingSignupIntentRef = useRef<{
    email: string;
    name: string;
    phone: string;
    role: UserRole;
    companyId?: string;
    companyName?: string;
    businessType?: Company['business_type'];
    tinNumber?: string;
    city?: string;
    tierId?: Company['tier_id'];
  } | null>(null);
  const syncSessionRef = useRef<((fbUser: FirebaseUser | null) => Promise<void>) | null>(null);
  const [offlineBookingQueue, setOfflineBookingQueue] = useState<QueuedBookingEntry[]>([]);
  const [isSyncingOfflineQueue, setIsSyncingOfflineQueue] = useState(false);
  const [isSharedStorefrontLoading, setIsSharedStorefrontLoading] = useState<boolean>(() => {
    const companyParam = getUrlSearchParam('company');
    return Boolean(companyParam && !isSampleShowcaseCompanyParam(companyParam));
  });
  const stateRef = useRef(state);
  stateRef.current = state;
  const syncOfflineQueueRef = useRef<(() => Promise<FlushQueueSummary>) | null>(null);
  const sentMaintAlertFingerprintsRef = useRef<Set<string>>(new Set());
  const loadedMaintFpCompanyRef = useRef<string | null>(null);

  // Sync currency and language globally + update <html lang>
  useEffect(() => {
    setGlobalCurrency(state.currency);
    setGlobalLanguage(state.language);
    if (typeof document !== 'undefined') {
      document.documentElement.lang =
        state.language === 'RW' ? 'rw' : state.language === 'FR' ? 'fr' : 'en';
    }
  }, [state.currency, state.language]);

  // Persist ONLY lightweight UI preferences (never fleet/user PII blobs or photos)
  useEffect(() => {
    try {
      const prefs: LightweightPrefs = {
        theme: state.theme,
        accentColorId: state.accentColorId,
        currency: state.currency,
        language: state.language,
        activeTierId: state.activeTierId,
      };
      localStorage.setItem(STORAGE_KEY_PREFS, JSON.stringify(prefs));
    } catch (e) {
      console.warn('Prefs save failed:', e);
    }
  }, [state.theme, state.accentColorId, state.currency, state.language, state.activeTierId]);

  // Apply dark theme to html root and dynamic CSS custom properties for accent color
  useEffect(() => {
    const root = document.documentElement;
    if (state.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const themeObj = getThemeById(state.accentColorId || 'emerald-kigali');
    applyThemeCssVariables(themeObj, state.theme);
  }, [state.theme, state.accentColorId]);

  // Bounded Tenant-Scoped Firestore Listeners & Shared Public Storefront Resolution
  useEffect(() => {
    let unsubscribeAuth: () => void = () => {};
    const activeListeners: Array<() => void> = [];

    const clearActiveListeners = () => {
      while (activeListeners.length) {
        const unsub = activeListeners.pop();
        try {
          unsub?.();
        } catch {
          // ignore
        }
      }
    };

    const hydrateVehicles = (docs: any[]): Vehicle[] =>
      docs.map((d) => {
        const raw = d.data() as Vehicle;
        const gallery = getVehicleGalleryImages({
          category: raw.category,
          image_url: raw.image_url?.trim(),
          gallery_urls: raw.gallery_urls && raw.gallery_urls.length > 0 ? raw.gallery_urls : undefined,
        });
        return {
          ...raw,
          image_url: gallery[0],
          gallery_urls: gallery,
        };
      });

    // Non-streaming REST pricing plans fetch on boot (only after preflight confirms network reachability)
    void testFirestoreConnection().then((bootMode) => {
      if (bootMode === 'offline') return;
      liteGetDocs(liteQuery(liteCollection(liteDb, 'platform_plans'), liteWhere('is_active', '==', true), liteLimit(10)))
        .then((snapshot) => {
          if (!snapshot.empty) {
            setState((prev) => ({
              ...prev,
              platformPlans: snapshot.docs.map((d) => d.data() as PlatformPlan),
              isFirebaseConnected: true,
            }));
          }
        })
        .catch((err) => console.warn('platform_plans initial fetch notice:', err?.message || err));
    });

    const attachSharedPublicStorefront = async (companyParam: string) => {
      setIsSharedStorefrontLoading(true);
      try {
        const mode = await ensureFirestoreStreaming();
        if (mode === 'offline') return;

        let targetCompany: Company | null = null;
        const byId = await liteGetDoc(liteDoc(liteDb, 'companies', companyParam));
        if (byId.exists()) {
          targetCompany = byId.data() as Company;
        } else {
          const bySlug = await liteGetDocs(
            liteQuery(liteCollection(liteDb, 'companies'), liteWhere('slug', '==', companyParam), liteLimit(1))
          );
          if (!bySlug.empty) {
            targetCompany = bySlug.docs[0].data() as Company;
          }
        }

        if (!targetCompany) {
          setState((prev) => ({
            ...prev,
            vehicles: [],
            drivers: [],
            bookings: [],
          }));
          return;
        }

        setState((prev) => ({
          ...prev,
          currentCompany: targetCompany!,
          vehicles: [],
          drivers: [],
          bookings: [],
          isFirebaseConnected: true,
        }));

        // Immediately hydrate storefront via unary REST (public catalog + public settings + PII-free vehicle locks)
        // Drivers collection contains PII and is strictly restricted to authenticated company staff.
        const [vehRest, settingsRest, locksRest] = await Promise.allSettled([
          liteGetDocs(liteQuery(liteCollection(liteDb, 'vehicles'), liteWhere('company_id', '==', targetCompany.id), liteLimit(120))),
          liteGetDoc(liteDoc(liteDb, 'company_settings', targetCompany.id)),
          liteGetDocs(liteQuery(liteCollection(liteDb, 'vehicle_locks'), liteWhere('company_id', '==', targetCompany.id), liteLimit(120))),
        ]);

        const lockBookingsRest =
          locksRest.status === 'fulfilled'
            ? synthesizeBookingsFromVehicleLocks(locksRest.value.docs.map((d) => d.data() as VehicleLock))
            : [];

        setState((prev) => ({
          ...prev,
          vehicles: vehRest.status === 'fulfilled' ? hydrateVehicles(vehRest.value.docs) : prev.vehicles,
          drivers: [],
          settings:
            settingsRest.status === 'fulfilled' && settingsRest.value.exists()
              ? ({
                  ...DEFAULT_COMPANY_SETTINGS,
                  ...(settingsRest.value.data() as CompanySettings),
                  company_id: targetCompany!.id,
                } as CompanySettings)
              : { ...DEFAULT_COMPANY_SETTINGS, company_id: targetCompany!.id },
          bookings: lockBookingsRest,
          isFirebaseConnected: true,
        }));

        if (mode !== 'streaming') return;

        activeListeners.push(
          onSnapshot(
            query(collection(db, 'vehicles'), where('company_id', '==', targetCompany.id), limit(120)),
            (snapshot) => {
              setState((prev) => ({
                ...prev,
                vehicles: hydrateVehicles(snapshot.docs),
                isFirebaseConnected: true,
              }));
            },
            (err) => console.warn('Storefront vehicles listener notice:', err.message)
          ),
          onSnapshot(
            doc(db, 'company_settings', targetCompany.id),
            (snap) => {
              if (snap.exists()) {
                setState((prev) => ({
                  ...prev,
                  settings: {
                    ...DEFAULT_COMPANY_SETTINGS,
                    ...(snap.data() as CompanySettings),
                    company_id: targetCompany!.id,
                  },
                }));
              }
            },
            (err) => console.warn('Storefront settings listener notice:', err.message)
          ),
          onSnapshot(
            query(collection(db, 'vehicle_locks'), where('company_id', '==', targetCompany.id), limit(60)),
            (snapshot) => {
              const synthesized = synthesizeBookingsFromVehicleLocks(
                snapshot.docs.map((d) => d.data() as VehicleLock)
              );
              setState((prev) => {
                // Keep locally submitted guest confirmations paired with live lock intervals
                const lockIds = new Set(synthesized.map((b) => b.id));
                const localExtras = prev.bookings.filter((b) => b.client_email && !lockIds.has(b.id));
                return {
                  ...prev,
                  bookings: [...localExtras, ...synthesized],
                  isFirebaseConnected: true,
                };
              });
            },
            (err) => console.warn('Storefront locks listener notice:', err.message)
          )
        );
      } catch (err) {
        console.warn('Shared storefront load notice:', err);
      } finally {
        setIsSharedStorefrontLoading(false);
      }
    };

    const attachSuperAdminListeners = () => {
      activeListeners.push(
        onSnapshot(
          query(collection(db, 'platform_plans'), where('is_active', '==', true), limit(10)),
          (snapshot) => {
            if (!snapshot.empty) {
              setState((prev) => ({
                ...prev,
                platformPlans: snapshot.docs.map((d) => d.data() as PlatformPlan),
                isFirebaseConnected: true,
              }));
            }
          },
          (err) => console.warn('superadmin platform_plans listener notice:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'companies'), limit(1000)),
          (s) =>
            setState((prev) => ({
              ...prev,
              companies: s.docs.map((d) => d.data() as Company),
              isFirebaseConnected: true,
            })),
          (err) => console.warn('superadmin companies listener notice:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'vehicles'), limit(500)),
          (s) => setState((prev) => ({ ...prev, vehicles: hydrateVehicles(s.docs) })),
          (err) => console.warn('superadmin vehicles listener notice:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'drivers'), limit(500)),
          (s) => setState((prev) => ({ ...prev, drivers: s.docs.map((d) => d.data() as Driver) })),
          (err) => console.warn('superadmin drivers listener notice:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'bookings'), limit(500)),
          (s) => setState((prev) => ({ ...prev, bookings: s.docs.map((d) => d.data() as Booking) })),
          (err) => console.warn('superadmin bookings listener notice:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'users'), limit(500)),
          (s) => setState((prev) => ({ ...prev, users: s.docs.map((d) => d.data() as User) })),
          (err) => console.warn('superadmin users listener notice:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'customers'), limit(500)),
          (s) => setState((prev) => ({ ...prev, customers: s.docs.map((d) => d.data() as Customer) })),
          (err) => console.warn('superadmin customers listener notice:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'payments'), limit(500)),
          (s) => setState((prev) => ({ ...prev, payments: s.docs.map((d) => d.data() as PaymentRecord) })),
          (err) => console.warn('superadmin payments listener notice:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'maintenance'), limit(400)),
          (s) => setState((prev) => ({ ...prev, maintenance: s.docs.map((d) => d.data() as MaintenanceRecord) })),
          (err) => console.warn('superadmin maintenance listener notice:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'expenses'), limit(400)),
          (s) => setState((prev) => ({ ...prev, expenses: s.docs.map((d) => d.data() as ExpenseRecord) })),
          (err) => console.warn('superadmin expenses listener notice:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'handovers'), limit(400)),
          (s) => setState((prev) => ({ ...prev, handovers: s.docs.map((d) => d.data() as VehicleHandoverInspection) })),
          (err) => console.warn('superadmin handovers listener notice:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'tasks'), limit(400)),
          (s) => setState((prev) => ({ ...prev, tasks: s.docs.map((d) => d.data() as OperationalTask) })),
          (err) => console.warn('superadmin tasks listener notice:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'activity_logs'), limit(300)),
          (s) => setState((prev) => ({ ...prev, logs: s.docs.map((d) => d.data() as ActivityLog) })),
          (err) => console.warn('superadmin activity_logs listener notice:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'support_tickets'), limit(500)),
          (s) => setState((prev) => ({ ...prev, supportTickets: s.docs.map((d) => d.data() as SupportTicket) })),
          (err) => console.warn('superadmin support_tickets listener notice:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'platform_audit_logs'), limit(400)),
          (s) => {
            const liveAudit = s.docs
              .map((d) => d.data() as PlatformAuditLog)
              .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
            setState((prev) => ({ ...prev, platformAuditLogs: liveAudit }));
          },
          (err) => console.warn('superadmin platform_audit_logs listener notice:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'saas_payments'), limit(500)),
          (s) => setState((prev) => ({ ...prev, saasPayments: s.docs.map((d) => d.data() as SaasPaymentRecord) })),
          (err) => console.warn('superadmin saas_payments listener notice:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'company_subscriptions'), limit(1000)),
          (s) =>
            setState((prev) => ({
              ...prev,
              companySubscriptions: s.docs.map((d) => d.data() as CompanySubscription),
            })),
          (err) => console.warn('superadmin company_subscriptions listener notice:', err.message)
        ),
        onSnapshot(
          query(
            collection(db, 'platform_integrations'),
            where('category', 'in', ['Payments', 'Messaging', 'Compliance', 'Aviation', 'Database']),
            limit(50)
          ),
          (s) => {
            if (!s.empty) {
              setState((prev) => ({
                ...prev,
                platformIntegrations: mergePlatformIntegrations(
                  s.docs.map((d) => d.data() as PlatformIntegration)
                ),
              }));
            }
          },
          (err) => console.warn('superadmin platform_integrations listener notice:', err.message)
        )
      );
    };

    const attachTenantListeners = (
      fbUid: string,
      userEmail: string,
      activeCompanyId: string,
      activeRole: UserRole
    ) => {
      activeListeners.push(
        onSnapshot(
          query(collection(db, 'platform_plans'), where('is_active', '==', true), limit(10)),
          (snapshot) => {
            if (!snapshot.empty) {
              setState((prev) => ({
                ...prev,
                platformPlans: snapshot.docs.map((d) => d.data() as PlatformPlan),
                isFirebaseConnected: true,
              }));
            }
          },
          (err) => console.warn('tenant platform_plans listener notice:', err.message)
        ),
        onSnapshot(
          doc(db, 'users', fbUid),
          (snap) => {
            if (snap.exists()) {
              const u = snap.data() as User;
              setState((prev) => ({
                ...prev,
                currentUser: u,
                users: prev.users.some((item) => item.id === u.id)
                  ? prev.users.map((item) => (item.id === u.id ? u : item))
                  : [u, ...prev.users],
              }));
            }
          },
          (err) => console.warn('user doc listener notice:', err.message)
        ),
        onSnapshot(
          doc(db, 'companies', activeCompanyId),
          (snap) => {
            if (snap.exists()) {
              const comp = snap.data() as Company;
              setState((prev) => ({
                ...prev,
                currentCompany: comp,
                activeTierId: comp.tier_id || prev.activeTierId,
                companies: [comp],
                isFirebaseConnected: true,
              }));
            }
          },
          (err) => console.warn('company doc listener notice:', err.message)
        ),
        onSnapshot(
          doc(db, 'company_settings', activeCompanyId),
          (snap) => {
            if (snap.exists()) {
              setState((prev) => ({
                ...prev,
                settings: {
                  ...DEFAULT_COMPANY_SETTINGS,
                  ...(snap.data() as CompanySettings),
                  company_id: activeCompanyId,
                },
              }));
            }
          },
          (err) => console.warn('company_settings listener notice:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'users'), where('company_id', '==', activeCompanyId), limit(100)),
          (s) =>
            setState((prev) => ({
              ...prev,
              users: s.docs.map((d) => d.data() as User),
            })),
          (err) => console.warn('tenant users listener notice:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'staff_invites'), where('company_id', '==', activeCompanyId), limit(100)),
          (s) =>
            setState((prev) => ({
              ...prev,
              staffInvites: s.docs
                .map((d) => d.data() as StaffInvite)
                .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || '')),
            })),
          (err) => console.warn('tenant staff_invites listener notice:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'vehicles'), where('company_id', '==', activeCompanyId), limit(300)),
          (s) =>
            setState((prev) => ({
              ...prev,
              vehicles: hydrateVehicles(s.docs),
              isFirebaseConnected: true,
            })),
          (err) => console.warn('tenant vehicles listener notice:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'drivers'), where('company_id', '==', activeCompanyId), limit(300)),
          (s) =>
            setState((prev) => ({
              ...prev,
              drivers: s.docs.map((d) => d.data() as Driver),
            })),
          (err) => console.warn('tenant drivers listener notice:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'bookings'), where('company_id', '==', activeCompanyId), limit(300)),
          (s) =>
            setState((prev) => {
              const serverList = s.docs.map((d) => d.data() as Booking);
              const queued = getQueuedBookingsSnapshot(activeCompanyId);
              return {
                ...prev,
                bookings: mergeServerAndQueuedBookings(serverList, queued, activeCompanyId),
              };
            }),
          (err) => console.warn('tenant bookings listener notice:', err.message)
        ),
        ...(canViewCustomersCollection(activeRole)
          ? [
              onSnapshot(
                query(collection(db, 'customers'), where('company_id', '==', activeCompanyId), limit(300)),
                (s) =>
                  setState((prev) => ({
                    ...prev,
                    customers: s.docs.map((d) => d.data() as Customer),
                  })),
                (err) => console.warn('tenant customers listener notice:', err.message)
              ),
            ]
          : []),
        ...(canViewPaymentsCollection(activeRole)
          ? [
              onSnapshot(
                query(collection(db, 'payments'), where('company_id', '==', activeCompanyId), limit(300)),
                (s) =>
                  setState((prev) => ({
                    ...prev,
                    payments: s.docs.map((d) => d.data() as PaymentRecord),
                  })),
                (err) => console.warn('tenant payments listener notice:', err.message)
              ),
            ]
          : []),
        ...(canViewMaintenanceCollection(activeRole)
          ? [
              onSnapshot(
                query(collection(db, 'maintenance'), where('company_id', '==', activeCompanyId), limit(250)),
                (s) =>
                  setState((prev) => ({
                    ...prev,
                    maintenance: s.docs.map((d) => d.data() as MaintenanceRecord),
                  })),
                (err) => console.warn('tenant maintenance listener notice:', err.message)
              ),
            ]
          : []),
        ...(canViewExpensesCollection(activeRole)
          ? [
              onSnapshot(
                query(collection(db, 'expenses'), where('company_id', '==', activeCompanyId), limit(250)),
                (s) =>
                  setState((prev) => ({
                    ...prev,
                    expenses: s.docs.map((d) => d.data() as ExpenseRecord),
                  })),
                (err) => console.warn('tenant expenses listener notice:', err.message)
              ),
            ]
          : []),
        onSnapshot(
          query(collection(db, 'handovers'), where('company_id', '==', activeCompanyId), limit(250)),
          (s) =>
            setState((prev) => ({
              ...prev,
              handovers: s.docs.map((d) => d.data() as VehicleHandoverInspection),
            })),
          (err) => console.warn('tenant handovers listener notice:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'tasks'), where('company_id', '==', activeCompanyId), limit(250)),
          (s) =>
            setState((prev) => ({
              ...prev,
              tasks: s.docs.map((d) => d.data() as OperationalTask),
            })),
          (err) => console.warn('tenant tasks listener notice:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'activity_logs'), where('company_id', '==', activeCompanyId), limit(150)),
          (s) =>
            setState((prev) => ({
              ...prev,
              logs: s.docs.map((d) => d.data() as ActivityLog),
            })),
          (err) => console.warn('tenant activity_logs listener notice:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'company_subscriptions'), where('company_id', '==', activeCompanyId), limit(20)),
          (s) =>
            setState((prev) => ({
              ...prev,
              companySubscriptions: s.docs.map((d) => d.data() as CompanySubscription),
            })),
          (err) => console.warn('tenant company_subscriptions listener notice:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'support_tickets'), where('customer_email', '==', userEmail), limit(50)),
          (s) =>
            setState((prev) => ({
              ...prev,
              supportTickets: s.docs.map((d) => d.data() as SupportTicket),
            })),
          (err) => console.warn('tenant support_tickets listener notice:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'branches'), where('company_id', '==', activeCompanyId), limit(50)),
          (s) =>
            setState((prev) => ({
              ...prev,
              branches: s.docs.map((d) => d.data() as Branch),
            })),
          (err) => console.warn('tenant branches listener notice:', err.message)
        ),
        onSnapshot(
          query(
            collection(db, 'dispatch_assignments'),
            where('company_id', '==', activeCompanyId),
            orderBy('updated_at', 'desc'),
            limit(250)
          ),
          (s) =>
            setState((prev) => ({
              ...prev,
              dispatchAssignments: s.docs.map((d) => d.data() as DispatchAssignment),
            })),
          (err) => console.warn('tenant dispatch_assignments listener notice:', err.message)
        ),
        onSnapshot(
          query(
            collection(db, 'dispatch_events'),
            where('company_id', '==', activeCompanyId),
            orderBy('created_at', 'desc'),
            limit(250)
          ),
          (s) =>
            setState((prev) => ({
              ...prev,
              dispatchEvents: s.docs.map((d) => d.data() as DispatchEventRecord),
            })),
          (err) => console.warn('tenant dispatch_events listener notice:', err.message)
        ),
        onSnapshot(
          query(
            collection(db, 'driver_notifications'),
            where('company_id', '==', activeCompanyId),
            orderBy('created_at', 'desc'),
            limit(150)
          ),
          (s) =>
            setState((prev) => ({
              ...prev,
              driverNotifications: s.docs.map((d) => d.data() as DriverInAppNotification),
            })),
          (err) => console.warn('tenant driver_notifications listener notice:', err.message)
        ),
        ...(canAccessEmailEngine(activeRole)
          ? [
              onSnapshot(
                query(collection(db, 'company_email_templates'), where('company_id', '==', activeCompanyId), limit(60)),
                (s) =>
                  setState((prev) => ({
                    ...prev,
                    companyEmailTemplates: s.docs.map((d) => d.data() as CompanyEmailTemplate),
                  })),
                (err) => console.warn('tenant email templates listener notice:', err.message)
              ),
              onSnapshot(
                query(collection(db, 'company_notification_rules'), where('company_id', '==', activeCompanyId), limit(60)),
                (s) =>
                  setState((prev) => ({
                    ...prev,
                    companyNotificationRules: s.docs.map((d) => d.data() as CompanyNotificationRule),
                  })),
                (err) => console.warn('tenant notification rules listener notice:', err.message)
              ),
              onSnapshot(
                query(
                  collection(db, 'email_logs'),
                  where('company_id', '==', activeCompanyId),
                  orderBy('created_at', 'desc'),
                  limit(250)
                ),
                (s) =>
                  setState((prev) => ({
                    ...prev,
                    emailLogs: s.docs.map((d) => d.data() as EmailDeliveryRecord),
                  })),
                (err) => console.warn('tenant email_logs listener notice:', err.message)
              ),
            ]
          : []),
        onSnapshot(
          query(
            collection(db, 'platform_integrations'),
            where('category', 'in', ['Payments', 'Messaging', 'Compliance', 'Aviation', 'Database']),
            limit(50)
          ),
          (s) => {
            if (!s.empty) {
              setState((prev) => ({
                ...prev,
                platformIntegrations: mergePlatformIntegrations(
                  s.docs.map((d) => d.data() as PlatformIntegration)
                ),
              }));
            }
          },
          (err) => console.warn('tenant platform_integrations listener notice:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'company_memberships'), where('user_email', '==', userEmail.toLowerCase()), limit(50)),
          (s) =>
            setState((prev) => ({
              ...prev,
              companyMemberships: s.docs.map((d) => d.data() as CompanyMembership),
            })),
          (err) => console.warn('tenant company_memberships listener notice:', err.message)
        ),
        ...(!['driver', 'mechanic'].includes(activeRole)
          ? [
              onSnapshot(
                query(collection(db, 'quote_requests'), where('company_id', '==', activeCompanyId), limit(150)),
                (s) =>
                  setState((prev) => ({
                    ...prev,
                    quoteRequests: s.docs
                      .map((d) => d.data() as QuoteRequest)
                      .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || '')),
                  })),
                (err) => console.warn('tenant quote_requests listener notice:', err.message)
              ),
            ]
          : [])
      );
    };

    const hydrateSuperAdminViaRest = async () => {
      const results = await Promise.allSettled([
        liteGetDocs(liteQuery(liteCollection(liteDb, 'platform_plans'), liteWhere('is_active', '==', true), liteLimit(10))),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'companies'), liteLimit(200))),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'vehicles'), liteLimit(200))),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'drivers'), liteLimit(200))),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'bookings'), liteLimit(200))),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'users'), liteLimit(200))),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'customers'), liteLimit(200))),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'payments'), liteLimit(200))),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'maintenance'), liteLimit(200))),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'expenses'), liteLimit(200))),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'handovers'), liteLimit(200))),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'tasks'), liteLimit(200))),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'activity_logs'), liteLimit(150))),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'support_tickets'), liteLimit(200))),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'platform_audit_logs'), liteLimit(200))),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'saas_payments'), liteLimit(200))),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'company_subscriptions'), liteLimit(200))),
        liteGetDocs(
          liteQuery(
            liteCollection(liteDb, 'platform_integrations'),
            liteWhere('category', 'in', ['Payments', 'Messaging', 'Compliance', 'Aviation', 'Database']),
            liteLimit(50)
          )
        ),
      ]);

      setState((prev) => ({
        ...prev,
        isFirebaseConnected: true,
        platformPlans:
          results[0].status === 'fulfilled' && !results[0].value.empty
            ? results[0].value.docs.map((d) => d.data() as PlatformPlan)
            : prev.platformPlans,
        companies: results[1].status === 'fulfilled' ? results[1].value.docs.map((d) => d.data() as Company) : prev.companies,
        vehicles: results[2].status === 'fulfilled' ? hydrateVehicles(results[2].value.docs) : prev.vehicles,
        drivers: results[3].status === 'fulfilled' ? results[3].value.docs.map((d) => d.data() as Driver) : prev.drivers,
        bookings: results[4].status === 'fulfilled' ? results[4].value.docs.map((d) => d.data() as Booking) : prev.bookings,
        users: results[5].status === 'fulfilled' ? results[5].value.docs.map((d) => d.data() as User) : prev.users,
        customers: results[6].status === 'fulfilled' ? results[6].value.docs.map((d) => d.data() as Customer) : prev.customers,
        payments: results[7].status === 'fulfilled' ? results[7].value.docs.map((d) => d.data() as PaymentRecord) : prev.payments,
        maintenance: results[8].status === 'fulfilled' ? results[8].value.docs.map((d) => d.data() as MaintenanceRecord) : prev.maintenance,
        expenses: results[9].status === 'fulfilled' ? results[9].value.docs.map((d) => d.data() as ExpenseRecord) : prev.expenses,
        handovers: results[10].status === 'fulfilled' ? results[10].value.docs.map((d) => d.data() as VehicleHandoverInspection) : prev.handovers,
        tasks: results[11].status === 'fulfilled' ? results[11].value.docs.map((d) => d.data() as OperationalTask) : prev.tasks,
        logs: results[12].status === 'fulfilled' ? results[12].value.docs.map((d) => d.data() as ActivityLog) : prev.logs,
        supportTickets: results[13].status === 'fulfilled' ? results[13].value.docs.map((d) => d.data() as SupportTicket) : prev.supportTickets,
        platformAuditLogs:
          results[14].status === 'fulfilled'
            ? results[14].value.docs
                .map((d) => d.data() as PlatformAuditLog)
                .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
            : prev.platformAuditLogs,
        saasPayments: results[15].status === 'fulfilled' ? results[15].value.docs.map((d) => d.data() as SaasPaymentRecord) : prev.saasPayments,
        companySubscriptions:
          results[16].status === 'fulfilled' ? results[16].value.docs.map((d) => d.data() as CompanySubscription) : prev.companySubscriptions,
        platformIntegrations:
          results[17].status === 'fulfilled' && !results[17].value.empty
            ? mergePlatformIntegrations(results[17].value.docs.map((d) => d.data() as PlatformIntegration))
            : prev.platformIntegrations,
      }));
    };

    const hydrateTenantViaRest = async (
      userEmail: string,
      activeCompanyId: string,
      activeRole: UserRole
    ) => {
      const results = await Promise.allSettled([
        liteGetDocs(liteQuery(liteCollection(liteDb, 'platform_plans'), liteWhere('is_active', '==', true), liteLimit(10))),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'vehicles'), liteWhere('company_id', '==', activeCompanyId), liteLimit(150))),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'drivers'), liteWhere('company_id', '==', activeCompanyId), liteLimit(150))),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'bookings'), liteWhere('company_id', '==', activeCompanyId), liteLimit(150))),
        canViewCustomersCollection(activeRole)
          ? liteGetDocs(liteQuery(liteCollection(liteDb, 'customers'), liteWhere('company_id', '==', activeCompanyId), liteLimit(150)))
          : Promise.resolve(null),
        canViewPaymentsCollection(activeRole)
          ? liteGetDocs(liteQuery(liteCollection(liteDb, 'payments'), liteWhere('company_id', '==', activeCompanyId), liteLimit(150)))
          : Promise.resolve(null),
        canViewMaintenanceCollection(activeRole)
          ? liteGetDocs(liteQuery(liteCollection(liteDb, 'maintenance'), liteWhere('company_id', '==', activeCompanyId), liteLimit(150)))
          : Promise.resolve(null),
        canViewExpensesCollection(activeRole)
          ? liteGetDocs(liteQuery(liteCollection(liteDb, 'expenses'), liteWhere('company_id', '==', activeCompanyId), liteLimit(150)))
          : Promise.resolve(null),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'handovers'), liteWhere('company_id', '==', activeCompanyId), liteLimit(150))),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'tasks'), liteWhere('company_id', '==', activeCompanyId), liteLimit(150))),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'activity_logs'), liteWhere('company_id', '==', activeCompanyId), liteLimit(100))),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'company_subscriptions'), liteWhere('company_id', '==', activeCompanyId), liteLimit(20))),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'support_tickets'), liteWhere('customer_email', '==', userEmail), liteLimit(50))),
        liteGetDoc(liteDoc(liteDb, 'company_settings', activeCompanyId)),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'users'), liteWhere('company_id', '==', activeCompanyId), liteLimit(100))),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'staff_invites'), liteWhere('company_id', '==', activeCompanyId), liteLimit(100))),
        liteGetDocs(
          liteQuery(
            liteCollection(liteDb, 'platform_integrations'),
            liteWhere('category', 'in', ['Payments', 'Messaging', 'Compliance', 'Aviation', 'Database']),
            liteLimit(50)
          )
        ),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'branches'), liteWhere('company_id', '==', activeCompanyId), liteLimit(50))),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'dispatch_assignments'), liteWhere('company_id', '==', activeCompanyId), liteLimit(150))),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'dispatch_events'), liteWhere('company_id', '==', activeCompanyId), liteLimit(150))),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'driver_notifications'), liteWhere('company_id', '==', activeCompanyId), liteLimit(100))),
        canAccessEmailEngine(activeRole)
          ? liteGetDocs(liteQuery(liteCollection(liteDb, 'company_email_templates'), liteWhere('company_id', '==', activeCompanyId), liteLimit(60)))
          : Promise.resolve(null),
        canAccessEmailEngine(activeRole)
          ? liteGetDocs(liteQuery(liteCollection(liteDb, 'company_notification_rules'), liteWhere('company_id', '==', activeCompanyId), liteLimit(60)))
          : Promise.resolve(null),
        canAccessEmailEngine(activeRole)
          ? liteGetDocs(liteQuery(liteCollection(liteDb, 'email_logs'), liteWhere('company_id', '==', activeCompanyId), liteLimit(150)))
          : Promise.resolve(null),
        liteGetDocs(liteQuery(liteCollection(liteDb, 'company_memberships'), liteWhere('user_email', '==', userEmail.toLowerCase()), liteLimit(50))),
        !['driver', 'mechanic'].includes(activeRole)
          ? liteGetDocs(liteQuery(liteCollection(liteDb, 'quote_requests'), liteWhere('company_id', '==', activeCompanyId), liteLimit(150)))
          : Promise.resolve(null),
      ]);

      setState((prev) => ({
        ...prev,
        isFirebaseConnected: true,
        platformPlans:
          results[0].status === 'fulfilled' && !results[0].value.empty
            ? results[0].value.docs.map((d) => d.data() as PlatformPlan)
            : prev.platformPlans,
        vehicles: results[1].status === 'fulfilled' ? hydrateVehicles(results[1].value.docs) : prev.vehicles,
        drivers: results[2].status === 'fulfilled' ? results[2].value.docs.map((d) => d.data() as Driver) : prev.drivers,
        bookings:
          results[3].status === 'fulfilled'
            ? mergeServerAndQueuedBookings(
                results[3].value.docs.map((d) => d.data() as Booking),
                getQueuedBookingsSnapshot(activeCompanyId),
                activeCompanyId
              )
            : prev.bookings,
        customers: results[4].status === 'fulfilled' && results[4].value ? results[4].value.docs.map((d) => d.data() as Customer) : prev.customers,
        payments: results[5].status === 'fulfilled' && results[5].value ? results[5].value.docs.map((d) => d.data() as PaymentRecord) : prev.payments,
        maintenance: results[6].status === 'fulfilled' && results[6].value ? results[6].value.docs.map((d) => d.data() as MaintenanceRecord) : prev.maintenance,
        expenses: results[7].status === 'fulfilled' && results[7].value ? results[7].value.docs.map((d) => d.data() as ExpenseRecord) : prev.expenses,
        handovers: results[8].status === 'fulfilled' ? results[8].value.docs.map((d) => d.data() as VehicleHandoverInspection) : prev.handovers,
        tasks: results[9].status === 'fulfilled' ? results[9].value.docs.map((d) => d.data() as OperationalTask) : prev.tasks,
        logs: results[10].status === 'fulfilled' ? results[10].value.docs.map((d) => d.data() as ActivityLog) : prev.logs,
        companySubscriptions:
          results[11].status === 'fulfilled' ? results[11].value.docs.map((d) => d.data() as CompanySubscription) : prev.companySubscriptions,
        supportTickets: results[12].status === 'fulfilled' ? results[12].value.docs.map((d) => d.data() as SupportTicket) : prev.supportTickets,
        settings:
          results[13].status === 'fulfilled' && results[13].value.exists()
            ? ({
                ...DEFAULT_COMPANY_SETTINGS,
                ...(results[13].value.data() as CompanySettings),
                company_id: activeCompanyId,
              } as CompanySettings)
            : prev.settings,
        users:
          results[14].status === 'fulfilled' && !results[14].value.empty
            ? results[14].value.docs.map((d) => d.data() as User)
            : prev.users,
        staffInvites:
          results[15].status === 'fulfilled'
            ? results[15].value.docs
                .map((d) => d.data() as StaffInvite)
                .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))
            : prev.staffInvites,
        platformIntegrations:
          results[16].status === 'fulfilled' && !results[16].value.empty
            ? mergePlatformIntegrations(results[16].value.docs.map((d) => d.data() as PlatformIntegration))
            : prev.platformIntegrations,
        branches:
          results[17].status === 'fulfilled' ? results[17].value.docs.map((d) => d.data() as Branch) : prev.branches,
        dispatchAssignments:
          results[18].status === 'fulfilled' ? results[18].value.docs.map((d) => d.data() as DispatchAssignment) : prev.dispatchAssignments,
        dispatchEvents:
          results[19].status === 'fulfilled'
            ? results[19].value.docs.map((d) => d.data() as DispatchEventRecord).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))
            : prev.dispatchEvents,
        driverNotifications:
          results[20].status === 'fulfilled'
            ? results[20].value.docs.map((d) => d.data() as DriverInAppNotification).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))
            : prev.driverNotifications,
        companyEmailTemplates:
          results[21].status === 'fulfilled' && results[21].value
            ? results[21].value.docs.map((d) => d.data() as CompanyEmailTemplate)
            : prev.companyEmailTemplates,
        companyNotificationRules:
          results[22].status === 'fulfilled' && results[22].value
            ? results[22].value.docs.map((d) => d.data() as CompanyNotificationRule)
            : prev.companyNotificationRules,
        emailLogs:
          results[23].status === 'fulfilled' && results[23].value
            ? results[23].value.docs.map((d) => d.data() as EmailDeliveryRecord).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))
            : prev.emailLogs,
        companyMemberships:
          results[24].status === 'fulfilled' && results[24].value
            ? results[24].value.docs.map((d) => d.data() as CompanyMembership)
            : prev.companyMemberships,
        quoteRequests:
          results[25].status === 'fulfilled' && results[25].value
            ? results[25].value.docs.map((d) => d.data() as QuoteRequest).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))
            : prev.quoteRequests,
      }));
    };

    const syncSessionForUser = async (fbUser: FirebaseUser | null) => {
      if (fbUser && activeAuthSetupPromiseRef.current) {
        await activeAuthSetupPromiseRef.current.catch(() => {});
      }
      clearActiveListeners();

      const tabParam = getUrlSearchParam('tab');
      const companyParam = getUrlSearchParam('company');

      if (!fbUser) {
        if (companyParam && !isSampleShowcaseCompanyParam(companyParam)) {
          await attachSharedPublicStorefront(companyParam);
        } else {
          setIsSharedStorefrontLoading(false);
          setState((prev) => ({
            ...buildDemoState({
              theme: prev.theme,
              accentColorId: prev.accentColorId,
              currency: prev.currency,
              language: prev.language,
              activeTierId: prev.activeTierId,
            }),
            platformPlans: prev.platformPlans,
            isFirebaseConnected: prev.isFirebaseConnected,
          }));
        }
        return;
      }

      if (tabParam === 'storefront' && companyParam && !isSampleShowcaseCompanyParam(companyParam)) {
        await attachSharedPublicStorefront(companyParam);
        return;
      }

      setIsSharedStorefrontLoading(false);

      const mode = await ensureFirestoreStreaming();
      const email = (fbUser.email || '').trim().toLowerCase();
      const isSuper = isSuperAdminEmail(email);

      try {
        let userDocData: User | null = null;
        let companyDocData: Company | null = null;

        if (pendingRegistrationRef.current && pendingRegistrationRef.current.owner.id === fbUser.uid) {
          companyDocData = pendingRegistrationRef.current.company;
          userDocData = pendingRegistrationRef.current.owner;
          pendingRegistrationRef.current = null;
        } else if (mode !== 'offline') {
          const userSnap = await smartGetDoc(doc(db, 'users', fbUser.uid));
          if (userSnap.exists()) {
            userDocData = userSnap.data() as User;
          }
        }

        if (!userDocData) {
          if (isSuper) {
            userDocData = {
              id: fbUser.uid,
              name: fbUser.displayName || (email.includes('9') ? 'Generas Kagiraneza (Secondary)' : 'Generas Kagiraneza'),
              email: fbUser.email || email,
              phone: fbUser.phoneNumber || '+250 794 144 738',
              role: 'superadmin',
              company_id: 'platform-root',
              avatar_url: fbUser.photoURL || undefined,
              status: 'Active',
              created_at: new Date().toISOString().slice(0, 10),
            };
            if (mode !== 'offline') {
              await setDoc(doc(db, 'users', fbUser.uid), cleanForFirestore(userDocData)).catch(() => {});
            }
          } else {
            // Check for a pending email-linked staff invite before provisioning a standalone company
            let claimedInvite: StaffInvite | null = null;
            if (mode !== 'offline' && email) {
              try {
                const inviteSnap = await liteGetDocs(
                  liteQuery(
                    liteCollection(liteDb, 'staff_invites'),
                    liteWhere('email', '==', email),
                    liteWhere('status', '==', 'Pending'),
                    liteLimit(1)
                  )
                );
                if (!inviteSnap.empty) {
                  claimedInvite = inviteSnap.docs[0].data() as StaffInvite;
                }
              } catch (invErr) {
                console.warn('Staff invite lookup notice:', invErr);
              }
            }

            if (claimedInvite) {
              userDocData = {
                id: fbUser.uid,
                name: fbUser.displayName || claimedInvite.name || email.split('@')[0],
                email,
                phone: fbUser.phoneNumber || claimedInvite.phone || '+250 788 000 000',
                role: claimedInvite.role,
                company_id: claimedInvite.company_id,
                branch_id: claimedInvite.branch_id,
                allowed_branch_ids: claimedInvite.allowed_branch_ids,
                avatar_url: fbUser.photoURL || undefined,
                status: 'Active',
                created_at: new Date().toISOString().slice(0, 10),
              };
              const membershipDoc: CompanyMembership = {
                id: `${fbUser.uid}_${claimedInvite.company_id}`,
                user_id: fbUser.uid,
                user_email: email,
                company_id: claimedInvite.company_id,
                company_name: claimedInvite.company_name || claimedInvite.company_id,
                role: claimedInvite.role,
                branch_id: claimedInvite.branch_id,
                allowed_branch_ids: claimedInvite.allowed_branch_ids,
                status: 'Active',
                created_at: new Date().toISOString(),
              };
              if (mode !== 'offline') {
                await setDoc(doc(db, 'users', fbUser.uid), cleanForFirestore(userDocData)).catch(() => {});
                await setDoc(doc(db, 'company_memberships', membershipDoc.id), cleanForFirestore(membershipDoc)).catch(() => {});
                await updateDoc(doc(db, 'staff_invites', claimedInvite.id), {
                  status: 'Accepted',
                  accepted_at: new Date().toISOString(),
                }).catch(() => {});
              }
            } else {
              const intent =
                pendingSignupIntentRef.current && pendingSignupIntentRef.current.email === email
                  ? pendingSignupIntentRef.current
                  : null;
              const isolatedCompanyId = intent?.companyId || `comp-${fbUser.uid.slice(0, 8)}`;
              const baseName = intent?.name || fbUser.displayName || email.split('@')[0] || 'My Fleet';
              const companyLabel = intent?.companyName || `${baseName} Fleet`;
              const slugBase = companyLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'fleet';
              companyDocData = {
                id: isolatedCompanyId,
                name: companyLabel,
                slug: intent?.companyName ? `${slugBase}-${fbUser.uid.slice(0, 4).toLowerCase()}` : `fleet-${fbUser.uid.slice(0, 6).toLowerCase()}`,
                business_type: intent?.businessType || 'Car Rental',
                tin_number: intent?.tinNumber || '100000000',
                phone: intent?.phone || fbUser.phoneNumber || '+250 788 000 000',
                email,
                city: intent?.city || 'Kigali',
                country: 'Rwanda',
                currency: 'RWF',
                tier_id: intent?.tierId || 'starter',
                status: 'Trial',
                owner_name: baseName,
                created_at: new Date().toISOString(),
              };
              userDocData = {
                id: fbUser.uid,
                name: baseName,
                email,
                phone: intent?.phone || fbUser.phoneNumber || '+250 788 000 000',
                role: intent?.role || 'owner',
                company_id: isolatedCompanyId,
                avatar_url: fbUser.photoURL || undefined,
                status: 'Active',
                created_at: new Date().toISOString().slice(0, 10),
              };
              const initialMembership: CompanyMembership = {
                id: `${fbUser.uid}_${isolatedCompanyId}`,
                user_id: fbUser.uid,
                user_email: email,
                company_id: isolatedCompanyId,
                company_name: companyLabel,
                role: (userDocData.role === 'superadmin' ? 'owner' : userDocData.role),
                status: 'Active',
                created_at: new Date().toISOString(),
              };
              if (mode !== 'offline') {
                await setDoc(doc(db, 'companies', isolatedCompanyId), cleanForFirestore(companyDocData)).catch(() => {});
                await setDoc(doc(db, 'users', fbUser.uid), cleanForFirestore(userDocData)).catch(() => {});
                await setDoc(doc(db, 'company_memberships', initialMembership.id), cleanForFirestore(initialMembership)).catch(() => {});
              }
            }
          }
        } else if (isSuper && userDocData.role !== 'superadmin') {
          userDocData = { ...userDocData, role: 'superadmin', company_id: 'platform-root' };
          if (mode !== 'offline') {
            await setDoc(doc(db, 'users', fbUser.uid), cleanForFirestore(userDocData), { merge: true }).catch(() => {});
          }
        } else if (!isSuper && mode !== 'offline' && email) {
          // Claim any additional company invites for an existing user into company_memberships
          try {
            const extraInvitesSnap = await liteGetDocs(
              liteQuery(
                liteCollection(liteDb, 'staff_invites'),
                liteWhere('email', '==', email),
                liteWhere('status', '==', 'Pending'),
                liteLimit(10)
              )
            );
            for (const invDoc of extraInvitesSnap.docs) {
              const inv = invDoc.data() as StaffInvite;
              const membershipDoc: CompanyMembership = {
                id: `${fbUser.uid}_${inv.company_id}`,
                user_id: fbUser.uid,
                user_email: email,
                company_id: inv.company_id,
                company_name: inv.company_name || inv.company_id,
                role: inv.role,
                branch_id: inv.branch_id,
                allowed_branch_ids: inv.allowed_branch_ids,
                status: 'Active',
                created_at: new Date().toISOString(),
              };
              await setDoc(doc(db, 'company_memberships', membershipDoc.id), cleanForFirestore(membershipDoc)).catch(() => {});
              await updateDoc(doc(db, 'staff_invites', inv.id), {
                status: 'Accepted',
                accepted_at: new Date().toISOString(),
              }).catch(() => {});
            }
          } catch {
            // Non-blocking
          }
        }

        if (!isSuper && !companyDocData && userDocData.company_id && mode !== 'offline') {
          const compSnap = await smartGetDoc(doc(db, 'companies', userDocData.company_id));
          if (compSnap.exists()) {
            companyDocData = compSnap.data() as Company;
          }
        }

        if (!isSuper && mode !== 'offline' && userDocData.company_id && userDocData.role !== 'superadmin') {
          const primaryMembershipId = `${fbUser.uid}_${userDocData.company_id}`;
          const existingMembSnap = await smartGetDoc(doc(db, 'company_memberships', primaryMembershipId)).catch(() => null);
          if (!existingMembSnap || !existingMembSnap.exists()) {
            const seedMembership: CompanyMembership = {
              id: primaryMembershipId,
              user_id: fbUser.uid,
              user_email: email,
              company_id: userDocData.company_id,
              company_name: companyDocData?.name || userDocData.company_id,
              role: userDocData.role,
              branch_id: userDocData.branch_id,
              allowed_branch_ids: userDocData.allowed_branch_ids,
              status: 'Active',
              created_at: new Date().toISOString(),
            };
            await setDoc(doc(db, 'company_memberships', primaryMembershipId), cleanForFirestore(seedMembership)).catch(() => {});
          }
        }

        if (isSuper) {
          setState((prev) => ({
            ...prev,
            isDemoMode: false,
            isAuthenticated: true,
            isFirebaseConnected: mode !== 'offline',
            currentUser: userDocData!,
          }));
          if (mode === 'streaming') {
            attachSuperAdminListeners();
          } else if (mode === 'rest-only') {
            await hydrateSuperAdminViaRest();
          }
        } else {
          const activeCompanyId = userDocData.company_id;
          const resolvedCompany: Company = companyDocData || {
            id: activeCompanyId,
            name: `${userDocData.name} Fleet`,
            slug: activeCompanyId,
            business_type: 'Car Rental',
            tin_number: '100000000',
            phone: userDocData.phone,
            email: userDocData.email,
            city: 'Kigali',
            country: 'Rwanda',
            currency: 'RWF',
            tier_id: 'starter',
            status: 'Trial',
            owner_name: userDocData.name,
            created_at: new Date().toISOString(),
          };

          setState((prev) => ({
            ...prev,
            isDemoMode: false,
            isAuthenticated: true,
            isFirebaseConnected: mode !== 'offline',
            currentUser: userDocData!,
            currentCompany: resolvedCompany,
            activeTierId: resolvedCompany.tier_id || 'starter',
            companies: [resolvedCompany],
            users: [userDocData!],
            staffInvites: [],
            quoteRequests: [],
            settings: { ...DEFAULT_COMPANY_SETTINGS, company_id: activeCompanyId },
            vehicles: [],
            drivers: [],
            bookings: mergeServerAndQueuedBookings(
              [],
              getQueuedBookingsSnapshot(activeCompanyId),
              activeCompanyId
            ),
            logs: [],
            customers: [],
            payments: [],
            maintenance: [],
            handovers: [],
            expenses: [],
            tasks: [],
            supportTickets: [],
            companySubscriptions: [],
          }));
          if (mode === 'streaming') {
            attachTenantListeners(fbUser.uid, fbUser.email || email, activeCompanyId, userDocData!.role);
          } else if (mode === 'rest-only') {
            await hydrateTenantViaRest(fbUser.email || email, activeCompanyId, userDocData!.role);
          }
        }
      } catch (err) {
        console.warn('Auth profile hydration notice:', err);
      }
    };

    syncSessionRef.current = syncSessionForUser;

    unsubscribeAuth = onAuthStateChanged(auth, (fbUser: FirebaseUser | null) => {
      void syncSessionForUser(fbUser);
    });

    const unsubscribeReconnect = onFirebaseReconnect(() => {
      if (auth.currentUser) {
        void syncSessionForUser(auth.currentUser).then(() => {
          void syncOfflineQueueRef.current?.();
        });
      } else {
        liteGetDocs(liteQuery(liteCollection(liteDb, 'platform_plans'), liteWhere('is_active', '==', true), liteLimit(10)))
          .then((snapshot) => {
            if (!snapshot.empty) {
              setState((prev) => ({
                ...prev,
                platformPlans: snapshot.docs.map((d) => d.data() as PlatformPlan),
                isFirebaseConnected: true,
              }));
            }
          })
          .catch(() => {});
      }
    });

    return () => {
      unsubscribeAuth();
      unsubscribeReconnect();
      clearActiveListeners();
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    const unsubscribeQueue = subscribeOfflineBookingQueue((entries) => {
      if (mounted) setOfflineBookingQueue(entries);
    });

    void getQueuedBookings().then((entries) => {
      if (!mounted) return;
      setOfflineBookingQueue(entries);
      if (entries.length > 0) {
        setState((prev) => ({
          ...prev,
          bookings: mergeServerAndQueuedBookings(prev.bookings, entries, prev.currentCompany.id),
        }));
      }
    });

    const handleOnlineOrSwFlush = () => {
      void syncOfflineQueueRef.current?.();
    };

    const handleSwMessage = (event: MessageEvent) => {
      if (event?.data?.type === 'MODOKALINKA_FLUSH_BOOKING_QUEUE') {
        handleOnlineOrSwFlush();
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnlineOrSwFlush);
    }
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
    }

    return () => {
      mounted = false;
      unsubscribeQueue();
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnlineOrSwFlush);
      }
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      }
    };
  }, []);

  const toggleTheme = () => {
    setState((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  };

  const setAccentColor = (themeId: string) => {
    setState((prev) => ({
      ...prev,
      accentColorId: themeId,
    }));
  };

  const setCurrency = (currency: AppCurrency) => {
    setGlobalCurrency(currency);
    setState((prev) => ({
      ...prev,
      currency,
    }));
  };

  const setLanguage = (language: AppLanguage) => {
    setGlobalLanguage(language);
    setState((prev) => ({
      ...prev,
      language,
    }));
  };

  const isLiveSyncEnabled = () => !state.isDemoMode && Boolean(auth.currentUser);
  const isLiveStorefrontSync = () =>
    isLiveSyncEnabled() || state.currentCompany.id !== INITIAL_COMPANY.id;

  const hasFinanceWriteRole = () =>
    ['owner', 'manager', 'accountant', 'superadmin'].includes(state.currentUser.role);

  const hasOtherActiveBookingToday = (
    vehicleId: string,
    excludeBookingId: string,
    bookingsList: Booking[] = state.bookings
  ): boolean => {
    const today = new Date().toISOString().split('T')[0];
    return bookingsList.some(
      (b) =>
        b.id !== excludeBookingId &&
        b.vehicle_id === vehicleId &&
        b.status !== 'Cancelled' &&
        b.status !== 'Completed' &&
        b.start_date <= today &&
        b.end_date >= today
    );
  };

  const buildPaymentFromBooking = (
    booking: Booking,
    overrideStatus?: PaymentRecordStatus,
    overrideAmount?: number
  ): PaymentRecord => {
    const depositPct = Number(state.settings.storefront_deposit_percent || 30);
    const derivedStatus: PaymentRecordStatus =
      overrideStatus ||
      (booking.payment_status === 'Fully Paid'
        ? 'Paid'
        : booking.payment_status === 'Deposit Paid (MoMo)'
        ? 'Partially Paid'
        : 'Pending');
    const derivedAmount =
      overrideAmount !== undefined
        ? overrideAmount
        : derivedStatus === 'Paid'
        ? booking.total_rwf || 0
        : derivedStatus === 'Partially Paid'
        ? Math.round(((booking.total_rwf || 0) * depositPct) / 100)
        : 0;
    const customerMatch = state.customers.find(
      (c) =>
        (booking.client_email && c.email?.toLowerCase() === booking.client_email.toLowerCase()) ||
        (booking.client_phone && c.phone === booking.client_phone)
    );

    return {
      id: generateUniqueId('pay'),
      company_id: booking.company_id || state.currentCompany.id,
      booking_id: booking.id,
      customer_name: booking.client_name,
      customer_phone: booking.client_phone,
      organization: customerMatch?.organization,
      amount_rwf: derivedAmount,
      expected_amount_rwf: booking.total_rwf || 0,
      payment_method: booking.payment_method || 'MTN Mobile Money',
      ebm_receipt_number:
        derivedStatus === 'Paid'
          ? `EBM-2026-${Math.floor(10000 + Math.random() * 90000)}`
          : undefined,
      date: new Date().toISOString().split('T')[0],
      status: derivedStatus,
      notes: `Auto-linked to booking #${booking.id}`,
      created_at: new Date().toISOString().split('T')[0],
    };
  };

  const ensurePaymentRecordForBooking = (
    booking: Booking,
    options?: { status?: PaymentRecordStatus; amountRwf?: number }
  ): PaymentRecord | null => {
    const existing = state.payments.find(
      (p) => p.booking_id === booking.id && p.status !== 'Refunded'
    );
    if (existing) return existing;
    if (!state.isDemoMode && !(isLiveSyncEnabled() && hasFinanceWriteRole())) {
      return null;
    }
    const newPayment = buildPaymentFromBooking(booking, options?.status, options?.amountRwf);
    if (isLiveSyncEnabled() && hasFinanceWriteRole()) {
      setDoc(doc(db, 'payments', newPayment.id), cleanForFirestore(newPayment)).catch((err) =>
        handleFirestoreError(err, OperationType.CREATE, `payments/${newPayment.id}`)
      );
    }
    setState((prev) => ({
      ...prev,
      payments: prev.payments.some((p) => p.booking_id === booking.id && p.status !== 'Refunded')
        ? prev.payments
        : [newPayment, ...prev.payments],
    }));
    return newPayment;
  };

  const syncLinkedBookingPaymentStatus = (
    bookingId: string,
    paymentsList: PaymentRecord[]
  ) => {
    const booking = state.bookings.find((b) => b.id === bookingId);
    if (!booking) return;
    const activePayments = paymentsList.filter(
      (p) => p.booking_id === bookingId && p.status !== 'Refunded'
    );
    const totalPaid = activePayments.reduce(
      (sum, p) =>
        p.status === 'Paid' || p.status === 'Partially Paid' ? sum + (p.amount_rwf || 0) : sum,
      0
    );
    const anyMarkedPaid = activePayments.some((p) => p.status === 'Paid');
    const nextBookingPaymentStatus: PaymentStatus =
      anyMarkedPaid || ((booking.total_rwf || 0) > 0 && totalPaid >= booking.total_rwf)
        ? 'Fully Paid'
        : totalPaid > 0
        ? 'Deposit Paid (MoMo)'
        : 'Pending Payment';

    if (booking.payment_status === nextBookingPaymentStatus) return;

    if (isLiveSyncEnabled() && (booking.status !== 'Completed' || hasFinanceWriteRole())) {
      updateDoc(doc(db, 'bookings', bookingId), { payment_status: nextBookingPaymentStatus }).catch((err) =>
        handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`)
      );
    }
    setState((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) =>
        b.id === bookingId ? { ...b, payment_status: nextBookingPaymentStatus } : b
      ),
    }));
  };

  const emitPaymentConfirmationNotification = (
    payment: PaymentRecord,
    bookingOverride?: Booking
  ) => {
    const booking =
      bookingOverride || state.bookings.find((b) => b.id === payment.booking_id);
    const matchedCustomer = state.customers.find(
      (c) =>
        (booking?.client_email && c.email?.toLowerCase() === booking.client_email.toLowerCase()) ||
        (payment.customer_phone && c.phone === payment.customer_phone) ||
        c.name.toLowerCase() === payment.customer_name.toLowerCase()
    );
    const recipientEmail = booking?.client_email || matchedCustomer?.email;
    if (!recipientEmail) return;

    void emitOperationalEvent({
      eventKey: 'payment.confirmed',
      recipientName: booking?.client_name || payment.customer_name,
      recipientEmail,
      bookingId: payment.booking_id,
      variables: {
        booking_id: payment.booking_id,
        amount_rwf: `${(payment.amount_rwf || 0).toLocaleString()} RWF`,
        payment_method: payment.payment_method,
        receipt_number: payment.ebm_receipt_number || payment.id,
      },
    });
  };

  const addBooking = async (
    newBooking: Omit<Booking, 'id' | 'created_at' | 'dispatch_status'>
  ): Promise<{ success: boolean; error?: string; booking?: Booking; queuedOffline?: boolean }> => {
    const companyId = newBooking.company_id || state.currentCompany.id;
    const turnaroundBufferHours = state.settings.turnaround_buffer_hours ?? 1;

    const recordAttemptLog = (reasonText: string) => {
      const attemptLog: ActivityLog = {
        id: generateUniqueId('log'),
        company_id: companyId,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        action: 'Booking Conflict Prevented',
        details: `${newBooking.client_name} (${newBooking.start_date}–${newBooking.end_date}) blocked: ${reasonText}`,
        category: 'booking',
      };
      if (isLiveSyncEnabled()) {
        setDoc(doc(db, 'activity_logs', attemptLog.id), cleanForFirestore(attemptLog)).catch(() => {});
      }
      setState((prev) => ({
        ...prev,
        logs: [attemptLog, ...prev.logs].slice(0, 50),
      }));
    };

    // 1. Physical vehicle & statutory document validity guard
    const targetVehCheck = state.vehicles.find((v) => v.id === newBooking.vehicle_id);
    if (targetVehCheck) {
      if (targetVehCheck.status === 'Archived' || targetVehCheck.is_archived) {
        const msg = `${targetVehCheck.model_name} (${targetVehCheck.plate_number}) is archived and cannot be booked.`;
        recordAttemptLog(msg);
        return { success: false, error: msg };
      }
      if (targetVehCheck.insurance_expiry && targetVehCheck.insurance_expiry < (newBooking.end_date || newBooking.start_date)) {
        const msg = `${targetVehCheck.plate_number} insurance expires ${targetVehCheck.insurance_expiry} before trip ends.`;
        recordAttemptLog(msg);
        return { success: false, error: msg };
      }
      if (
        targetVehCheck.controle_technique_expiry &&
        targetVehCheck.controle_technique_expiry < (newBooking.end_date || newBooking.start_date)
      ) {
        const msg = `${targetVehCheck.plate_number} Contrôle Technique expires ${targetVehCheck.controle_technique_expiry} before trip ends.`;
        recordAttemptLog(msg);
        return { success: false, error: msg };
      }
    }

    // 1b. Self-drive license & identity enforcement (online & offline bookings)
    const isSelfDriveRequest = isSelfDriveBookingMode({
      rentalMode: newBooking.rental_mode,
      serviceType: newBooking.service_type,
    });
    const licenseValidation = validateSelfDriveCredentials({
      isSelfDrive: isSelfDriveRequest,
      licenseNumber: newBooking.driver_license_number,
      licenseExpiry: newBooking.driver_license_expiry,
      idNumber: newBooking.customer_id_number,
      startDate: newBooking.start_date,
      endDate: newBooking.end_date,
      licensePhotoUrl: newBooking.driver_license_photo_url,
    });
    if (!licenseValidation.valid) {
      const msg =
        licenseValidation.summaryMessage ||
        'Valid unexpired driving license and National ID/Passport are required for self-drive bookings.';
      recordAttemptLog(msg);
      return { success: false, error: msg };
    }

    // 2. Local Collision Guard check (against cached + queued offline bookings, turnaround buffer & active maintenance)
    const collision = checkBookingCollision(
      newBooking.vehicle_id,
      newBooking.start_date,
      newBooking.end_date,
      state.bookings,
      undefined,
      state.maintenance,
      {
        pickupTime: newBooking.pickup_time,
        serviceType: newBooking.service_type,
        destination: newBooking.destination,
        turnaroundBufferHours,
      }
    );

    if (collision.hasCollision) {
      const reasonMsg =
        collision.conflictReason || 'Collision detected: Vehicle is already booked during these dates.';
      recordAttemptLog(reasonMsg);
      return {
        success: false,
        error: reasonMsg,
      };
    }

    const normalizedDriverId =
      newBooking.driver_id && newBooking.driver_id.trim().length > 0
        ? newBooking.driver_id.trim()
        : 'unassigned';
    const inferredService = inferBookingServiceType({
      ...newBooking,
      id: 'tmp',
      dispatch_status: 'Unassigned',
      created_at: new Date().toISOString(),
    });
    const hasSpecificDriver = normalizedDriverId !== 'unassigned' && normalizedDriverId !== '';
    const initialDispatchStatus: CanonicalDispatchStatus = hasSpecificDriver
      ? 'Awaiting acceptance'
      : 'Unassigned';

    const normalizedLicenseNumber = normalizeDocumentIdentifier(newBooking.driver_license_number);
    const normalizedIdNumber = normalizeDocumentIdentifier(newBooking.customer_id_number);
    const normalizedLicenseExpiry = (newBooking.driver_license_expiry || '').trim();
    const normalizedPhotoUrl = (newBooking.driver_license_photo_url || '').trim();

    const createdBooking: Booking = {
      ...newBooking,
      company_id: companyId,
      driver_id: isSelfDriveRequest ? 'unassigned' : normalizedDriverId,
      rental_mode: newBooking.rental_mode || (isSelfDriveRequest ? 'Self-Drive' : 'Chauffeur Driven'),
      service_type: newBooking.service_type || inferredService,
      driver_license_number: normalizedLicenseNumber || undefined,
      driver_license_expiry: normalizedLicenseExpiry || undefined,
      customer_id_number: normalizedIdNumber || undefined,
      driver_license_photo_url: normalizedPhotoUrl || undefined,
      driver_license_verified: newBooking.driver_license_verified ?? false,
      id: generateUniqueId('bk'),
      dispatch_status: initialDispatchStatus,
      created_at: new Date().toISOString(),
    };

    const newLog: ActivityLog = {
      id: generateUniqueId('log'),
      company_id: companyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: 'Booking Created',
      details: `${createdBooking.client_name} reserved vehicle (${createdBooking.destination}) from ${createdBooking.start_date} to ${createdBooking.end_date}.`,
      category: 'booking',
    };

    const today = new Date().toISOString().split('T')[0];
    const isStartingToday = createdBooking.start_date <= today && createdBooking.end_date >= today;

    let createdAssignment: DispatchAssignment | null = null;
    let createdAssignEvent: DispatchEventRecord | null = null;
    const assignedDriver = hasSpecificDriver
      ? state.drivers.find((d) => d.id === normalizedDriverId)
      : undefined;
    const bookedVeh = state.vehicles.find((v) => v.id === createdBooking.vehicle_id);

    if (hasSpecificDriver && assignedDriver) {
      const nowIso = new Date().toISOString();
      createdAssignment = {
        id: generateUniqueId('asg'),
        company_id: companyId,
        booking_id: createdBooking.id,
        vehicle_id: createdBooking.vehicle_id,
        driver_id: assignedDriver.id,
        branch_id: createdBooking.branch_id || bookedVeh?.branch_id,
        service_type: createdBooking.service_type || inferredService,
        status: 'Awaiting acceptance',
        assigned_by: state.currentUser.name,
        assigned_at: nowIso,
        driver_can_view_customer_phone: state.settings.driver_can_view_customer_phone !== false,
        updated_at: nowIso,
      };
      createdAssignEvent = buildDispatchEventRecord({
        companyId,
        bookingId: createdBooking.id,
        assignmentId: createdAssignment.id,
        vehicleId: createdBooking.vehicle_id,
        driverId: assignedDriver.id,
        eventType: 'assigned',
        fromStatus: 'Unassigned',
        toStatus: 'Awaiting acceptance',
        actorName: state.currentUser.name,
        actorRole: state.currentUser.role,
        reason: `Assigned ${bookedVeh?.plate_number || 'Vehicle'} & ${assignedDriver.name}`,
      });
    }

    const createdPayment: PaymentRecord | null =
      state.isDemoMode || (isLiveSyncEnabled() && hasFinanceWriteRole())
        ? buildPaymentFromBooking(createdBooking)
        : null;

    const queueEntryAndUpdateLocalState = async (): Promise<{
      success: boolean;
      booking: Booking;
      queuedOffline: boolean;
    }> => {
      const queuedLog: ActivityLog = {
        ...newLog,
        action: 'Booking Queued Offline',
        details: `${createdBooking.client_name} (${createdBooking.start_date}–${createdBooking.end_date}) saved in IndexedDB queue pending internet reconnection.`,
      };
      await enqueueOfflineBooking({
        queueId: generateUniqueId('qbk'),
        bookingId: createdBooking.id,
        companyId,
        bookingData: createdBooking,
        assignmentData: createdAssignment,
        dispatchEventData: createdAssignEvent,
        paymentData: createdPayment,
        vehicleStartsToday: isStartingToday,
        createdAt: createdBooking.created_at,
      });

      setState((prev) => ({
        ...prev,
        bookings: [createdBooking, ...prev.bookings],
        vehicles: prev.vehicles.map((v) =>
          v.id === createdBooking.vehicle_id && isStartingToday
            ? { ...v, status: 'Booked' as VehicleStatus }
            : v
        ),
        payments: createdPayment ? [createdPayment, ...prev.payments] : prev.payments,
        dispatchAssignments: createdAssignment
          ? [createdAssignment, ...prev.dispatchAssignments]
          : prev.dispatchAssignments,
        dispatchEvents: createdAssignEvent
          ? [createdAssignEvent, ...prev.dispatchEvents].slice(0, 250)
          : prev.dispatchEvents,
        logs: [queuedLog, ...prev.logs].slice(0, 50),
      }));

      return { success: true, booking: createdBooking, queuedOffline: true };
    };

    // 3. Atomic Firestore write OR IndexedDB offline-first queuing on unstable/offline network
    if (isLiveStorefrontSync()) {
      const isBrowserOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
      const isTransportOffline = getFirestoreTransportMode() === 'offline';

      if (isBrowserOffline || isTransportOffline) {
        return await queueEntryAndUpdateLocalState();
      }

      try {
        await commitAtomicBooking({
          bookingId: createdBooking.id,
          bookingData: cleanForFirestore(createdBooking),
          vehicleId: createdBooking.vehicle_id,
          companyId,
          startDate: createdBooking.start_date,
          endDate: createdBooking.end_date,
          status: createdBooking.status,
          existingBookingsForVehicle: state.bookings.filter((b) => b.vehicle_id === createdBooking.vehicle_id),
        });

        if (isLiveSyncEnabled()) {
          setDoc(doc(db, 'activity_logs', newLog.id), cleanForFirestore(newLog)).catch((err) =>
            handleFirestoreError(err, OperationType.CREATE, `activity_logs/${newLog.id}`)
          );
          if (isStartingToday) {
            updateDoc(doc(db, 'vehicles', createdBooking.vehicle_id), { status: 'Booked' }).catch(() => {});
          }
          if (createdAssignment && createdAssignEvent) {
            void smartWriteBatch([
              {
                type: 'set',
                collectionName: 'dispatch_assignments',
                docId: createdAssignment.id,
                data: cleanForFirestore(createdAssignment),
              },
              {
                type: 'set',
                collectionName: 'dispatch_events',
                docId: createdAssignEvent.id,
                data: cleanForFirestore(createdAssignEvent),
              },
            ]).catch(() => {});
          }
          if (createdPayment && hasFinanceWriteRole()) {
            setDoc(doc(db, 'payments', createdPayment.id), cleanForFirestore(createdPayment)).catch((err) =>
              handleFirestoreError(err, OperationType.CREATE, `payments/${createdPayment.id}`)
            );
          }
        }
      } catch (err: any) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('BOOKING_CONFLICT:')) {
          const cleanConflict = msg.replace(/^.*BOOKING_CONFLICT:\s*/, '');
          recordAttemptLog(cleanConflict);
          return {
            success: false,
            error: cleanConflict,
          };
        }
        if (isTransientOfflineError(err)) {
          return await queueEntryAndUpdateLocalState();
        }
        console.warn('Firestore atomic booking notice:', err);
        return {
          success: false,
          error: 'Could not lock those dates cleanly. Please refresh availability and try again.',
        };
      }
    }

    // 4. Local state update after atomic commit succeeds (or in Demo Sandbox)
    setState((prev) => {
      const updatedVehicles = prev.vehicles.map((v) => {
        if (v.id === createdBooking.vehicle_id && isStartingToday) {
          return { ...v, status: 'Booked' as VehicleStatus };
        }
        return v;
      });

      return {
        ...prev,
        bookings: [createdBooking, ...prev.bookings],
        vehicles: updatedVehicles,
        payments: createdPayment ? [createdPayment, ...prev.payments] : prev.payments,
        dispatchAssignments: createdAssignment
          ? [createdAssignment, ...prev.dispatchAssignments]
          : prev.dispatchAssignments,
        dispatchEvents: createdAssignEvent
          ? [createdAssignEvent, ...prev.dispatchEvents].slice(0, 250)
          : prev.dispatchEvents,
        logs: [newLog, ...prev.logs].slice(0, 50),
      };
    });

    // 5. Fire decoupled operational events -> Notification Engine
    if (createdAssignment && assignedDriver) {
      void emitOperationalEvent({
        eventKey: 'dispatch.assigned',
        recipientName: assignedDriver.name,
        recipientEmail: assignedDriver.email,
        driverId: assignedDriver.id,
        bookingId: createdBooking.id,
        assignmentId: createdAssignment.id,
        inAppTitle: `New Dispatch Assignment #${createdBooking.id}`,
        inAppMessage: `${createdAssignment.service_type}: ${bookedVeh?.model_name || 'Vehicle'} (${bookedVeh?.plate_number || 'Fleet'}) • Pickup ${createdBooking.pickup_location || createdBooking.destination}.`,
        variables: {
          driver_name: assignedDriver.name,
          booking_id: createdBooking.id,
          service_type: createdAssignment.service_type,
          vehicle_model: bookedVeh?.model_name || 'Fleet Vehicle',
          plate_number: bookedVeh?.plate_number || 'TBD',
          pickup_location: createdBooking.pickup_location || createdBooking.destination,
          pickup_time: createdBooking.pickup_time || '09:00',
          destination: createdBooking.destination,
          start_date: createdBooking.start_date,
        },
      });
    }

    if (createdBooking.client_email) {
      void emitOperationalEvent({
        eventKey: createdBooking.status === 'Confirmed' ? 'booking.confirmed' : 'booking.request_received',
        recipientName: createdBooking.client_name,
        recipientEmail: createdBooking.client_email,
        bookingId: createdBooking.id,
        variables: {
          booking_id: createdBooking.id,
          vehicle_model: bookedVeh?.model_name || 'Fleet Vehicle',
          plate_number: bookedVeh?.plate_number || 'TBD',
          service_type: createdBooking.service_type || inferredService,
          pickup_location: createdBooking.pickup_location || createdBooking.destination,
          pickup_time: createdBooking.pickup_time || '09:00',
          destination: createdBooking.destination,
          start_date: createdBooking.start_date,
          end_date: createdBooking.end_date,
        },
      });
    }

    return { success: true, booking: createdBooking, queuedOffline: false };
  };

  const syncOfflineBookingQueue = async (): Promise<FlushQueueSummary> => {
    const snap = stateRef.current;
    const isLive = !snap.isDemoMode && Boolean(auth.currentUser);
    if (!isLive && snap.currentCompany.id === INITIAL_COMPANY.id) {
      return { processed: 0, syncedCount: 0, conflictCount: 0, retryCount: 0, syncedEntries: [] };
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { processed: 0, syncedCount: 0, conflictCount: 0, retryCount: 0, syncedEntries: [] };
    }

    setIsSyncingOfflineQueue(true);
    try {
      const mode = await ensureFirestoreStreaming(true);
      if (mode === 'offline') {
        return { processed: 0, syncedCount: 0, conflictCount: 0, retryCount: 0, syncedEntries: [] };
      }

      const summary = await flushOfflineBookingQueue({
        companyId: snap.currentCompany.id,
        syncEntry: async (entry) => {
          const bk = entry.bookingData;
          try {
            await commitAtomicBooking({
              bookingId: entry.bookingId,
              bookingData: cleanForFirestore(bk),
              vehicleId: bk.vehicle_id,
              companyId: entry.companyId,
              startDate: bk.start_date,
              endDate: bk.end_date,
              status: bk.status,
              existingBookingsForVehicle: stateRef.current.bookings.filter(
                (b) => b.vehicle_id === bk.vehicle_id && b.id !== entry.bookingId
              ),
            });

            if (auth.currentUser && !stateRef.current.isDemoMode) {
              const syncLog: ActivityLog = {
                id: generateUniqueId('log'),
                company_id: entry.companyId,
                timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                action: 'Offline Booking Synced',
                details: `${bk.client_name} (${bk.start_date}–${bk.end_date}) synced cleanly to cloud database.`,
                category: 'booking',
              };
              void setDoc(doc(db, 'activity_logs', syncLog.id), cleanForFirestore(syncLog)).catch(() => {});
              if (entry.vehicleStartsToday) {
                void updateDoc(doc(db, 'vehicles', bk.vehicle_id), { status: 'Booked' }).catch(() => {});
              }
              if (entry.assignmentData && entry.dispatchEventData) {
                void smartWriteBatch([
                  {
                    type: 'set',
                    collectionName: 'dispatch_assignments',
                    docId: entry.assignmentData.id,
                    data: cleanForFirestore(entry.assignmentData),
                  },
                  {
                    type: 'set',
                    collectionName: 'dispatch_events',
                    docId: entry.dispatchEventData.id,
                    data: cleanForFirestore(entry.dispatchEventData),
                  },
                ]).catch(() => {});
              }
              if (entry.paymentData && hasFinanceWriteRole()) {
                void setDoc(doc(db, 'payments', entry.paymentData.id), cleanForFirestore(entry.paymentData)).catch(() => {});
              }
              setState((prev) => ({
                ...prev,
                isFirebaseConnected: true,
                logs: [syncLog, ...prev.logs].slice(0, 50),
              }));
            }

            const syncedVeh = stateRef.current.vehicles.find((v) => v.id === bk.vehicle_id);
            const syncedDriver =
              entry.assignmentData &&
              stateRef.current.drivers.find((d) => d.id === entry.assignmentData?.driver_id);
            if (entry.assignmentData && syncedDriver) {
              void emitOperationalEvent({
                eventKey: 'dispatch.assigned',
                recipientName: syncedDriver.name,
                recipientEmail: syncedDriver.email,
                driverId: syncedDriver.id,
                bookingId: bk.id,
                assignmentId: entry.assignmentData.id,
                inAppTitle: `New Dispatch Assignment #${bk.id}`,
                inAppMessage: `${entry.assignmentData.service_type}: ${syncedVeh?.model_name || 'Vehicle'} (${syncedVeh?.plate_number || 'Fleet'}) • Pickup ${bk.pickup_location || bk.destination}.`,
                variables: {
                  driver_name: syncedDriver.name,
                  booking_id: bk.id,
                  service_type: entry.assignmentData.service_type,
                  vehicle_model: syncedVeh?.model_name || 'Fleet Vehicle',
                  plate_number: syncedVeh?.plate_number || 'TBD',
                  pickup_location: bk.pickup_location || bk.destination,
                  pickup_time: bk.pickup_time || '09:00',
                  destination: bk.destination,
                  start_date: bk.start_date,
                },
              });
            }
            if (bk.client_email) {
              void emitOperationalEvent({
                eventKey: bk.status === 'Confirmed' ? 'booking.confirmed' : 'booking.request_received',
                recipientName: bk.client_name,
                recipientEmail: bk.client_email,
                bookingId: bk.id,
                variables: {
                  booking_id: bk.id,
                  vehicle_model: syncedVeh?.model_name || 'Fleet Vehicle',
                  plate_number: syncedVeh?.plate_number || 'TBD',
                  service_type: bk.service_type || 'Chauffeur Transfer',
                  pickup_location: bk.pickup_location || bk.destination,
                  pickup_time: bk.pickup_time || '09:00',
                  destination: bk.destination,
                  start_date: bk.start_date,
                  end_date: bk.end_date,
                },
              });
            }

            return { status: 'synced' };
          } catch (err: any) {
            const msg = err instanceof Error ? err.message : String(err);
            if (msg.includes('BOOKING_CONFLICT:')) {
              return { status: 'conflict', error: msg.replace(/^.*BOOKING_CONFLICT:\s*/, '') };
            }
            return { status: 'retry', error: msg };
          }
        },
      });
      return summary;
    } finally {
      setIsSyncingOfflineQueue(false);
    }
  };

  syncOfflineQueueRef.current = syncOfflineBookingQueue;

  const discardQueuedOfflineBooking = async (queueId: string): Promise<void> => {
    const entry = offlineBookingQueue.find((q) => q.queueId === queueId);
    await removeQueuedBookingEntry(queueId);
    if (!entry) return;
    setState((prev) => ({
      ...prev,
      bookings: prev.bookings.filter((b) => b.id !== entry.bookingId),
      dispatchAssignments: entry.assignmentData
        ? prev.dispatchAssignments.filter((a) => a.id !== entry.assignmentData?.id)
        : prev.dispatchAssignments,
      payments: entry.paymentData
        ? prev.payments.filter((p) => p.id !== entry.paymentData?.id)
        : prev.payments,
    }));
  };

  const updateBookingStatus = (id: string, status: BookingStatus) => {
    const existingBooking = state.bookings.find((b) => b.id === id);
    if (!existingBooking) return;

    const now = new Date().toISOString();
    const today = now.split('T')[0];
    const companyId = existingBooking.company_id || state.currentCompany.id;
    const bookedVeh = state.vehicles.find((v) => v.id === existingBooking.vehicle_id);
    const assignedDrv = state.drivers.find((d) => d.id === existingBooking.driver_id);
    const openAssignment = state.dispatchAssignments.find(
      (a) =>
        a.booking_id === id &&
        !['Completed', 'Cancelled', 'Rejected', 'Failed'].includes(a.status)
    );

    const nextDispatchStatus: CanonicalDispatchStatus | undefined =
      status === 'Completed'
        ? 'Completed'
        : status === 'Cancelled'
        ? 'Cancelled'
        : undefined;

    const shouldMarkVehBooked =
      status === 'Confirmed' &&
      existingBooking.start_date <= today &&
      existingBooking.end_date >= today;
    const shouldReleaseVeh =
      (status === 'Completed' || status === 'Cancelled') &&
      bookedVeh?.status === 'Booked' &&
      !hasOtherActiveBookingToday(existingBooking.vehicle_id, id);

    if (isLiveSyncEnabled()) {
      try {
        const batchOps: SmartBatchOperation[] = [
          {
            type: 'update',
            collectionName: 'bookings',
            docId: id,
            data: cleanForFirestore({
              status,
              ...(nextDispatchStatus ? { dispatch_status: nextDispatchStatus } : {}),
            }),
          },
        ];
        if (openAssignment && nextDispatchStatus) {
          batchOps.push({
            type: 'update',
            collectionName: 'dispatch_assignments',
            docId: openAssignment.id,
            data: cleanForFirestore({
              status: nextDispatchStatus,
              updated_at: now,
              ...(nextDispatchStatus === 'Completed' ? { completed_at: now } : {}),
            }),
          });
        }
        if (shouldMarkVehBooked && bookedVeh) {
          batchOps.push({
            type: 'update',
            collectionName: 'vehicles',
            docId: bookedVeh.id,
            data: { status: 'Booked' },
          });
        } else if (shouldReleaseVeh && bookedVeh) {
          batchOps.push({
            type: 'update',
            collectionName: 'vehicles',
            docId: bookedVeh.id,
            data: { status: 'Available' },
          });
        }
        if ((status === 'Completed' || status === 'Cancelled') && assignedDrv) {
          batchOps.push({
            type: 'update',
            collectionName: 'drivers',
            docId: assignedDrv.id,
            data:
              status === 'Completed'
                ? { status: 'Available', trips_completed: (assignedDrv.trips_completed || 0) + 1 }
                : { status: 'Available' },
          });
        }
        void smartWriteBatch(batchOps).catch((err) =>
          handleFirestoreError(err, OperationType.UPDATE, `bookings/${id}`)
        );

        const action = status === 'Cancelled' || status === 'Completed' ? 'release' : 'upsert';
        void syncVehicleBookingLockSlot({
          vehicleId: existingBooking.vehicle_id,
          bookingId: id,
          action,
          companyId,
          slot:
            action === 'upsert'
              ? {
                  start_date: existingBooking.start_date,
                  end_date: existingBooking.end_date,
                  status,
                }
              : undefined,
        }).catch((err) => console.warn('Lock slot sync notice:', err));
      } catch (err) {
        console.warn('Firestore updateBookingStatus notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) =>
        b.id === id
          ? {
              ...b,
              status,
              ...(nextDispatchStatus ? { dispatch_status: nextDispatchStatus } : {}),
            }
          : b
      ),
      dispatchAssignments:
        openAssignment && nextDispatchStatus
          ? prev.dispatchAssignments.map((a) =>
              a.id === openAssignment.id
                ? {
                    ...a,
                    status: nextDispatchStatus,
                    updated_at: now,
                    ...(nextDispatchStatus === 'Completed' ? { completed_at: now } : {}),
                  }
                : a
            )
          : prev.dispatchAssignments,
      vehicles: prev.vehicles.map((v) => {
        if (v.id !== existingBooking.vehicle_id) return v;
        if (shouldMarkVehBooked) return { ...v, status: 'Booked' as VehicleStatus };
        if (shouldReleaseVeh) return { ...v, status: 'Available' as VehicleStatus };
        return v;
      }),
      drivers:
        (status === 'Completed' || status === 'Cancelled') && assignedDrv
          ? prev.drivers.map((d) =>
              d.id === assignedDrv.id
                ? {
                    ...d,
                    status: 'Available' as DriverStatus,
                    ...(status === 'Completed' ? { trips_completed: (d.trips_completed || 0) + 1 } : {}),
                  }
                : d
            )
          : prev.drivers,
    }));

    if (status === 'Confirmed' || status === 'Completed') {
      ensurePaymentRecordForBooking({ ...existingBooking, status });
    }

    if (existingBooking.client_email && existingBooking.status !== status) {
      if (status === 'Confirmed') {
        void emitOperationalEvent({
          eventKey: 'booking.confirmed',
          recipientName: existingBooking.client_name,
          recipientEmail: existingBooking.client_email,
          bookingId: existingBooking.id,
          variables: {
            booking_id: existingBooking.id,
            vehicle_model: bookedVeh?.model_name || 'Fleet Vehicle',
            plate_number: bookedVeh?.plate_number || 'TBD',
            service_type: existingBooking.service_type || inferBookingServiceType(existingBooking),
            pickup_location: existingBooking.pickup_location || existingBooking.destination,
            pickup_time: existingBooking.pickup_time || '09:00',
            destination: existingBooking.destination,
            start_date: existingBooking.start_date,
            end_date: existingBooking.end_date,
          },
        });
      } else if (status === 'Completed') {
        void emitOperationalEvent({
          eventKey: 'trip.completed',
          recipientName: existingBooking.client_name,
          recipientEmail: existingBooking.client_email,
          bookingId: existingBooking.id,
          variables: {
            booking_id: existingBooking.id,
            driver_name: assignedDrv?.name || 'Your Chauffeur',
            vehicle_model: bookedVeh?.model_name || 'Assigned Vehicle',
            plate_number: bookedVeh?.plate_number || 'N/A',
            pickup_location: existingBooking.pickup_location || existingBooking.destination,
            destination: existingBooking.destination,
          },
        });
      } else if (status === 'Cancelled') {
        void emitOperationalEvent({
          eventKey: 'booking.cancelled',
          recipientName: existingBooking.client_name,
          recipientEmail: existingBooking.client_email,
          bookingId: existingBooking.id,
          variables: {
            booking_id: existingBooking.id,
            reason: 'Cancelled by fleet operations',
          },
        });
      }
    }
  };

  const rescheduleBooking = async (
    bookingId: string,
    nextVehicleId: string,
    nextStartDate: string,
    nextEndDate: string,
    reason?: string,
    overrideTotalRwf?: number,
    nextPickupTime?: string
  ): Promise<{ success: boolean; error?: string }> => {
    const existing = state.bookings.find((b) => b.id === bookingId);
    if (!existing) {
      return { success: false, error: 'Booking not found.' };
    }
    if (!nextStartDate || !nextEndDate || nextStartDate > nextEndDate) {
      return { success: false, error: 'Return date must be on or after pickup date.' };
    }

    const turnaroundBufferHours = state.settings.turnaround_buffer_hours ?? 1;
    const effectivePickupTime = nextPickupTime !== undefined ? nextPickupTime : existing.pickup_time;

    const collision = checkBookingCollision(
      nextVehicleId,
      nextStartDate,
      nextEndDate,
      state.bookings,
      bookingId,
      state.maintenance,
      {
        pickupTime: effectivePickupTime,
        serviceType: existing.service_type,
        destination: existing.destination,
        turnaroundBufferHours,
      }
    );
    if (collision.hasCollision) {
      return {
        success: false,
        error: collision.conflictReason || 'Selected dates conflict with another booking or garage schedule.',
      };
    }

    if (existing.driver_id && existing.driver_id !== 'unassigned') {
      const driverCollision = checkDriverCollision(
        existing.driver_id,
        nextStartDate,
        nextEndDate,
        state.bookings,
        bookingId,
        {
          pickupTime: effectivePickupTime,
          serviceType: existing.service_type,
          destination: existing.destination,
          turnaroundBufferHours,
        }
      );
      if (driverCollision.hasCollision) {
        return {
          success: false,
          error: `Assigned driver has another booking (${driverCollision.conflictingBooking?.client_name || 'conflict'}) during those dates.`,
        };
      }
    }

    const targetVeh = state.vehicles.find((v) => v.id === nextVehicleId);
    const days = Math.max(1, calculateDays(nextStartDate, nextEndDate));
    const recalculatedTotal =
      overrideTotalRwf !== undefined && overrideTotalRwf >= 0
        ? overrideTotalRwf
        : targetVeh
        ? days * targetVeh.daily_rate_rwf
        : existing.total_rwf;

    const prevVeh = state.vehicles.find((v) => v.id === existing.vehicle_id);
    const snapshot = `Prev: ${existing.start_date}..${existing.end_date}${
      existing.pickup_time ? ` @${existing.pickup_time}` : ''
    }${prevVeh ? ` (${prevVeh.plate_number})` : ''}, ${(existing.total_rwf || 0).toLocaleString()} RWF`;
    const combinedNote = reason?.trim()
      ? `${existing.notes ? `${existing.notes} | ` : ''}Rescheduled (${snapshot}): ${reason.trim()}`
      : `${existing.notes ? `${existing.notes} | ` : ''}Rescheduled (${snapshot})`;

    const updates: Partial<Booking> = {
      vehicle_id: nextVehicleId,
      start_date: nextStartDate,
      end_date: nextEndDate,
      total_rwf: recalculatedTotal,
      ...(effectivePickupTime ? { pickup_time: effectivePickupTime } : {}),
      notes: combinedNote.slice(0, 495),
    };

    const companyId = existing.company_id || state.currentCompany.id;
    const today = getTodayIso();
    const isActiveTodayNew =
      existing.status !== 'Cancelled' &&
      existing.status !== 'Completed' &&
      nextStartDate <= today &&
      nextEndDate >= today;

    const openAssignment = state.dispatchAssignments.find(
      (a) =>
        a.booking_id === bookingId &&
        !['Completed', 'Cancelled', 'Rejected', 'Failed'].includes(a.status)
    );

    const newLog: ActivityLog = {
      id: generateUniqueId('log'),
      company_id: companyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: 'Booking Rescheduled',
      details: `#${existing.id} (${existing.client_name}) moved to ${nextStartDate} – ${nextEndDate}${
        targetVeh ? ` on ${targetVeh.plate_number}` : ''
      }.${reason ? ` Reason: ${reason}` : ''}`,
      category: 'booking',
    };

    if (isLiveSyncEnabled()) {
      try {
        await updateDoc(doc(db, 'bookings', bookingId), cleanForFirestore(updates));
        if (openAssignment && openAssignment.vehicle_id !== nextVehicleId) {
          await updateDoc(doc(db, 'dispatch_assignments', openAssignment.id), {
            vehicle_id: nextVehicleId,
            updated_at: new Date().toISOString(),
          }).catch(() => {});
        }
        if (existing.vehicle_id !== nextVehicleId) {
          await syncVehicleBookingLockSlot({
            vehicleId: existing.vehicle_id,
            bookingId,
            action: 'release',
            companyId,
          }).catch(() => {});
        }
        await syncVehicleBookingLockSlot({
          vehicleId: nextVehicleId,
          bookingId,
          action:
            existing.status === 'Cancelled' || existing.status === 'Completed' ? 'release' : 'upsert',
          companyId,
          slot: {
            start_date: nextStartDate,
            end_date: nextEndDate,
            status: existing.status,
          },
        }).catch(() => {});
        void setDoc(doc(db, 'activity_logs', newLog.id), cleanForFirestore(newLog)).catch(() => {});
      } catch (err) {
        console.warn('Firestore rescheduleBooking notice:', err);
        return {
          success: false,
          error: 'Could not save rescheduled booking dates.',
        };
      }
    }

    setState((prev) => {
      const updatedBookings = prev.bookings.map((b) =>
        b.id === bookingId ? { ...b, ...updates } : b
      );
      const oldVehicleStillBookedToday = hasOtherActiveBookingToday(
        existing.vehicle_id,
        bookingId,
        updatedBookings
      );
      return {
        ...prev,
        bookings: updatedBookings,
        dispatchAssignments: openAssignment
          ? prev.dispatchAssignments.map((a) =>
              a.id === openAssignment.id
                ? { ...a, vehicle_id: nextVehicleId, updated_at: new Date().toISOString() }
                : a
            )
          : prev.dispatchAssignments,
        vehicles: prev.vehicles.map((v) => {
          if (v.id === nextVehicleId && isActiveTodayNew && v.status === 'Available') {
            return { ...v, status: 'Booked' as VehicleStatus };
          }
          if (
            v.id === existing.vehicle_id &&
            v.id !== nextVehicleId &&
            v.status === 'Booked' &&
            !oldVehicleStillBookedToday
          ) {
            return { ...v, status: 'Available' as VehicleStatus };
          }
          return v;
        }),
        logs: [newLog, ...prev.logs].slice(0, 50),
      };
    });

    if (existing.client_email) {
      void emitOperationalEvent({
        eventKey: 'booking.changed',
        recipientName: existing.client_name,
        recipientEmail: existing.client_email,
        bookingId: existing.id,
        variables: {
          booking_id: existing.id,
          vehicle_model: targetVeh?.model_name || 'Assigned Vehicle',
          plate_number: targetVeh?.plate_number || 'TBD',
          start_date: nextStartDate,
          end_date: nextEndDate,
          reason: reason || 'Schedule adjusted by fleet operations',
        },
      });
    }

    return { success: true };
  };

  const updateBooking = (id: string, updates: Partial<Booking>) => {
    const existingBooking = state.bookings.find((b) => b.id === id);

    if (isLiveSyncEnabled()) {
      try {
        updateDoc(doc(db, 'bookings', id), cleanForFirestore(updates)).catch((err) =>
          handleFirestoreError(err, OperationType.UPDATE, `bookings/${id}`)
        );
        if (existingBooking && (updates.start_date || updates.end_date || updates.status)) {
          const nextStatus = updates.status || existingBooking.status;
          const action = nextStatus === 'Cancelled' || nextStatus === 'Completed' ? 'release' : 'upsert';
          void syncVehicleBookingLockSlot({
            vehicleId: existingBooking.vehicle_id,
            bookingId: id,
            action,
            companyId: existingBooking.company_id || state.currentCompany.id,
            slot:
              action === 'upsert'
                ? {
                    start_date: updates.start_date || existingBooking.start_date,
                    end_date: updates.end_date || existingBooking.end_date,
                    status: nextStatus,
                  }
                : undefined,
          }).catch((err) => console.warn('Lock slot update notice:', err));
        }
      } catch (err) {
        console.warn('Firestore updateBooking notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) => (b.id === id ? { ...b, ...updates } : b)),
    }));

    // Synchronize linked PaymentRecord & customer notification if payment_status changed from BookingsView
    if (
      existingBooking &&
      updates.payment_status &&
      updates.payment_status !== existingBooking.payment_status &&
      (state.isDemoMode || (isLiveSyncEnabled() && hasFinanceWriteRole()))
    ) {
      const targetPayStatus: PaymentRecordStatus =
        updates.payment_status === 'Fully Paid'
          ? 'Paid'
          : updates.payment_status === 'Deposit Paid (MoMo)'
          ? 'Partially Paid'
          : 'Pending';
      const existingPayment = state.payments.find(
        (p) => p.booking_id === id && p.status !== 'Refunded'
      );
      if (existingPayment) {
        const depositPct = Number(state.settings.storefront_deposit_percent || 30);
        const nextAmount =
          targetPayStatus === 'Paid'
            ? existingPayment.expected_amount_rwf || existingBooking.total_rwf
            : targetPayStatus === 'Partially Paid'
            ? Math.round(((existingBooking.total_rwf || 0) * depositPct) / 100)
            : 0;
        updatePaymentStatus(existingPayment.id, targetPayStatus, nextAmount);
      } else {
        const created = ensurePaymentRecordForBooking({
          ...existingBooking,
          ...updates,
        });
        if (created && (created.status === 'Paid' || created.status === 'Partially Paid')) {
          emitPaymentConfirmationNotification(created, { ...existingBooking, ...updates });
        }
      }
    }
  };

  const deleteBooking = (id: string): { success: boolean; error?: string } => {
    const existingBooking = state.bookings.find((b) => b.id === id);
    if (!existingBooking) return { success: false, error: 'Booking not found.' };

    const hasCollectedPayment = state.payments.some(
      (p) =>
        p.booking_id === id &&
        (p.status === 'Paid' || p.status === 'Partially Paid') &&
        (p.amount_rwf || 0) > 0
    );
    if (existingBooking.status === 'In Progress' || existingBooking.status === 'Completed' || hasCollectedPayment) {
      return {
        success: false,
        error:
          'Active, completed, or paid bookings cannot be permanently deleted. Cancel the booking instead to preserve financial audit records.',
      };
    }

    const companyId = existingBooking.company_id || state.currentCompany.id;
    const delLog: ActivityLog = {
      id: generateUniqueId('log'),
      company_id: companyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: 'Booking Deleted',
      details: `Removed unpaid booking #${existingBooking.id} (${existingBooking.client_name}).`,
      category: 'booking',
    };

    if (isLiveSyncEnabled()) {
      try {
        deleteDoc(doc(db, 'bookings', id)).catch((err) =>
          handleFirestoreError(err, OperationType.DELETE, `bookings/${id}`)
        );
        setDoc(doc(db, 'activity_logs', delLog.id), cleanForFirestore(delLog)).catch(() => {});
        void syncVehicleBookingLockSlot({
          vehicleId: existingBooking.vehicle_id,
          bookingId: id,
          action: 'release',
          companyId,
        }).catch((err) => console.warn('Lock slot release notice:', err));
      } catch (err) {
        console.warn('Firestore deleteBooking notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      bookings: prev.bookings.filter((b) => b.id !== id),
      logs: [delLog, ...prev.logs].slice(0, 50),
    }));
    return { success: true };
  };

  const dispatchDriverSMS = (bookingId: string, language: 'RW' | 'EN' = 'RW') => {
    const booking = state.bookings.find((b) => b.id === bookingId);
    if (!booking) return null;

    const driver = state.drivers.find((d) => d.id === booking.driver_id);
    const vehicle = state.vehicles.find((v) => v.id === booking.vehicle_id);

    if (!driver || !vehicle) return null;

    const smsData = generateDriverSMS({
      driver,
      vehicle,
      booking,
      language,
    });

    const companyId = booking.company_id || state.currentCompany.id;
    const newLog: ActivityLog = {
      id: `log-${Date.now()}`,
      company_id: companyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: `SMS Dispatched (${language === 'RW' ? 'Kinyarwanda' : 'English'})`,
      details: `Dispatched to ${driver.name} (${driver.phone}) for booking #${booking.id}.`,
      category: 'dispatch',
    };

    // Firestore writes
    if (isLiveSyncEnabled()) {
      try {
        updateDoc(doc(db, 'bookings', bookingId), { dispatch_status: 'Dispatched (SMS)' }).catch((err) =>
          handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`)
        );
        setDoc(doc(db, 'activity_logs', newLog.id), cleanForFirestore(newLog)).catch((err) =>
          handleFirestoreError(err, OperationType.CREATE, `activity_logs/${newLog.id}`)
        );
      } catch (err) {
        console.warn('Firestore dispatchDriverSMS notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) =>
        b.id === bookingId ? { ...b, dispatch_status: 'Dispatched (SMS)' } : b
      ),
      logs: [newLog, ...prev.logs].slice(0, 50),
    }));

    return smsData;
  };

  const acknowledgeDriverCheckin = (
    bookingId: string,
    targetStage?: 'Acknowledged by Driver' | 'Driver at Terminal' | 'Client Onboard'
  ) => {
    const booking = state.bookings.find((b) => b.id === bookingId);
    if (!booking) return;

    const driver = state.drivers.find((d) => d.id === booking.driver_id);

    let nextStage = targetStage;
    if (!nextStage) {
      if (booking.dispatch_status === 'Not Sent' || booking.dispatch_status === 'Dispatched (SMS)') {
        nextStage = 'Acknowledged by Driver';
      } else if (booking.dispatch_status === 'Acknowledged by Driver') {
        nextStage = 'Driver at Terminal';
      } else {
        nextStage = 'Client Onboard';
      }
    }

    const actionDescription =
      nextStage === 'Acknowledged by Driver'
        ? 'USSD Itinerary Acknowledged (*134#)'
        : nextStage === 'Driver at Terminal'
        ? 'Chauffeur Arrived at KIA Terminal'
        : 'Passenger Picked Up & Onboard';

    const companyId = booking.company_id || state.currentCompany.id;
    const newLog: ActivityLog = {
      id: `log-${Date.now()}`,
      company_id: companyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: actionDescription,
      details: `${driver?.name || 'Chauffeur'} confirmed: "${actionDescription}" for Booking #${booking.id} (${booking.client_name}).`,
      category: 'driver',
    };

    // Firestore writes
    if (isLiveSyncEnabled()) {
      try {
        updateDoc(doc(db, 'bookings', bookingId), {
          dispatch_status: nextStage!,
          status: nextStage === 'Client Onboard' ? 'In Progress' : booking.status,
        }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`));

        if (booking.driver_id) {
          updateDoc(doc(db, 'drivers', booking.driver_id), { status: 'On Trip' }).catch(() => {});
        }
        setDoc(doc(db, 'activity_logs', newLog.id), cleanForFirestore(newLog)).catch(() => {});
      } catch (err) {
        console.warn('Firestore acknowledge notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) =>
        b.id === bookingId
          ? {
              ...b,
              dispatch_status: nextStage!,
              status: nextStage === 'Client Onboard' ? 'In Progress' : b.status,
            }
          : b
      ),
      drivers: prev.drivers.map((d) =>
        d.id === booking.driver_id ? { ...d, status: 'On Trip' as DriverStatus } : d
      ),
      logs: [newLog, ...prev.logs].slice(0, 50),
    }));
  };

  const updateFlightStatus = (
    bookingId: string,
    flightStatus: 'On Time' | 'Delayed' | 'Landed' | 'Scheduled',
    delayMinutes: number = 45
  ) => {
    const booking = state.bookings.find((b) => b.id === bookingId);
    const driver = booking ? state.drivers.find((d) => d.id === booking.driver_id) : null;

    let logMessage = `Flight for Booking #${bookingId} updated to ${flightStatus}.`;
    if (flightStatus === 'Delayed' && booking && driver) {
      logMessage = `FLIGHT DELAY DETECTED: ${booking.flight_number || 'Flight'} delayed by ${delayMinutes}m. Chauffeur ${driver.name} notified via Africa's Talking to adjust KIA pickup window.`;
    }

    const companyId = booking?.company_id || state.currentCompany.id;
    const newLog: ActivityLog = {
      id: `log-${Date.now()}`,
      company_id: companyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: flightStatus === 'Delayed' ? 'Flight Delay Alert Dispatched' : 'Flight Status Updated',
      details: logMessage,
      category: 'booking',
    };

    if (isLiveSyncEnabled()) {
      try {
        updateDoc(doc(db, 'bookings', bookingId), {
          flight_status: flightStatus,
          flight_delay_minutes: flightStatus === 'Delayed' ? delayMinutes : 0,
        }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`));
        setDoc(doc(db, 'activity_logs', newLog.id), cleanForFirestore(newLog)).catch(() => {});
      } catch (err) {
        console.warn('Firestore flight update notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) =>
        b.id === bookingId
          ? {
              ...b,
              flight_status: flightStatus,
              flight_delay_minutes: flightStatus === 'Delayed' ? delayMinutes : undefined,
            }
          : b
      ),
      logs: [newLog, ...prev.logs],
    }));
  };

  const addVehicle = (
    vehicle: Omit<Vehicle, 'id'>
  ): { success: boolean; error?: string; vehicle?: Vehicle } => {
    const companyId = vehicle.company_id || state.currentCompany.id;
    const normalizedPlate = vehicle.plate_number.trim().toUpperCase();

    const activeCompanyVehicles = state.vehicles.filter(
      (v) =>
        (v.company_id || state.currentCompany.id) === companyId &&
        v.status !== 'Archived' &&
        !v.is_archived
    );

    const activePlan =
      state.platformPlans.find((p) => p.tier_key === state.activeTierId) ||
      SUBSCRIPTION_TIERS.find((t) => t.id === state.activeTierId);
    const maxVehicles = activePlan?.max_vehicles ?? 999;

    if (activeCompanyVehicles.length >= maxVehicles) {
      return {
        success: false,
        error: `Fleet limit reached (${activeCompanyVehicles.length}/${maxVehicles} vehicles on ${
          activePlan?.name || state.activeTierId
        } plan). Upgrade your plan or archive an inactive vehicle.`,
      };
    }

    const duplicatePlate = activeCompanyVehicles.find(
      (v) => v.plate_number.trim().toUpperCase() === normalizedPlate
    );
    if (duplicatePlate) {
      return {
        success: false,
        error: `Number plate ${normalizedPlate} is already registered to ${duplicatePlate.model_name}.`,
      };
    }

    const normalizedGallery = normalizeVehicleGallery(
      getVehicleGalleryImages(vehicle),
      vehicle.category
    );
    const cleanedDescription = vehicle.description?.trim().slice(0, 1000) || undefined;
    const cleanedFeatures = vehicle.features?.length
      ? vehicle.features.map((f) => f.trim().slice(0, 80)).filter(Boolean).slice(0, 12)
      : undefined;

    const newVehicle: Vehicle = {
      ...vehicle,
      plate_number: normalizedPlate,
      company_id: companyId,
      id: generateUniqueId('veh'),
      ownership_type: vehicle.ownership_type || 'Company Owned',
      image_url: normalizedGallery.image_url,
      gallery_urls: normalizedGallery.gallery_urls,
      description: cleanedDescription,
      features: cleanedFeatures,
    };

    const newLog: ActivityLog = {
      id: generateUniqueId('log'),
      company_id: companyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: 'Vehicle Registered',
      details: `Registered ${newVehicle.model_name} (${newVehicle.plate_number}) at ${newVehicle.daily_rate_rwf.toLocaleString()} RWF/day.`,
      category: 'fleet',
    };

    if (isLiveSyncEnabled()) {
      try {
        setDoc(doc(db, 'vehicles', newVehicle.id), cleanForFirestore(newVehicle)).catch((err) =>
          handleFirestoreError(err, OperationType.CREATE, `vehicles/${newVehicle.id}`)
        );
        setDoc(doc(db, 'activity_logs', newLog.id), cleanForFirestore(newLog)).catch(() => {});
      } catch (err) {
        console.warn('Firestore addVehicle notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      vehicles: [...prev.vehicles, newVehicle],
      logs: [newLog, ...prev.logs],
    }));

    return { success: true, vehicle: newVehicle };
  };

  const updateVehicle = (id: string, rawUpdates: Partial<Vehicle>) => {
    const target = state.vehicles.find((v) => v.id === id);
    const effectiveCategory = rawUpdates.category || target?.category || 'LandCruiser';

    const updates: Partial<Vehicle> = { ...rawUpdates };

    if (rawUpdates.gallery_urls !== undefined || rawUpdates.image_url !== undefined) {
      const candidateUrls =
        rawUpdates.gallery_urls !== undefined
          ? rawUpdates.gallery_urls
          : [
              rawUpdates.image_url || CATEGORY_DEFAULT_IMAGES[effectiveCategory],
              ...(target?.gallery_urls || []).slice(1),
            ];
      const normalizedGallery = normalizeVehicleGallery(candidateUrls, effectiveCategory);
      updates.image_url = normalizedGallery.image_url;
      updates.gallery_urls = normalizedGallery.gallery_urls;
    }

    if (rawUpdates.description !== undefined) {
      updates.description = rawUpdates.description.trim().slice(0, 1000);
    }

    if (rawUpdates.features !== undefined) {
      updates.features = rawUpdates.features
        .map((f) => f.trim().slice(0, 80))
        .filter(Boolean)
        .slice(0, 12);
    }

    const companyId = target?.company_id || state.currentCompany.id;
    const newLog: ActivityLog = {
      id: `log-${Date.now()}`,
      company_id: companyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: 'Vehicle Specs Updated',
      details: `Updated fleet records for ${updates.model_name || target?.model_name || 'Vehicle'} (${updates.plate_number || target?.plate_number || id}).`,
      category: 'fleet',
    };

    if (isLiveSyncEnabled()) {
      try {
        updateDoc(doc(db, 'vehicles', id), cleanForFirestore(updates)).catch((err) =>
          handleFirestoreError(err, OperationType.UPDATE, `vehicles/${id}`)
        );
        setDoc(doc(db, 'activity_logs', newLog.id), cleanForFirestore(newLog)).catch(() => {});
      } catch (err) {
        console.warn('Firestore updateVehicle notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      vehicles: prev.vehicles.map((v) => (v.id === id ? { ...v, ...updates } : v)),
      logs: [newLog, ...prev.logs],
    }));
  };

  const archiveVehicle = (id: string) => {
    const target = state.vehicles.find((v) => v.id === id);
    if (!target) return;
    const archivedAt = new Date().toISOString();
    const companyId = target.company_id || state.currentCompany.id;
    const updates: Partial<Vehicle> = {
      status: 'Archived',
      is_archived: true,
      archived_at: archivedAt,
    };
    const newLog: ActivityLog = {
      id: `log-${Date.now()}`,
      company_id: companyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: 'Vehicle Archived',
      details: `Archived ${target.model_name} (${target.plate_number}) — historical bookings and financial logs preserved.`,
      category: 'fleet',
    };

    if (isLiveSyncEnabled()) {
      updateDoc(doc(db, 'vehicles', id), cleanForFirestore(updates)).catch((err) =>
        handleFirestoreError(err, OperationType.UPDATE, `vehicles/${id}`)
      );
      setDoc(doc(db, 'activity_logs', newLog.id), cleanForFirestore(newLog)).catch(() => {});
    }

    setState((prev) => ({
      ...prev,
      vehicles: prev.vehicles.map((v) => (v.id === id ? { ...v, ...updates } : v)),
      logs: [newLog, ...prev.logs],
    }));
  };

  const restoreVehicle = (id: string) => {
    const target = state.vehicles.find((v) => v.id === id);
    if (!target) return;
    const companyId = target.company_id || state.currentCompany.id;
    const today = getTodayIso();
    const hasBookingToday = state.bookings.some(
      (b) =>
        b.vehicle_id === id &&
        b.status !== 'Cancelled' &&
        b.status !== 'Completed' &&
        b.start_date <= today &&
        b.end_date >= today
    );
    const restoredStatus: VehicleStatus = hasBookingToday ? 'Booked' : 'Available';
    const updates: Partial<Vehicle> = {
      status: restoredStatus,
      is_archived: false,
    };

    if (isLiveSyncEnabled()) {
      updateDoc(doc(db, 'vehicles', id), cleanForFirestore(updates)).catch((err) =>
        handleFirestoreError(err, OperationType.UPDATE, `vehicles/${id}`)
      );
    }

    setState((prev) => ({
      ...prev,
      vehicles: prev.vehicles.map((v) =>
        v.id === id ? { ...v, status: restoredStatus, is_archived: false, archived_at: undefined } : v
      ),
    }));
  };

  const deleteVehicle = (id: string) => {
    const target = state.vehicles.find((v) => v.id === id);
    const hasLinkedHistory =
      state.bookings.some((b) => b.vehicle_id === id) ||
      state.maintenance.some((m) => m.vehicle_id === id) ||
      state.expenses.some((e) => e.vehicle_id === id);

    if (hasLinkedHistory) {
      archiveVehicle(id);
      return;
    }

    const companyId = target?.company_id || state.currentCompany.id;
    const newLog: ActivityLog = {
      id: `log-${Date.now()}`,
      company_id: companyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: 'Vehicle Removed',
      details: `Removed unused vehicle ${target?.model_name || 'Vehicle'} (${target?.plate_number || id}) from fleet.`,
      category: 'fleet',
    };

    if (isLiveSyncEnabled()) {
      try {
        deleteDoc(doc(db, 'vehicles', id)).catch((err) =>
          handleFirestoreError(err, OperationType.DELETE, `vehicles/${id}`)
        );
        setDoc(doc(db, 'activity_logs', newLog.id), cleanForFirestore(newLog)).catch(() => {});
      } catch (err) {
        console.warn('Firestore deleteVehicle notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      vehicles: prev.vehicles.filter((v) => v.id !== id),
      logs: [newLog, ...prev.logs],
    }));
  };

  const updateVehicleStatus = (id: string, status: VehicleStatus) => {
    if (isLiveSyncEnabled()) {
      try {
        updateDoc(doc(db, 'vehicles', id), { status }).catch((err) =>
          handleFirestoreError(err, OperationType.UPDATE, `vehicles/${id}`)
        );
      } catch (err) {
        console.warn('Firestore updateVehicleStatus notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      vehicles: prev.vehicles.map((v) => (v.id === id ? { ...v, status } : v)),
    }));
  };

  const updateVehicleRate = (id: string, newRateRwf: number) => {
    const rate = Math.max(10000, newRateRwf);
    const target = state.vehicles.find((v) => v.id === id);
    const oldRate = target?.daily_rate_rwf || 0;
    const companyId = target?.company_id || state.currentCompany.id;

    const newLog: ActivityLog = {
      id: `log-${Date.now()}`,
      company_id: companyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: 'Rate Adjusted',
      details: `Adjusted daily rate for ${target?.model_name || 'Vehicle'} from ${oldRate.toLocaleString()} RWF to ${rate.toLocaleString()} RWF.`,
      category: 'fleet',
    };

    if (isLiveSyncEnabled()) {
      try {
        updateDoc(doc(db, 'vehicles', id), { daily_rate_rwf: rate }).catch((err) =>
          handleFirestoreError(err, OperationType.UPDATE, `vehicles/${id}`)
        );
        setDoc(doc(db, 'activity_logs', newLog.id), cleanForFirestore(newLog)).catch(() => {});
      } catch (err) {
        console.warn('Firestore updateVehicleRate notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      vehicles: prev.vehicles.map((v) => (v.id === id ? { ...v, daily_rate_rwf: rate } : v)),
      logs: [newLog, ...prev.logs],
    }));
  };

  const toggleVehicleMaintenance = (id: string, notes?: string) => {
    const target = state.vehicles.find((v) => v.id === id);
    const isCurrentlyMaintenance = target?.status === 'Maintenance';
    const newStatus: VehicleStatus = isCurrentlyMaintenance ? 'Available' : 'Maintenance';
    const companyId = target?.company_id || state.currentCompany.id;

    const newLog: ActivityLog = {
      id: `log-${Date.now()}`,
      company_id: companyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: isCurrentlyMaintenance ? 'Vehicle Cleared from Service' : 'Vehicle Sent to Maintenance',
      details: `${target?.model_name} (${target?.plate_number}) ${isCurrentlyMaintenance ? 'cleared for customer rental' : `grounded for workshop service${notes ? ` (${notes})` : ''}`}.`,
      category: 'fleet',
    };

    if (isLiveSyncEnabled()) {
      try {
        updateDoc(doc(db, 'vehicles', id), { status: newStatus }).catch((err) =>
          handleFirestoreError(err, OperationType.UPDATE, `vehicles/${id}`)
        );
        setDoc(doc(db, 'activity_logs', newLog.id), cleanForFirestore(newLog)).catch(() => {});
      } catch (err) {
        console.warn('Firestore toggleVehicleMaintenance notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      vehicles: prev.vehicles.map((v) => (v.id === id ? { ...v, status: newStatus } : v)),
      logs: [newLog, ...prev.logs],
    }));
  };

  const addDriver = (driver: Omit<Driver, 'id' | 'trips_completed' | 'rating'>) => {
    const companyId = driver.company_id || state.currentCompany.id;
    const newDriver: Driver = {
      ...driver,
      company_id: companyId,
      id: generateUniqueId('drv'),
      trips_completed: 0,
      rating: 5.0,
    };

    const newLog: ActivityLog = {
      id: generateUniqueId('log'),
      company_id: companyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: 'Driver Onboarded',
      details: `Onboarded ${newDriver.name} (${newDriver.language}).`,
      category: 'driver',
    };

    if (isLiveSyncEnabled()) {
      try {
        setDoc(doc(db, 'drivers', newDriver.id), cleanForFirestore(newDriver)).catch((err) =>
          handleFirestoreError(err, OperationType.CREATE, `drivers/${newDriver.id}`)
        );
        setDoc(doc(db, 'activity_logs', newLog.id), cleanForFirestore(newLog)).catch(() => {});
      } catch (err) {
        console.warn('Firestore addDriver notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      drivers: [...prev.drivers, newDriver],
      logs: [newLog, ...prev.logs],
    }));
  };

  const updateDriverStatus = (id: string, status: DriverStatus) => {
    if (isLiveSyncEnabled()) {
      try {
        updateDoc(doc(db, 'drivers', id), { status }).catch((err) =>
          handleFirestoreError(err, OperationType.UPDATE, `drivers/${id}`)
        );
      } catch (err) {
        console.warn('Firestore updateDriverStatus notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      drivers: prev.drivers.map((d) => (d.id === id ? { ...d, status } : d)),
    }));
  };

  const updateDriver = (id: string, updates: Partial<Driver>) => {
    const target = state.drivers.find((d) => d.id === id);
    const companyId = target?.company_id || state.currentCompany.id;
    const newLog: ActivityLog = {
      id: `log-${Date.now()}`,
      company_id: companyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: 'Driver Profile Updated',
      details: `Updated chauffeur record for ${target?.name || 'Driver'}.`,
      category: 'driver',
    };

    if (isLiveSyncEnabled()) {
      try {
        updateDoc(doc(db, 'drivers', id), cleanForFirestore(updates)).catch((err) =>
          handleFirestoreError(err, OperationType.UPDATE, `drivers/${id}`)
        );
        setDoc(doc(db, 'activity_logs', newLog.id), cleanForFirestore(newLog)).catch(() => {});
      } catch (err) {
        console.warn('Firestore updateDriver notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      drivers: prev.drivers.map((d) => (d.id === id ? { ...d, ...updates } : d)),
      logs: [newLog, ...prev.logs],
    }));
  };

  const deleteDriver = (id: string) => {
    const target = state.drivers.find((d) => d.id === id);
    const companyId = target?.company_id || state.currentCompany.id;
    const newLog: ActivityLog = {
      id: `log-${Date.now()}`,
      company_id: companyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: 'Driver Deactivated',
      details: `Deactivated chauffeur ${target?.name || 'Driver'} from active roster.`,
      category: 'driver',
    };

    if (isLiveSyncEnabled()) {
      try {
        deleteDoc(doc(db, 'drivers', id)).catch((err) =>
          handleFirestoreError(err, OperationType.DELETE, `drivers/${id}`)
        );
        setDoc(doc(db, 'activity_logs', newLog.id), cleanForFirestore(newLog)).catch(() => {});
      } catch (err) {
        console.warn('Firestore deleteDriver notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      drivers: prev.drivers.filter((d) => d.id !== id),
      logs: [newLog, ...prev.logs],
    }));
  };

  const completeDriverTrip = (bookingId: string) => {
    const booking = state.bookings.find((b) => b.id === bookingId);
    if (!booking) return;

    const now = new Date().toISOString();
    const companyId = booking.company_id || state.currentCompany.id;
    const bookedVeh = state.vehicles.find((v) => v.id === booking.vehicle_id);
    const curDriver = state.drivers.find((d) => d.id === booking.driver_id);
    const openAssignment = state.dispatchAssignments.find(
      (a) =>
        a.booking_id === bookingId &&
        !['Completed', 'Cancelled', 'Rejected', 'Failed'].includes(a.status)
    );
    const shouldReleaseVeh =
      Boolean(booking.vehicle_id) &&
      !hasOtherActiveBookingToday(booking.vehicle_id, bookingId);

    const completionEvent = buildDispatchEventRecord({
      companyId,
      bookingId: booking.id,
      assignmentId: openAssignment?.id,
      vehicleId: booking.vehicle_id,
      driverId: booking.driver_id,
      eventType: 'completed',
      fromStatus: normalizeDispatchStatus(booking.dispatch_status),
      toStatus: 'Completed',
      actorName: curDriver?.name || state.currentUser.name,
      actorRole: state.currentUser.role,
      reason: 'Completed via driver trip completion',
    });

    const newLog: ActivityLog = {
      id: generateUniqueId('log'),
      company_id: companyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: 'Trip Completed',
      details: `Booking #${booking.id} (${booking.client_name} - ${booking.destination}) marked completed. Vehicle & chauffeur released to Available.`,
      category: 'driver',
    };

    if (isLiveSyncEnabled()) {
      try {
        const batchOps: SmartBatchOperation[] = [
          {
            type: 'update',
            collectionName: 'bookings',
            docId: bookingId,
            data: { status: 'Completed', dispatch_status: 'Completed' },
          },
          {
            type: 'set',
            collectionName: 'dispatch_events',
            docId: completionEvent.id,
            data: cleanForFirestore(completionEvent),
          },
          {
            type: 'set',
            collectionName: 'activity_logs',
            docId: newLog.id,
            data: cleanForFirestore(newLog),
          },
        ];
        if (openAssignment) {
          batchOps.push({
            type: 'update',
            collectionName: 'dispatch_assignments',
            docId: openAssignment.id,
            data: { status: 'Completed', completed_at: now, updated_at: now },
          });
        }
        if (curDriver) {
          batchOps.push({
            type: 'update',
            collectionName: 'drivers',
            docId: curDriver.id,
            data: {
              status: 'Available',
              trips_completed: (curDriver.trips_completed || 0) + 1,
            },
          });
        }
        if (shouldReleaseVeh && booking.vehicle_id) {
          batchOps.push({
            type: 'update',
            collectionName: 'vehicles',
            docId: booking.vehicle_id,
            data: { status: 'Available' },
          });
        }
        void smartWriteBatch(batchOps).catch((err) =>
          handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`)
        );
        void syncVehicleBookingLockSlot({
          vehicleId: booking.vehicle_id,
          bookingId: booking.id,
          action: 'release',
          companyId,
        }).catch(() => {});
      } catch (err) {
        console.warn('Firestore completeTrip notice:', err);
      }
    }

    setState((prev) => {
      const updatedBookings = prev.bookings.map((b) =>
        b.id === bookingId
          ? { ...b, status: 'Completed' as BookingStatus, dispatch_status: 'Completed' as CanonicalDispatchStatus }
          : b
      );
      const updatedDrivers = prev.drivers.map((d) =>
        d.id === booking.driver_id
          ? { ...d, status: 'Available' as DriverStatus, trips_completed: (d.trips_completed || 0) + 1 }
          : d
      );
      const updatedVehicles = prev.vehicles.map((v) =>
        shouldReleaseVeh && v.id === booking.vehicle_id
          ? { ...v, status: 'Available' as VehicleStatus }
          : v
      );
      const updatedAssignments = openAssignment
        ? prev.dispatchAssignments.map((a) =>
            a.id === openAssignment.id
              ? { ...a, status: 'Completed' as CanonicalDispatchStatus, completed_at: now, updated_at: now }
              : a
          )
        : prev.dispatchAssignments;

      return {
        ...prev,
        bookings: updatedBookings,
        drivers: updatedDrivers,
        vehicles: updatedVehicles,
        dispatchAssignments: updatedAssignments,
        dispatchEvents: [completionEvent, ...prev.dispatchEvents].slice(0, 250),
        logs: [newLog, ...prev.logs].slice(0, 50),
      };
    });

    ensurePaymentRecordForBooking({ ...booking, status: 'Completed' });

    if (booking.client_email) {
      void emitOperationalEvent({
        eventKey: 'trip.completed',
        recipientName: booking.client_name,
        recipientEmail: booking.client_email,
        bookingId: booking.id,
        assignmentId: openAssignment?.id,
        variables: {
          booking_id: booking.id,
          driver_name: curDriver?.name || 'Your Chauffeur',
          vehicle_model: bookedVeh?.model_name || 'Assigned Vehicle',
          plate_number: bookedVeh?.plate_number || 'N/A',
          pickup_location: booking.pickup_location || booking.destination,
          destination: booking.destination,
        },
      });
    }
  };

  const assignDriverToBooking = (
    bookingId: string,
    driverId: string
  ): { success: boolean; error?: string } => {
    const booking = state.bookings.find((b) => b.id === bookingId);
    if (!booking) return { success: false, error: 'Booking not found.' };

    const driver = state.drivers.find((d) => d.id === driverId);
    if (!driver) return { success: false, error: 'Driver not found.' };

    // Check collision
    const driverConflict = state.bookings.find(
      (b) =>
        b.id !== bookingId &&
        b.driver_id === driverId &&
        b.status !== 'Cancelled' &&
        b.status !== 'Completed' &&
        booking.start_date <= b.end_date &&
        booking.end_date >= b.start_date
    );

    if (driverConflict) {
      return {
        success: false,
        error: `Driver ${driver.name} is already booked on Booking #${driverConflict.id} (${driverConflict.client_name}) from ${driverConflict.start_date} to ${driverConflict.end_date}.`,
      };
    }

    const now = new Date().toISOString();
    const companyId = booking.company_id || state.currentCompany.id;
    const vehicle = state.vehicles.find((v) => v.id === booking.vehicle_id);
    const existingAssignment = state.dispatchAssignments.find(
      (a) => a.booking_id === booking.id && !['Completed', 'Cancelled', 'Rejected'].includes(a.status)
    );
    const assignmentId = existingAssignment?.id || generateUniqueId('asg');
    const assignment: DispatchAssignment = {
      ...(existingAssignment || {}),
      id: assignmentId,
      company_id: companyId,
      booking_id: booking.id,
      vehicle_id: booking.vehicle_id,
      driver_id: driver.id,
      branch_id: booking.branch_id || vehicle?.branch_id,
      service_type: inferBookingServiceType(booking),
      status: 'Awaiting acceptance',
      assigned_by: state.currentUser.name,
      assigned_at: now,
      driver_can_view_customer_phone: state.settings.driver_can_view_customer_phone !== false,
      updated_at: now,
    };

    const assignEvent = buildDispatchEventRecord({
      companyId,
      bookingId: booking.id,
      assignmentId,
      vehicleId: booking.vehicle_id,
      driverId: driver.id,
      eventType: existingAssignment ? 'reassigned' : 'assigned',
      fromStatus: normalizeDispatchStatus(booking.dispatch_status),
      toStatus: 'Awaiting acceptance',
      actorName: state.currentUser.name,
      actorRole: state.currentUser.role,
      reason: `Assigned ${vehicle?.plate_number || 'Vehicle'} & ${driver.name}`,
    });

    const newLog: ActivityLog = {
      id: generateUniqueId('log'),
      company_id: companyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: 'Driver Assigned',
      details: `Linked ${driver.name} to booking #${booking.id} (${booking.client_name}).`,
      category: 'driver',
    };

    if (isLiveSyncEnabled()) {
      try {
        void smartWriteBatch([
          {
            type: 'set',
            collectionName: 'dispatch_assignments',
            docId: assignmentId,
            data: cleanForFirestore(assignment),
          },
          {
            type: 'update',
            collectionName: 'bookings',
            docId: bookingId,
            data: { driver_id: driverId, dispatch_status: 'Awaiting acceptance' },
          },
          {
            type: 'set',
            collectionName: 'dispatch_events',
            docId: assignEvent.id,
            data: cleanForFirestore(assignEvent),
          },
          {
            type: 'set',
            collectionName: 'activity_logs',
            docId: newLog.id,
            data: cleanForFirestore(newLog),
          },
        ]).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`));
      } catch (err) {
        console.warn('Firestore assignDriver notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      dispatchAssignments: [
        assignment,
        ...prev.dispatchAssignments.filter((a) => a.id !== assignmentId),
      ],
      dispatchEvents: [assignEvent, ...prev.dispatchEvents].slice(0, 250),
      bookings: prev.bookings.map((b) =>
        b.id === bookingId
          ? { ...b, driver_id: driverId, dispatch_status: 'Awaiting acceptance' }
          : b
      ),
      logs: [newLog, ...prev.logs].slice(0, 50),
    }));

    void emitOperationalEvent({
      eventKey: 'dispatch.assigned',
      recipientName: driver.name,
      recipientEmail: driver.email,
      driverId: driver.id,
      bookingId: booking.id,
      assignmentId,
      inAppTitle: `New Dispatch Assignment #${booking.id}`,
      inAppMessage: `${assignment.service_type}: ${vehicle?.model_name || 'Fleet Vehicle'} (${vehicle?.plate_number || 'N/A'}) • Pickup ${booking.pickup_location || booking.destination}.`,
      variables: {
        driver_name: driver.name,
        booking_id: booking.id,
        service_type: assignment.service_type,
        vehicle_model: vehicle?.model_name || 'Fleet Vehicle',
        plate_number: vehicle?.plate_number || 'N/A',
        pickup_location: booking.pickup_location || booking.destination,
        pickup_time: booking.pickup_time || '09:00',
        destination: booking.destination,
        start_date: booking.start_date,
      },
    });

    return { success: true };
  };

  const addCustomer = (customer: Omit<Customer, 'id' | 'created_at'>) => {
    const companyId = customer.company_id || state.currentCompany.id;
    const newCustomer: Customer = {
      ...customer,
      company_id: companyId,
      id: generateUniqueId('cust'),
      created_at: new Date().toISOString().split('T')[0],
      total_spent_rwf: customer.total_spent_rwf || 0,
      total_bookings_count: customer.total_bookings_count || 0,
      outstanding_balance_rwf: customer.outstanding_balance_rwf || 0,
    };

    const newLog: ActivityLog = {
      id: generateUniqueId('log'),
      company_id: companyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: 'Customer Profile Created',
      details: `Registered ${newCustomer.name} (${newCustomer.category}) - ${newCustomer.phone}.`,
      category: 'booking',
    };

    if (isLiveSyncEnabled()) {
      try {
        setDoc(doc(db, 'customers', newCustomer.id), cleanForFirestore(newCustomer)).catch((err) =>
          handleFirestoreError(err, OperationType.CREATE, `customers/${newCustomer.id}`)
        );
        setDoc(doc(db, 'activity_logs', newLog.id), cleanForFirestore(newLog)).catch(() => {});
      } catch (err) {
        console.warn('Firestore addCustomer notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      customers: [newCustomer, ...prev.customers],
      logs: [newLog, ...prev.logs],
    }));
    return newCustomer;
  };

  const updateCustomer = (id: string, updates: Partial<Customer>) => {
    const target = state.customers.find((c) => c.id === id);
    const companyId = target?.company_id || state.currentCompany.id;
    const newLog: ActivityLog = {
      id: `log-${Date.now()}`,
      company_id: companyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: 'Customer Profile Updated',
      details: `Updated CRM records for ${target?.name || 'Customer'}.`,
      category: 'booking',
    };

    if (isLiveSyncEnabled()) {
      try {
        updateDoc(doc(db, 'customers', id), cleanForFirestore(updates)).catch((err) =>
          handleFirestoreError(err, OperationType.UPDATE, `customers/${id}`)
        );
        setDoc(doc(db, 'activity_logs', newLog.id), cleanForFirestore(newLog)).catch(() => {});
      } catch (err) {
        console.warn('Firestore updateCustomer notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      customers: prev.customers.map((c) => (c.id === id ? { ...c, ...updates } : c)),
      logs: [newLog, ...prev.logs],
    }));
  };

  const deleteCustomer = (id: string) => {
    const target = state.customers.find((c) => c.id === id);
    const companyId = target?.company_id || state.currentCompany.id;
    const newLog: ActivityLog = {
      id: `log-${Date.now()}`,
      company_id: companyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: 'Customer Archived',
      details: `Archived CRM client record for ${target?.name || 'Customer'}.`,
      category: 'booking',
    };

    if (isLiveSyncEnabled()) {
      try {
        deleteDoc(doc(db, 'customers', id)).catch((err) =>
          handleFirestoreError(err, OperationType.DELETE, `customers/${id}`)
        );
        setDoc(doc(db, 'activity_logs', newLog.id), cleanForFirestore(newLog)).catch(() => {});
      } catch (err) {
        console.warn('Firestore deleteCustomer notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      customers: prev.customers.filter((c) => c.id !== id),
      logs: [newLog, ...prev.logs],
    }));
  };

  const recordCustomerPayment = (customerId: string, amountRwf: number) => {
    const target = state.customers.find((c) => c.id === customerId);
    if (!target) return;

    const newBalance = Math.max(0, (target.outstanding_balance_rwf || 0) - amountRwf);
    const newSpent = (target.total_spent_rwf || 0) + amountRwf;
    const companyId = target.company_id || state.currentCompany.id;

    const newLog: ActivityLog = {
      id: `log-${Date.now()}`,
      company_id: companyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: 'Corporate Payment Settled',
      details: `Received payment of ${amountRwf.toLocaleString()} RWF from ${target.name}. Outstanding balance updated to ${newBalance.toLocaleString()} RWF.`,
      category: 'booking',
    };

    if (isLiveSyncEnabled()) {
      try {
        updateDoc(doc(db, 'customers', customerId), {
          outstanding_balance_rwf: newBalance,
          total_spent_rwf: newSpent,
        }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `customers/${customerId}`));
        setDoc(doc(db, 'activity_logs', newLog.id), cleanForFirestore(newLog)).catch(() => {});
      } catch (err) {
        console.warn('Firestore payment record notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      customers: prev.customers.map((c) =>
        c.id === customerId
          ? { ...c, outstanding_balance_rwf: newBalance, total_spent_rwf: newSpent }
          : c
      ),
      logs: [newLog, ...prev.logs],
    }));
  };

  const findDuplicatePaymentRef = (
    refValue?: string,
    companyId?: string,
    excludePaymentId?: string
  ): PaymentRecord | undefined => {
    const normalized = (refValue || '').trim().toLowerCase();
    if (!normalized || normalized.length < 4) return undefined;
    const scopedCompany = companyId || state.currentCompany.id;
    return state.payments.find(
      (p) =>
        p.id !== excludePaymentId &&
        p.company_id === scopedCompany &&
        p.status !== 'Refunded' &&
        ((p.momo_tx_id && p.momo_tx_id.trim().toLowerCase() === normalized) ||
          (p.provider_ref && p.provider_ref.trim().toLowerCase() === normalized))
    );
  };

  const addPaymentRecord = (payment: Omit<PaymentRecord, 'id' | 'created_at'>) => {
    const companyId = payment.company_id || state.currentCompany.id;
    const duplicateRef =
      findDuplicatePaymentRef(payment.momo_tx_id, companyId) ||
      findDuplicatePaymentRef(payment.provider_ref, companyId);
    if (duplicateRef) {
      throw new Error(
        `Duplicate transaction reference "${payment.momo_tx_id || payment.provider_ref}" already used on payment #${duplicateRef.id}.`
      );
    }

    const sanitizedAmount = Math.max(0, Number(payment.amount_rwf || 0));
    const sanitizedExpected = Math.max(sanitizedAmount, Number(payment.expected_amount_rwf || 0));

    const newPayment: PaymentRecord = {
      ...payment,
      amount_rwf: sanitizedAmount,
      expected_amount_rwf: sanitizedExpected,
      company_id: companyId,
      id: generateUniqueId('pay'),
      created_at: new Date().toISOString().split('T')[0],
      ebm_receipt_number:
        payment.ebm_receipt_number ||
        (payment.status === 'Paid'
          ? `EBM-2026-${Math.floor(10000 + Math.random() * 90000)}`
          : undefined),
    };

    const newLog: ActivityLog = {
      id: generateUniqueId('log'),
      company_id: companyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: 'Payment Recorded',
      details: `Logged ${newPayment.payment_method} transaction of ${newPayment.amount_rwf.toLocaleString()} RWF for ${newPayment.customer_name}.`,
      category: 'booking',
    };

    if (isLiveSyncEnabled()) {
      try {
        setDoc(doc(db, 'payments', newPayment.id), cleanForFirestore(newPayment)).catch((err) =>
          handleFirestoreError(err, OperationType.CREATE, `payments/${newPayment.id}`)
        );
        setDoc(doc(db, 'activity_logs', newLog.id), cleanForFirestore(newLog)).catch(() => {});
      } catch (err) {
        console.warn('Firestore addPayment notice:', err);
      }
    }

    const nextPaymentsList = [newPayment, ...state.payments];
    setState((prev) => ({
      ...prev,
      payments: [newPayment, ...prev.payments],
      logs: [newLog, ...prev.logs].slice(0, 50),
    }));

    if (newPayment.booking_id) {
      syncLinkedBookingPaymentStatus(newPayment.booking_id, nextPaymentsList);
    }

    if (newPayment.status === 'Paid' || newPayment.status === 'Partially Paid') {
      emitPaymentConfirmationNotification(newPayment);
    }

    return newPayment;
  };

  const updatePaymentStatus = (
    id: string,
    status: PaymentRecordStatus,
    amountPaid?: number,
    extra?: {
      refund_amount_rwf?: number;
      refund_reason?: string;
      approved_by?: string;
      deposit_status?: 'Held' | 'Released' | 'Forfeited';
      momo_tx_id?: string;
      notes?: string;
    }
  ): { success: boolean; error?: string } => {
    const target = state.payments.find((p) => p.id === id);
    if (!target) return { success: false, error: 'Payment record not found.' };
    if (target.status === 'Refunded') {
      return { success: false, error: 'Refunded payment records are locked and cannot be modified.' };
    }
    const companyId = target.company_id || state.currentCompany.id;

    if (extra?.momo_tx_id) {
      const dup = findDuplicatePaymentRef(extra.momo_tx_id, companyId, id);
      if (dup) {
        return {
          success: false,
          error: `Duplicate transaction reference "${extra.momo_tx_id}" is already reconciled on #${dup.id}.`,
        };
      }
    }

    const updates: Partial<PaymentRecord> = { status };
    if (amountPaid !== undefined) {
      updates.amount_rwf = Math.max(0, Number(amountPaid));
    }
    if (extra?.refund_amount_rwf !== undefined) {
      const cappedRefund = Math.min(target.amount_rwf || 0, Math.max(0, Number(extra.refund_amount_rwf)));
      updates.refund_amount_rwf = cappedRefund;
    }
    if (extra?.refund_reason !== undefined) {
      updates.refund_reason = extra.refund_reason;
    }
    if (extra?.approved_by !== undefined) {
      updates.approved_by = extra.approved_by;
    }
    if (extra?.deposit_status !== undefined) {
      updates.deposit_status = extra.deposit_status;
    }
    if (extra?.momo_tx_id !== undefined && extra.momo_tx_id.trim()) {
      updates.momo_tx_id = extra.momo_tx_id.trim();
    }
    if (extra?.notes !== undefined) {
      updates.notes = extra.notes;
    }
    if (status === 'Paid' && !target.ebm_receipt_number) {
      updates.ebm_receipt_number = `EBM-2026-${Math.floor(10000 + Math.random() * 90000)}`;
    }

    const updatedPayment: PaymentRecord = { ...target, ...updates };
    const newLog: ActivityLog = {
      id: generateUniqueId('log'),
      company_id: companyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: status === 'Refunded' ? 'Payment Refunded' : 'Payment Reconciled',
      details: `Payment #${id} (${target.customer_name}) marked as ${status} (${(updatedPayment.amount_rwf || 0).toLocaleString()} RWF)${
        extra?.refund_amount_rwf !== undefined ? ` • Refunded ${(updates.refund_amount_rwf || 0).toLocaleString()} RWF` : ''
      }${extra?.refund_reason ? ` — Reason: ${extra.refund_reason}` : ''}.`,
      category: 'booking',
    };

    if (isLiveSyncEnabled()) {
      try {
        updateDoc(doc(db, 'payments', id), cleanForFirestore(updates)).catch((err) =>
          handleFirestoreError(err, OperationType.UPDATE, `payments/${id}`)
        );
        setDoc(doc(db, 'activity_logs', newLog.id), cleanForFirestore(newLog)).catch(() => {});
      } catch (err) {
        console.warn('Firestore updatePayment notice:', err);
      }
    }

    const nextPaymentsList = state.payments.map((p) => (p.id === id ? updatedPayment : p));
    setState((prev) => ({
      ...prev,
      payments: prev.payments.map((p) => (p.id === id ? updatedPayment : p)),
      logs: [newLog, ...prev.logs].slice(0, 50),
    }));

    if (target.booking_id) {
      syncLinkedBookingPaymentStatus(target.booking_id, nextPaymentsList);
    }

    const deltaPaid = Math.max(0, (updatedPayment.amount_rwf || 0) - (target.amount_rwf || 0));
    const becamePaid =
      (status === 'Paid' && target.status !== 'Paid') ||
      (status === 'Partially Paid' && deltaPaid > 0);

    if (becamePaid) {
      const matchedCustomer = state.customers.find(
        (c) =>
          (target.customer_phone && c.phone === target.customer_phone) ||
          c.name.toLowerCase() === target.customer_name.toLowerCase()
      );
      if (matchedCustomer && deltaPaid > 0) {
        const nextSpent = (matchedCustomer.total_spent_rwf || 0) + deltaPaid;
        const nextBal = Math.max(0, (matchedCustomer.outstanding_balance_rwf || 0) - deltaPaid);
        if (isLiveSyncEnabled()) {
          updateDoc(doc(db, 'customers', matchedCustomer.id), {
            total_spent_rwf: nextSpent,
            outstanding_balance_rwf: nextBal,
          }).catch(() => {});
        }
        setState((prev) => ({
          ...prev,
          customers: prev.customers.map((c) =>
            c.id === matchedCustomer.id
              ? { ...c, total_spent_rwf: nextSpent, outstanding_balance_rwf: nextBal }
              : c
          ),
        }));
      }

      emitPaymentConfirmationNotification(updatedPayment);
    }

    return { success: true };
  };

  const recordBalanceInstallment = (
    paymentId: string,
    installmentRwf: number,
    referenceCode?: string
  ): { success: boolean; error?: string } => {
    const target = state.payments.find((p) => p.id === paymentId);
    if (!target) return { success: false, error: 'Payment record not found.' };
    if (target.status === 'Refunded') return { success: false, error: 'Cannot collect on a refunded record.' };
    if (installmentRwf <= 0) return { success: false, error: 'Enter a positive payment amount.' };

    const nextCollected = (target.amount_rwf || 0) + installmentRwf;
    const expected = target.expected_amount_rwf || nextCollected;
    const nextStatus: PaymentRecordStatus = nextCollected >= expected ? 'Paid' : 'Partially Paid';
    const noteAppend = `Installment +${installmentRwf.toLocaleString()} RWF on ${getTodayIso()}${
      referenceCode?.trim() ? ` (Ref: ${referenceCode.trim()})` : ''
    }`;
    const mergedNotes = target.notes ? `${target.notes} | ${noteAppend}` : noteAppend;

    return updatePaymentStatus(paymentId, nextStatus, nextCollected, {
      momo_tx_id: referenceCode?.trim() || undefined,
      notes: mergedNotes.slice(0, 495),
    });
  };

  const updatePaymentDetails = (
    id: string,
    updates: Partial<Pick<PaymentRecord, 'deposit_status' | 'record_type' | 'invoice_number' | 'notes'>>
  ) => {
    const target = state.payments.find((p) => p.id === id);
    if (!target) return;
    if (isLiveSyncEnabled()) {
      updateDoc(doc(db, 'payments', id), cleanForFirestore(updates)).catch((err) =>
        handleFirestoreError(err, OperationType.UPDATE, `payments/${id}`)
      );
    }
    setState((prev) => ({
      ...prev,
      payments: prev.payments.map((p) => (p.id === id ? { ...p, ...updates } : p)),
    }));
  };

  const reconcileBookingPayment = (
    bookingId: string,
    paymentMethod?: PaymentMethod
  ): PaymentRecord | null => {
    const booking = state.bookings.find((b) => b.id === bookingId);
    if (!booking) return null;

    const existing = state.payments.find(
      (p) => p.booking_id === bookingId && p.status !== 'Refunded'
    );
    if (existing) {
      updatePaymentStatus(existing.id, 'Paid', existing.expected_amount_rwf || booking.total_rwf);
      return {
        ...existing,
        status: 'Paid',
        amount_rwf: existing.expected_amount_rwf || booking.total_rwf,
      };
    }

    return addPaymentRecord({
      company_id: booking.company_id || state.currentCompany.id,
      booking_id: booking.id,
      customer_name: booking.client_name,
      customer_phone: booking.client_phone,
      amount_rwf: booking.total_rwf || 0,
      expected_amount_rwf: booking.total_rwf || 0,
      payment_method: paymentMethod || booking.payment_method || 'MTN Mobile Money',
      date: new Date().toISOString().split('T')[0],
      status: 'Paid',
      notes: `Reconciled directly from booking #${booking.id}`,
    });
  };

  const generateEBMReceipt = (paymentId: string) => {
    const target = state.payments.find((p) => p.id === paymentId);
    if (!target) return null;

    const receiptNum = target.ebm_receipt_number || `EBM-2026-${Math.floor(10000 + Math.random() * 90000)}`;
    if (isLiveSyncEnabled()) {
      try {
        updateDoc(doc(db, 'payments', paymentId), { ebm_receipt_number: receiptNum }).catch(() => {});
      } catch (err) {
        console.warn('Firestore EBM update notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      payments: prev.payments.map((p) => (p.id === paymentId ? { ...p, ebm_receipt_number: receiptNum } : p)),
    }));
    return receiptNum;
  };

  const addMaintenanceRecord = (record: Omit<MaintenanceRecord, 'id' | 'created_at'>) => {
    const id = `mnt-2026-${Math.floor(100 + Math.random() * 900)}`;
    const companyId = record.company_id || state.currentCompany.id;
    const newRecord: MaintenanceRecord = {
      ...record,
      company_id: companyId,
      id,
      created_at: new Date().toISOString().slice(0, 10),
    };

    const newLog: ActivityLog = {
      id: `log-${Date.now()}`,
      company_id: companyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: 'Maintenance Scheduled',
      details: `${record.vehicle_plate} sent to ${record.garage_name} for ${record.service_type}. Grounded.`,
      category: 'fleet',
    };

    const shouldGroundVehicle = record.status === 'In Garage';
    const vehicleUpdates = shouldGroundVehicle ? { status: 'Maintenance' as VehicleStatus } : {};

    if (isLiveSyncEnabled()) {
      try {
        setDoc(doc(db, 'maintenance', id), cleanForFirestore(newRecord)).catch((err) =>
          handleFirestoreError(err, OperationType.CREATE, `maintenance/${id}`)
        );
        if (shouldGroundVehicle) {
          updateDoc(doc(db, 'vehicles', record.vehicle_id), vehicleUpdates).catch(() => {});
        }
        setDoc(doc(db, 'activity_logs', newLog.id), cleanForFirestore(newLog)).catch(() => {});
      } catch (err) {
        console.warn('Firestore addMaintenance notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      maintenance: [newRecord, ...prev.maintenance],
      vehicles: shouldGroundVehicle
        ? prev.vehicles.map((v) => (v.id === record.vehicle_id ? { ...v, status: 'Maintenance' } : v))
        : prev.vehicles,
      logs: [newLog, ...prev.logs],
    }));

    return newRecord;
  };

  const updateMaintenanceRecord = (record: MaintenanceRecord) => {
    const prevRecord = state.maintenance.find((m) => m.id === record.id);
    const today = getTodayIso();
    const shouldBeGrounded = record.status === 'In Garage';
    const wasGrounded = prevRecord?.status === 'In Garage';
    const hasBookingToday = state.bookings.some(
      (b) =>
        b.vehicle_id === record.vehicle_id &&
        b.status !== 'Cancelled' &&
        b.status !== 'Completed' &&
        b.start_date <= today &&
        b.end_date >= today
    );

    const nextVehicleStatus: VehicleStatus | null = shouldBeGrounded
      ? 'Maintenance'
      : wasGrounded && !shouldBeGrounded
      ? hasBookingToday
        ? 'Booked'
        : 'Available'
      : null;

    if (isLiveSyncEnabled()) {
      try {
        updateDoc(doc(db, 'maintenance', record.id), cleanForFirestore(record)).catch((err) =>
          handleFirestoreError(err, OperationType.UPDATE, `maintenance/${record.id}`)
        );
        if (nextVehicleStatus) {
          updateDoc(doc(db, 'vehicles', record.vehicle_id), { status: nextVehicleStatus }).catch(() => {});
        }
      } catch (err) {
        console.warn('Firestore updateMaintenance notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      maintenance: prev.maintenance.map((m) => (m.id === record.id ? record : m)),
      vehicles: nextVehicleStatus
        ? prev.vehicles.map((v) =>
            v.id === record.vehicle_id ? { ...v, status: nextVehicleStatus } : v
          )
        : prev.vehicles,
    }));
  };

  const completeMaintenanceRecord = (
    maintenanceId: string,
    actualOdometer?: number,
    finalCost?: number,
    nextServiceKm?: number
  ) => {
    const target = state.maintenance.find((m) => m.id === maintenanceId);
    if (!target) return;

    const completionDate = getTodayIso();
    const updatedRecord: MaintenanceRecord = {
      ...target,
      status: 'Completed',
      actual_completion_date: completionDate,
      cost_rwf: finalCost !== undefined ? finalCost : target.cost_rwf,
    };

    const hasActiveBookingToday = state.bookings.some(
      (b) =>
        b.vehicle_id === target.vehicle_id &&
        b.status !== 'Cancelled' &&
        b.status !== 'Completed' &&
        b.start_date <= completionDate &&
        b.end_date >= completionDate
    );
    const releasedStatus: VehicleStatus = hasActiveBookingToday ? 'Booked' : 'Available';

    const vehicleUpdates: Partial<Vehicle> = {
      status: releasedStatus,
      last_service_date: completionDate,
      last_service_notes: `${target.service_type} at ${target.garage_name}. Cost: ${updatedRecord.cost_rwf.toLocaleString()} RWF.`,
      ...(actualOdometer ? { current_odometer_km: actualOdometer } : {}),
      ...(nextServiceKm ? { next_service_km: nextServiceKm } : {}),
    };

    const companyId = target.company_id || state.currentCompany.id;
    const newLog: ActivityLog = {
      id: `log-${Date.now()}`,
      company_id: companyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: 'Maintenance Completed',
      details: `${target.vehicle_plate} released from ${target.garage_name}. Status: ${releasedStatus}.`,
      category: 'fleet',
    };

    if (isLiveSyncEnabled()) {
      try {
        updateDoc(doc(db, 'maintenance', maintenanceId), cleanForFirestore(updatedRecord)).catch(() => {});
        updateDoc(doc(db, 'vehicles', target.vehicle_id), cleanForFirestore(vehicleUpdates)).catch(() => {});
        setDoc(doc(db, 'activity_logs', newLog.id), cleanForFirestore(newLog)).catch(() => {});
      } catch (err) {
        console.warn('Firestore completeMaintenance notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      maintenance: prev.maintenance.map((m) => (m.id === maintenanceId ? updatedRecord : m)),
      vehicles: prev.vehicles.map((v) => (v.id === target.vehicle_id ? { ...v, ...vehicleUpdates } : v)),
      logs: [newLog, ...prev.logs],
    }));
  };

  const deleteMaintenanceRecord = (maintenanceId: string) => {
    if (isLiveSyncEnabled()) {
      try {
        deleteDoc(doc(db, 'maintenance', maintenanceId)).catch(() => {});
      } catch (err) {
        console.warn('Firestore deleteMaintenance notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      maintenance: prev.maintenance.filter((m) => m.id !== maintenanceId),
    }));
  };

  const addHandoverInspection = (
    inspection: Omit<VehicleHandoverInspection, 'id' | 'created_at'>
  ) => {
    const id = `INSP-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const companyId = inspection.company_id || state.currentCompany.id;
    const newInspection: VehicleHandoverInspection = {
      ...inspection,
      company_id: companyId,
      id,
      created_at: new Date().toISOString(),
    };

    const isPickup = inspection.inspection_type === 'pickup';
    const actionName = isPickup ? 'Vehicle Check-out (Pickup)' : 'Vehicle Check-in (Return)';
    const newLog: ActivityLog = {
      id: `log-${Date.now()}`,
      company_id: companyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: actionName,
      details: `${isPickup ? 'Handed over' : 'Checked in'} ${inspection.vehicle_plate} to ${inspection.client_name}. Odometer: ${inspection.odometer_km.toLocaleString()} km, Fuel: ${inspection.fuel_level_eighths}/8.`,
      category: 'handover',
    };

    const vehicleUpdates: Partial<Vehicle> = {
      current_odometer_km: inspection.odometer_km,
      status: isPickup
        ? 'Booked'
        : inspection.cleanliness === 'Damaged'
        ? 'Maintenance'
        : 'Available',
    };

    let autoCleanTask: OperationalTask | undefined;
    if (!isPickup && (inspection.cleanliness === 'Needs Cleaning' || inspection.cleanliness === 'Damaged')) {
      autoCleanTask = {
        id: generateUniqueId('TSK'),
        company_id: companyId,
        title:
          inspection.cleanliness === 'Damaged'
            ? `Inspect Return Damage on ${inspection.vehicle_plate}`
            : `Wash & Prep ${inspection.vehicle_plate} before next handover`,
        description:
          inspection.cleanliness === 'Damaged'
            ? `Vehicle returned damaged by ${inspection.client_name}; complete workshop check before next booking.`
            : `Vehicle returned requiring cleaning by ${inspection.client_name}; clean & prep before customer release.`,
        assigned_to_name: inspection.cleanliness === 'Damaged' ? 'Workshop' : 'Branch Prep',
        assigned_to_role: inspection.cleanliness === 'Damaged' ? 'mechanic' : 'fleet_manager',
        due_date: getTodayIso(),
        priority: inspection.cleanliness === 'Damaged' ? 'Urgent' : 'High',
        status: 'Open',
        related_vehicle_id: inspection.vehicle_id,
        related_booking_id: inspection.booking_id,
        created_at: getTodayIso(),
      };
    }

    let newPenaltyPayment: PaymentRecord | undefined;
    const existingBooking = state.bookings.find((b) => b.id === inspection.booking_id);

    if (!isPickup && inspection.additional_charges_rwf && inspection.additional_charges_rwf > 0) {
      newPenaltyPayment = {
        id: `PAY-PENALTY-${Date.now()}`,
        company_id: companyId,
        booking_id: inspection.booking_id,
        customer_name: inspection.client_name,
        customer_phone: inspection.client_phone,
        amount_rwf: 0,
        expected_amount_rwf: inspection.additional_charges_rwf,
        payment_method: 'MTN Mobile Money',
        date: new Date().toISOString().split('T')[0],
        status: 'Pending',
        notes: `Vehicle Return Adjustment: ${inspection.additional_charges_reason || 'Excess mileage / fuel shortfall'}`,
        created_at: new Date().toISOString(),
      };
    }

    const bookingUpdates: Partial<Booking> = {
      ...(isPickup
        ? { handover_pickup_id: id, status: 'In Progress' as BookingStatus }
        : {
            handover_return_id: id,
            status: 'Completed' as BookingStatus,
            ...(inspection.additional_charges_rwf && inspection.additional_charges_rwf > 0
              ? { total_rwf: (existingBooking?.total_rwf || 0) + inspection.additional_charges_rwf }
              : {}),
          }),
    };

    if (isLiveSyncEnabled()) {
      try {
        setDoc(doc(db, 'handovers', id), cleanForFirestore(newInspection)).catch(() => {});
        updateDoc(doc(db, 'vehicles', inspection.vehicle_id), cleanForFirestore(vehicleUpdates)).catch(() => {});
        if (inspection.booking_id) {
          updateDoc(doc(db, 'bookings', inspection.booking_id), cleanForFirestore(bookingUpdates)).catch(() => {});
        }
        if (newPenaltyPayment) {
          setDoc(doc(db, 'payments', newPenaltyPayment.id), cleanForFirestore(newPenaltyPayment)).catch(() => {});
        }
        if (autoCleanTask) {
          setDoc(doc(db, 'tasks', autoCleanTask.id), cleanForFirestore(autoCleanTask)).catch(() => {});
        }
        setDoc(doc(db, 'activity_logs', newLog.id), cleanForFirestore(newLog)).catch(() => {});
      } catch (err) {
        console.warn('Firestore addHandover notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      handovers: [newInspection, ...prev.handovers],
      vehicles: prev.vehicles.map((v) =>
        v.id === inspection.vehicle_id ? { ...v, ...vehicleUpdates } : v
      ),
      bookings: prev.bookings.map((b) =>
        b.id === inspection.booking_id ? { ...b, ...bookingUpdates } : b
      ),
      payments: newPenaltyPayment ? [newPenaltyPayment, ...prev.payments] : prev.payments,
      tasks: autoCleanTask ? [autoCleanTask, ...prev.tasks] : prev.tasks,
      logs: [newLog, ...prev.logs],
    }));

    return newInspection;
  };

  const deleteHandoverInspection = (id: string) => {
    if (isLiveSyncEnabled()) {
      try {
        deleteDoc(doc(db, 'handovers', id)).catch(() => {});
      } catch (err) {
        console.warn('Firestore deleteHandover notice:', err);
      }
    }
    setState((prev) => ({
      ...prev,
      handovers: prev.handovers.filter((h) => h.id !== id),
    }));
  };

  const addExpenseRecord = (expense: Omit<ExpenseRecord, 'id' | 'created_at'>) => {
    const id = `EXP-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const companyId = expense.company_id || state.currentCompany.id;
    const approverAllowed = canApproveExpenses(state.currentUser.role);
    const resolvedStatus: ExpenseStatus = approverAllowed ? expense.status : 'Pending';
    const newExpense: ExpenseRecord = {
      ...expense,
      status: resolvedStatus,
      approved_by: approverAllowed ? expense.approved_by : undefined,
      company_id: companyId,
      id,
      created_at: new Date().toISOString().slice(0, 10),
    };

    const newLog: ActivityLog = {
      id: `log-${Date.now()}`,
      company_id: companyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: 'Expense Logged',
      details: `${expense.category} of ${expense.amount_rwf.toLocaleString()} RWF recorded${expense.vehicle_plate ? ` for ${expense.vehicle_plate}` : ''} (${expense.title}) [${resolvedStatus}].`,
      category: 'expense',
    };

    if (isLiveSyncEnabled()) {
      try {
        setDoc(doc(db, 'expenses', id), cleanForFirestore(newExpense)).catch((err) =>
          handleFirestoreError(err, OperationType.CREATE, `expenses/${id}`)
        );
        setDoc(doc(db, 'activity_logs', newLog.id), cleanForFirestore(newLog)).catch(() => {});
      } catch (err) {
        console.warn('Firestore addExpense notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      expenses: [newExpense, ...prev.expenses],
      logs: [newLog, ...prev.logs],
    }));

    return newExpense;
  };

  const updateExpenseStatus = (id: string, status: ExpenseStatus, approved_by?: string) => {
    const target = state.expenses.find((e) => e.id === id);
    if (!target) return;

    const updated: ExpenseRecord = {
      ...target,
      status,
      ...(approved_by ? { approved_by } : {}),
    };

    const companyId = target.company_id || state.currentCompany.id;
    const newLog: ActivityLog = {
      id: `log-${Date.now()}`,
      company_id: companyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: `Expense ${status}`,
      details: `Expense #${id} (${target.title}) marked as ${status}${approved_by ? ` by ${approved_by}` : ''}.`,
      category: 'expense',
    };

    if (isLiveSyncEnabled()) {
      try {
        updateDoc(doc(db, 'expenses', id), cleanForFirestore(updated)).catch(() => {});
        setDoc(doc(db, 'activity_logs', newLog.id), cleanForFirestore(newLog)).catch(() => {});
      } catch (err) {
        console.warn('Firestore updateExpense notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) => (e.id === id ? updated : e)),
      logs: [newLog, ...prev.logs],
    }));
  };

  const adjustExpenseRecord = (
    id: string,
    updates: { amount_rwf: number; receipt_ref?: string; reason: string }
  ): { success: boolean; error?: string } => {
    const target = state.expenses.find((e) => e.id === id);
    if (!target) return { success: false, error: 'Expense record not found.' };
    if (target.status === 'Paid' || target.status === 'Rejected') {
      return {
        success: false,
        error: `Cannot edit ${target.status} expense directly. Log a separate adjustment entry to preserve accounting history.`,
      };
    }
    if (!updates.reason.trim()) {
      return { success: false, error: 'Adjustment reason is required for audit trail.' };
    }

    const prevAmt = target.amount_rwf || 0;
    const nextAmt = Math.max(0, Math.round(updates.amount_rwf));
    const auditTag = `[Edited from ${prevAmt.toLocaleString()} to ${nextAmt.toLocaleString()} RWF by ${state.currentUser.name}: ${updates.reason.trim()}]`;
    const nextDesc = target.description ? `${target.description} | ${auditTag}` : auditTag;
    const patch: Partial<ExpenseRecord> = {
      amount_rwf: nextAmt,
      description: nextDesc.slice(0, 495),
      ...(updates.receipt_ref !== undefined ? { receipt_ref: updates.receipt_ref.trim() || undefined } : {}),
    };

    const companyId = target.company_id || state.currentCompany.id;
    const newLog: ActivityLog = {
      id: generateUniqueId('log'),
      company_id: companyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: 'Expense Adjusted',
      details: `Expense #${id} (${target.title}) updated from ${prevAmt.toLocaleString()} to ${nextAmt.toLocaleString()} RWF — ${updates.reason.trim()}`,
      category: 'expense',
    };

    if (isLiveSyncEnabled()) {
      updateDoc(doc(db, 'expenses', id), cleanForFirestore(patch)).catch(() => {});
      setDoc(doc(db, 'activity_logs', newLog.id), cleanForFirestore(newLog)).catch(() => {});
    }

    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) => (e.id === id ? { ...e, ...patch } : e)),
      logs: [newLog, ...prev.logs].slice(0, 50),
    }));
    return { success: true };
  };

  const deleteExpenseRecord = (id: string) => {
    if (isLiveSyncEnabled()) {
      try {
        deleteDoc(doc(db, 'expenses', id)).catch(() => {});
      } catch (err) {
        console.warn('Firestore deleteExpense notice:', err);
      }
    }
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== id),
    }));
  };

  const addOperationalTask = (task: Omit<OperationalTask, 'id' | 'created_at'>) => {
    const id = `TSK-2026-${Math.floor(100 + Math.random() * 900)}`;
    const companyId = task.company_id || state.currentCompany.id;
    const newTask: OperationalTask = {
      ...task,
      company_id: companyId,
      id,
      created_at: new Date().toISOString().slice(0, 10),
    };

    if (isLiveSyncEnabled()) {
      try {
        setDoc(doc(db, 'tasks', id), cleanForFirestore(newTask)).catch(() => {});
      } catch (err) {
        console.warn('Firestore addTask notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      tasks: [newTask, ...prev.tasks],
    }));

    return newTask;
  };

  const updateTaskStatus = (id: string, status: TaskStatus) => {
    if (isLiveSyncEnabled()) {
      try {
        updateDoc(doc(db, 'tasks', id), { status }).catch(() => {});
      } catch (err) {
        console.warn('Firestore updateTask notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === id ? { ...t, status } : t)),
    }));
  };

  const deleteOperationalTask = (id: string) => {
    if (isLiveSyncEnabled()) {
      try {
        deleteDoc(doc(db, 'tasks', id)).catch(() => {});
      } catch (err) {
        console.warn('Firestore deleteTask notice:', err);
      }
    }

    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== id),
    }));
  };

  const loginWithGoogle = async () => {
    try {
      const res = await signInWithPopup(auth, googleProvider);
      if (res.user && res.user.email) {
        const normalizedEmail = res.user.email.toLowerCase();
        const isSuper = isSuperAdminEmail(normalizedEmail);
        const userSummary: User = {
          id: res.user.uid,
          name: res.user.displayName || normalizedEmail.split('@')[0],
          email: res.user.email,
          phone: res.user.phoneNumber || '+250 788 100 000',
          role: isSuper ? 'superadmin' : 'owner',
          company_id: isSuper ? 'platform-root' : `comp-${res.user.uid.slice(0, 8)}`,
          avatar_url: res.user.photoURL || undefined,
          status: 'Active',
          created_at: new Date().toISOString().slice(0, 10),
        };
        return { success: true, user: userSummary };
      }
      return { success: false, error: 'Google sign-in did not return an account.' };
    } catch (err) {
      console.error('Google Sign-in error:', err);
      throw new Error(await resolveFirebaseAuthError(err));
    }
  };

  const enterDemoMode = async (userId?: string) => {
    if (auth.currentUser) {
      try {
        await fbSignOut(auth);
      } catch (err) {
        console.warn('Sign out before demo notice:', err);
      }
    }
    const targetUser =
      INITIAL_USERS.find(
        (u) => u.id === userId && u.role !== 'superadmin' && !isSuperAdminEmail(u.email)
      ) || INITIAL_USERS[0];

    setState((prev) => {
      const demo = buildDemoState({
        theme: prev.theme,
        accentColorId: prev.accentColorId,
        currency: prev.currency,
        language: prev.language,
        activeTierId: 'growth',
      });
      return {
        ...demo,
        currentUser: targetUser,
        isAuthenticated: true,
        isDemoMode: true,
      };
    });
  };

  const login = (userId: string) => {
    void enterDemoMode(userId);
  };

  const loginWithCredentials = async (email: string, passwordAttempt: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    try {
      const cred = await withAuthRetry(() =>
        signInWithEmailAndPassword(auth, normalizedEmail, passwordAttempt)
      );
      const fbUser = cred.user;
      const isSuper = isSuperAdminEmail(fbUser.email || normalizedEmail);
      const userObj: User = {
        id: fbUser.uid,
        name: fbUser.displayName || normalizedEmail.split('@')[0],
        email: fbUser.email || normalizedEmail,
        phone: fbUser.phoneNumber || '+250 788 000 000',
        role: isSuper ? 'superadmin' : 'owner',
        company_id: isSuper ? 'platform-root' : `comp-${fbUser.uid.slice(0, 8)}`,
        avatar_url: fbUser.photoURL || undefined,
        status: 'Active',
        created_at: new Date().toISOString().slice(0, 10),
      };
      return { success: true, user: userObj };
    } catch (err: any) {
      return {
        success: false,
        error: await resolveFirebaseAuthError(err),
      };
    }
  };

  const createUserAccount = async (data: {
    name: string;
    email: string;
    phone: string;
    role: UserRole;
    password?: string;
    companyId?: string;
  }) => {
    const normalizedEmail = data.email.trim().toLowerCase();
    const isSuper = isSuperAdminEmail(normalizedEmail);

    if (data.role === 'superadmin' && !isSuper) {
      return {
        success: false,
        error: 'Security Alert: Platform admin access is restricted.',
      };
    }

    if (!data.password || data.password.length < 6) {
      return {
        success: false,
        error: 'Password must be at least 6 characters.',
      };
    }

    pendingSignupIntentRef.current = {
      email: normalizedEmail,
      name: data.name.trim(),
      phone: data.phone.trim(),
      role: isSuper ? 'superadmin' : data.role,
      companyId: isSuper ? 'platform-root' : data.companyId,
    };

    let releaseAuthSetup: () => void = () => {};
    activeAuthSetupPromiseRef.current = new Promise<void>((resolve) => {
      releaseAuthSetup = resolve;
    });

    try {
      const cred = await withAuthRetry(
        () => createUserWithEmailAndPassword(auth, normalizedEmail, data.password!),
        {
          onDuplicateAfterRetry: () =>
            signInWithEmailAndPassword(auth, normalizedEmail, data.password!),
        }
      );
      const fbUser = cred.user;
      await updateProfile(fbUser, { displayName: data.name.trim() }).catch(() => {});
      void sendEmailVerification(fbUser).catch(() => {});

      const activeMode =
        getFirestoreTransportMode() === 'offline'
          ? await ensureFirestoreStreaming(true)
          : getFirestoreTransportMode();

      let joinedCompany: Company | null = null;
      let resolvedRole: UserRole = isSuper ? 'superadmin' : data.role;
      let resolvedCompanyId = isSuper ? 'platform-root' : data.companyId || `comp-${fbUser.uid.slice(0, 8)}`;

      if (!isSuper && !data.companyId && activeMode !== 'offline') {
        try {
          const inviteSnap = await liteGetDocs(
            liteQuery(
              liteCollection(liteDb, 'staff_invites'),
              liteWhere('email', '==', normalizedEmail),
              liteWhere('status', '==', 'Pending'),
              liteLimit(1)
            )
          );
          if (!inviteSnap.empty) {
            const invite = inviteSnap.docs[0].data() as StaffInvite;
            resolvedCompanyId = invite.company_id;
            resolvedRole = invite.role;
            const compSnap = await smartGetDoc(doc(db, 'companies', invite.company_id));
            if (compSnap.exists()) {
              joinedCompany = compSnap.data() as Company;
            } else {
              joinedCompany = {
                id: invite.company_id,
                name: invite.company_name || `${data.name.trim()} Fleet`,
                slug: invite.company_id,
                business_type: 'Car Rental',
                tin_number: '100000000',
                phone: data.phone.trim(),
                email: normalizedEmail,
                city: 'Kigali',
                country: 'Rwanda',
                currency: 'RWF',
                tier_id: 'starter',
                status: 'Active',
                created_at: new Date().toISOString(),
              };
            }
            await updateDoc(doc(db, 'staff_invites', invite.id), {
              status: 'Accepted',
              accepted_at: new Date().toISOString(),
            }).catch(() => {});
          }
        } catch (invErr) {
          console.warn('Create user invite lookup notice:', invErr);
        }
      }

      const newCompany: Company = joinedCompany || {
        id: resolvedCompanyId,
        name: `${data.name.trim()} Fleet`,
        slug: resolvedCompanyId,
        business_type: 'Car Rental',
        tin_number: '100000000',
        phone: data.phone.trim(),
        email: normalizedEmail,
        city: 'Kigali',
        country: 'Rwanda',
        currency: 'RWF',
        tier_id: 'starter',
        status: 'Trial',
        owner_name: data.name.trim(),
        created_at: new Date().toISOString(),
      };

      const newUser: User = {
        id: fbUser.uid,
        name: data.name.trim(),
        email: normalizedEmail,
        phone: data.phone.trim(),
        role: resolvedRole,
        company_id: resolvedCompanyId,
        status: 'Active',
        created_at: new Date().toISOString().slice(0, 10),
      };

      if (!isSuper) {
        pendingRegistrationRef.current = { company: newCompany, owner: newUser };
        if (activeMode !== 'offline' && !joinedCompany) {
          await setDoc(doc(db, 'companies', resolvedCompanyId), cleanForFirestore(newCompany)).catch(() => {});
        }
      }
      if (activeMode !== 'offline') {
        await setDoc(doc(db, 'users', fbUser.uid), cleanForFirestore(newUser)).catch(() => {});
      }

      if (!isSuper) {
        setState((prev) => ({
          ...prev,
          isDemoMode: false,
          isAuthenticated: true,
          isFirebaseConnected: activeMode !== 'offline',
          currentCompany: newCompany,
          currentUser: newUser,
          companies: [newCompany],
          users: [newUser],
          staffInvites: [],
          settings: { ...DEFAULT_COMPANY_SETTINGS, company_id: resolvedCompanyId },
          vehicles: [],
          drivers: [],
          bookings: [],
          logs: [],
          customers: [],
          payments: [],
          maintenance: [],
          handovers: [],
          expenses: [],
          tasks: [],
          supportTickets: [],
          companySubscriptions: [],
          activeTierId: newCompany.tier_id,
        }));
      }

      return { success: true, user: newUser };
    } catch (err: any) {
      return {
        success: false,
        error: await resolveFirebaseAuthError(err),
      };
    } finally {
      pendingSignupIntentRef.current = null;
      releaseAuthSetup();
      activeAuthSetupPromiseRef.current = null;
    }
  };

  const sendPasswordReset = async (email: string): Promise<{ success: boolean; error?: string }> => {
    try {
      await withAuthRetry(() => sendPasswordResetEmail(auth, email.trim()));
      return { success: true };
    } catch (err: any) {
      return {
        success: false,
        error: await resolveFirebaseAuthError(err),
      };
    }
  };

  const resendVerificationEmail = async (): Promise<{ success: boolean; error?: string }> => {
    try {
      const fbUser = auth.currentUser;
      if (!fbUser) {
        return { success: false, error: 'Please sign in first.' };
      }
      await sendEmailVerification(fbUser);
      return { success: true };
    } catch (err: any) {
      return {
        success: false,
        error: await resolveFirebaseAuthError(err),
      };
    }
  };

  const refreshEmailVerification = async (): Promise<boolean> => {
    try {
      const fbUser = auth.currentUser;
      if (!fbUser) return false;
      await fbUser.reload();
      const verified = Boolean(fbUser.emailVerified);
      setState((prev) => ({ ...prev }));
      return verified;
    } catch {
      return Boolean(auth.currentUser?.emailVerified);
    }
  };

  const switchRole = (role: UserRole) => {
    if (role === 'superadmin' && !isSuperAdminEmail(state.currentUser.email)) {
      return;
    }
    setState((prev) => ({
      ...prev,
      currentUser: {
        ...prev.currentUser,
        role,
      },
    }));
  };

  const logout = async () => {
    try {
      await fbSignOut(auth);
    } catch (e) {
      console.warn('Firebase logout notice:', e);
    }
    setState((prev) =>
      buildDemoState({
        theme: prev.theme,
        accentColorId: prev.accentColorId,
        currency: prev.currency,
        language: prev.language,
        activeTierId: 'growth',
      })
    );
  };

  const registerCompany = async (
    companyDataOrParams:
      | {
          companyName: string;
          businessType: 'Car Rental' | 'Tour Operator' | 'Airport Shuttle' | 'Corporate Transport';
          tinNumber: string;
          city: string;
          ownerName: string;
          phone: string;
          email: string;
          password?: string;
          tierId: 'starter' | 'growth' | 'enterprise';
        }
      | Omit<Company, 'id' | 'created_at'>,
    ownerData?: { name: string; email: string; phone: string; password?: string }
  ): Promise<{ success: boolean; error?: string; company?: Company; owner?: User }> => {
    const isParams = 'companyName' in companyDataOrParams;
    const rawCompanyName = (isParams ? companyDataOrParams.companyName : companyDataOrParams.name).trim();
    const rawTin = (isParams ? companyDataOrParams.tinNumber : companyDataOrParams.tin_number).trim();
    const rawCity = (isParams ? companyDataOrParams.city : companyDataOrParams.city || 'Kigali').trim() || 'Kigali';
    const ownerEmail = (isParams ? companyDataOrParams.email : ownerData?.email || companyDataOrParams.email)
      .trim()
      .toLowerCase();
    const ownerName = (isParams ? companyDataOrParams.ownerName : ownerData?.name || 'Owner').trim();
    const ownerPhone = (isParams ? companyDataOrParams.phone : ownerData?.phone || companyDataOrParams.phone).trim();
    const passwordAttempt = isParams ? companyDataOrParams.password : ownerData?.password;

    if (rawCompanyName.length < 2) {
      return { success: false, error: 'Please enter your company name.' };
    }
    if (ownerName.length < 2) {
      return { success: false, error: 'Please enter the owner full name.' };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) {
      return { success: false, error: 'Please enter a valid email address.' };
    }
    if (ownerPhone.replace(/\D/g, '').length < 7) {
      return { success: false, error: 'Please enter a valid phone number.' };
    }

    pendingSignupIntentRef.current = {
      email: ownerEmail.slice(0, 200),
      name: ownerName.slice(0, 200),
      phone: ownerPhone.slice(0, 50),
      role: 'owner',
      companyName: rawCompanyName.slice(0, 200),
      businessType: isParams ? companyDataOrParams.businessType : companyDataOrParams.business_type,
      tinNumber: rawTin.slice(0, 50),
      city: rawCity.slice(0, 100),
      tierId: isParams ? companyDataOrParams.tierId : companyDataOrParams.tier_id,
    };

    let releaseAuthSetup: () => void = () => {};
    activeAuthSetupPromiseRef.current = new Promise<void>((resolve) => {
      releaseAuthSetup = resolve;
    });

    try {
      let fbUser = auth.currentUser;
      if (fbUser) {
        const currentEmail = (fbUser.email || '').trim().toLowerCase();
        if (currentEmail && currentEmail !== ownerEmail) {
          await fbSignOut(auth).catch(() => {});
          fbUser = null;
        } else {
          const existingSnap = await smartGetDoc(doc(db, 'users', fbUser.uid)).catch(() => null);
          if (existingSnap && existingSnap.exists()) {
            return {
              success: false,
              error: 'An account with this email already exists and is signed in. Please sign in or use a different email.',
            };
          }
        }
      }

      if (!fbUser) {
        if (!passwordAttempt || passwordAttempt.length < 6) {
          return {
            success: false,
            error: 'Please enter a password of at least 6 characters to create your company account.',
          };
        }
        const cred = await withAuthRetry(
          () => createUserWithEmailAndPassword(auth, ownerEmail, passwordAttempt),
          {
            onDuplicateAfterRetry: () =>
              signInWithEmailAndPassword(auth, ownerEmail, passwordAttempt),
          }
        );
        fbUser = cred.user;
        await updateProfile(fbUser, { displayName: ownerName.slice(0, 200) }).catch(() => {});
        void sendEmailVerification(fbUser).catch(() => {});
      }

      const companyId = `comp-${fbUser.uid.slice(0, 8)}`;
      const slugBase = rawCompanyName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'fleet';
      const slug = `${slugBase.slice(0, 88)}-${fbUser.uid.slice(0, 4).toLowerCase()}`;
      const normalizedEmail = (fbUser.email || ownerEmail).slice(0, 200);

      const newCompany: Company = isParams
        ? {
            id: companyId,
            name: rawCompanyName.slice(0, 200),
            slug,
            business_type: companyDataOrParams.businessType,
            tin_number: (rawTin || 'N/A').slice(0, 50),
            phone: ownerPhone.slice(0, 50),
            email: normalizedEmail,
            city: rawCity.slice(0, 100),
            country: 'Rwanda',
            currency: 'RWF',
            tier_id: companyDataOrParams.tierId,
            status: 'Trial',
            owner_name: ownerName.slice(0, 200),
            created_at: new Date().toISOString(),
          }
        : {
            ...companyDataOrParams,
            id: companyId,
            name: rawCompanyName.slice(0, 200),
            slug,
            tin_number: (rawTin || 'N/A').slice(0, 50),
            phone: ownerPhone.slice(0, 50),
            email: normalizedEmail,
            city: rawCity.slice(0, 100),
            status: companyDataOrParams.status || 'Trial',
            owner_name: ownerName.slice(0, 200),
            created_at: new Date().toISOString(),
          };

      const newOwner: User = {
        id: fbUser.uid,
        name: ownerName.slice(0, 200),
        email: normalizedEmail,
        phone: ownerPhone.slice(0, 50),
        role: 'owner',
        company_id: companyId,
        avatar_url: fbUser.photoURL ? fbUser.photoURL.slice(0, 1000) : undefined,
        status: 'Active',
        created_at: new Date().toISOString().slice(0, 10),
      };

      const initialSettings: CompanySettings = {
        ...DEFAULT_COMPANY_SETTINGS,
        company_id: companyId,
        updated_at: new Date().toISOString(),
      };

      const activeMode =
        getFirestoreTransportMode() === 'offline'
          ? await ensureFirestoreStreaming(true)
          : getFirestoreTransportMode();

      const initialMembership: CompanyMembership = {
        id: `${fbUser.uid}_${newCompany.id}`,
        user_id: fbUser.uid,
        user_email: normalizedEmail.toLowerCase(),
        company_id: newCompany.id,
        company_name: newCompany.name,
        role: 'owner',
        status: 'Active',
        created_at: new Date().toISOString(),
      };

      pendingRegistrationRef.current = { company: newCompany, owner: newOwner };

      if (activeMode !== 'offline') {
        try {
          await setDoc(doc(db, 'companies', newCompany.id), cleanForFirestore(newCompany));
          await setDoc(doc(db, 'users', newOwner.id), cleanForFirestore(newOwner));
          await setDoc(doc(db, 'company_memberships', initialMembership.id), cleanForFirestore(initialMembership)).catch(() => {});
          await setDoc(doc(db, 'company_settings', newCompany.id), cleanForFirestore(initialSettings)).catch((err) =>
            console.warn('Initial company_settings notice:', err)
          );
        } catch (writeErr: any) {
          console.warn('Company registration Firestore persistence notice:', writeErr);
          return {
            success: false,
            error: writeErr?.message || 'Could not save your company profile to the database. Please try again.',
          };
        }
      }

      setState((prev) => ({
        ...prev,
        isDemoMode: false,
        isAuthenticated: true,
        isFirebaseConnected: activeMode !== 'offline',
        currentCompany: newCompany,
        currentUser: newOwner,
        companies: [newCompany],
        users: [newOwner],
        staffInvites: [],
        companyMemberships: [initialMembership],
        quoteRequests: [],
        settings: initialSettings,
        vehicles: [],
        drivers: [],
        bookings: [],
        logs: [],
        customers: [],
        payments: [],
        maintenance: [],
        handovers: [],
        expenses: [],
        tasks: [],
        supportTickets: [],
        companySubscriptions: [],
        activeTierId: newCompany.tier_id,
      }));

      return { success: true, company: newCompany, owner: newOwner };
    } catch (err: any) {
      return {
        success: false,
        error: await resolveFirebaseAuthError(err),
      };
    } finally {
      pendingSignupIntentRef.current = null;
      releaseAuthSetup();
      activeAuthSetupPromiseRef.current = null;
    }
  };

  const seedSampleFleetForCompany = () => {
    const activeCompanyId = state.currentCompany.id;
    const suffix = activeCompanyId.replace(/[^a-zA-Z0-9]/g, '').slice(-6) || 'ten';
    const activePlan =
      state.platformPlans.find((p) => p.tier_key === state.activeTierId) ||
      SUBSCRIPTION_TIERS.find((t) => t.id === state.activeTierId);
    const maxAllowed = Math.min(activePlan?.max_vehicles ?? 12, 12);

    const starterVehicles: Vehicle[] = INITIAL_VEHICLES.slice(0, maxAllowed).map((v, idx) => ({
      ...v,
      id: `veh-${suffix}-${String(idx + 1).padStart(2, '0')}`,
      company_id: activeCompanyId,
      status: 'Available',
    }));

    const starterDrivers: Driver[] = INITIAL_DRIVERS.slice(0, 2).map((d, idx) => ({
      ...d,
      id: `drv-${suffix}-0${idx + 1}`,
      company_id: activeCompanyId,
      status: 'Available',
    }));

    const newLog: ActivityLog = {
      id: `log-${Date.now()}`,
      company_id: activeCompanyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: 'Starter Sample Cars Loaded',
      details: `Added ${starterVehicles.length} sample cars and ${starterDrivers.length} drivers to ${state.currentCompany.name}.`,
      category: 'fleet',
    };

    if (isLiveSyncEnabled()) {
      for (const v of starterVehicles) {
        setDoc(doc(db, 'vehicles', v.id), cleanForFirestore(v)).catch(() => {});
      }
      for (const d of starterDrivers) {
        setDoc(doc(db, 'drivers', d.id), cleanForFirestore(d)).catch(() => {});
      }
      setDoc(doc(db, 'activity_logs', newLog.id), cleanForFirestore(newLog)).catch(() => {});
    }

    setState((prev) => ({
      ...prev,
      vehicles: [...starterVehicles, ...prev.vehicles],
      drivers: [...starterDrivers, ...prev.drivers],
      logs: [newLog, ...prev.logs],
    }));
  };

  const importCatalogVehiclesToCompany = async (): Promise<{
    success: boolean;
    importedCount: number;
    skippedCount: number;
    error?: string;
  }> => {
    const activeCompanyId = state.currentCompany.id;
    const suffix = activeCompanyId.replace(/[^a-zA-Z0-9]/g, '').slice(-6) || 'ten';

    const companyVehicles = state.vehicles.filter(
      (v) =>
        (v.company_id || activeCompanyId) === activeCompanyId &&
        v.status !== 'Archived' &&
        !v.is_archived
    );
    const existingPlates = new Set(companyVehicles.map((v) => v.plate_number.trim().toUpperCase()));
    const existingIds = new Set(companyVehicles.map((v) => v.id));

    const activePlan =
      state.platformPlans.find((p) => p.tier_key === state.activeTierId) ||
      SUBSCRIPTION_TIERS.find((t) => t.id === state.activeTierId);
    const isUnlimited =
      isSuperAdminEmail(state.currentUser.email) || (activePlan?.max_vehicles ?? 999) >= 999;
    const maxVehicles = isUnlimited ? 999 : activePlan?.max_vehicles ?? 999;
    const remainingSlots = Math.max(0, maxVehicles - companyVehicles.length);

    const catalogPool = [...AFRIKIE_CATALOG_VEHICLES];
    const candidates = catalogPool.filter(
      (v) => !existingPlates.has(v.plate_number.trim().toUpperCase())
    );
    const skippedCount = catalogPool.length - candidates.length;

    if (candidates.length === 0) {
      return {
        success: true,
        importedCount: 0,
        skippedCount,
        error: 'All expanded Rwanda catalog cars are already in your fleet.',
      };
    }

    if (remainingSlots <= 0) {
      return {
        success: false,
        importedCount: 0,
        skippedCount,
        error: `Fleet limit reached (${companyVehicles.length}/${maxVehicles} vehicles on ${
          activePlan?.name || state.activeTierId
        } plan). Upgrade to Enterprise for unlimited cars.`,
      };
    }

    const toImport = candidates.slice(0, remainingSlots).map((v, idx) => {
      const candidateId =
        activeCompanyId === 'comp-kigali-exec'
          ? v.id
          : `veh-${suffix}-cat-${String(idx + 1).padStart(2, '0')}`;
      const finalId = existingIds.has(candidateId) ? generateUniqueId('veh') : candidateId;
      existingIds.add(finalId);
      return {
        ...v,
        id: finalId,
        company_id: activeCompanyId,
        status: 'Available' as const,
      };
    });

    const newLog: ActivityLog = {
      id: generateUniqueId('log'),
      company_id: activeCompanyId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      action: 'Rwanda Fleet Catalog Imported',
      details: `Added ${toImport.length} rental cars to ${state.currentCompany.name}.`,
      category: 'fleet',
    };

    if (isLiveSyncEnabled()) {
      const writeResults = await Promise.allSettled(
        toImport.map((v) =>
          setDoc(doc(db, 'vehicles', v.id), cleanForFirestore(v))
        )
      );
      const savedVehicles = toImport.filter((_, idx) => writeResults[idx]?.status === 'fulfilled');
      const failedResults = writeResults.filter(
        (r): r is PromiseRejectedResult => r.status === 'rejected'
      );

      if (savedVehicles.length === 0 && failedResults.length > 0) {
        const firstErr = failedResults[0].reason;
        const msg =
          firstErr instanceof Error
            ? firstErr.message
            : 'Could not save catalog cars to the live database. Please check your connection and email verification.';
        return {
          success: false,
          importedCount: 0,
          skippedCount,
          error: msg,
        };
      }

      await setDoc(doc(db, 'activity_logs', newLog.id), cleanForFirestore(newLog)).catch(() => {});
      await updateDoc(doc(db, 'companies', activeCompanyId), {
        vehicle_count: companyVehicles.length + savedVehicles.length,
      }).catch(() => {});

      setState((prev) => ({
        ...prev,
        vehicles: [...prev.vehicles, ...savedVehicles],
        logs: [newLog, ...prev.logs],
      }));

      return {
        success: true,
        importedCount: savedVehicles.length,
        skippedCount: skippedCount + failedResults.length,
        error:
          failedResults.length > 0
            ? `Saved ${savedVehicles.length} cars (${failedResults.length} skipped due to network or permission error).`
            : undefined,
      };
    }

    setState((prev) => ({
      ...prev,
      vehicles: [...prev.vehicles, ...toImport],
      logs: [newLog, ...prev.logs],
    }));

    return {
      success: true,
      importedCount: toImport.length,
      skippedCount,
    };
  };

  const setTier = (tierId: 'starter' | 'growth' | 'enterprise') => {
    if (isLiveSyncEnabled()) {
      updateDoc(doc(db, 'companies', state.currentCompany.id), { tier_id: tierId }).catch(() => {});
    }
    setState((prev) => ({
      ...prev,
      activeTierId: tierId,
      currentCompany: {
        ...prev.currentCompany,
        tier_id: tierId,
      },
    }));
  };

  // ============================================================================
  // Immutable Platform Audit Logger & Superadmin Actions (Release 1 & 2)
  // ============================================================================

  const createAuditEntry = (params: {
    action: string;
    affected_entity_type: PlatformAuditLog['affected_entity_type'];
    affected_entity_id: string;
    affected_entity_label: string;
    reason: string;
    before_value?: string;
    after_value?: string;
  }): PlatformAuditLog => {
    const actor = state.currentUser;
    const matchedAdmin = state.platformAdmins.find(
      (a) => a.email.toLowerCase() === actor.email.toLowerCase()
    );
    const entry: PlatformAuditLog = {
      id: generateUniqueId('paud'),
      actor_name: actor.name,
      actor_email: actor.email,
      actor_role: matchedAdmin?.sub_role || actor.role,
      action: params.action,
      affected_entity_type: params.affected_entity_type,
      affected_entity_id: params.affected_entity_id,
      affected_entity_label: params.affected_entity_label,
      reason: params.reason || 'Administrative action recorded via Superadmin Control Center',
      before_value: params.before_value,
      after_value: params.after_value,
      correlation_id: generateUniqueId('CORR'),
      timestamp: new Date().toISOString(),
    };
    if (auth.currentUser) {
      setDoc(doc(db, 'platform_audit_logs', entry.id), cleanForFirestore(entry)).catch(() => {});
    }
    return entry;
  };

  const updateCompanyStatus = (companyId: string, status: CompanyStatus, reason?: string) => {
    const target = state.companies.find((c) => c.id === companyId);
    if (!target) return;
    const audit = createAuditEntry({
      action: `Company Status Changed to ${status}`,
      affected_entity_type: 'Company',
      affected_entity_id: companyId,
      affected_entity_label: target.name,
      reason: reason?.trim() || `Tenant status updated to ${status}`,
      before_value: target.status || 'Active',
      after_value: status,
    });

    if (auth.currentUser) {
      updateDoc(doc(db, 'companies', companyId), cleanForFirestore({ status, suspension_reason: reason })).catch(
        () => {}
      );
    }

    const mappedSubStatus =
      status === 'Suspended'
        ? 'Suspended'
        : status === 'Grace Period'
        ? 'Past Due'
        : status === 'Trial'
        ? 'Trial'
        : status === 'Closed'
        ? 'Cancelled'
        : 'Active';

    setState((prev) => ({
      ...prev,
      companies: prev.companies.map((c) =>
        c.id === companyId ? { ...c, status, suspension_reason: reason || c.suspension_reason } : c
      ),
      currentCompany:
        prev.currentCompany.id === companyId
          ? { ...prev.currentCompany, status, suspension_reason: reason || prev.currentCompany.suspension_reason }
          : prev.currentCompany,
      companySubscriptions: prev.companySubscriptions.map((sub) =>
        sub.company_id === companyId
          ? {
              ...sub,
              status: mappedSubStatus,
              last_adjustment_reason: reason || sub.last_adjustment_reason,
              updated_at: new Date().toISOString().slice(0, 10),
            }
          : sub
      ),
      platformAuditLogs: [audit, ...prev.platformAuditLogs],
    }));
  };

  const updateCompanyPlan = (
    companyId: string,
    tierId: 'starter' | 'growth' | 'enterprise',
    reason?: string
  ) => {
    const target = state.companies.find((c) => c.id === companyId);
    const matchingPlan = state.platformPlans.find((p) => p.tier_key === tierId);
    const fee =
      matchingPlan?.monthly_fee_rwf ??
      (tierId === 'enterprise' ? 150000 : tierId === 'growth' ? 75000 : 35000);

    const audit = createAuditEntry({
      action: 'Company Plan Changed',
      affected_entity_type: 'Subscription',
      affected_entity_id: companyId,
      affected_entity_label: target?.name || companyId,
      reason: reason?.trim() || `Plan updated to ${tierId.toUpperCase()}`,
      before_value: target?.tier_id || 'starter',
      after_value: `${tierId} (${fee.toLocaleString()} RWF/mo)`,
    });

    if (auth.currentUser) {
      updateDoc(doc(db, 'companies', companyId), { tier_id: tierId, monthly_fee_rwf: fee }).catch(() => {});
    }

    setState((prev) => ({
      ...prev,
      companies: prev.companies.map((c) =>
        c.id === companyId ? { ...c, tier_id: tierId, monthly_fee_rwf: fee } : c
      ),
      currentCompany:
        prev.currentCompany.id === companyId
          ? { ...prev.currentCompany, tier_id: tierId, monthly_fee_rwf: fee }
          : prev.currentCompany,
      activeTierId: prev.currentCompany.id === companyId ? tierId : prev.activeTierId,
      companySubscriptions: prev.companySubscriptions.map((sub) =>
        sub.company_id === companyId
          ? {
              ...sub,
              plan_id: matchingPlan?.id || `plan-${tierId}`,
              plan_name: matchingPlan?.name || tierId,
              monthly_fee_rwf: fee,
              last_adjustment_reason: reason || `Changed to ${tierId}`,
              updated_at: new Date().toISOString().slice(0, 10),
            }
          : sub
      ),
      platformAuditLogs: [audit, ...prev.platformAuditLogs],
    }));
  };

  const switchCompanyContext = (companyId: string, reason?: string) => {
    const target = state.companies.find((c) => c.id === companyId);
    if (!target) return;
    const audit = createAuditEntry({
      action: 'Tenant Context Switched (Audited)',
      affected_entity_type: 'Company',
      affected_entity_id: target.id,
      affected_entity_label: target.name,
      reason: reason || 'Superadmin switched active tenant workspace context for operational inspection.',
      before_value: state.currentCompany.name,
      after_value: target.name,
    });

    setState((prev) => ({
      ...prev,
      currentCompany: target,
      activeTierId: target.tier_id,
      platformAuditLogs: [audit, ...prev.platformAuditLogs],
    }));
  };

  const addTenantCompany = (
    companyData: Omit<Company, 'id' | 'created_at'>,
    ownerName: string,
    ownerEmail: string,
    ownerPhone: string
  ) => {
    const slug = companyData.slug || companyData.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const id = generateUniqueId(`comp-${slug.slice(0, 12)}`);
    const monthlyFee =
      companyData.tier_id === 'enterprise' ? 150000 : companyData.tier_id === 'growth' ? 75000 : 35000;

    const newCompany: Company = {
      ...companyData,
      id,
      slug,
      status: companyData.status || 'Active',
      monthly_fee_rwf: monthlyFee,
      owner_name: ownerName,
      branches_count: companyData.branches_count || 1,
      last_activity: new Date().toISOString(),
      created_at: new Date().toISOString(),
    };

    const newOwner: User = {
      id: generateUniqueId('usr-owner'),
      name: ownerName,
      email: ownerEmail,
      phone: ownerPhone,
      role: 'owner',
      company_id: id,
      status: 'Active',
      created_at: new Date().toISOString().slice(0, 10),
    };

    const newSubscription: CompanySubscription = {
      id: generateUniqueId(`sub-${slug.slice(0, 12)}`),
      company_id: id,
      company_name: newCompany.name,
      plan_id: `plan-${newCompany.tier_id}`,
      plan_name: newCompany.tier_id.charAt(0).toUpperCase() + newCompany.tier_id.slice(1),
      status: newCompany.status === 'Trial' ? 'Trial' : 'Active',
      start_date: new Date().toISOString().slice(0, 10),
      renewal_date:
        newCompany.renewal_date ||
        new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
      monthly_fee_rwf: newCompany.status === 'Trial' ? 0 : monthlyFee,
      auto_renew: true,
      updated_at: new Date().toISOString().slice(0, 10),
    };

    const audit = createAuditEntry({
      action: 'Tenant Company Onboarded',
      affected_entity_type: 'Company',
      affected_entity_id: id,
      affected_entity_label: newCompany.name,
      reason: `Onboarded new ${newCompany.business_type} operator on ${newCompany.tier_id} plan.`,
      after_value: `${newCompany.name} (${newCompany.status})`,
    });

    if (auth.currentUser) {
      setDoc(doc(db, 'companies', newCompany.id), cleanForFirestore(newCompany)).catch(() => {});
      setDoc(doc(db, 'users', newOwner.id), cleanForFirestore(newOwner)).catch(() => {});
      setDoc(doc(db, 'company_subscriptions', newSubscription.id), cleanForFirestore(newSubscription)).catch(
        () => {}
      );
    }

    setState((prev) => ({
      ...prev,
      companies: [newCompany, ...prev.companies],
      users: [newOwner, ...prev.users],
      companySubscriptions: [newSubscription, ...prev.companySubscriptions],
      platformAuditLogs: [audit, ...prev.platformAuditLogs],
    }));

    return newCompany;
  };

  const updateUserStatusByAdmin = (
    userId: string,
    status: 'Active' | 'Suspended' | 'Deactivated',
    reason: string
  ) => {
    const target = state.users.find((u) => u.id === userId);
    if (!target) return;
    if (isSuperAdminEmail(target.email)) return;

    const audit = createAuditEntry({
      action: `Global User ${status}`,
      affected_entity_type: 'User',
      affected_entity_id: userId,
      affected_entity_label: `${target.name} (${target.email})`,
      reason,
      before_value: target.status || 'Active',
      after_value: status,
    });

    if (auth.currentUser) {
      updateDoc(doc(db, 'users', userId), cleanForFirestore({ status, suspension_reason: reason })).catch(
        () => {}
      );
    }

    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === userId ? { ...u, status, suspension_reason: reason } : u)),
      platformAuditLogs: [audit, ...prev.platformAuditLogs],
    }));
  };

  const revokeUserSessions = (userId: string, reason: string) => {
    const target = state.users.find((u) => u.id === userId);
    if (!target) return;
    const nowIso = new Date().toISOString();
    const audit = createAuditEntry({
      action: 'User Sessions Force-Revoked',
      affected_entity_type: 'User',
      affected_entity_id: userId,
      affected_entity_label: `${target.name} (${target.email})`,
      reason,
      after_value: `Revoked at ${nowIso}`,
    });

    if (auth.currentUser) {
      updateDoc(doc(db, 'users', userId), cleanForFirestore({ sessions_revoked_at: nowIso })).catch(
        () => {}
      );
    }

    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === userId ? { ...u, sessions_revoked_at: nowIso } : u)),
      platformAuditLogs: [audit, ...prev.platformAuditLogs],
    }));
  };

  const triggerUserRecovery = (userId: string) => {
    const target = state.users.find((u) => u.id === userId);
    if (!target) return;
    const nowIso = new Date().toISOString();
    const audit = createAuditEntry({
      action: 'Account Recovery Initiated',
      affected_entity_type: 'User',
      affected_entity_id: userId,
      affected_entity_label: target.email,
      reason: 'Superadmin initiated secure out-of-band password reset link.',
      after_value: `Recovery dispatched ${nowIso}`,
    });

    if (auth.currentUser) {
      updateDoc(doc(db, 'users', userId), cleanForFirestore({ recovery_requested_at: nowIso })).catch(
        () => {}
      );
      if (target.email && !target.email.endsWith('.local')) {
        sendPasswordResetEmail(auth, target.email).catch(() => {});
      }
    }

    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === userId ? { ...u, recovery_requested_at: nowIso } : u)),
      platformAuditLogs: [audit, ...prev.platformAuditLogs],
    }));
  };

  const savePlatformPlan = (plan: PlatformPlan, reason: string) => {
    const existing = state.platformPlans.find((p) => p.id === plan.id);
    const updatedPlan: PlatformPlan = {
      ...plan,
      updated_at: new Date().toISOString().slice(0, 10),
    };
    const audit = createAuditEntry({
      action: existing ? 'Subscription Plan Updated' : 'Subscription Plan Created',
      affected_entity_type: 'Plan',
      affected_entity_id: updatedPlan.id,
      affected_entity_label: updatedPlan.name,
      reason,
      before_value: existing ? `${existing.monthly_fee_rwf} RWF (${existing.max_vehicles} cars)` : undefined,
      after_value: `${updatedPlan.monthly_fee_rwf} RWF (${updatedPlan.max_vehicles} cars)`,
    });

    if (auth.currentUser) {
      setDoc(doc(db, 'platform_plans', updatedPlan.id), cleanForFirestore(updatedPlan)).catch(() => {});
    }

    setState((prev) => ({
      ...prev,
      platformPlans: existing
        ? prev.platformPlans.map((p) => (p.id === updatedPlan.id ? updatedPlan : p))
        : [...prev.platformPlans, updatedPlan],
      platformAuditLogs: [audit, ...prev.platformAuditLogs],
    }));
  };

  const extendCompanySubscription = (subscriptionId: string, newRenewalDate: string, reason: string) => {
    const target = state.companySubscriptions.find((s) => s.id === subscriptionId);
    if (!target) return;
    const updatedAt = new Date().toISOString().slice(0, 10);
    const audit = createAuditEntry({
      action: 'Subscription Renewal Extended',
      affected_entity_type: 'Subscription',
      affected_entity_id: subscriptionId,
      affected_entity_label: target.company_name,
      reason,
      before_value: target.renewal_date,
      after_value: newRenewalDate,
    });

    if (auth.currentUser) {
      updateDoc(
        doc(db, 'company_subscriptions', subscriptionId),
        cleanForFirestore({
          renewal_date: newRenewalDate,
          status: 'Active',
          last_adjustment_reason: reason,
          updated_at: updatedAt,
        })
      ).catch(() => {});
      updateDoc(
        doc(db, 'companies', target.company_id),
        cleanForFirestore({ renewal_date: newRenewalDate, status: 'Active' })
      ).catch(() => {});
    }

    setState((prev) => ({
      ...prev,
      companySubscriptions: prev.companySubscriptions.map((s) =>
        s.id === subscriptionId
          ? {
              ...s,
              renewal_date: newRenewalDate,
              status: 'Active',
              last_adjustment_reason: reason,
              updated_at: updatedAt,
            }
          : s
      ),
      companies: prev.companies.map((c) =>
        c.id === target.company_id ? { ...c, renewal_date: newRenewalDate, status: 'Active' } : c
      ),
      platformAuditLogs: [audit, ...prev.platformAuditLogs],
    }));
  };

  const grantCompanyTrial = (companyId: string, trialDays: number, reason: string) => {
    const target = state.companies.find((c) => c.id === companyId);
    if (!target) return;
    const trialEnd = new Date(Date.now() + trialDays * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const updatedAt = new Date().toISOString().slice(0, 10);
    const audit = createAuditEntry({
      action: `Granted ${trialDays}-Day Trial`,
      affected_entity_type: 'Subscription',
      affected_entity_id: companyId,
      affected_entity_label: target.name,
      reason,
      before_value: target.status || 'Active',
      after_value: `Trial until ${trialEnd}`,
    });

    if (auth.currentUser) {
      updateDoc(
        doc(db, 'companies', companyId),
        cleanForFirestore({ status: 'Trial', trial_ends_at: trialEnd, renewal_date: trialEnd })
      ).catch(() => {});
      const matchingSub = state.companySubscriptions.find((s) => s.company_id === companyId);
      if (matchingSub) {
        updateDoc(
          doc(db, 'company_subscriptions', matchingSub.id),
          cleanForFirestore({
            status: 'Trial',
            trial_end_date: trialEnd,
            renewal_date: trialEnd,
            last_adjustment_reason: reason,
            updated_at: updatedAt,
          })
        ).catch(() => {});
      }
    }

    setState((prev) => ({
      ...prev,
      companies: prev.companies.map((c) =>
        c.id === companyId ? { ...c, status: 'Trial', trial_ends_at: trialEnd, renewal_date: trialEnd } : c
      ),
      companySubscriptions: prev.companySubscriptions.map((s) =>
        s.company_id === companyId
          ? {
              ...s,
              status: 'Trial',
              trial_end_date: trialEnd,
              renewal_date: trialEnd,
              last_adjustment_reason: reason,
              updated_at: updatedAt,
            }
          : s
      ),
      platformAuditLogs: [audit, ...prev.platformAuditLogs],
    }));
  };

  const reconcileSaasPayment = (
    paymentId: string,
    nextStatus: SaasPaymentStatus,
    reconciliationNotes: string
  ) => {
    const target = state.saasPayments.find((p) => p.id === paymentId);
    if (!target) return;
    const ebmRef =
      nextStatus === 'Successful'
        ? target.ebm_invoice_ref || `EBM-SAAS-2026-${Math.floor(1000 + Math.random() * 9000)}`
        : target.ebm_invoice_ref;

    const audit = createAuditEntry({
      action: `SaaS Payment Reconciled (${nextStatus})`,
      affected_entity_type: 'SaasPayment',
      affected_entity_id: paymentId,
      affected_entity_label: `${target.transaction_ref} · ${target.company_name}`,
      reason: reconciliationNotes,
      before_value: target.status,
      after_value: nextStatus,
    });

    if (auth.currentUser) {
      updateDoc(
        doc(db, 'saas_payments', paymentId),
        cleanForFirestore({
          status: nextStatus,
          reconciliation_notes: reconciliationNotes,
          reconciled_by: state.currentUser.email,
          ebm_invoice_ref: ebmRef,
        })
      ).catch(() => {});
    }

    setState((prev) => ({
      ...prev,
      saasPayments: prev.saasPayments.map((p) =>
        p.id === paymentId
          ? {
              ...p,
              status: nextStatus,
              reconciliation_notes: reconciliationNotes,
              reconciled_by: prev.currentUser.email,
              ebm_invoice_ref: ebmRef,
            }
          : p
      ),
      companies:
        nextStatus === 'Successful'
          ? prev.companies.map((c) => (c.id === target.company_id ? { ...c, status: 'Active' } : c))
          : prev.companies,
      companySubscriptions:
        nextStatus === 'Successful'
          ? prev.companySubscriptions.map((s) =>
              s.id === target.subscription_id ? { ...s, status: 'Active' } : s
            )
          : prev.companySubscriptions,
      platformAuditLogs: [audit, ...prev.platformAuditLogs],
    }));
  };

  const refundSaasPayment = (paymentId: string, refundAmountRwf: number, reason: string) => {
    const target = state.saasPayments.find((p) => p.id === paymentId);
    if (!target) return;
    const isFull = refundAmountRwf >= target.amount_rwf;
    const nextStatus: SaasPaymentStatus = isFull ? 'Refunded' : 'Partially Refunded';

    const audit = createAuditEntry({
      action: `SaaS Payment ${nextStatus}`,
      affected_entity_type: 'SaasPayment',
      affected_entity_id: paymentId,
      affected_entity_label: `${target.transaction_ref} · ${target.company_name}`,
      reason,
      before_value: `${target.status} (${target.amount_rwf.toLocaleString()} RWF)`,
      after_value: `${nextStatus} (-${refundAmountRwf.toLocaleString()} RWF)`,
    });

    if (auth.currentUser) {
      updateDoc(
        doc(db, 'saas_payments', paymentId),
        cleanForFirestore({
          status: nextStatus,
          refunded_amount_rwf: refundAmountRwf,
          refund_reason: reason,
          reconciled_by: state.currentUser.email,
        })
      ).catch(() => {});
    }

    setState((prev) => ({
      ...prev,
      saasPayments: prev.saasPayments.map((p) =>
        p.id === paymentId
          ? {
              ...p,
              status: nextStatus,
              refunded_amount_rwf: refundAmountRwf,
              refund_reason: reason,
              reconciled_by: prev.currentUser.email,
            }
          : p
      ),
      platformAuditLogs: [audit, ...prev.platformAuditLogs],
    }));
  };

  const logAuditedBookingInspection = (bookingId: string, bookingLabel: string) => {
    const audit = createAuditEntry({
      action: 'Sensitive Data Access: Cross-Tenant Booking Inspected',
      affected_entity_type: 'Booking',
      affected_entity_id: bookingId,
      affected_entity_label: bookingLabel,
      reason: 'Superadmin opened read-only cross-company booking & dispute dossier.',
    });
    setState((prev) => ({
      ...prev,
      platformAuditLogs: [audit, ...prev.platformAuditLogs],
    }));
  };

  const addSupportTicket = (
    ticketData: Omit<SupportTicket, 'id' | 'ticket_ref' | 'status' | 'created_at'>
  ) => {
    const ticketRef = `TCK-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const newTicket: SupportTicket = {
      ...ticketData,
      id: generateUniqueId('tck'),
      ticket_ref: ticketRef,
      status: 'New',
      requester_type: ticketData.requester_type || 'Storefront Customer',
      company_id: ticketData.company_id || state.currentCompany.id,
      company_name: ticketData.company_name || state.currentCompany.name,
      created_at: new Date().toISOString(),
    };

    if (isLiveStorefrontSync()) {
      setDoc(doc(db, 'support_tickets', newTicket.id), cleanForFirestore(newTicket)).catch(() => {});
    }

    setState((prev) => ({
      ...prev,
      supportTickets: [newTicket, ...prev.supportTickets],
    }));
    return newTicket;
  };

  const updateSupportTicket = (
    ticketId: string,
    updates: Partial<SupportTicket>,
    newInternalNote?: string
  ) => {
    const target = state.supportTickets.find((t) => t.id === ticketId);
    if (!target) return;

    const appendedNotes = newInternalNote?.trim()
      ? [
          ...(target.internal_notes || []),
          {
            id: `note-${Date.now()}`,
            author: state.currentUser.name,
            note: newInternalNote.trim(),
            created_at: new Date().toISOString(),
          },
        ]
      : target.internal_notes;

    const updatedTicket: SupportTicket = {
      ...target,
      ...updates,
      internal_notes: appendedNotes,
      updated_at: new Date().toISOString(),
    };

    const audit = createAuditEntry({
      action: `Support Ticket Updated (${updatedTicket.status})`,
      affected_entity_type: 'SupportTicket',
      affected_entity_id: ticketId,
      affected_entity_label: `${target.ticket_ref} · ${target.customer_name}`,
      reason: newInternalNote?.trim() || updates.response?.trim() || `Status set to ${updatedTicket.status}`,
      before_value: target.status,
      after_value: updatedTicket.status,
    });

    if (auth.currentUser) {
      updateDoc(doc(db, 'support_tickets', ticketId), cleanForFirestore(updatedTicket)).catch(() => {});
    }

    setState((prev) => ({
      ...prev,
      supportTickets: prev.supportTickets.map((t) => (t.id === ticketId ? updatedTicket : t)),
      platformAuditLogs: [audit, ...prev.platformAuditLogs],
    }));
  };

  const saveNotificationTemplate = (template: NotificationTemplate) => {
    const exists = state.notificationTemplates.some((t) => t.id === template.id);
    const updated: NotificationTemplate = {
      ...template,
      updated_at: new Date().toISOString().slice(0, 10),
    };
    const audit = createAuditEntry({
      action: exists ? 'Notification Template Edited' : 'Notification Template Created',
      affected_entity_type: 'Notification',
      affected_entity_id: updated.id,
      affected_entity_label: `${updated.name} (${updated.channel})`,
      reason: 'Updated platform messaging template.',
    });

    setState((prev) => ({
      ...prev,
      notificationTemplates: exists
        ? prev.notificationTemplates.map((t) => (t.id === updated.id ? updated : t))
        : [updated, ...prev.notificationTemplates],
      platformAuditLogs: [audit, ...prev.platformAuditLogs],
    }));
  };

  const sendPlatformNotification = (
    templateId: string,
    recipient: string,
    companyName?: string
  ) => {
    const tpl = state.notificationTemplates.find((t) => t.id === templateId);
    if (!tpl) return;
    const provider =
      tpl.channel === 'SMS'
        ? "Africa's Talking SMS"
        : tpl.channel === 'WhatsApp'
        ? 'Meta WhatsApp Cloud API'
        : tpl.channel === 'Email'
        ? 'SendGrid Rwanda Relay'
        : 'ModokaLinka In-App Push';

    const delivery: NotificationDeliveryLog = {
      id: generateUniqueId('ndel'),
      template_id: tpl.id,
      template_name: tpl.name,
      channel: tpl.channel,
      recipient,
      company_name: companyName,
      provider,
      status: 'Provider Accepted',
      sent_at: new Date().toISOString(),
    };

    const audit = createAuditEntry({
      action: 'Platform Notification Dispatched',
      affected_entity_type: 'Notification',
      affected_entity_id: delivery.id,
      affected_entity_label: `${tpl.channel} -> ${recipient}`,
      reason: `Dispatched template "${tpl.name}" via ${provider}.`,
    });

    setState((prev) => ({
      ...prev,
      notificationDeliveryLogs: [delivery, ...prev.notificationDeliveryLogs],
      platformAuditLogs: [audit, ...prev.platformAuditLogs],
    }));
  };

  const getAuthHeaders = async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (auth.currentUser) {
      try {
        const token = await auth.currentUser.getIdToken();
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }
      } catch {
        // ignore token fetch failure; backend responds 401 when required
      }
    }
    return headers;
  };

  const getIntegrationById = (id: string) =>
    state.platformIntegrations.find((item) => item.id === id);

  const persistIntegrationDoc = (updated: PlatformIntegration) => {
    if (auth.currentUser && !state.isDemoMode && isSuperAdminEmail(state.currentUser.email)) {
      const sanitized: PlatformIntegration = {
        ...updated,
        endpoint_label: (updated.endpoint_label || '').slice(0, 240),
        api_spec_summary: updated.api_spec_summary ? updated.api_spec_summary.slice(0, 500) : undefined,
        recent_errors: (updated.recent_errors || []).slice(0, 10).map((e) => String(e).slice(0, 300)),
      };
      setDoc(doc(db, 'platform_integrations', updated.id), cleanForFirestore(sanitized)).catch((err) =>
        console.warn('Firestore platform_integrations save notice:', err)
      );
    }
  };

  const toggleIntegration = (integrationId: string, reason: string) => {
    const target = state.platformIntegrations.find((i) => i.id === integrationId);
    if (!target) return;
    const nextEnabled = !target.is_enabled;
    const nowIso = new Date().toISOString();
    const updatedDoc: PlatformIntegration = {
      ...target,
      is_enabled: nextEnabled,
      status: nextEnabled ? 'Connected' : 'Disconnected',
      last_checked_at: nowIso,
    };

    const audit = createAuditEntry({
      action: `Integration ${nextEnabled ? 'Enabled' : 'Disabled'}`,
      affected_entity_type: 'Integration',
      affected_entity_id: integrationId,
      affected_entity_label: target.name,
      reason,
      before_value: target.is_enabled ? 'Enabled' : 'Disabled',
      after_value: nextEnabled ? 'Enabled' : 'Disabled',
    });

    persistIntegrationDoc(updatedDoc);

    setState((prev) => ({
      ...prev,
      platformIntegrations: prev.platformIntegrations.map((i) =>
        i.id === integrationId ? updatedDoc : i
      ),
      platformAuditLogs: [audit, ...prev.platformAuditLogs],
    }));
  };

  const updatePlatformIntegrationConfig = (
    integrationId: string,
    updates: {
      environment?: 'sandbox' | 'production';
      config?: Record<string, string | number | boolean>;
      endpoint_label?: string;
    },
    reason: string
  ) => {
    const target = state.platformIntegrations.find((i) => i.id === integrationId);
    if (!target) return;

    const spec = INTEGRATION_SPEC_REGISTRY[integrationId];
    const nextEnvironment = updates.environment || target.environment || 'sandbox';
    const nextConfig = { ...(target.config || {}), ...(updates.config || {}) };
    const autoEndpoint =
      updates.endpoint_label ||
      (spec
        ? (nextEnvironment === 'production' ? spec.productionEndpoint : spec.sandboxEndpoint).replace(/^https?:\/\//, '')
        : target.endpoint_label);

    const updatedDoc: PlatformIntegration = {
      ...target,
      environment: nextEnvironment,
      config: nextConfig,
      endpoint_label: autoEndpoint.slice(0, 240),
      last_checked_at: new Date().toISOString(),
    };

    const audit = createAuditEntry({
      action: 'Integration Config Updated',
      affected_entity_type: 'Integration',
      affected_entity_id: integrationId,
      affected_entity_label: target.name,
      reason,
      before_value: `${target.environment || 'sandbox'} (${JSON.stringify(target.config || {})})`.slice(0, 240),
      after_value: `${nextEnvironment} (${JSON.stringify(nextConfig)})`.slice(0, 240),
    });

    persistIntegrationDoc(updatedDoc);

    setState((prev) => ({
      ...prev,
      platformIntegrations: prev.platformIntegrations.map((i) =>
        i.id === integrationId ? updatedDoc : i
      ),
      platformAuditLogs: [audit, ...prev.platformAuditLogs],
    }));
  };

  const fetchServerIntegrationsStatus = async (): Promise<{
    integrations: ServerIntegrationEnvStatus[];
    recentWebhooks: { provider: string; receivedAt: string; summary: string }[];
    error?: string;
  }> => {
    if (!auth.currentUser || state.isDemoMode) {
      return {
        integrations: [],
        recentWebhooks: [],
        error: 'Sign in with a live Superadmin Google/Firebase account to inspect server environment variables.',
      };
    }
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/integrations/status', { headers });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        return {
          integrations: [],
          recentWebhooks: [],
          error: data?.error || `Server status HTTP ${res.status}`,
        };
      }
      return {
        integrations: Array.isArray(data.integrations) ? data.integrations : [],
        recentWebhooks: Array.isArray(data.recentWebhooks) ? data.recentWebhooks : [],
      };
    } catch (err: any) {
      return {
        integrations: [],
        recentWebhooks: [],
        error: err?.message || 'Could not reach backend /api/integrations/status endpoint.',
      };
    }
  };

  const testIntegrationConnection = async (integrationId: string) => {
    const target = state.platformIntegrations.find((i) => i.id === integrationId);
    const nowIso = new Date().toISOString();

    if (!auth.currentUser || state.isDemoMode) {
      const start = Date.now();
      let status: PlatformIntegration['status'] = target?.is_enabled ? 'Connected' : 'Disconnected';
      let latencyMs = 45;
      let message = 'Demo sandbox check only. Sign in with Firebase to test live server credentials.';
      if (integrationId === 'int-firebase') {
        const reachable = await probeFirestoreRestReachable(3500);
        latencyMs = Math.max(25, Date.now() - start);
        status = reachable ? 'Connected' : 'Degraded';
        message = reachable ? `Firestore REST reachable (${latencyMs}ms).` : 'Firestore REST unreachable.';
      }
      return { ok: status === 'Connected', status, latencyMs, message };
    }

    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/integrations/${encodeURIComponent(integrationId)}/test`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          environment: target?.environment || 'sandbox',
          config: target?.config || {},
        }),
      });
      const data = await res.json();
      const nextStatus: PlatformIntegration['status'] =
        data?.status === 'Connected' || data?.status === 'Degraded' || data?.status === 'Disconnected'
          ? data.status
          : res.ok && data?.ok
          ? 'Connected'
          : 'Degraded';
      const latencyMs = Number(data?.latencyMs || 0);
      const message = String(data?.message || data?.error || `HTTP ${res.status}`);

      if (target) {
        const updatedDoc: PlatformIntegration = {
          ...target,
          status: target.is_enabled ? nextStatus : 'Disconnected',
          latency_ms: latencyMs || target.latency_ms,
          last_checked_at: nowIso,
          recent_errors: data?.ok
            ? []
            : [message.slice(0, 220), ...(target.recent_errors || [])].slice(0, 5),
        };
        persistIntegrationDoc(updatedDoc);
        setState((prev) => ({
          ...prev,
          platformIntegrations: prev.platformIntegrations.map((i) =>
            i.id === integrationId ? updatedDoc : i
          ),
        }));
      }

      return {
        ok: Boolean(data?.ok),
        status: nextStatus,
        latencyMs,
        message,
        missingEnvVars: Array.isArray(data?.missingEnvVars) ? data.missingEnvVars : [],
        endpointTested: data?.endpointTested,
        httpStatus: data?.httpStatus,
      };
    } catch (err: any) {
      return {
        ok: false,
        status: 'Degraded' as const,
        latencyMs: 0,
        message: err?.message || 'Could not reach server /api/integrations test route.',
      };
    }
  };

  const sendRealSmsMessage = async (params: { to: string; message: string }) => {
    const smsIntegration = getIntegrationById('int-africas-talking');
    if (smsIntegration && !smsIntegration.is_enabled) {
      return {
        ok: false,
        disabledByAdmin: true,
        error: "Africa's Talking SMS is turned off by Platform Superadmin.",
      };
    }
    if (!isLiveSyncEnabled()) {
      return {
        ok: true,
        mode: 'demo-sandbox' as const,
        message: 'Sent locally in Demo Sandbox. Sign in with server .env keys to deliver real SMS.',
      };
    }
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/sms/send', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          to: params.to,
          message: params.message,
          environment: smsIntegration?.environment || 'sandbox',
          senderId: smsIntegration?.config?.sender_id || state.settings.sms_sender_id,
        }),
      });
      const data = await res.json();
      return {
        ...data,
        httpStatus: res.status,
      };
    } catch (err: any) {
      return { ok: false, fallbackAllowed: true, error: err?.message || 'SMS request failed.' };
    }
  };

  const initiateMtnMoMoRequest = async (params: {
    paymentId: string;
    bookingId: string;
    amountRwf: number;
    phone: string;
    payerMessage?: string;
  }) => {
    const momoInt = getIntegrationById('int-mtn-momo');
    if (momoInt && !momoInt.is_enabled) {
      return {
        ok: false,
        disabledByAdmin: true,
        error: 'MTN MoMo Collection API is disabled by Platform Superadmin.',
      };
    }
    if (!isLiveSyncEnabled()) {
      return {
        ok: true,
        mode: 'demo-sandbox' as const,
        referenceId: `DEMO-MOMO-${Date.now().toString().slice(-6)}`,
        status: 'SUCCESSFUL',
      };
    }
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/payments/momo/request-to-pay', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          amountRwf: params.amountRwf,
          phone: params.phone,
          bookingId: params.bookingId,
          payerMessage: params.payerMessage,
          environment: momoInt?.environment || 'sandbox',
          currency: momoInt?.config?.currency,
          targetEnvironment: momoInt?.config?.target_environment,
        }),
      });
      const data = await res.json();
      if (data?.ok && data?.referenceId && params.paymentId) {
        updateDoc(doc(db, 'payments', params.paymentId), { provider_ref: data.referenceId }).catch(() => {});
        setState((prev) => ({
          ...prev,
          payments: prev.payments.map((p) =>
            p.id === params.paymentId ? { ...p, provider_ref: data.referenceId } : p
          ),
        }));
      }
      return data;
    } catch (err: any) {
      return { ok: false, fallbackAllowed: true, error: err?.message || 'MTN MoMo request failed.' };
    }
  };

  const checkMtnMoMoStatus = async (referenceId: string) => {
    const momoInt = getIntegrationById('int-mtn-momo');
    if (!isLiveSyncEnabled()) {
      return { ok: true, referenceId, status: 'SUCCESSFUL' };
    }
    try {
      const headers = await getAuthHeaders();
      const env = momoInt?.environment || 'sandbox';
      const targetEnv = String(momoInt?.config?.target_environment || env);
      const res = await fetch(
        `/api/payments/momo/status/${encodeURIComponent(referenceId)}?environment=${encodeURIComponent(env)}&targetEnvironment=${encodeURIComponent(targetEnv)}`,
        { headers }
      );
      return await res.json();
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Status poll failed.' };
    }
  };

  const initiateFlutterwaveMoMo = async (params: {
    paymentId: string;
    bookingId: string;
    amountRwf: number;
    phone: string;
    email?: string;
    fullname: string;
    network?: 'MTN' | 'AIRTEL';
  }) => {
    const flwInt = getIntegrationById('int-flutterwave');
    if (flwInt && !flwInt.is_enabled) {
      return {
        ok: false,
        disabledByAdmin: true,
        error: 'Flutterwave Rwanda Mobile Money is disabled by Platform Superadmin.',
      };
    }
    if (!isLiveSyncEnabled()) {
      return {
        ok: true,
        mode: 'demo-sandbox' as const,
        txRef: `DEMO-FLW-${Date.now().toString().slice(-6)}`,
        message: 'Simulated in Demo Sandbox.',
      };
    }
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/payments/flutterwave/rwanda-momo', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          companyId: state.currentCompany.id,
          txRef: generateUniqueId(`KGF-${params.bookingId.slice(0, 12)}`),
          amountRwf: params.amountRwf,
          email: params.email || 'guest@modokalinka.rw',
          phone: params.phone,
          fullname: params.fullname,
          network: params.network || flwInt?.config?.default_network || 'MTN',
          currency: flwInt?.config?.currency || 'RWF',
        }),
      });
      const data = await res.json();
      if (data?.ok && data?.txRef && params.paymentId) {
        updateDoc(doc(db, 'payments', params.paymentId), { provider_ref: data.txRef }).catch(() => {});
        setState((prev) => ({
          ...prev,
          payments: prev.payments.map((p) =>
            p.id === params.paymentId ? { ...p, provider_ref: data.txRef } : p
          ),
        }));
      }
      return data;
    } catch (err: any) {
      return { ok: false, fallbackAllowed: true, error: err?.message || 'Flutterwave charge failed.' };
    }
  };

  const checkFlutterwaveMoMoStatus = async (txRef: string) => {
    if (!isLiveSyncEnabled()) {
      return { ok: true, txRef, status: 'SUCCESSFUL' };
    }
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(
        `/api/payments/flutterwave/status/${encodeURIComponent(txRef)}`,
        { headers }
      );
      return await res.json();
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Flutterwave verification failed.' };
    }
  };

  const lookupFlightStatus = async (bookingId: string, flightNumber: string) => {
    const kiaInt = getIntegrationById('int-kia-radar');
    if (kiaInt && !kiaInt.is_enabled) {
      return {
        ok: false,
        disabledByAdmin: true,
        error: 'Kigali Airport Flight Radar is disabled by Platform Superadmin.',
      };
    }
    if (!isLiveSyncEnabled()) {
      return {
        ok: true,
        mode: 'demo-sandbox' as const,
        found: true,
        flightIata: flightNumber.replace(/\s+/g, '').toUpperCase(),
        mappedStatus: 'On Time' as const,
        delayMinutes: 0,
      };
    }
    try {
      const headers = await getAuthHeaders();
      const arrIata = String(kiaInt?.config?.arr_iata || 'KGL');
      const res = await fetch(
        `/api/flights/status?flightIata=${encodeURIComponent(flightNumber)}&arrIata=${encodeURIComponent(arrIata)}`,
        { headers }
      );
      const data = await res.json();
      if (data?.ok && data?.found && data?.mappedStatus) {
        updateFlightStatus(bookingId, data.mappedStatus, Number(data.delayMinutes || 0));
      }
      return data;
    } catch (err: any) {
      return { ok: false, fallbackAllowed: true, error: err?.message || 'Flight check failed.' };
    }
  };

  const submitRealEbmReceipt = async (paymentId: string) => {
    const target = state.payments.find((p) => p.id === paymentId);
    if (!target) return { ok: false, error: 'Payment not found.' };

    const ebmInt = getIntegrationById('int-rra-ebm');
    if (ebmInt && !ebmInt.is_enabled) {
      const localNum = generateEBMReceipt(paymentId);
      return {
        ok: true,
        mode: 'local-fallback' as const,
        receiptNumber: localNum,
        message: 'RRA VSDC API is disabled by Superadmin; issued local reference receipt.',
      };
    }

    if (!isLiveSyncEnabled()) {
      const localNum = generateEBMReceipt(paymentId);
      return {
        ok: true,
        mode: 'demo-sandbox' as const,
        receiptNumber: localNum,
        message: 'Issued local Demo Sandbox EBM reference.',
      };
    }

    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/ebm/submit-sale', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          paymentId: target.id,
          bookingId: target.booking_id,
          customerName: target.customer_name,
          totalRwf: target.amount_rwf,
          vatRatePct: Number(ebmInt?.config?.vat_rate_pct || state.platformSettings.vat_rate_pct || 18),
        }),
      });
      const data = await res.json();
      if (data?.ok && data?.receiptNumber) {
        const updates: Partial<PaymentRecord> = {
          ebm_receipt_number: data.receiptNumber,
          ebm_sdc_id: data.sdcId || undefined,
          ebm_rcpt_sign: data.rcptSign || undefined,
          ebm_qr_data: data.intrlData || undefined,
        };
        updateDoc(doc(db, 'payments', paymentId), cleanForFirestore(updates)).catch(() => {});
        setState((prev) => ({
          ...prev,
          payments: prev.payments.map((p) => (p.id === paymentId ? { ...p, ...updates } : p)),
        }));
        return {
          ok: true,
          mode: 'live-vsdc' as const,
          receiptNumber: data.receiptNumber,
          sdcId: data.sdcId,
          rcptSign: data.rcptSign,
          message: data.message || 'Certified by RRA EBM VSDC.',
        };
      }
      if (data?.fallbackAllowed) {
        const localNum = generateEBMReceipt(paymentId);
        return {
          ok: true,
          mode: 'local-fallback' as const,
          receiptNumber: localNum,
          missingEnvVars: data.missingEnvVars,
          message: `VSDC server keys not configured (${(data.missingEnvVars || []).join(', ')}); issued local EBM receipt.`,
        };
      }
      return { ok: false, error: data?.error || data?.message || 'EBM submission failed.' };
    } catch (err: any) {
      const localNum = generateEBMReceipt(paymentId);
      return {
        ok: true,
        mode: 'local-fallback' as const,
        receiptNumber: localNum,
        message: err?.message || 'Issued local EBM reference (VSDC offline).',
      };
    }
  };

  const retryBackgroundJob = (jobId: string) => {
    const target = state.backgroundJobs.find((j) => j.id === jobId);
    if (!target) return;
    const nowIso = new Date().toISOString();
    const audit = createAuditEntry({
      action: 'Background Job Retried',
      affected_entity_type: 'Integration',
      affected_entity_id: jobId,
      affected_entity_label: target.name,
      reason: 'Manual retry triggered from System Health monitor.',
      before_value: target.status,
      after_value: 'Completed',
    });

    setState((prev) => ({
      ...prev,
      backgroundJobs: prev.backgroundJobs.map((j) =>
        j.id === jobId
          ? {
              ...j,
              status: 'Completed',
              last_run_at: nowIso,
              error_message: undefined,
              records_processed: j.records_processed + 1,
            }
          : j
      ),
      platformAuditLogs: [audit, ...prev.platformAuditLogs],
    }));
  };

  const resolveSystemError = (errorId: string) => {
    setState((prev) => ({
      ...prev,
      systemErrorLogs: prev.systemErrorLogs.map((e) => (e.id === errorId ? { ...e, resolved: true } : e)),
    }));
  };

  const logFailedLoginAttempt = (emailAttempt: string, details: string) => {
    const incident: SecurityIncident = {
      id: generateUniqueId('sec'),
      title: `Failed Login Attempt (${emailAttempt})`,
      category: 'Failed Login Spike',
      severity: isSuperAdminEmail(emailAttempt) ? 'Critical' : 'Medium',
      target_email: emailAttempt,
      details,
      status: 'Open',
      assigned_to: 'security@modokalinka.rw',
      created_at: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      securityIncidents: [incident, ...prev.securityIncidents],
    }));
  };

  const resolveSecurityIncident = (
    incidentId: string,
    status: SecurityIncident['status'],
    resolutionNotes: string
  ) => {
    const target = state.securityIncidents.find((i) => i.id === incidentId);
    if (!target) return;
    const audit = createAuditEntry({
      action: `Security Incident ${status}`,
      affected_entity_type: 'Security',
      affected_entity_id: incidentId,
      affected_entity_label: target.title,
      reason: resolutionNotes,
      before_value: target.status,
      after_value: status,
    });

    setState((prev) => ({
      ...prev,
      securityIncidents: prev.securityIncidents.map((i) =>
        i.id === incidentId ? { ...i, status, resolution_notes: resolutionNotes } : i
      ),
      platformAuditLogs: [audit, ...prev.platformAuditLogs],
    }));
  };

  const savePlatformContent = (item: PlatformContentItem) => {
    const exists = state.platformContent.some((c) => c.id === item.id);
    const updated: PlatformContentItem = {
      ...item,
      updated_by: state.currentUser.email,
      updated_at: new Date().toISOString(),
    };
    const audit = createAuditEntry({
      action: exists ? `Content Updated (${updated.status})` : `Content Created (${updated.status})`,
      affected_entity_type: 'Content',
      affected_entity_id: updated.id,
      affected_entity_label: `${updated.title} v${updated.version}`,
      reason: `Updated ${updated.type} content item.`,
    });

    setState((prev) => ({
      ...prev,
      platformContent: exists
        ? prev.platformContent.map((c) => (c.id === updated.id ? updated : c))
        : [updated, ...prev.platformContent],
      platformAuditLogs: [audit, ...prev.platformAuditLogs],
    }));
  };

  const updatePlatformSettings = (updates: Partial<PlatformSettings>, reason: string) => {
    const nextSettings: PlatformSettings = {
      ...state.platformSettings,
      ...updates,
      updated_at: new Date().toISOString(),
    };
    const audit = createAuditEntry({
      action: 'Platform Settings Updated',
      affected_entity_type: 'Settings',
      affected_entity_id: 'global-platform-settings',
      affected_entity_label: nextSettings.platform_name,
      reason,
      after_value: updates.maintenance_mode !== undefined ? `Maintenance=${updates.maintenance_mode}` : 'Config updated',
    });

    if (auth.currentUser) {
      setDoc(doc(db, 'platform_settings', 'global'), cleanForFirestore(nextSettings)).catch(() => {});
    }

    setState((prev) => ({
      ...prev,
      platformSettings: nextSettings,
      platformAuditLogs: [audit, ...prev.platformAuditLogs],
    }));
  };

  const createPlatformAdmin = (
    data: { name: string; email: string; phone: string; sub_role: SuperAdminSubRole },
    reason: string
  ): { success: boolean; error?: string } => {
    const actorAdmin = state.platformAdmins.find(
      (a) => a.email.toLowerCase() === state.currentUser.email.toLowerCase()
    );
    const dummyTarget: PlatformAdmin = {
      id: generateUniqueId('adm'),
      name: data.name.trim(),
      email: data.email.trim().toLowerCase(),
      phone: data.phone.trim(),
      sub_role: data.sub_role,
      status: 'Active',
      permissions: getDefaultRolePermissions(data.sub_role),
      created_at: new Date().toISOString(),
    };
    const guard = canModifyPlatformAdmin(actorAdmin, dummyTarget, data.sub_role);
    if (!guard.allowed) {
      return { success: false, error: guard.reason };
    }

    const audit = createAuditEntry({
      action: 'Platform Admin Added',
      affected_entity_type: 'PlatformAdmin',
      affected_entity_id: dummyTarget.id,
      affected_entity_label: `${dummyTarget.name} (${dummyTarget.sub_role})`,
      reason,
      after_value: dummyTarget.email,
    });

    setState((prev) => ({
      ...prev,
      platformAdmins: [...prev.platformAdmins, dummyTarget],
      platformAuditLogs: [audit, ...prev.platformAuditLogs],
    }));
    return { success: true };
  };

  const updatePlatformAdmin = (
    adminId: string,
    updates: Partial<PlatformAdmin>,
    reason: string
  ): { success: boolean; error?: string } => {
    const actorAdmin = state.platformAdmins.find(
      (a) => a.email.toLowerCase() === state.currentUser.email.toLowerCase()
    );
    const targetAdmin = state.platformAdmins.find((a) => a.id === adminId);
    if (!targetAdmin) return { success: false, error: 'Administrator not found.' };

    const guard = canModifyPlatformAdmin(actorAdmin, targetAdmin, updates.sub_role);
    if (!guard.allowed) {
      return { success: false, error: guard.reason };
    }

    const nextSubRole = updates.sub_role || targetAdmin.sub_role;
    const nextPermissions =
      updates.permissions ||
      (updates.sub_role && updates.sub_role !== targetAdmin.sub_role
        ? getDefaultRolePermissions(nextSubRole)
        : targetAdmin.permissions);

    const updatedAdmin: PlatformAdmin = {
      ...targetAdmin,
      ...updates,
      sub_role: nextSubRole,
      permissions: nextPermissions,
    };

    const audit = createAuditEntry({
      action: 'Platform Admin Updated',
      affected_entity_type: 'PlatformAdmin',
      affected_entity_id: adminId,
      affected_entity_label: `${updatedAdmin.name} (${updatedAdmin.email})`,
      reason,
      before_value: `${targetAdmin.sub_role} / ${targetAdmin.status}`,
      after_value: `${updatedAdmin.sub_role} / ${updatedAdmin.status}`,
    });

    setState((prev) => ({
      ...prev,
      platformAdmins: prev.platformAdmins.map((a) => (a.id === adminId ? updatedAdmin : a)),
      platformAuditLogs: [audit, ...prev.platformAuditLogs],
    }));
    return { success: true };
  };

  const updateCompanySettings = (newSettings: Partial<CompanySettings>) => {
    const companyId = state.currentCompany.id;
    const sanitizedUpdates: Partial<CompanySettings> = { ...newSettings };
    if (!canManagePrivacyMode(state.currentUser.role)) {
      delete sanitizedUpdates.owner_privacy_mode;
      delete sanitizedUpdates.privacy_mode;
      delete sanitizedUpdates.private_owner_notes;
    } else {
      if (sanitizedUpdates.privacy_mode !== undefined) {
        sanitizedUpdates.owner_privacy_mode = sanitizedUpdates.privacy_mode !== 'transparent';
      } else if (sanitizedUpdates.owner_privacy_mode !== undefined && sanitizedUpdates.privacy_mode === undefined) {
        sanitizedUpdates.privacy_mode = sanitizedUpdates.owner_privacy_mode ? 'strict' : 'transparent';
      }
    }
    const nextSettings: CompanySettings = {
      ...DEFAULT_COMPANY_SETTINGS,
      ...state.settings,
      ...sanitizedUpdates,
      company_id: companyId,
      updated_at: new Date().toISOString(),
    };

    if (isLiveSyncEnabled()) {
      setDoc(doc(db, 'company_settings', companyId), cleanForFirestore(nextSettings)).catch((err) =>
        handleFirestoreError(err, OperationType.WRITE, `company_settings/${companyId}`)
      );
    }

    setState((prev) => ({
      ...prev,
      settings: nextSettings,
    }));
  };

  const updateCompanyProfile = (profileUpdates: Partial<Company>) => {
    if (isLiveSyncEnabled()) {
      updateDoc(doc(db, 'companies', state.currentCompany.id), cleanForFirestore(profileUpdates)).catch(() => {});
    }
    setState((prev) => {
      const updatedCurrent = { ...prev.currentCompany, ...profileUpdates };
      const updatedCompanies = prev.companies.map((c) =>
        c.id === prev.currentCompany.id ? { ...c, ...profileUpdates } : c
      );
      return {
        ...prev,
        currentCompany: updatedCurrent,
        companies: updatedCompanies,
      };
    });
  };

  const inviteStaffMember = (staff: Omit<User, 'id'>) => {
    const companyId = staff.company_id || state.currentCompany.id;
    const normalizedEmail = staff.email.trim().toLowerCase();
    const inviteRole: Exclude<UserRole, 'superadmin'> =
      staff.role === 'superadmin' ? 'dispatcher' : staff.role;

    if (isLiveSyncEnabled()) {
      const inviteId = `inv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const inviteDoc: StaffInvite = {
        id: inviteId,
        company_id: companyId,
        company_name: state.currentCompany.name,
        name: staff.name.trim(),
        email: normalizedEmail,
        phone: staff.phone?.trim() || '',
        role: inviteRole,
        branch_id: staff.branch_id || undefined,
        allowed_branch_ids: staff.branch_id ? [staff.branch_id] : staff.allowed_branch_ids,
        status: 'Pending',
        invited_by: state.currentUser.email,
        created_at: new Date().toISOString(),
      };
      setDoc(doc(db, 'staff_invites', inviteId), cleanForFirestore(inviteDoc)).catch((err) =>
        handleFirestoreError(err, OperationType.CREATE, `staff_invites/${inviteId}`)
      );
      setState((prev) => ({
        ...prev,
        staffInvites: [inviteDoc, ...prev.staffInvites],
      }));
      return inviteDoc;
    }

    const newStaff: User = {
      ...staff,
      email: normalizedEmail,
      company_id: companyId,
      branch_id: staff.branch_id || undefined,
      allowed_branch_ids: staff.branch_id ? [staff.branch_id] : staff.allowed_branch_ids,
      id: generateUniqueId('usr-staff'),
      status: 'Active',
      created_at: new Date().toISOString().slice(0, 10),
    };

    setState((prev) => ({
      ...prev,
      users: [newStaff, ...prev.users],
    }));

    return newStaff;
  };

  const revokeStaffInvite = (inviteId: string) => {
    if (isLiveSyncEnabled()) {
      deleteDoc(doc(db, 'staff_invites', inviteId)).catch((err) =>
        handleFirestoreError(err, OperationType.DELETE, `staff_invites/${inviteId}`)
      );
    }
    setState((prev) => ({
      ...prev,
      staffInvites: prev.staffInvites.filter((inv) => inv.id !== inviteId),
    }));
  };

  const updateStaffRole = (userId: string, role: UserRole) => {
    if (role === 'superadmin') return;
    if (isLiveSyncEnabled()) {
      updateDoc(doc(db, 'users', userId), { role }).catch(() => {});
      const membId = `${userId}_${state.currentCompany.id}`;
      updateDoc(doc(db, 'company_memberships', membId), {
        role,
        updated_at: new Date().toISOString(),
      }).catch(() => {});
    }
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === userId ? { ...u, role } : u)),
      currentUser: prev.currentUser.id === userId ? { ...prev.currentUser, role } : prev.currentUser,
    }));
  };

  const updateStaffBranch = (userId: string, branchId: string) => {
    const cleanBranchId = branchId.trim();
    const allowed = cleanBranchId ? [cleanBranchId] : [];
    if (isLiveSyncEnabled()) {
      updateDoc(doc(db, 'users', userId), {
        branch_id: cleanBranchId,
        allowed_branch_ids: allowed,
      }).catch(() => {});
      const membId = `${userId}_${state.currentCompany.id}`;
      updateDoc(doc(db, 'company_memberships', membId), {
        branch_id: cleanBranchId,
        allowed_branch_ids: allowed,
        updated_at: new Date().toISOString(),
      }).catch(() => {});
    }
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === userId ? { ...u, branch_id: cleanBranchId || undefined, allowed_branch_ids: allowed } : u
      ),
      currentUser:
        prev.currentUser.id === userId
          ? { ...prev.currentUser, branch_id: cleanBranchId || undefined, allowed_branch_ids: allowed }
          : prev.currentUser,
    }));
  };

  const switchUserCompany = async (companyId: string): Promise<{ ok: boolean; error?: string }> => {
    const membership = state.companyMemberships.find(
      (m) => m.company_id === companyId && m.status === 'Active'
    );
    if (!membership) {
      return { ok: false, error: 'You do not have an active membership for that company.' };
    }
    if (isLiveSyncEnabled() && auth.currentUser) {
      try {
        await updateDoc(doc(db, 'users', auth.currentUser.uid), {
          company_id: membership.company_id,
          role: membership.role,
          branch_id: membership.branch_id || '',
          allowed_branch_ids: membership.allowed_branch_ids || [],
        });
        await syncSessionRef.current?.(auth.currentUser);
        return { ok: true };
      } catch (err: any) {
        return { ok: false, error: err?.message || 'Unable to switch company.' };
      }
    }
    const targetComp = state.companies.find((c) => c.id === companyId);
    setState((prev) => ({
      ...prev,
      currentCompany: targetComp || prev.currentCompany,
      currentUser: {
        ...prev.currentUser,
        company_id: membership.company_id,
        role: membership.role,
        branch_id: membership.branch_id,
        allowed_branch_ids: membership.allowed_branch_ids,
      },
    }));
    return { ok: true };
  };

  const updateStaffStatus = (userId: string, status: 'Active' | 'Invited' | 'Deactivated' | 'Suspended') => {
    if (isLiveSyncEnabled()) {
      updateDoc(doc(db, 'users', userId), { status }).catch(() => {});
      const membId = `${userId}_${state.currentCompany.id}`;
      updateDoc(doc(db, 'company_memberships', membId), {
        status,
        updated_at: new Date().toISOString(),
      }).catch(() => {});
    }
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === userId ? { ...u, status } : u)),
    }));
  };

  const deleteStaffMember = (userId: string) => {
    if (isLiveSyncEnabled()) {
      deleteDoc(doc(db, 'users', userId)).catch(() => {});
    }
    setState((prev) => ({
      ...prev,
      users: prev.users.filter((u) => u.id !== userId),
    }));
  };

  const submitQuoteRequest = async (req: Omit<QuoteRequest, 'id' | 'status' | 'created_at'>): Promise<QuoteRequest> => {
    const newQuote: QuoteRequest = {
      ...req,
      id: generateUniqueId('qt'),
      status: 'New',
      created_at: new Date().toISOString(),
    };
    if (getFirestoreTransportMode() !== 'offline') {
      await setDoc(doc(db, 'quote_requests', newQuote.id), cleanForFirestore(newQuote)).catch((err) =>
        console.warn('Firestore quote_request notice:', err)
      );
    }
    setState((prev) => ({
      ...prev,
      quoteRequests: [newQuote, ...prev.quoteRequests],
    }));
    return newQuote;
  };

  const updateQuoteRequestStatus = (quoteId: string, status: QuoteRequest['status']) => {
    if (isLiveSyncEnabled()) {
      updateDoc(doc(db, 'quote_requests', quoteId), { status }).catch(() => {});
    }
    setState((prev) => ({
      ...prev,
      quoteRequests: prev.quoteRequests.map((q) => (q.id === quoteId ? { ...q, status } : q)),
    }));
  };

  const activeTenantTemplates =
    state.companyEmailTemplates.length > 0
      ? state.companyEmailTemplates
      : createDefaultCompanyTemplates(state.currentCompany.id, state.currentCompany.name);

  const activeTenantRules =
    state.companyNotificationRules.length > 0
      ? state.companyNotificationRules
      : createDefaultNotificationRules(state.currentCompany.id);

  const persistEmailLog = (record: EmailDeliveryRecord) => {
    if (isLiveSyncEnabled()) {
      setDoc(doc(db, 'email_logs', record.id), cleanForFirestore(record)).catch((err) =>
        handleFirestoreError(err, OperationType.CREATE, `email_logs/${record.id}`)
      );
    }
    setState((prev) => ({
      ...prev,
      emailLogs: [record, ...prev.emailLogs.filter((l) => l.id !== record.id)].slice(0, 200),
    }));
  };

  const emitOperationalEvent = async (params: {
    eventKey: NotificationEventKey;
    recipientName: string;
    recipientEmail?: string;
    driverId?: string;
    bookingId?: string;
    assignmentId?: string;
    inAppTitle?: string;
    inAppMessage?: string;
    variables: Record<string, string | number | undefined>;
  }): Promise<{ ok: boolean; emailSent: boolean; inAppSent: boolean; reason?: string }> => {
    const companyId = state.currentCompany.id;
    const companyName = state.currentCompany.name;

    const plan = resolveNotificationDispatchPlan({
      companyId,
      companyName,
      eventKey: params.eventKey,
      recipientName: params.recipientName,
      recipientEmail: params.recipientEmail,
      variables: params.variables,
      rules: activeTenantRules,
      templates: activeTenantTemplates,
      settings: state.settings,
      bookingId: params.bookingId,
      assignmentId: params.assignmentId,
    });

    let inAppSent = false;
    if (plan.shouldSendInApp && params.driverId && params.inAppTitle && params.inAppMessage) {
      const notif: DriverInAppNotification = {
        id: generateUniqueId('dn'),
        company_id: companyId,
        driver_id: params.driverId,
        booking_id: params.bookingId,
        assignment_id: params.assignmentId,
        title: params.inAppTitle,
        message: params.inAppMessage,
        type: params.eventKey.startsWith('dispatch.') ? 'assignment' : 'system',
        is_read: false,
        created_at: new Date().toISOString(),
      };
      if (isLiveSyncEnabled()) {
        setDoc(doc(db, 'driver_notifications', notif.id), cleanForFirestore(notif)).catch(() => {});
      }
      setState((prev) => ({
        ...prev,
        driverNotifications: [notif, ...prev.driverNotifications].slice(0, 100),
      }));
      inAppSent = true;
    }

    if (!plan.shouldSendEmail || !plan.deliveryRecord || !plan.rendered) {
      if (plan.deliveryRecord) {
        persistEmailLog(plan.deliveryRecord);
      }
      return { ok: true, emailSent: false, inAppSent, reason: plan.skippedReason };
    }

    let finalRecord = plan.deliveryRecord;

    if (auth.currentUser && !state.isDemoMode) {
      try {
        const headers = await getAuthHeaders();
        const identity = validateSenderIdentity(
          state.settings.company_email_config,
          companyName,
          state.currentCompany.email
        );
        const res = await fetch('/api/email/send', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            to: plan.deliveryRecord.recipient_email,
            subject: plan.rendered.subject,
            html: plan.rendered.bodyHtml,
            text: plan.rendered.bodyText,
            senderDisplay: identity.senderDisplay,
            replyTo: identity.replyToEmail,
            verifiedDomainSender: !identity.antiSpoofingEnforced ? identity.senderAddress : undefined,
          }),
        });
        const data = await res.json();
        finalRecord = {
          ...finalRecord,
          status: res.ok && data?.ok ? 'Sent' : data?.fallbackAllowed ? 'Queued' : 'Failed',
          provider: data?.provider || finalRecord.provider,
          provider_message_id: data?.providerMessageId || undefined,
          error_message: res.ok && data?.ok ? undefined : data?.error || undefined,
          updated_at: new Date().toISOString(),
        };
      } catch (err: any) {
        finalRecord = {
          ...finalRecord,
          status: 'Failed',
          error_message: err?.message || 'Network error calling /api/email/send',
          updated_at: new Date().toISOString(),
        };
      }
    } else {
      finalRecord = {
        ...finalRecord,
        status: 'Sent',
        updated_at: new Date().toISOString(),
      };
    }

    persistEmailLog(finalRecord);

    if (finalRecord.status === 'Sent' || finalRecord.status === 'Delivered') {
      const cfg = state.settings.company_email_config || DEFAULT_COMPANY_SETTINGS.company_email_config!;
      const nextSentCount = (cfg.monthly_emails_sent || 0) + 1;
      if (canManagePrivacyMode(state.currentUser.role)) {
        updateCompanySettings({
          company_email_config: {
            ...cfg,
            monthly_emails_sent: nextSentCount,
          },
        });
      } else {
        setState((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            company_email_config: {
              ...cfg,
              monthly_emails_sent: nextSentCount,
            },
          },
        }));
      }
    }

    return {
      ok: finalRecord.status !== 'Failed',
      emailSent: finalRecord.status === 'Sent' || finalRecord.status === 'Delivered',
      inAppSent,
      reason: finalRecord.error_message,
    };
  };

  // Defense-in-depth tenant isolation on exported arrays and operational triggers
  const activeTenantId = state.currentCompany.id;
  const shouldFilterTenant = !state.isDemoMode && !isSuperAdminEmail(state.currentUser.email);
  const scopeByTenant = <T extends { company_id?: string }>(items: T[]): T[] =>
    shouldFilterTenant ? items.filter((item) => item.company_id === activeTenantId) : items;

  const tenantVehiclesForAlerts = useMemo(
    () =>
      shouldFilterTenant
        ? state.vehicles.filter((item) => item.company_id === activeTenantId)
        : state.vehicles,
    [shouldFilterTenant, state.vehicles, activeTenantId]
  );
  const tenantMaintenanceForAlerts = useMemo(
    () =>
      shouldFilterTenant
        ? state.maintenance.filter((item) => item.company_id === activeTenantId)
        : state.maintenance,
    [shouldFilterTenant, state.maintenance, activeTenantId]
  );
  const tenantEmailLogsForAlerts = useMemo(
    () =>
      shouldFilterTenant
        ? state.emailLogs.filter((item) => item.company_id === activeTenantId)
        : state.emailLogs,
    [shouldFilterTenant, state.emailLogs, activeTenantId]
  );

  const maintenanceDueAlerts = useMemo<MaintenanceDueAlert[]>(
    () => evaluateMaintenanceDueAlerts(tenantVehiclesForAlerts, tenantMaintenanceForAlerts),
    [tenantVehiclesForAlerts, tenantMaintenanceForAlerts]
  );

  const persistSentMaintFingerprint = (companyId: string, key: string) => {
    sentMaintAlertFingerprintsRef.current.add(key);
    try {
      const storageKey = `modokalinka_maint_alerts_sent_v1:${companyId}`;
      const existingRaw = localStorage.getItem(storageKey);
      const parsed: string[] = existingRaw ? JSON.parse(existingRaw) : [];
      if (!parsed.includes(key)) {
        const next = [key, ...parsed].slice(0, 150);
        localStorage.setItem(storageKey, JSON.stringify(next));
      }
    } catch {
      // ignore localStorage failures
    }
  };

  const dispatchMaintenanceAlertEmails = async (
    alert: MaintenanceDueAlert,
    forceResend = false
  ): Promise<{ sentCount: number }> => {
    const companyId = stateRef.current.currentCompany.id;
    const recipients = resolveMaintenanceAlertRecipients(
      stateRef.current.users,
      stateRef.current.currentCompany,
      alert.branchId
    );
    if (recipients.length === 0) return { sentCount: 0 };

    let sentCount = 0;
    for (const recipient of recipients) {
      const fpKey = `${companyId}::${alert.id}::${recipient.email.toLowerCase()}`;
      if (!forceResend && sentMaintAlertFingerprintsRef.current.has(fpKey)) {
        continue;
      }
      persistSentMaintFingerprint(companyId, fpKey);

      const res = await emitOperationalEvent({
        eventKey: 'fleet.maintenance_reminder',
        recipientName: recipient.name,
        recipientEmail: recipient.email,
        variables: {
          vehicle_model: alert.modelName,
          plate_number: alert.plateNumber,
          reason: alert.reasonSummary,
          current_odometer_km: alert.currentOdometerKm.toLocaleString(),
          next_service_km: alert.nextServiceKm ? alert.nextServiceKm.toLocaleString() : 'Scheduled',
          scheduled_date: alert.scheduledServiceDate || 'Upcoming',
        },
      });
      if (res.emailSent || res.ok) {
        sentCount += 1;
      }
    }

    if (sentCount > 0) {
      const alertLog: ActivityLog = {
        id: generateUniqueId('log'),
        company_id: companyId,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        action: 'Auto Maintenance Email Triggered',
        details: `${alert.plateNumber} (${alert.modelName}) — ${alert.reasonSummary}. Notified ${sentCount} fleet contact(s).`,
        category: 'fleet',
      };
      if (isLiveSyncEnabled()) {
        void setDoc(doc(db, 'activity_logs', alertLog.id), cleanForFirestore(alertLog)).catch(() => {});
      }
      setState((prev) => ({
        ...prev,
        logs: [alertLog, ...prev.logs].slice(0, 50),
      }));
    }

    return { sentCount };
  };

  const triggerMaintenanceAlertEmail = async (vehicleId: string): Promise<{ ok: boolean; sentCount: number }> => {
    const alert = maintenanceDueAlerts.find((a) => a.vehicleId === vehicleId);
    if (!alert) return { ok: false, sentCount: 0 };
    const result = await dispatchMaintenanceAlertEmails(alert, true);
    return { ok: result.sentCount > 0, sentCount: result.sentCount };
  };

  useEffect(() => {
    const companyId = state.currentCompany.id;
    if (loadedMaintFpCompanyRef.current !== companyId) {
      loadedMaintFpCompanyRef.current = companyId;
      try {
        const raw = localStorage.getItem(`modokalinka_maint_alerts_sent_v1:${companyId}`);
        const list: string[] = raw ? JSON.parse(raw) : [];
        list.forEach((k) => sentMaintAlertFingerprintsRef.current.add(k));
      } catch {
        // ignore storage errors
      }
    }

    const canDispatchEmail =
      state.isAuthenticated &&
      ['superadmin', 'owner', 'general_manager', 'operations_manager', 'manager', 'branch_manager', 'fleet_manager', 'dispatcher'].includes(
        state.currentUser.role
      );
    if (!canDispatchEmail || maintenanceDueAlerts.length === 0) return;

    const maintRule = activeTenantRules.find((r) => r.event_key === 'fleet.maintenance_reminder');
    if (maintRule && !maintRule.enabled) return;

    const scopedFpSet = new Set<string>();
    sentMaintAlertFingerprintsRef.current.forEach((entry) => {
      const prefix = `${companyId}::`;
      if (entry.startsWith(prefix)) {
        scopedFpSet.add(entry.slice(prefix.length));
      }
    });

    const pending = buildPendingMaintenanceAlertDispatches({
      alerts: maintenanceDueAlerts,
      users: state.users,
      company: state.currentCompany,
      emailLogs: tenantEmailLogsForAlerts,
      sentFingerprints: scopedFpSet,
    });

    if (pending.length === 0) return;

    for (const item of pending) {
      item.recipients.forEach((r) => {
        const fpKey = `${companyId}::${item.alert.id}::${r.email.toLowerCase()}`;
        persistSentMaintFingerprint(companyId, fpKey);
      });
      void dispatchMaintenanceAlertEmails(item.alert, true);
    }
  }, [
    state.isAuthenticated,
    state.currentCompany.id,
    state.currentUser.role,
    maintenanceDueAlerts,
    tenantEmailLogsForAlerts,
    activeTenantRules,
  ]);

  const recordDispatchEvent = (event: DispatchEventRecord) => {
    if (isLiveSyncEnabled()) {
      setDoc(doc(db, 'dispatch_events', event.id), cleanForFirestore(event)).catch((err) =>
        handleFirestoreError(err, OperationType.CREATE, `dispatch_events/${event.id}`)
      );
    }
    setState((prev) => ({
      ...prev,
      dispatchEvents: [event, ...prev.dispatchEvents].slice(0, 200),
    }));
  };

  const createOrUpdateDispatchAssignment = (params: {
    bookingId: string;
    vehicleId: string;
    driverId: string;
    channels?: NotificationChannel[];
    overrideReason?: string;
  }): { success: boolean; error?: string; assignment?: DispatchAssignment } => {
    const booking = state.bookings.find((b) => b.id === params.bookingId);
    const vehicle = state.vehicles.find((v) => v.id === params.vehicleId);
    const driver = state.drivers.find((d) => d.id === params.driverId);

    if (!booking || !vehicle || !driver) {
      return { success: false, error: 'Select a valid booking, vehicle, and driver.' };
    }
    if (booking.status === 'Cancelled' || booking.status === 'Completed') {
      return { success: false, error: `Cannot assign dispatch to a ${booking.status} booking.` };
    }

    const turnaroundBufferHours = state.settings.turnaround_buffer_hours ?? 1;
    const canAuthorizeOverride = [
      'superadmin',
      'owner',
      'general_manager',
      'operations_manager',
      'branch_manager',
      'manager',
    ].includes(state.currentUser.role);
    const overrideNote = params.overrideReason?.trim();
    const useOverride = Boolean(overrideNote && overrideNote.length >= 5 && canAuthorizeOverride);

    const vehCheck = evaluateVehicleEligibility({
      vehicle,
      booking,
      allBookings: state.bookings,
      assignments: state.dispatchAssignments,
      maintenanceRecords: state.maintenance,
      branches: state.branches,
      turnaroundBufferHours,
    });
    if (!vehCheck.eligible && !useOverride) {
      return { success: false, error: `Vehicle blocked: ${vehCheck.blockingReasons.join('; ')}` };
    }

    const drvCheck = evaluateDriverEligibility({
      driver,
      booking,
      vehicle,
      allBookings: state.bookings,
      assignments: state.dispatchAssignments,
      branches: state.branches,
      turnaroundBufferHours,
    });
    if (!drvCheck.eligible && !useOverride) {
      return { success: false, error: `Driver blocked: ${drvCheck.blockingReasons.join('; ')}` };
    }
    if (overrideNote && overrideNote.length >= 5 && !canAuthorizeOverride) {
      return {
        success: false,
        error: 'Only managers or owners can authorize a dispatch conflict override.',
      };
    }

    const now = new Date().toISOString();
    const companyId = booking.company_id || state.currentCompany.id;
    const existing = state.dispatchAssignments.find(
      (a) => a.booking_id === booking.id && !['Completed', 'Cancelled', 'Rejected'].includes(a.status)
    );
    const assignmentId = existing?.id || generateUniqueId('asg');
    const overrideBlocks = [...vehCheck.blockingReasons, ...drvCheck.blockingReasons];
    const assignment: DispatchAssignment = {
      ...(existing || {}),
      id: assignmentId,
      company_id: companyId,
      booking_id: booking.id,
      vehicle_id: vehicle.id,
      driver_id: driver.id,
      branch_id: booking.branch_id || vehicle.branch_id,
      service_type: inferBookingServiceType(booking),
      status: 'Awaiting acceptance',
      assigned_by: state.currentUser.name,
      assigned_at: now,
      driver_can_view_customer_phone: state.settings.driver_can_view_customer_phone !== false,
      eligibility_summary: useOverride
        ? `OVERRIDE (${state.currentUser.name}): ${overrideNote}${
            overrideBlocks.length ? ` [Bypassed: ${overrideBlocks.join('; ')}]` : ''
          }`.slice(0, 490)
        : [...vehCheck.passedChecks.slice(0, 2), ...drvCheck.passedChecks.slice(0, 2)].join(' • '),
      updated_at: now,
    };

    const eventRecord = buildDispatchEventRecord({
      companyId,
      bookingId: booking.id,
      assignmentId,
      vehicleId: vehicle.id,
      driverId: driver.id,
      eventType: existing ? 'reassigned' : 'assigned',
      fromStatus: normalizeDispatchStatus(booking.dispatch_status),
      toStatus: 'Awaiting acceptance',
      actorName: state.currentUser.name,
      actorRole: state.currentUser.role,
      reason: useOverride
        ? `Manager Override (${overrideNote}) — Assigned ${vehicle.plate_number} & ${driver.name}`
        : `Assigned ${vehicle.plate_number} & ${driver.name}`,
    });

    if (isLiveSyncEnabled()) {
      void smartWriteBatch([
        {
          type: 'set',
          collectionName: 'dispatch_assignments',
          docId: assignmentId,
          data: cleanForFirestore(assignment),
        },
        {
          type: 'update',
          collectionName: 'bookings',
          docId: booking.id,
          data: {
            vehicle_id: vehicle.id,
            driver_id: driver.id,
            dispatch_status: 'Awaiting acceptance',
            status: 'Confirmed',
          },
        },
        {
          type: 'set',
          collectionName: 'dispatch_events',
          docId: eventRecord.id,
          data: cleanForFirestore(eventRecord),
        },
      ]).catch((err) => handleFirestoreError(err, OperationType.WRITE, `dispatch_assignments/${assignmentId}`));
    }

    setState((prev) => ({
      ...prev,
      dispatchEvents: [eventRecord, ...prev.dispatchEvents].slice(0, 250),
      dispatchAssignments: [
        assignment,
        ...prev.dispatchAssignments.filter((a) => a.id !== assignmentId),
      ],
      bookings: prev.bookings.map((b) =>
        b.id === booking.id
          ? {
              ...b,
              vehicle_id: vehicle.id,
              driver_id: driver.id,
              dispatch_status: 'Awaiting acceptance',
              status: 'Confirmed',
            }
          : b
      ),
    }));

    void emitOperationalEvent({
      eventKey: 'dispatch.assigned',
      recipientName: driver.name,
      recipientEmail: driver.email,
      driverId: driver.id,
      bookingId: booking.id,
      assignmentId,
      inAppTitle: `New Dispatch Assignment #${booking.id}`,
      inAppMessage: `${assignment.service_type}: ${vehicle.model_name} (${vehicle.plate_number}) • Pickup ${booking.pickup_location || booking.destination} (${booking.pickup_time || booking.start_date}).`,
      variables: {
        driver_name: driver.name,
        booking_id: booking.id,
        service_type: assignment.service_type,
        vehicle_model: vehicle.model_name,
        plate_number: vehicle.plate_number,
        pickup_location: booking.pickup_location || booking.destination,
        pickup_time: booking.pickup_time || '09:00',
        destination: booking.destination,
        start_date: booking.start_date,
      },
    });

    return { success: true, assignment };
  };

  const respondToDispatchAssignment = (params: {
    assignmentId: string;
    decision: 'accept' | 'reject';
    rejectionReason?: string;
  }): { success: boolean; error?: string } => {
    const assignment = state.dispatchAssignments.find((a) => a.id === params.assignmentId);
    if (!assignment) return { success: false, error: 'Assignment not found.' };

    const booking = state.bookings.find((b) => b.id === assignment.booking_id);
    if (booking && (booking.status === 'Cancelled' || booking.status === 'Completed')) {
      return { success: false, error: `Booking #${booking.id} is already ${booking.status}.` };
    }
    if (['Cancelled', 'Completed', 'Rejected', 'Failed'].includes(assignment.status)) {
      return { success: false, error: `Assignment is already ${assignment.status}.` };
    }

    const driver = state.drivers.find((d) => d.id === assignment.driver_id);
    const vehicle = state.vehicles.find((v) => v.id === assignment.vehicle_id);
    const now = new Date().toISOString();

    if (params.decision === 'accept') {
      const updatedAssignment: DispatchAssignment = {
        ...assignment,
        status: 'Accepted',
        responded_at: now,
        updated_at: now,
      };
      const acceptEvent = buildDispatchEventRecord({
        companyId: assignment.company_id,
        bookingId: assignment.booking_id,
        assignmentId: assignment.id,
        vehicleId: assignment.vehicle_id,
        driverId: assignment.driver_id,
        eventType: 'driver_accepted',
        fromStatus: assignment.status,
        toStatus: 'Accepted',
        actorName: driver?.name || state.currentUser.name,
        actorRole: state.currentUser.role,
      });
      if (isLiveSyncEnabled()) {
        const batchOps: SmartBatchOperation[] = [
          {
            type: 'update',
            collectionName: 'dispatch_assignments',
            docId: assignment.id,
            data: { status: 'Accepted', responded_at: now, updated_at: now },
          },
          {
            type: 'set',
            collectionName: 'dispatch_events',
            docId: acceptEvent.id,
            data: cleanForFirestore(acceptEvent),
          },
        ];
        if (booking) {
          batchOps.push({
            type: 'update',
            collectionName: 'bookings',
            docId: booking.id,
            data: { dispatch_status: 'Accepted' },
          });
        }
        if (driver) {
          batchOps.push({
            type: 'update',
            collectionName: 'drivers',
            docId: driver.id,
            data: { status: 'On Trip' },
          });
        }
        void smartWriteBatch(batchOps).catch((err) =>
          handleFirestoreError(err, OperationType.WRITE, `dispatch_assignments/${assignment.id}`)
        );
      }
      setState((prev) => ({
        ...prev,
        dispatchAssignments: prev.dispatchAssignments.map((a) => (a.id === assignment.id ? updatedAssignment : a)),
        dispatchEvents: [acceptEvent, ...prev.dispatchEvents].slice(0, 250),
        bookings: prev.bookings.map((b) =>
          b.id === assignment.booking_id ? { ...b, dispatch_status: 'Accepted' } : b
        ),
        drivers: prev.drivers.map((d) =>
          d.id === assignment.driver_id ? { ...d, status: 'On Trip' as DriverStatus } : d
        ),
      }));
      void emitOperationalEvent({
        eventKey: 'dispatch.accepted',
        recipientName: 'Dispatch Desk',
        recipientEmail: state.currentCompany.email,
        bookingId: assignment.booking_id,
        assignmentId: assignment.id,
        variables: {
          driver_name: driver?.name || 'Driver',
          booking_id: assignment.booking_id,
          vehicle_model: vehicle?.model_name || 'Fleet Vehicle',
          plate_number: vehicle?.plate_number || 'N/A',
        },
      });
      return { success: true };
    }

    // Rejection returns the booking to dispatch for reassignment
    const reason = (params.rejectionReason || 'Driver unavailable for this slot').trim();
    const updatedAssignment: DispatchAssignment = {
      ...assignment,
      status: 'Rejected',
      rejection_reason: reason,
      responded_at: now,
      updated_at: now,
    };

    const rejectEvent = buildDispatchEventRecord({
      companyId: assignment.company_id,
      bookingId: assignment.booking_id,
      assignmentId: assignment.id,
      vehicleId: assignment.vehicle_id,
      driverId: assignment.driver_id,
      eventType: 'driver_rejected',
      fromStatus: assignment.status,
      toStatus: 'Rejected',
      actorName: driver?.name || state.currentUser.name,
      actorRole: state.currentUser.role,
      reason,
    });

    if (isLiveSyncEnabled()) {
      const batchOps: SmartBatchOperation[] = [
        {
          type: 'update',
          collectionName: 'dispatch_assignments',
          docId: assignment.id,
          data: {
            status: 'Rejected',
            rejection_reason: reason,
            responded_at: now,
            updated_at: now,
          },
        },
        {
          type: 'set',
          collectionName: 'dispatch_events',
          docId: rejectEvent.id,
          data: cleanForFirestore(rejectEvent),
        },
      ];
      if (booking) {
        batchOps.push({
          type: 'update',
          collectionName: 'bookings',
          docId: booking.id,
          data: {
            dispatch_status: 'Rejected',
            driver_id: 'unassigned',
            status: 'Pending Dispatch',
          },
        });
      }
      if (driver && driver.status === 'On Trip') {
        batchOps.push({
          type: 'update',
          collectionName: 'drivers',
          docId: driver.id,
          data: { status: 'Available' },
        });
      }
      void smartWriteBatch(batchOps).catch((err) =>
        handleFirestoreError(err, OperationType.WRITE, `dispatch_assignments/${assignment.id}`)
      );
    }

    setState((prev) => ({
      ...prev,
      dispatchAssignments: prev.dispatchAssignments.map((a) => (a.id === assignment.id ? updatedAssignment : a)),
      dispatchEvents: [rejectEvent, ...prev.dispatchEvents].slice(0, 250),
      bookings: prev.bookings.map((b) =>
        b.id === assignment.booking_id
          ? { ...b, dispatch_status: 'Rejected', driver_id: 'unassigned', status: 'Pending Dispatch' }
          : b
      ),
      drivers: prev.drivers.map((d) =>
        d.id === assignment.driver_id && d.status === 'On Trip'
          ? { ...d, status: 'Available' as DriverStatus }
          : d
      ),
    }));

    void emitOperationalEvent({
      eventKey: 'dispatch.rejected',
      recipientName: 'Dispatch Desk',
      recipientEmail: state.currentCompany.email,
      bookingId: assignment.booking_id,
      assignmentId: assignment.id,
      variables: {
        driver_name: driver?.name || 'Driver',
        booking_id: assignment.booking_id,
        reason,
      },
    });

    return { success: true };
  };

  const advanceDispatchStatus = (params: {
    assignmentId: string;
    nextStatus: CanonicalDispatchStatus;
    note?: string;
  }): { success: boolean; error?: string } => {
    const assignment = state.dispatchAssignments.find((a) => a.id === params.assignmentId);
    if (!assignment) return { success: false, error: 'Dispatch assignment not found.' };
    if (!isValidDispatchTransition(assignment.status, params.nextStatus)) {
      return {
        success: false,
        error: `Cannot move from "${assignment.status}" directly to "${params.nextStatus}".`,
      };
    }

    const now = new Date().toISOString();
    const booking = state.bookings.find((b) => b.id === assignment.booking_id);
    const driver = state.drivers.find((d) => d.id === assignment.driver_id);
    const vehicle = state.vehicles.find((v) => v.id === assignment.vehicle_id);

    const timestampPatch: Partial<DispatchAssignment> = {
      status: params.nextStatus,
      updated_at: now,
      ...(params.note ? { trip_notes: params.note } : {}),
    };
    if (params.nextStatus === 'En route') timestampPatch.en_route_at = now;
    if (params.nextStatus === 'Arrived') timestampPatch.arrived_at = now;
    if (params.nextStatus === 'Passenger onboard') timestampPatch.onboard_at = now;
    if (params.nextStatus === 'In progress') timestampPatch.started_at = now;
    if (params.nextStatus === 'Completed') timestampPatch.completed_at = now;

    const nextBookingStatus: BookingStatus | undefined =
      params.nextStatus === 'In progress' || params.nextStatus === 'Passenger onboard'
        ? 'In Progress'
        : params.nextStatus === 'Completed'
        ? 'Completed'
        : params.nextStatus === 'Cancelled'
        ? 'Cancelled'
        : undefined;

    const eventTypeMap: Partial<Record<CanonicalDispatchStatus, DispatchEventRecord['event_type']>> = {
      'En route': 'en_route',
      Arrived: 'arrived',
      'Passenger onboard': 'passenger_onboard',
      'In progress': 'in_progress',
      Completed: 'completed',
      Cancelled: 'cancelled',
      Failed: 'failed',
    };

    const statusEvent = buildDispatchEventRecord({
      companyId: assignment.company_id,
      bookingId: assignment.booking_id,
      assignmentId: assignment.id,
      vehicleId: assignment.vehicle_id,
      driverId: assignment.driver_id,
      eventType: eventTypeMap[params.nextStatus] || 'in_progress',
      fromStatus: assignment.status,
      toStatus: params.nextStatus,
      actorName: driver?.name || state.currentUser.name,
      actorRole: state.currentUser.role,
      reason: params.note,
    });

    const shouldReleaseVehicleOnDispatch =
      (params.nextStatus === 'Completed' || params.nextStatus === 'Cancelled') &&
      Boolean(vehicle && vehicle.status === 'Booked') &&
      !hasOtherActiveBookingToday(assignment.vehicle_id, assignment.booking_id);

    if (isLiveSyncEnabled()) {
      const batchOps: SmartBatchOperation[] = [
        {
          type: 'update',
          collectionName: 'dispatch_assignments',
          docId: assignment.id,
          data: cleanForFirestore(timestampPatch),
        },
        {
          type: 'set',
          collectionName: 'dispatch_events',
          docId: statusEvent.id,
          data: cleanForFirestore(statusEvent),
        },
      ];
      if (booking) {
        batchOps.push({
          type: 'update',
          collectionName: 'bookings',
          docId: booking.id,
          data: cleanForFirestore({
            dispatch_status: params.nextStatus,
            ...(nextBookingStatus ? { status: nextBookingStatus } : {}),
          }),
        });
      }
      if (params.nextStatus === 'Completed' || params.nextStatus === 'Cancelled') {
        if (driver) {
          batchOps.push({
            type: 'update',
            collectionName: 'drivers',
            docId: driver.id,
            data:
              params.nextStatus === 'Completed'
                ? {
                    status: 'Available',
                    trips_completed: (driver.trips_completed || 0) + 1,
                  }
                : { status: 'Available' },
          });
        }
        if (shouldReleaseVehicleOnDispatch && vehicle) {
          batchOps.push({
            type: 'update',
            collectionName: 'vehicles',
            docId: vehicle.id,
            data: { status: 'Available' },
          });
        }
      }
      void smartWriteBatch(batchOps).catch((err) =>
        handleFirestoreError(err, OperationType.WRITE, `dispatch_assignments/${assignment.id}`)
      );
      if (booking && (params.nextStatus === 'Completed' || params.nextStatus === 'Cancelled')) {
        void syncVehicleBookingLockSlot({
          vehicleId: booking.vehicle_id,
          bookingId: booking.id,
          action: 'release',
          companyId: booking.company_id || assignment.company_id,
        }).catch(() => {});
      }
    }

    setState((prev) => ({
      ...prev,
      dispatchEvents: [statusEvent, ...prev.dispatchEvents].slice(0, 250),
      dispatchAssignments: prev.dispatchAssignments.map((a) =>
        a.id === assignment.id ? { ...a, ...timestampPatch } : a
      ),
      bookings: prev.bookings.map((b) =>
        b.id === assignment.booking_id
          ? {
              ...b,
              dispatch_status: params.nextStatus,
              ...(nextBookingStatus ? { status: nextBookingStatus } : {}),
            }
          : b
      ),
      drivers:
        params.nextStatus === 'Completed' || params.nextStatus === 'Cancelled'
          ? prev.drivers.map((d) =>
              d.id === assignment.driver_id
                ? {
                    ...d,
                    status: 'Available' as DriverStatus,
                    ...(params.nextStatus === 'Completed'
                      ? { trips_completed: (d.trips_completed || 0) + 1 }
                      : {}),
                  }
                : d
            )
          : prev.drivers,
      vehicles: shouldReleaseVehicleOnDispatch
        ? prev.vehicles.map((v) =>
            v.id === assignment.vehicle_id ? { ...v, status: 'Available' as VehicleStatus } : v
          )
        : prev.vehicles,
    }));

    if (booking && params.nextStatus === 'Completed') {
      ensurePaymentRecordForBooking({ ...booking, status: 'Completed' });
    }

    if (booking?.client_email) {
      const notifEvent: NotificationEventKey | null =
        params.nextStatus === 'En route'
          ? 'dispatch.driver_en_route'
          : params.nextStatus === 'Arrived'
          ? 'dispatch.driver_arrived'
          : params.nextStatus === 'Completed'
          ? 'trip.completed'
          : params.nextStatus === 'Cancelled'
          ? 'booking.cancelled'
          : null;
      if (notifEvent) {
        void emitOperationalEvent({
          eventKey: notifEvent,
          recipientName: booking.client_name,
          recipientEmail: booking.client_email,
          bookingId: booking.id,
          assignmentId: assignment.id,
          variables: {
            booking_id: booking.id,
            driver_name: driver?.name || 'Your Chauffeur',
            vehicle_model: vehicle?.model_name || 'Assigned Vehicle',
            plate_number: vehicle?.plate_number || 'N/A',
            pickup_location: booking.pickup_location || booking.destination,
            destination: booking.destination,
            reason: params.note || 'Updated by dispatch',
          },
        });
      }
    }

    return { success: true };
  };

  const toggleDriverShift = (driverId: string, shiftStatus: DriverShiftStatus) => {
    const now = new Date().toISOString();
    const driver = state.drivers.find((d) => d.id === driverId);
    if (!driver) return;

    const nextDriverStatus: DriverStatus =
      shiftStatus === 'Off Shift'
        ? 'Off Duty'
        : driver.status === 'Off Duty'
        ? 'Available'
        : driver.status;

    const patch: Partial<Driver> = {
      shift_status: shiftStatus,
      status: nextDriverStatus,
      ...(shiftStatus === 'On Shift' ? { shift_started_at: now } : {}),
    };

    if (isLiveSyncEnabled()) {
      updateDoc(doc(db, 'drivers', driverId), cleanForFirestore(patch)).catch(() => {});
    }
    setState((prev) => ({
      ...prev,
      drivers: prev.drivers.map((d) => (d.id === driverId ? { ...d, ...patch } : d)),
    }));
  };

  const toggleDriverLocationSharing = (
    driverId: string,
    enabled: boolean,
    coords?: { lat: number; lng: number }
  ): { ok: boolean; error?: string } => {
    const policy = state.settings.location_tracking_policy || 'Shift Only';
    const driver = state.drivers.find((d) => d.id === driverId);
    if (!driver) return { ok: false, error: 'Driver record not found.' };

    if (enabled && policy === 'Disabled') {
      return { ok: false, error: 'Company privacy policy has location tracking disabled.' };
    }
    if (enabled && policy === 'Shift Only' && driver.shift_status === 'Off Shift') {
      return { ok: false, error: 'Start your shift before sharing live location.' };
    }

    const now = new Date().toISOString();
    const nextLat = coords?.lat ?? driver.lat ?? -1.9578;
    const nextLng = coords?.lng ?? driver.lng ?? 30.1127;
    const driverPatch: Partial<Driver> = {
      location_sharing_enabled: enabled,
      ...(enabled ? { lat: nextLat, lng: nextLng, location_updated_at: now } : {}),
    };

    if (isLiveSyncEnabled()) {
      updateDoc(doc(db, 'drivers', driverId), cleanForFirestore(driverPatch)).catch(() => {});
      if (enabled && driver.assigned_vehicle_id) {
        updateDoc(doc(db, 'vehicles', driver.assigned_vehicle_id), {
          lat: nextLat,
          lng: nextLng,
          location_updated_at: now,
          location_source: 'Driver GPS',
        }).catch(() => {});
      }
    }

    setState((prev) => ({
      ...prev,
      drivers: prev.drivers.map((d) => (d.id === driverId ? { ...d, ...driverPatch } : d)),
      vehicles:
        enabled && driver.assigned_vehicle_id
          ? prev.vehicles.map((v) =>
              v.id === driver.assigned_vehicle_id
                ? {
                    ...v,
                    lat: nextLat,
                    lng: nextLng,
                    location_updated_at: now,
                    location_source: 'Driver GPS',
                  }
                : v
            )
          : prev.vehicles,
    }));

    return { ok: true };
  };

  const reportTripDelayOrIncident = (params: {
    assignmentId: string;
    delayMinutes?: number;
    delayReason?: string;
    incidentReport?: string;
    tripNotes?: string;
    vehicleBreakdown?: boolean;
  }) => {
    const assignment = state.dispatchAssignments.find((a) => a.id === params.assignmentId);
    if (!assignment) return;
    const now = new Date().toISOString();
    const isBreakdown =
      Boolean(params.vehicleBreakdown) ||
      Boolean(
        params.incidentReport &&
          /breakdown|mechanical|engine|accident|immobile|towing/i.test(params.incidentReport)
      );

    const patch: Partial<DispatchAssignment> = {
      ...(params.delayMinutes !== undefined ? { delay_minutes: params.delayMinutes } : {}),
      ...(params.delayReason !== undefined ? { delay_reason: params.delayReason } : {}),
      ...(params.incidentReport !== undefined ? { incident_report: params.incidentReport } : {}),
      ...(params.tripNotes !== undefined ? { trip_notes: params.tripNotes } : {}),
      updated_at: now,
    };

    if (isLiveSyncEnabled()) {
      updateDoc(doc(db, 'dispatch_assignments', assignment.id), cleanForFirestore(patch)).catch(() => {});
      if (isBreakdown && assignment.vehicle_id) {
        updateDoc(doc(db, 'vehicles', assignment.vehicle_id), { status: 'Maintenance' }).catch(() => {});
      }
    }

    const driver = state.drivers.find((d) => d.id === assignment.driver_id);
    const vehicle = state.vehicles.find((v) => v.id === assignment.vehicle_id);
    recordDispatchEvent(
      buildDispatchEventRecord({
        companyId: assignment.company_id,
        bookingId: assignment.booking_id,
        assignmentId: assignment.id,
        vehicleId: assignment.vehicle_id,
        driverId: assignment.driver_id,
        eventType: params.incidentReport
          ? 'incident_reported'
          : params.delayMinutes
          ? 'delay_reported'
          : 'trip_note_added',
        fromStatus: assignment.status,
        toStatus: assignment.status,
        actorName: driver?.name || state.currentUser.name,
        actorRole: state.currentUser.role,
        reason: params.incidentReport || params.delayReason || params.tripNotes,
      })
    );

    const breakdownLog: ActivityLog | null = isBreakdown
      ? {
          id: generateUniqueId('log'),
          company_id: assignment.company_id,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          action: 'Breakdown Alert — Vehicle Grounded',
          details: `${vehicle?.plate_number || assignment.vehicle_id} auto-set to Maintenance after incident: ${
            params.incidentReport || 'Breakdown reported'
          }.`,
          category: 'fleet',
        }
      : null;

    const canCreateMaintenance = [
      'superadmin',
      'owner',
      'general_manager',
      'operations_manager',
      'branch_manager',
      'manager',
      'fleet_manager',
      'mechanic',
    ].includes(state.currentUser.role);

    const breakdownTask: OperationalTask | null = isBreakdown
      ? {
          id: generateUniqueId('TSK'),
          company_id: assignment.company_id,
          title: `Breakdown Recovery: ${vehicle?.plate_number || assignment.vehicle_id} (Booking #${assignment.booking_id})`,
          description: params.incidentReport || 'Roadside mechanical breakdown — assign replacement vehicle and inspect unit.',
          assigned_to_name: 'Dispatch & Workshop',
          assigned_to_role: 'dispatcher',
          due_date: getTodayIso(),
          priority: 'Urgent',
          status: 'Open',
          related_vehicle_id: assignment.vehicle_id,
          related_booking_id: assignment.booking_id,
          created_at: getTodayIso(),
        }
      : null;

    const autoMaintenance: MaintenanceRecord | null =
      isBreakdown && vehicle && canCreateMaintenance
        ? {
            id: generateUniqueId('MNT'),
            company_id: assignment.company_id,
            vehicle_id: vehicle.id,
            vehicle_plate: vehicle.plate_number,
            vehicle_model: vehicle.model_name,
            service_type: 'Emergency Repair',
            garage_name: 'Kigali Fleet Workshop (Breakdown Recovery)',
            garage_location: vehicle.location || 'Kigali Roadside / Workshop',
            start_date: getTodayIso(),
            expected_completion_date: getTodayIso(),
            odometer_at_service_km: vehicle.current_odometer_km || 0,
            next_service_due_km: (vehicle.current_odometer_km || 0) + 5000,
            cost_rwf: 0,
            status: 'In Garage',
            description: `Driver breakdown report on trip #${assignment.booking_id}: ${params.incidentReport || 'Roadside mechanical failure'}`,
            created_at: getTodayIso(),
          }
        : null;

    if (breakdownLog && isLiveSyncEnabled()) {
      setDoc(doc(db, 'activity_logs', breakdownLog.id), cleanForFirestore(breakdownLog)).catch(() => {});
      if (breakdownTask) {
        setDoc(doc(db, 'tasks', breakdownTask.id), cleanForFirestore(breakdownTask)).catch(() => {});
      }
      if (autoMaintenance) {
        setDoc(doc(db, 'maintenance', autoMaintenance.id), cleanForFirestore(autoMaintenance)).catch(() => {});
      }
    }

    if (isBreakdown && state.currentCompany.email) {
      void emitOperationalEvent({
        eventKey: 'fleet.maintenance_reminder',
        recipientName: 'Operations & Dispatch',
        recipientEmail: state.currentCompany.email,
        bookingId: assignment.booking_id,
        assignmentId: assignment.id,
        variables: {
          vehicle_model: vehicle?.model_name || 'Fleet Vehicle',
          plate_number: vehicle?.plate_number || assignment.vehicle_id,
          booking_id: assignment.booking_id,
          driver_name: driver?.name || 'Driver',
          reason: params.incidentReport || 'Roadside mechanical breakdown — replacement needed immediately',
        },
      });
    }

    setState((prev) => ({
      ...prev,
      dispatchAssignments: prev.dispatchAssignments.map((a) =>
        a.id === assignment.id ? { ...a, ...patch } : a
      ),
      vehicles: isBreakdown
        ? prev.vehicles.map((v) =>
            v.id === assignment.vehicle_id ? { ...v, status: 'Maintenance' as VehicleStatus } : v
          )
        : prev.vehicles,
      tasks: breakdownTask ? [breakdownTask, ...prev.tasks] : prev.tasks,
      maintenance: autoMaintenance ? [autoMaintenance, ...prev.maintenance] : prev.maintenance,
      logs: breakdownLog ? [breakdownLog, ...prev.logs] : prev.logs,
    }));
  };

  const markDriverNotificationRead = (notificationId: string) => {
    if (isLiveSyncEnabled()) {
      updateDoc(doc(db, 'driver_notifications', notificationId), { is_read: true }).catch(() => {});
    }
    setState((prev) => ({
      ...prev,
      driverNotifications: prev.driverNotifications.map((n) =>
        n.id === notificationId ? { ...n, is_read: true } : n
      ),
    }));
  };

  const saveCompanyEmailTemplate = (template: CompanyEmailTemplate) => {
    const nextTemplate: CompanyEmailTemplate = {
      ...template,
      company_id: template.company_id || state.currentCompany.id,
      updated_at: new Date().toISOString(),
    };
    if (isLiveSyncEnabled()) {
      setDoc(doc(db, 'company_email_templates', nextTemplate.id), cleanForFirestore(nextTemplate)).catch((err) =>
        handleFirestoreError(err, OperationType.WRITE, `company_email_templates/${nextTemplate.id}`)
      );
    }
    setState((prev) => {
      const base =
        prev.companyEmailTemplates.length > 0
          ? prev.companyEmailTemplates
          : createDefaultCompanyTemplates(prev.currentCompany.id, prev.currentCompany.name);
      const exists = base.some((t) => t.id === nextTemplate.id);
      return {
        ...prev,
        companyEmailTemplates: exists
          ? base.map((t) => (t.id === nextTemplate.id ? nextTemplate : t))
          : [nextTemplate, ...base],
      };
    });
  };

  const updateCompanyNotificationRule = (
    ruleId: string,
    updates: Partial<Pick<CompanyNotificationRule, 'enabled' | 'channels'>>
  ) => {
    const now = new Date().toISOString();
    const base = activeTenantRules;
    const target = base.find((r) => r.id === ruleId);
    if (!target) return;
    const nextRule: CompanyNotificationRule = { ...target, ...updates, updated_at: now };

    if (isLiveSyncEnabled()) {
      setDoc(doc(db, 'company_notification_rules', ruleId), cleanForFirestore(nextRule)).catch((err) =>
        handleFirestoreError(err, OperationType.WRITE, `company_notification_rules/${ruleId}`)
      );
    }
    setState((prev) => ({
      ...prev,
      companyNotificationRules: base.map((r) => (r.id === ruleId ? nextRule : r)),
    }));
  };

  const sendCompanyEmailOrTest = async (params: {
    to: string;
    recipientName: string;
    eventKey: NotificationEventKey;
    subject: string;
    htmlBody: string;
    textBody: string;
    isTest?: boolean;
  }): Promise<{ ok: boolean; delivery: EmailDeliveryRecord; message: string }> => {
    const companyId = state.currentCompany.id;
    const companyName = state.currentCompany.name;
    const identity = validateSenderIdentity(
      state.settings.company_email_config,
      companyName,
      state.currentCompany.email
    );
    const rendered = renderBrandedTemplate({
      template: {
        subject: params.subject,
        body_html: params.htmlBody,
        body_text: params.textBody,
      },
      variables: {
        recipient_name: params.recipientName || 'Guest',
        company_name: companyName,
      },
      companyName,
      branding: state.settings.company_email_config,
    });

    let delivery = buildEmailDeliveryRecord({
      companyId,
      companyName,
      settings: state.settings,
      eventKey: params.eventKey,
      recipientGroup: 'Customer',
      recipientName: params.recipientName || params.to,
      recipientEmail: params.to,
      subject: rendered.subject,
      bodyPreview: rendered.bodyText,
      status: 'Queued',
    });

    if (auth.currentUser && !state.isDemoMode) {
      try {
        const headers = await getAuthHeaders();
        const res = await fetch(params.isTest ? '/api/email/test' : '/api/email/send', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            to: params.to,
            subject: rendered.subject,
            html: rendered.bodyHtml,
            text: rendered.bodyText,
            senderDisplay: identity.senderDisplay,
            replyTo: identity.replyToEmail,
            verifiedDomainSender: !identity.antiSpoofingEnforced ? identity.senderAddress : undefined,
          }),
        });
        const data = await res.json();
        delivery = {
          ...delivery,
          status: res.ok && data?.ok ? 'Sent' : data?.fallbackAllowed ? 'Queued' : 'Failed',
          provider: data?.provider || delivery.provider,
          provider_message_id: data?.providerMessageId || undefined,
          error_message: res.ok && data?.ok ? undefined : data?.error,
          updated_at: new Date().toISOString(),
        };
        persistEmailLog(delivery);
        return {
          ok: Boolean(res.ok && data?.ok),
          delivery,
          message:
            res.ok && data?.ok
              ? `Delivered via ${delivery.provider} from ${delivery.sender_address}`
              : data?.error || 'Queued in delivery log (configure EMAIL_PROVIDER_API_KEY on server for live relay).',
        };
      } catch (err: any) {
        delivery = {
          ...delivery,
          status: 'Failed',
          error_message: err?.message || 'Network failure',
          updated_at: new Date().toISOString(),
        };
        persistEmailLog(delivery);
        return { ok: false, delivery, message: delivery.error_message || 'Send failed.' };
      }
    }

    delivery = { ...delivery, status: 'Sent', updated_at: new Date().toISOString() };
    persistEmailLog(delivery);
    return {
      ok: true,
      delivery,
      message: `Sandbox delivery logged (${delivery.sender_display} <${delivery.sender_address}>).`,
    };
  };

  const retryFailedEmailDelivery = async (logId: string): Promise<{ ok: boolean; message: string }> => {
    const existing = state.emailLogs.find((l) => l.id === logId);
    if (!existing) return { ok: false, message: 'Delivery record not found.' };
    const nextRetry = (existing.retry_count || 0) + 1;
    const now = new Date().toISOString();

    if (auth.currentUser && !state.isDemoMode) {
      const res = await sendCompanyEmailOrTest({
        to: existing.recipient_email,
        recipientName: existing.recipient_name,
        eventKey: existing.event_key,
        subject: existing.subject,
        htmlBody: `<p>${existing.body_preview}</p>`,
        textBody: existing.body_preview,
      });
      const nextStatus = res.ok ? 'Sent' : 'Failed';
      if (isLiveSyncEnabled()) {
        updateDoc(doc(db, 'email_logs', logId), {
          status: nextStatus,
          retry_count: nextRetry,
          error_message: res.ok ? '' : res.message,
          updated_at: now,
        }).catch(() => {});
      }
      setState((prev) => ({
        ...prev,
        emailLogs: prev.emailLogs.map((l) =>
          l.id === logId
            ? { ...l, status: nextStatus, retry_count: nextRetry, error_message: res.ok ? undefined : res.message, updated_at: now }
            : l
        ),
      }));
      return { ok: res.ok, message: res.message };
    }

    if (isLiveSyncEnabled()) {
      updateDoc(doc(db, 'email_logs', logId), {
        status: 'Delivered',
        retry_count: nextRetry,
        error_message: '',
        updated_at: now,
      }).catch(() => {});
    }
    setState((prev) => ({
      ...prev,
      emailLogs: prev.emailLogs.map((l) =>
        l.id === logId
          ? { ...l, status: 'Delivered', retry_count: nextRetry, error_message: undefined, updated_at: now }
          : l
      ),
    }));
    return { ok: true, message: `Retry #${nextRetry} marked Delivered.` };
  };

  const updateEmailOptOutPreference = (pref: RecipientEmailPreference) => {
    const current = state.settings.email_opt_outs || [];
    const normalized = pref.email.trim().toLowerCase();
    const nextList = [
      { ...pref, email: normalized, updated_at: new Date().toISOString() },
      ...current.filter((p) => p.email.trim().toLowerCase() !== normalized),
    ];
    updateCompanySettings({ email_opt_outs: nextList });
  };

  const addOrUpdateBranch = (branch: Omit<Branch, 'company_id'>) => {
    const fullBranch: Branch = {
      ...branch,
      company_id: state.currentCompany.id,
      created_at: branch.created_at || new Date().toISOString(),
    };
    if (isLiveSyncEnabled()) {
      setDoc(doc(db, 'branches', fullBranch.id), cleanForFirestore(fullBranch)).catch((err) =>
        handleFirestoreError(err, OperationType.WRITE, `branches/${fullBranch.id}`)
      );
    }
    setState((prev) => ({
      ...prev,
      branches: [fullBranch, ...prev.branches.filter((b) => b.id !== fullBranch.id)],
    }));
  };

  const resetToDefaults = async () => {
    // Only reset the local Free Demo Sandbox — NEVER delete live tenant Firestore data!
    if (!state.isDemoMode && auth.currentUser) {
      return;
    }

    localStorage.removeItem(STORAGE_KEY_PREFS);
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    setState((prev) => ({
      ...buildDemoState({
        theme: prev.theme,
        accentColorId: prev.accentColorId,
        currency: prev.currency,
        language: prev.language,
        activeTierId: 'growth',
      }),
      isAuthenticated: prev.isAuthenticated,
      isDemoMode: true,
    }));
  };

  const currentTheme = getThemeById(state.accentColorId || 'emerald-kigali');

  // Sync dynamic PlatformPlans back into SubscriptionTier[] for company billing views
  const dynamicTiers: SubscriptionTier[] = (['starter', 'growth', 'enterprise'] as const).map((key) => {
    const plan = state.platformPlans.find((p) => p.tier_key === key);
    const fallback = SUBSCRIPTION_TIERS.find((t) => t.id === key)!;
    if (!plan) return fallback;
    return {
      id: key,
      name: plan.name,
      target_fleet_size: plan.target_fleet_size,
      max_vehicles: plan.max_vehicles,
      monthly_fee_rwf: plan.monthly_fee_rwf,
      features: plan.features,
    };
  });

  const isEmailVerified =
    state.isDemoMode || !auth.currentUser ? true : Boolean(auth.currentUser.emailVerified);

  return {
    state,
    vehicles: scopeByTenant(state.vehicles),
    drivers: scopeByTenant(state.drivers),
    bookings: scopeByTenant(state.bookings),
    logs: scopeByTenant(state.logs),
    branches: scopeByTenant(state.branches),
    dispatchAssignments: scopeByTenant(state.dispatchAssignments),
    dispatchEvents: scopeByTenant(state.dispatchEvents),
    driverNotifications: scopeByTenant(state.driverNotifications),
    companyEmailTemplates: activeTenantTemplates,
    companyNotificationRules: activeTenantRules,
    emailLogs: scopeByTenant(state.emailLogs),
    activeTier: dynamicTiers.find((t) => t.id === state.activeTierId) || dynamicTiers[1],
    tiers: dynamicTiers,
    theme: state.theme,
    toggleTheme,
    accentColorId: state.accentColorId || 'emerald-kigali',
    currentTheme,
    setAccentColor,
    currency: state.currency,
    setCurrency,
    language: state.language,
    setLanguage,
    currentUser: state.currentUser,
    currentCompany: state.currentCompany,
    companies: state.companies,
    users: state.users,
    staffInvites: scopeByTenant(state.staffInvites),
    isAuthenticated: state.isAuthenticated,
    isDemoMode: state.isDemoMode,
    isFirebaseConnected: state.isFirebaseConnected,
    isSharedStorefrontLoading,
    isEmailVerified,
    login,
    enterDemoMode,
    loginWithCredentials,
    createUserAccount,
    loginWithGoogle,
    sendPasswordReset,
    resendVerificationEmail,
    refreshEmailVerification,
    switchRole,
    logout,
    registerCompany,
    seedSampleFleetForCompany,
    importCatalogVehiclesToCompany,
    addBooking,
    offlineBookingQueue: offlineBookingQueue.filter(
      (q) => q.companyId === state.currentCompany.id
    ),
    isSyncingOfflineQueue,
    syncOfflineBookingQueue,
    discardQueuedOfflineBooking,
    updateBooking,
    rescheduleBooking,
    deleteBooking,
    updateBookingStatus,
    dispatchDriverSMS,
    acknowledgeDriverCheckin,
    updateFlightStatus,
    addVehicle,
    updateVehicle,
    archiveVehicle,
    restoreVehicle,
    deleteVehicle,
    updateVehicleStatus,
    updateVehicleRate,
    toggleVehicleMaintenance,
    addDriver,
    updateDriver,
    deleteDriver,
    completeDriverTrip,
    updateDriverStatus,
    assignDriverToBooking,
    createOrUpdateDispatchAssignment,
    respondToDispatchAssignment,
    advanceDispatchStatus,
    toggleDriverShift,
    toggleDriverLocationSharing,
    reportTripDelayOrIncident,
    markDriverNotificationRead,
    emitOperationalEvent,
    saveCompanyEmailTemplate,
    updateCompanyNotificationRule,
    sendCompanyEmailOrTest,
    retryFailedEmailDelivery,
    updateEmailOptOutPreference,
    addOrUpdateBranch,
    customers: scopeByTenant(state.customers),
    addCustomer,
    updateCustomer,
    deleteCustomer,
    recordCustomerPayment,
    payments: scopeByTenant(state.payments),
    addPaymentRecord,
    updatePaymentStatus,
    recordBalanceInstallment,
    updatePaymentDetails,
    reconcileBookingPayment,
    generateEBMReceipt,
    maintenance: scopeByTenant(state.maintenance),
    maintenanceDueAlerts,
    triggerMaintenanceAlertEmail,
    addMaintenanceRecord,
    updateMaintenanceRecord,
    completeMaintenanceRecord,
    deleteMaintenanceRecord,
    handovers: scopeByTenant(state.handovers),
    addHandoverInspection,
    deleteHandoverInspection,
    expenses: scopeByTenant(state.expenses),
    addExpenseRecord,
    updateExpenseStatus,
    adjustExpenseRecord,
    deleteExpenseRecord,
    tasks: scopeByTenant(state.tasks),
    addOperationalTask,
    updateTaskStatus,
    deleteOperationalTask,
    updateCompanyStatus,
    updateCompanyPlan,
    switchCompanyContext,
    addTenantCompany,
    // Superadmin Release 1 & 2 state + actions
    platformAdmins: state.platformAdmins,
    platformPlans: state.platformPlans,
    companySubscriptions: state.companySubscriptions,
    saasPayments: state.saasPayments,
    supportTickets: scopeByTenant(state.supportTickets),
    platformAuditLogs: state.platformAuditLogs,
    notificationTemplates: state.notificationTemplates,
    notificationDeliveryLogs: state.notificationDeliveryLogs,
    platformIntegrations: state.platformIntegrations,
    backgroundJobs: state.backgroundJobs,
    systemErrorLogs: state.systemErrorLogs,
    securityIncidents: state.securityIncidents,
    platformContent: state.platformContent,
    platformSettings: state.platformSettings,
    updateUserStatusByAdmin,
    revokeUserSessions,
    triggerUserRecovery,
    savePlatformPlan,
    extendCompanySubscription,
    grantCompanyTrial,
    reconcileSaasPayment,
    refundSaasPayment,
    logAuditedBookingInspection,
    addSupportTicket,
    updateSupportTicket,
    saveNotificationTemplate,
    sendPlatformNotification,
    toggleIntegration,
    updatePlatformIntegrationConfig,
    fetchServerIntegrationsStatus,
    testIntegrationConnection,
    sendRealSmsMessage,
    initiateMtnMoMoRequest,
    checkMtnMoMoStatus,
    initiateFlutterwaveMoMo,
    checkFlutterwaveMoMoStatus,
    lookupFlightStatus,
    submitRealEbmReceipt,
    retryBackgroundJob,
    resolveSystemError,
    logFailedLoginAttempt,
    resolveSecurityIncident,
    savePlatformContent,
    updatePlatformSettings,
    createPlatformAdmin,
    updatePlatformAdmin,
    settings: canManagePrivacyMode(state.currentUser.role)
      ? state.settings
      : { ...state.settings, private_owner_notes: undefined },
    companyMemberships: state.companyMemberships,
    quoteRequests: scopeByTenant(state.quoteRequests),
    submitQuoteRequest,
    updateQuoteRequestStatus,
    updateCompanySettings,
    updateCompanyProfile,
    inviteStaffMember,
    revokeStaffInvite,
    updateStaffRole,
    updateStaffBranch,
    switchUserCompany,
    updateStaffStatus,
    deleteStaffMember,
    setTier,
    resetToDefaults,
  };
}
