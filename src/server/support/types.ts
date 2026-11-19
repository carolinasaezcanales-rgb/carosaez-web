/**
 * Centro de ayuda: tickets de consulta y sus mensajes.
 * Tabla carosaez-tickets (pk `T#<número>`, sk `T` para el ticket y `M#<fecha>#<id>` para cada mensaje),
 * índices byStatus (gsi1pk `S#<estado>`, gsi1sk updatedAt) y byCustomer (gsi2pk `C#<correo>`, gsi2sk createdAt).
 */
import type { TicketStatus, TicketTopic } from "@/lib/support";

export type { TicketStatus, TicketTopic };

export type TicketChannel = "web" | "contacto" | "admin";
export type TicketAuthor = "clienta" | "tienda" | "luma" | "sistema";

export type TicketAttachment = { key: string; name: string; contentType: string; size: number };

export type TicketMessage = {
  id: string;
  ticket: string;
  author: TicketAuthor;
  /** Nombre visible (clienta o quien responde). */
  authorName?: string;
  body: string;
  attachments?: TicketAttachment[];
  /** Nota interna del equipo: nunca se muestra a la clienta ni se envía por correo. */
  internal?: boolean;
  createdAt: string;
};

export type Ticket = {
  /** "AY-00012": clave de negocio. */
  number: string;
  status: TicketStatus;
  topic: TicketTopic;
  subject: string;
  customerEmail: string;
  customerName: string;
  customerPhone?: string;
  orderNumber?: string;
  channel: TicketChannel;
  /** Ruta del sitio desde la que se abrió (contexto para quien responde). */
  pagePath?: string;
  createdAt: string;
  updatedAt: string;
  lastMessageAt: string;
  lastCustomerAt?: string;
  lastAgentAt?: string;
  /** Primera respuesta de la tienda (métrica de servicio). */
  firstResponseAt?: string;
  resolvedAt?: string;
  messageCount: number;
  /** Mensajes de la clienta que la tienda aún no vio. */
  unreadAgent: number;
  /** Respuestas de la tienda que la clienta aún no abrió. */
  unreadCustomer: number;
  rating?: number;
  ratingComment?: string;
  ratedAt?: string;
};

export type TicketThread = { ticket: Ticket; messages: TicketMessage[] };
