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
} from 'lucide-react';
import type { HealthResponse, ParserMode } from '../lib/api';
import { AegisticLogo } from './AegisticLogo';

export type NavTab = 'ask' | 'dashboard' | 'metrics' | 'sources' | 'benchmark';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onNavigateHome: () => void;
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
  { id: 'benchmark', label: 'Evaluation Benchmark', icon: BarChart3 },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  onNavigateHome,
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
        <div className="px-4 h-[58px] border-b border-white/[0.08] flex items-center justify-between gap-2">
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
              className="lg:hidden p-1.5 rounded-md border border-white/[0.1] text-[#8A8F98] hover:text-[#F7F8F8] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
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

      {/* Neo-Brutalist Collapsible Engine Info Popover */}
      <div className="relative p-3.5 border-t-2 border-[#27272A]" ref={popoverRef}>
        {infoOpen && (
          <div className="absolute left-3.5 right-3.5 bottom-[64px] z-30 bg-[#141417] border-2 border-[#4EA7FC]  p-3.5 space-y-3 text-[#FFFFFF] animate-stage-fade">
            <div className="flex items-center justify-between border-b-2 border-[#27272A] pb-2">
              <span className="text-[12.5px] font-bold text-[#FFFFFF]">
                Engine status
              </span>
              <button
                type="button"
                onClick={onRefreshHealth}
                title="Refresh backend health"
                aria-label="Refresh backend health"
                className="p-1 border border-[#27272A] text-[#9CA3AF] hover:text-[#FFFFFF] hover:border-[#4EA7FC] transition-colors duration-150"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${healthLoading ? 'animate-spin' : ''}`}
                />
              </button>
            </div>

            {isOnline && health ? (
              <div className="space-y-2 text-[12.5px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[#9CA3AF] font-semibold">
                    <Database className="w-3.5 h-3.5 text-[#4EA7FC] shrink-0" />
                    DuckDB Gold
                  </span>
                  <span className="font-bold text-[#FFFFFF] tabular-nums">
                    {health.gold_tables?.length ?? 0} tables
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#9CA3AF] font-semibold">Semantic model</span>
                  <span className="font-bold text-[#FFFFFF] tabular-nums">
                    {health.metrics_loaded}M · {health.dimensions_loaded}D
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#9CA3AF] font-semibold">Server parser</span>
                  <span className="font-bold text-[#FFFFFF] capitalize">
                    {health.parser_mode}
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-[12.5px] font-semibold text-[#E5484D] leading-snug">
                {healthError
                  ? `API unreachable: ${healthError}`
                  : 'FastAPI offline on localhost:8000.'}
              </p>
            )}

            <div className="pt-2.5 border-t-2 border-[#27272A] space-y-1.5">
              <label
                htmlFor="sidebar-parser-mode"
                className="block text-[12px] font-bold text-[#9CA3AF]"
              >
                Parser override
              </label>
              <select
                id="sidebar-parser-mode"
                value={parserMode}
                onChange={(e) => onParserModeChange(e.target.value as ParserMode | '')}
                className="w-full text-[12.5px] font-bold text-[#FFFFFF] bg-[#09090B] border-2 border-[#FFFFFF] px-2.5 py-1.5 focus:outline-none focus:border-[#4EA7FC]"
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
          className="brutal-btn-on-dark w-full flex items-center justify-between px-3 py-2 bg-[#141417] text-left"
        >
          <span className="flex items-center gap-2 min-w-0">
            <span
              className={`w-2.5 h-2.5 shrink-0 ${
                healthLoading
                  ? 'bg-[#4EA7FC]/15'
                  : isOnline
                    ? 'bg-[#4EA7FC]/15'
                    : 'bg-[#5E6AD2]'
              }`}
              aria-hidden="true"
            />
            <span className="text-[13px] font-bold text-[#FFFFFF] truncate">
              {healthLoading ? 'Checking...' : isOnline ? 'Engine Info' : 'Engine Offline'}
            </span>
          </span>
          {infoOpen ? (
            <ChevronDown className="w-3.5 h-3.5 text-[#FFFFFF] shrink-0" />
          ) : (
            <ChevronUp className="w-3.5 h-3.5 text-[#FFFFFF] shrink-0" />
          )}
        </button>
      </div>
    </>
  );

  return (
    <>
      {/* Desktop Sticky Deep Obsidian Sidebar */}
      <aside
        className="hidden lg:flex w-[248px] shrink-0 h-screen sticky top-0 bg-[#09090B] text-[#FFFFFF] border-r-[3px] border-[#09090B] flex-col justify-between select-none"
        aria-label="Workspace Navigation"
      >
        {sidebarContent}
      </aside>

      {/* Mobile Slide-In Deep Obsidian Sidebar Drawer */}
      <div
        className={`lg:hidden fixed inset-0 z-40 transition-opacity duration-200 ease-swiss ${
          mobileOpen
            ? 'opacity-100 pointer-events-auto'
            : 'opacity-0 pointer-events-none'
        }`}
        aria-hidden={!mobileOpen}
      >
        <div
          className="absolute inset-0 bg-[#09090B]/60"
          onClick={onCloseMobile}
        />
        <aside
          className={`relative w-[268px] max-w-[84vw] h-full bg-[#09090B] text-[#FFFFFF] border-r-[3px] border-[#FFFFFF] flex flex-col justify-between select-none transition-transform duration-200 ease-swiss ${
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
