import React, { useCallback, useEffect, useState } from 'react';
import {
  CreditCard,
  Check,
  RefreshCw,
  Loader2,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { formatIDR, formatTimestamp } from '../lib/api';
import {
  createMidtransCheckout,
  fetchBillingStatus,
  verifyMidtransOrder,
  type BillingStatusResponse,
} from '../lib/studioApi';

declare global {
  interface Window {
    snap?: {
      pay: (
        snapToken: string,
        callbacks?: {
          onSuccess?: (result?: unknown) => void;
          onPending?: (result?: unknown) => void;
          onError?: (result?: unknown) => void;
          onClose?: () => void;
        }
      ) => void;
    };
  }
}

const SNAP_SCRIPT_ID = 'aegistic-midtrans-snap-js';

function loadMidtransSnapScript(
  clientKey: string,
  isProduction: boolean
): Promise<void> {
  return new Promise((resolve, reject) => {
    const targetSrc = isProduction
      ? 'https://app.midtrans.com/snap/snap.js'
      : 'https://app.sandbox.midtrans.com/snap/snap.js';

    const existing = document.getElementById(SNAP_SCRIPT_ID) as HTMLScriptElement | null;
    if (existing) {
      if (
        existing.src === targetSrc &&
        existing.getAttribute('data-client-key') === clientKey &&
        window.snap
      ) {
        resolve();
        return;
      }
      existing.remove();
    }

    const script = document.createElement('script');
    script.id = SNAP_SCRIPT_ID;
    script.src = targetSrc;
    script.setAttribute('data-client-key', clientKey);
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () =>
      reject(new Error('Failed to load Midtrans Snap checkout script.'));
    document.head.appendChild(script);
  });
}

const FREE_FEATURES = [
  'Sample dataset + 1 Excel (.xlsx) or CSV upload',
  'Up to 2 Live Dashboards',
  '5-Gate SQL AST Guardrails & Read-Only Execution',
  'Full Query Audit Trail & Lineage',
];

const PRO_FEATURES = [
  'Unlimited Excel (.xlsx), CSV & Live PostgreSQL',
  'Unlimited 1-Click Auto-Generate Dashboards',
  'Custom Brand Hex Palette & Public Share Links',
  'Export PDF Executive Reports',
  'Priority Cloud Analytics Engine',
];

function paymentStatusBadge(status: string): {
  label: string;
  classes: string;
} {
  const s = (status || '').toLowerCase();
  if (s === 'paid' || s === 'settlement' || s === 'capture') {
    return {
      label: 'Paid',
      classes: 'bg-[#34D399]/10 text-[#34D399] border-[#34D399]/25',
    };
  }
  if (s === 'pending') {
    return {
      label: 'Pending',
      classes: 'bg-[#F59E0B]/10 text-[#F59E0B] border-[#F59E0B]/25',
    };
  }
  return {
    label: status || 'Failed',
    classes: 'bg-[#E5484D]/10 text-[#E5484D] border-[#E5484D]/25',
  };
}

export const BillingView: React.FC = () => {
  const [status, setStatus] = useState<BillingStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [billingCycle, setBillingCycle] = useState<'pro_monthly' | 'pro_semiannual' | 'pro_yearly'>('pro_monthly');
  const [verifyingOrderId, setVerifyingOrderId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadBilling = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchBillingStatus();
      setStatus(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load billing status from backend.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBilling();
  }, [loadBilling]);

  const handleVerifyOrder = async (orderId: string) => {
    setVerifyingOrderId(orderId);
    setError(null);
    try {
      const res = await verifyMidtransOrder(orderId);
      if (res.plan === 'pro') {
        setNotice(`Payment ${orderId} confirmed. Your workspace is now on Pro.`);
      } else {
        setNotice(`Order ${orderId} status: ${res.status}.`);
      }
      await loadBilling();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to verify payment.');
    } finally {
      setVerifyingOrderId(null);
    }
  };

  const handleUpgradePro = async () => {
    setError(null);
    setNotice(null);

    if (status && !status.midtrans_enabled) {
      setNotice(
        'Add MIDTRANS_SERVER_KEY and MIDTRANS_CLIENT_KEY to .env to enable live Midtrans Snap checkout.'
      );
      return;
    }

    setCheckoutLoading(true);
    try {
      const checkout = await createMidtransCheckout(billingCycle);
      await loadMidtransSnapScript(checkout.client_key, checkout.is_production);

      if (!window.snap?.pay) {
        if (checkout.redirect_url) {
          window.open(checkout.redirect_url, '_blank', 'noopener,noreferrer');
          setNotice(
            `Opened Midtrans payment page for order ${checkout.order_id}. Click Verify after completing payment.`
          );
          await loadBilling();
          return;
        }
        throw new Error('Midtrans Snap popup is unavailable.');
      }

      window.snap.pay(checkout.snap_token, {
        onSuccess: () => {
          void handleVerifyOrder(checkout.order_id);
        },
        onPending: () => {
          setNotice(
            `Payment pending for order ${checkout.order_id}. Complete payment and click Verify Status.`
          );
          void loadBilling();
        },
        onError: () => {
          setError('Payment could not be completed. Please try again.');
          void loadBilling();
        },
        onClose: () => {
          void loadBilling();
        },
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to start Midtrans Snap checkout.'
      );
    } finally {
      setCheckoutLoading(false);
    }
  };

  const isPro = (status?.plan || 'free').toLowerCase() === 'pro';
  const CYCLE_OPTIONS = [
    { id: 'pro_monthly' as const, label: 'Monthly', price: 149000, suffix: '/ month', badge: null },
    { id: 'pro_semiannual' as const, label: '6 Months', price: 749000, suffix: '/ 6 months', badge: 'Save 16%' },
    { id: 'pro_yearly' as const, label: 'Yearly', price: 1399000, suffix: '/ year', badge: 'Save 22%' },
  ];
  const selectedCycle = CYCLE_OPTIONS.find((c) => c.id === billingCycle) ?? CYCLE_OPTIONS[0];
  const proPrice = selectedCycle.price;
  const payments = status?.payments ?? [];

  return (
    <div className="flex-1 min-w-0 min-h-screen bg-[#08090A] text-[#F7F8F8] flex flex-col">
      {/* Header */}
      <header className="sticky top-[56px] lg:top-0 z-10 bg-[#08090A]/95 backdrop-blur-md border-b border-white/[0.08] px-5 sm:px-8 h-[68px] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-md bg-[#141518] border border-white/[0.08] flex items-center justify-center shrink-0">
            <CreditCard className="w-4 h-4 text-[#4EA7FC]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-[19px] font-semibold tracking-[-0.02em] text-[#F7F8F8] leading-tight truncate">
                Billing &amp; Plan
              </h1>
              <span
                className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold uppercase tracking-wide ${
                  isPro
                    ? 'bg-[#34D399]/10 text-[#34D399] border-[#34D399]/25'
                    : 'bg-[#141518] text-[#8A8F98] border-white/[0.08]'
                }`}
              >
                {isPro ? 'PRO' : 'FREE'}
              </span>
            </div>
            <p className="text-[12px] text-[#8A8F98] truncate">
              {isPro && status?.plan_expires_at
                ? `Active Pro workspace · Renews / expires ${formatTimestamp(status.plan_expires_at)}`
                : 'Manage your workspace subscription and Midtrans payment history'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadBilling()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#141518] hover:bg-[#1B1D21] border border-white/[0.08] text-[12.5px] font-medium text-[#F7F8F8] transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </header>

      <div className="flex-1 px-5 sm:px-8 py-7 max-w-[1160px] w-full mx-auto space-y-8">
        {/* Notices & Errors */}
        {notice && (
          <div className="rounded-lg bg-[#141518] border border-[#34D399]/25 px-4 py-3 flex items-start gap-2.5 text-[13px] text-[#F7F8F8]">
            <CheckCircle2 className="w-4 h-4 text-[#34D399] shrink-0 mt-0.5" />
            <span>{notice}</span>
          </div>
        )}

        {error && (
          <div className="rounded-lg bg-[#0F1012] border border-[#E5484D]/30 px-4 py-3 flex items-start gap-2.5 text-[13px] text-[#F7F8F8]">
            <AlertCircle className="w-4 h-4 text-[#E5484D] shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {status && !status.midtrans_enabled && (
          <div className="rounded-lg bg-[#0F1012] border border-white/[0.08] px-4 py-3 text-[12.5px] text-[#8A8F98]">
            Add <code className="font-mono text-[#D0D6E0]">MIDTRANS_SERVER_KEY</code> and{' '}
            <code className="font-mono text-[#D0D6E0]">MIDTRANS_CLIENT_KEY</code> to{' '}
            <code className="font-mono text-[#D0D6E0]">.env</code> to enable live Midtrans Snap checkout.
          </div>
        )}

        {/* 2-Column Plan Comparison */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Free Tier */}
          <div className="rounded-xl bg-[#0F1012] border border-white/[0.08] p-6 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-[18px] font-semibold text-[#F7F8F8]">
                  Free
                </h2>
                {!isPro && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#141518] border border-white/[0.08] text-[11px] font-medium text-[#8A8F98]">
                    Current Plan
                  </span>
                )}
              </div>

              <div className="flex items-baseline gap-1.5">
                <span className="font-display text-[32px] font-semibold tracking-[-0.03em] text-[#F7F8F8] tabular-nums">
                  Rp 0
                </span>
                <span className="text-[13px] text-[#8A8F98]">/ month</span>
              </div>

              <p className="text-[13px] text-[#8A8F98] leading-relaxed">
                Explore governed semantic analytics on the sample warehouse or test with your first spreadsheet.
              </p>

              <ul className="space-y-2.5 pt-2 border-t border-white/[0.06]">
                {FREE_FEATURES.map((feat) => (
                  <li
                    key={feat}
                    className="flex items-start gap-2.5 text-[13px] text-[#D0D6E0]"
                  >
                    <Check className="w-4 h-4 text-[#8A8F98] shrink-0 mt-0.5" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-2">
              <div className="w-full h-10 rounded-md bg-[#141518] border border-white/[0.08] text-[#8A8F98] text-[13px] font-medium flex items-center justify-center">
                {isPro ? 'Included in Pro' : 'Active Workspace Plan'}
              </div>
            </div>
          </div>

          {/* Pro Tier */}
          <div className="rounded-xl bg-[#0F1012] border border-white/[0.16] p-6 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-[18px] font-semibold text-[#F7F8F8]">
                    Pro
                  </h2>
                  <span className="px-2 py-0.5 rounded-full bg-[#34D399]/10 border border-[#34D399]/25 text-[11px] font-medium text-[#34D399]">
                    Recommended
                  </span>
                </div>
                {isPro && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#34D399]/10 border border-[#34D399]/25 text-[11px] font-semibold text-[#34D399]">
                    <ShieldCheck className="w-3 h-3" />
                    Active
                  </span>
                )}
              </div>

              {/* Billing Cycle Switcher */}
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#141518] border border-white/[0.08]">
                {CYCLE_OPTIONS.map((opt) => {
                  const active = billingCycle === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setBillingCycle(opt.id)}
                      className={`py-1.5 px-2 rounded-md text-[12px] font-medium transition-colors flex flex-col items-center leading-tight ${
                        active
                          ? 'bg-[#24262C] text-[#F7F8F8]'
                          : 'text-[#8A8F98] hover:text-[#F7F8F8]'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {opt.badge && (
                        <span className="text-[10px] text-[#34D399] font-medium mt-0.5">
                          {opt.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-baseline gap-1.5">
                <span className="font-display text-[32px] font-semibold tracking-[-0.03em] text-[#F7F8F8] tabular-nums">
                  {formatIDR(proPrice)}
                </span>
                <span className="text-[13px] text-[#8A8F98]">{selectedCycle.suffix}</span>
              </div>

              <p className="text-[13px] text-[#8A8F98] leading-relaxed">
                Full production BI workspace with unlimited data sources, executive auto-dashboards, and PDF exports.
              </p>

              <ul className="space-y-2.5 pt-2 border-t border-white/[0.06]">
                {PRO_FEATURES.map((feat) => (
                  <li
                    key={feat}
                    className="flex items-start gap-2.5 text-[13px] text-[#F7F8F8]"
                  >
                    <Check className="w-4 h-4 text-[#34D399] shrink-0 mt-0.5" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-2 space-y-2">
              <button
                type="button"
                onClick={() => void handleUpgradePro()}
                disabled={checkoutLoading || isPro}
                className="w-full h-10 rounded-md bg-[#FFFFFF] hover:bg-[#E5E7EB] disabled:opacity-60 text-[#08090A] text-[13.5px] font-semibold transition-colors inline-flex items-center justify-center gap-2"
              >
                {checkoutLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Opening Midtrans Checkout...</span>
                  </>
                ) : isPro ? (
                  <span>Pro Plan Active</span>
                ) : (
                  <span>Upgrade to Pro — {formatIDR(proPrice)}</span>
                )}
              </button>
              <p className="text-[11.5px] text-[#5F646D] text-center">
                Secured by Midtrans Snap · QRIS, GoPay, Virtual Account &amp; Cards
              </p>
            </div>
          </div>
        </div>

        {/* Recent Payment History */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[15.5px] font-semibold text-[#F7F8F8]">
              Recent Payment History
            </h2>
            <span className="text-[12px] text-[#8A8F98] tabular-nums">
              {payments.length} {payments.length === 1 ? 'transaction' : 'transactions'}
            </span>
          </div>

          <div className="rounded-lg bg-[#0F1012] border border-white/[0.08] overflow-hidden">
            {loading ? (
              <div className="py-10 text-center text-[13px] text-[#8A8F98]">
                Loading payment history...
              </div>
            ) : payments.length === 0 ? (
              <div className="py-10 px-6 text-center space-y-1">
                <Clock className="w-5 h-5 text-[#5F646D] mx-auto" />
                <p className="text-[13.5px] font-medium text-[#F7F8F8]">
                  No payments yet
                </p>
                <p className="text-[12.5px] text-[#8A8F98]">
                  Your Midtrans Snap transactions will appear here after checkout.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead>
                    <tr className="bg-[#141518] border-b border-white/[0.08] text-[11px] font-semibold uppercase tracking-wider text-[#8A8F98]">
                      <th className="px-4 py-2.5">Order ID</th>
                      <th className="px-4 py-2.5">Plan</th>
                      <th className="px-4 py-2.5">Amount</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Date</th>
                      <th className="px-4 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {payments.map((p) => {
                      const badge = paymentStatusBadge(p.status);
                      const isPending = (p.status || '').toLowerCase() === 'pending';
                      return (
                        <tr key={p.order_id} className="hover:bg-white/[0.015]">
                          <td className="px-4 py-3 font-mono text-[12px] text-[#F7F8F8] whitespace-nowrap">
                            {p.order_id}
                          </td>
                          <td className="px-4 py-3 uppercase text-[12px] font-medium text-[#D0D6E0]">
                            {p.plan}
                          </td>
                          <td className="px-4 py-3 text-[#F7F8F8] tabular-nums whitespace-nowrap">
                            {formatIDR(p.amount_idr)}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11.5px] font-medium ${badge.classes}`}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-[12px] text-[#8A8F98] tabular-nums whitespace-nowrap">
                            {formatTimestamp(p.created_at)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {isPending ? (
                              <button
                                type="button"
                                disabled={verifyingOrderId === p.order_id}
                                onClick={() => void handleVerifyOrder(p.order_id)}
                                className="px-2.5 py-1 rounded bg-[#141518] hover:bg-[#1B1D21] border border-white/[0.08] text-[11.5px] font-medium text-[#F7F8F8] disabled:opacity-50"
                              >
                                {verifyingOrderId === p.order_id
                                  ? 'Verifying...'
                                  : 'Verify Status'}
                              </button>
                            ) : (
                              <span className="text-[12px] text-[#5F646D]">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
