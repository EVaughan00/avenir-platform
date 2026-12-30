package com.example.templatestudio.core.ui

import android.content.Context
import android.net.Uri
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.example.templatestudio.core.net.userMessage
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

/** Where screens report failed actions. Provided by the signed-in scaffold. */
val LocalSnackbar = staticCompositionLocalOf<SnackbarHostState> { error("No SnackbarHostState") }

/** One screen's data: the value once loaded, the error when it failed, and a reload. */
@Stable
class LoadState<T> {
    var value by mutableStateOf<T?>(null)
    var error by mutableStateOf<String?>(null)
    internal var generation by mutableIntStateOf(0)

    fun reload() {
        generation++
    }
}

/**
 * Loads with [block] on first composition and on every [LoadState.reload]. A reload keeps the last value on screen
 * and reports a failure in the snackbar.
 */
@Composable
fun <T> rememberLoad(block: suspend () -> T): LoadState<T> {
    val state = remember { LoadState<T>() }
    val snackbar = LocalSnackbar.current
    LaunchedEffect(state.generation) {
        state.error = null
        try {
            state.value = block()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (state.value == null) state.error = e.userMessage else snackbar.showSnackbar(e.userMessage)
        }
    }
    return state
}

/** A spinner, the error with Retry, or the content. */
@Composable
fun <T> Loaded(state: LoadState<T>, content: @Composable (T) -> Unit) {
    val value = state.value
    val error = state.error
    when {
        value != null -> content(value)
        error != null -> Column(
            Modifier.fillMaxSize().padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterVertically),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text(error, style = MaterialTheme.typography.bodyLarge)
            OutlinedButton(onClick = state::reload) { Text("Retry") }
        }
        else -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
    }
}

/** Opens the payment provider's page over the app. */
fun openPage(context: Context, url: String) {
    CustomTabsIntent.Builder().setShowTitle(true).build().launchUrl(context, Uri.parse(url))
}

/** Runs one user action at a time (book, cancel, buy), showing failures in the snackbar. */
@Stable
class ActionRunner(private val scope: CoroutineScope, private val snackbar: SnackbarHostState) {
    /** The key of the action in flight, so its button can show progress. */
    var running by mutableStateOf<String?>(null)
        private set

    fun run(key: String, block: suspend () -> Unit) {
        if (running != null) return
        running = key
        scope.launch {
            try {
                block()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                snackbar.showSnackbar(e.userMessage)
            } finally {
                running = null
            }
        }
    }
}

@Composable
fun rememberActionRunner(): ActionRunner {
    val scope = rememberCoroutineScope()
    val snackbar = LocalSnackbar.current
    return remember { ActionRunner(scope, snackbar) }
}
