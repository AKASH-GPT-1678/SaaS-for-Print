# Public site pages

The public header links to How it works, Pricing, and Help. The footer links to About, Contact Us, Privacy Policy, Terms, and Refunds. Upload, registration, checkout, and the shop dashboard link to the relevant pages.

## Deployment settings

Set `PRINTAR_SUPPORT_EMAIL` or `PRINTAR_SUPPORT_WHATSAPP` in the frontend build environment to display a public support channel. Supply the complete WhatsApp number with its country code. When both settings are empty, Contact Us directs users to self-service help and payment guidance.

The Pricing page reads `GET /qr/pricing` using the same `NEXT_PUBLIC_API_URL` as the application. Spring serves the price configured for checkout through `QR_PRICE_PAISE`. If the price endpoint is unavailable, the page directs visitors to checkout for the current price.

The privacy, terms, and refunds pages describe the implemented flow and the available steps for payment help. Before a public launch, finalize the operator's support details, terms, privacy wording, and refund eligibility. Recurring billing is a separate feature.
