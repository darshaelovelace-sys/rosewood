import { createHash } from "node:crypto";
import { createDigest } from "./compensation-digest.mjs";

function compareText(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

export function createPayoutManifest(payments) {
  if (!Array.isArray(payments) || payments.length < 1 || payments.length > 100) {
    throw new TypeError("payments must contain 1-100 entries");
  }

  const records = payments.map((payment, index) => {
    if (payment === null || typeof payment !== "object" || Array.isArray(payment)
        || Object.keys(payment).sort().join(",")
          !== "amount_minor,currency,employee_id,period,recipient_email") {
      throw new TypeError(`payment ${index} has an invalid shape`);
    }
    if (typeof payment.recipient_email !== "string"
        || payment.recipient_email.length > 254
        || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payment.recipient_email)) {
      throw new TypeError(`payment ${index} has an invalid recipient email`);
    }
    if (!Number.isSafeInteger(payment.amount_minor) || payment.amount_minor <= 0) {
      throw new TypeError(`payment ${index} amount_minor must be a positive safe integer`);
    }
    return {
      employee_id: payment.employee_id,
      period: payment.period,
      currency: payment.currency,
      amount_minor: payment.amount_minor,
      recipient_email: payment.recipient_email,
    };
  });

  const normalized = createDigest(records.map(({ recipient_email, ...record }) => record));
  records.sort((left, right) =>
    compareText(left.employee_id, right.employee_id)
      || compareText(left.period, right.period)
      || compareText(left.currency, right.currency)
      || left.amount_minor - right.amount_minor
      || compareText(left.recipient_email, right.recipient_email));

  return {
    records,
    compensation_digest: normalized.digest,
    payout_manifest_digest: createHash("sha256")
      .update(JSON.stringify(records), "utf8")
      .digest("hex"),
  };
}
