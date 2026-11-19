export const recipientOptions = [
  { value: "para-mi", label: "Para mí" },
  { value: "mama", label: "Mamá" },
  { value: "pareja", label: "Pareja" },
  { value: "amiga", label: "Amiga" },
  { value: "hija", label: "Hija" },
  { value: "otra", label: "Otra persona" },
] as const;

export const budgetOptions = [
  { value: "hasta-15000", label: "Hasta $15.000" },
  { value: "15000-25000", label: "$15.000 a $25.000" },
  { value: "25000-40000", label: "$25.000 a $40.000" },
  { value: "sin-limite", label: "Sin límite" },
] as const;

export const styleOptions = [
  { value: "clasico", label: "Clásico" },
  { value: "delicado", label: "Delicado" },
  { value: "llamativo", label: "Llamativo" },
  { value: "no-se", label: "No sé" },
] as const;

export const occasionSuggestions = ["Cumpleaños", "Aniversario", "Día de la madre", "Para mí, un gusto", "Navidad", "Sin ocasión"];

export const SEEK_MIN = 20;
export const SEEK_MAX = 800;

export const loadingMessages = [
  "Luma está mirando tu estilo…",
  "Buscando joyas que te acompañen…",
  "Cuidando el presupuesto y los detalles…",
  "Ya casi, afinando la selección…",
];
