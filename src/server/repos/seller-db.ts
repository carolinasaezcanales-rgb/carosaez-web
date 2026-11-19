/** Utilidades internas de los repos del programa de vendedoras (tablas nuevas: error claro si aún no existen). */
import { RepoError } from "./errors";

export const isTableMissing = (error: unknown) => (error as { name?: string })?.name === "ResourceNotFoundException";

/** Ejecuta una operación de DynamoDB; si la tabla no existe en AWS, lanza un RepoError entendible. */
export async function guardTables<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (isTableMissing(error)) {
      throw new RepoError(
        "Las tablas del programa de vendedoras todavía no existen en AWS (carosaez-sellers, -seller-events, -seller-commissions, -seller-withdrawals). Las crea la infraestructura: deploy/aws/infra/create-seller-tables.sh.",
        "tables_missing",
      );
    }
    throw error;
  }
}
