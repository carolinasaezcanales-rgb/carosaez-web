/**
 * Acceso tipado al entorno del servidor. Local: `.env.local`. Producción: archivo
 * de entorno que el despliegue arma desde SSM Parameter Store (/carosaez/prod/*).
 * Nunca importar desde componentes cliente.
 */
const read = (name: string, fallback = "") => process.env[name] ?? fallback;

export const serverEnv = {
  region: read("AWS_REGION", "us-east-1"),
  appUrl: read("APP_URL", "http://localhost:3000"),
  isProduction: read("APP_ENV", process.env.NODE_ENV === "production" ? "production" : "local") === "production",
  tablePrefix: read("DDB_PREFIX", "carosaez"),
  sessionSecret: read("SESSION_SECRET"),

  mail: {
    from: read("SES_FROM", "Caro Sáez Joyas <hola@carosaez.cl>"),
    replyTo: read("SES_REPLY_TO", "hola@carosaez.cl"),
    adminInbox: read("ADMIN_NOTIFY_EMAIL", "hola@carosaez.cl"),
    configurationSet: read("SES_CONFIGURATION_SET"),
    /** En local los correos solo salen hacia estas direcciones (separadas por coma); vacío = bloquear. */
    localAllowlist: read("MAIL_LOCAL_ALLOWLIST", "peter@neuramorphic.ai").split(",").map((v) => v.trim()).filter(Boolean),
  },

  cognito: {
    adminPoolId: read("COGNITO_ADMIN_POOL_ID"),
    adminClientId: read("COGNITO_ADMIN_CLIENT_ID"),
    customerPoolId: read("COGNITO_CUSTOMER_POOL_ID"),
    customerClientId: read("COGNITO_CUSTOMER_CLIENT_ID"),
    /** Pool propio de vendedoras (OTP de 4 dígitos). Sin estos valores, en local se usa el OTP de desarrollo. */
    sellerPoolId: read("COGNITO_SELLER_POOL_ID"),
    sellerClientId: read("COGNITO_SELLER_CLIENT_ID"),
  },

  sellers: {
    otpLength: Number(read("SELLER_OTP_LENGTH", "4")) || 4,
    /** Tabla del estado del OTP (la escribe la Lambda del pool de vendedoras); solo se usa para el eco de desarrollo. */
    otpTable: read("SELLER_OTP_TABLE", `${read("DDB_PREFIX", "carosaez")}-auth-otp-sellers`),
  },

  /** API de Conversiones de Meta: el Pixel se crea en el Administrador de eventos y el token se genera en "Configuración". */
  meta: {
    pixelId: read("NEXT_PUBLIC_META_PIXEL_ID"),
    capiToken: read("META_CAPI_TOKEN"),
    /** Código de "Probar eventos" (solo para verificar; en producción normal va vacío). */
    testCode: read("META_CAPI_TEST_CODE"),
  },

  /** CDN de la tienda (`https://cdn.carosaez.cl`); vacío = todo sale del propio sitio. Lo decide `next.config.ts` al construir. */
  cdnUrl: (process.env.NEXT_PUBLIC_CDN_URL ?? "").trim().replace(/\/+$/, ""),

  media: {
    bucket: read("MEDIA_BUCKET"),
    /** Base pública de las imágenes subidas desde el admin (CloudFront /media/*). */
    baseUrl: process.env.DATABASE_URL ? "/media" : read("MEDIA_BASE_URL"),
  },

  webpay: {
    /** "integration" (tarjetas de prueba) | "production" (cobra de verdad). */
    environment: read("TBK_ENV", "integration") as "integration" | "production",
    commerceCode: read("TBK_COMMERCE_CODE"),
    apiKeySecret: read("TBK_API_KEY_SECRET"),
  },

  mercadopago: {
    /** Access token de la cuenta (credencial de PRODUCCIÓN: cada pago aprobado es dinero real). Vacío = Mercado Pago no se ofrece. */
    accessToken: read("MP_ACCESS_TOKEN").trim(),
    /** Clave secreta de Webhooks (panel de Mercado Pago). Con valor, el webhook exige la firma `x-signature`. */
    webhookSecret: read("MP_WEBHOOK_SECRET").trim(),
  },

  /** Generación de imágenes (Google Gemini). Solo servidor/scripts; la clave vive en .env.local o SSM, nunca en el código. */
  gemini: {
    apiKey: read("GEMINI_API_KEY"),
    imageModel: read("GEMINI_IMAGE_MODEL", "gemini-3-pro-image"),
  },

  carriers: {
    chilexpress: {
      coverageKey: read("CHILEXPRESS_COVERAGE_KEY"),
      ratesKey: read("CHILEXPRESS_RATES_KEY"),
      shippingKey: read("CHILEXPRESS_SHIPPING_KEY"),
      card: read("CHILEXPRESS_CARD_NUMBER"),
      origin: read("CHILEXPRESS_ORIGIN_COUNTY", "PROV"),
      /** "test" (testservices.wschilexpress.com) | "production" (services.wschilexpress.com). Por defecto sigue a APP_ENV. */
      environment: read("CHILEXPRESS_ENV", read("APP_ENV", process.env.NODE_ENV === "production" ? "production" : "local") === "production" ? "production" : "test") as "test" | "production",
      /** Ambiente solo del Cotizador (`rates/courier`): la clave de suscripción puede estar habilitada en "test" antes que en producción. Por defecto sigue a `environment`. */
      ratesEnvironment: read("CHILEXPRESS_RATES_ENV", "") as "" | "test" | "production",
      /** RUT de la empresa (sin puntos ni DV) que generó las OT; lo exige la consulta de seguimiento. */
      rut: read("CHILEXPRESS_RUT"),
    },
    bluex: {
      user: read("BLUEX_USER"),
      apiKey: read("BLUEX_API_KEY"),
      accountId: read("BLUEX_ACCOUNT_ID"),
      origin: read("BLUEX_ORIGIN_COMUNA", "PROVIDENCIA"),
      /** Token de 32 caracteres que entrega el ejecutivo de Blue Express. */
      token: read("BLUEX_TOKEN"),
      /** Dominio/cuenta registrada en Blue Express (campo `domain` del cotizador). */
      domain: read("BLUEX_DOMAIN"),
      baseUrl: read("BLUEX_BASE_URL", "https://eplin.api.blue.cl"),
      companyCode: read("BLUEX_COMPANY_CODE"),
      personCode: read("BLUEX_PERSON_CODE"),
    },
  },
} as const;
