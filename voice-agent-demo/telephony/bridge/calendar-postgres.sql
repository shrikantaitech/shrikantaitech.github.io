-- Apply once with the dedicated calendar database owner. Never run on a live clinic schema.
BEGIN;
CREATE SCHEMA IF NOT EXISTS aditi_demo;
REVOKE ALL ON SCHEMA aditi_demo FROM PUBLIC;
CREATE TABLE IF NOT EXISTS aditi_demo.visits(
  owner text PRIMARY KEY CHECK (length(owner)=64),
  slot text UNIQUE NOT NULL CHECK (slot ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T1[0-9]:(00|30)$'),
  revision uuid NOT NULL
);
REVOKE ALL ON TABLE aditi_demo.visits FROM PUBLIC;
COMMIT;
