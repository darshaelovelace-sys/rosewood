DO $$
BEGIN
  IF current_database() <> 'compensation_digest_test' THEN
    RAISE EXCEPTION 'Teardown requires the compensation_digest_test database';
  END IF;
END
$$;

DROP SCHEMA IF EXISTS compensation_digest_fixture CASCADE;
