import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  RefreshCw,
  Search,
  ChevronDown,
  ChevronRight,
  Copy,
  Check,
  Clock,
  Terminal,
  AlertCircle,
} from 'lucide-react';
import { formatTimestamp } from '../lib/api';
import { fetchAuditLogs, type AuditLogEntry } from '../lib/studioApi';

type StatusFilter = 'all' | 'verified' | 'blocked' | 'clarification_required';

function normalizeStatusBadge(status: string): {
  label: string;
  classes: string;
  dotColor: string;
} {
  const s = (status || '').toLowerCase();
  if (s === 'verified') {
    return {
      label: 'Verified',
      classes: 'bg-[#34D399]/10 text-[#34D399] border-[#34D399]/25',
      dotColor: 'bg-[#34D399]',
    };
  }
  if (s === 'guardrail_blocked' || s === 'blocked') {
    return {
      label: 'Blocked SQL',
      classes: 'bg-[#E5484D]/10 text-[#E5484D] border-[#E5484D]/25',
      dotColor: 'bg-[#E5484D]',
    };
  }
  if (s === 'refused') {
    return {
      label: 'Refused',
      classes: 'bg-[#E5484D]/10 text-[#E5484D] border-[#E5484D]/25',
      dotColor: 'bg-[#E5484D]',
    };
  }
  if (s === 'clarification_required') {
    return {
      label: 'Clarification',
      classes: 'bg-[#F59E0B]/10 text-[#F59E0B] border-[#F59E0B]/25',
      dotColor: 'bg-[#F59E0B]',
    };
  }
  return {
    label: status || 'Unknown',
    classes: 'bg-white/[0.04] text-[#8A8F98] border-white/[0.1]',
    dotColor: 'bg-[#8A8F98]',
  };
}

export const AuditLogView: React.FC = () => {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAuditLogs({ limit: 100 });
      setLogs(Array.isArray(data.logs) ? data.logs : []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to fetch audit logs from backend.'
      );
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((entry) => {
      const s = (entry.status || '').toLowerCase();
      if (statusFilter === 'verified' && s !== 'verified') return false;
      if (
        statusFilter === 'blocked' &&
        s !== 'guardrail_blocked' &&
        s !== 'refused' &&
        s !== 'blocked'
      ) {
        return false;
      }
      if (
        statusFilter === 'clarification_required' &&
        s !== 'clarification_required'
      ) {
        return false;
      }

      if (!q) return true;
      return (
        entry.question.toLowerCase().includes(q) ||
        (entry.user_email || '').toLowerCase().includes(q) ||
        (entry.workspace || '').toLowerCase().includes(q) ||
        (entry.compiled_sql || '').toLowerCase().includes(q)
      );
    });
  }, [logs, statusFilter, searchQuery]);

  const stats = useMemo(() => {
    const total = logs.length;
    const verified = logs.filter((l) => l.status === 'verified').length;
    const blocked = logs.filter(
      (l) =>
        l.status === 'guardrail_blocked' ||
        l.status === 'refused' ||
        l.status === 'blocked'
    ).length;
    const avgLatency =
      total > 0
        ? Math.round(
            logs.reduce((acc, l) => acc + (Number(l.latency_ms) || 0), 0) / total
          )
        : 0;
    return { total, verified, blocked, avgLatency };
  }, [logs]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopySql = async (id: string, sql: string) => {
    try {
      await navigator.clipboard.writeText(sql);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard errors
    }
  };

  return (
    <div className="flex-1 min-w-0 min-h-screen bg-[#08090A] text-[#F7F8F8] flex flex-col">
      {/* Header */}
      <header className="sticky top-[56px] lg:top-0 z-10 bg-[#08090A]/95 backdrop-blur-md border-b border-white/[0.08] px-5 sm:px-8 h-[68px] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-md bg-[#141518] border border-white/[0.08] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4 text-[#34D399]" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-[19px] font-semibold tracking-[-0.02em] text-[#F7F8F8] leading-tight truncate">
              Audit Log
            </h1>
            <p className="text-[12px] text-[#8A8F98] truncate">
              Query execution history, compiled SQL lineage &amp; blocked attempts
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadLogs()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#141518] hover:bg-[#1B1D21] border border-white/[0.08] text-[12.5px] font-medium text-[#F7F8F8] transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </header>

      <div className="flex-1 px-5 sm:px-8 py-6 max-w-[1400px] w-full mx-auto space-y-6">
        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-lg bg-[#0F1012] border border-white/[0.08] px-4 py-3.5">
            <div className="text-[11.5px] font-medium text-[#8A8F98] uppercase tracking-wider">
              Total Queries
            </div>
            <div className="mt-1 font-display text-[22px] font-semibold text-[#F7F8F8] tabular-nums">
              {stats.total.toLocaleString()}
            </div>
          </div>
          <div className="rounded-lg bg-[#0F1012] border border-white/[0.08] px-4 py-3.5">
            <div className="text-[11.5px] font-medium text-[#8A8F98] uppercase tracking-wider">
              Verified
            </div>
            <div className="mt-1 font-display text-[22px] font-semibold text-[#34D399] tabular-nums">
              {stats.verified.toLocaleString()}
            </div>
          </div>
          <div className="rounded-lg bg-[#0F1012] border border-white/[0.08] px-4 py-3.5">
            <div className="text-[11.5px] font-medium text-[#8A8F98] uppercase tracking-wider">
              Blocked / Refused
            </div>
            <div className="mt-1 font-display text-[22px] font-semibold text-[#E5484D] tabular-nums">
              {stats.blocked.toLocaleString()}
            </div>
          </div>
          <div className="rounded-lg bg-[#0F1012] border border-white/[0.08] px-4 py-3.5">
            <div className="text-[11.5px] font-medium text-[#8A8F98] uppercase tracking-wider">
              Avg Latency
            </div>
            <div className="mt-1 font-display text-[22px] font-semibold text-[#4EA7FC] tabular-nums">
              {stats.avgLatency} ms
            </div>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-lg bg-[#0F1012] border border-white/[0.08]">
            {(
              [
                { id: 'all', label: 'All Events' },
                { id: 'verified', label: 'Verified' },
                { id: 'blocked', label: 'Blocked / Refused' },
                { id: 'clarification_required', label: 'Clarification' },
              ] as { id: StatusFilter; label: string }[]
            ).map((item) => {
              const active = statusFilter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setStatusFilter(item.id)}
                  className={`px-3 py-1.5 rounded-md text-[12.5px] font-medium transition-colors ${
                    active
                      ? 'bg-[#FFFFFF] text-[#08090A]'
                      : 'text-[#8A8F98] hover:text-[#F7F8F8] hover:bg-[#141518]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-[290px]">
            <Search className="w-3.5 h-3.5 text-[#5F646D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by question, user, or SQL..."
              className="w-full h-9 pl-8.5 pr-3 rounded-md bg-[#0F1012] border border-white/[0.08] focus:border-white/25 focus:outline-none text-[13px] text-[#F7F8F8] placeholder:text-[#5F646D]"
            />
          </div>
        </div>

        {/* Error Banner */}
        {error && (
          <div className="rounded-lg bg-[#0F1012] border border-[#E5484D]/30 px-4 py-3.5 flex items-start gap-3 text-[13px] text-[#F7F8F8]">
            <AlertCircle className="w-4 h-4 text-[#E5484D] shrink-0 mt-0.5" />
            <div>
              <p className="font-medium">Audit log endpoint unavailable</p>
              <p className="text-[#8A8F98] text-[12.5px] mt-0.5">{error}</p>
            </div>
          </div>
        )}

        {/* Audit Table */}
        <div className="rounded-lg bg-[#0F1012] border border-white/[0.08] overflow-hidden">
          {loading ? (
            <div className="py-16 text-center text-[13px] text-[#8A8F98]">
              Loading audit trail...
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="py-16 px-6 text-center space-y-2">
              <ShieldAlert className="w-6 h-6 text-[#5F646D] mx-auto" />
              <p className="text-[14px] font-medium text-[#F7F8F8]">
                No audit events match your filter
              </p>
              <p className="text-[12.5px] text-[#8A8F98]">
                Run a query in the Ask workspace to record verified SQL executions and guardrail checks.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {/* Table Header (desktop) */}
              <div className="hidden md:grid grid-cols-12 gap-3 px-4 py-2.5 bg-[#141518] text-[11px] font-semibold uppercase tracking-wider text-[#8A8F98]">
                <div className="col-span-2">Timestamp</div>
                <div className="col-span-2">User / Workspace</div>
                <div className="col-span-5">Question</div>
                <div className="col-span-2">Status</div>
                <div className="col-span-1 text-right">Latency</div>
              </div>

              {filteredLogs.map((entry) => {
                const rowId = String(entry.id);
                const isExpanded = Boolean(expandedIds[rowId]);
                const badge = normalizeStatusBadge(entry.status);
                const hasSql = Boolean(entry.compiled_sql && entry.compiled_sql.trim());

                return (
                  <div key={rowId} className="transition-colors hover:bg-white/[0.015]">
                    <button
                      type="button"
                      onClick={() => toggleExpand(rowId)}
                      className="w-full text-left px-4 py-3.5 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-3 items-center"
                    >
                      <div className="md:col-span-2 flex items-center gap-2 text-[12px] text-[#8A8F98] tabular-nums">
                        {isExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5 text-[#5F646D] shrink-0" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 text-[#5F646D] shrink-0" />
                        )}
                        <span className="truncate">{formatTimestamp(entry.timestamp)}</span>
                      </div>

                      <div className="md:col-span-2 min-w-0">
                        <div className="text-[12.5px] font-medium text-[#F7F8F8] truncate">
                          {entry.user_email || 'anonymous'}
                        </div>
                        <div className="text-[11.5px] text-[#5F646D] truncate">
                          {entry.workspace || 'Default Workspace'}
                        </div>
                      </div>

                      <div className="md:col-span-5 min-w-0 space-y-1">
                        <p className="text-[13px] text-[#F7F8F8] line-clamp-2">
                          {entry.question}
                        </p>
                        {entry.metrics && entry.metrics.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {entry.metrics.map((m) => (
                              <span
                                key={m}
                                className="px-1.5 py-0.5 rounded bg-[#141518] border border-white/[0.08] text-[10.5px] font-mono text-[#8A8F98]"
                              >
                                {m}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="md:col-span-2 flex items-center">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11.5px] font-medium ${badge.classes}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${badge.dotColor}`} />
                          {badge.label}
                        </span>
                      </div>

                      <div className="md:col-span-1 flex items-center md:justify-end gap-1 text-[12px] text-[#8A8F98] tabular-nums">
                        <Clock className="w-3 h-3 text-[#5F646D] md:hidden" />
                        <span>{Math.round(Number(entry.latency_ms) || 0)} ms</span>
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="px-4 pb-4 pt-1 md:pl-10">
                        <div className="rounded-md bg-[#08090A] border border-white/[0.08] overflow-hidden">
                          <div className="px-3 py-2 bg-[#141518] border-b border-white/[0.06] flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#8A8F98]">
                              <Terminal className="w-3.5 h-3.5 text-[#4EA7FC]" />
                              <span>Compiled SQL</span>
                            </div>
                            {hasSql && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleCopySql(rowId, entry.compiled_sql!);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#0F1012] hover:bg-[#1B1D21] border border-white/[0.08] text-[11px] font-medium text-[#F7F8F8]"
                              >
                                {copiedId === rowId ? (
                                  <>
                                    <Check className="w-3 h-3 text-[#34D399]" />
                                    <span>Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3 text-[#8A8F98]" />
                                    <span>Copy SQL</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                          <pre className="p-3.5 text-[12px] font-mono text-[#D0D6E0] overflow-x-auto leading-relaxed">
                            {hasSql
                              ? entry.compiled_sql
                              : '-- No SQL executed (blocked by guardrail or clarification required).'}
                          </pre>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
