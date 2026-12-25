"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Search,
  AlertCircle,
  CheckCircle2,
  Loader2,
  ArrowRight,
  Lock,
} from "lucide-react";

const BASE58_REGEX = /^[1-9A-HJ-NP-Za-km-z]+$/;

function validateInput(val: string): {
  valid: boolean;
  type: "wallet" | "signature" | null;
  message: string;
} {
  const trimmed = val.trim();
  if (!trimmed) return { valid: false, type: null, message: "" };
  if (!BASE58_REGEX.test(trimmed)) {
    return {
      valid: false,
      type: null,
      message: "Invalid Base58 characters detected (0, O, I, l are not valid on Solana).",
    };
  }
  if (trimmed.length >= 80 && trimmed.length <= 92) {
    return { valid: true, type: "signature", message: "Solana transaction signature detected" };
  }
  if (trimmed.length >= 32 && trimmed.length <= 44) {
    return { valid: true, type: "wallet", message: "Solana wallet address detected" };
  }
  return {
    valid: false,
    type: null,
    message: "Expected a 32–44 character wallet address or 80–92 character transaction signature.",
  };
}

function NewInvestigationForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [seedInput, setSeedInput] = useState(searchParams.get("seed") ?? "");
  const [network, setNetwork] = useState<"mainnet-beta" | "devnet">("mainnet-beta");
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [txLimit, setTxLimit] = useState(30);
  const [submitting, setSubmitting] = useState(false);
  const [stage, setStage] = useState("");
  const [error, setError] = useState<string | null>(null);

  const check = validateInput(seedInput);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!check.valid) return;

    setSubmitting(true);
    setError(null);
    setStage("Retrieving transactions and normalizing SOL/SPL instructions...");

    try {
      const res = await fetch("/api/investigations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          seedInput: seedInput.trim(),
          network,
          title: title.trim() || undefined,
          notes: notes.trim(),
          txLimit,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Investigation failed.");
        setStage("");
        return;
      }
      setStage("Persisting normalized evidence to local SQLite...");
      router.push(`/investigations/${json.investigation.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed.");
      setStage("");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-6 py-12">
      <div className="mb-6 border-b border-[#1E222B] pb-5">
        <h1 className="text-lg font-semibold tracking-tight text-[#F4F5F7]">
          New Investigation
        </h1>
        <p className="mt-1 text-xs text-[#9CA3AF]">
          Query public Solana blockchain data through your local backend. Raw provider payloads and
          normalized evidence are written directly to your local drive.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-[6px] border border-[#1E222B] bg-[#0E1014] p-6"
      >
        {/* Seed Input */}
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#D1D5DB]">
            Solana wallet address or transaction signature
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]" />
            <input
              type="text"
              value={seedInput}
              onChange={(e) => setSeedInput(e.target.value)}
              placeholder="Paste Base58 wallet address or tx signature..."
              className="w-full rounded-[4px] border border-[#1E222B] bg-[#08090B] py-2.5 pl-9 pr-3 font-mono-code text-xs text-[#F4F5F7] placeholder-[#6B7280] focus:border-[#7C5CFF] focus:outline-none"
              required
            />
          </div>
          {seedInput.trim().length > 0 && (
            <div className="mt-2 flex items-center gap-1.5 text-xs">
              {check.valid ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#14C58E]" />
                  <span className="text-[#14C58E]">{check.message}</span>
                </>
              ) : (
                <>
                  <AlertCircle className="h-3.5 w-3.5 text-[#E5484D]" />
                  <span className="text-[#E5484D]">{check.message}</span>
                </>
              )}
            </div>
          )}
        </div>

        {/* Network + Tx Depth */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#D1D5DB]">Network</label>
            <select
              value={network}
              onChange={(e) => setNetwork(e.target.value as "mainnet-beta" | "devnet")}
              className="w-full rounded-[4px] border border-[#1E222B] bg-[#08090B] px-3 py-2 text-xs text-[#F4F5F7] focus:border-[#7C5CFF] focus:outline-none"
            >
              <option value="mainnet-beta">Solana Mainnet</option>
              <option value="devnet">Solana Devnet</option>
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#D1D5DB]">
              History depth
            </label>
            <select
              value={txLimit}
              onChange={(e) => setTxLimit(Number(e.target.value))}
              className="w-full rounded-[4px] border border-[#1E222B] bg-[#08090B] px-3 py-2 text-xs text-[#F4F5F7] focus:border-[#7C5CFF] focus:outline-none"
            >
              <option value={15}>15 transactions</option>
              <option value={30}>30 transactions (Recommended)</option>
              <option value={50}>50 transactions</option>
              <option value={100}>100 transactions (Helius key recommended)</option>
            </select>
          </div>
        </div>

        {/* Title */}
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#D1D5DB]">
            Case title (optional)
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Treasury Outflow Trace — Dec 2026"
            className="w-full rounded-[4px] border border-[#1E222B] bg-[#08090B] px-3 py-2 text-xs text-[#F4F5F7] placeholder-[#6B7280] focus:border-[#7C5CFF] focus:outline-none"
          />
        </div>

        {/* Notes */}
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#D1D5DB]">
            Scope notes (optional)
          </label>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Record reference ticket, date window, or initial scope..."
            className="w-full rounded-[4px] border border-[#1E222B] bg-[#08090B] px-3 py-2 text-xs text-[#F4F5F7] placeholder-[#6B7280] focus:border-[#7C5CFF] focus:outline-none"
          />
        </div>

        {error && (
          <div className="rounded-[4px] border border-[#E5484D]/30 bg-[#1B0E11] px-3.5 py-2.5 text-xs text-[#F87171]">
            {error}
          </div>
        )}

        {stage && (
          <div className="flex items-center gap-2 rounded-[4px] border border-[#7C5CFF]/30 bg-[#12101D] px-3.5 py-2.5 text-xs text-[#C4B5FD]">
            <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
            <span>{stage}</span>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-[#1E222B] pt-4">
          <div className="flex items-center gap-1.5 text-[11px] text-[#6B7280]">
            <Lock className="h-3 w-3 text-[#14C58E]" />
            <span>No wallet connection required</span>
          </div>

          <button
            type="submit"
            disabled={submitting || !check.valid}
            className="inline-flex items-center gap-2 rounded-[4px] bg-[#14C58E] px-5 py-2 text-xs font-semibold text-[#061811] transition-colors hover:bg-[#19D99E] disabled:opacity-40"
          >
            {submitting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Retrieving...
              </>
            ) : (
              <>
                Start investigation
                <ArrowRight className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </div>
      </form>

      <div className="mt-4 flex items-center justify-between text-[11px] text-[#6B7280]">
        <span>Requests execute locally via Next.js API routes.</span>
        <Link href="/settings" className="text-[#9CA3AF] hover:text-[#14C58E]">
          Manage API keys
        </Link>
      </div>
    </div>
  );
}

export default function NewInvestigationPage() {
  return (
    <Suspense
      fallback={<div className="p-8 text-xs text-[#6B7280]">Loading intake form...</div>}
    >
      <NewInvestigationForm />
    </Suspense>
  );
}
