import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { createDigest, normalizeRecords } from "./compensation_digest.mjs";

const record = {
  employee_id: "worker-1",
  period: "2026-01",
  currency: "USD",
  amount_minor: 12500,
};

test("empty input has a stable digest", () => {
  assert.deepEqual(createDigest([]), createDigest([]));
  assert.equal(createDigest([]).record_count, 0);
});

test("record order does not change the digest", () => {
  const other = { ...record, employee_id: "worker-2", amount_minor: 0 };
  assert.equal(
    createDigest([record, other]).digest,
    createDigest([other, record]).digest,
  );
});

test("duplicate payments, zero amounts, and negative adjustments are preserved", () => {
  const duplicate = { ...record };
  const adjustment = { ...record, employee_id: "worker-2", amount_minor: -500 };
  const zero = { ...record, employee_id: "worker-3", amount_minor: 0 };

  assert.equal(createDigest([record, duplicate, adjustment, zero]).record_count, 4);
  assert.notEqual(createDigest([record, duplicate]).digest, createDigest([record]).digest);
});

test("safe integer boundaries are accepted without floating-point rounding", () => {
  const boundary = { ...record, amount_minor: Number.MAX_SAFE_INTEGER };
  assert.equal(normalizeRecords([boundary])[0].amount_minor, Number.MAX_SAFE_INTEGER);
});

test("invalid records are rejected", () => {
  const invalidRecords = [
    { ...record, employee_id: "  " },
    { ...record, period: "2026-13" },
    { ...record, currency: "usd" },
    { ...record, amount_minor: 1.5 },
    { ...record, amount_minor: Number.MAX_SAFE_INTEGER + 1 },
    { ...record, extra: "unhashed field" },
  ];

  for (const invalid of invalidRecords) {
    assert.throws(() => createDigest([invalid]), TypeError);
  }
  assert.throws(() => createDigest({ records: [record] }), TypeError);
});

test("CLI reads standard input and emits only digest metadata", () => {
  const result = spawnSync(
    process.execPath,
    ["scripts/compensation_digest.mjs", "-"],
    { encoding: "utf8", input: JSON.stringify([record]) },
  );

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), createDigest([record]));
  assert.equal(result.stdout.includes(record.employee_id), false);
  assert.equal(result.stdout.includes(String(record.amount_minor)), false);
});
