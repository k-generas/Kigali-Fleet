import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isSelfDriveBookingMode,
  validateSelfDriveCredentials,
} from './selfDriveVerification';

test('isSelfDriveBookingMode detects self-drive across storefront and internal formats', () => {
  assert.equal(
    isSelfDriveBookingMode({ serviceType: 'self-drive', addonChauffeur: false }),
    true
  );
  assert.equal(
    isSelfDriveBookingMode({ serviceType: 'self-drive', addonChauffeur: true }),
    false
  );
  assert.equal(
    isSelfDriveBookingMode({ serviceType: 'Self-Drive Rental' }),
    true
  );
  assert.equal(
    isSelfDriveBookingMode({ rentalMode: 'Self-Drive', serviceType: 'Chauffeur Transfer' }),
    true
  );
  assert.equal(
    isSelfDriveBookingMode({ rentalMode: 'Chauffeur Driven', serviceType: 'Self-Drive Rental' }),
    false
  );
  assert.equal(
    isSelfDriveBookingMode({ serviceType: 'Airport Pickup' }),
    false
  );
});

test('validateSelfDriveCredentials passes automatically when booking is chauffeur-driven', () => {
  const res = validateSelfDriveCredentials({
    isSelfDrive: false,
    licenseNumber: '',
    licenseExpiry: '',
    idNumber: '',
    todayIso: '2026-12-09',
  });
  assert.equal(res.valid, true);
  assert.equal(res.status, 'not_required');
});

test('validateSelfDriveCredentials rejects missing license, expiry, or National ID/Passport', () => {
  const missingAll = validateSelfDriveCredentials({
    isSelfDrive: true,
    licenseNumber: '',
    licenseExpiry: '',
    idNumber: '',
    startDate: '2026-12-15',
    endDate: '2026-12-18',
    todayIso: '2026-12-09',
  });
  assert.equal(missingAll.valid, false);
  assert.equal(missingAll.status, 'missing_details');
  assert.ok(missingAll.errors.licenseNumber);
  assert.ok(missingAll.errors.licenseExpiry);
  assert.ok(missingAll.errors.idNumber);
});

test('validateSelfDriveCredentials blocks expired licenses and licenses expiring before return date', () => {
  const expired = validateSelfDriveCredentials({
    isSelfDrive: true,
    licenseNumber: 'DL-RWA-2022-881',
    licenseExpiry: '2026-12-01',
    idNumber: '1198980012345678',
    startDate: '2026-12-15',
    endDate: '2026-12-18',
    todayIso: '2026-12-09',
  });
  assert.equal(expired.valid, false);
  assert.equal(expired.status, 'expired');
  assert.match(expired.errors.licenseExpiry || '', /expired/i);

  const expiresMidTrip = validateSelfDriveCredentials({
    isSelfDrive: true,
    licenseNumber: 'DL-RWA-2022-881',
    licenseExpiry: '2026-12-16',
    idNumber: '1198980012345678',
    startDate: '2026-12-15',
    endDate: '2026-12-18',
    todayIso: '2026-12-09',
  });
  assert.equal(expiresMidTrip.valid, false);
  assert.equal(expiresMidTrip.status, 'expires_mid_trip');
  assert.match(expiresMidTrip.errors.licenseExpiry || '', /before the trip ends/i);
});

test('validateSelfDriveCredentials accepts valid unexpired license, ID, and compact photo URL', () => {
  const valid = validateSelfDriveCredentials({
    isSelfDrive: true,
    licenseNumber: 'DL-RWA-2024-9941',
    licenseExpiry: '2028-05-30',
    idNumber: '1199080012345678',
    startDate: '2026-12-15',
    endDate: '2026-12-18',
    licensePhotoUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
    todayIso: '2026-12-09',
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.status, 'valid');
  assert.equal(valid.summaryMessage, null);
});
