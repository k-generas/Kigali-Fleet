# ModokaLinka Production Readiness & Release Acceptance Audit

**Target Scale:** 200 Concurrent Transport & Rental Companies  
**Source Specification:** `/public/assets/aistudio/Paste_December_07__2026_-_12_37AM_db0a68c6`  
**Firebase Project:** `gen-lang-client-0148235673`  
**Firestore Database:** `ai-studio-remixkigalifleet-19471922-a73f-4b55-9d0f-525ce82a6ec5`  
**Dev Server:** Express + Vite SPA (`tsx server.ts` on port `3000`)

---

## 1. Master Progress Tracker

**Release Readiness:** `1 / 10` *(Workstream 01 complete; Workstreams 02–10 pending evidence & remediation)*  
**Current Release Decision:** **NO-GO (Blocked)** — Multiple `P0` security, tenant-isolation, payment-reconciliation, and hardcoded-data blockers exist.

| Order | Workstream | Status | Expected Output | Notes |
| :---: | :--- | :--- | :--- | :--- |
| **01** | **Complete Feature Inventory** | **Done** | Existing-feature audit (`1.1`–`1.8`) & Defect Register | Recorded in this document with code/file evidence |
| **02** | **Module-by-Module Acceptance Tests** | Pending | Verified test results & P0/P1 fixes (`2.1`–`2.10`) | Next sequential stage |
| **03** | **Roles & Permission Testing** | Pending | Verified 6 Platform + 10 Company roles + 3 Privacy Modes (`3.1`–`3.4`) | Currently missing 4 company roles & 3-tier privacy enforcement |
| **04** | **Multi-Company Security** | Pending | 3-company isolation & multi-company switcher tests (`4.1`–`4.4`) | Blocked on Storage tenant check & multi-company memberships |
| **05** | **End-to-End Business Workflows** | Pending | Scenarios `A`–`G` (happy, failed, delayed, cancelled, retried) | Blocked on payment webhook persistence & refund/incident flows |
| **06** | **Performance & Load Testing** | Pending | 200-company capacity plan, API/DB/GPS benchmarks & breaking point (`6.1`–`6.7`) | Requires server pagination, email queue worker, GPS retention |
| **07** | **Security, Backups & Disaster Recovery** | Pending | Auth/App/Financial security audit & RPO/RTO restore test (`7.1`–`7.6`) | Blocked on client credential hashes & immutable audit checks |
| **08** | **Integration Testing** | Pending | MoMo, Airtel, Flutterwave, Email, SMS, GPS, EBM, AviationStack (`8.1`–`8.6`) | Requires Firestore webhook persistence & EBM server wiring |
| **09** | **Pilot Rollout & Real-Business Validation** | Pending | 5-profile pilot onboarding & exit criteria (`9.1`–`9.6`) | Requires production staging verification |
| **10** | **Final Release Approval** | Pending | Technical & Business Go / No-Go Sign-off (`10.1`–`10.3`) | Final release gate |

---

## 2. Application Surface Inventory

### 2.1 UI Tabs & Modules (`src/utils/rbac.ts` & `src/components/`)

Total defined `AppTabId` routes: **23 tabs** (`src/utils/rbac.ts:3-26`), backed by **41 component files** in `/src/components/` plus **5 SuperAdmin sub-modules** in `/src/components/superadmin/`.

| Tab ID | Component(s) | Purpose | Public / Roles | Current Functional Health |
| :--- | :--- | :--- | :--- | :--- |
| `landing` | `LandingPageView.tsx` | Marketing SaaS landing page | Public | Working (UI + navigation; SEO meta partial) |
| `login` | `LoginView.tsx`, `ForgotPasswordModal.tsx` | Firebase Auth Google/Email sign-in + reset | Public | Incomplete (client-side superadmin credential digest check in `auth.ts:18-21`) |
| `register` | `RegisterView.tsx` | New company & owner account onboarding | Public | Incomplete (instant self-activation; missing verification workflow) |
| `storefront` | `PublicStorefrontView.tsx`, `StorefrontModal.tsx` | Public booking portal (`home`, `browse`, `detail`, `checkout`, `confirmation`, `track`, `quote`, `support`, `cancel`) | Public | Broken/Incomplete (leaks hidden vehicles fallback, fake immediate payment status, hardcoded sample PII defaults, local-only quote/cancel) |
| `overview` | `OverviewView.tsx` | Operational overview & driver quick card | All company roles | Broken/Incomplete (hardcodes `'2026-11-05'`, fake driver active trip `'Dr. Sarah Jenkins'` / `'bk-101'`, fake flight feed, heuristic revenue) |
| `calendar` | `CalendarTimelineView.tsx`, `NewBookingModal.tsx` | Fleet timeline schedule & quick booking | `owner`, `manager`, `dispatcher`, `fleet_manager`, `driver`, `superadmin` | Incomplete (hardcodes `'2026-11-01'` as current date) |
| `vehicles` | `VehiclesView.tsx`, `VehiclePhotoManager.tsx`, `VehiclePhotoGallery.tsx` | Fleet inventory, photos, compliance dates | `owner`, `manager`, `dispatcher`, `fleet_manager`, `mechanic`, `superadmin` | Incomplete (hard-deletes instead of archive, allows duplicate plates, missing doc PDFs & assignment history tab) |
| `maintenance` | `MaintenanceView.tsx` | Garage work orders & service tracking | `owner`, `manager`, `fleet_manager`, `mechanic`, `superadmin` | Incomplete (no edit work order, `completeMaintenanceRecord` sets `Available` even with overlapping bookings/unapproved return) |
| `handovers` | `HandoversView.tsx` | Pickup & return vehicle inspections | `owner`, `manager`, `dispatcher`, `fleet_manager`, `receptionist`, `superadmin` | Working (condition checklist persists to `handovers`; needs link to deposit deductions) |
| `drivers` | `DriversView.tsx` | Driver directory, licenses, duty status | `owner`, `manager`, `dispatcher`, `fleet_manager`, `driver`, `superadmin` | Incomplete (no shift history table or formal qualification/branch filtering enforcement) |
| `bookings` | `BookingsView.tsx`, `NewBookingModal.tsx`, `RentalAgreementModal.tsx`, `SMSDispatchModal.tsx` | Reservations table, new walk-in/phone booking, rental agreement PDF/print | `owner`, `manager`, `dispatcher`, `accountant`, `receptionist`, `driver`, `superadmin` | Incomplete (missing server-side availability/price validation, `NewBookingModal` lacks email input & forces `'Confirmed'`/`'Deposit Paid'`, `RentalAgreementModal` hardcodes company TIN/address/deposit) |
| `dispatch` | `DispatchView.tsx`, `FleetDispatchMap.tsx` | 5-panel Dispatch Control Center + Map | `owner`, `manager`, `dispatcher`, `receptionist`, `driver`, `superadmin` | Working/Incomplete (queue, eligibility scoring, assignment, events, map work; `branch_manager` scoping missing) |
| `driver-portal` | `DriverPortalView.tsx` | Mobile driver shift, assignment & trip workflow | `owner`, `manager`, `dispatcher`, `driver`, `superadmin` | Working/Incomplete (shift toggle, accept/reject, trip statuses, notes, incidents, geolocation work; Firestore driver rule lacks `driver_id` ownership check) |
| `notifications` | `EmailNotificationsView.tsx` | Event-driven email templates, rules, sender identity, delivery logs | `owner`, `manager`, `dispatcher`, `accountant`, `receptionist`, `superadmin` | Incomplete (template/rule CRUD works; no background retry worker, no verified sender DNS check, manual retry only) |
| `expenses` | `ExpensesView.tsx` | Operating expenses & per-vehicle P&L | `owner`, `manager`, `accountant`, `fleet_manager`, `driver`, `superadmin` | Incomplete (`handleSubmitExpense` hardcodes `status: 'Paid'` bypassing `Pending` -> `Approved` workflow) |
| `tasks` | `TasksView.tsx` | Internal operational follow-ups | `owner`, `manager`, `dispatcher`, `fleet_manager`, `mechanic`, `receptionist`, `superadmin` | Working |
| `customers` | `CustomersView.tsx` | Customer directory, balances, category | `owner`, `manager`, `dispatcher`, `accountant`, `receptionist`, `superadmin` | Incomplete (no customer ID/license document vault; balances partly denormalized) |
| `payments` | `PaymentsView.tsx` | Payment records, MoMo/Flutterwave triggers, EBM | `owner`, `manager`, `accountant`, `superadmin` | Broken/Incomplete (client fabricates `EBM-2026-XXXXX`, no formal Invoices, Deposits ledger, or Refund approvals) |
| `reports` | `ReportsView.tsx`, `ReportCharts.tsx`, `src/utils/reportsAnalytics.ts` | Financial, utilization & dispatch KPIs + CSV export | `owner`, `manager`, `accountant`, `superadmin` | Incomplete (revenue reconciles locally from bookings/payments, but reports include unapproved `'Paid'` expenses and no dedicated export RBAC permission check) |
| `simulator` | `AfricasTalkingSimulator.tsx` | SMS / USSD preview & sandbox tester | `owner`, `manager`, `dispatcher`, `driver`, `superadmin` | Working (demo/simulator tool; calls `/api/sms/send` when configured) |
| `pricing` | `TiersView.tsx` | Company plan selection & SaaS upgrades | `owner`, `manager`, `superadmin` | Incomplete (`addVehicle` does not enforce `max_vehicles` limit; downgrades only guarded in UI) |
| `settings` | `SettingsView.tsx` | Company profile, branches, team invites, privacy, storefront settings | `owner`, `manager`, `superadmin` | Incomplete (missing 4 spec company roles, binary `owner_privacy_mode` instead of 3 presets, no multi-company switcher, no data export/retention execution) |
| `super-admin` | `SuperAdminView.tsx` + `superadmin/*` | Platform governance, tenants, plans, billing, tickets, integrations, audit | `superadmin` | Incomplete (~15 SuperAdmin actions only update local React state without Firestore persistence; static KPI percentages; unfiltered tables) |

### 2.2 Backend API & Webhook Endpoints (`server.ts`)

Total endpoints in `/server.ts`: **14 routes** (11 API routes + 3 webhooks + Vite SPA catch-all).

| Method & Path | Line | Auth / Role Middleware | Actual Backend Behavior & Status |
| :--- | :---: | :--- | :--- |
| `GET /api/health` | `371` | Public | Returns uptime, Firebase Admin status, env readiness flags (`Working`) |
| `GET /api/integrations/status` | `382` | `requireAuth`, `requireSuperAdmin` | Returns live configured status of 6 integrations (`Working`) |
| `POST /api/integrations/:id/test` | `391` | `requireAuth`, `requireSuperAdmin` | Probes upstream provider endpoints (`Working`) |
| `POST /api/sms/send` | `637` | `requireAuth`, `requireStaffRole(['owner', 'manager', 'dispatcher'])` | Sends SMS via Africa's Talking if configured; falls back gracefully (`Working`) |
| `POST /api/payments/momo/request-to-pay` | `702` | `requireAuth` *(no staff/tenant/booking check!)* | Calls MTN MoMo sandbox/prod and stores reference in `inMemoryMomoTransactions` Map (`Incomplete / Security Gap`) |
| `GET /api/payments/momo/status/:referenceId` | `788` | `requireAuth` *(no tenant check!)* | Polls MTN MoMo status & updates in-memory Map (`Incomplete — never writes to Firestore`) |
| `POST /api/payments/flutterwave/rwanda-momo` | `846` | `requireAuth` *(no tenant/booking check!)* | Initiates Flutterwave Rwanda MoMo charge (`Incomplete — never persists to Firestore`) |
| `GET /api/flights/status` | `900` | `requireAuth` | Queries AviationStack when configured (`Working`) |
| `POST /api/ebm/submit-sale` | `973` | `requireAuth`, `requireStaffRole(['owner', 'manager', 'accountant'])` | Submits RRA VSDC sale payload (`Incomplete — client `useFleetStore.ts` fabricates EBM numbers instead of using this route!`) |
| `POST /api/email/send` | `1189` | `requireAuth`, `requireStaffRole(emailDispatchRoles)` | Sends email synchronously via Resend API (`Incomplete — no durable queue or tenant rate check`) |
| `POST /api/email/test` | `1193` | `requireAuth`, `requireStaffRole(emailAdminRoles)` | Sends test email via Resend (`Working`) |
| `POST /api/webhooks/ussd` | `1201` | Unauthenticated webhook | Handles Africa's Talking USSD session (`Incomplete — missing webhook signature check & Firestore booking creation`) |
| `POST /api/webhooks/momo` | `1225` | Unauthenticated webhook *(no HMAC/callback verification!)* | Updates `inMemoryMomoTransactions` only (`Broken — never updates Firestore payments/bookings`) |
| `POST /api/webhooks/flutterwave` | `1254` | Checks `verif-hash` if set | Logs status and ignores Firestore (`Broken — never updates Firestore payments/bookings/subscriptions`) |

*Missing API Categories (`2.4`, `6.5`, `7.2`):* Server-side atomic booking creation & availability check endpoint (`/api/bookings`), server-side pricing validation, background email/retry queue worker, server-side invoice PDF/EBM persistence, and company data export/purge endpoints.

### 2.3 Database Collections & Storage (`firestore.rules`, `firebase-blueprint.json`, `storage.rules`)

- **Firestore Collections (`30` rule paths):**
  - Company-scoped operational collections: `vehicles`, `drivers`, `bookings`, `vehicle_locks`, `branches`, `dispatch_assignments`, `dispatch_events`, `driver_notifications`, `company_email_templates`, `company_notification_rules`, `email_logs`, `companies`, `company_settings`, `users`, `staff_invites`, `customers`, `payments`, `maintenance`, `expenses`, `handovers`, `tasks`, `activity_logs`.
  - Platform/SuperAdmin & utility collections: `platform_admins`, `platform_plans`, `company_subscriptions`, `saas_payments`, `support_tickets`, `platform_audit_logs`, `platform_settings`, `platform_integrations`, `test/connection`.
- **Missing Collections:** `company_memberships` (for multi-company users), `invoices`, `deposit_records` / `refund_requests`, `vehicle_documents`, `customer_documents`, `email_queue`.
- **Firebase Storage (`storage.rules`):** `/vehicles/{companyId}/{allPaths=**}` allows public read, and write for `request.auth.token.email_verified == true` (`<= 5MB`, `image/.*`). **Critical blocker:** does not check that the user belongs to `{companyId}` and rejects PDF/document uploads.

### 2.4 External Integrations

| Integration | Client / Server Surface | Status |
| :--- | :--- | :--- |
| Firebase Auth (Google + Email/Password) | `src/firebase.ts`, `server.ts` Admin token verify | Working (needs email verification & revocation enforcement in rules) |
| Cloud Firestore & Storage | `src/store/useFleetStore.ts`, `firestore.rules`, `storage.rules` | Incomplete (Storage cross-tenant hole; rules lack branch/driver-ID/multi-company enforcement) |
| Google Maps (`@vis.gl/react-google-maps`) | `FleetDispatchMap.tsx`, `SettingsView.tsx` | Working with Rwanda grid fallback when key missing/quota hit |
| MTN MoMo / Airtel Money / Flutterwave | `server.ts`, `PaymentsView.tsx`, `PublicStorefrontView.tsx` | Broken/Incomplete (callbacks only touch server memory; storefront fakes immediate payment) |
| Resend Email API | `server.ts` (`/api/email/send`, `/api/email/test`), `notificationEngine.ts` | Incomplete (direct send works if key set; no queue/bounce webhook/verified domain flow) |
| Africa's Talking SMS & USSD | `server.ts` (`/api/sms/send`, `/api/webhooks/ussd`), `AfricasTalkingSimulator.tsx` | Incomplete (SMS send works; USSD webhook does not create real bookings) |
| RRA EBM v2.1 VSDC | `server.ts` (`/api/ebm/submit-sale`), `useFleetStore.ts` | Broken (frontend ignores server endpoint and creates fake random `EBM-2026-XXXXX`) |
| AviationStack Flights | `server.ts` (`/api/flights/status`), `OverviewView.tsx` | Incomplete (server proxy works; `OverviewView.tsx` still displays 3 hardcoded Kigali flights) |

---

## 3. Workstream 01 — Feature-by-Feature Inventory (`1.1`–`1.8`)

Status legend per Spec: `Working` | `Incomplete` | `Broken` | `Missing` | `Not Applicable`.

### 1.1 Platform and Company Management
| Feature | Status | Verified Code Evidence & Gaps |
| :--- | :--- | :--- |
| Company registration | **Incomplete** | `RegisterView.tsx` creates `companies`, `users`, `company_settings`, and default `branches`; lacks email verification enforcement before activation and platform onboarding review options. |
| Company verification and approval | **Incomplete** | `SuperAdminTenantsAndUsers.tsx` renders verification controls, but `useFleetStore.ts` SuperAdmin tenant actions mutate local state rather than persisting verified flags/audit logs consistently across sessions. |
| Company profile management | **Working** | `SettingsView.tsx` updates company name, phone, email, address, `tin_number` in `companies` (`RentalAgreementModal.tsx` still ignores `tin_number` — tracked in `1.3`). |
| Company logo and branding | **Incomplete** | `brand_logo_url` and theme/color exist in `CompanySettings`, but logo upload to Storage lacks dedicated company-branding folder rules and storefront/agreement header rendering uses defaults in places. |
| Company settings | **Incomplete** | `CompanySettings` (`src/types.ts:591-616`) persists turnaround buffer, tracking policy, SMS defaults, storefront flags, etc., in Firestore; `owner_privacy_mode` is boolean only (not 3-tier mode). |
| Multiple company accounts per user | **Missing** | `User.company_id` (`src/types.ts:448`) is a single string; `TopHeader.tsx`/`SettingsView.tsx` have no company switcher or `company_memberships` model (`ISS-008`). |
| Multiple branches | **Working** | `branches` collection, `Branch` type (`src/types.ts:20-31`), and branch CRUD UI exist in `SettingsView.tsx` + Firestore rules (`firestore.rules:1461`). |
| Branch configuration | **Incomplete** | Branches store name, city, address, lat/lng, `service_zones`, `is_default`, `is_active`; however users cannot be restricted to specific branches (`branch_manager` role and `branch_id` rules absent). |
| Company activation and suspension | **Incomplete** | `companies.status` supports `Active`/`Suspended`, but `firestore.rules` only enforces `isSignedIn()`/`isCompanyMember()` without blocking operations on suspended companies (`ISS-014`), and SuperAdmin suspension writes are non-persistent/partial. |
| Company subscription management | **Incomplete** | `TiersView.tsx` & `company_subscriptions` exist, but `addVehicle` does not enforce plan `max_vehicles` quota and expired subscriptions do not enforce access restrictions. |
| Company data export | **Missing** | Individual report CSVs exist in `ReportsView.tsx`, but full tenant archival/GDPR data export across all company collections is not implemented. |
| Company data retention and deletion policies | **Missing** | No configurable retention windows or soft-delete/purge pipeline for expired companies, GPS trails, or logs. |

### 1.2 Fleet and Vehicle Management
| Feature | Status | Verified Code Evidence & Gaps |
| :--- | :--- | :--- |
| Register vehicles | **Incomplete** | `VehiclesView.tsx` & `useFleetStore.ts` register vehicles into Firestore, but allow duplicate plate numbers within a company (`ISS-010`) and ignore plan vehicle caps. |
| Edit vehicle information | **Working** | `VehiclesView.tsx` supports updating vehicle model, category, rate, status, compliance dates, and notes. |
| Archive vehicles | **Broken** | `useFleetStore.ts` (`deleteVehicle`) calls `deleteDoc()` hard deletion instead of archiving (`is_archived` / `status: 'Archived'`), breaking historical booking/financial integrity (`ISS-009`). |
| Vehicle registration numbers | **Incomplete** | `plate_number` field exists on `Vehicle` (`src/types.ts:39`), but no uniqueness validation prevents duplicate plates in the same company. |
| Vehicle categories | **Working** | `VehicleCategory` (`RAV4`, `LandCruiser`, `Coaster`, `Safari Van`, `Luxury Sedan`) implemented in `types.ts`, filters, storefront, and dispatch. |
| Vehicle specifications | **Working** | `transmission`, `fuel_type`, `seating_capacity`, `year`, `features`, `description`, `permitted_services` all supported. |
| Vehicle images and documents | **Broken** | `VehiclePhotoManager.tsx` manages images (`gallery_urls`), but `storage.rules:4-10` allows any verified user to write to ANY `{companyId}` (`ISS-001`) and rejects PDFs (`image/.*`), leaving registration/insurance/contrôle technique PDF documents unsupported. |
| Vehicle ownership information | **Missing** | No structured ownership fields (company-owned vs partner/leased owner name, split %, contract ref) on `Vehicle`. |
| Vehicle availability | **Incomplete** | `status` + `checkBookingCollision` work client-side, but server-side enforcement is missing and maintenance completion unconditionally resets `Available` (`ISS-011`). |
| Vehicle assignment history | **Incomplete** | Assignments live in `dispatch_assignments`, but `VehiclesView.tsx` does not display a per-vehicle assignment history timeline. |
| Vehicle condition | **Working** | Tracked via `HandoversView.tsx` (`VehicleHandoverInspection` 9-point checklist, fuel eighths, cleanliness, odometer). |
| Vehicle inspection records | **Working** | Pickup and return inspections persist in `handovers` collection (`HandoversView.tsx`). |
| Insurance and document expiration reminders | **Incomplete** | Expiry fields (`insurance_expiry`, `controle_technique_expiry`) exist and display badges; no automated reminder job or rule reliably emails fleet managers before expiry. |
| Vehicle maintenance history | **Working** | `maintenance` collection links records to `vehicle_id`, showing service log per vehicle in `MaintenanceView.tsx`. |
| Vehicle operating status | **Working** | `Available`, `Booked`, `Maintenance` updated across dispatch, bookings, and garage workflows (with the archive & maintenance-release defects noted). |
| Vehicle branch assignment | **Incomplete** | `Vehicle.branch_id` exists (`src/types.ts:36`), used in `dispatchEngine.ts`, but branch filtering/assignment UX in `VehiclesView.tsx` is minimal. |

### 1.3 Booking Management
| Feature | Status | Verified Code Evidence & Gaps |
| :--- | :--- | :--- |
| Create bookings | **Incomplete** | `NewBookingModal.tsx` (`130-146`) omits customer email input (synthesizes `@client.com`), hardcodes `status: 'Confirmed'`, `source: 'Walk-in'`, `payment_status: 'Deposit Paid (MoMo)'`. |
| Edit bookings | **Incomplete** | Status/notes/assignment edits work in `BookingsView.tsx`; full date/vehicle rescheduling with price recalculation & conflict re-check is incomplete. |
| Confirm bookings | **Working** | Bookings transition to `Confirmed` and lock vehicle slots via `vehicle_locks`. |
| Reject booking requests | **Incomplete** | `BookingsView.tsx` handles cancellation, but distinct customer-facing request rejection workflow with structured reason + auto-refund/notification is incomplete. |
| Cancel bookings | **Incomplete** | `BookingsView.tsx` cancels bookings and frees locks; cancellation refund policy calculations (`CompanySettings.cancellation_refund_policy`) are not automatically applied to refunds/balances, and storefront cancellation form (`PublicStorefrontView.tsx:504-510`) does not persist. |
| Reschedule bookings | **Missing** | No dedicated reschedule flow that checks new date collision, swaps `vehicle_locks` atomically, recalculates price delta, and logs history. |
| Booking references | **Incomplete** | Uses Firestore ID / client-generated `refCode` in notes (`PublicStorefrontView.tsx:422`), rather than a guaranteed unique human-readable `booking_ref` field. |
| Booking calendar | **Broken** | `CalendarTimelineView.tsx` displays fleet timeline & supports click-to-book, but hardcodes `'2026-11-01'` instead of real today (`ISS-015`). |
| Booking source tracking | **Incomplete** | `source` field exists (`Storefront`, `Walk-in`, `WhatsApp`, `Corporate`, etc.), but `NewBookingModal.tsx:142` hardcodes `'Walk-in'` with no selector for `Telephone` vs `Walk-in` vs `Corporate`. |
| Customer details | **Incomplete** | `NewBookingModal.tsx` lacks email field; `PublicStorefrontView.tsx:183-195` pre-populates fake PII (`Elizabeth Thorne`, passport, license). |
| Pickup and destination information | **Working** | Supported on bookings (`pickup_location`, `destination`, `flight_number`). |
| Booking pricing | **Incomplete** | Client calculates daily rate, safari peak, upcountry fee, and 18% VAT; server does NOT validate or recompute `total_rwf` (`ISS-012`). |
| Additional services | **Incomplete** | Chauffeur, child seat, Wi-Fi hotspot exist in storefront checkout, omitted from staff `NewBookingModal.tsx`. |
| Deposits | **Broken** | Storefront & `NewBookingModal.tsx` hardcode `'Deposit Paid (MoMo)'` strings without verifying payment or tracking separate `Deposit` held vs refunded ledger entries (`ISS-004`, `ISS-020`). |
| Booking agreements | **Broken** | `RentalAgreementModal.tsx` prints rental contracts, but hardcodes fake TIN `109823471`, RDB `109823471`, Remera Kigali address, and `150,000` deposit instead of reading `currentCompany` (`ISS-017`). |
| Booking history | **Incomplete** | `activity_logs` records some booking actions, but per-booking chronological state/price/edit history audit trail is incomplete. |
| Booking conflict prevention | **Incomplete** | `checkBookingCollision` (`src/utils/collision.ts`) and Firestore `vehicle_locks` provide client transaction protection, but no backend API validates conflicts (`2.4` requires server check) and turnaround buffer hours are not enforced. |

### 1.4 Customers and Employees
| Feature | Status | Verified Code Evidence & Gaps |
| :--- | :--- | :--- |
| Customer profiles | **Working** | `CustomersView.tsx` manages `Customer` records in `customers` collection. |
| Customer booking history | **Working** | Derived in `CustomersView.tsx` by matching `bookings` to customer phone/email. |
| Customer contact information | **Working** | Name, phone, email, organization, TIN, address stored in `customers`. |
| Customer documents where legitimately required | **Missing** | Storefront collects driving license & passport strings, but there is no `customer_documents` storage/collection, access control, or retention policy. |
| Customer communication history | **Incomplete** | `email_logs` tracks outbound emails by address, but `CustomersView.tsx` does not surface an integrated Email/SMS communication timeline per customer. |
| Driver profiles | **Working** | `DriversView.tsx` manages licenses, Rwanda National ID, languages, ratings, and availability. |
| Employee invitations | **Working** | `SettingsView.tsx` creates `staff_invites` and `LoginView.tsx`/`useFleetStore.ts` accepts pending invites on matching email login. |
| Employee accounts | **Working** | `users` collection maps Auth UIDs to company accounts & roles. |
| Employee activation and deactivation | **Broken** | UI toggles `status` (`Active`/`Deactivated`/`Suspended`) and `sessions_revoked_at`, but `firestore.rules` & `server.ts` do not consistently reject API/Firestore access for `Deactivated` users or revoke active tokens immediately (`ISS-002`). |
| Employee branch assignments | **Missing** | `User` interface (`src/types.ts:442-457`) has no `branch_id` / `allowed_branch_ids` field, and `SettingsView.tsx` cannot assign employees to branches (`ISS-007`). |
| Employee roles | **Incomplete** | Only 8 company roles exist (`owner`, `manager`, `dispatcher`, `accountant`, `fleet_manager`, `mechanic`, `driver`, `receptionist`); missing `general_manager`, `operations_manager`, `finance_manager`, `branch_manager` (`ISS-006`). |
| Employee permissions | **Incomplete** | Role-based checks exist in `rbac.ts` and `firestore.rules`, but no per-user permission overrides, export permission control, or 3-tier owner privacy enforcement (`ISS-007`). |
| Driver availability and shift records | **Incomplete** | `Driver.shift_status` & `DriverPortalView.tsx` shift toggle work, but historical shift logs (clock-in/out history, hours worked enforcement) are not persisted as separate shift records. |

### 1.5 Dispatch and Operations
| Feature | Status | Verified Code Evidence & Gaps |
| :--- | :--- | :--- |
| Dispatch booking queue | **Working** | `DispatchView.tsx` lists unassigned/queued bookings using `dispatchEngine.ts`. |
| Vehicle availability checks | **Working** | `dispatchEngine.ts` checks status, service suitability, capacity, maintenance, overlapping reservations, and branch. |
| Driver availability checks | **Working** | Checks shift status (`On Shift`), current assignment overlap, license/duty status. |
| Manual assignment | **Working** | Dispatcher assigns eligible vehicle & driver, creating `dispatch_assignments`, `dispatch_events`, and `driver_notifications`. |
| Assignment acceptance | **Working** | `DriverPortalView.tsx` allows drivers to accept assignments and triggers notification events. |
| Assignment rejection | **Working** | Drivers reject with reason, returning booking to dispatch queue. |
| Reassignment | **Working** | Reassigning marks previous assignment `Reassigned` while preserving prior `dispatch_assignments` and `dispatch_events` history. |
| Trip status updates | **Working** | Canonical statuses (`En route`, `Arrived`, `Passenger onboard`, `In progress`, `Completed`, `Cancelled`, `Failed`) enforced across UI & store. |
| Driver interface | **Incomplete** | `DriverPortalView.tsx` is functional, **but** `OverviewView.tsx:569-620` shows a hardcoded fake driver trip card (`Dr. Sarah Jenkins`, `bk-101`), and `firestore.rules` allows any user with role `driver` to update any assignment in the company (`ISS-002`). |
| Live vehicle tracking, if enabled | **Working** | `FleetDispatchMap.tsx` + `DriverPortalView.tsx` browser geolocation updates respect `location_tracking_policy`. |
| Last location update | **Working** | `location_updated_at` timestamp + `computeGpsStaleness` warns on stale locations (`>30m`). |
| Trip history | **Working** | Completed `dispatch_assignments` & `dispatch_events` retain trip timeline. |
| Dispatch activity logs | **Working** | `dispatch_events` logs every queue, assign, accept, reject, status, delay, and incident change. |
| Telephone booking workflow | **Incomplete** | `NewBookingModal.tsx` covers walk-in creation, but lacks a dedicated telephone booking source/caller workflow queuing straight to dispatch without forcing `'Deposit Paid'` / `'Confirmed'`. |
| Incident reporting | **Incomplete** | Drivers can report incidents/delays in `DriverPortalView.tsx`, **but** reporting a vehicle breakdown does not automatically lock vehicle availability, flag impacted future bookings, or create a maintenance work order (Scenario C gap). |

### 1.6 Maintenance and Finances
| Feature | Status | Verified Code Evidence & Gaps |
| :--- | :--- | :--- |
| Maintenance scheduling | **Working** | `MaintenanceView.tsx` creates `Scheduled` and `In Garage` records. |
| Maintenance work orders | **Incomplete** | Work orders can be created and marked completed, but cannot be edited after creation, and `completeMaintenanceRecord` sets vehicle `'Available'` blindly even if booked or pending inspection sign-off (`ISS-011`). |
| Vehicle inspections | **Working** | Pre-rental and return condition inspections in `HandoversView.tsx`. |
| Expense records | **Working** | `ExpensesView.tsx` logs expenses linked to vehicle/booking/supplier. |
| Expense categories | **Working** | 11 categories (`src/types.ts:335-346`) supported in forms and P&L aggregation. |
| Expense approvals | **Broken** | `ExpensesView.tsx:155` hardcodes `status: 'Paid'` on submission regardless of user role, bypassing `Pending` -> `Approved` workflow (`ISS-018`). |
| Payment records | **Incomplete** | `PaymentsView.tsx` records MoMo/Flutterwave/card/bank payments; lacks backend webhook reconciliation to Firestore (`ISS-005`). |
| Partial payments | **Incomplete** | Multiple payments can reference a booking ID, but booking `payment_status` & outstanding balance reconciliation across partial payments is inconsistent (`OverviewView.tsx:71-73` uses a hardcoded `0.4` multiplier!). |
| Deposits | **Missing** | No distinct refundable security deposit ledger tracking held, released, or forfeited amounts (`ISS-020`). |
| Refunds | **Missing** | No refund request, authorization workflow, negative ledger/refund record, or payment provider refund execution (`ISS-020`). |
| Outstanding balances | **Incomplete** | Calculated on-the-fly in places; `Customer.outstanding_balance_rwf` is not reliably updated atomically across bookings, payments, cancellations, and refunds. |
| Invoices | **Missing** | No formal `invoices` collection or printable/emailed itemized invoice generation tied to booking & payment ledger (`ISS-020`). |
| Receipts | **Broken** | `PaymentsView.tsx` / `useFleetStore.ts` fabricates random `EBM-2026-XXXXX` tax receipt numbers on the client instead of calling `/api/ebm/submit-sale` (`ISS-019`). |
| Financial reports | **Incomplete** | `ReportsView.tsx` + `reportsAnalytics.ts` compute fleet/P&L metrics + CSV exports, but reconcile against unapproved expenses and heuristic booking revenue states rather than a strict ledger. |
| Financial audit history | **Incomplete** | Generic `activity_logs` records some entries, but immutable financial audit log for adjustments, voids, and refunds is missing (`ISS-020`). |

### 1.7 Storefront and Customer Portal
| Feature | Status | Verified Code Evidence & Gaps |
| :--- | :--- | :--- |
| Public company website | **Working** | `PublicStorefrontView.tsx` renders company-branded storefront via `?tab=storefront&company=<slug/id>`. |
| Vehicle listings | **Broken** | `PublicStorefrontView.tsx:167` falls back to ALL `vehicles` when `published.length === 0`, exposing vehicles hidden by the company (`ISS-003`). |
| Vehicle detail pages | **Working** | Dedicated detail view with gallery, specs, transmission, capacity, and rate. |
| Search and filters | **Working** | Service type, date range, category, and search filtering implemented. |
| Availability display | **Incomplete** | Shows client-side availability status; misses real-time multi-customer server lock validation before payment confirmation. |
| Booking request form | **Broken** | Checkout defaults (`PublicStorefrontView.tsx:183-206`) are pre-filled with fake sample customer PII (`Elizabeth Thorne`, passport, license) and Quote/Cancellation forms (`470-510`) only show fake local success messages without saving (`ISS-004`). |
| Booking checkout | **Broken** | Marks booking `Confirmed` & `Deposit Paid (MoMo)` immediately on form submit (`PublicStorefrontView.tsx:416-418`) without executing/verifying any payment provider (`ISS-004`). |
| Payment workflow | **Broken** | Does not invoke verified MTN MoMo / Flutterwave payment session + pending state + webhook confirmation (`ISS-004`, `ISS-005`). |
| Booking confirmation | **Incomplete** | Confirmation screen displays immediately on unverified checkout rather than after verified reservation/payment state. |
| Customer booking tracking | **Incomplete** | `handleTrackBookingLookup` searches only already-loaded client `bookings` array (`PublicStorefrontView.tsx:442-453`); public Firestore rules block unauthenticated `list` on `bookings` unless fetched by a secure server lookup! |
| Contact information | **Working** | Company phone, WhatsApp CTA, and Kigali address displayed in storefront header/footer. |
| Customer reviews | **Broken** | `PublicStorefrontView.tsx` displays 3 hardcoded static review quotes rather than real customer reviews (`ISS-021`). |
| FAQs and policies | **Working** | Storefront displays FAQs and cancellation/rental policy terms. |
| Mobile responsiveness | **Working** | Mobile nav bar and responsive grids present (requires viewport regression verification in Stage 02). |
| Search engine metadata | **Incomplete** | Static `index.html` metadata exists, but dynamic per-company storefront `<title>`, `<meta description>`, and OpenGraph tags are not updated dynamically per tenant. |

### 1.8 Platform Administration
| Feature | Status | Verified Code Evidence & Gaps |
| :--- | :--- | :--- |
| Superadmin dashboard | **Incomplete** | `SuperAdminOverviewAndAnalytics.tsx` renders layout cleanly, **but** uses static trend percentages (`+18.4%` etc.) and partial synthetic growth series (`ISS-022`). |
| Company management | **Broken** | `SuperAdminTenantsAndUsers.tsx` actions (`approve`, `suspend`, `reactivate`, `verify`, `reset`, etc.) largely mutate local state in `useFleetStore.ts` instead of persisting to Firestore (`ISS-023`); search/filter controls fail to filter all dossier tables (`ISS-024`). |
| User management | **Broken** | Platform-wide user disable/suspend/revoke actions in `useFleetStore.ts` fail to persist consistently and cannot revoke Firebase Auth refresh tokens server-side (`ISS-023`). |
| Platform administrator roles | **Incomplete** | 6 sub-roles (`Platform Owner`, `Platform Admin`, `Finance Admin`, `Support Admin`, `Tech Admin`, `Security Admin`) exist in `types.ts`/`SuperAdminPlatformGovernance.tsx`, **but** authorization relies on client-side SHA-256 digests in `src/utils/auth.ts:18-21` and lacks backend custom-claim enforcement (`ISS-025`). |
| Subscription plans | **Incomplete** | `SuperAdminBillingAndPlans.tsx` edits plans, partially persisted to `platform_plans`. |
| Billing | **Incomplete** | `company_subscriptions` and invoices UI exist; automated billing cycles and overdue suspension enforcement are missing. |
| Platform payment records | **Incomplete** | `saas_payments` displays records; manual approval/reconciliation is partly local state (`ISS-023`). |
| Platform revenue | **Incomplete** | Computed on client from `saas_payments` and subscriptions; lacks exportable reconciled SaaS ledger. |
| Support management | **Incomplete** | `support_tickets` UI supports status/assignment/replies, **but** `PublicStorefrontView.tsx` support lookup/responses and resolution email triggers are incomplete. |
| Platform announcements | **Missing** | Defined in `NotificationEventKey` (`platform.announcement`), but no working platform announcement broadcast builder + tenant banner/inbox delivery exists. |
| Integration management | **Working** | `GET /api/integrations/status` & `POST /api/integrations/:id/test` verify live server environment configuration & connectivity. |
| System health | **Working** | `/api/health` + `SuperAdminPlatformGovernance.tsx` surface server uptime and integration readiness. |
| Security monitoring | **Incomplete** | Logs/alerts panel exists in `SuperAdminPlatformGovernance.tsx`, **but** fails to capture live failed logins, cross-tenant probe attempts, or backend audit alerts. |
| Audit logs | **Incomplete** | `platform_audit_logs` collection exists with create/read rules, but critical platform/company actions are missing server-enforced immutable audit writes. |

---

## 4. Defect Register (Initial Baseline from Inventory)

Every defect logged below follows Specification Line 844 format and will be updated with actual fix commits and regression test outputs across Workstreams `02`–`08`.

| Issue ID | Severity | Affected Module | Reproduction Steps | Expected Behavior | Actual Behavior | Proposed Fix | Regression-Test Result |
| :--- | :---: | :--- | :--- | :--- | :--- | :--- | :--- |
| **ISS-001** | **P0** | Storage / Fleet (`storage.rules`) | Sign in as any verified user of Company B and upload an image to `/vehicles/{companyA_id}/photo.jpg` or try uploading an insurance PDF. | Uploads to another tenant's `{companyId}` path are denied (`403`), and authorized staff can upload vehicle PDF documents securely. | `storage.rules:4-10` checks `email_verified == true` only (zero tenant ownership check) and restricts `contentType` to `image/.*`. | Enforce Firestore membership check or signed upload endpoint via Express + Firebase Admin Storage; allow `application/pdf` in `/documents/{companyId}/...` (`vehicles` stays images). | Pending |
| **ISS-002** | **P0** | Auth / RBAC / Firestore Rules (`firestore.rules`) | 1) Create an account without verifying email -> `isVerifiedUser()` passes. 2) Deactivate employee or sign in as Driver A -> attempt to mutate Company B/other Driver B's `dispatch_assignments` or access Firestore before token expiry. | Unverified accounts, deactivated employees, and cross-driver mutations are blocked at backend/Firestore rules and API middleware. | `firestore.rules:30-32` aliases `isVerifiedUser()` to `isSignedIn()`; driver assignment rule doesn't match `driver_id`; deactivated `status` not enforced in `server.ts` middleware. | Restore `request.auth.token.email_verified == true` where appropriate, enforce `userStatus() == 'Active'` & `driver_id` matching in `firestore.rules`, check user `Active` + `sessions_revoked_at` on `server.ts`. | Pending |
| **ISS-003** | **P0** | Storefront (`PublicStorefrontView.tsx`) | Hide all vehicles in company storefront settings (`storefront_published_vehicles`), then open public storefront. | Storefront displays an empty-state message ("No vehicles currently published") and exposes 0 hidden cars. | `PublicStorefrontView.tsx:167` returns `published.length > 0 ? published : vehicles;`, leaking all unpublished vehicles. | Change fallback to `return published;` and add empty-state UI when `visibleVehicles.length === 0`. | Pending |
| **ISS-004** | **P0** | Storefront Checkout (`PublicStorefrontView.tsx`) | Open storefront checkout without entering real info or paying via MoMo, and click submit. | Form starts empty/validated, creates `Pending Payment` booking via server, initiates real/verified payment flow, and only marks `Paid`/`Confirmed` on verification. | `PublicStorefrontView.tsx:183-206` pre-fills fake PII (`Elizabeth Thorne`, passport); `416-418` immediately sets `'Confirmed'` + `'Deposit Paid (MoMo)'`; Quote (`470`) & Cancel (`504`) don't persist. | Clear hardcoded PII, require verified server checkout & payment initiation, persist Quote requests & Cancellation requests to Firestore/API. | Pending |
| **ISS-005** | **P0** | Payments & Webhooks (`server.ts`) | Call `/api/payments/momo/request-to-pay`, `/api/payments/flutterwave/rwanda-momo`, `/api/webhooks/momo`, or `/api/webhooks/flutterwave`. | Endpoints verify caller authorization/webhook signatures, record provider reference in Firestore `payments`, deduplicate callbacks by reference, and update booking payment balance. | `server.ts:702,788,846,1225,1254` only check `requireAuth` (no tenant/booking ownership) and store state in volatile `inMemoryMomoTransactions` Map with zero Firestore persistence. | Implement Firebase Admin Firestore transaction updates with idempotency keys, webhook signature verification, and strict tenant/booking authorization. | Pending |
| **ISS-006** | **P0** | Company Roles (`types.ts`, `rbac.ts`, `SettingsView.tsx`, `firestore.rules`) | Attempt to invite or assign `General Manager`, `Operations Manager`, `Finance Manager`, or `Branch Manager`. | All 10 Spec `3.2` company roles are selectable, stored, and enforced in UI, API, and `firestore.rules`. | Only 8 company roles exist; those 4 management roles are missing across schema, UI, RBAC helper, and rules. | Add `general_manager`, `operations_manager`, `finance_manager`, `branch_manager` cleanly across types, `rbac.ts`, UI selectors, `server.ts`, and `firestore.rules`. | Pending |
| **ISS-007** | **P0** | Owner Privacy & Branch Scope (`types.ts`, `rbac.ts`, `SettingsView.tsx`, `firestore.rules`) | Toggle Owner Privacy Mode or assign a Branch Manager to Branch A only. | All 3 presets (`Strict Privacy`, `Balanced Access`, `Transparent Business`) control revenue/expenses/notes/settings; Branch Manager sees/modifies only Branch A. | `owner_privacy_mode` is boolean only (`src/types.ts:614`); `User` has no `branch_id` / `allowed_branch_ids`; no branch-level backend isolation exists. | Implement `privacy_mode: 'strict' | 'balanced' | 'transparent'`, user `branch_id`/`allowed_branch_ids`, per-user permission overrides, and enforce both in rules/API/UI. | Pending |
| **ISS-008** | **P0** | Multi-Company Accounts (`types.ts`, `TopHeader.tsx`, `useFleetStore.ts`) | Add one user as Owner of Company A, Manager in Company B, and Receptionist in Company C; switch companies. | User belongs to multiple companies with distinct roles per company (`company_memberships`) and can switch context seamlessly with live RBAC recalculation. | `User.company_id` is a single scalar (`src/types.ts:448`); no membership collection or company switcher exists. | Add `company_memberships` collection (`uid`, `company_id`, `role`, `branch_id`, `status`) + company switcher in header + backend enforcement. | Pending |
| **ISS-009** | **P1** | Fleet Archive vs Delete (`VehiclesView.tsx`, `useFleetStore.ts`) | Delete a vehicle that has historical bookings, payments, or maintenance records. | Vehicle is soft-archived (`is_archived: true` / `status: 'Archived'`), excluded from new bookings/storefront, while historical reports & records remain intact. | `useFleetStore.ts` (`deleteVehicle`) runs `deleteDoc()`, destroying the master vehicle record and leaving orphan references. | Replace hard delete with `archiveVehicle` + unarchive option, filter archived vehicles out of booking selectors & storefront. | Pending |
| **ISS-010** | **P1** | Fleet Validation (`VehiclesView.tsx`, `useFleetStore.ts`) | Register two vehicles with the exact same `plate_number` within the same company, or exceed plan `max_vehicles`. | Duplicate plate number in the same company is rejected; exceeding subscription `max_vehicles` is blocked cleanly. | Vehicle creation permits duplicate plates and never enforces subscription vehicle quota. | Enforce normalized plate uniqueness check per company and check active plan `max_vehicles` before adding vehicles. | Pending |
| **ISS-011** | **P1** | Maintenance Release (`MaintenanceView.tsx`, `useFleetStore.ts`) | Mark a maintenance work order `Completed` for a vehicle that has an overlapping active booking or requires inspection sign-off; or try to edit an open work order. | Edit work order works; completing maintenance checks for active reservations/approval before returning to `Available` or setting `Booked`. | `completeMaintenanceRecord` sets `Available` unconditionally and no Edit Maintenance UI exists. | Add work-order edit modal, return-to-service authorization check, and booking-aware status resolution on completion. | Pending |
| **ISS-012** | **P0** | Booking Server Validation (`server.ts`, `NewBookingModal.tsx`, `PublicStorefrontView.tsx`) | Submit booking via API or modified client payload with overlapping dates or manipulated `total_rwf: 1`. | Server validates availability, turnaround buffer, pricing, discounts, and VAT atomically before creating booking & lock. | Availability collision check and price computation happen purely in browser JS; Firestore allows direct client booking writes with unverified `total_rwf`. | Add atomic server `/api/bookings` transaction endpoint (for both staff & public storefront) validating availability, pricing, and unique `booking_ref`. | Pending |
| **ISS-013** | **P1** | Staff Booking Creation (`NewBookingModal.tsx`) | Create a telephone booking or unpaid quote via `NewBookingModal.tsx`. | Staff can enter customer email, choose booking source (`Telephone`, `Walk-in`, `Corporate`), choose initial status (`Pending Dispatch`/`Confirmed`) and payment state (`Unpaid`/`Deposit Paid`). | `NewBookingModal.tsx:57,131,141-143` omits email input (synthesizes `@client.com`) and hardcodes `Confirmed`, `Walk-in`, `Deposit Paid (MoMo)`. | Add email input, booking source dropdown, initial payment status option, and add-on services. | Pending |
| **ISS-014** | **P0** | Company Suspension (`firestore.rules`, `server.ts`, `App.tsx`) | Suspend Company A via SuperAdmin, then log in as Company A user and attempt bookings/writes. | Suspended company operations and storefront are blocked (read-only notice or blocked API/writes) until reactivated. | Neither `firestore.rules` nor `server.ts` enforces `company.status == 'Active'`. | Enforce active company status in `server.ts`, `firestore.rules` (using company status lookup), and UI banner/lockout. | Pending |
| **ISS-015** | **P1** | Hardcoded Dates (`OverviewView.tsx`, `CalendarTimelineView.tsx`) | Click "Today" filter in Overview or open Calendar Timeline on any real date in 2026/2027. | Filters and timeline anchor to real current date (`new Date()`). | `OverviewView.tsx:87` hardcodes `'2026-11-05'`; `CalendarTimelineView.tsx:273,340,371,407` hardcodes `'2026-11-01'`. | Replace all hardcoded `'2026-11-*'` literals with dynamic `getTodayIsoDate()`. | Pending |
| **ISS-016** | **P1** | Overview Fake Driver & Flights (`OverviewView.tsx`) | Log in as Driver or view Airport flights widget on Overview. | Shows real active assignment from `dispatch_assignments`/`bookings` for the logged-in driver, and real company airport bookings / AviationStack statuses. | `OverviewView.tsx:569-620` hardcodes `'Dr. Sarah Jenkins'` / `'bk-101'`; lines `798-826` hardcode 3 static flights (`WB 402 35m late`, `KQ 448`, `ET 807`). | Bind driver card to real `bookings`/`dispatch_assignments` and fetch real scheduled airport bookings + `/api/flights/status` (with honest empty state). | Pending |
| **ISS-017** | **P1** | Rental Agreement Data (`RentalAgreementModal.tsx`) | Print/open Rental Agreement for Company B. | Displays Company B's real name, TIN, RDB, address, and configured deposit policy. | `RentalAgreementModal.tsx:44-45,65,148,281` hardcodes `109823471` TIN/RDB, Remera Kigali address, and `150,000` deposit. | Populate contract from `currentCompany` and `companySettings`, adding fallback notice if TIN/address missing. | Pending |
| **ISS-018** | **P1** | Expense Approval Workflow (`ExpensesView.tsx`, `useFleetStore.ts`) | Record an expense as Driver or Fleet Manager (non-approver). | Expense saves as `Pending` for review; only authorized approvers (`owner`, `manager`, `finance_manager`, `accountant`) can `Approve`/`Pay`/`Reject`; reports count approved expenses accurately. | `ExpensesView.tsx:155` hardcodes `status: 'Paid'` unconditionally on submit. | Set `Pending` by default (optional immediate approve checkbox only if `canApproveExpenses`), add Approve/Reject actions, and filter reports by approved/paid status. | Pending |
| **ISS-019** | **P1** | Fake EBM Tax Receipts (`useFleetStore.ts`, `PaymentsView.tsx`) | Generate EBM fiscal receipt for a payment. | Calls `/api/ebm/submit-sale` (or saves explicit `Pending VSDC / Simulated` marker cleanly separated from official RRA VSDC numbers) and persists audit log. | `useFleetStore.ts` generates a random `EBM-2026-XXXXX` string locally without contacting `/api/ebm/submit-sale`. | Wire `PaymentsView` EBM button to `POST /api/ebm/submit-sale` and store returned receipt signature/SDC ID accurately. | Pending |
| **ISS-020** | **P1** | Financial Ledger Completeness (`PaymentsView.tsx`, `types.ts`, `firestore.rules`) | Try issuing formal invoices, recording security deposits separately from rental revenue, or approving a refund. | Dedicated `invoices`, `deposit_records`, and `refund_requests` workflows reconcile outstanding balances and revenue accurately (removing `OverviewView` `0.4` deposit estimate). | Missing formal Invoices, Deposit status ledger, Refund approvals, and immutable financial audit log; `OverviewView.tsx:73` estimates paid deposit as `total * 0.4`. | Add `invoices`, `deposits` & `refunds` collections/workflows, reconcile balances from real `payments`, and replace `0.4` heuristic with actual summed payments. | Pending |
| **ISS-021** | **P1** | Storefront Hardcoded Reviews & Tracking (`PublicStorefrontView.tsx`) | View Storefront reviews or track a booking in a fresh unauthenticated browser session. | Reviews pull from persisted verified company reviews (or hide if none); customer booking tracking securely fetches matching booking ref + phone via server endpoint. | Reviews are 3 hardcoded tourist quotes; `handleTrackBookingLookup` only searches already-loaded client `bookings` array (`442-453`), which fails for unauthenticated visitors. | Add `GET /api/storefront/track-booking` verified by ref + last-4/full phone, and move reviews to persisted records / configurable empty state. | Pending |
| **ISS-022** | **P1** | SuperAdmin Static KPIs (`SuperAdminOverviewAndAnalytics.tsx`) | Open SuperAdmin Overview dashboard. | Growth metrics, MRR changes, and charts compute strictly from live Firestore records or show N/A when baseline data is absent. | Displays hardcoded percentage badges (`+18.4%`, etc.) and synthetic trend data. | Compute real period-over-period KPIs from Firestore `companies`, `saas_payments`, `bookings`. | Pending |
| **ISS-023** | **P0** | SuperAdmin State Persistence (`useFleetStore.ts`) | Perform tenant suspension, plan change, admin role edit, or SaaS payment confirmation in SuperAdmin, then reload page. | Changes persist in Firestore + `platform_audit_logs` and survive browser refresh. | ~15 SuperAdmin actions in `useFleetStore.ts` only update React `useState` arrays without Firestore `setDoc`/`updateDoc` calls. | Wire every SuperAdmin mutation to Firestore + `platform_audit_logs` (or Admin API endpoints) and verify reload persistence. | Pending |
| **ISS-024** | **P2** | SuperAdmin Table Filtering (`SuperAdminTenantsAndUsers.tsx`) | Search or filter companies/users dossier tables in SuperAdmin. | Search/status filters narrow displayed table rows accurately across all sub-tables. | Several dossier sub-tables ignore active search/filter state. | Apply search & filter predicates consistently across all tenant/user tables. | Pending |
| **ISS-025** | **P0** | SuperAdmin Client Auth Hashes (`src/utils/auth.ts`) | Inspect bundled frontend JS (`auth.ts:18-21`). | Platform admin authentication and authorization live exclusively on Firebase Auth + backend `platform_admins`/custom claims with zero credential hashes in client bundle. | `src/utils/auth.ts:18-21` embeds `SUPER_ADMIN_CREDENTIAL_DIGESTS` in browser code. | Remove `SUPER_ADMIN_CREDENTIAL_DIGESTS` completely and rely exclusively on Firebase Auth + Firestore `platform_admins` + backend Admin token checks. | Pending |
| **ISS-026** | **P1** | Storefront Dynamic Metadata (`PublicStorefrontView.tsx`, `index.html`) | Share `?tab=storefront&company=xyz` link or inspect page `<title>`. | Page `<title>` and meta description update dynamically to reflect the active tenant company storefront. | Uses global `ModokaLinka` static document title/meta. | Update `document.title` and meta description dynamically when a company storefront loads. | Pending |
| **ISS-027** | **P1** | Vehicle Breakdown -> Dispatch/Maintenance Automation (`DriverPortalView.tsx`, `DispatchView.tsx`, `useFleetStore.ts`) | Driver reports vehicle breakdown incident during active trip. | Incident sets vehicle `Maintenance`/unavailable, identifies affected future bookings, notifies dispatcher, and offers replacement assignment + maintenance order creation. | Incident report only appends a `dispatch_events` entry without flagging impacted future bookings or linking to Maintenance. | Connect breakdown incident flow to vehicle status, affected-booking detector, dispatcher alert, and pre-filled Maintenance work order trigger. | Pending |
| **ISS-028** | **P1** | Email Retry Worker & Verified Sender (`server.ts`, `EmailNotificationsView.tsx`) | Trigger email while Resend API temporarily fails, or configure custom sender domain. | Failed emails enter durable retry queue with exponential backoff (`max_retries`), and domain verification queries real provider status. | Retries only happen manually via UI button; `/api/email/send` sends synchronously without server queue. | Add server-side `email_logs` retry/queue processor and idempotency key deduplication (`8.2`). | Pending |
| **ISS-029** | **P1** | Booking Reschedule & Rejection Workflows (`BookingsView.tsx`) | Reschedule an existing booking to new dates or formally reject a pending storefront request. | Reschedule checks collision, updates lock + price delta + history; rejection sets status `Rejected`, frees lock, and notifies customer. | Neither dedicated reschedule modal nor structured request-rejection reason flow exists. | Add `RescheduleModal` and `RejectBooking` flow with collision check, lock swap, and customer notification. | Pending |
| **ISS-030** | **P2** | Data Export, Retention & GPS Pruning (`SettingsView.tsx`, `server.ts`) | Company admin requests full company data export or GPS retention pruning runs. | Export bundles company JSON/CSV safely; scheduled/triggered pruning enforces retention windows for old GPS trails & expired inactive tenants. | Neither full-company export nor GPS location history retention control exists (`1.1`, `6.6`). | Add authorized company JSON/CSV export endpoint + retention policy configuration & cleanup routine. | Pending |
| **ISS-031** | **P1** | USSD Webhook -> Real Bookings (`server.ts`) | Receive Africa's Talking USSD completion callback on `/api/webhooks/ussd`. | Valid USSD booking request validates signature and creates a real `Pending Dispatch` booking in Firestore. | `/api/webhooks/ussd` returns USSD menu text only without persisting bookings. | Persist confirmed USSD requests into Firestore `bookings` & `dispatch_events` under verified company/branch code. | Pending |

---

## 5. Summary Counts (Workstream `01` Baseline)

| Section | Total Items | Working | Incomplete | Broken | Missing |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **1.1 Platform & Company Management** | 12 | 2 | 7 | 0 | 3 |
| **1.2 Fleet & Vehicle Management** | 16 | 5 | 7 | 2 | 2 |
| **1.3 Booking Management** | 17 | 2 | 10 | 4 | 1 |
| **1.4 Customers & Employees** | 13 | 4 | 6 | 1 | 2 |
| **1.5 Dispatch & Operations** | 15 | 10 | 5 | 0 | 0 |
| **1.6 Maintenance & Finances** | 15 | 4 | 6 | 2 | 3 |
| **1.7 Storefront & Customer Portal** | 15 | 4 | 5 | 6 | 0 |
| **1.8 Platform Administration** | 14 | 2 | 9 | 2 | 1 |
| **TOTAL** | **117** | **33 (28%)** | **55 (47%)** | **17 (15%)** | **12 (10%)** |

---

## 6. Next Stage Handoff: Workstream `02` Plan

Proceed strictly sequentially into **Workstream `02` (Module-by-Module Acceptance Criteria `2.1`–`2.10`)**:
1. **Batch A — Security & Auth Foundations (`2.1`, `2.2`):** Fix `ISS-001` (Storage rules), `ISS-002` (`firestore.rules` verification + deactivated user blocking), `ISS-025` (remove client credential hashes), `ISS-014` (company suspension lockout).
2. **Batch B — Fleet, Booking & Storefront Integrity (`2.3`, `2.4`, `2.8`):** Fix `ISS-003`, `ISS-004`, `ISS-009`, `ISS-010`, `ISS-011`, `ISS-012`, `ISS-013`, `ISS-015`, `ISS-017`, `ISS-021`, `ISS-026`, `ISS-029`.
3. **Batch C — Dispatch, Maintenance, Financials & Notifications (`2.5`, `2.6`, `2.7`, `2.9`, `2.10`):** Fix `ISS-005`, `ISS-016`, `ISS-018`, `ISS-019`, `ISS-020`, `ISS-022`, `ISS-023`, `ISS-027`, `ISS-028`, `ISS-031`.
4. Document concrete pass/fail test runs and outputs per module in Section `7` (to be appended during Workstream `02`).
