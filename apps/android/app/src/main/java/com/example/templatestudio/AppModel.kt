package com.example.templatestudio

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import com.example.templatestudio.core.auth.AuthService
import com.example.templatestudio.core.net.Api

/** The app's long-lived services, created once Firebase is configured. */
class AppModel {
    val auth = AuthService()
    val api = Api(token = auth::idToken)

    /** Counts returns from checkout, so Account opens and reloads `/v1/me` with the new package. */
    var checkoutReturns by mutableIntStateOf(0)
        private set

    fun onCheckoutReturn() {
        checkoutReturns++
    }
}

val LocalApp = staticCompositionLocalOf<AppModel> { error("No AppModel") }
