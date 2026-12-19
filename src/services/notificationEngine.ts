import {
  CompanyEmailIdentityConfig,
  CompanyEmailTemplate,
  CompanyNotificationRule,
  CompanySettings,
  EmailDeliveryRecord,
  NotificationChannel,
  NotificationEventKey,
  RecipientEmailPreference,
  RecipientGroup,
} from '../types';
import { generateUniqueId } from '../utils/id';

export const DEFAULT_PLATFORM_SENDER_ADDRESS = 'notifications@modokalinka.rw';

const SENSITIVE_PATTERNS: { pattern: RegExp; replacement: string }[] = [
  { pattern: /\b(pin|passcode|otp|password|secret|token|cvv|cvc)\s*[:=]\s*[^\s,;]+/gi, replacement: '$1: [REDACTED]' },
  { pattern: /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi, replacement: 'Bearer [REDACTED]' },
  { pattern: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, replacement: '[REDACTED-CARD]' },
  { pattern: /\b(?:sk_live|pk_live|AIza|re_)[A-Za-z0-9_-]{12,}\b/g, replacement: '[REDACTED-KEY]' },
];

export function redactSensitiveEmailFields(text: string): string {
  let sanitized = String(text || '');
  for (const rule of SENSITIVE_PATTERNS) {
    sanitized = sanitized.replace(rule.pattern, rule.replacement);
  }
  return sanitized;
}

export function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function validateSenderIdentity(
  config: Partial<CompanyEmailIdentityConfig> | undefined,
  companyName: string,
  fallbackReplyTo = 'generaskagiraneza@gmail.com'
): {
  senderAddress: string;
  senderDisplay: string;
  replyToEmail: string;
  provider: EmailDeliveryRecord['provider'];
  antiSpoofingEnforced: boolean;
} {
  const safeDisplayName = String(config?.sender_display_name || companyName || 'ModokaLinka Fleet').trim();
  const safeReplyTo = String(config?.reply_to_email || fallbackReplyTo).trim();
  const isCustomDomainVerified =
    Boolean(config?.custom_domain) &&
    config?.domain_verification_status === 'Verified' &&
    Boolean(config?.verified_sender_address) &&
    config!.verified_sender_address!.toLowerCase().endsWith(`@${config!.custom_domain!.toLowerCase()}`);

  if (isCustomDomainVerified) {
    return {
      senderAddress: config!.verified_sender_address!,
      senderDisplay: safeDisplayName,
      replyToEmail: safeReplyTo,
      provider: 'Custom Verified Domain',
      antiSpoofingEnforced: false,
    };
  }

  return {
    senderAddress: DEFAULT_PLATFORM_SENDER_ADDRESS,
    senderDisplay: `${safeDisplayName} via ModokaLinka`,
    replyToEmail: safeReplyTo,
    provider: 'ModokaLinka Gateway',
    antiSpoofingEnforced: true,
  };
}

export function isRecipientOptedOut(
  recipientEmail: string,
  eventKey: NotificationEventKey,
  recipientGroup: RecipientGroup,
  preferences: RecipientEmailPreference[] = []
): boolean {
  const normalized = recipientEmail.trim().toLowerCase();
  if (!normalized) return false;
  const pref = preferences.find((p) => p.email.trim().toLowerCase() === normalized);
  if (!pref) return false;
  if (pref.opted_out_categories.includes(recipientGroup)) return true;
  if (pref.unsubscribed_events?.includes(eventKey)) return true;
  return false;
}

export function interpolateTemplateString(
  templateText: string,
  variables: Record<string, string | number | undefined>,
  htmlEscapeValues = false
): string {
  return String(templateText || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key) => {
    const rawVal = variables[key];
    const safeVal = redactSensitiveEmailFields(rawVal !== undefined && rawVal !== null ? String(rawVal) : '');
    return htmlEscapeValues ? escapeHtml(safeVal) : safeVal;
  });
}

export function renderBrandedTemplate(params: {
  template: Pick<CompanyEmailTemplate, 'subject' | 'body_html' | 'body_text'>;
  variables: Record<string, string | number | undefined>;
  companyName: string;
  branding?: Partial<CompanyEmailIdentityConfig>;
}): {
  subject: string;
  bodyText: string;
  bodyHtml: string;
} {
  const subject = interpolateTemplateString(params.template.subject, params.variables, false);
  const bodyText = interpolateTemplateString(params.template.body_text, params.variables, false);
  const innerHtml = interpolateTemplateString(params.template.body_html, params.variables, true);
  const brandColor = /^#[0-9A-Fa-f]{6}$/.test(params.branding?.brand_color || '')
    ? params.branding!.brand_color!
    : '#059669';
  const footerText = escapeHtml(
    params.branding?.email_footer_text ||
      `${params.companyName} • Powered by ModokaLinka Operational Communications`
  );
  const logoHtml = params.branding?.brand_logo_url
    ? `<img src="${escapeHtml(params.branding.brand_logo_url)}" alt="${escapeHtml(params.companyName)}" style="max-height:36px;margin-bottom:12px;" />`
    : '';

  const bodyHtml = `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:24px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
    <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
      <div style="background:${brandColor};padding:20px 24px;color:#ffffff;">
        ${logoHtml}
        <div style="font-size:18px;font-weight:700;letter-spacing:-0.01em;">${escapeHtml(params.companyName)}</div>
      </div>
      <div style="padding:24px;font-size:14px;line-height:1.6;">
        ${innerHtml}
      </div>
      <div style="padding:16px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
        ${footerText}
      </div>
    </div>
  </body>
</html>`;

  return { subject, bodyText, bodyHtml };
}

export const EVENT_METADATA: Record<
  NotificationEventKey,
  { group: RecipientGroup; label: string; description: string; defaultChannels: NotificationChannel[] }
> = {
  'booking.request_received': {
    group: 'Customer',
    label: 'Booking Request Received',
    description: 'Sent when a storefront, phone, or WhatsApp reservation is logged.',
    defaultChannels: ['Email'],
  },
  'booking.confirmed': {
    group: 'Customer',
    label: 'Booking Confirmation',
    description: 'Confirms itinerary dates, vehicle class, pickup location, and reference ID.',
    defaultChannels: ['Email', 'SMS'],
  },
  'payment.confirmed': {
    group: 'Customer',
    label: 'Payment Confirmation',
    description: 'Confirms MTN MoMo, Airtel Money, Card, or Bank deposit settlement.',
    defaultChannels: ['Email', 'SMS'],
  },
  'booking.changed': {
    group: 'Customer',
    label: 'Booking Changes',
    description: 'Notifies customer when pickup time, vehicle, or itinerary is updated.',
    defaultChannels: ['Email'],
  },
  'booking.cancelled': {
    group: 'Customer',
    label: 'Cancellation Notification',
    description: 'Confirms cancellation status and refund terms.',
    defaultChannels: ['Email'],
  },
  'trip.reminder': {
    group: 'Customer',
    label: 'Trip Reminders',
    description: 'Automated 24h / 2h pre-pickup reminder for airport or safari trips.',
    defaultChannels: ['Email', 'SMS'],
  },
  'dispatch.driver_en_route': {
    group: 'Customer',
    label: 'Driver En Route',
    description: 'Notifies guest when assigned chauffeur begins travelling to pickup.',
    defaultChannels: ['Email', 'SMS'],
  },
  'dispatch.driver_arrived': {
    group: 'Customer',
    label: 'Driver Arrived at Pickup',
    description: 'Alerts guest that driver and vehicle have reached pickup point.',
    defaultChannels: ['Email', 'SMS'],
  },
  'trip.completed': {
    group: 'Customer',
    label: 'Trip Completed & Summary',
    description: 'Sends post-trip summary and thanks after trip closure.',
    defaultChannels: ['Email'],
  },
  'invoice.receipt': {
    group: 'Customer',
    label: 'Invoice or EBM Receipt',
    description: 'Sends tax-compliant RRA EBM invoice and payment breakdown.',
    defaultChannels: ['Email'],
  },
  'support.response': {
    group: 'Customer',
    label: 'Customer Support Responses',
    description: 'Replies sent from company support desk to customer tickets.',
    defaultChannels: ['Email'],
  },
  'dispatch.assigned': {
    group: 'Employee',
    label: 'New Dispatch Assignment',
    description: 'Notifies assigned driver immediately via In-App + optional Email/SMS.',
    defaultChannels: ['In-App', 'Email', 'SMS'],
  },
  'dispatch.accepted': {
    group: 'Employee',
    label: 'Driver Accepted Assignment',
    description: 'Alerts dispatch desk when a driver confirms mission acceptance.',
    defaultChannels: ['In-App', 'Email'],
  },
  'dispatch.rejected': {
    group: 'Employee',
    label: 'Driver Declined / Rejected Assignment',
    description: 'Urgent alert to dispatch desk when driver rejects and trip returns to queue.',
    defaultChannels: ['In-App', 'Email'],
  },
  'dispatch.changed': {
    group: 'Employee',
    label: 'Assignment Changed / Delayed',
    description: 'Alerts assigned driver and coordinator of flight delays or vehicle swaps.',
    defaultChannels: ['In-App', 'Email'],
  },
  'fleet.maintenance_reminder': {
    group: 'Employee',
    label: 'Maintenance & Inspection Reminders',
    description: 'Alerts fleet manager & mechanics about Contrôle Technique or service due dates.',
    defaultChannels: ['In-App', 'Email'],
  },
  'approval.requested': {
    group: 'Employee',
    label: 'Approval Requests',
    description: 'Alerts owner/manager when expense or refund approval is pending.',
    defaultChannels: ['In-App', 'Email'],
  },
  'report.operational': {
    group: 'Employee',
    label: 'Operational Reports',
    description: 'Scheduled daily/weekly dispatch and revenue digest for managers.',
    defaultChannels: ['Email'],
  },
  'platform.company_registered': {
    group: 'Platform User',
    label: 'New Company Registration',
    description: 'Welcome & onboarding verification message sent by ModokaLinka Platform.',
    defaultChannels: ['Email'],
  },
  'platform.subscription_invoice': {
    group: 'Platform User',
    label: 'Subscription Invoices',
    description: 'Monthly SaaS plan invoice sent to company billing owner.',
    defaultChannels: ['Email'],
  },
  'platform.subscription_expiring': {
    group: 'Platform User',
    label: 'Subscription Expiration Warning',
    description: 'Alerts tenant admins prior to trial or subscription grace period expiry.',
    defaultChannels: ['Email'],
  },
  'platform.payment_notice': {
    group: 'Platform User',
    label: 'Platform Payment Notifications',
    description: 'Confirms SaaS billing receipts or failed renewal attempts.',
    defaultChannels: ['Email'],
  },
  'platform.security_alert': {
    group: 'Platform User',
    label: 'Security & Login Alerts',
    description: 'Alerts admins on session revocations, password resets, or suspicious access.',
    defaultChannels: ['Email'],
  },
  'platform.announcement': {
    group: 'Platform User',
    label: 'Platform Announcements',
    description: 'Important service updates and scheduled maintenance windows from ModokaLinka.',
    defaultChannels: ['Email'],
  },
};

export function createDefaultCompanyTemplates(
  companyId: string,
  companyName: string
): CompanyEmailTemplate[] {
  const now = new Date().toISOString();
  const defs: Array<{
    event_key: NotificationEventKey;
    name: string;
    subject: string;
    body_html: string;
    body_text: string;
    variables: string[];
  }> = [
    {
      event_key: 'booking.request_received',
      name: 'Booking Request Received',
      subject: '[{{booking_id}}] We received your trip request with {{company_name}}',
      body_html:
        '<p>Hello {{recipient_name}},</p><p>Thank you for choosing <strong>{{company_name}}</strong>. We received your request for <strong>{{vehicle_model}}</strong> ({{service_type}}) from {{pickup_location}} to {{destination}} on {{start_date}}.</p><p>Booking Reference: <strong>{{booking_id}}</strong></p>',
      body_text:
        'Hello {{recipient_name}}, {{company_name}} received your request {{booking_id}} for {{vehicle_model}} ({{service_type}}) from {{pickup_location}} to {{destination}} on {{start_date}}.',
      variables: ['recipient_name', 'company_name', 'booking_id', 'vehicle_model', 'service_type', 'pickup_location', 'destination', 'start_date'],
    },
    {
      event_key: 'booking.confirmed',
      name: 'Booking Confirmation',
      subject: 'Confirmed: Your {{vehicle_model}} trip #{{booking_id}} ({{start_date}})',
      body_html:
        '<p>Hello {{recipient_name}},</p><p>Your reservation <strong>#{{booking_id}}</strong> with <strong>{{company_name}}</strong> is confirmed.</p><ul><li>Vehicle: {{vehicle_model}} ({{plate_number}})</li><li>Dates: {{start_date}} to {{end_date}}</li><li>Pickup: {{pickup_location}} ({{pickup_time}})</li><li>Destination: {{destination}}</li></ul>',
      body_text:
        'Confirmed #{{booking_id}}: {{vehicle_model}} ({{plate_number}}), {{start_date}} to {{end_date}}, pickup {{pickup_location}} at {{pickup_time}}, destination {{destination}}.',
      variables: ['recipient_name', 'company_name', 'booking_id', 'vehicle_model', 'plate_number', 'start_date', 'end_date', 'pickup_location', 'pickup_time', 'destination'],
    },
    {
      event_key: 'payment.confirmed',
      name: 'Payment Confirmation',
      subject: 'Payment received for Booking #{{booking_id}} — {{amount_rwf}}',
      body_html:
        '<p>Hello {{recipient_name}},</p><p>We confirmed your payment of <strong>{{amount_rwf}}</strong> via {{payment_method}} for booking <strong>#{{booking_id}}</strong>.</p>',
      body_text:
        'Payment of {{amount_rwf}} via {{payment_method}} confirmed for booking #{{booking_id}}.',
      variables: ['recipient_name', 'booking_id', 'amount_rwf', 'payment_method'],
    },
    {
      event_key: 'booking.cancelled',
      name: 'Cancellation Notification',
      subject: 'Booking #{{booking_id}} Cancelled — {{company_name}}',
      body_html:
        '<p>Hello {{recipient_name}},</p><p>Your booking <strong>#{{booking_id}}</strong> has been cancelled. Reason: {{reason}}</p>',
      body_text: 'Booking #{{booking_id}} has been cancelled. Reason: {{reason}}',
      variables: ['recipient_name', 'booking_id', 'reason'],
    },
    {
      event_key: 'dispatch.driver_en_route',
      name: 'Driver En Route Notification',
      subject: 'Driver {{driver_name}} is on the way for #{{booking_id}}',
      body_html:
        '<p>Hello {{recipient_name}},</p><p>Your chauffeur <strong>{{driver_name}}</strong> is now en route to <strong>{{pickup_location}}</strong> in {{vehicle_model}} ({{plate_number}}).</p>',
      body_text:
        'Driver {{driver_name}} is en route to {{pickup_location}} in {{vehicle_model}} ({{plate_number}}) for #{{booking_id}}.',
      variables: ['recipient_name', 'booking_id', 'driver_name', 'pickup_location', 'vehicle_model', 'plate_number'],
    },
    {
      event_key: 'dispatch.driver_arrived',
      name: 'Driver Arrived at Pickup',
      subject: 'Your driver has arrived at {{pickup_location}} (#{{booking_id}})',
      body_html:
        '<p>Hello {{recipient_name}},</p><p><strong>{{driver_name}}</strong> has arrived at {{pickup_location}} with {{vehicle_model}} (Plate: <strong>{{plate_number}}</strong>).</p>',
      body_text:
        '{{driver_name}} has arrived at {{pickup_location}} with {{vehicle_model}} ({{plate_number}}) for #{{booking_id}}.',
      variables: ['recipient_name', 'booking_id', 'driver_name', 'pickup_location', 'vehicle_model', 'plate_number'],
    },
    {
      event_key: 'trip.completed',
      name: 'Trip Completion & Receipt Summary',
      subject: 'Trip completed #{{booking_id}} — Thank you for riding with {{company_name}}',
      body_html:
        '<p>Hello {{recipient_name}},</p><p>Your trip <strong>#{{booking_id}}</strong> to {{destination}} is now complete. We appreciate riding with {{company_name}}.</p>',
      body_text:
        'Trip #{{booking_id}} to {{destination}} completed. Thank you for riding with {{company_name}}.',
      variables: ['recipient_name', 'company_name', 'booking_id', 'destination'],
    },
    {
      event_key: 'invoice.receipt',
      name: 'Invoice / EBM Receipt',
      subject: 'Official Receipt {{receipt_number}} for Booking #{{booking_id}}',
      body_html:
        '<p>Hello {{recipient_name}},</p><p>Here is your official receipt <strong>{{receipt_number}}</strong> for {{amount_rwf}} (Booking #{{booking_id}}).</p>',
      body_text: 'Receipt {{receipt_number}} for {{amount_rwf}} (Booking #{{booking_id}}).',
      variables: ['recipient_name', 'receipt_number', 'amount_rwf', 'booking_id'],
    },
    {
      event_key: 'dispatch.assigned',
      name: 'Driver Dispatch Assignment',
      subject: '[DISPATCH] New Assignment #{{booking_id}} — {{pickup_location}} ({{start_date}})',
      body_html:
        '<p>Hello {{driver_name}},</p><p>You have been assigned trip <strong>#{{booking_id}}</strong> ({{service_type}}).</p><ul><li>Vehicle: {{vehicle_model}} ({{plate_number}})</li><li>Pickup: {{pickup_location}} at {{pickup_time}}</li><li>Destination: {{destination}}</li></ul><p>Please open your ModokaLinka Driver Portal to <strong>Accept</strong> or <strong>Reject</strong>.</p>',
      body_text:
        'Hello {{driver_name}}, new assignment #{{booking_id}} ({{service_type}}) — {{vehicle_model}} ({{plate_number}}), pickup {{pickup_location}} at {{pickup_time}} -> {{destination}}. Accept or Reject in Driver Portal.',
      variables: ['driver_name', 'booking_id', 'service_type', 'vehicle_model', 'plate_number', 'pickup_location', 'pickup_time', 'destination', 'start_date'],
    },
    {
      event_key: 'dispatch.rejected',
      name: 'Driver Rejected Assignment Alert',
      subject: '[URGENT REASSIGN] Driver {{driver_name}} declined #{{booking_id}}',
      body_html:
        '<p>Dispatch Team,</p><p><strong>{{driver_name}}</strong> declined assignment for booking <strong>#{{booking_id}}</strong>.</p><p>Reason: <em>{{reason}}</em></p><p>This booking has returned to the Dispatch Queue for immediate reassignment.</p>',
      body_text:
        'URGENT: {{driver_name}} declined #{{booking_id}}. Reason: {{reason}}. Returned to Dispatch Queue.',
      variables: ['driver_name', 'booking_id', 'reason'],
    },
    {
      event_key: 'dispatch.accepted',
      name: 'Driver Accepted Assignment',
      subject: '[CONFIRMED] {{driver_name}} accepted trip #{{booking_id}}',
      body_html:
        '<p>Dispatch Team,</p><p><strong>{{driver_name}}</strong> accepted booking <strong>#{{booking_id}}</strong> with {{vehicle_model}} ({{plate_number}}).</p>',
      body_text: '{{driver_name}} accepted #{{booking_id}} ({{vehicle_model}} / {{plate_number}}).',
      variables: ['driver_name', 'booking_id', 'vehicle_model', 'plate_number'],
    },
    {
      event_key: 'fleet.maintenance_reminder',
      name: 'Maintenance & Inspection Reminder',
      subject: 'Maintenance Alert: {{vehicle_model}} ({{plate_number}})',
      body_html:
        '<p>Fleet Team,</p><p>Vehicle <strong>{{vehicle_model}} ({{plate_number}})</strong> requires attention: {{reason}}.</p>',
      body_text: 'Maintenance alert for {{vehicle_model}} ({{plate_number}}): {{reason}}.',
      variables: ['vehicle_model', 'plate_number', 'reason'],
    },
    {
      event_key: 'platform.subscription_invoice',
      name: 'Platform Subscription Notice',
      subject: 'ModokaLinka SaaS Invoice for {{company_name}}',
      body_html:
        '<p>Hello {{recipient_name}},</p><p>Your ModokaLinka subscription invoice for <strong>{{company_name}}</strong> ({{amount_rwf}}) is ready.</p>',
      body_text: 'ModokaLinka SaaS invoice for {{company_name}}: {{amount_rwf}}.',
      variables: ['recipient_name', 'company_name', 'amount_rwf'],
    },
  ];

  return defs.map((d) => ({
    id: `tpl-${companyId}-${d.event_key.replace(/\./g, '-')}`,
    company_id: companyId,
    event_key: d.event_key,
    recipient_group: EVENT_METADATA[d.event_key].group,
    name: `${d.name} (${companyName})`,
    subject: d.subject,
    body_html: d.body_html,
    body_text: d.body_text,
    variables: d.variables,
    is_active: true,
    updated_at: now,
  }));
}

export function createDefaultNotificationRules(companyId: string): CompanyNotificationRule[] {
  const now = new Date().toISOString();
  return (Object.keys(EVENT_METADATA) as NotificationEventKey[]).map((eventKey) => {
    const meta = EVENT_METADATA[eventKey];
    return {
      id: `rule-${companyId}-${eventKey.replace(/\./g, '-')}`,
      company_id: companyId,
      event_key: eventKey,
      recipient_group: meta.group,
      label: meta.label,
      description: meta.description,
      enabled: true,
      channels: [...meta.defaultChannels],
      template_id: `tpl-${companyId}-${eventKey.replace(/\./g, '-')}`,
      updated_at: now,
    };
  });
}

export function buildEmailDeliveryRecord(params: {
  companyId: string;
  companyName: string;
  settings?: Partial<CompanySettings>;
  eventKey: NotificationEventKey;
  recipientGroup: RecipientGroup;
  recipientName: string;
  recipientEmail: string;
  subject: string;
  bodyPreview: string;
  bookingId?: string;
  assignmentId?: string;
  status?: EmailDeliveryRecord['status'];
  errorMessage?: string;
  provider?: EmailDeliveryRecord['provider'];
  providerMessageId?: string;
}): EmailDeliveryRecord {
  const now = new Date().toISOString();
  const identity = validateSenderIdentity(
    params.settings?.company_email_config,
    params.companyName
  );
  const status = params.status || 'Queued';

  return {
    id: generateUniqueId('eml'),
    company_id: params.companyId,
    event_key: params.eventKey,
    recipient_group: params.recipientGroup,
    recipient_name: params.recipientName,
    recipient_email: params.recipientEmail,
    sender_display: identity.senderDisplay,
    sender_address: identity.senderAddress,
    reply_to_email: identity.replyToEmail,
    subject: redactSensitiveEmailFields(params.subject),
    body_preview: redactSensitiveEmailFields(params.bodyPreview).slice(0, 260),
    status,
    provider: params.provider || identity.provider,
    provider_message_id: params.providerMessageId,
    booking_id: params.bookingId,
    assignment_id: params.assignmentId,
    retry_count: 0,
    max_retries: 3,
    next_retry_at:
      status === 'Failed' || status === 'Queued'
        ? new Date(Date.now() + 5 * 60 * 1000).toISOString()
        : undefined,
    error_message: params.errorMessage,
    created_at: now,
    updated_at: now,
  };
}

export function resolveNotificationDispatchPlan(params: {
  companyId: string;
  companyName: string;
  eventKey: NotificationEventKey;
  recipientName: string;
  recipientEmail?: string;
  variables: Record<string, string | number | undefined>;
  rules: CompanyNotificationRule[];
  templates: CompanyEmailTemplate[];
  settings?: Partial<CompanySettings>;
  bookingId?: string;
  assignmentId?: string;
}): {
  shouldSendEmail: boolean;
  shouldSendInApp: boolean;
  shouldSendSms: boolean;
  skippedReason?: string;
  rendered?: { subject: string; bodyText: string; bodyHtml: string };
  deliveryRecord?: EmailDeliveryRecord;
} {
  const meta = EVENT_METADATA[params.eventKey];
  const rule = params.rules.find((r) => r.event_key === params.eventKey);
  const enabled = rule ? rule.enabled : true;
  const channels = rule ? rule.channels : meta.defaultChannels;

  if (!enabled) {
    return {
      shouldSendEmail: false,
      shouldSendInApp: false,
      shouldSendSms: false,
      skippedReason: `Rule disabled for ${params.eventKey}`,
    };
  }

  const shouldSendInApp = channels.includes('In-App');
  const shouldSendSms = channels.includes('SMS');
  const wantsEmail = channels.includes('Email');

  if (!wantsEmail) {
    return {
      shouldSendEmail: false,
      shouldSendInApp,
      shouldSendSms,
    };
  }

  const recipientEmail = (params.recipientEmail || '').trim();
  if (!recipientEmail || !recipientEmail.includes('@')) {
    return {
      shouldSendEmail: false,
      shouldSendInApp,
      shouldSendSms,
      skippedReason: 'Recipient email address missing or invalid',
    };
  }

  const optedOut = isRecipientOptedOut(
    recipientEmail,
    params.eventKey,
    meta.group,
    params.settings?.email_opt_outs || []
  );
  if (optedOut) {
    return {
      shouldSendEmail: false,
      shouldSendInApp,
      shouldSendSms,
      skippedReason: `Recipient ${recipientEmail} opted out of ${meta.group} emails`,
    };
  }

  const emailConfig = params.settings?.company_email_config;
  if (
    emailConfig &&
    emailConfig.monthly_email_limit > 0 &&
    emailConfig.monthly_emails_sent >= emailConfig.monthly_email_limit
  ) {
    const blockedRecord = buildEmailDeliveryRecord({
      companyId: params.companyId,
      companyName: params.companyName,
      settings: params.settings,
      eventKey: params.eventKey,
      recipientGroup: meta.group,
      recipientName: params.recipientName,
      recipientEmail,
      subject: `[Quota Held] ${meta.label}`,
      bodyPreview: 'Monthly email quota reached; queued until quota resets or upgrades.',
      bookingId: params.bookingId,
      assignmentId: params.assignmentId,
      status: 'Queued',
      errorMessage: 'Monthly email quota reached',
    });
    return {
      shouldSendEmail: false,
      shouldSendInApp,
      shouldSendSms,
      skippedReason: 'Monthly email quota reached',
      deliveryRecord: blockedRecord,
    };
  }

  const matchingTemplate =
    params.templates.find((t) => t.event_key === params.eventKey && t.is_active) ||
    createDefaultCompanyTemplates(params.companyId, params.companyName).find(
      (t) => t.event_key === params.eventKey
    ) || {
      subject: `${meta.label} — ${params.companyName}`,
      body_html: `<p>${meta.description}</p>`,
      body_text: meta.description,
    };

  const rendered = renderBrandedTemplate({
    template: matchingTemplate,
    variables: {
      recipient_name: params.recipientName,
      company_name: params.companyName,
      ...params.variables,
    },
    companyName: params.companyName,
    branding: params.settings?.company_email_config,
  });

  const deliveryRecord = buildEmailDeliveryRecord({
    companyId: params.companyId,
    companyName: params.companyName,
    settings: params.settings,
    eventKey: params.eventKey,
    recipientGroup: meta.group,
    recipientName: params.recipientName,
    recipientEmail,
    subject: rendered.subject,
    bodyPreview: rendered.bodyText,
    bookingId: params.bookingId,
    assignmentId: params.assignmentId,
    status: 'Queued',
  });

  return {
    shouldSendEmail: true,
    shouldSendInApp,
    shouldSendSms,
    rendered,
    deliveryRecord,
  };
}
