"use client";

import React from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";

export interface WalletNodeData {
  address: string;
  shortAddress: string;
  label: string | null;
  role: string;
  solDisplay: string;
  txCount: number;
  selected?: boolean;
  [key: string]: unknown;
}

export function WalletGraphNode({ data, selected }: NodeProps) {
  const d = data as WalletNodeData;
  const isSeed = d.role === "seed";
  const isProgram = d.role === "program";
  const isIntermediary = d.role === "intermediary";

  const topAccent = isSeed
    ? "border-t-[#14C58E]"
    : isIntermediary
    ? "border-t-[#7C5CFF]"
    : isProgram
    ? "border-t-[#6B7280]"
    : "border-t-[#2B303C]";

  const borderCls = selected
    ? "border-[#14C58E] bg-[#14171D]"
    : "border-[#1E222B] bg-[#0E1014] hover:border-[#2B303C]";

  return (
    <div
      className={`min-w-[200px] max-w-[230px] rounded-[4px] border border-t-2 px-3 py-2.5 transition-colors ${borderCls} ${topAccent}`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2 !w-2 !rounded-none !border-[#08090B] !bg-[#14C58E]"
      />

      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-xs font-medium text-[#F4F5F7]">
          {d.label || d.shortAddress}
        </span>
        <span
          className={`shrink-0 font-mono-code text-[9px] uppercase tracking-wider ${
            isSeed
              ? "text-[#14C58E]"
              : isIntermediary
              ? "text-[#C4B5FD]"
              : "text-[#6B7280]"
          }`}
        >
          {d.role}
        </span>
      </div>

      <p className="mt-0.5 font-mono-code text-[10px] text-[#6B7280]">{d.shortAddress}</p>

      <div className="mt-2 flex items-center justify-between border-t border-[#1E222B] pt-1.5 text-[10px]">
        <span className="font-mono-code text-[#D1D5DB]">{d.solDisplay} SOL</span>
        <span className="font-mono-code text-[#6B7280]">{d.txCount} txs</span>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="!h-2 !w-2 !rounded-none !border-[#08090B] !bg-[#7C5CFF]"
      />
    </div>
  );
}
