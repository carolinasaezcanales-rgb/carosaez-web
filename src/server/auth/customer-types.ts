/** Tipos seguros para el cliente (sin tokens ni datos internos). */
export type SavedAddress = {
  id: string;
  label?: string;
  region: string;
  comuna: string;
  address: string;
  apartment?: string;
  notes?: string;
  default?: boolean;
};

export type CustomerProfile = {
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  rut: string;
  addresses: SavedAddress[];
  marketingOptIn: boolean;
  memberSince?: string;
};

export type ActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? object : { data: T }))
  | { ok: false; message: string; errors?: Record<string, string> };
