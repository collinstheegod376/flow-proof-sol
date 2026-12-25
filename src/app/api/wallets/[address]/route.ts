import { NextRequest, NextResponse } from "next/server";
import {
  getWalletByAddress,
  listWalletTransfers,
  upsertWallet,
} from "@/lib/db/repositories";
import { getRpcWalletBalances, resolveRpcEndpoint } from "@/lib/blockchain/solana-rpc";
import { getKnownProgramLabel } from "@/lib/blockchain/solana-utils";
import { readSettings } from "@/lib/db/settings";
import type { SolanaNetwork } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ address: string }> }
) {
  try {
    const { address } = await context.params;
    const { searchParams } = new URL(request.url);
    const refresh = searchParams.get("refresh") === "1";
    const network = (searchParams.get("network") as SolanaNetwork) || "mainnet-beta";

    let wallet = getWalletByAddress(address);

    if (refresh || !wallet) {
      const settings = readSettings();
      const rpcEndpoint = resolveRpcEndpoint(network, settings.solanaRpcUrl);
      try {
        const balances = await getRpcWalletBalances(rpcEndpoint, address);
        const known = getKnownProgramLabel(address);
        wallet = upsertWallet({
          address,
          network,
          label: wallet?.label ?? known?.label ?? null,
          labelSource: wallet?.labelSource ?? known?.source ?? null,
          solBalanceLamports: balances.solBalanceLamports,
          tokenBalances: balances.tokenBalances,
        });
      } catch {
        if (!wallet) {
          const known = getKnownProgramLabel(address);
          wallet = upsertWallet({
            address,
            network,
            label: known?.label ?? null,
            labelSource: known?.source ?? null,
          });
        }
      }
    }

    const transfers = listWalletTransfers(address, 250);

    // Build Day-of-Week, Hour-of-Day (UTC), Activity-Over-Time, and Counterparties
    const dayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const byDay = dayLabels.map((day) => ({ day, count: 0 }));
    const byHour = Array.from({ length: 24 }, (_, h) => ({
      hour: String(h).padStart(2, "0"),
      count: 0,
    }));
    const byDateMap = new Map<string, number>();
    const counterparties = new Map<
      string,
      { address: string; inbound: number; outbound: number; assets: Set<string>; lastSeen: string | null }
    >();

    for (const tr of transfers) {
      if (tr.blockTime) {
        const d = new Date(tr.blockTime);
        if (!Number.isNaN(d.getTime())) {
          byDay[d.getUTCDay()].count += 1;
          byHour[d.getUTCHours()].count += 1;
          const dateKey = d.toISOString().slice(0, 10);
          byDateMap.set(dateKey, (byDateMap.get(dateKey) ?? 0) + 1);
        }
      }

      const isOutbound = tr.sourceAddress === address;
      const other = isOutbound ? tr.destinationAddress : tr.sourceAddress;
      if (other && other !== address) {
        const cp = counterparties.get(other) ?? {
          address: other,
          inbound: 0,
          outbound: 0,
          assets: new Set<string>(),
          lastSeen: tr.blockTime,
        };
        if (isOutbound) cp.outbound += 1;
        else cp.inbound += 1;
        cp.assets.add(tr.assetSymbol);
        if (tr.blockTime && (!cp.lastSeen || tr.blockTime > cp.lastSeen)) {
          cp.lastSeen = tr.blockTime;
        }
        counterparties.set(other, cp);
      }
    }

    const activityOverTime = Array.from(byDateMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, count]) => ({ date, count }));

    const connectedWallets = Array.from(counterparties.values())
      .sort((a, b) => b.inbound + b.outbound - (a.inbound + a.outbound))
      .map((c) => ({
        address: c.address,
        inbound: c.inbound,
        outbound: c.outbound,
        total: c.inbound + c.outbound,
        assets: Array.from(c.assets),
        lastSeen: c.lastSeen,
      }));

    return NextResponse.json({
      wallet,
      transfers,
      charts: {
        byDay,
        byHour,
        activityOverTime,
      },
      connectedWallets,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load wallet profile" },
      { status: 500 }
    );
  }
}
