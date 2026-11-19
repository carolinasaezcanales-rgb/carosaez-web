import type { OrderStatus } from "@/server/types";

/** Fila serializable de pedido para tablas del admin. */
export type OrderRow = {
  orderNumber: string;
  createdAt: string;
  status: OrderStatus;
  customerName: string;
  email: string;
  phone: string;
  region: string;
  comuna: string;
  address: string;
  items: number;
  itemsText: string;
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  payment: string;
  carrier: string;
  service: string;
  tracking: string;
};
