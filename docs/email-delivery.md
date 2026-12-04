# ETH email delivery

ETH account verification and password recovery use the Resend email API from the Cloudflare Worker. Configure these Worker secrets before enabling email delivery:

- `RESEND_API_KEY`: a Resend API key with permission to send email.
- `ETH_EMAIL_FROM`: a sender address on a domain verified in Resend, for example `ETH <no-reply@your-verified-domain.example>`.

Set them for the production Worker from the repository root:

```sh
pnpm exec wrangler secret put RESEND_API_KEY
pnpm exec wrangler secret put ETH_EMAIL_FROM
```

Use the same commands with your staging Wrangler environment when configuring staging. Do not commit API keys or sender credentials.

Verification links expire after 24 hours. Password reset links expire after 30 minutes and are single-use. Tokens are stored as SHA-256 hashes. Recovery requests intentionally return a generic response whether or not an account exists.

Until both secrets are configured and the sender domain is verified, the application can create recovery requests but cannot deliver email. Do not treat email verification or recovery as operational until a real inbox delivery test succeeds.
