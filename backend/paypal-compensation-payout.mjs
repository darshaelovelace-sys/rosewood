import { createPayoutManifest } from "./paypal-payout-manifest.mjs";

const maxItems = 100;

function assertPayoutRequest(input) {
  if (input?.approved !== true) {
    throw new TypeError("Explicit payout approval is required");
  }
  if (typeof input.approval_reference !== "string"
      || input.approval_reference.trim().length < 3
      || input.approval_reference.length > 128) {
    throw new TypeError("A valid approval reference is required");
  }
  if (typeof input.sender_batch_id !== "string"
      || !/^[A-Za-z0-9_-]{1,30}$/.test(input.sender_batch_id)) {
    throw new TypeError("sender_batch_id must be 1-30 safe characters");
  }
  if (!Array.isArray(input.payments) || input.payments.length < 1
      || input.payments.length > maxItems) {
    throw new TypeError(`payments must contain 1-${maxItems} entries`);
  }
  if (typeof input.compensation_digest !== "string"
      || !/^[a-f0-9]{64}$/.test(input.compensation_digest)) {
    throw new TypeError("A valid compensation_digest is required");
  }

  const manifest = createPayoutManifest(input.payments);
  if (manifest.compensation_digest !== input.compensation_digest
      || manifest.payout_manifest_digest !== input.payout_manifest_digest) {
    throw new TypeError("Compensation digest does not match the approved records");
  }
  return manifest;
}

function formatMinorAmount(amountMinor, currency) {
  let fractionDigits;
  try {
    fractionDigits = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
    }).resolvedOptions().maximumFractionDigits;
  } catch {
    throw new TypeError("Unsupported currency");
  }

  const amount = BigInt(amountMinor);
  const divisor = 10n ** BigInt(fractionDigits);
  const whole = amount / divisor;
  if (fractionDigits === 0) return whole.toString();
  const fraction = (amount % divisor).toString().padStart(fractionDigits, "0");
  return `${whole}.${fraction}`;
}

function paypalOrigin(mode) {
  if (mode === "sandbox") return "https://api-m.sandbox.paypal.com";
  if (mode === "live") return "https://api-m.paypal.com";
  throw new TypeError("PAYPAL_MODE must be sandbox or live");
}

async function getAccessToken(origin, clientId, clientSecret) {
  const response = await fetch(`${origin}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  if (!response.ok) throw new Error(`PayPal authorization failed (${response.status})`);
  const result = await response.json();
  if (typeof result.access_token !== "string" || result.access_token.length === 0) {
    throw new Error("PayPal authorization response was invalid");
  }
  return result.access_token;
}

export async function handler(event) {
  if (process.env.PAYOUTS_ENABLED !== "true") {
    throw new Error("PayPal payouts are disabled");
  }

  const clientId = process.env.PAYPAL_CLIENT_ID;
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("PayPal configuration is incomplete");
  }

  const { records, compensation_digest, payout_manifest_digest } =
    assertPayoutRequest(event);
  const origin = paypalOrigin(process.env.PAYPAL_MODE ?? "sandbox");
  const accessToken = await getAccessToken(origin, clientId, clientSecret);
  const senderBatchId = event.sender_batch_id;
  const payload = {
    sender_batch_header: {
      sender_batch_id: senderBatchId,
      email_subject: "Your approved compensation payout",
    },
    items: records.map((payment, index) => ({
      recipient_type: "EMAIL",
      amount: {
        value: formatMinorAmount(payment.amount_minor, payment.currency),
        currency: payment.currency,
      },
      receiver: payment.recipient_email,
      note: `Compensation for ${payment.period}`,
      sender_item_id: `${senderBatchId.slice(0, 20)}-${index.toString(36)}`,
    })),
  };

  const response = await fetch(`${origin}/v1/payments/payouts`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${accessToken}`,
      "content-type": "application/json",
      "paypal-request-id": senderBatchId,
    },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error(`PayPal payout request failed (${response.status})`);
  const result = await response.json();
  const payoutBatchId = result?.batch_header?.payout_batch_id;
  const batchStatus = result?.batch_header?.batch_status;
  if (typeof payoutBatchId !== "string" || typeof batchStatus !== "string") {
    throw new Error("PayPal payout response was invalid");
  }

  return {
    payout_batch_id: payoutBatchId,
    status: batchStatus,
    item_count: records.length,
    compensation_digest,
    payout_manifest_digest,
    approval_reference: event.approval_reference,
  };
}

export { assertPayoutRequest, formatMinorAmount };
