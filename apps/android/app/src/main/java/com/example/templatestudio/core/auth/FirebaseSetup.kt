package com.example.templatestudio.core.auth

import android.content.Context
import com.example.templatestudio.AppConfig
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.auth.FirebaseAuth

object FirebaseSetup {
    /**
     * Debug builds are configured in code against the Auth emulator, so they need no google-services.json.
     * Release is configured by the google-services plugin from app/google-services.json. Returns false when
     * release has no config.
     */
    fun configure(context: Context): Boolean {
        val host = AppConfig.emulatorHost
        if (host == null) return FirebaseApp.getApps(context).isNotEmpty()
        if (FirebaseApp.getApps(context).isEmpty()) {
            val options = FirebaseOptions.Builder()
                .setProjectId(AppConfig.EMULATOR_PROJECT_ID)
                .setApiKey("AIzaLocalEmulatorOnlyKey000000000000000")
                .setApplicationId("1:000000000000:android:0000000000000000")
                .build()
            FirebaseApp.initializeApp(context, options)
        }
        FirebaseAuth.getInstance().useEmulator(host, AppConfig.EMULATOR_AUTH_PORT)
        return true
    }
}
