-- Soft-delete for portal users. Login and GET /users skip disabled rows.
-- Rows stay so job-card actor history is not rewritten.

ALTER TABLE users
    ADD COLUMN is_disabled BOOLEAN NOT NULL DEFAULT false;
