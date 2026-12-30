# Rosewood

Rosewood is a simple, responsive art shop that can be hosted free with GitHub
Pages. The catalog, filters, and shopping cart work without a server or paid
software. Payment providers may charge per transaction; there is no payment
account or payment link included by default.

## Launch the site

1. Push to `main`. The workflow in `.github/workflows/pages.yml` enables GitHub
   Pages and publishes the site. GitHub will show its address under
   **Settings → Pages**.

## Add your art and payment links

1. Replace the sample artwork and descriptions in `index.html`, and update
   product names and prices in `app.js`.
2. Create a payment link for each item with your chosen provider (for example,
   Stripe Payment Links or PayPal). These services have no monthly fee on their
   basic plans, but charge transaction fees; check their current terms.
3. In `app.js`, set each product's `paymentUrl` to its payment link. The cart's
   checkout button opens the corresponding link for a single-item order.
   The starter checkout only supports one item per order. Multi-item or
   multiple-quantity orders need a provider link that supports the full order.
4. Commit and push. Never add secret API keys to this public repository.

The included catalog is sample content, not your original art. Replace it
before taking orders. This static site does not collect shipping addresses,
calculate tax, or process payments itself.

## Compensation digest utility

The standalone `scripts/compensation_digest.mjs` utility produces a stable
SHA-256 integrity digest for a JSON array of compensation records. Each record
must contain `employee_id`, `period` (`YYYY-MM`), `currency` (three uppercase
letters), and `amount_minor` (a safe integer in the currency's minor unit).
Zero and negative amounts and duplicate records are preserved; input order does
not affect the digest. The output contains only the digest and record count.

Pass a JSON filename or `-` to read standard input:

```sh
node scripts/compensation_digest.mjs compensation.json
cat compensation.json | node scripts/compensation_digest.mjs -
```

The digest is an integrity checksum, not anonymization: do not publish digests
of low-entropy or sensitive compensation data. The compensation workflow checks
the utility and runs SQL fixtures only against a dedicated
`compensation_digest_test` database.
