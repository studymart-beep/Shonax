# iOS release preparation

The Flutter iOS project is configured with:

- Bundle identifier `com.shonax.app`
- Display name `SHONAX`
- `shonax` URL scheme for auth, checkout return and shared links
- iPhone and iPad targets (`TARGETED_DEVICE_FAMILY = 1,2`)
- Branded AppIcon and LaunchImage asset catalogs from the official brand assets

## Manual work still required on macOS

1. Open `ios/Runner.xcworkspace` in Xcode with a macOS host.
2. Select the `Runner` target and confirm the team/signing certificate.
3. Register the App ID `com.shonax.app` and enable associated domains only if
   universal links are added. The current release uses the custom `shonax://`
   scheme.
4. Archive the app and run `flutter build ios --release` or
   `flutter build ipa --release`.
5. Upload to App Store Connect and complete TestFlight internal/external review
   before sharing a TestFlight link.
6. Submit for App Store review. Only after approval should
   `NEXT_PUBLIC_IOS_APP_STORE_URL` be set on the website.

No iOS build, simulator run, TestFlight upload or App Store review has been
performed from this Linux/Android build host. Do not publish an iOS badge or
link until those steps are complete.
