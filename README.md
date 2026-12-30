# Rosewood

Rosewood is a simple, responsive art shop that can be hosted on GitHub Pages.
The catalog, filters, and shopping cart work without a server. Optional
checkout and payout integration requires AWS Lambda and Stripe/PayPal accounts;
AWS usage charges and provider fees may apply. No provider accounts or
credentials are configured by default.

## Launch the site

1. Push to `main`. The workflow in `.github/workflows/pages.yml` enables GitHub
   Pages and publishes the site. GitHub will show its address under
   **Settings → Pages**.

## Connect checkout and payouts

The static site never receives provider credentials. `backend/template.yaml`
defines an AWS Lambda Stripe Checkout endpoint that transfers paid orders to a
configured Stripe Connect artist account, and a separate PayPal Payouts Lambda
that can only be invoked with AWS credentials. Both are disabled by default.
Stripe transfers land in the artist's connected Stripe balance; Stripe's payout
schedule controls when funds reach the artist's bank.

1. Install AWS SAM and sign in to the AWS account where these functions should
   run. Create a Stripe Connect account for the artist and a PayPal app with
   Payouts enabled. Do not put keys in this repository or send them in chat.
2. From the repository root, run:

   ```sh
   sam build --template-file backend/template.yaml
   sam deploy --guided --template-file backend/template.yaml
   ```

   Provide the Stripe and PayPal credentials through the guided prompts;
   choose PayPal `sandbox` mode first, and specify countries the shop can ship
   to. Do not save secret parameter values in `samconfig.toml`; restrict access
   to the CloudFormation stack and Lambda configuration because the function
   needs the credentials at runtime.
3. Keep `CheckoutEnabled` and `PayoutsEnabled` false until the provider setup
   and test-mode flow are verified. Stripe Checkout collects shipping
   addresses, but this starter does not calculate tax or charge shipping.
   Configure those before enabling live orders.
4. Copy the `StripeCheckoutUrl` stack output into `checkoutApiUrl` in `app.js`.
   Keep the product IDs and prices in `backend/stripe-checkout.mjs` in sync
   with `app.js`, since the server—not browser cart data—sets amounts.
5. To prepare a worker payout, create a local JSON array with
   `employee_id`, `period`, `currency`, `amount_minor`, and `recipient_email`
   for each recipient. Run
   `node scripts/paypal_payout_manifest.mjs payments.json` to get the
   compensation and recipient-bound manifest digests. Review every recipient
   and amount, then create an invocation payload:

   ```json
   {
     "approved": true,
     "approval_reference": "your-internal-approval-id",
     "sender_batch_id": "unique-batch-id",
     "compensation_digest": "digest-from-manifest-command",
     "payout_manifest_digest": "recipient-digest-from-manifest-command",
     "payments": [
       {
         "employee_id": "worker-id",
         "period": "2026-01",
         "currency": "USD",
         "amount_minor": 12500,
         "recipient_email": "recipient@example.com"
       }
     ]
   }
   ```

   Invoke the function ARN from the stack output using an AWS identity
   permitted to invoke only that function:

   ```sh
   aws lambda invoke \
     --function-name "<PayPalCompensationPayoutFunctionArn>" \
     --cli-binary-format raw-in-base64-out \
     --payload fileb://approved-payout.json \
     payout-result.json
   ```

   The handler rejects unapproved requests, mismatched digests, zero/negative
   payouts, and unsupported batch sizes. Reuse of a batch ID is handled by
   PayPal's idempotency controls.

The PayPal Lambda uses sandbox by default and refuses payouts while disabled.
Only switch to live credentials and enable payouts after an authorized person
has reviewed and tested the batch process. Keep recipient files private; do not
upload them to GitHub or Actions artifacts.

The PayPal Lambda has no public URL. Give `lambda:InvokeFunction` permission
for its ARN only to designated approvers. The manifest command prints hashes
and a row count, not the recipient list. Compensation digests are integrity
checksums, not anonymization.

The included catalog is sample content, not your original art. Replace it
before taking orders. Until the backend is deployed and explicitly enabled,
the storefront is a preview and cannot accept payments. The backend collects
shipping addresses but does not calculate tax, charge shipping, store orders,
or provide fulfillment tracking.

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
