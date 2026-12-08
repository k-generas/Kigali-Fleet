import test from 'node:test';
import assert from 'node:assert/strict';
import {
  timingSafeSecretEqual,
  stripCrlf,
  isValidPositiveAmount,
  isAllowedCorsOrigin,
  SlidingWindowRateLimiter,
  decodeFirestoreRestDocument,
} from './serverSecurity.ts';

test('timingSafeSecretEqual compares secrets accurately across equal and unequal lengths', () => {
  assert.equal(timingSafeSecretEqual('super-secret-123', 'super-secret-123'), true);
  assert.equal(timingSafeSecretEqual('super-secret-123', 'super-secret-124'), false);
  assert.equal(timingSafeSecretEqual('short', 'much-longer-secret'), false);
  assert.equal(timingSafeSecretEqual('', 'non-empty'), false);
  assert.equal(timingSafeSecretEqual('non-empty', ''), false);
});

test('stripCrlf removes CR and LF header-injection characters', () => {
  assert.equal(stripCrlf('Subject\r\nBcc: evil@example.com'), 'Subject Bcc: evil@example.com');
  assert.equal(stripCrlf('  Clean Title \n'), 'Clean Title');
});

test('isValidPositiveAmount rejects zero, negative, non-finite, and oversized amounts', () => {
  assert.equal(isValidPositiveAmount(50000), 50000);
  assert.equal(isValidPositiveAmount('125.50'), 125.5);
  assert.equal(isValidPositiveAmount(0), null);
  assert.equal(isValidPositiveAmount(-100), null);
  assert.equal(isValidPositiveAmount(Number.NaN), null);
  assert.equal(isValidPositiveAmount(Number.POSITIVE_INFINITY), null);
  assert.equal(isValidPositiveAmount(2_000_000_000), null);
});

test('isAllowedCorsOrigin permits same-host, configured origins, and rejects unknown origins', () => {
  assert.equal(
    isAllowedCorsOrigin({
      origin: 'https://ais-dev-example.run.app',
      requestHost: 'ais-dev-example.run.app',
      isProduction: true,
    }),
    true
  );
  assert.equal(
    isAllowedCorsOrigin({
      origin: 'https://modokalinka.vercel.app',
      requestHost: 'api.modokalinka.rw',
      isProduction: true,
    }),
    true
  );
  assert.equal(
    isAllowedCorsOrigin({
      origin: 'https://tenant.modokalinka.rw',
      requestHost: 'api.modokalinka.rw',
      allowedOriginsEnv: 'https://tenant.modokalinka.rw, https://admin.modokalinka.rw',
      isProduction: true,
    }),
    true
  );
  assert.equal(
    isAllowedCorsOrigin({
      origin: 'http://localhost:3000',
      requestHost: 'localhost:3000',
      isProduction: false,
    }),
    true
  );
  assert.equal(
    isAllowedCorsOrigin({
      origin: 'https://evil-phishing.example.com',
      requestHost: 'api.modokalinka.rw',
      isProduction: true,
    }),
    false
  );
});

test('SlidingWindowRateLimiter enforces limits and resets after window expires', () => {
  const limiter = new SlidingWindowRateLimiter();
  const key = 'tenant-1:ip-1';
  const windowMs = 10_000;

  assert.equal(limiter.check(key, 2, windowMs, 1000).allowed, true);
  assert.equal(limiter.check(key, 2, windowMs, 2000).allowed, true);

  const blocked = limiter.check(key, 2, windowMs, 3000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);

  const afterWindow = limiter.check(key, 2, windowMs, 12_000);
  assert.equal(afterWindow.allowed, true);
});

test('decodeFirestoreRestDocument decodes nested Firestore REST fields', () => {
  const decoded = decodeFirestoreRestDocument({
    role: { stringValue: 'Company Admin' },
    company_id: { stringValue: 'comp-210' },
    active: { booleanValue: true },
    monthly_emails_sent: { integerValue: '42' },
    permissions: {
      arrayValue: {
        values: [{ stringValue: 'bookings' }, { stringValue: 'dispatch' }],
      },
    },
    company_email_config: {
      mapValue: {
        fields: {
          sender_email: { stringValue: 'ops@kigali.rw' },
          monthly_email_limit: { integerValue: '5000' },
        },
      },
    },
  });

  assert.deepEqual(decoded, {
    role: 'Company Admin',
    company_id: 'comp-210',
    active: true,
    monthly_emails_sent: 42,
    permissions: ['bookings', 'dispatch'],
    company_email_config: {
      sender_email: 'ops@kigali.rw',
      monthly_email_limit: 5000,
    },
  });
});
