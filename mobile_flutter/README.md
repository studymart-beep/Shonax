# SHONAX Flutter app

Standalone native Android/iOS client for the existing SHONAX Express API. This
is not a WebView, PWA or Capacitor wrapper. It uses Supabase Auth directly and
calls `/api/v1` with the Bearer access token. All money, status and entitlement
decisions come from the backend.

## Configuration

Public configuration lives in `lib/app_config.dart` and can be overridden at
build time:

- `SHONAX_API_URL` (default `https://shonax.onrender.com`)
- `SHONAX_SITE_URL` (default `https://shonax.vercel.app`)
- Supabase URL and publishable (anon) key

No service-role key, Paystack secret or bank/payment secret belongs in this
app. Session and PKCE data are stored with `flutter_secure_storage`
(Android Keystore / iOS Keychain).

## Android release build

Signing credentials are read only from environment variables or
`~/.shonax-android/keystore.properties`, which must stay outside the repo:

```sh
export SHONAX_KEYSTORE_FILE=/absolute/path/to/shonax-release.jks
export SHONAX_KEYSTORE_PASSWORD=...
export SHONAX_KEY_ALIAS=shonax-release
export SHONAX_KEY_PASSWORD=...
flutter build apk --release
```

Application id is `com.shonax.app`, `minSdk` is 29, `targetSdk` is 36 and
`compileSdk` is 37. The APK is signed in `release`; unsigned release builds
are rejected at configuration time.

Verify a built APK with:

```sh
apksigner verify --verbose --print-certs app-release.apk
aapt2 dump badging app-release.apk | head -30
```

## Tests and analysis

```sh
flutter analyze
flutter test
```

`flutter analyze` passes with no errors or warnings. The pure Dart model/money
mapping checks in `tool/model_checks.dart` can also be run with `dart run` on a
host where native asset hooks are available.

## Deep links

- `shonax://auth-callback` — Supabase auth return
- `shonax://payment-result` — hosted checkout return
- `shonax://checkout/<code>` — open a payment link
- `https://shonax.vercel.app/p/<code>` — open a payment link in the app

Hosted Paystack checkout is opened with the platform's external browser. The
app only polls and verifies status via the backend; it never treats a checkout
URL as proof of payment and never collects card data.

## iOS

See `IOS_RELEASE.md`. No macOS/Xcode build or Apple review claim is made from
this Linux/Android build host.
