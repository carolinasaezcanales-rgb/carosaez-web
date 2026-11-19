CREATE SCHEMA store;

CREATE TABLE store.audit (
    document jsonb NOT NULL CHECK (jsonb_typeof(document) = 'object'),
    "id" text GENERATED ALWAYS AS (document ->> 'id') STORED,
    PRIMARY KEY ("id")
);

CREATE INDEX ON store.audit ((document ->> 'entity'), (document ->> 'at'));

CREATE TABLE store.auth_otp_sellers (
    document jsonb NOT NULL CHECK (jsonb_typeof(document) = 'object'),
    "email" text GENERATED ALWAYS AS (document ->> 'email') STORED,
    PRIMARY KEY ("email")
);

CREATE TABLE store.auth_otp (
    document jsonb NOT NULL CHECK (jsonb_typeof(document) = 'object'),
    "email" text GENERATED ALWAYS AS (document ->> 'email') STORED,
    PRIMARY KEY ("email")
);

CREATE TABLE store.campaigns (
    document jsonb NOT NULL CHECK (jsonb_typeof(document) = 'object'),
    "id" text GENERATED ALWAYS AS (document ->> 'id') STORED,
    PRIMARY KEY ("id")
);

CREATE INDEX ON store.campaigns ((document ->> 'gsi1pk'), (document ->> 'createdAt'));

CREATE TABLE store.counters (
    document jsonb NOT NULL CHECK (jsonb_typeof(document) = 'object'),
    "name" text GENERATED ALWAYS AS (document ->> 'name') STORED,
    PRIMARY KEY ("name")
);

CREATE TABLE store.customers (
    document jsonb NOT NULL CHECK (jsonb_typeof(document) = 'object'),
    "email" text GENERATED ALWAYS AS (document ->> 'email') STORED,
    PRIMARY KEY ("email")
);

CREATE INDEX ON store.customers ((document ->> 'cognitoSub'));

CREATE TABLE store.discounts (
    document jsonb NOT NULL CHECK (jsonb_typeof(document) = 'object'),
    "code" text GENERATED ALWAYS AS (document ->> 'code') STORED,
    PRIMARY KEY ("code")
);

CREATE TABLE store.mail_log (
    document jsonb NOT NULL CHECK (jsonb_typeof(document) = 'object'),
    "id" text GENERATED ALWAYS AS (document ->> 'id') STORED,
    PRIMARY KEY ("id")
);

CREATE INDEX ON store.mail_log ((document ->> 'to'), (document ->> 'at'));

CREATE TABLE store.media (
    document jsonb NOT NULL CHECK (jsonb_typeof(document) = 'object'),
    "key" text GENERATED ALWAYS AS (document ->> 'key') STORED,
    PRIMARY KEY ("key")
);

CREATE TABLE store.orders (
    document jsonb NOT NULL CHECK (jsonb_typeof(document) = 'object'),
    "orderNumber" text GENERATED ALWAYS AS (document ->> 'orderNumber') STORED,
    PRIMARY KEY ("orderNumber")
);

CREATE INDEX ON store.orders ((document ->> 'customerEmail'), (document ->> 'createdAt'));

CREATE INDEX ON store.orders ((document ->> 'status'), (document ->> 'createdAt'));

CREATE TABLE store.products (
    document jsonb NOT NULL CHECK (jsonb_typeof(document) = 'object'),
    "slug" text GENERATED ALWAYS AS (document ->> 'slug') STORED,
    PRIMARY KEY ("slug")
);

CREATE INDEX ON store.products ((document ->> 'status'), (document ->> 'releasedAt'));

CREATE TABLE store.seller_commissions (
    document jsonb NOT NULL CHECK (jsonb_typeof(document) = 'object'),
    "id" text GENERATED ALWAYS AS (document ->> 'id') STORED,
    PRIMARY KEY ("id")
);

CREATE INDEX ON store.seller_commissions ((document ->> 'orderNumber'));

CREATE INDEX ON store.seller_commissions ((document ->> 'status'), (document ->> 'createdAt'));

CREATE INDEX ON store.seller_commissions ((document ->> 'sellerSlug'), (document ->> 'createdAt'));

CREATE TABLE store.seller_events (
    document jsonb NOT NULL CHECK (jsonb_typeof(document) = 'object'),
    "slug" text GENERATED ALWAYS AS (document ->> 'slug') STORED,
    "sk" text GENERATED ALWAYS AS (document ->> 'sk') STORED,
    PRIMARY KEY ("slug", "sk")
);

CREATE INDEX ON store.seller_events ((document ->> 'ipHash'), (document ->> 'sk'));

CREATE TABLE store.seller_withdrawals (
    document jsonb NOT NULL CHECK (jsonb_typeof(document) = 'object'),
    "id" text GENERATED ALWAYS AS (document ->> 'id') STORED,
    PRIMARY KEY ("id")
);

CREATE INDEX ON store.seller_withdrawals ((document ->> 'status'), (document ->> 'requestedAt'));

CREATE INDEX ON store.seller_withdrawals ((document ->> 'sellerSlug'), (document ->> 'requestedAt'));

CREATE TABLE store.sellers (
    document jsonb NOT NULL CHECK (jsonb_typeof(document) = 'object'),
    "email" text GENERATED ALWAYS AS (document ->> 'email') STORED,
    PRIMARY KEY ("email")
);

CREATE INDEX ON store.sellers ((document ->> 'cognitoSub'));

CREATE INDEX ON store.sellers ((document ->> 'slug'));

CREATE INDEX ON store.sellers ((document ->> 'status'), (document ->> 'createdAt'));

CREATE TABLE store.settings (
    document jsonb NOT NULL CHECK (jsonb_typeof(document) = 'object'),
    "key" text GENERATED ALWAYS AS (document ->> 'key') STORED,
    PRIMARY KEY ("key")
);

CREATE TABLE store.subscribers (
    document jsonb NOT NULL CHECK (jsonb_typeof(document) = 'object'),
    "email" text GENERATED ALWAYS AS (document ->> 'email') STORED,
    PRIMARY KEY ("email")
);

CREATE TABLE store.tickets (
    document jsonb NOT NULL CHECK (jsonb_typeof(document) = 'object'),
    "pk" text GENERATED ALWAYS AS (document ->> 'pk') STORED,
    "sk" text GENERATED ALWAYS AS (document ->> 'sk') STORED,
    PRIMARY KEY ("pk", "sk")
);

CREATE INDEX ON store.tickets ((document ->> 'gsi2pk'), (document ->> 'gsi2sk'));

CREATE INDEX ON store.tickets ((document ->> 'gsi1pk'), (document ->> 'gsi1sk'));

CREATE TABLE store.visits (
    document jsonb NOT NULL CHECK (jsonb_typeof(document) = 'object'),
    "day" text GENERATED ALWAYS AS (document ->> 'day') STORED,
    "sk" text GENERATED ALWAYS AS (document ->> 'sk') STORED,
    PRIMARY KEY ("day", "sk")
);

CREATE INDEX ON store.visits ((document ->> 'visitorId'), (document ->> 'sk'));

CREATE FUNCTION store.adjust_stock(product_slug text, option_key text, delta integer)
RETURNS integer LANGUAGE sql AS $$
    UPDATE store.products
    SET document = document || jsonb_build_object(
        'stockByOption', COALESCE(NULLIF(document->'stockByOption', 'null'::jsonb), '{}'::jsonb)
            || jsonb_build_object(option_key, COALESCE((document->'stockByOption'->>option_key)::integer, 0) + delta)
    )
    WHERE slug = product_slug
      AND COALESCE((document->'stockByOption'->>option_key)::integer, 0) + delta >= 0
    RETURNING (document->'stockByOption'->>option_key)::integer;
$$;

CREATE FUNCTION store.next_order_counter()
RETURNS bigint LANGUAGE sql AS $$
    INSERT INTO store.counters (document) VALUES ('{"name":"orders","value":1}'::jsonb)
    ON CONFLICT (name) DO UPDATE SET document = jsonb_set(
        counters.document, '{value}', to_jsonb((counters.document->>'value')::bigint + 1)
    )
    RETURNING (document->>'value')::bigint;
$$;
