-- Separate database for the server's integration tests, so `pnpm test`
-- never touches development data.
CREATE DATABASE ripple_test OWNER ripple;
