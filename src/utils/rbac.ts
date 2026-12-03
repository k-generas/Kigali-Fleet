import { UserRole } from '../types';

export type AppTabId =
  | 'landing'
  | 'login'
  | 'register'
  | 'overview'
  | 'calendar'
  | 'vehicles'
  | 'maintenance'
  | 'drivers'
  | 'bookings'
  | 'dispatch'
  | 'handovers'
  | 'expenses'
  | 'tasks'
  | 'customers'
  | 'payments'
  | 'reports'
  | 'simulator'
  | 'storefront'
  | 'pricing'
  | 'settings'
  | 'super-admin';

export const PUBLIC_TABS: readonly string[] = ['landing', 'login', 'register', 'storefront'];

export const TAB_ALLOWED_ROLES: Record<string, UserRole[]> = {
  landing: ['owner', 'manager', 'dispatcher', 'accountant', 'fleet_manager', 'mechanic', 'driver', 'receptionist', 'superadmin'],
  login: ['owner', 'manager', 'dispatcher', 'accountant', 'fleet_manager', 'mechanic', 'driver', 'receptionist', 'superadmin'],
  register: ['owner', 'manager', 'dispatcher', 'accountant', 'fleet_manager', 'mechanic', 'driver', 'receptionist', 'superadmin'],
  storefront: ['owner', 'manager', 'dispatcher', 'accountant', 'fleet_manager', 'mechanic', 'driver', 'receptionist', 'superadmin'],
  overview: ['owner', 'manager', 'dispatcher', 'accountant', 'fleet_manager', 'mechanic', 'driver', 'receptionist', 'superadmin'],
  calendar: ['owner', 'manager', 'dispatcher', 'fleet_manager', 'driver', 'superadmin'],
  vehicles: ['owner', 'manager', 'dispatcher', 'fleet_manager', 'mechanic', 'superadmin'],
  maintenance: ['owner', 'manager', 'fleet_manager', 'mechanic', 'superadmin'],
  handovers: ['owner', 'manager', 'dispatcher', 'fleet_manager', 'receptionist', 'superadmin'],
  drivers: ['owner', 'manager', 'dispatcher', 'fleet_manager', 'driver', 'superadmin'],
  bookings: ['owner', 'manager', 'dispatcher', 'accountant', 'receptionist', 'driver', 'superadmin'],
  dispatch: ['owner', 'manager', 'dispatcher', 'driver', 'superadmin'],
  tasks: ['owner', 'manager', 'dispatcher', 'fleet_manager', 'mechanic', 'receptionist', 'superadmin'],
  customers: ['owner', 'manager', 'dispatcher', 'accountant', 'receptionist', 'superadmin'],
  payments: ['owner', 'manager', 'accountant', 'superadmin'],
  expenses: ['owner', 'manager', 'accountant', 'fleet_manager', 'driver', 'superadmin'],
  reports: ['owner', 'manager', 'accountant', 'superadmin'],
  simulator: ['owner', 'manager', 'dispatcher', 'driver', 'superadmin'],
  pricing: ['owner', 'manager', 'superadmin'],
  settings: ['owner', 'manager', 'superadmin'],
  'super-admin': ['superadmin'],
};

export function canAccessTab(role: UserRole | undefined, tab: string): boolean {
  if (PUBLIC_TABS.includes(tab)) return true;
  if (!role) return false;
  const allowed = TAB_ALLOWED_ROLES[tab];
  if (!allowed) return false;
  return allowed.includes(role);
}

export function canViewPaymentsCollection(role: UserRole | undefined): boolean {
  return !!role && ['owner', 'manager', 'accountant', 'superadmin'].includes(role);
}

export function canViewExpensesCollection(role: UserRole | undefined): boolean {
  return !!role && ['owner', 'manager', 'accountant', 'fleet_manager', 'driver', 'superadmin'].includes(role);
}

export function canApproveExpenses(role: UserRole | undefined): boolean {
  return !!role && ['owner', 'manager', 'accountant', 'superadmin'].includes(role);
}

export function canViewCustomersCollection(role: UserRole | undefined): boolean {
  return !!role && ['owner', 'manager', 'dispatcher', 'accountant', 'receptionist', 'superadmin'].includes(role);
}

export function canViewMaintenanceCollection(role: UserRole | undefined): boolean {
  return !!role && ['owner', 'manager', 'fleet_manager', 'mechanic', 'dispatcher', 'superadmin'].includes(role);
}

export function canManagePrivacyMode(role: UserRole | undefined): boolean {
  return role === 'owner' || role === 'superadmin';
}

export function isFinancialFiguresRestricted(
  role: UserRole | undefined,
  ownerPrivacyMode?: boolean
): boolean {
  if (!ownerPrivacyMode) return false;
  return role !== 'owner' && role !== 'superadmin';
}
