/**
 * Correos de recuperación de bolsas abandonadas. Lo llama el cron (`/api/cron/tick`).
 *  - Solo a quien tiene `marketingOptIn` Y sigue suscrita (si se dio de baja, no se le escribe).
 *  - Recordatorio 1 a las 2 h y 2 a las 48 h del último cambio; nunca entre 22:00 y 08:00 (Santiago).
 *  - Antes de enviar se vuelven a leer las joyas del catálogo: se muestran solo las que siguen disponibles.
 *  - Si el correo queda bloqueado (entorno local fuera de la lista permitida) NO se registra como enviado.
 */
import { sendMail } from "@/server/mail";
import { listAbandonedCarts, recordReminderSent, type CartRecord } from "@/server/repos/carts";
import { getDiscount } from "@/server/repos/discounts";
import { chargePrice } from "@/server/campaign";
import { getProduct } from "@/server/repos/products";
import { getSubscriber } from "@/server/repos/subscribers";
import type { CartSnapshot } from "@/server/types";
import { REMINDER_AFTER_HOURS, dueReminder, isQuietHours } from "./rules";

const WELCOME_CODE = "BIENVENIDA10";
/** Tope por pasada del cron (cada 5 min): reparte los envíos sin saturar SES. */
const MAX_PER_TICK = 25;

export type CartRecoveryResult = {
  skipped?: "horario nocturno";
  checked: number;
  sent: number;
  failed: number;
  /** Sin consentimiento de marketing, dada de baja o sin joyas disponibles. */
  ineligible: number;
  blocked: number;
};

/** Joyas de la bolsa que siguen a la venta (activas y con stock en su opción), con el precio vigente. */
async function stillAvailable(items: CartSnapshot["items"]): Promise<CartSnapshot["items"]> {
  const out: CartSnapshot["items"] = [];
  for (const item of items) {
    const product = await getProduct(item.slug).catch(() => null);
    if (!product || product.status !== "active") continue;
    const stock = product.stockByOption[product.option ? (item.option ?? "") : "_"] ?? 0;
    if (stock <= 0) continue;
    out.push({ ...item, name: product.name, unitPrice: chargePrice(product).unitPrice, ...(product.images[0] ? { image: product.images[0] } : {}) });
  }
  return out;
}

async function welcomeOffer(record: CartRecord): Promise<{ code: string; percent: number } | undefined> {
  if (record.ordersCount > 0) return undefined;
  const discount = await getDiscount(WELCOME_CODE).catch(() => null);
  if (!discount || !discount.active || discount.kind !== "percent") return undefined;
  return { code: discount.code, percent: discount.value };
}

export async function sendCartReminders(nowMs = Date.now(), maxPerTick = MAX_PER_TICK): Promise<CartRecoveryResult> {
  const result: CartRecoveryResult = { checked: 0, sent: 0, failed: 0, ineligible: 0, blocked: 0 };
  if (isQuietHours(nowMs)) return { ...result, skipped: "horario nocturno" };

  const carts = await listAbandonedCarts({ minAgeMinutes: REMINDER_AFTER_HOURS[0] * 60, limit: 500 });
  for (const record of carts) {
    if (result.sent + result.failed >= maxPerTick) break;
    const reminder = dueReminder(record.cart, nowMs);
    if (!reminder) continue;
    result.checked++;
    try {
      if (!record.marketingOptIn || (await getSubscriber(record.email))?.status !== "subscribed") {
        result.ineligible++;
        continue;
      }
      const items = await stillAvailable(record.cart.items);
      if (items.length === 0) {
        result.ineligible++;
        continue;
      }
      const offer = await welcomeOffer(record);
      const mail = await sendMail(
        "cart_recovery",
        record.email,
        {
          name: record.name.split(" ")[0] || undefined,
          items,
          reminder,
          email: record.email,
          ...(offer ?? {}),
        },
        { tags: { cartReminder: String(reminder) } },
      );
      if (mail.blocked) {
        result.blocked++;
        continue;
      }
      if (!mail.ok) {
        result.failed++;
        console.error("[carritos] recordatorio falló", reminder, mail.error);
        continue;
      }
      if (!(await recordReminderSent(record.email, record.cart))) console.warn("[carritos] la bolsa cambió mientras se enviaba el recordatorio");
      result.sent++;
    } catch (error) {
      result.failed++;
      console.error("[carritos] error con una bolsa", error instanceof Error ? error.message : error);
    }
  }
  return result;
}
