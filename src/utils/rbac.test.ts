import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COMPANY_STAFF_ROLES,
  ROLE_LABELS,
  canAccessTab,
  canApproveExpenses,
  canManageTeamMembers,
  canViewPaymentsCollection,
  getPrivacyVisibility,
  getUserAllowedBranches,
  isRecordVisibleToUserBranch,
} from './rbac';
import { User } from '../types';

test('all 12 company staff roles and superadmin have labels and appropriate tab permissions', () => {
  assert.equal(COMPANY_STAFF_ROLES.length, 12);
  for (const role of COMPANY_STAFF_ROLES) {
    assert.ok(ROLE_LABELS[role], `Missing label for role ${role}`);
  }
  assert.ok(ROLE_LABELS.superadmin);

  assert.equal(canAccessTab('general_manager', 'settings'), true);
  assert.equal(canAccessTab('operations_manager', 'dispatch'), true);
  assert.equal(canAccessTab('finance_manager', 'payments'), true);
  assert.equal(canAccessTab('finance_manager', 'reports'), true);
  assert.equal(canAccessTab('branch_manager', 'bookings'), true);
  assert.equal(canAccessTab('driver', 'payments'), false);
  assert.equal(canAccessTab('mechanic', 'maintenance'), true);
  assert.equal(canAccessTab('owner', 'super-admin'), false);
  assert.equal(canAccessTab('superadmin', 'super-admin'), true);
  assert.equal(canAccessTab(undefined, 'storefront'), true);
  assert.equal(canAccessTab(undefined, 'overview'), false);
});

test('canApproveExpenses, canViewPaymentsCollection, and canManageTeamMembers enforce financial and team authority', () => {
  assert.equal(canApproveExpenses('owner'), true);
  assert.equal(canApproveExpenses('general_manager'), true);
  assert.equal(canApproveExpenses('finance_manager'), true);
  assert.equal(canApproveExpenses('accountant'), true);
  assert.equal(canApproveExpenses('driver'), false);
  assert.equal(canApproveExpenses('mechanic'), false);
  assert.equal(canApproveExpenses('dispatcher'), false);

  assert.equal(canViewPaymentsCollection('finance_manager'), true);
  assert.equal(canViewPaymentsCollection('dispatcher'), false);

  assert.equal(canManageTeamMembers('owner'), true);
  assert.equal(canManageTeamMembers('general_manager'), true);
  assert.equal(canManageTeamMembers('receptionist'), false);
});

test('3-tier privacy mode (strict, balanced, transparent) scopes visibility accurately', () => {
  // Strict hides revenue, expenses, salaries, and reports from non-owners
  const strictDispatcher = getPrivacyVisibility('dispatcher', 'strict');
  assert.equal(strictDispatcher.hideRevenueAndProfit, true);
  assert.equal(strictDispatcher.hideExpenses, true);
  assert.equal(strictDispatcher.hideSalariesAndPerDiem, true);
  assert.equal(strictDispatcher.hideSensitiveReports, true);

  // Strict still allows owner full visibility
  const strictOwner = getPrivacyVisibility('owner', 'strict');
  assert.equal(strictOwner.hideRevenueAndProfit, false);
  assert.equal(strictOwner.hidePrivateOwnerNotes, false);

  // Balanced allows finance_manager/accountant to see revenue & salaries, but hides from dispatcher
  const balancedFinance = getPrivacyVisibility('finance_manager', 'balanced');
  assert.equal(balancedFinance.hideRevenueAndProfit, false);
  assert.equal(balancedFinance.hideSalariesAndPerDiem, false);
  assert.equal(balancedFinance.hidePrivateOwnerNotes, true);

  const balancedOps = getPrivacyVisibility('operations_manager', 'balanced');
  assert.equal(balancedOps.hideRevenueAndProfit, true);
  assert.equal(balancedOps.hideEmployeePerformance, false);

  // Transparent allows non-owner staff to view revenue/expenses while still hiding private owner notes
  const transparentDispatcher = getPrivacyVisibility('dispatcher', 'transparent');
  assert.equal(transparentDispatcher.hideRevenueAndProfit, false);
  assert.equal(transparentDispatcher.hidePrivateOwnerNotes, true);
});

test('branch scoping allows company-wide access for top roles and restricts branch-bound staff', () => {
  const gmUser: User = {
    id: 'u-gm',
    company_id: 'c-1',
    name: 'GM',
    email: 'gm@co.rw',
    phone: '+250788000001',
    role: 'general_manager',
    branch_id: 'br-kgl',
    created_at: '2026-01-01T00:00:00Z',
  };
  assert.equal(getUserAllowedBranches(gmUser), null);
  assert.equal(isRecordVisibleToUserBranch(gmUser, 'br-musanze'), true);

  const branchMgr: User = {
    id: 'u-bm',
    company_id: 'c-1',
    name: 'Musanze Branch Manager',
    email: 'bm@co.rw',
    phone: '+250788000002',
    role: 'branch_manager',
    branch_id: 'br-musanze',
    allowed_branch_ids: ['br-musanze', 'br-rubavu'],
    created_at: '2026-01-01T00:00:00Z',
  };
  assert.deepEqual(getUserAllowedBranches(branchMgr), ['br-musanze', 'br-rubavu']);
  assert.equal(isRecordVisibleToUserBranch(branchMgr, 'br-musanze'), true);
  assert.equal(isRecordVisibleToUserBranch(branchMgr, 'br-rubavu'), true);
  assert.equal(isRecordVisibleToUserBranch(branchMgr, 'br-kgl'), false);
  // Records without an explicit branch remain visible
  assert.equal(isRecordVisibleToUserBranch(branchMgr, undefined), true);
});
