# Rently for Android

Native Android client for Rently, the neighbourhood rental marketplace. Kotlin, Jetpack Compose and Material 3, talking to the existing Rently backend through its REST API (`/api/v1`, see `../rently/docs/API.md`).

## Features

| Area | What works |
| --- | --- |
| Onboarding and auth | 3-step onboarding, email + password sign-in, sign-up with emailed 6-digit confirmation code, passwordless email code sign-in, password reset by code, sign-out. Tokens are encrypted with an Android Keystore AES-GCM key and refreshed automatically. |
| Discovery | Home feed near the selected neighbourhood (device location or locality picker), categories, recently viewed, search with debounced query, filters (price, distance, dates, condition, owner/item rating, video, delivery) and sort, infinite scroll, pull to refresh, offline cache of the last feed. |
| Product | Photo gallery with pinch-zoom, 360° spin viewer (drag to rotate), Media3 video player, pricing per unit, deposit, specs from the category schema, owner trust badges, reviews, availability, similar items, save, share, report. Exact location is never shown. |
| Booking | Date/time pickers (IST), live server quote and availability, request with note, server-driven actions (accept, decline, cancel, pay, handover, return, inspect, claims, reviews, appeal), sandbox checkout, pickup address after payment with "Open in maps", condition records with CameraX capture or Photo Picker uploads, damage claims and responses, reviews, booking chat with photo attachments. |
| Lending | Dashboard (requests, upcoming, active, earnings), listings list, section-by-section listing editor: photos, 360° frames, owner video, category, AI photo analysis, dynamic category attributes, condition, pricing per unit, deposit and cleaning, pickup address and handover options, AI description draft, availability blocks, Remotion showcase video renders with progress, submit/pause/delete. |
| Account | Profile and avatar, phone verification by SMS code, ID verification request, business account, saved items and history (on device), notifications inbox, theme, debug server setting, help/terms/privacy links, account deletion request. |
| Notifications | WorkManager polls `/notifications` every 15 minutes (and after sign-in) and posts system notifications on three channels; tapping opens the booking, product or listing. |
| Adaptive UI | Navigation bar on phones, navigation rail/drawer on tablets and foldables (NavigationSuiteScaffold), adaptive product grids, two-pane product and booking screens on large widths, capped reading width for forms. Light and dark themes. |

## Requirements

- JDK 17+ (built with JDK 21), Android SDK with platform `android-37.1` and build-tools 37.
- The Rently backend running (see `../rently/README.md`): `npm run db:up`, `npm run db:migrate`, `npm run db:seed`, `npm run dev`. Optional: `npm run worker:render` for showcase videos.
- Create `local.properties` with `sdk.dir=...` (Android Studio does this automatically).

## Build and test

```powershell
./gradlew assembleDebug        # app/build/outputs/apk/debug/app-debug.apk
./gradlew test                 # unit, contract, network and Robolectric Compose UI tests
./gradlew lint                 # Android lint (0 issues)
```

Point the debug build at another server at build time:

```powershell
./gradlew assembleDebug -Prently.debugApiUrl=http://192.168.1.20:3000/
```

or at runtime in **Account → Settings → Server** (debug builds only; the address is checked with `/health` before it is saved).

Release builds use `-Prently.releaseApiUrl=https://your-domain/`, are minified, allow HTTPS only, and are signed when a `keystore.properties` file (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`) exists in the project root.

## Install on a device

1. Enable **Developer options → USB debugging** on the phone and connect it.
2. Check the connection and install:

```powershell
adb devices
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

3. Let the phone reach the backend on your computer (debug builds default to `http://127.0.0.1:3000/`):

```powershell
adb reverse tcp:3000 tcp:3000   # Next.js API
adb reverse tcp:8000 tcp:8000   # Supabase storage (photos, evidence)
```

Re-run `adb reverse` after reconnecting the phone or restarting the emulator. On the emulator you can also use `http://10.0.2.2:3000` in Settings. On the same Wi-Fi, use your computer's LAN IP instead (storage URLs on `127.0.0.1` are mapped to the server host automatically).

**Manual install:** copy `app-debug.apk` to the phone (USB, cloud drive or email), open it in a file manager and allow "Install unknown apps" for that app when prompted.

Demo accounts (seeded): `divya@rently.local` (renter), `meenakshi@rently.local` and `karthik@rently.local` (owners), password `Rently-dev-2026!`.

## Architecture

```
app/src/main/java/com/rently/app
  core/        network (Retrofit, OkHttp interceptors, token refresh), datastore (encrypted session, settings),
               database (Room: saved, recent, offline cache), location, notifications, designsystem, ui state helpers
  data/        repositories per backend area + uploads (image downscaling, streamed video)
  domain/      pure Kotlin: booking action mapping, search filters, rental window rules, listing payloads
  feature/     onboarding, auth, home, explore, product, booking, listing, profile (ViewModel + Compose screens)
  navigation/  type-safe routes, deep links from notifications, adaptive app shell
```

- **Server is the source of truth.** Prices, availability, booking actions, payment confirmation, reviews and moderation are all decided by the backend; the app only renders and re-requests.
- **Security.** Bearer tokens are AES-GCM encrypted in DataStore with a Keystore key, excluded from backups, redacted in logs, and cleared when refresh fails. Cleartext HTTP is allowed only in debug builds. No secrets are compiled into the app.
- **Errors.** Every failure becomes one friendly sentence (`ErrorMessages`), with offline and retry states on every screen.

Stack: Kotlin 2.4, AGP 9.5, Compose BOM 2026.12 (Material 3 1.5, adaptive navigation suite), Navigation 2.10 (type-safe), Hilt 2.61, Retrofit 3 + kotlinx.serialization, OkHttp 5, Room 2.8, DataStore 1.3, WorkManager 2.12, Coil 3, Media3 1.11, CameraX 1.7. minSdk 26, target/compile SDK 37.

## Tests

- `src/test`: money, dates, validation, search filters, rental rules, listing payloads, booking action mapping, deep links, pager, upload queue, API contract tests (decoding real captured backend responses) and network stack tests with MockWebServer (bearer header, token refresh, session expiry, error mapping).
- `src/testDebug`: Robolectric Compose UI tests (components, sign-in gate, onboarding, report dialog) and responsive tests for compact/medium/expanded widths.

## Known limitations

- Push notifications use polling (about every 15 minutes) because Firebase Cloud Messaging is not configured. Add `google-services.json` and an FCM sender on the backend to make them instant.
- Real payments: with a live Razorpay key the app explains that native checkout is not included; only the sandbox provider can be completed in-app.
- Chat refreshes every 5 seconds while open (no realtime socket).
- Saved items are stored on the device only (the backend has no wishlist API).
- UI text is English only; strings are not yet extracted for translation.
- No 3D model viewer (the backend does not store 3D models); 360° spins are photo-based.
