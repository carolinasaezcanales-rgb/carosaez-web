import { audit } from "@/server/repos/audit";
import { campaigns } from "@/server/repos/campaigns";
import { sendNewsletterCampaign } from "./send";

/**
 * Envía las campañas en borrador cuya fecha programada ya pasó. Lo usan el cron (`/api/cron/tick`) y la ruta
 * `/api/admin/campanas/programadas`. `sendNewsletterCampaign` marca «sending» de forma condicional: no hay envíos dobles.
 */
export async function sendDueCampaigns(): Promise<{ due: number; results: { id: string; sent?: number; failed?: number; error?: string }[] }> {
  const { items } = await campaigns.list({ limit: 100 });
  const now = Date.now();
  const due = items.filter((c) => {
    const at = (c as { scheduledAt?: string }).scheduledAt;
    return c.status === "draft" && at && new Date(at).getTime() <= now;
  });
  const results: { id: string; sent?: number; failed?: number; error?: string }[] = [];
  for (const c of due) {
    try {
      const out = await sendNewsletterCampaign(c.id);
      results.push({ id: c.id, ...out });
      await audit.log("planificador", "campaign.sent", "campaign", c.id, out);
    } catch (error) {
      results.push({ id: c.id, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return { due: due.length, results };
}
