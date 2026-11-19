/** Formas serializables que viajan del servidor a los componentes de la sección Revendedoras. */
import type { CommissionStatus, SellerBankAccount, SellerStatus, WithdrawalStatus } from "@/server/types";

export type SellerRow = {
  slug: string;
  email: string;
  name: string;
  phone: string;
  city: string;
  region: string;
  status: SellerStatus;
  link: string;
  clicks30: number;
  /** Ventas atribuidas válidas (sin anuladas). */
  sales: number;
  available: number;
  pending: number;
  createdAt: string;
  lastActivityAt?: string;
  hasBank: boolean;
  isTest: boolean;
};

export type Bucket = { count: number; amount: number };

export type SeriesDay = { day: string; label: string; detail: string; clicks: number; sales: number };

export type RankRow = { slug: string; name: string; value: number; sub: string };
export type GeoRow = { label: string; value: number; sub?: string };

export type OverviewData = {
  sellers: { active: number; pending: number; suspended: number; total: number };
  clicks: { d7: number; d30: number; total: number; unique30: number };
  sales30: number;
  conversion: number | null;
  salesValid: { count: number; base: number; commission: number };
  commissions: Record<CommissionStatus, Bucket>;
  withdrawals: Record<WithdrawalStatus, Bucket>;
  series: SeriesDay[];
  topBySales: RankRow[];
  topByClicks: RankRow[];
  cities: GeoRow[];
  regions: GeoRow[];
  countries: GeoRow[];
  alerts: { requested: Bucket; activeWithoutBank: { slug: string; name: string }[]; selfSales: number; pending: number };
};

export type CommissionView = {
  id: string;
  orderNumber: string;
  base: number;
  rate: number;
  amount: number;
  status: CommissionStatus;
  flag?: "autoventa";
  createdAt: string;
  availableAt?: string;
  paidAt?: string;
  voidReason?: string;
  matchedBy: "cookie" | "ip";
  originCity: string;
  originPlace: string;
};

export type ClickView = {
  sk: string;
  at: string;
  place: string;
  device: string;
  product: string;
  ipMasked: string;
  referer: string;
};

export type WithdrawalView = {
  id: string;
  sellerSlug: string;
  sellerName: string;
  amount: number;
  status: WithdrawalStatus;
  requestedAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
  transferRef?: string;
  note?: string;
  account: SellerBankAccount;
};

export type AuditView = { id: string; at: string; actor: string; label: string; detail: string };

export type WithdrawalCard = WithdrawalView & {
  wallet: { available: number; pending: number; requested: number; withdrawn: number; lifetime: number };
  backing: { orderNumber: string; amount: number; availableAt?: string }[];
  sellerStatus: SellerStatus;
};
