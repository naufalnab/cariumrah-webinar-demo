CREATE TABLE IF NOT EXISTS webinar_lead (
  row_number integer GENERATED ALWAYS AS IDENTITY (START WITH 2),
  lead_id uuid PRIMARY KEY,
  identity_key text UNIQUE NOT NULL,
  pending_row jsonb,
  redirect_at text,
  UNIQUE (row_number)
);
CREATE TABLE IF NOT EXISTS webinar_ticket (
  token_hash text PRIMARY KEY,
  lead_id uuid NOT NULL REFERENCES webinar_lead (lead_id),
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS webinar_ticket_expiry ON webinar_ticket (expires_at);
CREATE TABLE IF NOT EXISTS webinar_rate (
  bucket bigint NOT NULL,
  client_key text NOT NULL,
  hits integer NOT NULL,
  PRIMARY KEY (bucket, client_key)
);
ALTER TABLE webinar_lead ADD COLUMN IF NOT EXISTS sync_claimed_at timestamptz;
ALTER TABLE webinar_lead ADD COLUMN IF NOT EXISTS redirect_synced boolean NOT NULL DEFAULT false;
