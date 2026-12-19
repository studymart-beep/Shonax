# ProGuard rules for SHONAX Flutter application.
# Standalone APK not using Play Feature Delivery, but Flutter's engine
# (PlayStoreDeferredComponentManager) still references com.google.android.play.core.tasks.*
# classes, so they must be kept for R8 minification.

# Keep Flutter engine and plugin entry points reachable after minification.
-keep class io.flutter.app.** { *; }
-keep class io.flutter.plugin.** { *; }
-keep class io.flutter.util.** { *; }
-keep class io.flutter.view.** { *; }
-keep class io.flutter.** { *; }
-keep class io.flutter.plugins.** { *; }

# Keep Google Play Core tasks classes referenced by Flutter's deferred components
# manager. SHONAX is distributed as a standalone APK (not using Play Feature
# Delivery), so these classes are never invoked at runtime, but R8 requires them.
-keep class com.google.android.play.core.tasks.Task { *; }
-keep class com.google.android.play.core.tasks.Continuation { *; }
-keep class com.google.android.play.core.tasks.OnSuccessListener { *; }
-keep class com.google.android.play.core.tasks.OnFailureListener { *; }
-keep class com.google.android.play.core.tasks.OnCompleteListener { *; }
-keep class com.google.android.gms.tasks.Task { *; }
-keep class com.google.android.gms.tasks.OnSuccessListener { *; }
-keep class com.google.android.gms.tasks.OnFailureListener { *; }
-keep class com.google.android.gms.tasks.OnCompleteListener { *; }
