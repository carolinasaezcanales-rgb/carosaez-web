/**
 * Vendedoras (tabla carosaez-sellers, pk `email` en minúsculas; GSIs bySlug, bySub, byStatus) y ajustes del
 * programa (tabla carosaez-settings, ítem `sellers`). Contrato: docs/contrato-revendedoras-luma-analitica.md §2.
 * Las cuentas bancarias viven dentro del ítem de la vendedora (máx. 3).
 */
import { randomBytes, timingSafeEqual } from "node:crypto";
import { GetCommand, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { formatRut } from "@/lib/chile";
import { ddb, table } from "@/server/aws";
import { serverEnv } from "@/server/env";
import {
  DEFAULT_COOKIE_DAYS,
  DEFAULT_MIN_WITHDRAWAL,
  DEFAULT_RATE,
  MAX_BANK_ACCOUNTS,
  cleanAccountNumber,
  slugifyName,
  validateBankAccount,
  type BankAccountInput,
} from "../sellers/rules";
import type { Seller, SellerBankAccount, SellerProgramSettings, SellerStatus } from "../types";
import { audit } from "./audit";
import { NotFoundError, RepoError, ValidationError } from "./errors";
import { guardTables } from "./seller-db";
import { isConditionalFailure, normalizeEmail, nowIso, queryAll, scanAll } from "./util";

/* ——— Normalización ——— */

type SellerItem = Seller & { withdrawalSeq?: number };

function normalize(item: SellerItem): Seller {
  const { withdrawalSeq: _seq, ...seller } = item;
  return { ...seller, bankAccounts: seller.bankAccounts ?? [] };
}

/* ——— Lectura ——— */

export async function getSellerByEmail(email: string): Promise<Seller | null> {
  const key = normalizeEmail(email);
  if (!key) return null;
  const out = await guardTables(() => ddb().send(new GetCommand({ TableName: table("sellers"), Key: { email: key } })));
  return out.Item ? normalize(out.Item as SellerItem) : null;
}

async function queryOne(index: string, attr: string, value: string): Promise<Seller | null> {
  const out = await guardTables(() =>
    ddb().send(
      new QueryCommand({
        TableName: table("sellers"),
        IndexName: index,
        KeyConditionExpression: "#a = :v",
        ExpressionAttributeNames: { "#a": attr },
        ExpressionAttributeValues: { ":v": value },
        Limit: 1,
      }),
    ),
  );
  const item = out.Items?.[0] as SellerItem | undefined;
  return item ? normalize(item) : null;
}

export async function getSellerBySlug(slug: string): Promise<Seller | null> {
  const key = String(slug ?? "").trim().toLowerCase();
  return key ? queryOne("bySlug", "slug", key) : null;
}

export async function getSellerBySub(sub: string): Promise<Seller | null> {
  return sub ? queryOne("bySub", "cognitoSub", sub) : null;
}

/** Todas las vendedoras (o las de un estado), más recientes primero. */
export async function listSellers(opts: { status?: SellerStatus; limit?: number } = {}): Promise<Seller[]> {
  const items = await guardTables(async () =>
    opts.status
      ? queryAll<SellerItem>({
          TableName: table("sellers"),
          IndexName: "byStatus",
          KeyConditionExpression: "#s = :s",
          ExpressionAttributeNames: { "#s": "status" },
          ExpressionAttributeValues: { ":s": opts.status },
          ScanIndexForward: false,
        })
      : scanAll<SellerItem>({ TableName: table("sellers") }),
  );
  const sellers = items.map(normalize).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return opts.limit ? sellers.slice(0, opts.limit) : sellers;
}

/* ——— Slug ——— */

const SUFFIX_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const randomSuffix = (length = 3) =>
  Array.from(randomBytes(length), (b) => SUFFIX_ALPHABET[b % SUFFIX_ALPHABET.length]).join("");

/** Slug único `[a-z0-9-]` con sufijo corto: "María González" → "maria-gonzalez-4f2". */
export async function generateSlug(name: string): Promise<string> {
  const base = slugifyName(name);
  for (let attempt = 0; attempt < 12; attempt++) {
    const slug = `${base}-${randomSuffix(attempt < 6 ? 3 : 4)}`;
    if (!(await getSellerBySlug(slug))) return slug;
  }
  throw new RepoError("No pudimos generar un enlace único. Inténtalo de nuevo.", "slug_unavailable");
}

/* ——— Escritura ——— */

export type NewSeller = {
  email: string;
  name: string;
  phone: string;
  city: string;
  region: string;
  rut?: string;
  status?: SellerStatus;
  slug?: string;
  notes?: string;
};

/** Crea la vendedora (falla si el correo ya existe). Estado inicial `pending` salvo que se indique otro. */
export async function createSeller(input: NewSeller, actor = "system"): Promise<Seller> {
  const email = normalizeEmail(input.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new ValidationError("Revisa el correo: parece incompleto.");
  const name = input.name.trim();
  if (name.length < 3) throw new ValidationError("Escribe tu nombre completo.");
  const status = input.status ?? "pending";
  const seller: Seller = {
    email,
    slug: input.slug?.trim().toLowerCase() || (await generateSlug(name)),
    name,
    phone: input.phone.trim(),
    city: input.city.trim(),
    region: input.region.trim(),
    ...(input.rut ? { rut: formatRut(input.rut) } : {}),
    status,
    bankAccounts: [],
    createdAt: nowIso(),
    ...(status === "active" ? { activatedAt: nowIso() } : {}),
    ...(input.notes ? { notes: input.notes } : {}),
  };
  try {
    await guardTables(() =>
      ddb().send(new PutCommand({ TableName: table("sellers"), Item: seller, ConditionExpression: "attribute_not_exists(email)" })),
    );
  } catch (error) {
    if (isConditionalFailure(error)) throw new RepoError("Ya existe una vendedora con ese correo.", "seller_exists");
    throw error;
  }
  await audit.log(actor, "seller.create", "seller", email, { slug: seller.slug, status });
  return seller;
}

/** Campos que `updateSeller` puede cambiar. El correo, el enlace (slug) y las cuentas tienen funciones propias. */
export type SellerPatch = Partial<Pick<Seller, "name" | "phone" | "city" | "region" | "rut" | "status" | "cognitoSub" | "activatedAt" | "lastLoginAt" | "notes">>;

const PATCH_KEYS: (keyof SellerPatch)[] = ["name", "phone", "city", "region", "rut", "status", "cognitoSub", "activatedAt", "lastLoginAt", "notes"];

export async function updateSeller(email: string, patch: SellerPatch, actor = "system"): Promise<Seller> {
  const key = normalizeEmail(email);
  const names: Record<string, string> = {};
  const values: Record<string, unknown> = {};
  const sets: string[] = [];
  const removes: string[] = [];
  let i = 0;
  for (const field of PATCH_KEYS) {
    if (!(field in patch)) continue;
    const value = patch[field];
    names[`#k${i}`] = field;
    if (value === undefined || value === "") {
      if (field === "name" || field === "phone" || field === "city" || field === "region" || field === "status") continue;
      removes.push(`#k${i}`);
    } else {
      values[`:v${i}`] = typeof value === "string" ? value.trim() : value;
      sets.push(`#k${i} = :v${i}`);
    }
    i++;
  }
  if (!sets.length && !removes.length) {
    const current = await getSellerByEmail(key);
    if (!current) throw new NotFoundError("La vendedora");
    return current;
  }
  const expression = [sets.length ? `SET ${sets.join(", ")}` : "", removes.length ? `REMOVE ${removes.join(", ")}` : ""].filter(Boolean).join(" ");
  try {
    const out = await guardTables(() =>
      ddb().send(
        new UpdateCommand({
          TableName: table("sellers"),
          Key: { email: key },
          UpdateExpression: expression,
          ConditionExpression: "attribute_exists(email)",
          ExpressionAttributeNames: Object.fromEntries(Object.entries(names).filter(([k]) => expression.includes(k))),
          ...(Object.keys(values).length ? { ExpressionAttributeValues: values } : {}),
          ReturnValues: "ALL_NEW",
        }),
      ),
    );
    await audit.log(actor, "seller.update", "seller", key, { fields: Object.keys(patch) });
    return normalize(out.Attributes as SellerItem);
  } catch (error) {
    if (isConditionalFailure(error)) throw new NotFoundError("La vendedora");
    throw error;
  }
}

/* ——— Cuentas bancarias ——— */

async function mutateAccounts(email: string, change: (accounts: SellerBankAccount[]) => SellerBankAccount[]): Promise<SellerBankAccount[]> {
  const key = normalizeEmail(email);
  for (let attempt = 0; attempt < 3; attempt++) {
    const seller = await getSellerByEmail(key);
    if (!seller) throw new NotFoundError("La vendedora");
    let next = change(seller.bankAccounts.map((a) => ({ ...a })));
    // Siempre exactamente una predeterminada (si hay cuentas).
    if (next.length && !next.some((a) => a.isDefault)) next = next.map((a, index) => ({ ...a, isDefault: index === 0 }));
    if (next.filter((a) => a.isDefault).length > 1) {
      const first = next.findIndex((a) => a.isDefault);
      next = next.map((a, index) => ({ ...a, isDefault: index === first }));
    }
    try {
      await guardTables(() =>
        ddb().send(
          new UpdateCommand({
            TableName: table("sellers"),
            Key: { email: key },
            UpdateExpression: "SET bankAccounts = :next",
            ConditionExpression: seller.bankAccounts.length ? "bankAccounts = :prev" : "attribute_exists(email) AND (attribute_not_exists(bankAccounts) OR size(bankAccounts) = :zero)",
            ExpressionAttributeValues: { ":next": next, ...(seller.bankAccounts.length ? { ":prev": seller.bankAccounts } : { ":zero": 0 }) },
          }),
        ),
      );
      return next;
    } catch (error) {
      if (!isConditionalFailure(error)) throw error;
    }
  }
  throw new RepoError("No pudimos guardar tu cuenta justo ahora. Inténtalo de nuevo.", "conflict");
}

/** Agrega una cuenta (máx. 3). Valida RUT (módulo 11), número, tipo y correo. La primera queda como predeterminada. */
export async function addBankAccount(email: string, input: BankAccountInput, actor = "system"): Promise<SellerBankAccount> {
  const problem = validateBankAccount(input);
  if (problem) throw new ValidationError(problem);
  const account: SellerBankAccount = {
    id: randomBytes(4).toString("hex"),
    bank: input.bank.trim(),
    accountType: input.accountType,
    accountNumber: cleanAccountNumber(input.accountNumber),
    holderName: input.holderName.trim(),
    holderRut: formatRut(input.holderRut),
    email: input.email.trim().toLowerCase(),
    isDefault: Boolean(input.isDefault),
  };
  await mutateAccounts(email, (list) => {
    if (list.length >= MAX_BANK_ACCOUNTS) throw new ValidationError(`Puedes guardar hasta ${MAX_BANK_ACCOUNTS} cuentas. Elimina una para agregar otra.`);
    const makeDefault = account.isDefault || list.length === 0;
    account.isDefault = makeDefault;
    return [...(makeDefault ? list.map((a) => ({ ...a, isDefault: false })) : list), account];
  });
  await audit.log(actor, "seller.bank.add", "seller", normalizeEmail(email), { accountId: account.id, bank: account.bank });
  return account;
}

/**
 * Edita una cuenta existente (portal de vendedoras). `accountNumber` vacío = conservar el número guardado
 * (la ficha pública solo muestra los últimos 4 dígitos). Mantiene el id y valida igual que `addBankAccount`.
 */
export async function updateBankAccount(
  email: string,
  accountId: string,
  input: Omit<BankAccountInput, "accountNumber"> & { accountNumber?: string },
  actor = "system",
): Promise<SellerBankAccount> {
  const seller = await getSellerByEmail(email);
  if (!seller) throw new NotFoundError("La vendedora");
  const current = seller.bankAccounts.find((a) => a.id === accountId);
  if (!current) throw new NotFoundError("La cuenta");
  const number = cleanAccountNumber(input.accountNumber ?? "") || current.accountNumber;
  const problem = validateBankAccount({ ...input, accountNumber: number });
  if (problem) throw new ValidationError(problem);
  const updated: SellerBankAccount = {
    id: current.id,
    bank: input.bank.trim(),
    accountType: input.accountType,
    accountNumber: number,
    holderName: input.holderName.trim(),
    holderRut: formatRut(input.holderRut),
    email: input.email.trim().toLowerCase(),
    isDefault: input.isDefault ?? current.isDefault,
  };
  await mutateAccounts(email, (list) => {
    if (!list.some((a) => a.id === accountId)) throw new NotFoundError("La cuenta");
    return list.map((a) => (a.id === accountId ? updated : updated.isDefault ? { ...a, isDefault: false } : a));
  });
  await audit.log(actor, "seller.bank.update", "seller", normalizeEmail(email), { accountId });
  return updated;
}

export async function removeBankAccount(email: string, accountId: string, actor = "system"): Promise<void> {
  await mutateAccounts(email, (list) => {
    if (!list.some((a) => a.id === accountId)) throw new NotFoundError("La cuenta");
    return list.filter((a) => a.id !== accountId);
  });
  await audit.log(actor, "seller.bank.remove", "seller", normalizeEmail(email), { accountId });
}

export async function setDefaultBankAccount(email: string, accountId: string, actor = "system"): Promise<void> {
  await mutateAccounts(email, (list) => {
    if (!list.some((a) => a.id === accountId)) throw new NotFoundError("La cuenta");
    return list.map((a) => ({ ...a, isDefault: a.id === accountId }));
  });
  await audit.log(actor, "seller.bank.default", "seller", normalizeEmail(email), { accountId });
}

/* ——— Ajustes del programa ——— */

const SETTINGS_KEY = "sellers";

/** Token de invitación: 24 caracteres URL-safe (144 bits). */
export const newInviteToken = () => randomBytes(18).toString("base64url");
export const INVITE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{24}$/;

function defaultSettings(inviteToken: string): SellerProgramSettings {
  return { enabled: true, rate: DEFAULT_RATE, minWithdrawal: DEFAULT_MIN_WITHDRAWAL, cookieDays: DEFAULT_COOKIE_DAYS, inviteToken };
}

function mergeSettings(stored: Partial<SellerProgramSettings> & { inviteToken: string }): SellerProgramSettings {
  const d = defaultSettings(stored.inviteToken);
  return {
    enabled: typeof stored.enabled === "boolean" ? stored.enabled : d.enabled,
    rate: typeof stored.rate === "number" && stored.rate >= 0 && stored.rate <= 1 ? stored.rate : d.rate,
    minWithdrawal: Number.isInteger(stored.minWithdrawal) ? (stored.minWithdrawal as number) : d.minWithdrawal,
    cookieDays: Number.isInteger(stored.cookieDays) && (stored.cookieDays as number) > 0 ? (stored.cookieDays as number) : d.cookieDays,
    inviteToken: stored.inviteToken,
  };
}

/** Ajustes del programa. Si aún no existen, se crean (con un token aleatorio) de forma segura ante carreras. */
export async function getProgramSettings(): Promise<SellerProgramSettings> {
  const read = async () => {
    const out = await guardTables(() => ddb().send(new GetCommand({ TableName: table("settings"), Key: { key: SETTINGS_KEY } })));
    const item = out.Item as (Partial<SellerProgramSettings> & { inviteToken?: string }) | undefined;
    return item?.inviteToken ? mergeSettings(item as Partial<SellerProgramSettings> & { inviteToken: string }) : null;
  };
  const existing = await read();
  if (existing) return existing;
  const fresh = defaultSettings(newInviteToken());
  try {
    await ddb().send(
      new PutCommand({
        TableName: table("settings"),
        Item: { key: SETTINGS_KEY, ...fresh, updatedAt: nowIso() },
        ConditionExpression: "attribute_not_exists(#k) OR attribute_not_exists(inviteToken)",
        ExpressionAttributeNames: { "#k": "key" },
      }),
    );
    return fresh;
  } catch (error) {
    if (!isConditionalFailure(error)) throw error;
    const winner = await read();
    if (winner) return winner;
    throw error;
  }
}

export type SettingsPatch = Partial<Omit<SellerProgramSettings, "inviteToken">>;

/** Guarda cambios parciales (no toca el token; para eso está `rotateInviteToken`). Valida rangos. */
export async function saveProgramSettings(patch: SettingsPatch, actor = "system"): Promise<SellerProgramSettings> {
  const current = await getProgramSettings();
  const next: SellerProgramSettings = { ...current, ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) };
  if (typeof next.enabled !== "boolean") throw new ValidationError("El estado del programa no es válido.");
  if (!(typeof next.rate === "number" && next.rate >= 0 && next.rate <= 0.5)) throw new ValidationError("La comisión debe estar entre 0 % y 50 %.");
  if (!Number.isInteger(next.minWithdrawal) || next.minWithdrawal < 0 || next.minWithdrawal > 10_000_000) throw new ValidationError("El monto mínimo de retiro no es válido.");
  if (!Number.isInteger(next.cookieDays) || next.cookieDays < 1 || next.cookieDays > 365) throw new ValidationError("Los días de la cookie deben estar entre 1 y 365.");
  await ddb().send(
    new UpdateCommand({
      TableName: table("settings"),
      Key: { key: SETTINGS_KEY },
      UpdateExpression: "SET enabled = :e, rate = :r, minWithdrawal = :m, cookieDays = :c, updatedAt = :u",
      ExpressionAttributeValues: { ":e": next.enabled, ":r": next.rate, ":m": next.minWithdrawal, ":c": next.cookieDays, ":u": nowIso() },
    }),
  );
  await audit.log(actor, "seller.settings.save", "settings", SETTINGS_KEY, { enabled: next.enabled, rate: next.rate, minWithdrawal: next.minWithdrawal, cookieDays: next.cookieDays });
  return next;
}

/** Genera un token nuevo (el anterior deja de servir). Devuelve el token nuevo. */
export async function rotateInviteToken(actor = "system"): Promise<string> {
  await getProgramSettings(); // asegura que el ítem exista
  const token = newInviteToken();
  await ddb().send(
    new UpdateCommand({
      TableName: table("settings"),
      Key: { key: SETTINGS_KEY },
      UpdateExpression: "SET inviteToken = :t, updatedAt = :u",
      ExpressionAttributeValues: { ":t": token, ":u": nowIso() },
    }),
  );
  await audit.log(actor, "seller.invite.rotate", "settings", SETTINGS_KEY);
  return token;
}

/** Compara el token recibido con el vigente en tiempo constante. */
export async function isInviteTokenValid(token: string | undefined | null): Promise<boolean> {
  const candidate = String(token ?? "");
  if (!INVITE_TOKEN_PATTERN.test(candidate)) return false;
  const { inviteToken, enabled } = await getProgramSettings();
  if (!enabled) return false;
  const a = Buffer.from(candidate);
  const b = Buffer.from(inviteToken);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Enlace personal de la vendedora (para compartir). */
export const sellerLink = (slug: string, base = "https://carosaez.cl") => `${base.replace(/\/$/, "")}/r/${slug}`;

/** Enlace de registro privado. */
export const inviteLink = (token: string, base = serverEnv.appUrl) => `${base.replace(/\/$/, "")}/vendedoras/unete/${token}`;
