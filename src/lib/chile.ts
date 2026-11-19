/**
 * Datos y utilidades de Chile para el checkout: regiones y comunas,
 * RUT (módulo 11) y teléfono móvil (+56 9). Isomórfico: cliente y servidor.
 */

export type RegionId =
  | "AP"
  | "TA"
  | "AN"
  | "AT"
  | "CO"
  | "VS"
  | "RM"
  | "LI"
  | "ML"
  | "NB"
  | "BI"
  | "AR"
  | "LR"
  | "LL"
  | "AI"
  | "MA";

export type Region = {
  /** Código ISO 3166-2:CL sin prefijo. */
  id: RegionId;
  /** Numeral romano oficial (RM para la Metropolitana). */
  roman: string;
  name: string;
  comunas: readonly string[];
};

/** Las 16 regiones de Chile, de norte a sur, con sus 346 comunas. */
export const regions: readonly Region[] = [
  {
    id: "AP",
    roman: "XV",
    name: "Arica y Parinacota",
    comunas: ["Arica", "Camarones", "General Lagos", "Putre"],
  },
  {
    id: "TA",
    roman: "I",
    name: "Tarapacá",
    comunas: ["Alto Hospicio", "Camiña", "Colchane", "Huara", "Iquique", "Pica", "Pozo Almonte"],
  },
  {
    id: "AN",
    roman: "II",
    name: "Antofagasta",
    comunas: [
      "Antofagasta",
      "Calama",
      "María Elena",
      "Mejillones",
      "Ollagüe",
      "San Pedro de Atacama",
      "Sierra Gorda",
      "Taltal",
      "Tocopilla",
    ],
  },
  {
    id: "AT",
    roman: "III",
    name: "Atacama",
    comunas: [
      "Alto del Carmen",
      "Caldera",
      "Chañaral",
      "Copiapó",
      "Diego de Almagro",
      "Freirina",
      "Huasco",
      "Tierra Amarilla",
      "Vallenar",
    ],
  },
  {
    id: "CO",
    roman: "IV",
    name: "Coquimbo",
    comunas: [
      "Andacollo",
      "Canela",
      "Combarbalá",
      "Coquimbo",
      "Illapel",
      "La Higuera",
      "La Serena",
      "Los Vilos",
      "Monte Patria",
      "Ovalle",
      "Paihuano",
      "Punitaqui",
      "Río Hurtado",
      "Salamanca",
      "Vicuña",
    ],
  },
  {
    id: "VS",
    roman: "V",
    name: "Valparaíso",
    comunas: [
      "Algarrobo",
      "Cabildo",
      "Calera",
      "Calle Larga",
      "Cartagena",
      "Casablanca",
      "Catemu",
      "Concón",
      "El Quisco",
      "El Tabo",
      "Hijuelas",
      "Isla de Pascua",
      "Juan Fernández",
      "La Cruz",
      "La Ligua",
      "Limache",
      "Llaillay",
      "Los Andes",
      "Nogales",
      "Olmué",
      "Panquehue",
      "Papudo",
      "Petorca",
      "Puchuncaví",
      "Putaendo",
      "Quillota",
      "Quilpué",
      "Quintero",
      "Rinconada",
      "San Antonio",
      "San Esteban",
      "San Felipe",
      "Santa María",
      "Santo Domingo",
      "Valparaíso",
      "Villa Alemana",
      "Viña del Mar",
      "Zapallar",
    ],
  },
  {
    id: "RM",
    roman: "RM",
    name: "Metropolitana de Santiago",
    comunas: [
      "Alhué",
      "Buin",
      "Calera de Tango",
      "Cerrillos",
      "Cerro Navia",
      "Colina",
      "Conchalí",
      "Curacaví",
      "El Bosque",
      "El Monte",
      "Estación Central",
      "Huechuraba",
      "Independencia",
      "Isla de Maipo",
      "La Cisterna",
      "La Florida",
      "La Granja",
      "La Pintana",
      "La Reina",
      "Lampa",
      "Las Condes",
      "Lo Barnechea",
      "Lo Espejo",
      "Lo Prado",
      "Macul",
      "Maipú",
      "María Pinto",
      "Melipilla",
      "Ñuñoa",
      "Padre Hurtado",
      "Paine",
      "Pedro Aguirre Cerda",
      "Peñaflor",
      "Peñalolén",
      "Pirque",
      "Providencia",
      "Pudahuel",
      "Puente Alto",
      "Quilicura",
      "Quinta Normal",
      "Recoleta",
      "Renca",
      "San Bernardo",
      "San Joaquín",
      "San José de Maipo",
      "San Miguel",
      "San Pedro",
      "San Ramón",
      "Santiago",
      "Talagante",
      "Tiltil",
      "Vitacura",
    ],
  },
  {
    id: "LI",
    roman: "VI",
    name: "Libertador General Bernardo O'Higgins",
    comunas: [
      "Chépica",
      "Chimbarongo",
      "Codegua",
      "Coinco",
      "Coltauco",
      "Doñihue",
      "Graneros",
      "La Estrella",
      "Las Cabras",
      "Litueche",
      "Lolol",
      "Machalí",
      "Malloa",
      "Marchigüe",
      "Mostazal",
      "Nancagua",
      "Navidad",
      "Olivar",
      "Palmilla",
      "Paredones",
      "Peralillo",
      "Peumo",
      "Pichidegua",
      "Pichilemu",
      "Placilla",
      "Pumanque",
      "Quinta de Tilcoco",
      "Rancagua",
      "Rengo",
      "Requínoa",
      "San Fernando",
      "San Vicente",
      "Santa Cruz",
    ],
  },
  {
    id: "ML",
    roman: "VII",
    name: "Maule",
    comunas: [
      "Cauquenes",
      "Chanco",
      "Colbún",
      "Constitución",
      "Curepto",
      "Curicó",
      "Empedrado",
      "Hualañé",
      "Licantén",
      "Linares",
      "Longaví",
      "Maule",
      "Molina",
      "Parral",
      "Pelarco",
      "Pelluhue",
      "Pencahue",
      "Rauco",
      "Retiro",
      "Río Claro",
      "Romeral",
      "Sagrada Familia",
      "San Clemente",
      "San Javier",
      "San Rafael",
      "Talca",
      "Teno",
      "Vichuquén",
      "Villa Alegre",
      "Yerbas Buenas",
    ],
  },
  {
    id: "NB",
    roman: "XVI",
    name: "Ñuble",
    comunas: [
      "Bulnes",
      "Chillán",
      "Chillán Viejo",
      "Cobquecura",
      "Coelemu",
      "Coihueco",
      "El Carmen",
      "Ninhue",
      "Ñiquén",
      "Pemuco",
      "Pinto",
      "Portezuelo",
      "Quillón",
      "Quirihue",
      "Ránquil",
      "San Carlos",
      "San Fabián",
      "San Ignacio",
      "San Nicolás",
      "Treguaco",
      "Yungay",
    ],
  },
  {
    id: "BI",
    roman: "VIII",
    name: "Biobío",
    comunas: [
      "Alto Biobío",
      "Antuco",
      "Arauco",
      "Cabrero",
      "Cañete",
      "Chiguayante",
      "Concepción",
      "Contulmo",
      "Coronel",
      "Curanilahue",
      "Florida",
      "Hualpén",
      "Hualqui",
      "Laja",
      "Lebu",
      "Los Álamos",
      "Los Ángeles",
      "Lota",
      "Mulchén",
      "Nacimiento",
      "Negrete",
      "Penco",
      "Quilaco",
      "Quilleco",
      "San Pedro de la Paz",
      "San Rosendo",
      "Santa Bárbara",
      "Santa Juana",
      "Talcahuano",
      "Tirúa",
      "Tomé",
      "Tucapel",
      "Yumbel",
    ],
  },
  {
    id: "AR",
    roman: "IX",
    name: "La Araucanía",
    comunas: [
      "Angol",
      "Carahue",
      "Cholchol",
      "Collipulli",
      "Cunco",
      "Curacautín",
      "Curarrehue",
      "Ercilla",
      "Freire",
      "Galvarino",
      "Gorbea",
      "Lautaro",
      "Loncoche",
      "Lonquimay",
      "Los Sauces",
      "Lumaco",
      "Melipeuco",
      "Nueva Imperial",
      "Padre Las Casas",
      "Perquenco",
      "Pitrufquén",
      "Pucón",
      "Purén",
      "Renaico",
      "Saavedra",
      "Temuco",
      "Teodoro Schmidt",
      "Toltén",
      "Traiguén",
      "Victoria",
      "Vilcún",
      "Villarrica",
    ],
  },
  {
    id: "LR",
    roman: "XIV",
    name: "Los Ríos",
    comunas: [
      "Corral",
      "Futrono",
      "La Unión",
      "Lago Ranco",
      "Lanco",
      "Los Lagos",
      "Máfil",
      "Mariquina",
      "Paillaco",
      "Panguipulli",
      "Río Bueno",
      "Valdivia",
    ],
  },
  {
    id: "LL",
    roman: "X",
    name: "Los Lagos",
    comunas: [
      "Ancud",
      "Calbuco",
      "Castro",
      "Chaitén",
      "Chonchi",
      "Cochamó",
      "Curaco de Vélez",
      "Dalcahue",
      "Fresia",
      "Frutillar",
      "Futaleufú",
      "Hualaihué",
      "Llanquihue",
      "Los Muermos",
      "Maullín",
      "Osorno",
      "Palena",
      "Puerto Montt",
      "Puerto Octay",
      "Puerto Varas",
      "Puqueldón",
      "Purranque",
      "Puyehue",
      "Queilén",
      "Quellón",
      "Quemchi",
      "Quinchao",
      "Río Negro",
      "San Juan de la Costa",
      "San Pablo",
    ],
  },
  {
    id: "AI",
    roman: "XI",
    name: "Aysén del General Carlos Ibáñez del Campo",
    comunas: [
      "Aysén",
      "Chile Chico",
      "Cisnes",
      "Cochrane",
      "Coyhaique",
      "Guaitecas",
      "Lago Verde",
      "O'Higgins",
      "Río Ibáñez",
      "Tortel",
    ],
  },
  {
    id: "MA",
    roman: "XII",
    name: "Magallanes y de la Antártica Chilena",
    comunas: [
      "Antártica",
      "Cabo de Hornos",
      "Laguna Blanca",
      "Natales",
      "Porvenir",
      "Primavera",
      "Punta Arenas",
      "Río Verde",
      "San Gregorio",
      "Timaukel",
      "Torres del Paine",
    ],
  },
];

/** Región donde operan el envío express y el retiro coordinado. */
export const METROPOLITAN_REGION: RegionId = "RM";

const regionById = new Map<string, Region>(regions.map((region) => [region.id, region]));

export function getRegion(id: string | undefined) {
  return id ? regionById.get(id) : undefined;
}

export function isRegionId(id: string): id is RegionId {
  return regionById.has(id);
}

/** Nombre para mostrar: "Región Metropolitana de Santiago", "Región de Valparaíso"… */
export function regionLabel(id: string | undefined) {
  const region = getRegion(id);
  if (!region) return "";
  if (region.id === "RM") return `Región ${region.name}`;
  if (region.id === "LI" || region.id === "ML" || region.id === "BI") return `Región del ${region.name}`;
  return `Región de ${region.name}`;
}

export function isComunaOf(regionId: string, comuna: string) {
  return getRegion(regionId)?.comunas.includes(comuna) ?? false;
}

// ——— RUT ———

/** Deja solo dígitos y un dígito verificador K final, en mayúscula. */
export function cleanRut(value: string) {
  const raw = value.replace(/[^0-9kK]/g, "").toUpperCase();
  if (raw.length === 0) return "";
  // La K solo puede ser el dígito verificador.
  const body = raw.slice(0, -1).replace(/K/g, "");
  return (body + raw.slice(-1)).replace(/^0+/, "").slice(0, 9);
}

/** Dígito verificador por módulo 11. */
export function rutCheckDigit(body: string) {
  let sum = 0;
  let multiplier = 2;
  for (let index = body.length - 1; index >= 0; index -= 1) {
    sum += Number(body[index]) * multiplier;
    multiplier = multiplier === 7 ? 2 : multiplier + 1;
  }
  const result = 11 - (sum % 11);
  if (result === 11) return "0";
  if (result === 10) return "K";
  return String(result);
}

export function isValidRut(value: string) {
  const clean = cleanRut(value);
  if (clean.length < 7) return false;
  const body = clean.slice(0, -1);
  const digit = clean.slice(-1);
  if (!/^\d+$/.test(body)) return false;
  return rutCheckDigit(body) === digit;
}

/** "123456785" → "12.345.678-5". Deja el texto tal cual si es demasiado corto. */
export function formatRut(value: string) {
  const clean = cleanRut(value);
  if (clean.length < 2) return clean;
  const body = clean.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${body}-${clean.slice(-1)}`;
}

// ——— Teléfono móvil ———

/** Extrae los 8 dígitos de un celular chileno desde cualquier formato (+56 9…, 9…, 8 dígitos). */
export function mobileDigits(value: string) {
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("569") && digits.length >= 11) digits = digits.slice(3);
  else if (digits.startsWith("9") && digits.length === 9) digits = digits.slice(1);
  return digits.slice(0, 8);
}

/** "12345678" → "1234 5678" (lo que va después del prefijo +56 9). */
export function formatMobile(value: string) {
  const digits = mobileDigits(value);
  return digits.length > 4 ? `${digits.slice(0, 4)} ${digits.slice(4)}` : digits;
}

export function isValidMobile(value: string) {
  return mobileDigits(value).length === 8;
}

/** Número completo para mostrar: "+56 9 1234 5678". */
export function fullMobile(value: string) {
  return `+56 9 ${formatMobile(value)}`;
}
