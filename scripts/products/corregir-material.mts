/**
 * Datos confirmados por la dueña (1-nov-2026): el baño de las piezas doradas es de oro; la plata 925 (Hilo de Estrellas)
 * lleva baño de oro de 5 micras; todo es diseño italiano. Tamaños: estimados de las fotos con la tabla azul (cm) → «aprox.».
 */
import { getProduct, saveProduct } from "@/server/repos/products";

type Fix = { slug: string; material: string; materialDetail: string; size?: string; description?: (d: string) => string; tagline?: (t: string) => string; extra?: Partial<{ material: string }> };
const goldSteel = (d: string) => d.replace(/ en acabado dorado/g, " con baño de oro").replace(/ con acabado dorado/g, " con baño de oro");
const fixes: Fix[] = [
  { slug: "aros-trebol-noche", material: "acero-quirurgico", materialDetail: "Acero quirúrgico con baño de oro, hipoalergénico", size: "Aprox. 8 mm de ancho", description: goldSteel },
  { slug: "aros-corazon-de-mar", material: "acero-quirurgico", materialDetail: "Acero quirúrgico con baño de oro, hipoalergénico", size: "Aprox. 7 mm de ancho", description: goldSteel },
  { slug: "aros-doble-corazon", material: "acero-quirurgico", materialDetail: "Acero quirúrgico con baño de oro, hipoalergénico", size: "Aprox. 1,5 × 1,3 cm", description: goldSteel },
  { slug: "aros-hilo-de-estrellas", material: "plata-925-bano-oro", materialDetail: "Plata 925 con baño de oro de 5 micras y circonias", description: (d) => d.replace("Plata 925 con acabado dorado", "Plata 925 con baño de oro de 5 micras") },
  { slug: "aros-estrella-polar", material: "acero-quirurgico", materialDetail: "Acero quirúrgico con baño de oro, hipoalergénico", size: "Aprox. 1 cm", description: goldSteel },
  { slug: "aros-flor-de-rocio", material: "acero-quirurgico", materialDetail: "Acero quirúrgico con baño de oro, hipoalergénico", size: "Argolla de aprox. 1 cm de diámetro", description: goldSteel },
  { slug: "aros-estrella-de-mar", material: "acero-quirurgico", materialDetail: "Acero quirúrgico con baño de oro, hipoalergénico", size: "Aprox. 3 cm", description: goldSteel },
  {
    slug: "aros-estrella-centelleo", material: "acero-quirurgico", materialDetail: "Acero quirúrgico hipoalergénico, tono plateado", size: "Aprox. 1 cm",
    // Es la misma estrella de ocho puntas de «Estrella Polar», en plateado.
    description: (d) => d.replace("forma de estrella de cuatro puntas, de líneas suaves y bordes con pequeños granos de metal. En el centro llevan circonias diminutas que atrapan la luz en cada movimiento.", "forma de estrella de ocho puntas, de líneas finas y bordes delicadamente punteados. En el centro llevan una circonia más grande rodeada de cuatro pequeñas que atrapan la luz en cada movimiento."),
    tagline: (t) => t.replace("cuatro puntas", "ocho puntas"),
  },
  { slug: "aros-estrella-de-mar-plata", material: "acero-quirurgico", materialDetail: "Acero quirúrgico hipoalergénico, tono plateado", size: "Aprox. 3 cm" },
];

for (const f of fixes) {
  const p = await getProduct(f.slug);
  if (!p) { console.log("no existe", f.slug); continue; }
  const keep = p.details.filter((d) => !["Material", "Tamaño", "Origen del diseño", "Colección"].includes(d.label));
  const get = (label: string) => p.details.find((d) => d.label === label);
  const design = keep.find((d) => d.label === "Diseño");
  const rest = keep.filter((d) => d.label !== "Diseño");
  const details = [
    { label: "Material", value: f.materialDetail },
    ...(design ? [{ label: "Diseño", value: design.value.replace(/\s*\(aprox\. 1 cm\)/, "") }] : []),
    ...(f.size ? [{ label: "Tamaño", value: f.size }] : []),
    ...rest,
    { label: "Origen del diseño", value: "Diseñado en Italia" },
    ...(get("Colección") ? [get("Colección")!] : []),
  ];
  const next = { ...p, material: f.material, details, description: f.description ? f.description(p.description) : p.description, tagline: f.tagline ? f.tagline(p.tagline) : p.tagline };
  await saveProduct(next, "datos confirmados por la dueña");
  console.log("ok", f.slug, "|", next.details.map((d) => `${d.label}: ${d.value}`).join(" · "));
}
