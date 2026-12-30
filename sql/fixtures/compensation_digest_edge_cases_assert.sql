DO $$
DECLARE
  row_count bigint;
  january_usd_count bigint;
  january_usd_total bigint;
  duplicate_count bigint;
BEGIN
  IF current_database() <> 'compensation_digest_test' THEN
    RAISE EXCEPTION 'Assertions require the compensation_digest_test database';
  END IF;

  SELECT count(*) INTO row_count
  FROM compensation_digest_fixture.payments;
  IF row_count <> 6 THEN
    RAISE EXCEPTION 'Expected 6 payment records; got %', row_count;
  END IF;

  SELECT count(*), coalesce(sum(amount_minor), 0)
    INTO january_usd_count, january_usd_total
  FROM compensation_digest_fixture.payments
  WHERE period = '2026-01' AND currency = 'USD';
  IF january_usd_count <> 4 OR january_usd_total <> 24500 THEN
    RAISE EXCEPTION
      'Expected January USD count=4 and total=24500; got count=% total=%',
      january_usd_count, january_usd_total;
  END IF;

  SELECT count(*) INTO duplicate_count
  FROM compensation_digest_fixture.payments
  WHERE employee_id = 'worker-1' AND period = '2026-01'
    AND currency = 'USD' AND amount_minor = 12500;
  IF duplicate_count <> 2 THEN
    RAISE EXCEPTION 'Duplicate payment rows must be preserved; got %', duplicate_count;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM compensation_digest_fixture.payments WHERE amount_minor = 0
  ) OR NOT EXISTS (
    SELECT 1 FROM compensation_digest_fixture.payments WHERE amount_minor < 0
  ) OR NOT EXISTS (
    SELECT 1 FROM compensation_digest_fixture.payments WHERE period = '2026-12'
  ) OR NOT EXISTS (
    SELECT 1 FROM compensation_digest_fixture.payments WHERE currency = 'EUR'
  ) THEN
    RAISE EXCEPTION 'Expected zero, negative, year-end, and foreign-currency cases';
  END IF;
END
$$;
