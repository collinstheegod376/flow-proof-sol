"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, ExternalLink, Trash2, ShieldCheck } from "lucide-react";
import type { InvestigationRecord, ReportRecord } from "@/lib/types";

export default function ReportsIndexPage() {
  const router = useRouter();
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [investigations, setInvestigations] = useState<InvestigationRecord[]>([]);
  const [selectedInv, setSelectedInv] = useState("");
  const [creating, setCreating] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [rRes, iRes] = await Promise.all([
        fetch("/api/reports"),
        fetch("/api/investigations"),
      ]);
      if (rRes.ok) {
        const rd = await rRes.json();
        setReports(rd.reports ?? []);
      }
      if (iRes.ok) {
        const id = await iRes.json();
        const list = (id.investigations ?? []) as InvestigationRecord[];
        setInvestigations(list);
        if (list.length > 0 && !selectedInv) setSelectedInv(list[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreate = async () => {
    if (!selectedInv) return;
    setCreating(true);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ investigationId: selectedInv }),
      });
      const json = await res.json();
      if (res.ok && json.report?.id) {
        router.push(`/reports/${json.report.id}`);
      }
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this report from local storage?")) return;
    await fetch(`/api/reports/${id}`, { method: "DELETE" });
    loadAll();
  };

  return (
    <div className="flex min-h-[calc(100vh-3rem)] flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E222B] bg-[#0E1014] px-5 py-3">
        <div>
          <h1 className="text-[13px] font-semibold text-[#F4F5F7]">Report Studio</h1>
          <p className="text-[11px] text-[#6B7280]">
            Evidence-backed investigative memorandums saved locally to{" "}
            <span className="font-mono-code">./data/reports/</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedInv}
            onChange={(e) => setSelectedInv(e.target.value)}
            className="rounded-[4px] border border-[#1E222B] bg-[#08090B] px-2.5 py-1.5 text-xs text-[#F4F5F7] focus:border-[#7C5CFF] focus:outline-none"
          >
            <option value="">Select case...</option>
            {investigations.map((inv) => (
              <option key={inv.id} value={inv.id}>
                {inv.title}
              </option>
            ))}
          </select>
          <button
            onClick={handleCreate}
            disabled={creating || !selectedInv}
            className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#14C58E] px-3 py-1.5 text-xs font-semibold text-[#061811] hover:bg-[#19D99E] disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" />
            {creating ? "Building..." : "Build report"}
          </button>
        </div>
      </div>

      {loading ? (
        <p className="p-6 text-xs text-[#6B7280]">Loading reports...</p>
      ) : reports.length === 0 ? (
        <div className="px-6 py-16">
          <p className="text-sm font-medium text-[#F4F5F7]">No reports generated yet</p>
          <p className="mt-1 text-xs text-[#6B7280]">
            Select an investigation above to assemble an evidence-backed report.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#1E222B] bg-[#0B0D10] text-[11px] font-medium text-[#6B7280]">
                <th className="px-5 py-2 font-medium">Report ID</th>
                <th className="px-3 py-2 font-medium">Title</th>
                <th className="px-3 py-2 font-medium">Template</th>
                <th className="px-3 py-2 font-medium">Analyst</th>
                <th className="px-3 py-2 font-medium">Updated</th>
                <th className="px-5 py-2 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E222B]">
              {reports.map((r) => (
                <tr key={r.id} className="transition-colors hover:bg-[#12151B]">
                  <td className="px-5 py-2.5 font-mono-code text-[11px] text-[#7C5CFF]">
                    {r.reportCode}
                  </td>
                  <td className="px-3 py-2.5 font-medium text-[#F4F5F7]">
                    <Link href={`/reports/${r.id}`} className="hover:text-[#14C58E]">
                      {r.title}
                    </Link>
                  </td>
                  <td className="px-3 py-2.5 text-[#9CA3AF]">{r.templateType}</td>
                  <td className="px-3 py-2.5 text-[#9CA3AF]">
                    {r.analystName || "Investigator"}
                  </td>
                  <td className="px-3 py-2.5 font-mono-code text-[11px] text-[#6B7280]">
                    {new Date(r.updatedAt).toISOString().slice(0, 10)}
                  </td>
                  <td className="px-5 py-2.5 text-right">
                    <div className="inline-flex items-center gap-3">
                      <Link
                        href={`/verify/${r.reportCode}`}
                        className="inline-flex items-center gap-1 text-[11px] text-[#14C58E] hover:underline"
                      >
                        <ShieldCheck className="h-3 w-3" />
                        Verify
                      </Link>
                      <a
                        href={`/api/reports/${r.id}?format=html`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-[#9CA3AF] hover:text-white"
                      >
                        HTML
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      <Link
                        href={`/reports/${r.id}`}
                        className="text-[11px] font-medium text-[#F4F5F7] hover:text-[#14C58E]"
                      >
                        Edit
                      </Link>
                      <button
                        onClick={() => handleDelete(r.id)}
                        className="text-[#6B7280] hover:text-[#E5484D]"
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
    </div>
  );
}
