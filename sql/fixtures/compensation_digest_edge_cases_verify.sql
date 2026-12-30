DO $$
BEGIN
  IF current_database() <> 'compensation_digest_test' THEN
    RAISE EXCEPTION 'Teardown verification requires the compensation_digest_test database';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_namespace WHERE nspname = 'compensation_digest_fixture'
  ) THEN
    RAISE EXCEPTION 'Compensation digest fixture schema was not removed';
  END IF;
END
$$;
