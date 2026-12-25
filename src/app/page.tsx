"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Search,
  Pin,
  PinOff,
  Trash2,
  ArrowUpRight,
  AlertTriangle,
} from "lucide-react";
import { StatusBadge } from "@/components/Badges";
import type { InvestigationRecord, ReportRecord, WalletRecord } from "@/lib/types";

interface DashboardData {
  kpis: {
    totalInvestigations: number;
    trackedWallets: number;
    verifiedTransactions: number;
    generatedReports: number;
    evidenceItems: number;
  };
  investigations: InvestigationRecord[];
  wallets: WalletRecord[];
  reports: ReportRecord[];
  recentActivity: Array<{
    id: string;
    entityType: string;
    entityId: string;
    action: string;
    details: string;
    createdAt: string;
  }>;
  apiStatus: {
    heliusConfigured: boolean;
    llmConfigured: boolean;
    rpcUrl: string;
    dataDirectory: string;
    totalBytes: number;
  };
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function shortAddr(addr: string): string {
  if (!addr || addr.length <= 14) return addr;
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/dashboard");
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const togglePin = async (inv: InvestigationRecord) => {
    await fetch(`/api/investigations/${inv.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isPinned: !inv.isPinned }),
    });
    loadDashboard();
  };

  const deleteCase = async (inv: InvestigationRecord) => {
    if (!confirm(`Delete "${inv.title}" from local storage?`)) return;
    await fetch(`/api/investigations/${inv.id}`, { method: "DELETE" });
    loadDashboard();
  };

  const filtered = (data?.investigations ?? []).filter((inv) => {
    if (statusFilter !== "all" && inv.status !== statusFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      inv.title.toLowerCase().includes(q) ||
      inv.seedInput.toLowerCase().includes(q) ||
      inv.notes.toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex min-h-[calc(100vh-3rem)] flex-col">
      {/* Compact Edge-to-Edge Telemetry Strip */}
      <div className="grid grid-cols-2 border-b border-[#1E222B] bg-[#0B0D10] sm:grid-cols-5">
        {[
          { label: "Cases", value: data?.kpis.totalInvestigations ?? 0 },
          { label: "Indexed Wallets", value: data?.kpis.trackedWallets ?? 0 },
          { label: "Transactions", value: data?.kpis.verifiedTransactions ?? 0 },
          { label: "Reports", value: data?.kpis.generatedReports ?? 0 },
          {
            label: "Local Disk",
            value: data ? formatBytes(data.apiStatus.totalBytes) : "0 B",
          },
        ].map((metric, idx) => (
          <div
            key={metric.label}
            className={`flex items-baseline justify-between px-4 py-3 ${
              idx > 0 ? "border-l border-[#1E222B]" : ""
            }`}
          >
            <span className="text-[11px] text-[#6B7280]">{metric.label}</span>
            <span className="font-mono-code text-sm font-semibold text-[#F4F5F7]">
              {metric.value}
            </span>
          </div>
        ))}
      </div>

      {/* Inline Helius Notice (only if key missing) */}
      {data && !data.apiStatus.heliusConfigured && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E222B] bg-[#14110B] px-4 py-2 text-xs text-[#E5C07B]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#D99B26]" />
            <span>
              Helius API key not configured — lookups will use public Solana RPC (rate-limited).
            </span>
          </div>
          <Link
            href="/settings"
            className="font-medium text-[#F4F5F7] underline decoration-[#D99B26] underline-offset-4 hover:text-[#14C58E]"
          >
            Add keys in Settings
          </Link>
        </div>
      )}

      {/* Main Split Workstation: Left Case Explorer Table + Right Docked Intelligence Rail */}
      <div className="grid flex-1 grid-cols-1 xl:grid-cols-12">
        {/* Left: Case Explorer (8 cols) */}
        <section className="flex flex-col border-b border-[#1E222B] xl:col-span-8 xl:border-b-0 xl:border-r">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E222B] bg-[#0E1014] px-4 py-2.5">
            <div className="flex items-center gap-3">
              <h1 className="text-[13px] font-semibold tracking-tight text-[#F4F5F7]">
                Case Explorer
              </h1>
              <span className="font-mono-code text-[11px] text-[#6B7280]">
                {filtered.length} total
              </span>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter cases..."
                  className="rounded-[4px] border border-[#1E222B] bg-[#08090B] py-1 pl-8 pr-2.5 text-xs text-[#F4F5F7] placeholder-[#6B7280] focus:border-[#7C5CFF] focus:outline-none"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-[4px] border border-[#1E222B] bg-[#08090B] px-2.5 py-1 text-xs text-[#9CA3AF] focus:border-[#7C5CFF] focus:outline-none"
              >
                <option value="all">All status</option>
                <option value="completed">Completed</option>
                <option value="partial">Partial</option>
                <option value="failed">Failed</option>
              </select>
            </div>
          </div>

          {/* Dense Forensic Data Table */}
          {loading ? (
            <div className="p-8 text-xs text-[#6B7280]">Loading local records...</div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-1 flex-col items-start justify-center px-8 py-16">
              <p className="text-sm font-medium text-[#F4F5F7]">No investigations recorded</p>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-[#6B7280]">
                Paste any Solana Mainnet wallet address or transaction signature into the top
                command bar, or open a structured intake form to begin collecting verifiable
                on-chain evidence.
              </p>
              <div className="mt-5 flex items-center gap-3">
                <Link
                  href="/investigations/new"
                  className="rounded-[4px] bg-[#14C58E] px-3.5 py-1.5 text-xs font-semibold text-[#061811] hover:bg-[#19D99E]"
                >
                  Start investigation
                </Link>
                <Link
                  href="/settings"
                  className="rounded-[4px] border border-[#1E222B] bg-[#0E1014] px-3.5 py-1.5 text-xs font-medium text-[#9CA3AF] hover:border-[#2B303C] hover:text-[#F4F5F7]"
                >
                  Configure API keys
                </Link>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#1E222B] bg-[#0B0D10] text-[11px] font-medium text-[#6B7280]">
                    <th className="px-4 py-2 font-medium">Case</th>
                    <th className="px-3 py-2 font-medium">Seed</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                    <th className="px-3 py-2 text-right font-medium">Wallets</th>
                    <th className="px-3 py-2 text-right font-medium">Txs</th>
                    <th className="px-3 py-2 font-medium">Updated</th>
                    <th className="px-4 py-2 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E222B]">
                  {filtered.map((inv) => (
                    <tr
                      key={inv.id}
                      className="group transition-colors hover:bg-[#12151B]"
                    >
                      <td className="px-4 py-2.5">
                        <Link
                          href={`/investigations/${inv.id}`}
                          className="font-medium text-[#F4F5F7] group-hover:text-[#14C58E]"
                        >
                          {inv.title}
                        </Link>
                      </td>
                      <td className="px-3 py-2.5 font-mono-code text-[11px] text-[#9CA3AF]">
                        {shortAddr(inv.seedInput)}
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusBadge status={inv.status} />
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-code text-[#9CA3AF]">
                        {inv.walletCount ?? 0}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-code text-[#9CA3AF]">
                        {inv.txCount ?? 0}
                      </td>
                      <td className="px-3 py-2.5 font-mono-code text-[11px] text-[#6B7280]">
                        {new Date(inv.updatedAt).toISOString().slice(0, 10)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Link
                            href={`/investigations/${inv.id}`}
                            className="inline-flex items-center gap-1 rounded-[3px] border border-[#1E222B] bg-[#0A0C0F] px-2 py-1 text-[11px] text-[#D1D5DB] hover:border-[#2B303C] hover:text-white"
                          >
                            Open
                            <ArrowUpRight className="h-3 w-3" />
                          </Link>
                          <button
                            onClick={() => togglePin(inv)}
                            className="rounded-[3px] p-1 text-[#6B7280] hover:bg-[#15181E] hover:text-[#F4F5F7]"
                            title={inv.isPinned ? "Unpin" : "Pin"}
                          >
                            {inv.isPinned ? (
                              <PinOff className="h-3.5 w-3.5 text-[#14C58E]" />
                            ) : (
                              <Pin className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            onClick={() => deleteCase(inv)}
                            className="rounded-[3px] p-1 text-[#6B7280] hover:bg-[#1F1215] hover:text-[#E5484D]"
                            title="Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right: Docked Intelligence Panels (4 cols) */}
        <aside className="flex flex-col divide-y divide-[#1E222B] bg-[#0B0D10] xl:col-span-4">
          {/* Saved Wallets */}
          <div>
            <div className="flex items-center justify-between border-b border-[#1E222B] bg-[#0E1014] px-4 py-2.5">
              <h2 className="text-xs font-semibold text-[#F4F5F7]">Tracked Wallets</h2>
              <Link href="/wallets" className="text-[11px] text-[#9CA3AF] hover:text-[#14C58E]">
                All wallets
              </Link>
            </div>
            <div className="divide-y divide-[#1E222B]/70">
              {(data?.wallets ?? []).slice(0, 6).map((w) => (
                <Link
                  key={w.id}
                  href={`/wallets/${w.address}`}
                  className="flex items-center justify-between px-4 py-2 text-xs hover:bg-[#12151B]"
                >
                  <div className="min-w-0">
                    <p className="truncate font-mono-code text-[11px] text-[#F4F5F7]">
                      {shortAddr(w.address)}
                    </p>
                    {w.label && (
                      <p className="truncate text-[11px] text-[#6B7280]">{w.label}</p>
                    )}
                  </div>
                  <span className="font-mono-code text-[11px] text-[#6B7280]">
                    {w.txCount} txs
                  </span>
                </Link>
              ))}
              {(data?.wallets ?? []).length === 0 && (
                <p className="px-4 py-5 text-xs text-[#6B7280]">No wallets indexed yet.</p>
              )}
            </div>
          </div>

          {/* Recent Reports */}
          <div>
            <div className="flex items-center justify-between border-b border-[#1E222B] bg-[#0E1014] px-4 py-2.5">
              <h2 className="text-xs font-semibold text-[#F4F5F7]">Recent Reports</h2>
              <Link href="/reports" className="text-[11px] text-[#9CA3AF] hover:text-[#14C58E]">
                Report studio
              </Link>
            </div>
            <div className="divide-y divide-[#1E222B]/70">
              {(data?.reports ?? []).slice(0, 5).map((r) => (
                <Link
                  key={r.id}
                  href={`/reports/${r.id}`}
                  className="flex items-center justify-between gap-2 px-4 py-2 text-xs hover:bg-[#12151B]"
                >
                  <span className="truncate text-[#D1D5DB]">{r.title}</span>
                  <span className="shrink-0 font-mono-code text-[10px] text-[#7C5CFF]">
                    {r.reportCode}
                  </span>
                </Link>
              ))}
              {(data?.reports ?? []).length === 0 && (
                <p className="px-4 py-5 text-xs text-[#6B7280]">No reports generated yet.</p>
              )}
            </div>
          </div>

          {/* Audit Activity */}
          <div className="flex-1">
            <div className="border-b border-[#1E222B] bg-[#0E1014] px-4 py-2.5">
              <h2 className="text-xs font-semibold text-[#F4F5F7]">Audit Log</h2>
            </div>
            <div className="divide-y divide-[#1E222B]/60">
              {(data?.recentActivity ?? []).slice(0, 8).map((a) => (
                <div key={a.id} className="px-4 py-2 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="font-medium capitalize text-[#D1D5DB]">
                      {a.entityType} {a.action}
                    </span>
                    <span className="font-mono-code text-[10px] text-[#6B7280]">
                      {new Date(a.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                  {a.details && (
                    <p className="mt-0.5 truncate text-[#6B7280]">{a.details}</p>
                  )}
                </div>
              ))}
              {(data?.recentActivity ?? []).length === 0 && (
                <p className="px-4 py-5 text-xs text-[#6B7280]">No local activity logged.</p>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
