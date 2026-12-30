#!/usr/bin/env node

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const expectedKeys = ["amount_minor", "currency", "employee_id", "period"];

function assertRecord(record, index) {
  if (record === null || typeof record !== "object" || Array.isArray(record)) {
    throw new TypeError(`record ${index} must be an object`);
  }

  const keys = Object.keys(record).sort();
  if (keys.length !== expectedKeys.length
      || keys.some((key, keyIndex) => key !== expectedKeys[keyIndex])) {
    throw new TypeError(
      `record ${index} must contain only ${expectedKeys.join(", ")}`,
    );
  }
  if (typeof record.employee_id !== "string" || record.employee_id.trim() === "") {
    throw new TypeError(`record ${index} has an invalid employee_id`);
  }
  if (typeof record.period !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(record.period)) {
    throw new TypeError(`record ${index} has an invalid period; expected YYYY-MM`);
  }
  if (typeof record.currency !== "string" || !/^[A-Z]{3}$/.test(record.currency)) {
    throw new TypeError(`record ${index} has an invalid currency; expected three uppercase letters`);
  }
  if (!Number.isSafeInteger(record.amount_minor)) {
    throw new TypeError(`record ${index} amount_minor must be a safe integer`);
  }

  return {
    employee_id: record.employee_id,
    period: record.period,
    currency: record.currency,
    amount_minor: record.amount_minor,
  };
}

function compareText(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

export function normalizeRecords(input) {
  if (!Array.isArray(input)) {
    throw new TypeError("input must be a JSON array of compensation records");
  }

  return input.map(assertRecord).sort((left, right) =>
    compareText(left.employee_id, right.employee_id)
      || compareText(left.period, right.period)
      || compareText(left.currency, right.currency)
      || left.amount_minor - right.amount_minor);
}

export function createDigest(input) {
  const records = normalizeRecords(input);
  const serialized = JSON.stringify(records);
  return {
    algorithm: "sha256",
    digest: createHash("sha256").update(serialized, "utf8").digest("hex"),
    record_count: records.length,
  };
}

function main() {
  const inputPath = process.argv[2];
  if (process.argv.length !== 3) {
    throw new Error("Usage: node scripts/compensation_digest.mjs <input.json|->");
  }

  const source = inputPath === "-" ? readFileSync(0, "utf8") : readFileSync(inputPath, "utf8");
  const result = createDigest(JSON.parse(source));
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`compensation_digest: ${error.message}\n`);
    process.exitCode = 1;
  }
}
