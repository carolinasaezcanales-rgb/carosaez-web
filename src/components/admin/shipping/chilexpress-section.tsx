import type { Order } from "@/server/types";
import { addressIssues, integrationInfo, loadSenderIssues } from "./server";
import { shipmentView } from "./model";
import { ShippingPanel } from "./shipping-panel";

/** Panel «Envío Chilexpress» del detalle de pedido (servidor: modo real, remitente y revisión de la dirección). */
export async function ChilexpressSection({ order }: { order: Order }) {
  const view = shipmentView(order);
  const sender = await loadSenderIssues().catch(() => null);
  const checks = [...(sender?.issues ?? []), ...addressIssues(order)];
  return (
    <ShippingPanel
      orderNumber={order.orderNumber}
      orderStatus={order.status}
      serviceName={order.shipment.serviceName}
      view={view}
      integration={integrationInfo()}
      checks={checks}
    />
  );
}
