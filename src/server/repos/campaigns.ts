/** Campañas de newsletter (tabla carosaez-campaigns, pk `id`, GSI byCreated: gsi1pk="all" + createdAt). */
import { DeleteCommand, GetCommand, PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, table } from "@/server/aws";
import { clampLimit, decodeCursor, encodeCursor, nowIso } from "./util";

export type CampaignStatus = "draft" | "sending" | "sent" | "failed";

export type Campaign = {
  id: string;
  subject: string;
  preheader?: string;
  /** Contenido de la campaña (texto o HTML simple, lo define el módulo de correo). */
  body: string;
  ctaLabel?: string;
  ctaUrl?: string;
  status: CampaignStatus;
  createdAt: string;
  updatedAt: string;
  sentAt?: string;
  createdBy?: string;
  stats?: { sent: number; failed: number };
};

type Stored = Campaign & { gsi1pk: "all" };

export const campaigns = {
  async get(id: string): Promise<Campaign | null> {
    const out = await ddb().send(new GetCommand({ TableName: table("campaigns"), Key: { id } }));
    return strip(out.Item as Stored | undefined);
  },

  /** Crea o reemplaza (conserva `createdAt` si ya existía). */
  async save(input: Partial<Campaign> & Pick<Campaign, "subject" | "body">): Promise<Campaign> {
    const now = nowIso();
    const existing = input.id ? await campaigns.get(input.id) : null;
    const campaign: Campaign = {
      status: "draft",
      ...existing,
      ...input,
      id: input.id ?? crypto.randomUUID(),
      createdAt: existing?.createdAt ?? input.createdAt ?? now,
      updatedAt: now,
    };
    await ddb().send(new PutCommand({ TableName: table("campaigns"), Item: { ...campaign, gsi1pk: "all" } satisfies Stored }));
    return campaign;
  },

  async remove(id: string): Promise<void> {
    await ddb().send(new DeleteCommand({ TableName: table("campaigns"), Key: { id } }));
  },

  async list(opts: { limit?: number; cursor?: string } = {}) {
    const out = await ddb().send(
      new QueryCommand({
        TableName: table("campaigns"),
        IndexName: "byCreated",
        KeyConditionExpression: "gsi1pk = :a",
        ExpressionAttributeValues: { ":a": "all" },
        ScanIndexForward: false,
        Limit: clampLimit(opts.limit, 25),
        ExclusiveStartKey: decodeCursor(opts.cursor),
      }),
    );
    return { items: ((out.Items ?? []) as Stored[]).map((i) => strip(i)!), cursor: encodeCursor(out.LastEvaluatedKey) };
  },
};

function strip(item: Stored | undefined): Campaign | null {
  if (!item) return null;
  const { gsi1pk: _gsi, ...campaign } = item;
  return campaign;
}
