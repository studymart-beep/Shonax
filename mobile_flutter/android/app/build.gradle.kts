import java.io.File
import java.util.Properties

plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

// Release credentials are read only from the environment or from a properties
// file outside the repository. Never place a keystore or password in source.
val signingProperties = Properties()
val externalSigningFile = File(System.getProperty("user.home"), ".shonax-android/keystore.properties")
if (externalSigningFile.exists()) {
    externalSigningFile.inputStream().use { signingProperties.load(it) }
}

fun signingValue(env: String, property: String): String? =
    System.getenv(env) ?: signingProperties.getProperty(property)?.takeIf { it.isNotBlank() }

val releaseStoreFile = signingValue("SHONAX_KEYSTORE_FILE", "storeFile")
val releaseStorePassword = signingValue("SHONAX_KEYSTORE_PASSWORD", "storePassword")
val releaseKeyAlias = signingValue("SHONAX_KEY_ALIAS", "keyAlias")
val releaseKeyPassword = signingValue("SHONAX_KEY_PASSWORD", "keyPassword")
val hasReleaseSigning = listOf(
    releaseStoreFile,
    releaseStorePassword,
    releaseKeyAlias,
    releaseKeyPassword,
).all { !it.isNullOrBlank() }

android {
    namespace = "com.shonax.app"
    compileSdk = 37
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    defaultConfig {
        applicationId = "com.shonax.app"
        minSdk = 29
        targetSdk = 36
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    signingConfigs {
        create("release") {
            if (hasReleaseSigning) {
                storeFile = rootProject.file(releaseStoreFile!!)
                storePassword = releaseStorePassword!!
                keyAlias = releaseKeyAlias!!
                keyPassword = releaseKeyPassword!!
            }
        }
    }

    buildTypes {
        release {
            if (!hasReleaseSigning) {
                throw GradleException(
                    "Release signing is not configured. Set SHONAX_KEYSTORE_FILE, " +
                        "SHONAX_KEYSTORE_PASSWORD, SHONAX_KEY_ALIAS and SHONAX_KEY_PASSWORD, " +
                        "or create ~/.shonax-android/keystore.properties outside the repository.",
                )
            }
            signingConfig = signingConfigs.getByName("release")
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro",
            )
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}



flutter {
    source = "../.."
}

dependencies {
    // Play Core tasks classes are referenced by Flutter's engine
    // (PlayStoreDeferredComponentManager) even though SHONAX is a standalone
    // APK that never uses Play Feature Delivery. Kept so R8 does not strip them.
    implementation("com.google.android.play:feature-delivery:2.1.0")
}
