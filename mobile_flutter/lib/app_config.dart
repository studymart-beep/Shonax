/// Public, non-secret configuration for the standalone SHONAX app.
///
/// These values are safe to ship in a mobile binary: they are the public API
/// URL, the public website URL and the Supabase *publishable* (anon) key.
/// No service-role, Paystack secret or backend-only credential belongs here.
/// All values can be overridden at build time with --dart-define.
class AppConfig {
  const AppConfig._();

  static const String apiBaseUrl = String.fromEnvironment(
    'SHONAX_API_URL',
    defaultValue: 'https://shonax.onrender.com',
  );

  static const String siteUrl = String.fromEnvironment(
    'SHONAX_SITE_URL',
    defaultValue: 'https://shonax.vercel.app',
  );

  static const String supabaseUrl = String.fromEnvironment(
    'SUPABASE_URL',
    defaultValue: 'https://rnbjsgogyflojsmoojbd.supabase.co',
  );

  static const String supabasePublishableKey = String.fromEnvironment(
    'SUPABASE_PUBLISHABLE_KEY',
    defaultValue:
        'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJuYmpzZ29neWZsb2pzbW9vamJkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY5MzgxODUsImV4cCI6MjExMjUxNDE4NX0._XoeMFrcjPXpZaPOX2al-vQ3c_CRmH4-AaEB3-CvsK0',
  );

  /// Custom scheme registered on Android and iOS for Supabase auth callbacks.
  static const String authScheme = 'shonax';
  static const String authCallbackHost = 'auth-callback';
  static const String authCallback = '$authScheme://$authCallbackHost';

  /// Reserved deep link for a hosted checkout return. SHONAX never invents a
  /// payment result from this URL; the app always asks the backend to verify.
  static const String paymentResultHost = 'payment-result';
  static const String paymentResultScheme = '$authScheme://$paymentResultHost';
  static const String checkoutHost = 'checkout';
  static const String checkoutScheme = '$authScheme://$checkoutHost';

  // Defaults match pubspec.yaml (version: 1.0.3+4); release builds may
  // override them with --dart-define=SHONAX_APP_VERSION / SHONAX_APP_BUILD.
  static const String appVersion = String.fromEnvironment(
    'SHONAX_APP_VERSION',
    defaultValue: '1.0.3',
  );
  static const String appBuild = String.fromEnvironment(
    'SHONAX_APP_BUILD',
    defaultValue: '4',
  );

  /// Existing Cloudflare R2 distribution for Android releases (the same
  /// public bucket the website download page uses). The update manifest is
  /// published next to the APK at this base; the app checks it on launch
  /// and stays quiet until a manifest is present there.
  static const String androidApkUrl = String.fromEnvironment(
    'SHONAX_ANDROID_APK_URL',
    defaultValue:
        'https://pub-362f0f6f27b74512b627d39d5a2ebb6a.r2.dev/SHONAX.apk',
  );

  static const String updateManifestUrl = String.fromEnvironment(
    'SHONAX_UPDATE_MANIFEST_URL',
    defaultValue:
        'https://pub-362f0f6f27b74512b627d39d5a2ebb6a.r2.dev/manifest.json',
  );

  static const int connectTimeoutSeconds = 12;
  static const int requestTimeoutSeconds = 20;
  static const int pageSize = 25;
}
