// LockGuard Browser: Firefox's engine (GeckoView, MPL-2.0) in our own app. The rules are not in here: LockGuard is asked about every page.
plugins { id("com.android.application") }

val buildNumber = (System.getenv("GITHUB_RUN_NUMBER") ?: "1").toInt()

android {
    namespace = "com.familymdm.web"
    compileSdk { version = release(37) { minorApiLevel = 2 } }
    defaultConfig {
        applicationId = "com.familymdm.web"
        minSdk = 26
        targetSdk = 36
        versionCode = buildNumber
        versionName = "1.0.$buildNumber"
        ndk { abiFilters += "arm64-v8a" }
    }
    // The same key as LockGuard: it answers only apps signed with it.
    signingConfigs {
        create("release") {
            storeFile = file("../../android/app/release.keystore")
            storePassword = System.getenv("RELEASE_KEYSTORE_PASSWORD") ?: "unset"
            keyAlias = "mdmagentrelease"
            keyPassword = System.getenv("RELEASE_KEYSTORE_PASSWORD") ?: "unset"
        }
    }
    buildTypes { release { signingConfig = signingConfigs.getByName("release"); isMinifyEnabled = false } }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    packaging { jniLibs { useLegacyPackaging = true } }
    lint { checkReleaseBuilds = false }
}

dependencies { implementation("org.mozilla.geckoview:geckoview-arm64-v8a:162.0.20261218144139") }
