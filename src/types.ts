export type VehicleCategory = 'RAV4' | 'LandCruiser' | 'Coaster' | 'Safari Van' | 'Luxury Sedan';

export type VehicleStatus = 'Available' | 'Booked' | 'Maintenance' | 'Archived';

export type VehicleOwnershipType = 'Company Owned' | 'Partner / Leased' | 'Chauffeur Supplied';

export type DispatchServiceType =
  | 'Airport Pickup'
  | 'Chauffeur Transfer'
  | 'Self-Drive Rental'
  | 'Safari Expedition'
  | 'Corporate Contract';

export type DriverShiftStatus = 'On Shift' | 'Off Shift' | 'On Break';

export type LocationTrackingPolicy =
  | 'Disabled'
  | 'Shift Only'
  | 'Active Trip Only'
  | 'Dispatcher Override Allowed';

export interface Branch {
  id: string;
  company_id: string;
  name: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
  service_zones: string[];
  is_default?: boolean;
  created_at?: string;
}

export interface Vehicle {
  id: string;
  company_id?: string;
  branch_id?: string;
  category: VehicleCategory;
  model_name: string;
  plate_number: string;
  daily_rate_rwf: number;
  status: VehicleStatus;
  is_archived?: boolean;
  archived_at?: string;
  ownership_type?: VehicleOwnershipType;
  owner_entity_name?: string;
  partner_commission_pct?: number;
  transmission: 'Automatic' | 'Manual';
  fuel_type: 'Diesel' | 'Petrol';
  seating_capacity: number;
  current_odometer_km: number;
  location: string;
  lat?: number;
  lng?: number;
  location_updated_at?: string;
  location_source?: 'Driver GPS' | 'Vehicle Tracker' | 'Branch Check-in';
  speed_kmh?: number;
  permitted_services?: DispatchServiceType[];
  image_url?: string;
  gallery_urls?: string[]; // Additional / ordered car photos (max 6)
  description?: string; // Customer-facing description written by car owner
  features?: string[]; // Key highlights (4WD, AC, Wi-Fi, Pop-up Roof, etc.)
  year?: number;
  assigned_driver_id?: string;
  assigned_driver_name?: string;
  insurance_expiry?: string; // Yellow Card Rwanda expiry (YYYY-MM-DD)
  controle_technique_expiry?: string; // RNP Contrôle Technique (YYYY-MM-DD)
  last_service_date?: string;
  last_service_notes?: string;
  next_service_km?: number;
}

export type MaintenanceStatus = 'In Garage' | 'Scheduled' | 'Completed' | 'Awaiting Parts';

export type ServiceType =
  | 'Oil & Filter Change'
  | 'Brake System & Pads'
  | 'Tire Replacement (4x4)'
  | 'Safari Suspension Overhaul'
  | 'Contrôle Technique Prep'
  | 'Transmission & Gearbox'
  | 'AC & Electrical System'
  | 'General Inspection'
  | 'Emergency Repair';

export interface MaintenanceRecord {
  id: string;
  company_id?: string;
  vehicle_id: string;
  vehicle_plate: string;
  vehicle_model: string;
  service_type: ServiceType;
  garage_name: string;
  garage_phone?: string;
  garage_location: string;
  description: string;
  start_date: string;
  expected_completion_date: string;
  actual_completion_date?: string;
  odometer_at_service_km: number;
  next_service_due_km: number;
  cost_rwf: number;
  status: MaintenanceStatus;
  invoice_ref?: string;
  technician_name?: string;
  parts_replaced?: string[];
  created_at: string;
}

export type DriverLanguage = 'EN' | 'RW' | 'FR' | 'EN/RW';

export type DriverStatus = 'Available' | 'On Trip' | 'Off Duty' | 'On Leave' | 'Rest Day';

export interface Driver {
  id: string;
  company_id?: string;
  branch_id?: string;
  name: string;
  phone: string;
  email?: string;
  national_id?: string; // Rwanda National ID (Indangamuntu 16-digit)
  license_expiry?: string;
  experience_years?: number;
  emergency_phone?: string;
  language: DriverLanguage;
  status: DriverStatus;
  shift_status?: DriverShiftStatus;
  shift_started_at?: string;
  location_sharing_enabled?: boolean;
  lat?: number;
  lng?: number;
  location_updated_at?: string;
  qualified_categories?: VehicleCategory[];
  qualified_services?: DispatchServiceType[];
  license_number: string;
  trips_completed: number;
  rating: number;
  assigned_vehicle_id?: string;
  notes: string;
}

export type BookingStatus = 'Confirmed' | 'Pending Dispatch' | 'In Progress' | 'Completed' | 'Cancelled';

export type CanonicalDispatchStatus =
  | 'Unassigned'
  | 'Assigned'
  | 'Awaiting acceptance'
  | 'Accepted'
  | 'Rejected'
  | 'En route'
  | 'Arrived'
  | 'Passenger onboard'
  | 'In progress'
  | 'Completed'
  | 'Cancelled'
  | 'Failed';

export type LegacyDispatchStatus =
  | 'Not Sent'
  | 'Dispatched (SMS)'
  | 'Acknowledged by Driver'
  | 'Driver at Terminal'
  | 'Client Onboard';

export type DispatchStatus = CanonicalDispatchStatus | LegacyDispatchStatus;

export type PaymentStatus = 'Deposit Paid (MoMo)' | 'Fully Paid' | 'Pending Payment';

export type PaymentMethod =
  | 'MTN Mobile Money'
  | 'Airtel Money'
  | 'Bank Transfer'
  | 'Credit Card'
  | 'Cash on Delivery';

export type PaymentRecordStatus = 'Paid' | 'Partially Paid' | 'Pending' | 'Overdue' | 'Refunded';

export type PaymentRecordType = 'Payment' | 'Invoice' | 'Deposit' | 'Refund';

export interface PaymentRecord {
  id: string;
  company_id?: string;
  booking_id: string;
  record_type?: PaymentRecordType;
  invoice_number?: string;
  customer_name: string;
  customer_phone?: string;
  organization?: string;
  amount_rwf: number;
  expected_amount_rwf: number;
  deposit_status?: 'Held' | 'Released' | 'Forfeited';
  refund_amount_rwf?: number;
  refund_reason?: string;
  approved_by?: string;
  payment_method: PaymentMethod;
  momo_tx_id?: string;
  provider_ref?: string;
  ebm_receipt_number?: string;
  ebm_sdc_id?: string;
  ebm_rcpt_sign?: string;
  ebm_qr_data?: string;
  date: string;
  status: PaymentRecordStatus;
  notes?: string;
  created_at: string;
}

export interface Booking {
  id: string;
  booking_ref?: string;
  company_id?: string;
  branch_id?: string;
  client_name: string;
  client_email: string;
  client_phone: string;
  vehicle_id: string;
  driver_id: string;
  start_date: string; // YYYY-MM-DD
  end_date: string;   // YYYY-MM-DD
  total_rwf: number;
  deposit_rwf?: number;
  service_type?: DispatchServiceType;
  rental_mode?: 'Chauffeur Driven' | 'Self-Drive';
  driver_license_number?: string;
  driver_license_expiry?: string; // YYYY-MM-DD
  customer_id_number?: string;
  driver_license_photo_url?: string;
  driver_license_verified?: boolean;
  passenger_count?: number;
  pickup_location?: string;
  pickup_lat?: number;
  pickup_lng?: number;
  pickup_time?: string; // HH:mm
  flight_number?: string;
  flight_status?: 'On Time' | 'Delayed' | 'Landed' | 'Scheduled';
  flight_delay_minutes?: number;
  flight_origin?: string;
  destination: string;
  status: BookingStatus;
  dispatch_status: DispatchStatus;
  payment_status: PaymentStatus;
  payment_method: 'MTN Mobile Money' | 'Airtel Money' | 'Bank Transfer' | 'Credit Card';
  refund_status?: 'None' | 'Requested' | 'Approved' | 'Refunded';
  cancellation_reason?: string;
  notes?: string;
  source?: 'Storefront' | 'Phone Call' | 'WhatsApp' | 'Walk-in' | 'Corporate RFP';
  handover_pickup_id?: string;
  handover_return_id?: string;
  created_at: string;
}

export interface DispatchAssignment {
  id: string;
  company_id: string;
  booking_id: string;
  vehicle_id: string;
  driver_id: string;
  branch_id?: string;
  service_type: DispatchServiceType;
  status: CanonicalDispatchStatus;
  assigned_by: string;
  assigned_at: string;
  responded_at?: string;
  en_route_at?: string;
  arrived_at?: string;
  onboard_at?: string;
  started_at?: string;
  completed_at?: string;
  rejection_reason?: string;
  delay_minutes?: number;
  delay_reason?: string;
  incident_report?: string;
  trip_notes?: string;
  driver_can_view_customer_phone: boolean;
  eligibility_summary?: string;
  updated_at: string;
}

export interface DispatchEventRecord {
  id: string;
  company_id: string;
  assignment_id?: string;
  booking_id: string;
  vehicle_id?: string;
  driver_id?: string;
  event_type:
    | 'booking_queued'
    | 'assigned'
    | 'reassigned'
    | 'driver_accepted'
    | 'driver_rejected'
    | 'en_route'
    | 'arrived'
    | 'passenger_onboard'
    | 'in_progress'
    | 'completed'
    | 'cancelled'
    | 'failed'
    | 'delay_reported'
    | 'incident_reported'
    | 'trip_note_added';
  from_status?: CanonicalDispatchStatus;
  to_status: CanonicalDispatchStatus;
  actor_name: string;
  actor_role: UserRole | 'system';
  reason?: string;
  metadata?: string;
  created_at: string;
}

export interface DriverInAppNotification {
  id: string;
  company_id: string;
  driver_id: string;
  booking_id?: string;
  assignment_id?: string;
  title: string;
  message: string;
  type: 'assignment' | 'status_change' | 'delay' | 'shift' | 'system';
  is_read: boolean;
  created_at: string;
}

export type InspectionType = 'pickup' | 'return';
export type VehicleCleanliness = 'Clean' | 'Moderate' | 'Dirty' | 'Needs Cleaning' | 'Damaged';

export interface VehicleHandoverInspection {
  id: string;
  company_id?: string;
  booking_id: string;
  vehicle_id: string;
  vehicle_plate: string;
  vehicle_model: string;
  client_name: string;
  client_phone: string;
  inspection_type: InspectionType;
  odometer_km: number;
  fuel_level_eighths: number; // 1 to 8 (e.g., 8 = 100% full, 4 = 1/2)
  cleanliness: VehicleCleanliness;
  condition_checklist: {
    body_scratches_dents: boolean;
    windshield_windows: boolean;
    headlights_taillights: boolean;
    tires_wheels: boolean;
    spare_tire_jack: boolean;
    ac_climate_control: boolean;
    triangle_fire_extinguisher: boolean;
    interior_clean: boolean;
    documents_in_glovebox: boolean;
  };
  damage_notes?: string;
  inspector_name: string;
  client_signature_confirmed: boolean;
  additional_charges_rwf?: number;
  additional_charges_reason?: string;
  created_at: string;
}

export type ExpenseCategory =
  | 'Fuel & Gas'
  | 'Routine Service'
  | 'Repairs & Parts'
  | 'Insurance (Yellow Card)'
  | 'Contrôle Technique Prep'
  | 'Driver Per-Diem'
  | 'Parking & Airport Fees'
  | 'Vehicle Wash & Detail'
  | 'Office & Admin'
  | 'Taxes & Licenses'
  | 'Other';

export type ExpenseStatus = 'Pending' | 'Approved' | 'Paid' | 'Rejected';

export interface ExpenseRecord {
  id: string;
  company_id?: string;
  title: string;
  category: ExpenseCategory;
  amount_rwf: number;
  date: string;
  vehicle_id?: string;
  vehicle_plate?: string;
  booking_id?: string;
  supplier_name?: string;
  description?: string;
  status: ExpenseStatus;
  recorded_by: string;
  approved_by?: string;
  receipt_ref?: string;
  created_at: string;
}

export type TaskPriority = 'Low' | 'Normal' | 'High' | 'Urgent';
export type TaskStatus = 'Open' | 'In Progress' | 'Completed' | 'Cancelled';

export interface OperationalTask {
  id: string;
  company_id?: string;
  title: string;
  description?: string;
  assigned_to_name: string;
  assigned_to_role?: UserRole;
  due_date: string;
  priority: TaskPriority;
  status: TaskStatus;
  related_vehicle_id?: string;
  related_booking_id?: string;
  created_at: string;
}

export type CustomerCategory =
  | 'Individual'
  | 'Tourist / Expat'
  | 'Corporate'
  | 'NGO / Diplomatic'
  | 'Travel Agency';

export interface Customer {
  id: string;
  company_id?: string;
  name: string;
  phone: string;
  email: string;
  category: CustomerCategory;
  organization?: string;
  tin_number?: string;
  address?: string;
  credit_terms?: 'Immediate MoMo' | 'Net-15' | 'Net-30' | 'Pre-paid 50%';
  discount_rate_pct?: number;
  total_spent_rwf: number;
  total_bookings_count: number;
  outstanding_balance_rwf: number;
  notes?: string;
  created_at: string;
}

export interface ActivityLog {
  id: string;
  company_id?: string;
  timestamp: string;
  action: string;
  details: string;
  category: 'booking' | 'dispatch' | 'fleet' | 'driver' | 'handover' | 'expense';
}

export interface SubscriptionTier {
  id: 'starter' | 'growth' | 'enterprise';
  name: string;
  target_fleet_size: string;
  max_vehicles: number;
  monthly_fee_rwf: number;
  features: string[];
}

export type UserRole =
  | 'owner'
  | 'general_manager'
  | 'operations_manager'
  | 'finance_manager'
  | 'branch_manager'
  | 'manager'
  | 'dispatcher'
  | 'accountant'
  | 'fleet_manager'
  | 'mechanic'
  | 'driver'
  | 'receptionist'
  | 'superadmin';

export interface CompanyMembership {
  id: string;
  user_id?: string;
  user_email: string;
  company_id: string;
  company_name: string;
  role: Exclude<UserRole, 'superadmin'>;
  branch_id?: string;
  allowed_branch_ids?: string[];
  status: 'Active' | 'Invited' | 'Deactivated' | 'Suspended';
  created_at: string;
  updated_at?: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  company_id: string;
  branch_id?: string;
  allowed_branch_ids?: string[];
  avatar_url?: string;
  driver_id?: string;
  status?: 'Active' | 'Invited' | 'Deactivated' | 'Suspended';
  last_login?: string;
  sessions_revoked_at?: string;
  recovery_requested_at?: string;
  suspension_reason?: string;
  created_at?: string;
}

export interface StaffInvite {
  id: string;
  company_id: string;
  company_name?: string;
  name: string;
  email: string;
  phone?: string;
  role: Exclude<UserRole, 'superadmin'>;
  branch_id?: string;
  allowed_branch_ids?: string[];
  status: 'Pending' | 'Accepted' | 'Revoked';
  invited_by?: string;
  created_at: string;
  accepted_at?: string;
}

export interface VehicleLockSlot {
  start_date: string;
  end_date: string;
  status: string;
}

export interface VehicleLock {
  vehicle_id: string;
  company_id: string;
  slots: Record<string, VehicleLockSlot>;
  updated_at?: string;
}

export type RecipientGroup = 'Customer' | 'Employee' | 'Platform User';

export type NotificationChannel = 'Email' | 'In-App' | 'SMS' | 'WhatsApp';

export type NotificationEventKey =
  | 'booking.request_received'
  | 'booking.confirmed'
  | 'payment.confirmed'
  | 'booking.changed'
  | 'booking.cancelled'
  | 'trip.reminder'
  | 'dispatch.driver_en_route'
  | 'dispatch.driver_arrived'
  | 'trip.completed'
  | 'invoice.receipt'
  | 'support.response'
  | 'dispatch.assigned'
  | 'dispatch.accepted'
  | 'dispatch.rejected'
  | 'dispatch.changed'
  | 'fleet.maintenance_reminder'
  | 'approval.requested'
  | 'report.operational'
  | 'platform.company_registered'
  | 'platform.subscription_invoice'
  | 'platform.subscription_expiring'
  | 'platform.payment_notice'
  | 'platform.security_alert'
  | 'platform.announcement';

export interface CompanyEmailIdentityConfig {
  sender_display_name: string;
  reply_to_email: string;
  custom_domain?: string;
  domain_verification_status: 'Unverified' | 'Pending DNS' | 'Verified';
  verified_sender_address: string;
  brand_logo_url?: string;
  brand_color: string;
  email_footer_text?: string;
  monthly_email_limit: number;
  monthly_emails_sent: number;
}

export interface RecipientEmailPreference {
  email: string;
  opted_out_categories: RecipientGroup[];
  unsubscribed_events?: NotificationEventKey[];
  updated_at: string;
}

export interface CompanyEmailTemplate {
  id: string;
  company_id: string;
  event_key: NotificationEventKey;
  recipient_group: RecipientGroup;
  name: string;
  subject: string;
  body_html: string;
  body_text: string;
  variables: string[];
  is_active: boolean;
  updated_at: string;
}

export interface CompanyNotificationRule {
  id: string;
  company_id: string;
  event_key: NotificationEventKey;
  recipient_group: RecipientGroup;
  label: string;
  description: string;
  enabled: boolean;
  channels: NotificationChannel[];
  template_id?: string;
  updated_at: string;
}

export type EmailDeliveryStatus = 'Queued' | 'Sent' | 'Delivered' | 'Bounced' | 'Failed' | 'Opened';

export interface EmailDeliveryRecord {
  id: string;
  company_id: string;
  event_key: NotificationEventKey;
  recipient_group: RecipientGroup;
  recipient_name: string;
  recipient_email: string;
  sender_display: string;
  sender_address: string;
  reply_to_email: string;
  subject: string;
  body_preview: string;
  status: EmailDeliveryStatus;
  provider: 'ModokaLinka Gateway' | 'Resend API' | 'Custom Verified Domain';
  provider_message_id?: string;
  booking_id?: string;
  assignment_id?: string;
  retry_count: number;
  max_retries: number;
  next_retry_at?: string;
  error_message?: string;
  opened_at?: string;
  created_at: string;
  updated_at: string;
}

export type OwnerPrivacyModeLevel = 'strict' | 'balanced' | 'transparent';

export interface StorefrontReview {
  id: string;
  author_name: string;
  trip_label: string;
  rating: number;
  comment: string;
  verified_booking_id?: string;
  created_at: string;
}

export interface QuoteRequest {
  id: string;
  company_id: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  vehicle_id?: string;
  vehicle_label?: string;
  start_date: string;
  end_date: string;
  passengers?: number;
  message: string;
  status: 'New' | 'Quoted' | 'Converted' | 'Closed';
  created_at: string;
}

export interface CompanySettings {
  company_id?: string;
  turnaround_buffer_hours: number;
  maintenance_auto_lock: boolean;
  controle_technique_alert_days: number;
  max_driver_hours_per_day: number;
  sms_sender_id: string;
  sms_default_language: 'EN/RW' | 'EN' | 'RW' | 'FR';
  auto_flight_delay_alerts: boolean;
  customer_booking_sms: boolean;
  cancellation_refund_policy: 'Full Refund 24h' | '50% Retained' | 'Non-refundable within 48h';
  operating_model?: 'rental' | 'transport' | 'hybrid';
  auto_dispatch_services?: DispatchServiceType[];
  default_driver_assignment_channels?: NotificationChannel[];
  location_tracking_policy?: LocationTrackingPolicy;
  driver_can_view_customer_phone?: boolean;
  company_email_config?: CompanyEmailIdentityConfig;
  email_opt_outs?: RecipientEmailPreference[];
  storefront_tagline?: string;
  storefront_instant_booking?: boolean;
  storefront_deposit_percent?: number;
  storefront_whatsapp?: string;
  storefront_published_vehicles?: string[];
  storefront_reviews?: StorefrontReview[];
  owner_privacy_mode?: boolean;
  privacy_mode?: OwnerPrivacyModeLevel;
  private_owner_notes?: string;
  updated_at?: string;
}

export type SupportTicketStatus =
  | 'New'
  | 'Open'
  | 'In Progress'
  | 'Waiting for User'
  | 'Escalated'
  | 'Resolved'
  | 'Closed';

export interface SupportInternalNote {
  id: string;
  author: string;
  note: string;
  created_at: string;
}

export interface SupportTicket {
  id: string;
  ticket_ref: string;
  requester_type?: 'Company' | 'Storefront Customer';
  company_id?: string;
  company_name?: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  booking_ref?: string;
  issue_category: string;
  priority: 'Normal' | 'Urgent' | 'Emergency';
  message: string;
  status: SupportTicketStatus;
  assigned_admin_email?: string;
  escalated?: boolean;
  created_at: string;
  updated_at?: string;
  response?: string;
  internal_notes?: SupportInternalNote[];
}

export type CompanyStatus =
  | 'Pending'
  | 'Pending Verification'
  | 'Trial'
  | 'Active'
  | 'Grace Period'
  | 'Suspended'
  | 'Restricted'
  | 'Inactive'
  | 'Closed';

export interface Company {
  id: string;
  name: string;
  slug: string;
  business_type: 'Car Rental' | 'Tour Operator' | 'Airport Shuttle' | 'Corporate Transport';
  tin_number: string;
  phone: string;
  email: string;
  city: string;
  country: string;
  currency: string;
  tier_id: 'starter' | 'growth' | 'enterprise';
  status?: CompanyStatus;
  renewal_date?: string;
  trial_ends_at?: string;
  vehicle_count?: number;
  branches_count?: number;
  monthly_fee_rwf?: number;
  owner_name?: string;
  assigned_support_admin?: string;
  last_activity?: string;
  suspension_reason?: string;
  created_at: string;
}

// ============================================================================
// Superadmin Control Center Types (Release 1 & Release 2)
// ============================================================================

export type SuperAdminSubRole =
  | 'platform_owner'
  | 'platform_admin'
  | 'finance_admin'
  | 'support_admin'
  | 'technical_admin'
  | 'security_admin';

export type AdminPermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'approve'
  | 'suspend'
  | 'delete'
  | 'export'
  | 'configure';

export type SuperAdminModuleId =
  | 'overview'
  | 'companies'
  | 'users'
  | 'subscriptions'
  | 'plans'
  | 'saas_payments'
  | 'revenue'
  | 'bookings'
  | 'fleet'
  | 'support'
  | 'notifications'
  | 'analytics'
  | 'integrations'
  | 'health'
  | 'security'
  | 'audit'
  | 'content'
  | 'settings'
  | 'admins';

export interface PlatformAdmin {
  id: string;
  name: string;
  email: string;
  phone: string;
  sub_role: SuperAdminSubRole;
  status: 'Active' | 'Suspended';
  permissions: Partial<Record<SuperAdminModuleId, AdminPermissionAction[]>>;
  last_login?: string;
  sessions_revoked_at?: string;
  created_at: string;
}

export interface PlatformPlan {
  id: string;
  tier_key: 'trial' | 'starter' | 'growth' | 'enterprise';
  name: string;
  target_fleet_size: string;
  monthly_fee_rwf: number;
  annual_fee_rwf: number;
  billing_period: 'Monthly' | 'Annual';
  trial_days: number;
  max_vehicles: number;
  max_employees: number;
  max_branches: number;
  max_monthly_bookings: number;
  is_public: boolean;
  is_active: boolean;
  features: string[];
  updated_at: string;
}

export type CompanySubscriptionStatus =
  | 'Trial'
  | 'Active'
  | 'Past Due'
  | 'Suspended'
  | 'Cancelled'
  | 'Expired';

export interface CompanySubscription {
  id: string;
  company_id: string;
  company_name: string;
  plan_id: string;
  plan_name: string;
  status: CompanySubscriptionStatus;
  start_date: string;
  renewal_date: string;
  trial_end_date?: string;
  monthly_fee_rwf: number;
  auto_renew: boolean;
  last_adjustment_reason?: string;
  updated_at: string;
}

export type SaasPaymentStatus =
  | 'Pending'
  | 'Successful'
  | 'Failed'
  | 'Cancelled'
  | 'Refunded'
  | 'Partially Refunded';

export interface SaasPaymentRecord {
  id: string;
  transaction_ref: string;
  provider_ref: string;
  company_id: string;
  company_name: string;
  subscription_id: string;
  plan_name: string;
  amount_rwf: number;
  refunded_amount_rwf?: number;
  currency: 'RWF' | 'USD';
  method: 'MTN Mobile Money' | 'Airtel Money' | 'Bank Transfer' | 'Credit Card';
  provider: 'MTN Rwanda MoMo' | 'Airtel Money' | 'Bank of Kigali' | 'Flutterwave';
  status: SaasPaymentStatus;
  failure_reason?: string;
  reconciliation_notes?: string;
  reconciled_by?: string;
  refund_reason?: string;
  ebm_invoice_ref?: string;
  paid_at: string;
  created_at: string;
}

export interface PlatformAuditLog {
  id: string;
  actor_name: string;
  actor_email: string;
  actor_role: string;
  action: string;
  affected_entity_type:
    | 'Company'
    | 'User'
    | 'Subscription'
    | 'Plan'
    | 'SaasPayment'
    | 'Booking'
    | 'SupportTicket'
    | 'Notification'
    | 'Integration'
    | 'Security'
    | 'Content'
    | 'Settings'
    | 'PlatformAdmin';
  affected_entity_id: string;
  affected_entity_label: string;
  reason: string;
  before_value?: string;
  after_value?: string;
  correlation_id: string;
  timestamp: string;
}

export interface NotificationTemplate {
  id: string;
  name: string;
  channel: 'Email' | 'SMS' | 'WhatsApp' | 'In-App';
  event_trigger: string;
  subject?: string;
  body: string;
  variables: string[];
  is_active: boolean;
  updated_at: string;
}

export interface NotificationDeliveryLog {
  id: string;
  template_id: string;
  template_name: string;
  channel: 'Email' | 'SMS' | 'WhatsApp' | 'In-App';
  recipient: string;
  company_name?: string;
  provider: string;
  status: 'Queued' | 'Provider Accepted' | 'Delivered' | 'Failed';
  error_detail?: string;
  sent_at: string;
}

export interface PlatformIntegration {
  id: string;
  name: string;
  category: 'Payments' | 'Messaging' | 'Compliance' | 'Aviation' | 'Database';
  provider: string;
  status: 'Connected' | 'Degraded' | 'Disconnected';
  is_enabled: boolean;
  environment?: 'sandbox' | 'production';
  masked_key: string;
  endpoint_label: string;
  docs_url?: string;
  api_spec_summary?: string;
  webhook_path?: string;
  required_env_vars?: string[];
  config?: Record<string, string | number | boolean>;
  last_checked_at: string;
  latency_ms?: number;
  recent_errors: string[];
}

export interface ServerIntegrationEnvStatus {
  id: string;
  envConfigured: boolean;
  vars: { name: string; isSet: boolean }[];
}

export interface BackgroundJob {
  id: string;
  name: string;
  schedule: string;
  last_run_at: string;
  next_run_at: string;
  status: 'Completed' | 'Running' | 'Failed' | 'Queued';
  records_processed: number;
  error_message?: string;
}

export interface SystemErrorLog {
  id: string;
  service: string;
  severity: 'Warning' | 'Error' | 'Critical';
  message: string;
  correlation_id: string;
  resolved: boolean;
  timestamp: string;
}

export interface SecurityIncident {
  id: string;
  title: string;
  category:
    | 'Failed Login Spike'
    | 'Permission Violation'
    | 'Suspicious Access'
    | 'Account Recovery'
    | 'Session Anomaly';
  severity: 'Low' | 'Medium' | 'High' | 'Critical';
  target_email?: string;
  target_company?: string;
  source_ip?: string;
  details: string;
  status: 'Open' | 'Investigating' | 'Resolved';
  assigned_to?: string;
  resolution_notes?: string;
  created_at: string;
}

export interface PlatformContentItem {
  id: string;
  type:
    | 'Announcement'
    | 'Maintenance Banner'
    | 'FAQ'
    | 'Terms of Service'
    | 'Privacy Policy'
    | 'Subscription Policy';
  title: string;
  slug: string;
  body: string;
  version: string;
  status: 'Draft' | 'Published' | 'Scheduled' | 'Archived';
  effective_date: string;
  updated_by: string;
  updated_at: string;
}

export interface PlatformSettings {
  platform_name: string;
  support_email: string;
  support_phone: string;
  default_currency: 'RWF' | 'USD';
  timezone: string;
  require_company_approval: boolean;
  allow_public_self_registration: boolean;
  default_trial_days: number;
  grace_period_days: number;
  auto_suspend_after_grace_days: number;
  momo_merchant_code: string;
  rra_saas_tin: string;
  vat_rate_pct: number;
  maintenance_mode: boolean;
  maintenance_message: string;
  updated_at: string;
}

