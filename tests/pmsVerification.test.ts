import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  buildDueDate,
  computePaymentStatus,
  formatPKR,
  isPaymentOverdue,
  maskCnic,
} from '../src/utils/format';
import {
  isSafeHttpUrl,
  isValidEmail,
  isValidPhone,
  sanitizeStr,
  validateDateRange,
  validatePositiveNumber,
} from '../src/utils/validation';
import {
  AUTH_PATHS,
  canAccessRoute,
  getRoleModulePath,
  normalizePathname,
  parseProtectedRolePath,
} from '../src/utils/authRoutes';
import {
  DEFAULT_MANAGER_PERMISSIONS,
  hasAnyManagerPermission,
  hasManagerPermission,
  UserProfile,
} from '../src/types/pms';

describe('Al Falah PMS — Financial & Formatting Helpers', () => {
  it('buildDueDate clamps due days between 1 and 28', () => {
    assert.equal(buildDueDate('2026-04', 5), '2026-04-05');
    assert.equal(buildDueDate('2026-02', 31), '2026-02-28');
    assert.equal(buildDueDate('2026-02', 0), '2026-02-01');
  });

  it('computePaymentStatus handles Paid, Partially Paid, Pending, and Overdue', () => {
    assert.deepEqual(computePaymentStatus(50000, 50000, '2020-01-05'), {
      status: 'Paid',
      remainingBalance: 0,
    });
    assert.deepEqual(computePaymentStatus(50000, 20000, '2099-01-05'), {
      status: 'Partially Paid',
      remainingBalance: 30000,
    });
    assert.deepEqual(computePaymentStatus(50000, 0, '2099-12-05'), {
      status: 'Pending',
      remainingBalance: 50000,
    });
    assert.deepEqual(computePaymentStatus(50000, 0, '2020-01-05'), {
      status: 'Overdue',
      remainingBalance: 50000,
    });
    // Overpayment clamped to rentAmount
    assert.deepEqual(computePaymentStatus(40000, 99999, '2026-01-05'), {
      status: 'Paid',
      remainingBalance: 0,
    });
  });

  it('isPaymentOverdue evaluates remaining balance and due dates accurately', () => {
    assert.equal(
      isPaymentOverdue({ dueDate: '2020-01-05', remainingBalance: 0, status: 'Paid' }),
      false
    );
    assert.equal(
      isPaymentOverdue({ dueDate: '2020-01-05', remainingBalance: 10000, status: 'Pending' }),
      true
    );
    assert.equal(
      isPaymentOverdue({ dueDate: '2099-01-05', remainingBalance: 10000, status: 'Pending' }),
      false
    );
  });

  it('formatPKR and maskCnic format sensitive and monetary values cleanly', () => {
    assert.equal(formatPKR(45000), 'PKR 45,000');
    assert.equal(maskCnic('35202-1234567-1'), '35202-••••••••-1');
    assert.equal(maskCnic(''), 'Not provided');
  });
});

describe('Al Falah PMS — Input Validation & URL Safety', () => {
  it('validates emails, phones, date ranges, and positive numbers', () => {
    assert.equal(isValidEmail('owner@alfalahpms.pk'), true);
    assert.equal(isValidEmail('invalid-email'), false);
    assert.equal(isValidPhone('+92 300 1234567'), true);
    assert.equal(isValidPhone('123'), false);
    assert.equal(validateDateRange('2026-01-01', '2026-12-31'), null);
    assert.notEqual(validateDateRange('2026-12-31', '2026-01-01'), null);
    assert.equal(validatePositiveNumber(1000, 'Rent'), null);
    assert.notEqual(validatePositiveNumber(0, 'Rent', false), null);
    assert.equal(validatePositiveNumber(0, 'Deposit', true), null);
    assert.equal(sanitizeStr('  hello world  ', 5), 'hello');
  });

  it('rejects javascript:/data: XSS URLs and allows http/https URLs', () => {
    assert.equal(isSafeHttpUrl('https://firebasestorage.googleapis.com/v0/doc.pdf'), true);
    assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
    assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
  });
});

describe('Al Falah PMS — Auth Routing & Role-Based Permissions', () => {
  it('distinguishes public auth paths from protected role dashboards', () => {
    assert.equal(normalizePathname('/admin/login/'), AUTH_PATHS.adminLogin);
    assert.deepEqual(parseProtectedRolePath('/owner/signup'), {
      rolePrefix: null,
      moduleRoute: null,
    });
    assert.deepEqual(parseProtectedRolePath('/admin/approvals'), {
      rolePrefix: 'admin',
      moduleRoute: 'approvals',
    });
    assert.deepEqual(parseProtectedRolePath('/tenant/payments'), {
      rolePrefix: 'tenant',
      moduleRoute: 'payments',
    });
    assert.equal(getRoleModulePath('manager', 'agreements'), '/manager/agreements');
  });

  it('enforces Admin-only vs Manager delegated permissions vs Owner/Tenant isolation', () => {
    const base = {
      id: 'u1',
      uid: 'u1',
      fullName: 'Test User',
      email: 'test@alfalahpms.pk',
      createdAt: {} as UserProfile['createdAt'],
      updatedAt: {} as UserProfile['updatedAt'],
    };

    const activeManager: UserProfile = {
      ...base,
      role: 'manager',
      status: 'active',
      permissions: { ...DEFAULT_MANAGER_PERMISSIONS, manageProperties: true },
    };
    const pendingOwner: UserProfile = {
      ...base,
      role: 'owner',
      status: 'pending',
    };

    assert.equal(hasManagerPermission(activeManager, 'manageProperties'), true);
    assert.equal(hasManagerPermission(activeManager, 'managePayments'), false);
    assert.equal(hasAnyManagerPermission(activeManager, ['manageRent', 'manageProperties']), true);
    assert.equal(hasManagerPermission(pendingOwner, 'manageProperties'), false);

    assert.equal(canAccessRoute('manager', 'properties', activeManager.permissions), true);
    assert.equal(canAccessRoute('manager', 'users', activeManager.permissions), false);
    assert.equal(canAccessRoute('manager', 'staff-permissions', activeManager.permissions), false);
    assert.equal(canAccessRoute('owner', 'reports'), true);
    assert.equal(canAccessRoute('owner', 'approvals'), false);
    assert.equal(canAccessRoute('tenant', 'reports'), false);
    assert.equal(canAccessRoute('admin', 'staff-permissions'), true);
  });
});

describe('Al Falah PMS — Firestore, Storage & Netlify Security Artifacts', () => {
  const root = path.resolve(process.cwd());

  it('firestore.rules decouples Owner/Tenant approval from email_verified while keeping Staff strict', () => {
    const rules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
    assert.match(rules, /function isPrimaryAdmin\(\)/);
    assert.match(rules, /ahamvhaag@gmail\.com/);
    assert.match(rules, /function isActiveManager\(\)[\s\S]*?isVerified\(\)/);
    assert.match(rules, /function isActiveOwner\(\)[\s\S]*?currentUserData\(\)\.status == 'active'/);
    assert.match(rules, /incoming\(\)\.emailVerified == existing\(\)\.emailVerified/);
    assert.match(rules, /allow update, delete: if false;/); // immutable activityLogs
  });

  it('storage.rules covers owners, properties, agreements, maintenance, and profiles without blocking unverified owners/tenants', () => {
    const storageRules = fs.readFileSync(path.join(root, 'storage.rules'), 'utf8');
    assert.match(storageRules, /match \/owners\/\{ownerId\}\/\{fileName\}/);
    assert.match(storageRules, /match \/properties\/\{propertyId\}\/\{fileName\}/);
    assert.match(storageRules, /match \/agreements\/\{agreementId\}\/\{fileName\}/);
    assert.match(storageRules, /match \/maintenance\/\{requestId\}\/\{fileName\}/);
    assert.match(storageRules, /match \/profiles\/\{userId\}\/\{fileName\}/);
    assert.match(storageRules, /request\.auth != null[\s\S]*?request\.auth\.uid == userId/);
  });

  it('Netlify SPA fallback configuration exists', () => {
    const toml = fs.readFileSync(path.join(root, 'netlify.toml'), 'utf8');
    const redirects = fs.readFileSync(path.join(root, 'public', '_redirects'), 'utf8');
    assert.match(toml, /command = "npm run build"/);
    assert.match(toml, /publish = "dist"/);
    assert.match(toml, /to = "\/index\.html"/);
    assert.match(redirects, /\/\* \/index\.html 200/);
  });
});
