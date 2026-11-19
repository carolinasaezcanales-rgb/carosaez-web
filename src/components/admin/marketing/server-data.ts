import type { BlockInput, ProductChoice } from "./campaign-schema";
import type { EditorCampaign } from "./campaign-editor";
import { resolveImageUrl } from "@/components/admin/catalog/server/image-urls";
import { serverEnv } from "@/server/env";
import { campaigns, type Campaign } from "@/server/repos/campaigns";
import { listProducts } from "@/server/repos/products";
import { materials } from "@/lib/catalog";
import { table } from "@/server/aws";
import type { MailLogEntry } from "@/server/repos/mail-log";
import { scanAll } from "@/server/repos/util";

const abs = (src: string) => (/^https?:\/\//.test(src) ? src : `${serverEnv.appUrl.replace(/\/$/, "")}${src.startsWith("/") ? "" : "/"}${src}`);

/** Productos activos para el selector de la campaña (imagen con URL absoluta, lista para el correo). */
export async function productChoices(): Promise<ProductChoice[]> {
  const items = await listProducts({ status: "active" });
  return items.map((p) => ({
    slug: p.slug,
    name: p.name,
    price: p.price,
    compareAtPrice: p.compareAtPrice,
    image: p.images[0] ? abs(resolveImageUrl(p.images[0])) : "",
    subtitle: materials.find((m) => m.slug === p.material)?.short ?? "",
  }));
}

type Extra = Campaign & { eyebrow?: string; headline?: string; blocks?: BlockInput[]; scheduledAt?: string };

export function toEditorCampaign(c: Campaign): EditorCampaign {
  const x = c as Extra;
  return {
    id: c.id,
    status: c.status,
    scheduledAt: x.scheduledAt,
    sentAt: c.sentAt,
    stats: c.stats,
    subject: c.subject,
    preheader: c.preheader ?? "",
    eyebrow: x.eyebrow ?? "",
    headline: x.headline ?? "",
    blocks: x.blocks ?? (c.body ? [{ type: "text", body: c.body, align: "center" } as BlockInput] : []),
  };
}

export async function getCampaign(id: string) {
  return campaigns.get(id);
}


/** Últimos envíos del registro de correos (la tabla es chica; no hay índice global por fecha). */
export async function recentMailLog(limit = 300) {
  try {
    const items = await scanAll<MailLogEntry>({ TableName: table("mail-log") }, 5000);
    return items
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, limit)
      .map((m) => ({ id: m.id, to: m.to, kind: m.kind, subject: m.subject, at: m.at, status: m.status, error: m.error }));
  } catch (error) {
    console.error("[admin] mail-log", error instanceof Error ? error.message : error);
    return [];
  }
}
