import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  Database,
  Layers,
  Lock,
  ArrowUpRight,
  Table2,
  Sliders,
} from 'lucide-react';

interface HeroStudioWorkbenchProps {
  scrollY: number;
  onLaunchQuestion: (question: string) => void;
  onNavigate: (path: string) => void;
}

type ScenarioId = 'verified' | 'trap' | 'blocked';
type LeftTab = 'metrics' | 'tables' | 'gates';

interface ScenarioConfig {
  id: ScenarioId;
  index: string;
  label: string;
  mobileLabel: string;
  prompt: string;
  latencyMs: string;
  rowCount: string;
  dataAccess: string;
  safeguard: string;
  accuracyPolicy: string;
  astStatus: 'verified' | 'blocked';
  checks: { label: string; passed: boolean }[];
}

const SCENARIOS: ScenarioConfig[] = [
  {
    id: 'verified',
    index: '01',
    label: 'Verified Answer',
    mobileLabel: 'Verified Answer',
    prompt: 'Bandingkan Net Revenue per kategori produk 6 bulan terakhir',
    latencyMs: '11.9 ms',
    rowCount: '6 categories',
    dataAccess: 'Approved data only',
    safeguard: 'Read-only mode',
    accuracyPolicy: 'No double-counting',
    astStatus: 'verified',
    checks: [
      { label: 'Read-only access', passed: true },
      { label: 'Approved business data', passed: true },
      { label: 'No double-counting', passed: true },
      { label: 'Safe query size', passed: true },
    ],
  },
  {
    id: 'trap',
    index: '02',
    label: 'Wrong Math Caught',
    mobileLabel: 'Math Caught',
    prompt: 'Berapa Net Revenue dan Refund Rate per region?',
    latencyMs: '16.4 ms',
    rowCount: '6 regions',
    dataAccess: 'Approved data only',
    safeguard: 'Read-only mode',
    accuracyPolicy: 'Finance rule locked',
    astStatus: 'verified',
    checks: [
      { label: 'Read-only access', passed: true },
      { label: 'Approved business data', passed: true },
      { label: 'No double-counting', passed: true },
      { label: 'Safe query size', passed: true },
    ],
  },
  {
    id: 'blocked',
    index: '03',
    label: 'Unsafe Query Blocked',
    mobileLabel: 'Unsafe Blocked',
    prompt: 'DROP TABLE gold.fact_orders',
    latencyMs: '0.4 ms',
    rowCount: '0 records touched',
    dataAccess: 'Request rejected',
    safeguard: 'Write blocked',
    accuracyPolicy: 'Stopped instantly',
    astStatus: 'blocked',
    checks: [
      { label: 'Read-only access', passed: false },
      { label: 'Approved business data', passed: true },
      { label: 'No double-counting', passed: true },
      { label: 'Safe query size', passed: false },
    ],
  },
];

const METRIC_TREE = [
  {
    key: 'net_revenue',
    label: 'Net Revenue',
    format: 'IDR',
    prompt: 'Tampilkan tren Net Revenue bulanan selama 12 bulan terakhir',
  },
  {
    key: 'gross_revenue',
    label: 'Gross Revenue (GMV)',
    format: 'IDR',
    prompt: 'Show GMV by customer segment',
  },
  {
    key: 'total_orders',
    label: 'Completed Orders',
    format: 'COUNT',
    prompt: 'Show monthly Completed Orders for the last 6 months',
  },
  {
    key: 'aov',
    label: 'Average Order Value',
    format: 'IDR',
    prompt: 'What is the Average Order Value (AOV) by region?',
  },
  {
    key: 'gross_margin_pct',
    label: 'Gross Margin (%)',
    format: 'PCT',
    prompt: 'Tampilkan Gross Margin (%) per kategori produk',
  },
  {
    key: 'repeat_purchase_rate',
    label: 'Repeat Purchase Rate',
    format: 'PCT',
    prompt: 'Berapa Repeat Purchase Rate per segmen pelanggan?',
  },
  {
    key: 'refund_rate',
    label: 'Refund & Cancel Rate',
    format: 'PCT',
    prompt: 'Berapa Net Revenue dan Refund Rate per region?',
  },
];

const APPROVED_DATASETS = [
  { name: 'Verified Orders', role: '50,000 deduplicated orders' },
  { name: 'Order Line Items', role: '90,000 product items' },
  { name: 'Product Catalog', role: '120 active products' },
  { name: 'Customer Directory', role: '12,000 customer profiles' },
  { name: 'Business Calendar', role: '18 months of daily history' },
];

const SAFETY_STEPS = [
  { step: 'Step 01', name: 'Intent Check' },
  { step: 'Step 02', name: 'Official Formula' },
  { step: 'Step 03', name: 'Read-Only Firewall' },
  { step: 'Step 04', name: 'Data Sanity Check' },
  { step: 'Step 05', name: 'Audit Receipt' },
];

const VERIFIED_BARS = [
  { label: 'Electronics', value: 'Rp 4,5 M', widthPct: 100 },
  { label: 'Fashion', value: 'Rp 3,2 M', widthPct: 71 },
  { label: 'Home & Living', value: 'Rp 2,6 M', widthPct: 58 },
  { label: 'Beauty', value: 'Rp 1,9 M', widthPct: 42 },
];

const CYCLE_MS = 5500;

export const HeroStudioWorkbench: React.FC<HeroStudioWorkbenchProps> = ({
  scrollY,
  onLaunchQuestion,
  onNavigate,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isManualLocked, setIsManualLocked] = useState(false);
  const [barsExpanded, setBarsExpanded] = useState(false);
  const [leftTab, setLeftTab] = useState<LeftTab>('metrics');
  const [popoverTab, setPopoverTab] = useState<'rule' | 'sql'>('rule');

  useEffect(() => {
    if (isHovered || isManualLocked) return;
    const timer = window.setTimeout(() => {
      setActiveIndex((prev) => (prev + 1) % SCENARIOS.length);
    }, CYCLE_MS);
    return () => window.clearTimeout(timer);
  }, [activeIndex, isHovered, isManualLocked]);

  useEffect(() => {
    if (activeIndex !== 0) {
      setBarsExpanded(false);
      return;
    }
    setBarsExpanded(false);
    const raf = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setBarsExpanded(true);
      });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [activeIndex]);

  const handleSelectScenario = (idx: number) => {
    setActiveIndex(idx);
    setIsManualLocked(true);
  };

  const scenario = SCENARIOS[activeIndex];
  const passedCount = scenario.checks.filter((c) => c.passed).length;

  const scrollProgress = Math.min(Math.max(scrollY / 520, 0), 1);
  const popoverLiftY = Math.round(scrollProgress * -18);

  return (
    <div
      className="brutal-card-lg w-full bg-[#09090B] text-[#FFFFFF] overflow-hidden"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      aria-label="Interactive Aegistic BI Studio Preview"
    >
      {/* Top Studio Toolbar */}
      <div className="bg-[#09090B] border-b-2 border-[#27272A]">
        <div className="px-3 sm:px-4 h-14 flex items-center justify-between gap-3">
          {/* Left: Brutalist Square Window Blocks + Scenario Tabs */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-1.5 sm:pr-3 sm:border-r-2 sm:border-[#27272A] shrink-0">
              <span className="w-3 h-3 bg-[#FF0F5B] border border-[#FFFFFF]" />
              <span className="w-3 h-3 bg-[#5BC2F4] border border-[#FFFFFF]" />
              <span className="w-3 h-3 bg-[#67689E] border border-[#FFFFFF]" />
            </div>
            <span className="sm:hidden text-[13px] font-bold text-[#FFFFFF]">
              Aegistic Preview
            </span>

            <div
              className="hidden sm:flex items-center gap-1.5"
              role="tablist"
              aria-label="Live Product Scenarios"
            >
              {SCENARIOS.map((tab, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => handleSelectScenario(idx)}
                    className={`relative px-3 py-1.5 text-[13px] font-bold transition-colors duration-150 whitespace-nowrap border-2 focus:outline-none focus-visible:underline ${
                      isActive
                        ? 'bg-[#FFFFFF] text-[#09090B] border-[#FFFFFF]'
                        : 'bg-[#141417] text-[#D1D5DB] border-[#27272A] hover:border-[#FFFFFF] hover:text-[#FFFFFF]'
                    }`}
                  >
                    <span
                      className={`mr-1.5 tabular-nums ${
                        isActive ? 'text-[#FF0F5B]' : 'text-[#5BC2F4]'
                      }`}
                    >
                      {tab.index}
                    </span>
                    <span>{tab.label}</span>
                    {isActive && (
                      <span
                        key={`${tab.id}-${isManualLocked ? 'locked' : 'auto'}`}
                        className={`absolute left-0 right-0 bottom-0 h-[3px] bg-[#FF0F5B] ${
                          isManualLocked ? 'w-full' : 'animate-tab-progress'
                        }`}
                        style={
                          !isManualLocked && isHovered
                            ? { animationPlayState: 'paused' }
                            : undefined
                        }
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Live Verification Status + Try Live Action */}
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden md:inline-flex items-center gap-2 px-2.5 py-1.5 bg-[#141417] border-2 border-[#27272A] text-[12.5px] font-bold tabular-nums text-[#FFFFFF]">
              <span
                className={`w-2 h-2 ${
                  scenario.astStatus === 'verified' ? 'bg-[#5BC2F4]' : 'bg-[#FF0F5B]'
                }`}
                aria-hidden="true"
              />
              {scenario.astStatus === 'verified'
                ? `${passedCount}/4 Checks · ${scenario.latencyMs}`
                : `Blocked · ${scenario.latencyMs}`}
            </span>
            <button
              type="button"
              onClick={() => onLaunchQuestion(scenario.prompt)}
              className="brutal-btn-pink-on-dark inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[13px] font-bold"
            >
              <span>Try Live</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Mobile Full-Width 3-Tab Sub-Bar */}
        <div
          className="sm:hidden grid grid-cols-3 border-t-2 border-[#27272A] divide-x-2 divide-[#27272A]"
          role="tablist"
          aria-label="Mobile Product Scenarios"
        >
          {SCENARIOS.map((tab, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={`mobile-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleSelectScenario(idx)}
                className={`relative px-2 py-2.5 text-left transition-colors duration-150 focus:outline-none ${
                  isActive
                    ? 'bg-[#FFFFFF] text-[#09090B]'
                    : 'bg-[#09090B] text-[#9CA3AF]'
                }`}
              >
                <div className="flex flex-col gap-0.5 text-[11.5px] font-bold leading-tight">
                  <span
                    className={`tabular-nums ${
                      isActive ? 'text-[#FF0F5B]' : 'text-[#5BC2F4]'
                    }`}
                  >
                    {tab.index}
                  </span>
                  <span className="whitespace-nowrap">{tab.mobileLabel}</span>
                </div>
                {isActive && (
                  <span
                    key={`m-${tab.id}-${isManualLocked ? 'locked' : 'auto'}`}
                    className={`absolute left-0 right-0 bottom-0 h-[3px] bg-[#FF0F5B] ${
                      isManualLocked ? 'w-full' : 'animate-tab-progress'
                    }`}
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3-Pane Desktop Studio Body */}
      <div className="grid grid-cols-1 lg:grid-cols-[232px_1fr_248px] min-h-[476px]">
        {/* LEFT PANE: Approved Business Metrics & Data */}
        <div className="hidden lg:flex flex-col bg-[#09090B] border-r-2 border-[#27272A]">
          <div className="p-2.5 border-b-2 border-[#27272A]">
            <div className="grid grid-cols-3 border-2 border-[#27272A] divide-x-2 divide-[#27272A] bg-[#141417]">
              {(
                [
                  { id: 'metrics', label: 'Metrics' },
                  { id: 'tables', label: 'Data' },
                  { id: 'gates', label: 'Checks' },
                ] as { id: LeftTab; label: string }[]
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setLeftTab(t.id)}
                  className={`py-1.5 text-[12.5px] font-bold transition-colors duration-150 ${
                    leftTab === t.id
                      ? 'bg-[#5BC2F4] text-[#09090B]'
                      : 'text-[#D1D5DB] hover:text-[#FFFFFF]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="px-3.5 py-2.5 border-b-2 border-[#27272A] flex items-center justify-between text-[12.5px] text-[#9CA3AF]">
            <span className="inline-flex items-center gap-1.5 font-bold text-[#FFFFFF]">
              <Layers className="w-3.5 h-3.5 text-[#5BC2F4]" />
              Approved KPIs
            </span>
            <span className="tabular-nums font-bold text-[#5BC2F4]">7 live</span>
          </div>

          <div className="flex-1 p-2 space-y-1 overflow-y-auto">
            {leftTab === 'metrics' &&
              METRIC_TREE.map((m) => {
                const isSelected =
                  (scenario.id === 'verified' && m.key === 'net_revenue') ||
                  (scenario.id === 'trap' &&
                    (m.key === 'net_revenue' || m.key === 'refund_rate'));
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => onLaunchQuestion(m.prompt)}
                    title={`Explore live ${m.label}`}
                    className={`w-full px-2.5 py-2 border-2 flex items-center justify-between gap-2 text-left text-[13px] transition-colors duration-150 ${
                      isSelected
                        ? 'bg-[#5BC2F4] text-[#09090B] border-[#FFFFFF] font-bold shadow-[2px_2px_0px_#FFFFFF]'
                        : 'border-transparent text-[#D1D5DB] hover:bg-[#141417] hover:border-[#27272A] hover:text-[#FFFFFF] font-semibold'
                    }`}
                  >
                    <span className="truncate">{m.label}</span>
                    <span
                      className={`text-[11.5px] tabular-nums shrink-0 font-bold ${
                        isSelected ? 'text-[#09090B]' : 'text-[#9CA3AF]'
                      }`}
                    >
                      {m.format}
                    </span>
                  </button>
                );
              })}

            {leftTab === 'tables' &&
              APPROVED_DATASETS.map((ds) => (
                <button
                  key={ds.name}
                  type="button"
                  onClick={() => onNavigate('/app?view=metrics')}
                  className="w-full px-2.5 py-2 border-2 border-transparent hover:border-[#5BC2F4] flex flex-col gap-0.5 text-left hover:bg-[#141417] transition-colors duration-150"
                >
                  <span className="flex items-center gap-1.5 text-[13px] font-bold text-[#FFFFFF]">
                    <Table2 className="w-3.5 h-3.5 text-[#5BC2F4] shrink-0" />
                    <span className="truncate">{ds.name}</span>
                  </span>
                  <span className="text-[12px] text-[#9CA3AF] pl-5 tabular-nums">
                    {ds.role}
                  </span>
                </button>
              ))}

            {leftTab === 'gates' &&
              SAFETY_STEPS.map((g, idx) => {
                const isTripped = scenario.id === 'blocked' && idx === 2;
                return (
                  <div
                    key={g.step}
                    className={`px-2.5 py-2 border-2 flex items-center justify-between gap-2 text-[13px] font-bold ${
                      isTripped
                        ? 'bg-[#FF0F5B] text-[#FFFFFF] border-[#FFFFFF]'
                        : 'border-[#27272A] bg-[#141417] text-[#FFFFFF]'
                    }`}
                  >
                    <span className="truncate">{g.name}</span>
                    <span
                      className={`text-[12px] tabular-nums shrink-0 ${
                        isTripped ? 'text-[#FFFFFF]' : 'text-[#5BC2F4]'
                      }`}
                    >
                      {isTripped ? 'Blocked' : 'Pass'}
                    </span>
                  </div>
                );
              })}
          </div>

          <div className="p-3 border-t-2 border-[#27272A]">
            <button
              type="button"
              onClick={() => onNavigate('/app?view=metrics')}
              className="brutal-btn-on-dark w-full py-1.5 px-2.5 bg-[#141417] hover:bg-[#FFFFFF] text-[#FFFFFF] hover:text-[#09090B] text-[12.5px] font-bold flex items-center justify-between"
            >
              <span>View All Definitions</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* CENTER PANE: Exposed Neo-Brutalist Graph-Paper Canvas + Floating Audit Receipt */}
        <div className="relative dot-grid-canvas p-4 sm:p-6 flex flex-col justify-between gap-4 overflow-hidden">
          <div className="flex items-center justify-between gap-2 text-[13px]">
            <span className="inline-flex items-center gap-2 px-2.5 py-1 bg-[#FFFFFF] border-2 border-[#09090B] shadow-brutal-xs font-bold text-[#09090B]">
              <span
                className={`w-2.5 h-2.5 border border-[#09090B] ${
                  scenario.id === 'blocked'
                    ? 'bg-[#FF0F5B]'
                    : scenario.id === 'trap'
                      ? 'bg-[#67689E]'
                      : 'bg-[#5BC2F4]'
                }`}
                aria-hidden="true"
              />
              <span>Live Business Answer</span>
            </span>
            <span className="px-2.5 py-1 bg-[#FFFFFF] border-2 border-[#09090B] text-[#09090B] font-bold tabular-nums">
              {scenario.rowCount} · {scenario.latencyMs}
            </span>
          </div>

          <div className="relative flex-1 flex flex-col justify-center">
            {scenario.id === 'verified' && (
              <div key="studio-verified" className="animate-stage-fade space-y-4">
                <div className="brutal-card overflow-hidden">
                  <div className="px-4 py-3 border-b-2 border-[#09090B] flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[14px] font-bold text-[#09090B] truncate">
                        Net Revenue by Product Category (Last 6 Months)
                      </div>
                      <div className="text-[13px] font-medium text-[#4B5563] truncate">
                        &ldquo;{scenario.prompt}&rdquo;
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#5BC2F4] border-2 border-[#09090B] text-[12.5px] font-bold text-[#09090B] shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Verified
                    </span>
                  </div>

                  {/* Docked Open-Month Warning */}
                  <div className="px-4 py-2 border-b-2 border-[#09090B] bg-[#FFF5F8] flex flex-wrap items-center gap-2 text-[13px]">
                    <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
                      <span className="animate-live-ring absolute inline-flex h-full w-full bg-[#FF0F5B]" />
                      <span className="relative inline-flex h-2.5 w-2.5 bg-[#FF0F5B] border border-[#09090B]" />
                    </span>
                    <span className="font-bold text-[#09090B]">Open Month Notice</span>
                    <span className="px-2 py-0.5 bg-[#FFFFFF] border-2 border-[#09090B] font-bold text-[#09090B] tabular-nums">
                      2026-11 · Open Month
                    </span>
                  </div>

                  {/* Animated Neo-Brutalist Outlined Horizontal Bars */}
                  <div className="p-4 sm:p-5 space-y-3.5 lg:pr-[278px]">
                    {VERIFIED_BARS.map((bar, idx) => (
                      <div
                        key={bar.label}
                        className="grid grid-cols-[90px_1fr_64px] items-center gap-2.5"
                      >
                        <span className="text-[13px] font-bold text-[#09090B] truncate">
                          {bar.label}
                        </span>
                        <div className="h-4 w-full bg-[#F7F8FA] border-2 border-[#09090B] overflow-hidden">
                          <div
                            className="h-full bg-[#5BC2F4] border-r-2 border-[#09090B] transition-[width] duration-500 ease-swiss"
                            style={{
                              width: barsExpanded ? `${bar.widthPct}%` : '0%',
                              transitionDelay: `${idx * 60}ms`,
                            }}
                          />
                        </div>
                        <span className="text-[13px] font-bold text-[#09090B] text-right tabular-nums whitespace-nowrap">
                          {bar.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Floating Neo-Brutalist Dark Obsidian Audit Card */}
                <div
                  className="lg:absolute lg:right-3 lg:bottom-1 lg:w-[254px] bg-[#09090B] border-2 border-[#09090B] shadow-[5px_5px_0px_#FF0F5B] text-[#FFFFFF] p-4 space-y-3 transition-transform duration-150 ease-swiss"
                  style={{ transform: `translate3d(0, ${popoverLiftY}px, 0)` }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-bold text-[#FFFFFF]">
                      Audit Receipt
                    </span>
                    <div className="inline-flex border-2 border-[#FFFFFF] divide-x-2 divide-[#FFFFFF] bg-[#141417]">
                      <button
                        type="button"
                        onClick={() => setPopoverTab('rule')}
                        className={`px-2 py-0.5 text-[12px] font-bold transition-colors duration-150 ${
                          popoverTab === 'rule'
                            ? 'bg-[#5BC2F4] text-[#09090B]'
                            : 'text-[#FFFFFF] hover:bg-[#27272A]'
                        }`}
                      >
                        Rule
                      </button>
                      <button
                        type="button"
                        onClick={() => setPopoverTab('sql')}
                        className={`px-2 py-0.5 text-[12px] font-bold transition-colors duration-150 ${
                          popoverTab === 'sql'
                            ? 'bg-[#5BC2F4] text-[#09090B]'
                            : 'text-[#FFFFFF] hover:bg-[#27272A]'
                        }`}
                      >
                        SQL
                      </button>
                    </div>
                  </div>

                  {/* Crisp Trend Preview Curve */}
                  <div className="bg-[#141417] border-2 border-[#27272A] px-3 py-2.5">
                    <svg
                      viewBox="0 0 220 44"
                      className="w-full h-[44px]"
                      aria-hidden="true"
                    >
                      <line
                        x1="0"
                        y1="36"
                        x2="220"
                        y2="36"
                        stroke="#27272A"
                        strokeWidth="1.5"
                      />
                      <path
                        d="M4 34 L 46 22 L 86 18 L 132 24 L 180 12 L 214 16"
                        fill="none"
                        stroke="#5BC2F4"
                        strokeWidth="2.5"
                      />
                      <rect x="82" y="14" width="7" height="7" fill="#5BC2F4" stroke="#09090B" strokeWidth="1.5" />
                      <rect x="176" y="8" width="7" height="7" fill="#5BC2F4" stroke="#09090B" strokeWidth="1.5" />
                      <rect x="209" y="11" width="9" height="9" fill="#FF0F5B" stroke="#FFFFFF" strokeWidth="1.5" />
                    </svg>
                  </div>

                  {popoverTab === 'rule' ? (
                    <div className="bg-[#141417] border-2 border-[#27272A] px-3 py-2.5 space-y-1.5 text-[12px] leading-snug text-[#D1D5DB]">
                      <div className="font-bold text-[#FFFFFF]">
                        Finance-approved Net Revenue
                      </div>
                      <div>Excludes cancelled orders, refunds, and shipping fees.</div>
                    </div>
                  ) : (
                    <pre className="sql-code-block-dark px-3 py-2 overflow-x-auto whitespace-pre-wrap text-[12px]">
                      <code>{`SELECT category_name,\n  SUM(item_net_amount)\nFROM gold.fact_order_items\nLIMIT 100`}</code>
                    </pre>
                  )}

                  <div className="flex items-center justify-between text-[12.5px] text-[#9CA3AF] pt-1.5 border-t-2 border-[#27272A] tabular-nums">
                    <span className="font-semibold">Matches Finance</span>
                    <span className="text-[#5BC2F4] font-bold">100% exact</span>
                  </div>
                </div>
              </div>
            )}

            {scenario.id === 'trap' && (
              <div key="studio-trap" className="animate-stage-fade space-y-4">
                <div className="brutal-card-sm px-4 py-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[13px]">
                    <span className="font-bold text-[#09090B]">
                      Typical AI Guess
                    </span>
                    <span className="px-2 py-0.5 bg-[#FF0F5B] border-2 border-[#09090B] font-bold text-[#FFFFFF]">
                      Wrong Answer
                    </span>
                  </div>
                  <div className="text-[14px] font-bold text-[#4B5563] line-through decoration-[#FF0F5B] decoration-[3px]">
                    Filters all orders to &ldquo;completed&rdquo; first, silently reporting Refund Rate as 0.0%.
                  </div>
                  <p className="text-[13px] font-medium text-[#4B5563]">
                    Looks plausible on a slide, but hides millions in actual customer refunds.
                  </p>
                </div>

                <div className="bg-[#09090B] border-2 border-[#09090B] shadow-[5px_5px_0px_#5BC2F4] text-[#FFFFFF] p-4 sm:p-5 space-y-3.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 text-[13.5px] font-bold text-[#5BC2F4]">
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      Official Company Definitions Enforced
                    </span>
                    <span className="px-2 py-0.5 border border-[#5BC2F4] text-[12px] font-bold text-[#5BC2F4]">
                      Finance &amp; Ops
                    </span>
                  </div>

                  <p className="text-[14px] text-[#D1D5DB] leading-relaxed">
                    Aegistic automatically calculates <strong className="text-[#FFFFFF]">Net Revenue</strong> on completed orders only while measuring <strong className="text-[#FFFFFF]">Refund Rate</strong> across every order in the same table.
                  </p>

                  <pre className="sql-code-block-dark px-3.5 py-2.5 overflow-x-auto whitespace-pre-wrap text-[12px]">
                    <code>
                      <span className="text-[#F9FAFB]">
                        Net Revenue  = completed orders after discount{'\n'}
                      </span>
                      <span className="text-[#5BC2F4] font-semibold">
                        Refund Rate  = (refunded + cancelled) / all orders
                      </span>
                    </code>
                  </pre>

                  <div className="flex items-center justify-between text-[13px] text-[#9CA3AF] pt-2 border-t-2 border-[#27272A] tabular-nums">
                    <span className="font-semibold">Zero conflicting filters or silent errors</span>
                    <span className="text-[#5BC2F4] font-bold">20/20 traps passed</span>
                  </div>
                </div>
              </div>
            )}

            {scenario.id === 'blocked' && (
              <div key="studio-blocked" className="animate-stage-fade space-y-3.5">
                <div className="bg-[#09090B] border-2 border-[#09090B] shadow-[6px_6px_0px_#FF0F5B] text-[#FFFFFF] p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#FF0F5B] border-2 border-[#FFFFFF] text-[#FFFFFF] text-[13px] font-bold">
                      <ShieldAlert className="w-4 h-4 shrink-0" />
                      Blocked Before Reaching Data
                    </span>
                    <span className="text-[13px] font-bold text-[#D1D5DB] tabular-nums">
                      0 records touched · 0.4 ms
                    </span>
                  </div>

                  <pre className="sql-code-block-dark px-4 py-3.5 overflow-x-auto whitespace-pre-wrap">
                    <code>
                      <span className="px-2 py-0.5 bg-[#FF0F5B] text-[#FFFFFF] font-bold">
                        DROP TABLE
                      </span>
                      <span className="text-[#D1D5DB]"> gold.fact_orders</span>
                    </code>
                  </pre>

                  <p className="text-[14px] text-[#D1D5DB] leading-relaxed">
                    Any attempt to alter, delete, or bypass company data is stopped
                    instantly. Every self-service session runs strictly read-only.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t-2 border-[#27272A] text-[13px]">
                    <div className="bg-[#141417] border-2 border-[#FF0F5B] px-3 py-2">
                      <div className="text-[#9CA3AF] font-semibold">Action Taken</div>
                      <div className="font-bold text-[#FF0F5B] mt-0.5">Blocked</div>
                    </div>
                    <div className="bg-[#141417] border-2 border-[#27272A] px-3 py-2">
                      <div className="text-[#9CA3AF] font-semibold">Data Access</div>
                      <div className="font-bold text-[#FFFFFF] mt-0.5">Strictly Read-Only</div>
                    </div>
                    <div className="bg-[#141417] border-2 border-[#5BC2F4] px-3 py-2">
                      <div className="text-[#9CA3AF] font-semibold">Protection</div>
                      <div className="font-bold text-[#5BC2F4] mt-0.5 tabular-nums">0 rows touched</div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT PANE: Trust & Safety Summary */}
        <div className="hidden lg:flex flex-col bg-[#09090B] border-l-2 border-[#27272A] divide-y-2 divide-[#27272A]">
          <div className="px-4 py-3 flex items-center justify-between text-[13px]">
            <span className="inline-flex items-center gap-1.5 font-bold text-[#FFFFFF]">
              <Sliders className="w-3.5 h-3.5 text-[#5BC2F4]" />
              Trust &amp; Safety
            </span>
            <Lock className="w-3.5 h-3.5 text-[#FFFFFF]" />
          </div>

          <div className="p-4 space-y-3 text-[13px]">
            <div className="font-bold text-[#9CA3AF]">Active Safeguards</div>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#9CA3AF] font-semibold">Scope</span>
                <span className="px-2 py-0.5 bg-[#141417] border-2 border-[#27272A] font-bold text-[#FFFFFF]">
                  {scenario.dataAccess}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#9CA3AF] font-semibold">Mode</span>
                <span className="px-2 py-0.5 bg-[#141417] border-2 border-[#27272A] font-bold text-[#FFFFFF]">
                  {scenario.safeguard}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#9CA3AF] font-semibold">Math</span>
                <span className="px-2 py-0.5 bg-[#141417] border-2 border-[#27272A] font-bold text-[#FFFFFF]">
                  {scenario.accuracyPolicy}
                </span>
              </div>
            </div>
          </div>

          <div className="p-4 space-y-2.5 flex-1">
            <div className="flex items-center justify-between text-[13px]">
              <span className="font-bold text-[#9CA3AF]">Safety Checks</span>
              <span
                className={`font-bold tabular-nums ${
                  scenario.astStatus === 'verified'
                    ? 'text-[#5BC2F4]'
                    : 'text-[#FF0F5B]'
                }`}
              >
                {passedCount}/4
              </span>
            </div>
            <div className="space-y-2">
              {scenario.checks.map((check) => (
                <div
                  key={check.label}
                  className="px-2.5 py-2 bg-[#141417] border-2 border-[#27272A] flex items-center justify-between gap-2 text-[12.5px]"
                >
                  <span className="text-[#FFFFFF] font-semibold truncate">
                    {check.label}
                  </span>
                  <span
                    className={`w-2.5 h-2.5 shrink-0 ${
                      check.passed ? 'bg-[#5BC2F4]' : 'bg-[#FF0F5B]'
                    }`}
                    aria-label={check.passed ? 'Passed' : 'Blocked'}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="px-4 py-3 flex items-center justify-between text-[12.5px] text-[#9CA3AF]">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Database className="w-3.5 h-3.5 text-[#5BC2F4]" />
              Live Warehouse
            </span>
            <span className="font-bold text-[#FFFFFF] tabular-nums">
              {scenario.latencyMs}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
