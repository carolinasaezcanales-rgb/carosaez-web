/**
 * Estado del código de acceso en PostgreSQL (`store.auth_otp`, un documento por correo). El contador de intentos vive
 * aquí y se incrementa de forma atómica antes de comparar: varias peticiones a la vez no consiguen intentos extra.
 */
import { postgres } from "@/server/postgres";
import type { OtpRecord } from "./otp";

/** Guarda el código recién enviado. Reemplaza al anterior de ese correo (que deja de servir). */
export async function putOtp(record: OtpRecord): Promise<void> {
  await postgres().query(
    `INSERT INTO store.auth_otp (document) VALUES ($1::jsonb)
     ON CONFLICT (email) DO UPDATE SET document = EXCLUDED.document`,
    [JSON.stringify(record)],
  );
}

/**
 * Cuenta un intento sobre el código pedido por ESTE navegador (`cid`) y devuelve el documento ya actualizado, o null
 * si no existe (se pidió otro, ya se usó o nunca hubo). Un tercero sin la cookie del desafío no puede gastar intentos.
 */
export async function countOtpAttempt(email: string, cid: string): Promise<OtpRecord | null> {
  const { rows } = await postgres().query(
    `UPDATE store.auth_otp
        SET document = jsonb_set(document, '{attempts}', to_jsonb(COALESCE((document->>'attempts')::int, 0) + 1))
      WHERE email = $1 AND document->>'cid' = $2
  RETURNING document`,
    [email, cid],
  );
  return (rows[0]?.document as OtpRecord | undefined) ?? null;
}

/** Usa el código (lo borra). Devuelve false si otra petición lo usó antes: un código sirve una sola vez. */
export async function consumeOtp(email: string, cid: string, codeHash: string): Promise<boolean> {
  const out = await postgres().query(
    `DELETE FROM store.auth_otp WHERE email = $1 AND document->>'cid' = $2 AND document->>'codeHash' = $3`,
    [email, cid, codeHash],
  );
  return out.rowCount === 1;
}

/** Borra el código pendiente de un correo (si no se pudo enviar, o al eliminar la cuenta). Con `cid`, solo ese pedido. */
export async function discardOtp(email: string, cid?: string): Promise<void> {
  await postgres().query(`DELETE FROM store.auth_otp WHERE email = $1 AND ($2::text IS NULL OR document->>'cid' = $2)`, [email, cid ?? null]);
}

let lastPurge = 0;

/**
 * Limpieza: borra los códigos vencidos hace más de un día (no se conservan correos de quien solo pidió un código).
 * Solo toca documentos escritos por este módulo (tienen `cid`); lo importado de la tienda anterior queda como está.
 * Como mucho una vez por hora; un fallo aquí nunca afecta al ingreso.
 */
export async function purgeExpiredOtps(now: number = Date.now()): Promise<void> {
  if (now - lastPurge < 60 * 60_000) return;
  lastPurge = now;
  try {
    await postgres().query(
      `DELETE FROM store.auth_otp
        WHERE document ? 'cid'
          AND CASE WHEN jsonb_typeof(document->'expiresAt') = 'number'
                   THEN (document->>'expiresAt')::numeric < $1 ELSE false END`,
      [Math.floor(now / 1000) - 24 * 60 * 60],
    );
  } catch {
    /* sin efecto: se reintenta en la próxima hora */
  }
}
