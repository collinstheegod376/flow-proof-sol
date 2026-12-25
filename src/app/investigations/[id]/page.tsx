"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  MarkerType,
  useNodesState,
  useEdgesState,
  type Node,
  type Edge,
} from "@xyflow/react";
import {
  Terminal,
  FileText,
  Clock,
  Camera,
  Expand,
  AlertTriangle,
  ExternalLink,
  CheckCircle2,
  Filter,
  Loader2,
  SlidersHorizontal,
} from "lucide-react";
import { WalletGraphNode, type WalletNodeData } from "@/components/WalletGraphNode";
import { AiAssistantDrawer } from "@/components/AiAssistantDrawer";
import {
  CopyButton,
  RelationshipBadge,
  StatusBadge,
  VerificationBadge,
} from "@/components/Badges";
import type {
  InvestigationRecord,
  RelationshipRecord,
  RelationshipType,
  TransactionRecord,
  TransferRecord,
  WalletRecord,
} from "@/lib/types";

interface WorkspaceBundle {
  investigation: InvestigationRecord;
  wallets: WalletRecord[];
  transactions: TransactionRecord[];
  transfers: TransferRecord[];
  relationships: RelationshipRecord[];
}

const EDGE_COLORS: Record<RelationshipType, string> = {
  direct_transfer: "#14C58E",
  token_transfer: "#7C5CFF",
  repeated_interaction: "#D99B26",
  shared_transaction: "#9CA3AF",
  program_interaction: "#4B5563",
  unverified_association: "#E5484D",
};

function shortAddr(addr: string): string {
  if (!addr || addr.length <= 12) return addr;
  return `${addr.slice(0, 5)}...${addr.slice(-4)}`;
}

function formatLamportsSol(lamports: string): string {
  try {
    const n = BigInt(lamports || "0");
    const whole = n / BigInt(1_000_000_000);
    const frac = (n % BigInt(1_000_000_000)).toString().padStart(9, "0").slice(0, 3);
    return `${whole.toString()}.${frac}`;
  } catch {
    return "0.000";
  }
}

const nodeTypes = { walletNode: WalletGraphNode };

export default function InvestigationWorkspacePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params?.id;

  const [bundle, setBundle] = useState<WorkspaceBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [relFilter, setRelFilter] = useState<string>("all");
  const [assetFilter, setAssetFilter] = useState<string>("all");
  const [timePercent, setTimePercent] = useState<number>(100);

  const [selectedWallet, setSelectedWallet] = useState<WalletRecord | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<RelationshipRecord | null>(null);

  const [expanding, setExpanding] = useState(false);
  const [savingSnapshot, setSavingSnapshot] = useState(false);
  const [creatingReport, setCreatingReport] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [aiOpen, setAiOpen] = useState(false);

  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const fetchWorkspace = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/investigations/${id}`);
      if (!res.ok) {
        setError("Investigation not found.");
        return;
      }
      const data = (await res.json()) as WorkspaceBundle;
      setBundle(data);
      if (data.wallets.length > 0) {
        setSelectedWallet((prev) => prev ?? data.wallets[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load workspace");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchWorkspace();
  }, [fetchWorkspace]);

  const timeBounds = useMemo(() => {
    const times = (bundle?.relationships ?? [])
      .map((r) => (r.lastSeenAt ? new Date(r.lastSeenAt).getTime() : 0))
      .filter((t) => t > 0)
      .sort((a, b) => a - b);
    if (times.length === 0) return { min: 0, max: 0, cutoff: Infinity };
    const min = times[0];
    const max = times[times.length - 1];
    const cutoff = min + ((max - min) * timePercent) / 100;
    return { min, max, cutoff };
  }, [bundle, timePercent]);

  const allAssets = useMemo(() => {
    const set = new Set<string>();
    for (const r of bundle?.relationships ?? []) {
      for (const a of r.assets) set.add(a);
    }
    return Array.from(set).sort();
  }, [bundle]);

  useEffect(() => {
    if (!bundle) return;

    const filteredRels = bundle.relationships.filter((r) => {
      if (relFilter !== "all" && r.relationshipType !== relFilter) return false;
      if (assetFilter !== "all" && !r.assets.includes(assetFilter)) return false;
      if (timePercent < 100 && r.lastSeenAt) {
        const ts = new Date(r.lastSeenAt).getTime();
        if (ts > timeBounds.cutoff) return false;
      }
      return true;
    });

    const seedAddr = bundle.investigation.seedInput;
    const adj = new Map<string, string[]>();
    for (const r of filteredRels) {
      const list = adj.get(r.sourceAddress) ?? [];
      list.push(r.targetAddress);
      adj.set(r.sourceAddress, list);
    }

    const depth = new Map<string, number>();
    depth.set(seedAddr, 0);
    const queue = [seedAddr];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      const d = depth.get(curr) ?? 0;
      for (const next of adj.get(curr) ?? []) {
        if (!depth.has(next)) {
          depth.set(next, Math.min(d + 1, 4));
          queue.push(next);
        }
      }
    }

    const columns = new Map<number, WalletRecord[]>();
    for (const w of bundle.wallets) {
      const col = depth.get(w.address) ?? (w.role === "seed" ? 0 : 1);
      const list = columns.get(col) ?? [];
      list.push(w);
      columns.set(col, list);
    }

    const nextNodes: Node[] = [];
    for (const [col, list] of columns.entries()) {
      list.forEach((w, idx) => {
        const yOffset = (idx - (list.length - 1) / 2) * 135 + 260;
        const nodeData: WalletNodeData = {
          address: w.address,
          shortAddress: shortAddr(w.address),
          label: w.label,
          role: w.role ?? "counterparty",
          solDisplay: formatLamportsSol(w.solBalanceLamports),
          txCount: w.txCount,
        };
        nextNodes.push({
          id: w.address,
          type: "walletNode",
          position: { x: col * 310 + 60, y: Math.max(40, yOffset) },
          data: nodeData,
        });
      });
    }

    const nextEdges: Edge[] = filteredRels.map((r) => {
      const color = EDGE_COLORS[r.relationshipType] ?? "#14C58E";
      const labelText = `${r.txCount} tx · ${r.assets.slice(0, 2).join(", ")}`;
      return {
        id: r.id,
        source: r.sourceAddress,
        target: r.targetAddress,
        type: "smoothstep",
        animated: r.relationshipType === "repeated_interaction",
        label: labelText,
        labelStyle: { fill: "#D1D5DB", fontSize: 10, fontWeight: 500 },
        labelBgStyle: { fill: "#0E1014", fillOpacity: 0.92, rx: 3, ry: 3 },
        labelBgPadding: [6, 3] as [number, number],
        style: { stroke: color, strokeWidth: r.txCount > 1 ? 2.2 : 1.5 },
        markerEnd: { type: MarkerType.ArrowClosed, color },
        data: { relationship: r },
      };
    });

    setNodes(nextNodes);
    setEdges(nextEdges);
  }, [bundle, relFilter, assetFilter, timePercent, timeBounds.cutoff, setNodes, setEdges]);

  const handleExpandWallet = async (address: string) => {
    if (!id) return;
    setExpanding(true);
    try {
      const res = await fetch(`/api/investigations/${id}/expand`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ walletAddress: address, txLimit: 15 }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.error || "Could not expand wallet.");
        return;
      }
      showToast(
        `Expanded ${shortAddr(address)}: ${json.txRetrieved} txs, ${json.transfersExtracted} transfers.`
      );
      await fetchWorkspace();
    } finally {
      setExpanding(false);
    }
  };

  const handleSaveSnapshot = async () => {
    if (!bundle) return;
    setSavingSnapshot(true);
    try {
      const snapshotPayload = {
        capturedAt: new Date().toISOString(),
        nodeCount: nodes.length,
        edgeCount: edges.length,
        filters: { relFilter, assetFilter, timePercent },
        wallets: bundle.wallets.map((w) => ({
          address: w.address,
          role: w.role,
          label: w.label,
        })),
        edges: bundle.relationships.map((r) => ({
          source: r.sourceAddress,
          target: r.targetAddress,
          type: r.relationshipType,
          txCount: r.txCount,
        })),
      };
      const res = await fetch("/api/evidence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          investigationId: bundle.investigation.id,
          evidenceType: "graph_snapshot",
          title: `Graph Snapshot (${nodes.length} wallets, ${edges.length} edges)`,
          content: JSON.stringify(snapshotPayload, null, 2),
          verificationStatus: "provider_parsed",
        }),
      });
      if (res.ok) {
        showToast("Graph snapshot archived to Evidence Library.");
      }
    } finally {
      setSavingSnapshot(false);
    }
  };

  const handleCreateReport = async () => {
    if (!bundle) return;
    setCreatingReport(true);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ investigationId: bundle.investigation.id }),
      });
      const json = await res.json();
      if (res.ok && json.report?.id) {
        router.push(`/reports/${json.report.id}`);
      }
    } finally {
      setCreatingReport(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-[calc(100vh-3rem)] items-center justify-center text-xs text-[#6B7280]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#14C58E]" />
        Loading graph workspace...
      </div>
    );
  }

  if (error || !bundle) {
    return (
      <div className="mx-auto max-w-lg px-6 py-16 text-center">
        <p className="text-sm font-medium text-[#F4F5F7]">{error || "Case not found"}</p>
        <Link
          href="/"
          className="mt-4 inline-block rounded-[4px] bg-[#14C58E] px-4 py-2 text-xs font-semibold text-[#061811]"
        >
          Return to Case Explorer
        </Link>
      </div>
    );
  }

  const inv = bundle.investigation;
  const cluster = inv.network === "devnet" ? "?cluster=devnet" : "";

  const selectedWalletTransfers = selectedWallet
    ? bundle.transfers.filter(
        (t) =>
          t.sourceAddress === selectedWallet.address ||
          t.destinationAddress === selectedWallet.address
      )
    : [];

  return (
    <div className="flex h-[calc(100vh-3rem)] flex-col">
      {/* Workspace Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E222B] bg-[#0E1014] px-4 py-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="truncate text-[13px] font-semibold text-[#F4F5F7]">{inv.title}</h1>
            <StatusBadge status={inv.status} />
            <span className="font-mono-code text-[10px] text-[#6B7280]">{inv.network}</span>
          </div>
          <p className="mt-0.5 font-mono-code text-[11px] text-[#6B7280]">
            {bundle.wallets.length} wallets · {bundle.transactions.length} txs ·{" "}
            {bundle.relationships.length} edges
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Link
            href={`/timeline?investigationId=${inv.id}`}
            className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#1E222B] bg-[#0A0C0F] px-2.5 py-1.5 text-xs text-[#D1D5DB] hover:border-[#2B303C] hover:text-white"
          >
            <Clock className="h-3.5 w-3.5 text-[#6B7280]" />
            Timeline
          </Link>
          <button
            onClick={handleSaveSnapshot}
            disabled={savingSnapshot}
            className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#1E222B] bg-[#0A0C0F] px-2.5 py-1.5 text-xs text-[#D1D5DB] hover:border-[#2B303C] hover:text-white"
          >
            <Camera className="h-3.5 w-3.5 text-[#6B7280]" />
            {savingSnapshot ? "Saving..." : "Snapshot"}
          </button>
          <button
            onClick={() => setAiOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#7C5CFF]/40 bg-[#141122] px-2.5 py-1.5 text-xs font-medium text-[#C4B5FD] hover:bg-[#1C1730]"
          >
            <Terminal className="h-3.5 w-3.5" />
            Analyze
          </button>
          <button
            onClick={handleCreateReport}
            disabled={creatingReport}
            className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#14C58E] px-3 py-1.5 text-xs font-semibold text-[#061811] hover:bg-[#19D99E]"
          >
            <FileText className="h-3.5 w-3.5" />
            {creatingReport ? "Building..." : "Build Report"}
          </button>
        </div>
      </div>

      {/* Partial Data Warning */}
      {inv.incompleteReason && (
        <div className="flex items-center gap-2 border-b border-[#1E222B] bg-[#14110B] px-4 py-1.5 text-xs text-[#E5C07B]">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#D99B26]" />
          <span className="truncate">{inv.incompleteReason}</span>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E222B] bg-[#0A0C0F] px-4 py-1.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Filter className="h-3.5 w-3.5 text-[#6B7280]" />
          <select
            value={relFilter}
            onChange={(e) => setRelFilter(e.target.value)}
            className="rounded-[4px] border border-[#1E222B] bg-[#0E1014] px-2 py-1 text-xs text-[#D1D5DB] focus:border-[#7C5CFF] focus:outline-none"
          >
            <option value="all">All relationships</option>
            <option value="direct_transfer">Direct SOL</option>
            <option value="token_transfer">SPL Token</option>
            <option value="repeated_interaction">Repeated</option>
            <option value="shared_transaction">Shared Tx</option>
            <option value="program_interaction">Program</option>
            <option value="unverified_association">Unverified</option>
          </select>

          <select
            value={assetFilter}
            onChange={(e) => setAssetFilter(e.target.value)}
            className="rounded-[4px] border border-[#1E222B] bg-[#0E1014] px-2 py-1 text-xs text-[#D1D5DB] focus:border-[#7C5CFF] focus:outline-none"
          >
            <option value="all">All assets</option>
            {allAssets.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#6B7280]" />
          <span className="text-[11px] text-[#6B7280]">Window</span>
          <input
            type="range"
            min={10}
            max={100}
            value={timePercent}
            onChange={(e) => setTimePercent(Number(e.target.value))}
            className="h-1 w-28 accent-[#14C58E]"
          />
          <span className="font-mono-code text-[11px] text-[#D1D5DB]">{timePercent}%</span>
        </div>
      </div>

      {/* Main Split: Graph Canvas + Docked Right Inspector */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="relative min-h-[380px] flex-1 bg-[#07080A]">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeClick={(_e, node) => {
              const found = bundle.wallets.find((w) => w.address === node.id) ?? null;
              setSelectedWallet(found);
              setSelectedEdge(null);
            }}
            onEdgeClick={(_e, edge) => {
              const rel = (edge.data as { relationship?: RelationshipRecord })?.relationship;
              if (rel) {
                setSelectedEdge(rel);
                setSelectedWallet(null);
              }
            }}
            fitView
            fitViewOptions={{ padding: 0.25 }}
          >
            <Background color="#1A1D24" gap={24} size={1} />
            <Controls />
            <MiniMap
              nodeColor={(n) =>
                (n.data as WalletNodeData)?.role === "seed" ? "#14C58E" : "#374151"
              }
              maskColor="rgba(8, 9, 11, 0.78)"
            />
          </ReactFlow>

          {/* Compact Legend */}
          <div className="pointer-events-none absolute bottom-3 left-14 hidden flex-wrap gap-3 rounded-[4px] border border-[#1E222B] bg-[#0E1014]/90 px-2.5 py-1 text-[10px] text-[#9CA3AF] backdrop-blur sm:flex">
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[#14C58E]" /> Direct SOL
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[#7C5CFF]" /> SPL Token
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[#D99B26]" /> Repeated
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[#4B5563]" /> Program
            </span>
          </div>

          {toast && (
            <div className="absolute right-4 top-4 flex items-center gap-2 rounded-[4px] border border-[#14C58E]/40 bg-[#0E1014] px-3 py-2 text-xs text-[#14C58E]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{toast}</span>
            </div>
          )}
        </div>

        {/* Right Docked Evidence Inspector */}
        <aside className="w-full shrink-0 overflow-y-auto border-t border-[#1E222B] bg-[#0E1014] p-4 lg:w-[360px] lg:border-l lg:border-t-0">
          {selectedEdge ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[#1E222B] pb-2.5">
                <h2 className="text-xs font-semibold text-[#F4F5F7]">Connection Evidence</h2>
                <RelationshipBadge type={selectedEdge.relationshipType} />
              </div>

              <div className="space-y-2 rounded-[4px] border border-[#1E222B] bg-[#0A0C0F] p-3 text-xs">
                <div>
                  <span className="text-[10px] text-[#6B7280]">Source</span>
                  <div className="flex items-center justify-between">
                    <Link
                      href={`/wallets/${selectedEdge.sourceAddress}`}
                      className="font-mono-code text-[#F4F5F7] hover:text-[#14C58E]"
                    >
                      {shortAddr(selectedEdge.sourceAddress)}
                    </Link>
                    <CopyButton text={selectedEdge.sourceAddress} />
                  </div>
                </div>
                <div>
                  <span className="text-[10px] text-[#6B7280]">Target</span>
                  <div className="flex items-center justify-between">
                    <Link
                      href={`/wallets/${selectedEdge.targetAddress}`}
                      className="font-mono-code text-[#F4F5F7] hover:text-[#14C58E]"
                    >
                      {shortAddr(selectedEdge.targetAddress)}
                    </Link>
                    <CopyButton text={selectedEdge.targetAddress} />
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-[#1E222B] pt-2">
                  <span className="text-[#6B7280]">Observed txs</span>
                  <span className="font-mono-code text-[#F4F5F7]">{selectedEdge.txCount}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#6B7280]">Assets</span>
                  <span className="text-[#F4F5F7]">{selectedEdge.assets.join(", ")}</span>
                </div>
              </div>

              <div>
                <h3 className="mb-2 text-xs font-medium text-[#9CA3AF]">
                  Supporting Signatures ({selectedEdge.evidenceSignatures.length})
                </h3>
                <div className="space-y-1.5">
                  {selectedEdge.evidenceSignatures.map((sig) => (
                    <div
                      key={sig}
                      className="flex items-center justify-between rounded-[4px] border border-[#1E222B] bg-[#0A0C0F] px-2.5 py-1.5 text-xs"
                    >
                      <span className="font-mono-code text-[11px] text-[#D1D5DB]">
                        {sig.slice(0, 10)}...{sig.slice(-6)}
                      </span>
                      <div className="flex items-center gap-1">
                        <CopyButton text={sig} />
                        <a
                          href={`https://solscan.io/tx/${sig}${cluster}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#9CA3AF] hover:text-[#14C58E]"
                          title="Open on Solscan"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : selectedWallet ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[#1E222B] pb-2.5">
                <h2 className="text-xs font-semibold text-[#F4F5F7]">Wallet Inspector</h2>
                <span className="font-mono-code text-[10px] uppercase text-[#14C58E]">
                  {selectedWallet.role || "wallet"}
                </span>
              </div>

              <div className="space-y-2.5 rounded-[4px] border border-[#1E222B] bg-[#0A0C0F] p-3">
                <div>
                  <p className="text-xs font-semibold text-[#F4F5F7]">
                    {selectedWallet.label || shortAddr(selectedWallet.address)}
                  </p>
                  {selectedWallet.labelSource && (
                    <p className="text-[11px] text-[#6B7280]">
                      Source: {selectedWallet.labelSource}
                    </p>
                  )}
                </div>
                <div className="flex items-center justify-between rounded-[3px] border border-[#1E222B] bg-[#0E1014] px-2 py-1">
                  <span className="truncate font-mono-code text-[10px] text-[#D1D5DB]">
                    {selectedWallet.address}
                  </span>
                  <CopyButton text={selectedWallet.address} />
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                  <div className="rounded-[3px] border border-[#1E222B] bg-[#0E1014] p-2">
                    <span className="text-[10px] text-[#6B7280]">Current SOL</span>
                    <p className="mt-0.5 font-mono-code font-semibold text-[#F4F5F7]">
                      {formatLamportsSol(selectedWallet.solBalanceLamports)}
                    </p>
                  </div>
                  <div className="rounded-[3px] border border-[#1E222B] bg-[#0E1014] p-2">
                    <span className="text-[10px] text-[#6B7280]">Observed Txs</span>
                    <p className="mt-0.5 font-mono-code font-semibold text-[#F4F5F7]">
                      {selectedWallet.txCount}
                    </p>
                  </div>
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    onClick={() => handleExpandWallet(selectedWallet.address)}
                    disabled={expanding}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-[4px] bg-[#14C58E] px-3 py-1.5 text-xs font-semibold text-[#061811] hover:bg-[#19D99E] disabled:opacity-40"
                  >
                    {expanding ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Expand className="h-3.5 w-3.5" />
                    )}
                    Expand hops
                  </button>
                  <Link
                    href={`/wallets/${selectedWallet.address}`}
                    className="flex items-center justify-center rounded-[4px] border border-[#1E222B] bg-[#0E1014] px-3 py-1.5 text-xs text-[#D1D5DB] hover:border-[#2B303C] hover:text-white"
                  >
                    Profile
                  </Link>
                </div>
              </div>

              <div>
                <h3 className="mb-2 text-xs font-medium text-[#9CA3AF]">
                  Observed Transfers ({selectedWalletTransfers.length})
                </h3>
                <div className="space-y-1.5">
                  {selectedWalletTransfers.slice(0, 15).map((tr) => {
                    const outbound = tr.sourceAddress === selectedWallet.address;
                    return (
                      <div
                        key={tr.id}
                        className="rounded-[4px] border border-[#1E222B] bg-[#0A0C0F] p-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`font-mono-code text-[11px] font-medium ${
                              outbound ? "text-[#F87171]" : "text-[#14C58E]"
                            }`}
                          >
                            {outbound ? "OUT" : "IN"} · {tr.amountDisplay} {tr.assetSymbol}
                          </span>
                          {tr.verificationStatus && (
                            <VerificationBadge status={tr.verificationStatus} />
                          )}
                        </div>
                        <p className="mt-1 font-mono-code text-[10px] text-[#6B7280]">
                          {outbound ? "To: " : "From: "}
                          {shortAddr(outbound ? tr.destinationAddress : tr.sourceAddress)}
                        </p>
                        <div className="mt-1.5 flex items-center justify-between text-[10px] text-[#6B7280]">
                          <span>
                            {tr.blockTime
                              ? new Date(tr.blockTime).toISOString().slice(0, 16).replace("T", " ")
                              : `Slot ${tr.slot}`}
                          </span>
                          <a
                            href={`https://solscan.io/tx/${tr.signature}${cluster}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[#9CA3AF] hover:text-[#14C58E]"
                          >
                            Solscan
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        </div>
                      </div>
                    );
                  })}
                  {selectedWalletTransfers.length === 0 && (
                    <p className="text-xs text-[#6B7280]">
                      No direct transfers parsed for this node in the current window.
                    </p>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#6B7280]">
              Select any wallet node or connection edge to inspect its on-chain evidence.
            </p>
          )}
        </aside>
      </div>

      <AiAssistantDrawer
        investigationId={inv.id}
        network={inv.network}
        open={aiOpen}
        onClose={() => setAiOpen(false)}
      />
    </div>
  );
}
