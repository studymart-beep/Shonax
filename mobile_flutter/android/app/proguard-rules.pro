# ProGuard rules for the SHONAX Flutter application.
#
# SHONAX ships as a standalone APK and never uses Play Feature Delivery
# (deferred components). Flutter's engine still references
# com.google.android.play.core.tasks.* from PlayStoreDeferredComponentManager,
# but those classes are intentionally absent from this app. R8 must not fail
# on the unresolved references; the code path is unreachable at runtime.
-dontwarn com.google.android.play.core.**

# Keep Flutter engine and plugin entry points reachable after minification.
-keep class io.flutter.app.** { *; }
-keep class io.flutter.plugin.** { *; }
-keep class io.flutter.util.** { *; }
-keep class io.flutter.view.** { *; }
-keep class io.flutter.** { *; }
-keep class io.flutter.plugins.** { *; }
