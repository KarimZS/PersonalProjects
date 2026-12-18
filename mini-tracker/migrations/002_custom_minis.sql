-- Minis a user adds themselves (ones the catalog doesn't have), with an optional photo. Additive only.
-- owned/wish live on the row; deleting a row is an explicit user action (or account deletion).
CREATE TABLE custom_minis (
  id          BIGSERIAL PRIMARY KEY,
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  set_name    TEXT NOT NULL DEFAULT '',
  number      TEXT NOT NULL DEFAULT '',
  rarity      TEXT NOT NULL DEFAULT '',
  size        TEXT NOT NULL DEFAULT '',
  note        TEXT NOT NULL DEFAULT '',
  owned       INTEGER NOT NULL DEFAULT 1 CHECK (owned BETWEEN 0 AND 99),
  wish        BOOLEAN NOT NULL DEFAULT false,
  suggest     BOOLEAN NOT NULL DEFAULT false,   -- asks the admin to add it to the shared catalog
  image       BYTEA,
  image_type  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX custom_minis_user_idx ON custom_minis (user_id);
