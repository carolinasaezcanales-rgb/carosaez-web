/** Bancos y entidades financieras de Chile donde se puede recibir una transferencia (para el portal de vendedoras). */
export const chileanBanks = [
  "BancoEstado",
  "Banco de Chile",
  "Banco Santander",
  "Banco BCI",
  "Scotiabank",
  "Banco Itaú",
  "Banco Falabella",
  "Banco Security",
  "Banco Ripley",
  "Banco Consorcio",
  "Banco BICE",
  "Banco Internacional",
  "HSBC",
  "Coopeuch",
  "Mercado Pago",
  "Tenpo",
  "Mach",
] as const;

export const accountTypeLabels = {
  corriente: "Cuenta corriente",
  vista: "Cuenta vista",
  ahorro: "Cuenta de ahorro",
  rut: "Cuenta RUT",
} as const;
