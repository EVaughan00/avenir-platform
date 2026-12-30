package com.example.templatestudio

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import com.example.templatestudio.core.auth.AuthService
import com.example.templatestudio.core.net.Api

/** The app's long-lived services, created once Firebase is configured. */
class AppModel {
    val auth = AuthService()
    val api = Api(token = auth::idToken)

    /** Set when the browser returns from a paid checkout or the card page; the tabs open a fresh Account and clear it. */
    var showAccount by mutableStateOf(false)

    /** The last checkout opened. RepFlow grants its package under the same id. */
    var checkoutId: String? = null

    /** The package a finished checkout paid for, until Account has seen it. */
    var awaitedPackage: String? = null
}

val LocalApp = staticCompositionLocalOf<AppModel> { error("No AppModel") }
