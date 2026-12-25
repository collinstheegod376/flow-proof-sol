import React from "react";

export function FlowProofLogo({
  size = 24,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="FlowProof"
    >
      {/* Top platinum slanted Solana bar (right-leaning) */}
      <polygon points="16,14 51,14 43,23 8,23" fill="#F4F5F7" />
      {/* Middle platinum slanted Solana bar (left-leaning) */}
      <polygon points="8,28 43,28 35,37 16,37" fill="#F4F5F7" />
      {/* Bottom Solana-violet bar flowing right into a 45-degree proof notch */}
      <polygon
        points="16,42 36,42 46,32 51,37 39,50 8,50"
        fill="#7C5CFF"
      />
      {/* Mint-emerald verification dot */}
      <circle cx="51" cy="28" r="4.2" fill="#14C58E" />
    </svg>
  );
}
