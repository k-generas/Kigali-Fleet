import React, { useState, useMemo, useEffect } from 'react';
import {
  PaymentRecord,
  PaymentMethod,
  PaymentRecordStatus,
  PaymentRecordType,
  Booking,
  Customer,
} from '../types';
import {
  Search,
  Download,
  Plus,
  Printer,
  X,
  Wallet,
  Smartphone,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { ColorTheme } from '../theme';
import { useI18n } from '../utils/i18n';
import { formatHumanDate, getTodayIso } from '../utils/dates';
import { getNetCollectedAmount } from '../utils/reportsAnalytics';
import { ModalShell } from './ModalShell';

interface PaymentsViewProps {
  payments: PaymentRecord[];
  bookings: Booking[];
  customers: Customer[];
  currentTheme?: ColorTheme;
  currentCompany?: any;
  currentUser?: any;
  onAddPayment: (payment: Omit<PaymentRecord, 'id' | 'created_at'>) => PaymentRecord | void;
  onUpdatePaymentStatus: (
    id: string,
    status: PaymentRecordStatus,
    amountPaid?: number,
    extra?: {
      refund_amount_rwf?: number;
      refund_reason?: string;
      approved_by?: string;
      deposit_status?: 'Held' | 'Released' | 'Forfeited';
      momo_tx_id?: string;
      notes?: string;
    }
  ) => { success?: boolean; error?: string } | void;
  onRecordBalanceInstallment?: (
    paymentId: string,
    installmentRwf: number,
    referenceCode?: string
  ) => { success: boolean; error?: string };
  onUpdatePaymentDetails?: (
    id: string,
    updates: Partial<Pick<PaymentRecord, 'deposit_status' | 'record_type' | 'invoice_number' | 'notes'>>
  ) => void;
  onReconcileBookingPayment?: (bookingId: string, method?: PaymentMethod) => PaymentRecord | null;
  onGenerateEBM: (paymentId: string) => string | null;
  onInitiateMoMo?: (params: {
    paymentId: string;
    bookingId: string;
    amountRwf: number;
    phone: string;
    payerMessage?: string;
  }) => Promise<any>;
  onCheckMoMoStatus?: (referenceId: string) => Promise<any>;
  onInitiateFlutterwaveMoMo?: (params: {
    paymentId: string;
    bookingId: string;
    amountRwf: number;
    phone: string;
    email?: string;
    fullname: string;
    network?: 'MTN' | 'AIRTEL';
  }) => Promise<any>;
  onCheckFlutterwaveMoMoStatus?: (txRef: string) => Promise<any>;
  onSubmitRealEbm?: (paymentId: string) => Promise<any>;
  openCreateNonce?: number;
}

export function getMethodBadge(method: PaymentMethod) {
  switch (method) {
    case 'MTN Mobile Money':
      return {
        label: 'MTN MoMo',
        bg: 'text-amber-700 dark:text-amber-400',
        dot: 'bg-amber-500',
      };
    case 'Airtel Money':
      return {
        label: 'Airtel Money',
        bg: 'text-rose-700 dark:text-rose-400',
        dot: 'bg-rose-500',
      };
    case 'Bank Transfer':
      return {
        label: 'Bank transfer',
        bg: 'text-blue-700 dark:text-blue-400',
        dot: 'bg-blue-500',
      };
    case 'Credit Card':
      return {
        label: 'Bank card',
        bg: 'text-slate-900 dark:text-white',
        dot: 'bg-slate-500',
      };
    default:
      return {
        label: 'Cash',
        bg: 'text-slate-600 dark:text-slate-400',
        dot: 'bg-slate-400',
      };
  }
}

export function getStatusBadge(status: PaymentRecordStatus) {
  switch (status) {
    case 'Paid':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'Partially Paid':
      return 'text-amber-700 dark:text-amber-400';
    case 'Pending':
      return 'text-blue-700 dark:text-blue-400';
    case 'Overdue':
      return 'text-rose-700 dark:text-rose-400';
    case 'Refunded':
      return 'text-rose-700 dark:text-rose-400';
    default:
      return 'text-slate-600 dark:text-slate-400';
  }
}

function getFriendlyStatus(status: PaymentRecordStatus): string {
  switch (status) {
    case 'Paid':
      return 'Paid';
    case 'Partially Paid':
      return 'Partly paid';
    case 'Pending':
      return 'Waiting';
    case 'Overdue':
      return 'Late';
    case 'Refunded':
      return 'Refunded';
    default:
      return status;
  }
}

export const PaymentsView: React.FC<PaymentsViewProps> = ({
  payments,
  bookings,
  currentCompany,
  currentUser,
  onAddPayment,
  onUpdatePaymentStatus,
  onRecordBalanceInstallment,
  onUpdatePaymentDetails,
  onReconcileBookingPayment,
  onGenerateEBM,
  onInitiateMoMo,
  onCheckMoMoStatus,
  onInitiateFlutterwaveMoMo,
  onCheckFlutterwaveMoMoStatus,
  onSubmitRealEbm,
  openCreateNonce,
}) => {
  const { currency, formatMoney, tr } = useI18n();

  const [viewMode, setViewMode] = useState<'ledger' | 'reconciliation'>('ledger');
  const [searchQuery, setSearchQuery] = useState('');
  const [methodFilter, setMethodFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');

  const [selectedReceipt, setSelectedReceipt] = useState<PaymentRecord | null>(null);
  const [momoModalPayment, setMomoModalPayment] = useState<PaymentRecord | null>(null);
  const [momoPhoneInput, setMomoPhoneInput] = useState('');
  const [momoGateway, setMomoGateway] = useState<'mtn-direct' | 'flutterwave'>('mtn-direct');
  const [momoNetwork, setMomoNetwork] = useState<'MTN' | 'AIRTEL'>('MTN');
  const [momoRefId, setMomoRefId] = useState<string | null>(null);
  const [momoSending, setMomoSending] = useState(false);
  const [momoNotice, setMomoNotice] = useState<string | null>(null);
  const [ebmSubmittingId, setEbmSubmittingId] = useState<string | null>(null);
  const [paymentActionNotice, setPaymentActionNotice] = useState<string | null>(null);
  const [paymentActionError, setPaymentActionError] = useState<string | null>(null);
  const [isAddPaymentOpen, setIsAddPaymentOpen] = useState(false);
  const [addPaymentError, setAddPaymentError] = useState<string | null>(null);

  const [verifyModalPayment, setVerifyModalPayment] = useState<PaymentRecord | null>(null);
  const [verifyRefInput, setVerifyRefInput] = useState('');
  const [verifyModalError, setVerifyModalError] = useState<string | null>(null);

  const [balanceModalPayment, setBalanceModalPayment] = useState<PaymentRecord | null>(null);
  const [balanceAmountInput, setBalanceAmountInput] = useState<number>(0);
  const [balanceRefInput, setBalanceRefInput] = useState('');
  const [balanceModalError, setBalanceModalError] = useState<string | null>(null);

  useEffect(() => {
    if (openCreateNonce && openCreateNonce > 0) {
      setAddPaymentError(null);
      setIsAddPaymentOpen(true);
    }
  }, [openCreateNonce]);
  const [refundConfirmId, setRefundConfirmId] = useState<string | null>(null);
  const [refundAmountInput, setRefundAmountInput] = useState<number>(0);
  const [refundReasonInput, setRefundReasonInput] = useState('Booking cancelled / deposit returned');

  const [formData, setFormData] = useState({
    booking_id: bookings[0]?.id || '',
    record_type: 'Payment' as PaymentRecordType,
    invoice_number: '',
    customer_name: bookings[0]?.client_name || '',
    customer_phone: bookings[0]?.client_phone || '+250 788 000 000',
    organization: '',
    amount_rwf: 180000,
    expected_amount_rwf: 180000,
    payment_method: 'MTN Mobile Money' as PaymentMethod,
    momo_tx_id: '',
    status: 'Paid' as PaymentRecordStatus,
    notes: '',
  });

  const totals = useMemo(() => {
    let totalCollected = 0;
    let totalUnpaid = 0;
    let momoTotal = 0;
    let paidCount = 0;

    payments.forEach((p) => {
      const net = getNetCollectedAmount(p);
      totalCollected += net;
      if (p.payment_method === 'MTN Mobile Money' || p.payment_method === 'Airtel Money') {
        momoTotal += net;
      }
      if (p.status === 'Refunded') return;
      const unpaid = Math.max(0, (p.expected_amount_rwf || 0) - (p.amount_rwf || 0));
      if (unpaid > 0) totalUnpaid += unpaid;
      if (p.status === 'Paid') paidCount += 1;
    });

    return { totalCollected, totalUnpaid, momoTotal, paidCount };
  }, [payments]);

  const reconciliationByMethod = useMemo(() => {
    const methods: { method: PaymentMethod; label: string }[] = [
      { method: 'MTN Mobile Money', label: 'MTN Mobile Money' },
      { method: 'Airtel Money', label: 'Airtel Money' },
      { method: 'Bank Transfer', label: 'Bank Transfer' },
      { method: 'Credit Card', label: 'Bank Card' },
      { method: 'Cash on Delivery', label: 'Cash' },
    ];
    return methods.map(({ method, label }) => {
      const rows = payments.filter((p) => p.payment_method === method);
      let grossCollectedRwf = 0;
      let refundedRwf = 0;
      let netCollectedRwf = 0;
      let unpaidBalanceRwf = 0;

      for (const p of rows) {
        const net = getNetCollectedAmount(p);
        netCollectedRwf += net;
        if (p.status === 'Paid' || p.status === 'Partially Paid') {
          grossCollectedRwf += p.amount_rwf || 0;
          refundedRwf += Math.min(p.amount_rwf || 0, p.refund_amount_rwf || 0);
          unpaidBalanceRwf += Math.max(0, (p.expected_amount_rwf || 0) - (p.amount_rwf || 0));
        } else if (p.status === 'Refunded') {
          grossCollectedRwf += p.amount_rwf || 0;
          const refAmt =
            typeof p.refund_amount_rwf === 'number'
              ? Math.min(p.amount_rwf || 0, p.refund_amount_rwf)
              : p.amount_rwf || 0;
          refundedRwf += refAmt;
        } else {
          unpaidBalanceRwf += Math.max(0, (p.expected_amount_rwf || 0) - (p.amount_rwf || 0));
        }
      }

      return {
        method,
        label,
        count: rows.length,
        grossCollectedRwf,
        refundedRwf,
        netCollectedRwf,
        unpaidBalanceRwf,
      };
    });
  }, [payments]);

  const unreconciledBookings = useMemo(() => {
    const paymentBookingIds = new Set(payments.map((p) => p.booking_id));
    return bookings.filter(
      (b) => b.status !== 'Cancelled' && !paymentBookingIds.has(b.id)
    );
  }, [bookings, payments]);

  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      if (methodFilter !== 'All' && p.payment_method !== methodFilter) return false;
      if (statusFilter !== 'All' && p.status !== statusFilter) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = p.customer_name.toLowerCase().includes(q);
        const matchId = p.id.toLowerCase().includes(q);
        const matchBk = p.booking_id.toLowerCase().includes(q);
        const matchOrg = p.organization ? p.organization.toLowerCase().includes(q) : false;
        const matchMomo = p.momo_tx_id ? p.momo_tx_id.toLowerCase().includes(q) : false;
        const matchEbm = p.ebm_receipt_number ? p.ebm_receipt_number.toLowerCase().includes(q) : false;
        return matchName || matchId || matchBk || matchOrg || matchMomo || matchEbm;
      }
      return true;
    });
  }, [payments, methodFilter, statusFilter, searchQuery]);

  const handleDownloadList = () => {
    const headers = 'Payment ID,Type,Invoice #,Booking ID,Guest,Company,Paid By,Amount (RWF),Expected (RWF),Status,Deposit Status,Date,Receipt #,MoMo Code\n';
    const rows = filteredPayments
      .map(
        (p) =>
          `"${p.id}","${p.record_type || 'Payment'}","${p.invoice_number || ''}","${p.booking_id}","${p.customer_name}","${p.organization || ''}","${p.payment_method}",${p.amount_rwf},${p.expected_amount_rwf},"${p.status}","${p.deposit_status || ''}","${p.date}","${p.ebm_receipt_number || ''}","${p.momo_tx_id || ''}"`
      )
      .join('\n');

    const blob = new Blob([headers + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `modokalinka-payments-${getTodayIso()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadReconciliation = () => {
    const headers = 'Payment Method,Transactions,Gross Paid (RWF),Refunded (RWF),Net Collected (RWF),Open Unpaid (RWF)\n';
    const rows = reconciliationByMethod
      .map(
        (r) =>
          `"${r.label}",${r.count},${r.grossCollectedRwf},${r.refundedRwf},${r.netCollectedRwf},${r.unpaidBalanceRwf}`
      )
      .join('\n');
    const blob = new Blob([headers + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `modokalinka-reconciliation-${getTodayIso()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleSubmitNewPayment = (e: React.FormEvent) => {
    e.preventDefault();
    setAddPaymentError(null);
    const today = getTodayIso();
    try {
      onAddPayment({
        booking_id: formData.booking_id,
        record_type: formData.record_type,
        invoice_number:
          formData.invoice_number.trim() ||
          (formData.record_type === 'Invoice' ? `INV-${today.slice(0, 4)}-${Math.floor(1000 + Math.random() * 9000)}` : undefined),
        deposit_status: formData.record_type === 'Deposit' ? 'Held' : undefined,
        customer_name: formData.customer_name,
        customer_phone: formData.customer_phone,
        organization: formData.organization || undefined,
        amount_rwf: Number(formData.amount_rwf),
        expected_amount_rwf: Number(formData.expected_amount_rwf),
        payment_method: formData.payment_method,
        momo_tx_id: formData.momo_tx_id.trim() || undefined,
        date: today,
        status: formData.status,
        notes: formData.notes || undefined,
      });
      setIsAddPaymentOpen(false);
    } catch (err) {
      setAddPaymentError(err instanceof Error ? err.message : 'Could not save payment record.');
    }
  };

  const handleOpenMoMoPrompt = (payment: PaymentRecord) => {
    setMomoModalPayment(payment);
    setMomoPhoneInput(payment.customer_phone || '+250 788 123 456');
    setMomoGateway('mtn-direct');
    setMomoNetwork(payment.payment_method === 'Airtel Money' ? 'AIRTEL' : 'MTN');
    setMomoRefId(payment.provider_ref || null);
    setMomoNotice(null);
  };

  const handleSendMoMoRequest = async () => {
    if (!momoModalPayment) return;
    const unpaid = Math.max(100, (momoModalPayment.expected_amount_rwf || 0) - (momoModalPayment.amount_rwf || 0));
    const chargeAmount = unpaid > 0 ? unpaid : momoModalPayment.expected_amount_rwf;
    setMomoSending(true);
    setMomoNotice('Sending mobile money request...');

    try {
      if (momoGateway === 'flutterwave' && onInitiateFlutterwaveMoMo) {
        const res = await onInitiateFlutterwaveMoMo({
          paymentId: momoModalPayment.id,
          bookingId: momoModalPayment.booking_id,
          amountRwf: chargeAmount,
          phone: momoPhoneInput,
          fullname: momoModalPayment.customer_name,
          network: momoNetwork,
        });
        if (res?.ok) {
          if (res.txRef) setMomoRefId(res.txRef);
          setMomoNotice(
            res.mode === 'demo-sandbox'
              ? `Demo Sandbox reference ${res.txRef}. Click Mark as paid to simulate settlement.`
              : `Flutterwave ${momoNetwork} MoMo request sent (Ref: ${res.txRef || 'pending'}). Ask guest to confirm on phone.`
          );
        } else {
          setMomoNotice(
            res?.missingEnvVars?.length
              ? `Flutterwave server keys not configured (${res.missingEnvVars.join(', ')}). Use Mark as paid for offline confirmation.`
              : res?.error || 'Could not initiate Flutterwave MoMo request.'
          );
        }
      } else if (onInitiateMoMo) {
        const res = await onInitiateMoMo({
          paymentId: momoModalPayment.id,
          bookingId: momoModalPayment.booking_id,
          amountRwf: chargeAmount,
          phone: momoPhoneInput,
          payerMessage: `ModokaLinka #${momoModalPayment.booking_id}`,
        });
        if (res?.ok) {
          if (res.referenceId) setMomoRefId(res.referenceId);
          setMomoNotice(
            res.mode === 'demo-sandbox'
              ? `Demo Sandbox reference ${res.referenceId}. Click Mark as paid to finish.`
              : `MTN MoMo RequestToPay accepted (Ref: ${res.referenceId}). Customer should approve *182*8*1#.`
          );
        } else {
          setMomoNotice(
            res?.missingEnvVars?.length
              ? `MTN MoMo keys missing on server (${res.missingEnvVars.join(', ')}). Configure in API Control Center or reconcile manually.`
              : res?.error || 'Could not initiate MTN MoMo request.'
          );
        }
      } else {
        setMomoNotice('Ready for manual confirmation (*182*8*1#).');
      }
    } finally {
      setMomoSending(false);
    }
  };

  const handlePollMoMoStatus = async () => {
    if (!momoModalPayment || !momoRefId) return;
    const poller =
      momoGateway === 'flutterwave' ? onCheckFlutterwaveMoMoStatus : onCheckMoMoStatus;
    if (!poller) return;
    setMomoSending(true);
    try {
      const res = await poller(momoRefId);
      if (res?.status === 'SUCCESSFUL') {
        const upd = onUpdatePaymentStatus(
          momoModalPayment.id,
          'Paid',
          momoModalPayment.expected_amount_rwf,
          { momo_tx_id: momoRefId }
        );
        if (upd && upd.success === false) {
          setMomoNotice(upd.error || 'Could not reconcile payment reference.');
          return;
        }
        setMomoNotice(
          `Confirmed paid via ${momoGateway === 'flutterwave' ? 'Flutterwave' : 'MTN MoMo'} (${momoRefId}).`
        );
        setTimeout(() => {
          setMomoModalPayment(null);
          setMomoNotice(null);
        }, 1200);
      } else {
        setMomoNotice(`Payment gateway status for ${momoRefId}: ${res?.status || res?.error || 'PENDING'}`);
      }
    } finally {
      setMomoSending(false);
    }
  };

  const handleConfirmMoMoPayment = () => {
    if (!momoModalPayment) return;
    const upd = onUpdatePaymentStatus(
      momoModalPayment.id,
      'Paid',
      momoModalPayment.expected_amount_rwf,
      momoRefId ? { momo_tx_id: momoRefId } : undefined
    );
    if (upd && upd.success === false) {
      setMomoNotice(upd.error || 'Duplicate or invalid reference.');
      return;
    }
    setMomoNotice('Paid! Received ' + formatMoney(momoModalPayment.expected_amount_rwf) + ' via Mobile Money.');
    setTimeout(() => {
      setMomoModalPayment(null);
      setMomoNotice(null);
    }, 1000);
  };

  const handleCreateEbmReceipt = async (paymentId: string) => {
    if (!onSubmitRealEbm) {
      onGenerateEBM(paymentId);
      return;
    }
    setEbmSubmittingId(paymentId);
    try {
      const res = await onSubmitRealEbm(paymentId);
      const notice = res?.message || res?.error;
      if (notice) {
        setPaymentActionNotice(notice);
        setTimeout(() => setPaymentActionNotice(null), 6000);
      }
    } finally {
      setEbmSubmittingId(null);
    }
  };

  const methodTabs = [
    { id: 'All', label: 'All ways' },
    { id: 'MTN Mobile Money', label: 'MTN MoMo' },
    { id: 'Bank Transfer', label: 'Bank transfer' },
    { id: 'Credit Card', label: 'Bank card' },
  ];

  return (
    <div className="space-y-6">
      {/* Page Title Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="kf-page-title text-[32px] sm:text-[40px] text-[#111B21] dark:text-white">
            {tr('Payments & Money')}
          </h1>
          <p className="text-[15px] text-slate-600 dark:text-slate-400 mt-1">
            {tr('See all money paid by guests, send MTN MoMo payment requests, and print receipts.')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="inline-flex items-center bg-white dark:bg-[#1a2438] border border-[#E9EDEF] dark:border-slate-700 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode('ledger')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                viewMode === 'ledger'
                  ? 'accent-bg'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Ledger
            </button>
            <button
              type="button"
              onClick={() => setViewMode('reconciliation')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                viewMode === 'reconciliation'
                  ? 'accent-bg'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Reconciliation
            </button>
          </div>

          <button
            type="button"
            onClick={viewMode === 'reconciliation' ? handleDownloadReconciliation : handleDownloadList}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-[#E9EDEF] dark:border-slate-700 bg-white dark:bg-[#1a2438] text-[#111B21] dark:text-slate-200 rounded-xl text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>{viewMode === 'reconciliation' ? 'Export summary' : 'Download list'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setAddPaymentError(null);
              setIsAddPaymentOpen(true);
            }}
            className="bg-[#22C55E] hover:bg-[#16A34A] text-white inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-bold shadow-sm transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add payment</span>
          </button>
        </div>
      </div>

      {paymentActionNotice && (
        <div className="bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200 px-4 py-2.5 rounded-xl text-sm flex items-center justify-between gap-3">
          <span>{paymentActionNotice}</span>
          <button
            type="button"
            onClick={() => setPaymentActionNotice(null)}
            className="text-xs font-medium hover:underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {paymentActionError && (
        <div className="bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200 px-4 py-2.5 rounded-xl text-sm flex items-center justify-between gap-3">
          <span>{paymentActionError}</span>
          <button
            type="button"
            onClick={() => setPaymentActionError(null)}
            className="text-xs font-medium hover:underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 4-Card KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#1a2438] border border-[#E9EDEF] dark:border-slate-700/75 rounded-2xl p-5 kf-card">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{tr('Money received')}</span>
            <span className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </span>
          </div>
          <div className="kf-kpi-number text-[26px] sm:text-[32px] text-[#059669] dark:text-emerald-400 mt-2.5">
            {formatMoney(totals.totalCollected)}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            Cleared payments recorded
          </p>
        </div>

        <div className="bg-white dark:bg-[#1a2438] border border-[#E9EDEF] dark:border-slate-700/75 rounded-2xl p-5 kf-card">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{tr('Mobile money')}</span>
            <span className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </span>
          </div>
          <div className="kf-kpi-number text-[26px] sm:text-[32px] text-[#111B21] dark:text-white mt-2.5">
            {formatMoney(totals.momoTotal)}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            MTN MoMo & Airtel Money
          </p>
        </div>

        <div className="bg-white dark:bg-[#1a2438] border border-[#E9EDEF] dark:border-slate-700/75 rounded-2xl p-5 kf-card">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{tr('Still unpaid')}</span>
            <span
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                totals.totalUnpaid > 0
                  ? 'bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400'
                  : 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
              }`}
            >
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div
            className={`kf-kpi-number text-[26px] sm:text-[32px] mt-2.5 ${
              totals.totalUnpaid > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-[#111B21] dark:text-white'
            }`}
          >
            {formatMoney(totals.totalUnpaid)}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            Remaining open balances
          </p>
        </div>

        <div className="bg-white dark:bg-[#1a2438] border border-[#E9EDEF] dark:border-slate-700/75 rounded-2xl p-5 kf-card">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Paid receipts</span>
            <span className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div className="kf-kpi-number text-[30px] sm:text-[36px] text-[#111B21] dark:text-white mt-2.5">
            {totals.paidCount} <span className="text-sm font-medium text-slate-400">/ {payments.length}</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            Settled in full
          </p>
        </div>
      </div>

      {/* Bookings Awaiting Payment Reconciliation */}
      {onReconcileBookingPayment && unreconciledBookings.length > 0 && (
        <div className="bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-2xl p-4 sm:p-5 space-y-3 kf-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {tr('Bookings Awaiting Payment Reconciliation')} ({unreconciledBookings.length})
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                Record settlement for completed or active bookings without a ledger receipt yet.
              </p>
            </div>
          </div>
          <div className="divide-y divide-amber-200/70 dark:divide-amber-500/20 bg-white dark:bg-[#1a2438] rounded-xl border border-amber-200/80 dark:border-amber-500/25">
            {unreconciledBookings.slice(0, 6).map((b) => (
              <div
                key={b.id}
                className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    #{b.id} · {b.client_name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {formatHumanDate(b.start_date)} · {b.status} · {b.payment_status} ({b.payment_method})
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                    {formatMoney(b.total_rwf)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const created = onReconcileBookingPayment(b.id, b.payment_method);
                      if (created) {
                        setPaymentActionNotice(
                          `Payment reconciled for #${b.id}, booking marked paid, and customer receipt triggered.`
                        );
                        setTimeout(() => setPaymentActionNotice(null), 5000);
                      }
                    }}
                    className="accent-bg px-3 py-1.5 rounded-lg text-xs font-semibold hover:opacity-95 cursor-pointer"
                  >
                    Reconcile as Paid
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Method Reconciliation Summary */}
      {viewMode === 'reconciliation' && (
        <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl overflow-hidden kf-card">
          <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-700/75 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {tr('Daily Cash, MoMo & Bank Reconciliation')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Compare physical cash, mobile money settlements, bank transfers, and refunded adjustments by channel.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm min-w-[720px]">
              <thead>
                <tr className="bg-slate-50/80 dark:bg-[#151e30] border-b border-slate-200 dark:border-slate-700/75 text-left text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Payment Channel</th>
                  <th className="py-3 px-4 text-right">Records</th>
                  <th className="py-3 px-4 text-right">Gross Recorded</th>
                  <th className="py-3 px-4 text-right">Refunded</th>
                  <th className="py-3 px-4 text-right">Net Collected</th>
                  <th className="py-3 px-4 text-right">Open Unpaid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {reconciliationByMethod.map((row) => (
                  <tr key={row.method} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30">
                    <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-white">{row.label}</td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {row.count}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                      {formatMoney(row.grossCollectedRwf)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400">
                      {row.refundedRwf > 0 ? `-${formatMoney(row.refundedRwf)}` : formatMoney(0)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {formatMoney(row.netCollectedRwf)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                      {formatMoney(row.unpaidBalanceRwf)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Main Payments Card */}
      {viewMode === 'ledger' && (
      <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl overflow-hidden kf-card">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-700/75">
          <div className="inline-flex items-center bg-slate-100 dark:bg-[#151e30] p-1 rounded-xl overflow-x-auto">
            {methodTabs.map((meth) => {
              const active = methodFilter === meth.id;
              return (
                <button
                  key={meth.id}
                  type="button"
                  onClick={() => setMethodFilter(meth.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-white dark:bg-[#1a2438] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {meth.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search guest, booking # or receipt"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-slate-50/70 dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-sm rounded-lg pl-9 pr-8 py-1.5 w-64 outline-none focus:bg-white dark:focus:bg-[#151e30] focus:border-slate-400 dark:focus:border-slate-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-slate-50/70 dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-sm rounded-lg px-3 py-1.5 outline-none cursor-pointer"
            >
              <option value="All">All statuses</option>
              <option value="Paid">Paid</option>
              <option value="Partially Paid">Partly paid</option>
              <option value="Pending">Waiting</option>
              <option value="Overdue">Late</option>
              <option value="Refunded">Refunded</option>
            </select>
          </div>
        </div>

        {/* Payments Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm min-w-[900px]">
            <thead>
              <tr className="bg-slate-50/80 dark:bg-[#151e30] border-b border-slate-200 dark:border-slate-700/75 text-left text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4">Receipt & date</th>
                <th className="py-3 px-4">Guest</th>
                <th className="py-3 px-4">Paid by</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Receipt & actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {filteredPayments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 px-4 text-center text-slate-500 dark:text-slate-400">
                    No payments match your search.
                  </td>
                </tr>
              ) : (
                filteredPayments.map((p) => {
                  const methodBadge = getMethodBadge(p.payment_method);
                  const isRefunded = p.status === 'Refunded';
                  const isUnpaid = !isRefunded && (p.expected_amount_rwf || 0) > (p.amount_rwf || 0);
                  const canRefund = p.status === 'Paid' || p.status === 'Partially Paid';

                  return (
                    <tr
                      key={p.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-medium text-slate-900 dark:text-white">{p.id}</span>
                          {p.record_type && p.record_type !== 'Payment' && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                              {p.record_type}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          #{p.booking_id} · {formatHumanDate(p.date)}
                          {p.invoice_number ? ` · ${p.invoice_number}` : ''}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-medium text-slate-900 dark:text-white">{p.customer_name}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {p.organization || p.customer_phone || 'Walk-in guest'}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`font-medium text-xs ${methodBadge.bg}`}>
                          {methodBadge.label}
                        </span>
                        {p.momo_tx_id && (
                          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                            {p.momo_tx_id}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        {(() => {
                          const isPartialRefund =
                            isRefunded &&
                            typeof p.refund_amount_rwf === 'number' &&
                            p.refund_amount_rwf >= 0 &&
                            p.refund_amount_rwf < (p.amount_rwf || 0);
                          const netRetained = getNetCollectedAmount(p);
                          return (
                            <>
                              <div
                                className={`font-mono font-semibold tabular-nums ${
                                  isRefunded && !isPartialRefund
                                    ? 'text-rose-600 dark:text-rose-400 line-through'
                                    : 'text-emerald-600 dark:text-emerald-400'
                                }`}
                              >
                                {formatMoney(isPartialRefund ? netRetained : p.amount_rwf)}
                              </div>
                              {isPartialRefund && (
                                <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5 tabular-nums">
                                  Refunded {formatMoney(p.refund_amount_rwf || 0)} · Kept {formatMoney(netRetained)}
                                </div>
                              )}
                              {isRefunded && !isPartialRefund && (
                                <div className="text-xs text-rose-600 dark:text-rose-400 mt-0.5">
                                  {p.refund_reason ? `Refunded: ${p.refund_reason}` : 'Excluded from revenue'}
                                </div>
                              )}
                              {isUnpaid && (
                                <div className="text-xs text-rose-600 dark:text-rose-400 font-mono tabular-nums mt-0.5">
                                  Left: {formatMoney(p.expected_amount_rwf - p.amount_rwf)}
                                </div>
                              )}
                            </>
                          );
                        })()}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`font-medium text-xs ${getStatusBadge(p.status)}`}>
                          {getFriendlyStatus(p.status)}
                        </span>
                        {p.record_type === 'Deposit' && p.deposit_status && (
                          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                            Deposit: {p.deposit_status}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex flex-wrap items-center justify-end gap-2">
                          {p.ebm_receipt_number ? (
                            <button
                              type="button"
                              onClick={() => setSelectedReceipt(p)}
                              className="font-mono text-xs font-medium accent-text hover:underline"
                            >
                              {p.ebm_receipt_number}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={ebmSubmittingId === p.id}
                              onClick={() => handleCreateEbmReceipt(p.id)}
                              className="accent-text text-xs font-medium hover:underline disabled:opacity-50"
                            >
                              {ebmSubmittingId === p.id ? 'Creating...' : '+ Make receipt'}
                            </button>
                          )}

                          {p.ebm_receipt_number && (
                            <button
                              type="button"
                              onClick={() => setSelectedReceipt(p)}
                              className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151e30] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              Print
                            </button>
                          )}

                          {isUnpaid && (
                            <button
                              type="button"
                              onClick={() => handleOpenMoMoPrompt(p)}
                              className="px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-500/10 text-xs font-medium text-amber-700 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-500/20"
                            >
                              Ask MoMo
                            </button>
                          )}

                          {!isRefunded && isUnpaid && (
                            <button
                              type="button"
                              onClick={() => {
                                const rem = Math.max(0, (p.expected_amount_rwf || 0) - (p.amount_rwf || 0));
                                setBalanceModalPayment(p);
                                setBalanceAmountInput(rem);
                                setBalanceRefInput('');
                                setBalanceModalError(null);
                              }}
                              className="px-2.5 py-1 rounded-md bg-sky-50 dark:bg-sky-500/10 text-xs font-medium text-sky-700 dark:text-sky-300 hover:bg-sky-100"
                            >
                              Collect balance
                            </button>
                          )}

                          {!isRefunded && p.status !== 'Paid' && (
                            <button
                              type="button"
                              onClick={() => {
                                setVerifyModalPayment(p);
                                setVerifyRefInput(p.momo_tx_id || '');
                                setVerifyModalError(null);
                              }}
                              className="accent-bg px-2.5 py-1 rounded-md text-xs font-medium hover:opacity-95"
                            >
                              Mark paid
                            </button>
                          )}

                          {p.record_type === 'Deposit' && p.deposit_status === 'Held' && onUpdatePaymentDetails && (
                            <span className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdatePaymentDetails(p.id, { deposit_status: 'Released' });
                                  setPaymentActionNotice(`Security deposit #${p.id} released back to guest.`);
                                  setTimeout(() => setPaymentActionNotice(null), 4000);
                                }}
                                className="px-2 py-1 rounded-md bg-emerald-50 dark:bg-emerald-500/10 text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100"
                              >
                                Release deposit
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdatePaymentDetails(p.id, { deposit_status: 'Forfeited' });
                                  setPaymentActionNotice(`Security deposit #${p.id} marked forfeited for damages.`);
                                  setTimeout(() => setPaymentActionNotice(null), 4000);
                                }}
                                className="px-2 py-1 rounded-md bg-amber-50 dark:bg-amber-500/10 text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-100"
                              >
                                Forfeit
                              </button>
                            </span>
                          )}

                          {canRefund && (
                            refundConfirmId === p.id ? (
                              <span className="inline-flex flex-wrap items-center gap-1.5 bg-rose-50/70 dark:bg-rose-500/10 px-2 py-1 rounded-lg border border-rose-200 dark:border-rose-500/30">
                                <input
                                  type="number"
                                  min={100}
                                  max={p.amount_rwf || 0}
                                  value={refundAmountInput}
                                  onChange={(e) => setRefundAmountInput(Number(e.target.value))}
                                  title="Refund amount (RWF)"
                                  className="w-24 bg-white dark:bg-[#151e30] border border-rose-200 dark:border-rose-500/40 rounded-md px-2 py-1 text-xs font-mono text-slate-900 dark:text-white outline-none"
                                />
                                <input
                                  type="text"
                                  value={refundReasonInput}
                                  onChange={(e) => setRefundReasonInput(e.target.value)}
                                  placeholder="Refund reason..."
                                  className="w-36 bg-white dark:bg-[#151e30] border border-rose-200 dark:border-rose-500/40 rounded-md px-2 py-1 text-xs text-slate-900 dark:text-white outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const clamped = Math.min(p.amount_rwf || 0, Math.max(0, Number(refundAmountInput || 0)));
                                    const res = onUpdatePaymentStatus(p.id, 'Refunded', p.amount_rwf, {
                                      refund_amount_rwf: clamped,
                                      refund_reason: refundReasonInput.trim() || 'Refund issued by finance',
                                      approved_by: currentUser?.name || currentUser?.email || 'Finance',
                                    });
                                    if (res && res.success === false) {
                                      setPaymentActionError(res.error || 'Could not process refund.');
                                      return;
                                    }
                                    setPaymentActionNotice(
                                      clamped < (p.amount_rwf || 0)
                                        ? `Partial policy refund (${formatMoney(clamped)}) recorded on #${p.id}.`
                                        : `Full refund (${formatMoney(clamped)}) recorded on #${p.id}.`
                                    );
                                    setRefundConfirmId(null);
                                  }}
                                  className="px-2 py-1 rounded-md bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setRefundConfirmId(null)}
                                  className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                                >
                                  Cancel
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setRefundConfirmId(p.id);
                                  setRefundAmountInput(p.amount_rwf || 0);
                                }}
                                className="px-2.5 py-1 rounded-md border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-500/20"
                              >
                                Refund
                              </button>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* Receipt Modal */}
      {selectedReceipt && (
        <ModalShell
          isOpen={!!selectedReceipt}
          onClose={() => setSelectedReceipt(null)}
          maxWidthClass="max-w-md"
          printFullscreen
          title="Payment receipt"
          footer={
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="accent-bg px-4 py-2 rounded-lg text-sm font-medium inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print receipt</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedReceipt(null)}
                className="px-4 py-2 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Close
              </button>
            </div>
          }
        >
          <div
            id="printable-ebm-receipt"
            className="bg-slate-50 text-slate-900 p-5 rounded-xl border border-slate-200 print:border-none font-mono text-xs space-y-3"
          >
            <div className="text-center border-b border-dashed border-slate-300 pb-2.5">
              <div className="font-semibold text-sm text-slate-900">
                {currentCompany?.name || 'Rental Fleet Company'}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                TIN: {currentCompany?.tin_number || 'Pending TIN'}
                {currentCompany?.phone ? ` · ${currentCompany.phone}` : ''}
              </div>
              <div className="font-semibold text-slate-900 mt-1 text-xs">
                {selectedReceipt.ebm_receipt_number
                  ? 'Official tax receipt (RRA EBM)'
                  : 'Payment receipt (Pending RRA EBM submission)'}
              </div>
            </div>

            <div className="space-y-1 text-xs border-b border-dashed border-slate-300 pb-2.5">
              <div>
                Receipt #: <strong className="font-semibold">{selectedReceipt.ebm_receipt_number || 'Pending RRA EBM'}</strong>
              </div>
              <div>
                Date: <strong className="font-semibold">{formatHumanDate(selectedReceipt.date)}</strong>
              </div>
              <div>
                Guest: <strong className="font-semibold">{selectedReceipt.customer_name}</strong>
              </div>
              {selectedReceipt.organization && (
                <div>
                  Company: <strong className="font-semibold">{selectedReceipt.organization}</strong>
                </div>
              )}
              <div>
                Paid by: <strong className="font-semibold">{selectedReceipt.payment_method}</strong>
              </div>
              {selectedReceipt.momo_tx_id && (
                <div>
                  MoMo code: <strong className="font-semibold">{selectedReceipt.momo_tx_id}</strong>
                </div>
              )}
              {selectedReceipt.ebm_sdc_id && (
                <div>
                  SDC ID: <strong className="font-semibold">{selectedReceipt.ebm_sdc_id}</strong>
                </div>
              )}
              {selectedReceipt.ebm_rcpt_sign && (
                <div className="break-all">
                  Signature: <strong className="font-semibold">{selectedReceipt.ebm_rcpt_sign}</strong>
                </div>
              )}
            </div>

            <div className="space-y-1 border-b border-dashed border-slate-300 pb-2.5">
              <div className="flex justify-between font-semibold text-slate-900">
                <span>Item</span>
                <span>Total</span>
              </div>
              <div className="flex justify-between text-slate-900">
                <span>Car rental (#{selectedReceipt.booking_id})</span>
                <span>{formatMoney(selectedReceipt.amount_rwf)}</span>
              </div>
            </div>

            <div className="space-y-1 text-xs border-b border-dashed border-slate-300 pb-2.5">
              <div className="flex justify-between text-slate-500">
                <span>Before tax:</span>
                <span>{formatMoney(Math.round((selectedReceipt.amount_rwf * 100) / 118))}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Tax (18% VAT):</span>
                <span>{formatMoney(Math.round((selectedReceipt.amount_rwf * 18) / 118))}</span>
              </div>
              <div className="flex justify-between font-semibold text-sm text-slate-900 pt-1">
                <span>Total paid:</span>
                <span>{formatMoney(selectedReceipt.amount_rwf)}</span>
              </div>
            </div>

            <div className="text-center pt-1 text-xs font-semibold text-slate-500">
              Murakoze cyane / Thank you
            </div>
          </div>
        </ModalShell>
      )}

      {/* Mobile Money Request Modal */}
      {momoModalPayment && (
        <ModalShell
          isOpen={!!momoModalPayment}
          onClose={() => setMomoModalPayment(null)}
          maxWidthClass="max-w-md"
          title="Mobile Money payment"
          footer={
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setMomoModalPayment(null)}
                className="px-3.5 py-2 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <div className="flex items-center gap-2">
                {momoRefId &&
                  ((momoGateway === 'mtn-direct' && onCheckMoMoStatus) ||
                    (momoGateway === 'flutterwave' && onCheckFlutterwaveMoMoStatus)) && (
                  <button
                    type="button"
                    disabled={momoSending}
                    onClick={handlePollMoMoStatus}
                    className="px-3.5 py-2 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                  >
                    Check status
                  </button>
                )}
                <button
                  type="button"
                  disabled={momoSending}
                  onClick={handleSendMoMoRequest}
                  className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-sm font-medium cursor-pointer disabled:opacity-50"
                >
                  {momoSending ? 'Sending...' : 'Send prompt'}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmMoMoPayment}
                  className="accent-bg px-3.5 py-2 rounded-lg text-sm font-medium shadow-xs cursor-pointer"
                >
                  Mark as paid
                </button>
              </div>
            </div>
          }
        >
          {momoNotice && (
            <div className="bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 p-3 rounded-lg text-sm font-medium">
              {momoNotice}
            </div>
          )}

          <div className="bg-slate-50/90 dark:bg-[#151e30] p-4 rounded-xl text-sm text-slate-600 dark:text-slate-400 space-y-1.5">
            <div>
              Guest: <strong className="font-semibold text-slate-900 dark:text-white">{momoModalPayment.customer_name}</strong>
            </div>
            <div>
              Balance due:{' '}
              <strong className="font-semibold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
                {formatMoney(Math.max(0, (momoModalPayment.expected_amount_rwf || 0) - (momoModalPayment.amount_rwf || 0)) || momoModalPayment.expected_amount_rwf)}
              </strong>
            </div>
            {momoRefId && (
              <div>
                Gateway ref: <strong className="font-mono text-xs text-slate-900 dark:text-white">{momoRefId}</strong>
              </div>
            )}
          </div>

          <div className="space-y-3 text-sm">
            <div>
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                Gateway
              </label>
              <div className="inline-flex w-full bg-slate-100 dark:bg-[#151e30] p-1 rounded-xl gap-1">
                <button
                  type="button"
                  onClick={() => setMomoGateway('mtn-direct')}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    momoGateway === 'mtn-direct'
                      ? 'bg-white dark:bg-[#1a2438] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  MTN MoMo Direct
                </button>
                <button
                  type="button"
                  onClick={() => setMomoGateway('flutterwave')}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    momoGateway === 'flutterwave'
                      ? 'bg-white dark:bg-[#1a2438] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Flutterwave MoMo
                </button>
              </div>
            </div>

            {momoGateway === 'flutterwave' && (
              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                  Mobile network
                </label>
                <select
                  value={momoNetwork}
                  onChange={(e) => setMomoNetwork(e.target.value as 'MTN' | 'AIRTEL')}
                  className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-lg px-3 py-2 text-sm outline-none"
                >
                  <option value="MTN">MTN Mobile Money (Rwanda)</option>
                  <option value="AIRTEL">Airtel Money (Rwanda)</option>
                </select>
              </div>
            )}

            <div>
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                Customer phone number
              </label>
              <input
                type="text"
                value={momoPhoneInput}
                onChange={(e) => setMomoPhoneInput(e.target.value)}
                placeholder="+250 788 123 456"
                className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-lg px-3 py-2 font-mono text-sm outline-none focus:border-slate-400"
              />
            </div>
          </div>
        </ModalShell>
      )}

      {/* Verify Settlement Reference Modal */}
      {verifyModalPayment && (
        <ModalShell
          isOpen={!!verifyModalPayment}
          onClose={() => setVerifyModalPayment(null)}
          maxWidthClass="max-w-md"
          title="Verify & Reconcile Settlement"
          subtitle={`Confirm payment reference for #${verifyModalPayment.booking_id} (${verifyModalPayment.customer_name})`}
          footer={
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setVerifyModalPayment(null)}
                className="px-4 py-2 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setVerifyModalError(null);
                  const requiresExternalRef = verifyModalPayment.payment_method !== 'Cash on Delivery';
                  if (requiresExternalRef && !verifyRefInput.trim()) {
                    setVerifyModalError(
                      `Enter the ${verifyModalPayment.payment_method} transaction / slip reference before confirming.`
                    );
                    return;
                  }
                  const res = onUpdatePaymentStatus(
                    verifyModalPayment.id,
                    'Paid',
                    verifyModalPayment.expected_amount_rwf,
                    { momo_tx_id: verifyRefInput.trim() || undefined }
                  );
                  if (res && res.success === false) {
                    setVerifyModalError(res.error || 'Duplicate or invalid reference.');
                    return;
                  }
                  setPaymentActionNotice(
                    `Payment #${verifyModalPayment.id} reconciled as Paid (${formatMoney(verifyModalPayment.expected_amount_rwf)}).`
                  );
                  setVerifyModalPayment(null);
                  setTimeout(() => setPaymentActionNotice(null), 5000);
                }}
                className="accent-bg px-4 py-2 rounded-lg text-sm font-medium shadow-xs cursor-pointer"
              >
                Confirm Paid
              </button>
            </div>
          }
        >
          <div className="space-y-3 text-sm">
            {verifyModalError && (
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 font-medium">
                {verifyModalError}
              </div>
            )}
            <div className="bg-slate-50/90 dark:bg-[#151e30] p-3.5 rounded-xl space-y-1">
              <div>Method: <strong className="text-slate-900 dark:text-white">{verifyModalPayment.payment_method}</strong></div>
              <div>Full amount: <strong className="font-mono text-emerald-600 dark:text-emerald-400">{formatMoney(verifyModalPayment.expected_amount_rwf)}</strong></div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {verifyModalPayment.payment_method === 'Cash on Delivery'
                  ? 'Cash Receipt / Voucher # (optional)'
                  : 'MoMo / Bank / Card Reference *'}
              </label>
              <input
                type="text"
                value={verifyRefInput}
                onChange={(e) => setVerifyRefInput(e.target.value)}
                placeholder={verifyModalPayment.payment_method === 'Cash on Delivery' ? 'e.g. CASH-0482' : 'e.g. MOMO-992819'}
                className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-lg px-3 py-2 font-mono text-sm outline-none focus:border-slate-400"
              />
            </div>
          </div>
        </ModalShell>
      )}

      {/* Collect Balance Installment Modal */}
      {balanceModalPayment && (
        <ModalShell
          isOpen={!!balanceModalPayment}
          onClose={() => setBalanceModalPayment(null)}
          maxWidthClass="max-w-md"
          title="Collect Remaining Balance"
          subtitle={`#${balanceModalPayment.booking_id} · ${balanceModalPayment.customer_name}`}
          footer={
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setBalanceModalPayment(null)}
                className="px-4 py-2 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setBalanceModalError(null);
                  const amt = Math.round(Number(balanceAmountInput || 0));
                  if (amt <= 0) {
                    setBalanceModalError('Enter a positive payment amount.');
                    return;
                  }
                  const res = onRecordBalanceInstallment
                    ? onRecordBalanceInstallment(balanceModalPayment.id, amt, balanceRefInput)
                    : onUpdatePaymentStatus(
                        balanceModalPayment.id,
                        (balanceModalPayment.amount_rwf || 0) + amt >= (balanceModalPayment.expected_amount_rwf || 0)
                          ? 'Paid'
                          : 'Partially Paid',
                        (balanceModalPayment.amount_rwf || 0) + amt,
                        { momo_tx_id: balanceRefInput.trim() || undefined }
                      );
                  if (res && res.success === false) {
                    setBalanceModalError(res.error || 'Could not record balance installment.');
                    return;
                  }
                  setPaymentActionNotice(
                    `Recorded ${formatMoney(amt)} installment on #${balanceModalPayment.id}.`
                  );
                  setBalanceModalPayment(null);
                  setTimeout(() => setPaymentActionNotice(null), 5000);
                }}
                className="accent-bg px-4 py-2 rounded-lg text-sm font-medium shadow-xs cursor-pointer"
              >
                Save installment
              </button>
            </div>
          }
        >
          <div className="space-y-3 text-sm">
            {balanceModalError && (
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 font-medium">
                {balanceModalError}
              </div>
            )}
            <div className="bg-slate-50/90 dark:bg-[#151e30] p-3.5 rounded-xl space-y-1">
              <div>Already collected: <strong className="font-mono">{formatMoney(balanceModalPayment.amount_rwf)}</strong></div>
              <div>Remaining due: <strong className="font-mono text-rose-600 dark:text-rose-400">{formatMoney(Math.max(0, balanceModalPayment.expected_amount_rwf - balanceModalPayment.amount_rwf))}</strong></div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Installment Amount (RWF) *
              </label>
              <input
                type="number"
                min={100}
                value={balanceAmountInput}
                onChange={(e) => setBalanceAmountInput(Number(e.target.value))}
                className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-lg px-3 py-2 font-mono font-semibold outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Transaction / Receipt Code (optional)
              </label>
              <input
                type="text"
                value={balanceRefInput}
                onChange={(e) => setBalanceRefInput(e.target.value)}
                placeholder="e.g. MOMO-441029"
                className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-lg px-3 py-2 font-mono outline-none"
              />
            </div>
          </div>
        </ModalShell>
      )}

      {/* Add Payment Modal */}
      <ModalShell
        isOpen={isAddPaymentOpen}
        onClose={() => setIsAddPaymentOpen(false)}
        maxWidthClass="max-w-md"
        asForm
        onSubmit={handleSubmitNewPayment}
        title="Add payment"
        bodyClassName="p-5 sm:p-6 space-y-3.5 text-sm"
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setIsAddPaymentOpen(false)}
              className="px-4 py-2 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="accent-bg px-4 py-2 rounded-lg text-sm font-medium shadow-xs cursor-pointer"
            >
              Save payment
            </button>
          </div>
        }
      >
        {addPaymentError && (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 font-medium">
            {addPaymentError}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-slate-600 dark:text-slate-400 text-xs font-medium block mb-1">Record type</label>
            <select
              value={formData.record_type}
              onChange={(e) => setFormData({ ...formData, record_type: e.target.value as PaymentRecordType })}
              className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-lg px-3 py-2 outline-none cursor-pointer"
            >
              <option value="Payment">Payment</option>
              <option value="Invoice">Invoice</option>
              <option value="Deposit">Security Deposit</option>
              <option value="Refund">Refund</option>
            </select>
          </div>
          <div>
            <label className="text-slate-600 dark:text-slate-400 text-xs font-medium block mb-1">Invoice # (optional)</label>
            <input
              type="text"
              placeholder="e.g. INV-2026-0042"
              value={formData.invoice_number}
              onChange={(e) => setFormData({ ...formData, invoice_number: e.target.value })}
              className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-lg px-3 py-2 font-mono outline-none focus:border-slate-400"
            />
          </div>
        </div>

        <div>
          <label className="text-slate-600 dark:text-slate-400 text-xs font-medium block mb-1">Which booking?</label>
          <select
            value={formData.booking_id}
            onChange={(e) => {
              const bk = bookings.find((b) => b.id === e.target.value);
              setFormData({
                ...formData,
                booking_id: e.target.value,
                customer_name: bk?.client_name || formData.customer_name,
                customer_phone: bk?.client_phone || formData.customer_phone,
                amount_rwf: bk?.total_rwf || formData.amount_rwf,
                expected_amount_rwf: bk?.total_rwf || formData.expected_amount_rwf,
              });
            }}
            className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-lg px-3 py-2 outline-none cursor-pointer"
          >
            {bookings.map((b) => (
              <option key={b.id} value={b.id}>
                #{b.id} · {b.client_name} ({formatMoney(b.total_rwf)})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-slate-600 dark:text-slate-400 text-xs font-medium block mb-1">Guest name *</label>
            <input
              type="text"
              required
              value={formData.customer_name}
              onChange={(e) => setFormData({ ...formData, customer_name: e.target.value })}
              className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-lg px-3 py-2 outline-none focus:border-slate-400"
            />
          </div>

          <div>
            <label className="text-slate-600 dark:text-slate-400 text-xs font-medium block mb-1">Company (optional)</label>
            <input
              type="text"
              placeholder="e.g. Bank of Kigali"
              value={formData.organization}
              onChange={(e) => setFormData({ ...formData, organization: e.target.value })}
              className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-lg px-3 py-2 outline-none focus:border-slate-400"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-slate-600 dark:text-slate-400 text-xs font-medium block mb-1">Paid by *</label>
            <select
              value={formData.payment_method}
              onChange={(e) => setFormData({ ...formData, payment_method: e.target.value as PaymentMethod })}
              className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-lg px-3 py-2 outline-none cursor-pointer"
            >
              <option value="MTN Mobile Money">MTN Mobile Money</option>
              <option value="Bank Transfer">Bank transfer</option>
              <option value="Credit Card">Bank card</option>
              <option value="Airtel Money">Airtel Money</option>
              <option value="Cash on Delivery">Cash</option>
            </select>
          </div>

          <div>
            <label className="text-slate-600 dark:text-slate-400 text-xs font-medium block mb-1">
              {tr('Money Paid (RWF)')} *
            </label>
            <input
              type="number"
              required
              min="1000"
              value={formData.amount_rwf}
              onChange={(e) => setFormData({ ...formData, amount_rwf: Number(e.target.value) })}
              className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-lg px-3 py-2 font-mono font-semibold outline-none focus:border-slate-400"
            />
            {currency === 'USD' && (
              <span className="text-xs text-emerald-600 dark:text-emerald-400 font-mono mt-1 block">
                ≈ {formatMoney(formData.amount_rwf)}
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-slate-600 dark:text-slate-400 text-xs font-medium block mb-1">Status *</label>
            <select
              value={formData.status}
              onChange={(e) => setFormData({ ...formData, status: e.target.value as PaymentRecordStatus })}
              className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-lg px-3 py-2 outline-none cursor-pointer"
            >
              <option value="Paid">Paid in full</option>
              <option value="Partially Paid">Partly paid</option>
              <option value="Pending">Waiting</option>
            </select>
          </div>

          <div>
            <label className="text-slate-600 dark:text-slate-400 text-xs font-medium block mb-1">Payment code</label>
            <input
              type="text"
              placeholder="e.g. MOMO-992819"
              value={formData.momo_tx_id}
              onChange={(e) => setFormData({ ...formData, momo_tx_id: e.target.value })}
              className="w-full bg-white dark:bg-[#151e30] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-lg px-3 py-2 font-mono outline-none focus:border-slate-400"
            />
          </div>
        </div>
      </ModalShell>
    </div>
  );
};
