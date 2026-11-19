/**
 * Libro del programa de vendedoras: clics (carosaez-seller-events), comisiones (carosaez-seller-commissions) y
 * retiros (carosaez-seller-withdrawals). Reglas de negocio puras en `src/server/sellers/rules.ts`.
 * Contrato: docs/contrato-revendedoras-luma-analitica.md §2.
 *
 * Concurrencia de retiros: cada solicitud corre en una transacción que (1) incrementa `withdrawalSeq` del ítem
 * de la vendedora con la condición de que siga igual que cuando se calculó el saldo y (2) crea el retiro.
 * Dos solicitudes simultáneas no pueden pasar ambas: la segunda se cancela y se recalcula con el saldo nuevo.
 */
import { randomBytes } from "node:crypto";
import { GetCommand, PutCommand, QueryCommand, TransactWriteCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, table } from "@/server/aws";
import {
  EVENT_TTL_DAYS,
  canWithdraw,
  commissionId,
  walletFrom,
  type Wallet,
  type WithdrawalCheck,
} from "../sellers/rules";
import type { Commission, CommissionStatus, Seller, SellerBankAccount, SellerEvent, Withdrawal, WithdrawalStatus } from "../types";
import { audit } from "./audit";
import { InvalidTransitionError, NotFoundError, RepoError } from "./errors";
import { guardTables } from "./seller-db";
import { getProgramSettings, getSellerBySlug, listSellers } from "./sellers";
import { santiagoDay } from "./domain";
import { clampLimit, isConditionalFailure, isTransactionCancelled, nowIso, queryAll, scanAll } from "./util";

const DAY_MS = 86_400_000;
const isoDaysAgo = (days: number, from = Date.now()) => new Date(from - days * DAY_MS).toISOString();

/* ——— Clics (seller-events) ——— */

export type NewSellerEvent = Omit<SellerEvent, "sk" | "ttl" | "kind"> & { kind?: "click" };

/** Registra un clic. `sk` = `<ISO>#<rand>`; `ttl` = 400 días. */
export async function recordSellerEvent(input: NewSellerEvent): Promise<SellerEvent> {
  const at = nowIso();
  const event: SellerEvent = {
    ...input,
    kind: "click",
    sk: `${at}#${randomBytes(3).toString("hex")}`,
    ttl: Math.floor(Date.now() / 1000) + EVENT_TTL_DAYS * 86_400,
  };
  await guardTables(() => ddb().send(new PutCommand({ TableName: table("seller-events"), Item: event })));
  return event;
}

/** Clics de una vendedora, más recientes primero. `since` = ISO (inclusive). */
export async function listSellerEvents(slug: string, opts: { limit?: number; since?: string } = {}): Promise<SellerEvent[]> {
  const limit = clampLimit(opts.limit, 100, 1000);
  const out = await guardTables(() =>
    ddb().send(
      new QueryCommand({
        TableName: table("seller-events"),
        KeyConditionExpression: opts.since ? "#s = :s AND sk >= :since" : "#s = :s",
        ExpressionAttributeNames: { "#s": "slug" },
        ExpressionAttributeValues: { ":s": slug, ...(opts.since ? { ":since": opts.since } : {}) },
        ScanIndexForward: false,
        Limit: limit,
      }),
    ),
  );
  return (out.Items ?? []) as SellerEvent[];
}

/** Clics de cualquier vendedora con la misma huella de IP (respaldo de atribución y detección de autoventa). */
export async function eventsByIp(ipHash: string, opts: { since?: string; limit?: number } = {}): Promise<SellerEvent[]> {
  if (!ipHash) return [];
  const out = await guardTables(() =>
    ddb().send(
      new QueryCommand({
        TableName: table("seller-events"),
        IndexName: "byIp",
        KeyConditionExpression: opts.since ? "ipHash = :h AND sk >= :since" : "ipHash = :h",
        ExpressionAttributeValues: { ":h": ipHash, ...(opts.since ? { ":since": opts.since } : {}) },
        ScanIndexForward: false,
        Limit: clampLimit(opts.limit, 50, 500),
      }),
    ),
  );
  return (out.Items ?? []) as SellerEvent[];
}

/** Cuenta clics desde una fecha (sin traer los ítems). */
export async function countSellerEvents(slug: string, since: string): Promise<number> {
  let total = 0;
  let key: Record<string, unknown> | undefined;
  do {
    const out = await guardTables(() =>
      ddb().send(
        new QueryCommand({
          TableName: table("seller-events"),
          KeyConditionExpression: "#s = :s AND sk >= :since",
          ExpressionAttributeNames: { "#s": "slug" },
          ExpressionAttributeValues: { ":s": slug, ":since": since },
          Select: "COUNT",
          ExclusiveStartKey: key,
        }),
      ),
    );
    total += out.Count ?? 0;
    key = out.LastEvaluatedKey;
  } while (key);
  return total;
}

/* ——— Comisiones ——— */

export async function getCommission(id: string): Promise<Commission | null> {
  const out = await guardTables(() => ddb().send(new GetCommand({ TableName: table("seller-commissions"), Key: { id } })));
  return (out.Item as Commission | undefined) ?? null;
}

export const getCommissionByOrder = (orderNumber: string) => getCommission(commissionId(orderNumber));

/**
 * Crea la comisión de forma idempotente (el `id` es `COM-<orderNumber>`): si ya existe devuelve la existente
 * con `created: false` y NO la modifica.
 */
export async function createCommission(commission: Commission): Promise<{ commission: Commission; created: boolean }> {
  try {
    await guardTables(() =>
      ddb().send(new PutCommand({ TableName: table("seller-commissions"), Item: commission, ConditionExpression: "attribute_not_exists(id)" })),
    );
  } catch (error) {
    if (isConditionalFailure(error)) {
      const existing = await getCommission(commission.id);
      if (existing) return { commission: existing, created: false };
    }
    throw error;
  }
  await audit.log("system", "seller.commission.create", "commission", commission.id, {
    sellerSlug: commission.sellerSlug,
    amount: commission.amount,
    status: commission.status,
    flag: commission.flag,
  });
  return { commission, created: true };
}

/** Transiciones permitidas de una comisión. `paid` y `void` son finales. */
const COMMISSION_TRANSITIONS: Record<CommissionStatus, readonly CommissionStatus[]> = {
  pending: ["available", "void"],
  available: ["void", "paid"],
  paid: [],
  void: [],
};

export type CommissionPatch = { voidReason?: string; availableAt?: string; paidAt?: string; withdrawalId?: string };

/**
 * Cambia el estado de la comisión del pedido. Idempotente: mismo estado => devuelve la comisión tal cual.
 * Transiciones no permitidas (p. ej. anular una ya pagada) no cambian nada: se registra en auditoría y se
 * devuelve la comisión actual. `null` si el pedido no tiene comisión.
 */
export async function setCommissionStatusForOrder(
  orderNumber: string,
  status: CommissionStatus,
  patch: CommissionPatch = {},
  actor = "system",
): Promise<Commission | null> {
  const id = commissionId(orderNumber);
  for (let attempt = 0; attempt < 3; attempt++) {
    const current = await getCommission(id);
    if (!current) return null;
    if (current.status === status) return current;
    if (!COMMISSION_TRANSITIONS[current.status].includes(status)) {
      console.warn(`[sellers] transición de comisión no permitida ${current.status} → ${status} (${id})`);
      await audit.log(actor, "seller.commission.blocked", "commission", id, { from: current.status, to: status });
      return current;
    }
    const now = nowIso();
    const fields: Record<string, unknown> = { status };
    if (status === "available") fields.availableAt = patch.availableAt ?? now;
    if (status === "paid") Object.assign(fields, { paidAt: patch.paidAt ?? now, withdrawalId: patch.withdrawalId });
    if (status === "void") fields.voidReason = patch.voidReason ?? "Pedido anulado o devuelto.";
    const entries = Object.entries(fields).filter(([, v]) => v !== undefined);
    try {
      const out = await guardTables(() =>
        ddb().send(
          new UpdateCommand({
            TableName: table("seller-commissions"),
            Key: { id },
            UpdateExpression: `SET ${entries.map(([k], i) => `#f${i} = :v${i}`).join(", ")}`,
            ConditionExpression: "#cur = :from",
            ExpressionAttributeNames: { "#cur": "status", ...Object.fromEntries(entries.map(([k], i) => [`#f${i}`, k])) },
            ExpressionAttributeValues: { ":from": current.status, ...Object.fromEntries(entries.map(([, v], i) => [`:v${i}`, v])) },
            ReturnValues: "ALL_NEW",
          }),
        ),
      );
      await audit.log(actor, "seller.commission.status", "commission", id, { from: current.status, to: status });
      return out.Attributes as Commission;
    } catch (error) {
      if (!isConditionalFailure(error)) throw error;
    }
  }
  throw new RepoError("La comisión cambió al mismo tiempo. Inténtalo de nuevo.", "conflict");
}

export async function listCommissions(opts: { sellerSlug?: string; status?: CommissionStatus; limit?: number } = {}): Promise<Commission[]> {
  const items = await guardTables(async () => {
    if (opts.sellerSlug) {
      return queryAll<Commission>({
        TableName: table("seller-commissions"),
        IndexName: "bySeller",
        KeyConditionExpression: "sellerSlug = :s",
        ...(opts.status ? { FilterExpression: "#st = :st", ExpressionAttributeNames: { "#st": "status" } } : {}),
        ExpressionAttributeValues: { ":s": opts.sellerSlug, ...(opts.status ? { ":st": opts.status } : {}) },
        ScanIndexForward: false,
      });
    }
    if (opts.status) {
      return queryAll<Commission>({
        TableName: table("seller-commissions"),
        IndexName: "byStatus",
        KeyConditionExpression: "#st = :st",
        ExpressionAttributeNames: { "#st": "status" },
        ExpressionAttributeValues: { ":st": opts.status },
        ScanIndexForward: false,
      });
    }
    return scanAll<Commission>({ TableName: table("seller-commissions") });
  });
  items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return opts.limit ? items.slice(0, opts.limit) : items;
}

/* ——— Retiros ——— */

/** Error de una solicitud de retiro; `.message` está en español claro para mostrarse a la vendedora. */
export class WithdrawalError extends RepoError {
  constructor(message: string, code: string) {
    super(message, code);
    this.name = "WithdrawalError";
  }
}

export async function getWithdrawal(id: string): Promise<Withdrawal | null> {
  const out = await guardTables(() => ddb().send(new GetCommand({ TableName: table("seller-withdrawals"), Key: { id } })));
  return (out.Item as Withdrawal | undefined) ?? null;
}

export async function listWithdrawals(opts: { sellerSlug?: string; status?: WithdrawalStatus; limit?: number } = {}): Promise<Withdrawal[]> {
  const items = await guardTables(async () => {
    if (opts.sellerSlug) {
      return queryAll<Withdrawal>({
        TableName: table("seller-withdrawals"),
        IndexName: "bySeller",
        KeyConditionExpression: "sellerSlug = :s",
        ...(opts.status ? { FilterExpression: "#st = :st", ExpressionAttributeNames: { "#st": "status" } } : {}),
        ExpressionAttributeValues: { ":s": opts.sellerSlug, ...(opts.status ? { ":st": opts.status } : {}) },
        ScanIndexForward: false,
      });
    }
    if (opts.status) {
      return queryAll<Withdrawal>({
        TableName: table("seller-withdrawals"),
        IndexName: "byStatus",
        KeyConditionExpression: "#st = :st",
        ExpressionAttributeNames: { "#st": "status" },
        ExpressionAttributeValues: { ":st": opts.status },
        ScanIndexForward: false,
      });
    }
    return scanAll<Withdrawal>({ TableName: table("seller-withdrawals") });
  });
  items.sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
  return opts.limit ? items.slice(0, opts.limit) : items;
}

/** Monedero de la vendedora: `{ pending, available, requested, withdrawn, lifetime, hasReleased }`. */
export async function walletFor(sellerSlug: string): Promise<Wallet> {
  const [commissions, withdrawals] = await Promise.all([listCommissions({ sellerSlug }), listWithdrawals({ sellerSlug })]);
  return walletFrom(commissions, withdrawals);
}

const newWithdrawalId = (iso: string) => `WD-${santiagoDay(iso).replaceAll("-", "").slice(2)}-${randomBytes(3).toString("hex").toUpperCase()}`;

/**
 * Crea una solicitud de retiro (`requested`) de forma transaccional. Valida: cuenta activa, programa habilitado,
 * al menos una comisión `available`/`paid`, monto entero ≥ mínimo y ≤ saldo disponible, y cuenta bancaria
 * (la indicada o la predeterminada). Lanza `WithdrawalError` con un mensaje en español claro.
 */
export async function requestWithdrawal(
  input: { sellerSlug: string; amount: number; accountId?: string },
  actor?: string,
): Promise<Withdrawal> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const seller = await getSellerBySlug(input.sellerSlug);
    if (!seller) throw new NotFoundError("La vendedora");
    if (seller.status !== "active") {
      throw new WithdrawalError("Tu cuenta no está activa. Escríbenos por WhatsApp y te ayudamos.", "seller_inactive");
    }
    const rawSeller = await guardTables(() => ddb().send(new GetCommand({ TableName: table("sellers"), Key: { email: seller.email } })));
    const seen = (rawSeller.Item as { withdrawalSeq?: number } | undefined)?.withdrawalSeq;

    const [settings, wallet] = await Promise.all([getProgramSettings(), walletFor(seller.slug)]);
    const verdict: WithdrawalCheck = canWithdraw(wallet, input.amount, settings);
    if (!verdict.ok) throw new WithdrawalError(verdict.message, verdict.code);

    const account: SellerBankAccount | undefined = input.accountId
      ? seller.bankAccounts.find((a) => a.id === input.accountId)
      : (seller.bankAccounts.find((a) => a.isDefault) ?? seller.bankAccounts[0]);
    if (!account) {
      throw new WithdrawalError(
        input.accountId ? "No encontramos esa cuenta bancaria." : "Antes de retirar, agrega una cuenta bancaria donde depositarte.",
        "no_bank_account",
      );
    }

    const requestedAt = nowIso();
    const withdrawal: Withdrawal = {
      id: newWithdrawalId(requestedAt),
      sellerSlug: seller.slug,
      sellerEmail: seller.email,
      amount: input.amount,
      account,
      status: "requested",
      requestedAt,
    };
    try {
      await guardTables(() =>
        ddb().send(
          new TransactWriteCommand({
            TransactItems: [
              {
                Update: {
                  TableName: table("sellers"),
                  Key: { email: seller.email },
                  UpdateExpression: "SET withdrawalSeq = :next",
                  ConditionExpression: seen === undefined ? "attribute_exists(email) AND attribute_not_exists(withdrawalSeq)" : "withdrawalSeq = :seen",
                  ExpressionAttributeValues: { ":next": (seen ?? 0) + 1, ...(seen === undefined ? {} : { ":seen": seen }) },
                },
              },
              { Put: { TableName: table("seller-withdrawals"), Item: withdrawal, ConditionExpression: "attribute_not_exists(id)" } },
            ],
          }),
        ),
      );
    } catch (error) {
      if (isTransactionCancelled(error)) continue; // otra solicitud ganó la carrera: recalcular con el saldo nuevo
      throw error;
    }
    await audit.log(actor ?? seller.email, "seller.withdrawal.request", "withdrawal", withdrawal.id, { sellerSlug: seller.slug, amount: withdrawal.amount });
    return withdrawal;
  }
  throw new WithdrawalError("Estamos procesando otra solicitud tuya. Espera un momento e inténtalo de nuevo.", "conflict");
}

export type ResolveOutcome = "paid" | "rejected";

/**
 * El admin resuelve un retiro `requested`: `paid` (con referencia de la transferencia) o `rejected` (con motivo en
 * `note`). Al pagar, las comisiones `available` se marcan `paid` por orden FIFO hasta cubrir el monto. Si el
 * retiro se paga, la vendedora recibe el correo `seller_withdrawal_paid` (desactívalo con `notify: false`).
 */
export async function resolveWithdrawal(
  id: string,
  outcome: ResolveOutcome,
  actor: string,
  transferRef?: string,
  note?: string,
  opts: { notify?: boolean } = {},
): Promise<Withdrawal> {
  if (outcome !== "paid" && outcome !== "rejected") throw new RepoError("Resultado de retiro no válido.", "validation");
  const current = await getWithdrawal(id);
  if (!current) throw new NotFoundError("El retiro");
  if (current.status !== "requested") throw new InvalidTransitionError(current.status, outcome);

  const resolvedAt = nowIso();
  let updated: Withdrawal;
  try {
    const out = await guardTables(() =>
      ddb().send(
        new UpdateCommand({
          TableName: table("seller-withdrawals"),
          Key: { id },
          UpdateExpression: `SET #s = :s, resolvedAt = :at, resolvedBy = :by${transferRef?.trim() ? ", transferRef = :ref" : ""}${note?.trim() ? ", note = :note" : ""}`,
          ConditionExpression: "#s = :requested",
          ExpressionAttributeNames: { "#s": "status" },
          ExpressionAttributeValues: {
            ":s": outcome,
            ":at": resolvedAt,
            ":by": actor,
            ...(transferRef?.trim() ? { ":ref": transferRef.trim() } : {}),
            ...(note?.trim() ? { ":note": note.trim() } : {}),
            ":requested": "requested",
          },
          ReturnValues: "ALL_NEW",
        }),
      ),
    );
    updated = out.Attributes as Withdrawal;
  } catch (error) {
    if (isConditionalFailure(error)) throw new InvalidTransitionError("resuelto", outcome);
    throw error;
  }

  if (outcome === "paid") {
    const available = (await listCommissions({ sellerSlug: current.sellerSlug, status: "available" })).sort((a, b) =>
      (a.availableAt ?? a.createdAt).localeCompare(b.availableAt ?? b.createdAt),
    );
    let covered = 0;
    for (const commission of available) {
      if (covered >= current.amount) break;
      try {
        await ddb().send(
          new UpdateCommand({
            TableName: table("seller-commissions"),
            Key: { id: commission.id },
            UpdateExpression: "SET #s = :paid, paidAt = :at, withdrawalId = :w",
            ConditionExpression: "#s = :available",
            ExpressionAttributeNames: { "#s": "status" },
            ExpressionAttributeValues: { ":paid": "paid", ":at": resolvedAt, ":w": id, ":available": "available" },
          }),
        );
        covered += commission.amount;
      } catch (error) {
        if (!isConditionalFailure(error)) throw error;
      }
    }
  }

  await audit.log(actor, `seller.withdrawal.${outcome}`, "withdrawal", id, { sellerSlug: current.sellerSlug, amount: current.amount, transferRef });

  if (outcome === "paid" && opts.notify !== false) {
    try {
      const { sendMail } = await import("@/server/mail");
      const seller = await getSellerBySlug(current.sellerSlug);
      await sendMail("seller_withdrawal_paid", current.sellerEmail, {
        name: seller?.name,
        amount: current.amount,
        bank: current.account.bank,
        accountLast4: current.account.accountNumber.slice(-4),
        transferRef: updated.transferRef,
        paidAt: resolvedAt,
      });
    } catch (error) {
      console.error("[sellers] no se pudo enviar el aviso de retiro pagado:", (error as Error).message);
    }
  }
  return updated;
}

/* ——— Estadísticas ——— */

type Bucket = { count: number; amount: number };
const emptyBucket = (): Bucket => ({ count: 0, amount: 0 });

export type SellerStats = {
  slug: string;
  clicks7: number;
  clicks30: number;
  /** Visitantes distintos en 30 días (sobre una muestra de hasta 5.000 clics). */
  uniqueVisitors30: number;
  lastClickAt?: string;
  topProducts: { productSlug: string; clicks: number }[];
  /** Ventas atribuidas válidas (no anuladas): cantidad, base vendida y comisión total. */
  sales: { count: number; base: number; commission: number };
  commissions: Record<CommissionStatus, Bucket>;
  withdrawals: Record<WithdrawalStatus, Bucket>;
  wallet: Wallet;
};

function bucketBy<T extends { amount: number }, K extends string>(items: T[], keys: readonly K[], pick: (item: T) => K): Record<K, Bucket> {
  const out = Object.fromEntries(keys.map((k) => [k, emptyBucket()])) as Record<K, Bucket>;
  for (const item of items) {
    const b = out[pick(item)];
    if (!b) continue;
    b.count += 1;
    b.amount += item.amount;
  }
  return out;
}

const COMMISSION_STATUSES = ["pending", "available", "paid", "void"] as const;
const WITHDRAWAL_STATUSES = ["requested", "paid", "rejected"] as const;

export async function sellerStats(slug: string): Promise<SellerStats> {
  const since7 = isoDaysAgo(7);
  const since30 = isoDaysAgo(30);
  const [events, commissions, withdrawals] = await Promise.all([
    guardTables(() =>
      queryAll<Pick<SellerEvent, "sk" | "visitorId" | "productSlug">>(
        {
          TableName: table("seller-events"),
          KeyConditionExpression: "#s = :s AND sk >= :since",
          ProjectionExpression: "sk, visitorId, productSlug",
          ExpressionAttributeNames: { "#s": "slug" },
          ExpressionAttributeValues: { ":s": slug, ":since": since30 },
          ScanIndexForward: false,
        },
        5000,
      ),
    ),
    listCommissions({ sellerSlug: slug }),
    listWithdrawals({ sellerSlug: slug }),
  ]);
  const products = new Map<string, number>();
  for (const e of events) if (e.productSlug) products.set(e.productSlug, (products.get(e.productSlug) ?? 0) + 1);
  const valid = commissions.filter((c) => c.status !== "void");
  return {
    slug,
    clicks7: events.filter((e) => e.sk >= since7).length,
    clicks30: events.length,
    uniqueVisitors30: new Set(events.map((e) => e.visitorId)).size,
    lastClickAt: events[0]?.sk.split("#")[0],
    topProducts: [...products].map(([productSlug, clicks]) => ({ productSlug, clicks })).sort((a, b) => b.clicks - a.clicks).slice(0, 5),
    sales: { count: valid.length, base: valid.reduce((s, c) => s + c.base, 0), commission: valid.reduce((s, c) => s + c.amount, 0) },
    commissions: bucketBy(commissions, COMMISSION_STATUSES, (c) => c.status),
    withdrawals: bucketBy(withdrawals, WITHDRAWAL_STATUSES, (w) => w.status),
    wallet: walletFrom(commissions, withdrawals),
  };
}

export type ProgramStats = {
  sellers: Record<"pending" | "active" | "suspended" | "total", number>;
  clicks7: number;
  clicks30: number;
  sales: { count: number; base: number; commission: number; selfPurchases: number };
  commissions: Record<CommissionStatus, Bucket>;
  withdrawals: Record<WithdrawalStatus, Bucket>;
  topSellers: { slug: string; name: string; sales: number; base: number; commission: number }[];
};

/** Agregados globales para el admin. Cuenta clics por vendedora con consultas COUNT (sin traer ítems). */
export async function programStats(): Promise<ProgramStats> {
  const [sellers, commissions, withdrawals] = await Promise.all([listSellers(), listCommissions(), listWithdrawals()]);
  const since7 = isoDaysAgo(7);
  const since30 = isoDaysAgo(30);
  let clicks7 = 0;
  let clicks30 = 0;
  const live = sellers.filter((s) => s.status !== "pending");
  for (let i = 0; i < live.length; i += 10) {
    const counts = await Promise.all(live.slice(i, i + 10).map(async (s) => [await countSellerEvents(s.slug, since7), await countSellerEvents(s.slug, since30)] as const));
    for (const [a, b] of counts) {
      clicks7 += a;
      clicks30 += b;
    }
  }
  const valid = commissions.filter((c) => c.status !== "void");
  const byName = new Map<string, Seller>(sellers.map((s) => [s.slug, s]));
  const top = new Map<string, { slug: string; name: string; sales: number; base: number; commission: number }>();
  for (const c of valid) {
    const row = top.get(c.sellerSlug) ?? { slug: c.sellerSlug, name: byName.get(c.sellerSlug)?.name ?? c.sellerSlug, sales: 0, base: 0, commission: 0 };
    row.sales += 1;
    row.base += c.base;
    row.commission += c.amount;
    top.set(c.sellerSlug, row);
  }
  return {
    sellers: {
      pending: sellers.filter((s) => s.status === "pending").length,
      active: sellers.filter((s) => s.status === "active").length,
      suspended: sellers.filter((s) => s.status === "suspended").length,
      total: sellers.length,
    },
    clicks7,
    clicks30,
    sales: {
      count: valid.length,
      base: valid.reduce((s, c) => s + c.base, 0),
      commission: valid.reduce((s, c) => s + c.amount, 0),
      selfPurchases: commissions.filter((c) => c.flag === "autoventa").length,
    },
    commissions: bucketBy(commissions, COMMISSION_STATUSES, (c) => c.status),
    withdrawals: bucketBy(withdrawals, WITHDRAWAL_STATUSES, (w) => w.status),
    topSellers: [...top.values()].sort((a, b) => b.commission - a.commission).slice(0, 5),
  };
}
