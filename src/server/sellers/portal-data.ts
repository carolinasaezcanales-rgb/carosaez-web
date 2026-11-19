/**
 * Lecturas del panel de vendedoras (solo servidor). Se llaman después de `requireSeller()`, es decir, ya en
 * tiempo de petición, por eso pueden usar la hora actual.
 */
import { formatPrice } from "@/lib/format";
import { countSellerEvents, listCommissions, listSellerEvents, listWithdrawals } from "@/server/repos/seller-ledger";
import { getProgramSettings } from "@/server/repos/sellers";
import { walletFrom, canWithdraw, type Wallet } from "@/server/sellers/rules";
import type { Commission, Seller, SellerProgramSettings, SellerEvent, Withdrawal } from "@/server/types";

const DAY_MS = 86_400_000;

export type DashboardData = {
  wallet: Wallet;
  week: { clicks: number; sales: number; earned: number };
  hasBank: boolean;
  hasShared: boolean;
  hasSale: boolean;
  ratePercent: number;
};

export async function getDashboardData(seller: Seller): Promise<DashboardData> {
  const since7 = new Date(Date.now() - 7 * DAY_MS).toISOString();
  const [settings, commissions, withdrawals, clicks7, anyClick] = await Promise.all([
    getProgramSettings(),
    listCommissions({ sellerSlug: seller.slug }),
    listWithdrawals({ sellerSlug: seller.slug }),
    countSellerEvents(seller.slug, since7),
    listSellerEvents(seller.slug, { limit: 1 }),
  ]);
  const weekSales = commissions.filter((c) => c.status !== "void" && c.createdAt >= since7);
  return {
    wallet: walletFrom(commissions, withdrawals),
    week: { clicks: clicks7, sales: weekSales.length, earned: weekSales.reduce((s, c) => s + c.amount, 0) },
    hasBank: seller.bankAccounts.length > 0,
    hasShared: clicks7 > 0 || anyClick.length > 0,
    hasSale: commissions.some((c) => c.status !== "void"),
    ratePercent: Math.round(settings.rate * 1000) / 10,
  };
}

export type WithdrawBlock = { reason: string; action?: { href: string; label: string } };

export type WalletData = {
  wallet: Wallet;
  settings: SellerProgramSettings;
  commissions: Commission[];
  withdrawals: Withdrawal[];
  block: WithdrawBlock | null;
};

export async function getWalletData(seller: Seller): Promise<WalletData> {
  const [settings, commissions, withdrawals] = await Promise.all([
    getProgramSettings(),
    listCommissions({ sellerSlug: seller.slug, limit: 60 }),
    listWithdrawals({ sellerSlug: seller.slug, limit: 30 }),
  ]);
  // El saldo se calcula con todo el historial, no solo con lo que se muestra.
  const [allCommissions, allWithdrawals] =
    commissions.length >= 60 || withdrawals.length >= 30
      ? await Promise.all([listCommissions({ sellerSlug: seller.slug }), listWithdrawals({ sellerSlug: seller.slug })])
      : [commissions, withdrawals];
  const wallet = walletFrom(allCommissions, allWithdrawals);

  let block: WithdrawBlock | null = null;
  const verdict = canWithdraw(wallet, Math.max(wallet.available, 1), settings);
  if (!settings.enabled) {
    block = { reason: "Los retiros están en pausa por ahora. Escríbenos por WhatsApp y te ayudamos." };
  } else if (!wallet.hasReleased) {
    block = {
      reason: "Aún no puedes retirar. Necesitas al menos una venta entregada: cuando tu clienta recibe su joya, tu ganancia pasa a “Disponible”.",
    };
  } else if (wallet.available < settings.minWithdrawal) {
    block = {
      reason:
        wallet.available <= 0
          ? `Hoy no tienes dinero disponible. El mínimo para retirar es ${formatPrice(settings.minWithdrawal)}.`
          : `Te faltan ${formatPrice(settings.minWithdrawal - wallet.available)} para llegar al mínimo de ${formatPrice(settings.minWithdrawal)}.`,
    };
  } else if (!verdict.ok) {
    block = { reason: verdict.message };
  } else if (seller.bankAccounts.length === 0) {
    block = { reason: "Primero agrega la cuenta donde quieres recibir tu dinero.", action: { href: "/vendedoras/panel/cuentas", label: "Agregar mi cuenta" } };
  }

  return { wallet, settings, commissions: commissions.slice(0, 60), withdrawals: withdrawals.slice(0, 30), block };
}

export type SalesData = { commissions: Commission[]; clicks: Pick<SellerEvent, "sk" | "city" | "region" | "country" | "device" | "productSlug">[] };

export async function getSalesData(seller: Seller): Promise<SalesData> {
  const [commissions, events] = await Promise.all([
    listCommissions({ sellerSlug: seller.slug, limit: 60 }),
    listSellerEvents(seller.slug, { limit: 25 }),
  ]);
  return {
    commissions,
    clicks: events.map(({ sk, city, region, country, device, productSlug }) => ({ sk, city, region, country, device, productSlug })),
  };
}
