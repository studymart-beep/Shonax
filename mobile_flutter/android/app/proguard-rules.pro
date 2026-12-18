# Keep Flutter engine and plugin entry points reachable after minification.
-keep class io.flutter.app.** { *; }
-keep class io.flutter.plugin.** { *; }
-keep class io.flutter.util.** { *; }
-keep class io.flutter.view.** { *; }
-keep class io.flutter.** { *; }
-keep class io.flutter.plugins.** { *; }

# Keep Google Play Feature Delivery classes referenced by Flutter's deferred components.
# SHONAX is distributed as a standalone APK (not using Play Feature delivery),
# but these classes are referenced at runtime and must be kept by R8.
# Play Feature Delivery 2.1.0 uses com.google.android.gms.tasks.Task instead of
# com.google.android.play.core.tasks.Task, so we keep both.
-keep class com.google.android.play.core.splitcompat.SplitCompatApplication { *; }
-keep class com.google.android.play.core.splitinstall.SplitInstallRequest { *; }
-keep class com.google.android.play.core.splitinstall.SplitInstallResponse { *; }
-keep class com.google.android.play.core.tasks.Task { *; }
-keep class com.google.android.play.core.tasks.Continuation { *; }
-keep class com.google.android.play.core.tasks.OnSuccessListener { *; }
-keep class com.google.android.play.core.tasks.OnFailureListener { *; }
-keep class com.google.android.play.core.tasks.OnCompleteListener { *; }
-keep class com.google.android.gms.tasks.Task { *; }
-keep class com.google.android.gms.tasks.OnSuccessListener { *; }
-keep class com.google.android.gms.tasks.OnFailureListener { *; }
-keep class com.google.android.gms.tasks.OnCompleteListener { *; }
