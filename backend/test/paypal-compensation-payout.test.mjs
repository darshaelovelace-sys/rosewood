import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { createDigest } from "../compensation-digest.mjs";
import { assertPayoutRequest, formatMinorAmount, handler } from "../paypal-compensation-payout.mjs";
import { createPayoutManifest } from "../paypal-payout-manifest.mjs";

const originalEnv = { ...process.env };
const payments = [{
  employee_id: "worker-1",
  period: "2026-01",
  currency: "USD",
  amount_minor: 12500,
  recipient_email: "worker@example.test",
}];
const manifest = createPayoutManifest(payments);
const payoutRequest = {
  approved: true,
  approval_reference: "approved-batch-42",
  sender_batch_id: "batch_202601_01",
  compensation_digest: manifest.compensation_digest,
  payout_manifest_digest: manifest.payout_manifest_digest,
  payments,
};

function configurePayPal() {
  process.env.PAYOUTS_ENABLED = "true";
  process.env.PAYPAL_MODE = "sandbox";
  process.env.PAYPAL_CLIENT_ID = "client-example";
  process.env.PAYPAL_CLIENT_SECRET = "secret-example";
}

test.afterEach(() => {
  for (const key of Object.keys(process.env)) {
    if (!(key in originalEnv)) delete process.env[key];
  }
  Object.assign(process.env, originalEnv);
});

test("payouts remain disabled by default", async (t) => {
  delete process.env.PAYOUTS_ENABLED;
  const fetch = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("provider must not be called");
  });

  await assert.rejects(handler(payoutRequest), /disabled/);
  assert.equal(fetch.mock.callCount(), 0);
});

test("payout requires explicit approval and matching compensation and recipient digests", () => {
  assert.throws(() => assertPayoutRequest({
    ...payoutRequest,
    approved: false,
  }), /approval/);
  assert.throws(() => assertPayoutRequest({
    ...payoutRequest,
    compensation_digest: "0".repeat(64),
  }), /digest/);
  assert.throws(() => assertPayoutRequest({
    ...payoutRequest,
    payments: [{ ...payments[0], recipient_email: "changed@example.test" }],
  }), /digest/);
  assert.throws(() => assertPayoutRequest({
    ...payoutRequest,
    payments: [{ ...payments[0], amount_minor: 0 }],
  }), /positive safe integer/);
});

test("approved payout sends exact minor-unit amounts through PayPal sandbox", async (t) => {
  configurePayPal();
  let payoutPayload;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.endsWith("/v1/oauth2/token")) {
      assert.equal(url, "https://api-m.sandbox.paypal.com/v1/oauth2/token");
      assert.equal(options.headers.authorization.startsWith("Basic "), true);
      return new Response(JSON.stringify({ access_token: "access-example" }));
    }

    assert.equal(url, "https://api-m.sandbox.paypal.com/v1/payments/payouts");
    assert.equal(options.headers.authorization, "Bearer access-example");
    assert.equal(options.headers["paypal-request-id"], payoutRequest.sender_batch_id);
    payoutPayload = JSON.parse(options.body);
    return new Response(JSON.stringify({
      batch_header: {
        payout_batch_id: "PAYPAL-BATCH-1",
        batch_status: "PENDING",
      },
    }));
  });

  const result = await handler(payoutRequest);
  assert.deepEqual(result, {
    payout_batch_id: "PAYPAL-BATCH-1",
    status: "PENDING",
    item_count: 1,
    compensation_digest: manifest.compensation_digest,
    payout_manifest_digest: manifest.payout_manifest_digest,
    approval_reference: "approved-batch-42",
  });
  assert.equal(payoutPayload.items[0].amount.value, "125.00");
  assert.equal(payoutPayload.items[0].receiver, "worker@example.test");
  assert.equal(payoutPayload.items[0].sender_item_id, "batch_202601_01-0");
});

test("currency minor units are formatted without floating-point rounding", () => {
  assert.equal(formatMinorAmount(12500, "USD"), "125.00");
  assert.equal(formatMinorAmount(125, "JPY"), "125");
  assert.equal(formatMinorAmount(1234, "KWD"), "1.234");
});

test("compensation digest ignores payout recipient but manifest digest binds it", () => {
  const otherRecipient = [{ ...payments[0], recipient_email: "other@example.test" }];
  assert.equal(
    createDigest(otherRecipient.map(({ recipient_email, ...record }) => record)).digest,
    manifest.compensation_digest,
  );
  assert.notEqual(
    createPayoutManifest(otherRecipient).payout_manifest_digest,
    manifest.payout_manifest_digest,
  );
});

test("manifest CLI prints digests without exposing payout recipients", () => {
  const result = spawnSync(
    process.execPath,
    ["scripts/paypal_payout_manifest.mjs", "-"],
    { encoding: "utf8", input: JSON.stringify(payments) },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    record_count: 1,
    compensation_digest: manifest.compensation_digest,
    payout_manifest_digest: manifest.payout_manifest_digest,
  });
  assert.equal(result.stdout.includes(payments[0].recipient_email), false);
});
