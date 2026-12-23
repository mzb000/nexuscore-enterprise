-- Runs once, when the postgres_data volume is first created.
-- The official postgres image only creates POSTGRES_DB, so each service's
-- database is created here.
CREATE DATABASE nexus_identity;
CREATE DATABASE nexus_orders;
CREATE DATABASE nexus_payments;
