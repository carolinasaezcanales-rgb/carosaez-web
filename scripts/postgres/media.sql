CREATE TABLE IF NOT EXISTS store.media_files (
    object_key text PRIMARY KEY,
    content_type text NOT NULL,
    sha256 text NOT NULL,
    content bytea NOT NULL
);
