"use client";

import { createSerializer, parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs";
import {
  categoryValues,
  collectionValues,
  materialValues,
  priceValues,
  sortValues,
  toneValues,
} from "@/components/shop/filters";

/**
 * Estado de la tienda en la URL. Estas claves se enlazan desde todo el sitio
 * (/joyas?categoria=aros, ?material=plata-925, ?orden=novedades, ?q=plata).
 */
export const shopSearchParams = {
  categoria: parseAsStringLiteral(categoryValues).withOptions({ history: "push" }),
  material: parseAsStringLiteral(materialValues),
  tono: parseAsStringLiteral(toneValues),
  coleccion: parseAsStringLiteral(collectionValues),
  precio: parseAsStringLiteral(priceValues),
  orden: parseAsStringLiteral(sortValues),
  q: parseAsString.withDefault(""),
};

/** Construye URLs reales de la tienda (para enlaces rastreables y abrir en otra pestaña). */
export const serializeShop = createSerializer(shopSearchParams);

export function useShopFilters() {
  return useQueryStates(shopSearchParams, { scroll: false });
}

export type ShopFiltersSetter = ReturnType<typeof useShopFilters>[1];
