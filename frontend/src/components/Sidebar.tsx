import React, { useEffect, useRef, useState } from 'react';
import {
  Terminal,
  LayoutGrid,
  BookOpen,
  BarChart3,
  RefreshCw,
  Database,
  ChevronUp,
  ChevronDown,
  X,
  LogOut,
  Building2,
  ShieldCheck,
  Compass,
  CreditCard,
  Settings,
} from 'lucide-react';
import type { HealthResponse, ParserMode } from '../lib/api';
import { AegisticLogo } from './AegisticLogo';

export type NavTab =
  | 'ask'
  | 'dashboard'
  | 'metrics'
  | 'sources'
  | 'audit'
  | 'benchmark'
  | 'billing'
  | 'guide'
  | 'settings';

interface SidebarUser {
  name: string;
  email: string;
  workspace: string;
  role?: string;
  rls_region?: string | null;
}

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onNavigateHome: () => void;
  currentUser?: SidebarUser | null;
  onSignOut?: () => void;
  health: HealthResponse | null;
  healthLoading: boolean;
  healthError: string | null;
  onRefreshHealth: () => void;
  pinnedCount: number;
  parserMode: ParserMode | '';
  onParserModeChange: (mode: ParserMode | '') => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

const NAV_ITEMS: {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'ask', label: 'Ask Aegistic', icon: Terminal },
  { id: 'dashboard', label: 'Live Dashboard', icon: LayoutGrid },
  { id: 'metrics', label: 'Metric Catalog', icon: BookOpen },
  { id: 'sources', label: 'Data & Studio', icon: Database },
  { id: 'audit', label: 'Audit Log', icon: ShieldCheck },
  { id: 'benchmark', label: 'Evaluation Benchmark', icon: BarChart3 },
];

const FOOTER_NAV_ITEMS: {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'guide', label: 'Getting Started', icon: Compass },
  { id: 'billing', label: 'Billing & Plan', icon: CreditCard },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  onNavigateHome,
  currentUser,
  onSignOut,
  health,
  healthLoading,
  healthError,
  onRefreshHealth,
  pinnedCount,
  parserMode,
  onParserModeChange,
  mobileOpen = false,
  onCloseMobile,
}) => {
  const [infoOpen, setInfoOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  const isOnline = Boolean(
    health && health.status === 'ok' && health.duckdb_connected
  );

  useEffect(() => {
    if (!infoOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setInfoOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInfoOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [infoOpen]);

  const handleNavClick = (id: NavTab) => {
    onSelectTab(id);
    onCloseMobile?.();
  };

  const sidebarContent = (
    <>
      <div>
        {/* Clickable Brand Header -> Returns to / */}
        <div className="px-4 h-[60px] border-b border-white/[0.08] flex items-center justify-between gap-2">
          <AegisticLogo
            onClick={onNavigateHome}
            showSubtitle
            size="sm"
            variant="dark"
          />
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="lg:hidden p-1.5 rounded-md border border-white/[0.08] text-[#8A8F98] hover:text-[#F7F8F8] hover:bg-[#1A1B1F] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Active Workspace Banner */}
        <div className="px-4 py-2.5 border-b border-white/[0.08] flex items-center gap-2.5">
          <span className="w-6 h-6 rounded-md bg-[#141518] border border-white/[0.08] flex items-center justify-center shrink-0">
            <Building2 className="w-3.5 h-3.5 text-[#8A8F98]" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[10.5px] font-medium text-[#5F646D] leading-none">
              Workspace
            </div>
            <div className="text-[12.5px] font-medium text-[#F7F8F8] truncate mt-1">
              {currentUser?.workspace || 'Aegistic Workspace'}
            </div>
          </div>
          {currentUser?.rls_region && (
            <span
              title={`Row-Level Security locked to ${currentUser.rls_region}`}
              className="px-1.5 py-0.5 rounded bg-[#4EA7FC]/10 border border-[#4EA7FC]/20 text-[10px] font-medium text-[#4EA7FC] shrink-0"
            >
              RLS
            </span>
          )}
        </div>

        {/* Linear Workspace Navigation */}
        <nav className="py-3 px-2.5" aria-label="Workspace Modules">
          <div className="space-y-0.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              const count =
                item.id === 'dashboard' && pinnedCount > 0
                  ? String(pinnedCount)
                  : item.id === 'metrics' && health?.metrics_loaded
                    ? String(health.metrics_loaded)
                    : null;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative w-full flex items-center justify-between px-3 py-2 rounded-md text-left transition-colors duration-150 focus:outline-none ${
                    isActive
                      ? 'bg-[#1A1B1F] text-[#F7F8F8]'
                      : 'bg-transparent text-[#8A8F98] hover:bg-[#141518] hover:text-[#F7F8F8]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-[15px] h-[15px] shrink-0 ${
                        isActive ? 'text-[#F7F8F8]' : 'text-[#5F646D]'
                      }`}
                    />
                    <span
                      className={`text-[13px] truncate ${
                        isActive ? 'font-medium text-[#F7F8F8]' : 'font-normal'
                      }`}
                    >
                      {item.label}
                    </span>
                  </span>
                  {count && (
                    <span className="ml-2 px-1.5 py-0.5 rounded text-[11px] font-medium tabular-nums text-[#8A8F98] bg-white/[0.05]">
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* Bottom Stack: Getting Started & Billing + User Profile + Engine Info */}
      <div>
        <nav
          className="px-2.5 py-2 border-t border-white/[0.08] space-y-0.5"
          aria-label="Help and Billing"
        >
          {FOOTER_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-left transition-colors duration-150 focus:outline-none ${
                  isActive
                    ? 'bg-[#1A1B1F] text-[#F7F8F8]'
                    : 'bg-transparent text-[#8A8F98] hover:bg-[#141518] hover:text-[#F7F8F8]'
                }`}
              >
                <Icon
                  className={`w-[15px] h-[15px] shrink-0 ${
                    isActive ? 'text-[#5E6AD2]' : 'text-[#5F646D]'
                  }`}
                />
                <span
                  className={`text-[13px] truncate ${
                    isActive ? 'font-medium text-[#F7F8F8]' : 'font-normal'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>

        {currentUser && (
          <div className="px-3.5 py-3 border-t border-white/[0.08] flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-full bg-[#141518] border border-white/[0.12] flex items-center justify-center text-[11px] font-semibold text-[#F7F8F8] shrink-0 uppercase">
                {currentUser.name
                  .split(/\s+/)
                  .map((p) => p[0])
                  .join('')
                  .slice(0, 2)}
              </div>
              <div className="min-w-0">
                <div className="text-[12.5px] font-medium text-[#F7F8F8] truncate leading-tight">
                  {currentUser.name}
                </div>
                <div className="text-[11px] text-[#5F646D] truncate leading-tight mt-0.5">
                  {currentUser.email}
                </div>
              </div>
            </div>
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                title="Sign out"
                aria-label="Sign out"
                className="p-1.5 rounded-md text-[#5F646D] hover:text-[#F7F8F8] hover:bg-[#1A1B1F] transition-colors shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Collapsible Engine Info Popover */}
        <div
          className="relative p-3 border-t border-white/[0.08]"
          ref={popoverRef}
        >
          {infoOpen && (
            <div className="absolute left-3 right-3 bottom-[58px] z-30 bg-[#0F1012] border border-white/[0.12] rounded-lg p-3.5 space-y-3 text-[#F7F8F8] animate-stage-fade">
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-2">
                <span className="text-[12px] font-medium text-[#F7F8F8]">
                  Engine Status
                </span>
                <button
                  type="button"
                  onClick={onRefreshHealth}
                  title="Refresh backend health"
                  aria-label="Refresh backend health"
                  className="p-1 rounded-md border border-white/[0.08] text-[#8A8F98] hover:text-[#F7F8F8] hover:bg-[#1A1B1F] transition-colors"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${healthLoading ? 'animate-spin' : ''}`}
                  />
                </button>
              </div>

              {isOnline && health ? (
                <div className="space-y-2 text-[12px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[#8A8F98]">
                      <Database className="w-3.5 h-3.5 text-[#4EA7FC] shrink-0" />
                      DuckDB Gold
                    </span>
                    <span className="font-medium text-[#F7F8F8] tabular-nums">
                      {health.gold_tables?.length ?? 0} tables
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#8A8F98]">Semantic model</span>
                    <span className="font-medium text-[#F7F8F8] tabular-nums">
                      {health.metrics_loaded}M · {health.dimensions_loaded}D
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#8A8F98]">Server parser</span>
                    <span className="font-medium text-[#F7F8F8] capitalize">
                      {health.parser_mode}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-[12px] text-[#E5484D] leading-snug">
                  {healthError
                    ? `API unreachable: ${healthError}`
                    : 'FastAPI offline on localhost:8000.'}
                </p>
              )}

              <div className="pt-2.5 border-t border-white/[0.08] space-y-1.5">
                <label
                  htmlFor="sidebar-parser-mode"
                  className="block text-[11.5px] font-medium text-[#8A8F98]"
                >
                  Parser override
                </label>
                <select
                  id="sidebar-parser-mode"
                  value={parserMode}
                  onChange={(e) =>
                    onParserModeChange(e.target.value as ParserMode | '')
                  }
                  className="w-full text-[12px] font-medium text-[#F7F8F8] bg-[#141518] border border-white/[0.12] rounded-md px-2.5 py-1.5 focus:outline-none focus:border-white/[0.24]"
                >
                  <option value="">Server default</option>
                  <option value="deterministic">Deterministic</option>
                  <option value="openai">OpenAI</option>
                  <option value="gemini">Gemini</option>
                </select>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setInfoOpen((prev) => !prev)}
            aria-expanded={infoOpen}
            className="w-full flex items-center justify-between px-3 py-2 rounded-md bg-[#141518] hover:bg-[#1A1B1F] border border-white/[0.08] text-left transition-colors"
          >
            <span className="flex items-center gap-2 min-w-0">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  healthLoading
                    ? 'bg-[#4EA7FC]'
                    : isOnline
                      ? 'bg-[#34D399]'
                      : 'bg-[#E5484D]'
                }`}
                aria-hidden="true"
              />
              <span className="text-[12.5px] font-medium text-[#F7F8F8] truncate">
                {healthLoading
                  ? 'Checking...'
                  : isOnline
                    ? 'Engine Info'
                    : 'Engine Offline'}
              </span>
            </span>
            {infoOpen ? (
              <ChevronDown className="w-3.5 h-3.5 text-[#8A8F98] shrink-0" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5 text-[#8A8F98] shrink-0" />
            )}
          </button>
        </div>
      </div>
    </>
  );

  return (
    <>
      {/* Desktop Sticky Linear Obsidian Sidebar */}
      <aside
        className="hidden lg:flex w-[248px] shrink-0 h-screen sticky top-0 bg-[#0F1012] text-[#F7F8F8] border-r border-white/[0.08] flex-col justify-between select-none"
        aria-label="Workspace Navigation"
      >
        {sidebarContent}
      </aside>

      {/* Mobile Slide-In Linear Obsidian Sidebar Drawer */}
      <div
        className={`lg:hidden fixed inset-0 z-40 transition-opacity duration-200 ${
          mobileOpen
            ? 'opacity-100 pointer-events-auto'
            : 'opacity-0 pointer-events-none'
        }`}
        aria-hidden={!mobileOpen}
      >
        <div
          className="absolute inset-0 bg-[#08090A]/70 backdrop-blur-[2px]"
          onClick={onCloseMobile}
        />
        <aside
          className={`relative w-[268px] max-w-[84vw] h-full bg-[#0F1012] text-[#F7F8F8] border-r border-white/[0.08] flex flex-col justify-between select-none transition-transform duration-200 ${
            mobileOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
          aria-label="Mobile Workspace Navigation"
        >
          {sidebarContent}
        </aside>
      </div>
    </>
  );
};
