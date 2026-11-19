/** Historial de retiros (certificados) cerrados del ambiente actual, del más reciente al más antiguo. Solo lectura. */
import { ScanCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, table } from "@/server/aws";
import { serverEnv } from "@/server/env";
import type { ClosedCertificate } from "./certificates";

export type ClosedCertificateSummary = Pick<ClosedCertificate, "certificateNumber" | "closedAt" | "pieces"> & { hasPdf: boolean };

export async function listClosedCertificates(limit = 12): Promise<ClosedCertificateSummary[]> {
  const prefix = `chilexpress-certificate:${serverEnv.carriers.chilexpress.environment}:closed:`;
  const rows: ClosedCertificate[] = [];
  let key: Record<string, unknown> | undefined;
  do {
    const out = await ddb().send(
      new ScanCommand({
        TableName: table("counters"),
        FilterExpression: "begins_with(#n, :p)",
        ExpressionAttributeNames: { "#n": "name" },
        ExpressionAttributeValues: { ":p": prefix },
        ExclusiveStartKey: key,
      }),
    );
    rows.push(...((out.Items ?? []) as ClosedCertificate[]));
    key = out.LastEvaluatedKey;
  } while (key && rows.length < 500);
  return rows
    .sort((a, b) => String(b.closedAt).localeCompare(String(a.closedAt)))
    .slice(0, limit)
    .map((c) => ({ certificateNumber: c.certificateNumber, closedAt: c.closedAt, pieces: c.pieces ?? 0, hasPdf: Boolean(c.pdfKey) }));
}
