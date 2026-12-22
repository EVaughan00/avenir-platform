plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
}

// Release reads Firebase from app/google-services.json, which is added by hand. Without it the plugin is left off,
// so debug (and release, minus Firebase) still builds.
if (file("google-services.json").exists()) apply(plugin = libs.plugins.google.services.get().pluginId)
// Debug sets Firebase up in code against the Auth emulator and ignores the file.
tasks.matching { it.name == "processDebugGoogleServices" }.configureEach { enabled = false }

fun prop(name: String): String = (findProperty(name) as String?)?.trim().orEmpty()

android {
    namespace = "com.example.templatestudio"
    compileSdk = 37
    compileSdkMinor = 2

    defaultConfig {
        applicationId = "com.example.templatestudio"
        minSdk = 26
        targetSdk = 37
        versionCode = 1
        versionName = "0.1.0"
        buildConfigField("String", "GOOGLE_WEB_CLIENT_ID", "\"${prop("studio.googleWebClientId")}\"")
    }

    buildTypes {
        // The local stack on this Mac, reached from the Android emulator at 10.0.2.2.
        debug {
            buildConfigField("String", "API_BASE_URL", "\"http://10.0.2.2:8810\"")
            buildConfigField("String", "EMULATOR_HOST", "\"10.0.2.2\"")
        }
        // The deployed API and the production Firebase project.
        release {
            buildConfigField("String", "API_BASE_URL", "\"${prop("studio.apiBaseUrl")}\"")
            buildConfigField("String", "EMULATOR_HOST", "\"\"")
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    lint {
        disable += setOf("GradleDependency", "NewerVersionAvailable", "AndroidGradlePluginVersion")
    }
}

kotlin {
    jvmToolchain(21)
    compilerOptions {
        jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17)
    }
}

dependencies {
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.browser)
    implementation(libs.androidx.credentials)
    implementation(libs.androidx.credentials.play)
    implementation(libs.googleid)

    implementation(platform(libs.compose.bom))
    implementation(libs.compose.ui)
    implementation(libs.compose.material3)
    implementation(libs.compose.material.icons)

    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.kotlinx.coroutines.play)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.okhttp)

    implementation(platform(libs.firebase.bom))
    implementation(libs.firebase.auth)
}
