package com.example.templatestudio

import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccountCircle
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.ShoppingCart
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import com.example.templatestudio.core.ui.LocalSnackbar
import com.example.templatestudio.feature.account.AccountScreen
import com.example.templatestudio.feature.offerings.OfferingsScreen
import com.example.templatestudio.feature.schedule.ScheduleScreen
import com.example.templatestudio.feature.signin.SignInScreen

/** Sign in when signed out, otherwise the tabs. */
@Composable
fun RootScreen() {
    val user by LocalApp.current.auth.user.collectAsState()
    when (val signedIn = user) {
        null -> SignInScreen()
        // A new account starts on fresh tabs.
        else -> key(signedIn.uid) { Home() }
    }
}

private enum class Tab(val title: String, val icon: ImageVector) {
    Schedule("Schedule", Icons.Filled.DateRange),
    Offerings("Offerings", Icons.Filled.ShoppingCart),
    Account("Account", Icons.Filled.AccountCircle),
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun Home() {
    val app = LocalApp.current
    var tab by rememberSaveable { mutableStateOf(Tab.Schedule) }
    val snackbar = remember { SnackbarHostState() }
    // A fresh Account after a paid checkout or the card page, so `/v1/me` is loaded again.
    var accountKey by remember { mutableIntStateOf(0) }
    LaunchedEffect(app.showAccount) {
        if (app.showAccount) {
            app.showAccount = false
            tab = Tab.Account
            accountKey++
        }
    }
    Scaffold(
        topBar = { TopAppBar(title = { Text(tab.title) }) },
        bottomBar = {
            NavigationBar {
                Tab.entries.forEach {
                    NavigationBarItem(
                        selected = it == tab,
                        onClick = { tab = it },
                        icon = { Icon(it.icon, contentDescription = null) },
                        label = { Text(it.title) },
                    )
                }
            }
        },
        snackbarHost = { SnackbarHost(snackbar) },
    ) { padding ->
        CompositionLocalProvider(LocalSnackbar provides snackbar) {
            val modifier = Modifier.padding(padding)
            when (tab) {
                Tab.Schedule -> ScheduleScreen(modifier)
                Tab.Offerings -> OfferingsScreen(modifier)
                Tab.Account -> key(accountKey) { AccountScreen(modifier) }
            }
        }
    }
}
