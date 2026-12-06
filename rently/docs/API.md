# Server API

Mutations are **server actions** (`src/app/actions/*`). Each action validates input with Zod, re-reads the session (`requireActiveViewer`/`requireAdmin`), calls a service in `src/lib/services/*`, and returns `ActionResult` (`{ ok: true, data } | { ok: false, error, fieldErrors }`). Unexpected errors are logged server-side and returned as a generic message.

## Route handlers

| Route | Method | Auth | Purpose |
| --- | --- | --- | --- |
| `/api/uploads` | POST multipart (`kind`, `productId`/`bookingId`, `file`, `spin`) | Session; owner of product or booking participant | Validated upload (magic bytes, size), stores to bucket, creates `product_media` for listing media. Returns media row or `{ path, previewUrl }`. |
| `/api/payments/webhook` | POST | Razorpay HMAC (`x-razorpay-signature`) | Idempotent payment confirmation (`payment.captured`, `order.paid`). |
| `/auth/callback` | GET | Code / token hash | Exchanges email confirmation or magic link for a session. |

## Server actions

| File | Actions |
| --- | --- |
| `auth.ts` | `signUpAction`, `signInAction`, `magicLinkAction`, `signOutAction` (rate limited per IP) |
| `location.ts` | `setLocalityAction` (locality / PIN / radius, service-area checks), `setDeviceLocationAction` |
| `listings.ts` | `startListingAction`, `setCategoryAction`, `analyzePhotosAction` (AI), `saveDetailsAction`, `saveConditionAction`, `savePricingAction`, `addBlockAction`, `removeBlockAction`, `saveDepositAction`, `savePickupAction`, `generateDescriptionAction`, `saveDescriptionAction`, `submitListingAction`, `pauseListingAction`, `deleteDraftAction`, `deleteMediaAction`, `requestRenderAction`, `retryRenderAction` |
| `bookings.ts` | `requestBookingAction`, `acceptBookingAction`, `declineBookingAction`, `cancelBookingAction`, `startPaymentAction`, `confirmGatewayPaymentAction`, `sandboxPayAction` (mock provider only), `submitHandoverAction` (handover/return), `completeInspectionAction`, `raiseClaimAction`, `respondClaimAction`, `withdrawClaimAction`, `submitReviewAction`, `sendMessageAction`, `markMessagesReadAction`, `appealAction`, `reportAction` |
| `profile.ts` | `updateProfileAction`, `sendPhoneOtpAction`, `verifyPhoneOtpAction`, `requestIdentityAction`, `saveBusinessAction`, `requestDeletionAction` |
| `notifications.ts` | `markAllNotificationsReadAction` |
| `admin.ts` | `moderateListingAction`, `setAccountStatusAction`, `setIdentityStatusAction`, `setBusinessStatusAction`, `reviewRequestAction`, `decideAppealAction`, `resolveClaimAction`, `resolveReportAction`, `upsertLocalityAction`, `updateCategoryAction`, `createCategoryAction`, `updateSettingsAction` (all audit-logged) |

## Database RPCs used by the app

| Function | Caller | Notes |
| --- | --- | --- |
| `search_products(...)` | anon/authenticated | Published listings only; radius (PostGIS), text, filters, availability, sorting, pagination with total count |
| `product_busy_ranges(product, from, to)` | anon/authenticated | Calendar without renter identity |
| `product_approx_point(product)` | anon/authenticated | Snapped point for distance display |
| `get_booking_pickup_details(booking)` | authenticated | Exact address for participants of confirmed bookings only |
| `locality_for_point(lat, lng)` | anon/authenticated | Service-area check for device location |
| `list_localities()` | all | Localities with lat/lng |
| `transition_booking(...)` | service role | Compare-and-set transition with actor/note for history |
| `product_is_available`, `upsert_user_address`, `admin_upsert_locality`, `admin_metrics`, `increment_product_view` | service role | Server-only helpers |

## Rate limits (in-memory, per user or IP)

AI 10/10 min, uploads 60/10 min, booking requests 10/h, OTP 5/30 min, messages 40/5 min, auth 10/10 min, renders 6/h. Replace with a shared store for multi-instance deployments.

## Mobile REST API (`/api/v1`)

Used by the Android app (`../rently-android`). Implemented as one catch-all route (`src/app/api/v1/[...path]/route.ts`) over the same use-cases as the web server actions (`src/lib/usecases/*`), so business rules, authorisation, state machine, pricing and rate limits are identical.

**Conventions**

- JSON keys are `snake_case` in both directions. The server converts request keys to camelCase for its Zod schemas, except inside `attributes` and `criteria` (user-defined keys).
- Auth: `Authorization: Bearer <access_token>` from `/auth/login`, `/auth/otp/verify` or `/auth/password/reset`. Refresh with `POST /auth/refresh {refresh_token}`. An invalid or expired token on a private route returns `401 {error:{code:"session_expired"}}`.
- Errors: `{ "error": { "code", "message", "fields"? } }` with safe, user-facing messages. `422 validation` (with `fields`), `401`, `403 forbidden`, `404 not_found`, `409 conflict|domain|duplicate`, `429 rate_limited`, `500 internal`.
- Money is integer paise (`*_paise`); search price filters are rupees. Times are ISO-8601 with offset; date filters are `YYYY-MM-DD` (IST).
- Exact addresses are never returned before a booking is confirmed; products expose only an approximate point.
- `API_MEDIA_ORIGIN` (optional env) rewrites storage URLs in responses for devices that cannot reach the Supabase URL directly.

| Area | Endpoints |
| --- | --- |
| Health and config | `GET /health`, `GET /config` (localities, categories with attribute schemas, fees, payment/AI provider status, cancellation policies, conditions, video templates), `POST /location/resolve {lat,lng}` |
| Auth | `POST /auth/signup {email,password,full_name}`, `/auth/login`, `/auth/refresh`, `/auth/otp {email}`, `/auth/otp/verify {email,token,type:email|signup}`, `/auth/recover {email}`, `/auth/password/reset {email,token,password}`, `/auth/logout` |
| Catalogue | `GET /products` (`lat,lng,radius_km,q,category,min_price,max_price,conditions,start,end,owner_rating,product_rating,video,delivery,pincode,sort,page,page_size,owner_id`), `GET /products/{id}`, `GET /products/{id}/similar`, `POST /products/{id}/quote {start,end,fulfilment}`, `GET /users/{id}` |
| Me | `GET/PATCH /me`, `POST /me/phone/send`, `/me/phone/verify`, `/me/identity`, `/me/business`, `/me/deletion`, `GET /me/addresses`, `GET /dashboard`, `GET /notifications?page`, `POST /notifications/read-all`, `POST /notifications/{id}/read`, `POST /reports`, `POST /uploads` (multipart: `kind`, `product_id`/`booking_id`, `spin`, `file`) |
| Listings (owner) | `GET/POST /listings`, `GET/PATCH/DELETE /listings/{id}` (`PATCH {section: category|details|condition|pricing|deposit|pickup|description, data}`), `POST /listings/{id}/analyze`, `/description`, `/submit`, `/pause {paused}`, `/blocks`, `DELETE /listings/{id}/blocks/{blockId}`, `DELETE /listings/{id}/media/{mediaId}`, `POST /listings/{id}/renders {template_id}`, `POST /renders/{id}/retry` |
| Bookings | `GET /bookings?role=renter|owner&page`, `POST /bookings {product_id,start,end,fulfilment,note}`, `GET /bookings/{id}` (includes server-decided `actions`), `POST /bookings/{id}/accept`, `/decline {reason}`, `/cancel {reason}`, `/payment`, `/payment/sandbox {order_id,outcome}`, `/payment/confirm {order_id,payment_id,signature}`, `/handover` and `/return {evidence,checklist}`, `/complete`, `/claims`, `/appeal`, `/reviews {type,criteria,text}`, `GET/POST /bookings/{id}/messages`, `POST /claims/{id}/respond`, `POST /claims/{id}/withdraw` |

`GET /bookings/{id}.actions` lists what the caller may do next (`accept`, `decline`, `cancel`, `pay`, `continue_payment`, `record_handover`, `record_return`, `inspect_return`, `respond_claim`, `withdraw_claim`, `appeal`, `review:<type>`). Clients render buttons from it; every action is re-validated server-side.

Integration tests: `tests/api.integration.test.ts` (runs when the dev server is up; skipped otherwise).

Email codes for the app come from the GoTrue templates in `public/email-templates/` (configured in `infra/supabase/docker-compose.rently.yml`); they include both the 6-digit `{{ .Token }}` and the web link.
