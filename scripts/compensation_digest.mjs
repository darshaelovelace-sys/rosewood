#!/usr/bin/env node

import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { createDigest, normalizeRecords } from "../backend/compensation-digest.mjs";

export { createDigest, normalizeRecords };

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
