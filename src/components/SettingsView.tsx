import React, { useState, useEffect } from 'react';
import { Trash2, ExternalLink, CheckCircle2, Mail, Clock, Lock, Building2, Plus, Download } from 'lucide-react';
import { ModalShell } from './ModalShell';
import {
  Branch,
  Booking,
  Company,
  CompanySettings,
  Customer,
  DispatchServiceType,
  Driver,
  ExpenseRecord,
  LocationTrackingPolicy,
  MaintenanceRecord,
  PaymentRecord,
  User,
  UserRole,
  SubscriptionTier,
  Vehicle,
  StaffInvite,
  OwnerPrivacyModeLevel,
} from '../types';
import { ColorTheme } from '../theme';
import { CATEGORY_DEFAULT_IMAGES, getVehicleImageUrl } from '../utils/vehicleImages';
import { useI18n } from '../utils/i18n';
import { getTodayIso } from '../utils/dates';
import { buildCompanyCsvExport } from '../utils/fleetImportExport';
import {
  canManagePrivacyMode,
  COMPANY_STAFF_ROLES,
  resolveOwnerPrivacyLevel,
  ROLE_LABELS,
} from '../utils/rbac';

interface SettingsViewProps {
  currentCompany: Company;
  settings: CompanySettings;
  users: User[];
  staffInvites?: StaffInvite[];
  branches?: Branch[];
  currentUser: User;
  tiers: SubscriptionTier[];
  currentTheme: ColorTheme;
  onUpdateCompanyProfile: (profile: Partial<Company>) => void;
  onUpdateCompanySettings: (settings: Partial<CompanySettings>) => void;
  onAddOrUpdateBranch?: (branch: Omit<Branch, 'company_id'>) => void;
  onInviteStaffMember: (staff: Omit<User, 'id'>) => void;
  onRevokeStaffInvite?: (inviteId: string) => void;
  onUpdateStaffRole: (userId: string, role: UserRole) => void;
  onUpdateStaffBranch?: (userId: string, branchId: string) => void;
  onUpdateStaffStatus: (userId: string, status: 'Active' | 'Invited' | 'Deactivated') => void;
  onDeleteStaffMember: (userId: string) => void;
  onSelectTier?: (tierId: 'starter' | 'growth' | 'enterprise') => void;
  vehicles?: Vehicle[];
  bookings?: Booking[];
  drivers?: Driver[];
  customers?: Customer[];
  payments?: PaymentRecord[];
  expenses?: ExpenseRecord[];
  maintenance?: MaintenanceRecord[];
  onOpenStorefront?: () => void;
  onOpenEmailEngine?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  currentCompany,
  settings,
  users,
  staffInvites = [],
  branches = [],
  currentUser,
  tiers,
  vehicles = [],
  bookings = [],
  drivers = [],
  customers = [],
  payments = [],
  expenses = [],
  maintenance = [],
  onOpenStorefront,
  onOpenEmailEngine,
  onUpdateCompanyProfile,
  onUpdateCompanySettings,
  onAddOrUpdateBranch,
  onInviteStaffMember,
  onRevokeStaffInvite,
  onUpdateStaffRole,
  onUpdateStaffBranch,
  onUpdateStaffStatus,
  onDeleteStaffMember,
  onSelectTier,
}) => {
  const { formatMoney, tr } = useI18n();
  const [activeTab, setActiveTab] = useState<
    'profile' | 'operations' | 'storefront' | 'sms' | 'employees' | 'subscription'
  >('profile');
  const [showSavedToast, setShowSavedToast] = useState(false);

  // Profile Form State
  const [companyName, setCompanyName] = useState(currentCompany.name);
  const [tinNumber, setTinNumber] = useState(currentCompany.tin_number);
  const [businessType, setBusinessType] = useState(currentCompany.business_type);
  const [phone, setPhone] = useState(currentCompany.phone);
  const [email, setEmail] = useState(currentCompany.email);
  const [city, setCity] = useState(currentCompany.city);

  // Rules Form State
  const [turnaroundHours, setTurnaroundHours] = useState(settings.turnaround_buffer_hours);
  const [maintenanceAutoLock, setMaintenanceAutoLock] = useState(settings.maintenance_auto_lock);
  const [ctAlertDays, setCtAlertDays] = useState(settings.controle_technique_alert_days);
  const [maxDriverHours, setMaxDriverHours] = useState(settings.max_driver_hours_per_day);
  const [privacyMode, setPrivacyMode] = useState<OwnerPrivacyModeLevel>(() =>
    resolveOwnerPrivacyLevel(settings.privacy_mode, settings.owner_privacy_mode)
  );
  const [privateOwnerNotes, setPrivateOwnerNotes] = useState(settings.private_owner_notes || '');
  const [operatingModel, setOperatingModel] = useState<'rental' | 'transport' | 'hybrid'>(
    settings.operating_model || 'hybrid'
  );
  const [autoDispatchServices, setAutoDispatchServices] = useState<DispatchServiceType[]>(
    settings.auto_dispatch_services || ['Airport Pickup', 'Chauffeur Transfer', 'Safari Expedition']
  );
  const [locationTrackingPolicy, setLocationTrackingPolicy] = useState<LocationTrackingPolicy>(
    settings.location_tracking_policy || 'Shift Only'
  );
  const [driverViewPhone, setDriverViewPhone] = useState<boolean>(
    settings.driver_can_view_customer_phone ?? true
  );
  const [newBranchName, setNewBranchName] = useState('');
  const [newBranchCity, setNewBranchCity] = useState('Kigali');
  const [newBranchAddress, setNewBranchAddress] = useState('');
  const [newBranchZones, setNewBranchZones] = useState('Kigali, Airport');
  const canEditPrivacy = canManagePrivacyMode(currentUser.role);

  // Booking Website State
  const [storefrontTagline, setStorefrontTagline] = useState(
    settings.storefront_tagline || 'Clean 4x4 cars, friendly drivers, and airport pickups across Rwanda'
  );
  const [storefrontInstantBooking, setStorefrontInstantBooking] = useState(
    settings.storefront_instant_booking ?? true
  );
  const [storefrontDepositPercent, setStorefrontDepositPercent] = useState(
    settings.storefront_deposit_percent || 30
  );
  const [storefrontWhatsapp, setStorefrontWhatsapp] = useState(
    settings.storefront_whatsapp || '+250 788 312 000'
  );
  const [storefrontPublishedVehicles, setStorefrontPublishedVehicles] = useState<string[]>(
    settings.storefront_published_vehicles || []
  );

  // Text Alerts State
  const [senderId, setSenderId] = useState(settings.sms_sender_id);
  const [defaultLanguage, setDefaultLanguage] = useState(settings.sms_default_language);
  const [autoFlightAlerts, setAutoFlightAlerts] = useState(settings.auto_flight_delay_alerts);
  const [customerBookingSms, setCustomerBookingSms] = useState(settings.customer_booking_sms);

  // Add Staff Modal State
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [invitePhone, setInvitePhone] = useState('+250 788 ');
  const [inviteRole, setInviteRole] = useState<UserRole>('dispatcher');
  const [inviteBranchId, setInviteBranchId] = useState('');

  useEffect(() => {
    setCompanyName(currentCompany.name);
    setTinNumber(currentCompany.tin_number);
    setBusinessType(currentCompany.business_type);
    setPhone(currentCompany.phone);
    setEmail(currentCompany.email);
    setCity(currentCompany.city);
  }, [
    currentCompany.id,
    currentCompany.name,
    currentCompany.tin_number,
    currentCompany.business_type,
    currentCompany.phone,
    currentCompany.email,
    currentCompany.city,
  ]);

  useEffect(() => {
    setTurnaroundHours(settings.turnaround_buffer_hours);
    setMaintenanceAutoLock(settings.maintenance_auto_lock);
    setCtAlertDays(settings.controle_technique_alert_days);
    setMaxDriverHours(settings.max_driver_hours_per_day);
    setPrivacyMode(resolveOwnerPrivacyLevel(settings.privacy_mode, settings.owner_privacy_mode));
    setPrivateOwnerNotes(settings.private_owner_notes || '');
    setOperatingModel(settings.operating_model || 'hybrid');
    setAutoDispatchServices(
      settings.auto_dispatch_services || ['Airport Pickup', 'Chauffeur Transfer', 'Safari Expedition']
    );
    setLocationTrackingPolicy(settings.location_tracking_policy || 'Shift Only');
    setDriverViewPhone(settings.driver_can_view_customer_phone ?? true);
    setStorefrontTagline(
      settings.storefront_tagline || 'Clean 4x4 cars, friendly drivers, and airport pickups across Rwanda'
    );
    setStorefrontInstantBooking(settings.storefront_instant_booking ?? true);
    setStorefrontDepositPercent(settings.storefront_deposit_percent || 30);
    setStorefrontWhatsapp(settings.storefront_whatsapp || '+250 788 312 000');
    setStorefrontPublishedVehicles(settings.storefront_published_vehicles || []);
    setSenderId(settings.sms_sender_id);
    setDefaultLanguage(settings.sms_default_language);
    setAutoFlightAlerts(settings.auto_flight_delay_alerts);
    setCustomerBookingSms(settings.customer_booking_sms);
  }, [settings]);

  const pendingInvites = staffInvites.filter((inv) => inv.status === 'Pending');

  const triggerSavedToast = () => {
    setShowSavedToast(true);
    setTimeout(() => setShowSavedToast(false), 3000);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateCompanyProfile({
      name: companyName,
      tin_number: tinNumber,
      business_type: businessType,
      phone,
      email,
      city,
    });
    triggerSavedToast();
  };

  const handleSaveOperations = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateCompanySettings({
      turnaround_buffer_hours: Number(turnaroundHours),
      maintenance_auto_lock: maintenanceAutoLock,
      controle_technique_alert_days: Number(ctAlertDays),
      max_driver_hours_per_day: Number(maxDriverHours),
      operating_model: operatingModel,
      auto_dispatch_services: autoDispatchServices,
      location_tracking_policy: locationTrackingPolicy,
      driver_can_view_customer_phone: driverViewPhone,
      ...(canEditPrivacy
        ? {
            privacy_mode: privacyMode,
            owner_privacy_mode: privacyMode !== 'transparent',
            private_owner_notes: privateOwnerNotes,
          }
        : {}),
    });
    triggerSavedToast();
  };

  const handleSaveStorefront = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateCompanySettings({
      storefront_tagline: storefrontTagline,
      storefront_instant_booking: storefrontInstantBooking,
      storefront_deposit_percent: Number(storefrontDepositPercent),
      storefront_whatsapp: storefrontWhatsapp,
      storefront_published_vehicles: storefrontPublishedVehicles,
    });
    triggerSavedToast();
  };

  const handleSaveSms = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateCompanySettings({
      sms_sender_id: senderId,
      sms_default_language: defaultLanguage,
      auto_flight_delay_alerts: autoFlightAlerts,
      customer_booking_sms: customerBookingSms,
    });
    triggerSavedToast();
  };

  const handleInviteStaffSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteName.trim() || !inviteEmail.trim()) return;

    onInviteStaffMember({
      name: inviteName.trim(),
      email: inviteEmail.trim(),
      phone: invitePhone.trim(),
      role: inviteRole,
      company_id: currentCompany.id,
      branch_id: inviteBranchId || undefined,
      allowed_branch_ids: inviteBranchId ? [inviteBranchId] : undefined,
      status: 'Active',
    });

    setIsInviteModalOpen(false);
    setInviteName('');
    setInviteEmail('');
    setInviteBranchId('');
    triggerSavedToast();
  };

  const currentTierObj = tiers.find((t) => t.id === currentCompany.tier_id) || tiers[1];

  const tabs = [
    { id: 'profile', label: 'Company info' },
    { id: 'operations', label: 'Booking rules' },
    { id: 'storefront', label: 'Booking website' },
    { id: 'sms', label: 'SMS alerts' },
    { id: 'employees', label: `Your team (${users.length + pendingInvites.length})` },
    { id: 'subscription', label: 'Your plan' },
  ] as const;

  return (
    <div className="space-y-6">
      {showSavedToast && (
        <div className="fixed top-4 right-4 z-50 flex items-center gap-2 bg-emerald-600 text-white px-4 py-2.5 rounded-lg text-sm font-medium kf-modal">
          <CheckCircle2 className="w-4 h-4" />
          <span>{tr('Saved!')}</span>
        </div>
      )}

      {/* Page Title Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="kf-page-title text-[32px] sm:text-[40px] text-[#111B21] dark:text-white">
            {tr('Settings')}
          </h1>
          <p className="text-[15px] text-slate-600 dark:text-slate-400 mt-1">
            {currentCompany.name} · Workspace preferences, website controls, and team access
          </p>
        </div>
      </div>

      {/* Settings Layout Card */}
      <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl overflow-hidden kf-card">
        <div className="grid grid-cols-1 md:grid-cols-[220px_1fr]">
          <nav
            aria-label="Settings sections"
            className="border-b md:border-b-0 md:border-r border-slate-200/80 dark:border-slate-700/75 p-3 flex md:flex-col gap-1 overflow-x-auto bg-slate-50/70 dark:bg-[#151e30]"
          >
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`text-left px-3.5 py-2.5 rounded-xl text-sm whitespace-nowrap transition-colors cursor-pointer ${
                    isActive
                      ? 'font-semibold bg-white dark:bg-[#1a2438] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/50'
                  }`}
                >
                  {tr(tab.label)}
                </button>
              );
            })}
          </nav>

          {/* 1. Company Info */}
          {activeTab === 'profile' && (
            <form onSubmit={handleSaveProfile} className="flex flex-col justify-between min-w-0">
              <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2 pb-3 border-b border-slate-200 dark:border-slate-700/75">
                  <h5 className="text-base font-semibold text-slate-900 dark:text-white">
                    {tr('Company details')}
                  </h5>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {tr('Company name')}
                  </label>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700/75 text-slate-900 dark:text-white rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {tr('Tax number (TIN)')}
                  </label>
                  <input
                    type="text"
                    value={tinNumber}
                    onChange={(e) => setTinNumber(e.target.value)}
                    placeholder="9-digit TIN"
                    className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700/75 text-slate-900 dark:text-white rounded-xl px-3.5 py-2.5 text-sm font-mono outline-none focus:border-emerald-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {tr('Type of business')}
                  </label>
                  <select
                    value={businessType}
                    onChange={(e) => setBusinessType(e.target.value as any)}
                    className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700/75 text-slate-900 dark:text-white rounded-xl px-3.5 py-2.5 text-sm outline-none"
                  >
                    <option value="Car Rental">Car rental</option>
                    <option value="Tour Operator">Tour company</option>
                    <option value="Airport Shuttle">Airport pickup</option>
                    <option value="Corporate Transport">Office & staff rides</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {tr('Main city')}
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700/75 text-slate-900 dark:text-white rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {tr('Phone number (MTN MoMo)')}
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700/75 text-slate-900 dark:text-white rounded-xl px-3.5 py-2.5 text-sm font-mono outline-none focus:border-emerald-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {tr('Business email')}
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700/75 text-slate-900 dark:text-white rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                    required
                  />
                </div>
              </div>

              <div className="flex flex-wrap justify-between items-center gap-3 px-6 py-3.5 border-t border-slate-200 dark:border-slate-700/75 bg-slate-50/70 dark:bg-[#151e30]">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {tr('Shown on guest receipts, contracts and your booking website.')}
                </span>
                <button
                  type="submit"
                  className="accent-bg px-4 py-2.5 rounded-xl text-sm font-semibold hover:opacity-95 shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {tr('Save changes')}
                </button>
              </div>

              {['owner', 'general_manager', 'manager', 'accountant', 'superadmin'].includes(currentUser.role) && (
                <div className="px-6 py-5 border-t border-slate-200 dark:border-slate-700/75 space-y-3">
                  <div>
                    <h6 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {tr('Company Data Export & Backup')}
                    </h6>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {tr('Download your entire tenant archive (JSON) or individual CSV tables for external accounting.')}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const payload = {
                          exported_at: new Date().toISOString(),
                          company: currentCompany,
                          vehicles,
                          drivers,
                          bookings,
                          customers,
                          payments,
                          expenses,
                          maintenance,
                        };
                        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `${(currentCompany.slug || currentCompany.id || 'modokalinka')}-backup-${getTodayIso()}.json`;
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg accent-bg text-xs font-semibold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Full JSON Backup
                    </button>

                    {(
                      [
                        {
                          label: `Vehicles CSV (${vehicles.length})`,
                          filename: 'vehicles',
                          rows: vehicles as unknown as Record<string, unknown>[],
                          cols: [
                            { key: 'plate_number', header: 'Plate' },
                            { key: 'model_name', header: 'Model' },
                            { key: 'category', header: 'Category' },
                            { key: 'daily_rate_rwf', header: 'Daily Rate (RWF)' },
                            { key: 'status', header: 'Status' },
                            { key: 'location', header: 'Branch' },
                          ],
                        },
                        {
                          label: `Bookings CSV (${bookings.length})`,
                          filename: 'bookings',
                          rows: bookings as unknown as Record<string, unknown>[],
                          cols: [
                            { key: 'id', header: 'Booking ID' },
                            { key: 'client_name', header: 'Customer' },
                            { key: 'client_phone', header: 'Phone' },
                            { key: 'start_date', header: 'Start Date' },
                            { key: 'end_date', header: 'End Date' },
                            { key: 'total_rwf', header: 'Total (RWF)' },
                            { key: 'status', header: 'Status' },
                            { key: 'dispatch_status', header: 'Dispatch' },
                            { key: 'payment_status', header: 'Payment' },
                          ],
                        },
                        {
                          label: `Payments CSV (${payments.length})`,
                          filename: 'payments',
                          rows: payments as unknown as Record<string, unknown>[],
                          cols: [
                            { key: 'id', header: 'Payment ID' },
                            { key: 'booking_id', header: 'Booking ID' },
                            { key: 'customer_name', header: 'Customer' },
                            { key: 'payment_method', header: 'Method' },
                            { key: 'amount_rwf', header: 'Amount (RWF)' },
                            { key: 'expected_amount_rwf', header: 'Expected (RWF)' },
                            { key: 'status', header: 'Status' },
                            { key: 'date', header: 'Date' },
                          ],
                        },
                        {
                          label: `Expenses CSV (${expenses.length})`,
                          filename: 'expenses',
                          rows: expenses as unknown as Record<string, unknown>[],
                          cols: [
                            { key: 'id', header: 'Expense ID' },
                            { key: 'title', header: 'Title' },
                            { key: 'category', header: 'Category' },
                            { key: 'vehicle_plate', header: 'Plate' },
                            { key: 'amount_rwf', header: 'Amount (RWF)' },
                            { key: 'status', header: 'Status' },
                            { key: 'date', header: 'Date' },
                          ],
                        },
                      ] as const
                    ).map((exp) => (
                      <button
                        key={exp.filename}
                        type="button"
                        onClick={() => {
                          const csv = buildCompanyCsvExport(exp.rows, [...exp.cols]);
                          const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `${(currentCompany.slug || 'company')}-${exp.filename}-${getTodayIso()}.csv`;
                          document.body.appendChild(a);
                          a.click();
                          document.body.removeChild(a);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1a2438] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {exp.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </form>
          )}

          {/* 2. Booking Rules */}
          {activeTab === 'operations' && (
            <form onSubmit={handleSaveOperations} className="flex flex-col justify-between min-w-0">
              <div className="p-6 space-y-4">
                <div className="pb-3 border-b border-slate-200 dark:border-slate-700/75">
                  <h5 className="text-base font-semibold text-slate-900 dark:text-white">
                    {tr('Car & driver rules')}
                  </h5>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-700/50 text-sm">
                  <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="font-medium text-slate-900 dark:text-white">
                        {tr('Wash & check time between trips')}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {tr('Extra hours needed to wash and check a car before the next guest picks it up.')}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="number"
                        min="0"
                        max="24"
                        value={turnaroundHours}
                        onChange={(e) => setTurnaroundHours(Number(e.target.value))}
                        className="w-20 bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700/75 text-slate-900 dark:text-white font-mono text-center rounded-xl px-2 py-1.5 outline-none"
                      />
                      <span className="text-slate-500 dark:text-slate-400 text-xs">{tr('hours')}</span>
                    </div>
                  </div>

                  <div className="py-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-medium text-slate-900 dark:text-white">
                        {tr('Block cars in garage')}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {tr('Stop new bookings on any car currently being fixed in a garage.')}
                      </div>
                    </div>
                    <label className="inline-flex items-center gap-2 cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={maintenanceAutoLock}
                        onChange={(e) => setMaintenanceAutoLock(e.target.checked)}
                        className="w-4 h-4 accent-emerald-600 rounded"
                      />
                      <span className="text-sm font-medium text-slate-900 dark:text-white">
                        {maintenanceAutoLock ? tr('On') : tr('Off')}
                      </span>
                    </label>
                  </div>

                  <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="font-medium text-slate-900 dark:text-white">
                        {tr('Car inspection reminder')}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {tr("Warn your team before a car's police safety check expires.")}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="number"
                        min="3"
                        max="60"
                        value={ctAlertDays}
                        onChange={(e) => setCtAlertDays(Number(e.target.value))}
                        className="w-20 bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700/75 text-slate-900 dark:text-white font-mono text-center rounded-xl px-2 py-1.5 outline-none"
                      />
                      <span className="text-slate-500 dark:text-slate-400 text-xs">{tr('days before')}</span>
                    </div>
                  </div>

                  <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="font-medium text-slate-900 dark:text-white">
                        {tr('Max driver hours per day')}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {tr('Keep trips safe by setting how many hours a driver can work in one day.')}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="number"
                        min="4"
                        max="16"
                        value={maxDriverHours}
                        onChange={(e) => setMaxDriverHours(Number(e.target.value))}
                        className="w-20 bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700/75 text-slate-900 dark:text-white font-mono text-center rounded-xl px-2 py-1.5 outline-none"
                      />
                      <span className="text-slate-500 dark:text-slate-400 text-xs">{tr('hours / day')}</span>
                    </div>
                  </div>

                  <div className="py-3.5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <div className="font-medium text-slate-900 dark:text-white flex items-center gap-2">
                          <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                          <span>{tr('Owner Privacy Mode (Financial Shield)')}</span>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 max-w-xl">
                          {tr('Control whether company profit, revenue, operating costs, salaries, and private owner notes are masked from staff roles.')}
                        </div>
                      </div>
                      {canEditPrivacy ? (
                        <select
                          value={privacyMode}
                          onChange={(e) => setPrivacyMode(e.target.value as OwnerPrivacyModeLevel)}
                          className="bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700/75 text-slate-900 dark:text-white rounded-xl px-3 py-2 text-xs font-semibold outline-none shrink-0"
                        >
                          <option value="strict">Strict (Hide all financials, expenses & staff perf from non-owners)</option>
                          <option value="balanced">Balanced (Allow Finance Manager & GM; mask from field staff)</option>
                          <option value="transparent">Transparent (Show role-permitted financial reports)</option>
                        </select>
                      ) : (
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 shrink-0 capitalize">
                          {privacyMode} ({tr('Owner Only')})
                        </span>
                      )}
                    </div>

                    {canEditPrivacy && (
                      <div className="pt-1">
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                          {tr('Private Owner Notes (Hidden from all staff roles)')}
                        </label>
                        <textarea
                          rows={2}
                          value={privateOwnerNotes}
                          onChange={(e) => setPrivateOwnerNotes(e.target.value)}
                          placeholder="Private partner commissions, tax reminders, or executive notes..."
                          className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700/75 text-slate-900 dark:text-white rounded-xl px-3.5 py-2 text-xs outline-none focus:border-emerald-500"
                        />
                      </div>
                    )}
                  </div>

                  {/* Dispatch Operating Model & Policy Governance */}
                  <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="font-medium text-slate-900 dark:text-white">
                        Company Operating Model
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Supports Car Rental, Chauffeur Transport, or Hybrid operations.
                      </div>
                    </div>
                    <select
                      value={operatingModel}
                      onChange={(e) => setOperatingModel(e.target.value as 'rental' | 'transport' | 'hybrid')}
                      className="bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700/75 text-slate-900 dark:text-white rounded-xl px-3 py-2 text-xs font-semibold outline-none"
                    >
                      <option value="hybrid">Hybrid (Rental + Chauffeur Dispatch)</option>
                      <option value="transport">Chauffeur / Airport Transport</option>
                      <option value="rental">Self-Drive Car Rental</option>
                    </select>
                  </div>

                  <div className="py-3.5 space-y-2">
                    <div>
                      <div className="font-medium text-slate-900 dark:text-white">
                        Services Automatically Routed to Dispatch Queue
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Selected service types appear immediately in the Dispatch Control Center awaiting driver/vehicle assignment.
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {(
                        [
                          'Airport Pickup',
                          'Chauffeur Transfer',
                          'Safari Expedition',
                          'Corporate Contract',
                          'Self-Drive Rental',
                        ] as DispatchServiceType[]
                      ).map((svc) => {
                        const checked = autoDispatchServices.includes(svc);
                        return (
                          <label
                            key={svc}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#151e30] text-xs cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setAutoDispatchServices((prev) =>
                                  prev.includes(svc) ? prev.filter((x) => x !== svc) : [...prev, svc]
                                )
                              }
                              className="accent-emerald-600"
                            />
                            <span className="font-medium text-slate-800 dark:text-slate-200">{svc}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="font-medium text-slate-900 dark:text-white">
                        Driver GPS Location Tracking Policy
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Transparently displayed in the Driver Portal when sharing is active.
                      </div>
                    </div>
                    <select
                      value={locationTrackingPolicy}
                      onChange={(e) => setLocationTrackingPolicy(e.target.value as LocationTrackingPolicy)}
                      className="bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700/75 text-slate-900 dark:text-white rounded-xl px-3 py-2 text-xs font-semibold outline-none"
                    >
                      <option value="Shift Only">Shift Only (Recommended)</option>
                      <option value="Active Trip Only">Active Trip Only</option>
                      <option value="Dispatcher Override Allowed">Dispatcher Override Allowed</option>
                      <option value="Disabled">Disabled (No Driver GPS)</option>
                    </select>
                  </div>

                  <div className="py-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-medium text-slate-900 dark:text-white">
                        Show Customer Phone Number to Assigned Driver
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        When off, guest phone numbers remain masked in Driver Portal.
                      </div>
                    </div>
                    <label className="inline-flex items-center gap-2 cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={driverViewPhone}
                        onChange={(e) => setDriverViewPhone(e.target.checked)}
                        className="w-4 h-4 accent-emerald-600 rounded"
                      />
                      <span className="text-sm font-medium text-slate-900 dark:text-white">
                        {driverViewPhone ? tr('On') : tr('Off')}
                      </span>
                    </label>
                  </div>
                </div>

                {/* Company Branches & Operating Zones */}
                {onAddOrUpdateBranch && (
                  <div className="pt-4 border-t border-slate-200 dark:border-slate-700/75 space-y-3">
                    <div className="flex items-center gap-2">
                      <Building2 className="w-4 h-4 accent-text" />
                      <h5 className="text-sm font-bold text-slate-900 dark:text-white">
                        Branches & Operating Zones ({branches.length})
                      </h5>
                    </div>

                    {branches.length > 0 && (
                      <div className="divide-y divide-slate-100 dark:divide-slate-700/50 border border-slate-200/80 dark:border-slate-700/75 rounded-xl bg-slate-50/70 dark:bg-[#151e30]">
                        {branches.map((br) => (
                          <div key={br.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                            <div>
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {br.name} · {br.city}
                              </div>
                              <div className="text-slate-500 dark:text-slate-400">
                                {br.address} · Zones: {br.service_zones.join(', ')}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
                      <input
                        type="text"
                        value={newBranchName}
                        onChange={(e) => setNewBranchName(e.target.value)}
                        placeholder="Branch name (e.g. Kigali Airport Desk)"
                        className="bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white outline-none"
                      />
                      <input
                        type="text"
                        value={newBranchCity}
                        onChange={(e) => setNewBranchCity(e.target.value)}
                        placeholder="City"
                        className="bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white outline-none"
                      />
                      <input
                        type="text"
                        value={newBranchAddress}
                        onChange={(e) => setNewBranchAddress(e.target.value)}
                        placeholder="Address / Sector"
                        className="bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white outline-none"
                      />
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newBranchZones}
                          onChange={(e) => setNewBranchZones(e.target.value)}
                          placeholder="Zones comma-separated"
                          className="flex-1 min-w-0 bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white outline-none"
                        />
                        <button
                          type="button"
                          disabled={!newBranchName.trim()}
                          onClick={() => {
                            onAddOrUpdateBranch({
                              id: `br-${Date.now()}`,
                              name: newBranchName.trim(),
                              city: newBranchCity.trim() || 'Kigali',
                              address: newBranchAddress.trim() || 'Kigali, Rwanda',
                              lat: -1.9536,
                              lng: 30.0606,
                              service_zones: newBranchZones
                                .split(',')
                                .map((z) => z.trim())
                                .filter(Boolean),
                            });
                            setNewBranchName('');
                            setNewBranchAddress('');
                            triggerSavedToast();
                          }}
                          className="px-3 py-2 rounded-xl accent-bg font-semibold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap justify-between items-center gap-3 px-6 py-3.5 border-t border-slate-200 dark:border-slate-700/75 bg-slate-50/70 dark:bg-[#151e30]">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {tr('Keep your cars clean between trips and keep drivers safe.')}
                </span>
                <button
                  type="submit"
                  className="accent-bg px-4 py-2.5 rounded-xl text-sm font-semibold hover:opacity-95 shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {tr('Save rules')}
                </button>
              </div>
            </form>
          )}

          {/* 3. Booking Website */}
          {activeTab === 'storefront' && (
            <form onSubmit={handleSaveStorefront} className="flex flex-col justify-between min-w-0">
              <div className="p-6 space-y-5 text-sm">
                <div className="pb-3 border-b border-slate-200 dark:border-slate-700/75 flex flex-wrap items-center justify-between gap-2">
                  <h5 className="text-base font-semibold text-slate-900 dark:text-white">
                    {tr('Your booking website')}
                  </h5>
                  {onOpenStorefront && (
                    <button
                      type="button"
                      onClick={onOpenStorefront}
                      className="accent-text font-medium text-sm inline-flex items-center gap-1 hover:underline"
                    >
                      <span>{tr('Open website')}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="p-4 bg-slate-50/90 dark:bg-[#151e30] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-xs text-slate-500 dark:text-slate-400 block">
                      {tr('Your website link')}:
                    </span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-white break-all mt-0.5 block">
                      https://modokalinka.rw/booking/{currentCompany.slug}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const companyKey = currentCompany?.slug || currentCompany?.id || '';
                      const companyQuery = companyKey ? `&company=${encodeURIComponent(companyKey)}` : '';
                      const url = `${window.location.origin}${window.location.pathname}?tab=storefront${companyQuery}`;
                      navigator.clipboard?.writeText(url);
                      triggerSavedToast();
                    }}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700/75 bg-white dark:bg-[#1a2438] text-slate-700 dark:text-slate-200 font-semibold text-xs hover:bg-slate-50 dark:hover:bg-slate-800/70 self-start sm:self-auto shrink-0 cursor-pointer"
                  >
                    {tr('Copy link')}
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      {tr('Welcome message on top of website')}
                    </label>
                    <textarea
                      rows={2}
                      value={storefrontTagline}
                      onChange={(e) => setStorefrontTagline(e.target.value)}
                      className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700/75 text-slate-900 dark:text-white rounded-xl px-3.5 py-2.5 outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      {tr('WhatsApp number for guests')}
                    </label>
                    <input
                      type="text"
                      value={storefrontWhatsapp}
                      onChange={(e) => setStorefrontWhatsapp(e.target.value)}
                      placeholder="+250 788 312 000"
                      className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700/75 text-slate-900 dark:text-white font-mono rounded-xl px-3.5 py-2.5 outline-none focus:border-emerald-500"
                    />
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {tr('Guests can tap this number to chat with you on WhatsApp.')}
                    </p>
                  </div>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-700/50 border-t border-b border-slate-100 dark:border-slate-700/75">
                  <div className="py-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-medium text-slate-900 dark:text-white">
                        {tr('Confirm bookings right away')}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {tr('If on, bookings are confirmed as soon as the guest pays the deposit.')}
                      </div>
                    </div>
                    <label className="inline-flex items-center gap-2 cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={storefrontInstantBooking}
                        onChange={(e) => setStorefrontInstantBooking(e.target.checked)}
                        className="w-4 h-4 accent-emerald-600 rounded"
                      />
                      <span className="font-medium text-slate-900 dark:text-white">
                        {storefrontInstantBooking ? tr('On') : tr('Off')}
                      </span>
                    </label>
                  </div>

                  <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="font-medium text-slate-900 dark:text-white">
                        {tr('Booking deposit (%)')}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {tr('Part of the total price a guest pays upfront to hold the car.')}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="number"
                        min="10"
                        max="100"
                        step="5"
                        value={storefrontDepositPercent}
                        onChange={(e) => setStorefrontDepositPercent(Number(e.target.value))}
                        className="w-20 bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700/75 text-slate-900 dark:text-white font-mono text-center rounded-xl px-2 py-1.5 outline-none"
                      />
                      <span className="text-slate-500 dark:text-slate-400">%</span>
                    </div>
                  </div>
                </div>

                {vehicles.length > 0 && (
                  <div className="space-y-2.5">
                    <div>
                      <h4 className="font-semibold text-slate-900 dark:text-white text-sm">
                        {tr('Cars shown on website')}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {tr('Pick which cars guests can see and book online.')}
                      </p>
                    </div>

                    <div className="border border-slate-200 dark:border-slate-700/75 rounded-xl overflow-x-auto">
                      <table className="w-full border-collapse text-sm">
                        <thead>
                          <tr className="bg-slate-50/80 dark:bg-[#151e30] border-b border-slate-200 dark:border-slate-700/75 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">
                            <th className="py-2.5 px-3.5">{tr('Car & plate')}</th>
                            <th className="py-2.5 px-3.5">{tr('Type')}</th>
                            <th className="py-2.5 px-3.5 text-right">{tr('Price / day')}</th>
                            <th className="py-2.5 px-3.5 text-right">{tr('Show online')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
                          {vehicles.map((v) => {
                            const isHidden = storefrontPublishedVehicles.includes(v.id);
                            return (
                              <tr key={v.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30">
                                <td className="py-2.5 px-3.5">
                                  <div className="flex items-center gap-3">
                                    <img
                                      src={getVehicleImageUrl(v)}
                                      alt={v.model_name}
                                      referrerPolicy="no-referrer"
                                      onError={(e) => {
                                        e.currentTarget.src = CATEGORY_DEFAULT_IMAGES[v.category];
                                      }}
                                      className="w-12 h-9 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                                    />
                                    <div>
                                      <div className="font-medium text-slate-900 dark:text-white">
                                        {v.model_name}
                                      </div>
                                      <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
                                        {v.plate_number}
                                      </div>
                                    </div>
                                  </div>
                                </td>
                                <td className="py-2.5 px-3.5 text-slate-600 dark:text-slate-400">
                                  {v.category}
                                </td>
                                <td className="py-2.5 px-3.5 text-right font-mono text-slate-900 dark:text-white tabular-nums">
                                  {formatMoney(v.daily_rate_rwf)}
                                </td>
                                <td className="py-2.5 px-3.5 text-right">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (isHidden) {
                                        setStorefrontPublishedVehicles(
                                          storefrontPublishedVehicles.filter((id) => id !== v.id)
                                        );
                                      } else {
                                        setStorefrontPublishedVehicles([
                                          ...storefrontPublishedVehicles,
                                          v.id,
                                        ]);
                                      }
                                    }}
                                    className={`px-3 py-1 rounded-md border text-xs font-medium ${
                                      !isHidden
                                        ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                                        : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                                    }`}
                                  >
                                    {!isHidden ? tr('Shown') : tr('Hidden')}
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap justify-between items-center gap-3 px-6 py-3.5 border-t border-slate-200 dark:border-slate-700/75 bg-slate-50/70 dark:bg-[#151e30]">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {tr('Let guests see your free cars and book online from their phone.')}
                </span>
                <button
                  type="submit"
                  className="accent-bg px-4 py-2.5 rounded-xl text-sm font-semibold hover:opacity-95 shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {tr('Save website')}
                </button>
              </div>
            </form>
          )}

          {/* 4. SMS Alerts */}
          {activeTab === 'sms' && (
            <form onSubmit={handleSaveSms} className="flex flex-col justify-between min-w-0">
              <div className="p-6 space-y-4 text-sm">
                <div className="pb-3 border-b border-slate-200 dark:border-slate-700/75 flex flex-wrap items-center justify-between gap-2">
                  <h5 className="text-base font-semibold text-slate-900 dark:text-white">
                    {tr('Text message (SMS) alerts')}
                  </h5>
                  {onOpenEmailEngine && (
                    <button
                      type="button"
                      onClick={onOpenEmailEngine}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold accent-text hover:underline cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Open Email & Notification Engine</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      {tr('Sender name on SMS')}
                    </label>
                    <input
                      type="text"
                      value={senderId}
                      onChange={(e) => setSenderId(e.target.value)}
                      className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700/75 text-slate-900 dark:text-white rounded-xl px-3.5 py-2.5 font-mono outline-none focus:border-emerald-500"
                      required
                    />
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {tr('The name drivers see when they get a trip message.')}
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      {tr('Driver message language')}
                    </label>
                    <select
                      value={defaultLanguage}
                      onChange={(e) => setDefaultLanguage(e.target.value as any)}
                      className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700/75 text-slate-900 dark:text-white rounded-xl px-3.5 py-2.5 outline-none"
                    >
                      <option value="EN/RW">Kinyarwanda & English</option>
                      <option value="RW">Kinyarwanda Only</option>
                      <option value="EN">English Only</option>
                      <option value="FR">French Only</option>
                    </select>
                  </div>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-700/50 border-t border-slate-100 dark:border-slate-700/75">
                  <div className="py-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-medium text-slate-900 dark:text-white">
                        {tr('Late flight alerts for drivers')}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {tr("Send an automatic SMS to the driver if a guest's plane is more than 15 minutes late.")}
                      </div>
                    </div>
                    <label className="inline-flex items-center gap-2 cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={autoFlightAlerts}
                        onChange={(e) => setAutoFlightAlerts(e.target.checked)}
                        className="w-4 h-4 accent-emerald-600 rounded"
                      />
                      <span className="font-medium text-slate-900 dark:text-white">
                        {autoFlightAlerts ? tr('On') : tr('Off')}
                      </span>
                    </label>
                  </div>

                  <div className="py-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-medium text-slate-900 dark:text-white">
                        {tr('Send booking SMS to guest')}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {tr("Automatically send the car plate and driver's phone number to the guest.")}
                      </div>
                    </div>
                    <label className="inline-flex items-center gap-2 cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={customerBookingSms}
                        onChange={(e) => setCustomerBookingSms(e.target.checked)}
                        className="w-4 h-4 accent-emerald-600 rounded"
                      />
                      <span className="font-medium text-slate-900 dark:text-white">
                        {customerBookingSms ? tr('On') : tr('Off')}
                      </span>
                    </label>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap justify-between items-center gap-3 px-6 py-3.5 border-t border-slate-200 dark:border-slate-700/75 bg-slate-50/70 dark:bg-[#151e30]">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {tr('Send automatic text messages to drivers and guests—works on any simple phone.')}
                </span>
                <button
                  type="submit"
                  className="accent-bg px-4 py-2.5 rounded-xl text-sm font-semibold hover:opacity-95 shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {tr('Save alerts')}
                </button>
              </div>
            </form>
          )}

          {/* 5. Team & Staff */}
          {activeTab === 'employees' && (
            <div className="min-w-0">
              <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-700/75 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h5 className="text-base font-semibold text-slate-900 dark:text-white">
                    {tr('Your team')}
                  </h5>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {tr('Add staff members and choose what each person is allowed to do.')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsInviteModalOpen(true)}
                  className="accent-bg px-4 py-2.5 rounded-xl text-sm font-semibold hover:opacity-95 shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {tr('Add team member')}
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm min-w-[640px]">
                  <thead>
                    <tr className="bg-slate-50/80 dark:bg-[#151e30] border-b border-slate-200 dark:border-slate-700/75 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-4">{tr('Name')}</th>
                      <th className="py-3 px-4">{tr('Phone & email')}</th>
                      <th className="py-3 px-4">{tr('Role')}</th>
                      <th className="py-3 px-4">{tr('Branch')}</th>
                      <th className="py-3 px-4">{tr('Status')}</th>
                      <th className="py-3 px-4 text-right">{tr('Actions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
                    {users.map((u) => {
                      const isCurrent = u.id === currentUser.id;
                      const isPaused = u.status === 'Deactivated';
                      return (
                        <tr key={u.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30">
                          <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                            {u.name}
                            {isCurrent && (
                              <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">
                                ({tr('You')})
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-mono text-xs text-slate-900 dark:text-white">{u.email}</div>
                            <div className="font-mono text-xs text-slate-500 dark:text-slate-400 mt-0.5">{u.phone}</div>
                          </td>
                          <td className="py-3 px-4">
                            <select
                              value={u.role}
                              disabled={isCurrent}
                              onChange={(e) => onUpdateStaffRole(u.id, e.target.value as UserRole)}
                              className="bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700/75 text-slate-900 dark:text-white text-xs rounded-xl px-2.5 py-1.5 outline-none cursor-pointer disabled:opacity-60"
                            >
                              {COMPANY_STAFF_ROLES.map((r) => (
                                <option key={r} value={r}>
                                  {ROLE_LABELS[r]}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-3 px-4">
                            {onUpdateStaffBranch ? (
                              <select
                                value={u.branch_id || ''}
                                onChange={(e) => onUpdateStaffBranch(u.id, e.target.value)}
                                className="bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700/75 text-slate-900 dark:text-white text-xs rounded-xl px-2.5 py-1.5 outline-none cursor-pointer"
                              >
                                <option value="">{tr('All Branches')}</option>
                                {branches.map((br) => (
                                  <option key={br.id} value={br.id}>
                                    {br.name}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="text-xs text-slate-500 dark:text-slate-400">
                                {branches.find((b) => b.id === u.branch_id)?.name || tr('All Branches')}
                              </span>
                            )}
                          </td>
                          <td
                            className={`py-3 px-4 font-medium text-xs whitespace-nowrap ${
                              isPaused ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {isPaused ? tr('Paused') : tr('Active')}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            {!isCurrent && (
                              <div className="inline-flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const newStatus = isPaused ? 'Active' : 'Deactivated';
                                    onUpdateStaffStatus(u.id, newStatus);
                                  }}
                                  className="accent-text font-medium text-xs hover:underline"
                                >
                                  {isPaused ? tr('Turn on') : tr('Pause')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteStaffMember(u.id)}
                                  className="text-rose-600 dark:text-rose-400 hover:opacity-80"
                                  title="Remove person"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {pendingInvites.length > 0 && (
                <div className="border-t border-slate-200/80 dark:border-slate-700/75 px-6 py-4 space-y-3 bg-slate-50/50 dark:bg-[#151e30]/60">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{tr('Pending invitations')} ({pendingInvites.length})</span>
                    </div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {tr('Automatically linked when your colleague signs in or creates an account with this email.')}
                    </span>
                  </div>

                  <div className="divide-y divide-slate-200/70 dark:divide-slate-700/50 rounded-xl border border-slate-200/80 dark:border-slate-700/75 bg-white dark:bg-[#151e30]">
                    {pendingInvites.map((inv) => (
                      <div key={inv.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                            <Mail className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-medium text-slate-900 dark:text-white truncate">{inv.name}</div>
                            <div className="font-mono text-xs text-slate-500 dark:text-slate-400 truncate">
                              {inv.email} {inv.phone ? `· ${inv.phone}` : ''}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-xs font-medium capitalize text-slate-700 dark:text-slate-200">
                            {inv.role}
                          </span>
                          <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
                            {tr('Waiting for sign-up')}
                          </span>
                          {onRevokeStaffInvite && (
                            <button
                              type="button"
                              onClick={() => onRevokeStaffInvite(inv.id)}
                              className="text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline"
                            >
                              {tr('Revoke')}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 6. Your Plan */}
          {activeTab === 'subscription' && (
            <div className="min-w-0 p-6 space-y-5">
              <div className="p-4 rounded-xl bg-slate-50/90 dark:bg-[#151e30] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block">
                    {tr('Your current plan')}
                  </span>
                  <h5 className="text-base font-semibold text-slate-900 dark:text-white capitalize mt-0.5">
                    {currentTierObj.name} ·{' '}
                    {currentTierObj.max_vehicles >= 999
                      ? tr('Unlimited cars')
                      : `${tr('Up to')} ${currentTierObj.max_vehicles} ${tr('cars')}`}
                  </h5>
                </div>
                <div className="text-right">
                  <div className="kf-kpi-number text-lg text-slate-900 dark:text-white">
                    {formatMoney(currentTierObj.monthly_fee_rwf)}{' '}
                    <span className="text-xs font-normal font-sans text-slate-500 dark:text-slate-400">
                      / {tr('month')}
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {tiers.map((t) => {
                  const isSelected = t.id === currentCompany.tier_id;
                  return (
                    <div
                      key={t.id}
                      className={`p-5 rounded-2xl border flex flex-col justify-between transition-all ${
                        isSelected
                          ? 'bg-slate-50/70 dark:bg-[#151e30] accent-border shadow-xs'
                          : 'bg-white dark:bg-[#1a2438] border-slate-200/80 dark:border-slate-700/75'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-base font-semibold text-slate-900 dark:text-white capitalize">
                            {t.name}
                          </span>
                          {isSelected && (
                            <span className="accent-text text-xs font-semibold">
                              {tr('Your plan')}
                            </span>
                          )}
                        </div>
                        <div className="kf-kpi-number text-2xl text-slate-900 dark:text-white mt-2">
                          {formatMoney(t.monthly_fee_rwf)}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                          {t.max_vehicles >= 999
                            ? tr('Unlimited cars')
                            : `${tr('Up to')} ${t.max_vehicles} ${tr('cars')}`}
                        </p>
                        <ul className="list-disc pl-4 text-xs text-slate-700 dark:text-slate-300 my-4 space-y-1.5">
                          {t.features.slice(0, 3).map((f, i) => (
                            <li key={i}>{f}</li>
                          ))}
                        </ul>
                      </div>

                      {onSelectTier && !isSelected ? (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectTier(t.id);
                            triggerSavedToast();
                          }}
                          className="w-full py-2.5 rounded-xl border border-slate-200 dark:border-slate-700/75 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                        >
                          {tr('Choose')} {t.name}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-[#151e30] text-xs font-semibold text-slate-500 dark:text-slate-400 cursor-default"
                        >
                          {tr('Current plan')}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal: Add Team Member */}
      <ModalShell
        isOpen={isInviteModalOpen}
        onClose={() => setIsInviteModalOpen(false)}
        maxWidthClass="max-w-md"
        asForm
        onSubmit={handleInviteStaffSubmit}
        title={tr('Add team member')}
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setIsInviteModalOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700/75 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800/70 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {tr('Cancel')}
            </button>
            <button
              type="submit"
              className="accent-bg px-4 py-2.5 rounded-xl font-semibold shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
            >
              {tr('Send invite')}
            </button>
          </div>
        }
      >
        <div>
          <label className="block text-slate-600 dark:text-slate-400 text-xs font-medium mb-1">
            {tr('Full name')}
          </label>
          <input
            type="text"
            value={inviteName}
            onChange={(e) => setInviteName(e.target.value)}
            placeholder="e.g. Jean-Luc Habineza"
            className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700/75 text-slate-900 dark:text-white rounded-xl px-3.5 py-2.5 outline-none focus:border-emerald-500"
            required
          />
        </div>

        <div>
          <label className="block text-slate-600 dark:text-slate-400 text-xs font-medium mb-1">
            {tr('Email address')}
          </label>
          <input
            type="email"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder="name@company.rw"
            className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700/75 text-slate-900 dark:text-white rounded-xl px-3.5 py-2.5 outline-none focus:border-emerald-500"
            required
          />
        </div>

        <div>
          <label className="block text-slate-600 dark:text-slate-400 text-xs font-medium mb-1">
            {tr('Phone number (MoMo / SMS)')}
          </label>
          <input
            type="text"
            value={invitePhone}
            onChange={(e) => setInvitePhone(e.target.value)}
            className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700/75 text-slate-900 dark:text-white rounded-xl px-3.5 py-2.5 font-mono outline-none focus:border-emerald-500"
            required
          />
        </div>

        <div>
          <label className="block text-slate-600 dark:text-slate-400 text-xs font-medium mb-1">
            {tr('Job role')}
          </label>
          <select
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value as UserRole)}
            className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700/75 text-slate-900 dark:text-white rounded-xl px-3.5 py-2.5 outline-none"
          >
            {COMPANY_STAFF_ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
        </div>

        {branches.length > 0 && (
          <div>
            <label className="block text-slate-600 dark:text-slate-400 text-xs font-medium mb-1">
              {tr('Branch Assignment')}
            </label>
            <select
              value={inviteBranchId}
              onChange={(e) => setInviteBranchId(e.target.value)}
              className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700/75 text-slate-900 dark:text-white rounded-xl px-3.5 py-2.5 outline-none"
            >
              <option value="">{tr('All Company Branches')}</option>
              {branches.map((br) => (
                <option key={br.id} value={br.id}>
                  {br.name} ({br.city})
                </option>
              ))}
            </select>
          </div>
        )}
      </ModalShell>
    </div>
  );
};
