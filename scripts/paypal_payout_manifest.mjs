#!/usr/bin/env node

import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { createPayoutManifest } from "../backend/paypal-payout-manifest.mjs";

function main() {
  if (process.argv.length !== 3) {
    throw new Error("Usage: node scripts/paypal_payout_manifest.mjs <payments.json|->");
  }
  const source = process.argv[2] === "-"
    ? readFileSync(0, "utf8")
    : readFileSync(process.argv[2], "utf8");
  const { records, compensation_digest, payout_manifest_digest } =
    createPayoutManifest(JSON.parse(source));
  process.stdout.write(`${JSON.stringify({
    record_count: records.length,
    compensation_digest,
    payout_manifest_digest,
  })}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`paypal_payout_manifest: ${error.message}\n`);
    process.exitCode = 1;
  }
}

export { createPayoutManifest };
