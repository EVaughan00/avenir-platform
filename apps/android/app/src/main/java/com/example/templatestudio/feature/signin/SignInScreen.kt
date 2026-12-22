package com.example.templatestudio.feature.signin

import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedSecureTextField
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.example.templatestudio.AppConfig
import com.example.templatestudio.LocalApp
import com.example.templatestudio.R
import com.example.templatestudio.core.net.userMessage
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

/** Email and password (sign in or create account), Google and Apple. */
@Composable
fun SignInScreen() {
    val auth = LocalApp.current.auth
    val activity = LocalActivity.current ?: return
    val scope = rememberCoroutineScope()
    var creating by rememberSaveable { mutableStateOf(false) }
    val email = rememberTextFieldState()
    val password = rememberTextFieldState()
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    fun run(block: suspend () -> Unit) {
        busy = true
        error = null
        scope.launch {
            try {
                block()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = e.userMessage
            } finally {
                busy = false
            }
        }
    }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).safeDrawingPadding().imePadding().padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterVertically),
    ) {
        Text(stringResource(R.string.app_name), style = MaterialTheme.typography.displaySmall, color = MaterialTheme.colorScheme.primary)
        Text(if (creating) "Create your account" else "Sign in to book classes and manage your packages.", style = MaterialTheme.typography.bodyLarge)

        OutlinedTextField(
            email, Modifier.fillMaxWidth(), label = { Text("Email") }, lineLimits = TextFieldLineLimits.SingleLine,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
        )
        OutlinedSecureTextField(password, Modifier.fillMaxWidth(), label = { Text("Password") })
        error?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium) }
        Button(
            onClick = {
                run {
                    val (e, p) = email.text.toString() to password.text.toString()
                    if (creating) auth.createAccount(e, p) else auth.signIn(e, p)
                }
            },
            enabled = !busy && email.text.contains('@') && password.text.length >= 6,
            modifier = Modifier.fillMaxWidth(),
        ) { Text(if (creating) "Create account" else "Sign in") }
        TextButton(onClick = { creating = !creating; error = null }, modifier = Modifier.fillMaxWidth()) {
            Text(if (creating) "Have an account? Sign in" else "New here? Create an account")
        }

        HorizontalDivider()
        OutlinedButton(onClick = { run { auth.signInWithGoogle(activity) } }, enabled = !busy, modifier = Modifier.fillMaxWidth()) {
            Text("Continue with Google")
        }
        OutlinedButton(onClick = { run { auth.signInWithApple(activity) } }, enabled = !busy, modifier = Modifier.fillMaxWidth()) {
            Text("Continue with Apple")
        }
        AppConfig.emulatorHost?.let {
            Text(
                "Debug build: Auth emulator at $it:${AppConfig.EMULATOR_AUTH_PORT}, API at ${AppConfig.apiBaseUrl}.",
                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}
