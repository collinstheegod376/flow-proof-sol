"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, ArrowRight } from "lucide-react";
import type { WalletRecord } from "@/lib/types";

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

export default function WalletsDirectoryPage() {
  const router = useRouter();
  const [wallets, setWallets] = useState<WalletRecord[]>([]);
  const [lookup, setLookup] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/wallets")
      .then((r) => (r.ok ? r.json() : { wallets: [] }))
      .then((d) => setWallets(d.wallets ?? []))
      .finally(() => setLoading(false));
  }, []);

  const handleOpen = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookup.trim()) return;
    router.push(`/wallets/${encodeURIComponent(lookup.trim())}`);
  };

  return (
    <div className="flex min-h-[calc(100vh-3rem)] flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E222B] bg-[#0E1014] px-5 py-3">
        <div>
          <h1 className="text-[13px] font-semibold text-[#F4F5F7]">Wallet Profiles</h1>
          <p className="text-[11px] text-[#6B7280]">
            SOL & SPL token balances, temporal activity distributions, and counterparty links.
          </p>
        </div>

        <form onSubmit={handleOpen} className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]" />
            <input
              type="text"
              value={lookup}
              onChange={(e) => setLookup(e.target.value)}
              placeholder="Open Solana address..."
              className="w-64 rounded-[4px] border border-[#1E222B] bg-[#08090B] py-1.5 pl-8 pr-3 font-mono-code text-xs text-[#F4F5F7] placeholder-[#6B7280] focus:border-[#7C5CFF] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={!lookup.trim()}
            className="inline-flex items-center gap-1 rounded-[4px] bg-[#14C58E] px-3 py-1.5 text-xs font-semibold text-[#061811] hover:bg-[#19D99E] disabled:opacity-40"
          >
            Inspect
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </form>
      </div>

      {loading ? (
        <p className="p-6 text-xs text-[#6B7280]">Loading indexed wallets...</p>
      ) : wallets.length === 0 ? (
        <div className="px-6 py-16">
          <p className="text-sm font-medium text-[#F4F5F7]">No indexed wallets yet</p>
          <p className="mt-1 text-xs text-[#6B7280]">
            Enter a Solana address above or run an investigation to index participating wallets.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#1E222B] bg-[#0B0D10] text-[11px] font-medium text-[#6B7280]">
                <th className="px-5 py-2 font-medium">Label</th>
                <th className="px-3 py-2 font-medium">Address</th>
                <th className="px-3 py-2 text-right font-medium">SOL Balance</th>
                <th className="px-3 py-2 text-right font-medium">SPL Tokens</th>
                <th className="px-3 py-2 text-right font-medium">Observed Txs</th>
                <th className="px-5 py-2 text-right font-medium">Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E222B]">
              {wallets.map((w) => (
                <tr key={w.id} className="transition-colors hover:bg-[#12151B]">
                  <td className="px-5 py-2.5 text-[#F4F5F7]">
                    {w.label || <span className="text-[#6B7280]">Unlabeled</span>}
                    {w.labelSource && (
                      <span className="ml-2 font-mono-code text-[10px] text-[#6B7280]">
                        [{w.labelSource}]
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 font-mono-code text-[11px] text-[#D1D5DB]">
                    {w.address.slice(0, 8)}...{w.address.slice(-6)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono-code text-[#F4F5F7]">
                    {formatSol(w.solBalanceLamports)} SOL
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono-code text-[#9CA3AF]">
                    {w.tokenBalances.length}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono-code text-[#9CA3AF]">
                    {w.txCount}
                  </td>
                  <td className="px-5 py-2.5 text-right">
                    <Link
                      href={`/wallets/${w.address}`}
                      className="text-xs text-[#14C58E] hover:underline"
                    >
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
