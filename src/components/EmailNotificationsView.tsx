import React, { useMemo, useState } from 'react';
import {
  Company,
  CompanyEmailIdentityConfig,
  CompanyEmailTemplate,
  CompanyNotificationRule,
  CompanySettings,
  EmailDeliveryRecord,
  EmailDeliveryStatus,
  NotificationChannel,
  NotificationEventKey,
  RecipientEmailPreference,
  RecipientGroup,
} from '../types';
import {
  DEFAULT_PLATFORM_SENDER_ADDRESS,
  renderBrandedTemplate,
  validateSenderIdentity,
} from '../services/notificationEngine';
import { useI18n } from '../utils/i18n';
import { ModalShell } from './ModalShell';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Eye,
  Mail,
  Palette,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sliders,
} from 'lucide-react';

interface EmailNotificationsViewProps {
  currentCompany: Company;
  settings: CompanySettings;
  emailLogs: EmailDeliveryRecord[];
  rules: CompanyNotificationRule[];
  templates: CompanyEmailTemplate[];
  onSaveTemplate: (template: CompanyEmailTemplate) => void;
  onUpdateRule: (
    ruleId: string,
    updates: Partial<Pick<CompanyNotificationRule, 'enabled' | 'channels'>>
  ) => void;
  onSendEmailOrTest: (params: {
    to: string;
    recipientName: string;
    eventKey: NotificationEventKey;
    subject: string;
    htmlBody: string;
    textBody: string;
    isTest?: boolean;
  }) => Promise<{ ok: boolean; delivery: EmailDeliveryRecord; message: string }>;
  onRetryEmail: (logId: string) => Promise<{ ok: boolean; message: string }>;
  onUpdateOptOut: (pref: RecipientEmailPreference) => void;
  onUpdateCompanySettings: (updates: Partial<CompanySettings>) => void;
}

const inputCls =
  'w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white outline-none focus:border-emerald-500 transition-colors';

const DELIVERY_BADGE_CLS: Record<EmailDeliveryStatus, string> = {
  Queued: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300',
  Sent: 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300',
  Delivered: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  Opened: 'bg-teal-50 dark:bg-teal-500/15 text-teal-700 dark:text-teal-300',
  Bounced: 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300',
  Failed: 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300',
};

const ALL_CHANNELS: NotificationChannel[] = ['In-App', 'Email', 'SMS', 'WhatsApp'];

export const EmailNotificationsView: React.FC<EmailNotificationsViewProps> = ({
  currentCompany,
  settings,
  emailLogs,
  rules,
  templates,
  onSaveTemplate,
  onUpdateRule,
  onSendEmailOrTest,
  onRetryEmail,
  onUpdateOptOut,
  onUpdateCompanySettings,
}) => {
  const { tr } = useI18n();
  const [subTab, setSubTab] = useState<'logs' | 'rules' | 'templates' | 'identity'>('logs');
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Tab 1: Delivery Logs & Opt-Out
  const [logStatusFilter, setLogStatusFilter] = useState<string>('All');
  const [logGroupFilter, setLogGroupFilter] = useState<string>('All');
  const [logSearch, setLogSearch] = useState('');
  const [retryingId, setRetryingId] = useState<string | null>(null);

  // Send Test Email Modal
  const [isTestModalOpen, setIsTestModalOpen] = useState(false);
  const [testToEmail, setTestToEmail] = useState(currentCompany.email || '');
  const [testRecipientName, setTestRecipientName] = useState(currentCompany.owner_name || 'Operations Desk');
  const [testEventKey, setTestEventKey] = useState<NotificationEventKey>('booking.confirmed');
  const [sendingTest, setSendingTest] = useState(false);

  // Opt-out Manager Input
  const [optOutEmail, setOptOutEmail] = useState('');
  const [optOutGroup, setOptOutGroup] = useState<RecipientGroup>('Customer');

  // Tab 3: Templates Editor
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(templates[0]?.id || '');
  const activeTemplate = useMemo(
    () => templates.find((t) => t.id === selectedTemplateId) || templates[0] || null,
    [templates, selectedTemplateId]
  );
  const [draftSubject, setDraftSubject] = useState(activeTemplate?.subject || '');
  const [draftHtml, setDraftHtml] = useState(activeTemplate?.body_html || '');
  const [draftText, setDraftText] = useState(activeTemplate?.body_text || '');

  const handleSelectTemplate = (tpl: CompanyEmailTemplate) => {
    setSelectedTemplateId(tpl.id);
    setDraftSubject(tpl.subject);
    setDraftHtml(tpl.body_html);
    setDraftText(tpl.body_text);
  };

  // Tab 4: Sender Identity & Quota State
  const emailCfg: Partial<CompanyEmailIdentityConfig> = settings.company_email_config || {};
  const [senderDisplay, setSenderDisplay] = useState(emailCfg.sender_display_name || currentCompany.name);
  const [replyToEmail, setReplyToEmail] = useState(emailCfg.reply_to_email || currentCompany.email);
  const [customDomain, setCustomDomain] = useState(emailCfg.custom_domain || '');
  const [verifiedAddress, setVerifiedAddress] = useState(emailCfg.verified_sender_address || '');
  const [domainStatus, setDomainStatus] = useState<CompanyEmailIdentityConfig['domain_verification_status']>(
    emailCfg.domain_verification_status || 'Unverified'
  );
  const [brandColor, setBrandColor] = useState(emailCfg.brand_color || '#059669');
  const [footerText, setFooterText] = useState(
    emailCfg.email_footer_text || `${currentCompany.name} · Powered by ModokaLinka`
  );

  const showToast = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const identityPreview = useMemo(
    () =>
      validateSenderIdentity(
        {
          sender_display_name: senderDisplay,
          reply_to_email: replyToEmail,
          custom_domain: customDomain,
          verified_sender_address: verifiedAddress,
          domain_verification_status: domainStatus,
        },
        currentCompany.name,
        currentCompany.email
      ),
    [senderDisplay, replyToEmail, customDomain, verifiedAddress, domainStatus, currentCompany]
  );

  const metrics = useMemo(() => {
    const total = emailLogs.length;
    const delivered = emailLogs.filter((l) => l.status === 'Delivered' || l.status === 'Sent').length;
    const opened = emailLogs.filter((l) => l.status === 'Opened').length;
    const failed = emailLogs.filter((l) => l.status === 'Failed' || l.status === 'Bounced').length;
    return { total, delivered, opened, failed };
  }, [emailLogs]);

  const filteredLogs = useMemo(() => {
    return emailLogs.filter((l) => {
      if (logStatusFilter !== 'All' && l.status !== logStatusFilter) return false;
      if (logGroupFilter !== 'All' && l.recipient_group !== logGroupFilter) return false;
      if (logSearch.trim()) {
        const q = logSearch.toLowerCase();
        return (
          l.recipient_email.toLowerCase().includes(q) ||
          l.recipient_name.toLowerCase().includes(q) ||
          l.subject.toLowerCase().includes(q) ||
          (l.booking_id || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [emailLogs, logStatusFilter, logGroupFilter, logSearch]);

  const rulesByGroup = useMemo(() => {
    const groups: Record<RecipientGroup, CompanyNotificationRule[]> = {
      Customer: [],
      Employee: [],
      'Platform User': [],
    };
    for (const r of rules) {
      groups[r.recipient_group].push(r);
    }
    return groups;
  }, [rules]);

  const templateRenderedPreview = useMemo(() => {
    if (!activeTemplate) return null;
    return renderBrandedTemplate({
      template: {
        subject: draftSubject || activeTemplate.subject,
        body_html: draftHtml || activeTemplate.body_html,
        body_text: draftText || activeTemplate.body_text,
      },
      variables: {
        recipient_name: 'Claire Uwimana',
        company_name: currentCompany.name,
        booking_id: 'BK-9921',
        vehicle_model: 'Toyota Land Cruiser Prado TXL',
        plate_number: 'RAD 412B',
        service_type: 'Airport Pickup',
        pickup_location: 'Kigali International Airport (KGL)',
        pickup_time: '14:30',
        destination: 'Kigali Marriott Hotel',
        start_date: '2026-12-10',
        end_date: '2026-12-12',
        driver_name: 'Jean-Paul Habimana',
        amount_rwf: '180,000 RWF',
        payment_method: 'MTN Mobile Money',
        receipt_number: 'SAMPLE-EBM-0001',
        reason: 'Schedule confirmed',
      },
      companyName: currentCompany.name,
      branding: {
        brand_color: brandColor,
        email_footer_text: footerText,
      },
    });
  }, [activeTemplate, draftSubject, draftHtml, draftText, currentCompany.name, brandColor, footerText]);

  const handleSendTestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testToEmail.trim()) return;
    setSendingTest(true);
    const tpl =
      templates.find((t) => t.event_key === testEventKey) ||
      templates[0];
    const rendered = renderBrandedTemplate({
      template: tpl || {
        subject: `[TEST] ${currentCompany.name} Communication Check`,
        body_html: '<p>Hello {{recipient_name}}, your ModokaLinka notification engine is active.</p>',
        body_text: 'Hello {{recipient_name}}, your ModokaLinka notification engine is active.',
      },
      variables: {
        recipient_name: testRecipientName || 'Operations',
        company_name: currentCompany.name,
        booking_id: 'TEST-101',
        vehicle_model: 'Toyota RAV4 Hybrid',
        plate_number: 'RAD 700K',
        service_type: 'Airport Pickup',
        pickup_location: 'Kigali International Airport',
        pickup_time: '15:00',
        destination: 'Kigali Serena Hotel',
        start_date: new Date().toISOString().slice(0, 10),
        end_date: new Date().toISOString().slice(0, 10),
        driver_name: 'Emmanuel Nshuti',
        amount_rwf: '85,000 RWF',
        payment_method: 'MTN Mobile Money',
        receipt_number: 'EBM-TEST-01',
        reason: 'Test diagnostic dispatch',
      },
      companyName: currentCompany.name,
      branding: settings.company_email_config,
    });

    const res = await onSendEmailOrTest({
      to: testToEmail.trim(),
      recipientName: testRecipientName.trim() || testToEmail.trim(),
      eventKey: testEventKey,
      subject: `[TEST] ${rendered.subject}`,
      htmlBody: rendered.bodyHtml,
      textBody: rendered.bodyText,
      isTest: true,
    });
    setSendingTest(false);
    setIsTestModalOpen(false);
    showToast(res.ok ? 'ok' : 'err', res.message);
  };

  const quotaLimit = emailCfg.monthly_email_limit || 2500;
  const quotaSent = emailCfg.monthly_emails_sent || emailLogs.length;
  const quotaPct = Math.min(100, Math.round((quotaSent / Math.max(1, quotaLimit)) * 100));

  return (
    <div className="space-y-6">
      {toast && (
        <div
          className={`px-4 py-3 rounded-xl text-sm font-medium flex items-center gap-2 border ${
            toast.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200'
          }`}
        >
          {toast.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Page Title & Action */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="kf-page-title text-[30px] sm:text-[38px] text-[#111B21] dark:text-white">
            {tr('Email & Notification Engine')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Event-driven branded emails for Customers, Company Employees, and Platform Users
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsTestModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold accent-bg hover:opacity-95 shadow-xs cursor-pointer"
        >
          <Send className="w-4 h-4" />
          <span>Send Test Email</span>
        </button>
      </div>

      {/* Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-4 kf-card">
          <div className="text-xs text-slate-500 dark:text-slate-400">Logged Emails</div>
          <div className="kf-kpi-number text-2xl text-slate-900 dark:text-white mt-1 tabular-nums">
            {metrics.total}
          </div>
        </div>
        <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-4 kf-card">
          <div className="text-xs text-slate-500 dark:text-slate-400">Sent / Delivered</div>
          <div className="kf-kpi-number text-2xl text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {metrics.delivered}
          </div>
        </div>
        <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-4 kf-card">
          <div className="text-xs text-slate-500 dark:text-slate-400">Opened</div>
          <div className="kf-kpi-number text-2xl text-blue-600 dark:text-blue-400 mt-1 tabular-nums">
            {metrics.opened}
          </div>
        </div>
        <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-4 kf-card">
          <div className="text-xs text-slate-500 dark:text-slate-400">Failed / Bounced</div>
          <div className="kf-kpi-number text-2xl text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
            {metrics.failed}
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200/80 dark:border-slate-700/75 pb-3">
        {(
          [
            { id: 'logs', label: 'Delivery Logs & Queue', icon: Mail },
            { id: 'rules', label: 'Event Notification Rules', icon: Sliders },
            { id: 'templates', label: 'Branded Templates', icon: Palette },
            { id: 'identity', label: 'Sender Identity & Quota', icon: ShieldCheck },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                isActive
                  ? 'accent-bg shadow-xs'
                  : 'bg-white dark:bg-[#1a2438] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: DELIVERY LOGS & OPT-OUT */}
      {subTab === 'logs' && (
        <div className="space-y-5">
          <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl overflow-hidden kf-card">
            <div className="p-4 border-b border-slate-200/80 dark:border-slate-700/75 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={logStatusFilter}
                  onChange={(e) => setLogStatusFilter(e.target.value)}
                  className="bg-slate-50 dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white outline-none"
                >
                  <option value="All">All Statuses</option>
                  {(['Queued', 'Sent', 'Delivered', 'Opened', 'Bounced', 'Failed'] as EmailDeliveryStatus[]).map(
                    (s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    )
                  )}
                </select>

                <select
                  value={logGroupFilter}
                  onChange={(e) => setLogGroupFilter(e.target.value)}
                  className="bg-slate-50 dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white outline-none"
                >
                  <option value="All">All Recipient Groups</option>
                  <option value="Customer">Customers</option>
                  <option value="Employee">Company Employees</option>
                  <option value="Platform User">Platform Users</option>
                </select>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Search email, subject, booking..."
                  className="w-full bg-slate-50 dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white outline-none"
                />
              </div>
            </div>

            {filteredLogs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No email delivery records match these filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm min-w-[760px]">
                  <thead>
                    <tr className="bg-slate-50/80 dark:bg-[#151e30] border-b border-slate-200 dark:border-slate-700/75 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-4">Recipient & Group</th>
                      <th className="py-3 px-4">Event & Subject</th>
                      <th className="py-3 px-4">Sender</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50 text-xs">
                    {filteredLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {log.recipient_name}
                          </div>
                          <div className="font-mono text-slate-500 dark:text-slate-400">
                            {log.recipient_email}
                          </div>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {log.recipient_group}
                          </span>
                        </td>
                        <td className="py-3 px-4 max-w-xs">
                          <div className="font-semibold text-slate-900 dark:text-white truncate">
                            {log.subject}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {log.event_key}
                            {log.booking_id ? ` · #${log.booking_id}` : ''}
                          </div>
                          {log.error_message && (
                            <div className="text-rose-600 dark:text-rose-400 mt-0.5 truncate">
                              {log.error_message}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-slate-800 dark:text-slate-200 font-medium">
                            {log.sender_display}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {log.sender_address}
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-md font-semibold ${
                              DELIVERY_BADGE_CLS[log.status]
                            }`}
                          >
                            {log.status}
                          </span>
                          {log.retry_count > 0 && (
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              Retries: {log.retry_count}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {(log.status === 'Failed' || log.status === 'Bounced' || log.status === 'Queued') && (
                            <button
                              type="button"
                              disabled={retryingId === log.id}
                              onClick={async () => {
                                setRetryingId(log.id);
                                const res = await onRetryEmail(log.id);
                                setRetryingId(null);
                                showToast(res.ok ? 'ok' : 'err', res.message);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                            >
                              <RefreshCw
                                className={`w-3 h-3 ${retryingId === log.id ? 'animate-spin' : ''}`}
                              />
                              <span>Retry</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Recipient Opt-Out Manager */}
          <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-5 space-y-4 kf-card">
            <div className="flex items-center gap-2">
              <Ban className="w-4 h-4 text-rose-500" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Recipient Email Opt-Out Preferences
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="email"
                value={optOutEmail}
                onChange={(e) => setOptOutEmail(e.target.value)}
                placeholder="recipient@example.com"
                className="flex-1 min-w-[220px] bg-slate-50 dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs text-slate-900 dark:text-white outline-none"
              />
              <select
                value={optOutGroup}
                onChange={(e) => setOptOutGroup(e.target.value as RecipientGroup)}
                className="bg-slate-50 dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white outline-none"
              >
                <option value="Customer">Customer Emails</option>
                <option value="Employee">Employee Emails</option>
                <option value="Platform User">Platform Emails</option>
              </select>
              <button
                type="button"
                disabled={!optOutEmail.includes('@')}
                onClick={() => {
                  onUpdateOptOut({
                    email: optOutEmail.trim().toLowerCase(),
                    opted_out_categories: [optOutGroup],
                    updated_at: new Date().toISOString(),
                  });
                  setOptOutEmail('');
                  showToast('ok', `Added opt-out rule for ${optOutGroup} emails.`);
                }}
                className="px-4 py-2 rounded-xl border border-rose-200 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                Opt Out Recipient
              </button>
            </div>

            {(settings.email_opt_outs || []).length > 0 && (
              <div className="divide-y divide-slate-100 dark:divide-slate-700/50 border border-slate-200/80 dark:border-slate-700/75 rounded-xl">
                {(settings.email_opt_outs || []).map((pref) => (
                  <div
                    key={pref.email}
                    className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        {pref.email}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 ml-2">
                        Blocked: {pref.opted_out_categories.join(', ') || 'None'}
                      </span>
                    </div>
                    {pref.opted_out_categories.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateOptOut({
                            email: pref.email,
                            opted_out_categories: [],
                            updated_at: new Date().toISOString(),
                          })
                        }
                        className="accent-text font-semibold hover:underline cursor-pointer"
                      >
                        Re-subscribe
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: EVENT NOTIFICATION RULES MATRIX */}
      {subTab === 'rules' && (
        <div className="space-y-5">
          {(['Customer', 'Employee', 'Platform User'] as RecipientGroup[]).map((group) => {
            const list = rulesByGroup[group] || [];
            return (
              <div
                key={group}
                className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl overflow-hidden kf-card"
              >
                <div className="px-5 py-3.5 bg-slate-50/80 dark:bg-[#151e30] border-b border-slate-200/80 dark:border-slate-700/75 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {group === 'Customer'
                        ? '1. Customer Communications'
                        : group === 'Employee'
                        ? '2. Company Employee Alerts'
                        : '3. ModokaLinka Platform Notices'}
                    </h3>
                  </div>
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {list.length} events
                  </span>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-700/50">
                  {list.map((rule) => (
                    <div
                      key={rule.id}
                      className="px-5 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {rule.label}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400">
                            {rule.event_key}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {rule.description}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 shrink-0 text-xs">
                        <div className="flex items-center gap-1.5">
                          {ALL_CHANNELS.map((ch) => {
                            const has = rule.channels.includes(ch);
                            return (
                              <button
                                key={ch}
                                type="button"
                                onClick={() => {
                                  const nextChannels = has
                                    ? rule.channels.filter((c) => c !== ch)
                                    : [...rule.channels, ch];
                                  onUpdateRule(rule.id, { channels: nextChannels });
                                }}
                                className={`px-2.5 py-1 rounded-lg border font-medium transition-colors cursor-pointer ${
                                  has
                                    ? 'accent-tint accent-border text-slate-900 dark:text-white font-semibold'
                                    : 'bg-white dark:bg-[#151e30] border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {ch}
                              </button>
                            );
                          })}
                        </div>

                        <label className="inline-flex items-center gap-1.5 cursor-pointer pl-2 border-l border-slate-200 dark:border-slate-700">
                          <input
                            type="checkbox"
                            checked={rule.enabled}
                            onChange={(e) => onUpdateRule(rule.id, { enabled: e.target.checked })}
                            className="w-4 h-4 accent-emerald-600 rounded"
                          />
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {rule.enabled ? 'Active' : 'Muted'}
                          </span>
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: BRANDED TEMPLATES EDITOR */}
      {subTab === 'templates' && activeTemplate && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Template List */}
          <div className="lg:col-span-4 bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl overflow-hidden kf-card">
            <div className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-700/75 font-bold text-sm text-slate-900 dark:text-white">
              Branded Templates ({templates.length})
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-700/50 max-h-[540px] overflow-y-auto">
              {templates.map((tpl) => {
                const isSelected = tpl.id === activeTemplate.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleSelectTemplate(tpl)}
                    className={`w-full text-left px-4 py-3 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-emerald-50/70 dark:bg-emerald-500/10 border-l-4 border-l-emerald-600'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {tpl.name}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                      {tpl.event_key} · {tpl.recipient_group}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Editor + Live Sanitized Preview */}
          <div className="lg:col-span-8 space-y-5">
            <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-5 space-y-4 kf-card">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-slate-700/75">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {activeTemplate.name}
                  </h3>
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    Event: {activeTemplate.event_key}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onSaveTemplate({
                      ...activeTemplate,
                      subject: draftSubject,
                      body_html: draftHtml,
                      body_text: draftText,
                      updated_at: new Date().toISOString(),
                    });
                    showToast('ok', `Saved template "${activeTemplate.name}".`);
                  }}
                  className="px-4 py-2 rounded-xl accent-bg text-xs font-bold hover:opacity-95 cursor-pointer"
                >
                  Save Template
                </button>
              </div>

              {/* Click-to-insert Variable Chips */}
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Insert dynamic variable into HTML body:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeTemplate.variables.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setDraftHtml((prev) => `${prev} {{${v}}}`)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 font-mono text-[11px] text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {`{{${v}}}`}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Email Subject Line
                </label>
                <input
                  type="text"
                  value={draftSubject}
                  onChange={(e) => setDraftSubject(e.target.value)}
                  className={inputCls}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Branded Body Content (HTML with HTML-escaped variable interpolation)
                </label>
                <textarea
                  rows={4}
                  value={draftHtml}
                  onChange={(e) => setDraftHtml(e.target.value)}
                  className={`${inputCls} font-mono text-xs`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Plain-Text Fallback
                </label>
                <textarea
                  rows={2}
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  className={`${inputCls} font-mono text-xs`}
                />
              </div>
            </div>

            {/* Live Branded Email Preview */}
            {templateRenderedPreview && (
              <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-5 space-y-3 kf-card">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                  <Eye className="w-4 h-4 accent-text" />
                  <span>Live Branded Preview</span>
                </div>

                <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden bg-slate-50 dark:bg-[#151e30]">
                  <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-700 text-xs space-y-0.5">
                    <div>
                      <span className="text-slate-500">From:</span>{' '}
                      <strong className="text-slate-900 dark:text-white">
                        {identityPreview.senderDisplay}
                      </strong>{' '}
                      <span className="font-mono text-slate-500">&lt;{identityPreview.senderAddress}&gt;</span>
                    </div>
                    <div>
                      <span className="text-slate-500">Subject:</span>{' '}
                      <strong className="text-slate-900 dark:text-white">
                        {templateRenderedPreview.subject}
                      </strong>
                    </div>
                  </div>

                  <div className="p-4">
                    <div className="max-w-lg mx-auto bg-white border border-slate-200 rounded-xl overflow-hidden text-slate-900">
                      <div
                        className="px-5 py-3.5 text-white font-bold text-base"
                        style={{ backgroundColor: brandColor }}
                      >
                        {currentCompany.name}
                      </div>
                      <div className="p-5 text-xs leading-relaxed whitespace-pre-wrap text-slate-700">
                        {templateRenderedPreview.bodyText}
                      </div>
                      <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500">
                        {footerText}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: SENDER IDENTITY & QUOTA */}
      {subTab === 'identity' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onUpdateCompanySettings({
                company_email_config: {
                  sender_display_name: senderDisplay.trim() || currentCompany.name,
                  reply_to_email: replyToEmail.trim() || currentCompany.email,
                  custom_domain: customDomain.trim() || undefined,
                  verified_sender_address: verifiedAddress.trim() || DEFAULT_PLATFORM_SENDER_ADDRESS,
                  domain_verification_status: domainStatus,
                  brand_color: brandColor,
                  email_footer_text: footerText,
                  monthly_email_limit: quotaLimit,
                  monthly_emails_sent: quotaSent,
                },
              });
              showToast('ok', 'Email sender identity & branding saved.');
            }}
            className="lg:col-span-7 bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-5 space-y-4 kf-card"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white pb-2.5 border-b border-slate-200/80 dark:border-slate-700/75">
              Company Sender Identity & Anti-Spoofing Policy
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Sender Display Name
                </label>
                <input
                  type="text"
                  value={senderDisplay}
                  onChange={(e) => setSenderDisplay(e.target.value)}
                  className={inputCls}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Reply-To Email Address
                </label>
                <input
                  type="email"
                  value={replyToEmail}
                  onChange={(e) => setReplyToEmail(e.target.value)}
                  className={inputCls}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Custom Domain (optional)
                </label>
                <input
                  type="text"
                  value={customDomain}
                  onChange={(e) => setCustomDomain(e.target.value)}
                  placeholder="e.g. kigalifleet.rw"
                  className={`${inputCls} font-mono`}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  DNS Verification Status
                </label>
                <select
                  value={domainStatus}
                  onChange={(e) =>
                    setDomainStatus(e.target.value as CompanyEmailIdentityConfig['domain_verification_status'])
                  }
                  className={inputCls}
                >
                  <option value="Unverified">Unverified (Uses Platform Sender)</option>
                  <option value="Pending DNS">Pending SPF / DKIM Check</option>
                  <option value="Verified">Verified Custom Domain</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Custom Sender Address
                </label>
                <input
                  type="email"
                  value={verifiedAddress}
                  onChange={(e) => setVerifiedAddress(e.target.value)}
                  placeholder="bookings@yourdomain.rw"
                  className={`${inputCls} font-mono`}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Header Brand Color
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={brandColor}
                    onChange={(e) => setBrandColor(e.target.value)}
                    className="h-10 w-14 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={brandColor}
                    onChange={(e) => setBrandColor(e.target.value)}
                    className={`${inputCls} font-mono`}
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Email Footer Text
              </label>
              <input
                type="text"
                value={footerText}
                onChange={(e) => setFooterText(e.target.value)}
                className={inputCls}
              />
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl accent-bg text-sm font-bold hover:opacity-95 cursor-pointer"
              >
                Save Identity & Branding
              </button>
            </div>
          </form>

          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-5 space-y-3 kf-card">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                Effective Outgoing Envelope
              </h4>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#151e30] border border-slate-200/80 dark:border-slate-700/75 text-xs space-y-1.5">
                <div>
                  <span className="text-slate-500">From:</span>{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {identityPreview.senderDisplay} &lt;{identityPreview.senderAddress}&gt;
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">Reply-To:</span>{' '}
                  <span className="font-mono text-slate-800 dark:text-slate-200">
                    {identityPreview.replyToEmail}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Relay:</span>{' '}
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {identityPreview.provider}
                  </span>
                </div>
              </div>
              {identityPreview.antiSpoofingEnforced && (
                <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 p-3 rounded-xl">
                  Anti-spoofing active: Because your custom domain is not Verified yet, emails send from{' '}
                  <strong className="font-mono">{DEFAULT_PLATFORM_SENDER_ADDRESS}</strong> with your Reply-To
                  header.
                </p>
              )}
            </div>

            <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl p-5 space-y-3 kf-card">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Monthly Email Quota
                </h4>
                <span className="font-mono text-xs font-bold tabular-nums text-slate-700 dark:text-slate-200">
                  {quotaSent.toLocaleString()} / {quotaLimit.toLocaleString()}
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${quotaPct}%`, backgroundColor: brandColor }}
                />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {quotaPct}% of monthly tenant transactional email capacity used.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Send Test Email Modal */}
      <ModalShell
        isOpen={isTestModalOpen}
        onClose={() => setIsTestModalOpen(false)}
        maxWidthClass="max-w-md"
        asForm
        onSubmit={handleSendTestSubmit}
        icon={<Send className="w-5 h-5 accent-text" />}
        title="Send Test Email"
        subtitle="Verifies template rendering, anti-spoofing headers, and delivery log tracking."
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsTestModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sendingTest || !testToEmail.includes('@')}
              className="px-4 py-2 rounded-xl accent-bg text-xs font-bold disabled:opacity-40 cursor-pointer"
            >
              {sendingTest ? 'Sending...' : 'Send Test Now'}
            </button>
          </div>
        }
      >
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Recipient Email
          </label>
          <input
            type="email"
            value={testToEmail}
            onChange={(e) => setTestToEmail(e.target.value)}
            placeholder="you@company.rw"
            className={inputCls}
            required
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Recipient Name
          </label>
          <input
            type="text"
            value={testRecipientName}
            onChange={(e) => setTestRecipientName(e.target.value)}
            className={inputCls}
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Sample Event Template
          </label>
          <select
            value={testEventKey}
            onChange={(e) => setTestEventKey(e.target.value as NotificationEventKey)}
            className={inputCls}
          >
            {templates.map((t) => (
              <option key={t.id} value={t.event_key}>
                {t.name} ({t.event_key})
              </option>
            ))}
          </select>
        </div>
      </ModalShell>
    </div>
  );
};
