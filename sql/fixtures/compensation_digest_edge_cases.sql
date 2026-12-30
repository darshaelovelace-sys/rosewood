DO $$
BEGIN
  IF current_database() <> 'compensation_digest_test' THEN
    RAISE EXCEPTION 'Fixtures require the compensation_digest_test database';
  END IF;
END
$$;

DROP SCHEMA IF EXISTS compensation_digest_fixture CASCADE;
CREATE SCHEMA compensation_digest_fixture;

CREATE TABLE compensation_digest_fixture.payments (
  employee_id text NOT NULL CHECK (btrim(employee_id) <> ''),
  period text NOT NULL CHECK (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  amount_minor bigint NOT NULL
);

INSERT INTO compensation_digest_fixture.payments
  (employee_id, period, currency, amount_minor)
VALUES
  ('worker-1', '2026-01', 'USD', 12500),
  ('worker-1', '2026-01', 'USD', 12500),
  ('worker-2', '2026-01', 'USD', 0),
  ('worker-3', '2026-01', 'USD', -500),
  ('worker-4', '2026-01', 'EUR', 7000),
  ('worker-5', '2026-12', 'USD', 1);
