# Deployment

## Components

| Component | Recommended hosting |
| --- | --- |
| Next.js app | Vercel, or a Node 20+ container (`npm run build && npm start`) |
| Supabase | Supabase Cloud project in the Mumbai (`ap-south-1`) region, or self-hosted (`infra/supabase`) |
| Render worker | Small container/VM with Chrome dependencies (`npm run worker:render`), or Remotion Lambda |

## Steps

1. **Supabase project**: create it, enable PostGIS (migration does `create extension`). Apply migrations: `DATABASE_URL=... npm run db:migrate` (or `supabase db push`).
2. **Auth**: Site URL = your domain; redirect URLs = `https://<domain>/auth/callback`; email confirmation ON; configure SMTP (e.g. Resend/SES). Disable sign-ups you don't use.
3. **Storage**: buckets are created by the migration. Keep `evidence` and `chat` private.
4. **Environment** (see `.env.example`): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server only), `NEXT_PUBLIC_APP_URL`, provider keys. Store secrets in the host's secret manager.
5. **First admin**: sign up, then in SQL: `update public.profiles set role = 'admin' where id = '<user id>';` (there is intentionally no UI to grant admin).
6. **Payments**: set `PAYMENT_PROVIDER=razorpay`, keys, and a webhook to `https://<domain>/api/payments/webhook` with `payment.captured` + `order.paid`. Start with `rzp_test_` keys (labelled sandbox). Confirm the deposit model with Razorpay and counsel.
7. **Worker**: deploy with the same Supabase env. Scale by running more instances.
8. **Do not run** `npm run db:seed` in production (it refuses when `NODE_ENV=production`).

## Error logging

Server errors are logged with context (`[action]`, `[notify]`, `[audit]`, `[render]` prefixes) and users see generic messages plus a digest (`app/error.tsx`). Wire `instrumentation.ts` to Sentry/OpenTelemetry for production monitoring.

## Production security checklist

- [ ] Service role key only in server env and worker; never `NEXT_PUBLIC_`.
- [ ] RLS enabled on every table (`select relname from pg_class where relrowsecurity = false and relnamespace = 'public'::regnamespace and relkind = 'r'` returns nothing).
- [ ] DB integration tests (`npm test`) pass against a staging copy.
- [ ] Payment webhook secret set; sandbox provider disabled (`PAYMENT_PROVIDER` != `mock`).
- [ ] SMS provider configured (OTP refuses to run without one in production) with DLT-registered templates.
- [ ] Shared rate limiter (Redis/Upstash) replacing the in-memory limiter for multi-instance hosting.
- [ ] Content-Security-Policy added (allow Razorpay checkout, Supabase storage origins).
- [ ] Storage: evidence/chat private; signed URL expiry reviewed; malware scanning for uploads if required.
- [ ] Backups and point-in-time recovery enabled; retention and deletion workflow (deletion requests in `profiles.deletion_requested_at`) operationalised.
- [ ] Admin accounts use strong passwords + MFA (enable Supabase MFA).
- [ ] Motorcycle category stays disabled until licensing, permits, insurance and renter licence checks are in place.
- [ ] Legal review: Digital Personal Data Protection Act 2023, Consumer Protection (E-Commerce) Rules 2020, RBI payment aggregator guidelines, GST on commissions, terms and privacy notice. This MVP is **not** represented as compliant.
- [ ] Remotion license reviewed for commercial use.
