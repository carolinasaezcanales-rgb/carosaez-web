/** Vista segura de la vendedora para el navegador (sin sub de Cognito ni notas internas; número de cuenta enmascarado). */
import { sellerLink } from "@/server/repos/sellers";
import type { Seller, SellerBankAccount } from "@/server/types";
import type { SellerBankAccountView, SellerProfile } from "./seller-types";

const SITE = "https://carosaez.cl";

export function toSellerProfile(seller: Seller): SellerProfile {
  const { cognitoSub: _sub, notes: _notes, bankAccounts, ...rest } = seller;
  const mask = (a: SellerBankAccount): SellerBankAccountView => {
    const { accountNumber, ...others } = a;
    return { ...others, accountNumberMasked: `•••• ${accountNumber.slice(-4)}` };
  };
  return { ...rest, bankAccounts: bankAccounts.map(mask), link: sellerLink(seller.slug, SITE) };
}
