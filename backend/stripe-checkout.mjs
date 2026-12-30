import { randomUUID } from "node:crypto";

export const products = Object.freeze({
  "sunday-light": { name: "Sunday Light", amount: 2800 },
  "little-bloom": { name: "A Little Bloom", amount: 2400 },
  "somewhere-home": { name: "Somewhere, Home", amount: 14500 },
  "blue-hour": { name: "Blue Hour", amount: 3200 },
  "still-life": { name: "Still Life No. 2", amount: 18000 },
  "wild-meadow": { name: "Wild Meadow", amount: 2600 },
});

const stripeApi = "https://api.stripe.com/v1/checkout/sessions";
const stripeCheckoutHost = "checkout.stripe.com";
const maxBodyBytes = 16 * 1024;
const maxQuantity = 10;

function response(statusCode, body, origin) {
  const headers = {
    "content-type": "application/json",
    vary: "Origin",
  };
  if (origin && origin === process.env.SITE_ORIGIN) {
    headers["access-control-allow-origin"] = origin;
  }
  return { statusCode, headers, body: JSON.stringify(body) };
}

function parseItems(body) {
  if (typeof body !== "string" || Buffer.byteLength(body, "utf8") > maxBodyBytes) {
    throw new TypeError("Invalid request body");
  }
  const input = JSON.parse(body);
  if (!Array.isArray(input?.items) || input.items.length < 1 || input.items.length > 20) {
    throw new TypeError("Invalid cart");
  }

  const seen = new Set();
  return input.items.map((item) => {
    if (item === null || typeof item !== "object"
        || Object.keys(item).sort().join(",") !== "id,quantity"
        || typeof item.id !== "string"
        || !Number.isInteger(item.quantity)
        || item.quantity < 1
        || item.quantity > maxQuantity
        || !products[item.id]
        || seen.has(item.id)) {
      throw new TypeError("Invalid cart item");
    }
    seen.add(item.id);
    return { id: item.id, quantity: item.quantity, product: products[item.id] };
  });
}

function buildStripeForm(items, siteBaseUrl, connectAccountId, shippingCountries) {
  const form = new URLSearchParams({
    mode: "payment",
    success_url: `${siteBaseUrl}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${siteBaseUrl}/?checkout=cancelled`,
    "payment_intent_data[transfer_data][destination]": connectAccountId,
  });

  items.forEach(({ id, quantity, product }, index) => {
    form.set(`line_items[${index}][price_data][currency]`, "usd");
    form.set(`line_items[${index}][price_data][unit_amount]`, String(product.amount));
    form.set(`line_items[${index}][price_data][product_data][name]`, product.name);
    form.set(`line_items[${index}][quantity]`, String(quantity));
  });
  shippingCountries.forEach((country, index) => {
    form.set(`shipping_address_collection[allowed_countries][${index}]`, country);
  });
  return form;
}

export async function handler(event) {
  const origin = event?.headers?.origin ?? event?.headers?.Origin ?? "";
  const method = event?.requestContext?.http?.method ?? event?.httpMethod ?? "";

  if (origin !== process.env.SITE_ORIGIN) {
    return response(403, { error: "Origin not allowed" });
  }
  if (method === "OPTIONS") {
    return {
      statusCode: 204,
      headers: {
        "access-control-allow-origin": origin,
        "access-control-allow-methods": "POST, OPTIONS",
        "access-control-allow-headers": "content-type, idempotency-key",
        "vary": "Origin",
      },
      body: "",
    };
  }
  if (method !== "POST") {
    return response(405, { error: "Method not allowed" }, origin);
  }
  if (process.env.CHECKOUT_ENABLED !== "true") {
    return response(503, { error: "Checkout is not enabled" }, origin);
  }

  const secretKey = process.env.STRIPE_SECRET_KEY;
  const connectAccountId = process.env.STRIPE_CONNECT_ACCOUNT_ID;
  let siteBaseUrl;
  try {
    const siteOrigin = new URL(process.env.SITE_ORIGIN);
    const siteBase = new URL(process.env.SITE_BASE_URL);
    if (siteOrigin.protocol !== "https:"
        || siteOrigin.origin !== process.env.SITE_ORIGIN
        || siteBase.protocol !== "https:"
        || siteBase.origin !== siteOrigin.origin
        || siteBase.username || siteBase.password) {
      throw new TypeError("Invalid site URL configuration");
    }
    siteBaseUrl = siteBase.href.replace(/\/+$/, "");
  } catch {
    return response(503, { error: "Checkout configuration is incomplete" }, origin);
  }
  const countries = (process.env.SHIPPING_COUNTRIES ?? "")
    .split(",")
    .map((country) => country.trim())
    .filter(Boolean);
  if (!secretKey || !/^acct_[A-Za-z0-9]+$/.test(connectAccountId ?? "")
      || countries.length === 0
      || countries.some((country) => !/^[A-Z]{2}$/.test(country))) {
    return response(503, { error: "Checkout configuration is incomplete" }, origin);
  }

  let items;
  try {
    const body = event.isBase64Encoded
      ? Buffer.from(event.body ?? "", "base64").toString("utf8")
      : event.body;
    items = parseItems(body);
  } catch {
    return response(400, { error: "Invalid cart" }, origin);
  }

  const requestedKey = event.headers?.["idempotency-key"]
    ?? event.headers?.["Idempotency-Key"];
  const idempotencyKey = requestedKey || randomUUID();
  if (typeof idempotencyKey !== "string"
      || idempotencyKey.length > 255
      || !/^[A-Za-z0-9_-]+$/.test(idempotencyKey)) {
    return response(400, { error: "Invalid checkout request" }, origin);
  }

  let stripeResponse;
  try {
    stripeResponse = await fetch(stripeApi, {
      method: "POST",
      headers: {
        authorization: `Bearer ${secretKey}`,
        "content-type": "application/x-www-form-urlencoded",
        "idempotency-key": idempotencyKey,
      },
      body: buildStripeForm(items, siteBaseUrl, connectAccountId, countries),
    });
  } catch {
    return response(502, { error: "Checkout provider is unavailable" }, origin);
  }
  if (!stripeResponse.ok) {
    return response(502, { error: "Checkout session could not be created" }, origin);
  }

  let session;
  try {
    session = await stripeResponse.json();
  } catch {
    return response(502, { error: "Checkout provider returned an invalid response" }, origin);
  }
  let checkoutUrl;
  try {
    checkoutUrl = new URL(session.url);
  } catch {
    return response(502, { error: "Checkout provider returned an invalid URL" }, origin);
  }
  if (checkoutUrl.protocol !== "https:" || checkoutUrl.hostname !== stripeCheckoutHost) {
    return response(502, { error: "Checkout provider returned an invalid URL" }, origin);
  }

  return response(200, { url: checkoutUrl.href }, origin);
}

export { buildStripeForm, parseItems };
