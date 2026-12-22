package com.example.templatestudio

/** Build-time configuration from the debug and release build types in app/build.gradle.kts. */
object AppConfig {
    val apiBaseUrl: String = BuildConfig.API_BASE_URL

    /** Set on debug builds: Firebase Auth uses the emulator on this host. */
    val emulatorHost: String? = BuildConfig.EMULATOR_HOST.ifBlank { null }

    /** Web OAuth client id for Google sign-in through Credential Manager. Null when not configured. */
    val googleWebClientId: String? = BuildConfig.GOOGLE_WEB_CLIENT_ID.ifBlank { null }

    /** Matches `--project demo-template-studio` in the repo's Firebase emulator setup. */
    /** Where checkout sends the browser after payment; the main activity's intent filter opens the app on it. */
    const val CHECKOUT_RETURN_URL = "com.example.templatestudio://checkout"

    const val EMULATOR_PROJECT_ID = "demo-template-studio"
    const val EMULATOR_AUTH_PORT = 9619

    /**
     * URLs the local API returns (the `local` payment provider's checkout page) name `localhost` or `127.0.0.1`,
     * which inside the Android emulator is the phone itself, so debug builds point them at the host.
     */
    fun reachable(url: String): String {
        val host = emulatorHost ?: return url
        return url.replace("://localhost:", "://$host:").replace("://127.0.0.1:", "://$host:")
    }
}
