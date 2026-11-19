/** Motivos del formulario de contacto (compartidos entre el formulario y la Server Action). */
export const contactReasons = {
  producto: "Consulta de producto",
  pedido: "Estado de mi pedido",
  cambios: "Cambios y devoluciones",
  corporativo: "Pedidos corporativos",
  otro: "Otro",
} as const;

export type ContactReason = keyof typeof contactReasons;

export const contactReasonValues = Object.keys(contactReasons) as ContactReason[];

/** Motivos en los que pedimos (opcionalmente) el número de pedido. */
export const reasonsWithOrder: readonly ContactReason[] = ["pedido", "cambios"];

export type ContactField = "name" | "email" | "phone" | "reason" | "order" | "message";

/** Orden visual de los campos: se usa para enfocar el primer error. */
export const contactFieldOrder: readonly ContactField[] = ["name", "email", "phone", "reason", "order", "message"];

export const MESSAGE_MAX_LENGTH = 2000;
