import {
  Activity,
  BadgeDollarSign,
  Boxes,
  FolderHeart,
  Gem,
  Handshake,
  Image as ImageIcon,
  LayoutDashboard,
  LifeBuoy,
  Mail,
  Megaphone,
  Package,
  ShoppingBag,
  Percent,
  Settings,
  Truck,
  Users,
  type LucideIcon,
} from "lucide-react";

export type AdminNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Coincidencia exacta (solo el Panel). */
  exact?: boolean;
  description?: string;
};

export type AdminNavGroup = { label: string; items: AdminNavItem[] };

/** Navegación del admin. La mantiene ADMIN-A; las rutas de catálogo/marketing las implementa ADMIN-B. */
export const adminNav: AdminNavGroup[] = [
  {
    label: "Operación",
    items: [
      { href: "/admin", label: "Panel", icon: LayoutDashboard, exact: true, description: "Resumen del periodo" },
      { href: "/admin/pedidos", label: "Pedidos", icon: Package, description: "Ventas y estados" },
      { href: "/admin/envios", label: "Envíos", icon: Truck, description: "Despachos y seguimiento" },
      { href: "/admin/clientes", label: "Clientes", icon: Users, description: "Compradoras y compradores" },
      { href: "/admin/soporte", label: "Soporte", icon: LifeBuoy, description: "Consultas de clientas y respuestas" },
    ],
  },
  {
    label: "Catálogo",
    items: [
      { href: "/admin/productos", label: "Productos", icon: Gem, description: "Fichas y precios" },
      { href: "/admin/precios", label: "Precios", icon: BadgeDollarSign, description: "Costos, márgenes y precio sugerido" },
      { href: "/admin/inventario", label: "Inventario", icon: Boxes, description: "Stock por variante" },
      { href: "/admin/colecciones", label: "Colecciones", icon: FolderHeart, description: "Agrupaciones" },
    ],
  },
  {
    label: "Marketing",
    items: [
      { href: "/admin/descuentos", label: "Descuentos", icon: Percent, description: "Códigos y promociones" },
      { href: "/admin/revendedoras", label: "Revendedoras", icon: Handshake, description: "Programa de vendedoras, ventas y retiros" },
      { href: "/admin/newsletter", label: "Newsletter", icon: Megaphone, description: "Suscriptores y campañas" },
      { href: "/admin/carritos", label: "Carritos", icon: ShoppingBag, description: "Bolsas abandonadas y recuperación" },
      { href: "/admin/correos", label: "Correos", icon: Mail, description: "Plantillas y registro" },
      { href: "/admin/visitas", label: "Visitas", icon: Activity, description: "De dónde entran y qué miran" },
      { href: "/admin/medios", label: "Medios", icon: ImageIcon, description: "Biblioteca de imágenes" },
    ],
  },
  {
    label: "Tienda",
    items: [{ href: "/admin/ajustes", label: "Ajustes", icon: Settings, description: "Envíos, stock y datos" }],
  },
];

export const adminNavFlat: AdminNavItem[] = adminNav.flatMap((g) => g.items);

export function isActive(item: AdminNavItem, pathname: string) {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}
