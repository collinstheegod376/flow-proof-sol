"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { RefreshCw, ExternalLink, GitFork, Loader2 } from "lucide-react";
import { CopyButton } from "@/components/Badges";
import type { TransferRecord, WalletRecord } from "@/lib/types";

interface ProfileResponse {
  wallet: WalletRecord;
  transfers: TransferRecord[];
  charts: {
    byDay: Array<{ day: string; count: number }>;
    byHour: Array<{ hour: string; count: number }>;
    activityOverTime: Array<{ date: string; count: number }>;
  };
  connectedWallets: Array<{
    address: string;
    inbound: number;
    outbound: number;
    total: number;
    assets: string[];
    lastSeen: string | null;
  }>;
}

function formatSol(lamports: string): string {
  try {
    const n = BigInt(lamports || "0");
    const whole = n / BigInt(1_000_000_000);
    const frac = (n % BigInt(1_000_000_000)).toString().padStart(9, "0").slice(0, 4);
    return `${whole.toString()}.${frac}`;
  } catch {
    return "0.0000";
  }
}

export default function WalletProfileDetailPage() {
  const params = useParams<{ address: string }>();
  const router = useRouter();
  const address = params?.address;

  const [data, setData] = useState<ProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [startingInv, setStartingInv] = useState(false);

  const loadProfile = useCallback(
    async (refresh = false) => {
      if (!address) return;
      if (refresh) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await fetch(
          `/api/wallets/${encodeURIComponent(address)}${refresh ? "?refresh=1" : ""}`
        );
        if (res.ok) {
          setData(await res.json());
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [address]
  );

  useEffect(() => {
    loadProfile(false);
  }, [loadProfile]);

  const startInvestigation = async () => {
    if (!address) return;
    setStartingInv(true);
    try {
      const res = await fetch("/api/investigations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seedInput: address }),
      });
      const json = await res.json();
      if (res.ok && json.investigation?.id) {
        router.push(`/investigations/${json.investigation.id}`);
      }
    } finally {
      setStartingInv(false);
    }
  };

  if (loading || !data) {
    return (
      <div className="flex h-96 items-center justify-center text-xs text-[#6B7280]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#14C58E]" />
        Loading wallet profile...
      </div>
    );
  }

  const { wallet, charts, connectedWallets } = data;

  return (
    <div className="flex min-h-[calc(100vh-3rem)] flex-col">
      {/* Header Bar */}
      <div className="flex flex-col gap-3 border-b border-[#1E222B] bg-[#0E1014] px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-sm font-semibold text-[#F4F5F7]">
              {wallet.label || "Solana Wallet Profile"}
            </h1>
            {wallet.labelSource && (
              <span className="font-mono-code text-[10px] text-[#7C5CFF]">
                [{wallet.labelSource}]
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="break-all font-mono-code text-xs text-[#D1D5DB]">
              {wallet.address}
            </span>
            <CopyButton text={wallet.address} label="Copy" />
            <a
              href={`https://solscan.io/account/${wallet.address}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] text-[#9CA3AF] hover:text-[#14C58E]"
            >
              Solscan
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <p className="font-mono-code text-[10px] text-[#6B7280]">
            First observed: {wallet.firstObservedAt ?? "N/A"} · Last observed:{" "}
            {wallet.lastObservedAt ?? "N/A"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => loadProfile(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#1E222B] bg-[#0A0C0F] px-3 py-1.5 text-xs text-[#D1D5DB] hover:border-[#2B303C] hover:text-white disabled:opacity-40"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Refresh RPC
          </button>
          <button
            onClick={startInvestigation}
            disabled={startingInv}
            className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#14C58E] px-3.5 py-1.5 text-xs font-semibold text-[#061811] hover:bg-[#19D99E] disabled:opacity-40"
          >
            <GitFork className="h-3.5 w-3.5" />
            {startingInv ? "Starting..." : "Investigate"}
          </button>
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="grid flex-1 grid-cols-1 lg:grid-cols-12">
        {/* Left: Balances */}
        <aside className="border-b border-[#1E222B] bg-[#0B0D10] lg:col-span-4 lg:border-b-0 lg:border-r">
          <div className="border-b border-[#1E222B] p-5">
            <p className="text-[11px] text-[#6B7280]">Current SOL Balance (RPC Snapshot)</p>
            <p className="mt-1.5 font-mono-code text-2xl font-semibold text-[#F4F5F7]">
              {formatSol(wallet.solBalanceLamports)}{" "}
              <span className="text-sm text-[#14C58E]">SOL</span>
            </p>
            <p className="mt-1 font-mono-code text-[10px] text-[#6B7280]">
              Retrieved {new Date(wallet.retrievedAt).toISOString().slice(0, 19)} UTC
            </p>
          </div>

          <div className="border-b border-[#1E222B] bg-[#0E1014] px-4 py-2.5">
            <h2 className="text-xs font-semibold text-[#F4F5F7]">SPL Token Balances</h2>
          </div>
          {wallet.tokenBalances.length === 0 ? (
            <p className="p-5 text-xs text-[#6B7280]">No SPL token balances recorded.</p>
          ) : (
            <div className="divide-y divide-[#1E222B]">
              {wallet.tokenBalances.map((tb) => (
                <div
                  key={tb.mint}
                  className="flex items-center justify-between px-4 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-medium text-[#F4F5F7]">{tb.symbol}</p>
                    <p className="font-mono-code text-[10px] text-[#6B7280]">
                      {tb.mint.slice(0, 6)}...{tb.mint.slice(-4)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono-code text-[#F4F5F7]">{tb.amountDisplay}</p>
                    <p className="font-mono-code text-[10px] text-[#6B7280]">
                      {tb.decimalsVerified ? `${tb.decimals} dec` : "unverified"}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </aside>

        {/* Right: Charts + Counterparties */}
        <section className="divide-y divide-[#1E222B] lg:col-span-8">
          <div className="p-5">
            <h2 className="mb-3 text-xs font-semibold text-[#F4F5F7]">
              Observed Transfer Activity Over Time
            </h2>
            <div className="h-44">
              {charts.activityOverTime.length === 0 ? (
                <div className="flex h-full items-center justify-center text-xs text-[#6B7280]">
                  No dated transfer history indexed yet.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts.activityOverTime}>
                    <CartesianGrid stroke="#1E222B" strokeDasharray="3 3" />
                    <XAxis dataKey="date" tick={{ fill: "#6B7280", fontSize: 10 }} />
                    <YAxis tick={{ fill: "#6B7280", fontSize: 10 }} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0E1014",
                        border: "1px solid #1E222B",
                        fontSize: 11,
                      }}
                    />
                    <Bar dataKey="count" fill="#14C58E" radius={[2, 2, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 divide-y divide-[#1E222B] md:grid-cols-2 md:divide-x md:divide-y-0">
            <div className="p-5">
              <h3 className="mb-3 text-xs font-semibold text-[#F4F5F7]">Day of Week (UTC)</h3>
              <div className="h-36">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts.byDay}>
                    <XAxis dataKey="day" tick={{ fill: "#6B7280", fontSize: 10 }} />
                    <YAxis tick={{ fill: "#6B7280", fontSize: 10 }} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0E1014",
                        border: "1px solid #1E222B",
                        fontSize: 11,
                      }}
                    />
                    <Bar dataKey="count" fill="#7C5CFF" radius={[2, 2, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="p-5">
              <h3 className="mb-3 text-xs font-semibold text-[#F4F5F7]">Hour of Day (UTC)</h3>
              <div className="h-36">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts.byHour}>
                    <XAxis
                      dataKey="hour"
                      tick={{ fill: "#6B7280", fontSize: 9 }}
                      interval={3}
                    />
                    <YAxis tick={{ fill: "#6B7280", fontSize: 10 }} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0E1014",
                        border: "1px solid #1E222B",
                        fontSize: 11,
                      }}
                    />
                    <Bar dataKey="count" fill="#D99B26" radius={[2, 2, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div>
            <div className="border-b border-[#1E222B] bg-[#0E1014] px-5 py-2.5">
              <h2 className="text-xs font-semibold text-[#F4F5F7]">
                Connected Wallets ({connectedWallets.length})
              </h2>
            </div>
            {connectedWallets.length === 0 ? (
              <p className="p-5 text-xs text-[#6B7280]">
                No connected counterparty wallets observed in local records.
              </p>
            ) : (
              <div className="divide-y divide-[#1E222B]">
                {connectedWallets.map((cw) => (
                  <div
                    key={cw.address}
                    className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-xs hover:bg-[#12151B]"
                  >
                    <Link
                      href={`/wallets/${cw.address}`}
                      className="font-mono-code text-[#F4F5F7] hover:text-[#14C58E]"
                    >
                      {cw.address.slice(0, 8)}...{cw.address.slice(-6)}
                    </Link>
                    <div className="flex items-center gap-4 font-mono-code text-[11px]">
                      <span className="text-[#14C58E]">{cw.inbound} in</span>
                      <span className="text-[#F87171]">{cw.outbound} out</span>
                      <span className="text-[#9CA3AF]">{cw.assets.join(", ")}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
