import { OwnerPrivacyModeLevel, User, UserRole } from '../types';

export type AppTabId =
  | 'landing'
  | 'companies'
  | 'solutions'
  | 'resources'
  | 'login'
  | 'register'
  | 'overview'
  | 'calendar'
  | 'vehicles'
  | 'maintenance'
  | 'drivers'
  | 'bookings'
  | 'dispatch'
  | 'driver-portal'
  | 'notifications'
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

export const PUBLIC_TABS: readonly string[] = [
  'landing',
  'companies',
  'solutions',
  'resources',
  'login',
  'register',
  'storefront',
];

export const COMPANY_STAFF_ROLES: Exclude<UserRole, 'superadmin'>[] = [
  'owner',
  'general_manager',
  'operations_manager',
  'finance_manager',
  'branch_manager',
  'manager',
  'dispatcher',
  'accountant',
  'fleet_manager',
  'mechanic',
  'driver',
  'receptionist',
];

export const ROLE_LABELS: Record<UserRole, string> = {
  owner: 'Company Owner',
  general_manager: 'General Manager',
  operations_manager: 'Operations Manager',
  finance_manager: 'Finance Manager',
  branch_manager: 'Branch Manager',
  manager: 'Manager',
  dispatcher: 'Dispatcher / Coordinator',
  accountant: 'Accountant',
  fleet_manager: 'Fleet Manager',
  mechanic: 'Mechanic',
  driver: 'Driver',
  receptionist: 'Front Desk / Receptionist',
  superadmin: 'Platform Admin',
};

const ALL_AUTHENTICATED_ROLES: UserRole[] = [
  'owner',
  'general_manager',
  'operations_manager',
  'finance_manager',
  'branch_manager',
  'manager',
  'dispatcher',
  'accountant',
  'fleet_manager',
  'mechanic',
  'driver',
  'receptionist',
  'superadmin',
];

export const TAB_ALLOWED_ROLES: Record<string, UserRole[]> = {
  landing: ALL_AUTHENTICATED_ROLES,
  companies: ALL_AUTHENTICATED_ROLES,
  solutions: ALL_AUTHENTICATED_ROLES,
  resources: ALL_AUTHENTICATED_ROLES,
  login: ALL_AUTHENTICATED_ROLES,
  register: ALL_AUTHENTICATED_ROLES,
  storefront: ALL_AUTHENTICATED_ROLES,
  overview: ALL_AUTHENTICATED_ROLES,
  calendar: ['owner', 'general_manager', 'operations_manager', 'branch_manager', 'manager', 'dispatcher', 'fleet_manager', 'driver', 'receptionist', 'superadmin'],
  vehicles: ['owner', 'general_manager', 'operations_manager', 'branch_manager', 'manager', 'dispatcher', 'fleet_manager', 'mechanic', 'superadmin'],
  maintenance: ['owner', 'general_manager', 'operations_manager', 'branch_manager', 'manager', 'fleet_manager', 'mechanic', 'superadmin'],
  handovers: ['owner', 'general_manager', 'operations_manager', 'branch_manager', 'manager', 'dispatcher', 'fleet_manager', 'receptionist', 'superadmin'],
  drivers: ['owner', 'general_manager', 'operations_manager', 'branch_manager', 'manager', 'dispatcher', 'fleet_manager', 'driver', 'superadmin'],
  bookings: ['owner', 'general_manager', 'operations_manager', 'finance_manager', 'branch_manager', 'manager', 'dispatcher', 'accountant', 'receptionist', 'driver', 'superadmin'],
  dispatch: ['owner', 'general_manager', 'operations_manager', 'branch_manager', 'manager', 'dispatcher', 'fleet_manager', 'receptionist', 'driver', 'superadmin'],
  'driver-portal': ['owner', 'general_manager', 'operations_manager', 'branch_manager', 'manager', 'dispatcher', 'driver', 'superadmin'],
  notifications: ['owner', 'general_manager', 'operations_manager', 'finance_manager', 'branch_manager', 'manager', 'dispatcher', 'accountant', 'receptionist', 'superadmin'],
  tasks: ['owner', 'general_manager', 'operations_manager', 'branch_manager', 'manager', 'dispatcher', 'fleet_manager', 'mechanic', 'receptionist', 'superadmin'],
  customers: ['owner', 'general_manager', 'operations_manager', 'finance_manager', 'branch_manager', 'manager', 'dispatcher', 'accountant', 'receptionist', 'superadmin'],
  payments: ['owner', 'general_manager', 'finance_manager', 'manager', 'accountant', 'superadmin'],
  expenses: ['owner', 'general_manager', 'operations_manager', 'finance_manager', 'branch_manager', 'manager', 'accountant', 'fleet_manager', 'driver', 'superadmin'],
  reports: ['owner', 'general_manager', 'operations_manager', 'finance_manager', 'branch_manager', 'manager', 'accountant', 'superadmin'],
  simulator: ['owner', 'general_manager', 'operations_manager', 'branch_manager', 'manager', 'dispatcher', 'driver', 'superadmin'],
  pricing: ['owner', 'general_manager', 'manager', 'superadmin'],
  settings: ['owner', 'general_manager', 'operations_manager', 'branch_manager', 'manager', 'superadmin'],
  'super-admin': ['superadmin'],
};

export function canAccessTab(role: UserRole | undefined, tab: string): boolean {
  if (PUBLIC_TABS.includes(tab)) return true;
  if (!role) return false;
  const allowed = TAB_ALLOWED_ROLES[tab];
  if (!allowed) return false;
  return allowed.includes(role);
}

export function canAccessEmailEngine(role: UserRole | undefined): boolean {
  return !!role && ['owner', 'general_manager', 'operations_manager', 'finance_manager', 'branch_manager', 'manager', 'dispatcher', 'accountant', 'receptionist', 'superadmin'].includes(role);
}

export function canViewPaymentsCollection(role: UserRole | undefined): boolean {
  return !!role && ['owner', 'general_manager', 'finance_manager', 'manager', 'accountant', 'superadmin'].includes(role);
}

export function canViewExpensesCollection(role: UserRole | undefined): boolean {
  return !!role && ['owner', 'general_manager', 'operations_manager', 'finance_manager', 'branch_manager', 'manager', 'accountant', 'fleet_manager', 'driver', 'superadmin'].includes(role);
}

export function canApproveExpenses(role: UserRole | undefined): boolean {
  return !!role && ['owner', 'general_manager', 'finance_manager', 'manager', 'accountant', 'superadmin'].includes(role);
}

export function canViewCustomersCollection(role: UserRole | undefined): boolean {
  return !!role && ['owner', 'general_manager', 'operations_manager', 'finance_manager', 'branch_manager', 'manager', 'dispatcher', 'accountant', 'receptionist', 'superadmin'].includes(role);
}

export function canViewMaintenanceCollection(role: UserRole | undefined): boolean {
  return !!role && ['owner', 'general_manager', 'operations_manager', 'branch_manager', 'manager', 'fleet_manager', 'mechanic', 'dispatcher', 'superadmin'].includes(role);
}

export function canManageTeamMembers(role: UserRole | undefined): boolean {
  return !!role && ['owner', 'general_manager', 'manager', 'superadmin'].includes(role);
}

export function canManageCompanySettings(role: UserRole | undefined): boolean {
  return !!role && ['owner', 'general_manager', 'operations_manager', 'manager', 'superadmin'].includes(role);
}

export function canManagePrivacyMode(role: UserRole | undefined): boolean {
  return role === 'owner' || role === 'superadmin';
}

export function resolveOwnerPrivacyLevel(
  privacyMode?: OwnerPrivacyModeLevel,
  legacyOwnerPrivacyMode?: boolean
): OwnerPrivacyModeLevel {
  if (privacyMode === 'strict' || privacyMode === 'balanced' || privacyMode === 'transparent') {
    return privacyMode;
  }
  return legacyOwnerPrivacyMode ? 'strict' : 'transparent';
}

export interface PrivacyVisibility {
  level: OwnerPrivacyModeLevel;
  hideRevenueAndProfit: boolean;
  hideExpenses: boolean;
  hideSalariesAndPerDiem: boolean;
  hideEmployeePerformance: boolean;
  hidePrivateOwnerNotes: boolean;
  hideSensitiveReports: boolean;
  hideCompanySettings: boolean;
}

export function getPrivacyVisibility(
  role: UserRole | undefined,
  privacyMode?: OwnerPrivacyModeLevel,
  legacyOwnerPrivacyMode?: boolean
): PrivacyVisibility {
  const level = resolveOwnerPrivacyLevel(privacyMode, legacyOwnerPrivacyMode);
  if (role === 'owner' || role === 'superadmin') {
    return {
      level,
      hideRevenueAndProfit: false,
      hideExpenses: false,
      hideSalariesAndPerDiem: false,
      hideEmployeePerformance: false,
      hidePrivateOwnerNotes: false,
      hideSensitiveReports: false,
      hideCompanySettings: false,
    };
  }

  if (level === 'strict') {
    return {
      level,
      hideRevenueAndProfit: true,
      hideExpenses: true,
      hideSalariesAndPerDiem: true,
      hideEmployeePerformance: true,
      hidePrivateOwnerNotes: true,
      hideSensitiveReports: true,
      hideCompanySettings: role !== 'general_manager',
    };
  }

  if (level === 'balanced') {
    const isFinanceStaff = role === 'finance_manager' || role === 'accountant';
    const isTopManagement = role === 'general_manager';
    return {
      level,
      hideRevenueAndProfit: !isFinanceStaff && !isTopManagement,
      hideExpenses: !isFinanceStaff && !isTopManagement,
      hideSalariesAndPerDiem: !isFinanceStaff,
      hideEmployeePerformance: role !== 'general_manager' && role !== 'operations_manager',
      hidePrivateOwnerNotes: true,
      hideSensitiveReports: !isFinanceStaff && !isTopManagement,
      hideCompanySettings: false,
    };
  }

  return {
    level,
    hideRevenueAndProfit: false,
    hideExpenses: false,
    hideSalariesAndPerDiem: false,
    hideEmployeePerformance: false,
    hidePrivateOwnerNotes: true,
    hideSensitiveReports: false,
    hideCompanySettings: false,
  };
}

export function isFinancialFiguresRestricted(
  role: UserRole | undefined,
  ownerPrivacyMode?: boolean,
  privacyMode?: OwnerPrivacyModeLevel
): boolean {
  return getPrivacyVisibility(role, privacyMode, ownerPrivacyMode).hideRevenueAndProfit;
}

export function getUserAllowedBranches(user?: User | null): string[] | null {
  if (!user) return null;
  if (
    user.role === 'owner' ||
    user.role === 'general_manager' ||
    user.role === 'finance_manager' ||
    user.role === 'superadmin'
  ) {
    return null;
  }
  const branches = [
    ...(Array.isArray(user.allowed_branch_ids) ? user.allowed_branch_ids : []),
    ...(user.branch_id ? [user.branch_id] : []),
  ].filter(Boolean);
  if (branches.length === 0) return null;
  return Array.from(new Set(branches));
}

export function isRecordVisibleToUserBranch(
  user: User | undefined | null,
  recordBranchId?: string
): boolean {
  const allowed = getUserAllowedBranches(user);
  if (!allowed || allowed.length === 0) return true;
  if (!recordBranchId) return true;
  return allowed.includes(recordBranchId);
}
