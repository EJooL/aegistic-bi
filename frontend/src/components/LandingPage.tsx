import React, { useState } from 'react';
import { Check, X } from 'lucide-react';
import { AegisticLogo } from './AegisticLogo';
import { InteractiveGridBackdrop } from './InteractiveGridBackdrop';
import { HeroStudioWorkbench } from './HeroStudioWorkbench';
import { ScrollPipelineShowcase } from './ScrollPipelineShowcase';

interface LandingPageProps {
  onNavigate: (path: string) => void;
  onLaunchQuestion: (question: string) => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onNavigate,
  onLaunchQuestion,
}) => {
  const [billingCycle, setBillingCycle] = useState<
    'monthly' | 'semiannual' | 'yearly'
  >('monthly');
  const [legalModal, setLegalModal] = useState<
    'terms' | 'privacy' | 'refund' | null
  >(null);

  const LEGAL_DOCS = {
    terms: {
      title: 'Terms of Service',
      body: [
        'Aegistic BI provides a cloud-based Business Intelligence platform powered by a Metrics-as-Code Semantic Layer and read-only SQL AST Guardrails.',
        'Subscriptions (Monthly, 6-Month, or Yearly Pro Plans) grant workspace access for the selected billing period. Users are responsible for the accuracy and legality of datasets uploaded to their workspace.',
        'Destructive SQL operations are strictly blocked by our AST firewall. Misuse or attempts to bypass workspace isolation may result in account suspension.',
      ],
    },
    privacy: {
      title: 'Privacy Policy',
      body: [
        'We collect only the account details required to operate your workspace (name, email, workspace name, and authentication tokens).',
        'Workspace dashboards, audit logs, and uploaded datasets are isolated per workspace. Payment processing is handled securely by Midtrans; Aegistic BI never stores your raw credit card numbers.',
        'You may request account and data deletion at any time by contacting our support email.',
      ],
    },
    refund: {
      title: 'Refund Policy',
      body: [
        'All users can explore Aegistic BI on the Free Plan (Rp 0) before upgrading to Pro.',
        'If you experience a billing error, duplicate charge, or critical technical issue within 7 days of purchasing a Pro Plan via Midtrans, contact support with your Order ID (AEG-PRO-...) for a full review and refund.',
        'Approved refunds are processed back to the original payment method within 5–10 business days.',
      ],
    },
  } as const;

  const proPricing = {
    monthly: {
      price: 'Rp 149.000',
      suffix: '/ month',
      sub: 'Billed monthly · Cancel anytime',
    },
    semiannual: {
      price: 'Rp 749.000',
      suffix: '/ 6 months',
      sub: 'Equivalent to Rp 124.833/mo · Save 16%',
    },
    yearly: {
      price: 'Rp 1.399.000',
      suffix: '/ year',
      sub: 'Equivalent to Rp 116.583/mo · Save 22%',
    },
  }[billingCycle];

  return (
    <div className="relative min-h-screen bg-[#08090A] text-[#F7F8F8] flex flex-col">
      <InteractiveGridBackdrop />

      {/* Linear-Style Minimal Sticky Navbar */}
      <header className="sticky top-0 z-30 w-full bg-[#08090A]/95 border-b border-white/[0.08]">
        <div className="max-w-[1280px] mx-auto px-6 sm:px-10 h-[58px] flex items-center justify-between gap-4">
          <AegisticLogo onClick={() => onNavigate('/')} />

          <nav
            className="hidden md:flex items-center gap-7"
            aria-label="Primary Navigation"
          >
            <a
              href="#overview"
              className="text-[13.5px] font-medium text-[#8A8F98] hover:text-[#F7F8F8] transition-colors"
            >
              Overview
            </a>
            <a
              href="#how-it-works"
              className="text-[13.5px] font-medium text-[#8A8F98] hover:text-[#F7F8F8] transition-colors"
            >
              How It Works
            </a>
            <a
              href="#why-aegistic"
              className="text-[13.5px] font-medium text-[#8A8F98] hover:text-[#F7F8F8] transition-colors"
            >
              Why Us
            </a>
            <a
              href="#pricing"
              className="text-[13.5px] font-medium text-[#8A8F98] hover:text-[#F7F8F8] transition-colors"
            >
              Pricing
            </a>
          </nav>

          <button
            type="button"
            onClick={() => onNavigate('/auth')}
            className="px-3.5 py-1.5 rounded-md bg-[#FFFFFF] hover:bg-[#E5E7EB] text-[#08090A] text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            Try It Now
          </button>
        </div>
      </header>

      <main className="relative z-10 flex-1">
        {/* SECTION 1 — FULL-VIEWPORT 2-COLUMN LINEAR HERO */}
        <section id="overview" className="max-w-[1280px] w-full mx-auto px-6 sm:px-10 py-12 lg:py-16 lg:min-h-[calc(100vh-58px)] flex items-center">
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
            {/* Left Column */}
            <div className="lg:col-span-5 space-y-6">
              <h1
                className="font-display text-[36px] sm:text-[44px] lg:text-[48px] font-semibold leading-[1.08] tracking-[-0.035em] text-[#FFFFFF]"
                style={{
                  textShadow:
                    '0 0 28px rgba(255, 255, 255, 0.45), 0 0 10px rgba(255, 255, 255, 0.25)',
                }}
              >
                <span className="block">Ask your data anything.</span>
                <span className="block">Audit every number.</span>
              </h1>

              <p className="text-[15.5px] font-normal leading-[1.65] text-[#8A8F98] max-w-[44ch]">
                Self-service analytics backed by a governed Semantic Layer and
                SQL AST guardrails. Fast answers for business teams, zero
                hallucinated math for Finance.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('/auth')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#FFFFFF] hover:bg-[#E5E7EB] text-[#08090A] text-[14px] font-semibold transition-colors"
                >
                  <span>Try It Now</span>
                  <span aria-hidden="true">→</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/app?view=benchmark')}
                  className="px-4 py-2.5 rounded-md bg-[#141518] hover:bg-[#1A1B1F] border border-white/[0.1] text-[#F7F8F8] text-[14px] font-medium transition-colors"
                >
                  Inspect Benchmark
                </button>
              </div>

              {/* Outcome-Driven Stat Strip (Measured from 60-Case Benchmark) */}
              <div className="pt-6 border-t border-white/[0.08] grid grid-cols-3 gap-6">
                <div>
                  <div className="kpi-number text-[22px] font-semibold text-[#F7F8F8] leading-none">
                    100%
                  </div>
                  <div className="text-[12px] text-[#8A8F98] mt-1.5">
                    Verified Accuracy
                  </div>
                </div>
                <div className="border-l border-white/[0.08] pl-5">
                  <div className="kpi-number text-[22px] font-semibold text-[#F7F8F8] leading-none">
                    0%
                  </div>
                  <div className="text-[12px] text-[#8A8F98] mt-1.5">
                    Hallucinated Math
                  </div>
                </div>
                <div className="border-l border-white/[0.08] pl-5">
                  <div className="kpi-number text-[22px] font-semibold text-[#F7F8F8] leading-none">
                    &lt; 20 ms
                  </div>
                  <div className="text-[12px] text-[#8A8F98] mt-1.5">
                    Live Answer Speed
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Interactive Product Preview */}
            <div className="lg:col-span-7 min-w-0">
              <HeroStudioWorkbench
                onLaunchQuestion={onLaunchQuestion}
                onNavigate={onNavigate}
              />
            </div>
          </div>
        </section>

        {/* SECTION 2 (5-Step Pipeline) + SECTION 3 (Trap Comparison) */}
        <div id="how-it-works">
          <ScrollPipelineShowcase
            onNavigate={onNavigate}
            onLaunchQuestion={onLaunchQuestion}
          />
        </div>

        {/* SECTION 4 — OPEN-CANVAS PRICING */}
        <section
          id="pricing"
          className="border-t border-white/[0.08] bg-[#08090A]"
        >
          <div className="max-w-[1080px] mx-auto px-6 sm:px-10 py-24 space-y-14">
            {/* Centered Header + Cycle Toggle */}
            <div className="max-w-[600px] mx-auto text-center flex flex-col items-center space-y-4">
              <div className="text-[12.5px] font-medium text-[#34D399]">
                Transparent Pricing
              </div>
              <h2
                className="font-display text-[32px] sm:text-[42px] font-semibold leading-[1.1] tracking-[-0.03em] text-[#FFFFFF]"
                style={{
                  textShadow:
                    '0 0 28px rgba(255, 255, 255, 0.45), 0 0 10px rgba(255, 255, 255, 0.25)',
                }}
              >
                Scale when your team is ready.
              </h2>
              <p className="text-[15px] text-[#8A8F98] leading-relaxed max-w-[46ch]">
                Governed self-service analytics at a fraction of legacy BI
                seat licenses. No hidden per-query fees.
              </p>

              {/* Billing Cycle Segmented Control */}
              <div className="pt-2 inline-flex items-center p-1 rounded-lg bg-[#0F1012] border border-white/[0.09]">
                {(
                  [
                    { id: 'monthly', label: 'Monthly', badge: null },
                    { id: 'semiannual', label: '6 Months', badge: '-16%' },
                    { id: 'yearly', label: 'Yearly', badge: '-22%' },
                  ] as const
                ).map((opt) => {
                  const active = billingCycle === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setBillingCycle(opt.id)}
                      className={`px-4 py-1.5 rounded-md text-[13px] font-medium transition-colors inline-flex items-center gap-1.5 ${
                        active
                          ? 'bg-[#FFFFFF] text-[#08090A] font-semibold'
                          : 'text-[#8A8F98] hover:text-[#F7F8F8]'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {opt.badge && (
                        <span
                          className={`text-[11px] font-semibold ${
                            active ? 'text-[#059669]' : 'text-[#34D399]'
                          }`}
                        >
                          {opt.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Open-Canvas 2-Column Split (Zero Bulky Cards) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-12 md:gap-0 border-t border-white/[0.08] pt-12">
              {/* FREE TIER */}
              <div className="md:pr-12 flex flex-col justify-between space-y-8">
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <span className="text-[15px] font-semibold text-[#F7F8F8]">
                      Free
                    </span>
                    <span className="text-[12px] text-[#8A8F98]">
                      Forever free
                    </span>
                  </div>

                  <div>
                    <div className="flex items-baseline gap-2">
                      <span className="kpi-number text-[44px] font-semibold text-[#F7F8F8] leading-none">
                        Rp 0
                      </span>
                      <span className="text-[14px] text-[#5F646D]">
                        / month
                      </span>
                    </div>
                    <p className="text-[13px] text-[#5F646D] mt-2">
                      Ideal for exploring governed BI &amp; your first dataset.
                    </p>
                  </div>

                  <ul className="space-y-3 pt-4 border-t border-white/[0.06] text-[13.5px] text-[#8A8F98]">
                    {[
                      'Built-in Nusantara Commerce Gold DWH',
                      '1 Excel (.xlsx), CSV, or Parquet upload',
                      'Up to 2 Live Dashboards',
                      '5-Gate sqlglot AST Firewall & Audit Trail',
                      'Bilingual English & Indonesian Query Guide',
                    ].map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#5F646D] shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate('/auth')}
                  className="w-full h-11 rounded-md bg-[#141518] hover:bg-[#1A1B1F] border border-white/[0.1] text-[#F7F8F8] text-[13.5px] font-medium transition-colors"
                >
                  Start Free →
                </button>
              </div>

              {/* PRO TIER */}
              <div className="md:border-l md:border-white/[0.08] md:pl-12 flex flex-col justify-between space-y-8">
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <span className="text-[15px] font-semibold text-[#FFFFFF]">
                      Pro
                    </span>
                    <span className="text-[12px] font-semibold text-[#34D399]">
                      Most Popular
                    </span>
                  </div>

                  <div>
                    <div className="flex items-baseline gap-2">
                      <span
                        className="kpi-number text-[44px] font-semibold text-[#FFFFFF] leading-none"
                        style={{
                          textShadow: '0 0 26px rgba(255, 255, 255, 0.25)',
                        }}
                      >
                        {proPricing.price}
                      </span>
                      <span className="text-[14px] text-[#8A8F98]">
                        {proPricing.suffix}
                      </span>
                    </div>
                    <p className="text-[13px] text-[#34D399] mt-2">
                      {proPricing.sub}
                    </p>
                  </div>

                  <ul className="space-y-3 pt-4 border-t border-white/[0.06] text-[13.5px] text-[#F7F8F8]/90">
                    {[
                      'Unlimited Excel (.xlsx), CSV & Live PostgreSQL sources',
                      'Unlimited 1-Click Auto-Generate Executive Dashboards',
                      '8 Executive Chart Types + Split-Screen Pro Customizer',
                      'Cloud-synced Read-Only Share Links & Export PDF',
                      'No-Code Visual Metric Builder + Raw YAML Studio',
                      'Isolated Workspace + Full Security & Query Audit Log',
                    ].map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#34D399] shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate('/auth')}
                  className="w-full h-11 rounded-md bg-[#FFFFFF] hover:bg-[#E5E7EB] text-[#08090A] text-[14px] font-semibold transition-all shadow-[0_0_24px_rgba(255,255,255,0.2)] hover:shadow-[0_0_32px_rgba(255,255,255,0.32)]"
                >
                  Upgrade to Pro →
                </button>
              </div>
            </div>

            {/* Quiet Payment Trust Line */}
            <div className="pt-4 text-center text-[12px] text-[#5F646D]">
              Instant activation via Midtrans · QRIS · Virtual Account (BCA,
              Mandiri, BNI, BRI) · GoPay · Credit Card
            </div>
          </div>
        </section>
      </main>

      {/* 3-Column Linear Obsidian Footer (Brand, Aegistic Suite, Legal & Support) */}
      <footer className="relative z-10 border-t border-white/[0.08] bg-[#08090A]">
        <div className="max-w-[1280px] mx-auto px-6 sm:px-10 py-14">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
            {/* Column 1: Brand */}
            <div className="md:col-span-5 space-y-3.5">
              <AegisticLogo onClick={() => onNavigate('/')} />
              <p className="text-[13.5px] text-[#8A8F98] leading-relaxed max-w-[34ch]">
                Verified Self-Service BI by Aegistic. Ask your data anything
                and audit every number.
              </p>
              <div className="text-[12px] text-[#5F646D] pt-1">
                © 2026 Aegistic. All rights reserved.
              </div>
            </div>

            {/* Column 2: Aegistic Suite */}
            <div className="md:col-span-4 space-y-3">
              <div className="text-[12.5px] font-semibold text-[#F7F8F8]">
                Aegistic Suite
              </div>
              <ul className="space-y-2.5 text-[13px]">
                <li className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('/')}
                    className="text-[#F7F8F8] hover:text-white font-medium transition-colors"
                  >
                    Aegistic BI
                  </button>
                  <span className="px-1.5 py-0.5 rounded bg-[#34D399]/10 border border-[#34D399]/25 text-[10.5px] font-semibold text-[#34D399]">
                    Live
                  </span>
                </li>
                {['Aegistic Equity', 'Aegistic Flow', 'Aegistic Pulse'].map(
                  (prod) => (
                    <li
                      key={prod}
                      className="flex items-center gap-2 text-[#8A8F98]"
                    >
                      <span>{prod}</span>
                      <span className="px-1.5 py-0.5 rounded bg-white/[0.04] border border-white/[0.08] text-[10.5px] text-[#5F646D]">
                        Soon
                      </span>
                    </li>
                  )
                )}
              </ul>
            </div>

            {/* Column 3: Legal & Support */}
            <div className="md:col-span-3 space-y-3">
              <div className="text-[12.5px] font-semibold text-[#F7F8F8]">
                Legal &amp; Support
              </div>
              <ul className="space-y-2.5 text-[13px] text-[#8A8F98]">
                <li>
                  <button
                    type="button"
                    onClick={() => setLegalModal('terms')}
                    className="hover:text-[#F7F8F8] transition-colors"
                  >
                    Terms of Service
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setLegalModal('privacy')}
                    className="hover:text-[#F7F8F8] transition-colors"
                  >
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setLegalModal('refund')}
                    className="hover:text-[#F7F8F8] transition-colors"
                  >
                    Refund Policy
                  </button>
                </li>
                <li>
                  <a
                    href="mailto:aegistic.id@gmail.com?subject=Aegistic%20BI%20Support"
                    className="hover:text-[#F7F8F8] transition-colors"
                  >
                    aegistic.id@gmail.com
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </footer>

      {/* Legal Policy Modal */}
      {legalModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setLegalModal(null)}
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={LEGAL_DOCS[legalModal].title}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[520px] rounded-xl bg-[#0F1012] border border-white/[0.12] p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="font-display text-[17px] font-semibold text-[#F7F8F8]">
                {LEGAL_DOCS[legalModal].title}
              </h3>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                aria-label="Close policy dialog"
                className="p-1 rounded text-[#8A8F98] hover:text-[#F7F8F8]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-[13.5px] text-[#8A8F98] leading-relaxed">
              {LEGAL_DOCS[legalModal].body.map((p, idx) => (
                <p key={idx}>{p}</p>
              ))}
            </div>
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="px-4 py-1.5 rounded-md bg-[#FFFFFF] hover:bg-[#E5E7EB] text-[#08090A] text-[12.5px] font-semibold transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
