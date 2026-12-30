package com.example.templatestudio

/** Build-time configuration from the debug and release build types in app/build.gradle.kts. */
object AppConfig {
    val apiBaseUrl: String = BuildConfig.API_BASE_URL

    /** Set on debug builds: Firebase Auth uses the emulator on this host. */
    val emulatorHost: String? = BuildConfig.EMULATOR_HOST.ifBlank { null }

    /** Web OAuth client id for Google sign-in through Credential Manager. Null when not configured. */
    val googleWebClientId: String? = BuildConfig.GOOGLE_WEB_CLIENT_ID.ifBlank { null }

    /**
     * Where checkout sends the browser after paying or cancelling, with `checkout=success` or `checkout=cancelled`
     * added by the API. The main activity's intent filter opens the app on it.
     */
    const val CHECKOUT_RETURN_URL = "com.example.templatestudio://checkout"

    /** Where the provider's card page sends the browser when the client is done. */
    const val CARD_RETURN_URL = "$CHECKOUT_RETURN_URL?card=done"

    /** Matches `--project demo-template-studio` in the repo's Firebase emulator setup. */
    const val EMULATOR_PROJECT_ID = "demo-template-studio"
    const val EMULATOR_AUTH_PORT = 9619
}
