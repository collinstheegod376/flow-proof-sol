"use client";

import React, { useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import type {
  InvestigationStatus,
  RelationshipType,
  VerificationStatus,
} from "@/lib/types";

export function StatusBadge({ status }: { status: InvestigationStatus | string }) {
  const dotColors: Record<string, string> = {
    completed: "bg-[#14C58E]",
    success: "bg-[#14C58E]",
    partial: "bg-[#D99B26]",
    running: "bg-[#7C5CFF]",
    failed: "bg-[#E5484D]",
    draft: "bg-[#6B7280]",
  };
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium capitalize text-[#D1D5DB]">
      <span className={`h-1.5 w-1.5 rounded-full ${dotColors[status] ?? "bg-[#6B7280]"}`} />
      <span>{status}</span>
    </span>
  );
}

export function VerificationBadge({ status }: { status: VerificationStatus }) {
  const map: Record<VerificationStatus, { label: string; dot: string; text: string }> = {
    verified_rpc: {
      label: "RPC Verified",
      dot: "bg-[#14C58E]",
      text: "text-[#14C58E]",
    },
    provider_parsed: {
      label: "Provider Parsed",
      dot: "bg-[#7C5CFF]",
      text: "text-[#C4B5FD]",
    },
    partial: {
      label: "Partial",
      dot: "bg-[#D99B26]",
      text: "text-[#F5C563]",
    },
    unverified: {
      label: "Unverified",
      dot: "bg-[#6B7280]",
      text: "text-[#9CA3AF]",
    },
  };
  const item = map[status] ?? map.unverified;
  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${item.text}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${item.dot}`} />
      <span>{item.label}</span>
    </span>
  );
}

export function RelationshipBadge({ type }: { type: RelationshipType }) {
  const map: Record<RelationshipType, { label: string; dot: string }> = {
    direct_transfer: { label: "Direct SOL", dot: "bg-[#14C58E]" },
    token_transfer: { label: "SPL Token", dot: "bg-[#7C5CFF]" },
    repeated_interaction: { label: "Repeated", dot: "bg-[#D99B26]" },
    shared_transaction: { label: "Shared Tx", dot: "bg-[#9CA3AF]" },
    program_interaction: { label: "Program", dot: "bg-[#6B7280]" },
    unverified_association: { label: "Unverified", dot: "bg-[#E5484D]" },
  };
  const item = map[type] ?? map.direct_transfer;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-[3px] border border-[#1E222B] bg-[#0A0C0F] px-2 py-0.5 text-[11px] text-[#D1D5DB]">
      <span className={`h-1.5 w-1.5 rounded-full ${item.dot}`} />
      <span>{item.label}</span>
    </span>
  );
}

export function CopyButton({ text, label }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };
  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex items-center gap-1 rounded-[3px] px-1.5 py-0.5 text-[11px] text-[#6B7280] transition-colors hover:bg-[#15181E] hover:text-[#F4F5F7]"
      title="Copy to clipboard"
    >
      {copied ? (
        <Check className="h-3 w-3 text-[#14C58E]" />
      ) : (
        <Copy className="h-3 w-3" />
      )}
      {label && <span>{copied ? "Copied" : label}</span>}
    </button>
  );
}

export function ExplorerLink({ href, label = "Solscan" }: { href: string; label?: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 text-[11px] text-[#9CA3AF] hover:text-[#14C58E]"
    >
      <span>{label}</span>
      <ExternalLink className="h-3 w-3" />
    </a>
  );
}
