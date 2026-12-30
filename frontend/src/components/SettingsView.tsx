import React, { useState } from 'react';
import {
  User,
  Sliders,
  ShieldCheck,
  LogOut,
  Check,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { ParserMode, SemanticModelSummary } from '../lib/api';
import { saveChartPrefs } from '../lib/api';
import type { AuthUser } from '../App';

interface SettingsViewProps {
  currentUser: AuthUser | null;
  onUpdateUser: (updated: AuthUser) => void;
  onSignOut: () => void;
  parserMode: ParserMode | '';
  onParserModeChange: (mode: ParserMode | '') => void;
  models: SemanticModelSummary[];
  activeModelName: string;
  onSelectModel: (modelName: string) => void;
  onNavigateTab: (tab: 'billing' | 'audit' | 'sources') => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  currentUser,
  onUpdateUser,
  onSignOut,
  parserMode,
  onParserModeChange,
  models,
  activeModelName,
  onSelectModel,
  onNavigateTab,
}) => {
  const [name, setName] = useState(currentUser?.name || '');
  const [workspace, setWorkspace] = useState(
    currentUser?.workspace || 'Aegistic BI Workspace'
  );
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const flashNotice = (msg: string) => {
    setSavedNotice(msg);
    window.setTimeout(() => setSavedNotice(null), 2600);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    const updated: AuthUser = {
      ...currentUser,
      name: name.trim() || currentUser.name,
      workspace: workspace.trim() || currentUser.workspace,
    };
    try {
      window.localStorage.setItem('aegistic_user', JSON.stringify(updated));
    } catch {
      // Ignore storage quota errors
    }
    onUpdateUser(updated);
    flashNotice('Workspace & profile settings saved.');
  };

  const handleResetChartPrefs = () => {
    saveChartPrefs({});
    flashNotice('All local chart style overrides reset to defaults.');
  };

  const handleClearQueryHistory = () => {
    try {
      window.localStorage.removeItem('aegistic_query_history');
    } catch {
      // Ignore
    }
    flashNotice('Session query history cleared.');
  };

  return (
    <div className="flex-1 min-w-0 min-h-screen bg-[#08090A] text-[#F7F8F8] flex flex-col">
      {/* Header */}
      <header className="sticky top-[56px] lg:top-0 z-10 bg-[#0F1012] border-b border-white/[0.08] px-5 sm:px-8 h-[60px] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h1 className="font-display text-[17px] font-semibold text-[#F7F8F8] tracking-[-0.02em]">
            Settings
          </h1>
          <span className="text-[12px] text-[#5F646D]">
            Workspace, engine &amp; security preferences
          </span>
        </div>

        {savedNotice && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#34D399]/10 border border-[#34D399]/25 text-[12px] font-medium text-[#34D399]">
            <Check className="w-3.5 h-3.5" />
            <span>{savedNotice}</span>
          </span>
        )}
      </header>

      <div className="flex-1 max-w-[860px] w-full mx-auto px-5 sm:px-8 py-8 space-y-10">
        {/* 1. Profile & Workspace */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[#F7F8F8]">
            <User className="w-4 h-4 text-[#4EA7FC]" />
            <span>Profile &amp; Workspace</span>
          </div>

          <form
            onSubmit={handleSaveProfile}
            className="rounded-lg bg-[#0F1012] border border-white/[0.08] p-6 space-y-5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="settings-name"
                  className="block text-[12px] font-medium text-[#8A8F98]"
                >
                  Display Name
                </label>
                <input
                  id="settings-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full h-9 px-3 rounded-md bg-[#141518] border border-white/[0.1] focus:border-white/[0.25] text-[13.5px] text-[#F7F8F8] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="settings-workspace"
                  className="block text-[12px] font-medium text-[#8A8F98]"
                >
                  Workspace Name
                </label>
                <input
                  id="settings-workspace"
                  type="text"
                  value={workspace}
                  onChange={(e) => setWorkspace(e.target.value)}
                  className="w-full h-9 px-3 rounded-md bg-[#141518] border border-white/[0.1] focus:border-white/[0.25] text-[13.5px] text-[#F7F8F8] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-white/[0.06] text-[12.5px]">
              <div>
                <div className="text-[#5F646D]">Email</div>
                <div className="text-[#F7F8F8] font-medium mt-0.5 truncate">
                  {currentUser?.email || '—'}
                </div>
              </div>
              <div>
                <div className="text-[#5F646D]">Role</div>
                <div className="text-[#F7F8F8] font-medium mt-0.5 capitalize">
                  {currentUser?.role || 'analyst'}
                </div>
              </div>
              <div>
                <div className="text-[#5F646D]">Active Plan</div>
                <div className="mt-0.5 flex items-center gap-2">
                  <span className="text-[#34D399] font-semibold uppercase">
                    {currentUser?.plan || 'free'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('billing')}
                    className="text-[11.5px] text-[#4EA7FC] hover:underline"
                  >
                    Manage
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                className="px-4 py-2 rounded-md bg-[#FFFFFF] hover:bg-[#E5E7EB] text-[#08090A] text-[13px] font-semibold transition-colors"
              >
                Save Changes
              </button>
            </div>
          </form>
        </section>

        {/* 2. Analytics & Engine Preferences */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[#F7F8F8]">
            <Sliders className="w-4 h-4 text-[#5E6AD2]" />
            <span>Analytics &amp; Semantic Engine</span>
          </div>

          <div className="rounded-lg bg-[#0F1012] border border-white/[0.08] p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="settings-parser"
                  className="block text-[12px] font-medium text-[#8A8F98]"
                >
                  Intent Parser Mode
                </label>
                <select
                  id="settings-parser"
                  value={parserMode}
                  onChange={(e) => {
                    onParserModeChange(e.target.value as ParserMode | '');
                    flashNotice('Intent parser preference updated.');
                  }}
                  className="w-full h-9 px-3 rounded-md bg-[#141518] border border-white/[0.1] text-[13px] text-[#F7F8F8] focus:outline-none focus:border-white/[0.25]"
                >
                  <option value="">Server Default (Recommended)</option>
                  <option value="deterministic">Deterministic (Offline / Zero-Cost)</option>
                  <option value="gemini">Gemini Flash (LLM Natural Language)</option>
                  <option value="openai">OpenAI GPT-4o-mini</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="settings-model"
                  className="block text-[12px] font-medium text-[#8A8F98]"
                >
                  Default Semantic Model
                </label>
                <select
                  id="settings-model"
                  value={activeModelName}
                  onChange={(e) => {
                    onSelectModel(e.target.value);
                    flashNotice('Default semantic model updated.');
                  }}
                  className="w-full h-9 px-3 rounded-md bg-[#141518] border border-white/[0.1] text-[13px] text-[#F7F8F8] focus:outline-none focus:border-white/[0.25]"
                >
                  {models.length > 0 ? (
                    models.map((m) => (
                      <option key={m.model_name} value={m.model_name}>
                        {m.display_name} ({m.metrics_count}M · {m.dimensions_count}D)
                      </option>
                    ))
                  ) : (
                    <option value={activeModelName}>{activeModelName}</option>
                  )}
                </select>
              </div>
            </div>

            <div className="pt-4 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[13px] font-medium text-[#F7F8F8]">
                  Custom Metrics &amp; Data Sources
                </div>
                <div className="text-[12px] text-[#8A8F98]">
                  Add unlimited metrics via No-Code Metric Builder or YAML in Data &amp; Studio.
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('sources')}
                className="px-3 py-1.5 rounded-md bg-[#141518] hover:bg-[#1A1B1F] border border-white/[0.1] text-[12.5px] font-medium text-[#F7F8F8] transition-colors"
              >
                Open Data &amp; Studio →
              </button>
            </div>
          </div>
        </section>

        {/* 3. Governance & Row-Level Security */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[#F7F8F8]">
            <ShieldCheck className="w-4 h-4 text-[#34D399]" />
            <span>Governance &amp; Security</span>
          </div>

          <div className="rounded-lg bg-[#0F1012] border border-white/[0.08] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[13px] font-medium text-[#F7F8F8]">
                  Row-Level Security (RLS) Scope
                </div>
                <div className="text-[12px] text-[#8A8F98] mt-0.5">
                  {currentUser?.rls_region
                    ? `Enforced at SQL AST layer: region = '${currentUser.rls_region}'`
                    : 'No region restriction active (full workspace visibility).'}
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-md border text-[11.5px] font-medium ${
                  currentUser?.rls_region
                    ? 'bg-[#34D399]/10 border-[#34D399]/25 text-[#34D399]'
                    : 'bg-[#141518] border-white/[0.08] text-[#8A8F98]'
                }`}
              >
                {currentUser?.rls_region ? `RLS: ${currentUser.rls_region}` : 'Unrestricted'}
              </span>
            </div>

            <div className="pt-4 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[13px] font-medium text-[#F7F8F8]">
                  Workspace Security &amp; Query Audit Log
                </div>
                <div className="text-[12px] text-[#8A8F98]">
                  Review every verified query and blocked SQL attempt in your workspace.
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('audit')}
                className="px-3 py-1.5 rounded-md bg-[#141518] hover:bg-[#1A1B1F] border border-white/[0.1] text-[12.5px] font-medium text-[#F7F8F8] transition-colors"
              >
                Inspect Audit Log →
              </button>
            </div>
          </div>
        </section>

        {/* 4. Local Cache & Session */}
        <section className="rounded-lg bg-[#0F1012] border border-white/[0.08] p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleClearQueryHistory}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#141518] hover:bg-[#1A1B1F] border border-white/[0.08] text-[12.5px] font-medium text-[#8A8F98] hover:text-[#F7F8F8] transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Query History</span>
            </button>
            <button
              type="button"
              onClick={handleResetChartPrefs}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#141518] hover:bg-[#1A1B1F] border border-white/[0.08] text-[12.5px] font-medium text-[#8A8F98] hover:text-[#F7F8F8] transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Local Chart Styles</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#E5484D]/10 hover:bg-[#E5484D]/20 border border-[#E5484D]/30 text-[12.5px] font-medium text-[#E5484D] transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </section>
      </div>
    </div>
  );
};
