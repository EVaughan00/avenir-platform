package com.example.templatestudio

import android.app.Application
import com.example.templatestudio.core.auth.FirebaseSetup

class StudioApplication : Application() {
    /** Null when a release build has no Firebase config (app/google-services.json). */
    var model: AppModel? = null
        private set

    override fun onCreate() {
        super.onCreate()
        if (FirebaseSetup.configure(this)) model = AppModel()
    }
}
