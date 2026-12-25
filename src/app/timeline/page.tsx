"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  Search,
  ShieldCheck,
} from "lucide-react";
import { CopyButton, StatusBadge, VerificationBadge } from "@/components/Badges";
import type { InvestigationRecord, TransferRecord } from "@/lib/types";

function shortAddr(addr: string): string {
  if (!addr || addr.length <= 12) return addr;
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

function TimelineContent() {
  const searchParams = useSearchParams();
  const initialInv = searchParams.get("investigationId") ?? "";

  const [investigations, setInvestigations] = useState<InvestigationRecord[]>([]);
  const [selectedInv, setSelectedInv] = useState(initialInv);
  const [transfers, setTransfers] = useState<TransferRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [assetFilter, setAssetFilter] = useState("all");
  const [verifyingSig, setVerifyingSig] = useState<string | null>(null);
  const [verifyFeedback, setVerifyFeedback] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/investigations")
      .then((r) => (r.ok ? r.json() : { investigations: [] }))
      .then((d) => setInvestigations(d.investigations ?? []))
      .catch(() => {});
  }, []);

  const loadTransfers = useCallback(async () => {
    setLoading(true);
    try {
      const qs = selectedInv ? `?investigationId=${encodeURIComponent(selectedInv)}` : "";
      const res = await fetch(`/api/timeline${qs}`);
      if (res.ok) {
        const d = await res.json();
        setTransfers(d.transfers ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedInv]);

  useEffect(() => {
    loadTransfers();
  }, [loadTransfers]);

  const handleVerifyRpc = async (sig: string) => {
    setVerifyingSig(sig);
    setVerifyFeedback(null);
    try {
      const res = await fetch("/api/transactions/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signature: sig, network: "mainnet-beta" }),
      });
      const json = await res.json();
      setVerifyFeedback(json.message || json.error || "Verification complete.");
      await loadTransfers();
    } finally {
      setVerifyingSig(null);
    }
  };

  const assets = Array.from(new Set(transfers.map((t) => t.assetSymbol))).sort();

  const filtered = transfers.filter((tr) => {
    if (assetFilter !== "all" && tr.assetSymbol !== assetFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      tr.signature.toLowerCase().includes(q) ||
      tr.sourceAddress.toLowerCase().includes(q) ||
      tr.destinationAddress.toLowerCase().includes(q) ||
      tr.assetSymbol.toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex min-h-[calc(100vh-3rem)] flex-col">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E222B] bg-[#0E1014] px-5 py-3">
        <div>
          <h1 className="text-[13px] font-semibold text-[#F4F5F7]">Transaction Timeline</h1>
          <p className="text-[11px] text-[#6B7280]">
            Chronological SOL and SPL transfer ledger with exact base-unit preservation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedInv}
            onChange={(e) => setSelectedInv(e.target.value)}
            className="rounded-[4px] border border-[#1E222B] bg-[#08090B] px-2.5 py-1.5 text-xs text-[#F4F5F7] focus:border-[#7C5CFF] focus:outline-none"
          >
            <option value="">All investigations</option>
            {investigations.map((inv) => (
              <option key={inv.id} value={inv.id}>
                {inv.title}
              </option>
            ))}
          </select>

          <select
            value={assetFilter}
            onChange={(e) => setAssetFilter(e.target.value)}
            className="rounded-[4px] border border-[#1E222B] bg-[#08090B] px-2.5 py-1.5 text-xs text-[#F4F5F7] focus:border-[#7C5CFF] focus:outline-none"
          >
            <option value="all">All assets</option>
            {assets.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter address or signature..."
              className="rounded-[4px] border border-[#1E222B] bg-[#08090B] py-1.5 pl-8 pr-3 text-xs text-[#F4F5F7] placeholder-[#6B7280] focus:border-[#7C5CFF] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {verifyFeedback && (
        <div className="flex items-center gap-2 border-b border-[#1E222B] bg-[#0A1813] px-5 py-2 text-xs text-[#14C58E]">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>{verifyFeedback}</span>
        </div>
      )}

      {loading ? (
        <div className="p-8 text-xs text-[#6B7280]">Loading transaction timeline...</div>
      ) : filtered.length === 0 ? (
        <div className="px-6 py-16">
          <p className="text-sm font-medium text-[#F4F5F7]">No transfer events recorded</p>
          <p className="mt-1 text-xs text-[#6B7280]">
            Run an investigation to populate chronological transfer evidence.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#1E222B] bg-[#0B0D10] text-[11px] font-medium text-[#6B7280]">
                <th className="px-4 py-2 font-medium">Timestamp (UTC)</th>
                <th className="px-3 py-2 font-medium">Route</th>
                <th className="px-3 py-2 text-right font-medium">Amount</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Verification</th>
                <th className="px-3 py-2 font-medium">Signature</th>
                <th className="px-4 py-2 text-right font-medium">Evidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E222B]">
              {filtered.map((tr) => (
                <tr key={tr.id} className="transition-colors hover:bg-[#12151B]">
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono-code text-[11px] text-[#9CA3AF]">
                    {tr.blockTime
                      ? new Date(tr.blockTime).toISOString().replace("T", " ").slice(0, 19)
                      : `Slot ${tr.slot}`}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-1.5 font-mono-code text-[11px]">
                      <Link
                        href={`/wallets/${tr.sourceAddress}`}
                        className="text-[#F4F5F7] hover:text-[#14C58E]"
                      >
                        {shortAddr(tr.sourceAddress)}
                      </Link>
                      <ArrowRight className="h-3 w-3 text-[#6B7280]" />
                      <Link
                        href={`/wallets/${tr.destinationAddress}`}
                        className="text-[#F4F5F7] hover:text-[#14C58E]"
                      >
                        {shortAddr(tr.destinationAddress)}
                      </Link>
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono-code font-medium text-[#F4F5F7]">
                    <span>{tr.amountDisplay}</span>{" "}
                    <span
                      className={
                        tr.transferType === "spl" ? "text-[#C4B5FD]" : "text-[#14C58E]"
                      }
                    >
                      {tr.assetSymbol}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <StatusBadge status={tr.txStatus ?? "success"} />
                  </td>
                  <td className="px-3 py-2.5">
                    {tr.verificationStatus && (
                      <VerificationBadge status={tr.verificationStatus} />
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="inline-flex items-center gap-1 font-mono-code text-[11px] text-[#9CA3AF]">
                      <span>
                        {tr.signature.slice(0, 8)}...{tr.signature.slice(-6)}
                      </span>
                      <CopyButton text={tr.signature} />
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right">
                    <div className="inline-flex items-center gap-2">
                      {tr.verificationStatus !== "verified_rpc" && (
                        <button
                          type="button"
                          onClick={() => handleVerifyRpc(tr.signature)}
                          disabled={verifyingSig === tr.signature}
                          className="inline-flex items-center gap-1 rounded-[3px] border border-[#14C58E]/30 bg-[#0A1813] px-2 py-0.5 text-[11px] text-[#14C58E] hover:bg-[#102920] disabled:opacity-40"
                        >
                          {verifyingSig === tr.signature ? (
                            <RefreshCw className="h-3 w-3 animate-spin" />
                          ) : (
                            <ShieldCheck className="h-3 w-3" />
                          )}
                          Verify
                        </button>
                      )}
                      <a
                        href={`https://solscan.io/tx/${tr.signature}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-[#9CA3AF] hover:text-[#14C58E]"
                      >
                        Solscan
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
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

export default function TimelinePage() {
  return (
    <Suspense
      fallback={<div className="p-8 text-xs text-[#6B7280]">Loading timeline...</div>}
    >
      <TimelineContent />
    </Suspense>
  );
}
