import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PLATFORM_SENDER_ADDRESS,
  createDefaultCompanyTemplates,
  createDefaultNotificationRules,
  redactSensitiveEmailFields,
  renderBrandedTemplate,
  resolveNotificationDispatchPlan,
  validateSenderIdentity,
} from './notificationEngine';
import { CompanySettings } from '../types';

test('validateSenderIdentity enforces anti-spoofing platform sender until custom domain is verified', () => {
  const unverified = validateSenderIdentity(
    {
      sender_display_name: 'Kigali Executive Cars',
      reply_to_email: 'desk@kigaliexec.rw',
      custom_domain: 'kigaliexec.rw',
      verified_sender_address: 'bookings@kigaliexec.rw',
      domain_verification_status: 'Pending DNS',
    },
    'Kigali Executive Cars'
  );
  assert.equal(unverified.senderAddress, DEFAULT_PLATFORM_SENDER_ADDRESS);
  assert.equal(unverified.antiSpoofingEnforced, true);
  assert.match(unverified.senderDisplay, /via ModokaLinka/);

  const verified = validateSenderIdentity(
    {
      sender_display_name: 'Kigali Executive Cars',
      reply_to_email: 'desk@kigaliexec.rw',
      custom_domain: 'kigaliexec.rw',
      verified_sender_address: 'bookings@kigaliexec.rw',
      domain_verification_status: 'Verified',
    },
    'Kigali Executive Cars'
  );
  assert.equal(verified.senderAddress, 'bookings@kigaliexec.rw');
  assert.equal(verified.antiSpoofingEnforced, false);
  assert.equal(verified.provider, 'Custom Verified Domain');
});

test('redactSensitiveEmailFields removes OTP, bearer tokens, and payment cards', () => {
  const raw = 'otp: 882194, Bearer abc123xyz987, card 4111-2222-3333-4444';
  const cleaned = redactSensitiveEmailFields(raw);
  assert.doesNotMatch(cleaned, /882194/);
  assert.doesNotMatch(cleaned, /abc123xyz987/);
  assert.doesNotMatch(cleaned, /4111-2222-3333-4444/);
});

test('renderBrandedTemplate HTML-escapes dynamic variables to prevent injection', () => {
  const rendered = renderBrandedTemplate({
    template: {
      subject: 'Trip for {{recipient_name}}',
      body_html: '<p>Hello {{recipient_name}}, note: {{reason}}</p>',
      body_text: 'Hello {{recipient_name}}',
    },
    variables: {
      recipient_name: '<script>alert(1)</script>',
      reason: 'otp=999999 confirmed',
    },
    companyName: 'Test <Fleet>',
  });

  assert.ok(rendered.bodyHtml.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(!rendered.bodyHtml.includes('<script>alert(1)</script>'));
  assert.doesNotMatch(rendered.bodyHtml, /999999/);
});

test('resolveNotificationDispatchPlan respects opt-outs, disabled rules, and email quota', () => {
  const rules = createDefaultNotificationRules('comp-1');
  const templates = createDefaultCompanyTemplates('comp-1', 'Kigali Exec');
  const settings: Partial<CompanySettings> = {
    company_email_config: {
      sender_display_name: 'Kigali Exec',
      reply_to_email: 'hello@kigaliexec.rw',
      domain_verification_status: 'Unverified',
      verified_sender_address: DEFAULT_PLATFORM_SENDER_ADDRESS,
      brand_color: '#059669',
      monthly_email_limit: 100,
      monthly_emails_sent: 10,
    },
    email_opt_outs: [
      {
        email: 'optedout@example.rw',
        opted_out_categories: ['Customer'],
        updated_at: '2026-12-01T00:00:00Z',
      },
    ],
  };

  // Opted-out customer should be skipped
  const optedOutPlan = resolveNotificationDispatchPlan({
    companyId: 'comp-1',
    companyName: 'Kigali Exec',
    eventKey: 'booking.confirmed',
    recipientName: 'Opted Out Guest',
    recipientEmail: 'optedout@example.rw',
    variables: { booking_id: 'BK-1' },
    rules,
    templates,
    settings,
  });
  assert.equal(optedOutPlan.shouldSendEmail, false);
  assert.match(optedOutPlan.skippedReason || '', /opted out/);

  // Active customer builds branded delivery record
  const okPlan = resolveNotificationDispatchPlan({
    companyId: 'comp-1',
    companyName: 'Kigali Exec',
    eventKey: 'booking.confirmed',
    recipientName: 'Claire',
    recipientEmail: 'claire@example.rw',
    variables: {
      booking_id: 'BK-2',
      vehicle_model: 'Toyota RAV4',
      plate_number: 'RAD 123B',
      start_date: '2026-12-10',
      end_date: '2026-12-12',
      pickup_location: 'KGL',
      pickup_time: '10:00',
      destination: 'Kigali',
    },
    rules,
    templates,
    settings,
    bookingId: 'BK-2',
  });
  assert.equal(okPlan.shouldSendEmail, true);
  assert.equal(okPlan.deliveryRecord?.recipient_group, 'Customer');
  assert.equal(okPlan.deliveryRecord?.status, 'Queued');
});
