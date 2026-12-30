import assert from "node:assert/strict";
import test from "node:test";
import { handler, products } from "../stripe-checkout.mjs";

const originalEnv = { ...process.env };

function configureCheckout() {
  process.env.CHECKOUT_ENABLED = "true";
  process.env.SITE_ORIGIN = "https://darshaelovelace-sys.github.io";
  process.env.SITE_BASE_URL = "https://darshaelovelace-sys.github.io/rosewood";
  process.env.SHIPPING_COUNTRIES = "US,CA";
  process.env.STRIPE_SECRET_KEY = "sk_test_example";
  process.env.STRIPE_CONNECT_ACCOUNT_ID = "acct_example123";
}

function event(body, headers = {}) {
  return {
    headers: {
      origin: "https://darshaelovelace-sys.github.io",
      ...headers,
    },
    requestContext: { http: { method: "POST" } },
    body: JSON.stringify(body),
  };
}

test.afterEach(() => {
  for (const key of Object.keys(process.env)) {
    if (!(key in originalEnv)) delete process.env[key];
  }
  Object.assign(process.env, originalEnv);
});

test("checkout is disabled unless explicitly enabled", async (t) => {
  configureCheckout();
  process.env.CHECKOUT_ENABLED = "false";
  const fetch = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("provider must not be called");
  });

  const result = await handler(event({ items: [{ id: "sunday-light", quantity: 1 }] }));
  assert.equal(result.statusCode, 503);
  assert.equal(fetch.mock.callCount(), 0);
});

test("checkout uses server-side prices and routes the transfer to Connect", async (t) => {
  configureCheckout();
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://api.stripe.com/v1/checkout/sessions");
    assert.equal(options.headers.authorization, "Bearer sk_test_example");
    assert.equal(options.headers["idempotency-key"], "request-123");
    const form = new URLSearchParams(options.body);
    assert.equal(form.get("line_items[0][price_data][unit_amount]"), "2800");
    assert.equal(form.get("line_items[0][quantity]"), "2");
    assert.equal(
      form.get("payment_intent_data[transfer_data][destination]"),
      "acct_example123",
    );
    assert.equal(
      form.get("shipping_address_collection[allowed_countries][1]"),
      "CA",
    );
    return new Response(JSON.stringify({
      url: "https://checkout.stripe.com/c/pay/cs_test_example",
    }), { status: 200 });
  });

  const result = await handler(event(
    { items: [{ id: "sunday-light", quantity: 2 }] },
    { "idempotency-key": "request-123" },
  ));
  assert.equal(result.statusCode, 200);
  assert.deepEqual(JSON.parse(result.body), {
    url: "https://checkout.stripe.com/c/pay/cs_test_example",
  });
  assert.equal(products["sunday-light"].amount, 2800);
});

test("checkout rejects invalid origins and client-supplied prices", async (t) => {
  configureCheckout();
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    new Response(JSON.stringify({ url: "https://checkout.stripe.com/session" })));

  const badOrigin = await handler({
    ...event({ items: [{ id: "sunday-light", quantity: 1 }] }),
    headers: { origin: "https://attacker.example" },
  });
  const badItem = await handler(event({
    items: [{ id: "sunday-light", quantity: 1, price: 0.01 }],
  }));
  assert.equal(badOrigin.statusCode, 403);
  assert.equal(badItem.statusCode, 400);
  assert.equal(fetch.mock.callCount(), 0);
});

test("checkout refuses redirect URLs outside the configured site origin", async (t) => {
  configureCheckout();
  process.env.SITE_BASE_URL = "https://attacker.example";
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    new Response(JSON.stringify({ url: "https://checkout.stripe.com/session" })));

  const result = await handler(event({ items: [{ id: "sunday-light", quantity: 1 }] }));
  assert.equal(result.statusCode, 503);
  assert.equal(fetch.mock.callCount(), 0);
});

test("checkout fails closed when the provider returns an error", async (t) => {
  configureCheckout();
  t.mock.method(globalThis, "fetch", async () =>
    new Response("private provider details", { status: 400 }));

  const result = await handler(event({ items: [{ id: "sunday-light", quantity: 1 }] }));
  assert.equal(result.statusCode, 502);
  assert.equal(result.body.includes("private provider details"), false);
});
