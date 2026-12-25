export type SolanaNetwork = "mainnet-beta" | "devnet";

export type InvestigationStatus =
  | "draft"
  | "running"
  | "completed"
  | "partial"
  | "failed";

export type SeedType = "wallet" | "signature";

export type WalletRole = "seed" | "counterparty" | "intermediary" | "program";

export type VerificationStatus =
  | "verified_rpc"
  | "provider_parsed"
  | "unverified"
  | "partial";

export type RelationshipType =
  | "direct_transfer"
  | "token_transfer"
  | "shared_transaction"
  | "repeated_interaction"
  | "program_interaction"
  | "unverified_association";

export type EvidenceType = "transaction" | "wallet" | "note" | "graph_snapshot";

export interface LocalSettings {
  analystName: string;
  organization: string;
  heliusApiKey: string;
  solanaRpcUrl: string;
  llmApiKey: string;
  llmBaseUrl: string;
  llmModel: string;
  defaultNetwork: SolanaNetwork;
  defaultTxLimit: number;
  autoVerifyRpc: boolean;
  notificationsEnabled: boolean;
  notifyOnCompletion: boolean;
  notifyOnPartial: boolean;
  privacyMaskAddressesInExports: boolean;
  retentionDays: number;
  dataDirectory: string;
}

export interface TokenBalance {
  mint: string;
  symbol: string;
  name?: string;
  amountRaw: string;
  decimals: number;
  decimalsVerified: boolean;
  amountDisplay: string;
}

export interface InvestigationRecord {
  id: string;
  title: string;
  notes: string;
  status: InvestigationStatus;
  network: SolanaNetwork;
  seedInput: string;
  seedType: SeedType;
  isPinned: boolean;
  isSample: boolean;
  dataCutoffAt: string | null;
  incompleteReason: string | null;
  createdAt: string;
  updatedAt: string;
  // Computed aggregates for listings
  walletCount?: number;
  txCount?: number;
  transferCount?: number;
  evidenceCount?: number;
  reportCount?: number;
}

export interface WalletRecord {
  id: string;
  address: string;
  network: SolanaNetwork;
  label: string | null;
  labelSource: string | null;
  solBalanceLamports: string;
  tokenBalances: TokenBalance[];
  firstObservedAt: string | null;
  lastObservedAt: string | null;
  txCount: number;
  retrievedAt: string;
  role?: WalletRole;
  notes?: string;
}

export interface TransactionRecord {
  id: string;
  network: SolanaNetwork;
  signature: string;
  slot: number;
  blockTime: string | null;
  status: "success" | "failed";
  feeLamports: string;
  sourceProvider: string;
  verificationStatus: VerificationStatus;
  retrievedAt: string;
  rawFilePath: string | null;
  transfers?: TransferRecord[];
}

export interface TransferRecord {
  id: string;
  transactionId: string;
  signature: string;
  sourceAddress: string;
  destinationAddress: string;
  assetMint: string;
  assetSymbol: string;
  amountRaw: string;
  decimals: number | null;
  decimalsVerified: boolean;
  amountDisplay: string;
  transferType: "sol" | "spl" | "program";
  instructionIndex: number;
  slot: number;
  blockTime: string | null;
  txStatus?: "success" | "failed";
  verificationStatus?: VerificationStatus;
}

export interface RelationshipRecord {
  id: string;
  investigationId: string;
  sourceAddress: string;
  targetAddress: string;
  relationshipType: RelationshipType;
  txCount: number;
  totalSolLamports: string;
  assets: string[];
  evidenceSignatures: string[];
  firstSeenAt: string | null;
  lastSeenAt: string | null;
}

export interface InvestigationEventRecord {
  id: string;
  investigationId: string;
  transactionId: string | null;
  signature: string | null;
  eventType: string;
  summary: string;
  occurredAt: string | null;
  details: Record<string, unknown>;
}

export interface EvidenceItemRecord {
  id: string;
  investigationId: string;
  transactionId: string | null;
  signature: string | null;
  walletAddress: string | null;
  evidenceType: EvidenceType;
  title: string;
  content: string;
  sourceUrl: string | null;
  verificationStatus: VerificationStatus;
  collectedAt: string;
}

export interface ReportSectionConfig {
  id: string;
  title: string;
  enabled: boolean;
  summary: string;
  significance: string;
}

export interface ReportRecord {
  id: string;
  reportCode: string;
  investigationId: string;
  title: string;
  caseName: string;
  clientName: string;
  analystName: string;
  matterId: string;
  templateType: string;
  sections: ReportSectionConfig[];
  dataCutoffAt: string | null;
  shareToken: string;
  isRevoked: boolean;
  fileLocation: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AiGroundedResponse {
  observed: string[];
  interpretation: string[];
  limitations: string[];
  citedSignatures: string[];
  invalidCitationsStripped: string[];
  providerUsed: string;
  generatedAt: string;
}

export interface ApiUsageLog {
  id: string;
  provider: string;
  endpoint: string;
  statusCode: number;
  durationMs: number;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  details: string;
  createdAt: string;
}
