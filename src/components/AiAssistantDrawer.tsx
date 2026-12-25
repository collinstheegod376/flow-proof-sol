"use client";

import React, { useState } from "react";
import {
  Terminal,
  X,
  Send,
  ExternalLink,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import type { AiGroundedResponse, SolanaNetwork } from "@/lib/types";

interface Props {
  investigationId: string;
  network: SolanaNetwork;
  open: boolean;
  onClose: () => void;
}

const PRESET_QUESTIONS = [
  "Summarize observed asset movements and limitations.",
  "Which wallet pairs have repeated interactions and what signatures prove them?",
  "List any failed transactions or unverified data in this case.",
];

export function AiAssistantDrawer({
  investigationId,
  network,
  open,
  onClose,
}: Props) {
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AiGroundedResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const ask = async (promptText: string) => {
    const q = promptText.trim();
    if (!q) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/investigations/${investigationId}/ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Analysis failed.");
        return;
      }
      setResult(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setLoading(false);
    }
  };

  const cluster = network === "devnet" ? "?cluster=devnet" : "";

  return (
    <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-lg flex-col border-l border-[#1E222B] bg-[#0E1014] shadow-2xl">
      {/* Header */}
      <div className="flex h-12 items-center justify-between border-b border-[#1E222B] px-4">
        <div className="flex items-center gap-2">
          <Terminal className="h-4 w-4 text-[#14C58E]" />
          <h2 className="text-xs font-semibold text-[#F4F5F7]">
            Evidence-Grounded Analysis
          </h2>
        </div>
        <button
          onClick={onClose}
          className="rounded-[4px] p-1 text-[#6B7280] hover:bg-[#15181E] hover:text-[#F4F5F7]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        <div className="flex items-start gap-2 rounded-[4px] border border-[#1E222B] bg-[#0A0C0F] p-3 text-[11px] text-[#9CA3AF]">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#14C58E]" />
          <span>
            Every transaction citation is validated against this case&apos;s local SQLite records.
            Uncorroborated signatures are stripped automatically.
          </span>
        </div>

        {/* Presets */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-[#6B7280]">Suggested queries</p>
          <div className="flex flex-col gap-1.5">
            {PRESET_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => {
                  setQuestion(q);
                  ask(q);
                }}
                disabled={loading}
                className="rounded-[4px] border border-[#1E222B] bg-[#0A0C0F] px-3 py-2 text-left text-xs text-[#D1D5DB] transition-colors hover:border-[#2B303C] hover:bg-[#15181E] hover:text-white"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {loading && (
          <div className="flex items-center gap-2 rounded-[4px] border border-[#7C5CFF]/30 bg-[#12101D] px-3 py-2.5 text-xs text-[#C4B5FD]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>Evaluating local evidence and validating signature citations...</span>
          </div>
        )}

        {error && (
          <div className="rounded-[4px] border border-[#E5484D]/30 bg-[#1B0E11] px-3 py-2.5 text-xs text-[#F87171]">
            {error}
          </div>
        )}

        {result && (
          <div className="space-y-3">
            {/* Observed */}
            <div className="rounded-[4px] border border-[#1E222B] border-l-2 border-l-[#14C58E] bg-[#0A0C0F] p-3.5">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#14C58E]">
                Observed
              </p>
              <ul className="space-y-1.5 text-xs leading-relaxed text-[#F4F5F7]">
                {result.observed.map((line, i) => (
                  <li key={i} className="break-words">
                    — {line}
                  </li>
                ))}
              </ul>
            </div>

            {/* Interpretation */}
            <div className="rounded-[4px] border border-[#1E222B] border-l-2 border-l-[#7C5CFF] bg-[#0A0C0F] p-3.5">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#C4B5FD]">
                Interpretation
              </p>
              <ul className="space-y-1.5 text-xs leading-relaxed text-[#D1D5DB]">
                {result.interpretation.map((line, i) => (
                  <li key={i} className="break-words">
                    — {line}
                  </li>
                ))}
              </ul>
            </div>

            {/* Limitations */}
            <div className="rounded-[4px] border border-[#1E222B] border-l-2 border-l-[#D99B26] bg-[#0A0C0F] p-3.5">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#F5C563]">
                Limitations
              </p>
              <ul className="space-y-1.5 text-xs leading-relaxed text-[#E5C07B]">
                {result.limitations.map((line, i) => (
                  <li key={i} className="break-words">
                    — {line}
                  </li>
                ))}
              </ul>
            </div>

            {/* Verified Cited Signatures */}
            {result.citedSignatures.length > 0 && (
              <div className="rounded-[4px] border border-[#1E222B] bg-[#0A0C0F] p-3">
                <p className="mb-2 text-[11px] font-medium text-[#9CA3AF]">
                  Verified Signatures ({result.citedSignatures.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {result.citedSignatures.map((sig) => (
                    <a
                      key={sig}
                      href={`https://solscan.io/tx/${sig}${cluster}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-[3px] border border-[#1E222B] bg-[#15181E] px-2 py-0.5 font-mono-code text-[10px] text-[#14C58E] hover:border-[#14C58E]/50"
                    >
                      <span>
                        {sig.slice(0, 8)}...{sig.slice(-6)}
                      </span>
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  ))}
                </div>
              </div>
            )}

            <p className="font-mono-code text-[10px] text-[#6B7280]">
              {result.providerUsed} · {new Date(result.generatedAt).toLocaleTimeString()}
            </p>
          </div>
        )}
      </div>

      {/* Input Footer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(question);
        }}
        className="border-t border-[#1E222B] p-3.5"
      >
        <div className="flex gap-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Query this case's evidence..."
            className="flex-1 rounded-[4px] border border-[#1E222B] bg-[#08090B] px-3 py-2 text-xs text-[#F4F5F7] placeholder-[#6B7280] focus:border-[#7C5CFF] focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !question.trim()}
            className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#14C58E] px-3.5 py-2 text-xs font-semibold text-[#061811] hover:bg-[#19D99E] disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
            Run
          </button>
        </div>
      </form>
    </div>
  );
}
