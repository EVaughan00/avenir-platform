package com.example.templatestudio

import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.example.templatestudio.core.ui.StudioTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val model = (application as StudioApplication).model
        setContent {
            StudioTheme {
                if (model == null) MissingConfig()
                else CompositionLocalProvider(LocalApp provides model) { RootScreen() }
            }
        }
        if (savedInstanceState == null) handle(intent)
        requestLocalNetwork()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handle(intent)
    }

    /** The return links in `AppConfig`, from checkout and the card page. Bringing the activity forward closes the Custom Tab. */
    private fun handle(intent: Intent) {
        val uri = intent.data ?: return
        val model = (application as StudioApplication).model ?: return
        if (!uri.toString().startsWith(AppConfig.CHECKOUT_RETURN_URL)) return
        val paid = uri.getQueryParameter("checkout") == "success"
        if (paid) model.awaitedPackage = model.checkoutId
        if (paid || uri.getQueryParameter("card") != null) model.showAccount = true
    }

    /** Debug builds reach the local stack on the host Mac, a private address Android 17 gates. */
    private fun requestLocalNetwork() {
        if (AppConfig.emulatorHost == null || Build.VERSION.SDK_INT < 37) return
        val permission = "android.permission.ACCESS_LOCAL_NETWORK"
        if (checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED) requestPermissions(arrayOf(permission), 0)
    }
}

@Composable
private fun MissingConfig() {
    Box(Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
        Text("This build has no Firebase config. Add app/google-services.json (see the README).", style = MaterialTheme.typography.bodyLarge)
    }
}
