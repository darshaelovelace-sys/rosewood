# Rosewood

Rosewood is a simple, responsive art shop that can be hosted free with GitHub
Pages. The catalog, filters, and shopping cart work without a server or paid
software. Payment providers may charge per transaction; there is no payment
account or payment link included by default.

## Launch the site

1. In the repository, open **Settings → Pages** and set the source to **GitHub
   Actions**.
2. Push to `main`. The workflow in `.github/workflows/pages.yml` publishes the
   site. GitHub will show its address under **Settings → Pages**.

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
