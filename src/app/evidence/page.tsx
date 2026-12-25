"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Search, Trash2, ExternalLink } from "lucide-react";
import { CopyButton, VerificationBadge } from "@/components/Badges";
import type { EvidenceItemRecord, InvestigationRecord } from "@/lib/types";

export default function EvidenceLibraryPage() {
  const [items, setItems] = useState<EvidenceItemRecord[]>([]);
  const [investigations, setInvestigations] = useState<InvestigationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState("all");
  const [invFilter, setInvFilter] = useState("");
  const [search, setSearch] = useState("");

  const [showAdd, setShowAdd] = useState(false);
  const [noteInvId, setNoteInvId] = useState("");
  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [noteWallet, setNoteWallet] = useState("");
  const [saving, setSaving] = useState(false);

  const loadEvidence = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (typeFilter !== "all") qs.set("type", typeFilter);
      if (invFilter) qs.set("investigationId", invFilter);
      if (search.trim()) qs.set("search", search.trim());
      const res = await fetch(`/api/evidence?${qs.toString()}`);
      if (res.ok) {
        const d = await res.json();
        setItems(d.items ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [typeFilter, invFilter, search]);

  useEffect(() => {
    fetch("/api/investigations")
      .then((r) => (r.ok ? r.json() : { investigations: [] }))
      .then((d) => {
        const list = (d.investigations ?? []) as InvestigationRecord[];
        setInvestigations(list);
        if (list.length > 0 && !noteInvId) setNoteInvId(list[0].id);
      });
  }, [noteInvId]);

  useEffect(() => {
    loadEvidence();
  }, [loadEvidence]);

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteInvId || !noteTitle.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/evidence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          investigationId: noteInvId,
          evidenceType: "note",
          title: noteTitle.trim(),
          content: noteContent.trim(),
          walletAddress: noteWallet.trim() || null,
          verificationStatus: "provider_parsed",
        }),
      });
      if (res.ok) {
        setNoteTitle("");
        setNoteContent("");
        setNoteWallet("");
        setShowAdd(false);
        loadEvidence();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Remove this evidence record from local storage?")) return;
    await fetch(`/api/evidence?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    loadEvidence();
  };

  return (
    <div className="flex min-h-[calc(100vh-3rem)] flex-col">
      {/* Header & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E222B] bg-[#0E1014] px-5 py-3">
        <div>
          <h1 className="text-[13px] font-semibold text-[#F4F5F7]">Evidence Library</h1>
          <p className="text-[11px] text-[#6B7280]">
            Archived transaction records, investigator annotations, and saved graph snapshots.
          </p>
        </div>

        <button
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#14C58E] px-3 py-1.5 text-xs font-semibold text-[#061811] hover:bg-[#19D99E]"
        >
          <Plus className="h-3.5 w-3.5" />
          Add note
        </button>
      </div>

      {/* Add Note Drawer */}
      {showAdd && (
        <form
          onSubmit={handleAddNote}
          className="space-y-3 border-b border-[#1E222B] bg-[#0B0D10] px-5 py-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select
              value={noteInvId}
              onChange={(e) => setNoteInvId(e.target.value)}
              className="rounded-[4px] border border-[#1E222B] bg-[#08090B] px-3 py-1.5 text-xs text-[#F4F5F7] focus:border-[#7C5CFF] focus:outline-none"
              required
            >
              <option value="">Select investigation...</option>
              {investigations.map((inv) => (
                <option key={inv.id} value={inv.id}>
                  {inv.title}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
              placeholder="Annotation title..."
              className="rounded-[4px] border border-[#1E222B] bg-[#08090B] px-3 py-1.5 text-xs text-[#F4F5F7] placeholder-[#6B7280] focus:border-[#7C5CFF] focus:outline-none"
              required
            />
            <input
              type="text"
              value={noteWallet}
              onChange={(e) => setNoteWallet(e.target.value)}
              placeholder="Related wallet address (optional)"
              className="rounded-[4px] border border-[#1E222B] bg-[#08090B] px-3 py-1.5 font-mono-code text-xs text-[#F4F5F7] placeholder-[#6B7280] focus:border-[#7C5CFF] focus:outline-none"
            />
          </div>
          <textarea
            rows={2}
            value={noteContent}
            onChange={(e) => setNoteContent(e.target.value)}
            placeholder="Record factual observations and references..."
            className="w-full rounded-[4px] border border-[#1E222B] bg-[#08090B] px-3 py-2 text-xs text-[#F4F5F7] placeholder-[#6B7280] focus:border-[#7C5CFF] focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="rounded-[4px] border border-[#1E222B] px-3 py-1 text-xs text-[#9CA3AF]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-[4px] bg-[#14C58E] px-4 py-1 text-xs font-semibold text-[#061811]"
            >
              {saving ? "Saving..." : "Save note"}
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#1E222B] bg-[#0A0C0F] px-5 py-2">
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search signatures, notes, or addresses..."
            className="w-full rounded-[4px] border border-[#1E222B] bg-[#08090B] py-1.5 pl-8 pr-3 text-xs text-[#F4F5F7] placeholder-[#6B7280] focus:border-[#7C5CFF] focus:outline-none"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded-[4px] border border-[#1E222B] bg-[#08090B] px-2.5 py-1.5 text-xs text-[#D1D5DB] focus:border-[#7C5CFF] focus:outline-none"
        >
          <option value="all">All types</option>
          <option value="transaction">Transactions</option>
          <option value="note">Notes</option>
          <option value="graph_snapshot">Graph snapshots</option>
          <option value="wallet">Wallets</option>
        </select>
        <select
          value={invFilter}
          onChange={(e) => setInvFilter(e.target.value)}
          className="rounded-[4px] border border-[#1E222B] bg-[#08090B] px-2.5 py-1.5 text-xs text-[#D1D5DB] focus:border-[#7C5CFF] focus:outline-none"
        >
          <option value="">All cases</option>
          {investigations.map((inv) => (
            <option key={inv.id} value={inv.id}>
              {inv.title}
            </option>
          ))}
        </select>
      </div>

      {/* Evidence Ledger */}
      {loading ? (
        <p className="p-6 text-xs text-[#6B7280]">Loading evidence records...</p>
      ) : items.length === 0 ? (
        <div className="px-6 py-16">
          <p className="text-sm font-medium text-[#F4F5F7]">Evidence library is empty</p>
          <p className="mt-1 text-xs text-[#6B7280]">
            Transactions, saved graph snapshots, and notes from investigations appear here.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#1E222B]">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-col gap-2 px-5 py-3.5 transition-colors hover:bg-[#12151B]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="rounded-[3px] border border-[#1E222B] bg-[#0A0C0F] px-1.5 py-0.5 font-mono-code text-[10px] uppercase text-[#9CA3AF]">
                    {item.evidenceType.replace("_", " ")}
                  </span>
                  <h3 className="text-xs font-semibold text-[#F4F5F7]">{item.title}</h3>
                </div>
                <div className="flex items-center gap-3">
                  <VerificationBadge status={item.verificationStatus} />
                  <span className="font-mono-code text-[10px] text-[#6B7280]">
                    {new Date(item.collectedAt).toISOString().slice(0, 16).replace("T", " ")}
                  </span>
                  {item.sourceUrl && (
                    <a
                      href={item.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-[#9CA3AF] hover:text-[#14C58E]"
                    >
                      Source
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  <button
                    onClick={() => handleDelete(item.id)}
                    className="text-[#6B7280] hover:text-[#E5484D]"
                    title="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {item.evidenceType === "graph_snapshot" ? (
                <pre className="max-h-32 overflow-auto rounded-[4px] border border-[#1E222B] bg-[#08090B] p-2.5 font-mono-code text-[10px] text-[#9CA3AF]">
                  {item.content}
                </pre>
              ) : (
                <p className="text-xs leading-relaxed text-[#9CA3AF]">{item.content}</p>
              )}

              {item.signature && (
                <div className="flex items-center gap-1 font-mono-code text-[11px] text-[#6B7280]">
                  <span>
                    {item.signature.slice(0, 12)}...{item.signature.slice(-8)}
                  </span>
                  <CopyButton text={item.signature} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
