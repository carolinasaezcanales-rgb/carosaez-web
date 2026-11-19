import type { Tone } from "@/components/admin/status";
import type { CommissionStatus, SellerStatus, WithdrawalStatus } from "@/server/types";

export const sellerStatusMeta: Record<SellerStatus, { label: string; tone: Tone }> = {
  active: { label: "Activa", tone: "ok" },
  pending: { label: "En proceso", tone: "warn" },
  suspended: { label: "Suspendida", tone: "bad" },
};

export const commissionStatusMeta: Record<CommissionStatus, { label: string; tone: Tone }> = {
  pending: { label: "Por abonar", tone: "info" },
  available: { label: "Disponible", tone: "gold" },
  paid: { label: "Pagada", tone: "ok" },
  void: { label: "Anulada", tone: "neutral" },
};

export const withdrawalStatusMeta: Record<WithdrawalStatus, { label: string; tone: Tone }> = {
  requested: { label: "Solicitado", tone: "warn" },
  paid: { label: "Pagado", tone: "ok" },
  rejected: { label: "Rechazado", tone: "bad" },
};

export const deviceLabels: Record<string, string> = { mobile: "Móvil", desktop: "Escritorio", tablet: "Tablet", bot: "Bot" };

export const accountTypeLabels: Record<string, string> = { corriente: "Cuenta corriente", vista: "Cuenta vista", ahorro: "Cuenta de ahorro", rut: "Cuenta RUT" };

/** Etiquetas de las acciones de auditoría del programa. */
export const auditLabels: Record<string, string> = {
  "seller.create": "Registro iniciado",
  "seller.update": "Datos actualizados",
  "seller.status": "Cambio de estado",
  "seller.notes": "Notas internas editadas",
  "seller.welcome.resend": "Bienvenida reenviada",
  "seller.bank.add": "Cuenta bancaria agregada",
  "seller.bank.remove": "Cuenta bancaria eliminada",
  "seller.bank.default": "Cuenta predeterminada cambiada",
  "seller.settings.save": "Ajustes del programa guardados",
  "seller.invite.rotate": "Enlace de registro renovado",
  "seller.commission.create": "Comisión creada",
  "seller.commission.status": "Comisión: cambio de estado",
  "seller.commission.void": "Comisión anulada a mano",
  "seller.commission.blocked": "Cambio de comisión bloqueado",
  "seller.withdrawal.request": "Retiro solicitado",
  "seller.withdrawal.paid": "Retiro pagado",
  "seller.withdrawal.rejected": "Retiro rechazado",
};

export const RULES = [
  "La comisión se calcula sobre el valor de los productos después de descuentos, sin envío.",
  "Nace como saldo por abonar cuando el pedido se paga y pasa a disponible cuando el pedido se entrega.",
  "Si el pedido se cancela o se reembolsa, la comisión se anula.",
  "Las autoventas (misma persona o misma conexión que la vendedora) no ganan comisión.",
  "Solo se puede retirar con al menos una venta entregada, desde el monto mínimo y hasta el saldo disponible.",
  "Gana la última atribución: si la clienta abre enlaces de dos vendedoras, la comisión es de la última.",
] as const;
