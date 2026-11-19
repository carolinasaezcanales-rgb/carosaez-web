# API del programa de vendedoras (agente A1)

Contrato de negocio: `docs/contrato-revendedoras-luma-analitica.md`. Todo es solo servidor. Los repos lanzan `RepoError` (`code`: `not_found`, `validation`, `seller_exists`, `tables_missing`, `conflict`, `invalid_transition`...) y `WithdrawalError` (extiende `RepoError`, su `.message` sale en español para mostrarlo tal cual).

## Tipos (`@/server/types`)
`Seller`, `SellerStatus`, `SellerBankAccount`, `SellerEvent`, `Attribution`, `Commission`, `CommissionStatus`, `Withdrawal`, `WithdrawalStatus`, `SellerProgramSettings`, `VisitEvent`, `Order.attribution?`. `MailKind` gana `seller_otp | seller_welcome | seller_withdrawal_paid`.

## Reglas puras: `@/server/sellers/rules` (sin AWS)
```ts
commissionAmount(base: number, rate: number): number              // Math.floor(base*rate); 39990 al 5 % = 1999
commissionBase(order: Pick<Order,"lines"|"subtotal"|"discount">): number   // líneas - descuento, SIN envío, >= 0
commissionStatusForOrder(status: OrderStatus): CommissionStatus | null     // paid/preparing/shipped->pending, delivered->available, cancelled/refunded->void, resto null
commissionId(orderNumber): string                                   // "COM-<orderNumber>"
buildCommission({ order, sellerSlug, sellerEmail, rate, attribution, selfPurchase?, now }): Commission
   // nace "pending"; si selfPurchase => status "void", flag "autoventa", amount 0
walletFrom(commissions, withdrawals): Wallet
   // Wallet = { pending, available, requested, withdrawn, lifetime, hasReleased }
   // available = (available+paid comisiones) - (retiros requested+paid), min 0
canWithdraw(wallet, amount, { enabled, minWithdrawal }): { ok:true } | { ok:false, code, message }
   // code: disabled | invalid_amount | no_released_sale | below_minimum | above_available
isSelfPurchase({ buyerEmail, sellerEmail, buyerIpHash?, sellerClickIpHashes? }): boolean
maskIp(ip): string            // "190.45.x.x" / IPv6 "2800:370::x"
hashIp(ip, salt): string      // sha256 hex, 32 caracteres
hashUa(ua, salt?): string     // 16 caracteres
deviceFromUa(ua): "mobile"|"desktop"|"tablet"|"bot"
slugifyName(name): string     // "María Peñaloza" -> "maria-penaloza"
validateBankAccount(input): string | null   // mensaje de error o null
isValidAccountNumber(v), cleanAccountNumber(v)
// constantes: DEFAULT_RATE 0.05, DEFAULT_MIN_WITHDRAWAL 5000, DEFAULT_COOKIE_DAYS 30, MAX_BANK_ACCOUNTS 3, IP_MATCH_DAYS 7, EVENT_TTL_DAYS 400
```

## `@/server/repos/sellers`
```ts
getSellerByEmail(email): Promise<Seller|null>
getSellerBySlug(slug): Promise<Seller|null>
getSellerBySub(sub): Promise<Seller|null>
listSellers({ status?, limit? }): Promise<Seller[]>                 // más recientes primero
generateSlug(name): Promise<string>                                 // "maria-gonzalez-4f2", único
createSeller(input: NewSeller, actor?): Promise<Seller>             // status "pending" por defecto; seller_exists si el correo ya existe
updateSeller(email, patch: SellerPatch, actor?): Promise<Seller>    // name, phone, city, region, rut, status, cognitoSub, activatedAt, lastLoginAt, notes
addBankAccount(email, { bank, accountType, accountNumber, holderName, holderRut, email, isDefault? }, actor?): Promise<SellerBankAccount>  // máx. 3, RUT módulo 11
removeBankAccount(email, accountId, actor?): Promise<void>
setDefaultBankAccount(email, accountId, actor?): Promise<void>
getProgramSettings(): Promise<SellerProgramSettings>                // crea defaults + token de 24 caracteres la primera vez (settings, clave "sellers")
saveProgramSettings(patch: { enabled?, rate?, minWithdrawal?, cookieDays? }, actor?): Promise<SellerProgramSettings>
rotateInviteToken(actor?): Promise<string>
isInviteTokenValid(token): Promise<boolean>                         // tiempo constante; false si el programa está deshabilitado
sellerLink(slug, base="https://carosaez.cl"): string                // https://carosaez.cl/r/<slug>
inviteLink(token, base=APP_URL): string                             // <base>/vendedoras/unete/<token>
```

## `@/server/repos/seller-ledger`
```ts
// Clics
recordSellerEvent(event: Omit<SellerEvent,"sk"|"ttl"|"kind">): Promise<SellerEvent>   // pone sk y ttl (400 d)
listSellerEvents(slug, { limit?, since? }): Promise<SellerEvent[]>      // recientes primero
eventsByIp(ipHash, { since?, limit? }): Promise<SellerEvent[]>          // de cualquier vendedora (GSI byIp)
countSellerEvents(slug, sinceIso): Promise<number>
// Comisiones
getCommission(id), getCommissionByOrder(orderNumber): Promise<Commission|null>
createCommission(commission): Promise<{ commission: Commission; created: boolean }>   // idempotente por id; no pisa la existente
setCommissionStatusForOrder(orderNumber, status, patch?: { voidReason?, availableAt?, paidAt?, withdrawalId? }, actor?): Promise<Commission|null>
   // null si el pedido no tiene comisión. Idempotente. Transiciones: pending->available|void, available->void|paid. paid y void son finales:
   // un cambio no permitido NO lanza, deja auditoría "seller.commission.blocked" y devuelve la comisión actual.
listCommissions({ sellerSlug?, status?, limit? }): Promise<Commission[]>
// Retiros
walletFor(slug): Promise<Wallet>
requestWithdrawal({ sellerSlug, amount, accountId? }, actor?): Promise<Withdrawal>   // lanza WithdrawalError (mensaje en español); transaccional anti doble retiro
resolveWithdrawal(id, "paid"|"rejected", actor, transferRef?, note?, { notify? }): Promise<Withdrawal>
   // paid: marca comisiones available como paid (FIFO) hasta cubrir el monto y envía el correo seller_withdrawal_paid (notify:false lo evita)
getWithdrawal(id), listWithdrawals({ sellerSlug?, status?, limit? })
// Agregados
sellerStats(slug): Promise<SellerStats>      // clicks7, clicks30, uniqueVisitors30, lastClickAt, topProducts, sales{count,base,commission}, commissions por estado, withdrawals por estado, wallet
programStats(): Promise<ProgramStats>        // sellers por estado, clicks7/30, sales, commissions/withdrawals por estado ({count,amount}), topSellers
```
`WithdrawalError.code`: `seller_inactive`, `no_bank_account`, `conflict` y los de `canWithdraw`.

## Autenticación: `@/server/auth/seller` (+ `seller-actions`, `seller-shared`, `seller-types`, `seller-profile`)
```ts
// seller.ts (servidor; usa cookies())
isSellerAuthConfigured(): boolean            // Cognito configurado, o modo OTP de desarrollo (solo local sin COGNITO_SELLER_*)
isSellerCognitoConfigured(), isSellerDevOtp()
requestSellerOtp(email): Promise<SellerOtpRequestResult>   // { ok:true, resendIn, message, devCode? } | { ok:false, code, message }
verifySellerOtp(email, code): Promise<SellerOtpVerifyResult> // { ok:true, email, slug, name, status, activated } | { ok:false, code, message, attemptsLeft? }
   // Correcto => cookies de sesión; si estaba "pending" => "active" + activatedAt + correo de bienvenida.
getSellerSession(): Promise<{ email, sub } | null>
getCurrentSeller(): Promise<Seller | null>   // ficha completa si hay sesión y está "active"
requireSeller(): Promise<Seller>             // redirect a /vendedoras/ingresar si no hay sesión o no está activa
signOutSeller(): Promise<void>
deleteSellerCognitoUser(email): Promise<void>
SELLER_LOGIN_PATH = "/vendedoras/ingresar"

// seller-actions.ts ("use server"; llamables desde componentes cliente)
requestSellerOtpAction({ email }): Promise<SellerOtpRequestResult>
verifySellerOtpAction({ email, code }): Promise<SellerOtpVerifyResult>
registerSellerAction({ name, email, phone, city, region, rut?, inviteToken }): Promise<SellerActionResult<{ email, resendIn, message, devCode? }>>
   // errors?: Record<campo, mensaje>; code: invalid | invalid_invite | exists | suspended | rate_limited | unavailable
completeSellerSignup(email, code): Promise<SellerActionResult<{ slug, name, link }>>
signOutSellerAction(): Promise<{ ok: true }>
getMySellerProfileAction(): Promise<SellerProfile | null>

// seller-profile.ts
toSellerProfile(seller): SellerProfile       // sin cognitoSub/notes, números de cuenta enmascarados ("•••• 4821"), + link personal
```
Cookies: `cs_seller_session`, `cs_seller_at`, `cs_seller_otp`. Variables: `COGNITO_SELLER_POOL_ID`, `COGNITO_SELLER_CLIENT_ID`, `SELLER_OTP_LENGTH` (4), `SELLER_OTP_TABLE` (por defecto `carosaez-auth-otp-sellers`, solo para el eco de desarrollo con `DEV_OTP_ECHO=1`).

Modo desarrollo sin Cognito: con `COGNITO_SELLER_*` vacíos y fuera de producción, el código de 4 números se imprime en la consola del servidor y viaja en `devCode` (mostrarlo en la UI solo si viene). En producción `devCode` jamás existe.

Notas para la UI: `region` acepta el id de región (`RM`, `AR`...) o texto; se guarda el nombre legible. El teléfono se guarda como `+56 9 1234 5678`.

## Correos (`sendMail(kind, to, data)`)
| kind | data |
|---|---|
| `seller_otp` | `{ code, name?, minutes? }` |
| `seller_welcome` | `{ name?, slug, link?, ratePercent? }` (enlace por defecto `https://carosaez.cl/r/<slug>`) |
| `seller_withdrawal_paid` | `{ name?, amount, bank?, accountLast4?, transferRef?, paidAt? }` |

Vista previa en `/dev/correos` (datos en `previewMailData`).

## Verificación
```
node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/verify-sellers.mts        # reglas puras (51 comprobaciones)
node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/verify-sellers.mts --db   # + repos contra las tablas reales (95), limpia sus datos __test__
```
