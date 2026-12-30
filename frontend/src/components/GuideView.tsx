import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowLeft,
  Terminal,
  Database,
  LayoutGrid,
  SlidersHorizontal,
  ShieldCheck,
  Check,
  Play,
} from 'lucide-react';
import type { NavTab } from './Sidebar';

interface GuideViewProps {
  onSelectTab: (tab: NavTab) => void;
  onAskQuestion: (question: string) => void;
}

interface GuideChapter {
  id: string;
  num: string;
  shortTitle: string;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  ctaLabel: string;
  ctaAction: 'ask' | 'sources' | 'dashboard' | 'audit';
  ctaPrompt?: string;
}

const CHAPTERS: GuideChapter[] = [
  {
    id: 'ask',
    num: '01',
    shortTitle: 'Ask in Plain Language',
    title: 'Ask questions like you talk to an analyst.',
    subtitle:
      'Combine any governed Metric, Dimension, and Time Range in English or Indonesian. Follow-ups like "break down by region" or "top 5" build on your current chart automatically.',
    icon: Terminal,
    ctaLabel: 'Try a Live Question',
    ctaAction: 'ask',
    ctaPrompt: 'Compare Net Revenue by product category over the last 6 months',
  },
  {
    id: 'data',
    num: '02',
    shortTitle: 'Bring Your Own Data',
    title: 'Upload Excel (.xlsx), CSV, Parquet, or connect PostgreSQL.',
    subtitle:
      'Drop any spreadsheet from your desktop. Aegistic BI profiles every column, builds a governed Semantic YAML model automatically, and lets you preview 15 sample rows instantly.',
    icon: Database,
    ctaLabel: 'Open Data & Studio',
    ctaAction: 'sources',
  },
  {
    id: 'dashboard',
    num: '03',
    shortTitle: 'Auto-Generate Dashboard',
    title: 'Turn any dataset into an executive dashboard in one click.',
    subtitle:
      'Click Auto-Generate Dashboard to synthesize KPIs, Area/Line trends, Horizontal Bars, Donut shares, Combo charts, and Summary Tables—every single number verified through the 5-Gate engine.',
    icon: LayoutGrid,
    ctaLabel: 'Open Live Dashboard',
    ctaAction: 'dashboard',
  },
  {
    id: 'customize',
    num: '04',
    shortTitle: 'Customize, Share & PDF',
    title: 'Fine-tune every chart and share read-only views anywhere.',
    subtitle:
      'Open the Split-Screen Customizer to edit titles, chart types, brand hex colors, sort order, Top N, and Target Lines. Everything saves to the database and mirrors identically on Share Links and PDF exports.',
    icon: SlidersHorizontal,
    ctaLabel: 'Explore Live Dashboard',
    ctaAction: 'dashboard',
  },
  {
    id: 'audit',
    num: '05',
    shortTitle: 'Audit Every Number',
    title: 'Zero black-box AI. Full SQL & security transparency.',
    subtitle:
      'Every chart ships with its exact compiled SQL, official YAML formula, open-month warnings, and 5-Gate sqlglot AST firewall checks—all logged in your workspace Audit Log.',
    icon: ShieldCheck,
    ctaLabel: 'Inspect Audit Log',
    ctaAction: 'audit',
  },
];

export const GuideView: React.FC<GuideViewProps> = ({
  onSelectTab,
  onAskQuestion,
}) => {
  const [activeIdx, setActiveIdx] = useState(0);
  const chapter = CHAPTERS[activeIdx];

  const handleCta = () => {
    if (chapter.ctaAction === 'ask' && chapter.ctaPrompt) {
      onAskQuestion(chapter.ctaPrompt);
    } else {
      onSelectTab(chapter.ctaAction);
    }
  };

  return (
    <div className="flex-1 min-w-0 min-h-screen bg-[#08090A] text-[#F7F8F8] flex flex-col">
      {/* Top Header */}
      <header className="sticky top-[56px] lg:top-0 z-10 bg-[#0F1012] border-b border-white/[0.08] px-5 sm:px-8 h-[60px] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h1 className="font-display text-[17px] font-semibold text-[#F7F8F8] tracking-[-0.02em]">
            Getting Started
          </h1>
          <span className="px-2 py-0.5 rounded bg-[#4EA7FC]/10 border border-[#4EA7FC]/25 text-[11.5px] font-medium text-[#4EA7FC]">
            Interactive Guide
          </span>
        </div>

        <button
          type="button"
          onClick={() => onSelectTab('ask')}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#FFFFFF] hover:bg-[#E5E7EB] text-[#08090A] text-[12.5px] font-semibold transition-colors"
        >
          <span>Start Querying</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </header>

      <div className="flex-1 max-w-[1120px] w-full mx-auto px-5 sm:px-8 py-10 space-y-14">
        {/* Horizontal Underline Chapter Tabs (Zero Boxy Pills) */}
        <div className="flex items-center gap-6 overflow-x-auto border-b border-white/[0.08] pb-3">
          {CHAPTERS.map((ch, idx) => {
            const isActive = idx === activeIdx;
            const Icon = ch.icon;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => setActiveIdx(idx)}
                className={`relative pb-3 -mb-3 inline-flex items-center gap-2 text-[13px] font-medium whitespace-nowrap transition-colors shrink-0 ${
                  isActive
                    ? 'text-[#F7F8F8]'
                    : 'text-[#5F646D] hover:text-[#8A8F98]'
                }`}
              >
                <span className="text-[11.5px] font-semibold text-[#5E6AD2] tabular-nums">
                  {ch.num}
                </span>
                <Icon className="w-3.5 h-3.5" />
                <span>{ch.shortTitle}</span>
                {isActive && (
                  <span className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#F7F8F8]" />
                )}
              </button>
            );
          })}
        </div>

        {/* Interactive Open-Canvas Walkthrough Stage */}
        <section
          key={chapter.id}
          className="animate-stage-fade grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center min-h-[340px]"
        >
          {/* Left Narrative Column */}
          <div className="lg:col-span-5 space-y-5">
            <div className="text-[12px] font-semibold text-[#5E6AD2] tabular-nums">
              Chapter {chapter.num} / 05
            </div>

            <h2 className="font-display text-[28px] sm:text-[34px] font-semibold leading-[1.12] tracking-[-0.03em] text-[#F7F8F8]">
              {chapter.title}
            </h2>

            <p className="text-[14.5px] text-[#8A8F98] leading-[1.7]">
              {chapter.subtitle}
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleCta}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#FFFFFF] hover:bg-[#E5E7EB] text-[#08090A] text-[13px] font-semibold transition-colors"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{chapter.ctaLabel}</span>
              </button>

              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={activeIdx === 0}
                  onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
                  className="p-2 rounded-md bg-[#141518] hover:bg-[#1A1B1F] border border-white/[0.08] text-[#8A8F98] hover:text-[#F7F8F8] disabled:opacity-35 transition-colors"
                  aria-label="Previous chapter"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={activeIdx === CHAPTERS.length - 1}
                  onClick={() =>
                    setActiveIdx((i) => Math.min(CHAPTERS.length - 1, i + 1))
                  }
                  className="p-2 rounded-md bg-[#141518] hover:bg-[#1A1B1F] border border-white/[0.08] text-[#8A8F98] hover:text-[#F7F8F8] disabled:opacity-35 transition-colors"
                  aria-label="Next chapter"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Right Open-Canvas Visual Demo (Zero Stiff Cards) */}
          <div className="lg:col-span-7 lg:border-l lg:border-white/[0.08] lg:pl-12">
            {chapter.id === 'ask' && (
              <div className="space-y-7">
                <div className="text-[20px] sm:text-[23px] font-medium leading-[1.7] tracking-[-0.02em] text-[#8A8F98]">
                  &ldquo;Show{' '}
                  <span className="text-[#F7F8F8] border-b-2 border-[#34D399] pb-0.5">
                    Net Revenue
                  </span>{' '}
                  by{' '}
                  <span className="text-[#F7F8F8] border-b-2 border-[#4EA7FC] pb-0.5">
                    Product Category
                  </span>{' '}
                  over the{' '}
                  <span className="text-[#F7F8F8] border-b-2 border-white/40 pb-0.5">
                    last 6 months
                  </span>
                  &rdquo;
                </div>

                <div className="flex flex-wrap items-center gap-6 text-[12.5px]">
                  <div>
                    <div className="text-[#34D399] font-medium">Metric</div>
                    <div className="text-[#8A8F98] mt-0.5">What to measure</div>
                  </div>
                  <div className="h-7 w-px bg-white/[0.08]" />
                  <div>
                    <div className="text-[#4EA7FC] font-medium">Dimension</div>
                    <div className="text-[#8A8F98] mt-0.5">How to group</div>
                  </div>
                  <div className="h-7 w-px bg-white/[0.08]" />
                  <div>
                    <div className="text-[#F7F8F8] font-medium">Time / Filter</div>
                    <div className="text-[#8A8F98] mt-0.5">Optional window</div>
                  </div>
                </div>

                <div className="pt-3 border-t border-white/[0.07] space-y-2">
                  <div className="text-[11.5px] font-medium text-[#5F646D]">
                    Click any example to run it live:
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {[
                      'Show monthly Net Revenue trend over the last 12 months',
                      'Why did Net Revenue change?',
                      'Compare Jabodetabek vs Jawa Barat Net Revenue',
                    ].map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => onAskQuestion(q)}
                        className="px-3 py-1.5 rounded-md bg-[#111215] hover:bg-[#1A1B1F] border border-white/[0.08] hover:border-white/[0.18] text-[12.5px] text-[#F7F8F8] transition-colors text-left"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {chapter.id === 'data' && (
              <div className="space-y-6">
                <svg viewBox="0 0 520 120" className="w-full h-auto" fill="none">
                  {/* Flow line */}
                  <line x1="88" y1="54" x2="210" y2="54" stroke="rgba(255,255,255,0.16)" strokeWidth="1.5" strokeDasharray="4 4" />
                  <line x1="310" y1="54" x2="430" y2="54" stroke="rgba(52,211,153,0.45)" strokeWidth="1.5" strokeDasharray="4 4" />

                  {/* Node 1 */}
                  <circle cx="52" cy="54" r="24" stroke="rgba(255,255,255,0.18)" strokeWidth="1.25" />
                  <text x="52" y="58" textAnchor="middle" fill="#F7F8F8" fontSize="11" fontWeight="600" fontFamily="Inter, sans-serif">.xlsx / .csv</text>
                  <text x="52" y="100" textAnchor="middle" fill="#8A8F98" fontSize="11" fontFamily="Inter, sans-serif">Upload File</text>

                  {/* Node 2 */}
                  <circle cx="260" cy="54" r="28" stroke="#4EA7FC" strokeWidth="1.5" strokeOpacity="0.65" />
                  <text x="260" y="58" textAnchor="middle" fill="#4EA7FC" fontSize="11" fontWeight="600" fontFamily="Inter, sans-serif">Auto YAML</text>
                  <text x="260" y="100" textAnchor="middle" fill="#8A8F98" fontSize="11" fontFamily="Inter, sans-serif">Metrics &amp; Dims</text>

                  {/* Node 3 */}
                  <circle cx="464" cy="54" r="24" stroke="#34D399" strokeWidth="1.5" />
                  <text x="464" y="58" textAnchor="middle" fill="#34D399" fontSize="11" fontWeight="600" fontFamily="Inter, sans-serif">Ready</text>
                  <text x="464" y="100" textAnchor="middle" fill="#34D399" fontSize="11" fontFamily="Inter, sans-serif">Ask &amp; Pin</text>
                </svg>

                <div className="grid grid-cols-3 gap-5 pt-4 border-t border-white/[0.07] text-[12.5px]">
                  <div>
                    <div className="font-medium text-[#F7F8F8]">Excel &amp; CSV</div>
                    <p className="text-[#8A8F98] mt-1">Up to 50 MB per spreadsheet, profiled automatically.</p>
                  </div>
                  <div>
                    <div className="font-medium text-[#F7F8F8]">No-Code Builder</div>
                    <p className="text-[#8A8F98] mt-1">Add custom formulas via form without writing YAML.</p>
                  </div>
                  <div>
                    <div className="font-medium text-[#F7F8F8]">Live Postgres</div>
                    <p className="text-[#8A8F98] mt-1">Connect read-only production databases securely.</p>
                  </div>
                </div>
              </div>
            )}

            {chapter.id === 'dashboard' && (
              <div className="space-y-6">
                <div className="grid grid-cols-3 gap-6">
                  <div>
                    <div className="text-[11.5px] text-[#8A8F98]">Area Trend</div>
                    <svg viewBox="0 0 140 54" className="w-full h-14 mt-2" fill="none">
                      <path d="M2 42 L28 34 L54 38 L82 20 L110 24 L138 10 L138 52 L2 52 Z" fill="rgba(78,167,252,0.18)" />
                      <polyline points="2,42 28,34 54,38 82,20 110,24 138,10" stroke="#4EA7FC" strokeWidth="2" />
                    </svg>
                  </div>
                  <div className="border-l border-white/[0.08] pl-5">
                    <div className="text-[11.5px] text-[#8A8F98]">Horizontal Rank</div>
                    <div className="space-y-2 mt-3">
                      <div className="h-2 rounded-full bg-[#F7F8F8] w-full" />
                      <div className="h-2 rounded-full bg-[#4EA7FC]/80 w-[72%]" />
                      <div className="h-2 rounded-full bg-[#4EA7FC]/45 w-[48%]" />
                    </div>
                  </div>
                  <div className="border-l border-white/[0.08] pl-5">
                    <div className="text-[11.5px] text-[#8A8F98]">Share Donut</div>
                    <div className="mt-2 flex items-center gap-3">
                      <svg viewBox="0 0 48 48" className="w-12 h-12 shrink-0" fill="none">
                        <circle cx="24" cy="24" r="18" stroke="rgba(255,255,255,0.08)" strokeWidth="5" />
                        <circle cx="24" cy="24" r="18" stroke="#34D399" strokeWidth="5" strokeDasharray="66 114" strokeLinecap="round" transform="rotate(-90 24 24)" />
                      </svg>
                      <span className="text-[13px] font-semibold text-[#34D399] tabular-nums">58%</span>
                    </div>
                  </div>
                </div>

                <p className="text-[13px] text-[#8A8F98] pt-4 border-t border-white/[0.07]">
                  Includes <span className="text-[#F7F8F8] font-medium">8 executive visual types</span> (KPI, Area, Line, Bar, Horizontal Bar, Donut, Combo Bar+Line, and Summary Table) with global cross-filters.
                </p>
              </div>
            )}

            {chapter.id === 'customize' && (
              <div className="space-y-5">
                <div className="grid grid-cols-3 gap-6 text-[13px]">
                  <div className="space-y-1.5">
                    <div className="font-semibold text-[#F7F8F8]">General Tab</div>
                    <p className="text-[#8A8F98] leading-relaxed">Rename title &amp; subtitle, switch between 7 chart types, and adjust height.</p>
                  </div>
                  <div className="border-l border-white/[0.08] pl-5 space-y-1.5">
                    <div className="font-semibold text-[#F7F8F8]">Style Tab</div>
                    <p className="text-[#8A8F98] leading-relaxed">Pick any brand hex color, Multi-Color mode, sharp/rounded corners, and data labels.</p>
                  </div>
                  <div className="border-l border-white/[0.08] pl-5 space-y-1.5">
                    <div className="font-semibold text-[#F7F8F8]">Data Tab</div>
                    <p className="text-[#8A8F98] leading-relaxed">Sort High→Low, slice Top 5/10, and add a dashed green Target Line.</p>
                  </div>
                </div>

                <div className="pt-4 border-t border-white/[0.07] flex flex-wrap items-center gap-5 text-[12.5px]">
                  <span className="inline-flex items-center gap-1.5 text-[#34D399] font-medium">
                    <Check className="w-3.5 h-3.5" /> Synced to Supabase DB
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[#F7F8F8]">
                    <Check className="w-3.5 h-3.5 text-[#4EA7FC]" /> Read-Only Share Link
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[#F7F8F8]">
                    <Check className="w-3.5 h-3.5 text-[#4EA7FC]" /> 1-Click Export PDF
                  </span>
                </div>
              </div>
            )}

            {chapter.id === 'audit' && (
              <div className="space-y-5">
                <div className="space-y-3 text-[13.5px]">
                  {[
                    ['Gate 1 · Intent & Clarification', 'Asks before guessing whenever a business question is ambiguous.'],
                    ['Gate 2 · Deterministic YAML Compiler', 'Applies official Finance formulas so departments never drift.'],
                    ['Gate 3 · sqlglot AST Firewall', 'Blocks DROP, DELETE, raw schema leaks, and cartesian joins in < 1 ms.'],
                    ['Gate 4 & 5 · Read-Only + Audit Log', 'Flags partial open months and logs every query in your workspace.'],
                  ].map(([title, desc]) => (
                    <div key={title} className="flex items-start gap-3">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#34D399] mt-2 shrink-0" />
                      <div>
                        <div className="font-medium text-[#F7F8F8]">{title}</div>
                        <div className="text-[12.5px] text-[#8A8F98]">{desc}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Role-Based Quick Playbook (Open-Canvas 3-Column Hairline Split) */}
        <section className="pt-10 border-t border-white/[0.08] space-y-6">
          <div className="text-[12.5px] font-medium text-[#8A8F98]">
            Quick Playbook by Role
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="space-y-2">
              <div className="text-[14.5px] font-semibold text-[#F7F8F8]">
                Executives &amp; Managers
              </div>
              <p className="text-[13px] text-[#8A8F98] leading-relaxed">
                Ask plain questions in English or Indonesian, click any bar to drill down, and open shared executive dashboards or Export PDF for weekly reviews.
              </p>
            </div>
            <div className="md:border-l md:border-white/[0.08] md:pl-8 space-y-2">
              <div className="text-[14.5px] font-semibold text-[#F7F8F8]">
                Data Analysts
              </div>
              <p className="text-[13px] text-[#8A8F98] leading-relaxed">
                Upload Excel/CSV files, run 1-click Auto-Generate Dashboard, fine-tune visuals in the Split-Screen Customizer, and export clean CSV or PNG charts.
              </p>
            </div>
            <div className="md:border-l md:border-white/[0.08] md:pl-8 space-y-2">
              <div className="text-[14.5px] font-semibold text-[#F7F8F8]">
                Data Engineers &amp; Admins
              </div>
              <p className="text-[13px] text-[#8A8F98] leading-relaxed">
                Govern KPI formulas in Semantic Studio (No-Code or YAML), connect read-only PostgreSQL, enforce Row-Level Security, and review the Audit Log.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
