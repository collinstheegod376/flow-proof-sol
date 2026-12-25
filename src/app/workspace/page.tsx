"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { StatusBadge } from "@/components/Badges";
import type { InvestigationRecord } from "@/lib/types";

export default function WorkspaceIndexPage() {
  const [investigations, setInvestigations] = useState<InvestigationRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/investigations")
      .then((r) => (r.ok ? r.json() : { investigations: [] }))
      .then((d) => setInvestigations(d.investigations ?? []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="flex min-h-[calc(100vh-3rem)] flex-col">
      <div className="flex items-center justify-between border-b border-[#1E222B] bg-[#0E1014] px-5 py-3">
        <div>
          <h1 className="text-[13px] font-semibold text-[#F4F5F7]">Graph Workspaces</h1>
          <p className="text-[11px] text-[#6B7280]">
            Select an investigation to open its interactive wallet relationship graph.
          </p>
        </div>
        <Link
          href="/investigations/new"
          className="rounded-[4px] bg-[#14C58E] px-3 py-1.5 text-xs font-semibold text-[#061811] hover:bg-[#19D99E]"
        >
          New Case
        </Link>
      </div>

      {loading ? (
        <p className="p-6 text-xs text-[#6B7280]">Loading workspaces...</p>
      ) : investigations.length === 0 ? (
        <div className="px-6 py-16">
          <p className="text-sm font-medium text-[#F4F5F7]">No saved graph workspaces</p>
          <p className="mt-1 text-xs text-[#6B7280]">
            Start a new investigation with a Solana wallet address or transaction signature.
          </p>
          <Link
            href="/investigations/new"
            className="mt-4 inline-block rounded-[4px] bg-[#14C58E] px-3.5 py-1.5 text-xs font-semibold text-[#061811]"
          >
            Start investigation
          </Link>
        </div>
      ) : (
        <div className="divide-y divide-[#1E222B]">
          {investigations.map((inv) => (
            <Link
              key={inv.id}
              href={`/investigations/${inv.id}`}
              className="group flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-[#12151B]"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-medium text-[#F4F5F7] group-hover:text-[#14C58E]">
                    {inv.title}
                  </span>
                  <StatusBadge status={inv.status} />
                </div>
                <p className="mt-1 font-mono-code text-[11px] text-[#6B7280]">{inv.seedInput}</p>
              </div>

              <div className="flex items-center gap-6 font-mono-code text-[11px] text-[#9CA3AF]">
                <span>{inv.walletCount ?? 0} wallets</span>
                <span>{inv.txCount ?? 0} txs</span>
                <span>{inv.transferCount ?? 0} transfers</span>
                <span className="inline-flex items-center gap-1 text-[#F4F5F7] group-hover:text-[#14C58E]">
                  Open <ArrowUpRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
