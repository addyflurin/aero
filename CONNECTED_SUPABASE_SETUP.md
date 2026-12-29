# AeroWay connected Supabase setup — 2026-12-29

Project ref: `xtlgfcuxrdkzehxlpyte` (EU West 1)

Verified via Supabase connector:
- Project ACTIVE_HEALTHY.
- Six public tables present with RLS enabled.
- `transfer_read`, `transfer_commit`, and API quota functions exist.
- Expiration cron job exists.
- 0 auth users and 0 bookings at time of inspection.
- Supabase Edge Functions `dispatch` and `stripe-webhook` deployed ACTIVE (version 1).
- Security and health issue checks returned no warnings at inspection time.
- Node core tests passed locally. NPM install and browser-to-API tests were not completed in this environment.

## How to launch locally
`npm ci` then `npm run dev` and visit http://localhost:3000.
`.env.local` contains only the **public** Supabase project URL and anon key.

## Important remaining setup
1. Rotate service role JWT exposed in the chat. Never add it to a frontend or source package.
2. Confirm an administrator's Supabase Auth UUID and set `ADMIN_USER_ID` as an Edge Function secret for `dispatch`; otherwise no new users will become admins. Account signup uses email verification.
3. Enable Google Places API (New) and Routes API and store server-only `GOOGLE_MAPS_SERVER_KEY` as an Edge Function secret. Without the key connected live address search will fail.
4. Set Stripe test keys, webhook signing secret and `APP_URL` as server-side function secrets, register callback endpoint: https://xtlgfcuxrdkzehxlpyte.supabase.co/functions/v1/stripe-webhook . Webhook currently responds 503 when its signing secret is absent.
5. Set SMTP host, username, password and port for booking notifications; separately configure Auth SMTP in Supabase Dashboard.
6. Build and deploy the frontend with the two NEXT_PUBLIC variables configured in the hosting provider, then perform role-based end-to-end testing.

## Caveats
This is not verified for handling real customer payments or live passenger data. The Edge Functions were deployed from the V2 package without production payment/mapping secrets. Live data and checkout cannot be used until all integration tests and configuration are completed. Supplier payout is a manual record, not a bank transfer.
