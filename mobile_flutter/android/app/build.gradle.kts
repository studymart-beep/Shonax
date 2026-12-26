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

val isReleaseTaskRequested = gradle.startParameter.taskNames.any {
    it.contains("release", ignoreCase = true)
}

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
                // Fail closed for release artifacts. Debug/local non-release tasks
                // can still run without production signing material.
                if (isReleaseTaskRequested) {
                    throw GradleException(
                        "Missing SHONAX release signing configuration. " +
                            "Set SHONAX_KEYSTORE_FILE/SHONAX_KEYSTORE_PASSWORD/SHONAX_KEY_ALIAS/SHONAX_KEY_PASSWORD " +
                            "or provide ~/.shonax-android/keystore.properties before building a release APK/AAB."
                    )
                }
            } else {
                signingConfig = signingConfigs.getByName("release")
            }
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
